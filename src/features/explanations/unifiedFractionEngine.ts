import { expectedFractionSteps, parseRationalAnswer, rational } from '@/features/explanation-v2/math';

export type FractionOperand = { numerator: number; denominator: number };
export type FractionAdditionInput = { left: FractionOperand; right: FractionOperand; targetDenominator: number };

export type FractionAdditionStep =
  | { ref: 'fraction:intro'; kind: 'intro' }
  | { ref: 'fraction:equivalence'; kind: 'equivalence'; original: FractionOperand; equivalent: FractionOperand }
  | { ref: 'fraction:addition'; kind: 'addition'; left: FractionOperand; right: FractionOperand; total: FractionOperand }
  | { ref: 'fraction:complete'; kind: 'complete'; total: FractionOperand };

export type FractionAdditionEngine = FractionAdditionInput & {
  operation: 'fraction-addition';
  steps: FractionAdditionStep[];
  leftEquivalent: FractionOperand;
  rightEquivalent: FractionOperand;
  total: FractionOperand;
  resultExpression: string;
};

const gcd = (a: number, b: number): number => b === 0 ? Math.abs(a) : gcd(b, a % b);
const lcm = (a: number, b: number): number => Math.abs(a * b) / gcd(a, b);

export function parseFractionAdditionExpression(expression: string): FractionAdditionInput | null {
  const match = expression.trim().match(/^(\d+)\s*\/\s*(\d+)\s*\+\s*(\d+)\s*\/\s*(\d+)$/);
  if (!match) return null;
  const [, an, ad, bn, bd] = match;
  const values = [an, ad, bn, bd].map(Number);
  if (values.some(value => !Number.isSafeInteger(value) || value < 0 || value > 12)) return null;
  const [leftNumerator, leftDenominator, rightNumerator, rightDenominator] = values;
  if (leftDenominator < 1 || rightDenominator < 1 || leftNumerator > leftDenominator || rightNumerator > rightDenominator) return null;
  const targetDenominator = lcm(leftDenominator, rightDenominator);
  if (!Number.isSafeInteger(targetDenominator) || targetDenominator > 12) return null;
  return { left: { numerator: leftNumerator, denominator: leftDenominator }, right: { numerator: rightNumerator, denominator: rightDenominator }, targetDenominator };
}

export function buildFractionAdditionEngine(input: FractionAdditionInput): FractionAdditionEngine {
  const { left, right, targetDenominator } = input;
  if (![left.numerator, left.denominator, right.numerator, right.denominator, targetDenominator].every(Number.isSafeInteger)
    || left.denominator < 1 || right.denominator < 1 || targetDenominator < 1
    || left.numerator < 0 || right.numerator < 0 || left.numerator > left.denominator || right.numerator > right.denominator
    || targetDenominator % left.denominator !== 0 || targetDenominator % right.denominator !== 0) {
    throw new Error('Unsupported or invalid fraction addition');
  }
  const steps = expectedFractionSteps(
    { n: left.numerator, d: left.denominator },
    { n: right.numerator, d: right.denominator },
    targetDenominator,
  );
  const leftEquivalent = { numerator: steps.leftParts, denominator: targetDenominator };
  const rightEquivalent = { numerator: steps.rightParts, denominator: targetDenominator };
  const total = { numerator: steps.totalParts, denominator: targetDenominator };
  const answer = rational(total.numerator, total.denominator);
  const reduced = { numerator: Number(answer.numerator), denominator: Number(answer.denominator) };
  return {
    ...input,
    operation: 'fraction-addition',
    leftEquivalent,
    rightEquivalent,
    total,
    resultExpression: `${reduced.numerator}/${reduced.denominator}`,
    steps: [
      { ref: 'fraction:intro', kind: 'intro' },
      { ref: 'fraction:equivalence', kind: 'equivalence', original: right, equivalent: rightEquivalent },
      { ref: 'fraction:addition', kind: 'addition', left: leftEquivalent, right: rightEquivalent, total },
      { ref: 'fraction:complete', kind: 'complete', total: reduced },
    ],
  };
}

export function gradeFractionAnswer(raw: string, expected: FractionOperand): boolean {
  const parsed = parseRationalAnswer(raw);
  if (!parsed) return false;
  const target = rational(expected.numerator, expected.denominator);
  return parsed.numerator === target.numerator && parsed.denominator === target.denominator;
}

export function fractionExpression(input: FractionAdditionInput): string {
  return `${input.left.numerator}/${input.left.denominator} + ${input.right.numerator}/${input.right.denominator}`;
}
