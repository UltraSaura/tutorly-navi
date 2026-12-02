import { describe, expect, it } from 'vitest';
import {
  buildUnifiedStudentContext,
  hasMinimumUnifiedStudentContext,
  isUnifiedTutorExplainEnabledFor,
  resolveUnifiedSimilarExample,
  supportsUnifiedTutorLanguage,
} from './unifiedTutorRouting';

describe('unified Tutor routing', () => {
  it('enables only when the flag and an allowed preview or dev host are both present', () => {
    expect(isUnifiedTutorExplainEnabledFor(true, 'tutorly-navi-abc-stuwy.vercel.app', false)).toBe(true);
    expect(isUnifiedTutorExplainEnabledFor(false, 'tutorly-navi-abc-stuwy.vercel.app', false)).toBe(false);
    expect(isUnifiedTutorExplainEnabledFor(true, 'stuwy.vercel.app', false)).toBe(false);
    expect(isUnifiedTutorExplainEnabledFor(true, 'stuwy.example.com', false)).toBe(false);
    expect(isUnifiedTutorExplainEnabledFor(true, 'localhost', true)).toBe(true);
  });

  it('uses the selected operation-compatible example and never returns the original exercise', () => {
    expect(resolveUnifiedSimilarExample('44 × 9', '33 × 4')).toBe('33 × 4');
    expect(resolveUnifiedSimilarExample('44 × 9', '44 × 9')).not.toBe('44 × 9');
    expect(resolveUnifiedSimilarExample('44 × 9', '347 ÷ 6')).not.toBe('347 ÷ 6');
    expect(resolveUnifiedSimilarExample('100 ÷ 6', '347 ÷ 6')).toBe('347 ÷ 6');
    expect(resolveUnifiedSimilarExample('x + 3 = 9', '33 × 4')).toBeNull();
    expect(resolveUnifiedSimilarExample('100 ÷ 0', '347 ÷ 6')).toBeNull();
    expect(resolveUnifiedSimilarExample('9999999999 × 9999999999', '3333333333 × 4444444444')).toBeNull();
  });

  it('requires an authenticated learner and preserves only known curriculum context', () => {
    expect(buildUnifiedStudentContext({ language: 'fr' })).toBeNull();
    expect(buildUnifiedStudentContext({ learnerId: 'learner-a', countryCode: 'fr', grade: 'CM1', language: 'fr' })).toEqual({
      learnerId: 'learner-a', countryCode: 'fr', grade: 'CM1', language: 'fr',
      curriculum: undefined, curriculumVersion: undefined, subject: undefined, objective: undefined, objectiveId: undefined, prerequisites: undefined, previousAttempts: undefined,
    });
    expect(hasMinimumUnifiedStudentContext(buildUnifiedStudentContext({ learnerId: 'learner-a', countryCode: 'fr', grade: 'CM1', language: 'fr' }))).toBe(true);
    expect(hasMinimumUnifiedStudentContext(buildUnifiedStudentContext({ learnerId: 'learner-a', language: 'fr' }))).toBe(false);
  });

  it('keeps English users on the existing localized Tutor explanation until unified copy is translated', () => {
    expect(supportsUnifiedTutorLanguage('fr')).toBe(true);
    expect(supportsUnifiedTutorLanguage('fr-CA')).toBe(true);
    expect(supportsUnifiedTutorLanguage('en')).toBe(false);
  });
});
