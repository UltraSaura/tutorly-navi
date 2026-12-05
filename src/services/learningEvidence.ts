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
  /** Stable client-side identity for one logical outcome across retries/reloads. */
  dedupeKey?: string;
  metadata?: Record<string, unknown>;
};

export type LearningEvidenceSummary = {
  exposedObjectiveIds: string[];
  assistedObjectiveIds: string[];
  independentObjectiveIds: string[];
  transferObjectiveIds: string[];
  reinforcementObjectiveIds: string[];
  historicalIncorrectObjectiveIds: string[];
  unresolvedObjectiveIds: string[];
  availability: 'disabled' | 'unavailable' | 'empty' | 'available';
  counts: Record<LearningEvidenceClass, number>;
};

type PersistedEvidenceEvent = Omit<LearningEvidenceInput, 'objectiveIds'> & {
  eventId: string;
  sequenceNumber: number;
  objectiveId?: string | null;
  metadata: Record<string, unknown>;
  occurredAt: string;
  dedupeKey?: string;
};

const OUTBOX_KEY = 'stuwy:learning-evidence-outbox:v2';
const MAX_OUTBOX_EVENTS = 200;
let flushPromise: Promise<void> | null = null;
let mutationPromise: Promise<void> = Promise.resolve();
let lastAuthenticatedStudentId: string | null = null;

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

function stableUuid(value: string): string {
  let a = 0x811c9dc5;
  let b = 0x9e3779b9;
  for (let i = 0; i < value.length; i += 1) {
    a = Math.imul(a ^ value.charCodeAt(i), 16777619);
    b = Math.imul(b ^ value.charCodeAt(i), 2246822519);
  }
  const hex = `${(a >>> 0).toString(16).padStart(8, '0')}${(b >>> 0).toString(16).padStart(8, '0')}${(a ^ b >>> 0).toString(16).padStart(8, '0')}${(a + b >>> 0).toString(16).padStart(8, '0')}`;
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function safeMetadata(metadata?: Record<string, unknown>): Record<string, unknown> {
  const allowed = new Set(['blockType', 'activityKind', 'attemptNumber', 'attempts', 'hintsUsed', 'hintNumber', 'disclosureCount', 'score', 'total', 'wasCorrect', 'prerequisiteId']);
  return Object.fromEntries(Object.entries(metadata ?? {}).filter(([key, value]) => allowed.has(key) && value !== undefined).slice(0, 12).map(([key, value]) => [key, typeof value === 'string' ? value.slice(0, 120) : typeof value === 'number' || typeof value === 'boolean' || value === null ? value : String(value).slice(0, 120)]));
}

function outboxKey(studentId: string): string { return `${OUTBOX_KEY}:${studentId}`; }
function sequenceKey(studentId: string, sessionId: string): string { return `${OUTBOX_KEY}:sequence:${studentId}:${sessionId}`; }

function readOutbox(studentId: string): PersistedEvidenceEvent[] {
  if (typeof localStorage === 'undefined') return [];
  try { const value = JSON.parse(localStorage.getItem(outboxKey(studentId)) ?? '[]'); return Array.isArray(value) ? value : []; } catch { return []; }
}

function writeOutbox(studentId: string, events: PersistedEvidenceEvent[]): boolean {
  if (typeof localStorage === 'undefined') return false;
  try { localStorage.setItem(outboxKey(studentId), JSON.stringify(events.slice(-MAX_OUTBOX_EVENTS))); return true; } catch { return false; }
}

function nextSequence(studentId: string, sessionId: string): number {
  if (typeof localStorage === 'undefined') return Date.now();
  try {
    const current = Number(localStorage.getItem(sequenceKey(studentId, sessionId)) ?? 0);
    const next = Number.isFinite(current) ? current + 1 : 1;
    localStorage.setItem(sequenceKey(studentId, sessionId), String(next));
    return next;
  } catch { return Date.now(); }
}

function makeEvents(input: LearningEvidenceInput): PersistedEvidenceEvent[] {
  const objectiveIds = input.objectiveIds?.length ? input.objectiveIds : [null];
  return objectiveIds.map((objectiveId) => ({
    eventId: input.dedupeKey ? stableUuid(`${input.dedupeKey}:${objectiveId ?? 'none'}`) : uuid(),
    sequenceNumber: nextSequence(input.studentId, input.sessionId),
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
    dedupeKey: input.dedupeKey,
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
  try {
    const { error } = await supabase.from('learning_interaction_events').upsert(rows(events) as never, { onConflict: 'event_id', ignoreDuplicates: true });
    return !error;
  } catch {
    return false;
  }
}

async function flushStudentEvidence(studentId: string): Promise<void> {
  const pending = readOutbox(studentId);
  if (pending.length && await insert(pending)) writeOutbox(studentId, []);
}

export async function flushLearningEvidence(studentId?: string): Promise<void> {
  if (flushPromise) return flushPromise;
  const run = mutationPromise.then(async () => {
    if (!learningEvidenceEnabled || !studentId) return;
    await flushStudentEvidence(studentId);
  });
  mutationPromise = run.then(() => undefined, () => undefined);
  flushPromise = run.finally(() => { flushPromise = null; });
  return flushPromise;
}

export type LearningEvidenceRecordResult = 'disabled' | 'persisted' | 'queued' | 'dropped';

export async function recordLearningEvidence(input: LearningEvidenceInput): Promise<LearningEvidenceRecordResult> {
  if (!learningEvidenceEnabled || !safeUuid(input.studentId)) return 'disabled';
  lastAuthenticatedStudentId = input.studentId;
  let result: LearningEvidenceRecordResult = 'queued';
  const run = mutationPromise.then(async () => {
    const events = makeEvents(input);
    const pending = readOutbox(input.studentId);
    if (await insert(events)) {
      if (pending.length) await flushStudentEvidence(input.studentId);
      result = 'persisted';
      return;
    }
    const capacity = Math.max(0, MAX_OUTBOX_EVENTS - pending.length);
    const accepted = events.slice(0, capacity);
    const stored = writeOutbox(input.studentId, [...pending, ...accepted]);
    result = stored && accepted.length === events.length ? 'queued' : 'dropped';
    if (result === 'dropped' && typeof console !== 'undefined') console.warn('[learningEvidence] Offline outbox capacity reached; evidence was not retained.');
  });
  mutationPromise = run.then(() => undefined, () => undefined);
  await run;
  return result;
}

export async function getLearningEvidenceSummary(
  studentId: string,
  topicId?: string,
  options: { objectiveId?: string; since?: string } = {},
): Promise<LearningEvidenceSummary> {
  const empty: LearningEvidenceSummary = {
    exposedObjectiveIds: [], assistedObjectiveIds: [], independentObjectiveIds: [], transferObjectiveIds: [], reinforcementObjectiveIds: [],
    historicalIncorrectObjectiveIds: [], unresolvedObjectiveIds: [], availability: learningEvidenceEnabled ? 'unavailable' : 'disabled',
    counts: { exposure: 0, demonstration: 0, guided: 0, incorrect: 0, correct: 0, hint: 0, assisted: 0, independent: 0, disclosure: 0, transfer: 0, completion: 0 },
  };
  if (!safeUuid(studentId) || !learningEvidenceEnabled) return empty;
  let query = supabase.from('learning_interaction_events').select('objective_id,evidence_class,event_kind,occurred_at').eq('student_id', studentId);
  if (topicId) query = query.eq('topic_id', topicId);
  if (options.objectiveId) query = query.eq('objective_id', options.objectiveId);
  if (options.since) query = query.gte('occurred_at', options.since);
  const { data, error } = await query;
  if (error) return empty;
  if (!data?.length) return { ...empty, availability: 'empty' };
  const ids = (className: LearningEvidenceClass) => [...new Set((data ?? []).filter((row: { evidence_class?: string; objective_id?: string | null }) => row.evidence_class === className && row.objective_id).map((row: { objective_id?: string | null }) => row.objective_id as string))];
  for (const row of data ?? []) if (row.evidence_class in empty.counts) empty.counts[row.evidence_class as LearningEvidenceClass] += 1;
  empty.exposedObjectiveIds = [...new Set([...ids('exposure'), ...ids('demonstration')])];
  empty.assistedObjectiveIds = [...new Set([...ids('guided'), ...ids('assisted')])];
  empty.independentObjectiveIds = ids('independent');
  empty.transferObjectiveIds = ids('transfer');
  const objectiveRows = new Map<string, Array<{ evidence_class?: string; occurred_at?: string }>>();
  for (const row of data ?? []) {
    if (!row.objective_id) continue;
    const list = objectiveRows.get(row.objective_id) ?? [];
    list.push(row as { evidence_class?: string; occurred_at?: string });
    objectiveRows.set(row.objective_id, list);
  }
  for (const [objectiveId, objectiveEvents] of objectiveRows) {
    const chronological = objectiveEvents.sort((a, b) => String(a.occurred_at ?? '').localeCompare(String(b.occurred_at ?? '')));
    const hadIncorrect = chronological.some((event) => event.evidence_class === 'incorrect');
    if (!hadIncorrect) continue;
    const lastResolution = [...chronological].reverse().find((event) => ['correct', 'independent', 'transfer', 'incorrect', 'assisted'].includes(event.evidence_class ?? ''))?.evidence_class;
    if (lastResolution === 'independent' || lastResolution === 'transfer' || lastResolution === 'correct') empty.historicalIncorrectObjectiveIds.push(objectiveId);
    else empty.unresolvedObjectiveIds.push(objectiveId);
  }
  empty.historicalIncorrectObjectiveIds = [...new Set(empty.historicalIncorrectObjectiveIds)];
  empty.unresolvedObjectiveIds = [...new Set(empty.unresolvedObjectiveIds)];
  empty.reinforcementObjectiveIds = [...new Set([...empty.unresolvedObjectiveIds, ...empty.assistedObjectiveIds.filter((id) => !empty.independentObjectiveIds.includes(id) && !empty.transferObjectiveIds.includes(id))])];
  empty.availability = 'available';
  return empty;
}

export function createLearningSessionId(): string { return uuid(); }

export function clearLearningEvidenceOutboxForTests(studentId = 'test-student'): void { writeOutbox(studentId, []); }

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => { if (lastAuthenticatedStudentId) void flushLearningEvidence(lastAuthenticatedStudentId); });
  window.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && lastAuthenticatedStudentId) void flushLearningEvidence(lastAuthenticatedStudentId); });
}
