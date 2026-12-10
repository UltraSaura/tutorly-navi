import type { LearningEvidenceClass, LearningEvidenceEventKind } from './learningEvidence';

const OBJECTIVE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type TrainingEvidenceOutcome = {
  eventKind: LearningEvidenceEventKind;
  evidenceClass: LearningEvidenceClass;
};

/** Use only the item's explicit curriculum objective links; never infer links from its wording. */
export function eligibleTrainingObjectiveIds(objectiveIds: string[] | null | undefined): string[] {
  return [...new Set((objectiveIds ?? []).filter((id) => OBJECTIVE_UUID.test(id)))];
}

/** Independent success requires a correct first check without hints or prior retries. */
export function trainingAnswerEvidenceOutcomes(input: {
  isCorrect: boolean | null;
  attemptNumber: number;
  hintLevel: number;
}): TrainingEvidenceOutcome[] {
  if (input.isCorrect === null) return [];
  if (!input.isCorrect) return [{ eventKind: 'incorrect_attempt', evidenceClass: 'incorrect' }];

  const success: TrainingEvidenceOutcome = input.attemptNumber === 1 && input.hintLevel === 0
    ? { eventKind: 'independent_success', evidenceClass: 'independent' }
    : { eventKind: 'assisted_success', evidenceClass: 'assisted' };

  return [
    { eventKind: 'correct_attempt', evidenceClass: 'correct' },
    success,
  ];
}
