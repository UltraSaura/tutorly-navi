import { supabase } from '@/integrations/supabase/client';

export const learningEvidenceEnabled = import.meta.env.VITE_ENABLE_LEARNING_EVIDENCE === 'true';

export type LearningEvidenceEventKind =
  | 'concept_exposure'
  | 'demonstration_viewed'
  | 'guided_completion'
  | 'incorrect_attempt'
  | 'correct_attempt'
  | 'hint_used'
  | 'assisted_success'
  | 'independent_success'
  | 'answer_disclosed'
  | 'transfer_success'
  | 'completion_check';

export type LearningEvidenceClass =
  | 'exposure'
  | 'demonstration'
  | 'guided'
  | 'incorrect'
  | 'correct'
  | 'hint'
  | 'assisted'
  | 'independent'
  | 'disclosure'
  | 'transfer'
  | 'completion';

export type LearningEvidenceInput = {
  studentId: string;
  topicId?: string | null;
  lessonVersionId?: string | null;
  sessionId: string;
  levelId?: string | null;
  blockId?: string | null;
  activityId?: string | null;
  objectiveIds?: string[];
  eventKind: LearningEvidenceEventKind;
  evidenceClass: LearningEvidenceClass;
  metadata?: Record<string, unknown>;
};

export type LearningEvidenceSummary = {
  exposedObjectiveIds: string[];
  assistedObjectiveIds: string[];
  independentObjectiveIds: string[];
  transferObjectiveIds: string[];
  reinforcementObjectiveIds: string[];
  counts: Record<LearningEvidenceClass, number>;
};

type PersistedEvidenceEvent = Omit<LearningEvidenceInput, 'objectiveIds'> & {
  eventId: string;
  sequenceNumber: number;
  objectiveId?: string | null;
  metadata: Record<string, unknown>;
  occurredAt: string;
};

const OUTBOX_KEY = 'stuwy:learning-evidence-outbox:v1';
const MAX_OUTBOX_EVENTS = 200;
let sequence = 0;
let flushPromise: Promise<void> | null = null;

function uuid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return '00000000-0000-4000-8000-' + Math.random().toString(16).slice(2).padStart(12, '0');
}

function safeText(value: unknown, max = 120): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text ? text.slice(0, max) : null;
}

function safeUuid(value: unknown): string | null {
  const text = safeText(value, 80);
  return text && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(text) ? text : null;
}

function safeMetadata(metadata?: Record<string, unknown>): Record<string, unknown> {
  const blocked = new Set(['answer', 'studentAnswer', 'student_answer', 'prompt', 'rawResponse', 'lessonText', 'email', 'name']);
  return Object.fromEntries(Object.entries(metadata ?? {}).filter(([key, value]) => !blocked.has(key) && value !== undefined).slice(0, 12).map(([key, value]) => [key, typeof value === 'string' ? value.slice(0, 120) : typeof value === 'number' || typeof value === 'boolean' || value === null ? value : String(value).slice(0, 120)]));
}

function readOutbox(): PersistedEvidenceEvent[] {
  if (typeof localStorage === 'undefined') return [];
  try { const value = JSON.parse(localStorage.getItem(OUTBOX_KEY) ?? '[]'); return Array.isArray(value) ? value : []; } catch { return []; }
}

function writeOutbox(events: PersistedEvidenceEvent[]): void {
  if (typeof localStorage === 'undefined') return;
  try { localStorage.setItem(OUTBOX_KEY, JSON.stringify(events.slice(-MAX_OUTBOX_EVENTS))); } catch { /* storage is best effort */ }
}

function makeEvents(input: LearningEvidenceInput): PersistedEvidenceEvent[] {
  const objectiveIds = input.objectiveIds?.length ? input.objectiveIds : [null];
  return objectiveIds.map((objectiveId) => ({
    eventId: uuid(),
    sequenceNumber: ++sequence,
    studentId: safeUuid(input.studentId) ?? input.studentId,
    topicId: safeUuid(input.topicId),
    lessonVersionId: safeUuid(input.lessonVersionId),
    sessionId: safeUuid(input.sessionId) ?? input.sessionId,
    levelId: safeText(input.levelId),
    blockId: safeText(input.blockId),
    activityId: safeText(input.activityId),
    objectiveId: safeUuid(objectiveId),
    eventKind: input.eventKind,
    evidenceClass: input.evidenceClass,
    metadata: safeMetadata(input.metadata),
    occurredAt: new Date().toISOString(),
  }));
}

function rows(events: PersistedEvidenceEvent[]) {
  return events.map((event) => ({
    event_id: event.eventId,
    student_id: event.studentId,
    topic_id: event.topicId,
    lesson_version_id: event.lessonVersionId,
    session_id: event.sessionId,
    sequence_number: event.sequenceNumber,
    level_id: event.levelId,
    block_id: event.blockId,
    activity_id: event.activityId,
    objective_id: event.objectiveId,
    event_kind: event.eventKind,
    evidence_class: event.evidenceClass,
    metadata: event.metadata,
    occurred_at: event.occurredAt,
  }));
}

async function insert(events: PersistedEvidenceEvent[]): Promise<boolean> {
  if (!events.length || !learningEvidenceEnabled) return true;
  const { error } = await supabase.from('learning_interaction_events').upsert(rows(events), { onConflict: 'event_id', ignoreDuplicates: true });
  return !error;
}

export async function flushLearningEvidence(): Promise<void> {
  if (flushPromise) return flushPromise;
  flushPromise = (async () => {
    const pending = readOutbox();
    if (!pending.length || !learningEvidenceEnabled) return;
    if (await insert(pending)) writeOutbox([]);
  })().finally(() => { flushPromise = null; });
  return flushPromise;
}

export async function recordLearningEvidence(input: LearningEvidenceInput): Promise<void> {
  if (!learningEvidenceEnabled || !safeUuid(input.studentId)) return;
  const events = makeEvents(input);
  const pending = readOutbox();
  if (await insert(events)) {
    if (pending.length) await flushLearningEvidence();
    return;
  }
  writeOutbox([...pending, ...events]);
}

export async function getLearningEvidenceSummary(studentId: string, topicId?: string): Promise<LearningEvidenceSummary> {
  const empty: LearningEvidenceSummary = {
    exposedObjectiveIds: [], assistedObjectiveIds: [], independentObjectiveIds: [], transferObjectiveIds: [], reinforcementObjectiveIds: [],
    counts: { exposure: 0, demonstration: 0, guided: 0, incorrect: 0, correct: 0, hint: 0, assisted: 0, independent: 0, disclosure: 0, transfer: 0, completion: 0 },
  };
  if (!safeUuid(studentId) || !learningEvidenceEnabled) return empty;
  let query = supabase.from('learning_interaction_events').select('objective_id,evidence_class,event_kind').eq('student_id', studentId);
  if (topicId) query = query.eq('topic_id', topicId);
  const { data, error } = await query;
  if (error) return empty;
  const ids = (className: LearningEvidenceClass) => [...new Set((data ?? []).filter((row: { evidence_class?: string; objective_id?: string | null }) => row.evidence_class === className && row.objective_id).map((row: { objective_id?: string | null }) => row.objective_id as string))];
  for (const row of data ?? []) if (row.evidence_class in empty.counts) empty.counts[row.evidence_class as LearningEvidenceClass] += 1;
  empty.exposedObjectiveIds = [...new Set([...ids('exposure'), ...ids('demonstration')])];
  empty.assistedObjectiveIds = [...new Set([...ids('guided'), ...ids('assisted')])];
  empty.independentObjectiveIds = ids('independent');
  empty.transferObjectiveIds = ids('transfer');
  empty.reinforcementObjectiveIds = [...new Set([...ids('incorrect'), ...empty.assistedObjectiveIds.filter((id) => !empty.independentObjectiveIds.includes(id))])];
  return empty;
}

export function createLearningSessionId(): string { return uuid(); }

export function clearLearningEvidenceOutboxForTests(): void { writeOutbox([]); }

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => { void flushLearningEvidence(); });
  window.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void flushLearningEvidence(); });
}
