import { describe, expect, it } from 'vitest';
import { buildPrototypeEngine, parsePrototypeExpression, validatePrototypeEngine } from './unifiedArithmeticEngine';

describe('unified arithmetic prototype engine', () => {
  const examples = [
    ['33 × 4', 132], ['242 × 46', 11132], ['247 + 185', 432], ['758 + 496', 1254],
    ['326 − 157', 169], ['502 − 178', 324], ['84 ÷ 7', 12], ['347 ÷ 6', 57],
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
});
