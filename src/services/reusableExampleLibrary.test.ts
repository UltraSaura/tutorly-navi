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
  validateReusableArtifact,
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
    teachingMethod: 'guided example',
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

  it('rejects a different expression that gives the original homework answer', () => {
    expect(hasOriginalHomeworkCollision('33*4', '44*3')).toBe(true);
    expect(normalizeMathematicalSignature('3*(11+3)')).toBeNull();
    expect(normalizeMathematicalSignature('33*4 + 2')).toBeNull();
  });

  it('reuses a compatible changed example but rejects grade, language and curriculum mismatches', () => {
    const request = buildReusableExampleMetadata({ sourcePrompt: '42 × 7', language: 'fr', schoolLevel: 'CM2', country: 'France', curriculum: 'Programme national français', difficultyBand: 'two_digit_example_required' });
    expect(chooseReusableExample([candidate()], request)?.exampleSignature).toBe('33*4');
    expect(chooseReusableExample([candidate({ gradeLevel: 'ce2' })], request)).toBeNull();
    expect(chooseReusableExample([candidate({ language: 'en' })], request)).toBeNull();
    expect(chooseReusableExample([candidate({ curriculumKey: 'other' })], request)).toBeNull();
    expect(chooseReusableExample([candidate({ teachingMethod: 'fraction representation' })], request)).toBeNull();
    expect(chooseReusableExample([candidate({ difficultyBand: 'three_digit_example_required' })], request)).toBeNull();
  });

  it('simulates five students with exactly two provider generations and collision-safe reuse', () => {
    const library: ReusableExampleRecord[] = [];
    let generations = 0;
    const requests = ['33 × 9', '42 × 7', '33 × 4', '4 x 33', '81 × 6'];
    requests.forEach((sourcePrompt, index) => {
      const request = buildReusableExampleMetadata({ sourcePrompt, language: 'fr', schoolLevel: 'CM2', country: 'France', curriculum: 'Programme national français', difficultyBand: 'two_digit_example_required' });
      const reused = chooseReusableExample(library, request);
      if (reused) return;
      generations += 1;
      const exampleSignature = index === 0 ? '33*4' : '33*5';
      library.push(candidate({ id: String(index), exampleSignature, sourceSignature: request.sourceSignature }));
    });
    expect(generations).toBe(2);
    expect(library.map((entry) => entry.exampleSignature)).toEqual(['33*4', '33*5']);
  });

  it('validates the mathematics and structure before technical reuse', () => {
    const request = buildReusableExampleMetadata({ sourcePrompt: '33 × 9', language: 'fr', schoolLevel: 'CM2', country: 'France', curriculum: 'Programme national français', difficultyBand: 'two_digit_example_required' });
    const artifact = candidate().artifact;
    artifact.animationSteps = [
      { title: 'Multiply', equation: '33 × 4 = 132', explanation: 'Multiply the groups.', highlight: ['33 × 4'] },
      { title: 'Check', equation: '132 = 132', explanation: 'The result is consistent.', highlight: ['132 = 132'] },
    ];
    artifact.understandingCheck = { question: 'What is 2 × 4?', choices: ['6', '8', '10'], correctChoice: '8', explanation: 'Two groups of four make eight.' };
    expect(validateReusableArtifact(artifact, request).valid).toBe(true);
    expect(validateReusableArtifact({ ...artifact, animationSteps: [{ ...artifact.animationSteps[0], equation: '33 × 4 = 133' }, artifact.animationSteps[1]] }, request).valid).toBe(false);
    expect(validateReusableArtifact({ ...artifact, similarProblem: '33 × 9' }, request).valid).toBe(false);
    expect(validateReusableArtifact({ ...artifact, retryPrompt: 'The answer is 297.' }, request).reason).toBe('artifact reveals the original homework answer');
    expect(validateReusableArtifact({ ...artifact, understandingCheck: { ...artifact.understandingCheck!, question: 'What is 2 × 4?', choices: ['8', '9', '10'], correctChoice: '9' } }, request).reason).toBe('understanding check is mathematically inconsistent');
    expect(validateReusableArtifact({ ...artifact, understandingCheck: { ...artifact.understandingCheck!, question: 'What is 2 + 4?' } }, request).reason).toBe('understanding check is mathematically inconsistent');
  });

  it('does not reuse examples when the learner curriculum context is unknown', () => {
    const request = buildReusableExampleMetadata({ sourcePrompt: '42 × 7', language: 'fr', schoolLevel: 'CM2', difficultyBand: 'two_digit_example_required' });
    expect(chooseReusableExample([candidate()], request)).toBeNull();
  });
});
