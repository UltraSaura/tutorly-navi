create table family_private.class_invitations (
  class_id uuid primary key references public.classes(id) on delete cascade,
  code_hash bytea not null unique,
  expires_at timestamptz not null,
  revoked_at timestamptz
);
alter table family_private.class_invitations enable row level security;
revoke all on family_private.class_invitations from public, anon, authenticated;

create function family_private.manage_class_invitation(target_class uuid, action text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  secret text;
  expiry timestamptz;
begin
  if not family_private.session_live() or not public.has_role(auth.uid(), 'teacher')
    or not exists (
      select 1 from public.classes c join public.teachers t on t.id = c.teacher_id
      where c.id = target_class and t.user_id = auth.uid()
    ) then
    raise exception 'Class access required' using errcode = '42501';
  end if;

  if action = 'rotate' then
    secret := encode(extensions.gen_random_bytes(18), 'hex');
    expiry := now() + interval '30 days';
    insert into family_private.class_invitations(class_id, code_hash, expires_at)
    values (target_class, extensions.digest(secret, 'sha256'), expiry)
    on conflict (class_id) do update
      set code_hash = excluded.code_hash, expires_at = excluded.expires_at, revoked_at = null;
  elsif action = 'revoke' then
    update family_private.class_invitations set revoked_at = now() where class_id = target_class;
  elsif action = 'status' then
    select expires_at into expiry from family_private.class_invitations
      where class_id = target_class and revoked_at is null and expires_at > now();
  else
    raise exception 'Invalid invitation action' using errcode = '22023';
  end if;

  return jsonb_build_object('code', secret, 'expiresAt', expiry);
end
$$;

create function family_private.use_class_invitation(invite_code text, target_child uuid, redeem boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  learner uuid;
  invitation record;
  inserted integer;
  unavailable constant jsonb := '{"status":"unavailable"}';
begin
  if not family_private.session_live() then
    return unavailable;
  end if;

  if target_child is not null then
    if not (family_private.parent_unlocked() or family_private.legacy_guardian())
      or not family_private.owns_child(target_child) then
      return unavailable;
    end if;
    select user_id into learner from public.children where id = target_child and status = 'active';
  else
    learner := family_private.learner_id();
  end if;
  if not exists (
    select 1 from public.users
    where id = learner and user_type = 'student' and approval_status = 'approved'
  ) then
    return unavailable;
  end if;
  if not family_private.spend_attempt(auth.uid(), 'class_invitation') then
    return unavailable;
  end if;
  if invite_code is null or invite_code !~ '^[0-9a-f]{36}$' then
    return unavailable;
  end if;

  select i.class_id, c.name, u.first_name, u.last_name into invitation
  from family_private.class_invitations i
  join public.classes c on c.id = i.class_id
  join public.teachers t on t.id = c.teacher_id
  join public.users u on u.id = t.user_id
  where i.code_hash = extensions.digest(invite_code, 'sha256')
    and i.revoked_at is null and i.expires_at > now()
    and u.approval_status = 'approved'
    and exists (select 1 from public.user_roles where user_id = t.user_id and role = 'teacher')
  for share of i;
  if not found then return unavailable; end if;

  if not redeem then
    return jsonb_build_object(
      'status', 'preview', 'className', invitation.name,
      'teacherName', concat_ws(' ', invitation.first_name, invitation.last_name)
    );
  end if;

  insert into public.class_student_links(class_id, student_id) values (invitation.class_id, learner)
  on conflict (class_id, student_id) do nothing;
  get diagnostics inserted = row_count;
  return jsonb_build_object('status', case when inserted = 1 then 'joined' else 'already_joined' end);
end
$$;

create function public.manage_class_invitation(target_class uuid, action text)
returns jsonb language sql security invoker set search_path = '' as $$
  select family_private.manage_class_invitation(target_class, action);
$$;
create function public.use_class_invitation(invite_code text, target_child uuid, redeem boolean)
returns jsonb language sql security invoker set search_path = '' as $$
  select family_private.use_class_invitation(invite_code, target_child, redeem);
$$;

revoke all on function family_private.manage_class_invitation(uuid, text),
  family_private.use_class_invitation(text, uuid, boolean),
  public.manage_class_invitation(uuid, text),
  public.use_class_invitation(text, uuid, boolean) from public, anon;
grant execute on function family_private.manage_class_invitation(uuid, text),
  family_private.use_class_invitation(text, uuid, boolean),
  public.manage_class_invitation(uuid, text),
  public.use_class_invitation(text, uuid, boolean) to authenticated;

create function public.create_teacher_class(
  class_name text, class_country text, class_level text, class_subject uuid, class_year text
)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  owner_id uuid;
  new_class_id uuid;
  invitation jsonb;
begin
  if not family_private.session_live() or not public.has_role(auth.uid(), 'teacher') then
    raise exception 'Teacher access required' using errcode = '42501';
  end if;
  select id into owner_id from public.teachers where user_id = auth.uid();
  if owner_id is null then
    raise exception 'Teacher access required' using errcode = '42501';
  end if;

  if class_name is null or char_length(btrim(class_name)) not between 1 and 100
    or class_year is null or class_year !~ '^20[0-9]{2}-20[0-9]{2}$' then
    raise exception 'Invalid class fields' using errcode = '22023';
  end if;
  if substring(class_year from 6)::int <> substring(class_year for 4)::int + 1
    or not exists (select 1 from public.school_levels l
      where lower(l.country_code) = class_country and lower(l.level_code) = class_level)
    or not exists (select 1 from public.subjects s
      join public.objectives o on o.subject_id_uuid = s.id
      where s.id = class_subject and s.is_active and lower(s.country_code) = class_country and lower(o.level) = class_level) then
    raise exception 'Invalid curriculum or school year' using errcode = '22023';
  end if;

  insert into public.classes(name, teacher_id, country_code, level_code, subject_id, school_year)
  values (btrim(class_name), owner_id, class_country, class_level, class_subject::text, class_year)
  returning id into new_class_id;

  invitation := family_private.manage_class_invitation(new_class_id, 'rotate');
  return jsonb_build_object('classId', new_class_id, 'invitation', invitation);
end
$$;

revoke all on function public.create_teacher_class(text, text, text, uuid, text) from public, anon;
grant execute on function public.create_teacher_class(text, text, text, uuid, text) to authenticated;
