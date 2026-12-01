import type { GroupedRetryPractice } from '@/types/chat';
import type { TeachingSections } from './useTwoCardTeaching';
import { detectOperationType } from '@/utils/operationTypeDetector';
import { extractExpressionFromText } from '@/utils/mathStepper/parser';

const operationCheck = (operation: string, language: 'fr' | 'en') => {
  const french = language === 'fr';
  const values = operation === 'addition'
    ? { question: french ? 'Combien font 7 + 5 ?' : 'What is 7 + 5?', choices: ['11', '12', '13'], correctChoice: '12', explanation: french ? '7 et 5 font 12.' : '7 and 5 make 12.' }
    : operation === 'subtraction'
      ? { question: french ? 'Combien font 14 − 6 ?' : 'What is 14 − 6?', choices: ['6', '8', '10'], correctChoice: '8', explanation: french ? '14 moins 6 font 8.' : '14 minus 6 is 8.' }
      : operation === 'multiplication'
        ? { question: french ? 'Combien font 3 × 4 ?' : 'What is 3 × 4?', choices: ['7', '12', '16'], correctChoice: '12', explanation: french ? '3 groupes de 4 font 12.' : '3 groups of 4 make 12.' }
        : { question: french ? 'Combien font 24 ÷ 6 ?' : 'What is 24 ÷ 6?', choices: ['3', '4', '6'], correctChoice: '4', explanation: french ? '24 partagé en 6 groupes donne 4.' : '24 shared into 6 equal groups gives 4.' };
  return values;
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

  const expression = extractExpressionFromText(example) || example;
  const operation = detectOperationType(example).type;
  const steps = (sections.steps || []).slice(0, 4).map((step, index) => ({
    title: step.title,
    equation: extractExpressionFromText(step.body) || expression,
    explanation: step.body,
    highlight: [extractExpressionFromText(step.body) || expression],
    index,
  }));
  const normalizedSteps = steps.length >= 2 ? steps : [
    {
      title: language === 'fr' ? 'Repérer' : 'Identify',
      equation: expression,
      explanation: language === 'fr' ? 'Repère les nombres et l’opération de cet exemple différent.' : 'Identify the numbers and the operation in this different example.',
      highlight: [expression],
      index: 0,
    },
    {
      title: language === 'fr' ? 'Appliquer' : 'Apply',
      equation: expression,
      explanation: sections.method || (language === 'fr' ? 'Applique la méthode sur cet exemple différent.' : 'Apply the method to this different example.'),
      highlight: [expression],
      index: 1,
    },
    {
      title: language === 'fr' ? 'Vérifier' : 'Check',
      equation: expression,
      explanation: sections.check || (language === 'fr' ? 'Vérifie ton raisonnement.' : 'Check your reasoning.'),
      highlight: [expression],
      index: 2,
    },
  ];

  return {
    concept: sections.concept || (language === 'fr' ? 'Utilise cette méthode sur un exemple différent.' : 'Use this method on a different example.'),
    teachingStrategy: language === 'fr' ? 'Exemple guidé' : 'Guided example',
    similarProblem: example,
    animationSteps: normalizedSteps.map(({ index: _index, ...step }) => step),
    understandingCheck: operationCheck(operation, language),
    method: sections.method || (language === 'fr' ? 'Reprends la méthode étape par étape.' : 'Reuse the method step by step.'),
    retryPrompt: language === 'fr' ? 'Retourne à ton exercice original et essaie-le seul.' : 'Return to your original exercise and try it independently.',
    commonMistake: sections.pitfall,
    parentHelpHint: sections.parentHelpHint,
  };
}
