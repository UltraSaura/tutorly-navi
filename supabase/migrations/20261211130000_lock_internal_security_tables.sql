-- Record the manually applied StudyWiz hardening in the migration history.
-- These tables are accessed through narrowly scoped SECURITY DEFINER functions
-- or the trusted Edge Function service role; they are not client Data API tables.
BEGIN;

ALTER TABLE family_private.pins ENABLE ROW LEVEL SECURITY;
ALTER TABLE family_private.grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE family_private.attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pedagogical_example_generation_claims ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE family_private.pins, family_private.grants, family_private.attempts,
  public.pedagogical_example_generation_claims
  FROM PUBLIC, anon, authenticated;

COMMIT;
