-- Persistent, privacy-minimized learning evidence for authenticated learners.
-- This migration is prepared for review and is intentionally not applied live.
CREATE TABLE IF NOT EXISTS public.learning_interaction_events (
  event_id uuid PRIMARY KEY,
  student_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  topic_id uuid REFERENCES public.topics(id) ON DELETE SET NULL,
  lesson_version_id uuid REFERENCES public.topic_lesson_versions(id) ON DELETE SET NULL,
  session_id uuid NOT NULL,
  sequence_number integer NOT NULL CHECK (sequence_number > 0),
  level_id text,
  block_id text,
  activity_id text,
  objective_id text REFERENCES public.objectives(id) ON DELETE SET NULL,
  event_kind text NOT NULL CHECK (event_kind IN (
    'concept_exposure', 'demonstration_viewed', 'guided_completion',
    'incorrect_attempt', 'correct_attempt', 'hint_used',
    'assisted_success', 'independent_success', 'answer_disclosed',
    'transfer_success', 'completion_check'
  )),
  evidence_class text NOT NULL CHECK (evidence_class IN (
    'exposure', 'demonstration', 'guided', 'incorrect', 'correct',
    'hint', 'assisted', 'independent', 'disclosure', 'transfer', 'completion'
  )),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, session_id, sequence_number)
);

-- The repository contains two incompatible historical migrations for this
-- table. On a fresh replay the first one may already have created its legacy
-- shape. Never reinterpret existing rows silently: require an owner-reviewed
-- backfill, but allow an empty legacy table to be upgraded in place.
DO $$
BEGIN
  IF to_regclass('public.learning_interaction_events') IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'learning_interaction_events' AND column_name = 'event_id'
     ) THEN
    IF EXISTS (SELECT 1 FROM public.learning_interaction_events) THEN
      RAISE EXCEPTION 'Legacy learning_interaction_events rows require reviewed backfill before F.06 migration';
    END IF;
    ALTER TABLE public.learning_interaction_events
      ADD COLUMN event_id uuid DEFAULT gen_random_uuid(),
      ADD COLUMN student_id uuid,
      ADD COLUMN topic_id uuid,
      ADD COLUMN lesson_version_id uuid,
      ADD COLUMN session_id uuid DEFAULT gen_random_uuid(),
      ADD COLUMN sequence_number integer DEFAULT 1,
      ADD COLUMN level_id text,
      ADD COLUMN block_id text,
      ADD COLUMN activity_id text,
      ADD COLUMN objective_id text,
      ADD COLUMN event_kind text DEFAULT 'concept_exposure',
      ADD COLUMN evidence_class text DEFAULT 'exposure',
      ADD COLUMN occurred_at timestamptz DEFAULT now();
    ALTER TABLE public.learning_interaction_events
      ALTER COLUMN event_id SET NOT NULL,
      ALTER COLUMN student_id SET NOT NULL,
      ALTER COLUMN session_id SET NOT NULL,
      ALTER COLUMN sequence_number SET NOT NULL,
      ALTER COLUMN event_kind SET NOT NULL,
      ALTER COLUMN evidence_class SET NOT NULL;
    ALTER TABLE public.learning_interaction_events
      ADD CONSTRAINT learning_interaction_events_student_session_sequence_key UNIQUE (student_id, session_id, sequence_number);
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'learning_interaction_events' AND column_name = 'event_name'
    ) THEN
      ALTER TABLE public.learning_interaction_events
        ALTER COLUMN event_name SET DEFAULT 'learning_evidence';
    ELSIF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'learning_interaction_events' AND column_name = 'event_type'
    ) THEN
      ALTER TABLE public.learning_interaction_events
        ALTER COLUMN event_type SET DEFAULT 'concept_exposure';
    END IF;
  END IF;
END;
$$;

-- A historical empty table may retain its old primary key and columns. Add the
-- canonical foreign keys and event-id uniqueness without reinterpreting rows.
CREATE UNIQUE INDEX IF NOT EXISTS learning_interaction_events_event_id_key
  ON public.learning_interaction_events(event_id);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'learning_interaction_events_student_id_fkey') THEN
    ALTER TABLE public.learning_interaction_events
      ADD CONSTRAINT learning_interaction_events_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.users(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'learning_interaction_events_topic_id_fkey') THEN
    ALTER TABLE public.learning_interaction_events
      ADD CONSTRAINT learning_interaction_events_topic_id_fkey FOREIGN KEY (topic_id) REFERENCES public.topics(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'learning_interaction_events_lesson_version_id_fkey') THEN
    ALTER TABLE public.learning_interaction_events
      ADD CONSTRAINT learning_interaction_events_lesson_version_id_fkey FOREIGN KEY (lesson_version_id) REFERENCES public.topic_lesson_versions(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'learning_interaction_events_objective_id_fkey') THEN
    ALTER TABLE public.learning_interaction_events
      ADD CONSTRAINT learning_interaction_events_objective_id_fkey FOREIGN KEY (objective_id) REFERENCES public.objectives(id) ON DELETE SET NULL;
  END IF;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'learning_interaction_events_event_kind_check') THEN
    ALTER TABLE public.learning_interaction_events
      ADD CONSTRAINT learning_interaction_events_event_kind_check CHECK (event_kind IN (
        'concept_exposure', 'demonstration_viewed', 'guided_completion',
        'incorrect_attempt', 'correct_attempt', 'hint_used',
        'assisted_success', 'independent_success', 'answer_disclosed',
        'transfer_success', 'completion_check'
      ));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'learning_interaction_events_evidence_class_check') THEN
    ALTER TABLE public.learning_interaction_events
      ADD CONSTRAINT learning_interaction_events_evidence_class_check CHECK (evidence_class IN (
        'exposure', 'demonstration', 'guided', 'incorrect', 'correct',
        'hint', 'assisted', 'independent', 'disclosure', 'transfer', 'completion'
      ));
  END IF;
END;
$$;

DROP POLICY IF EXISTS "Users can insert their learning interaction events" ON public.learning_interaction_events;
DROP POLICY IF EXISTS "Users can read their learning interaction events" ON public.learning_interaction_events;
DROP POLICY IF EXISTS "Students can insert own learning interaction events" ON public.learning_interaction_events;
DROP POLICY IF EXISTS "Students can view own learning interaction events" ON public.learning_interaction_events;
DROP POLICY IF EXISTS "Admins can read all learning interaction events" ON public.learning_interaction_events;

CREATE INDEX IF NOT EXISTS idx_learning_evidence_student_time
  ON public.learning_interaction_events(student_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_learning_evidence_objective
  ON public.learning_interaction_events(student_id, objective_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_learning_evidence_lesson
  ON public.learning_interaction_events(student_id, lesson_version_id, session_id, sequence_number);

ALTER TABLE public.learning_interaction_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Students can insert own learning evidence" ON public.learning_interaction_events;
CREATE POLICY "Students can insert own learning evidence"
  ON public.learning_interaction_events FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = student_id);

DROP POLICY IF EXISTS "Students can read own learning evidence" ON public.learning_interaction_events;
CREATE POLICY "Students can read own learning evidence"
  ON public.learning_interaction_events FOR SELECT TO authenticated
  USING ((select auth.uid()) = student_id);

DROP POLICY IF EXISTS "Admins can read learning evidence" ON public.learning_interaction_events;
CREATE POLICY "Admins can read learning evidence"
  ON public.learning_interaction_events FOR SELECT TO authenticated
  USING (has_role((select auth.uid()), 'admin'::app_role));

COMMENT ON TABLE public.learning_interaction_events IS
  'Privacy-minimized, idempotent evidence events. It never stores learner answers, prompts or raw lesson text.';
