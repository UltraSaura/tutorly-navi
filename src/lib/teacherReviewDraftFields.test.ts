import { describe, expect, it } from 'vitest';
import { editableDraftFields } from './teacherReviewDraftFields';

describe('teacher review text fields', () => {
  it('returns paths for editable lesson text and text arrays', () => {
    const fields = editableDraftFields({
      id: 'level-1', title: 'Fractions',
      lesson: { success_criteria: ['Identify a fraction'], sequence: [
        { id: 'b1', type: 'concept', content: 'A fraction', hints: ['Look at the parts'] },
      ] },
    }, 2);
    expect(fields).toEqual([
      { path: ['levels', '2', 'title'], value: 'Fractions' },
      { path: ['levels', '2', 'lesson', 'success_criteria', '0'], value: 'Identify a fraction' },
      { path: ['levels', '2', 'lesson', 'sequence', '0', 'content'], value: 'A fraction' },
      { path: ['levels', '2', 'lesson', 'sequence', '0', 'hints', '0'], value: 'Look at the parts' },
    ]);
  });

  it('preserves identifiers, activities, visuals and scoring data', () => {
    const fields = editableDraftFields({ id: 'x', lesson: {
      sequence: [{ id: 'b', type: 'interactive_activity', activity: { title: 'Protected' },
        visual: { data: { text: 'Protected' } } }],
      mastery: { skills: ['Protected'], threshold: 0.8 }, objective_ids: ['x'],
    } }, 0);
    expect(fields).toEqual([]);
  });

  it('ignores missing levels and non-text values', () => {
    expect(editableDraftFields(undefined, 0)).toEqual([]);
    expect(editableDraftFields({ lesson: { lesson_goal: null, difficulty: 2 } }, 0)).toEqual([]);
  });
});
