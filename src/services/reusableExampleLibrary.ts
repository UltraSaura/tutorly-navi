import type { GroupedRetryPractice } from '@/types/chat';
import { detectOperationType, type OperationType } from '@/utils/operationTypeDetector';

export type ReusableExampleMetadata = {
  sourceSignature: string | null;
  exerciseFamily: OperationType;
  gradeLevel: string;
  countryCode: string;
  curriculumKey: string;
  language: 'en' | 'fr';
  difficultyBand: string;
  teachingMethod: string;
};

export type ReusableExampleRecord = ReusableExampleMetadata & {
  id: string;
  exampleSignature: string;
  artifact: GroupedRetryPractice;
  validationStatus: 'technical_validated' | 'approved';
  usageCount: number;
  qualityScore: number;
};

const finiteNumber = (value: string) => {
  const parsed = Number(value.replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : null;
};

/**
 * Returns a conservative signature for the first supported mathematical
 * expression. Unsupported structures return null and are never reused by
 * collision-sensitive matching.
 */
export function normalizeMathematicalSignature(value: string): string | null {
  const match = value.replace(/[×xX]/g, '*').replace(/[÷]/g, '/').match(/(?:^|\s|\()([+-]?\d+(?:[.,]\d+)?)\s*([+\-*/])\s*([+-]?\d+(?:[.,]\d+)?)(?=\s|=|\)|$)/);
  if (!match) return null;
  const leftValue = finiteNumber(match[1]);
  const rightValue = finiteNumber(match[3]);
  if (leftValue === null || rightValue === null) return null;
  const left = String(leftValue);
  const right = String(rightValue);
  const operator = match[2];
  if (operator === '*' || operator === '+') return [left, right].sort().join(operator);
  return `${left}${operator}${right}`;
}

export function hasOriginalHomeworkCollision(sourceSignature: string | null, exampleSignature: string | null) {
  return Boolean(sourceSignature && exampleSignature && sourceSignature === exampleSignature);
}

export function isReusableExampleSuitable(
  candidate: Pick<ReusableExampleRecord, 'sourceSignature' | 'exampleSignature' | 'exerciseFamily' | 'gradeLevel' | 'countryCode' | 'curriculumKey' | 'language' | 'difficultyBand' | 'teachingMethod' | 'validationStatus'>,
  request: ReusableExampleMetadata,
) {
  return candidate.validationStatus === 'technical_validated' || candidate.validationStatus === 'approved'
    ? candidate.exerciseFamily === request.exerciseFamily
      && candidate.gradeLevel === request.gradeLevel
      && candidate.countryCode === request.countryCode
      && candidate.curriculumKey === request.curriculumKey
      && candidate.language === request.language
      && candidate.difficultyBand === request.difficultyBand
      && candidate.teachingMethod === request.teachingMethod
      && !hasOriginalHomeworkCollision(request.sourceSignature, candidate.exampleSignature)
      && Boolean(candidate.exampleSignature)
    : false;
}

function evaluateEquation(value: string) {
  const match = value.replace(/[×xX]/g, '*').replace(/[÷]/g, '/').match(/^\s*([+-]?\d+(?:[.,]\d+)?)\s*([+\-*/])\s*([+-]?\d+(?:[.,]\d+)?)\s*=\s*([+-]?\d+(?:[.,]\d+)?)\s*$/);
  if (!match) return false;
  const left = finiteNumber(match[1]);
  const right = finiteNumber(match[3]);
  const expected = finiteNumber(match[4]);
  if (left === null || right === null || expected === null || (match[2] === '/' && right === 0)) return false;
  const actual = match[2] === '+' ? left + right : match[2] === '-' ? left - right : match[2] === '*' ? left * right : left / right;
  return Math.abs(actual - expected) < 1e-9;
}

export function sanitizeReusableArtifact(artifact: GroupedRetryPractice): GroupedRetryPractice {
  return {
    concept: artifact.concept,
    teachingStrategy: artifact.teachingStrategy,
    similarProblem: artifact.similarProblem,
    animationSteps: artifact.animationSteps?.map((step) => ({ title: step.title, equation: step.equation, explanation: step.explanation, highlight: step.highlight })),
    understandingCheck: artifact.understandingCheck ? {
      question: artifact.understandingCheck.question,
      choices: artifact.understandingCheck.choices,
      correctChoice: artifact.understandingCheck.correctChoice,
      explanation: artifact.understandingCheck.explanation,
    } : undefined,
    diagram: artifact.diagram,
    learningStyleSupport: artifact.learningStyleSupport,
    method: artifact.method,
    commonMistake: artifact.commonMistake,
    retryPrompt: artifact.retryPrompt,
    parentHelpHint: artifact.parentHelpHint,
  };
}

export function validateReusableArtifact(artifact: GroupedRetryPractice, request: ReusableExampleMetadata): { valid: boolean; reason?: string; sanitized?: GroupedRetryPractice; exampleSignature?: string } {
  const sanitized = sanitizeReusableArtifact(artifact);
  const exampleSignature = normalizeMathematicalSignature(sanitized.similarProblem);
  if (!exampleSignature) return { valid: false, reason: 'unsupported example expression' };
  if (hasOriginalHomeworkCollision(request.sourceSignature, exampleSignature)) return { valid: false, reason: 'example matches original homework' };
  if (!sanitized.concept.trim() || !sanitized.method.trim() || !sanitized.retryPrompt.trim()) return { valid: false, reason: 'missing teaching fields' };
  const steps = sanitized.animationSteps || [];
  if (steps.length < 2 || steps.length > 6 || !steps.every((step) => step.title.trim() && step.explanation.trim() && step.equation.trim() && (step.highlight || []).every((highlight) => step.equation.includes(highlight)))) {
    return { valid: false, reason: 'invalid animation steps' };
  }
  const validEquations = steps.filter((step) => step.equation.includes('=') && evaluateEquation(step.equation));
  if (validEquations.length === 0 || !validEquations.some((step) => normalizeMathematicalSignature(step.equation) === exampleSignature)) return { valid: false, reason: 'guided steps do not solve the example expression' };
  const check = sanitized.understandingCheck;
  if (!check || check.choices.length !== 3 || new Set(check.choices).size !== 3 || !check.choices.includes(check.correctChoice) || !check.question.trim() || !check.explanation.trim()) {
    return { valid: false, reason: 'invalid understanding check' };
  }
  return { valid: true, sanitized, exampleSignature };
}

export function chooseReusableExample<T extends ReusableExampleRecord>(candidates: T[], request: ReusableExampleMetadata) {
  return candidates
    .filter((candidate) => isReusableExampleSuitable(candidate, request))
    .sort((a, b) => (b.qualityScore - a.qualityScore) || (b.usageCount - a.usageCount) || a.id.localeCompare(b.id))[0] ?? null;
}

export function buildReusableExampleMetadata(input: {
  sourcePrompt: string;
  language: string;
  schoolLevel?: string;
  country?: string;
  curriculum?: string;
  difficultyBand: string;
  teachingMethod?: string;
}): ReusableExampleMetadata {
  const language = /^fr/i.test(input.language) ? 'fr' : 'en';
  const countryCode = (input.country || 'unknown').trim().toLowerCase();
  const curriculumKey = (input.curriculum || 'local curriculum').trim().toLowerCase();
  const gradeLevel = (input.schoolLevel || 'unknown').trim().toLowerCase();
  return {
    sourceSignature: normalizeMathematicalSignature(input.sourcePrompt),
    exerciseFamily: detectOperationType(input.sourcePrompt).type,
    gradeLevel,
    countryCode,
    curriculumKey,
    language,
    difficultyBand: input.difficultyBand,
    teachingMethod: input.teachingMethod || 'guided example',
  };
}

export const __reusableExampleLibraryTest = {
  normalizeMathematicalSignature,
  hasOriginalHomeworkCollision,
  isReusableExampleSuitable,
  chooseReusableExample,
  buildReusableExampleMetadata,
  sanitizeReusableArtifact,
  validateReusableArtifact,
};
