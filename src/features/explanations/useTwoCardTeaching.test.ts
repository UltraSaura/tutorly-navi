import { describe, expect, it } from 'vitest';
import { buildDeterministicTeachingFallback } from './useTwoCardTeaching';
import { teachingSectionsToInteractivePractice } from './teachingPracticeAdapter';

describe('buildDeterministicTeachingFallback', () => {
  it('creates a localized, different multiplication example with consistent guided steps', () => {
    const fallback = buildDeterministicTeachingFallback('88 × 8', 'French');

    expect(fallback.example).not.toContain('88 × 8');
    const exampleExpression = fallback.example.replace(/^Exemple guidé\s*:\s*/i, '').trim();
    expect(fallback.steps?.[0].body).toContain(exampleExpression);
    expect(fallback.steps).toHaveLength(3);
    expect(fallback.currentExercise).not.toContain('704');
    expect(fallback.pitfall).toContain('exemple');

    const practice = teachingSectionsToInteractivePractice(fallback, 'fr');
    expect(practice?.similarProblem).toBe(exampleExpression);
    expect(practice?.animationSteps?.every(step => step.equation === exampleExpression)).toBe(true);
  });

  it('uses the borrowing method for subtraction without solving the original', () => {
    const fallback = buildDeterministicTeachingFallback('52 − 38', 'English');

    expect(fallback.example).not.toContain('52 − 38');
    expect(fallback.steps?.[1].body).toMatch(/Exchange|place value|regroup/i);
    expect(fallback.steps?.every(step => !step.body.includes('14'))).toBe(true);
  });
});
