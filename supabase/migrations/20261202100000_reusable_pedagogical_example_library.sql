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
  UNIQUE (example_signature, language, grade_level, curriculum_key)
);

CREATE INDEX IF NOT EXISTS pedagogical_example_library_match_idx
  ON public.pedagogical_example_library (exercise_family, country_code, curriculum_key, grade_level, language, validation_status);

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
