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

function makeDigitCheckpoint(step: MultiplicationDigitStep, stepIndex: number, target: MultiplicationCheckpointTarget, expected: number | string, question: string, hints: [string, string, string]): MultiplicationCheckpoint {
  const eventRef = digitRef(step);
  return { id: `${eventRef}:${target}`, eventRef, eventKind: 'calculation', stepIndex, target, expectedAnswer: typeof expected === 'number' ? numberAnswer(expected) : expected, question, guidance: guidanceFor(target, step), hints, digitStep: step };
}

function makeSumCheckpoint(step: MultiplicationAdditionStep, stepIndex: number, target: MultiplicationCheckpointTarget, expected: number, question: string, hints: [string, string, string]): MultiplicationCheckpoint {
  const eventRef = sumRef(step);
  return { id: `${eventRef}:${target}`, eventRef, eventKind: 'sum', stepIndex, target, expectedAnswer: numberAnswer(expected), question, guidance: guidanceFor(target, undefined, step), hints, sumStep: step };
}

/** Derive every answer and stable event reference from the validated integer engine. */
export function buildMultiplicationCheckpoints(engine: MultiplicationEngineResult, mode: MultiplicationAssistanceMode): MultiplicationCheckpoint[] {
  const checkpoints: MultiplicationCheckpoint[] = [];
  const scoped = () => checkpoints.map(checkpoint => ({ ...checkpoint, id: `${engine.multiplicand}x${engine.multiplier}:${checkpoint.id}` }));
  engine.digitSteps.forEach((step, stepIndex) => {
    const place = placeName(step.multiplicandColumn);
    const outputPlace = placeName(step.resultPosition);
    if (mode === 'independent') {
      if (stepIndex === 0) checkpoints.push(makeDigitCheckpoint(step, stepIndex, 'intermediate', step.intermediate,
        `Combien font ${step.multiplicandDigit} × ${step.multiplierDigit} ?`,
        [`Calcule ${step.multiplierDigit} groupes de ${step.multiplicandDigit}.`, 'Tu peux additionner le même nombre plusieurs fois.', `Vérifie le produit avant de continuer.`]));
      return;
    }
    if (mode === 'guided') {
      const authoredCompatibleFirstQuestion = stepIndex === 0;
      checkpoints.push(makeDigitCheckpoint(step, stepIndex, 'intermediate', step.intermediate,
        authoredCompatibleFirstQuestion
          ? `Combien font ${step.multiplicandDigit} × ${step.multiplierDigit} ?`
          : `Au rang des ${place}, combien font ${step.multiplicandDigit} × ${step.multiplierDigit}${step.incomingCarry ? ` + ${step.incomingCarry} de retenue` : ''} ?`,
        [`Commence par ${step.multiplicandDigit} × ${step.multiplierDigit}.`, step.incomingCarry ? `Ajoute ensuite la retenue de la colonne précédente : ${step.incomingCarry}.` : `Observe le chiffre des ${place}.`, `Le calcul concerne la colonne des ${place}; vérifie le produit et toute retenue reçue.`]));
      return;
    }

    checkpoints.push(makeDigitCheckpoint(step, stepIndex, 'intermediate', step.intermediate,
      `Combien font ${step.multiplicandDigit} × ${step.multiplierDigit}${step.incomingCarry ? ` + ${step.incomingCarry} de retenue` : ''} ?`,
      [`Commence par ${step.multiplicandDigit} × ${step.multiplierDigit}.`, step.incomingCarry ? `Ajoute ensuite la retenue ${step.incomingCarry} de la colonne précédente.` : 'Calcule le produit des deux chiffres actifs.', 'Vérifie le total avant d’écrire le chiffre et la retenue.']));
    if (step.incomingCarry > 0) {
      checkpoints.push(makeDigitCheckpoint(step, stepIndex, 'multiplication-fact', step.multiplicandDigit * step.multiplierDigit,
        `Sans la retenue, combien font ${step.multiplicandDigit} × ${step.multiplierDigit} ?`,
        [`Récite la table de ${step.multiplierDigit}.`, `Compte ${step.multiplierDigit} groupes de ${step.multiplicandDigit}.`, 'Vérifie ton produit avec une addition répétée.']));
      checkpoints.push(makeDigitCheckpoint(step, stepIndex, 'incoming-carry', step.incomingCarry,
        `Quelle retenue de la colonne précédente faut-il ajouter ?`,
        ['Regarde le petit chiffre au-dessus de cette colonne.', 'Cette retenue vient du calcul immédiatement à droite.', `Ajoute la retenue au produit, sans la déplacer de rang.`]));
    }
    checkpoints.push(makeDigitCheckpoint(step, stepIndex, 'written-digit', step.writtenDigit,
      `Quel chiffre des unités du calcul faut-il écrire au rang des ${outputPlace} ?`,
      ['Le chiffre écrit est celui des unités du total.', 'Garde ce chiffre dans la colonne du résultat alignée avec cette étape.', 'Sépare le chiffre écrit de la dizaine éventuellement retenue.']));
    if (step.outgoingCarry > 0) checkpoints.push(makeDigitCheckpoint(step, stepIndex, 'outgoing-carry', step.outgoingCarry,
      `Combien d’unités de ${placeName(step.resultPosition + 1)} faut-il reporter vers la colonne suivante ?`,
      ['Après avoir écrit le chiffre des unités, regarde les dizaines complètes restantes.', 'Dix unités forment une dizaine; dix dizaines forment une centaine.', 'La retenue va dans la colonne immédiatement à gauche.']));
    checkpoints.push(makeDigitCheckpoint(step, stepIndex, 'place-value', placeName(step.resultPosition),
      `Dans quelle colonne de résultat écrit-on le chiffre de cette étape ?`,
      ['Aligne les chiffres de même rang.', `Cette ligne correspond aux ${placeName(step.resultPosition)}.`, 'Repère la colonne directement sous le chiffre actif.']));
    const rowEndIndex = engine.digitSteps.reduce((last, candidate, candidateIndex) => candidate.row === step.row ? candidateIndex : last, -1);
    if (step.row > 0 && stepIndex === rowEndIndex) {
      const partial = engine.partialProducts.find(candidate => candidate.row === step.row);
      if (partial) checkpoints.push(makeDigitCheckpoint(step, stepIndex, 'partial-product', partial.value,
        `Quel produit partiel représente la ligne du chiffre ${step.multiplierDigit} du multiplicateur ?`,
        ['Cette ligne correspond à un rang du multiplicateur.', `Multiplie ${engine.multiplicand} par le chiffre actif.`, 'Décale le produit selon la valeur de position de cette ligne.']));
    }
  });

  if (mode === 'independent') return scoped();
  // A single multiplier digit creates one partial product; there is no
  // addition-of-partial-products task for the learner to solve.
  if (engine.partialProducts.length < 2) return scoped();
  engine.additionSteps.forEach((step, stepIndex) => {
    const terms = step.addends.join(' + ');
    if (mode === 'guided') {
      checkpoints.push(makeSumCheckpoint(step, stepIndex, 'addition-total', step.total,
        `Au rang des ${placeName(step.column)}, combien font ${terms}${step.incomingCarry ? ` + ${step.incomingCarry} de retenue` : ''} ?`,
        ['Additionne uniquement les chiffres alignés dans cette colonne.', step.incomingCarry ? `N’oublie pas la retenue ${step.incomingCarry}.` : 'Vérifie si une retenue arrive de la colonne précédente.', 'Additionne les chiffres des produits partiels puis la retenue éventuelle.']));
      return;
    }
    checkpoints.push(makeSumCheckpoint(step, stepIndex, 'addition-total', step.total,
      `Quel total obtient-on au rang des ${placeName(step.column)} avec ${terms}${step.incomingCarry ? ` et la retenue ${step.incomingCarry}` : ''} ?`,
      ['Aligne les chiffres de même rang.', 'Ajoute la retenue entrante une seule fois.', 'Additionne les produits partiels de cette colonne.']));
    checkpoints.push(makeSumCheckpoint(step, stepIndex, 'addition-digit', step.writtenDigit,
      `Quel chiffre des unités de ce total faut-il écrire au rang des ${placeName(step.column)} ?`,
      ['Écris le chiffre des unités du total.', 'Le chiffre reste dans la colonne que tu calcules.', 'Sépare le chiffre écrit de la retenue.']));
    if (step.outgoingCarry > 0) checkpoints.push(makeSumCheckpoint(step, stepIndex, 'addition-carry', step.outgoingCarry,
      `Quelle retenue faut-il reporter à la colonne suivante ?`,
      ['Cherche les dizaines complètes du total.', 'Dix unités de cette colonne forment une unité au rang suivant.', 'Reporte seulement les dizaines complètes.']));
  });
  return scoped();
}

export function normalizeCheckpointAnswer(value: string): string {
  const normalized = value.trim().toLocaleLowerCase('fr-FR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '');
  if (/^[+-]?\d+$/.test(normalized)) return String(Number(normalized));
  return normalized;
}

export function checkpointFeedback(checkpoint: MultiplicationCheckpoint, rawAnswer: string): string {
  const answer = normalizeCheckpointAnswer(rawAnswer);
  const expected = normalizeCheckpointAnswer(checkpoint.expectedAnswer);
  const value = Number(answer);
  const step = checkpoint.digitStep;
  if (checkpoint.target === 'intermediate' && step && value === step.multiplicandDigit * step.multiplierDigit && step.incomingCarry > 0) {
    return `Tu as trouvé le produit, mais il manque la retenue ${step.incomingCarry} de la colonne précédente.`;
  }
  if (checkpoint.target === 'written-digit' && step && value === step.intermediate) {
    return 'Tu as donné le total complet. Écris seulement son chiffre des unités dans la colonne du résultat.';
  }
  if (checkpoint.target === 'outgoing-carry' && value === 0) return 'Après avoir écrit le chiffre des unités, vérifie s’il reste des dizaines complètes à reporter.';
  if (checkpoint.target === 'incoming-carry') return 'La retenue vient du calcul de la colonne immédiatement à droite. Vérifie le petit chiffre reporté.';
  if (checkpoint.target === 'place-value') return 'Aligne le résultat avec la valeur de position du chiffre multiplié.';
  if (checkpoint.target === 'partial-product') return 'Vérifie la valeur du chiffre du multiplicateur : dizaines et unités ne représentent pas le même nombre.';
  if (checkpoint.target.startsWith('addition-')) return 'Additionne les chiffres alignés dans cette colonne, puis vérifie la retenue entrante.';
  return Number.isFinite(value) && value < Number(expected)
    ? 'Le résultat est trop petit. Reprends le calcul de cette colonne et vérifie chaque étape.'
    : Number.isFinite(value) && value > Number(expected)
      ? 'Le résultat est trop grand. Vérifie si tu as ajouté la retenue une seule fois.'
      : 'Relis la question et vérifie les chiffres de la colonne active.';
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
