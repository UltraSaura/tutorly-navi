-- Additive v4 validator. Existing v1/v2/v3 artifacts keep their validators and rows.
-- Prepared for isolated replay only; do not apply to hosted StudyWiz without authorization.
CREATE OR REPLACE FUNCTION public.validate_unified_advanced_fraction_teaching_library_row(
  p_artifact JSONB, p_signature TEXT, p_country TEXT, p_curriculum TEXT, p_curriculum_version TEXT,
  p_grade TEXT, p_language TEXT, p_objective_id TEXT, p_objective TEXT, p_method TEXT,
  p_convention TEXT, p_difficulty TEXT, p_schema_version TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  canonical JSONB; metadata JSONB; op TEXT; expr TEXT; expected_expr TEXT;
  values_text TEXT[]; n1 NUMERIC; d1 NUMERIC; n2 NUMERIC; d2 NUMERIC;
  target NUMERIC; n NUMERIC; d NUMERIC; g NUMERIC; temp NUMERIC;
  expected_result TEXT; expected_answer TEXT; refs TEXT[] := ARRAY[]::TEXT[];
  event JSONB; event_ref TEXT; checkpoint_text TEXT; completion_text TEXT;
BEGIN
  IF jsonb_typeof(p_artifact) <> 'object' OR p_artifact->>'schemaVersion' <> 'stuwy.unified-teaching.v4'
    OR p_schema_version <> 'stuwy.unified-teaching.v4' OR p_artifact->>'authoredWith' <> 'ChatGPT'
    OR NULLIF(p_artifact->>'artifactId','') IS NULL THEN
    RAISE EXCEPTION 'Invalid UnifiedAdvancedFractionTeachingArtifact header' USING ERRCODE='23514';
  END IF;
  metadata := p_artifact->'metadata';
  IF jsonb_typeof(metadata) <> 'object' OR metadata->>'countryCode' IS DISTINCT FROM p_country
    OR metadata->>'curriculum' IS DISTINCT FROM p_curriculum OR metadata->>'curriculumVersion' IS DISTINCT FROM p_curriculum_version
    OR metadata->>'schoolLevel' IS DISTINCT FROM p_grade OR metadata->>'language' IS DISTINCT FROM p_language
    OR COALESCE(metadata->>'objectiveId','') IS DISTINCT FROM p_objective_id OR metadata->>'learningObjective' IS DISTINCT FROM p_objective
    OR metadata->>'teachingMethod' IS DISTINCT FROM p_method OR metadata->>'mathematicalConvention' IS DISTINCT FROM p_convention
    OR metadata->>'difficultyBand' IS DISTINCT FROM p_difficulty OR p_language NOT IN ('fr','en')
    OR p_country='' OR p_curriculum='' OR p_curriculum_version='' OR p_grade='' OR p_objective_id=''
    OR NOT EXISTS (SELECT 1 FROM public.objectives o WHERE o.id::TEXT=p_objective_id OR o.id_new::TEXT=p_objective_id) THEN
    RAISE EXCEPTION 'Fraction artifact metadata or authoritative objective is invalid' USING ERRCODE='23514';
  END IF;
  canonical := p_artifact->'canonicalExample'; op := canonical->>'operation'; expr := canonical->>'expression';
  IF jsonb_typeof(canonical)<>'object' OR jsonb_typeof(canonical->'values')<>'array' THEN
    RAISE EXCEPTION 'Fraction canonical example is malformed' USING ERRCODE='23514';
  END IF;
  SELECT array_agg(value ORDER BY ordinality) INTO values_text
  FROM jsonb_array_elements_text(canonical->'values') WITH ORDINALITY AS values(value,ordinality);
  IF EXISTS(SELECT 1 FROM unnest(values_text) v WHERE v !~ '^\d{1,5}$') THEN
    RAISE EXCEPTION 'Fraction operands must be bounded non-negative integers' USING ERRCODE='23514';
  END IF;
  IF array_length(values_text,1) NOT BETWEEN 2 AND 4 THEN RAISE EXCEPTION 'Invalid fraction operand count' USING ERRCODE='23514'; END IF;
  n1:=values_text[1]::NUMERIC; d1:=values_text[2]::NUMERIC;
  IF d1=0 THEN RAISE EXCEPTION 'Fraction denominator cannot be zero' USING ERRCODE='23514'; END IF;
  n:=n1; d:=d1; expected_answer:='';
  IF op IN ('subtraction','comparison','multiplication','division') THEN
    IF array_length(values_text,1)<>4 THEN RAISE EXCEPTION 'Binary fraction task requires four values' USING ERRCODE='23514'; END IF;
    n2:=values_text[3]::NUMERIC; d2:=values_text[4]::NUMERIC;
    IF d2=0 THEN RAISE EXCEPTION 'Fraction denominator cannot be zero' USING ERRCODE='23514'; END IF;
    IF op='subtraction' THEN n:=n1*d2-n2*d1; d:=d1*d2; expected_expr:=values_text[1]||'/'||values_text[2]||' − '||values_text[3]||'/'||values_text[4];
      IF n<0 THEN RAISE EXCEPTION 'Negative fraction difference is outside v4 support' USING ERRCODE='23514'; END IF;
    ELSIF op='multiplication' THEN n:=n1*n2; d:=d1*d2; expected_expr:=values_text[1]||'/'||values_text[2]||' × '||values_text[3]||'/'||values_text[4];
    ELSIF op='division' THEN IF n2=0 THEN RAISE EXCEPTION 'Cannot divide by zero fraction' USING ERRCODE='23514'; END IF; n:=n1*d2; d:=d1*n2; expected_expr:=values_text[1]||'/'||values_text[2]||' ÷ '||values_text[3]||'/'||values_text[4];
    ELSE n:=CASE WHEN n1*d2<n2*d1 THEN -1 WHEN n1*d2>n2*d1 THEN 1 ELSE 0 END; d:=1; expected_expr:=values_text[1]||'/'||values_text[2]||' ? '||values_text[3]||'/'||values_text[4];
    END IF;
  ELSIF op IN ('representation','simplification','number-line','improper-to-mixed') THEN
    IF array_length(values_text,1)<>2 THEN RAISE EXCEPTION 'Unary fraction task requires two values' USING ERRCODE='23514'; END IF;
    IF op='representation' THEN expected_expr:=values_text[1]||'/'||values_text[2];
    ELSIF op='simplification' THEN expected_expr:=values_text[1]||'/'||values_text[2]||' en fraction simplifiée';
    ELSIF op='number-line' THEN expected_expr:='Placer '||values_text[1]||'/'||values_text[2]||' sur la droite';
    ELSE expected_expr:=values_text[1]||'/'||values_text[2]||' en nombre mixte'; IF n1<=d1 THEN RAISE EXCEPTION 'Improper-to-mixed task requires an improper fraction' USING ERRCODE='23514'; END IF;
      expected_answer:=trunc(n1/d1)::TEXT||CASE WHEN mod(n1,d1)=0 THEN '' ELSE ' '||mod(n1,d1)::TEXT||'/'||d1::TEXT END;
    END IF;
  ELSIF op='equivalent' THEN
    IF array_length(values_text,1)<>3 THEN RAISE EXCEPTION 'Equivalent-fraction task requires three values' USING ERRCODE='23514'; END IF;
    target:=values_text[3]::NUMERIC; IF target=0 OR mod(target,d1)<>0 THEN RAISE EXCEPTION 'Target denominator must be a positive multiple of the source denominator' USING ERRCODE='23514'; END IF;
    n:=n1*(target/d1);d:=target;expected_answer:=trim_scale(n)::TEXT;expected_expr:=values_text[1]||'/'||values_text[2]||' = ?/'||values_text[3];
  ELSIF op='mixed-to-improper' THEN
    IF array_length(values_text,1)<>3 THEN RAISE EXCEPTION 'Mixed-to-improper task requires three values' USING ERRCODE='23514'; END IF;
    IF values_text[2]::NUMERIC>=values_text[3]::NUMERIC OR values_text[3]::NUMERIC=0 THEN RAISE EXCEPTION 'Invalid mixed fraction' USING ERRCODE='23514'; END IF;
    n:=n1*values_text[3]::NUMERIC+values_text[2]::NUMERIC;d:=values_text[3]::NUMERIC;expected_expr:=values_text[1]||' '||values_text[2]||'/'||values_text[3]||' en fraction impropre';
  ELSE RAISE EXCEPTION 'Unsupported v4 fraction operation' USING ERRCODE='23514'; END IF;
  IF expr IS DISTINCT FROM expected_expr OR p_signature IS DISTINCT FROM 'fraction-v4:'||op||':'||array_to_string(values_text,'|') THEN
    RAISE EXCEPTION 'Fraction expression or signature does not match canonical operands' USING ERRCODE='23514', DETAIL=format('operation=%s expression=%s expectedExpression=%s signature=%s expectedSignature=%s',op,expr,expected_expr,p_signature,'fraction-v4:'||op||':'||array_to_string(values_text,'|'));
  END IF;
  IF op='comparison' THEN expected_result:=CASE WHEN n<0 THEN '<' WHEN n>0 THEN '>' ELSE '=' END; expected_answer:=expected_result;
  ELSIF op='number-line' THEN
    expected_answer:=CASE WHEN mod(n,d)=0 THEN trunc(n/d)::TEXT ELSE trunc(n/d)::TEXT||' à '||(trunc(n/d)+1)::TEXT END;
    g:=abs(n);temp:=d;WHILE temp<>0 LOOP target:=mod(g,temp);g:=temp;temp:=target;END LOOP;IF g=0 THEN g:=1;END IF;
    n:=n/g;d:=d/g;expected_result:=CASE WHEN d=1 THEN trim_scale(n)::TEXT ELSE trim_scale(n)::TEXT||'/'||trim_scale(d)::TEXT END;
  ELSIF op='equivalent' THEN expected_result:=trim_scale(n)::TEXT||'/'||trim_scale(d)::TEXT;
  ELSIF op='improper-to-mixed' THEN expected_result:=expected_answer;
  ELSE
    g:=abs(n);temp:=d;WHILE temp<>0 LOOP target:=mod(g,temp);g:=temp;temp:=target;END LOOP;IF g=0 THEN g:=1;END IF;
    n:=n/g;d:=d/g;expected_result:=CASE WHEN d=1 THEN trim_scale(n)::TEXT ELSE trim_scale(n)::TEXT||'/'||trim_scale(d)::TEXT END;IF expected_answer='' THEN expected_answer:=expected_result;END IF;
  END IF;
  IF canonical->>'result' IS DISTINCT FROM expected_result OR canonical->>'expectedAnswer' IS DISTINCT FROM expected_answer THEN
    RAISE EXCEPTION 'Fraction result or checkpoint answer fails exact validation' USING ERRCODE='23514', DETAIL=format('operation=%s result=%s expectedResult=%s expectedAnswer=%s expectedCheckpoint=%s numerator=%s denominator=%s',op,canonical->>'result',expected_result,canonical->>'expectedAnswer',expected_answer,n,d);
  END IF;
  IF jsonb_typeof(p_artifact->'events')<>'array' OR jsonb_array_length(p_artifact->'events')<>4 THEN RAISE EXCEPTION 'v4 artifact requires four engine-bound events' USING ERRCODE='23514'; END IF;
  FOR event IN SELECT value FROM jsonb_array_elements(p_artifact->'events') LOOP
    event_ref:=event->>'eventRef';
    IF event_ref IS NULL OR event_ref=ANY(refs) OR NULLIF(event->>'explanation','') IS NULL OR COALESCE(event::TEXT,'')~*'(\mundefined\M|\mnull\M|\mNaN\M|\{\{[^}]+\}\}|\$\{[^}]+\})' THEN
      RAISE EXCEPTION 'Malformed, duplicate, or unresolved fraction event' USING ERRCODE='23514';
    END IF;
    refs:=array_append(refs,event_ref);
  END LOOP;
  IF NOT ('fraction:advanced:intro'=ANY(refs)) OR NOT ('fraction:advanced:checkpoint'=ANY(refs))
    OR NOT ('fraction:advanced:verify'=ANY(refs)) OR NOT ('fraction:advanced:complete'=ANY(refs)) THEN
    RAISE EXCEPTION 'v4 fraction event references are incomplete' USING ERRCODE='23514';
  END IF;
  SELECT string_agg(value::TEXT,' ') INTO checkpoint_text FROM jsonb_array_elements(p_artifact->'events') WHERE value->>'eventRef'='fraction:advanced:checkpoint';
  IF NULLIF((SELECT value->>'question' FROM jsonb_array_elements(p_artifact->'events') WHERE value->>'eventRef'='fraction:advanced:checkpoint'),'') IS NULL THEN RAISE EXCEPTION 'Fraction checkpoint needs a question' USING ERRCODE='23514'; END IF;
  IF expected_answer<>'' AND NOT EXISTS(SELECT 1 FROM unnest(values_text) v WHERE v=expected_answer)
    AND (position('= '||lower(expected_answer) IN lower(checkpoint_text))>0
      OR position('réponse est '||lower(expected_answer) IN lower(checkpoint_text))>0
      OR position('résultat '||lower(expected_answer) IN lower(checkpoint_text))>0
      OR position('answer is '||lower(expected_answer) IN lower(checkpoint_text))>0
      OR position('answer '||lower(expected_answer) IN lower(checkpoint_text))>0) THEN
    RAISE EXCEPTION 'Fraction checkpoint leaks its answer before response' USING ERRCODE='23514';
  END IF;
  SELECT string_agg(value::TEXT,' ') INTO completion_text FROM jsonb_array_elements(p_artifact->'events') WHERE value->>'eventRef'='fraction:advanced:complete';
  IF position(expected_result IN completion_text)=0 THEN RAISE EXCEPTION 'Completion narration does not match exact result' USING ERRCODE='23514'; END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.validate_unified_advanced_fraction_teaching_library_row(JSONB,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.guard_pedagogical_example_library_update()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP='INSERT' THEN
    IF NOT ((auth.jwt()->>'role')='service_role' AND NEW.artifact_kind='grouped_retry_practice') AND NOT public.has_admin_permission(auth.uid(),'content.write') THEN RAISE EXCEPTION 'Content write permission is required' USING ERRCODE='42501'; END IF;
    IF NEW.validation_status<>'technical_validated' OR NEW.pedagogical_approved_at IS NOT NULL OR NEW.pedagogical_approved_by IS NOT NULL THEN RAISE EXCEPTION 'Imports begin unapproved' USING ERRCODE='42501'; END IF;
  END IF;
  IF NEW.artifact_kind='unified_teaching' THEN
    IF NEW.artifact_schema_version='stuwy.unified-teaching.v2' THEN
      PERFORM public.validate_unified_fraction_teaching_library_row(NEW.artifact,NEW.example_signature,NEW.country_code,NEW.curriculum_key,NEW.curriculum_version,NEW.grade_level,NEW.language,NEW.learning_objective_id,NEW.learning_objective,NEW.teaching_method,NEW.mathematical_convention,NEW.difficulty_band,NEW.artifact_schema_version);
    ELSIF NEW.artifact_schema_version='stuwy.unified-teaching.v3' THEN
      PERFORM public.validate_unified_numeric_teaching_library_row(NEW.artifact,NEW.example_signature,NEW.country_code,NEW.curriculum_key,NEW.curriculum_version,NEW.grade_level,NEW.language,NEW.learning_objective_id,NEW.learning_objective,NEW.teaching_method,NEW.mathematical_convention,NEW.difficulty_band,NEW.artifact_schema_version);
    ELSIF NEW.artifact_schema_version='stuwy.unified-teaching.v4' THEN
      PERFORM public.validate_unified_advanced_fraction_teaching_library_row(NEW.artifact,NEW.example_signature,NEW.country_code,NEW.curriculum_key,NEW.curriculum_version,NEW.grade_level,NEW.language,NEW.learning_objective_id,NEW.learning_objective,NEW.teaching_method,NEW.mathematical_convention,NEW.difficulty_band,NEW.artifact_schema_version);
    ELSE
      PERFORM public.validate_unified_teaching_library_row(NEW.artifact,NEW.example_signature,NEW.country_code,NEW.curriculum_key,NEW.curriculum_version,NEW.grade_level,NEW.language,NEW.learning_objective_id,NEW.learning_objective,NEW.teaching_method,NEW.mathematical_convention,NEW.difficulty_band,NEW.artifact_schema_version);
    END IF;
  END IF;
  IF TG_OP='UPDATE' AND NEW.artifact IS DISTINCT FROM OLD.artifact THEN
    IF NOT public.has_admin_permission(auth.uid(),'content.write') THEN RAISE EXCEPTION 'Content write permission is required' USING ERRCODE='42501'; END IF;
    IF NEW.validation_status='approved' THEN RAISE EXCEPTION 'Edited content must be re-reviewed' USING ERRCODE='42501'; END IF;
    NEW.validation_status:='technical_validated';NEW.pedagogical_approved_at:=NULL;NEW.pedagogical_approved_by:=NULL;
  END IF;
  IF TG_OP='UPDATE' AND (NEW.example_signature IS DISTINCT FROM OLD.example_signature OR NEW.exercise_family IS DISTINCT FROM OLD.exercise_family OR NEW.teaching_method IS DISTINCT FROM OLD.teaching_method OR NEW.country_code IS DISTINCT FROM OLD.country_code OR NEW.curriculum_key IS DISTINCT FROM OLD.curriculum_key OR NEW.curriculum_version IS DISTINCT FROM OLD.curriculum_version OR NEW.grade_level IS DISTINCT FROM OLD.grade_level OR NEW.language IS DISTINCT FROM OLD.language OR NEW.learning_objective_id IS DISTINCT FROM OLD.learning_objective_id OR NEW.learning_objective IS DISTINCT FROM OLD.learning_objective OR NEW.mathematical_convention IS DISTINCT FROM OLD.mathematical_convention OR NEW.difficulty_band IS DISTINCT FROM OLD.difficulty_band OR NEW.artifact_schema_version IS DISTINCT FROM OLD.artifact_schema_version OR NEW.artifact_kind IS DISTINCT FROM OLD.artifact_kind) THEN
    IF NEW.validation_status='approved' THEN RAISE EXCEPTION 'Changed metadata must be re-reviewed' USING ERRCODE='42501'; END IF;
    NEW.validation_status:='technical_validated';NEW.pedagogical_approved_at:=NULL;NEW.pedagogical_approved_by:=NULL;
  END IF;
  IF TG_OP='UPDATE' AND NEW.validation_status IS DISTINCT FROM OLD.validation_status THEN
    IF NEW.validation_status='approved' AND (NOT public.has_admin_permission(auth.uid(),'content.publish') OR NEW.pedagogical_approved_at IS NULL OR NEW.pedagogical_approved_by IS DISTINCT FROM auth.uid()) THEN RAISE EXCEPTION 'Pedagogical reviewer identity required' USING ERRCODE='42501';
    ELSIF NEW.validation_status IN ('rejected','inactive') AND NOT public.has_admin_permission(auth.uid(),'content.write') THEN RAISE EXCEPTION 'Content write permission is required' USING ERRCODE='42501'; END IF;
  END IF;
  IF TG_OP='UPDATE' AND NEW.validation_status='approved' AND (NEW.pedagogical_approved_at IS DISTINCT FROM OLD.pedagogical_approved_at OR NEW.pedagogical_approved_by IS DISTINCT FROM OLD.pedagogical_approved_by) AND (NOT public.has_admin_permission(auth.uid(),'content.publish') OR NEW.pedagogical_approved_by IS DISTINCT FROM auth.uid()) THEN RAISE EXCEPTION 'Only authorized reviewer may approve' USING ERRCODE='42501'; END IF;
  IF TG_OP='UPDATE' AND NOT public.has_admin_permission(auth.uid(),'content.write') AND (NEW.example_signature IS DISTINCT FROM OLD.example_signature OR NEW.exercise_family IS DISTINCT FROM OLD.exercise_family OR NEW.teaching_method IS DISTINCT FROM OLD.teaching_method OR NEW.country_code IS DISTINCT FROM OLD.country_code OR NEW.curriculum_key IS DISTINCT FROM OLD.curriculum_key OR NEW.curriculum_version IS DISTINCT FROM OLD.curriculum_version OR NEW.grade_level IS DISTINCT FROM OLD.grade_level OR NEW.language IS DISTINCT FROM OLD.language OR NEW.learning_objective_id IS DISTINCT FROM OLD.learning_objective_id OR NEW.learning_objective IS DISTINCT FROM OLD.learning_objective OR NEW.mathematical_convention IS DISTINCT FROM OLD.mathematical_convention OR NEW.difficulty_band IS DISTINCT FROM OLD.difficulty_band OR NEW.artifact_schema_version IS DISTINCT FROM OLD.artifact_schema_version OR NEW.artifact_kind IS DISTINCT FROM OLD.artifact_kind OR NEW.artifact IS DISTINCT FROM OLD.artifact OR NEW.quality_score IS DISTINCT FROM OLD.quality_score OR NEW.usage_count IS DISTINCT FROM OLD.usage_count) THEN RAISE EXCEPTION 'Pedagogical approval permission cannot edit content' USING ERRCODE='42501'; END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_pedagogical_example_library_update() FROM PUBLIC,anon,authenticated;
