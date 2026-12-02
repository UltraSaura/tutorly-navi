-- R02.07: shared, privacy-safe pedagogical examples.
-- Prepared additively. Apply only through the normal authorized migration process.
CREATE TABLE IF NOT EXISTS public.pedagogical_example_library (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  example_signature TEXT NOT NULL,
  exercise_family TEXT NOT NULL,
  teaching_method TEXT NOT NULL,
  country_code TEXT NOT NULL,
  curriculum_key TEXT NOT NULL,
  curriculum_version TEXT NOT NULL DEFAULT 'legacy-unknown',
  grade_level TEXT NOT NULL,
  language TEXT NOT NULL CHECK (language IN ('en', 'fr')),
  learning_objective_id TEXT NOT NULL DEFAULT '',
  learning_objective TEXT NOT NULL DEFAULT 'legacy-unknown',
  difficulty_band TEXT NOT NULL,
  mathematical_convention TEXT NOT NULL DEFAULT 'legacy-unknown',
  artifact_schema_version TEXT NOT NULL DEFAULT 'grouped-retry-practice.v1',
  artifact_kind TEXT NOT NULL DEFAULT 'grouped_retry_practice'
    CHECK (artifact_kind IN ('grouped_retry_practice', 'unified_teaching')),
  artifact JSONB NOT NULL,
  validation_status TEXT NOT NULL DEFAULT 'technical_validated'
    CHECK (validation_status IN ('technical_validated', 'approved', 'rejected', 'inactive')),
  pedagogical_approved_at TIMESTAMPTZ,
  pedagogical_approved_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  quality_score INTEGER NOT NULL DEFAULT 0,
  usage_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Upgrade-safe for a database where the original Phase 5 table already exists.
ALTER TABLE public.pedagogical_example_library ADD COLUMN IF NOT EXISTS curriculum_version TEXT NOT NULL DEFAULT 'legacy-unknown';
ALTER TABLE public.pedagogical_example_library ADD COLUMN IF NOT EXISTS learning_objective_id TEXT NOT NULL DEFAULT '';
UPDATE public.pedagogical_example_library SET learning_objective_id = '' WHERE learning_objective_id IS NULL;
ALTER TABLE public.pedagogical_example_library ALTER COLUMN learning_objective_id SET DEFAULT '';
ALTER TABLE public.pedagogical_example_library ALTER COLUMN learning_objective_id SET NOT NULL;
ALTER TABLE public.pedagogical_example_library ADD COLUMN IF NOT EXISTS learning_objective TEXT NOT NULL DEFAULT 'legacy-unknown';
ALTER TABLE public.pedagogical_example_library ADD COLUMN IF NOT EXISTS mathematical_convention TEXT NOT NULL DEFAULT 'legacy-unknown';
ALTER TABLE public.pedagogical_example_library ADD COLUMN IF NOT EXISTS artifact_schema_version TEXT NOT NULL DEFAULT 'grouped-retry-practice.v1';
ALTER TABLE public.pedagogical_example_library ADD COLUMN IF NOT EXISTS artifact_kind TEXT NOT NULL DEFAULT 'grouped_retry_practice';
ALTER TABLE public.pedagogical_example_library DROP CONSTRAINT IF EXISTS pedagogical_example_library_artifact_kind_check;
ALTER TABLE public.pedagogical_example_library ADD CONSTRAINT pedagogical_example_library_artifact_kind_check
  CHECK (artifact_kind IN ('grouped_retry_practice', 'unified_teaching'));

DO $$
DECLARE old_constraint RECORD;
BEGIN
  FOR old_constraint IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.pedagogical_example_library'::regclass
      AND contype = 'u'
      AND (
        pg_get_constraintdef(oid) LIKE 'UNIQUE (example_signature, language, grade_level, curriculum_key)%'
        OR pg_get_constraintdef(oid) LIKE 'UNIQUE (example_signature, exercise_family, teaching_method, country_code, curriculum_key, grade_level, language, difficulty_band)%'
      )
  LOOP
    EXECUTE format('ALTER TABLE public.pedagogical_example_library DROP CONSTRAINT %I', old_constraint.conname);
  END LOOP;
END;
$$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.pedagogical_example_library'::regclass AND conname = 'pedagogical_example_library_compatible_unique') THEN
    ALTER TABLE public.pedagogical_example_library ADD CONSTRAINT pedagogical_example_library_compatible_unique
      UNIQUE (example_signature, artifact_kind, artifact_schema_version, exercise_family, teaching_method,
        country_code, curriculum_key, curriculum_version, grade_level, language, learning_objective_id,
        learning_objective, mathematical_convention, difficulty_band);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS pedagogical_example_library_match_idx
  ON public.pedagogical_example_library (artifact_kind, exercise_family, country_code, curriculum_key, curriculum_version, grade_level, language, teaching_method, mathematical_convention, difficulty_band, validation_status);

ALTER TABLE public.pedagogical_example_library ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.pedagogical_example_library TO authenticated;

DROP POLICY IF EXISTS pedagogical_example_library_read ON public.pedagogical_example_library;
CREATE POLICY pedagogical_example_library_read
  ON public.pedagogical_example_library FOR SELECT TO authenticated
  USING (public.has_admin_permission(auth.uid(), 'content.read'));

DROP POLICY IF EXISTS pedagogical_example_library_review ON public.pedagogical_example_library;
CREATE POLICY pedagogical_example_library_review
  ON public.pedagogical_example_library FOR UPDATE TO authenticated
  USING (public.has_admin_permission(auth.uid(), 'content.write') OR public.has_admin_permission(auth.uid(), 'content.publish'))
  WITH CHECK (public.has_admin_permission(auth.uid(), 'content.write') OR public.has_admin_permission(auth.uid(), 'content.publish'));

DROP POLICY IF EXISTS pedagogical_example_library_import ON public.pedagogical_example_library;
CREATE POLICY pedagogical_example_library_import
  ON public.pedagogical_example_library FOR INSERT TO authenticated
  WITH CHECK (public.has_admin_permission(auth.uid(), 'content.write'));

-- Validate the authored UnifiedTeachingArtifact in PostgreSQL as a defense
-- against direct Data API writes that bypass the Admin preview validator.
CREATE OR REPLACE FUNCTION public.validate_unified_teaching_library_row(
  p_artifact JSONB,
  p_signature TEXT,
  p_country TEXT,
  p_curriculum TEXT,
  p_curriculum_version TEXT,
  p_grade TEXT,
  p_language TEXT,
  p_objective_id TEXT,
  p_objective TEXT,
  p_method TEXT,
  p_convention TEXT,
  p_difficulty TEXT,
  p_schema_version TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  canonical JSONB;
  metadata JSONB;
  expression_parts TEXT[];
  left_operand INTEGER;
  right_operand INTEGER;
  left_digits TEXT;
  right_digits TEXT;
  row_index INTEGER;
  column_index INTEGER;
  active_left INTEGER;
  active_right INTEGER;
  incoming_carry INTEGER;
  intermediate_value INTEGER;
  outgoing_carry INTEGER;
  event_value JSONB;
  event_ref TEXT;
  event_text TEXT;
  event_refs TEXT[] := ARRAY[]::TEXT[];
  expected_signature TEXT;
  required_digit_events INTEGER;
  sum_event_count INTEGER;
BEGIN
  IF jsonb_typeof(p_artifact) <> 'object'
    OR p_artifact->>'schemaVersion' <> 'stuwy.unified-teaching.v1'
    OR p_schema_version <> 'stuwy.unified-teaching.v1'
    OR p_artifact->>'authoredWith' <> 'ChatGPT'
    OR COALESCE(NULLIF(p_artifact->>'artifactId', ''), '') = '' THEN
    RAISE EXCEPTION 'Invalid UnifiedTeachingArtifact header' USING ERRCODE = '23514';
  END IF;

  metadata := p_artifact->'metadata';
  IF jsonb_typeof(metadata) <> 'object'
    OR metadata->>'countryCode' IS DISTINCT FROM p_country
    OR metadata->>'curriculum' IS DISTINCT FROM p_curriculum
    OR metadata->>'curriculumVersion' IS DISTINCT FROM p_curriculum_version
    OR metadata->>'schoolLevel' IS DISTINCT FROM p_grade
    OR metadata->>'language' IS DISTINCT FROM p_language
    OR COALESCE(metadata->>'objectiveId', '') IS DISTINCT FROM p_objective_id
    OR metadata->>'learningObjective' IS DISTINCT FROM p_objective
    OR metadata->>'teachingMethod' IS DISTINCT FROM p_method
    OR metadata->>'mathematicalConvention' IS DISTINCT FROM p_convention
    OR metadata->>'difficultyBand' IS DISTINCT FROM p_difficulty
    OR p_country = '' OR p_curriculum = '' OR p_curriculum_version = '' OR p_grade = ''
    OR p_language NOT IN ('fr', 'en') OR p_objective = '' OR p_method = '' OR p_convention = '' OR p_difficulty = '' THEN
    RAISE EXCEPTION 'UnifiedTeachingArtifact educational metadata does not match library columns' USING ERRCODE = '23514';
  END IF;
  IF p_objective_id <> '' AND NOT EXISTS (SELECT 1 FROM public.objectives objective WHERE objective.id::TEXT = p_objective_id) THEN
    RAISE EXCEPTION 'Learning objective identifier does not exist in the curriculum catalogue' USING ERRCODE = '23503';
  END IF;

  canonical := p_artifact->'canonicalExample';
  IF canonical->>'operation' <> 'multiplication' OR jsonb_typeof(canonical->'left') <> 'number' OR jsonb_typeof(canonical->'right') <> 'number' THEN
    RAISE EXCEPTION 'Unsupported UnifiedTeachingArtifact operation' USING ERRCODE = '23514';
  END IF;
  expression_parts := regexp_match(canonical->>'expression', '^\s*([0-9]+)\s*×\s*([0-9]+)\s*$');
  IF expression_parts IS NULL THEN RAISE EXCEPTION 'Unsupported canonical multiplication expression' USING ERRCODE = '23514'; END IF;
  left_operand := expression_parts[1]::INTEGER;
  right_operand := expression_parts[2]::INTEGER;
  IF (canonical->>'left')::INTEGER <> left_operand OR (canonical->>'right')::INTEGER <> right_operand THEN
    RAISE EXCEPTION 'Canonical operands do not match the expression' USING ERRCODE = '23514';
  END IF;
  expected_signature := LEAST(left_operand::TEXT, right_operand::TEXT) || '*' || GREATEST(left_operand::TEXT, right_operand::TEXT);
  IF p_signature <> expected_signature THEN RAISE EXCEPTION 'Example signature does not match canonical expression' USING ERRCODE = '23514'; END IF;
  left_digits := reverse(left_operand::TEXT);
  right_digits := reverse(right_operand::TEXT);
  required_digit_events := length(left_digits) * length(right_digits);

  IF jsonb_typeof(p_artifact->'events') <> 'array' OR jsonb_array_length(p_artifact->'events') < required_digit_events + 2 THEN
    RAISE EXCEPTION 'UnifiedTeachingArtifact event sequence is incomplete' USING ERRCODE = '23514';
  END IF;
  FOR event_value IN SELECT value FROM jsonb_array_elements(p_artifact->'events') LOOP
    event_ref := event_value->>'eventRef';
    IF event_ref IS NULL OR event_ref = ANY(event_refs) OR NULLIF(event_value->>'explanation', '') IS NULL
      OR COALESCE(event_value::TEXT, '') ~* '(undefined|null|NaN|\{\{[^}]+\}\}|\$\{[^}]+\})' THEN
      RAISE EXCEPTION 'Duplicate, incomplete or unresolved teaching event' USING ERRCODE = '23514';
    END IF;
    event_refs := array_append(event_refs, event_ref);
  END LOOP;
  IF NOT ('intro' = ANY(event_refs)) OR NOT ('complete' = ANY(event_refs)) THEN
    RAISE EXCEPTION 'Intro and completion events are required' USING ERRCODE = '23514';
  END IF;

  FOR row_index IN 0..length(right_digits) - 1 LOOP
    incoming_carry := 0;
    active_right := substr(right_digits, row_index + 1, 1)::INTEGER;
    FOR column_index IN 0..length(left_digits) - 1 LOOP
      active_left := substr(left_digits, column_index + 1, 1)::INTEGER;
      intermediate_value := active_left * active_right + incoming_carry;
      outgoing_carry := intermediate_value / 10;
      event_ref := format('multiplication:digit:row%s:column%s', row_index, column_index);
      IF NOT (event_ref = ANY(event_refs)) THEN RAISE EXCEPTION 'Missing deterministic digit event %', event_ref USING ERRCODE = '23514'; END IF;
      SELECT value INTO event_value FROM jsonb_array_elements(p_artifact->'events') WHERE value->>'eventRef' = event_ref;
      event_text := COALESCE(event_value->>'explanation', '');
      IF position(active_left::TEXT || ' × ' || active_right::TEXT IN event_text) = 0 THEN
        RAISE EXCEPTION 'Digit narration does not match active multiplication %', event_ref USING ERRCODE = '23514';
      END IF;
      IF column_index = 0 AND (NULLIF(event_value->>'question', '') IS NULL OR position(active_left::TEXT || ' × ' || active_right::TEXT IN event_value->>'question') = 0) THEN
        RAISE EXCEPTION 'Digit checkpoint question is missing or mismatched %', event_ref USING ERRCODE = '23514';
      END IF;
      IF incoming_carry > 0 AND position(format('%s + %s = %s', active_left * active_right, incoming_carry, intermediate_value) IN event_text) = 0 THEN
        RAISE EXCEPTION 'Incoming carry calculation is invalid %', event_ref USING ERRCODE = '23514';
      END IF;
      IF outgoing_carry > 0 AND event_text !~* '(retenue|report|carry)' THEN
        RAISE EXCEPTION 'Outgoing carry is not explained %', event_ref USING ERRCODE = '23514';
      END IF;
      incoming_carry := outgoing_carry;
    END LOOP;
  END LOOP;

  IF length(right_digits) > 1 THEN
    sum_event_count := (SELECT count(*) FROM unnest(event_refs) ref WHERE ref LIKE 'multiplication:sum:column%');
    IF sum_event_count < length(left_digits) + length(right_digits) - 1 OR sum_event_count > length(left_digits) + length(right_digits) THEN
      RAISE EXCEPTION 'Final partial-product addition events are incomplete' USING ERRCODE = '23514';
    END IF;
    FOR column_index IN 0..sum_event_count - 1 LOOP
      IF NOT (format('multiplication:sum:column%s', column_index) = ANY(event_refs)) THEN
        RAISE EXCEPTION 'Final addition event sequence has a missing column' USING ERRCODE = '23514';
      END IF;
    END LOOP;
  ELSE
    sum_event_count := (SELECT count(*) FROM unnest(event_refs) ref WHERE ref LIKE 'multiplication:sum:column%');
    IF sum_event_count <> 0 THEN RAISE EXCEPTION 'Single-row multiplication cannot contain final addition events' USING ERRCODE = '23514'; END IF;
  END IF;
  IF cardinality(event_refs) <> required_digit_events + 2 + sum_event_count THEN
    RAISE EXCEPTION 'Unknown or duplicate deterministic event references are present' USING ERRCODE = '23514';
  END IF;
  IF (canonical->>'left')::BIGINT * (canonical->>'right')::BIGINT > 9007199254740991 THEN
    RAISE EXCEPTION 'Unsafe integer result' USING ERRCODE = '23514';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.validate_unified_teaching_library_row(JSONB, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

-- Keep content editing and pedagogical approval distinct. Any artifact or
-- compatibility metadata change clears approval; direct writes are validated.
CREATE OR REPLACE FUNCTION public.guard_pedagogical_example_library_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NOT ((auth.jwt()->>'role') = 'service_role' AND NEW.artifact_kind = 'grouped_retry_practice')
      AND NOT public.has_admin_permission(auth.uid(), 'content.write') THEN
      RAISE EXCEPTION 'Content write permission is required to import reusable examples' USING ERRCODE = '42501';
    END IF;
    IF NEW.validation_status <> 'technical_validated' OR NEW.pedagogical_approved_at IS NOT NULL OR NEW.pedagogical_approved_by IS NOT NULL THEN
      RAISE EXCEPTION 'Imports must begin as technically validated drafts without approval' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NEW.artifact_kind = 'unified_teaching' THEN
    PERFORM public.validate_unified_teaching_library_row(
      NEW.artifact, NEW.example_signature, NEW.country_code, NEW.curriculum_key,
      NEW.curriculum_version, NEW.grade_level, NEW.language, NEW.learning_objective_id,
      NEW.learning_objective, NEW.teaching_method, NEW.mathematical_convention,
      NEW.difficulty_band, NEW.artifact_schema_version
    );
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.artifact IS DISTINCT FROM OLD.artifact THEN
    IF NOT public.has_admin_permission(auth.uid(), 'content.write') THEN
      RAISE EXCEPTION 'Content write permission is required to edit reusable examples' USING ERRCODE = '42501';
    END IF;
    IF NEW.validation_status = 'approved' THEN RAISE EXCEPTION 'Edited content must be re-reviewed' USING ERRCODE = '42501'; END IF;
    NEW.validation_status := 'technical_validated';
    NEW.pedagogical_approved_at := NULL;
    NEW.pedagogical_approved_by := NULL;
  END IF;

  IF TG_OP = 'UPDATE' AND (
    NEW.example_signature IS DISTINCT FROM OLD.example_signature
    OR NEW.exercise_family IS DISTINCT FROM OLD.exercise_family
    OR NEW.teaching_method IS DISTINCT FROM OLD.teaching_method
    OR NEW.country_code IS DISTINCT FROM OLD.country_code
    OR NEW.curriculum_key IS DISTINCT FROM OLD.curriculum_key
    OR NEW.curriculum_version IS DISTINCT FROM OLD.curriculum_version
    OR NEW.grade_level IS DISTINCT FROM OLD.grade_level
    OR NEW.language IS DISTINCT FROM OLD.language
    OR NEW.learning_objective_id IS DISTINCT FROM OLD.learning_objective_id
    OR NEW.learning_objective IS DISTINCT FROM OLD.learning_objective
    OR NEW.mathematical_convention IS DISTINCT FROM OLD.mathematical_convention
    OR NEW.difficulty_band IS DISTINCT FROM OLD.difficulty_band
    OR NEW.artifact_schema_version IS DISTINCT FROM OLD.artifact_schema_version
    OR NEW.artifact_kind IS DISTINCT FROM OLD.artifact_kind
  ) THEN
    IF NEW.validation_status = 'approved' THEN RAISE EXCEPTION 'Changed metadata must be re-reviewed' USING ERRCODE = '42501'; END IF;
    NEW.validation_status := 'technical_validated';
    NEW.pedagogical_approved_at := NULL;
    NEW.pedagogical_approved_by := NULL;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.validation_status IS DISTINCT FROM OLD.validation_status THEN
    IF NEW.validation_status = 'approved' THEN
      IF NOT public.has_admin_permission(auth.uid(), 'content.publish')
         OR NEW.pedagogical_approved_at IS NULL
         OR NEW.pedagogical_approved_by IS DISTINCT FROM auth.uid() THEN
        RAISE EXCEPTION 'Pedagogical approval permission and reviewer identity are required' USING ERRCODE = '42501';
      END IF;
    ELSIF NEW.validation_status IN ('rejected', 'inactive')
       AND NOT public.has_admin_permission(auth.uid(), 'content.write') THEN
      RAISE EXCEPTION 'Content write permission is required to reject or deactivate examples' USING ERRCODE = '42501';
    END IF;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.validation_status = 'approved'
    AND (NEW.pedagogical_approved_at IS DISTINCT FROM OLD.pedagogical_approved_at
      OR NEW.pedagogical_approved_by IS DISTINCT FROM OLD.pedagogical_approved_by)
    AND (NOT public.has_admin_permission(auth.uid(), 'content.publish') OR NEW.pedagogical_approved_by IS DISTINCT FROM auth.uid()) THEN
    RAISE EXCEPTION 'Only the authorized reviewer can approve pedagogical content' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'UPDATE' AND NOT public.has_admin_permission(auth.uid(), 'content.write')
    AND (
      NEW.example_signature IS DISTINCT FROM OLD.example_signature
      OR NEW.exercise_family IS DISTINCT FROM OLD.exercise_family
      OR NEW.teaching_method IS DISTINCT FROM OLD.teaching_method
      OR NEW.country_code IS DISTINCT FROM OLD.country_code
      OR NEW.curriculum_key IS DISTINCT FROM OLD.curriculum_key
      OR NEW.curriculum_version IS DISTINCT FROM OLD.curriculum_version
      OR NEW.grade_level IS DISTINCT FROM OLD.grade_level
      OR NEW.language IS DISTINCT FROM OLD.language
      OR NEW.learning_objective_id IS DISTINCT FROM OLD.learning_objective_id
      OR NEW.learning_objective IS DISTINCT FROM OLD.learning_objective
      OR NEW.mathematical_convention IS DISTINCT FROM OLD.mathematical_convention
      OR NEW.difficulty_band IS DISTINCT FROM OLD.difficulty_band
      OR NEW.artifact_schema_version IS DISTINCT FROM OLD.artifact_schema_version
      OR NEW.artifact_kind IS DISTINCT FROM OLD.artifact_kind
      OR NEW.artifact IS DISTINCT FROM OLD.artifact
      OR NEW.quality_score IS DISTINCT FROM OLD.quality_score
      OR NEW.usage_count IS DISTINCT FROM OLD.usage_count
  ) THEN
    RAISE EXCEPTION 'Pedagogical approval permission cannot edit content or library metadata' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_pedagogical_example_library_update ON public.pedagogical_example_library;
CREATE TRIGGER guard_pedagogical_example_library_update
  BEFORE INSERT OR UPDATE ON public.pedagogical_example_library
  FOR EACH ROW EXECUTE FUNCTION public.guard_pedagogical_example_library_update();
REVOKE ALL ON FUNCTION public.guard_pedagogical_example_library_update() FROM PUBLIC, anon, authenticated;

-- A claim row prevents two Edge Function instances from paying for the same
-- missing pedagogical family concurrently. It is service-role-only.
CREATE TABLE IF NOT EXISTS public.pedagogical_example_generation_claims (
  claim_key TEXT PRIMARY KEY,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL
);
REVOKE ALL ON public.pedagogical_example_generation_claims FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS update_pedagogical_example_library_updated_at ON public.pedagogical_example_library;
CREATE TRIGGER update_pedagogical_example_library_updated_at
  BEFORE UPDATE ON public.pedagogical_example_library
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
