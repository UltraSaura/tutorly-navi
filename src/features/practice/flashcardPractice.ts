import { arithmeticDifficulty } from './exerciseCurriculum';
import { normalizeSchoolLevel } from '@/domain/schoolLevels';

export type ArithmeticFlashcard = {
  id: string;
  prompt: string;
  answer: number;
  hint: string;
  explanation: string;
  retryFeedback: string;
};

/** A deterministic, untimed deck for small addition and subtraction practice. */
export const ARITHMETIC_FLASHCARDS: ArithmeticFlashcard[] = [
  { id: 'subtract-3-1', prompt: '3 − 1 = ?', answer: 2, hint: 'Count back one from 3.', explanation: 'One less than 3 is 2.', retryFeedback: 'Subtracting 1 means one fewer than 3. Try again.' },
  { id: 'make-ten-2', prompt: '2 + ___ = 10', answer: 8, hint: 'How many more does 2 need to reach 10?', explanation: '2 and 8 make 10.', retryFeedback: 'Think about the distance from 2 to 10.' },
  { id: 'subtract-5-2', prompt: '5 − 2 = ?', answer: 3, hint: 'Count back two steps from 5.', explanation: 'Counting back two from 5 lands on 3.', retryFeedback: 'Take away two, one step at a time.' },
  { id: 'make-ten-1', prompt: '1 + ___ = 10', answer: 9, hint: 'How many more does 1 need to reach 10?', explanation: '1 and 9 make 10.', retryFeedback: 'Think about the distance from 1 to 10.' },
  { id: 'make-ten-4', prompt: '4 + ___ = 10', answer: 6, hint: 'How many more does 4 need to reach 10?', explanation: '4 and 6 make 10.', retryFeedback: 'Think about the distance from 4 to 10.' },
  { id: 'subtract-3-2', prompt: '3 − 2 = ?', answer: 1, hint: 'Count back two steps from 3.', explanation: 'Counting back two from 3 lands on 1.', retryFeedback: 'Take away two, one step at a time.' },
  { id: 'make-ten-7', prompt: '7 + ___ = 10', answer: 3, hint: 'How many more does 7 need to reach 10?', explanation: '7 and 3 make 10.', retryFeedback: 'Think about the distance from 7 to 10.' },
  { id: 'subtract-5-4', prompt: '5 − 4 = ?', answer: 1, hint: 'Count back four steps from 5.', explanation: 'Counting back four from 5 lands on 1.', retryFeedback: 'Take away four, one step at a time.' },
  { id: 'add-1-4', prompt: '1 + 4 = ?', answer: 5, hint: 'Start at 1 and count on four.', explanation: 'Four more than 1 is 5.', retryFeedback: 'Start at 1, then count on four more.' },
  { id: 'add-2-2', prompt: '2 + 2 = ?', answer: 4, hint: 'Start at 2 and count on two.', explanation: 'Two more than 2 is 4.', retryFeedback: 'Start at 2, then count on two more.' },
];

const makeCard = (id: string, prompt: string, answer: number, hint: string, explanation: string, retryFeedback: string): ArithmeticFlashcard => ({ id, prompt, answer, hint, explanation, retryFeedback });

/**
 * Curriculum-scoped deck selection. The legacy constant above remains for
 * existing unit fixtures, but learner-facing routes must select a level deck.
 */
export function getArithmeticFlashcardsForLevel(level: string | null | undefined, language: 'fr' | 'en' = 'en'): ArithmeticFlashcard[] {
  const code = level ? normalizeSchoolLevel(level) : null;
  const difficulty = arithmeticDifficulty(code);
  if (!code || !difficulty.operations.length) return [];
  const french = language === 'fr';
  const cards: ArithmeticFlashcard[] = [
    makeCard(`${code}-add-1`, '7 + 5 = ?', 12, french ? 'Compte 5 à partir de 7.' : 'Count on 5 from 7.', french ? '7 et 5 font 12.' : '7 and 5 make 12.', french ? 'Ajoute 5, un pas à la fois.' : 'Add 5, one step at a time.'),
    makeCard(`${code}-sub-1`, '14 − 6 = ?', 8, french ? 'Retire 6 à partir de 14.' : 'Take 6 away from 14.', french ? '14 moins 6 font 8.' : '14 minus 6 is 8.', french ? 'Retire 6, un pas à la fois.' : 'Take away 6, one step at a time.'),
  ];
  if (difficulty.operations.includes('multiplication')) cards.push(makeCard(`${code}-mul-1`, '4 × 3 = ?', 12, french ? 'Pense à 4 groupes de 3.' : 'Think of 4 groups of 3.', french ? '4 groupes de 3 font 12.' : '4 groups of 3 make 12.', french ? 'Utilise la table de 3.' : 'Use the 3 times table.'));
  if (difficulty.operations.includes('division')) cards.push(makeCard(`${code}-div-1`, '24 ÷ 6 = ?', 4, french ? 'Combien de groupes de 6 font 24 ?' : 'How many groups of 6 make 24?', french ? '24 partagé en groupes de 6 donne 4.' : '24 shared into groups of 6 gives 4.', french ? 'Cherche le fait inverse.' : 'Use the inverse multiplication fact.'));
  return cards.concat(cards.map((card, index) => ({ ...card, id: `${card.id}-transfer-${index}`, prompt: card.prompt.replace('?', '— ?') }))).slice(0, Math.max(2, Math.min(8, difficulty.maxDigits + 2)));
}

export function isCorrectFlashcardAnswer(card: ArithmeticFlashcard, response: string): boolean {
  const normalized = response.trim();
  if (!normalized || !/^[+-]?\d+$/.test(normalized)) return false;
  return Number(normalized) === card.answer;
}
