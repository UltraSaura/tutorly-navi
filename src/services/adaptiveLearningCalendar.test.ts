import { describe, expect, it } from 'vitest';
import { createAssessment, generatePreparationPlan, preserveTaskStatus, rebalanceDailyWorkload, rescheduleMissedTasks, type CalendarResource } from './adaptiveLearningCalendar';

const resources: CalendarResource[] = [
  { id: 'fractions', title: 'Fractions', lessonHref: '/learning/maths/fractions', practiceHref: '/practice/maths', masteryRatio: 0.4, difficultyCount: 2, published: true },
  { id: 'angles', title: 'Angles', lessonHref: '/learning/maths/angles', practiceHref: '/practice/maths', masteryRatio: 0.9, published: true },
  { id: 'draft', title: 'Draft', lessonHref: '/learning/maths/draft', published: false },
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
    const result = rescheduleMissedTasks(tasks, new Date('2026-12-02T08:00:00Z'));
    expect(result.slice(0, 2).map(task => task.status)).toEqual(['missed', 'completed']);
    expect(result.some(task => task.id.includes('rescheduled') && task.status === 'planned')).toBe(true);
  });

  it('keeps the combined workload under one daily limit across assessments', () => {
    const tasks = [
      { id: 'a', assessmentId: 'a', date: '2026-12-02', kind: 'lesson' as const, title: 'A', reason: 'r', minutes: 40, status: 'planned' as const },
      { id: 'b', assessmentId: 'b', date: '2026-12-02', kind: 'lesson' as const, title: 'B', reason: 'r', minutes: 30, status: 'planned' as const },
    ];
    const result = rebalanceDailyWorkload(tasks, 60);
    expect(result.filter(task => task.date === '2026-12-02').reduce((sum, task) => sum + task.minutes, 0)).toBeLessThanOrEqual(60);
  });
});
