import { describe, expect, it } from 'vitest';
import { teachingSectionsToInteractivePractice } from './teachingPracticeAdapter';

describe('teachingSectionsToInteractivePractice', () => {
  it('adapts the selected multiplication example for both interactive modes', () => {
    const practice = teachingSectionsToInteractivePractice({
      exercise: '44 × 9',
      concept: 'Multiply equal groups.',
      example: 'Guided example: 33 × 4',
      method: 'Use equal groups.',
      currentExercise: '44 × 9',
      pitfall: 'Do not mix the factors.',
      check: 'Check the number of groups.',
      practice: '',
      parentHelpHint: '',
      steps: [
        { title: 'See it', body: 'Look at 33 × 4 as four groups of 33.', icon: 'magnifier', kind: 'example' },
        { title: 'Apply it', body: 'Add the equal groups in the different example.', icon: 'checklist', kind: 'strategy' },
      ],
    }, 'fr');

    expect(practice?.similarProblem).toContain('33 × 4');
    expect(practice?.animationSteps).toHaveLength(2);
    expect(practice?.animationSteps?.every(step => step.equation.includes('33 × 4'))).toBe(true);
    expect(practice?.understandingCheck?.question).toBe('Combien font 3 × 4 ?');
    expect(practice?.retryPrompt).toContain('exercice original');
  });
});
