import { describe, expect, it } from 'vitest';
import { ARITHMETIC_FLASHCARDS, getArithmeticFlashcardsForLevel, isCorrectFlashcardAnswer } from './flashcardPractice';

describe('arithmetic flashcard practice', () => {
  it('uses a deterministic deck with unique cards', () => {
    expect(ARITHMETIC_FLASHCARDS).toHaveLength(10);
    expect(new Set(ARITHMETIC_FLASHCARDS.map((card) => card.id)).size).toBe(10);
    expect(ARITHMETIC_FLASHCARDS.every((card) => card.answer >= 0 && card.answer <= 10)).toBe(true);
  });

  it('accepts only an exact integer answer', () => {
    const card = ARITHMETIC_FLASHCARDS[1];
    expect(isCorrectFlashcardAnswer(card, ' 8 ')).toBe(true);
    expect(isCorrectFlashcardAnswer(card, '7')).toBe(false);
    expect(isCorrectFlashcardAnswer(card, '')).toBe(false);
    expect(isCorrectFlashcardAnswer(card, '8.0')).toBe(false);
  });

  it('selects a level-specific deck instead of reusing one universal deck', () => {
    const cp = getArithmeticFlashcardsForLevel('CP');
    const cm2 = getArithmeticFlashcardsForLevel('CM2');
    expect(cp.length).toBeGreaterThan(0);
    expect(cm2.length).toBeGreaterThan(cp.length);
    expect(new Set(cp.map((card) => card.id)).size).toBe(cp.length);
    expect(cm2.some((card) => card.id.includes('cm2'))).toBe(true);
  });
});
