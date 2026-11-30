import { supabase } from '@/integrations/supabase/client';

export type CalendarLanguage = 'fr' | 'en';

export type CalendarTaskKind =
  | 'prerequisite'
  | 'lesson'
  | 'guided_practice'
  | 'independent_practice'
  | 'retrieval'
  | 'transfer';

export interface CalendarResource {
  id: string;
  title: string;
  subjectId?: string | null;
  subjectName?: string | null;
  subjectSlug?: string | null;
  topicSlug?: string | null;
  lessonHref?: string | null;
  practiceHref?: string | null;
  videoHref?: string | null;
  quizHref?: string | null;
  minutes?: number;
  masteryRatio?: number | null;
  difficultyCount?: number;
  evidenceCount?: number;
  published?: boolean;
}

export interface CalendarAssessment {
  id: string;
  title: string;
  subject: string;
  subjectId?: string;
  assessmentDate: string;
  topicIds: string[];
  availableMinutesPerDay: number;
  createdAt: string;
}

export interface CalendarTask {
  id: string;
  assessmentId: string;
  date: string;
  kind: CalendarTaskKind;
  title: string;
  reason: string;
  minutes: number;
  href?: string | null;
  resourceId?: string;
  status: 'planned' | 'completed' | 'missed';
}

export interface CalendarState {
  assessments: CalendarAssessment[];
  tasks: CalendarTask[];
  availabilityMinutes: number;
}

const emptyState = (): CalendarState => ({ assessments: [], tasks: [], availabilityMinutes: 30 });

export function calendarStorageKey(userId: string): string {
  return `stuwy:adaptive-calendar:${userId}`;
}

export function readCalendarState(userId: string): CalendarState {
  if (typeof localStorage === 'undefined') return emptyState();
  try {
    const parsed = JSON.parse(localStorage.getItem(calendarStorageKey(userId)) ?? 'null');
    if (!parsed || !Array.isArray(parsed.assessments) || !Array.isArray(parsed.tasks)) return emptyState();
    return {
      assessments: parsed.assessments,
      tasks: parsed.tasks,
      availabilityMinutes: Number(parsed.availabilityMinutes) || 30,
    };
  } catch {
    return emptyState();
  }
}

export function writeCalendarState(userId: string, state: CalendarState): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(calendarStorageKey(userId), JSON.stringify(state));
}

function uuidFallback(now = Date.now()): string {
  const seed = `${now}-${Math.random()}`;
  let hex = '';
  for (let index = 0; index < 32; index += 1) hex += seed.charCodeAt(index % seed.length).toString(16).padStart(2, '0').slice(-1);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export async function syncCalendarState(userId: string, localState: CalendarState): Promise<CalendarState> {
  const [{ data: remoteAssessments, error: assessmentError }, { data: remoteTasks, error: taskError }, { data: preference }] = await Promise.all([
    supabase.from('student_learning_assessments').select('*').eq('student_id', userId),
    supabase.from('student_calendar_tasks').select('*').eq('student_id', userId),
    supabase.from('student_calendar_preferences').select('*').eq('student_id', userId).maybeSingle(),
  ]);
  if (assessmentError || taskError) return localState;
  const remoteAssessmentIds = new Set((remoteAssessments ?? []).map(row => row.id));
  const assessments = [...(remoteAssessments ?? []).map(row => ({ id: row.id, title: row.title, subject: row.subject_name, subjectId: row.subject_id ?? undefined, assessmentDate: row.assessment_date, topicIds: row.topic_ids ?? [], availableMinutesPerDay: row.available_minutes_per_day, createdAt: row.created_at })), ...localState.assessments.filter(item => !remoteAssessmentIds.has(item.id))];
  const remoteTaskIds = new Set((remoteTasks ?? []).map(row => row.task_key));
  const tasks = [...(remoteTasks ?? []).map(row => ({ id: row.task_key, assessmentId: row.assessment_id, date: row.scheduled_date, kind: row.kind, title: row.title, reason: row.reason, minutes: row.minutes, href: null, resourceId: row.resource_id ?? undefined, status: row.status } as CalendarTask)), ...localState.tasks.filter(item => !remoteTaskIds.has(item.id))];
  if (localState.assessments.some(item => !remoteAssessmentIds.has(item.id))) {
    await supabase.from('student_learning_assessments').upsert(localState.assessments.filter(item => !remoteAssessmentIds.has(item.id)).map(item => ({ id: /^[0-9a-f-]{36}$/i.test(item.id) ? item.id : uuidFallback(), student_id: userId, subject_id: item.subjectId ?? null, subject_name: item.subject, title: item.title, assessment_date: item.assessmentDate, topic_ids: item.topicIds, available_minutes_per_day: item.availableMinutesPerDay })), { onConflict: 'id' });
  }
  const missingTasks = localState.tasks.filter(item => !remoteTaskIds.has(item.id));
  if (missingTasks.length) await supabase.from('student_calendar_tasks').upsert(missingTasks.map(item => ({ student_id: userId, assessment_id: item.assessmentId, task_key: item.id, scheduled_date: item.date, kind: item.kind, title: item.title, resource_id: item.resourceId ?? null, status: item.status, minutes: item.minutes, reason: item.reason })), { onConflict: 'student_id,task_key' });
  if (preference?.daily_limit_minutes !== localState.availabilityMinutes) await supabase.from('student_calendar_preferences').upsert({ student_id: userId, daily_limit_minutes: localState.availabilityMinutes }, { onConflict: 'student_id' });
  return { assessments, tasks, availabilityMinutes: preference?.daily_limit_minutes ?? localState.availabilityMinutes };
}

export function daysUntil(assessmentDate: string, from = new Date()): number {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const [year, month, day] = assessmentDate.split('-').map(Number);
  const end = new Date(year, month - 1, day);
  return Math.max(0, Math.ceil((end.getTime() - start.getTime()) / 86_400_000));
}

function dateAfter(start: Date, offset: number): string {
  const date = new Date(start);
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function taskHref(kind: CalendarTaskKind, resource: CalendarResource | undefined): string | null {
  if (!resource) return null;
  if (kind === 'lesson' || kind === 'prerequisite') return resource.lessonHref ?? resource.videoHref ?? null;
  if (kind === 'retrieval') return resource.quizHref ?? resource.practiceHref ?? null;
  return resource.practiceHref ?? resource.lessonHref ?? null;
}

function taskTitle(kind: CalendarTaskKind, resource: CalendarResource | undefined, language: CalendarLanguage): string {
  const topic = resource?.title ?? (language === 'fr' ? 'la compétence ciblée' : 'the target skill');
  const labels: Record<CalendarTaskKind, string> = language === 'fr'
    ? { prerequisite: `Revoir le prérequis · ${topic}`, lesson: `Leçon · ${topic}`, guided_practice: `Pratique guidée · ${topic}`, independent_practice: `Exercice autonome · ${topic}`, retrieval: `Rappel actif · ${topic}`, transfer: `Question de transfert · ${topic}` }
    : { prerequisite: `Review prerequisite · ${topic}`, lesson: `Lesson · ${topic}`, guided_practice: `Guided practice · ${topic}`, independent_practice: `Independent exercise · ${topic}`, retrieval: `Retrieval practice · ${topic}`, transfer: `Transfer question · ${topic}` };
  return labels[kind];
}

function taskReason(kind: CalendarTaskKind, resource: CalendarResource | undefined, language: CalendarLanguage): string {
  if (kind === 'prerequisite') return language === 'fr' ? 'Maîtrise récente à renforcer avant la nouvelle notion.' : 'Recent mastery needs reinforcement before the new concept.';
  if (kind === 'retrieval') return language === 'fr' ? 'Rappel court pour consolider la mémoire.' : 'A short retrieval task to strengthen memory.';
  if (kind === 'transfer') return language === 'fr' ? 'Vérifier la compréhension indépendante dans un nouveau contexte.' : 'Check independent understanding in a new context.';
  return resource?.difficultyCount || (resource?.masteryRatio != null && resource.masteryRatio < 0.6)
    ? (language === 'fr' ? 'Priorité adaptée à une difficulté récente.' : 'Prioritized from a recent learning difficulty.')
    : (language === 'fr' ? 'Contenu publié recommandé pour cet objectif.' : 'Published content recommended for this objective.');
}

export function generatePreparationPlan(
  assessment: CalendarAssessment,
  resources: CalendarResource[],
  language: CalendarLanguage,
  now = new Date(),
): CalendarTask[] {
  const published = resources.filter(resource => resource.published !== false);
  const selected = assessment.topicIds.length
    ? published.filter(resource => assessment.topicIds.includes(resource.id))
    : published;
  const usable = selected.length ? selected : published;
  const days = Math.max(1, daysUntil(assessment.assessmentDate, now));
  const dailyMinutes = Math.max(15, Math.min(assessment.availableMinutesPerDay || 30, 60));
  const tasks: CalendarTask[] = [];

  for (let day = 0; day < days; day += 1) {
    const resource = usable[day % Math.max(1, usable.length)];
    const kinds: CalendarTaskKind[] = day === 0
      ? ['prerequisite', 'lesson']
      : day === days - 1
        ? ['retrieval', 'transfer']
        : ['guided_practice', 'independent_practice'];
    let used = 0;
    for (const kind of kinds) {
      const minutes = kind === 'prerequisite' || kind === 'retrieval' ? 10 : 15;
      if (used + minutes > dailyMinutes) continue;
      tasks.push({
        id: `${assessment.id}:${dateAfter(now, day)}:${kind}`,
        assessmentId: assessment.id,
        date: dateAfter(now, day),
        kind,
        title: taskTitle(kind, resource, language),
        reason: taskReason(kind, resource, language),
        minutes,
        href: taskHref(kind, resource),
        resourceId: resource?.id,
        status: 'planned',
      });
      used += minutes;
    }
  }
  return tasks;
}

export function preserveTaskStatus(previous: CalendarTask[], next: CalendarTask[]): CalendarTask[] {
  const statuses = new Map(previous.map(task => [task.id, task.status]));
  return next.map(task => ({ ...task, status: statuses.get(task.id) ?? task.status }));
}

export function rescheduleMissedTasks(tasks: CalendarTask[], today = new Date()): CalendarTask[] {
  const todayKey = dateAfter(today, 0);
  const next = [...tasks];
  const dailyMinutes = new Map<string, number>();
  tasks.filter(task => task.status === 'planned' && task.date >= todayKey).forEach(task => dailyMinutes.set(task.date, (dailyMinutes.get(task.date) ?? 0) + task.minutes));
  tasks.filter(task => task.status === 'planned' && task.date < todayKey).forEach(task => {
    const index = next.findIndex(item => item.id === task.id);
    if (index >= 0) next[index] = { ...task, status: 'missed' };
    let offset = 0;
    let target = todayKey;
    while ((dailyMinutes.get(target) ?? 0) + task.minutes > 60) {
      offset += 1;
      target = dateAfter(today, offset);
    }
    dailyMinutes.set(target, (dailyMinutes.get(target) ?? 0) + task.minutes);
    next.push({ ...task, id: `${task.id}:rescheduled:${target}`, date: target, status: 'planned', reason: `${task.reason} · ${task.kind === 'transfer' ? 'Transfer' : 'Rescheduled after a missed session.'}` });
  });
  return next;
}

export function rebalanceDailyWorkload(tasks: CalendarTask[], dailyLimit = 60): CalendarTask[] {
  const result: CalendarTask[] = [];
  const totals = new Map<string, number>();
  for (const task of tasks) {
    let date = task.date;
    let offset = 0;
    while ((totals.get(date) ?? 0) + task.minutes > dailyLimit && offset < 30) {
      offset += 1;
      const [year, month, day] = date.split('-').map(Number);
      const nextDate = new Date(year, month - 1, day);
      nextDate.setDate(nextDate.getDate() + 1);
      date = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}-${String(nextDate.getDate()).padStart(2, '0')}`;
    }
    totals.set(date, (totals.get(date) ?? 0) + task.minutes);
    result.push(date === task.date ? task : { ...task, id: `${task.id}:balanced:${date}`, date, reason: `${task.reason} · Scheduled around other assessments.` });
  }
  return result;
}

export function createAssessment(input: Omit<CalendarAssessment, 'id' | 'createdAt'>, now = new Date()): CalendarAssessment {
  return { ...input, id: globalThis.crypto?.randomUUID?.() ?? uuidFallback(now.getTime()), createdAt: now.toISOString() };
}
