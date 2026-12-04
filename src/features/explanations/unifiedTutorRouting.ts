import { analyzeExerciseProfile, generateProfileMatchedExample, validateExampleOperationType } from '@/utils/operationTypeDetector';
import { extractExpressionFromText } from '@/utils/mathStepper/parser';
import { buildPrototypeEngine, parsePrototypeExpression, validatePrototypeEngine } from '@/utils/unifiedArithmeticEngine';
import type { UnifiedExplainStudentContext } from '@/pages/dev/UnifiedExplainPrototypePage';
import { isExplanationDemoHost } from '@/features/explanation-v2/previewAccess';
import type { CurriculumSkillMatch } from '@/types/smart-learning';

export const UNIFIED_TUTOR_EXPLAIN_FLAG = import.meta.env.VITE_UNIFIED_TUTOR_EXPLAIN_ENABLED === 'true';

export function isUnifiedTutorExplainEnabledFor(flag: boolean, hostname: string, isDev: boolean) {
  return flag && isExplanationDemoHost(hostname, isDev);
}

/** The current authored and deterministic student-facing copy is French. */
export function supportsUnifiedTutorLanguage(language: string) {
  return language.toLowerCase().startsWith('fr');
}

export function hasMinimumUnifiedStudentContext(context: UnifiedExplainStudentContext | null): context is UnifiedExplainStudentContext {
  return Boolean(context?.learnerId && context.countryCode && context.grade && context.subject && context.topicId && context.objectiveId);
}

const normalizedContextValue = (value?: string | null) => (value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/\s+/g, '');

/** Use only a unique, high-confidence curriculum match with both authoritative IDs. */
export function selectUniqueTutorSkillMatch(
  matches: CurriculumSkillMatch[] | undefined,
  profile: { countryCode?: string | null; grade?: string | null; subject?: string | null },
): CurriculumSkillMatch | null {
  if (!matches?.length || !profile.countryCode || !profile.grade || !profile.subject) return null;
  const isMath = /^(math|mathematics|mathematiques)$/.test(normalizedContextValue(profile.subject));
  if (!isMath) return null;
  const eligible = matches.filter(match =>
    Boolean(match.topicId && match.objectiveId)
    && match.confidence >= 0.8
    && normalizedContextValue(match.country) === normalizedContextValue(profile.countryCode)
    && normalizedContextValue(match.gradeLevel) === normalizedContextValue(profile.grade)
    && /^(math|mathematics|mathematiques)$/.test(normalizedContextValue(match.subject))
  );
  const unique = new Map(eligible.map(match => [`${match.topicId}:${match.objectiveId}`, match]));
  return unique.size === 1 ? [...unique.values()][0] : null;
}

/** A simple homework topic can resolve an objective only when exactly one linked objective applies to the learner's grade. */
export function selectUniqueTopicObjective<T extends { id: string; level?: string | null }>(
  objectives: T[] | undefined,
  input: { topicId?: string | null; expectedTopicId?: string | null; grade?: string | null },
): T | null {
  if (!input.topicId || input.topicId !== input.expectedTopicId || !input.grade) return null;
  const applicable = (objectives ?? []).filter(objective => normalizedContextValue(objective.level) === normalizedContextValue(input.grade));
  const unique = new Map(applicable.map(objective => [objective.id, objective]));
  return unique.size === 1 ? [...unique.values()][0] : null;
}

export function isUnifiedTutorExplainEnabled(hostname = typeof window === 'undefined' ? '' : window.location.hostname, isDev = import.meta.env.DEV) {
  return isUnifiedTutorExplainEnabledFor(UNIFIED_TUTOR_EXPLAIN_FLAG, hostname, isDev);
}

const arithmeticResult = (operation: string, left: number, right: number) => {
  if (operation === 'addition') return left + right;
  if (operation === 'subtraction') return left - right;
  if (operation === 'multiplication') return left * right;
  return Math.floor(left / right);
};

/** Use the existing selected similar example when safe; otherwise derive a profile-matched one. */
export function resolveUnifiedSimilarExample(originalText: string, selectedText: string): string | null {
  const originalExpression = extractExpressionFromText(originalText);
  if (!originalExpression) return null;

  let original: ReturnType<typeof parsePrototypeExpression>;
  try { original = parsePrototypeExpression(originalExpression.replace(/\*/g, '×').replace(/-/g, '−').replace(/\//g, '÷')); }
  catch { return null; }
  if (![original.left, original.right].every(value => Number.isSafeInteger(value) && value >= 0)) return null;
  if (original.operation === 'division' && original.right === 0) return null;
  if (original.operation === 'subtraction' && original.left < original.right) return null;
  const originalResult = arithmeticResult(original.operation, original.left, original.right);
  if (!Number.isSafeInteger(originalResult)) return null;
  const profile = analyzeExerciseProfile(originalExpression);
  const candidates = [selectedText, generateProfileMatchedExample(profile)];

  for (const candidateText of candidates) {
    const expression = extractExpressionFromText(candidateText);
    if (!expression || !validateExampleOperationType(originalExpression, expression).isValid) continue;
    try {
      const parsed = parsePrototypeExpression(expression.replace(/\*/g, '×').replace(/-/g, '−').replace(/\//g, '÷'));
      if (parsed.operation !== original.operation || (parsed.left === original.left && parsed.right === original.right)) continue;
      if (![parsed.left, parsed.right].every(value => Number.isSafeInteger(value) && value >= 0)) continue;
      if (parsed.operation === 'subtraction' && parsed.left < parsed.right) continue;
      if (parsed.operation === 'division' && parsed.right === 0) continue;
      const candidateResult = arithmeticResult(parsed.operation, parsed.left, parsed.right);
      if (!Number.isSafeInteger(candidateResult) || candidateResult === originalResult) continue;
      const engine = buildPrototypeEngine(parsed.operation, parsed.left, parsed.right);
      if (validatePrototypeEngine(engine).length) continue;
      return `${parsed.left} ${parsed.operation === 'addition' ? '+' : parsed.operation === 'subtraction' ? '−' : parsed.operation === 'multiplication' ? '×' : '÷'} ${parsed.right}`;
    } catch { /* Try the deterministic profile-matched fallback. */ }
  }
  return null;
}

export function buildUnifiedStudentContext(input: {
  learnerId?: string | null;
  countryCode?: string;
  curriculum?: string;
  curriculumVersion?: string;
  grade?: string | null;
  language: string;
  subject?: string;
  objective?: string;
  objectiveId?: string;
  topicId?: string;
  learningObjective?: string;
  teachingMethod?: string;
  mathematicalConvention?: string;
  difficultyBand?: string;
  prerequisites?: string[];
  previousAttempts?: number[];
}): UnifiedExplainStudentContext | null {
  if (!input.learnerId) return null;
  return {
    learnerId: input.learnerId,
    countryCode: input.countryCode,
    curriculum: input.curriculum,
    curriculumVersion: input.curriculumVersion,
    grade: input.grade || undefined,
    language: input.language === 'en' ? 'en' : 'fr',
    subject: input.subject,
    objective: input.objective,
    objectiveId: input.objectiveId,
    topicId: input.topicId,
    learningObjective: input.learningObjective,
    teachingMethod: input.teachingMethod,
    mathematicalConvention: input.mathematicalConvention,
    difficultyBand: input.difficultyBand,
    prerequisites: input.prerequisites,
    previousAttempts: input.previousAttempts,
  };
}

export function canonicalArithmeticExpression(expression: string): string {
  const parsed = parsePrototypeExpression(expression.trim().replace(/\*/g, '×').replace(/-/g, '−').replace(/\//g, '÷'));
  return `${parsed.left} ${parsed.operation === 'addition' ? '+' : parsed.operation === 'subtraction' ? '−' : parsed.operation === 'multiplication' ? '×' : '÷'} ${parsed.right}`;
}
