import { describe, expect, it } from 'vitest';
import { classifyLessonMastery } from './lessonMasteryEvidence';

describe('classifyLessonMastery', () => {
  it('accepts a threshold pass on the first unaided attempt as independent', () => {
    expect(classifyLessonMastery({ score: 0.8, threshold: 0.8 })).toBe('independent');
  });
  it.each([{ retries: 1 }, { hints: 1 }, { disclosedAnswers: 1 }, { guided: true }])('keeps success with support as assisted (%o)', (support) => {
    expect(classifyLessonMastery({ score: 1, threshold: 0.8, ...support })).toBe('assisted');
  });
  it('does not pass below threshold, even if supported', () => {
    expect(classifyLessonMastery({ score: 0.79, threshold: 0.8, hints: 1 })).toBe('in_progress');
  });
});
