import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, CheckCircle2, Clock3, Plus, Target } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageMeta } from '@/components/seo/PageMeta';
import { useLearner } from '@/context/FamilyProfileContext';
import { useLanguage } from '@/context/SimpleLanguageContext';
import { useLearningSubjects } from '@/hooks/useLearningSubjects';
import { useUserCurriculumProfile } from '@/hooks/useUserCurriculumProfile';
import { useActiveSchoolLevel } from '@/hooks/useActiveSchoolLevel';
import { supabase } from '@/integrations/supabase/client';
import {
  createAssessment,
  generatePreparationPlan,
  preserveTaskStatus,
  readCalendarState,
  rebalanceDailyWorkload,
  rescheduleMissedTasks,
  syncCalendarState,
  writeCalendarState,
  type CalendarAssessment,
  type CalendarResource,
  type CalendarTask,
} from '@/services/adaptiveLearningCalendar';

function localDate(offset = 0): string {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function dateLabel(date: string, french: boolean): string {
  return new Intl.DateTimeFormat(french ? 'fr-FR' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${date}T12:00:00`));
}

export default function AdaptiveCalendarPage() {
  const navigate = useNavigate();
  const { language } = useLanguage();
  const { user } = useLearner();
  const { profile } = useUserCurriculumProfile();
  const activeSchoolLevel = useActiveSchoolLevel();
  const { data: subjectRows = [] } = useLearningSubjects();
  const isFrench = language.startsWith('fr');
  const [state, setState] = useState(() => user?.id ? readCalendarState(user.id) : { assessments: [], tasks: [], availabilityMinutes: 60 });
  const [title, setTitle] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [topicIds, setTopicIds] = useState<string[]>([]);
  const [assessmentDate, setAssessmentDate] = useState(localDate(7));
  const [availableMinutes, setAvailableMinutes] = useState('60');

  const subjects = subjectRows.map(row => row.subject);
  const selectedSubject = subjects.find(subject => subject.id === subjectId) ?? subjects[0];
  const effectiveSubjectId = selectedSubject?.id ?? subjectId;
  const effectiveGradeCode = activeSchoolLevel.normalizedLevel ?? profile?.levelCode ?? null;

  const { data: resources = [] } = useQuery({
    queryKey: ['adaptive-calendar-resources', user?.id, profile?.countryCode, effectiveGradeCode, effectiveSubjectId],
    enabled: Boolean(user?.id && profile?.countryCode && effectiveGradeCode && effectiveSubjectId && !activeSchoolLevel.isLoading),
    queryFn: async (): Promise<CalendarResource[]> => {
      const { data: topics } = await supabase.from('topics').select('id,name,slug,curriculum_subject_id,lesson_content,topic_objective_links(objective_id)').eq('is_active', true).eq('curriculum_subject_id', effectiveSubjectId).eq('curriculum_country_code', profile!.countryCode).eq('curriculum_level_code', effectiveGradeCode!);
      if (!topics?.length) return [];
      const topicIdsForSubject = topics.map(topic => topic.id);
      const [{ data: published }, { data: videos }, { data: quizzes }, { data: mastery }, { data: evidence }] = await Promise.all([
        supabase.from('topic_lesson_versions').select('topic_id').in('topic_id', topicIdsForSubject).eq('status', 'published'),
        supabase.from('videos').select('id,topic_id').in('topic_id', topicIdsForSubject).eq('is_active', true),
        supabase.from('quiz_bank_assignments').select('topic_id,bank_id').in('topic_id', topicIdsForSubject).eq('is_active', true).in('display_context', ['practice', 'both']),
        supabase.from('objective_mastery').select('topic_id,status,score_percent').eq('student_id', user!.id).in('topic_id', topicIdsForSubject),
        supabase.from('learning_interaction_events').select('topic_id,event_kind,evidence_class').eq('student_id', user!.id).in('topic_id', topicIdsForSubject),
      ]);
      const publishedTopics = new Set((published ?? []).map(row => row.topic_id));
      const videoByTopic = new Map<string, string>();
      (videos ?? []).forEach(video => videoByTopic.set(video.topic_id, video.id));
      const quizByTopic = new Map<string, string>();
      (quizzes ?? []).forEach(quiz => quizByTopic.set(quiz.topic_id, quiz.bank_id));
      return topics.filter(topic => publishedTopics.has(topic.id) || topic.lesson_content !== null).map(topic => {
        const records = (mastery ?? []).filter(row => row.topic_id === topic.id);
        const mastered = records.filter(row => row.status === 'mastered').length;
        const masteryRatio = records.length ? mastered / records.length : null;
        const topicEvidence = (evidence ?? []).filter(row => row.topic_id === topic.id);
        const difficultyCount = topicEvidence.filter(row => ['incorrect_attempt', 'hint_used', 'assisted_success'].includes(row.event_kind) || row.evidence_class === 'incorrect').length;
        const videoId = videoByTopic.get(topic.id);
        const bankId = quizByTopic.get(topic.id);
        const subjectSlug = selectedSubject?.slug ?? '';
        return {
          id: topic.id,
          title: topic.name,
          subjectId: effectiveSubjectId,
          subjectName: selectedSubject?.name,
          subjectSlug,
          topicSlug: topic.slug,
          lessonHref: `/learning/${subjectSlug}/${topic.slug}`,
          practiceHref: `/practice/${subjectSlug}/topics${bankId ? `?quiz=${encodeURIComponent(bankId)}` : ''}`,
          videoHref: videoId ? `/learning/video/${videoId}` : null,
          quizHref: bankId ? `/practice/${subjectSlug}/topics?quiz=${encodeURIComponent(bankId)}` : null,
          minutes: 20,
          masteryRatio,
          difficultyCount,
          evidenceCount: topicEvidence.length,
          published: publishedTopics.has(topic.id),
        } satisfies CalendarResource;
      });
    },
    staleTime: 60_000,
  });

  const persist = (next: typeof state) => {
    setState(next);
    if (user?.id) {
      writeCalendarState(user.id, next);
      void syncCalendarState(user.id, next).then(remote => { if (remote !== next) { writeCalendarState(user.id!, remote); setState(remote); } });
    }
  };
  useEffect(() => { if (user?.id) { const local = readCalendarState(user.id); setState(local); void syncCalendarState(user.id, local).then(remote => { writeCalendarState(user.id!, remote); setState(remote); }); } }, [user?.id]);
  useEffect(() => { if (!subjectId && subjects[0]) setSubjectId(subjects[0].id); }, [subjectId, subjects]);

  const selectedTopics = useMemo(() => resources.filter(resource => topicIds.includes(resource.id)), [resources, topicIds]);
  const addAssessment = () => {
    if (!title.trim() || !selectedSubject || !user?.id) return;
    const assessment: CalendarAssessment = createAssessment({ title: title.trim(), subject: selectedSubject.name, subjectId: selectedSubject.id, assessmentDate, topicIds: topicIds.length ? topicIds : resources.map(resource => resource.id), availableMinutesPerDay: Math.max(15, Math.min(60, Number(availableMinutes) || 60)) });
    const tasks = rebalanceDailyWorkload([...state.tasks, ...generatePreparationPlan(assessment, selectedTopics.length ? selectedTopics : resources, isFrench ? 'fr' : 'en')]);
    persist({ ...state, availabilityMinutes: assessment.availableMinutesPerDay, assessments: [...state.assessments, assessment], tasks });
    setTitle(''); setTopicIds([]);
  };
  const updateAssessmentDate = (assessment: CalendarAssessment, date: string) => {
    const updated = { ...assessment, assessmentDate: date };
    const nextTasks = generatePreparationPlan(updated, resources.filter(resource => updated.topicIds.includes(resource.id)), isFrench ? 'fr' : 'en');
    const retained = state.tasks.filter(task => task.assessmentId !== assessment.id);
    persist({ ...state, assessments: state.assessments.map(item => item.id === assessment.id ? updated : item), tasks: rebalanceDailyWorkload([...retained, ...preserveTaskStatus(state.tasks.filter(task => task.assessmentId === assessment.id), nextTasks)]) });
  };
  const setTaskStatus = (task: CalendarTask, status: CalendarTask['status']) => persist({ ...state, tasks: state.tasks.map(item => item.id === task.id ? { ...item, status } : item) });
  const missed = rescheduleMissedTasks(state.tasks);
  const week = Array.from({ length: 7 }, (_, offset) => localDate(offset));

  return <div className="min-h-screen bg-[#F3F6FA] px-4 pb-28 pt-5 dark:bg-background sm:px-6"><PageMeta title={isFrench ? 'Mon calendrier d’apprentissage' : 'My learning calendar'} description={isFrench ? 'Planifie tes révisions et prépare tes évaluations.' : 'Plan study sessions and prepare for assessments.'} /><div className="mx-auto max-w-6xl space-y-5">
    <header className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-teal-700">Stuwy</p><h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">{isFrench ? 'Mon calendrier' : 'My learning calendar'}</h1><p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-300">{isFrench ? 'Un planning adapté à ta matière, tes objectifs et tes disponibilités.' : 'A plan adapted to your subject, goals and availability.'}</p></div><Button variant="outline" onClick={() => navigate('/learning')}><Target className="mr-2 h-4 w-4" />{isFrench ? 'Voir les cours' : 'Browse lessons'}</Button></header>
    <Card><CardHeader><CardTitle className="flex items-center gap-2"><Plus className="h-5 w-5 text-teal-600" />{isFrench ? 'Ajouter une évaluation' : 'Add an assessment'}</CardTitle></CardHeader><CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6"><div className="lg:col-span-2"><Label htmlFor="assessment-title">{isFrench ? 'Titre' : 'Title'}</Label><Input id="assessment-title" value={title} onChange={event => setTitle(event.target.value)} /></div><div><Label htmlFor="assessment-subject">{isFrench ? 'Matière du programme' : 'Curriculum subject'}</Label><select id="assessment-subject" className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={effectiveSubjectId} onChange={event => { setSubjectId(event.target.value); setTopicIds([]); }}>{subjects.map(subject => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></div><div><Label htmlFor="assessment-date">{isFrench ? 'Date' : 'Date'}</Label><Input id="assessment-date" type="date" min={localDate()} value={assessmentDate} onChange={event => setAssessmentDate(event.target.value)} /></div><div><Label htmlFor="assessment-minutes">{isFrench ? 'Limite totale / jour' : 'Total daily limit'}</Label><Input id="assessment-minutes" type="number" min="15" max="60" value={availableMinutes} onChange={event => setAvailableMinutes(event.target.value)} /></div><Button className="self-end" onClick={addAssessment} disabled={!title.trim() || !selectedSubject}>{isFrench ? 'Créer le plan' : 'Create plan'}</Button><div className="sm:col-span-2 lg:col-span-6"><Label>{isFrench ? 'Thèmes concernés (optionnel)' : 'Relevant topics (optional)'}</Label><div className="mt-2 flex flex-wrap gap-2">{resources.map(resource => <label key={resource.id} className="flex items-center gap-2 rounded-full border bg-white px-3 py-2 text-xs dark:bg-card"><input type="checkbox" checked={topicIds.includes(resource.id)} onChange={event => setTopicIds(current => event.target.checked ? [...current, resource.id] : current.filter(id => id !== resource.id))} />{resource.title}</label>)}{resources.length === 0 && <p className="text-xs text-slate-500">{isFrench ? 'Aucun contenu publié ne correspond encore à cette matière et ce niveau.' : 'No published content matches this subject and grade yet.'}</p>}</div></div></CardContent></Card>
    <Card><CardHeader><CardTitle className="flex items-center gap-2"><CalendarDays className="h-5 w-5 text-teal-600" />{isFrench ? 'Les sept prochains jours' : 'Next seven days'}</CardTitle></CardHeader><CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-7">{week.map(date => <div key={date} className="min-h-32 rounded-xl border bg-white p-2 dark:bg-card"><p className="mb-2 text-xs font-bold text-slate-500">{dateLabel(date, isFrench)}</p><div className="space-y-2">{missed.filter(task => task.date === date).map(task => <TaskRow key={task.id} task={task} french={isFrench} onStatus={setTaskStatus} onOpen={task.href ? () => navigate(task.href!) : undefined} />)}{!missed.some(task => task.date === date) && <p className="text-xs text-slate-400">{isFrench ? 'Libre' : 'Free'}</p>}</div></div>)}</CardContent></Card>
    <section className="space-y-3"><h2 className="text-lg font-extrabold text-slate-900 dark:text-white">{isFrench ? 'Mes évaluations' : 'My assessments'}</h2>{state.assessments.length === 0 && <Card><CardContent className="p-5 text-sm text-slate-600">{isFrench ? 'Aucune évaluation enregistrée.' : 'No assessments registered yet.'}</CardContent></Card>}{state.assessments.map(assessment => <Card key={assessment.id}><CardContent className="flex flex-wrap items-center gap-3 p-4"><div className="min-w-0 flex-1"><p className="font-bold text-slate-900 dark:text-white">{assessment.title}</p><p className="text-xs text-slate-500">{assessment.subject} · {isFrench ? 'jusqu’au' : 'until'} {assessment.assessmentDate} · {assessment.availableMinutesPerDay} min/{isFrench ? 'jour' : 'day'} · {assessment.topicIds.length} {isFrench ? 'thème(s)' : 'topic(s)'}</p></div><Label className="sr-only" htmlFor={`date-${assessment.id}`}>{isFrench ? 'Changer la date' : 'Change date'}</Label><Input id={`date-${assessment.id}`} className="w-40" type="date" min={localDate()} value={assessment.assessmentDate} onChange={event => updateAssessmentDate(assessment, event.target.value)} /></CardContent></Card>)}</section>
  </div></div>;
}

function TaskRow({ task, french, compact = false, onStatus, onOpen }: { task: CalendarTask; french: boolean; compact?: boolean; onStatus: (task: CalendarTask, status: CalendarTask['status']) => void; onOpen?: () => void }) {
  return <div className={`rounded-lg border bg-white p-2 dark:bg-card ${compact ? 'text-[11px]' : 'text-xs'}`}><div className="flex items-start gap-2"><Clock3 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700" /><p className="font-semibold text-slate-900 dark:text-white">{task.title}</p></div><p className="mt-1 text-[10px] text-slate-500">{task.minutes} min · {task.status === 'missed' ? (french ? 'Manqué' : 'Missed') : task.reason}</p>{task.status === 'completed' ? <CheckCircle2 className="mt-1 h-4 w-4 text-emerald-600" /> : <div className="mt-1 flex gap-1">{onOpen && <Button size="sm" variant="outline" className="h-7 px-2 text-[10px]" onClick={onOpen}>{french ? 'Ouvrir' : 'Open'}</Button>}<Button size="sm" variant="ghost" className="h-7 px-2 text-[10px]" onClick={() => onStatus(task, 'completed')}>{french ? 'Fait' : 'Done'}</Button></div>}</div>;
}
