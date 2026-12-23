import { familyRpc } from '@/features/family/familyApi';
import type { MultiQ, SingleQ } from '@/types/quiz-bank';

export type HomeworkQuestion = SingleQ | MultiQ;
export type HomeworkDraft = {
  id: string;
  bank_id: string;
  title: string;
  instructions: string;
  starts_at: string;
  due_at: string;
  points: number | null;
  retry_allowed: boolean;
  written_response: boolean;
  selected_students: string[] | null;
};
export type TeacherAssignment = HomeworkDraft & { class_subject_id?: string | null; status: 'draft' | 'published' | 'archived' };
export type Attempt = {
  id: string;
  attempt_no: number;
  answers: Record<string, string | string[]>;
  written_answer: string | null;
  closed_correct: number;
  closed_total: number;
  submitted_at: string;
  returned_at: string | null;
  teacher_points: number | null;
  feedback: string | null;
};
export type Review = {
  questions: HomeworkQuestion[] | null;
  students: { student_id: string; name: string; attempts: Attempt[] }[];
};
export type LearnerAssignment = Pick<HomeworkDraft, 'id' | 'title' | 'instructions' | 'starts_at' | 'due_at' | 'points' | 'written_response'> &
  Pick<Attempt, 'attempt_no' | 'returned_at' | 'feedback' | 'teacher_points'> &
  { class_name: string; submitted_at: string | null; can_open: boolean; closed_correct: number | null; closed_total: number | null;
    returned_work?: (Pick<Attempt, 'answers' | 'written_answer'> & { questions: HomeworkQuestion[] }) | null };
export type OpenHomework = { questions: HomeworkQuestion[]; attempt_no: number };

export function teacherHomework<T>(classKey: string, action: string, input: object = {}) {
  return familyRpc<T>('teacher_homework', { class_key: classKey, action, input });
}
export function learnerHomework<T>(action: string, input: object = {}) {
  return familyRpc<T>('learner_homework', { action, input });
}
export function workStatus(attempt?: Pick<Attempt, 'returned_at'>) {
  return !attempt ? 'Not submitted' : attempt.returned_at ? 'Returned' : 'Awaiting teacher review';
}
export function studentStatus(work: LearnerAssignment, now: number) {
  if (work.returned_at) return 'Returned';
  if (work.submitted_at) return 'Submitted';
  if (Date.parse(work.starts_at) > now) return 'Scheduled';
  const remaining = Date.parse(work.due_at) - now;
  if (remaining < 0) return 'Overdue';
  return remaining <= 48 * 60 * 60 * 1000 ? 'Due soon' : 'Assigned';
}
export function isLate(attempt: Attempt | undefined, due: number, now: number) {
  return (attempt ? Date.parse(attempt.submitted_at) : now) > due;
}
export function reviewCounts(review: Review, dueAt: string, now: number) {
  const due = Date.parse(dueAt);
  const latest = review.students.map(({ attempts }) => attempts[0]);
  return {
    'Not submitted': latest.filter((attempt) => !attempt).length,
    'Submitted': latest.filter(Boolean).length,
    'Awaiting teacher review': latest.filter((attempt) => attempt && !attempt.returned_at).length,
    'Returned': latest.filter((attempt) => attempt?.returned_at).length,
    'Late': latest.filter((attempt) => isLate(attempt, due, now)).length,
  };
}
