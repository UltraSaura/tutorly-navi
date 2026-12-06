/**
 * Decision checkpoints: the learner chooses the next mathematical step
 * instead of executing an instruction. Family-agnostic: any validated engine
 * can describe a decision with one correct candidate and a list of
 * distractors that each correspond to a real procedural mistake.
 */
export type CheckpointKind = 'calculation' | 'decision';

export interface DecisionOption { id: string; label: string }
/** A candidate answer. `reconsider` is the question asked back when a learner picks this distractor. */
export interface DecisionCandidate { id: string; label: string; reconsider?: string }

export interface DecisionChoices {
  /** Displayed order. Never carries which option is correct. */
  options: DecisionOption[];
  correctOptionId: string;
  /** What to think about again, per distractor. Never names the correct option. */
  reconsider: Record<string, string>;
}

const normalizeLabel = (label: string) => label.toLocaleLowerCase('fr-FR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * Builds a single-choice decision. Distractors that repeat the correct option
 * or each other are dropped, so two options can never mean the same thing.
 * The correct option's position is derived from `seed`, which makes it vary
 * between situations while staying identical for the same situation.
 */
export function buildDecisionChoices(seed: number, correct: DecisionCandidate, distractors: DecisionCandidate[], size = 3): DecisionChoices {
  const seen = new Set([normalizeLabel(correct.label)]);
  const kept: DecisionCandidate[] = [];
  for (const candidate of distractors) {
    const key = normalizeLabel(candidate.label);
    if (!key || seen.has(key) || candidate.id === correct.id || kept.some(item => item.id === candidate.id)) continue;
    seen.add(key);
    kept.push(candidate);
    if (kept.length === size - 1) break;
  }
  if (kept.length === 0) throw new Error('A decision checkpoint needs at least one distinct distractor.');
  const position = Math.abs(Math.trunc(seed)) % (kept.length + 1);
  const ordered = [...kept.slice(0, position), correct, ...kept.slice(position)];
  return {
    options: ordered.map(({ id, label }) => ({ id, label })),
    correctOptionId: correct.id,
    reconsider: Object.fromEntries(kept.map(candidate => [candidate.id, candidate.reconsider ?? ''])),
  };
}

/** Structural rules every decision must satisfy; an empty list means the decision is valid. */
export function validateDecisionChoices(choices: DecisionChoices): string[] {
  const issues: string[] = [];
  if (choices.options.length < 2) issues.push('fewer than two options');
  if (choices.options.filter(option => option.id === choices.correctOptionId).length !== 1) issues.push('not exactly one correct option');
  if (new Set(choices.options.map(option => option.id)).size !== choices.options.length) issues.push('duplicate option id');
  if (new Set(choices.options.map(option => normalizeLabel(option.label))).size !== choices.options.length) issues.push('duplicate option label');
  if (choices.options.some(option => !option.label.trim())) issues.push('empty option label');
  return issues;
}

export const NEUTRAL_DECISION_FEEDBACK = 'Pas encore. Regarde le calcul posé et réfléchis à ce qui manque.';

/** Feedback after a wrong decision: what to reconsider, never the correct option. */
export function decisionRetryFeedback(choices: DecisionChoices, optionId: string): string {
  return choices.reconsider[optionId] || NEUTRAL_DECISION_FEEDBACK;
}

export type CheckpointEvidenceFacet = 'procedural_decision' | 'numerical_calculation';

export interface CheckpointEvidence {
  eventKind: 'assisted_success' | 'independent_success' | 'correct_attempt';
  evidenceClass: 'assisted' | 'independent' | 'correct';
  facet: CheckpointEvidenceFacet;
  assisted: boolean;
}

/**
 * Evidence for a validated checkpoint, using only existing event kinds and classes.
 * An unassisted decision is recorded as a correct attempt, not as independent
 * success: choosing among options does not show mastery of the whole procedure.
 */
export function classifyCheckpointEvidence(input: { kind: CheckpointKind; previousIncorrectAttempts: number; hintsUsed: number; demonstrationViewed: boolean; guidedSupportUsed?: boolean }): CheckpointEvidence {
  const assisted = input.previousIncorrectAttempts > 0 || input.hintsUsed > 0 || input.demonstrationViewed || input.guidedSupportUsed === true;
  const facet: CheckpointEvidenceFacet = input.kind === 'decision' ? 'procedural_decision' : 'numerical_calculation';
  if (assisted) return { eventKind: 'assisted_success', evidenceClass: 'assisted', facet, assisted };
  return input.kind === 'decision'
    ? { eventKind: 'correct_attempt', evidenceClass: 'correct', facet, assisted }
    : { eventKind: 'independent_success', evidenceClass: 'independent', facet, assisted };
}
