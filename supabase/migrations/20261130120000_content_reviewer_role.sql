-- Internal Stuwy lesson reviewers are separate from school teacher accounts.
-- Additive only: this migration does not change existing users or content.
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'content_reviewer';

ALTER TABLE public.admin_role_permissions
  DROP CONSTRAINT IF EXISTS admin_role_permissions_role_check;
ALTER TABLE public.admin_role_permissions
  ADD CONSTRAINT admin_role_permissions_role_check
  CHECK (role_name IN ('content_manager', 'content_reviewer', 'curriculum_manager', 'super_admin'));

INSERT INTO public.admin_role_permissions (role_name, capability)
VALUES ('content_reviewer', 'content.read'), ('content_reviewer', 'content.write'), ('content_reviewer', 'content.publish')
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.prevent_unsafe_admin_role_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor uuid := auth.uid(); effective_admin_count integer; removing_effective_admin boolean := false;
BEGIN
  IF (TG_OP = 'INSERT' AND NEW.role::text NOT IN ('admin', 'content_manager', 'content_reviewer', 'curriculum_manager', 'super_admin'))
     OR (TG_OP = 'DELETE' AND OLD.role::text NOT IN ('admin', 'content_manager', 'content_reviewer', 'curriculum_manager', 'super_admin'))
     OR (TG_OP = 'UPDATE' AND OLD.role::text NOT IN ('admin', 'content_manager', 'content_reviewer', 'curriculum_manager', 'super_admin')
         AND NEW.role::text NOT IN ('admin', 'content_manager', 'content_reviewer', 'curriculum_manager', 'super_admin')) THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  IF actor IS NULL OR NOT public.has_admin_permission(actor, 'roles.manage') THEN
    RAISE EXCEPTION 'Only a Super Admin can change administrator roles' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'DELETE' THEN removing_effective_admin := OLD.role::text IN ('admin', 'super_admin');
  ELSIF TG_OP = 'UPDATE' THEN removing_effective_admin := OLD.role::text IN ('admin', 'super_admin') AND NEW.role::text NOT IN ('admin', 'super_admin'); END IF;
  IF removing_effective_admin THEN
    SELECT count(DISTINCT user_id)::integer INTO effective_admin_count FROM public.user_roles WHERE role::text IN ('admin', 'super_admin') AND user_id <> OLD.user_id;
    IF effective_admin_count < 1 THEN RAISE EXCEPTION 'The last Super Admin cannot be removed' USING ERRCODE = '23514'; END IF;
  END IF;
  INSERT INTO public.admin_audit_log (admin_id, action, target_table, target_id, details)
  VALUES (actor, CASE TG_OP WHEN 'INSERT' THEN 'administrator_role_granted' WHEN 'UPDATE' THEN 'administrator_role_changed' ELSE 'administrator_role_revoked' END,
    'user_roles', COALESCE(NEW.user_id, OLD.user_id), jsonb_build_object('previous_role', CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE OLD.role::text END, 'new_role', CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE NEW.role::text END));
  RETURN COALESCE(NEW, OLD);
END; $$;

CREATE OR REPLACE FUNCTION public.admin_set_role(_target_user uuid, _role text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_admin_permission(auth.uid(), 'roles.manage') THEN RAISE EXCEPTION 'Only a Super Admin can assign administrator roles' USING ERRCODE = '42501'; END IF;
  IF _role IS NOT NULL AND _role NOT IN ('content_manager', 'content_reviewer', 'curriculum_manager', 'super_admin') THEN RAISE EXCEPTION 'Unsupported administrator role' USING ERRCODE = '22P02'; END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = _target_user) THEN RAISE EXCEPTION 'Target user does not exist' USING ERRCODE = '23503'; END IF;
  DELETE FROM public.user_roles WHERE user_id = _target_user AND role::text IN ('admin', 'content_manager', 'content_reviewer', 'curriculum_manager', 'super_admin');
  IF _role IS NOT NULL THEN INSERT INTO public.user_roles (user_id, role, created_by) VALUES (_target_user, _role::public.app_role, auth.uid()); END IF;
END; $$;

CREATE OR REPLACE FUNCTION public.admin_list_accounts()
RETURNS TABLE (user_id uuid, email text, first_name text, last_name text, roles text[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT u.id, u.email, u.first_name, u.last_name,
    COALESCE(array_agg(ur.role::text ORDER BY ur.role::text) FILTER (WHERE ur.role::text IN ('admin', 'content_manager', 'content_reviewer', 'curriculum_manager', 'super_admin')), ARRAY[]::text[])
  FROM public.users u LEFT JOIN public.user_roles ur ON ur.user_id = u.id
  WHERE public.has_admin_permission(auth.uid(), 'roles.manage')
  GROUP BY u.id, u.email, u.first_name, u.last_name
  HAVING count(ur.role) FILTER (WHERE ur.role::text IN ('admin', 'content_manager', 'content_reviewer', 'curriculum_manager', 'super_admin')) > 0
  ORDER BY u.email;
$$;
