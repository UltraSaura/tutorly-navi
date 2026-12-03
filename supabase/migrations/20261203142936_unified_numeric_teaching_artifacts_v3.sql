-- Prepared additively. Apply only after the normal staging backup and owner authorization.
-- Existing v1 multiplication and v2 fraction rows and validators remain unchanged.
CREATE OR REPLACE FUNCTION public.validate_unified_fraction_teaching_library_row(
  p_artifact JSONB, p_signature TEXT, p_country TEXT, p_curriculum TEXT, p_curriculum_version TEXT,
  p_grade TEXT, p_language TEXT, p_objective_id TEXT, p_objective TEXT, p_method TEXT,
  p_convention TEXT, p_difficulty TEXT, p_schema_version TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  canonical JSONB; metadata JSONB; left_fraction JSONB; right_fraction JSONB;
  ln INTEGER; ld INTEGER; rn INTEGER; rd INTEGER; target INTEGER; total INTEGER; common INTEGER; divisor INTEGER;
  left_equivalent INTEGER; right_equivalent INTEGER; result_expression TEXT; event_text TEXT;
  expr TEXT; refs TEXT[] := ARRAY[]::TEXT[]; event JSONB; ref TEXT;
BEGIN
  IF jsonb_typeof(p_artifact) <> 'object' OR p_artifact->>'schemaVersion' <> 'stuwy.unified-teaching.v2'
    OR p_schema_version <> 'stuwy.unified-teaching.v2' OR p_artifact->>'authoredWith' <> 'ChatGPT'
    OR NULLIF(p_artifact->>'artifactId','') IS NULL THEN RAISE EXCEPTION 'Invalid UnifiedFractionTeachingArtifact header' USING ERRCODE='23514'; END IF;
  metadata := p_artifact->'metadata';
  IF jsonb_typeof(metadata) <> 'object' OR metadata->>'countryCode' IS DISTINCT FROM p_country
    OR metadata->>'curriculum' IS DISTINCT FROM p_curriculum OR metadata->>'curriculumVersion' IS DISTINCT FROM p_curriculum_version
    OR metadata->>'schoolLevel' IS DISTINCT FROM p_grade OR metadata->>'language' IS DISTINCT FROM p_language
    OR COALESCE(metadata->>'objectiveId','') IS DISTINCT FROM p_objective_id OR metadata->>'learningObjective' IS DISTINCT FROM p_objective
    OR metadata->>'teachingMethod' IS DISTINCT FROM p_method OR metadata->>'mathematicalConvention' IS DISTINCT FROM p_convention
    OR metadata->>'difficultyBand' IS DISTINCT FROM p_difficulty OR p_language NOT IN ('fr','en') OR p_objective_id=''
    OR NOT EXISTS (SELECT 1 FROM public.objectives o WHERE o.id::TEXT=p_objective_id OR o.id_new::TEXT=p_objective_id) THEN
    RAISE EXCEPTION 'Fraction artifact educational metadata or objective is invalid' USING ERRCODE='23514';
  END IF;
  canonical:=p_artifact->'canonicalExample'; left_fraction:=canonical->'left'; right_fraction:=canonical->'right';
  IF canonical->>'operation'<>'fraction-addition' OR jsonb_typeof(left_fraction)<>'object' OR jsonb_typeof(right_fraction)<>'object' THEN RAISE EXCEPTION 'Unsupported fraction example' USING ERRCODE='23514'; END IF;
  ln:=(left_fraction->>'numerator')::INTEGER; ld:=(left_fraction->>'denominator')::INTEGER;
  rn:=(right_fraction->>'numerator')::INTEGER; rd:=(right_fraction->>'denominator')::INTEGER; target:=(canonical->>'targetDenominator')::INTEGER;
  IF ln<0 OR rn<0 OR ld<1 OR rd<1 OR target<1 OR ln>ld OR rn>rd OR target%ld<>0 OR target%rd<>0 OR target>12 THEN RAISE EXCEPTION 'Fraction operands or target denominator are unsupported' USING ERRCODE='23514'; END IF;
  expr:=ln::TEXT||'/'||ld::TEXT||' + '||rn::TEXT||'/'||rd::TEXT;
  IF canonical->>'expression' IS DISTINCT FROM expr OR p_signature IS DISTINCT FROM 'fraction-v2:'||lower(regexp_replace(expr,'\s','','g')) THEN RAISE EXCEPTION 'Fraction expression or signature does not match canonical operands' USING ERRCODE='23514'; END IF;
  left_equivalent:=ln*(target/ld); right_equivalent:=rn*(target/rd); total:=left_equivalent+right_equivalent;
  common:=abs(total); divisor:=target;
  IF common=0 THEN result_expression:='0/1';
  ELSE
    WHILE common<>0 LOOP target:=divisor; divisor:=common; common:=mod(target,divisor); END LOOP;
    result_expression:=(total/divisor)::TEXT||'/'||(target/divisor)::TEXT;
  END IF;
  IF p_artifact->>'artifactId' IS NULL THEN RAISE EXCEPTION 'Fraction artifact ID required' USING ERRCODE='23514'; END IF;
  IF jsonb_typeof(p_artifact->'events')<>'array' OR jsonb_array_length(p_artifact->'events')<>4 THEN RAISE EXCEPTION 'Fraction artifact requires four deterministic events' USING ERRCODE='23514'; END IF;
  FOR event IN SELECT value FROM jsonb_array_elements(p_artifact->'events') LOOP
    ref:=event->>'eventRef';
    IF ref IS NULL OR ref=ANY(refs) OR NULLIF(event->>'explanation','') IS NULL OR COALESCE(event::TEXT,'')~*'(\m(undefined|null|NaN)\M|\{\{[^}]+\}\}|\$\{[^}]+\})' THEN RAISE EXCEPTION 'Invalid fraction teaching event' USING ERRCODE='23514'; END IF;
    refs:=array_append(refs,ref);
    IF ref IN ('fraction:equivalence','fraction:addition') AND NULLIF(event->>'question','') IS NULL THEN RAISE EXCEPTION 'Fraction checkpoint question is required' USING ERRCODE='23514'; END IF;
  END LOOP;
  IF NOT ('fraction:intro'=ANY(refs)) OR NOT ('fraction:equivalence'=ANY(refs)) OR NOT ('fraction:addition'=ANY(refs)) OR NOT ('fraction:complete'=ANY(refs)) THEN RAISE EXCEPTION 'Fraction event sequence is incomplete' USING ERRCODE='23514'; END IF;
  SELECT string_agg(value::TEXT,' ') INTO event_text FROM jsonb_array_elements(p_artifact->'events') WHERE value->>'eventRef'='fraction:equivalence';
  IF position(rn::TEXT||'/'||rd::TEXT IN event_text)=0 THEN RAISE EXCEPTION 'Fraction equivalence explanation does not match the original fraction' USING ERRCODE='23514'; END IF;
  SELECT string_agg(value::TEXT,' ') INTO event_text FROM jsonb_array_elements(p_artifact->'events') WHERE value->>'eventRef'='fraction:addition';
  IF position(left_equivalent::TEXT||'/'||(canonical->>'targetDenominator') IN event_text)=0
    OR position(right_equivalent::TEXT||'/'||(canonical->>'targetDenominator') IN event_text)=0
    OR position(total::TEXT||'/'||(canonical->>'targetDenominator') IN event_text)>0 THEN RAISE EXCEPTION 'Fraction addition explanation is mismatched or leaks the checkpoint result' USING ERRCODE='23514'; END IF;
  SELECT string_agg(value::TEXT,' ') INTO event_text FROM jsonb_array_elements(p_artifact->'events') WHERE value->>'eventRef'='fraction:complete';
  IF position(result_expression IN event_text)=0 THEN RAISE EXCEPTION 'Fraction completion explanation does not match the exact result' USING ERRCODE='23514'; END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.validate_unified_fraction_teaching_library_row(JSONB, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.validate_unified_numeric_teaching_library_row(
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
  op TEXT;
  expression_text TEXT;
  values_text TEXT[];
  a NUMERIC;
  b NUMERIC;
  c NUMERIC;
  result NUMERIC;
  expected_result TEXT;
  expected_expression TEXT;
  refs TEXT[] := ARRAY[]::TEXT[];
  item JSONB;
  checkpoint_event JSONB;
  checkpoint_text TEXT;
  answer_pattern TEXT;
  event_ref TEXT;
BEGIN
  IF jsonb_typeof(p_artifact) <> 'object'
    OR p_artifact->>'schemaVersion' <> 'stuwy.unified-teaching.v3'
    OR p_schema_version <> 'stuwy.unified-teaching.v3'
    OR p_artifact->>'authoredWith' <> 'ChatGPT'
    OR NULLIF(p_artifact->>'artifactId', '') IS NULL THEN
    RAISE EXCEPTION 'Invalid UnifiedNumericTeachingArtifact header' USING ERRCODE = '23514';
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
    OR p_language NOT IN ('fr', 'en') OR p_objective = '' OR p_method = '' OR p_convention = '' OR p_difficulty = ''
    OR p_objective_id = '' OR NOT EXISTS (SELECT 1 FROM public.objectives o WHERE o.id::TEXT = p_objective_id OR o.id_new::TEXT = p_objective_id) THEN
    RAISE EXCEPTION 'Numeric artifact educational metadata or curriculum objective is invalid' USING ERRCODE = '23514';
  END IF;
  canonical := p_artifact->'canonicalExample';
  op := canonical->>'operation';
  expression_text := canonical->>'expression';
  IF jsonb_typeof(canonical) <> 'object' OR jsonb_typeof(canonical->'values') <> 'array'
    OR jsonb_array_length(canonical->'values') NOT BETWEEN 1 AND 3
    OR expression_text IS NULL OR NULLIF(canonical->>'result', '') IS NULL THEN
    RAISE EXCEPTION 'Numeric canonical example is malformed' USING ERRCODE = '23514';
  END IF;
  SELECT array_agg(value ORDER BY ordinality) INTO values_text
  FROM jsonb_array_elements_text(canonical->'values') WITH ORDINALITY AS values(value, ordinality);
  IF EXISTS (SELECT 1 FROM unnest(values_text) value WHERE value !~ '^[+-]?[0-9]+([,.][0-9]{1,9})?$') THEN
    RAISE EXCEPTION 'Numeric values must use bounded exact decimal notation' USING ERRCODE = '23514';
  END IF;
  a := replace(values_text[1], ',', '.')::NUMERIC;
  IF array_length(values_text, 1) >= 2 THEN b := replace(values_text[2], ',', '.')::NUMERIC; END IF;
  IF array_length(values_text, 1) >= 3 THEN c := replace(values_text[3], ',', '.')::NUMERIC; END IF;
  IF abs(a) > 1000000000000 OR (b IS NOT NULL AND abs(b) > 1000000000000) OR (c IS NOT NULL AND abs(c) > 1000000000000) THEN
    RAISE EXCEPTION 'Numeric operands exceed supported exact bounds' USING ERRCODE = '23514';
  END IF;

  CASE op
    WHEN 'decimal-addition' THEN result := a + b; expected_expression := values_text[1] || ' + ' || values_text[2];
    WHEN 'decimal-subtraction' THEN result := a - b; expected_expression := values_text[1] || ' − ' || values_text[2];
    WHEN 'decimal-multiplication' THEN result := a * b; expected_expression := values_text[1] || ' × ' || values_text[2];
    WHEN 'decimal-division' THEN IF b = 0 THEN RAISE EXCEPTION 'Division by zero' USING ERRCODE = '23514'; END IF; result := a / b; expected_expression := values_text[1] || ' ÷ ' || values_text[2];
    WHEN 'decimal-comparison' THEN result := CASE WHEN a < b THEN -1 WHEN a > b THEN 1 ELSE 0 END; expected_expression := values_text[1] || ' ? ' || values_text[2];
    WHEN 'decimal-number-line' THEN result := a; expected_expression := 'Placer ' || values_text[1] || ' sur la droite';
    WHEN 'decimal-place-value' THEN result := a; expected_expression := values_text[1];
    WHEN 'fraction-to-decimal' THEN IF b = 0 THEN RAISE EXCEPTION 'Fraction denominator cannot be zero' USING ERRCODE = '23514'; END IF; result := a / b; expected_expression := values_text[1] || '/' || values_text[2] || ' en écriture décimale';
    WHEN 'percentage-of' THEN result := a * b / 100; expected_expression := values_text[1] || ' % de ' || values_text[2];
    WHEN 'percentage-increase' THEN result := b + (a * b / 100); expected_expression := values_text[2] || ' après augmentation de ' || values_text[1] || ' %';
    WHEN 'percentage-decrease' THEN result := b - (a * b / 100); expected_expression := values_text[2] || ' après réduction de ' || values_text[1] || ' %';
    WHEN 'part-to-percentage' THEN IF b = 0 THEN RAISE EXCEPTION 'Whole cannot be zero' USING ERRCODE = '23514'; END IF; result := a / b * 100; expected_expression := values_text[1] || ' sur ' || values_text[2] || ' en pourcentage';
    WHEN 'proportion-missing' THEN IF a = 0 THEN RAISE EXCEPTION 'Proportional unit cannot be zero' USING ERRCODE = '23514'; END IF; result := b / a * c; expected_expression := values_text[1] || ' → ' || values_text[2] || ' ; ' || values_text[3] || ' → ?';
    WHEN 'unit-rate' THEN IF a = 0 THEN RAISE EXCEPTION 'Unit count cannot be zero' USING ERRCODE = '23514'; END IF; result := b / a; expected_expression := values_text[2] || ' ÷ ' || values_text[1] || ' pour une unité';
    ELSE RAISE EXCEPTION 'Unsupported numeric task operation' USING ERRCODE = '23514';
  END CASE;
  IF expression_text IS DISTINCT FROM expected_expression THEN RAISE EXCEPTION 'Numeric expression does not match canonical operands' USING ERRCODE = '23514'; END IF;
  IF op = 'decimal-comparison' THEN
    expected_result := result::INTEGER::TEXT;
  ELSE
    expected_result := replace(trim_scale(result)::TEXT, '.', ',');
  END IF;
  IF canonical->>'result' IS DISTINCT FROM expected_result THEN RAISE EXCEPTION 'Numeric result does not match exact deterministic arithmetic' USING ERRCODE = '23514'; END IF;
  IF p_signature <> 'numeric-v3:' || op || ':' || array_to_string(values_text, '|') THEN RAISE EXCEPTION 'Numeric artifact signature does not match canonical operands' USING ERRCODE = '23514'; END IF;

  IF jsonb_typeof(p_artifact->'events') <> 'array' OR jsonb_array_length(p_artifact->'events') <> 4 THEN
    RAISE EXCEPTION 'Numeric artifact must contain the complete four-event teaching sequence' USING ERRCODE = '23514';
  END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(p_artifact->'events') LOOP
    event_ref := item->>'eventRef';
    IF event_ref IS NULL OR event_ref = ANY(refs) OR NULLIF(item->>'explanation', '') IS NULL
      OR COALESCE(item::TEXT, '') ~* '(\m(undefined|null|NaN)\M|\{\{[^}]+\}\}|\$\{[^}]+\})' THEN
      RAISE EXCEPTION 'Duplicate, incomplete or unresolved numeric teaching event' USING ERRCODE = '23514';
    END IF;
    refs := array_append(refs, event_ref);
    IF event_ref = 'number:checkpoint' AND NULLIF(item->>'question','') IS NULL THEN
      RAISE EXCEPTION 'Numeric checkpoint question is required' USING ERRCODE = '23514';
    END IF;
    IF event_ref = 'number:checkpoint' THEN checkpoint_event := item; END IF;
  END LOOP;
  IF NOT ('number:intro' = ANY(refs)) OR NOT ('number:checkpoint' = ANY(refs))
    OR NOT ('number:verify' = ANY(refs)) OR NOT ('number:complete' = ANY(refs)) THEN
    RAISE EXCEPTION 'Numeric artifact event references do not match the required deterministic sequence' USING ERRCODE = '23514';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_artifact->'events') event
    WHERE event->>'eventRef' = 'number:complete' AND position(canonical->>'result' IN event->>'explanation') > 0
  ) THEN RAISE EXCEPTION 'Completion explanation must state the validated result' USING ERRCODE = '23514'; END IF;
  IF result IS DISTINCT FROM a AND result IS DISTINCT FROM b AND (c IS NULL OR result IS DISTINCT FROM c) THEN
    SELECT concat_ws(' ', checkpoint_event->>'explanation', checkpoint_event->>'question',
      (SELECT string_agg(value, ' ') FROM jsonb_array_elements_text(COALESCE(checkpoint_event->'hints', '[]'::jsonb))),
      checkpoint_event->'visualAid'->>'description') INTO checkpoint_text;
    answer_pattern := replace(canonical->>'result', '.', '[.]');
    IF checkpoint_text ~* ('(^|[^[:alnum:]])' || answer_pattern || '([^[:alnum:]]|$)') THEN
      RAISE EXCEPTION 'Numeric checkpoint discloses its expected answer before the student responds' USING ERRCODE = '23514';
    END IF;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.validate_unified_numeric_teaching_library_row(JSONB, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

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
    IF NEW.artifact_schema_version = 'stuwy.unified-teaching.v2' THEN
      PERFORM public.validate_unified_fraction_teaching_library_row(
        NEW.artifact, NEW.example_signature, NEW.country_code, NEW.curriculum_key,
        NEW.curriculum_version, NEW.grade_level, NEW.language, NEW.learning_objective_id,
        NEW.learning_objective, NEW.teaching_method, NEW.mathematical_convention,
        NEW.difficulty_band, NEW.artifact_schema_version
      );
    ELSIF NEW.artifact_schema_version = 'stuwy.unified-teaching.v3' THEN
      PERFORM public.validate_unified_numeric_teaching_library_row(
        NEW.artifact, NEW.example_signature, NEW.country_code, NEW.curriculum_key,
        NEW.curriculum_version, NEW.grade_level, NEW.language, NEW.learning_objective_id,
        NEW.learning_objective, NEW.teaching_method, NEW.mathematical_convention,
        NEW.difficulty_band, NEW.artifact_schema_version
      );
    ELSE
      PERFORM public.validate_unified_teaching_library_row(
        NEW.artifact, NEW.example_signature, NEW.country_code, NEW.curriculum_key,
        NEW.curriculum_version, NEW.grade_level, NEW.language, NEW.learning_objective_id,
        NEW.learning_objective, NEW.teaching_method, NEW.mathematical_convention,
        NEW.difficulty_band, NEW.artifact_schema_version
      );
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.artifact IS DISTINCT FROM OLD.artifact THEN
    IF NOT public.has_admin_permission(auth.uid(), 'content.write') THEN RAISE EXCEPTION 'Content write permission is required to edit reusable examples' USING ERRCODE = '42501'; END IF;
    IF NEW.validation_status = 'approved' THEN RAISE EXCEPTION 'Edited content must be re-reviewed' USING ERRCODE = '42501'; END IF;
    NEW.validation_status := 'technical_validated'; NEW.pedagogical_approved_at := NULL; NEW.pedagogical_approved_by := NULL;
  END IF;
  IF TG_OP = 'UPDATE' AND (
    NEW.example_signature IS DISTINCT FROM OLD.example_signature OR NEW.exercise_family IS DISTINCT FROM OLD.exercise_family
    OR NEW.teaching_method IS DISTINCT FROM OLD.teaching_method OR NEW.country_code IS DISTINCT FROM OLD.country_code
    OR NEW.curriculum_key IS DISTINCT FROM OLD.curriculum_key OR NEW.curriculum_version IS DISTINCT FROM OLD.curriculum_version
    OR NEW.grade_level IS DISTINCT FROM OLD.grade_level OR NEW.language IS DISTINCT FROM OLD.language
    OR NEW.learning_objective_id IS DISTINCT FROM OLD.learning_objective_id OR NEW.learning_objective IS DISTINCT FROM OLD.learning_objective
    OR NEW.mathematical_convention IS DISTINCT FROM OLD.mathematical_convention OR NEW.difficulty_band IS DISTINCT FROM OLD.difficulty_band
    OR NEW.artifact_schema_version IS DISTINCT FROM OLD.artifact_schema_version OR NEW.artifact_kind IS DISTINCT FROM OLD.artifact_kind
  ) THEN
    IF NEW.validation_status = 'approved' THEN RAISE EXCEPTION 'Changed metadata must be re-reviewed' USING ERRCODE = '42501'; END IF;
    NEW.validation_status := 'technical_validated'; NEW.pedagogical_approved_at := NULL; NEW.pedagogical_approved_by := NULL;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.validation_status IS DISTINCT FROM OLD.validation_status THEN
    IF NEW.validation_status = 'approved' THEN
      IF NOT public.has_admin_permission(auth.uid(), 'content.publish') OR NEW.pedagogical_approved_at IS NULL OR NEW.pedagogical_approved_by IS DISTINCT FROM auth.uid() THEN
        RAISE EXCEPTION 'Pedagogical approval permission and reviewer identity are required' USING ERRCODE = '42501';
      END IF;
    ELSIF NEW.validation_status IN ('rejected','inactive') AND NOT public.has_admin_permission(auth.uid(), 'content.write') THEN
      RAISE EXCEPTION 'Content write permission is required to reject or deactivate examples' USING ERRCODE = '42501';
    END IF;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.validation_status = 'approved'
    AND (NEW.pedagogical_approved_at IS DISTINCT FROM OLD.pedagogical_approved_at OR NEW.pedagogical_approved_by IS DISTINCT FROM OLD.pedagogical_approved_by)
    AND (NOT public.has_admin_permission(auth.uid(), 'content.publish') OR NEW.pedagogical_approved_by IS DISTINCT FROM auth.uid()) THEN
    RAISE EXCEPTION 'Only the authorized reviewer can approve pedagogical content' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'UPDATE' AND NOT public.has_admin_permission(auth.uid(), 'content.write') AND (
    NEW.example_signature IS DISTINCT FROM OLD.example_signature OR NEW.exercise_family IS DISTINCT FROM OLD.exercise_family
    OR NEW.teaching_method IS DISTINCT FROM OLD.teaching_method OR NEW.country_code IS DISTINCT FROM OLD.country_code
    OR NEW.curriculum_key IS DISTINCT FROM OLD.curriculum_key OR NEW.curriculum_version IS DISTINCT FROM OLD.curriculum_version
    OR NEW.grade_level IS DISTINCT FROM OLD.grade_level OR NEW.language IS DISTINCT FROM OLD.language
    OR NEW.learning_objective_id IS DISTINCT FROM OLD.learning_objective_id OR NEW.learning_objective IS DISTINCT FROM OLD.learning_objective
    OR NEW.mathematical_convention IS DISTINCT FROM OLD.mathematical_convention OR NEW.difficulty_band IS DISTINCT FROM OLD.difficulty_band
    OR NEW.artifact_schema_version IS DISTINCT FROM OLD.artifact_schema_version OR NEW.artifact_kind IS DISTINCT FROM OLD.artifact_kind
    OR NEW.artifact IS DISTINCT FROM OLD.artifact OR NEW.quality_score IS DISTINCT FROM OLD.quality_score OR NEW.usage_count IS DISTINCT FROM OLD.usage_count
  ) THEN RAISE EXCEPTION 'Pedagogical approval permission cannot edit content or library metadata' USING ERRCODE = '42501'; END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_pedagogical_example_library_update() FROM PUBLIC, anon, authenticated;
