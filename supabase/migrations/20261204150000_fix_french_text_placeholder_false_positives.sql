-- Prevent substring matches (for example, French "contenant" / "maintenant") from being mistaken for NaN placeholders.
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
      OR COALESCE(event_value::TEXT, '') ~* '(^|[^[:alnum:]_])(undefined|null|NaN)([^[:alnum:]_]|$)|\{\{[^}]+\}\}|\$\{[^}]+\}' THEN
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
