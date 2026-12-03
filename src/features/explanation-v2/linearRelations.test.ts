import { describe, expect, it } from 'vitest';
import { exactRationalText, solveLinearRelation, solveLinearSystem } from './linearRelations';
import { InteractiveActivitySchema } from './activityContract';
import { existingMathActivitySamples } from '@/features/explanations/unifiedExistingMathActivity';

describe('exact linear relations and systems', () => {
  it('solves equations with variables on both sides and parentheses', () => {
    const result = solveLinearRelation('2(x + 3) = x + 10');
    expect(result.kind).toBe('unique');
    if (result.kind === 'unique') expect(exactRationalText(result.solution)).toBe('4');
  });

  it('solves fractional coefficients without decimal rounding', () => {
    const result = solveLinearRelation('x/2 + 1 = 3/4');
    expect(result.kind).toBe('unique');
    if (result.kind === 'unique') expect(exactRationalText(result.solution)).toBe('-1/2');
  });

  it('reverses inequality when the isolated coefficient is negative', () => {
    const result = solveLinearRelation('2x + 3 > 5x − 6');
    expect(result.kind).toBe('unique');
    if (result.kind === 'unique') {
      expect(result.inequalityDirectionReversed).toBe(true);
      expect(result.steps.at(-1)).toBe('x < 3');
    }
  });

  it('distinguishes identities and contradictions after variable cancellation', () => {
    expect(solveLinearRelation('2x + 1 = 2x + 1').kind).toBe('all');
    expect(solveLinearRelation('2x + 1 = 2x + 2').kind).toBe('none');
    expect(solveLinearRelation('0x + 2 < 0').kind).toBe('none');
    expect(solveLinearRelation('0x − 2 < 0').kind).toBe('all');
  });

  it('solves and classifies two-equation linear systems exactly', () => {
    const unique = solveLinearSystem('2x + y = 5; x − y = 1');
    expect(unique.kind).toBe('unique');
    if (unique.kind === 'unique') expect([exactRationalText(unique.x), exactRationalText(unique.y)]).toEqual(['2', '1']);
    expect(solveLinearSystem('2x + 2y = 4; x + y = 2').kind).toBe('all');
    expect(solveLinearSystem('2x + 2y = 4; x + y = 3').kind).toBe('none');
    expect(solveLinearSystem('0x + 0y = 0; x + y = 3').kind).toBe('all');
    expect(solveLinearSystem('0x + 0y = 1; x + y = 3').kind).toBe('none');
  });

  it('rejects nonlinear, variable-divisor and malformed relations', () => {
    expect(() => solveLinearRelation('x² = 4')).toThrow();
    expect(() => solveLinearRelation('x / x = 1')).toThrow('division_by_variable_unsupported');
    expect(() => solveLinearRelation('x + 1')).toThrow('relation_operator_required');
    expect(() => solveLinearSystem('x + y = 4')).toThrow('two_equations_required');
  });

  it('routes equations, inequalities, and systems through the validated shared activity contract', () => {
    for (const id of ['equation:variables:2(x+3)=x+10', 'equation:fractional:x/2+1=3/4', 'inequality:negative:2x+3>5x-6', 'equation:identity:2x+1=2x+1', 'equation:contradiction:2x+1=2x+2', 'system:unique:2x+y=5;x-y=1', 'system:infinite:2x+2y=4;x+y=2', 'system:none:2x+2y=4;x+y=3']) {
      expect(InteractiveActivitySchema.safeParse(existingMathActivitySamples[id]).success, id).toBe(true);
    }
  });
});
