import type { MultiplicationAdditionStep, MultiplicationDigitStep, MultiplicationEngineResult } from '@/utils/unifiedMultiplicationEngine';
import { buildMultiplicationEngine } from '@/utils/unifiedMultiplicationEngine';
import { multiplicationDigitEventRef } from './unifiedTeachingArtifact';
import { buildDecisionChoices, decisionRetryFeedback, type CheckpointKind, type DecisionChoices } from './decisionCheckpoint';
import { carrySumExpression, carrySumInstruction, completionDecision, missingOperationDecision, multiplicationConsequence, multiplicationExpression, multiplicationFactSuccess, multiplicationLead, multiplicationWriteAction, nextStepDecision, rowShiftDecision, startColumnDecision, sumCarryExpression, sumCompletionDecision, sumConsequence, sumExpression, sumFactExpression, sumFinalCarryDecision, sumLead, sumMissingOperationDecision, sumNextStepDecision, sumStartDecision, sumWriteAction, sumWriteDecision, writeResultDecision, type DecisionDialogue, type MultiplicationDialogueContext } from './teacherDialogue';

export type AdaptiveAssistanceLevel = 'independent' | 'guided' | 'intensive';
export type MultiplicationAssistanceMode = AdaptiveAssistanceLevel;
export interface AdaptiveTeachingCheckpoint<TTarget extends string = string, TEventKind extends string = string> {
  id: string;
  eventRef: string;
  eventKind: TEventKind;
  stepIndex: number;
  target: TTarget;
  expectedAnswer: string;
  question: string;
  guidance: string;
  hints: [string, string, string];
  /** A decision is answered by choosing an option; `expectedAnswer` is then the correct option id. Defaults to a calculation. */
  kind?: CheckpointKind;
  decision?: DecisionChoices;
  /** Session wording for checkpoints that belong to a decision journey. */
  dialogue?: CheckpointDialogue;
  /** `after-write` checkpoints are asked once the board has written the result of the event. */
  revealStage?: 'before-write' | 'after-write';
  /**
   * Options that can also be answered by touching the board. The board only
   * reports the option id: validation stays with the checkpoint.
   */
  boardTargets?: { kind: 'column'; positionByOption: Record<string, number> };
}

export interface CheckpointDialogue {
  /** Neutral teacher sentence shown while the learner has to act. */
  situation: string;
  /** Calculation shown next to the response field; its result stays hidden until validated. */
  expression?: string;
  /** Validated-answer message; starts with « Exact ». */
  success: string;
  /** Teacher sentence said once the answer is validated. */
  afterLine?: string;
  demonstration?: string;
}
export type MultiplicationCheckpointTarget =
  | 'multiplication-fact' | 'incoming-carry' | 'intermediate' | 'written-digit'
  | 'outgoing-carry' | 'place-value' | 'partial-product'
  | 'addition-total' | 'addition-digit' | 'addition-carry'
  | 'carry-sum' | 'addition-fact'
  | 'decision-start-column' | 'decision-write-result' | 'decision-next-step'
  | 'decision-missing-operation' | 'decision-completion'
  | 'decision-row-shift' | 'decision-final-carry';

/** Guided support: decisions the learner found difficult are asked again wherever they apply. */
export interface MultiplicationCheckpointOptions { focus?: Iterable<MultiplicationCheckpointTarget>; method?: 'tables' | 'groups' }

export type MultiplicationCheckpoint = AdaptiveTeachingCheckpoint<MultiplicationCheckpointTarget, 'calculation' | 'sum'> & {
  role: 'primary' | 'conditional';
  digitStep?: MultiplicationDigitStep;
  sumStep?: MultiplicationAdditionStep;
};

const places = ['unités', 'dizaines', 'centaines', 'milliers', 'dizaines de milliers'];
const placeName = (column: number) => places[column] ?? `rang ${column + 1}`;
const numberAnswer = (value: number) => String(value);
const digitRef = (step: MultiplicationDigitStep) => multiplicationDigitEventRef(step);
const sumRef = (step: MultiplicationAdditionStep) => `multiplication:sum:column${step.column}`;

function guidanceFor(target: MultiplicationCheckpointTarget, step?: MultiplicationDigitStep, sum?: MultiplicationAdditionStep) {
  const place = step ? placeName(step.multiplicandColumn) : placeName(sum?.column ?? 0);
  if (target === 'multiplication-fact') return `On multiplie les deux chiffres actifs pour connaître le produit de cette colonne.`;
  if (target === 'incoming-carry') return `La colonne immédiatement à droite a peut-être transmis une retenue; elle représente une valeur qu’il faut ajouter au rang actuel.`;
  if (target === 'intermediate') return step?.incomingCarry ? `Dans la colonne des ${place}, ajoute au produit la retenue reçue, car elle représente des unités de ce rang.` : `Dans la colonne des ${place}, le produit indique combien d’unités de ce rang sont obtenues.`;
  if (target === 'written-digit' || target === 'addition-digit') return `On écrit le chiffre des unités du total dans la colonne de résultat correspondante; une dizaine complète est reportée.`;
  if (target === 'outgoing-carry' && step) return `Après avoir écrit le chiffre des ${placeName(step.resultPosition)}, reporte les unités complètes du rang des ${placeName(step.resultPosition + 1)} dans la colonne suivante.`;
  if (target === 'addition-carry' && sum) return `Après l’addition des chiffres des ${placeName(sum.column)}, reporte les unités complètes du rang suivant vers la gauche.`;
  if (target === 'place-value') return `Chaque chiffre du produit doit rester aligné avec sa valeur de position.`;
  if (target === 'partial-product') return `Chaque chiffre du multiplicateur crée une ligne de produit partiel décalée selon son rang.`;
  return `Les produits partiels s’additionnent colonne par colonne, car seuls les chiffres de même rang peuvent être réunis.`;
}

function makeDigitCheckpoint(step: MultiplicationDigitStep, stepIndex: number, target: MultiplicationCheckpointTarget, expected: number | string, question: string, hints: [string, string, string], role: MultiplicationCheckpoint['role'] = 'conditional'): MultiplicationCheckpoint {
  const eventRef = digitRef(step);
  return { id: `${eventRef}:${target}`, eventRef, eventKind: 'calculation', stepIndex, target, expectedAnswer: typeof expected === 'number' ? numberAnswer(expected) : expected, question, guidance: guidanceFor(target, step), hints, role, digitStep: step };
}

function makeSumCheckpoint(step: MultiplicationAdditionStep, stepIndex: number, target: MultiplicationCheckpointTarget, expected: number, question: string, hints: [string, string, string], role: MultiplicationCheckpoint['role'] = 'conditional'): MultiplicationCheckpoint {
  const eventRef = sumRef(step);
  return { id: `${eventRef}:${target}`, eventRef, eventKind: 'sum', stepIndex, target, expectedAnswer: numberAnswer(expected), question, guidance: guidanceFor(target, undefined, step), hints, role, sumStep: step };
}

type DecisionAnchor = { digitStep: MultiplicationDigitStep } | { sumStep: MultiplicationAdditionStep };

function makeDecisionCheckpoint(engine: MultiplicationEngineResult, anchor: MultiplicationDigitStep | DecisionAnchor, stepIndex: number, target: MultiplicationCheckpointTarget, dialogue: DecisionDialogue, revealStage: 'before-write' | 'after-write' = 'before-write'): MultiplicationCheckpoint {
  const resolved: DecisionAnchor = 'digitStep' in anchor || 'sumStep' in anchor ? anchor : { digitStep: anchor };
  const isSum = 'sumStep' in resolved;
  const eventRef = isSum ? sumRef(resolved.sumStep) : digitRef(resolved.digitStep);
  // The seed mixes the operands, the step and the kind of decision so the correct option moves around.
  const seed = engine.multiplicand * 7 + engine.multiplier * 13 + stepIndex * 5 + target.length + (isSum ? 3 : 0);
  const decision = buildDecisionChoices(seed, dialogue.correct, dialogue.distractors);
  return {
    id: `${eventRef}:${target}`, eventRef, eventKind: isSum ? 'sum' : 'calculation', stepIndex, target,
    kind: 'decision', decision, expectedAnswer: decision.correctOptionId,
    question: dialogue.question, guidance: dialogue.situation, hints: dialogue.hints, role: 'primary', ...resolved, revealStage,
    dialogue: { situation: dialogue.situation, success: dialogue.success, afterLine: dialogue.afterLine, demonstration: dialogue.demonstration },
  };
}

interface JourneyMemory { write: boolean; missing: boolean; shift: boolean; sumWrite: boolean; sumMissing: boolean }

/**
 * Decision-based journey for one column. The learner chooses each essential
 * step, calculates, then decides what the result means; nothing announces a
 * decision before it is asked.
 *
 * - intensive: every procedural decision, on every column.
 * - guided: the essential decisions (carry, new line, adding the lines) the
 *   first time each one is needed, and again wherever the learner had
 *   difficulty with that kind of decision (`focus`).
 */
function buildDigitJourney(engine: MultiplicationEngineResult, step: MultiplicationDigitStep, stepIndex: number, mode: Exclude<MultiplicationAssistanceMode, 'independent'>, asked: JourneyMemory, focus: Set<MultiplicationCheckpointTarget>): MultiplicationCheckpoint[] {
  const journey: MultiplicationCheckpoint[] = [];
  const intensive = mode === 'intensive';
  const place = placeName(step.multiplicandColumn);
  const multiRow = engine.multiplierDigits.length > 1;
  const lastInRow = !engine.digitSteps.some(candidate => candidate.row === step.row && candidate.multiplicandColumn > step.multiplicandColumn);
  const context: MultiplicationDialogueContext = { multiRow, lastInRow };
  const product = step.multiplicandDigit * step.multiplierDigit;
  const previous = engine.digitSteps[stepIndex - 1];

  if (intensive && stepIndex === 0 && engine.multiplicandDigits.length > 1) {
    journey.push({
      ...makeDecisionCheckpoint(engine, step, stepIndex, 'decision-start-column', startColumnDecision(step, engine.multiplicandDigits.length)),
      boardTargets: { kind: 'column', positionByOption: { units: 0, highest: engine.multiplicandDigits.length - 1 } },
    });
  }
  if (previous && (intensive || focus.has('decision-next-step'))) journey.push(makeDecisionCheckpoint(engine, step, stepIndex, 'decision-next-step', nextStepDecision(step, previous)));
  // A new multiplier digit: the learner decides where its product is written before anything is written.
  if (step.row > 0 && step.multiplicandColumn === 0 && (intensive || focus.has('decision-row-shift') || !asked.shift)) {
    asked.shift = true;
    journey.push(makeDecisionCheckpoint(engine, step, stepIndex, 'decision-row-shift', rowShiftDecision(step, engine.multiplicand)));
  }

  const askWrite = step.outgoingCarry > 0 && (intensive || focus.has('decision-write-result') || !asked.write);
  const askMissing = step.incomingCarry > 0 && (intensive || focus.has('decision-missing-operation') || !asked.missing);
  if (askWrite) asked.write = true;
  if (askMissing) asked.missing = true;
  const closing = askWrite ? {} : { afterLine: multiplicationWriteAction(step, context) };

  if (askMissing) {
    // The carry is not mentioned until the learner has decided to add it.
    journey.push({
      ...makeDigitCheckpoint(step, stepIndex, 'multiplication-fact', product, `Multiplie ${step.multiplicandDigit} par ${step.multiplierDigit}.`,
        [`Compte ${step.multiplierDigit} groupes de ${step.multiplicandDigit}.`, 'Tu peux additionner le même nombre plusieurs fois.', 'Vérifie le produit avant de continuer.'], 'primary'),
      dialogue: { situation: multiplicationLead(step, { ...context, neutral: true }), expression: `${step.multiplicandDigit} × ${step.multiplierDigit}`, success: multiplicationFactSuccess(step) },
    });
    journey.push(makeDecisionCheckpoint(engine, step, stepIndex, 'decision-missing-operation', missingOperationDecision(step)));
    journey.push({
      ...makeDigitCheckpoint(step, stepIndex, 'carry-sum', step.intermediate, carrySumInstruction(step),
        [`Pars de ${product} et avance de ${step.incomingCarry}.`, 'Ajoute la retenue une seule fois.', 'Vérifie le total avant de continuer.'], 'primary'),
      dialogue: { situation: 'Ajoutons la retenue au produit.', expression: carrySumExpression(step), success: askWrite ? `Exact ! ${carrySumExpression(step)} = ${step.intermediate}.` : multiplicationConsequence(step), ...closing },
    });
  } else {
    const calculation = makeDigitCheckpoint(step, stepIndex, 'intermediate', step.intermediate,
      stepIndex === 0 && step.incomingCarry === 0
        ? `Combien font ${step.multiplicandDigit} × ${step.multiplierDigit} ?`
        : `Au rang des ${place}, combien font ${step.multiplicandDigit} × ${step.multiplierDigit}${step.incomingCarry ? ` + ${step.incomingCarry} de retenue` : ''} ?`,
      [`Commence par ${step.multiplicandDigit} × ${step.multiplierDigit}.`, step.incomingCarry ? `Ajoute ensuite la retenue ${step.incomingCarry} de la colonne précédente.` : `Calcule le produit des chiffres des ${place}.`, 'Vérifie le total de cette colonne avant de continuer.'], 'primary');
    // Followed by a decision: the feedback states the number only, not what to do with it.
    journey.push(askWrite
      ? { ...calculation, dialogue: { situation: multiplicationLead(step, context), expression: multiplicationExpression(step), success: `Exact ! ${multiplicationExpression(step)} = ${step.intermediate}.` } }
      : calculation);
  }

  if (askWrite) journey.push(makeDecisionCheckpoint(engine, step, stepIndex, 'decision-write-result', writeResultDecision(step, context)));
  // Deciding to add the lines is essential, so guided support asks it too; « is it finished? » stays intensive.
  const isLastDigitStep = stepIndex === engine.digitSteps.length - 1 && engine.digitSteps.length > 1;
  if (isLastDigitStep && (intensive || multiRow || focus.has('decision-completion'))) journey.push(makeDecisionCheckpoint(engine, step, stepIndex, 'decision-completion', completionDecision(step, multiRow), 'after-write'));
  return journey;
}

/**
 * Decision-based journey for one column of the addition of the lines. It
 * reuses the decision kinds of the multiplication phase, anchored on the
 * validated addition steps of the engine.
 */
function buildSumJourney(engine: MultiplicationEngineResult, step: MultiplicationAdditionStep, stepIndex: number, mode: Exclude<MultiplicationAssistanceMode, 'independent'>, asked: JourneyMemory, focus: Set<MultiplicationCheckpointTarget>): MultiplicationCheckpoint[] {
  const journey: MultiplicationCheckpoint[] = [];
  const intensive = mode === 'intensive';
  const anchor = { sumStep: step };
  const isLast = stepIndex === engine.additionSteps.length - 1;
  const digits = step.addends.reduce((total, digit) => total + digit, 0);
  const terms = sumFactExpression(step);
  const previous = engine.additionSteps[stepIndex - 1];
  const completion = () => { if (isLast && (intensive || focus.has('decision-completion'))) journey.push(makeDecisionCheckpoint(engine, anchor, stepIndex, 'decision-completion', sumCompletionDecision(), 'after-write')); };

  // Only a carry is left: the learner decides where it goes; there is nothing to calculate.
  if (digits === 0 && step.incomingCarry > 0 && step.addends.every(digit => digit === 0) && isLast) {
    journey.push(makeDecisionCheckpoint(engine, anchor, stepIndex, 'decision-final-carry', sumFinalCarryDecision(step)));
    completion();
    return journey;
  }

  const highestColumn = Math.max(0, ...engine.partialProducts.flatMap(partial => Object.keys(partial.digitsByResultPosition).map(Number)));
  if (stepIndex === 0 && (intensive || focus.has('decision-start-column')) && highestColumn > 0) journey.push(makeDecisionCheckpoint(engine, anchor, stepIndex, 'decision-start-column', sumStartDecision(step, highestColumn)));
  // The direction is the same for every column: it is asked once, then only if it was difficult.
  if (previous && ((intensive && stepIndex === 1) || focus.has('decision-next-step'))) journey.push(makeDecisionCheckpoint(engine, anchor, stepIndex, 'decision-next-step', sumNextStepDecision(step, previous)));

  const askWrite = step.outgoingCarry > 0 && (intensive || focus.has('decision-write-result') || !asked.sumWrite);
  const askMissing = step.incomingCarry > 0 && (intensive || focus.has('decision-missing-operation') || !asked.sumMissing);
  if (askWrite) asked.sumWrite = true;
  if (askMissing) asked.sumMissing = true;
  const closing = askWrite ? {} : { afterLine: sumWriteAction(step) };
  const place = placeName(step.column);

  if (askMissing) {
    // The carry is not mentioned until the learner has decided to add it.
    journey.push({
      ...makeSumCheckpoint(step, stepIndex, 'addition-fact', digits, `Additionne les chiffres de la colonne des ${place}.`,
        ['Additionne uniquement les chiffres alignés dans cette colonne.', 'Une case vide compte pour zéro.', 'Vérifie le total avant de continuer.'], 'primary'),
      dialogue: { situation: step.column === 0 ? 'On commence par les unités, à droite.' : `Passons aux ${place}.`, expression: terms, success: `Exact ! ${terms} = ${digits}.` },
    });
    journey.push(makeDecisionCheckpoint(engine, anchor, stepIndex, 'decision-missing-operation', sumMissingOperationDecision(step)));
    journey.push({
      ...makeSumCheckpoint(step, stepIndex, 'carry-sum', step.total, `Ajoute ${step.incomingCarry} à ${digits}.`,
        [`Pars de ${digits} et avance de ${step.incomingCarry}.`, 'Ajoute la retenue une seule fois.', 'Vérifie le total avant de continuer.'], 'primary'),
      dialogue: { situation: 'Ajoutons la retenue au total de la colonne.', expression: sumCarryExpression(step), success: askWrite ? `Exact ! ${sumCarryExpression(step)} = ${step.total}.` : sumConsequence(step), ...closing },
    });
  } else {
    const calculation = makeSumCheckpoint(step, stepIndex, 'addition-total', step.total,
      `Au rang des ${place}, combien font ${terms}${step.incomingCarry ? ` + ${step.incomingCarry} de retenue` : ''} ?`,
      ['Additionne uniquement les chiffres alignés dans cette colonne.', step.incomingCarry ? `N’oublie pas la retenue ${step.incomingCarry}.` : 'Vérifie si une retenue arrive de la colonne précédente.', 'Additionne les produits partiels puis la retenue éventuelle.'], 'primary');
    // Followed by a decision: the feedback states the number only, not what to do with it.
    journey.push(askWrite
      ? { ...calculation, dialogue: { situation: sumLead(step), expression: sumExpression(step), success: `Exact ! ${sumExpression(step)} = ${step.total}.` } }
      : calculation);
  }
  if (askWrite) journey.push(makeDecisionCheckpoint(engine, anchor, stepIndex, 'decision-write-result', sumWriteDecision(step)));
  completion();
  return journey;
}

/** Core teaching path: calculations and, with support, the decisions that lead to them. */
export function buildMultiplicationCheckpoints(engine: MultiplicationEngineResult, mode: MultiplicationAssistanceMode, options: MultiplicationCheckpointOptions = {}): MultiplicationCheckpoint[] {
  const focus = new Set(options.focus ?? []);
  const checkpoints: MultiplicationCheckpoint[] = [];
  const scoped = () => checkpoints.map(checkpoint => {
    const step = checkpoint.digitStep;
    const tableHints = options.method === 'tables' && step && (checkpoint.target === 'intermediate' || checkpoint.target === 'multiplication-fact');
    return { ...checkpoint, id: `${engine.multiplicand}x${engine.multiplier}:${checkpoint.id}`,
      ...(tableHints ? { hints: [
        `Cherche ${step.multiplicandDigit} × ${step.multiplierDigit} dans les tables de multiplication.`,
        step.incomingCarry ? 'Ajoute ensuite la retenue reçue une seule fois.' : 'Utilise les faits multiplicatifs que tu connais.',
        'Vérifie le produit avant de continuer.',
      ] as [string, string, string] } : {}) };
  });
  const asked: JourneyMemory = { write: false, missing: false, shift: false, sumWrite: false, sumMissing: false };
  engine.digitSteps.forEach((step, stepIndex) => {
    if (mode === 'independent') {
      if (stepIndex === 0) checkpoints.push(makeDigitCheckpoint(step, stepIndex, 'intermediate', step.intermediate,
        `Combien font ${step.multiplicandDigit} × ${step.multiplierDigit} ?`,
        [`Calcule ${step.multiplierDigit} groupes de ${step.multiplicandDigit}.`, 'Tu peux additionner le même nombre plusieurs fois.', 'Vérifie le produit avant de continuer.'], 'primary'));
      return;
    }
    checkpoints.push(...buildDigitJourney(engine, step, stepIndex, mode, asked, focus));
  });

  if (mode === 'independent') return scoped();
  // The addition of the lines follows the same decide–calculate–decide rhythm.
  if (engine.partialProducts.length < 2) return scoped();
  engine.additionSteps.forEach((step, stepIndex) => { checkpoints.push(...buildSumJourney(engine, step, stepIndex, mode, asked, focus)); });
  return scoped();
}

/** Optional diagnostics are available to the player but never auto-scheduled as a mode checklist. */
export function buildConditionalMultiplicationCheckpoints(engine: MultiplicationEngineResult, stepIndex: number): MultiplicationCheckpoint[] {
  const step = engine.digitSteps[stepIndex];
  if (!step) return [];
  const place = placeName(step.multiplicandColumn);
  const outputPlace = placeName(step.resultPosition);
  const checks: MultiplicationCheckpoint[] = [
    makeDigitCheckpoint(step, stepIndex, 'intermediate', step.intermediate,
      `Au rang des ${place}, combien font ${step.multiplicandDigit} × ${step.multiplierDigit}${step.incomingCarry ? ` + ${step.incomingCarry} de retenue` : ''} ?`,
      [`Commence par ${step.multiplicandDigit} × ${step.multiplierDigit}.`, step.incomingCarry ? `Ajoute ensuite les ${step.incomingCarry} unités du rang reçues.` : `Calcule le produit des chiffres des ${place}.`, 'Vérifie le total de cette colonne.']),
    makeDigitCheckpoint(step, stepIndex, 'multiplication-fact', step.multiplicandDigit * step.multiplierDigit,
      `Sans la retenue, combien font ${step.multiplicandDigit} × ${step.multiplierDigit} ?`,
      [`Compte ${step.multiplierDigit} groupes de ${step.multiplicandDigit}.`, 'Ajoute un groupe à la fois.', 'Compte tous les objets des groupes égaux.']),
    makeDigitCheckpoint(step, stepIndex, 'written-digit', step.writtenDigit,
      `Quel chiffre des unités faut-il écrire au rang des ${outputPlace} ?`,
      ['Le chiffre écrit reste dans la colonne active du résultat.', 'Sépare les unités du total des dizaines complètes.', `Repère la colonne des ${outputPlace}.`]),
    makeDigitCheckpoint(step, stepIndex, 'place-value', placeName(step.resultPosition),
      `Dans quelle colonne de résultat écrit-on le chiffre de cette étape ?`,
      ['Aligne les chiffres de même rang.', `Cette étape écrit au rang des ${outputPlace}.`, 'Suis la colonne active jusqu’à la ligne du résultat.']),
  ];
  if (step.incomingCarry > 0) checks.push(makeDigitCheckpoint(step, stepIndex, 'incoming-carry', step.incomingCarry,
    `Quelle retenue reçue faut-il ajouter aux ${place} ?`,
    ['Regarde la petite retenue au-dessus de cette colonne.', 'Elle vient du calcul immédiatement à droite.', 'Ajoute-la une seule fois au produit.']));
  if (step.outgoingCarry > 0) checks.push(makeDigitCheckpoint(step, stepIndex, 'outgoing-carry', step.outgoingCarry,
    `Combien d’unités du rang suivant faut-il reporter ?`,
    ['Sépare le chiffre écrit des dizaines complètes.', 'Dix unités de ce rang forment une unité au rang suivant.', 'Regarde le chiffre qui reste à gauche du total.']));
  const rowEndIndex = engine.digitSteps.reduce((last, candidate, candidateIndex) => candidate.row === step.row ? candidateIndex : last, -1);
  if (step.row > 0 && stepIndex === rowEndIndex) {
    const partial = engine.partialProducts.find(candidate => candidate.row === step.row);
    if (partial) checks.push(makeDigitCheckpoint(step, stepIndex, 'partial-product', partial.value,
      `Quel produit partiel correspond au chiffre ${step.multiplierDigit} du multiplicateur ?`,
      ['Cette ligne correspond à un rang du multiplicateur.', `Multiplie ${engine.multiplicand} par le chiffre actif.`, 'Décale le produit selon la valeur de position de cette ligne.']));
  }
  return checks.map(checkpoint => ({ ...checkpoint, id: `${engine.multiplicand}x${engine.multiplier}:${checkpoint.id}` }));
}

/** Conditional digit/carry diagnostics for a partial-product addition event. */
export function buildConditionalSumCheckpoints(engine: MultiplicationEngineResult, stepIndex: number): MultiplicationCheckpoint[] {
  if (engine.partialProducts.length < 2) return [];
  const step = engine.additionSteps[stepIndex];
  if (!step) return [];
  const eventRef = sumRef(step);
  const checkpoints = [
    makeSumCheckpoint(step, stepIndex, 'addition-digit', step.writtenDigit,
      `Quel chiffre des unités écrit-on au rang des ${placeName(step.column)} ?`,
      ['Additionne les chiffres des produits partiels alignés.', 'Ajoute la retenue entrante une seule fois.', 'Écris le chiffre des unités et garde les dizaines complètes.']),
  ];
  if (step.incomingCarry > 0) checkpoints.push(makeSumCheckpoint(step, stepIndex, 'addition-carry', step.incomingCarry,
    `Quelle retenue arrives-tu de la colonne des ${placeName(step.column - 1)} ?`,
    ['Elle vient de la colonne située juste à droite.', 'Une dizaine complète vaut une unité dans la colonne suivante.', 'Relis la retenue affichée au-dessus de la colonne.']));
  return checkpoints.map(checkpoint => ({ ...checkpoint, id: `${engine.multiplicand}x${engine.multiplier}:${eventRef}:${checkpoint.target}` }));
}

export function normalizeCheckpointAnswer(value: string): string {
  const normalized = value.trim().toLocaleLowerCase('fr-FR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '');
  if (/^[+-]?\d+$/.test(normalized)) return String(Number(normalized));
  return normalized;
}

/**
 * Corrective feedback after a wrong answer. A specific mistake is named only
 * when the answer itself establishes it; otherwise the message stays neutral
 * and suggests a strategy. The expected answer is never included.
 */
export function checkpointFeedback(checkpoint: MultiplicationCheckpoint, rawAnswer: string, useTables = false): string {
  const answer = normalizeCheckpointAnswer(rawAnswer);
  const expected = normalizeCheckpointAnswer(checkpoint.expectedAnswer);
  const value = Number(answer);
  const numeric = answer !== '' && Number.isFinite(value);
  const step = checkpoint.digitStep;
  const sum = checkpoint.sumStep;
  if (checkpoint.target === 'intermediate' && step) {
    const product = step.multiplicandDigit * step.multiplierDigit;
    if (step.incomingCarry > 0 && numeric && value === product) {
      return `Tu as trouvé le produit. N’oublie pas la retenue : il manque la retenue ${step.incomingCarry} de la colonne précédente.`;
    }
    if (step.incomingCarry > 0 && numeric && value === product + 2 * step.incomingCarry) {
      return 'Tu as ajouté la retenue deux fois. Ajoute-la une seule fois.';
    }
    if (!numeric) return 'Écris ta réponse avec des chiffres.';
    const direction = value < Number(expected) ? 'C’est un peu trop petit.' : 'C’est un peu trop grand.';
    const strategy = step.incomingCarry > 0
      ? `Calcule d’abord ${step.multiplicandDigit} × ${step.multiplierDigit}, puis ajoute la retenue.`
      : useTables ? `Cherche ${step.multiplicandDigit} × ${step.multiplierDigit} dans les tables de multiplication.` : `Essaie de compter ${step.multiplierDigit} groupes de ${step.multiplicandDigit}.`;
    return `${direction} ${strategy}`;
  }
  if (checkpoint.kind === 'decision' && checkpoint.decision) return decisionRetryFeedback(checkpoint.decision, answer);
  if ((checkpoint.target === 'addition-fact' || checkpoint.target === 'carry-sum') && sum) {
    if (!numeric) return 'Écris ta réponse avec des chiffres.';
    const direction = value < Number(expected) ? 'C’est un peu trop petit.' : 'C’est un peu trop grand.';
    return checkpoint.target === 'carry-sum'
      ? `${direction} Pars du total de la colonne et ajoute la retenue une seule fois.`
      : `${direction} Additionne seulement les chiffres alignés dans cette colonne.`;
  }
  if ((checkpoint.target === 'multiplication-fact' || checkpoint.target === 'carry-sum') && step) {
    if (!numeric) return 'Écris ta réponse avec des chiffres.';
    const direction = value < Number(expected) ? 'C’est un peu trop petit.' : 'C’est un peu trop grand.';
    return checkpoint.target === 'carry-sum'
      ? `${direction} Pars du produit et ajoute la retenue une seule fois.`
      : useTables ? `${direction} Cherche ${step.multiplicandDigit} × ${step.multiplierDigit} dans les tables de multiplication.` : `${direction} Essaie de compter ${step.multiplierDigit} groupes de ${step.multiplicandDigit}.`;
  }
  if (checkpoint.target === 'written-digit' && step && value === step.intermediate) {
    return 'Tu as donné le total complet. Écris seulement son chiffre des unités dans la colonne du résultat.';
  }
  if (checkpoint.target === 'outgoing-carry' && value === 0) return 'Après avoir écrit le chiffre des unités, vérifie s’il reste des dizaines complètes à reporter.';
  if (checkpoint.target === 'incoming-carry') return 'La retenue vient du calcul de la colonne immédiatement à droite. Vérifie le petit chiffre reporté.';
  if (checkpoint.target === 'place-value') return 'Aligne le résultat avec la valeur de position du chiffre multiplié.';
  if (checkpoint.target === 'partial-product') return 'Vérifie la valeur du chiffre du multiplicateur : dizaines et unités ne représentent pas le même nombre.';
  if (checkpoint.target === 'addition-total' && sum) {
    const withoutCarry = sum.addends.reduce((total, digit) => total + digit, 0);
    if (sum.incomingCarry > 0 && numeric && value === withoutCarry) return 'Tu as bien additionné les chiffres. N’oublie pas la retenue.';
    if (!numeric) return 'Écris ta réponse avec des chiffres.';
    return `${value < Number(expected) ? 'C’est un peu trop petit.' : 'C’est un peu trop grand.'} Additionne seulement les chiffres alignés dans cette colonne${sum.incomingCarry > 0 ? ', puis ajoute la retenue' : ''}.`;
  }
  if (checkpoint.target.startsWith('addition-')) return 'Additionne les chiffres alignés dans cette colonne, puis vérifie la retenue entrante.';
  return numeric && value < Number(expected)
    ? 'C’est un peu trop petit. Reprends le calcul de cette colonne.'
    : numeric && value > Number(expected)
      ? 'C’est un peu trop grand. Reprends le calcul de cette colonne.'
      : 'Relis la question et regarde les chiffres de la colonne active.';
}

export function chooseInitialAdaptiveAssistance(input: {
  masteryStatus?: string | null;
  masteryPercent?: number | null;
  evidenceAvailable: boolean;
  unresolvedRecent: boolean;
  recentIncorrect: number;
  recentHints: number;
  independentEvidence: boolean;
  transferEvidence: boolean;
}): MultiplicationAssistanceMode {
  if (!input.evidenceAvailable) return 'guided';
  if (input.unresolvedRecent || (input.recentIncorrect >= 2 && input.recentHints >= 2)) return 'intensive';
  if (input.masteryStatus === 'mastered' && (input.masteryPercent ?? 0) >= 80 && (input.independentEvidence || input.transferEvidence)) return 'independent';
  return 'guided';
}

export const chooseInitialMultiplicationAssistance = chooseInitialAdaptiveAssistance;

export function increaseMultiplicationAssistance(mode: MultiplicationAssistanceMode): MultiplicationAssistanceMode {
  return mode === 'independent' ? 'guided' : 'intensive';
}

export function decreaseMultiplicationAssistance(mode: MultiplicationAssistanceMode): MultiplicationAssistanceMode {
  return mode === 'intensive' ? 'guided' : 'independent';
}

/**
 * Support is reduced only on evidence of both facets. Correct calculations
 * alone do not show that the learner can choose the steps, so leaving guided
 * support — where decisions stop being asked — also needs unaided decisions,
 * and never happens while the calculation still holds a kind of decision the
 * learner has not yet made unaided (`untriedDecisionKinds`).
 */
export function shouldReduceSupport(input: { mode: MultiplicationAssistanceMode; calculationStreak: number; unaidedDecisions: number; decisionDifficulties: number; untriedDecisionKinds?: number }): boolean {
  if (input.mode === 'independent' || input.calculationStreak < 2 || input.decisionDifficulties > 0) return false;
  if (input.mode === 'intensive') return input.unaidedDecisions >= 1;
  return input.unaidedDecisions >= 2 && (input.untriedDecisionKinds ?? 0) === 0;
}

/** Kinds of decision that guided support would still ask after the given event and that the learner has not yet made unaided. */
export function untriedDecisionKindsAfter(engine: MultiplicationEngineResult, position: { eventKind: 'calculation' | 'sum'; stepIndex: number }, unaidedTargets: Iterable<MultiplicationCheckpointTarget>, options: MultiplicationCheckpointOptions = {}): MultiplicationCheckpointTarget[] {
  const known = new Set(unaidedTargets);
  const later = (checkpoint: MultiplicationCheckpoint) => checkpoint.eventKind === position.eventKind ? checkpoint.stepIndex > position.stepIndex : checkpoint.eventKind === 'sum';
  return [...new Set(buildMultiplicationCheckpoints(engine, 'guided', options).filter(checkpoint => checkpoint.kind === 'decision' && later(checkpoint) && !known.has(checkpoint.target)).map(checkpoint => checkpoint.target))];
}

export function classifyMultiplicationResponse(input: { previousIncorrectAttempts: number; hintsUsed: number; demonstrationViewed: boolean; guidedSupportUsed?: boolean }): { eventKind: 'assisted_success' | 'independent_success'; evidenceClass: 'assisted' | 'independent' } {
  const assisted = input.previousIncorrectAttempts > 0 || input.hintsUsed > 0 || input.demonstrationViewed || input.guidedSupportUsed === true;
  return assisted
    ? { eventKind: 'assisted_success', evidenceClass: 'assisted' }
    : { eventKind: 'independent_success', evidenceClass: 'independent' };
}

const transferExamples = [
  { left: 24, right: 3 }, { left: 35, right: 4 }, { left: 42, right: 6 },
  { left: 56, right: 3 }, { left: 68, right: 4 }, { left: 73, right: 5 },
  { left: 104, right: 3 }, { left: 115, right: 4 }, { left: 132, right: 6 },
  { left: 147, right: 3 }, { left: 208, right: 4 }, { left: 315, right: 2 },
  { left: 23, right: 12 }, { left: 34, right: 21 }, { left: 42, right: 13 },
  { left: 56, right: 24 }, { left: 105, right: 12 }, { left: 123, right: 14 },
];

export function chooseMultiplicationTransfer(engine: MultiplicationEngineResult, originalHomeworkText?: string | null, excludedExpressions: string[] = []) {
  const digits = (value: number) => String(value).length;
  const originalMatch = originalHomeworkText?.match(/(\d+)\s*[×x*]\s*(\d+)/i);
  const original = originalMatch ? { left: Number(originalMatch[1]), right: Number(originalMatch[2]) } : null;
  const originalResult = original ? original.left * original.right : null;
  const candidates = transferExamples.filter(candidate =>
    digits(candidate.left) === digits(engine.multiplicand) && digits(candidate.right) === digits(engine.multiplier) &&
    !(candidate.left === engine.multiplicand && candidate.right === engine.multiplier) &&
    candidate.left * candidate.right !== engine.product &&
    !excludedExpressions.includes(`${candidate.left} × ${candidate.right}`) &&
    !(original && candidate.left === original.left && candidate.right === original.right) &&
    (originalResult == null || candidate.left * candidate.right !== originalResult)
  );
  if (!candidates.length) return null;
  const index = (engine.multiplicand * 31 + engine.multiplier * 17) % candidates.length;
  const selected = candidates[index];
  return { ...selected, expression: `${selected.left} × ${selected.right}`, result: selected.left * selected.right, engine: buildMultiplicationEngine(selected.left, selected.right) };
}
