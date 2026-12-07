import type { TeachingApproach } from './adaptiveTeachingPolicy';
import curriculumBundle from '@/data/curriculumBundle.json';
import type { DivisionStep, PrototypeEngine } from '@/utils/unifiedArithmeticEngine';

type DivisionEngine = Extract<PrototypeEngine, { operation: 'division' }>;
export type DivisionTeachingStage = 'intro' | 'consider' | 'bring-down' | 'checkpoint' | 'quotient' | 'product' | 'subtract' | 'complete';

export interface DivisionTeachingContext {
  countryCode?: string;
  curriculum?: string;
  curriculumVersion?: string;
  grade?: string;
  language: 'fr' | 'en';
  age?: number;
  adaptiveApproach?: TeachingApproach;
  subject?: string;
  domain?: string;
  subdomain?: string;
  objective?: string;
  successCriteria?: readonly string[];
  prerequisites?: readonly string[];
  proficiency?: 'emerging' | 'independent';
  previousAttempts?: readonly number[];
  difficulty?: 'method' | 'multiplication-facts';
  convention?: 'potence';
}

export function previewDivisionContext(grade: 'CM1' | 'CM2'): DivisionTeachingContext {
  const country = curriculumBundle.countries.find(country => country.id === 'fr');
  const level = country?.levels.find(level => level.id === grade.toLowerCase());
  return {
    countryCode: country?.id,
    curriculum: level?.cycle,
    curriculumVersion: 'MENE2504620A',
    grade: level?.label,
    language: 'fr',
    subject: level?.subjects.find(subject => subject.id === 'math')?.id,
    domain: 'Nombres et calculs',
    subdomain: 'Les quatre opérations',
    objective: 'Effectuer et interpréter une division euclidienne',
    successCriteria: ['Vérifier le quotient et obtenir un reste inférieur au diviseur'],
    prerequisites: ['Numération de position', 'Multiplication', 'Soustraction'],
    convention: 'potence',
  };
}

export function hasVerifiedDivisionContext(context: DivisionTeachingContext) {
  return context.countryCode === 'fr' && context.curriculum === 'Cycle 3' &&
    context.curriculumVersion === 'MENE2504620A' && (context.grade === 'CM1' || context.grade === 'CM2') &&
    context.subject === 'math' && context.convention === 'potence';
}

export function teachDivision(engine: DivisionEngine, stage: DivisionTeachingStage, step: DivisionStep | null, context: DivisionTeachingContext): string {
  const verified = hasVerifiedDivisionContext(context);
  const concrete = context.difficulty === 'method' || context.proficiency === 'emerging' || (context.adaptiveApproach ? context.adaptiveApproach === 'concrete' : verified && (context.grade === 'CM1' || (context.age != null && context.age <= 9)));
  const reasoning = !concrete && context.adaptiveApproach === 'reasoning';
  const divisor = engine.right;
  if (context.language === 'en') {
    if (stage === 'intro') {
      const opening = `Let’s work through ${engine.left} ÷ ${divisor}. Start with the largest place value and see what can be shared equally.`;
      return verified ? opening : `${opening} Curriculum details are unverified, so this is a general explanation.`;
    }
    if (stage === 'complete') return 'Check that divisor × quotient + remainder gives the dividend and that the remainder is smaller than the divisor. Try the method on your own exercise.';
    if (!step) return '';
    switch (stage) {
      case 'consider': return `We cannot share ${step.partialDividend} in ${divisor} equal groups at this place value. Regroup in the next smaller place.`;
      case 'bring-down': return `Bring down ${step.sourceDigit} in its column. There are now ${step.partialDividend} to share at this place value.`;
      case 'checkpoint': return `How many groups of ${divisor} can you make from ${step.partialDividend} without going over?`;
      case 'quotient': return `Write ${step.quotientDigit} in the quotient. That’s the number of complete groups at this place value.`;
      case 'product': return `We have used ${step.product}, the product of ${step.quotientDigit} and ${divisor}.`;
      case 'subtract': return `Subtract what we used. There are ${step.remainder} left at this place value.`;
    }
  }
  if (stage === 'intro') {
    const opening = concrete
      ? `Imagine que tu partages ${engine.left} jetons entre ${divisor} élèves. Commence par les plus gros paquets : tu peux échanger ceux que tu ne peux pas partager.`
      : reasoning ? `Dans la division euclidienne ${engine.left} ÷ ${divisor}, cherche un quotient entier et un reste inférieur au diviseur. À chaque étape, détermine combien de fois le diviseur tient dans la quantité étudiée.`
      : `Dans ${engine.left} ÷ ${divisor}, on commence à gauche, avec les plus grandes valeurs. Ce qui reste à un rang peut servir au rang suivant.`;
    return verified ? opening : `${opening} Le contexte du programme est incomplet ou non vérifié. Cet exemple présente la méthode de façon générale.`;
  }
  if (stage === 'complete') {
    return concrete
      ? 'Recompose le total à partir des parts et de ce qu’il reste. Si le reste suffit pour donner encore un jeton à chacun, le partage n’est pas terminé. À toi de refaire ton exercice.'
      : 'Vérifie que diviseur × quotient + reste redonne le dividende, puis que le reste est inférieur au diviseur. Essaie maintenant cette méthode sur ton exercice.';
  }
  if (!step) return '';
  const column = String(engine.left).length - step.index - 1;
  const unit = ['unités', 'dizaines', 'centaines', 'milliers'][column] ?? 'unités de ce rang';
  const nextUnit = ['unités', 'dizaines', 'centaines'][column - 1] ?? 'unités du rang suivant';
  switch (stage) {
    case 'consider':
      return `Peut-on donner au moins une unité de ce rang à chacun ? Avec ${step.partialDividend} ${unit} pour ${divisor} parts, ce n’est pas possible. On les échange en ${nextUnit} pour poursuivre le partage.`;
    case 'bring-down': {
      const previous = engine.steps[step.index - 1];
      if (previous?.omittedLeadingZero) {
        return `Regarde le chiffre ${step.sourceDigit} dans la colonne des ${unit}. Avec ce qu’on a échangé au rang précédent, on a maintenant ${step.partialDividend} ${unit} à partager.`;
      }
      return previous?.remainder
        ? `Il restait ${previous.remainder} au rang précédent. On échange ce reste en ${unit}, puis on descend le ${step.sourceDigit} dans sa colonne. On a maintenant ${step.partialDividend} ${unit}.`
        : `Le partage précédent était exact. Descends simplement le ${step.sourceDigit} dans sa colonne : c’est ce qu’on partage maintenant.`;
    }
    case 'checkpoint':
      return concrete
        ? `Imagine ${step.partialDividend} jetons et ${divisor} élèves. Combien peux-tu en donner à chacun pour que tout le monde en reçoive autant ?`
        : `Avec ${step.partialDividend} à partager, quel chiffre peux-tu écrire au quotient ? Cherche le plus grand multiple de ${divisor} qui tient dans cette quantité.`;
    case 'quotient':
      return step.quotientDigit === 0
        ? 'On écrit zéro à ce rang du quotient : aucun groupe complet. Ce zéro garde les autres chiffres à leur place.'
        : `J’écris ${step.quotientDigit} au quotient. C’est la quantité donnée à chaque part à ce rang.`;
    case 'product':
      return `Pour savoir combien on a distribué en tout, on multiplie le nombre de parts par ce que chacune reçoit. Ici, cela donne ${step.product} ${unit}.`;
    case 'subtract':
      return step.remainder === 0
        ? 'On retire ce qu’on vient de partager. Tout a été utilisé à ce rang, il ne reste rien à échanger.'
        : `On retire ce qu’on vient de partager. Il reste ${step.remainder} ${unit} : trop peu pour ajouter une unité de ce rang à chaque part.`;
  }
}

export function divisionFeedback(step: DivisionStep, divisor: number, guess: number | null, consecutiveErrors: number) {
  if (guess === null) return 'Écris un chiffre de 0 à 9 pour indiquer ce que reçoit chaque part.';
  if (consecutiveErrors > 1) return 'Reprenons avec des groupes : pose le même nombre de jetons dans chaque groupe. Compare le total utilisé à la quantité disponible.';
  return guess * divisor > step.partialDividend
    ? `Avec ${guess} par part, le total dépasse ${step.partialDividend}. Essaie une quantité plus petite.`
    : `Avec ${guess} par part, il reste assez pour donner encore un jeton à chacun. Essaie une quantité plus grande.`;
}

export function divisionHints(step: DivisionStep, divisor: number) {
  return [
    `Imagine ${divisor} groupes égaux. À chaque essai, compare le nombre de jetons distribués à ${step.partialDividend}.`,
    `Compte de ${divisor} en ${divisor}. Arrête-toi avant de dépasser ${step.partialDividend} et compte combien de groupes tu as formés.`,
  ];
}

export function divisionSupport(step: DivisionStep, divisor: number) {
  return `On distribue un jeton à chacun à chaque tour. Après ${step.quotientDigit} tour(s), ${step.product} jetons ont été distribués. Il en reste ${step.remainder}, trop peu pour un tour de ${divisor}. Quel chiffre indique le nombre de tours ?`;
}
