import { describe, expect, it } from 'vitest';
import { buildDivisionEngine } from '@/utils/unifiedArithmeticEngine';
import { divisionFeedback, divisionHints, hasVerifiedDivisionContext, previewDivisionContext, teachDivision } from './divisionPedagogy';

const engine = buildDivisionEngine(347, 6);
const checkpoint = engine.steps[1];

describe('division pedagogy', () => {
  it('adapts the same valid example to CM1 and CM2', () => {
    expect(teachDivision(engine, 'intro', null, previewDivisionContext('CM1'))).toMatch(/jetons/);
    expect(teachDivision(engine, 'intro', null, previewDivisionContext('CM2'))).toMatch(/plus grandes valeurs/);
    expect(teachDivision(engine, 'consider', engine.steps[0], previewDivisionContext('CM2'))).toMatch(/3 centaines.*dizaines/);
  });

  it('keeps narration language and curriculum separate and labels unknown context', () => {
    const cm2 = previewDivisionContext('CM2');
    expect(hasVerifiedDivisionContext({ ...cm2, language: 'en' })).toBe(true);
    expect(teachDivision(engine, 'intro', null, { ...cm2, language: 'en' })).toContain('largest place value');
    expect(hasVerifiedDivisionContext({ ...cm2, countryCode: undefined })).toBe(false);
    expect(hasVerifiedDivisionContext({ ...cm2, curriculumVersion: undefined })).toBe(false);
    expect(teachDivision(engine, 'intro', null, { language: 'fr' })).toMatch(/programme est incomplet/);
  });

  it('responds to high and low guesses and keeps early hints free of the answer', () => {
    expect(divisionFeedback(checkpoint, 6, 6, 1)).toMatch(/plus petite/);
    expect(divisionFeedback(checkpoint, 6, 4, 1)).toMatch(/plus grande/);
    expect(divisionFeedback(checkpoint, 6, 4, 2)).toMatch(/groupes/);
    expect(divisionHints(checkpoint, 6).join(' ')).not.toMatch(/\b5\b|\b30\b/);
  });
});
