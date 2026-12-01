import { describe, expect, it } from 'vitest';
import { buildPrototypeEngine, parsePrototypeExpression, validatePrototypeEngine } from './unifiedArithmeticEngine';

describe('unified arithmetic prototype engine', () => {
  const examples = [
    ['33 × 4', 132], ['242 × 46', 11132], ['247 + 185', 432], ['758 + 496', 1254],
    ['326 − 157', 169], ['502 − 178', 324],
    ['84 ÷ 7', 12], ['347 ÷ 6', 57], ['125 ÷ 5', 25], ['1005 ÷ 5', 201],
    ['804 ÷ 4', 201], ['1256 ÷ 12', 104], ['5 ÷ 8', 0], ['0 ÷ 7', 0],
  ] as const;

  it.each(examples)('validates %s', (expression, expected) => {
    const parsed = parsePrototypeExpression(expression);
    const engine = buildPrototypeEngine(parsed.operation, parsed.left, parsed.right);
    expect(validatePrototypeEngine(engine)).toEqual([]);
    if (engine.operation === 'division') expect(engine.quotient).toBe(expected);
    else expect(engine.result).toBe(expected);
  });

  it('records addition carries and subtraction borrows by column', () => {
    const addition = buildPrototypeEngine('addition', 758, 496);
    const subtraction = buildPrototypeEngine('subtraction', 502, 178);
    expect(addition.operation === 'addition' && addition.steps.map(step => step.outgoing)).toContain(1);
    expect(subtraction.operation === 'subtraction' && subtraction.steps.filter(step => step.action === 'borrow')).toHaveLength(1);
  });

  it('keeps the leading zero out of 347 ÷ 6 while retaining the first long-division step', () => {
    const engine = buildPrototypeEngine('division', 347, 6);
    expect(engine.operation === 'division' && engine.steps[0].omittedLeadingZero).toBe(true);
    expect(engine.operation === 'division' && engine.steps.at(-1)?.remainder).toBe(5);
  });

  it('preserves internal quotient zeros and remainders', () => {
    const internalZero = buildPrototypeEngine('division', 804, 4);
    const remainder = buildPrototypeEngine('division', 1256, 12);
    expect(internalZero.operation === 'division' && internalZero.quotient).toBe(201);
    expect(remainder.operation === 'division' && remainder.quotient).toBe(104);
    expect(remainder.operation === 'division' && remainder.remainder).toBe(8);
  });

  it('rejects division by zero deterministically', () => {
    expect(() => buildPrototypeEngine('division', 12, 0)).toThrow('positive integer divisor');
  });
});
