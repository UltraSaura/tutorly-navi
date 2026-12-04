-- French primary teachers through CM2 teach multiple subjects. Keep these
-- classes unscoped by subject so each homework assignment can select its own
-- curriculum subject later.
create or replace function public.create_teacher_class(
  class_name text, class_country text, class_level text, class_subject uuid, class_year text
)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  owner_id uuid;
  new_class_id uuid;
  invitation jsonb;
  is_generalist_primary boolean;
begin
  if not family_private.session_live() or not public.has_role(auth.uid(), 'teacher') then
    raise exception 'Teacher access required' using errcode = '42501';
  end if;
  select id into owner_id from public.teachers where user_id = auth.uid();
  if owner_id is null then
    raise exception 'Teacher access required' using errcode = '42501';
  end if;

  is_generalist_primary := lower(coalesce(class_country, '')) = 'fr'
    and lower(coalesce(class_level, '')) in ('cp', 'ce1', 'ce2', 'cm1', 'cm2');

  if class_name is null or char_length(btrim(class_name)) not between 1 and 100
    or class_year is null or class_year !~ '^20[0-9]{2}-20[0-9]{2}$' then
    raise exception 'Invalid class fields' using errcode = '22023';
  end if;
  if substring(class_year from 6)::int <> substring(class_year for 4)::int + 1
    or not exists (select 1 from public.school_levels l
      where lower(l.country_code) = lower(class_country) and lower(l.level_code) = lower(class_level))
    or (class_subject is null and not is_generalist_primary)
    or (class_subject is not null and not exists (select 1 from public.subjects s
      join public.objectives o on o.subject_id_uuid = s.id
      where s.id = class_subject and s.is_active
        and lower(s.country_code) = lower(class_country) and lower(o.level) = lower(class_level))) then
    raise exception 'Invalid curriculum or school year' using errcode = '22023';
  end if;

  insert into public.classes(name, teacher_id, country_code, level_code, subject_id, school_year)
  values (btrim(class_name), owner_id, lower(class_country), lower(class_level), class_subject::text, class_year)
  returning id into new_class_id;

  invitation := family_private.manage_class_invitation(new_class_id, 'rotate');
  return jsonb_build_object('classId', new_class_id, 'invitation', invitation);
end
$$;

revoke all on function public.create_teacher_class(text, text, text, uuid, text) from public, anon;
grant execute on function public.create_teacher_class(text, text, text, uuid, text) to authenticated;
