import { learnerStorageKey } from '@/features/family/profileRuntime';
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

export type LessonResumeCheckpoint<T = unknown> = {
  versionKey: string;
  index: number;
  state?: T;
};

/**
 * Persists the student's position within a lesson so they resume where they left off.
 *
 * - localStorage is written synchronously for instant / offline resume on the same device.
 * - A `lesson_in_progress` row in `user_learning_progress` mirrors it for cross-device resume.
 *   We reuse `last_watched_position_seconds` to store the card index (no schema change).
 * - The row is deleted on completion (and on replay) so a finished lesson restarts from card 0.
 *
 * Note: there is no unique constraint on (user_id, topic_id, progress_type), so we avoid
 * upsert/onConflict (unreliable in supabase-js for non-PK columns) and keep the row id in a ref.
 */
const storageKey = (topicId: string, learnerId: string | undefined, suffix = '') => learnerStorageKey(`stuwy:lesson-pos:${topicId}${suffix}`, learnerId);
const checkpointStorageKey = (topicId: string, learnerId: string | undefined, suffix = '') => learnerStorageKey(`stuwy:lesson-checkpoint:${topicId}${suffix}`, learnerId);

/**
 * @param opts.keySuffix  namespaces the localStorage key (e.g. per level `:lvl2`).
 * @param opts.dbEnabled  when false, resume is localStorage-only — used for per-level
 *   sessions so multiple levels of one topic don't collide on the single
 *   `lesson_in_progress` DB row (the path's useLessonLevelProgress owns DB state).
 */
export function useLessonResume(
  topicId: string,
  userId: string | undefined,
  maxIndex: number,
  opts?: { keySuffix?: string; dbEnabled?: boolean; versionKey?: string },
) {
  const keySuffix = opts?.keySuffix ?? '';
  const dbEnabled = opts?.dbEnabled !== false;
  const [restoredIndex, setRestoredIndex] = useState<number | null>(null);
  // Anonymous/read-only renders must remain synchronous: teacher previews and
  // static player tests do not need a database round trip before displaying.
  const [ready, setReady] = useState(!userId || opts?.dbEnabled === false);
  const [restoredCheckpoint, setRestoredCheckpoint] = useState<LessonResumeCheckpoint | null>(null);
  const rowIdRef = useRef<string | null>(null);

  // Restore once, when the topic/user are known.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let idx: number | null = null;

      try {
        const ls = localStorage.getItem(storageKey(topicId, userId, keySuffix));
        if (ls != null) {
          const n = parseInt(ls, 10);
          if (!Number.isNaN(n)) idx = n;
        }
        const checkpoint = localStorage.getItem(checkpointStorageKey(topicId, userId, keySuffix));
        if (checkpoint) {
          const parsed = JSON.parse(checkpoint) as LessonResumeCheckpoint;
          if (parsed?.versionKey === opts?.versionKey && Number.isInteger(parsed.index) && parsed.index >= 0 && parsed.index <= maxIndex) {
            setRestoredCheckpoint(parsed);
            if (idx == null) idx = parsed.index;
          }
        }
      } catch { /* ignore */ }

      if (userId && dbEnabled) {
        try {
          const { data } = await supabase
            .from('user_learning_progress')
            .select('id, last_watched_position_seconds')
            .eq('user_id', userId)
            .eq('topic_id', topicId)
            .eq('progress_type', 'lesson_in_progress')
            .maybeSingle();
          if (data) {
            rowIdRef.current = data.id;
            const dbIdx = Math.round(data.last_watched_position_seconds ?? 0);
            if (!Number.isNaN(dbIdx)) idx = dbIdx; // DB is source of truth when present
          }
        } catch { /* ignore */ }
      }

      if (cancelled) return;
      if (idx != null && idx > 0 && idx <= maxIndex) setRestoredIndex(idx);
      setReady(true);
    })();
    return () => { cancelled = true; };
    // maxIndex intentionally excluded: we restore once on mount, then clamp at apply time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topicId, userId]);

  const save = useCallback((index: number, percentage: number) => {
    try { localStorage.setItem(storageKey(topicId, userId, keySuffix), String(index)); } catch { /* ignore */ }
    if (!userId || !dbEnabled) return;
    void (async () => {
      try {
        if (rowIdRef.current) {
          await supabase
            .from('user_learning_progress')
            .update({ last_watched_position_seconds: index, progress_percentage: percentage })
            .eq('id', rowIdRef.current);
        } else {
          const { data, error } = await supabase
            .from('user_learning_progress')
            .insert({
              user_id: userId,
              topic_id: topicId,
              progress_type: 'lesson_in_progress',
              last_watched_position_seconds: index,
              progress_percentage: percentage,
            })
            .select('id')
            .maybeSingle();
          if (data) rowIdRef.current = data.id;
          else if (error) {
            const { data: existing } = await supabase.from('user_learning_progress')
              .select('id')
              .eq('user_id', userId)
              .eq('topic_id', topicId)
              .eq('progress_type', 'lesson_in_progress')
              .order('updated_at', { ascending: false })
              .limit(1)
              .maybeSingle();
            if (existing) rowIdRef.current = existing.id;
          }
        }
      } catch { /* ignore */ }
    })();
  }, [topicId, userId, keySuffix, dbEnabled]);

  const clear = useCallback(() => {
    try { localStorage.removeItem(storageKey(topicId, userId, keySuffix)); } catch { /* ignore */ }
    try { localStorage.removeItem(checkpointStorageKey(topicId, userId, keySuffix)); } catch { /* ignore */ }
    if (userId && dbEnabled && rowIdRef.current) {
      const id = rowIdRef.current;
      rowIdRef.current = null;
      void supabase.from('user_learning_progress').delete().eq('id', id);
    }
  }, [topicId, userId, keySuffix, dbEnabled]);

  const saveCheckpoint = useCallback((checkpoint: LessonResumeCheckpoint) => {
    if (!opts?.versionKey || !Number.isInteger(checkpoint.index)) return;
    try { localStorage.setItem(checkpointStorageKey(topicId, userId, keySuffix), JSON.stringify(checkpoint)); } catch { /* ignore */ }
  }, [topicId, userId, keySuffix, opts?.versionKey]);

  return { restoredIndex, restoredCheckpoint, ready, save, saveCheckpoint, clear };
}
