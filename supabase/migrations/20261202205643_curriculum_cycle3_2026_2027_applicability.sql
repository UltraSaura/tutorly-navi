-- The 2025 Cycle 3 programme is in force at all Cycle 3 levels in 2026–2027.
-- Keep the 2025–2026 transition rows intact; only add/activate 2026–2027 rows.
DO $$
DECLARE
  target_edition CONSTANT uuid := 'f27107e3-d4a7-4dbf-bdfb-f09ebf9a8c97';
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.curriculum_edition
    WHERE id = target_edition
      AND status = 'active'
      AND bo_reference = 'BO n.16 du 17 avril 2025'
      AND bo_url = 'https://www.education.gouv.fr/bo/2025/Hebdo16/MENE2504620A'
  ) THEN
    RAISE EXCEPTION 'Expected active official 2025 Cycle 3 mathematics edition is unavailable';
  END IF;

  -- Do not overwrite a 2026–2027 applicability row tied to another edition.
  IF EXISTS (
    SELECT 1
    FROM public.curriculum_applicability
    WHERE subject = 'mathematiques'
      AND school_year = '2026-2027'
      AND level IN ('CM1', 'CM2', '6e')
      AND track IS NULL
      AND edition_id <> target_edition
  ) THEN
    RAISE EXCEPTION 'Conflicting 2026–2027 Cycle 3 applicability edition exists';
  END IF;

  INSERT INTO public.curriculum_applicability
    (level, subject, school_year, track, edition_id, status, valid_from, valid_until)
  VALUES
    ('CM1', 'mathematiques', '2026-2027', NULL, target_edition, 'en_vigueur', DATE '2026-09-01', NULL),
    ('CM2', 'mathematiques', '2026-2027', NULL, target_edition, 'en_vigueur', DATE '2026-09-01', NULL),
    ('6e',  'mathematiques', '2026-2027', NULL, target_edition, 'en_vigueur', DATE '2026-09-01', NULL)
  ON CONFLICT (level, subject, school_year, track)
  DO UPDATE SET
    status = EXCLUDED.status,
    valid_from = EXCLUDED.valid_from,
    valid_until = EXCLUDED.valid_until
  WHERE curriculum_applicability.edition_id = EXCLUDED.edition_id;
END $$;
