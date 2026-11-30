import { describe, expect, it } from 'vitest';
import { createAssessment, generatePreparationPlan, preserveTaskStatus, rescheduleMissedTasks, type CalendarResource } from './adaptiveLearningCalendar';

const resources: CalendarResource[] = [
  { id: 'fractions', title: 'Fractions', href: '/learning/maths/fractions', masteryRatio: 0.4, published: true },
  { id: 'angles', title: 'Angles', href: '/learning/maths/angles', masteryRatio: 0.9, published: true },
  { id: 'draft', title: 'Draft', href: '/learning/maths/draft', published: false },
];

describe('adaptive learning calendar', () => {
  it('creates a deterministic French preparation plan from published resources', () => {
    const assessment = createAssessment({ title: 'Contrôle de maths', subject: 'maths', assessmentDate: '2026-12-04', topicIds: [], availableMinutesPerDay: 30 }, new Date('2026-12-01T10:00:00Z'));
    const plan = generatePreparationPlan(assessment, resources, 'fr', new Date('2026-12-01T10:00:00Z'));
    expect(plan.length).toBeGreaterThan(0);
    expect(plan[0].title).toContain('prérequis');
    expect(plan.every(task => task.href !== '/learning/maths/draft')).toBe(true);
    expect(plan.every(task => task.minutes <= 30)).toBe(true);
  });

  it('preserves completed work when the assessment date changes', () => {
    const assessment = createAssessment({ title: 'Exam', subject: 'maths', assessmentDate: '2026-12-04', topicIds: [], availableMinutesPerDay: 30 }, new Date('2026-12-01T10:00:00Z'));
    const original = generatePreparationPlan(assessment, resources, 'en', new Date('2026-12-01T10:00:00Z'));
    original[0].status = 'completed';
    const changed = generatePreparationPlan({ ...assessment, assessmentDate: '2026-12-06' }, resources, 'en', new Date('2026-12-01T10:00:00Z'));
    expect(preserveTaskStatus(original, changed).find(task => task.id === original[0].id)?.status).toBe('completed');
  });

  it('marks only overdue planned work as missed', () => {
    const tasks = [{ id: 'a', assessmentId: 'x', date: '2026-12-01', kind: 'lesson' as const, title: 'A', reason: 'r', minutes: 15, status: 'planned' as const }, { id: 'b', assessmentId: 'x', date: '2026-12-01', kind: 'lesson' as const, title: 'B', reason: 'r', minutes: 15, status: 'completed' as const }];
    expect(rescheduleMissedTasks(tasks, new Date('2026-12-02T08:00:00Z')).map(task => task.status)).toEqual(['missed', 'completed']);
  });
});
