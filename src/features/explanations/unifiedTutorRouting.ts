import { analyzeExerciseProfile, generateProfileMatchedExample, validateExampleOperationType } from '@/utils/operationTypeDetector';
import { extractExpressionFromText } from '@/utils/mathStepper/parser';
import { buildPrototypeEngine, parsePrototypeExpression, validatePrototypeEngine } from '@/utils/unifiedArithmeticEngine';
import type { UnifiedExplainStudentContext } from '@/pages/dev/UnifiedExplainPrototypePage';
import { isExplanationDemoHost } from '@/features/explanation-v2/previewAccess';
import type { CurriculumSkillMatch } from '@/types/smart-learning';
import { canonicalTeachingGrade } from './adaptiveTeachingPolicy';

export const UNIFIED_TUTOR_EXPLAIN_FLAG = import.meta.env.VITE_UNIFIED_TUTOR_EXPLAIN_ENABLED === 'true';

export function isUnifiedTutorExplainEnabledFor(flag: boolean, hostname: string, isDev: boolean) {
  return flag && isExplanationDemoHost(hostname, isDev);
}

/** The current authored and deterministic student-facing copy is French. */
export function supportsUnifiedTutorLanguage(language: string) {
  return language.toLowerCase().startsWith('fr');
}

const normalizeCountryCode = (value?: string | null) => {
  const normalized = normalizedContextValue(value);
  return normalized === 'france' ? 'fr' : normalized;
};

const normalizeCurriculumText = (value?: string | null) => (value ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

export type TutorArithmeticOperation = 'addition' | 'subtraction' | 'multiplication' | 'division';

export function detectTutorArithmeticOperation(expression: string): TutorArithmeticOperation | null {
  try {
    const extracted = extractExpressionFromText(expression);
    if (!extracted) return null;
    const parsed = parsePrototypeExpression(extracted.replace(/\*/g, '×').replace(/-/g, '−').replace(/\//g, '÷'));
    return parsed.operation;
  } catch {
    return null;
  }
}

export type TopicCurriculumContext = {
  countryCode?: string | null;
  grade?: string | null;
  subject?: string | null;
};

export type TopicObjectiveResolutionReason =
  | 'topic_mismatch'
  | 'curriculum_context_mismatch'
  | 'unsupported_subject'
  | 'unsupported_expression'
  | 'no_operation_objective'
  | 'ambiguous_operation_objective';

export type TopicObjectiveResolution<T> = {
  objective: T | null;
  reason?: TopicObjectiveResolutionReason;
  candidateCount: number;
};

/** Resolve only an objective already linked to this topic and matching the actual operation. */
export function resolveUniqueTopicObjectiveForExpression<T extends { id: string; level?: string | null; text?: string | null; domain?: string | null; subdomain?: string | null }>(
  objectives: T[] | undefined,
  input: {
    topicId?: string | null;
    expectedTopicId?: string | null;
    grade?: string | null;
    countryCode?: string | null;
    topicContext?: TopicCurriculumContext | null;
    subject?: string | null;
    expression: string;
  },
): TopicObjectiveResolution<T> {
  if (!input.topicId || input.topicId !== input.expectedTopicId) {
    return { objective: null, reason: 'topic_mismatch', candidateCount: 0 };
  }
  const subject = normalizedContextValue(input.subject);
  const topicSubject = normalizedContextValue(input.topicContext?.subject);
  const isMath = /^(math|mathematics|mathematiques|maths)$/.test(subject);
  const topicIsMath = /^(math|mathematics|mathematiques|maths)$/.test(topicSubject);
  if (!isMath || !topicIsMath) {
    return { objective: null, reason: 'unsupported_subject', candidateCount: 0 };
  }
  if (
    !input.grade
    || !input.countryCode
    || normalizeCountryCode(input.countryCode) !== normalizeCountryCode(input.topicContext?.countryCode)
    || canonicalTeachingGrade(input.countryCode, input.grade) !== canonicalTeachingGrade(input.countryCode, input.topicContext?.grade)
  ) {
    return { objective: null, reason: 'curriculum_context_mismatch', candidateCount: 0 };
  }

  const operation = detectTutorArithmeticOperation(input.expression);
  if (!operation) return { objective: null, reason: 'unsupported_expression', candidateCount: 0 };

  const operationPatterns: Record<TutorArithmeticOperation, RegExp> = {
    addition: /\b(addition|additions|additionner|somme|sum)\b/,
    subtraction: /\b(soustraction|soustractions|soustraire|difference|differences|subtract)\b/,
    multiplication: /\b(multiplication|multiplications|multiplier|multiples|produit|products)\b/,
    division: /\b(division|divisions|diviser|divisions|quotient|divide)\b/,
  };
  const expression = extractExpressionFromText(input.expression) || input.expression;
  const hasDecimalOperand = /\d\s*[,.]\s*\d/.test(input.expression) || /\d\s*[,.]\s*\d/.test(expression);
  const gradeObjectives = (objectives ?? []).filter(objective =>
    canonicalTeachingGrade(input.countryCode, objective.level) === canonicalTeachingGrade(input.countryCode, input.grade),
  );
  const candidates = gradeObjectives.filter(objective => {
    const text = normalizeCurriculumText(`${objective.text ?? ''} ${objective.domain ?? ''} ${objective.subdomain ?? ''}`);
    if (!operationPatterns[operation].test(text)) return false;
    const isDecimalObjective = /\b(decimal|decimaux|decimale|decimales)\b/.test(text);
    if (isDecimalObjective !== hasDecimalOperand) return false;
    return true;
  });
  const unique = new Map(candidates.map(objective => [objective.id, objective]));
  if (unique.size === 1) return { objective: [...unique.values()][0], candidateCount: 1 };
  return {
    objective: null,
    reason: unique.size === 0 ? 'no_operation_objective' : 'ambiguous_operation_objective',
    candidateCount: unique.size,
  };
}

export type UnifiedTutorFallbackReason =
  | 'feature_flag_disabled'
  | 'preview_host_not_allowed'
  | 'language_not_supported'
  | 'interactive_practice_unavailable'
  | 'safe_similar_example_unavailable'
  | 'learner_missing'
  | 'country_missing'
  | 'grade_missing'
  | 'subject_missing'
  | 'topic_missing'
  | 'objective_missing'
  | TopicObjectiveResolutionReason
  | 'curriculum_skill_match_missing';

export type UnifiedTutorRendererFallbackReason = Exclude<UnifiedTutorFallbackReason,
  | 'topic_missing' | 'objective_missing' | 'curriculum_skill_match_missing'
  | TopicObjectiveResolutionReason
>;

/** Renderer safety is independent of curriculum/library/evidence availability. */
export function getUnifiedTutorRendererFallbackReasons(input: {
  flagEnabled: boolean;
  hostname: string;
  isDev: boolean;
  language: string;
  safeExampleAvailable: boolean;
  learnerId?: string | null;
  countryCode?: string | null;
  grade?: string | null;
  subject?: string | null;
}): UnifiedTutorRendererFallbackReason[] {
  const reasons: UnifiedTutorRendererFallbackReason[] = [];
  if (!input.flagEnabled) reasons.push('feature_flag_disabled');
  if (!isExplanationDemoHost(input.hostname, input.isDev)) reasons.push('preview_host_not_allowed');
  if (!supportsUnifiedTutorLanguage(input.language)) reasons.push('language_not_supported');
  if (!input.safeExampleAvailable) reasons.push('safe_similar_example_unavailable');
  if (!input.learnerId) reasons.push('learner_missing');
  if (!input.countryCode) reasons.push('country_missing');
  if (!input.grade) reasons.push('grade_missing');
  if (!input.subject || !/^(math|mathematics|mathematiques|maths)$/.test(normalizedContextValue(input.subject))) reasons.push('subject_missing');
  return [...new Set(reasons)];
}

/** Reason codes contain eligibility state only; never include learner identifiers or submitted text. */
export function getUnifiedTutorFallbackReasons(input: {
  flagEnabled: boolean;
  hostname: string;
  isDev: boolean;
  language: string;
  practiceAvailable: boolean;
  safeExampleAvailable: boolean;
  learnerId?: string | null;
  countryCode?: string | null;
  grade?: string | null;
  subject?: string | null;
  topicId?: string | null;
  objectiveId?: string | null;
  objectiveResolutionReason?: TopicObjectiveResolutionReason;
  skillMatchAvailable?: boolean;
}): UnifiedTutorFallbackReason[] {
  const reasons: UnifiedTutorFallbackReason[] = [];
  if (!input.flagEnabled) reasons.push('feature_flag_disabled');
  if (!isExplanationDemoHost(input.hostname, input.isDev)) reasons.push('preview_host_not_allowed');
  if (!supportsUnifiedTutorLanguage(input.language)) reasons.push('language_not_supported');
  if (!input.practiceAvailable) reasons.push('interactive_practice_unavailable');
  if (!input.safeExampleAvailable) reasons.push('safe_similar_example_unavailable');
  if (!input.learnerId) reasons.push('learner_missing');
  if (!input.countryCode) reasons.push('country_missing');
  if (!input.grade) reasons.push('grade_missing');
  if (!input.subject || !/^(math|mathematics|mathematiques|maths)$/.test(normalizedContextValue(input.subject))) reasons.push('subject_missing');
  if (!input.topicId) reasons.push('topic_missing');
  if (!input.objectiveId) {
    reasons.push(input.objectiveResolutionReason ?? (input.skillMatchAvailable === false ? 'curriculum_skill_match_missing' : 'objective_missing'));
  }
  return [...new Set(reasons)];
}

export function hasMinimumUnifiedStudentContext(context: UnifiedExplainStudentContext | null): context is UnifiedExplainStudentContext {
  return Boolean(context?.learnerId && context.countryCode && context.grade && context.subject && context.topicId && context.objectiveId);
}

export function hasMinimumUnifiedRendererContext(context: UnifiedExplainStudentContext | null): context is UnifiedExplainStudentContext {
  return Boolean(context?.learnerId && context.countryCode && context.grade && context.subject && context.language);
}

const normalizedContextValue = (value?: string | null) => (value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/\s+/g, '');

/** Use only a unique, high-confidence curriculum match with both authoritative IDs. */
export function selectUniqueTutorSkillMatch(
  matches: CurriculumSkillMatch[] | undefined,
  profile: { countryCode?: string | null; grade?: string | null; subject?: string | null; expression?: string | null },
): CurriculumSkillMatch | null {
  if (!matches?.length || !profile.countryCode || !profile.grade || !profile.subject) return null;
  const isMath = /^(math|mathematics|mathematiques)$/.test(normalizedContextValue(profile.subject));
  if (!isMath) return null;
  const operation = profile.expression ? detectTutorArithmeticOperation(profile.expression) : null;
  if (profile.expression && !operation) return null;
  const objectivePatterns: Record<TutorArithmeticOperation, RegExp> = {
    addition: /\b(addition|additionner|somme|sum)\b/,
    subtraction: /\b(soustraction|soustraire|difference|subtract)\b/,
    multiplication: /\b(multiplication|multiplications|multiplier|produit|products|multiply)\b/,
    division: /\b(division|divisions|diviser|quotient|divide)\b/,
  };
  const eligible = matches.filter(match =>
    (!operation || objectivePatterns[operation].test(normalizeCurriculumText(match.objectiveText)))
    && Boolean(match.topicId && match.objectiveId)
    && match.confidence >= 0.8
    && normalizeCountryCode(match.country) === normalizeCountryCode(profile.countryCode)
    && canonicalTeachingGrade(profile.countryCode, match.gradeLevel) === canonicalTeachingGrade(profile.countryCode, profile.grade)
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
