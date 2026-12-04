import { supabase } from '@/integrations/supabase/client';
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
import { validateUnifiedPhase7TeachingArtifact, phase7ArtifactMatchesOriginal } from './unifiedPhase7Artifact';
import { validateUnifiedGeometryTeachingArtifact, geometryArtifactMatchesOriginal, geometryArtifactFamilyForTask } from './unifiedGeometryArtifact';
import { buildFractionAdditionEngine, parseFractionAdditionExpression } from './unifiedFractionEngine';
import { buildUnifiedNumberTask, parseUnifiedNumberExpression } from './unifiedNumberEngine';
import { buildUnifiedFractionTask, parseUnifiedFractionExpression } from './unifiedFractionOperations';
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
  status: 'valid' | 'rejected' | 'duplicate' | 'imported' | 'failed';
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

export function unifiedArtifactRowMatches(row: UnifiedArtifactLibraryRow, metadata: UnifiedArtifactLibraryMetadata, originalExpression: string) {
  if (row.artifact_kind !== 'unified_teaching' || row.validation_status !== 'approved') return false;
  if (row.country_code !== metadata.countryCode
    || row.curriculum_key !== metadata.curriculum
    || row.curriculum_version !== metadata.curriculumVersion
    || row.grade_level !== metadata.schoolLevel
    || row.language !== metadata.language
    || row.learning_objective_id !== (metadata.objectiveId ?? '')
    || row.learning_objective !== metadata.learningObjective
    || row.teaching_method !== metadata.teachingMethod
    || row.mathematical_convention !== metadata.mathematicalConvention
    || row.difficulty_band !== metadata.difficultyBand
    || row.artifact_schema_version !== (row.artifact as { schemaVersion?: string })?.schemaVersion) return false;
  const checked = validateImportedUnifiedTeachingArtifact(row.artifact);
  if (checked.issues.length || !checked.artifact) return false;
  const artifact = checked.artifact;
  const artifactMetadata = artifact.metadata;
  if (artifactMetadata.countryCode !== row.country_code || artifactMetadata.curriculum !== row.curriculum_key
    || artifactMetadata.curriculumVersion !== row.curriculum_version || artifactMetadata.schoolLevel !== row.grade_level
    || artifactMetadata.language !== row.language || (artifactMetadata.objectiveId ?? '') !== row.learning_objective_id
    || artifactMetadata.learningObjective !== row.learning_objective || artifactMetadata.teachingMethod !== row.teaching_method
    || artifactMetadata.mathematicalConvention !== row.mathematical_convention || artifactMetadata.difficultyBand !== row.difficulty_band) return false;
  const built = buildUnifiedArtifactDraft(artifact).draft;
  if (!built || built.example_signature !== row.example_signature) return false;
  const normalize = (value: string) => value.replace(/[\s,]/g, '').toLowerCase();
  if (normalize(artifact.canonicalExample.expression) === normalize(originalExpression)) return false;
  if (artifact.schemaVersion === 'stuwy.unified-teaching.v1') {
    const original = originalExpression.match(/^\s*(\d+)\s*(?:×|\*|[xX])\s*(\d+)\s*$/);
    return !original || Number(original[1]) * Number(original[2]) !== artifact.canonicalExample.left * artifact.canonicalExample.right;
  }
  if (artifact.schemaVersion === 'stuwy.unified-teaching.v2') {
    const original = parseFractionAdditionExpression(originalExpression);
    if (!original) return false;
    const example = parseFractionAdditionExpression(artifact.canonicalExample.expression);
    if (!example) return false;
    const originalResult = buildFractionAdditionEngine(original).total;
    const exampleResult = buildFractionAdditionEngine(example).total;
    return originalResult.numerator * exampleResult.denominator !== exampleResult.numerator * originalResult.denominator;
  }
  if(artifact.schemaVersion==='stuwy.unified-teaching.v4'){
    const original=parseUnifiedFractionExpression(originalExpression);if(!original)return true;
    try{return buildUnifiedFractionTask(original).result!==artifact.canonicalExample.result;}catch{return false;}
  }
  if(artifact.schemaVersion==='stuwy.unified-teaching.v5')return phase7ArtifactMatchesOriginal(artifact,originalExpression);
  if(artifact.schemaVersion==='stuwy.unified-teaching.v6')return geometryArtifactMatchesOriginal(artifact,originalExpression);
  const original = parseUnifiedNumberExpression(originalExpression);
  if (!original) return true;
  try { return buildUnifiedNumberTask(original).result !== artifact.canonicalExample.result; } catch { return false; }
}

export async function retrieveApprovedUnifiedTeachingArtifact(input: {
  learnerId: string;
  originalExpression: string;
  language: 'fr' | 'en';
  topicId?: string;
  objectiveId?: string;
}): Promise<{ artifact: UnifiedTeachingArtifact; metadata: UnifiedArtifactLibraryMetadata } | null> {
  const { data, error } = await supabase.functions.invoke('ai-chat', {
    body: {
      requestMode: 'unifiedTeachingArtifactLookup',
      language: input.language,
      learnerId: input.learnerId,
      originalExpression: input.originalExpression,
      topicId: input.topicId,
      objectiveId: input.objectiveId,
    },
  });
  if (error || !data || data.unifiedTeachingArtifactUnavailable) return null;
  const resolvedMetadata = data.resolvedMetadata as UnifiedArtifactLibraryMetadata | undefined;
  if (!resolvedMetadata || resolvedMetadata.language !== input.language) return null;
  const checked = validateImportedUnifiedTeachingArtifact(data.artifact);
  if (!checked.artifact || checked.artifact.schemaVersion !== 'stuwy.unified-teaching.v1' || checked.issues.length || !unifiedArtifactRowMatches({
    ...data.metadata,
    id: data.id,
    artifact: checked.artifact,
    artifact_kind: 'unified_teaching',
    validation_status: 'approved',
    quality_score: data.qualityScore ?? 0,
    usage_count: data.usageCount ?? 0,
  } as UnifiedArtifactLibraryRow, resolvedMetadata, input.originalExpression)) return null;
  return { artifact: checked.artifact, metadata: resolvedMetadata };
}

export type ApprovedFractionAdditionArtifact = Extract<VersionedUnifiedTeachingArtifact, { schemaVersion: 'stuwy.unified-teaching.v2' }>;

export async function retrieveApprovedUnifiedFractionAdditionArtifact(input: {
  learnerId: string;
  originalExpression: string;
  language: 'fr' | 'en';
  topicId: string;
  objectiveId?: string;
}): Promise<{ artifact: ApprovedFractionAdditionArtifact; metadata: UnifiedArtifactLibraryMetadata } | null> {
  const { data, error } = await supabase.functions.invoke('ai-chat', {
    body: {
      requestMode: 'unifiedTeachingArtifactLookup',
      language: input.language,
      learnerId: input.learnerId,
      originalExpression: input.originalExpression,
      topicId: input.topicId,
      objectiveId: input.objectiveId,
    },
  });
  if (error || !data || data.unifiedTeachingArtifactUnavailable || data.providerCalls !== 0) return null;
  const metadata = data.resolvedMetadata as UnifiedArtifactLibraryMetadata | undefined;
  if (!metadata || metadata.language !== input.language || (input.objectiveId && metadata.objectiveId !== input.objectiveId)) return null;
  const checked = validateImportedUnifiedTeachingArtifact(data.artifact);
  if (!checked.artifact || checked.artifact.schemaVersion !== 'stuwy.unified-teaching.v2' || checked.issues.length) return null;
  const row = {
    ...data.metadata,
    id: data.id,
    artifact: checked.artifact,
    artifact_kind: 'unified_teaching' as const,
    validation_status: 'approved' as const,
    quality_score: data.qualityScore ?? 0,
    usage_count: data.usageCount ?? 0,
  } as UnifiedArtifactLibraryRow;
  return unifiedArtifactRowMatches(row, metadata, input.originalExpression)
    ? { artifact: checked.artifact, metadata }
    : null;
}

/** Provider-free cache lookup for v3 numerical artifacts; student context is resolved server-side. */
export async function retrieveApprovedUnifiedNumericTeachingArtifact(input: {
  learnerId: string;
  originalExpression: string;
  language: 'fr' | 'en';
  topicId: string;
  objectiveId: string;
}): Promise<{ artifact: UnifiedNumericTeachingArtifact; metadata: UnifiedArtifactLibraryMetadata } | null> {
  const { data, error } = await supabase.functions.invoke('ai-chat', {
    body: {
      requestMode: 'unifiedNumericTeachingArtifactLookup',
      language: input.language,
      learnerId: input.learnerId,
      originalExpression: input.originalExpression,
      topicId: input.topicId,
      objectiveId: input.objectiveId,
    },
  });
  if (error || !data || data.unifiedTeachingArtifactUnavailable) return null;
  const checked = validateImportedUnifiedTeachingArtifact(data.artifact);
  if (!checked.artifact || checked.artifact.schemaVersion !== 'stuwy.unified-teaching.v3' || checked.issues.length) return null;
  const metadata = data.resolvedMetadata as UnifiedArtifactLibraryMetadata | undefined;
  if (!metadata || metadata.language !== input.language) return null;
  const row = { ...data.metadata, id: data.id, artifact: checked.artifact, artifact_kind: 'unified_teaching', validation_status: 'approved', quality_score: data.qualityScore ?? 0, usage_count: data.usageCount ?? 0 } as UnifiedArtifactLibraryRow;
  return unifiedArtifactRowMatches(row, metadata, input.originalExpression) ? { artifact: checked.artifact, metadata } : null;
}

/** Cache-only v4 fraction lookup; identity and curriculum are resolved by ai-chat. */
export async function retrieveApprovedUnifiedAdvancedFractionTeachingArtifact(input:{learnerId:string;originalExpression:string;language:'fr'|'en';topicId:string;objectiveId?:string}){
  const {data,error}=await supabase.functions.invoke('ai-chat',{body:{requestMode:'unifiedAdvancedFractionTeachingArtifactLookup',language:input.language,learnerId:input.learnerId,originalExpression:input.originalExpression,topicId:input.topicId,objectiveId:input.objectiveId}});
  if(error||!data||data.unifiedTeachingArtifactUnavailable)return null;
  const checked=validateImportedUnifiedTeachingArtifact(data.artifact);
  if(!checked.artifact||checked.artifact.schemaVersion!=='stuwy.unified-teaching.v4'||checked.issues.length)return null;
  const metadata=data.resolvedMetadata as UnifiedArtifactLibraryMetadata|undefined;if(!metadata||metadata.language!==input.language)return null;
  const row={...data.metadata,id:data.id,artifact:checked.artifact,artifact_kind:'unified_teaching',validation_status:'approved',quality_score:data.qualityScore??0,usage_count:data.usageCount??0} as UnifiedArtifactLibraryRow;
  return unifiedArtifactRowMatches(row,metadata,input.originalExpression)?{artifact:checked.artifact,metadata}:null;
}

/** Cache-only v5 lookup; the Edge Function resolves learner, curriculum and objective authorization. */
export async function retrieveApprovedUnifiedPhase7TeachingArtifact(input:{learnerId:string;originalExpression:string;language:'fr'|'en';topicId:string;objectiveId:string}){
  const {data,error}=await supabase.functions.invoke('ai-chat',{body:{requestMode:'unifiedPhase7TeachingArtifactLookup',learnerId:input.learnerId,originalExpression:input.originalExpression,language:input.language,topicId:input.topicId,objectiveId:input.objectiveId}});
  if(error||!data||data.unifiedTeachingArtifactUnavailable)return null;
  const checked=validateImportedUnifiedTeachingArtifact(data.artifact);
  if(!checked.artifact||checked.artifact.schemaVersion!=='stuwy.unified-teaching.v5'||checked.issues.length)return null;
  const metadata=data.resolvedMetadata as UnifiedArtifactLibraryMetadata|undefined;if(!metadata||metadata.language!==input.language)return null;
  const row={...data.metadata,id:data.id,artifact:checked.artifact,artifact_kind:'unified_teaching',validation_status:'approved',quality_score:data.qualityScore??0,usage_count:data.usageCount??0} as UnifiedArtifactLibraryRow;
  return unifiedArtifactRowMatches(row,metadata,input.originalExpression)?{artifact:checked.artifact,metadata}:null;
}

/** Cache-only v6 geometry lookup. Curriculum ownership is resolved and checked in ai-chat. */
export async function retrieveApprovedUnifiedGeometryTeachingArtifact(input:{learnerId:string;originalExpression:string;language:'fr'|'en';topicId:string;objectiveId:string}){
  const {data,error}=await supabase.functions.invoke('ai-chat',{body:{requestMode:'unifiedGeometryTeachingArtifactLookup',learnerId:input.learnerId,originalExpression:input.originalExpression,language:input.language,topicId:input.topicId,objectiveId:input.objectiveId}});
  if(error||!data||data.unifiedTeachingArtifactUnavailable)return null;
  const checked=validateImportedUnifiedTeachingArtifact(data.artifact);
  if(!checked.artifact||checked.artifact.schemaVersion!=='stuwy.unified-teaching.v6'||checked.issues.length)return null;
  const metadata=data.resolvedMetadata as UnifiedArtifactLibraryMetadata|undefined;if(!metadata||metadata.language!==input.language)return null;
  const row={...data.metadata,id:data.id,artifact:checked.artifact,artifact_kind:'unified_teaching',validation_status:'approved',quality_score:data.qualityScore??0,usage_count:data.usageCount??0} as UnifiedArtifactLibraryRow;
  return unifiedArtifactRowMatches(row,metadata,input.originalExpression)?{artifact:checked.artifact as UnifiedGeometryTeachingArtifact,metadata}:null;
}

export function resolveLibraryFirstExample(
  hit: { artifact: { canonicalExample: { expression: string } } } | null,
  safeFallbackExpression: string,
) {
  return hit?.artifact.canonicalExample.expression ?? safeFallbackExpression;
}

export function metadataForUnifiedArtifact(artifact: UnifiedTeachingArtifact): UnifiedArtifactLibraryMetadata {
  return { ...artifact.metadata, teachingMethod: artifact.metadata.teachingMethod, difficultyBand: artifact.metadata.difficultyBand };
}

export const __unifiedArtifactLibraryTest = { isUnifiedTeachingArtifact, validateImportedUnifiedTeachingArtifact, unifiedArtifactRowMatches };
