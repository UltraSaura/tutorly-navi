import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { useInterfaceTranslation } from '@/i18n/useInterfaceTranslation';
import { Button } from '@/components/ui/button';
import { isLate, reviewCounts, teacherHomework, workStatus, type Review, type TeacherAssignment } from './homework';

export function HomeworkReview({ classId, assignment }: { classId: string; assignment: TeacherAssignment }) {
  const ui = useInterfaceTranslation();
  const { user } = useAuth();
  const [status, setStatus] = useState('');
  const [student, setStudent] = useState('');
  const [editing, setEditing] = useState<{ attemptId: string; feedback: string; points: string } | null>(null);
  const [saved, setSaved] = useState('');
  const review = useQuery({
    queryKey: ['teacher-homework-review', user?.id, classId, assignment.id],
    queryFn: () => teacherHomework<Review>(classId, 'review', { id: assignment.id }),
  });
  const selected = review.data?.students.find((row) => row.student_id === student);
  const latest = selected?.attempts[0];
  const reviewChanged = Boolean(editing && editing.attemptId !== latest?.id);
  const feedback = editing?.feedback ?? latest?.feedback ?? '';
  const points = editing?.points ?? latest?.teacher_points?.toString() ?? '';
  const dirty = Boolean(editing);
  const save = useMutation({
    retry: false,
    mutationFn: (action: 'return' | 'review_save') => teacherHomework(classId, action, {
      id: assignment.id, attempt_id: editing?.attemptId ?? latest?.id, feedback, teacher_points: points ? Number(points) : null,
    }),
    onSuccess: async (_, action) => {
      await review.refetch();
      setEditing(null);
      setSaved(action === 'return' ? 'Homework returned.' : 'Review saved.');
    },
  });
  useEffect(() => {
    if (!dirty) return;
    function protect(event: BeforeUnloadEvent) { event.preventDefault(); event.returnValue = ''; }
    window.addEventListener('beforeunload', protect);
    return () => window.removeEventListener('beforeunload', protect);
  }, [dirty]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reviewChanged || save.isPending) return;
    const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    save.mutate(button?.value === 'return' ? 'return' : 'review_save');
  }

  if (review.isLoading) return <p role="status">{ui('Loading...')}</p>;
  if (!review.data || review.isError) return <div role="alert"><p>{ui('Homework could not be loaded.')}</p>
    <Button onClick={() => void review.refetch()}>{ui('Retry')}</Button></div>;
  const now = Date.now();
  const due = Date.parse(assignment.due_at);
  const counts = reviewCounts(review.data, assignment.due_at, now);
  const shown = review.data.students.filter(({ attempts }) => {
    if (!status) return true;
    if (status === 'Submitted') return Boolean(attempts[0]);
    if (status === 'Late') return isLate(attempts[0], due, now);
    return workStatus(attempts[0]) === status;
  });

  return (
    <section className="space-y-4">
      <dl className="flex flex-wrap gap-4">
        {Object.entries(counts).map(([label, count]) => <div key={label}><dt>{ui(label)}</dt><dd className="font-semibold">{count}</dd></div>)}
      </dl>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>{ui('Submission status')}<select aria-label={ui('Submission status')} className="block w-full rounded border p-2" value={status}
          onChange={(event) => setStatus(event.target.value)}>
          <option value="">{ui('All statuses')}</option>
          {['Not submitted', 'Submitted', 'Awaiting teacher review', 'Returned', 'Late'].map((value) => <option key={value} value={value}>{ui(value)}</option>)}
        </select></label>
        <label>{ui('Student')}<select aria-label={ui('Student')} className="block w-full rounded border p-2" value={student} disabled={save.isPending}
          onChange={(event) => {
            if (dirty && !window.confirm(ui('Switch students? Unsaved changes will be lost.'))) return;
            setStudent(event.target.value); setEditing(null); setSaved(''); save.reset();
          }}>
          <option value="">{ui('Select a student')}</option>
          {shown.map((row) => <option key={row.student_id} value={row.student_id}>{row.name}</option>)}
          {selected && !shown.includes(selected) && <option value={student}>{selected.name}</option>}
        </select></label>
      </div>
      {selected && !latest && <p>{ui('Not submitted')}</p>}
      {selected?.attempts.map((attempt) => (
        <details key={attempt.id} open={attempt.id === latest?.id} className="rounded border p-3">
          <summary>{ui('Attempt {{number}}', { number: attempt.attempt_no })} · {new Date(attempt.submitted_at).toLocaleString()}</summary>
          <p>{ui('Closed questions')}: {attempt.closed_correct}/{attempt.closed_total}</p>
          <ul className="space-y-2">
            {review.data.questions?.map((question) => {
              const answer = attempt.answers[question.id];
              const ids = Array.isArray(answer) ? answer : [answer];
              return <li key={question.id}><p>{question.prompt}</p>
                <p className="font-medium">{question.choices.filter((choice) => ids.includes(choice.id)).map((choice) => choice.label).join(', ')}</p></li>;
            })}
          </ul>
          {attempt.written_answer && <p className="mt-2 whitespace-pre-wrap">{attempt.written_answer}</p>}
          {attempt.returned_at && <div className="mt-2">
            <p>{ui('Returned')} · {new Date(attempt.returned_at).toLocaleString()}</p>
            {attempt.teacher_points != null && <p>{ui('Points')}: {attempt.teacher_points}/{assignment.points}</p>}
            {attempt.feedback && <p className="whitespace-pre-wrap">{attempt.feedback}</p>}
          </div>}
        </details>
      ))}
      {reviewChanged && <div role="alert">
        <p>{ui('A newer submission is available. Review it before saving.')}</p>
        <Button variant="outline" onClick={() => setEditing(null)}>{ui('Discard unsaved review')}</Button>
      </div>}
      {latest && !latest.returned_at && assignment.status === 'published' && (
        <form className="space-y-3" onSubmit={submit}>
          <fieldset disabled={save.isPending || reviewChanged} className="space-y-3">
            <label className="block">{ui('Teacher Feedback')}<textarea className="block w-full rounded border p-2" maxLength={4000}
              value={feedback} onChange={(event) => setEditing({ attemptId: latest.id, feedback: event.target.value, points })} /></label>
            {assignment.points != null && <label className="block">{ui('Points')}<input className="block rounded border p-2"
              type="number" min={0} max={assignment.points} value={points}
              onChange={(event) => setEditing({ attemptId: latest.id, feedback, points: event.target.value })} /></label>}
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" value="save">{ui('Save review')}</Button>
              <Button value="return">{ui('Return to student')}</Button>
            </div>
          </fieldset>
          {dirty && !save.isPending && <p>{ui('Unsaved changes')}</p>}
          {save.isPending && <p role="status">{ui('Saving…')}</p>}
          {save.isError && <p role="alert">{ui('Review could not be saved.')}</p>}
        </form>
      )}
      {saved && <p role="status">{ui(saved)}</p>}
    </section>
  );
}
