import type { MultiplicationAdditionStep, MultiplicationDigitStep, MultiplicationEngineResult } from '@/utils/unifiedMultiplicationEngine';
import { buildMultiplicationEngine } from '@/utils/unifiedMultiplicationEngine';
import { multiplicationDigitEventRef } from './unifiedTeachingArtifact';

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
}
export type MultiplicationCheckpointTarget =
  | 'multiplication-fact' | 'incoming-carry' | 'intermediate' | 'written-digit'
  | 'outgoing-carry' | 'place-value' | 'partial-product'
  | 'addition-total' | 'addition-digit' | 'addition-carry';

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

/** Core teaching path: one meaningful calculation per multiplicand column. */
export function buildMultiplicationCheckpoints(engine: MultiplicationEngineResult, mode: MultiplicationAssistanceMode): MultiplicationCheckpoint[] {
  const checkpoints: MultiplicationCheckpoint[] = [];
  const scoped = () => checkpoints.map(checkpoint => ({ ...checkpoint, id: `${engine.multiplicand}x${engine.multiplier}:${checkpoint.id}` }));
  engine.digitSteps.forEach((step, stepIndex) => {
    const place = placeName(step.multiplicandColumn);
    if (mode === 'independent') {
      if (stepIndex === 0) checkpoints.push(makeDigitCheckpoint(step, stepIndex, 'intermediate', step.intermediate,
        `Combien font ${step.multiplicandDigit} × ${step.multiplierDigit} ?`,
        [`Calcule ${step.multiplierDigit} groupes de ${step.multiplicandDigit}.`, 'Tu peux additionner le même nombre plusieurs fois.', 'Vérifie le produit avant de continuer.'], 'primary'));
      return;
    }
    checkpoints.push(makeDigitCheckpoint(step, stepIndex, 'intermediate', step.intermediate,
      stepIndex === 0 && step.incomingCarry === 0
        ? `Combien font ${step.multiplicandDigit} × ${step.multiplierDigit} ?`
        : `Au rang des ${place}, combien font ${step.multiplicandDigit} × ${step.multiplierDigit}${step.incomingCarry ? ` + ${step.incomingCarry} de retenue` : ''} ?`,
      [`Commence par ${step.multiplicandDigit} × ${step.multiplierDigit}.`, step.incomingCarry ? `Ajoute ensuite la retenue ${step.incomingCarry} de la colonne précédente.` : `Calcule le produit des chiffres des ${place}.`, 'Vérifie le total de cette colonne avant de continuer.'], 'primary'));
  });

  if (mode === 'independent') return scoped();
  // Multi-row multiplication keeps one meaningful total checkpoint per
  // result column. Digit, carry and place-value questions remain conditional.
  if (engine.partialProducts.length < 2) return scoped();
  engine.additionSteps.forEach((step, stepIndex) => {
    const terms = step.addends.join(' + ');
    checkpoints.push(makeSumCheckpoint(step, stepIndex, 'addition-total', step.total,
      `Au rang des ${placeName(step.column)}, combien font ${terms}${step.incomingCarry ? ` + ${step.incomingCarry} de retenue` : ''} ?`,
      ['Additionne uniquement les chiffres alignés dans cette colonne.', step.incomingCarry ? `N’oublie pas la retenue ${step.incomingCarry}.` : 'Vérifie si une retenue arrive de la colonne précédente.', 'Additionne les produits partiels puis la retenue éventuelle.'], 'primary'));
  });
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
export function checkpointFeedback(checkpoint: MultiplicationCheckpoint, rawAnswer: string): string {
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
      : `Essaie de compter ${step.multiplierDigit} groupes de ${step.multiplicandDigit}.`;
    return `${direction} ${strategy}`;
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
