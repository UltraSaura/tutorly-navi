import { z } from 'zod';
import { InteractiveActivitySchema } from '@/features/explanation-v2/activityContract';
import { validateLessonV21 } from './lesson-v21-contract';

const base = { id: z.string().min(1) };
const answerTypeValues = ['multiple_choice', 'numeric', 'time', 'short_text', 'text', 'selection', 'ordering'] as const;
export const AnswerTypeSchema = z.enum(answerTypeValues);
export const VisualSchema = z.object({
  kind: z.enum(['clock','timeline','number_line','fraction_bar','fraction_circle','triangle','rectangle','circle','polygon','angle','symmetry','coordinate_plane','reference_grid','bar_chart','line_chart','geometric_solid','solid_section','measurement','unit_conversion','groups','comparison','part_whole','table','equation','diagram','sequence']),
  purpose: z.string().optional(), alt_text: z.string().optional(), data: z.unknown(),
});
export const ConceptKeyPointSchema = z.object({ label: z.string().min(1), text: z.string().min(1) });
export const PrerequisiteSchema = z.object({
  id: z.string().min(1),
  description: z.string().min(1),
  check_question: z.string().min(1),
  answer_type: AnswerTypeSchema,
  choices: z.array(z.string().min(1)).min(2).optional(),
  expected_answer: z.union([z.string().min(1), z.number()]),
  remediation_hint: z.string().min(1),
  visual: VisualSchema.optional(),
});
export type LessonPrerequisite = z.infer<typeof PrerequisiteSchema>;

export const LessonBlockSchema = z.discriminatedUnion('type', [
  z.object({ ...base, type: z.literal('interactive_activity'), activity: InteractiveActivitySchema }),
  z.object({ ...base, type: z.literal('hook'), title: z.string(), content: z.string() }),
  z.object({ ...base, type: z.literal('concept'), title: z.string(), content: z.string(), key_points: z.array(ConceptKeyPointSchema).min(1).max(6).optional(), takeaway: z.string().min(1).optional(), visual: VisualSchema.optional(), representation: z.string().optional() }),
  z.object({ ...base, type: z.literal('visual'), title: z.string(), content: z.string(), visual: VisualSchema }),
  z.object({ ...base, type: z.literal('prediction'), question: z.string(), choices: z.array(z.string()).min(2).optional(), correct_answer: z.unknown(), hint: z.string().optional(), hints: z.array(z.string()).default([]), success_feedback: z.string().optional(), error_feedback: z.string().optional(), explanation: z.string() }),
  z.object({ ...base, type: z.literal('guided_example'), context: z.string(), steps: z.array(z.object({ instruction: z.string(), representation: z.string().optional(), reason: z.string() })).min(1) }),
  z.object({ ...base, type: z.literal('student_try'), question: z.string(), answer_type: AnswerTypeSchema, choices: z.array(z.string()).optional(), correct_answer: z.unknown(), hints: z.array(z.string()).default([]), success_feedback: z.string(), error_feedback: z.string() }),
  z.object({ ...base, type: z.literal('feedback_checkpoint'), question: z.string(), answer_type: AnswerTypeSchema, choices: z.array(z.string()).optional(), correct_answer: z.unknown(), hints: z.array(z.string()).default([]), success_feedback: z.string(), error_feedback: z.string() }),
  z.object({ ...base, type: z.literal('contrast'), title: z.string(), left: z.string(), right: z.string(), explanation: z.string() }),
  z.object({ ...base, type: z.literal('rule'), title: z.string(), content: z.string(), representation: z.string().optional() }),
  z.object({ ...base, type: z.literal('worked_example'), context: z.string(), steps: z.array(z.union([z.string(), z.object({ instruction: z.string(), representation: z.string().optional(), reason: z.string() })])).min(1), conclusion: z.string() }),
  z.object({ ...base, type: z.literal('reflection'), question: z.string(), expected_idea: z.string() }),
  z.object({ ...base, type: z.literal('mastery_check'), hints: z.array(z.string()).default([]), questions: z.array(z.object({ id: z.string(), question: z.string(), answer_type: AnswerTypeSchema, choices: z.array(z.string()).optional(), correct_answer: z.unknown(), skill: z.string(), difficulty: z.union([z.string(), z.number()]), success_feedback: z.string(), error_feedback: z.string() })).min(1).max(4) }),
]);

export type LessonBlock = z.infer<typeof LessonBlockSchema>;

export const LessonV2Schema = z.object({
  version: z.literal('2.0'),
  lesson_goal: z.string(),
  success_criteria: z.array(z.string()).min(1).max(3),
  prerequisites: z.array(PrerequisiteSchema).min(1).max(4),
  sequence: z.array(LessonBlockSchema).min(1),
  misconceptions: z.array(z.object({ id: z.string(), description: z.string(), detect_if: z.string(), feedback: z.string(), remediation_strategy: z.string() })),
  mastery: z.object({ skills: z.array(z.string()), threshold: z.number().min(0).max(1) }),
});

export type LessonV2 = z.infer<typeof LessonV2Schema>;

const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** IDs are player-state and analytics keys, so they must be unique within a V2 lesson. */
function hasUniqueInteractiveIdentities(lesson: LessonV2): boolean {
  if (!lesson.sequence.some((block) => block.type === 'interactive_activity')) return true;
  const blockIds = new Set<string>();
  const activityIds = new Set<string>();
  for (const block of lesson.sequence) {
    if (blockIds.has(block.id)) return false;
    blockIds.add(block.id);
    if (block.type === 'interactive_activity') {
      if (activityIds.has(block.activity.id)) return false;
      activityIds.add(block.activity.id);
    }
  }
  return true;
}

export type LessonV21 = {
  version: '2.1'; topic_goal: string; levels: LessonLevelV21[];
};
export type LessonLevelV21 = {
  id: string; level_number: number; title: string; purpose: string; difficulty: string;
  objective_ids: string[];
  lesson: {
    lesson_goal: string; success_criteria: string[]; prerequisites: LessonPrerequisite[];
    sequence: LessonBlock[]; misconceptions: LessonV2['misconceptions'];
    mastery: { skills: string[]; threshold: number };
  };
};

// Runtime validity is owned exclusively by validateLessonV21. This schema is
// a typed Zod adapter and cannot introduce a second, stricter contract.
export const LessonLevelV21Schema = z.custom<LessonLevelV21>((value) => validateLessonV21({ version: '2.1', topic_goal: 'adapter', levels: [value] }).success);
export const LessonV21Schema = z.custom<LessonV21>((value) => validateLessonV21(value).success);

export function parseLessonContent(value: unknown): LessonV2 | null {
  const result = LessonV2Schema.safeParse(value);
  if (result.success) return hasUniqueInteractiveIdentities(result.data) ? result.data : null;
  // AI providers may add harmless block-specific fields or vary scalar
  // representations (for example difficulty 1 vs "1"). Keep the required
  // V2 envelope strict while normalizing those compatible representations so
  // a valid persisted lesson can never fall through to the legacy blank shell.
  if (isRecord(value)) {
    const candidate = value;
    const sequence = candidate.sequence;
    const candidateMastery = candidate.mastery;
    if (candidate.version === '2.0'
      && typeof candidate.lesson_goal === 'string'
      && Array.isArray(candidate.success_criteria)
      && Array.isArray(candidate.prerequisites)
      && Array.isArray(sequence) && sequence.length > 0
      && Array.isArray(candidate.misconceptions)
      && isRecord(candidateMastery)) {
      const normalized = {
        ...candidate,
        sequence: sequence.map((block, index) => isRecord(block)
          ? { ...block, id: typeof block.id === 'string' && block.id.trim() ? block.id : `block-${index + 1}` }
          : block),
        mastery: { ...candidateMastery, threshold: Number(candidateMastery.threshold ?? 0.8) },
      };
      const retry = LessonV2Schema.safeParse(normalized);
      if (retry.success) return hasUniqueInteractiveIdentities(retry.data) ? retry.data : null;
      if (import.meta.env?.DEV) console.debug('[LessonV2] compatible payload rejected', retry.error.issues);
    }
  }
  if (import.meta.env?.DEV) console.debug('[LessonV2] invalid lesson payload', result.error.issues);
  return null;
}

export function parseLessonV21(value: unknown): LessonV21 | null {
  const contract = validateLessonV21(value);
  if (contract.success) return value as LessonV21;
  const stagingContract = validateLessonV21(value, { prerequisiteFormat: 'staging' });
  return stagingContract.success ? value as LessonV21 : null;
}
