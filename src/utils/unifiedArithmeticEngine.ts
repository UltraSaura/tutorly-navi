import { buildMultiplicationEngine, type MultiplicationEngineResult } from './unifiedMultiplicationEngine';

export type PrototypeOperation = 'multiplication' | 'addition' | 'subtraction' | 'division';

export interface ColumnArithmeticStep {
  index: number;
  column: number;
  topDigit: number;
  bottomDigit: number;
  incoming: number;
  intermediate: number;
  writtenDigit: number;
  outgoing: number;
  action: 'carry' | 'borrow' | 'none';
}

export interface DivisionStep {
  index: number;
  sourceDigit: number;
  partialDividend: number;
  quotientDigit: number;
  product: number;
  remainder: number;
  quotientPosition: number;
  omittedLeadingZero: boolean;
}

export type PrototypeEngine =
  | { operation: 'multiplication'; left: number; right: number; result: number; multiplication: MultiplicationEngineResult }
  | { operation: 'addition' | 'subtraction'; left: number; right: number; result: number; steps: ColumnArithmeticStep[]; resultDigits: Record<number, number> }
  | { operation: 'division'; left: number; right: number; quotient: number; remainder: number; steps: DivisionStep[] };

function digitsFromRight(value: number): number[] {
  return String(Math.abs(value)).split('').reverse().map(Number);
}

function digitsToRecord(value: number): Record<number, number> {
  return digitsFromRight(value).reduce<Record<number, number>>((record, digit, index) => { record[index] = digit; return record; }, {});
}

export function buildAdditionEngine(left: number, right: number): Extract<PrototypeEngine, { operation: 'addition' | 'subtraction' }> {
  const top = digitsFromRight(left);
  const bottom = digitsFromRight(right);
  const steps: ColumnArithmeticStep[] = [];
  const resultDigits: Record<number, number> = {};
  let carry = 0;
  const columns = Math.max(top.length, bottom.length);
  for (let column = 0; column < columns; column += 1) {
    const intermediate = (top[column] || 0) + (bottom[column] || 0) + carry;
    const writtenDigit = intermediate % 10;
    const outgoing = Math.floor(intermediate / 10);
    steps.push({ index: steps.length, column, topDigit: top[column] || 0, bottomDigit: bottom[column] || 0, incoming: carry, intermediate, writtenDigit, outgoing, action: outgoing > 0 ? 'carry' : 'none' });
    resultDigits[column] = writtenDigit;
    carry = outgoing;
  }
  if (carry > 0) { resultDigits[columns] = carry; steps.push({ index: steps.length, column: columns, topDigit: 0, bottomDigit: 0, incoming: carry, intermediate: carry, writtenDigit: carry, outgoing: 0, action: 'none' }); }
  return { operation: 'addition', left, right, result: left + right, steps, resultDigits };
}

export function buildSubtractionEngine(left: number, right: number): Extract<PrototypeEngine, { operation: 'addition' | 'subtraction' }> {
  if (left < right) throw new Error('The prototype subtraction engine requires a non-negative result.');
  const top = digitsFromRight(left);
  const bottom = digitsFromRight(right);
  const working = [...top];
  const steps: ColumnArithmeticStep[] = [];
  const resultDigits: Record<number, number> = {};
  for (let column = 0; column < top.length; column += 1) {
    const topDigit = working[column] || 0;
    const bottomDigit = bottom[column] || 0;
    const borrowed = topDigit < bottomDigit;
    if (borrowed) {
      let source = column + 1;
      while (source < working.length && working[source] === 0) { working[source] = 9; source += 1; }
      if (source >= working.length) throw new Error('Unable to borrow from the multiplicand.');
      working[source] -= 1;
      working[column] += 10;
    }
    const intermediate = working[column] - bottomDigit;
    steps.push({ index: steps.length, column, topDigit: working[column], bottomDigit, incoming: borrowed ? 1 : 0, intermediate, writtenDigit: intermediate, outgoing: borrowed ? 1 : 0, action: borrowed ? 'borrow' : 'none' });
    resultDigits[column] = intermediate;
  }
  return { operation: 'subtraction', left, right, result: left - right, steps, resultDigits };
}

export function buildDivisionEngine(dividend: number, divisor: number): Extract<PrototypeEngine, { operation: 'division' }> {
  if (divisor <= 0 || !Number.isInteger(dividend) || !Number.isInteger(divisor)) throw new Error('The prototype division engine requires a positive integer divisor.');
  const digits = String(dividend).split('').map(Number);
  let remainder = 0;
  let quotient = 0;
  const steps: DivisionStep[] = [];
  let started = false;
  digits.forEach((sourceDigit, index) => {
    const partialDividend = remainder * 10 + sourceDigit;
    const quotientDigit = Math.floor(partialDividend / divisor);
    remainder = partialDividend % divisor;
    if (quotientDigit > 0 || started || index === digits.length - 1) started = true;
    if (started) quotient = quotient * 10 + quotientDigit;
    steps.push({ index, sourceDigit, partialDividend, quotientDigit, product: quotientDigit * divisor, remainder, quotientPosition: index, omittedLeadingZero: !started && quotientDigit === 0 });
  });
  return { operation: 'division', left: dividend, right: divisor, quotient, remainder, steps };
}

export function buildPrototypeEngine(operation: PrototypeOperation, left: number, right: number): PrototypeEngine {
  if (operation === 'multiplication') return { operation, left, right, result: left * right, multiplication: buildMultiplicationEngine(left, right) };
  if (operation === 'addition') return buildAdditionEngine(left, right);
  if (operation === 'subtraction') return buildSubtractionEngine(left, right);
  return buildDivisionEngine(left, right);
}

export function parsePrototypeExpression(expression: string): { operation: PrototypeOperation; left: number; right: number } {
  const match = expression.match(/^(\d+)\s*([×*+−\-÷/])\s*(\d+)$/);
  if (!match) throw new Error(`Unsupported prototype expression: ${expression}`);
  const operator = match[2];
  const operation: PrototypeOperation = operator === '×' || operator === '*' ? 'multiplication' : operator === '+' ? 'addition' : operator === '−' || operator === '-' ? 'subtraction' : 'division';
  return { operation, left: Number(match[1]), right: Number(match[3]) };
}

export function validatePrototypeEngine(engine: PrototypeEngine): string[] {
  if (engine.operation === 'multiplication') return engine.multiplication.product === engine.left * engine.right ? [] : ['multiplication result mismatch'];
  if (engine.operation === 'division') return engine.quotient * engine.right + engine.remainder === engine.left && engine.remainder < engine.right ? [] : ['division result mismatch'];
  const expected = engine.operation === 'addition' ? engine.left + engine.right : engine.left - engine.right;
  const stepsValid = engine.operation === 'addition'
    ? engine.steps.every(step => step.writtenDigit === step.intermediate % 10 && step.outgoing === Math.floor(step.intermediate / 10))
    : engine.steps.every(step => step.writtenDigit === step.intermediate);
  return engine.result === expected && stepsValid ? [] : ['column operation mismatch'];
}

export { digitsToRecord };
