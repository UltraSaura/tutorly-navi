CREATE TYPE class_level AS ENUM ('CM1', 'CM2', '6e');
CREATE TYPE subject_code AS ENUM ('mathematiques');
CREATE TYPE applicability_status AS ENUM ('en_vigueur', 'transitoire', 'planifie');
CREATE TABLE curriculum_edition (
  id uuid PRIMARY KEY,
  status text NOT NULL,
  bo_reference text NOT NULL,
  bo_url text NOT NULL
);
CREATE TABLE curriculum_applicability (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  level class_level NOT NULL,
  subject subject_code NOT NULL,
  school_year text NOT NULL,
  track text,
  edition_id uuid NOT NULL REFERENCES curriculum_edition(id) ON DELETE RESTRICT,
  status applicability_status NOT NULL,
  valid_from date NOT NULL,
  valid_until date,
  CONSTRAINT curriculum_applicability_unique UNIQUE NULLS NOT DISTINCT (level, subject, school_year, track)
);
INSERT INTO curriculum_edition (id,status,bo_reference,bo_url) VALUES
('f27107e3-d4a7-4dbf-bdfb-f09ebf9a8c97','active','BO n.16 du 17 avril 2025','https://www.education.gouv.fr/bo/2025/Hebdo16/MENE2504620A'),
('94c469c9-61f4-4674-8898-64d533691806','active','BO spécial n°11 du 26 novembre 2015, ajusté par BO n°30 du 26 juillet 2018 — Programme de mathématiques cycle 3 (CM1, CM2, 6e)','https://example.invalid/legacy');
INSERT INTO curriculum_applicability (level,subject,school_year,track,edition_id,status,valid_from) VALUES
('CM1','mathematiques','2025-2026',NULL,'f27107e3-d4a7-4dbf-bdfb-f09ebf9a8c97','transitoire','2025-09-01'),
('6e','mathematiques','2025-2026',NULL,'f27107e3-d4a7-4dbf-bdfb-f09ebf9a8c97','transitoire','2025-09-01'),
('CM2','mathematiques','2025-2026',NULL,'94c469c9-61f4-4674-8898-64d533691806','transitoire','2025-09-01'),
('CM2','mathematiques','2026-2027',NULL,'f27107e3-d4a7-4dbf-bdfb-f09ebf9a8c97','planifie','2026-09-01');
