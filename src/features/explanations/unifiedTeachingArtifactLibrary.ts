import { supabase } from '@/integrations/supabase/client';
import { buildMultiplicationEngine } from '@/utils/unifiedMultiplicationEngine';
import { __reusableExampleLibraryTest } from '@/services/reusableExampleLibrary';
import {
  validateUnifiedTeachingArtifact,
  type UnifiedTeachingArtifact,
  type UnifiedTeachingArtifactMetadata,
} from './unifiedTeachingArtifact';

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

export function isUnifiedTeachingArtifact(value: unknown): value is UnifiedTeachingArtifact {
  if (!value || typeof value !== 'object') return false;
  const artifact = value as Partial<UnifiedTeachingArtifact>;
  const metadata = artifact.metadata as Partial<UnifiedTeachingArtifactMetadata> | undefined;
  const metadataStrings = ['countryCode', 'curriculum', 'curriculumVersion', 'schoolLevel', 'language', 'mathematicalConvention', 'teachingMethod', 'difficultyBand', 'learningObjective'] as const;
  return artifact.schemaVersion === 'stuwy.unified-teaching.v1'
    && typeof artifact.artifactId === 'string'
    && artifact.authoredWith === 'ChatGPT'
    && Boolean(metadata && typeof metadata === 'object' && metadataStrings.every(key => typeof metadata[key] === 'string')
      && (metadata.objectiveId == null || typeof metadata.objectiveId === 'string'))
    && Boolean(artifact.canonicalExample && artifact.canonicalExample.operation === 'multiplication'
      && typeof artifact.canonicalExample.expression === 'string'
      && Number.isSafeInteger(artifact.canonicalExample.left) && Number.isSafeInteger(artifact.canonicalExample.right))
    && Array.isArray(artifact.events)
    && artifact.events.every((event) => Boolean(event && typeof event.eventRef === 'string'
      && typeof event.explanation === 'string'
      && (event.question === undefined || typeof event.question === 'string')
      && (event.hints === undefined || (Array.isArray(event.hints) && event.hints.every(hint => typeof hint === 'string')))
      && (event.visualAid === undefined || Boolean(event.visualAid && ['description', 'array', 'place-value'].includes(event.visualAid.kind) && typeof event.visualAid.description === 'string'))
      && (event.remediation === undefined || Boolean(event.remediation && typeof event.remediation.incorrect === 'string'
        && ['tooLow', 'tooHigh', 'afterRepeatedErrors'].every(key => event.remediation?.[key as keyof typeof event.remediation] === undefined || typeof event.remediation[key as keyof typeof event.remediation] === 'string')))));
}

export function validateImportedUnifiedTeachingArtifact(value: unknown) {
  if (!isUnifiedTeachingArtifact(value)) return { artifact: null, issues: ['invalid UnifiedTeachingArtifact schema'] };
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
  const signature = __reusableExampleLibraryTest.normalizeMathematicalSignature(artifact.canonicalExample.expression);
  if (!signature) return { draft: null, issues: ['unsupported canonical expression'] };
  return {
    issues: [] as string[],
    draft: {
      example_signature: signature,
      exercise_family: 'multiplication' as const,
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
    || row.artifact_schema_version !== 'stuwy.unified-teaching.v1') return false;
  const checked = validateImportedUnifiedTeachingArtifact(row.artifact);
  if (checked.issues.length || !checked.artifact) return false;
  const artifact = checked.artifact;
  if (__reusableExampleLibraryTest.normalizeMathematicalSignature(artifact.canonicalExample.expression) !== row.example_signature
    || __reusableExampleLibraryTest.normalizeMathematicalSignature(artifact.canonicalExample.expression) === __reusableExampleLibraryTest.normalizeMathematicalSignature(originalExpression)) return false;
  const original = originalExpression.match(/^\s*(\d+)\s*×\s*(\d+)\s*$/);
  return !original || Number(original[1]) * Number(original[2]) !== artifact.canonicalExample.left * artifact.canonicalExample.right;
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
  if (!checked.artifact || checked.issues.length || !unifiedArtifactRowMatches({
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

export function resolveLibraryFirstExample(
  hit: { artifact: UnifiedTeachingArtifact } | null,
  safeFallbackExpression: string,
) {
  return hit?.artifact.canonicalExample.expression ?? safeFallbackExpression;
}

export function metadataForUnifiedArtifact(artifact: UnifiedTeachingArtifact): UnifiedArtifactLibraryMetadata {
  return { ...artifact.metadata, teachingMethod: artifact.metadata.teachingMethod, difficultyBand: artifact.metadata.difficultyBand };
}

export const __unifiedArtifactLibraryTest = { isUnifiedTeachingArtifact, validateImportedUnifiedTeachingArtifact, unifiedArtifactRowMatches };
