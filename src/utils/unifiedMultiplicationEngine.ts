export interface MultiplicationDigitStep {
  row: number;
  multiplicandColumn: number;
  multiplierDigit: number;
  multiplicandDigit: number;
  incomingCarry: number;
  intermediate: number;
  writtenDigit: number;
  outgoingCarry: number;
  carryPosition: number;
  resultPosition: number;
  consumedCarry: boolean;
}

export interface MultiplicationPartialProduct {
  row: number;
  multiplierDigit: number;
  shift: number;
  value: number;
  digitsByResultPosition: Record<number, number>;
}

export interface MultiplicationAdditionStep {
  column: number;
  addends: number[];
  incomingCarry: number;
  total: number;
  writtenDigit: number;
  outgoingCarry: number;
}

export interface MultiplicationEngineResult {
  multiplicand: number;
  multiplier: number;
  product: number;
  multiplicandDigits: number[];
  multiplierDigits: number[];
  digitSteps: MultiplicationDigitStep[];
  partialProducts: MultiplicationPartialProduct[];
  additionSteps: MultiplicationAdditionStep[];
  resultDigitsByPosition: Record<number, number>;
}

function digitsFromRight(value: number): number[] {
  return String(Math.abs(value)).split('').reverse().map(Number);
}

function digitsToNumber(digitsByPosition: Record<number, number>): number {
  const positions = Object.keys(digitsByPosition).map(Number);
  if (positions.length === 0) return 0;
  return positions.reduce((sum, position) => sum + (digitsByPosition[position] || 0) * (10 ** position), 0);
}

function trimLeadingZeroPositions(digitsByPosition: Record<number, number>): Record<number, number> {
  const result = { ...digitsByPosition };
  const positions = Object.keys(result).map(Number).sort((a, b) => b - a);
  for (const position of positions) {
    if (position === 0 || result[position] !== 0) break;
    delete result[position];
  }
  if (Object.keys(result).length === 0) result[0] = 0;
  return result;
}

export function buildMultiplicationEngine(multiplicand: number, multiplier: number): MultiplicationEngineResult {
  if (!Number.isInteger(multiplicand) || !Number.isInteger(multiplier) || multiplicand < 0 || multiplier < 0) {
    throw new Error('The posed multiplication engine accepts non-negative integers only.');
  }

  const multiplicandDigits = digitsFromRight(multiplicand);
  const multiplierDigits = digitsFromRight(multiplier);
  const digitSteps: MultiplicationDigitStep[] = [];
  const partialProducts: MultiplicationPartialProduct[] = [];

  multiplierDigits.forEach((multiplierDigit, row) => {
    let incomingCarry = 0;
    const digitsByResultPosition: Record<number, number> = {};

    multiplicandDigits.forEach((multiplicandDigit, multiplicandColumn) => {
      const intermediate = multiplicandDigit * multiplierDigit + incomingCarry;
      const writtenDigit = intermediate % 10;
      const outgoingCarry = Math.floor(intermediate / 10);
      const step: MultiplicationDigitStep = {
        row,
        multiplicandColumn,
        multiplierDigit,
        multiplicandDigit,
        incomingCarry,
        intermediate,
        writtenDigit,
        outgoingCarry,
        carryPosition: multiplicandColumn + 1,
        resultPosition: multiplicandColumn + row,
        consumedCarry: incomingCarry > 0,
      };
      digitSteps.push(step);
      digitsByResultPosition[step.resultPosition] = writtenDigit;
      incomingCarry = outgoingCarry;
    });

    if (incomingCarry > 0) {
      digitsByResultPosition[multiplicandDigits.length + row] = incomingCarry;
    }

    partialProducts.push({
      row,
      multiplierDigit,
      shift: row,
      value: multiplicand * multiplierDigit * (10 ** row),
      digitsByResultPosition: trimLeadingZeroPositions(digitsByResultPosition),
    });
  });

  const maxColumn = Math.max(0, ...partialProducts.flatMap(partial => Object.keys(partial.digitsByResultPosition).map(Number)));
  const resultDigitsByPosition: Record<number, number> = {};
  const additionSteps: MultiplicationAdditionStep[] = [];
  let additionCarry = 0;

  for (let column = 0; column <= maxColumn || additionCarry > 0; column += 1) {
    const addends = partialProducts.map(partial => partial.digitsByResultPosition[column] || 0);
    const total = addends.reduce((sum, digit) => sum + digit, additionCarry);
    const writtenDigit = total % 10;
    const outgoingCarry = Math.floor(total / 10);
    resultDigitsByPosition[column] = writtenDigit;
    additionSteps.push({ column, addends, incomingCarry: additionCarry, total, writtenDigit, outgoingCarry });
    additionCarry = outgoingCarry;
  }

  const trimmedResultDigits = trimLeadingZeroPositions(resultDigitsByPosition);
  return {
    multiplicand,
    multiplier,
    product: multiplicand * multiplier,
    multiplicandDigits,
    multiplierDigits,
    digitSteps,
    partialProducts,
    additionSteps,
    resultDigitsByPosition: trimmedResultDigits,
  };
}

export function renderDigitsByPosition(digitsByPosition: Record<number, number>, columns: number): string {
  return Array.from({ length: columns }, (_, index) => digitsByPosition[columns - index - 1] ?? '').join('');
}

export function validateMultiplicationEngine(result: MultiplicationEngineResult): string[] {
  const errors: string[] = [];
  const finalValue = digitsToNumber(result.resultDigitsByPosition);
  if (finalValue !== result.product) errors.push(`Final product mismatch: ${finalValue} !== ${result.product}`);

  for (const step of result.digitSteps) {
    if (step.intermediate !== step.multiplicandDigit * step.multiplierDigit + step.incomingCarry) errors.push(`Intermediate mismatch at row ${step.row}, column ${step.multiplicandColumn}`);
    if (step.writtenDigit !== step.intermediate % 10) errors.push(`Written digit mismatch at row ${step.row}, column ${step.multiplicandColumn}`);
    if (step.outgoingCarry !== Math.floor(step.intermediate / 10)) errors.push(`Outgoing carry mismatch at row ${step.row}, column ${step.multiplicandColumn}`);
    if (step.carryPosition !== step.multiplicandColumn + 1) errors.push(`Carry position mismatch at row ${step.row}, column ${step.multiplicandColumn}`);
    if (step.resultPosition !== step.multiplicandColumn + step.row) errors.push(`Result position mismatch at row ${step.row}, column ${step.multiplicandColumn}`);
  }

  return errors;
}
