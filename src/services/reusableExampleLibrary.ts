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

type Fraction = { numerator: bigint; denominator: bigint };
type ParsedArithmetic = { signature: string; operation: string; result: Fraction };

const gcd = (a: bigint, b: bigint): bigint => b === 0n ? (a < 0n ? -a : a) : gcd(b, a % b);
function reduce(value: Fraction): Fraction {
  if (value.denominator === 0n) throw new Error('zero denominator');
  const sign = value.denominator < 0n ? -1n : 1n;
  const divisor = gcd(value.numerator, value.denominator);
  return { numerator: value.numerator / divisor * sign, denominator: value.denominator / divisor * sign };
}
function parseNumeric(value: string): Fraction | null {
  const fraction = value.trim().match(/^([+-]?\d+)\s*\/\s*(\d+)$/);
  if (fraction) {
    const denominator = BigInt(fraction[2]);
    return denominator === 0n ? null : reduce({ numerator: BigInt(fraction[1]), denominator });
  }
  const decimal = value.trim().replace(',', '.').match(/^([+-]?)(\d+)(?:\.(\d+))?$/);
  if (!decimal) return null;
  const places = decimal[3]?.length ?? 0;
  const scale = 10n ** BigInt(places);
  const whole = BigInt(decimal[2]) * scale + BigInt(decimal[3] || '0');
  return reduce({ numerator: decimal[1] === '-' ? -whole : whole, denominator: scale });
}
const fractionKey = (value: Fraction) => `${value.numerator}/${value.denominator}`;
function decimalValue(value: Fraction): string {
  let denominator = value.denominator;
  let twos = 0;
  let fives = 0;
  while (denominator % 2n === 0n) { denominator /= 2n; twos += 1; }
  while (denominator % 5n === 0n) { denominator /= 5n; fives += 1; }
  if (denominator !== 1n) return fractionKey(value);
  const places = Math.max(twos, fives);
  const scale = 10n ** BigInt(places);
  const scaled = value.numerator * (scale / value.denominator);
  if (places === 0) return scaled.toString();
  const digits = (scaled < 0n ? -scaled : scaled).toString().padStart(places + 1, '0');
  const whole = digits.slice(0, -places) || '0';
  const fraction = digits.slice(-places).replace(/0+$/, '');
  return `${scaled < 0n ? '-' : ''}${whole}${fraction ? `.${fraction}` : ''}`;
}

function parseArithmetic(value: string): ParsedArithmetic | null {
  const normalized = value.replace(/[×xX]/g, '*').replace(/[÷]/g, '/');
  const pattern = /([+-]?\d+(?:[.,]\d+)?)\s*([+\-*/])\s*([+-]?\d+(?:[.,]\d+)?)/g;
  const matches = [...normalized.matchAll(pattern)];
  if (matches.length !== 1) return null;
  const match = matches[0];
  const before = normalized.slice(0, match.index).trimEnd();
  const after = normalized.slice((match.index ?? 0) + match[0].length).trimStart();
  // Reject a sub-expression extracted from parentheses or a longer expression.
  if (before.endsWith('(') || after.startsWith(')') || /^[+*/-]/.test(after)) return null;
  const left = parseNumeric(match[1]);
  const right = parseNumeric(match[3]);
  if (!left || !right) return null;
  let result: Fraction;
  try {
    if (match[2] === '+') result = reduce({ numerator: left.numerator * right.denominator + right.numerator * left.denominator, denominator: left.denominator * right.denominator });
    else if (match[2] === '-') result = reduce({ numerator: left.numerator * right.denominator - right.numerator * left.denominator, denominator: left.denominator * right.denominator });
    else if (match[2] === '*') result = reduce({ numerator: left.numerator * right.numerator, denominator: left.denominator * right.denominator });
    else if (right.numerator !== 0n) result = reduce({ numerator: left.numerator * right.denominator, denominator: left.denominator * right.numerator });
    else return null;
  } catch { return null; }
  const operands = [decimalValue(left), decimalValue(right)];
  const signature = (match[2] === '*' || match[2] === '+') ? operands.sort().join(match[2]) : `${operands[0]}${match[2]}${operands[1]}`;
  return { signature, operation: match[2], result };
}

/**
 * Returns a conservative signature for the first supported mathematical
 * expression. Unsupported structures return null and are never reused by
 * collision-sensitive matching.
 */
export function normalizeMathematicalSignature(value: string): string | null {
  return parseArithmetic(value)?.signature ?? null;
}

export function hasOriginalHomeworkCollision(sourceSignature: string | null, exampleSignature: string | null) {
  if (!sourceSignature || !exampleSignature) return false;
  if (sourceSignature === exampleSignature) return true;
  const source = parseArithmetic(sourceSignature);
  const example = parseArithmetic(exampleSignature);
  return Boolean(source && example && fractionKey(source.result) === fractionKey(example.result));
}

export function isReusableExampleSuitable(
  candidate: Pick<ReusableExampleRecord, 'sourceSignature' | 'exampleSignature' | 'exerciseFamily' | 'gradeLevel' | 'countryCode' | 'curriculumKey' | 'language' | 'difficultyBand' | 'teachingMethod' | 'validationStatus'>,
  request: ReusableExampleMetadata,
) {
  const missingCurriculumContext = [candidate.countryCode, candidate.curriculumKey, candidate.gradeLevel, candidate.teachingMethod, candidate.difficultyBand]
    .some((value) => !value.trim() || /^(unknown|local curriculum)$/i.test(value.trim()));
  return candidate.validationStatus === 'technical_validated' || candidate.validationStatus === 'approved'
    ? !missingCurriculumContext
      && ![request.countryCode, request.curriculumKey, request.gradeLevel, request.teachingMethod, request.difficultyBand].some((value) => !value.trim() || /^(unknown|local curriculum)$/i.test(value.trim()))
      && candidate.exerciseFamily === request.exerciseFamily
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
  const [expression, expectedText] = value.split('=');
  if (!expectedText || value.indexOf('=') !== value.lastIndexOf('=')) return false;
  const actual = parseArithmetic(expression);
  const expected = parseNumeric(expectedText.trim());
  return Boolean(actual && expected && fractionKey(actual.result) === fractionKey(expected));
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
  const original = request.sourceSignature ? parseArithmetic(request.sourceSignature) : null;
  const artifactText = JSON.stringify(sanitized);
  const numericTokens = artifactText.match(/[+-]?\d+(?:[.,]\d+)?/g) ?? [];
  if (original && numericTokens.some((token) => {
    const value = parseNumeric(token);
    return value !== null && fractionKey(value) === fractionKey(original.result);
  })) return { valid: false, reason: 'artifact reveals the original homework answer' };
  const example = parseArithmetic(sanitized.similarProblem);
  const checkExpression = parseArithmetic(check.question);
  const checkAnswer = parseNumeric(check.correctChoice);
  if (!example || !checkExpression || !checkAnswer || checkExpression.operation !== example.operation || fractionKey(checkExpression.result) !== fractionKey(checkAnswer)) {
    return { valid: false, reason: 'understanding check is mathematically inconsistent' };
  }
  if (checkExpression.signature === exampleSignature || hasOriginalHomeworkCollision(request.sourceSignature, checkExpression.signature)) {
    return { valid: false, reason: 'understanding check repeats the worked example or original homework' };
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
