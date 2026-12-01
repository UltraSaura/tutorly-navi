import type { GroupedRetryPractice } from '@/types/chat';
import type { TeachingSections } from './useTwoCardTeaching';
import { detectOperationType } from '@/utils/operationTypeDetector';
import { extractExpressionFromText } from '@/utils/mathStepper/parser';

const operationCheck = (expression: string, operation: string, language: 'fr' | 'en') => {
  const french = language === 'fr';
  const values = operation === 'addition'
    ? { question: french ? `Dans ${expression}, quelle action décrit la méthode ?` : `In ${expression}, which action describes the method?`, choices: french ? ['Regrouper les unités', 'Partager en parts égales', 'Comparer des angles'] : ['Regroup the units', 'Share into equal parts', 'Compare angles'], correctChoice: french ? 'Regrouper les unités' : 'Regroup the units', explanation: french ? 'Cette addition se construit en alignant les rangs et en regroupant si nécessaire.' : 'This addition is built by aligning place values and regrouping when needed.' }
    : operation === 'subtraction'
      ? { question: french ? `Dans ${expression}, quelle action décrit la méthode ?` : `In ${expression}, which action describes the method?`, choices: french ? ['Échanger un rang si nécessaire', 'Partager en parts égales', 'Comparer des angles'] : ['Exchange a place value when needed', 'Share into equal parts', 'Compare angles'], correctChoice: french ? 'Échanger un rang si nécessaire' : 'Exchange a place value when needed', explanation: french ? 'La soustraction se construit colonne par colonne, avec un échange si le rang du haut est trop petit.' : 'The subtraction is built column by column, exchanging a place value when the top digit is too small.' }
      : operation === 'multiplication'
        ? { question: french ? `Dans ${expression}, quelle représentation convient ?` : `In ${expression}, which representation fits?`, choices: french ? ['Des groupes égaux', 'Un échange de rangs', 'Une comparaison d’angles'] : ['Equal groups', 'A place-value exchange', 'An angle comparison'], correctChoice: french ? 'Des groupes égaux' : 'Equal groups', explanation: french ? 'La multiplication peut se représenter avec des groupes égaux et des produits partiels.' : 'Multiplication can be represented with equal groups and partial products.' }
        : { question: french ? `Dans ${expression}, que faut-il vérifier ?` : `In ${expression}, what should you check?`, choices: french ? ['Les groupes et le reste', 'Les angles', 'La conjugaison'] : ['The groups and remainder', 'The angles', 'The verb tense'], correctChoice: french ? 'Les groupes et le reste' : 'The groups and remainder', explanation: french ? 'La division se vérifie avec des groupes égaux et le reste éventuel.' : 'Division is checked with equal groups and any remainder.' };
  return values;
};

const operationTeachingText = (operation: string, language: 'fr' | 'en') => {
  const french = language === 'fr';
  if (operation === 'addition') return french
    ? ['Aligne les rangs de cet exemple.', 'Regroupe les unités lorsque cela est nécessaire.', 'Vérifie chaque rang et le résultat de cet exemple.']
    : ['Align the place values in this example.', 'Regroup the units when needed.', 'Check each place value and this example’s result.'];
  if (operation === 'subtraction') return french
    ? ['Aligne les rangs de cet exemple.', 'Échange un rang lorsque le chiffre du haut est trop petit.', 'Vérifie chaque soustraction de cet exemple.']
    : ['Align the place values in this example.', 'Exchange a place value when the top digit is too small.', 'Check each subtraction in this example.'];
  if (operation === 'multiplication') return french
    ? ['Repère les facteurs de cet exemple.', 'Construis des groupes égaux ou des produits partiels.', 'Vérifie les produits partiels et le résultat de cet exemple.']
    : ['Identify the factors in this example.', 'Build equal groups or partial products.', 'Check the partial products and this example’s result.'];
  return french
    ? ['Repère le dividende et le diviseur de cet exemple.', 'Construis des groupes égaux et avance colonne par colonne.', 'Vérifie le quotient et le reste éventuel de cet exemple.']
    : ['Identify the dividend and divisor in this example.', 'Build equal groups and work column by column.', 'Check the quotient and any remainder in this example.'];
};

/**
 * Adapts the already-selected, validated TwoCards example into the same
 * interactive surface used by grouped homework. It never uses the original
 * exercise as worked content.
 */
export function teachingSectionsToInteractivePractice(sections: TeachingSections, language: 'fr' | 'en'): GroupedRetryPractice | null {
  const candidates = [
    sections.example,
    sections.practice,
    ...(sections.steps || []).map(step => step.body),
  ].filter((value): value is string => typeof value === 'string' && value.trim().length > 0);
  const example = candidates.find(value => detectOperationType(value).type !== 'unknown');
  if (!example) return null;

  const expression = extractExpressionFromText(example);
  if (!expression) return null;
  const operation = detectOperationType(expression).type;
  const titles = language === 'fr' ? ['Repérer', 'Appliquer', 'Vérifier'] : ['Identify', 'Apply', 'Check'];
  const explanations = operationTeachingText(operation, language);
  const normalizedSteps = explanations.map((explanation, index) => ({
    title: titles[index],
    equation: expression,
    explanation,
    highlight: [expression],
  }));

  return {
    concept: language === 'fr' ? 'Utilise cette méthode sur cet exemple différent.' : 'Use this method on this different example.',
    teachingStrategy: language === 'fr' ? 'Exemple guidé' : 'Guided example',
    similarProblem: expression,
    animationSteps: normalizedSteps,
    understandingCheck: operationCheck(expression, operation, language),
    method: explanations.join(' '),
    retryPrompt: language === 'fr' ? 'Retourne à ton exercice original et essaie-le seul.' : 'Return to your original exercise and try it independently.',
    commonMistake: language === 'fr' ? 'Ne mélange pas les rangs et les étapes de cet exemple.' : 'Keep the place values and steps of this example separate.',
  };
}
