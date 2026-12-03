-- Additive v6 geometry artifacts in the existing pedagogical example library.
-- Source-only preparation. Do not apply to a hosted project without separate authorization.

CREATE OR REPLACE FUNCTION public.validate_unified_geometry_teaching_library_row(
  p_artifact JSONB,p_signature TEXT,p_family TEXT,p_country TEXT,p_curriculum TEXT,p_curriculum_version TEXT,
  p_grade TEXT,p_language TEXT,p_objective_id TEXT,p_objective TEXT,p_method TEXT,p_convention TEXT,p_difficulty TEXT,p_schema_version TEXT
) RETURNS VOID LANGUAGE plpgsql SET search_path='' AS $$
DECLARE m JSONB;c JSONB;a JSONB;events JSONB;e JSONB;task TEXT;family TEXT;event_ref TEXT;refs TEXT[]:=ARRAY[]::TEXT[];
  expected_refs TEXT[];checkpoint JSONB;points JSONB;point_count INTEGER;area2 NUMERIC;dx NUMERIC;dy NUMERIC;expected_signature TEXT;
  computed_answer TEXT;xs NUMERIC[];ys NUMERIC[];dimension_values NUMERIC[];calc NUMERIC;side_squares NUMERIC[];
BEGIN
  IF jsonb_typeof(p_artifact)<>'object' OR p_artifact->>'schemaVersion'<>'stuwy.unified-teaching.v6' OR p_schema_version<>'stuwy.unified-teaching.v6'
    OR p_artifact->>'authoredWith'<>'ChatGPT' OR NULLIF(btrim(p_artifact->>'artifactId'),'') IS NULL THEN
    RAISE EXCEPTION 'Invalid UnifiedTeachingArtifact v6 header' USING ERRCODE='23514';
  END IF;
  m:=p_artifact->'metadata';c:=p_artifact->'canonicalExample';a:=c->'activity';events:=p_artifact->'events';task:=c->>'task';family:=c->>'family';points:=a->'points';
  IF jsonb_typeof(m)<>'object' OR m->>'countryCode' IS DISTINCT FROM p_country OR m->>'curriculum' IS DISTINCT FROM p_curriculum
    OR m->>'curriculumVersion' IS DISTINCT FROM p_curriculum_version OR m->>'schoolLevel' IS DISTINCT FROM p_grade OR m->>'language' IS DISTINCT FROM p_language
    OR COALESCE(m->>'objectiveId','') IS DISTINCT FROM p_objective_id OR m->>'learningObjective' IS DISTINCT FROM p_objective
    OR m->>'teachingMethod' IS DISTINCT FROM p_method OR m->>'mathematicalConvention' IS DISTINCT FROM p_convention OR m->>'difficultyBand' IS DISTINCT FROM p_difficulty
    OR p_country='' OR p_curriculum='' OR p_curriculum_version='' OR p_curriculum_version='DEVELOPMENT-FIXTURE-ONLY' OR p_grade='' OR p_objective_id='' OR p_objective='' OR p_language NOT IN ('fr','en')
    OR p_method='' OR p_convention='' OR p_difficulty='' OR NOT EXISTS(SELECT 1 FROM public.objectives o WHERE o.id::TEXT=p_objective_id OR o.id_new::TEXT=p_objective_id) THEN
    RAISE EXCEPTION 'Geometry artifact metadata or authoritative objective is invalid' USING ERRCODE='23514';
  END IF;
  IF jsonb_typeof(c)<>'object' OR jsonb_typeof(a)<>'object' OR a->>'schemaVersion'<>'1' OR a->>'kind'<>'geometry-interaction'
    OR NULLIF(btrim(c->>'expression'),'') IS NULL OR NULLIF(btrim(c->>'expectedResult'),'') IS NULL OR a->>'task' IS DISTINCT FROM task
    OR jsonb_typeof(points)<>'array' OR jsonb_typeof(a->'objective_ids')<>'array' OR NOT (a->'objective_ids' ? p_objective_id)
    OR NULLIF(btrim(a->>'accessiblePrompt'),'') IS NULL THEN
    RAISE EXCEPTION 'Geometry canonical activity is malformed or lacks its authoritative objective' USING ERRCODE='23514';
  END IF;
  IF family='geometry-fundamentals' AND task NOT IN ('distance','angle','classify-triangle','classify-quadrilateral','line-relation','circle-diameter','circle-radius','construction-check')
    OR family='geometry-measurement' AND task NOT IN ('perimeter','polygon-area','composite-area','circle-circumference','circle-area')
    OR family='geometry-spatial' AND task NOT IN ('prism-volume','prism-surface-area','net-face-count')
    OR family='geometry-transformations' AND task NOT IN ('reflect-axis','central-symmetry','translate','rotate-quarter-turn','homothety','similarity-ratio')
    OR family='geometry-theorems' AND task NOT IN ('pythagoras','pythagoras-converse','thales','thales-converse','right-triangle-trigonometry','coordinate-proof','proof-step') THEN
    RAISE EXCEPTION 'Geometry task does not match artifact family' USING ERRCODE='23514';
  END IF;
  IF family NOT IN ('geometry-fundamentals','geometry-measurement','geometry-spatial','geometry-transformations','geometry-theorems')
    OR p_family IS DISTINCT FROM family OR m->>'mathematicalConvention'<>'exact-coordinates-and-explicit-approximation-tolerance'
    OR m->>'teachingMethod' IS DISTINCT FROM 'geometry-'||task||'-reasoning'
    OR m->>'difficultyBand' IS DISTINCT FROM 'geometry-'||family||'-'||lower(p_grade) THEN
    RAISE EXCEPTION 'Geometry family or compatibility metadata mismatch' USING ERRCODE='23514';
  END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(points) q WHERE jsonb_typeof(q)<>'object' OR q->>'x' IS NULL OR q->>'y' IS NULL OR (q->>'x')!~'^-?\d+$' OR (q->>'y')!~'^-?\d+$' OR abs((q->>'x')::INT)>20 OR abs((q->>'y')::INT)>20) THEN
    RAISE EXCEPTION 'Geometry coordinates must be bounded integer grid points' USING ERRCODE='23514';
  END IF;
  point_count:=jsonb_array_length(points);
  IF task IN ('circle-diameter','circle-radius','circle-area','circle-circumference','prism-volume','prism-surface-area','net-face-count','similarity-ratio') AND point_count>0 THEN
    RAISE EXCEPTION 'Geometry task must not contain unrelated point coordinates' USING ERRCODE='23514';
  END IF;
  IF task='distance' AND point_count<>2 OR task='angle' AND point_count<>3 OR task='classify-triangle' AND point_count<>3
    OR task='classify-quadrilateral' AND point_count<>4 OR task='line-relation' AND point_count<>4
    OR task IN ('perimeter','polygon-area','composite-area') AND point_count<3
    OR task IN ('pythagoras','pythagoras-converse','right-triangle-trigonometry') AND point_count<>3
    OR task IN ('thales','thales-converse') AND point_count<>5 OR task IN ('reflect-axis','central-symmetry','translate','rotate-quarter-turn','homothety') AND point_count<1
    OR task IN ('coordinate-proof','proof-step','construction-check') AND NULLIF(a->>'claim','') IS NULL THEN
    RAISE EXCEPTION 'Geometry point count is invalid for task' USING ERRCODE='23514';
  END IF;
  IF task IN ('classify-triangle','classify-quadrilateral','polygon-area','composite-area') THEN
    SELECT abs(sum((points->i->>'x')::NUMERIC*(points->((i+1)%point_count)->>'y')::NUMERIC-(points->((i+1)%point_count)->>'x')::NUMERIC*(points->i->>'y')::NUMERIC)) INTO area2 FROM generate_series(0,point_count-1) i;
    IF COALESCE(area2,0)=0 THEN RAISE EXCEPTION 'Degenerate or collinear geometry is invalid' USING ERRCODE='23514'; END IF;
  END IF;
  IF task IN ('circle-diameter','circle-radius','circle-area','circle-circumference') AND (jsonb_typeof(a->'dimensions')<>'array' OR jsonb_array_length(a->'dimensions')<>1 OR (a#>>'{dimensions,0}')::NUMERIC<=0)
    OR task='net-face-count' AND (jsonb_typeof(a->'dimensions')<>'array' OR jsonb_array_length(a->'dimensions')<>1 OR (a#>>'{dimensions,0}')::NUMERIC<=0 OR (a#>>'{dimensions,0}')::NUMERIC<>trunc((a#>>'{dimensions,0}')::NUMERIC))
    OR task IN ('prism-volume','prism-surface-area') AND (jsonb_typeof(a->'dimensions')<>'array' OR jsonb_array_length(a->'dimensions')<>3 OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(a->'dimensions') d WHERE d::NUMERIC<=0)) THEN
    RAISE EXCEPTION 'Geometry dimensions must be positive and complete' USING ERRCODE='23514';
  END IF;
  IF task IN ('distance','angle','line-relation') AND EXISTS(SELECT 1 FROM jsonb_array_elements(points) q GROUP BY q->>'x',q->>'y' HAVING count(*)>1) THEN
    RAISE EXCEPTION 'Zero-length geometric vectors are invalid' USING ERRCODE='23514';
  END IF;
  SELECT array_agg((value->>'x')::NUMERIC ORDER BY ord),array_agg((value->>'y')::NUMERIC ORDER BY ord)
    INTO xs,ys FROM jsonb_array_elements(points) WITH ORDINALITY AS p(value,ord);
  SELECT array_agg(value::NUMERIC ORDER BY ord) INTO dimension_values FROM jsonb_array_elements_text(COALESCE(a->'dimensions','[]'::JSONB)) WITH ORDINALITY AS d(value,ord);
  -- The database repeats deterministic answer calculation for the authoring specimens it supports.
  -- Unsupported task kinds fail closed instead of trusting a client-side technical-validation claim.
  IF task='distance' THEN
    calc:=sqrt((xs[2]-xs[1])^2+(ys[2]-ys[1])^2);
    computed_answer:=CASE WHEN calc=trunc(calc) THEN trunc(calc)::TEXT ELSE regexp_replace(rtrim(to_char(round(calc,3),'FM999999999999990.000'),'0'),'\.$','') END;
  ELSIF task IN ('polygon-area','composite-area') THEN
    SELECT abs(sum((points->i->>'x')::NUMERIC*(points->((i+1)%point_count)->>'y')::NUMERIC-(points->((i+1)%point_count)->>'x')::NUMERIC*(points->i->>'y')::NUMERIC)) INTO area2 FROM generate_series(0,point_count-1) i;
    computed_answer:=CASE WHEN mod(area2,2)=0 THEN (area2/2)::TEXT ELSE area2::TEXT||'/2' END;
  ELSIF task='perimeter' THEN
    SELECT sum(sqrt(((points->((i+1)%point_count)->>'x')::NUMERIC-(points->i->>'x')::NUMERIC)^2+((points->((i+1)%point_count)->>'y')::NUMERIC-(points->i->>'y')::NUMERIC)^2)) INTO calc FROM generate_series(0,point_count-1) i;
    computed_answer:=regexp_replace(rtrim(to_char(round(calc,3),'FM999999999999990.000'),'0'),'\.$','');
  ELSIF task IN ('circle-radius','circle-diameter','circle-area','circle-circumference') THEN
    calc:=dimension_values[1];
    IF task='circle-radius' THEN calc:=calc/2; ELSIF task='circle-diameter' THEN calc:=calc*2; ELSIF task='circle-area' THEN calc:=pi()*calc*calc; ELSE calc:=2*pi()*calc; END IF;
    computed_answer:=CASE WHEN task IN ('circle-radius','circle-diameter') THEN regexp_replace(rtrim(to_char(round(calc,3),'FM999999999999990.000'),'0'),'\.$','') ELSE regexp_replace(rtrim(to_char(round(calc,3),'FM999999999999990.000'),'0'),'\.$','') END;
  ELSIF task IN ('prism-volume','prism-surface-area') THEN
    IF task='prism-volume' THEN calc:=dimension_values[1]*dimension_values[2]*dimension_values[3]; ELSE calc:=2*(dimension_values[1]*dimension_values[2]+dimension_values[1]*dimension_values[3]+dimension_values[2]*dimension_values[3]); END IF;
    computed_answer:=calc::TEXT;
  ELSIF task='net-face-count' THEN computed_answer:=dimension_values[1]::INTEGER::TEXT;
  ELSIF task='reflect-axis' THEN
    computed_answer:='';
    FOR point_count IN 0..jsonb_array_length(points)-1 LOOP
      IF point_count>0 THEN computed_answer:=computed_answer||'|'; END IF;
      computed_answer:=computed_answer||((2*COALESCE((a->>'axisX')::NUMERIC,0)-xs[point_count+1])::TEXT)||';'||ys[point_count+1]::TEXT;
    END LOOP;
  ELSIF task IN ('pythagoras','pythagoras-converse') THEN
    side_squares:=ARRAY[((xs[2]-xs[1])^2+(ys[2]-ys[1])^2),((xs[3]-xs[2])^2+(ys[3]-ys[2])^2),((xs[1]-xs[3])^2+(ys[1]-ys[3])^2)];
    SELECT array_agg(side ORDER BY side) INTO side_squares FROM unnest(side_squares) AS t(side);
    IF task='pythagoras' THEN computed_answer:=CASE WHEN side_squares[1]+side_squares[2]=side_squares[3] THEN 'oui' ELSE 'non' END;
    ELSE computed_answer:=CASE WHEN side_squares[1]+side_squares[2]=side_squares[3] THEN 'rectangle' ELSE 'non rectangle' END; END IF;
  ELSE
    RAISE EXCEPTION 'Geometry task has no independent database calculation yet' USING ERRCODE='23514';
  END IF;
  IF computed_answer IS DISTINCT FROM c->>'expectedResult' THEN RAISE EXCEPTION 'Geometry expected result differs from the deterministic database calculation' USING ERRCODE='23514'; END IF;
  expected_signature:='geometry-v6:'||family||':'||lower(regexp_replace(btrim(c->>'expression'),'\s+','','g'));
  IF p_signature IS DISTINCT FROM expected_signature THEN RAISE EXCEPTION 'Geometry canonical signature mismatch' USING ERRCODE='23514'; END IF;
  IF jsonb_typeof(events)<>'array' OR jsonb_array_length(events)<>3 THEN RAISE EXCEPTION 'Geometry artifact requires three authored stages' USING ERRCODE='23514'; END IF;
  expected_refs:=ARRAY['geometry:'||family||':intro','geometry:'||family||':checkpoint','geometry:'||family||':completion'];
  FOR e IN SELECT value FROM jsonb_array_elements(events) LOOP
    event_ref:=e->>'eventRef';
    IF event_ref IS NULL OR event_ref=ANY(refs) OR event_ref<>ALL(expected_refs) OR NULLIF(btrim(e->>'explanation'),'') IS NULL
      OR NULLIF(btrim(e#>>'{visualAid,description}'),'') IS NULL OR COALESCE(e::TEXT,'')~*'(\mundefined\M|\mnull\M|\mNaN\M|\{\{[^}]+\}\}|\$\{[^}]+\})' THEN
      RAISE EXCEPTION 'Malformed, duplicate or unresolved geometry event' USING ERRCODE='23514';
    END IF;
    refs:=array_append(refs,event_ref);
  END LOOP;
  SELECT value INTO checkpoint FROM jsonb_array_elements(events) WHERE value->>'eventRef'=expected_refs[2];
  IF NOT expected_refs[1]=ANY(refs) OR NOT expected_refs[2]=ANY(refs) OR NOT expected_refs[3]=ANY(refs)
    OR NULLIF(btrim(checkpoint->>'question'),'') IS NULL OR jsonb_typeof(checkpoint->'hints')<>'array' OR jsonb_array_length(checkpoint->'hints')<2
    OR NULLIF(btrim(checkpoint#>>'{remediation,incorrect}'),'') IS NULL OR NULLIF(btrim(checkpoint#>>'{remediation,afterRepeatedErrors}'),'') IS NULL
    OR position(lower(c->>'expectedResult') in lower((SELECT value->>'explanation' FROM jsonb_array_elements(events) WHERE value->>'eventRef'=expected_refs[1])))>0 THEN
    RAISE EXCEPTION 'Geometry artifact needs complete stages and cannot reveal the answer before the checkpoint' USING ERRCODE='23514';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.validate_unified_geometry_teaching_library_row(JSONB,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.guard_pedagogical_example_library_update()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP='INSERT' THEN
    IF NOT ((auth.jwt()->>'role')='service_role' AND NEW.artifact_kind='grouped_retry_practice') AND NOT public.has_admin_permission(auth.uid(),'content.write') THEN RAISE EXCEPTION 'Content write permission is required' USING ERRCODE='42501'; END IF;
    IF NEW.validation_status<>'technical_validated' OR NEW.pedagogical_approved_at IS NOT NULL OR NEW.pedagogical_approved_by IS NOT NULL THEN RAISE EXCEPTION 'Imports begin unapproved' USING ERRCODE='42501'; END IF;
  END IF;
  IF NEW.artifact_kind='unified_teaching' THEN
    IF NEW.artifact_schema_version='stuwy.unified-teaching.v2' THEN PERFORM public.validate_unified_fraction_teaching_library_row(NEW.artifact,NEW.example_signature,NEW.country_code,NEW.curriculum_key,NEW.curriculum_version,NEW.grade_level,NEW.language,NEW.learning_objective_id,NEW.learning_objective,NEW.teaching_method,NEW.mathematical_convention,NEW.difficulty_band,NEW.artifact_schema_version);
    ELSIF NEW.artifact_schema_version='stuwy.unified-teaching.v3' THEN PERFORM public.validate_unified_numeric_teaching_library_row(NEW.artifact,NEW.example_signature,NEW.country_code,NEW.curriculum_key,NEW.curriculum_version,NEW.grade_level,NEW.language,NEW.learning_objective_id,NEW.learning_objective,NEW.teaching_method,NEW.mathematical_convention,NEW.difficulty_band,NEW.artifact_schema_version);
    ELSIF NEW.artifact_schema_version='stuwy.unified-teaching.v4' THEN PERFORM public.validate_unified_advanced_fraction_teaching_library_row(NEW.artifact,NEW.example_signature,NEW.country_code,NEW.curriculum_key,NEW.curriculum_version,NEW.grade_level,NEW.language,NEW.learning_objective_id,NEW.learning_objective,NEW.teaching_method,NEW.mathematical_convention,NEW.difficulty_band,NEW.artifact_schema_version);
    ELSIF NEW.artifact_schema_version='stuwy.unified-teaching.v5' THEN PERFORM public.validate_unified_phase7_teaching_library_row(NEW.artifact,NEW.example_signature,NEW.exercise_family,NEW.country_code,NEW.curriculum_key,NEW.curriculum_version,NEW.grade_level,NEW.language,NEW.learning_objective_id,NEW.learning_objective,NEW.teaching_method,NEW.mathematical_convention,NEW.difficulty_band,NEW.artifact_schema_version);
    ELSIF NEW.artifact_schema_version='stuwy.unified-teaching.v6' THEN PERFORM public.validate_unified_geometry_teaching_library_row(NEW.artifact,NEW.example_signature,NEW.exercise_family,NEW.country_code,NEW.curriculum_key,NEW.curriculum_version,NEW.grade_level,NEW.language,NEW.learning_objective_id,NEW.learning_objective,NEW.teaching_method,NEW.mathematical_convention,NEW.difficulty_band,NEW.artifact_schema_version);
    ELSE PERFORM public.validate_unified_teaching_library_row(NEW.artifact,NEW.example_signature,NEW.country_code,NEW.curriculum_key,NEW.curriculum_version,NEW.grade_level,NEW.language,NEW.learning_objective_id,NEW.learning_objective,NEW.teaching_method,NEW.mathematical_convention,NEW.difficulty_band,NEW.artifact_schema_version); END IF;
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
