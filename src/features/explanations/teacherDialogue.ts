/**
 * Teacher–student dialogue for Unified Explain.
 *
 * Presentation states describe what the learner is expected to do right now.
 * They are derived from the existing session (active checkpoint, validated
 * answer, current event) and never drive the mathematical engines.
 * Every sentence is built from validated engine steps; nothing here knows a
 * specific example.
 */
import type { ColumnArithmeticStep, DivisionStep } from '@/utils/unifiedArithmeticEngine';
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

// ---------------------------------------------------------------------------
// Column addition and subtraction
// ---------------------------------------------------------------------------

export type ColumnOperation = 'addition' | 'subtraction';

const digitAt = (value: number, column: number) => Number(String(Math.abs(value)).split('').reverse()[column] ?? 0);
/** Digit available in the top number before any exchange made for this column. */
const availableBeforeExchange = (step: ColumnArithmeticStep) => step.topDigit - (step.action === 'borrow' ? 10 : 0);
/** The last addition step only writes the carry that is left; it has no digits to add. */
const isFinalCarry = (operation: ColumnOperation, step: ColumnArithmeticStep) => operation === 'addition' && step.topDigit === 0 && step.bottomDigit === 0 && step.incoming > 0 && step.outgoing === 0;

export interface ColumnDialogueEngine { left: number; steps: ColumnArithmeticStep[] }

/** Teacher sentence that points at the active column before the learner acts. Never contains the result. */
export function columnLead(operation: ColumnOperation, step: ColumnArithmeticStep, engine: ColumnDialogueEngine): string {
  const opening = step.column === 0 ? 'On commence par les unités, à droite.' : `Passons aux ${placeName(step.column)}.`;
  if (operation === 'addition') {
    if (isFinalCarry(operation, step)) return 'Il reste une retenue : elle ouvre une nouvelle colonne, à gauche.';
    return `${opening}${step.incoming > 0 ? ' N’oublie pas la retenue.' : ''}`;
  }
  const available = availableBeforeExchange(step);
  const afterLending = available !== digitAt(engine.left, step.column) ? ` Après l’échange, il reste ${quantity(available, step.column)}.` : '';
  if (step.action !== 'borrow') return `${opening}${afterLending}`;
  const neighbour = singularPlaces[step.column + 1] ?? 'unité du rang suivant';
  // A neighbour that was empty reads 9 once the exchange has passed through it.
  const left = engine.steps.filter(candidate => candidate.column > step.column).sort((a, b) => a.column - b.column);
  const source = left.find(candidate => availableBeforeExchange(candidate) !== 9 || digitAt(engine.left, candidate.column) !== 0);
  const throughEmptyColumn = source !== undefined && source.column > step.column + 1;
  const comparison = afterLending ? `C’est moins que ${step.bottomDigit}` : `${available} est plus petit que ${step.bottomDigit}`;
  return throughEmptyColumn
    ? `${opening}${afterLending} ${comparison}, et il n’y a pas de ${neighbour} à échanger. On échange d’abord une ${singularPlaces[source.column] ?? 'unité du rang supérieur'}, pour obtenir dix ${placeName(step.column)} de plus.`
    : `${opening}${afterLending} ${comparison} : on échange une ${neighbour} contre dix ${placeName(step.column)}.`;
}

/** The exact action expected from the learner for this column. */
export function columnInstruction(operation: ColumnOperation, step: ColumnArithmeticStep): string {
  if (operation === 'addition') {
    if (isFinalCarry(operation, step)) return `Quel chiffre écris-tu dans la colonne des ${placeName(step.column)} ?`;
    return `Additionne ${step.topDigit} et ${step.bottomDigit}${step.incoming > 0 ? `, puis ajoute la retenue ${step.incoming}` : ''}.`;
  }
  return `Calcule ${step.topDigit} moins ${step.bottomDigit}.`;
}

/** Integrated calculation shown next to the response field; the result stays hidden until validated. */
export function columnExpression(operation: ColumnOperation, step: ColumnArithmeticStep): string | null {
  if (operation === 'addition') {
    if (isFinalCarry(operation, step)) return null;
    return [step.topDigit, step.bottomDigit, ...(step.incoming > 0 ? [step.incoming] : [])].join(' + ');
  }
  return `${step.topDigit} − ${step.bottomDigit}`;
}

/** Feedback after a validated answer: what the number means in place value. */
export function columnConsequence(operation: ColumnOperation, step: ColumnArithmeticStep): string {
  if (operation === 'subtraction') return `Exact ! Il reste ${quantity(step.intermediate, step.column)}.`;
  if (step.outgoing > 0) return `Exact ! ${quantity(step.intermediate, step.column)}, c’est ${quantity(step.outgoing, step.column + 1)} et ${quantity(step.writtenDigit, step.column)}.`;
  return `Exact ! ${quantity(step.intermediate, step.column)} : ça tient dans la colonne des ${placeName(step.column)}.`;
}

/** Teacher sentence said while the board writes the validated digit. */
export function columnWriteAction(operation: ColumnOperation, step: ColumnArithmeticStep): string {
  const column = placeName(step.column);
  if (operation === 'addition' && step.outgoing > 0) return `J’écris ${step.writtenDigit} dans la colonne des ${column} et je garde ${step.outgoing} en retenue pour la colonne suivante.`;
  return `J’écris ${step.writtenDigit} dans la colonne des ${column}.`;
}

/** Teacher sentence for a column the learner only watches: the calculation is shown with what is written. */
export function columnDemonstration(operation: ColumnOperation, step: ColumnArithmeticStep, engine: ColumnDialogueEngine): string {
  if (isFinalCarry(operation, step)) return `${columnLead(operation, step, engine)} J’écris ${step.writtenDigit} dans la colonne des ${placeName(step.column)}.`;
  return `${columnLead(operation, step, engine)} ${columnExpression(operation, step)} = ${step.intermediate}. ${columnWriteAction(operation, step)}`;
}

/**
 * Corrective feedback for a column. A mistake is named only when the answer
 * establishes it; otherwise the message stays neutral and suggests a strategy.
 * The expected answer is never part of the message.
 */
export function columnRetryFeedback(operation: ColumnOperation, step: ColumnArithmeticStep, answer: string): string {
  const guess = Number(answer.trim().replace(',', '.'));
  if (!answer.trim() || !Number.isFinite(guess)) return 'Écris ta réponse avec des chiffres, puis valide.';
  const expected = step.intermediate;
  if (operation === 'addition') {
    if (step.incoming > 0 && guess === step.topDigit + step.bottomDigit) return 'N’oublie pas la retenue : ajoute-la au total de cette colonne.';
    if (step.incoming > 0 && guess === expected + step.incoming) return 'Tu as ajouté la retenue deux fois. Ajoute-la une seule fois.';
    if (step.outgoing > 0 && guess === step.writtenDigit) return 'Tu as donné seulement le chiffre des unités. Écris le total entier de la colonne.';
    if (guess === Math.abs(step.topDigit - step.bottomDigit) && guess !== expected) return 'Regarde le signe : ici, on additionne.';
    const [start, jump] = step.topDigit >= step.bottomDigit ? [step.topDigit, step.bottomDigit] : [step.bottomDigit, step.topDigit];
    return `${guess < expected ? 'C’est un peu trop petit.' : 'C’est un peu trop grand.'} Pars de ${start} et avance de ${jump}${step.incoming > 0 ? ', puis ajoute la retenue' : ''}.`;
  }
  const available = availableBeforeExchange(step);
  if (step.action === 'borrow' && guess === step.bottomDigit - available) return 'On retire toujours le chiffre du bas de celui du haut. Regarde le chiffre du haut après l’échange.';
  if (guess === step.topDigit + step.bottomDigit && guess !== expected) return 'Regarde le signe : ici, on retire.';
  return `${guess < expected ? 'C’est un peu trop petit.' : 'C’est un peu trop grand.'} Pars de ${step.bottomDigit} et compte jusqu’à ${step.topDigit}.`;
}

/** Closing praise names what the learner actually practised in this calculation. */
export function columnCompletionPraise(operation: ColumnOperation, steps: ColumnArithmeticStep[]): string {
  if (operation === 'addition') return steps.some(step => step.outgoing > 0) ? 'Bravo ! Tu as compris comment utiliser les retenues.' : 'Bravo ! Tu sais additionner colonne par colonne.';
  return steps.some(step => step.action === 'borrow') ? 'Bravo ! Tu as compris comment échanger avant de soustraire.' : 'Bravo ! Tu sais soustraire colonne par colonne.';
}

// ---------------------------------------------------------------------------
// Division (potence)
// ---------------------------------------------------------------------------

/** Feedback after a validated quotient digit: what was shared and what is left. */
export function divisionConsequence(step: DivisionStep, divisor: number): string {
  if (step.quotientDigit === 0) return `Exact ! ${step.partialDividend} est plus petit que ${divisor} : on ne peut faire aucun groupe à ce rang.`;
  const used = `${step.quotientDigit} fois ${divisor}, ça fait ${step.product}`;
  return step.remainder === 0 ? `Exact ! ${used} : tout est partagé à ce rang.` : `Exact ! ${used}. Il reste ${step.remainder}, trop peu pour un groupe de plus.`;
}
