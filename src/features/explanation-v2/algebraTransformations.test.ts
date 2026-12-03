import { describe, expect, it } from 'vitest';
import { buildAlgebraTransformation, evaluatePolynomial, verifyEquivalentExpressions } from './algebraTransformations';
import { InteractiveActivitySchema } from './activityContract';
import { existingMathActivitySamples } from '@/features/explanations/unifiedExistingMathActivity';

describe('deterministic Phase 7 algebra transformations', () => {
  it('substitutes every occurrence of the variable and checks equivalent values', () => {
    expect(buildAlgebraTransformation({ mode: 'substitute', expression: '2x + 3', substitutionValue: 4 }).result).toBe('11');
    expect(evaluatePolynomial('2x + 3', 4)).toBe(11);
    expect(evaluatePolynomial('x² − 5x + 6', 3)).toBe(0);
  });

  it.each([
    ['simplify', '2x + 3x − 4 + 7', '5x + 3'],
    ['combine-like-terms', '2x + 3x − 4 + 7', '5x + 3'],
    ['distribute', '3(x + 2)', '3x + 6'],
    ['expand', '(x + 2)(x + 3)', 'x² + 5x + 6'],
    ['factor', 'x² − 5x + 6', '(x − 2)(x − 3)'],
  ] as const)('performs %s using exact polynomial transformations', (mode, expression, expected) => {
    const task = buildAlgebraTransformation({ mode, expression });
    expect(task.result).toBe(expected);
    expect(task.expectedAnswer).toBe(expected);
    if (mode === 'factor' || mode === 'expand' || mode === 'distribute') expect(verifyEquivalentExpressions(expression, task.result)).toBe(true);
    expect(task.question).toContain(expression);
    expect(task.hints.length).toBe(2);
  });

  it('rejects unsupported syntax, high-degree products, invalid substitutions, and inexact factorization', () => {
    expect(() => buildAlgebraTransformation({ mode: 'simplify', expression: 'x / 2' })).toThrow();
    expect(() => buildAlgebraTransformation({ mode: 'expand', expression: 'x² × x' })).toThrow('algebra_degree_above_two_unsupported');
    expect(() => buildAlgebraTransformation({ mode: 'substitute', expression: 'x + 1' })).toThrow('invalid_substitution_value');
    expect(() => buildAlgebraTransformation({ mode: 'factor', expression: 'x² + 1' })).toThrow('factorization_has_no_real_roots');
  });

  it('routes each prototype fixture through the existing validated activity host', () => {
    for (const id of ['algebra:substitute:2x+3:x=4', 'algebra:combine:2x+3x-4+7', 'algebra:distribute:3(x+2)', 'algebra:expand:(x+2)(x+3)', 'algebra:factor:x²-5x+6']) {
      expect(InteractiveActivitySchema.safeParse(existingMathActivitySamples[id]).success, id).toBe(true);
    }
  });
});
