import { describe, expect, it } from 'vitest';
import { buildDivisionEngine } from '@/utils/unifiedArithmeticEngine';
import { resolveAdaptiveTeachingPolicy } from './adaptiveTeachingPolicy';
import { adaptiveColumnIntro } from './unifiedTeachingNarration';
import { teachDivision } from './divisionPedagogy';

describe('adaptive arithmetic introductions', () => {
  it.each(['CP', 'CE1', 'CE2', 'CM1', 'CM2', '6e', '5e', '4e', '3e', '2nde', '1re', 'Terminale'])('supports concrete remediation and independent wording in %s without exposing the result', grade => {
    const profile = { countryCode: 'fr', grade };
    const concrete = resolveAdaptiveTeachingPolicy(profile, 'intensive').approach;
    const independent = resolveAdaptiveTeachingPolicy(profile, 'independent').approach;
    expect(adaptiveColumnIntro('addition', 47, 28, concrete)).toContain('objets');
    expect(adaptiveColumnIntro('addition', 47, 28, concrete)).not.toContain('75');
    expect(adaptiveColumnIntro('subtraction', 47, 28, concrete)).toContain('objets');
    expect(adaptiveColumnIntro('subtraction', 47, 28, concrete)).not.toContain('19');
    expect(adaptiveColumnIntro('subtraction', 47, 28, independent)).toContain('vérifie');
  });
  it('uses mathematical reasoning at secondary level, with a conservative fallback elsewhere', () => {
    const secondary = resolveAdaptiveTeachingPolicy({ countryCode: 'fr', grade: 'Terminale' }, 'guided').approach;
    expect(adaptiveColumnIntro('addition', 47, 28, secondary)).toContain('valeurs de position');
    expect(adaptiveColumnIntro('subtraction', 47, 28, secondary)).toContain('addition inverse');
    const unknown = resolveAdaptiveTeachingPolicy({ countryCode: 'ca', grade: 'Terminale' }, 'guided').approach;
    expect(adaptiveColumnIntro('addition', 47, 28, unknown)).toContain('Aligne');
  });
  it('preserves general-context warning in division while adapting to support at any age', () => {
    const engine = buildDivisionEngine(347, 6);
    const profile = { countryCode: 'fr', grade: 'Terminale', language: 'fr' as const };
    const concrete = resolveAdaptiveTeachingPolicy(profile, 'intensive').approach;
    const reasoning = resolveAdaptiveTeachingPolicy(profile, 'guided').approach;
    expect(teachDivision(engine, 'intro', null, { ...profile, adaptiveApproach: concrete })).toContain('jetons');
    const text = teachDivision(engine, 'intro', null, { ...profile, adaptiveApproach: reasoning });
    expect(text).toContain('quotient entier');
    expect(text).toContain('programme est incomplet');
    expect(text).not.toContain('57');
  });
});
