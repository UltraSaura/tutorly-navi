-- Additive v5 support for externally authored Phase 7 mathematical teaching artifacts.
-- Extends the existing shared library; no new content table. Apply only after review/authorization.

CREATE OR REPLACE FUNCTION public.validate_unified_phase7_teaching_library_row(
  p_artifact JSONB, p_signature TEXT, p_family TEXT, p_country TEXT, p_curriculum TEXT, p_curriculum_version TEXT,
  p_grade TEXT, p_language TEXT, p_objective_id TEXT, p_objective TEXT, p_method TEXT,
  p_convention TEXT, p_difficulty TEXT, p_schema_version TEXT
)
RETURNS VOID LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  metadata JSONB; canonical JSONB; activity JSONB; events JSONB; event JSONB; family TEXT; refs TEXT[] := ARRAY[]::TEXT[];
  expected_refs TEXT[]; event_ref TEXT; expected_signature TEXT; checkpoint JSONB;
BEGIN
  IF jsonb_typeof(p_artifact)<>'object' OR p_artifact->>'schemaVersion'<>'stuwy.unified-teaching.v5'
    OR p_schema_version<>'stuwy.unified-teaching.v5' OR p_artifact->>'authoredWith'<>'ChatGPT'
    OR NULLIF(p_artifact->>'artifactId','') IS NULL THEN
    RAISE EXCEPTION 'Invalid UnifiedTeachingArtifact v5 header' USING ERRCODE='23514';
  END IF;
  metadata:=p_artifact->'metadata'; canonical:=p_artifact->'canonicalExample'; activity:=canonical->'activity'; events:=p_artifact->'events';
  IF jsonb_typeof(metadata)<>'object' OR metadata->>'countryCode' IS DISTINCT FROM p_country
    OR metadata->>'curriculum' IS DISTINCT FROM p_curriculum OR metadata->>'curriculumVersion' IS DISTINCT FROM p_curriculum_version
    OR metadata->>'schoolLevel' IS DISTINCT FROM p_grade OR metadata->>'language' IS DISTINCT FROM p_language
    OR COALESCE(metadata->>'objectiveId','') IS DISTINCT FROM p_objective_id
    OR metadata->>'learningObjective' IS DISTINCT FROM p_objective OR metadata->>'teachingMethod' IS DISTINCT FROM p_method
    OR metadata->>'mathematicalConvention' IS DISTINCT FROM p_convention OR metadata->>'difficultyBand' IS DISTINCT FROM p_difficulty
    OR p_country='' OR p_curriculum='' OR p_curriculum_version='' OR p_grade='' OR p_objective_id='' OR p_objective=''
    OR p_language NOT IN ('fr','en') OR p_method='' OR p_convention='' OR p_difficulty=''
    OR NOT EXISTS(SELECT 1 FROM public.objectives o WHERE o.id::TEXT=p_objective_id OR o.id_new::TEXT=p_objective_id) THEN
    RAISE EXCEPTION 'Phase 7 artifact metadata or authoritative objective is invalid' USING ERRCODE='23514';
  END IF;
  IF jsonb_typeof(canonical)<>'object' OR jsonb_typeof(activity)<>'object' OR activity->>'schemaVersion'<>'1'
    OR NULLIF(canonical->>'expression','') IS NULL OR NULLIF(canonical->>'expectedResult','') IS NULL THEN
    RAISE EXCEPTION 'Phase 7 canonical activity is malformed' USING ERRCODE='23514';
  END IF;
  family:=canonical->>'family';
  IF family='algebra' AND activity->>'kind' NOT IN ('algebra-transformation','algebra-tiles') THEN RAISE EXCEPTION 'Phase 7 algebra kind mismatch' USING ERRCODE='23514';
  ELSIF family='equations' AND activity->>'kind' NOT IN ('linear-relation','equation-decomposition') THEN RAISE EXCEPTION 'Phase 7 equation kind mismatch' USING ERRCODE='23514';
  ELSIF family='inequalities' AND NOT (activity->>'kind'='linear-relation' AND activity->>'mode'='inequality') THEN RAISE EXCEPTION 'Phase 7 inequality kind mismatch' USING ERRCODE='23514';
  ELSIF family='systems' AND NOT (activity->>'kind'='linear-relation' AND activity->>'mode'='system') THEN RAISE EXCEPTION 'Phase 7 system kind mismatch' USING ERRCODE='23514';
  ELSIF family='coordinates' AND activity->>'kind'<>'coordinate-plane' THEN RAISE EXCEPTION 'Phase 7 coordinate kind mismatch' USING ERRCODE='23514';
  ELSIF family='linear-functions' AND activity->>'kind'<>'linear-function' THEN RAISE EXCEPTION 'Phase 7 function kind mismatch' USING ERRCODE='23514';
  ELSIF family='graph-fitting' AND activity->>'kind'<>'line-fit' THEN RAISE EXCEPTION 'Phase 7 fit kind mismatch' USING ERRCODE='23514';
  ELSIF family='quadratic-functions' AND activity->>'kind'<>'quadratic-function' THEN RAISE EXCEPTION 'Phase 7 quadratic kind mismatch' USING ERRCODE='23514';
  ELSIF family NOT IN ('algebra','equations','inequalities','systems','coordinates','linear-functions','graph-fitting','quadratic-functions') THEN
    RAISE EXCEPTION 'Unsupported Phase 7 family' USING ERRCODE='23514';
  END IF;
  IF family='algebra' AND activity->>'kind'='algebra-transformation' AND activity->>'expression' IS DISTINCT FROM canonical->>'expression' THEN RAISE EXCEPTION 'Algebra expression does not match canonical activity' USING ERRCODE='23514'; END IF;
  IF activity->>'kind'='linear-relation' AND activity->>'expression' IS DISTINCT FROM canonical->>'expression' THEN RAISE EXCEPTION 'Relation expression does not match canonical activity' USING ERRCODE='23514'; END IF;
  expected_signature:='phase7-v5:'||family||':'||lower(regexp_replace(btrim(canonical->>'expression'),'\s+','','g'));
  IF p_family IS DISTINCT FROM family OR p_signature IS DISTINCT FROM expected_signature THEN RAISE EXCEPTION 'Phase 7 family or signature does not match canonical example' USING ERRCODE='23514'; END IF;
  IF jsonb_typeof(events)<>'array' OR jsonb_array_length(events)<>3 THEN RAISE EXCEPTION 'Phase 7 artifact requires three authored stages' USING ERRCODE='23514'; END IF;
  expected_refs:=ARRAY['phase7:'||family||':intro','phase7:'||family||':checkpoint','phase7:'||family||':completion'];
  FOR event IN SELECT value FROM jsonb_array_elements(events) LOOP
    event_ref:=event->>'eventRef';
    IF event_ref IS NULL OR event_ref=ANY(refs) OR event_ref<>ALL(expected_refs) OR NULLIF(btrim(event->>'explanation'),'') IS NULL
      OR NULLIF(btrim(event#>>'{visualAid,description}'),'') IS NULL
      OR COALESCE(event::TEXT,'')~*'(\mundefined\M|\mnull\M|\mNaN\M|\{\{[^}]+\}\}|\$\{[^}]+\})' THEN
      RAISE EXCEPTION 'Malformed, duplicate, or unresolved Phase 7 authored event' USING ERRCODE='23514';
    END IF;
    refs:=array_append(refs,event_ref);
  END LOOP;
  IF NOT expected_refs[1]=ANY(refs) OR NOT expected_refs[2]=ANY(refs) OR NOT expected_refs[3]=ANY(refs) THEN RAISE EXCEPTION 'Phase 7 authored stage references are incomplete' USING ERRCODE='23514'; END IF;
  SELECT value INTO checkpoint FROM jsonb_array_elements(events) WHERE value->>'eventRef'=expected_refs[2];
  IF NULLIF(btrim(checkpoint->>'question'),'') IS NULL OR jsonb_typeof(checkpoint->'hints')<>'array'
    OR jsonb_array_length(checkpoint->'hints')<2 OR NULLIF(btrim(checkpoint#>>'{remediation,incorrect}'),'') IS NULL
    OR NULLIF(btrim(checkpoint#>>'{remediation,afterRepeatedErrors}'),'') IS NULL THEN
    RAISE EXCEPTION 'Phase 7 checkpoint requires a question, progressive hints and remediation' USING ERRCODE='23514';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.validate_unified_phase7_teaching_library_row(JSONB,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT) FROM PUBLIC,anon,authenticated;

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
    ELSIF NEW.artifact_schema_version='stuwy.unified-teaching.v5' THEN
      PERFORM public.validate_unified_phase7_teaching_library_row(NEW.artifact,NEW.example_signature,NEW.exercise_family,NEW.country_code,NEW.curriculum_key,NEW.curriculum_version,NEW.grade_level,NEW.language,NEW.learning_objective_id,NEW.learning_objective,NEW.teaching_method,NEW.mathematical_convention,NEW.difficulty_band,NEW.artifact_schema_version);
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
