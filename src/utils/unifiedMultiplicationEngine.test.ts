import { describe, expect, it } from 'vitest';
import { buildMultiplicationEngine, validateMultiplicationEngine } from './unifiedMultiplicationEngine';

describe('unified multiplication engine', () => {
  const examples: Array<[number, number, number]> = [
    [33, 4, 132],
    [23, 4, 92],
    [347, 6, 2082],
    [242, 46, 11132],
    [325, 148, 48100],
    [47, 36, 1692],
    [205, 30, 6150],
    [999, 99, 98901],
    [123, 0, 0],
  ];

  it.each(examples)('validates every intermediate state for %s × %s', (multiplicand, multiplier, product) => {
    const result = buildMultiplicationEngine(multiplicand, multiplier);
    expect(result.product).toBe(product);
    expect(validateMultiplicationEngine(result)).toEqual([]);
    expect(result.additionSteps[0]?.writtenDigit).toBe(product % 10);
  });

  it('keeps carry positions separate from shifted result positions', () => {
    const result = buildMultiplicationEngine(33, 4);
    expect(result.digitSteps.map(step => ({ carry: step.carryPosition, result: step.resultPosition }))).toEqual([
      { carry: 1, result: 0 },
      { carry: 2, result: 1 },
    ]);
  });

  it('keeps separate partial products and shifts them by multiplier place value', () => {
    const result = buildMultiplicationEngine(242, 46);
    expect(result.partialProducts.map(partial => ({ value: partial.value, shift: partial.shift }))).toEqual([
      { value: 1452, shift: 0 },
      { value: 9680, shift: 1 },
    ]);
  });
});
