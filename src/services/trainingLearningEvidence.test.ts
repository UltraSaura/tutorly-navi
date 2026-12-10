import { describe, expect, it } from 'vitest';
import { eligibleTrainingObjectiveIds, trainingAnswerEvidenceOutcomes } from './trainingLearningEvidence';

const objective = '11111111-2222-4333-8444-555555555555';

describe('practice learning evidence', () => {
  it('uses only explicit, valid curriculum objective IDs and removes duplicates', () => {
    expect(eligibleTrainingObjectiveIds([objective, objective, 'fractions', ''])).toEqual([objective]);
    expect(eligibleTrainingObjectiveIds(null)).toEqual([]);
  });

  it('records an unaided first correct response as independent success', () => {
    expect(trainingAnswerEvidenceOutcomes({ isCorrect: true, attemptNumber: 1, hintLevel: 0 })).toEqual([
      { eventKind: 'correct_attempt', evidenceClass: 'correct' },
      { eventKind: 'independent_success', evidenceClass: 'independent' },
    ]);
  });

  it('keeps wrong attempts distinct from success and does not grade unknown answers', () => {
    expect(trainingAnswerEvidenceOutcomes({ isCorrect: false, attemptNumber: 1, hintLevel: 0 })).toEqual([
      { eventKind: 'incorrect_attempt', evidenceClass: 'incorrect' },
    ]);
    expect(trainingAnswerEvidenceOutcomes({ isCorrect: null, attemptNumber: 1, hintLevel: 0 })).toEqual([]);
  });

  it('classifies correct results after hints or retries as assisted success', () => {
    expect(trainingAnswerEvidenceOutcomes({ isCorrect: true, attemptNumber: 1, hintLevel: 1 })[1]).toEqual({
      eventKind: 'assisted_success', evidenceClass: 'assisted',
    });
    expect(trainingAnswerEvidenceOutcomes({ isCorrect: true, attemptNumber: 2, hintLevel: 0 })[1]).toEqual({
      eventKind: 'assisted_success', evidenceClass: 'assisted',
    });
  });
});
