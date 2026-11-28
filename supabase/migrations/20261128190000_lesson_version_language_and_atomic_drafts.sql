-- F.05 preparation only. Do not apply to live staging or production without
-- explicit authorization and a reviewed duplicate report.

ALTER TABLE public.topic_lesson_versions
  ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'fr',
  ADD COLUMN IF NOT EXISTS rejection_reason text;

ALTER TABLE public.topic_lesson_versions
  DROP CONSTRAINT IF EXISTS topic_lesson_versions_language_check;

ALTER TABLE public.topic_lesson_versions
  ADD CONSTRAINT topic_lesson_versions_language_check
  CHECK (language IN ('fr', 'en'));

-- Fail closed rather than deleting or rewriting historical records. The
-- migration must be reviewed after this report identifies any conflicts.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.topic_lesson_versions
    WHERE status IN ('draft', 'validated')
    GROUP BY topic_id, language
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'F.05 duplicate active lesson versions exist; resolve with owner authorization before adding the atomic index';
  END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS topic_lesson_versions_one_active_per_topic_language
  ON public.topic_lesson_versions(topic_id, language)
  WHERE status IN ('draft', 'validated');

COMMENT ON INDEX public.topic_lesson_versions_one_active_per_topic_language IS
  'F.05 atomic protection: at most one draft or validated version per topic and language; published and rejected history remains allowed.';
