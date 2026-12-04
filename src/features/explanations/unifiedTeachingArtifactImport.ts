import { buildMultiplicationEngine } from '@/utils/unifiedMultiplicationEngine';
import { __reusableExampleLibraryTest } from '@/services/reusableExampleLibrary';
import {
  validateUnifiedTeachingArtifact,
  validateUnifiedFractionTeachingArtifact,
  validateUnifiedNumericTeachingArtifact,
  validateUnifiedAdvancedFractionTeachingArtifact,
  type UnifiedPhase7TeachingArtifact,
  type UnifiedTeachingArtifact,
  type UnifiedTeachingArtifactMetadata,
  type VersionedUnifiedTeachingArtifact,
  type UnifiedNumericTeachingArtifact,
  type UnifiedAdvancedFractionTeachingArtifact,
  type UnifiedGeometryTeachingArtifact,
} from './unifiedTeachingArtifact';
import { validateUnifiedPhase7TeachingArtifact } from './unifiedPhase7Artifact';
import { validateUnifiedGeometryTeachingArtifact } from './unifiedGeometryArtifact';
import { InteractiveActivitySchema } from '@/features/explanation-v2/activityContract';

export type UnifiedArtifactLibraryMetadata = UnifiedTeachingArtifactMetadata & {
  teachingMethod: string;
  difficultyBand: string;
};

export type UnifiedArtifactLibraryRow = {
  id: string;
  example_signature: string;
  country_code: string;
  curriculum_key: string;
  curriculum_version: string;
  grade_level: string;
  language: 'fr' | 'en';
  learning_objective_id: string;
  learning_objective: string;
  teaching_method: string;
  mathematical_convention: string;
  difficulty_band: string;
  artifact_schema_version: string;
  artifact_kind: 'grouped_retry_practice' | 'unified_teaching';
  artifact: unknown;
  validation_status: 'technical_validated' | 'approved' | 'rejected' | 'inactive';
  quality_score: number;
  usage_count: number;
};

export type ArtifactImportInput = { source: string; value?: unknown; parseError?: string };
export type ArtifactImportPreviewItem = {
  source: string;
  artifact: VersionedUnifiedTeachingArtifact | null;
  artifactId: string;
  grade: string;
  objective: string;
  operation: string;
  status: 'valid' | 'rejected' | 'duplicate' | 'imported' | 'imported_unverified' | 'cancelled' | 'failed';
  errors: string[];
  draft: ReturnType<typeof buildUnifiedArtifactDraft>['draft'];
};

export function expandArtifactImportPayload(source: string, value: unknown): ArtifactImportInput[] {
  return (Array.isArray(value) ? value : [value]).map((item, index) => ({
    source: Array.isArray(value) ? `${source} · item ${index + 1}` : source,
    value: item,
  }));
}

function artifactDraftDuplicateKey(draft: NonNullable<ArtifactImportPreviewItem['draft']>) {
  return [draft.example_signature, draft.artifact_kind, draft.artifact_schema_version, draft.exercise_family,
    draft.teaching_method, draft.country_code, draft.curriculum_key, draft.curriculum_version, draft.grade_level,
    draft.language, draft.learning_objective_id, draft.learning_objective, draft.mathematical_convention,
    draft.difficulty_band].join('|');
}

export function prepareUnifiedArtifactImportBatch(
  inputs: ArtifactImportInput[],
  existingRows: UnifiedArtifactLibraryRow[],
): ArtifactImportPreviewItem[] {
  const seenKeys = new Set<string>();
  const seenArtifactIds = new Set<string>();
  for (const row of existingRows) {
    if (row.artifact_kind !== 'unified_teaching') continue;
    const built = buildUnifiedArtifactDraft(row.artifact);
    if (built.draft) seenKeys.add(artifactDraftDuplicateKey(built.draft));
    const id = (row.artifact as { artifactId?: unknown } | null)?.artifactId;
    if (typeof id === 'string' && id.trim()) seenArtifactIds.add(id.trim());
  }

  return inputs.map((input) => {
    const parsedId = input.value && typeof input.value === 'object' && 'artifactId' in input.value
      ? String((input.value as { artifactId?: unknown }).artifactId ?? '') : '';
    const checked = input.parseError
      ? { artifact: null, issues: [input.parseError] }
      : validateImportedUnifiedTeachingArtifact(input.value);
    const artifact = checked.artifact;
    const built = artifact ? buildUnifiedArtifactDraft(artifact) : { draft: null, issues: [] as string[] };
    const errors = [...checked.issues, ...built.issues];
    const draft = built.draft;
    const metadata = artifact?.metadata;
    const artifactId = metadata && artifact ? artifact.artifactId : parsedId;
    let status: ArtifactImportPreviewItem['status'] = errors.length || !artifact || !draft ? 'rejected' : 'valid';
    if (status === 'valid' && draft) {
      const key = artifactDraftDuplicateKey(draft);
      if (seenKeys.has(key) || (artifactId && seenArtifactIds.has(artifactId))) {
        status = 'duplicate';
        errors.push(seenArtifactIds.has(artifactId) ? 'Artifact ID already exists in this batch or library.' : 'Matching canonical example and educational metadata already exist in this batch or library.');
      } else {
        seenKeys.add(key);
        if (artifactId) seenArtifactIds.add(artifactId);
      }
    }
    const canonical = artifact?.canonicalExample as (Record<string, unknown> | undefined);
    return {
      source: input.source,
      artifact,
      artifactId,
      grade: metadata?.schoolLevel ?? '',
      objective: metadata?.learningObjective ?? '',
      operation: String(canonical?.operation ?? canonical?.task ?? canonical?.family ?? ''),
      status,
      errors,
      draft,
    };
  });
}

/** Fail-closed curriculum catalogue check shared by Admin and the CLI. */
export async function verifyArtifactImportObjectives(
  items: ArtifactImportPreviewItem[],
  queryObjectives: (ids: string[]) => Promise<{ ids: string[]; error?: unknown }>,
): Promise<ArtifactImportPreviewItem[]> {
  const objectiveIds = [...new Set(items
    .filter((item) => item.status === 'valid')
    .map((item) => item.artifact?.metadata.objectiveId)
    .filter((id): id is string => Boolean(id)))];
  if (!objectiveIds.length) return items;

  let result: { ids: string[]; error?: unknown };
  try {
    result = await queryObjectives(objectiveIds);
  } catch (error) {
    result = { ids: [], error };
  }
  const knownIds = new Set(result.ids);
  return items.map((item) => {
    const id = item.artifact?.metadata.objectiveId;
    if (item.status !== 'valid' || !id || (!result.error && knownIds.has(id))) return item;
    return {
      ...item,
      status: 'rejected' as const,
      errors: [...item.errors, result.error
        ? 'The curriculum objective could not be verified against the existing catalogue.'
        : 'The supplied objective ID does not exist in the curriculum catalogue.'],
    };
  });
}

export function isUnifiedTeachingArtifact(value: unknown): value is VersionedUnifiedTeachingArtifact {
  if (!value || typeof value !== 'object') return false;
  const artifact = value as Partial<VersionedUnifiedTeachingArtifact>;
  const metadata = artifact.metadata as Partial<UnifiedTeachingArtifactMetadata> | undefined;
  const metadataStrings = ['countryCode', 'curriculum', 'curriculumVersion', 'schoolLevel', 'language', 'mathematicalConvention', 'teachingMethod', 'difficultyBand', 'learningObjective'] as const;
  const common = ['stuwy.unified-teaching.v1', 'stuwy.unified-teaching.v2', 'stuwy.unified-teaching.v3', 'stuwy.unified-teaching.v4', 'stuwy.unified-teaching.v5', 'stuwy.unified-teaching.v6'].includes(artifact.schemaVersion ?? '')
    && typeof artifact.artifactId === 'string'
    && artifact.authoredWith === 'ChatGPT'
    && Boolean(metadata && typeof metadata === 'object' && metadataStrings.every(key => typeof metadata[key] === 'string')
      && (metadata.objectiveId == null || typeof metadata.objectiveId === 'string'))
    && Boolean(artifact.canonicalExample && typeof artifact.canonicalExample.expression === 'string')
    && Array.isArray(artifact.events)
    && artifact.events.every((event) => Boolean(event && typeof event.eventRef === 'string'
      && typeof event.explanation === 'string'
      && (event.question === undefined || typeof event.question === 'string')
      && (event.hints === undefined || (Array.isArray(event.hints) && event.hints.every(hint => typeof hint === 'string')))
      && (event.visualAid === undefined || Boolean(event.visualAid && ['description', 'array', 'place-value'].includes(event.visualAid.kind) && typeof event.visualAid.description === 'string'))
      && (event.remediation === undefined || Boolean(event.remediation && typeof event.remediation.incorrect === 'string'
        && ['tooLow', 'tooHigh', 'afterRepeatedErrors'].every(key => event.remediation?.[key as keyof typeof event.remediation] === undefined || typeof event.remediation[key as keyof typeof event.remediation] === 'string')))));
  if (!common) return false;
  if (artifact.schemaVersion === 'stuwy.unified-teaching.v1') {
    const example = (artifact as UnifiedTeachingArtifact).canonicalExample;
    return example?.operation === 'multiplication' && Number.isSafeInteger(example.left) && Number.isSafeInteger(example.right);
  }
  if (artifact.schemaVersion === 'stuwy.unified-teaching.v2') {
    const example = (artifact as Extract<VersionedUnifiedTeachingArtifact, {schemaVersion:'stuwy.unified-teaching.v2'}>).canonicalExample;
    return example?.operation === 'fraction-addition';
  }
  if(artifact.schemaVersion==='stuwy.unified-teaching.v4'){
    const example=(artifact as UnifiedAdvancedFractionTeachingArtifact).canonicalExample;
    return Boolean(example&&Array.isArray(example.values)&&example.values.every(Number.isSafeInteger)&&typeof example.result==='string'&&typeof example.expectedAnswer==='string');
  }
  if(artifact.schemaVersion==='stuwy.unified-teaching.v5'){
    const example=(artifact as UnifiedPhase7TeachingArtifact).canonicalExample;
    return Boolean(example&&typeof example.family==='string'&&example.activity&&typeof example.expectedResult==='string');
  }
  if(artifact.schemaVersion==='stuwy.unified-teaching.v6'){
    const example=(artifact as UnifiedGeometryTeachingArtifact).canonicalExample;
    return Boolean(example&&typeof example.family==='string'&&typeof example.task==='string'&&example.activity?.kind==='geometry-interaction'&&typeof example.expectedResult==='string');
  }
  const example = (artifact as Extract<VersionedUnifiedTeachingArtifact, {schemaVersion:'stuwy.unified-teaching.v3'}>).canonicalExample;
  return Boolean(example && Array.isArray(example.values) && example.values.every(item => typeof item === 'string') && typeof example.result === 'string');
}

export function validateImportedUnifiedTeachingArtifact(value: unknown) {
  if (!isUnifiedTeachingArtifact(value)) return { artifact: null, issues: ['invalid UnifiedTeachingArtifact schema'] };
  if (value.schemaVersion === 'stuwy.unified-teaching.v2') return { artifact: value, issues: validateUnifiedFractionTeachingArtifact(value) };
  if (value.schemaVersion === 'stuwy.unified-teaching.v3') return { artifact: value, issues: validateUnifiedNumericTeachingArtifact(value) };
  if(value.schemaVersion==='stuwy.unified-teaching.v4')return {artifact:value,issues:validateUnifiedAdvancedFractionTeachingArtifact(value)};
  if(value.schemaVersion==='stuwy.unified-teaching.v5'){
    const activity=InteractiveActivitySchema.safeParse(value.canonicalExample.activity);
    if(!activity.success)return {artifact:value,issues:['phase 7 activity does not match an existing interactive activity schema']};
    return {artifact:value,issues:validateUnifiedPhase7TeachingArtifact(value)};
  }
  if(value.schemaVersion==='stuwy.unified-teaching.v6')return {artifact:value,issues:validateUnifiedGeometryTeachingArtifact(value)};
  const expression = value.canonicalExample.expression;
  const operands = expression.match(/^\s*(\d+)\s*×\s*(\d+)\s*$/);
  if (!operands) return { artifact: value, issues: ['only deterministic integer multiplication artifacts are currently supported'] };
  const left = Number(operands[1]);
  const right = Number(operands[2]);
  if (!Number.isSafeInteger(left) || !Number.isSafeInteger(right) || !Number.isSafeInteger(left * right)) {
    return { artifact: value, issues: ['canonical multiplication must use safe integer operands and result'] };
  }
  const engine = buildMultiplicationEngine(left, right);
  const issues = validateUnifiedTeachingArtifact(value, engine, expression);
  if (value.metadata.objectiveId !== undefined && value.metadata.objectiveId !== null && !value.metadata.objectiveId.trim()) {
    issues.push('learning objective ID must be a non-empty existing curriculum identifier or null');
  }
  return { artifact: value, issues: [...new Set(issues)] };
}

export function buildUnifiedArtifactDraft(value: unknown) {
  const checked = validateImportedUnifiedTeachingArtifact(value);
  if (!checked.artifact || checked.issues.length) return { draft: null, issues: checked.issues };
  const artifact = checked.artifact;
  const metadata = artifact.metadata;
  const signature = artifact.schemaVersion === 'stuwy.unified-teaching.v1'
    ? __reusableExampleLibraryTest.normalizeMathematicalSignature(artifact.canonicalExample.expression)
    : artifact.schemaVersion === 'stuwy.unified-teaching.v2'
      ? `fraction-v2:${artifact.canonicalExample.expression.replace(/\s/g, '').toLowerCase()}`
      : artifact.schemaVersion === 'stuwy.unified-teaching.v3'
        ? `numeric-v3:${artifact.canonicalExample.operation}:${artifact.canonicalExample.values.join('|')}`
        : artifact.schemaVersion === 'stuwy.unified-teaching.v4'
          ? `fraction-v4:${artifact.canonicalExample.operation}:${artifact.canonicalExample.values.join('|')}`
          : artifact.schemaVersion === 'stuwy.unified-teaching.v5'
            ? `phase7-v5:${artifact.canonicalExample.family}:${artifact.canonicalExample.expression.trim().replace(/\s+/g,'').toLowerCase()}`
            : `geometry-v6:${artifact.canonicalExample.family}:${artifact.canonicalExample.expression.trim().replace(/\s+/g,'').toLowerCase()}`;
  if (!signature) return { draft: null, issues: ['unsupported canonical expression'] };
  return {
    issues: [] as string[],
    draft: {
      example_signature: signature,
      exercise_family: artifact.schemaVersion === 'stuwy.unified-teaching.v1' ? 'multiplication' as const
        : artifact.schemaVersion === 'stuwy.unified-teaching.v5' ? artifact.canonicalExample.family
          : artifact.schemaVersion === 'stuwy.unified-teaching.v6' ? artifact.canonicalExample.family
            : artifact.canonicalExample.operation,
      teaching_method: metadata.teachingMethod,
      country_code: metadata.countryCode,
      curriculum_key: metadata.curriculum,
      curriculum_version: metadata.curriculumVersion,
      grade_level: metadata.schoolLevel,
      language: metadata.language,
      learning_objective_id: metadata.objectiveId ?? '',
      learning_objective: metadata.learningObjective,
      difficulty_band: metadata.difficultyBand,
      mathematical_convention: metadata.mathematicalConvention,
      artifact_schema_version: artifact.schemaVersion,
      artifact_kind: 'unified_teaching' as const,
      artifact,
      validation_status: 'technical_validated' as const,
      pedagogical_approved_at: null,
      pedagogical_approved_by: null,
      quality_score: 0,
      usage_count: 0,
    },
  };
}

