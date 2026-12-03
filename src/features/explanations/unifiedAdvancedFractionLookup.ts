import { buildUnifiedFractionTask, parseUnifiedFractionExpression } from './unifiedFractionOperations';

type UnifiedAdvancedFractionTeachingArtifact = {
  schemaVersion: string;
  authoredWith: string;
  canonicalExample: { operation: string; expression: string; values: number[]; result: string; expectedAnswer: string };
  events: Array<{ eventRef: string; explanation: string; question?: string; [key: string]: unknown }>;
  metadata: Record<string, unknown>;
};
type ResolvedMetadata = {
  countryCode: string; curriculum: string; curriculumVersion: string; schoolLevel: string; language: string;
  objectiveId?: string | null; learningObjective: string; teachingMethod: string; mathematicalConvention: string; difficultyBand: string;
};

export type ApprovedAdvancedFractionRow = {
  id: string;
  artifact: unknown;
  artifact_kind: string;
  artifact_schema_version: string;
  validation_status: string;
  example_signature: string;
  country_code: string;
  curriculum_key: string;
  curriculum_version: string;
  grade_level: string;
  language: string;
  learning_objective_id: string;
  learning_objective: string;
  teaching_method: string;
  mathematical_convention: string;
  difficulty_band: string;
};

const normalized = (value: string) => value.replace(/\s+/g, '').toLocaleLowerCase('en');

/** Fail-closed validation shared by the edge lookup tests and runtime. */
export function isCompatibleApprovedAdvancedFractionRow(
  row: ApprovedAdvancedFractionRow,
  metadata: ResolvedMetadata,
  original: ReturnType<typeof buildUnifiedFractionTask>,
): row is ApprovedAdvancedFractionRow & { artifact: UnifiedAdvancedFractionTeachingArtifact } {
  if (row.artifact_kind !== 'unified_teaching' || row.validation_status !== 'approved'
    || row.artifact_schema_version !== 'stuwy.unified-teaching.v4') return false;
  if (row.country_code !== metadata.countryCode || row.curriculum_key !== metadata.curriculum
    || row.curriculum_version !== metadata.curriculumVersion || row.grade_level !== metadata.schoolLevel
    || row.language !== metadata.language || row.learning_objective_id !== (metadata.objectiveId ?? '')
    || row.learning_objective !== metadata.learningObjective || row.teaching_method !== metadata.teachingMethod
    || row.mathematical_convention !== metadata.mathematicalConvention || row.difficulty_band !== metadata.difficultyBand) return false;
  const artifact = row.artifact as UnifiedAdvancedFractionTeachingArtifact | null;
  if (!artifact || artifact.schemaVersion !== row.artifact_schema_version || artifact.authoredWith !== 'ChatGPT'
    || !Array.isArray(artifact.events) || artifact.events.length !== 4) return false;
  const refs = ['fraction:advanced:intro','fraction:advanced:checkpoint','fraction:advanced:verify','fraction:advanced:complete'];
  if (new Set(artifact.events.map(event => event.eventRef)).size !== refs.length
    || refs.some(ref => !artifact.events.some(event => event.eventRef === ref && typeof event.explanation === 'string'
      && event.explanation.trim() && !/\b(?:undefined|null|NaN)\b|\{\{[^}]+\}\}|\$\{[^}]+\}/i.test(JSON.stringify(event))))
    || !artifact.events.find(event => event.eventRef === 'fraction:advanced:checkpoint')?.question?.trim()) return false;
  const example = artifact.canonicalExample;
  if (row.example_signature !== `fraction-v4:${example.operation}:${example.values.join('|')}`
    || example.operation !== original.operation
    || normalized(example.expression) === normalized(original.expression)
    || example.result === original.result) return false;
  const parsed = parseUnifiedFractionExpression(example.expression);
  if (!parsed) return false;
  try {
    const rebuilt = buildUnifiedFractionTask(parsed);
    return rebuilt.operation === example.operation && rebuilt.expression === example.expression
      && rebuilt.result === example.result && rebuilt.expectedAnswer === example.expectedAnswer
      && rebuilt.values.length === example.values.length
      && rebuilt.values.every((value, index) => value === example.values[index]);
  } catch {
    return false;
  }
}
