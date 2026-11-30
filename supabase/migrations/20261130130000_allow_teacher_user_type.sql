-- The existing teacher profile/role triggers and teacher UI require teacher users,
-- but the legacy check constraint omitted that supported user type.
ALTER TABLE public.users
  DROP CONSTRAINT IF EXISTS users_user_type_check;

ALTER TABLE public.users
  ADD CONSTRAINT users_user_type_check
  CHECK (user_type = ANY (ARRAY['student'::text, 'parent'::text, 'teacher'::text, 'admin'::text]));
