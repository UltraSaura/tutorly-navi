import type { ColumnArithmeticStep } from '@/utils/unifiedArithmeticEngine';
import type { MultiplicationAdditionStep, MultiplicationDigitStep } from '@/utils/unifiedMultiplicationEngine';

export interface StepNarration {
  explanation: string;
  question?: string;
  checkpointExplanation?: string;
  hints: string[];
}

const frenchPlaces = ['unités', 'dizaines', 'centaines', 'milliers', 'dizaines de milliers'];
const placeName = (column: number) => frenchPlaces[column] ?? `unités du rang ${column + 1}`;

export function narrateMultiplicationDigit(step: MultiplicationDigitStep): StepNarration {
  const place = placeName(step.multiplicandColumn);
  const nextPlace = placeName(step.carryPosition);
  const initialDigit = step.multiplicandDigit;
  const formula = `${initialDigit} × ${step.multiplierDigit}${step.incomingCarry ? ` + ${step.incomingCarry}` : ''}`;
  const explanation = step.multiplicandColumn === 0
    ? `Dans la colonne des ${place}, calcule ${initialDigit} × ${step.multiplierDigit} pour trouver le nombre d’unités des groupes.${step.outgoingCarry > 0 ? ` Place le chiffre des ${place} dans cette colonne. Toute dizaine complète devient une retenue au rang des ${nextPlace}, car dix unités valent une dizaine.` : ` Écris le produit dans la colonne des ${place}, car il tient entièrement dans ce rang.`}`
    : `Dans la colonne des ${place}, calcule ${formula} = ${step.intermediate}. Écris ${step.writtenDigit} au rang des ${place}.${step.outgoingCarry > 0 ? ` Reporte ${step.outgoingCarry} ${nextPlace}, car dix ${place} forment une ${nextPlace.replace(/s$/, '')}.` : ' Ce chiffre vient de la multiplication des unités de même rang.'}`;
  const question = step.multiplicandColumn === 0 ? `Combien font ${initialDigit} × ${step.multiplierDigit} ?` : undefined;
  return {
    explanation,
    question,
    checkpointExplanation: step.multiplicandColumn === 0
      ? `Dans la colonne des unités, calcule ${initialDigit} × ${step.multiplierDigit}. Place le chiffre des unités dans sa colonne; une dizaine complète, s’il y en a une, devient une retenue pour la colonne suivante.`
      : undefined,
    hints: step.multiplicandColumn === 0
      ? [`Compte ${step.multiplierDigit} groupes de ${initialDigit}, ou ${initialDigit} groupes de ${step.multiplierDigit}.`, `Additionne ${step.multiplierDigit} autant de fois que le chiffre ${initialDigit}.`]
      : [`Ajoute la retenue ${step.incomingCarry} au produit de ${initialDigit} par ${step.multiplierDigit}.`, `Une retenue représente des ${placeName(step.carryPosition)}; ajoute-la au calcul de cette colonne.`],
  };
}

export function narrateMultiplicationSum(step: MultiplicationAdditionStep): StepNarration {
  const addends = [...step.addends, ...(step.incomingCarry ? [step.incomingCarry] : [])];
  const place = placeName(step.column);
  const list = addends.join(' + ');
  return {
    explanation: `Pour additionner les produits partiels au rang des ${place}, additionne ${list} = ${step.total}. Écris ${step.writtenDigit} ${place}; ${step.outgoingCarry > 0 ? `reporte ${step.outgoingCarry} au rang des ${placeName(step.column + 1)}, car dix ${place} forment une dizaine du rang suivant.` : 'le chiffre obtenu reste dans cette colonne.'}`,
      hints: [`Additionne seulement les chiffres alignés au rang des ${place}.`, step.incomingCarry ? `N’oublie pas la retenue ${step.incomingCarry} de la colonne précédente.` : step.column > 0 ? `Vérifie si une retenue arrive de la colonne des ${placeName(step.column - 1)}.` : 'Commence par les chiffres des unités, sans ajouter de retenue précédente.'],
  };
}

export function narrateColumnOperation(operation: 'addition' | 'subtraction', step: ColumnArithmeticStep): StepNarration {
  const place = placeName(step.column);
  if (operation === 'addition') {
    if (step.topDigit === 0 && step.bottomDigit === 0 && step.incoming > 0) {
      return { explanation: `Il n’y a plus de chiffres à additionner. Écris la retenue ${step.incoming} au rang des ${place}; elle constitue le chiffre de tête du résultat.`, hints: [`La dernière retenue forme une nouvelle colonne à gauche.`] };
    }
    const terms = [step.topDigit, step.bottomDigit, ...(step.incoming ? [step.incoming] : [])];
    return {
      explanation: `Au rang des ${place}, additionne ${terms.join(' + ')} = ${step.intermediate}. Écris ${step.writtenDigit} ${place}${step.outgoing ? ` et reporte ${step.outgoing} au rang des ${placeName(step.column + 1)}, car dix ${place} forment une unité du rang suivant.` : ', car le total reste inférieur à dix unités de ce rang.'}`,
      question: step.column === 0 ? `Combien font ${terms.join(' + ')} ?` : undefined,
      checkpointExplanation: step.column === 0 ? `Au rang des unités, additionne ${terms.join(' + ')}. Le total indique le chiffre à écrire et si une dizaine doit être reportée.` : undefined,
      hints: [`Aligne les chiffres de même rang${step.incoming ? ` et ajoute la retenue ${step.incoming}` : ''}.`, `Additionne ${step.topDigit} et ${step.bottomDigit}${step.incoming ? `, puis ${step.incoming}` : ''} au rang des ${place}.`],
    };
  }

  const originalTopDigit = step.topDigit - (step.action === 'borrow' ? 10 : 0);
  if (step.action === 'borrow') {
    return {
      explanation: `Au rang des ${place}, ${originalTopDigit} est plus petit que ${step.bottomDigit}. Échange une dizaine du rang voisin contre dix ${place}: ${step.topDigit} − ${step.bottomDigit} = ${step.intermediate}. Cet échange conserve la même valeur, car une dizaine vaut dix unités du rang suivant.`,
      question: step.column === 0 ? `Après l’échange, combien font ${step.topDigit} − ${step.bottomDigit} ?` : undefined,
      checkpointExplanation: step.column === 0 ? `Aux unités, ${originalTopDigit} ne suffit pas pour retirer ${step.bottomDigit}. Échange une dizaine contre dix unités, puis calcule la différence.` : undefined,
      hints: [`Compare ${originalTopDigit} et ${step.bottomDigit} au rang des ${place}.`, `Une unité du rang supérieur vaut dix ${place}; échange-la avant de soustraire.`],
    };
  }
  return {
    explanation: `Au rang des ${place}, soustrais ${step.bottomDigit} de ${step.topDigit}: ${step.topDigit} − ${step.bottomDigit} = ${step.intermediate}. Les deux chiffres sont déjà dans la même colonne, donc cette différence garde sa valeur de rang.`,
    question: step.column === 0 ? `Combien font ${step.topDigit} − ${step.bottomDigit} ?` : undefined,
    checkpointExplanation: step.column === 0 ? `Aux unités, soustrais ${step.bottomDigit} de ${step.topDigit}. Écris la différence au rang des unités, car les deux nombres sont dans la même colonne.` : undefined,
    hints: [`Lis les deux chiffres dans la colonne des ${place}.`, `Calcule ${step.topDigit} − ${step.bottomDigit}; garde la différence dans cette colonne.`],
  };
}

export function narrateArithmeticIntro(expression: string, operation: 'multiplication' | 'addition' | 'subtraction') {
  const actions = {
    multiplication: 'commencer par les unités et construire le produit colonne par colonne',
    addition: 'additionner les chiffres de même rang en commençant par les unités',
    subtraction: 'comparer les chiffres de même rang en commençant par les unités',
  };
  return `Nous travaillons sur ${expression}. Nous allons ${actions[operation]}, car chaque chiffre garde la valeur de sa colonne.`;
}

export function narrateArithmeticCompletion(expression: string, result: number, operation: 'multiplication' | 'addition' | 'subtraction') {
  const check = operation === 'multiplication'
    ? 'Le résultat rassemble les produits de chaque rang.'
    : operation === 'addition'
      ? 'Vérifie le résultat en séparant unités, dizaines et centaines.'
      : 'Vérifie la différence en ajoutant le nombre soustrait au résultat.';
  return `Le calcul ${expression} donne ${result}. ${check} Tu peux maintenant essayer ton exercice original.`;
}

export function multiplicationEventRef(kind: 'intro' | 'complete' | 'sum', index?: number, column?: number) {
  if (kind === 'intro' || kind === 'complete') return kind;
  if (column != null) return `multiplication:sum:column${column}`;
  return `multiplication:sum:event${index ?? 0}`;
}

/** Conceptual introduction for the existing column player; no result is revealed. */
export function adaptiveColumnIntro(operation: 'addition' | 'subtraction', left: number, right: number, approach: import('./adaptiveTeachingPolicy').TeachingApproach): string {
  if (approach === 'concrete') return operation === 'addition'
    ? `Imagine ${left} objets dans une boîte et ${right} dans une autre. Nous voulons savoir combien il y en a en tout. Réunissons les quantités en regroupant les unités par dix lorsque c’est nécessaire.`
    : `Imagine que tu as ${left} objets et que tu en retires ${right}. Nous cherchons combien il en reste. Si un paquet de dix est nécessaire, on peut l’échanger contre dix objets sans changer la quantité.`;
  if (approach === 'reasoning') return operation === 'addition'
    ? `Pour calculer ${left} + ${right}, décompose les nombres selon leurs valeurs de position. Réunir des quantités de même rang et les regrouper conserve leur valeur. Justifie chaque regroupement.`
    : `Pour calculer ${left} − ${right}, décompose les nombres selon leurs valeurs de position. Un échange entre deux rangs conserve la valeur du nombre. Vérifie ensuite la différence par l’addition inverse.`;
  if (approach === 'independent') return operation === 'addition'
    ? 'Calcule en réunissant les valeurs de même rang, puis vérifie la cohérence du total.'
    : 'Calcule la différence, puis vérifie-la en ajoutant la quantité retirée.';
  return operation === 'addition'
    ? `Nous cherchons le total de ${left} et ${right}. Aligne les chiffres de même rang. Si tu obtiens dix unités d’un rang, tu peux les échanger contre une unité du rang supérieur.`
    : `Nous cherchons ce qui reste après avoir retiré ${right} de ${left}. Aligne les chiffres de même rang. Si nécessaire, échange une unité du rang supérieur contre dix unités du rang actuel.`;
}
