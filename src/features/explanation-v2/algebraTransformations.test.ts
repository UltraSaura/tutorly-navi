import { describe, expect, it } from 'vitest';
import { buildAlgebraTransformation, evaluatePolynomial, verifyEquivalentExpressions, gradeAlgebraTransformation, algebraAnswerFeedback } from './algebraTransformations';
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

describe('form-aware algebra grading', () => {
  it('accepts reordered reduced terms but not unfinished reduction', () => {
    const task = buildAlgebraTransformation({mode:'simplify',expression:'2x+3x+4'});
    expect(gradeAlgebraTransformation('4+5x',task)).toBe(true);
    expect(gradeAlgebraTransformation('2x+3x+4',task)).toBe(false);
    expect(algebraAnswerFeedback('2x+3x+4',task)).toContain('conserve la valeur');
  });
  it('accepts reordered factors and rejects expanded form', () => {
    const task = buildAlgebraTransformation({mode:'factor',expression:'x²-5x+6'});
    expect(gradeAlgebraTransformation('(x-3)(x-2)',task)).toBe(true);
    expect(gradeAlgebraTransformation('x²-5x+6',task)).toBe(false);
    expect(gradeAlgebraTransformation('(x-3)(x+2)',task)).toBe(false);
    expect(algebraAnswerFeedback('x²-5x+6',task)).toContain('produit de facteurs');
  });
  it('checks expanded expressions and invalid syntax', () => {
    const task = buildAlgebraTransformation({mode:'distribute',expression:'3(x+2)'});
    expect(gradeAlgebraTransformation('6+3x',task)).toBe(true);
    expect(gradeAlgebraTransformation('3x+2',task)).toBe(false);
    expect(gradeAlgebraTransformation('(',task)).toBe(false);
  });
});
