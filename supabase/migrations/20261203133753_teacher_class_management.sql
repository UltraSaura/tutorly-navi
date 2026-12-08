-- Keep the existing administrator policies and require a current teacher role
-- for access through the ownership policies.
alter policy "Teachers can view own classes" on public.classes
  to authenticated
  using ((select family_private.session_live()) and public.has_role((select auth.uid()), 'teacher') and teacher_id in (
    select id from public.teachers where user_id = (select auth.uid())
  ));

alter policy "Teachers can manage own classes" on public.classes
  to authenticated
  using ((select family_private.session_live()) and public.has_role((select auth.uid()), 'teacher') and teacher_id in (
    select id from public.teachers where user_id = (select auth.uid())
  ))
  with check ((select family_private.session_live()) and public.has_role((select auth.uid()), 'teacher') and teacher_id in (
    select id from public.teachers where user_id = (select auth.uid())
  ));

alter policy "Teachers can view class students" on public.class_student_links
  to authenticated
  using ((select family_private.session_live()) and public.has_role((select auth.uid()), 'teacher') and class_id in (
    select c.id from public.classes c
    join public.teachers t on t.id = c.teacher_id
    where t.user_id = (select auth.uid())
  ));

drop policy "Teachers can manage class students" on public.class_student_links;

create policy "Teachers can remove class students" on public.class_student_links
  for delete to authenticated
  using ((select family_private.session_live()) and public.has_role((select auth.uid()), 'teacher') and class_id in (
    select c.id from public.classes c
    join public.teachers t on t.id = c.teacher_id
    where t.user_id = (select auth.uid())
  ));

create function public.teacher_unique_student_count()
returns bigint
language sql stable security invoker set search_path = ''
as $$
  select count(distinct link.student_id)
  from public.class_student_links link
  join public.classes c on c.id = link.class_id
  join public.teachers t on t.id = c.teacher_id
  where t.user_id = (select auth.uid())
    and (select family_private.session_live()) and public.has_role((select auth.uid()), 'teacher');
$$;

revoke all on function public.teacher_unique_student_count() from public, anon;
grant execute on function public.teacher_unique_student_count() to authenticated;

-- Roster removal edits the teacher-owned membership rather than learner work.
-- Preserve the existing family write rule for all other class-link deletions.
alter policy family_delete_student_id on public.class_student_links
  using (family_private.can_write_learner(student_id) or (
    (select family_private.session_live()) and public.has_role((select auth.uid()), 'teacher') and class_id in (
      select c.id from public.classes c
      join public.teachers t on t.id = c.teacher_id
      where t.user_id = (select auth.uid())
    )
  ));

-- Return the minimal profile fields required by the roster. A users SELECT
-- policy would expose all readable profile columns, including email.
create function family_private.teacher_class_roster(target_class uuid)
returns table (
  student_id uuid, first_name text, last_name text, level_code text,
  country_code text, enrolled_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select l.student_id, u.first_name, u.last_name, u.curriculum_level_code,
    u.curriculum_country_code, l.enrolled_at
  from public.class_student_links l
  join public.users u on u.id = l.student_id
  join public.classes c on c.id = l.class_id
  join public.teachers t on t.id = c.teacher_id
  where l.class_id = target_class and t.user_id = auth.uid()
    and family_private.session_live() and public.has_role(auth.uid(), 'teacher')
  order by l.enrolled_at, l.student_id;
$$;

create function public.teacher_class_roster(target_class uuid)
returns table (
  student_id uuid, first_name text, last_name text, level_code text,
  country_code text, enrolled_at timestamptz
)
language sql stable security invoker set search_path = '' as $$
  select * from family_private.teacher_class_roster(target_class);
$$;

revoke all on function family_private.teacher_class_roster(uuid), public.teacher_class_roster(uuid) from public, anon;
grant execute on function family_private.teacher_class_roster(uuid), public.teacher_class_roster(uuid) to authenticated;
