import type { MultiplicationCheckpoint } from './multiplicationCheckpointEngine';
import type { MultiplicationAssistanceMode } from './multiplicationCheckpointEngine';

/** Place values for the concrete representation; only operands, never the answer. */
export function multiplicationPlaceParts(value: number): number[] {
  return String(value).split('').map((digit, index, digits) => Number(digit) * 10 ** (digits.length - index - 1)).filter(part => part > 0);
}

/** Explain the meaning before testing the procedure. Grade never makes remedial language more abstract. */
export function multiplicationConceptIntro(left: number, right: number, _grade: string | undefined, mode: MultiplicationAssistanceMode): string {
  if (mode === 'independent') return `Nous allons multiplier ${left} par ${right}. Vérifie chaque chiffre et pense aux retenues.`;
  if (right === 0) return `Multiplier ${left} par 0, c’est prendre zéro groupe de ${left}. Regardons comment le calcul posé le montre.`;
  if (right === 1) return `Multiplier ${left} par 1, c’est prendre une seule fois ce nombre. Regardons comment le calcul posé fonctionne.`;
  if (right < 10) return `Imagine ${right} boîtes de ${left} billes. Pour trouver le total, on pourrait additionner ${right} fois ${left}. La multiplication est plus rapide : on multiplie chaque chiffre de ${left} par ${right}, en respectant sa colonne.`;
  return `Pour multiplier ${left} par ${right}, chaque chiffre du nombre du bas sert à multiplier le nombre du haut. On écrit une ligne pour chaque chiffre du bas, puis on additionne ces lignes.`;
}

/** A first wrong answer calls for a conceptual explanation, not a diagnosis of a lasting deficit.
 * This text follows the existing corrective message, so approved artifact wording remains intact.
 * Numerical results remain hidden. For a wrong procedural decision, explain the mathematical rule explicitly.
 * A retry remains assisted by the existing evidence policy.
 */
export function multiplicationRemediation(checkpoint: MultiplicationCheckpoint, rawAnswer: string): string {
  const step = checkpoint.digitStep;
  const sum = checkpoint.sumStep;
  const guess = rawAnswer.trim() === '' ? NaN : Number(rawAnswer);
  if (checkpoint.kind === 'decision') {
    switch (checkpoint.target) {
      case 'decision-start-column': return 'Si un calcul donne plus de neuf unités, on garde les dizaines pour la colonne voisine. Il faut donc choisir un ordre qui permet d’ajouter ces retenues.';
      case 'decision-write-result': return 'On ne peut écrire qu’un chiffre dans chaque colonne. Dix unités font une dizaine ; dix dizaines font une centaine.';
      case 'decision-missing-operation': return 'Le petit chiffre au-dessus de la colonne vient du calcul précédent. Il compte des éléments de cette colonne : il ne faut pas l’oublier.';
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
    if (guess === step.multiplicandDigit + step.multiplierDigit) return 'Additionner les deux chiffres et multiplier ne donnent pas toujours la même quantité. Multiplier, c’est former des groupes égaux.';
    return `Imagine ${step.multiplierDigit} groupes de ${step.multiplicandDigit} éléments. Compte les éléments d’un groupe, puis ajoute la même quantité pour chaque groupe suivant. Tu peux aussi dessiner les groupes.`;
  }
  if (sum) return 'Pour réunir les produits, on additionne des quantités de même rang : unités avec unités, dizaines avec dizaines.';
  return 'La valeur d’un chiffre dépend de sa colonne. Regarde ce que représente la quantité avant de l’écrire.';
}
