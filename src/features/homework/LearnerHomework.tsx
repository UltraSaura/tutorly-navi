import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { useFamilyProfile, useLearner } from '@/context/FamilyProfileContext';
import { useInterfaceTranslation } from '@/i18n/useInterfaceTranslation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { QuizOverlay } from '@/components/learning/QuizOverlay';
import { learnerHomework, studentStatus, type LearnerAssignment, type OpenHomework } from './homework';

export function LearnerHomework({ childId }: { childId?: string }) {
  const ui = useInterfaceTranslation();
  const { user } = useAuth();
  const { user: learner } = useLearner();
  const family = useFamilyProfile();
  const [attempt, setAttempt] = useState<(OpenHomework & { assignment: LearnerAssignment; requestId: string }) | null>(null);
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState(false);
  const [notice, setNotice] = useState(false);
  const list = useQuery({
    queryKey: ['learner-homework', user?.id, learner?.id, childId, family.epoch],
    enabled: Boolean(user && (childId || learner?.user_metadata.user_type === 'student')),
    queryFn: () => learnerHomework<LearnerAssignment[]>('list', childId ? { child_id: childId } : {}),
  });

  async function open(assignment: LearnerAssignment) {
    setOpening(true);
    setOpenError(false);
    setNotice(false);
    try {
      const session = await learnerHomework<OpenHomework>('open', { id: assignment.id });
      setAttempt({ ...session, assignment, requestId: crypto.randomUUID() });
    } catch {
      setOpenError(true);
    } finally {
      setOpening(false);
    }
  }

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">{ui('Class homework')}</h2>
      {list.isLoading && <p role="status">{ui('Loading...')}</p>}
      {list.isError && <div role="alert"><p>{ui('Homework could not be loaded.')}</p>
        <Button onClick={() => void list.refetch()}>{ui('Retry')}</Button></div>}
      {list.isSuccess && !list.data.length && <p>{ui('No class homework yet.')}</p>}
      {openError && <p role="alert">{ui('Homework could not be opened.')}</p>}
      {notice && <p role="status">{ui('Homework submitted.')}</p>}
      {list.data?.map((work) => (
        <Card key={work.id}>
          <CardHeader>
            <CardTitle>{work.title}</CardTitle>
            <p>{work.class_name} · {ui('Due')} <time dateTime={work.due_at}>{new Date(work.due_at).toLocaleString()}</time></p>
            <p>{ui(studentStatus(work, Date.now()))}</p>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="whitespace-pre-wrap">{work.instructions}</p>
            {work.returned_at && <div className="space-y-1">
              <p>{ui('Closed questions')}: {work.closed_correct}/{work.closed_total}</p>
              {work.teacher_points != null && <p>{ui('Points')}: {work.teacher_points}/{work.points}</p>}
              {work.feedback && <p className="whitespace-pre-wrap">{work.feedback}</p>}
              {work.returned_work && <details>
                <summary>{ui('View returned work')}</summary>
                <ol className="list-decimal space-y-2 pl-6">
                  {work.returned_work.questions.map((question) => {
                    const answer = work.returned_work?.answers[question.id];
                    const ids = Array.isArray(answer) ? answer : [answer];
                    return <li key={question.id}><p>{question.prompt}</p>
                      <p className="font-medium">{question.choices.filter((choice) => ids.includes(choice.id)).map((choice) => choice.label).join(', ')}</p>
                    </li>;
                  })}
                </ol>
                {work.returned_work.written_answer && <p className="whitespace-pre-wrap">{work.returned_work.written_answer}</p>}
              </details>}
            </div>}
            {!childId && work.can_open && <Button disabled={opening} onClick={() => void open(work)}>
              {ui(work.returned_at ? 'Retry homework' : 'Open homework')}
            </Button>}
          </CardContent>
        </Card>
      ))}
      {attempt && learner && <QuizOverlay bank={{
        quizBankId: attempt.assignment.id, title: attempt.assignment.title, questions: attempt.questions, shuffle: false,
      }} userId={learner.id} recordAttempt={false} onClose={() => {
        if (window.confirm(ui('Leave this homework without submitting?'))) setAttempt(null);
      }} homework={{
        writtenResponse: attempt.assignment.written_response,
        submit: async (answers, writtenAnswer) => {
          await learnerHomework('submit', { id: attempt.assignment.id, request_id: attempt.requestId,
            attempt_no: attempt.attempt_no, answers, written_answer: writtenAnswer });
          setAttempt(null);
          setNotice(true);
          void list.refetch();
        },
      }} />}
    </section>
  );
}
