-- R02.07: shared, privacy-safe pedagogical examples.
-- Prepared additively. Apply only through the normal authorized migration process.
CREATE TABLE IF NOT EXISTS public.pedagogical_example_library (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  example_signature TEXT NOT NULL,
  exercise_family TEXT NOT NULL,
  teaching_method TEXT NOT NULL,
  country_code TEXT NOT NULL,
  curriculum_key TEXT NOT NULL,
  grade_level TEXT NOT NULL,
  language TEXT NOT NULL CHECK (language IN ('en', 'fr')),
  difficulty_band TEXT NOT NULL,
  artifact JSONB NOT NULL,
  validation_status TEXT NOT NULL DEFAULT 'technical_validated'
    CHECK (validation_status IN ('technical_validated', 'approved', 'rejected', 'inactive')),
  pedagogical_approved_at TIMESTAMPTZ,
  pedagogical_approved_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  quality_score INTEGER NOT NULL DEFAULT 0,
  usage_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (example_signature, exercise_family, teaching_method, country_code, curriculum_key, grade_level, language, difficulty_band)
);

CREATE INDEX IF NOT EXISTS pedagogical_example_library_match_idx
  ON public.pedagogical_example_library (exercise_family, country_code, curriculum_key, grade_level, language, teaching_method, difficulty_band, validation_status);

ALTER TABLE public.pedagogical_example_library ENABLE ROW LEVEL SECURITY;
GRANT SELECT, UPDATE ON public.pedagogical_example_library TO authenticated;

DROP POLICY IF EXISTS pedagogical_example_library_read ON public.pedagogical_example_library;
CREATE POLICY pedagogical_example_library_read
  ON public.pedagogical_example_library FOR SELECT TO authenticated
  USING (public.has_admin_permission(auth.uid(), 'content.read'));

DROP POLICY IF EXISTS pedagogical_example_library_review ON public.pedagogical_example_library;
CREATE POLICY pedagogical_example_library_review
  ON public.pedagogical_example_library FOR UPDATE TO authenticated
  USING (public.has_admin_permission(auth.uid(), 'content.write'))
  WITH CHECK (public.has_admin_permission(auth.uid(), 'content.write'));

-- Keep editing and pedagogical approval as distinct database capabilities.
-- A content edit always invalidates an earlier pedagogical approval.
CREATE OR REPLACE FUNCTION public.guard_pedagogical_example_library_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.artifact IS DISTINCT FROM OLD.artifact THEN
    IF NOT public.has_admin_permission(auth.uid(), 'content.write') THEN
      RAISE EXCEPTION 'Content write permission is required to edit reusable examples' USING ERRCODE = '42501';
    END IF;
    NEW.validation_status := 'technical_validated';
    NEW.pedagogical_approved_at := NULL;
    NEW.pedagogical_approved_by := NULL;
  END IF;

  IF NEW.validation_status IS DISTINCT FROM OLD.validation_status THEN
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
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_pedagogical_example_library_update ON public.pedagogical_example_library;
CREATE TRIGGER guard_pedagogical_example_library_update
  BEFORE UPDATE ON public.pedagogical_example_library
  FOR EACH ROW EXECUTE FUNCTION public.guard_pedagogical_example_library_update();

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
