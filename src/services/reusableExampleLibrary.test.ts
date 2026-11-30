import { describe, expect, it } from 'vitest';
import {
  __reusableExampleLibraryTest,
  type ReusableExampleRecord,
} from './reusableExampleLibrary';

const {
  normalizeMathematicalSignature,
  hasOriginalHomeworkCollision,
  chooseReusableExample,
  buildReusableExampleMetadata,
} = __reusableExampleLibraryTest;

function candidate(overrides: Partial<ReusableExampleRecord> = {}): ReusableExampleRecord {
  return {
    id: 'one',
    sourceSignature: '9*33',
    exampleSignature: '33*4',
    exerciseFamily: 'multiplication',
    gradeLevel: 'cm2',
    countryCode: 'france',
    curriculumKey: 'programme national français',
    language: 'fr',
    difficultyBand: 'two_digit_example_required',
    teachingMethod: 'array',
    artifact: { concept: 'c', similarProblem: '33 × 4', method: 'm', retryPrompt: 'r' },
    validationStatus: 'technical_validated',
    usageCount: 1,
    qualityScore: 0,
    ...overrides,
  };
}

describe('reusable pedagogical example library', () => {
  it('normalizes multiplication glyphs and commutative operand order', () => {
    expect(normalizeMathematicalSignature('33*4')).toBe('33*4');
    expect(normalizeMathematicalSignature('4 × 33')).toBe('33*4');
    expect(normalizeMathematicalSignature('33 x 4')).toBe('33*4');
  });

  it('excludes the original and reordered equivalent homework', () => {
    expect(hasOriginalHomeworkCollision('33*4', '33*4')).toBe(true);
    expect(normalizeMathematicalSignature('4 × 33')).toBe(normalizeMathematicalSignature('33 × 4'));
    expect(chooseReusableExample([candidate({ exampleSignature: '33*4' })], {
      ...buildReusableExampleMetadata({ sourcePrompt: '33 × 4', language: 'fr', schoolLevel: 'CM2', country: 'France', curriculum: 'Programme national français', difficultyBand: 'two_digit_example_required' }),
    })).toBeNull();
  });

  it('reuses a compatible changed example but rejects grade, language and curriculum mismatches', () => {
    const request = buildReusableExampleMetadata({ sourcePrompt: '42 × 7', language: 'fr', schoolLevel: 'CM2', country: 'France', curriculum: 'Programme national français', difficultyBand: 'two_digit_example_required' });
    expect(chooseReusableExample([candidate()], request)?.exampleSignature).toBe('33*4');
    expect(chooseReusableExample([candidate({ gradeLevel: 'ce2' })], request)).toBeNull();
    expect(chooseReusableExample([candidate({ language: 'en' })], request)).toBeNull();
    expect(chooseReusableExample([candidate({ curriculumKey: 'other' })], request)).toBeNull();
  });
});
