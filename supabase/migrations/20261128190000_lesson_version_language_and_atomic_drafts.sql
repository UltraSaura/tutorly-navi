-- F.05 preparation only. Do not apply to live staging or production without
-- explicit authorization and a reviewed duplicate report.

ALTER TABLE public.topic_lesson_versions
  ADD COLUMN IF NOT EXISTS language text,
  ADD COLUMN IF NOT EXISTS rejection_reason text,
  ADD COLUMN IF NOT EXISTS pedagogical_approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS pedagogical_approved_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS pedagogical_approval_notes text;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.topic_lesson_versions WHERE language IS NULL) THEN
    RAISE EXCEPTION 'Historical lesson versions require an owner-reviewed language backfill before F.05 constraints can be applied';
  END IF;
END;
$$;

ALTER TABLE public.topic_lesson_versions
  ALTER COLUMN language SET DEFAULT 'fr',
  ALTER COLUMN language SET NOT NULL;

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

-- Existing historical rows have no reliable language metadata. Review and
-- amend the backfill policy before applying this migration; no language is
-- inferred from learner-facing lesson text here.
COMMENT ON COLUMN public.topic_lesson_versions.language IS
  'Teacher-selected language; historical rows require reviewed backfill before this migration is applied.';

CREATE OR REPLACE FUNCTION public.publish_topic_lesson_version(
  p_version_id uuid,
  p_topic_id uuid,
  p_confirm boolean DEFAULT false
)
RETURNS public.topic_lesson_versions
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, auth
AS $$
DECLARE
  version_row public.topic_lesson_versions;
  published_row public.topic_lesson_versions;
BEGIN
  IF NOT p_confirm THEN
    RAISE EXCEPTION 'Explicit confirmation is required to publish a lesson version' USING ERRCODE = '42501';
  END IF;
  IF NOT public.has_admin_permission(auth.uid(), 'content.publish') THEN
    RAISE EXCEPTION 'Only administrators with content publishing permission can publish lesson versions' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO version_row FROM public.topic_lesson_versions
    WHERE id = p_version_id AND topic_id = p_topic_id AND status = 'validated' FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Only a validated version for the intended topic can be published' USING ERRCODE = '23514';
  END IF;
  IF version_row.pedagogical_approved_at IS NULL OR version_row.pedagogical_approved_by IS NULL THEN
    RAISE EXCEPTION 'Explicit pedagogical approval is required before publication' USING ERRCODE = '42501';
  END IF;
  UPDATE public.topics SET lesson_content = version_row.lesson_content, updated_at = now() WHERE id = p_topic_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Target topic was not found or is not writable' USING ERRCODE = '42501'; END IF;
  UPDATE public.topic_lesson_versions SET status = 'published', published_at = now(), published_by = auth.uid(), updated_at = now()
    WHERE id = p_version_id RETURNING * INTO published_row;
  RETURN published_row;
END;
$$;

REVOKE ALL ON FUNCTION public.publish_topic_lesson_version(uuid, uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.publish_topic_lesson_version(uuid, uuid, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.approve_topic_lesson_version(
  p_version_id uuid,
  p_notes text DEFAULT NULL
)
RETURNS public.topic_lesson_versions
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, auth
AS $$
DECLARE approved_row public.topic_lesson_versions;
BEGIN
  IF NOT public.has_admin_permission(auth.uid(), 'content.write') THEN
    RAISE EXCEPTION 'Only authorized content reviewers can record pedagogical approval' USING ERRCODE = '42501';
  END IF;
  UPDATE public.topic_lesson_versions
  SET pedagogical_approved_at = now(), pedagogical_approved_by = auth.uid(),
      pedagogical_approval_notes = NULLIF(left(trim(p_notes), 1000), ''), updated_at = now()
  WHERE id = p_version_id AND status = 'validated'
  RETURNING * INTO approved_row;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Only a technically validated version can receive pedagogical approval' USING ERRCODE = '23514';
  END IF;
  RETURN approved_row;
END;
$$;

REVOKE ALL ON FUNCTION public.approve_topic_lesson_version(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_topic_lesson_version(uuid, text) TO authenticated;
