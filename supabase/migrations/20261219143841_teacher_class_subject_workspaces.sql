-- A primary class owns many subject workspaces, but only one roster/invitation.
-- Custom subjects are private class data, never rows in the official curriculum.
create table family_private.class_subject_workspaces (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  curriculum_subject_id uuid references public.subjects(id),
  custom_name text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (class_id, id),
  check ((curriculum_subject_id is not null and custom_name is null)
      or (curriculum_subject_id is null and char_length(btrim(custom_name)) between 1 and 80 and custom_name is not null))
);
create unique index class_subject_curriculum_unique on family_private.class_subject_workspaces(class_id,curriculum_subject_id)
  where curriculum_subject_id is not null;
create unique index class_subject_custom_unique on family_private.class_subject_workspaces(class_id,lower(btrim(custom_name)))
  where custom_name is not null;
alter table family_private.class_subject_workspaces enable row level security;
revoke all on family_private.class_subject_workspaces from public, anon, authenticated;

alter table family_private.class_homework add column class_subject_id uuid;
alter table family_private.class_homework add constraint class_homework_subject_scope_fkey
  foreign key (class_id,class_subject_id) references family_private.class_subject_workspaces(class_id,id);
create index class_homework_subject_idx on family_private.class_homework(class_id,class_subject_id);

-- Keep a workspace association valid even when an existing draft is edited via
-- the original homework endpoint. No change to historical unassigned homework.
create function family_private.check_class_homework_subject()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.class_subject_id is not null and not exists (
    select from family_private.class_subject_workspaces w
    where w.class_id=new.class_id and w.id=new.class_subject_id
      and (w.curriculum_subject_id is null or exists (
        select from public.quiz_banks b where b.id::text=new.bank_id and b.subject_id::text=w.curriculum_subject_id::text))
  ) then raise exception 'Homework subject mismatch' using errcode='22023'; end if;
  return new;
end $$;
revoke all on function family_private.check_class_homework_subject() from public, anon, authenticated;
create trigger class_homework_subject_guard before insert or update of bank_id,class_subject_id,class_id
  on family_private.class_homework for each row execute function family_private.check_class_homework_subject();

create function family_private.teacher_class_subjects(class_key uuid, action text, input jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare cls public.classes; wk family_private.class_subject_workspaces; subject_key uuid;
  custom_label text; homework_id uuid; response jsonb;
begin
  if not family_private.session_live() or not public.has_role(auth.uid(),'teacher') then
    raise exception 'Teacher access required' using errcode='42501';
  end if;
  select c.* into cls from public.classes c join public.teachers t on c.teacher_id=t.id
    where c.id=class_key and t.user_id=auth.uid();
  if not found then raise exception 'Class access required' using errcode='42501'; end if;
  if cls.subject_id is not null or lower(coalesce(cls.country_code,'')) <> 'fr'
     or lower(coalesce(cls.level_code,'')) not in ('cp','ce1','ce2','cm1','cm2') then
    raise exception 'Generalist primary class required' using errcode='22023';
  end if;
  if action='list' then
    return jsonb_build_object(
      'subjects',coalesce((select jsonb_agg(jsonb_build_object('id',w.id,'subject_id',w.curriculum_subject_id,
        'name',coalesce(s.name,w.custom_name),'archived',w.archived_at is not null)
        order by w.archived_at is not null,coalesce(s.name,w.custom_name))
        from family_private.class_subject_workspaces w left join public.subjects s on s.id=w.curriculum_subject_id
        where w.class_id=class_key),'[]'::jsonb),
      'available',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name) order by s.name)
        from public.subjects s where s.is_active and lower(s.country_code)=lower(cls.country_code)
        and exists(select from public.objectives o where o.subject_id_uuid=s.id and lower(o.level)=lower(cls.level_code))
        and not exists(select from family_private.class_subject_workspaces w where w.class_id=class_key
          and w.curriculum_subject_id=s.id)),'[]'::jsonb));
  elsif action in ('add_curriculum','add_all') then
    subject_key:=nullif(input->>'subject_id','')::uuid;
    if action='add_curriculum' and not exists (
      select from public.subjects s where s.id=subject_key and s.is_active and lower(s.country_code)=lower(cls.country_code)
       and exists (select from public.objectives o where o.subject_id_uuid=s.id and lower(o.level)=lower(cls.level_code))
    ) then raise exception 'Invalid curriculum subject' using errcode='22023'; end if;
    insert into family_private.class_subject_workspaces(class_id,curriculum_subject_id)
      select class_key,s.id from public.subjects s where s.is_active and lower(s.country_code)=lower(cls.country_code)
        and exists(select from public.objectives o where o.subject_id_uuid=s.id and lower(o.level)=lower(cls.level_code))
        and (action='add_all' or s.id=subject_key)
      on conflict (class_id,curriculum_subject_id) where curriculum_subject_id is not null
      do nothing;
    return '{"ok":true}'::jsonb;
  elsif action='add_custom' then
    custom_label:=btrim(coalesce(input->>'name',''));
    if char_length(custom_label) not between 1 and 80 then
      raise exception 'Invalid subject name' using errcode='22023'; end if;
    if exists(select from public.subjects s where lower(s.country_code)=lower(cls.country_code)
      and lower(btrim(s.name))=lower(custom_label)
      and exists(select from public.objectives o where o.subject_id_uuid=s.id and lower(o.level)=lower(cls.level_code))) then
      raise exception 'Choose the existing curriculum subject' using errcode='22023'; end if;
    insert into family_private.class_subject_workspaces(class_id,custom_name) values(class_key,custom_label)
      on conflict (class_id,lower(btrim(custom_name))) where custom_name is not null
      do update set archived_at=null;
    return '{"ok":true}'::jsonb;
  end if;
  select * into wk from family_private.class_subject_workspaces
    where class_id=class_key and id=nullif(input->>'workspace_id','')::uuid;
  if not found then raise exception 'Subject access required' using errcode='42501'; end if;
  if action='archive' then
    update family_private.class_subject_workspaces set archived_at=coalesce(archived_at,now()) where id=wk.id;
    return '{"ok":true}'::jsonb;
  elsif action='restore' then
    if wk.curriculum_subject_id is not null and not exists(select from public.subjects s
      where s.id=wk.curriculum_subject_id and s.is_active and lower(s.country_code)=lower(cls.country_code)
      and exists(select from public.objectives o where o.subject_id_uuid=s.id and lower(o.level)=lower(cls.level_code)))
    then raise exception 'Subject no longer available' using errcode='22023'; end if;
    update family_private.class_subject_workspaces set archived_at=null where id=wk.id;
    return '{"ok":true}'::jsonb;
  elsif action='homework_list' then
    return coalesce((select jsonb_agg(to_jsonb(h)-'snapshot' order by h.created_at desc)
      from family_private.class_homework h where h.class_id=class_key
      and (h.class_subject_id=wk.id or (h.class_subject_id is null and wk.curriculum_subject_id is not null
        and exists(select from public.quiz_banks b where b.id::text=h.bank_id
          and b.subject_id::text=wk.curriculum_subject_id::text)))),'[]'::jsonb);
  elsif action='homework_banks' then
    response:=family_private.teacher_homework(class_key,'banks','{}');
    return coalesce((select jsonb_agg(item order by item->>'title') from jsonb_array_elements(response) item
      where wk.curriculum_subject_id is null or exists(select from public.quiz_banks b
        where b.id::text=item->>'id' and b.subject_id::text=wk.curriculum_subject_id::text)),'[]'::jsonb);
  elsif action='save_homework' then
    if wk.archived_at is not null then raise exception 'Archived subject' using errcode='22023'; end if;
    homework_id:=nullif(input->>'id','')::uuid;
    if exists(select from family_private.class_homework h where h.id=homework_id
       and (h.class_id<>class_key or (h.class_subject_id is not null and h.class_subject_id<>wk.id)))
      then raise exception 'Homework access required' using errcode='42501'; end if;
    if wk.curriculum_subject_id is not null and not exists(select from public.quiz_banks b
      where b.id::text=input->>'bank_id' and b.subject_id::text=wk.curriculum_subject_id::text)
      then raise exception 'Homework subject mismatch' using errcode='22023'; end if;
    response:=family_private.teacher_homework(class_key,'save',input);
    update family_private.class_homework set class_subject_id=wk.id where id=homework_id and class_id=class_key;
    return response;
  end if;
  raise exception 'Invalid subject action' using errcode='22023';
end $$;

create function public.teacher_class_subjects(class_key uuid, action text, input jsonb default '{}')
returns jsonb language sql security invoker set search_path = '' as $$
  select family_private.teacher_class_subjects(class_key,action,input);
$$;
revoke all on function family_private.teacher_class_subjects(uuid,text,jsonb),
  public.teacher_class_subjects(uuid,text,jsonb) from public, anon, authenticated;
grant execute on function family_private.teacher_class_subjects(uuid,text,jsonb),
  public.teacher_class_subjects(uuid,text,jsonb) to authenticated;

-- Reconcile the already-deployed nullable primary class contract for clean installs.
create or replace function public.create_teacher_class(class_name text,class_country text,class_level text,class_subject uuid,class_year text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare owner_id uuid; new_class_id uuid; invitation jsonb; primary_generalist boolean;
begin
  if not family_private.session_live() or not public.has_role(auth.uid(),'teacher') then
    raise exception 'Teacher access required' using errcode='42501'; end if;
  select id into owner_id from public.teachers where user_id=auth.uid();
  if owner_id is null then raise exception 'Teacher access required' using errcode='42501'; end if;
  primary_generalist:=lower(coalesce(class_country,''))='fr' and lower(coalesce(class_level,'')) in ('cp','ce1','ce2','cm1','cm2');
  if class_name is null or char_length(btrim(class_name)) not between 1 and 100
    or class_year is null or class_year !~ '^20[0-9]{2}-20[0-9]{2}$' then
    raise exception 'Invalid class fields' using errcode='22023'; end if;
  if substring(class_year from 6)::int<>substring(class_year for 4)::int+1
    or not exists(select from public.school_levels l where lower(l.country_code)=lower(class_country) and lower(l.level_code)=lower(class_level))
    or (class_subject is null and not primary_generalist)
    or (class_subject is not null and not exists(select from public.subjects s join public.objectives o on o.subject_id_uuid=s.id
      where s.id=class_subject and s.is_active and lower(s.country_code)=lower(class_country) and lower(o.level)=lower(class_level)))
    then raise exception 'Invalid curriculum or school year' using errcode='22023'; end if;
  insert into public.classes(name,teacher_id,country_code,level_code,subject_id,school_year)
    values(btrim(class_name),owner_id,lower(class_country),lower(class_level),class_subject::text,class_year) returning id into new_class_id;
  invitation:=family_private.manage_class_invitation(new_class_id,'rotate');
  return jsonb_build_object('classId',new_class_id,'invitation',invitation);
end $$;
revoke all on function public.create_teacher_class(text,text,text,uuid,text) from public,anon;
grant execute on function public.create_teacher_class(text,text,text,uuid,text) to authenticated;
