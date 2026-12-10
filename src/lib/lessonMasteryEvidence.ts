export type LessonMasteryClassification = 'independent' | 'assisted' | 'in_progress';

/** A pass counts as independent only when the learner succeeds on the first attempt without help. */
export function classifyLessonMastery(input: {
  score: number;
  threshold: number;
  retries?: number;
  hints?: number;
  disclosedAnswers?: number;
  guided?: boolean;
}): LessonMasteryClassification {
  if (input.score < input.threshold) return 'in_progress';
  return (input.retries ?? 0) === 0 && (input.hints ?? 0) === 0 && (input.disclosedAnswers ?? 0) === 0 && !input.guided
    ? 'independent'
    : 'assisted';
}
