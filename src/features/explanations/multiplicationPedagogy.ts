import type { MultiplicationCheckpoint } from './multiplicationCheckpointEngine';
import type { MultiplicationAssistanceMode } from './multiplicationCheckpointEngine';

import { resolveAdaptiveTeachingPolicy, resolveMultiplicationMethod, type TeachingProfile } from './adaptiveTeachingPolicy';

/** Place values for the concrete representation; only operands, never the answer. */
export function multiplicationPlaceParts(value: number): number[] {
  return String(value).split('').map((digit, index, digits) => Number(digit) * 10 ** (digits.length - index - 1)).filter(part => part > 0);
}

/** Explain the meaning before testing the procedure. Never show the product.
 * Legacy callers supply a French preview grade; live callers supply the actual profile.
 */
export function multiplicationConceptIntro(left: number, right: number, grade: string | undefined, mode: MultiplicationAssistanceMode, profile?: TeachingProfile): string {
  const policy = resolveAdaptiveTeachingPolicy(profile ?? { countryCode: 'fr', grade }, mode);
  if (profile && resolveMultiplicationMethod(profile) === 'tables') {
    return 'Pour effectuer le calcul posé, utilise les tables de multiplication pour les produits de chiffres. Aligne les rangs, puis tiens compte des retenues et des produits partiels si nécessaire. À toi de calculer chaque colonne.';
  }
  if (policy.approach === 'independent') return 'Reprenons la multiplication posée : chaque chiffre a une valeur selon sa colonne. Vérifie ton raisonnement à chaque étape.';
  if (right === 0) return `Multiplier ${left} par 0, c’est prendre zéro groupe de ${left}. Regardons comment le calcul posé le montre.`;
  if (right === 1) return `Multiplier ${left} par 1, c’est prendre une seule fois ce nombre. Regardons comment le calcul posé fonctionne.`;
  if (policy.approach === 'reasoning') return 'La multiplication posée utilise la distributivité : on décompose les nombres selon leurs rangs, puis on réunit les produits obtenus.';
  if (policy.approach === 'guided' && (policy.writtenCalculationRequested || (!profile && grade?.toLowerCase() === 'cm2')) && right < 10) return `Multiplier ${left} par ${right}, c’est prendre ${right} fois ${left}. Dans le calcul posé, chaque chiffre représente une quantité selon sa colonne. On aligne les chiffres de même rang et on regroupe dix unités d’un rang en une unité du rang suivant. À toi de choisir les étapes et de calculer.`;
  if (right >= 10) return `Pour multiplier ${left} par ${right}, on peut séparer le nombre du bas en plusieurs rangs. Chaque rang donne une partie du produit. Nous allons les réunir.`;
  return `Multiplier ${left} par ${right}, c’est prendre ${right} fois la même quantité. Imagine ${right} boîtes de ${left} crayons. Pour trouver le total sans tout recompter, on sépare les dizaines, les unités et les autres rangs si nécessaire.`;
}

/** A first wrong answer calls for a conceptual explanation, not a diagnosis of a lasting deficit.
 * This text follows the existing corrective message, so approved artifact wording remains intact.
 * No result or correct option is disclosed. A retry remains assisted by the existing evidence policy.
 */
export function multiplicationRemediation(checkpoint: MultiplicationCheckpoint, rawAnswer: string, useTables = false): string {
  const step = checkpoint.digitStep;
  const sum = checkpoint.sumStep;
  const guess = rawAnswer.trim() === '' ? NaN : Number(rawAnswer);
  if (checkpoint.kind === 'decision') {
    switch (checkpoint.target) {
      case 'decision-start-column': return 'Une retenue relie deux colonnes : celle qui la produit et celle qui la reçoit.';
      case 'decision-write-result': return 'Un regroupement change le rang, pas la quantité. Dix unités font une dizaine ; dix dizaines font une centaine.';
      case 'decision-missing-operation': return 'La retenue vient de la colonne précédente : dix unités de cette colonne forment une unité de la colonne actuelle. Il faut conserver cette quantité sans la compter deux fois.';
      case 'decision-row-shift': {
        if (!step || step.row < 1) return 'Chaque chiffre du bas a sa propre ligne. Regarde sa colonne avant d’écrire le résultat.';
        const place = ['unités', 'dizaines', 'centaines', 'milliers', 'dizaines de milliers'][step.row] ?? `rang ${step.row + 1}`;
        const factor = 10 ** step.row;
        const value = step.multiplierDigit * factor;
        const zeros = step.row === 1 ? 'un zéro à droite, sous les unités' : `${step.row} zéros à droite`;
        const prefix = rawAnswer === 'same-row' ? 'La première ligne correspond à un autre chiffre du bas. Il faut une nouvelle ligne. ' : '';
        return `${prefix}Le ${step.multiplierDigit} du bas est dans la colonne des ${place} : il vaut ${value} (${step.multiplierDigit} × ${factor}). On multiplie donc par ${step.multiplierDigit}, puis par ${factor}. Pour cela, écris ${zeros} sur la nouvelle ligne avant de multiplier chiffre par chiffre.`;
      }
      case 'decision-next-step': return 'Chaque chiffre doit participer au calcul une seule fois. Repère ce qui a déjà été traité.';
      case 'decision-final-carry': return 'Une retenue représente une quantité réelle : elle ne peut pas disparaître.';
      case 'decision-completion': return 'Le résultat doit réunir toutes les parties du calcul, sans en oublier ni en répéter.';
    }
  }
  if (!Number.isFinite(guess)) return 'Prends le temps de lire la question et de repérer la quantité cherchée.';
  if (checkpoint.target === 'carry-sum' || (step && checkpoint.target === 'intermediate' && step.incomingCarry > 0 && (guess === step.multiplicandDigit * step.multiplierDigit || guess === step.multiplicandDigit * step.multiplierDigit + 2 * step.incomingCarry)) || (sum && checkpoint.target === 'addition-total' && sum.incomingCarry > 0 && guess === sum.addends.reduce((total, digit) => total + digit, 0))) return 'La retenue vient d’un regroupement dans la colonne précédente : elle fait partie de la quantité à compter ici.';
  if (step && (checkpoint.target === 'multiplication-fact' || checkpoint.target === 'intermediate')) {
    if (useTables) return `Retrouve ${step.multiplicandDigit} × ${step.multiplierDigit} dans les tables de multiplication. ${step.incomingCarry ? 'Ajoute ensuite la retenue une seule fois.' : 'Vérifie le produit avant de continuer.'}`;

    if (guess === step.multiplicandDigit + step.multiplierDigit) return `Cette réponse correspond aussi à une addition des deux chiffres. Pour multiplier, on forme ${step.multiplierDigit} groupes égaux de ${step.multiplicandDigit} éléments. Compte tous les éléments, pas seulement les deux nombres.`;
    if (guess === step.multiplierDigit || guess === step.multiplicandDigit) return `Tu as donné un des nombres de la multiplication. Ici, ${step.multiplierDigit} indique le nombre de groupes et ${step.multiplicandDigit} la quantité dans chaque groupe. Cherche la quantité totale en ajoutant chaque groupe.`;
    return `Imagine ${step.multiplierDigit} groupes de ${step.multiplicandDigit} éléments. Compte les éléments d’un groupe, puis ajoute la même quantité pour chaque groupe suivant. Tu peux aussi dessiner les groupes.`;
  }
  if (sum) return 'Pour réunir les produits, on additionne des quantités de même rang : unités avec unités, dizaines avec dizaines.';
  return 'La valeur d’un chiffre dépend de sa colonne. Regarde ce que représente la quantité avant de l’écrire.';
}

/** Suggest a targeted activity without treating a numerical coincidence as a confirmed misconception.
 * Only calculation checkpoints are eligible; never reveal an unvalidated procedural choice.
 */
export function suggestMultiplicationRemediation(checkpoint: MultiplicationCheckpoint, rawAnswer: string, useTables = false): 'groups' | 'carry' | 'table' | undefined {
  const step = checkpoint.digitStep;
  if (!step || checkpoint.kind === 'decision' || !/^\s*[+-]?\d+\s*$/.test(rawAnswer)) return undefined;
  const guess = Number(rawAnswer);
  if (guess === Number(checkpoint.expectedAnswer)) return undefined;
  const product = step.multiplicandDigit * step.multiplierDigit;
  if (checkpoint.target === 'intermediate' && step.incomingCarry > 0 && (guess === product || guess === product + 2 * step.incomingCarry)) return 'carry';
  if (checkpoint.target !== 'intermediate' && checkpoint.target !== 'multiplication-fact') return undefined;
  if (guess === step.multiplicandDigit || guess === step.multiplierDigit || guess === step.multiplicandDigit + step.multiplierDigit) return useTables ? 'table' : 'groups';
  return undefined;
}

/** Diagnose only a confirmed, single integer multiplication and its submitted answer.
 * A matching number suggests a strategy, not proof of a misconception.
 * Never print the original product or use the answer to award mastery.
 */
export function originalMultiplicationFeedback(expression: string | null, answer: string | undefined, useTables = false): string | undefined {
  const match = expression?.trim().match(/^(\d+)\s*[×xX*]\s*(\d+)$/);
  if (!match || !answer || !/^\s*\d+\s*$/.test(answer)) return undefined;
  const left = Number(match[1]), right = Number(match[2]), guess = Number(answer);
  if (![left, right, guess, left * right].every(Number.isSafeInteger) || guess === left * right) return undefined;
  if (useTables && (guess === left || guess === right || guess === left + right)) return `Pour ${left} × ${right}, utilise les tables pour multiplier les chiffres de chaque colonne et vérifie les retenues. Entraînons-nous sur un exemple différent.`;
  if (guess === left || guess === right) return `Ta réponse, ${guess}, correspond à un des nombres de ton exercice. Pour calculer ${left} × ${right}, cherche le total de ${right} groupes de ${left}. Nous allons nous entraîner sur un exemple différent.`;
  if (guess === left + right) return `Ta réponse correspond à l’addition des deux nombres. Multiplier, c’est prendre ${right} fois ${left}, et non réunir simplement les deux nombres. Entraînons-nous sur un exemple différent.`;
  return undefined;
}

/** Keep stored artifacts intact while avoiding a conflicting foundational prompt
 * in a table-based session. The renderer can use its engine-derived sentence.
 */
export function hasGroupBasedMultiplicationCopy(value: unknown): boolean {
  const text = JSON.stringify(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return /\b(groupes? (egaux|de|contient|contiennent)|boites?|chaque boite|repeated addition|equal groups)\b/.test(text)
    || /additionne[^"]*\d+\s*\+/.test(text);
}
