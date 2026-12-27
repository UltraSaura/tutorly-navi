import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { useInterfaceTranslation } from '@/i18n/useInterfaceTranslation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { StudentInClass } from '@/types/teacher';
import { teacherHomework, type HomeworkDraft, type HomeworkQuestion, type TeacherAssignment } from './homework';
import { classSubjectsRpc, type ClassSubject } from '@/features/teacherPortal/classSubjects';
import { HomeworkReview } from './HomeworkReview';

const fieldClass = 'block w-full rounded-md border border-input bg-background p-2';

function localInput(date: string) {
  const value = new Date(date);
  return new Date(value.getTime() - value.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function DraftForm({ classId, students, initial, workspaceId, onDone }: {
  classId: string; students: StudentInClass[]; initial?: TeacherAssignment; workspaceId?: string; onDone: (saved?: boolean) => void;
}) {
  const ui = useInterfaceTranslation();
  const { user } = useAuth();
  const [id] = useState(() => initial?.id ?? crypto.randomUUID());
  const [title, setTitle] = useState(initial?.title ?? '');
  const [instructions, setInstructions] = useState(initial?.instructions ?? '');
  const [written, setWritten] = useState(initial?.written_response ?? false);
  const [bank, setBank] = useState(initial?.bank_id ?? '');
  const [selectedOnly, setSelectedOnly] = useState(Boolean(initial?.selected_students));
  const [selected, setSelected] = useState(initial?.selected_students ?? []);
  const [preview, setPreview] = useState(false);
  const [dateError, setDateError] = useState(false);
  const effectiveWorkspace = initial?.class_subject_id ?? workspaceId;
  const banks = useQuery({ queryKey: ['teacher-homework-banks', user?.id, classId, effectiveWorkspace],
    queryFn: () => effectiveWorkspace
      ? classSubjectsRpc<{ id: string; title: string }[]>(classId, 'homework_banks', { workspace_id: effectiveWorkspace })
      : teacherHomework<{ id: string; title: string }[]>(classId, 'banks') });
  const questions = useQuery({ queryKey: ['teacher-homework-preview', user?.id, classId, bank],
    enabled: preview && Boolean(bank), queryFn: () => teacherHomework<HomeworkQuestion[]>(classId, 'preview', { bank_id: bank }) });
  const save = useMutation({ retry: false, mutationFn: (draft: HomeworkDraft) => effectiveWorkspace
    ? classSubjectsRpc(classId, 'save_homework', { ...draft, workspace_id: effectiveWorkspace })
    : teacherHomework(classId, 'save', draft), onSuccess: () => onDone(true) });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const start = new Date(String(form.get('starts')));
    const due = new Date(String(form.get('due')));
    if (!(due > start)) { setDateError(true); return; }
    setDateError(false);
    save.mutate({ id, bank_id: bank, title, instructions,
      starts_at: start.toISOString(), due_at: due.toISOString(), points: form.get('points') ? Number(form.get('points')) : null,
      retry_allowed: form.has('retry'), written_response: written,
      selected_students: selectedOnly ? selected : null });
  }

  return (
    <form className="space-y-4 rounded-md border p-4" onSubmit={submit}>
      <fieldset disabled={save.isPending} className="space-y-3">
        <label className="block">{ui('Title')}<input className={fieldClass} value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} required /></label>
        <label className="block">{ui('Instructions')}<textarea className={fieldClass} value={instructions} onChange={(event) => setInstructions(event.target.value)} maxLength={4000} required /></label>
        <label className="block">{ui('Quiz bank')}<select aria-label={ui('Quiz bank')} className={fieldClass} required value={bank} onChange={(event) => {
          setBank(event.target.value); setPreview(false);
        }}>
          <option value="">{ui('Select a quiz bank')}</option>
          {banks.data?.map((row) => <option key={row.id} value={row.id}>{row.title}</option>)}
        </select></label>
        {banks.isLoading && <p role="status">{ui('Loading...')}</p>}
        {banks.isError && <p role="alert">{ui('Quiz banks could not be loaded.')}</p>}
        {banks.isSuccess && !banks.data.length && <p>{ui('No compatible quiz bank is available for this class.')}</p>}
        <Button type="button" variant="outline" disabled={!bank} onClick={() => setPreview(!preview)}>{ui('Preview quiz')}</Button>
        {preview && <div className="space-y-2 rounded-md border p-3">
          <h4 className="font-semibold">{title || ui('Preview quiz')}</h4>
          {instructions && <p className="whitespace-pre-wrap">{instructions}</p>}
          {questions.isLoading && <p role="status">{ui('Loading...')}</p>}
          {questions.isError && <p role="alert">{ui('Quiz banks could not be loaded.')}</p>}
          {questions.data?.map((q) => <div key={q.id}><p>{q.prompt}</p><ul className="list-disc pl-6">{q.choices.map((choice) =>
            <li key={choice.id}>{choice.label}</li>)}</ul></div>)}
          {written && <p>{ui('Explain your answer')}</p>}
        </div>}
        <div className="grid gap-3 sm:grid-cols-2">
          <label>{ui('Start date')}<input className={fieldClass} name="starts" type="datetime-local"
            defaultValue={localInput(initial?.starts_at ?? new Date().toISOString())} required /></label>
          <label>{ui('Due date')}<input className={fieldClass} name="due" type="datetime-local"
            defaultValue={initial && localInput(initial.due_at)} required /></label>
        </div>
        {dateError && <p role="alert">{ui('The due date must follow the start date.')}</p>}
        <label className="block">{ui('Points (optional)')}<input className={fieldClass} type="number" name="points"
          min={1} max={1000} defaultValue={initial?.points ?? undefined} /></label>
        <label className="block"><input type="checkbox" checked={written} onChange={(event) => setWritten(event.target.checked)} /> {ui('Ask for a written explanation')}</label>
        <label className="block"><input type="checkbox" name="retry" defaultChecked={initial?.retry_allowed} /> {ui('Allow retry after return')}</label>
        <label className="block">{ui('Recipients')}<select aria-label={ui('Recipients')} className={fieldClass} value={selectedOnly ? 'selected' : 'all'}
          onChange={(event) => setSelectedOnly(event.target.value === 'selected')}>
          <option value="all">{ui('Whole class')}</option><option value="selected">{ui('Selected students')}</option>
        </select></label>
        {selectedOnly && students.map((student) => <label key={student.student_id} className="block">
          <input type="checkbox" checked={selected.includes(student.student_id)}
            onChange={(event) => setSelected(event.target.checked ? [...selected, student.student_id] : selected.filter((item) => item !== student.student_id))} />
          {' '}{student.first_name} {student.last_name}
        </label>)}
      </fieldset>
      {save.isError && <p role="alert">{ui('Homework could not be saved.')}</p>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={save.isPending || !bank || (selectedOnly && !selected.length)}>{ui(save.isPending ? 'Saving…' : 'Save draft')}</Button>
        <Button type="button" variant="outline" disabled={save.isPending} onClick={() => {
          if (window.confirm(ui('Discard unsaved homework changes?'))) onDone();
        }}>{ui('Cancel')}</Button>
      </div>
    </form>
  );
}

export function TeacherHomework({ classId, students, subject, onEditingChange }: { classId: string; students: StudentInClass[]; subject?: ClassSubject | null; onEditingChange?: (editing: boolean) => void }) {
  const ui = useInterfaceTranslation();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const refreshHomework = () => void queryClient.invalidateQueries({ queryKey: ['teacher-homework', user?.id, classId] });
  const [draft, setDraft] = useState<TeacherAssignment | 'new' | null>(null);
  const [review, setReview] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const list = useQuery({ queryKey: ['teacher-homework', user?.id, classId, subject?.id],
    queryFn: () => subject
      ? classSubjectsRpc<TeacherAssignment[]>(classId, 'homework_list', { workspace_id: subject.id })
      : teacherHomework<TeacherAssignment[]>(classId, 'list') });
  function openDraft(value: TeacherAssignment | 'new' | null) {
    setDraft(value); onEditingChange?.(value !== null || review !== null);
  }
  const change = useMutation({
    retry: false,
    mutationFn: ({ id, action }: { id: string; action: 'publish' | 'archive' }) => teacherHomework(classId, action, { id }),
    onSuccess: (_, { action }) => { setNotice(action === 'publish' ? 'Homework published.' : 'Homework archived.'); refreshHomework(); },
  });

  return (
    <Card>
      <CardHeader><CardTitle>{ui('Class homework')}{subject ? ' — ' + subject.name : ''}</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        {subject && !subject.subject_id && <p className="text-sm text-muted-foreground">{ui('Custom subjects can organize homework using compatible quiz banks. They have no automatic curriculum mastery scores.')}</p>}
        <Button disabled={Boolean(draft)} onClick={() => openDraft('new')}>{ui('New homework')}</Button>
        {draft && <DraftForm key={draft === 'new' ? draft : draft.id} classId={classId} students={students} workspaceId={subject?.id}
          initial={draft === 'new' ? undefined : draft} onDone={(saved) => { openDraft(null); if (saved) { setNotice('Draft saved.'); refreshHomework(); } }} />}
        {notice && <p role="status">{ui(notice)}</p>}
        {list.isLoading && <p role="status">{ui('Loading...')}</p>}
        {list.isError && <div role="alert"><p>{ui('Homework could not be loaded.')}</p>
          <Button onClick={() => void list.refetch()}>{ui('Retry')}</Button></div>}
        {list.isSuccess && !list.data.length && <p>{ui('No class homework yet.')}</p>}
        {change.isError && <p role="alert">{ui('Homework could not be updated. Check the recipients and quiz.')}</p>}
        {list.data?.map((assignment) => <article key={assignment.id} className="space-y-3 rounded-md border p-4">
          <h3 className="font-semibold">{assignment.title}</h3>
          <p>{ui(assignment.status === 'draft' ? 'Draft' : assignment.status === 'published' ? 'Published' : 'Archived')}
            {' · '}{ui('Due')} <time dateTime={assignment.due_at}>{new Date(assignment.due_at).toLocaleString()}</time></p>
          <div className="flex flex-wrap gap-2">
            {assignment.status === 'draft' && <>
              <Button variant="outline" disabled={Boolean(draft)} onClick={() => openDraft(assignment)}>{ui('Edit draft')}</Button>
              <Button disabled={Boolean(draft) || change.isPending} onClick={() => change.mutate({ id: assignment.id, action: 'publish' })}>{ui('Publish')}</Button>
            </>}
            {assignment.status !== 'draft' && <Button variant="outline" onClick={() => {
              if (review && !window.confirm(ui('Close this review? Unsaved changes will be lost.'))) return;
              const next = review === assignment.id ? null : assignment.id;
              setReview(next); onEditingChange?.(Boolean(draft || next));
            }}>{ui(review === assignment.id ? 'Close review' : 'Review submissions')}</Button>}
            {assignment.status !== 'archived' && <Button variant="outline" disabled={Boolean(draft) || change.isPending || review === assignment.id} onClick={() => {
              if (window.confirm(ui('Archive this homework?'))) change.mutate({ id: assignment.id, action: 'archive' });
            }}>{ui('Archive')}</Button>}
          </div>
          {review === assignment.id && <HomeworkReview classId={classId} assignment={assignment} />}
        </article>)}
      </CardContent>
    </Card>
  );
}
