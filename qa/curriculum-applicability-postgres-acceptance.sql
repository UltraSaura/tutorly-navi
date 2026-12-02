DO $$
BEGIN
  IF (SELECT count(*) FROM curriculum_applicability
      WHERE school_year='2026-2027' AND level IN ('CM1','CM2','6e')
        AND subject='mathematiques' AND track IS NULL
        AND edition_id='f27107e3-d4a7-4dbf-bdfb-f09ebf9a8c97'
        AND status='en_vigueur' AND valid_from='2026-09-01' AND valid_until IS NULL) <> 3 THEN
    RAISE EXCEPTION 'Expected exactly three active 2026–2027 Cycle 3 rows';
  END IF;
  IF (SELECT count(*) FROM curriculum_applicability
      WHERE school_year='2025-2026' AND level IN ('CM1','6e')
        AND status='transitoire' AND valid_from='2025-09-01') <> 2 THEN
    RAISE EXCEPTION 'Historical 2025–2026 transition rows changed';
  END IF;
  IF (SELECT count(*) FROM curriculum_applicability
      WHERE level='CM2' AND school_year='2025-2026'
        AND edition_id='94c469c9-61f4-4674-8898-64d533691806'
        AND status='transitoire') <> 1 THEN
    RAISE EXCEPTION 'Historical CM2 applicability changed';
  END IF;
END $$;
