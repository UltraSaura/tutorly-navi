import { describe, expect, it } from 'vitest';
import { reviewCounts, studentStatus, type Attempt, type LearnerAssignment } from './homework';

const deadline = '2026-12-10T12:00:00Z';
const now = Date.parse(deadline);
const start = '2026-12-07T12:00:00Z';
const assignment = { starts_at: start, due_at: deadline } as LearnerAssignment;
const pending = { submitted_at: '2026-12-10T13:00:00Z', returned_at: null } as Attempt;
const returned = { submitted_at: '2026-12-09T12:00:00Z', returned_at: deadline } as Attempt;

describe('homework status', () => {
  it('distinguishes scheduled, assigned, due soon, overdue, submitted and returned work', () => {
    expect(studentStatus(assignment, Date.parse(start) - 1)).toBe('Scheduled');
    expect(studentStatus(assignment, Date.parse(start))).toBe('Assigned');
    expect(studentStatus(assignment, now)).toBe('Due soon');
    expect(studentStatus(assignment, now + 1)).toBe('Overdue');
    expect(studentStatus({ ...assignment, submitted_at: pending.submitted_at }, now + 1)).toBe('Submitted');
    expect(studentStatus({ ...assignment, ...returned }, now + 1)).toBe('Returned');
  });
  it('counts students once using their latest attempt and marks overdue missing work', () => {
    const review = { questions: [], students: [
      { student_id: 'a', name: 'A', attempts: [pending, returned] },
      { student_id: 'b', name: 'B', attempts: [returned] },
      { student_id: 'c', name: 'C', attempts: [] },
    ] };
    expect(reviewCounts(review, deadline, now + 1)).toEqual({
      'Not submitted': 1, Submitted: 2, 'Awaiting teacher review': 1, Returned: 1, Late: 2,
    });
  });
});
