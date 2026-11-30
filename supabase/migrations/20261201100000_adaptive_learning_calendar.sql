-- Task G: durable, account-isolated adaptive calendar state.
-- Apply only after local replay and explicit staging authorization.
CREATE TABLE IF NOT EXISTS public.student_learning_assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL,
  subject_name text NOT NULL CHECK (length(trim(subject_name)) BETWEEN 1 AND 120),
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 160),
  assessment_date date NOT NULL,
  topic_ids uuid[] NOT NULL DEFAULT '{}',
  available_minutes_per_day integer NOT NULL DEFAULT 60 CHECK (available_minutes_per_day BETWEEN 15 AND 60),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, title, assessment_date),
  UNIQUE (student_id, id)
);

CREATE TABLE IF NOT EXISTS public.student_calendar_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  assessment_id uuid NOT NULL REFERENCES public.student_learning_assessments(id) ON DELETE CASCADE,
  task_key text NOT NULL,
  scheduled_date date NOT NULL,
  kind text NOT NULL CHECK (kind IN ('prerequisite', 'lesson', 'guided_practice', 'independent_practice', 'retrieval', 'transfer')),
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 240),
  resource_id uuid REFERENCES public.topics(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'completed', 'missed')),
  minutes integer NOT NULL CHECK (minutes BETWEEN 5 AND 60),
  reason text NOT NULL CHECK (length(trim(reason)) BETWEEN 1 AND 300),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, task_key),
  CONSTRAINT student_calendar_tasks_assessment_owner_fkey
    FOREIGN KEY (student_id, assessment_id)
    REFERENCES public.student_learning_assessments (student_id, id)
    ON DELETE CASCADE
);

ALTER TABLE public.student_calendar_tasks ADD COLUMN IF NOT EXISTS title text;
UPDATE public.student_calendar_tasks SET title = task_key WHERE title IS NULL;
ALTER TABLE public.student_calendar_tasks ALTER COLUMN title SET NOT NULL;

CREATE TABLE IF NOT EXISTS public.student_calendar_preferences (
  student_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  timezone text NOT NULL DEFAULT 'Europe/Paris' CHECK (length(trim(timezone)) BETWEEN 1 AND 80),
  daily_limit_minutes integer NOT NULL DEFAULT 60 CHECK (daily_limit_minutes BETWEEN 15 AND 60),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.student_learning_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_calendar_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_calendar_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS student_assessments_owner_access ON public.student_learning_assessments;
CREATE POLICY student_assessments_owner_access ON public.student_learning_assessments
  FOR ALL TO authenticated USING (student_id = auth.uid()) WITH CHECK (student_id = auth.uid());

DROP POLICY IF EXISTS student_calendar_tasks_owner_access ON public.student_calendar_tasks;
CREATE POLICY student_calendar_tasks_owner_access ON public.student_calendar_tasks
  FOR ALL TO authenticated USING (student_id = auth.uid()) WITH CHECK (student_id = auth.uid());

DROP POLICY IF EXISTS student_calendar_preferences_owner_access ON public.student_calendar_preferences;
CREATE POLICY student_calendar_preferences_owner_access ON public.student_calendar_preferences
  FOR ALL TO authenticated USING (student_id = auth.uid()) WITH CHECK (student_id = auth.uid());

CREATE INDEX IF NOT EXISTS student_assessments_student_date_idx
  ON public.student_learning_assessments (student_id, assessment_date);
CREATE INDEX IF NOT EXISTS student_calendar_tasks_student_date_idx
  ON public.student_calendar_tasks (student_id, scheduled_date);
