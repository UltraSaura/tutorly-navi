import { describe, expect, it } from 'vitest';
import { algebraConceptSupport } from './adaptiveAlgebraPedagogy';
import { resolveAdaptiveTeachingPolicy } from './adaptiveTeachingPolicy';

describe('adaptive algebra pedagogy', () => {
  it.each(['CP','CM2','6e','3e','2nde','Terminale'])('allows concrete remediation at %s', grade => {
    const approach=resolveAdaptiveTeachingPolicy({countryCode:'fr',grade},'intensive').approach;
    expect(algebraConceptSupport('linear-relation','equation',approach)).toContain('balance');
    expect(algebraConceptSupport('linear-relation','inequality',approach)).toContain('droite graduée');
  });
  it('distinguishes equations, inequalities, systems and expression transformations',()=>{
    expect(algebraConceptSupport('linear-relation','equation','reasoning')).toContain('non nul');
    expect(algebraConceptSupport('linear-relation','inequality','reasoning')).toContain('inverse');
    expect(algebraConceptSupport('linear-relation','system','reasoning')).toContain('substitution');
    expect(algebraConceptSupport('algebra-transformation','factor','reasoning')).toContain('développement');
    expect(algebraConceptSupport('algebra-transformation','distribute','concrete')).toContain('chacune');
    expect(algebraConceptSupport('linear-function',undefined,'guided')).toBeNull();
  });
});
