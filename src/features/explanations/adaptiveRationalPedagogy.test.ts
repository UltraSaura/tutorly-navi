import { describe, expect, it } from 'vitest';
import { fractionConceptSupport, numericConceptSupport } from './adaptiveRationalPedagogy';
import { resolveAdaptiveTeachingPolicy } from './adaptiveTeachingPolicy';
import { buildUnifiedNumberTask } from './unifiedNumberEngine';

describe('adaptive rational pedagogy', () => {
  it('uses concrete fraction support even for an older learner needing remediation', () => {
    const profile = { countryCode: 'fr', grade: 'Terminale' };
    expect(fractionConceptSupport('addition', resolveAdaptiveTeachingPolicy(profile, 'intensive').approach)).toContain('bandes');
    expect(fractionConceptSupport('addition', resolveAdaptiveTeachingPolicy(profile, 'guided').approach)).toContain('unité fractionnaire');
  });
  it('distinguishes the mathematical meaning of fraction operations', () => {
    expect(fractionConceptSupport('division', 'reasoning')).toContain('diviseur non nul');
    expect(fractionConceptSupport('comparison', 'concrete')).toContain('même longueur');
    expect(fractionConceptSupport('simplification', 'concrete')).toContain('sans changer');
    expect(fractionConceptSupport('multiplication', 'concrete')).toContain('part');
  });
  it('does not apply decimal addition rules to multiplication and division', () => {
    const mul = buildUnifiedNumberTask({ kind: 'decimal-multiplication', values: ['1,2', '0,3'] });
    const div = buildUnifiedNumberTask({ kind: 'decimal-division', values: ['1,2', '0,3'] });
    expect(mul.result).toBe('0,36');
    expect(div.result).toBe('4');
    expect(mul.steps[0].explanation).toContain('échelle');
    expect(div.steps[0].explanation).toContain('même puissance de dix');
    expect(mul.steps[0].hints.join(' ')).not.toContain('Aligne les virgules');
    expect(div.steps[0].hints.join(' ')).not.toContain('Aligne les virgules');
    expect(mul.steps[0].explanation).not.toContain(mul.result);
    expect(buildUnifiedNumberTask({ kind: 'decimal-multiplication', values: ['1,2','0'] }).steps[2].explanation).not.toContain('÷ 0');
    expect(() => buildUnifiedNumberTask({ kind: 'decimal-division', values: ['1,2','0'] })).toThrow();
  });
  it('keeps decimal place value distinct from ratio and percentage concepts', () => {
    expect(numericConceptSupport('decimal-addition', 'concrete')).toContain('parts de même taille');
    expect(numericConceptSupport('proportion-missing', 'reasoning')).toContain('rapport');
    expect(numericConceptSupport('percentage-of', 'guided')).toContain('cent');
  });
});
