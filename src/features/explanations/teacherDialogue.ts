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
import type { DecisionCandidate } from './decisionCheckpoint';

export type PresentationState = 'observe' | 'interact' | 'feedback' | 'progress';
export type FeedbackOutcome = 'correct' | 'retry';

export interface PresentationInput {
  /** A checkpoint is displayed for the current event. */
  checkpointActive: boolean;
  /** The learner's answer to that checkpoint was validated. */
  checkpointResolved: boolean;
  /** A corrective message is displayed and the learner must try again. */
  retryFeedbackShown: boolean;
  /** The step is being explained to the learner (guided demonstration): they read, they do not answer. */
  demonstrationShown?: boolean;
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
    if (input.demonstrationShown) return { state: 'observe', outcome: null, cue: 'Regarde', inputActive: false };
    if (input.retryFeedbackShown) return { state: 'feedback', outcome: 'retry', cue: 'Réessayons ensemble', inputActive: true };
    // The teacher has asked; the answer area carries « À toi ! ». « Regarde » here would tell the learner to wait.
    return { state: 'interact', outcome: null, cue: 'Question', inputActive: true };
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
  /** The learner still has to decide what to do with the carry: the teacher must not mention it. */
  neutral?: boolean;
}

/** Teacher sentence that points at the active column before the learner acts. Never contains a result. */
export function multiplicationLead(step: MultiplicationDigitStep, context: MultiplicationDialogueContext): string {
  const top = step.multiplicandDigit;
  const bottom = step.multiplierDigit;
  const place = placeName(step.multiplicandColumn);
  const bottomLocation = context.multiRow ? `le ${bottom} des ${placeName(step.row)} du bas` : `le ${bottom} du bas`;
  const opening = step.multiplicandColumn === 0
    ? `Commençons par les unités : multiplie le ${top} en haut à droite par ${bottomLocation}.`
    : `Passe aux ${place}, une colonne à gauche : multiplie le ${top} du haut par ${bottomLocation}.`;
  return opening + (step.incomingCarry > 0 && !context.neutral ? ` Ajoute ensuite la retenue ${step.incomingCarry}.` : '');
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
    ? 'Bravo, le calcul est terminé ! Retiens cette méthode : les chiffres ont une valeur selon leur colonne, et une retenue représente une quantité à ne pas oublier.'
    : 'Bravo, le calcul est terminé ! Retiens cette méthode : chaque colonne représente une partie du nombre. En les réunissant, on retrouve le produit.';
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

// ---------------------------------------------------------------------------
// Decision-based guided learning: the learner chooses the next step
// ---------------------------------------------------------------------------

/**
 * Everything the session says around one decision. `situation` and `question`
 * are shown before the learner chooses and therefore never point at the
 * correct option; each distractor is a real procedural mistake.
 */
export interface DecisionDialogue {
  situation: string;
  question: string;
  correct: DecisionCandidate;
  distractors: DecisionCandidate[];
  hints: [string, string, string];
  /** Starts with « Exact » so the session unlocks « Continuer ». */
  success: string;
  /** Teacher sentence said while the board reacts to the validated decision. */
  afterLine: string;
  demonstration: string;
}

/** Step A — where does a written multiplication start? */
export function startColumnDecision(step: MultiplicationDigitStep, multiplicandLength: number): DecisionDialogue {
  const highest = placeName(multiplicandLength - 1);
  return {
    situation: `Le ${step.multiplierDigit} du bas doit multiplier chaque chiffre du nombre du haut. Observe les colonnes du calcul posé.`,
    question: 'Par quelle colonne dois-tu commencer ?',
    correct: { id: 'units', label: 'Les unités.' },
    distractors: [
      { id: 'highest', label: `Les ${highest}.`, reconsider: 'Imagine qu’une colonne donne une retenue : vers quelle colonne part-elle ? Cette colonne doit être calculée après.' },
      { id: 'any', label: 'Peu importe.', reconsider: 'L’ordre compte : une retenue doit pouvoir rejoindre une colonne qui n’est pas encore calculée.' },
    ],
    hints: ['Une retenue se reporte toujours vers la colonne de gauche.', 'La colonne qui reçoit une retenue doit être calculée après celle qui la donne.', 'Cherche la colonne qui ne peut recevoir aucune retenue.'],
    success: 'Exact ! On commence par les unités, à droite.',
    afterLine: `Repère le ${step.multiplicandDigit} en haut à droite et le ${step.multiplierDigit} du bas : ce sont les deux chiffres à multiplier.`,
    demonstration: 'Regardons ensemble : les retenues partent vers la gauche. On commence donc par la colonne des unités, tout à droite.',
  };
}

/** Steps C and H — what to do with a product that does not fit in one column. */
export function writeResultDecision(step: MultiplicationDigitStep, context: MultiplicationDialogueContext): DecisionDialogue {
  const column = step.resultPosition;
  const here = placeName(column);
  const next = placeName(column + 1);
  const total = quantity(step.intermediate, column);
  const split = `${total}, c’est ${quantity(step.outgoingCarry, column + 1)} et ${quantity(step.writtenDigit, column)}.`;
  const full = { id: 'full', label: `J’écris ${step.intermediate} dans la colonne des ${here}.`, reconsider: 'Combien de chiffres peut-on écrire dans une seule colonne du résultat ?' };
  const swappedReconsider = `Dans ${step.intermediate}, quel chiffre compte les ${here} et lequel compte les ${next} ?`;
  const droppedReconsider = 'Tu as écrit une partie du nombre. Que devient l’autre partie ?';
  const hints: [string, string, string] = ['Une colonne du résultat ne contient qu’un seul chiffre.', `10 ${here} forment 1 ${singularPlaces[column + 1] ?? 'unité du rang suivant'}.`, `Sépare ${step.intermediate} en deux chiffres : celui de droite compte les ${here}.`];
  const shared = { situation: `Tu as obtenu ${total}.`, hints, success: `Exact ! ${split}`, afterLine: multiplicationWriteAction(step, context), demonstration: `Regardons ensemble : ${split} ${multiplicationWriteAction(step, context)}` };
  if (context.lastInRow) {
    return {
      ...shared,
      question: `Comment écris-tu ${total} dans le résultat ?`,
      correct: { id: 'split', label: `J’écris ${step.writtenDigit} aux ${here} et ${step.outgoingCarry} aux ${next}.` },
      distractors: [
        full,
        { id: 'swapped', label: `J’écris ${step.outgoingCarry} aux ${here} et ${step.writtenDigit} aux ${next}.`, reconsider: swappedReconsider },
        { id: 'dropped', label: `J’écris ${step.writtenDigit} aux ${here} et rien d’autre.`, reconsider: droppedReconsider },
      ],
    };
  }
  return {
    ...shared,
    question: 'Que fais-tu maintenant ?',
    correct: { id: 'split', label: `J’écris ${step.writtenDigit} et je retiens ${quantity(step.outgoingCarry, column + 1)}.` },
    distractors: [
      full,
      // With equal digits (11, 22…) swapping them describes the correct action: it cannot be a distractor.
      ...(step.outgoingCarry !== step.writtenDigit ? [{ id: 'swapped', label: `J’écris ${step.outgoingCarry} et je retiens ${step.writtenDigit}.`, reconsider: swappedReconsider }] : []),
      { id: 'dropped', label: `J’écris ${step.writtenDigit} et je ne retiens rien.`, reconsider: droppedReconsider },
      { id: 'carry-only', label: `Je retiens ${quantity(step.outgoingCarry, column + 1)} et je n’écris rien.`, reconsider: `Il reste des ${here} qui ne forment pas une ${singularPlaces[column + 1] ?? 'unité du rang suivant'} entière. Où vont-elles ?` },
    ],
  };
}

/** Step D — which operation comes next, once a digit has been written. */
export function nextStepDecision(step: MultiplicationDigitStep, previous: MultiplicationDigitStep): DecisionDialogue {
  const hints: [string, string, string] = ['Repère les chiffres qui ont déjà été utilisés.', 'Dans une multiplication posée, on avance d’un chiffre à la fois, de la droite vers la gauche.', 'Cherche le chiffre qui n’a pas encore été multiplié.'];
  if (step.multiplicandColumn === 0) {
    const row = placeName(step.row);
    return {
      situation: `La ligne du chiffre ${previous.multiplierDigit} est terminée.`,
      question: 'Quelle est la prochaine étape ?',
      correct: { id: 'next-row', label: `Je multiplie le nombre du haut par le chiffre des ${row} du bas.` },
      distractors: [
        { id: 'add-rows', label: 'J’additionne tout de suite les lignes.', reconsider: 'Tous les chiffres du nombre du bas ont-ils déjà été utilisés ?' },
        { id: 'same-row', label: `Je multiplie encore par le chiffre des ${placeName(step.row - 1)} du bas.`, reconsider: 'Ce chiffre a déjà donné sa ligne. Lequel n’a pas encore servi ?' },
      ],
      hints,
      success: `Exact ! On multiplie maintenant par le chiffre des ${row} : ${step.multiplierDigit}.`,
      // Where this product is written is the learner's next decision: nothing here announces it.
      afterLine: `Je surligne le chiffre des ${row} du bas et je repars des unités du nombre du haut.`,
      demonstration: `Regardons ensemble : chaque chiffre du nombre du bas doit multiplier le nombre du haut. Après le chiffre des ${placeName(step.row - 1)}, on multiplie par celui des ${row}.`,
    };
  }
  const here = placeName(step.multiplicandColumn);
  const before = placeName(step.multiplicandColumn - 1);
  return {
    situation: previous.outgoingCarry > 0 ? `Le chiffre ${previous.writtenDigit} est écrit et la retenue ${previous.outgoingCarry} est notée.` : `Le chiffre ${previous.writtenDigit} est écrit.`,
    question: 'Quelle est la prochaine étape ?',
    correct: { id: 'next-column', label: `Je multiplie le chiffre des ${here} par ${step.multiplierDigit}.` },
    distractors: [
      ...(step.incomingCarry > 0 ? [{ id: 'write-carry', label: `J’écris la retenue ${step.incomingCarry} dans le résultat.`, reconsider: 'La retenue attend encore. Reste-t-il un chiffre du nombre du haut à multiplier ?' }] : []),
      { id: 'add-digits', label: `J’additionne le chiffre des ${here} et ${step.multiplierDigit}.`, reconsider: 'Regarde le signe du calcul posé : quelle opération fait-on avec chaque chiffre du haut ?' },
      { id: 'repeat', label: `Je multiplie encore le chiffre des ${before} par ${step.multiplierDigit}.`, reconsider: 'Ce chiffre a déjà donné son résultat. Quel chiffre du nombre du haut n’a pas encore été utilisé ?' },
    ],
    hints,
    success: `Exact ! On multiplie maintenant le chiffre des ${here}.`,
    afterLine: `Je surligne la colonne des ${here}.`,
    demonstration: `Regardons ensemble : après les ${before}, on avance d’une colonne vers la gauche et on multiplie le chiffre des ${here} par ${step.multiplierDigit}.`,
  };
}

/** Step F — the product is known, a carry is waiting: the learner has to notice it. */
export function missingOperationDecision(step: MultiplicationDigitStep): DecisionDialogue {
  const product = step.multiplicandDigit * step.multiplierDigit;
  const here = placeName(step.resultPosition);
  return {
    situation: `Tu as obtenu ${quantity(product, step.resultPosition)}.`,
    question: 'Que dois-tu faire maintenant ?',
    correct: { id: 'add-carry', label: `J’ajoute la retenue de ${step.incomingCarry}.` },
    distractors: [
      { id: 'write-product', label: `J’écris directement ${product}.`, reconsider: 'Regarde au-dessus de cette colonne : tout a-t-il été compté ?' },
      { id: 'multiply-again', label: `Je multiplie encore par ${step.multiplierDigit}.`, reconsider: `Le chiffre des ${placeName(step.multiplicandColumn)} a déjà été multiplié. Que reste-t-il au-dessus de la colonne ?` },
    ],
    hints: ['Observe le petit chiffre noté au-dessus de la colonne.', `Il vient du calcul précédent et compte des ${here}.`, 'Ce qui a été mis de côté doit rejoindre le produit de cette colonne.'],
    success: `Exact ! La retenue de ${step.incomingCarry} compte aussi des ${here} : on l’ajoute.`,
    afterLine: 'J’ajoute la retenue au produit de cette colonne.',
    demonstration: `Regardons ensemble : la retenue ${step.incomingCarry} notée au-dessus compte des ${here}. On l’ajoute au produit : ${product} + ${step.incomingCarry}.`,
  };
}

/** Step I — is the calculation finished? */
export function completionDecision(lastStep: MultiplicationDigitStep, multiRow: boolean): DecisionDialogue {
  if (multiRow) {
    return {
      situation: 'Chaque chiffre du nombre du bas a donné sa ligne.',
      question: 'Que reste-t-il à faire ?',
      correct: { id: 'add-rows', label: 'J’additionne les lignes obtenues.' },
      distractors: [
        { id: 'last-row', label: 'Rien : la dernière ligne est le résultat.', reconsider: 'Chaque ligne ne compte qu’une partie du calcul. Comment réunir ces parties ?' },
        { id: 'multiply-rows', label: 'Je multiplie les lignes entre elles.', reconsider: 'Chaque ligne est déjà un produit. Quelle opération réunit plusieurs parties ?' },
      ],
      hints: ['Chaque ligne correspond à un chiffre du nombre du bas.', 'Le résultat doit tenir compte de toutes les lignes.', 'Pense à l’opération qui réunit plusieurs quantités.'],
      success: 'Exact ! On additionne les lignes pour réunir les parties du calcul.',
      afterLine: 'Je trace un trait et j’additionne les lignes, colonne par colonne.',
      demonstration: 'Regardons ensemble : chaque ligne est une partie du produit. On les additionne colonne par colonne pour obtenir le résultat.',
    };
  }
  return {
    situation: 'Regarde le calcul posé et la ligne du résultat.',
    question: 'Que reste-t-il à faire ?',
    correct: { id: 'finished', label: 'Rien : le calcul est terminé, je lis le résultat.' },
    distractors: [
      { id: 'more-carry', label: 'J’ajoute encore une retenue.', reconsider: 'Reste-t-il une retenue qui n’a été ni ajoutée ni écrite ?' },
      { id: 'more-product', label: `Je multiplie encore un chiffre du haut par ${lastStep.multiplierDigit}.`, reconsider: 'Compte les chiffres du nombre du haut : lesquels ont déjà été multipliés ?' },
    ],
    hints: ['Vérifie chaque chiffre du nombre du haut.', 'Vérifie qu’aucune retenue n’attend.', 'Quand tout est multiplié et écrit, il n’y a plus de calcul à faire.'],
    success: 'Exact ! Tout est multiplié et écrit : le calcul est terminé.',
    afterLine: 'Je lis le résultat sur la dernière ligne.',
    demonstration: 'Regardons ensemble : chaque chiffre du nombre du haut a été multiplié et aucune retenue n’attend. Le calcul est terminé.',
  };
}

/** Product of the two active digits, without the carry (steps B and E). */
export function multiplicationFactSuccess(step: MultiplicationDigitStep): string {
  return `Exact ! ${step.multiplicandDigit} × ${step.multiplierDigit} = ${step.multiplicandDigit * step.multiplierDigit}.`;
}

/** Step G — the learner adds the carry they decided to add. */
export function carrySumInstruction(step: MultiplicationDigitStep): string {
  return `Ajoute ${step.incomingCarry} à ${step.multiplicandDigit * step.multiplierDigit}.`;
}

export function carrySumExpression(step: MultiplicationDigitStep): string {
  return `${step.multiplicandDigit * step.multiplierDigit} + ${step.incomingCarry}`;
}

// ---------------------------------------------------------------------------
// Decisions for a multiplier with several digits: new line, shift, addition
// ---------------------------------------------------------------------------

/** A new multiplier digit: on which line and from which column is its product written? */
export function rowShiftDecision(step: MultiplicationDigitStep, multiplicand: number): DecisionDialogue {
  const digit = step.multiplierDigit;
  const place = placeName(step.row);
  const zeros = step.row === 1 ? 'un zéro dans la colonne des unités' : `${step.row} zéros dans les colonnes de droite`;
  return {
    situation: `Le ${digit} du bas est dans la colonne des ${place} : il vaut ${digit * 10 ** step.row}. On multiplie maintenant ${multiplicand} par ${digit * 10 ** step.row}.`,
    question: 'Où écris-tu le résultat de cette multiplication ?',
    correct: { id: 'shifted-row', label: `Sur une nouvelle ligne, à partir de la colonne des ${place}.` },
    distractors: [
      { id: 'unshifted-row', label: 'Sur une nouvelle ligne, à partir de la colonne des unités.', reconsider: `Le ${digit} du bas représente ${digit * 10 ** step.row}, pas ${digit} unités. Pense à la valeur de ce chiffre.` },
      { id: 'same-row', label: 'Sur la ligne déjà écrite, à la suite de ses chiffres.', reconsider: 'La ligne déjà écrite est le produit d’un autre chiffre du bas. Peut-on mélanger deux produits sur une seule ligne ?' },
      { id: 'over-shifted', label: `Sur une nouvelle ligne, à partir de la colonne des ${placeName(step.row + 1)}.`, reconsider: `Regarde la colonne du chiffre ${digit} dans le nombre du bas : quel est son rang ?` },
    ],
    hints: [`Regarde dans quelle colonne se trouve le chiffre ${digit} du nombre du bas.`, `Ce chiffre ne compte pas des unités : il vaut ${digit * 10 ** step.row}.`, 'Chaque chiffre du bas donne son propre produit. Un produit qui ne compte pas d’unités n’a rien à écrire dans la colonne des unités.'],
    success: `Exact ! Le chiffre ${digit} compte des ${place} : son produit a sa propre ligne et commence dans la colonne des ${place}.`,
    afterLine: `Je commence une nouvelle ligne et j’écris ${zeros}.`,
    demonstration: `Regardons ensemble : ${digit} est le chiffre des ${place}, il vaut ${digit * 10 ** step.row}. Son produit ne compte pas d’unités : on l’écrit sur une nouvelle ligne, avec ${zeros}.`,
  };
}

/** Sum of the lines — where does the addition start? */
export function sumStartDecision(step: MultiplicationAdditionStep, highestColumn: number): DecisionDialogue {
  return {
    situation: 'Les lignes sont prêtes. Regarde bien leurs colonnes.',
    question: 'Par quelle colonne commences-tu l’addition ?',
    correct: { id: 'units', label: 'Les unités.' },
    distractors: [
      { id: 'highest', label: `Les ${placeName(highestColumn)}.`, reconsider: 'Imagine qu’une colonne donne une retenue : vers quelle colonne part-elle ? Cette colonne doit être additionnée après.' },
      { id: 'any', label: 'Peu importe.', reconsider: 'L’ordre compte : une retenue doit pouvoir rejoindre une colonne qui n’est pas encore additionnée.' },
    ],
    hints: ['Dans une addition aussi, une retenue se reporte vers la colonne de gauche.', 'La colonne qui reçoit une retenue doit être additionnée après celle qui la donne.', 'Cherche la colonne qui ne peut recevoir aucune retenue.'],
    success: 'Exact ! On additionne aussi en commençant par les unités, à droite.',
    afterLine: `Je surligne la colonne des unités : ${list(step.addends)}.`,
    demonstration: 'Regardons ensemble : dans une addition, les retenues partent vers la gauche. On commence donc par la colonne des unités, tout à droite.',
  };
}

/** Sum of the lines — which column comes next? */
export function sumNextStepDecision(step: MultiplicationAdditionStep, previous: MultiplicationAdditionStep): DecisionDialogue {
  const here = placeName(step.column);
  return {
    situation: previous.outgoingCarry > 0 ? `Le chiffre ${previous.writtenDigit} est écrit et la retenue ${previous.outgoingCarry} est notée.` : `Le chiffre ${previous.writtenDigit} est écrit.`,
    question: 'Quelle est la prochaine étape ?',
    correct: { id: 'next-column', label: `J’additionne les chiffres de la colonne des ${here}.` },
    distractors: [
      ...(step.incomingCarry > 0 ? [{ id: 'write-carry', label: `J’écris la retenue ${step.incomingCarry} dans le résultat.`, reconsider: 'La retenue attend encore. Reste-t-il des chiffres à additionner dans sa colonne ?' }] : []),
      { id: 'multiply-column', label: `Je multiplie les chiffres de la colonne des ${here}.`, reconsider: 'Chaque ligne est déjà un produit. Quelle opération réunit les lignes ?' },
      { id: 'repeat', label: `J’additionne encore la colonne des ${placeName(step.column - 1)}.`, reconsider: 'Cette colonne a déjà son chiffre dans le résultat. Laquelle n’en a pas encore ?' },
    ],
    hints: ['Repère les colonnes qui ont déjà un chiffre dans le résultat.', 'Dans une addition posée, on avance d’une colonne à la fois, de la droite vers la gauche.', 'Cherche la première colonne qui n’a pas encore de chiffre sous le trait.'],
    success: `Exact ! On additionne maintenant la colonne des ${here}.`,
    afterLine: `Je surligne la colonne des ${here}.`,
    demonstration: `Regardons ensemble : après les ${placeName(step.column - 1)}, on avance d’une colonne vers la gauche et on additionne les chiffres des ${here}.`,
  };
}

/** Sum of the lines — a column total that does not fit in one column. */
export function sumWriteDecision(step: MultiplicationAdditionStep): DecisionDialogue {
  const column = step.column;
  const here = placeName(column);
  const total = quantity(step.total, column);
  const split = `${total}, c’est ${quantity(step.outgoingCarry, column + 1)} et ${quantity(step.writtenDigit, column)}.`;
  return {
    situation: `Tu as obtenu ${total}.`,
    question: 'Que fais-tu maintenant ?',
    correct: { id: 'split', label: `J’écris ${step.writtenDigit} et je retiens ${quantity(step.outgoingCarry, column + 1)}.` },
    distractors: [
      { id: 'full', label: `J’écris ${step.total} dans la colonne des ${here}.`, reconsider: 'Combien de chiffres peut-on écrire dans une seule colonne du résultat ?' },
      ...(step.outgoingCarry !== step.writtenDigit ? [{ id: 'swapped', label: `J’écris ${step.outgoingCarry} et je retiens ${step.writtenDigit}.`, reconsider: `Dans ${step.total}, quel chiffre compte les ${here} et lequel compte les ${placeName(column + 1)} ?` }] : []),
      { id: 'dropped', label: `J’écris ${step.writtenDigit} et je ne retiens rien.`, reconsider: 'Tu as écrit une partie du nombre. Que devient l’autre partie ?' },
    ],
    hints: ['Une colonne du résultat ne contient qu’un seul chiffre.', `10 ${here} forment 1 ${singularPlaces[column + 1] ?? 'unité du rang suivant'}.`, `Sépare ${step.total} en deux chiffres : celui de droite compte les ${here}.`],
    success: `Exact ! ${split}`,
    afterLine: sumWriteAction(step),
    demonstration: `Regardons ensemble : ${split} ${sumWriteAction(step)}`,
  };
}

/** Sum of the lines — the digits are added, a carry is waiting: the learner has to notice it. */
export function sumMissingOperationDecision(step: MultiplicationAdditionStep): DecisionDialogue {
  const digits = step.addends.reduce((total, digit) => total + digit, 0);
  const here = placeName(step.column);
  return {
    situation: `Tu as obtenu ${quantity(digits, step.column)}.`,
    question: 'Que dois-tu faire maintenant ?',
    correct: { id: 'add-carry', label: `J’ajoute la retenue de ${step.incomingCarry}.` },
    distractors: [
      { id: 'write-sum', label: `J’écris directement ${digits}.`, reconsider: 'Regarde au-dessus de cette colonne : tout a-t-il été compté ?' },
      { id: 'add-again', label: `J’additionne encore ${list(step.addends)}.`, reconsider: 'Ces chiffres sont déjà comptés. Que reste-t-il au-dessus de la colonne ?' },
    ],
    hints: ['Observe le petit chiffre noté au-dessus de la colonne.', `Il vient de la colonne précédente et compte des ${here}.`, 'Ce qui a été mis de côté doit rejoindre le total de cette colonne.'],
    success: `Exact ! La retenue de ${step.incomingCarry} compte aussi des ${here} : on l’ajoute.`,
    afterLine: 'J’ajoute la retenue au total de cette colonne.',
    demonstration: `Regardons ensemble : la retenue ${step.incomingCarry} notée au-dessus compte des ${here}. On l’ajoute au total : ${digits} + ${step.incomingCarry}.`,
  };
}

/** Sum of the lines — every column is added and one carry is left. */
export function sumFinalCarryDecision(step: MultiplicationAdditionStep): DecisionDialogue {
  const before = placeName(step.column - 1);
  return {
    situation: `Toutes les colonnes des lignes sont additionnées. Il reste une retenue de ${step.incomingCarry}.`,
    question: 'Que fais-tu de cette retenue ?',
    correct: { id: 'new-column', label: 'Je l’écris dans une nouvelle colonne, à gauche du résultat.' },
    distractors: [
      { id: 'forget', label: 'Rien : le calcul est déjà terminé.', reconsider: 'Cette retenue compte une partie du total. Peut-on la laisser de côté ?' },
      { id: 'previous-column', label: `Je l’ajoute au chiffre des ${before} déjà écrit.`, reconsider: `La retenue vient justement des ${before}. Vers quelle colonne part une retenue ?` },
    ],
    hints: ['Une retenue part toujours vers la colonne de gauche.', 'Il n’y a plus de chiffre à additionner dans cette colonne : la retenue y est seule.', 'Un nombre peut gagner un chiffre de plus, à gauche.'],
    success: `Exact ! La retenue devient le chiffre des ${placeName(step.column)}.`,
    afterLine: `J’écris ${step.writtenDigit} dans la colonne des ${placeName(step.column)}, à gauche du résultat.`,
    demonstration: `Regardons ensemble : il ne reste que la retenue ${step.incomingCarry}. Elle ouvre une nouvelle colonne, celle des ${placeName(step.column)}, à gauche du résultat.`,
  };
}

/** Sum of the lines — is the whole calculation finished? */
export function sumCompletionDecision(): DecisionDialogue {
  return {
    situation: 'Regarde les lignes et le résultat écrit sous le trait.',
    question: 'Que reste-t-il à faire ?',
    correct: { id: 'finished', label: 'Rien : toutes les colonnes sont additionnées, je lis le résultat.' },
    distractors: [
      { id: 'more-carry', label: 'J’ajoute encore une retenue.', reconsider: 'Reste-t-il une retenue qui n’a été ni ajoutée ni écrite ?' },
      { id: 'more-column', label: 'J’additionne encore une colonne.', reconsider: 'Regarde chaque colonne des lignes : laquelle n’a pas de chiffre sous le trait ?' },
    ],
    hints: ['Vérifie chaque colonne des lignes à additionner.', 'Vérifie qu’aucune retenue n’attend.', 'Quand chaque colonne a son chiffre sous le trait, il n’y a plus de calcul à faire.'],
    success: 'Exact ! Chaque colonne a son chiffre : le calcul est terminé.',
    afterLine: 'Je lis le résultat sur la dernière ligne.',
    demonstration: 'Regardons ensemble : chaque colonne des lignes a été additionnée et aucune retenue n’attend. Le calcul est terminé.',
  };
}

/** Sum of the digits of a column, without the carry. */
export function sumFactExpression(step: MultiplicationAdditionStep): string {
  return step.addends.join(' + ');
}

/** The learner adds the carry they decided to add to the column total. */
export function sumCarryExpression(step: MultiplicationAdditionStep): string {
  return `${step.addends.reduce((total, digit) => total + digit, 0)} + ${step.incomingCarry}`;
}

/** Learner-facing reason for exhausting every option of a decision: the step is then explained, not guessed. */
export const DECISION_EXHAUSTED_FEEDBACK = 'Cette étape mérite une explication. Regardons-la ensemble.';
