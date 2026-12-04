\set ON_ERROR_STOP on
INSERT INTO public.users(id) VALUES ('11111111-1111-4111-8111-111111111111');
INSERT INTO public.objectives(id) VALUES ('4cf5868c-d080-4ce0-8417-d2bd840297a0');

-- Content writers may import only technically validated, mathematically valid drafts.
SET ROLE authenticated;
SET request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
SET request.jwt.claims = '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}';
SET test.permissions = 'content.read,content.write';
DO $$
DECLARE artifact_doc jsonb; row_status text; row_count integer;
BEGIN
  artifact_doc := jsonb_build_object(
    'schemaVersion','stuwy.unified-teaching.v1','artifactId','pg-fixture-33x4','authoredWith','ChatGPT',
    'metadata',jsonb_build_object('countryCode','fr','curriculum','Cycle 3','curriculumVersion','MENE2504620A','schoolLevel','CM1','language','fr',
      'objectiveId','4cf5868c-d080-4ce0-8417-d2bd840297a0','learningObjective','Poser et effectuer des multiplications de deux nombres entiers',
      'teachingMethod','place-value-column','mathematicalConvention','French written multiplication with place-value columns and carries','difficultyBand','two-digit-by-one-digit'),
    'canonicalExample',jsonb_build_object('operation','multiplication','expression','33 × 4','left',33,'right',4),
    'events',jsonb_build_array(
      jsonb_build_object('eventRef','intro','explanation','Nous allons poser 33 × 4 avec des objets contenant plusieurs unités.'),
      jsonb_build_object('eventRef','multiplication:digit:row0:column0','explanation','3 × 4 = 12 unités; je pose 2 et je reporte 1 dizaine.','question','Combien font 3 × 4 ?'),
      jsonb_build_object('eventRef','multiplication:digit:row0:column1','explanation','Maintenant, 3 × 4 = 12 dizaines. 12 + 1 = 13 dizaines; je reporte 1 centaine.'),
      jsonb_build_object('eventRef','complete','explanation','Le produit est 132.')));
  INSERT INTO public.pedagogical_example_library(example_signature,exercise_family,teaching_method,country_code,curriculum_key,curriculum_version,grade_level,language,
    learning_objective_id,learning_objective,difficulty_band,mathematical_convention,artifact_schema_version,artifact_kind,artifact,validation_status)
  VALUES ('33*4','multiplication','place-value-column','fr','Cycle 3','MENE2504620A','CM1','fr','4cf5868c-d080-4ce0-8417-d2bd840297a0',
    'Poser et effectuer des multiplications de deux nombres entiers','two-digit-by-one-digit','French written multiplication with place-value columns and carries',
    'stuwy.unified-teaching.v1','unified_teaching',artifact_doc,'technical_validated');
  SELECT validation_status INTO row_status FROM public.pedagogical_example_library WHERE example_signature='33*4';
  IF row_status <> 'technical_validated' THEN RAISE EXCEPTION 'import status incorrect'; END IF;
  SELECT count(*) INTO row_count FROM public.pedagogical_example_library WHERE validation_status='approved';
  IF row_count <> 0 THEN RAISE EXCEPTION 'import auto-approved content'; END IF;
  -- The unresolved-token guard must reject actual NaN text, not ordinary French words containing "nan".
  BEGIN
    INSERT INTO public.pedagogical_example_library(example_signature,exercise_family,teaching_method,country_code,curriculum_key,curriculum_version,grade_level,language,
      learning_objective_id,learning_objective,difficulty_band,mathematical_convention,artifact_schema_version,artifact_kind,artifact,validation_status)
    SELECT '33*4',exercise_family,teaching_method,country_code,curriculum_key,curriculum_version,grade_level,language,learning_objective_id,learning_objective,difficulty_band,
      mathematical_convention,artifact_schema_version,artifact_kind,jsonb_set(artifact,'{events,0,explanation}',to_jsonb('Unresolved NaN placeholder.'::text)),'technical_validated'
    FROM public.pedagogical_example_library WHERE example_signature='33*4';
    RAISE EXCEPTION 'unresolved NaN placeholder unexpectedly accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  INSERT INTO public.pedagogical_example_library(example_signature,exercise_family,teaching_method,country_code,curriculum_key,curriculum_version,grade_level,language,
    learning_objective_id,learning_objective,difficulty_band,mathematical_convention,artifact_schema_version,artifact_kind,artifact,validation_status)
  SELECT example_signature,exercise_family,teaching_method,country_code,curriculum_key,curriculum_version,grade_level,language,learning_objective_id,learning_objective,difficulty_band,
    mathematical_convention,artifact_schema_version,artifact_kind,artifact,'technical_validated' FROM public.pedagogical_example_library WHERE example_signature='33*4'
    ON CONFLICT ON CONSTRAINT pedagogical_example_library_compatible_unique DO NOTHING;
  SELECT count(*) INTO row_count FROM public.pedagogical_example_library WHERE example_signature='33*4';
  IF row_count <> 1 THEN RAISE EXCEPTION 'duplicate family was inserted'; END IF;
  BEGIN
    INSERT INTO public.pedagogical_example_library(example_signature,exercise_family,teaching_method,country_code,curriculum_key,curriculum_version,grade_level,language,
      learning_objective_id,learning_objective,difficulty_band,mathematical_convention,artifact_schema_version,artifact_kind,artifact,validation_status,pedagogical_approved_at,pedagogical_approved_by)
    SELECT example_signature,exercise_family,teaching_method,country_code,curriculum_key,curriculum_version,grade_level,language,learning_objective_id,learning_objective,difficulty_band,
      mathematical_convention,artifact_schema_version,artifact_kind,artifact,'approved',now(),auth.uid() FROM public.pedagogical_example_library WHERE example_signature='33*4';
    RAISE EXCEPTION 'direct approved import unexpectedly accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  -- Objective compatibility and deterministic math validation reject malformed direct imports.
  BEGIN
    INSERT INTO public.pedagogical_example_library(example_signature,exercise_family,teaching_method,country_code,curriculum_key,curriculum_version,grade_level,language,
      learning_objective_id,learning_objective,difficulty_band,mathematical_convention,artifact_schema_version,artifact_kind,artifact,validation_status)
    SELECT 'bad*4',exercise_family,teaching_method,country_code,curriculum_key,curriculum_version,grade_level,language,'missing-objective',learning_objective,difficulty_band,
      mathematical_convention,artifact_schema_version,artifact_kind,jsonb_set(artifact,'{metadata,objectiveId}','"missing-objective"'),'technical_validated'
    FROM public.pedagogical_example_library WHERE example_signature='33*4';
    RAISE EXCEPTION 'invalid objective unexpectedly accepted';
  EXCEPTION WHEN foreign_key_violation OR check_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO public.pedagogical_example_library(example_signature,exercise_family,teaching_method,country_code,curriculum_key,curriculum_version,grade_level,language,
      learning_objective_id,learning_objective,difficulty_band,mathematical_convention,artifact_schema_version,artifact_kind,artifact,validation_status)
    SELECT '34*4',exercise_family,teaching_method,country_code,curriculum_key,curriculum_version,grade_level,language,learning_objective_id,learning_objective,difficulty_band,
      mathematical_convention,artifact_schema_version,artifact_kind,jsonb_set(artifact,'{canonicalExample,left}','34'),'technical_validated'
    FROM public.pedagogical_example_library WHERE example_signature='33*4';
    RAISE EXCEPTION 'mathematically inconsistent expression unexpectedly accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
END $$;

-- Publishing is separate and records the actual reviewer identity.
SET test.permissions = 'content.read,content.write,content.publish';
UPDATE public.pedagogical_example_library SET validation_status='approved',pedagogical_approved_at=now(),pedagogical_approved_by=auth.uid() WHERE example_signature='33*4';
DO $$ DECLARE row_status text; BEGIN
  SELECT validation_status INTO row_status FROM public.pedagogical_example_library WHERE example_signature='33*4';
  IF row_status <> 'approved' THEN RAISE EXCEPTION 'approval failed'; END IF;
END $$;

-- Content edits invalidate approval; an editor cannot leave it approved.
SET test.permissions = 'content.read,content.write';
UPDATE public.pedagogical_example_library SET artifact=jsonb_set(artifact,'{artifactId}','"pg-fixture-edited"'),validation_status='technical_validated' WHERE example_signature='33*4';
DO $$ DECLARE row_status text; approval_time timestamptz; BEGIN
  SELECT validation_status,pedagogical_approved_at INTO row_status,approval_time FROM public.pedagogical_example_library WHERE example_signature='33*4';
  IF row_status <> 'technical_validated' OR approval_time IS NOT NULL THEN RAISE EXCEPTION 'approval was not invalidated'; END IF;
END $$;

-- RLS hides content from a signed-in user without content.read/write permissions.
RESET test.permissions;
DO $$ DECLARE row_count integer; BEGIN
  SELECT count(*) INTO row_count FROM public.pedagogical_example_library;
  IF row_count <> 0 THEN RAISE EXCEPTION 'unauthorized read was allowed'; END IF;
  UPDATE public.pedagogical_example_library SET usage_count=usage_count+1 WHERE example_signature='33*4';
  IF FOUND THEN RAISE EXCEPTION 'unauthorized direct update was allowed'; END IF;
END $$;
RESET ROLE;

-- The library family uniqueness constraint arbitrates concurrent duplicate imports.
DO $$ DECLARE constraint_count integer; BEGIN
  SELECT count(*) INTO constraint_count FROM pg_constraint WHERE conname='pedagogical_example_library_compatible_unique' AND contype='u';
  IF constraint_count <> 1 THEN RAISE EXCEPTION 'compatible uniqueness constraint missing'; END IF;
END $$;
SELECT 'reusable library PostgreSQL acceptance passed' AS result;
