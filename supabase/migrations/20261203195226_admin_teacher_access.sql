-- Let administrators grant/revoke teacher access without deleting a
-- teacher's profile, classes, assignments, or student records.
CREATE OR REPLACE FUNCTION public.admin_list_teacher_access()
RETURNS TABLE (
  user_id uuid,
  email text,
  first_name text,
  last_name text,
  user_type text,
  approval_status text,
  teacher_enabled boolean,
  class_count bigint
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_admin_permission(auth.uid(), 'users.manage') THEN
    RAISE EXCEPTION 'User management permission required' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT u.id, u.email::text, u.first_name::text, u.last_name::text,
    u.user_type::text, u.approval_status::text,
    EXISTS (
      SELECT 1 FROM public.teachers t
      JOIN public.user_roles r ON r.user_id = t.user_id AND r.role::text = 'teacher'
      WHERE t.user_id = u.id
    ),
    (SELECT count(*) FROM public.classes c JOIN public.teachers t ON t.id = c.teacher_id WHERE t.user_id = u.id)
  FROM public.users u
  ORDER BY lower(coalesce(u.email, '')), u.id;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_teacher_access(_target_user uuid, _enabled boolean)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE actor uuid := auth.uid();
BEGIN
  IF actor IS NULL OR NOT public.has_admin_permission(actor, 'users.manage') THEN
    RAISE EXCEPTION 'User management permission required' USING ERRCODE = '42501';
  END IF;
  IF _target_user IS NULL OR _enabled IS NULL THEN
    RAISE EXCEPTION 'Target user and access state are required' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = _target_user)
     OR NOT EXISTS (SELECT 1 FROM public.users WHERE id = _target_user) THEN
    RAISE EXCEPTION 'Target account does not exist' USING ERRCODE = '23503';
  END IF;

  IF _enabled THEN
    -- Add the role first so the profile trigger cannot create it without the
    -- administrator attribution. Existing classes and profile are retained.
    INSERT INTO public.user_roles (user_id, role, created_by)
    VALUES (_target_user, 'teacher'::public.app_role, actor)
    ON CONFLICT (user_id, role) DO NOTHING;
    INSERT INTO public.teachers (user_id)
    VALUES (_target_user)
    ON CONFLICT (user_id) DO NOTHING;
  ELSE
    -- Keep the teacher profile and owned records so disabling access is
    -- reversible and does not cascade-delete classes or homework.
    DELETE FROM public.user_roles
    WHERE user_id = _target_user AND role::text = 'teacher';
  END IF;

  INSERT INTO public.admin_audit_log (admin_id, action, target_table, target_id, details)
  VALUES (actor, CASE WHEN _enabled THEN 'teacher_access_granted' ELSE 'teacher_access_revoked' END,
    'user_roles', _target_user, jsonb_build_object('teacher_access', _enabled));
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_teacher_access() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_set_teacher_access(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_teacher_access() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_teacher_access(uuid, boolean) TO authenticated;
