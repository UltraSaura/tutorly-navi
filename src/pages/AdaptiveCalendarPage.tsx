import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, CheckCircle2, Clock3, Plus, Target } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageMeta } from '@/components/seo/PageMeta';
import { useLearner } from '@/context/FamilyProfileContext';
import { useLanguage } from '@/context/SimpleLanguageContext';
import { useRecommendations } from '@/hooks/useRecommendations';
import {
  createAssessment,
  generatePreparationPlan,
  preserveTaskStatus,
  readCalendarState,
  rescheduleMissedTasks,
  writeCalendarState,
  type CalendarAssessment,
  type CalendarResource,
  type CalendarTask,
} from '@/services/adaptiveLearningCalendar';

function localDate(offset = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return date.toISOString().slice(0, 10);
}

export default function AdaptiveCalendarPage() {
  const navigate = useNavigate();
  const { language } = useLanguage();
  const { user } = useLearner();
  const { data: recommendations = [] } = useRecommendations({ limit: 12 });
  const isFrench = language.startsWith('fr');
  const [state, setState] = useState(() => user?.id ? readCalendarState(user.id) : { assessments: [], tasks: [], availabilityMinutes: 30 });
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('Mathématiques');
  const [assessmentDate, setAssessmentDate] = useState(localDate(7));
  const [availableMinutes, setAvailableMinutes] = useState('30');

  const resources = useMemo<CalendarResource[]>(() => recommendations.map((recommendation) => ({
    id: recommendation.topic_id,
    title: recommendation.topic_name,
    subjectSlug: recommendation.subject_slug,
    topicSlug: recommendation.topic_slug,
    href: recommendation.subject_slug && recommendation.topic_slug ? `/learning/${recommendation.subject_slug}/${recommendation.topic_slug}` : null,
    minutes: 20,
    masteryRatio: recommendation.in_progress_objectives > 0 ? 0.4 : 0.8,
    published: true,
  })), [recommendations]);

  useEffect(() => {
    if (!user?.id) return;
    setState(readCalendarState(user.id));
  }, [user?.id]);

  const persist = (next: typeof state) => {
    setState(next);
    if (user?.id) writeCalendarState(user.id, next);
  };

  const addAssessment = () => {
    if (!title.trim() || !user?.id) return;
    const assessment: CalendarAssessment = createAssessment({
      title: title.trim(),
      subject: subject.trim() || (isFrench ? 'Mathématiques' : 'Mathematics'),
      assessmentDate,
      topicIds: [],
      availableMinutesPerDay: Math.max(15, Math.min(60, Number(availableMinutes) || 30)),
    });
    const tasks = generatePreparationPlan(assessment, resources, isFrench ? 'fr' : 'en');
    persist({ ...state, assessments: [...state.assessments, assessment], tasks: [...state.tasks, ...tasks] });
    setTitle('');
  };

  const updateAssessmentDate = (assessment: CalendarAssessment, date: string) => {
    const updated = { ...assessment, assessmentDate: date };
    const nextTasks = generatePreparationPlan(updated, resources, isFrench ? 'fr' : 'en');
    persist({ ...state, assessments: state.assessments.map(item => item.id === assessment.id ? updated : item), tasks: [...state.tasks.filter(task => task.assessmentId !== assessment.id), ...preserveTaskStatus(state.tasks.filter(task => task.assessmentId === assessment.id), nextTasks)] });
  };

  const setTaskStatus = (task: CalendarTask, status: CalendarTask['status']) => {
    persist({ ...state, tasks: state.tasks.map(item => item.id === task.id ? { ...item, status } : item) });
  };

  const missed = rescheduleMissedTasks(state.tasks);
  const todayTasks = missed.filter(task => task.date === localDate());
  const upcoming = missed.filter(task => task.date >= localDate()).slice(0, 10);

  return <div className="min-h-screen bg-[#F3F6FA] px-4 pb-28 pt-5 dark:bg-background sm:px-6">
    <PageMeta title={isFrench ? 'Mon calendrier d’apprentissage' : 'My learning calendar'} description={isFrench ? 'Planifie tes révisions et prépare tes évaluations.' : 'Plan study sessions and prepare for assessments.'} />
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="text-xs font-bold uppercase tracking-wide text-teal-700">Stuwy</p><h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">{isFrench ? 'Mon calendrier' : 'My learning calendar'}</h1><p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-300">{isFrench ? 'Un plan court, adapté à tes disponibilités et à ce que tu dois encore renforcer.' : 'A short plan adapted to your availability and the skills you still need to strengthen.'}</p></div>
        <Button variant="outline" onClick={() => navigate('/learning')}><Target className="mr-2 h-4 w-4" />{isFrench ? 'Voir les cours' : 'Browse lessons'}</Button>
      </header>

      <Card><CardHeader><CardTitle className="flex items-center gap-2"><Plus className="h-5 w-5 text-teal-600" />{isFrench ? 'Ajouter une évaluation' : 'Add an assessment'}</CardTitle></CardHeader><CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="lg:col-span-2"><Label htmlFor="assessment-title">{isFrench ? 'Titre' : 'Title'}</Label><Input id="assessment-title" value={title} onChange={event => setTitle(event.target.value)} placeholder={isFrench ? 'Contrôle de fractions' : 'Fractions assessment'} /></div>
        <div><Label htmlFor="assessment-subject">{isFrench ? 'Matière' : 'Subject'}</Label><Input id="assessment-subject" value={subject} onChange={event => setSubject(event.target.value)} /></div>
        <div><Label htmlFor="assessment-date">{isFrench ? 'Date' : 'Date'}</Label><Input id="assessment-date" type="date" min={localDate()} value={assessmentDate} onChange={event => setAssessmentDate(event.target.value)} /></div>
        <div><Label htmlFor="assessment-minutes">{isFrench ? 'Minutes / jour' : 'Minutes / day'}</Label><Input id="assessment-minutes" type="number" min="15" max="60" value={availableMinutes} onChange={event => setAvailableMinutes(event.target.value)} /></div>
        <Button className="sm:col-span-2 lg:col-span-5" onClick={addAssessment} disabled={!title.trim()}>{isFrench ? 'Créer mon plan' : 'Create my plan'}</Button>
      </CardContent></Card>

      <section className="grid gap-4 lg:grid-cols-[1.1fr_.9fr]">
        <Card><CardHeader><CardTitle className="flex items-center gap-2"><CalendarDays className="h-5 w-5 text-teal-600" />{isFrench ? 'Aujourd’hui' : 'Today'}</CardTitle></CardHeader><CardContent className="space-y-3">
          {todayTasks.length === 0 && <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600 dark:bg-slate-900 dark:text-slate-300">{isFrench ? 'Aucune session prévue aujourd’hui. Ajoute une évaluation pour commencer.' : 'No session planned today. Add an assessment to get started.'}</p>}
          {todayTasks.map(task => <TaskRow key={task.id} task={task} french={isFrench} onStatus={setTaskStatus} onOpen={task.href ? () => navigate(task.href!) : undefined} />)}
        </CardContent></Card>
        <Card><CardHeader><CardTitle className="flex items-center gap-2"><Clock3 className="h-5 w-5 text-teal-600" />{isFrench ? 'Cette semaine' : 'This week'}</CardTitle></CardHeader><CardContent className="space-y-2">{upcoming.length === 0 ? <p className="text-sm text-slate-600">{isFrench ? 'Ton planning apparaîtra ici.' : 'Your plan will appear here.'}</p> : upcoming.map(task => <TaskRow compact key={task.id} task={task} french={isFrench} onStatus={setTaskStatus} onOpen={task.href ? () => navigate(task.href!) : undefined} />)}</CardContent></Card>
      </section>

      <section className="space-y-3"><h2 className="text-lg font-extrabold text-slate-900 dark:text-white">{isFrench ? 'Mes évaluations' : 'My assessments'}</h2>{state.assessments.length === 0 && <Card><CardContent className="p-5 text-sm text-slate-600">{isFrench ? 'Aucune évaluation enregistrée.' : 'No assessments registered yet.'}</CardContent></Card>}{state.assessments.map(assessment => <Card key={assessment.id}><CardContent className="flex flex-wrap items-center gap-3 p-4"><div className="min-w-0 flex-1"><p className="font-bold text-slate-900 dark:text-white">{assessment.title}</p><p className="text-xs text-slate-500">{assessment.subject} · {isFrench ? 'jusqu’au' : 'until'} {assessment.assessmentDate} · {assessment.availableMinutesPerDay} min/{isFrench ? 'jour' : 'day'}</p></div><Label className="sr-only" htmlFor={`date-${assessment.id}`}>{isFrench ? 'Changer la date' : 'Change date'}</Label><Input id={`date-${assessment.id}`} className="w-40" type="date" min={localDate()} value={assessment.assessmentDate} onChange={event => updateAssessmentDate(assessment, event.target.value)} /></CardContent></Card>)}</section>
    </div>
  </div>;
}

function TaskRow({ task, french, compact = false, onStatus, onOpen }: { task: CalendarTask; french: boolean; compact?: boolean; onStatus: (task: CalendarTask, status: CalendarTask['status']) => void; onOpen?: () => void }) {
  return <div className={`flex items-center gap-3 rounded-xl border bg-white p-3 dark:bg-card ${compact ? 'text-sm' : ''}`}><div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700 dark:bg-teal-950"><Clock3 className="h-4 w-4" /></div><div className="min-w-0 flex-1"><p className="font-semibold text-slate-900 dark:text-white">{task.title}</p><p className="text-xs text-slate-500">{task.minutes} min · {task.reason}</p></div>{task.status === 'completed' ? <CheckCircle2 className="h-5 w-5 text-emerald-600" /> : <div className="flex gap-1"><Button size="sm" variant="ghost" onClick={() => onStatus(task, 'completed')}>{french ? 'Fait' : 'Done'}</Button>{onOpen && <Button size="sm" variant="outline" onClick={onOpen}>{french ? 'Ouvrir' : 'Open'}</Button>}</div>}</div>;
}
