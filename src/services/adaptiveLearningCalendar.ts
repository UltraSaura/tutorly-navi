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
  subjectSlug?: string | null;
  topicSlug?: string | null;
  href?: string | null;
  minutes?: number;
  masteryRatio?: number | null;
  published?: boolean;
}

export interface CalendarAssessment {
  id: string;
  title: string;
  subject: string;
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

export function daysUntil(assessmentDate: string, from = new Date()): number {
  const start = new Date(from);
  start.setHours(0, 0, 0, 0);
  const end = new Date(`${assessmentDate}T00:00:00`);
  return Math.max(0, Math.ceil((end.getTime() - start.getTime()) / 86_400_000));
}

function dateAfter(start: Date, offset: number): string {
  const date = new Date(start);
  date.setDate(date.getDate() + offset);
  return date.toISOString().slice(0, 10);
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
  return resource?.masteryRatio != null && resource.masteryRatio < 0.6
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
        href: resource?.href ?? null,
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
  const todayKey = today.toISOString().slice(0, 10);
  return tasks.map(task => task.status === 'planned' && task.date < todayKey ? { ...task, status: 'missed' } : task);
}

export function createAssessment(input: Omit<CalendarAssessment, 'id' | 'createdAt'>, now = new Date()): CalendarAssessment {
  return { ...input, id: `assessment-${now.getTime()}`, createdAt: now.toISOString() };
}
