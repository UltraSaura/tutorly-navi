-- F.07 resume/completion safety. This migration is intentionally prepared only;
-- it must be reviewed and applied through the normal staging migration gate.
-- Existing duplicates are a human-reviewed data issue, not silently discarded.
ALTER TABLE public.user_learning_progress
  ADD COLUMN IF NOT EXISTS lesson_version_id uuid REFERENCES public.topic_lesson_versions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS checkpoint_level_id text,
  ADD COLUMN IF NOT EXISTS checkpoint_state jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS user_learning_progress_resume_version_idx
  ON public.user_learning_progress(user_id, topic_id, lesson_version_id, checkpoint_level_id)
  WHERE progress_type = 'lesson_in_progress';

DO $$
DECLARE
  duplicate_count integer;
BEGIN
  SELECT count(*) INTO duplicate_count
  FROM (
    SELECT user_id, topic_id, progress_type
    FROM public.user_learning_progress
    WHERE topic_id IS NOT NULL
      AND progress_type IN ('lesson_in_progress', 'lesson_completed')
    GROUP BY user_id, topic_id, progress_type
    HAVING count(*) > 1
  ) duplicates;

  IF duplicate_count > 0 THEN
    RAISE EXCEPTION 'F.07 requires review of % duplicate lesson progress groups before constraints can be applied', duplicate_count;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS user_learning_progress_one_lesson_in_progress
  ON public.user_learning_progress(user_id, topic_id)
  WHERE topic_id IS NOT NULL AND progress_type = 'lesson_in_progress';

CREATE UNIQUE INDEX IF NOT EXISTS user_learning_progress_one_lesson_completed
  ON public.user_learning_progress(user_id, topic_id)
  WHERE topic_id IS NOT NULL AND progress_type = 'lesson_completed';

COMMENT ON INDEX public.user_learning_progress_one_lesson_in_progress IS
  'F.07: one resumable lesson checkpoint per authenticated student and topic.';

COMMENT ON INDEX public.user_learning_progress_one_lesson_completed IS
  'F.07: one completion record per authenticated student and topic; prevents duplicate XP counting.';
