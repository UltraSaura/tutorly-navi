/**
 * Teacher–student dialogue for Unified Explain.
 *
 * Presentation states describe what the learner is expected to do right now.
 * They are derived from the existing session (active checkpoint, validated
 * answer, current event) and never drive the mathematical engines.
 * Every sentence is built from validated engine steps; nothing here knows a
 * specific example.
 */
import type { MultiplicationAdditionStep, MultiplicationDigitStep } from '@/utils/unifiedMultiplicationEngine';

export type PresentationState = 'observe' | 'interact' | 'feedback' | 'progress';
export type FeedbackOutcome = 'correct' | 'retry';

export interface PresentationInput {
  /** A checkpoint is displayed for the current event. */
  checkpointActive: boolean;
  /** The learner's answer to that checkpoint was validated. */
  checkpointResolved: boolean;
  /** A corrective message is displayed and the learner must try again. */
  retryFeedbackShown: boolean;
  eventKind: 'intro' | 'calculation' | 'sum' | 'complete';
  eventIndex: number;
}

export interface Presentation {
  state: PresentationState;
  outcome: FeedbackOutcome | null;
  /** Short teacher cue, always displayed with an icon so colour is never the only signal. */
  cue: string;
  /** The response field or manipulation target accepts input. */
  inputActive: boolean;
}

export function derivePresentation(input: PresentationInput): Presentation {
  if (input.checkpointActive) {
    if (input.checkpointResolved) return { state: 'feedback', outcome: 'correct', cue: 'Bien joué', inputActive: false };
    if (input.retryFeedbackShown) return { state: 'feedback', outcome: 'retry', cue: 'Réessayons ensemble', inputActive: true };
    return { state: 'interact', outcome: null, cue: 'Regarde', inputActive: true };
  }
  if (input.eventKind === 'complete') return { state: 'feedback', outcome: 'correct', cue: 'Bravo', inputActive: false };
  if (input.eventKind === 'intro' || input.eventIndex <= 1) return { state: 'observe', outcome: null, cue: 'Regarde', inputActive: false };
  return { state: 'progress', outcome: null, cue: 'Continuons', inputActive: false };
}

/** Label shown on the answer area while the learner has to act. */
export const STUDENT_TURN_LABEL = 'À toi !';

/** Validated-answer messages open with one of these words; the session uses it to unlock « Continuer ». */
export function isCorrectFeedback(feedback: string | null | undefined): boolean {
  return /^(Correct|Exact|Bravo)(?![\p{L}])/u.test(feedback ?? '');
}

const places = ['unités', 'dizaines', 'centaines', 'milliers', 'dizaines de milliers'];
const singularPlaces = ['unité', 'dizaine', 'centaine', 'millier', 'dizaine de milliers'];
const placeName = (column: number) => places[column] ?? `unités du rang ${column + 1}`;
const quantity = (count: number, column: number) => `${count} ${count <= 1 ? singularPlaces[column] ?? `unité du rang ${column + 1}` : placeName(column)}`;
const list = (values: number[]) => values.length <= 1 ? values.join('') : `${values.slice(0, -1).join(', ')} et ${values[values.length - 1]}`;

export interface MultiplicationDialogueContext {
  /** The multiplier has several digits, so each of its digits opens a new line. */
  multiRow: boolean;
  /** This is the leftmost digit of the multiplicand for the current line. */
  lastInRow: boolean;
}

/** Teacher sentence that points at the active column before the learner acts. Never contains a result. */
export function multiplicationLead(step: MultiplicationDigitStep, context: MultiplicationDialogueContext): string {
  const reminder = step.incomingCarry > 0 ? ' N’oublie pas la retenue.' : '';
  if (step.multiplicandColumn === 0) {
    if (step.row === 0) return 'On commence par les unités, à droite.';
    return `On multiplie maintenant par le chiffre des ${placeName(step.row)} : ${step.multiplierDigit}. On repart des unités, à droite.`;
  }
  const opening = context.multiRow && step.row > 0 ? `Toujours avec ${step.multiplierDigit}, passons` : 'Passons';
  return `${opening} aux ${placeName(step.multiplicandColumn)}.${reminder}`;
}

/** The exact action expected from the learner for this column. */
export function multiplicationInstruction(step: MultiplicationDigitStep): string {
  return `Multiplie ${step.multiplicandDigit} par ${step.multiplierDigit}${step.incomingCarry > 0 ? `, puis ajoute ${step.incomingCarry}` : ''}.`;
}

/** Integrated calculation shown next to the response field; the result stays hidden until validated. */
export function multiplicationExpression(step: MultiplicationDigitStep): string {
  return `${step.multiplicandDigit} × ${step.multiplierDigit}${step.incomingCarry > 0 ? ` + ${step.incomingCarry}` : ''}`;
}

/** Feedback after a validated answer: what the number means in place value. */
export function multiplicationConsequence(step: MultiplicationDigitStep): string {
  const column = step.resultPosition;
  if (step.outgoingCarry > 0) {
    return `Exact ! ${quantity(step.intermediate, column)}, c’est ${quantity(step.outgoingCarry, column + 1)} et ${quantity(step.writtenDigit, column)}.`;
  }
  return `Exact ! ${quantity(step.intermediate, column)} : ça tient dans la colonne des ${placeName(column)}.`;
}

/** Teacher sentence said while the board writes the validated digits. */
export function multiplicationWriteAction(step: MultiplicationDigitStep, context: MultiplicationDialogueContext): string {
  const column = placeName(step.resultPosition);
  if (step.outgoingCarry === 0) return `J’écris ${step.writtenDigit} dans la colonne des ${column}.`;
  if (context.lastInRow) return `J’écris ${step.writtenDigit} dans la colonne des ${column} et ${step.outgoingCarry} juste à gauche, dans celle des ${placeName(step.resultPosition + 1)}.`;
  return `J’écris ${step.writtenDigit} dans la colonne des ${column} et je garde ${step.outgoingCarry} en retenue pour la colonne suivante.`;
}

export function sumLead(step: MultiplicationAdditionStep): string {
  if (step.column === 0) return 'Additionnons maintenant les deux lignes. On commence par les unités, à droite.';
  return `Passons aux ${placeName(step.column)}.${step.incomingCarry > 0 ? ' N’oublie pas la retenue.' : ''}`;
}

export function sumInstruction(step: MultiplicationAdditionStep): string {
  return `Additionne ${list(step.addends)}${step.incomingCarry > 0 ? `, puis ajoute la retenue ${step.incomingCarry}` : ''}.`;
}

export function sumExpression(step: MultiplicationAdditionStep): string {
  return [...step.addends, ...(step.incomingCarry > 0 ? [step.incomingCarry] : [])].join(' + ');
}

export function sumConsequence(step: MultiplicationAdditionStep): string {
  if (step.outgoingCarry > 0) {
    return `Exact ! ${quantity(step.total, step.column)}, c’est ${quantity(step.outgoingCarry, step.column + 1)} et ${quantity(step.writtenDigit, step.column)}.`;
  }
  return `Exact ! ${quantity(step.total, step.column)} : ça tient dans la colonne des ${placeName(step.column)}.`;
}

export function sumWriteAction(step: MultiplicationAdditionStep): string {
  const column = placeName(step.column);
  return step.outgoingCarry > 0
    ? `J’écris ${step.writtenDigit} dans la colonne des ${column} et je garde ${step.outgoingCarry} en retenue pour la colonne suivante.`
    : `J’écris ${step.writtenDigit} dans la colonne des ${column}.`;
}

/** Closing praise names what the learner actually practised in this calculation. */
export function multiplicationCompletionPraise(steps: MultiplicationDigitStep[]): string {
  return steps.some(step => step.incomingCarry > 0)
    ? 'Bravo ! Tu as compris comment utiliser les retenues.'
    : 'Bravo ! Tu sais multiplier colonne par colonne.';
}
