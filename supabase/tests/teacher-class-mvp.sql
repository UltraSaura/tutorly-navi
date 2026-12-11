\set ON_ERROR_STOP on
-- Run only against an empty, isolated PostgreSQL 16 database as its owner.
-- Auth request-setting shims and catalogue rows below stand in for local Supabase.
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema auth;
create schema extensions;
create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
create table auth.sessions (id uuid primary key, user_id uuid references auth.users);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create function auth.jwt() returns jsonb language sql stable as $$
  select jsonb_build_object('session_id', current_setting('request.jwt.claim.sub', true))
$$;
grant usage on schema auth to authenticated, anon;
create type public.app_role as enum ('admin', 'teacher');
create table public.users (
  id uuid primary key references auth.users, user_type text, approval_status text,
  first_name text, last_name text, curriculum_country_code text, curriculum_level_code text
);
alter table public.users enable row level security;
create table public.user_roles (user_id uuid references auth.users, role app_role, unique(user_id, role));
create table public.guardians (id uuid primary key, user_id uuid references public.users);
create table public.children (id uuid primary key, user_id uuid references public.users, status text);
create table public.guardian_child_links (guardian_id uuid references public.guardians, child_id uuid references public.children);
create table public.exercise_history (id uuid primary key, user_id uuid references public.users);
create table public.exercise_attempts (id uuid primary key, exercise_history_id uuid references public.exercise_history);
create table public.exercise_explanations_cache (id uuid primary key, exercise_hash text);
create table public.school_levels (country_code text, level_code text);
create table public.subjects (id uuid primary key, country_code text, is_active boolean);
create table public.objectives (subject_id_uuid uuid references public.subjects, level text);
create function public.update_updated_at_column() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end;
$$;

\ir ../migrations/20251116035835_e169fe28-5e6c-430d-aa2c-1829e42da2c7.sql
\ir ../migrations/20261009192443_family_profiles.sql
\ir ../migrations/20261203133753_teacher_class_management.sql
\ir ../migrations/20261203134121_teacher_class_invitations.sql
\ir ../migrations/20261211120000_teacher_portal_completion.sql

-- The full library migration is covered by its dedicated PostgreSQL job. This
-- fixture models its service-only coordination table for the RLS regression.
create table public.pedagogical_example_generation_claims (
  claim_key text primary key,
  claimed_at timestamptz not null default now(),
  expires_at timestamptz not null
);
grant all on public.pedagogical_example_generation_claims to service_role;

grant select on all tables in schema public to authenticated;
grant insert, update, delete on public.classes, public.class_student_links to authenticated;
\ir ../migrations/20261211130000_lock_internal_security_tables.sql
alter table public.user_roles enable row level security;
create policy own_roles on public.user_roles for select to authenticated using (user_id = auth.uid());

create function public.check_teacher_test(result boolean, label text) returns void language plpgsql as $$
begin
  if result is distinct from true then raise exception 'FAILED: %', label; end if;
  raise notice 'PASS: %', label;
end
$$;

insert into auth.users(id)
select ('00000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 7) n;
insert into auth.sessions select id, id from auth.users;
insert into public.users (id, user_type, approval_status, first_name, last_name)
select id, case right(id::text, 1)
  when '1' then 'teacher' when '2' then 'teacher' when '5' then 'parent'
  when '6' then 'parent' else 'student' end, 'approved', 'Fixture', right(id::text, 1)
from auth.users;
insert into public.guardians select id, id from public.users where user_type = 'parent';
insert into public.children select id, id, 'active' from public.users where user_type = 'student';
insert into public.guardian_child_links values
  ('00000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000004'),
  ('00000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-000000000007');
insert into family_private.rollout_accounts(account_id) values ('00000000-0000-0000-0000-000000000005');
insert into public.school_levels values ('FR', 'CM2');
insert into public.subjects values ('10000000-0000-0000-0000-000000000001', 'FR', true);
insert into public.objectives values ('10000000-0000-0000-0000-000000000001', 'CM2');

select public.check_teacher_test((select bool_and(c.relrowsecurity) from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where (n.nspname='family_private' and c.relname in ('pins','grants','attempts'))
     or (n.nspname='public' and c.relname='pedagogical_example_generation_claims')),
  'family credentials, grants, rate limits, and example claims enforce RLS');
select public.check_teacher_test(not exists (
  select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where ((n.nspname='family_private' and c.relname in ('pins','grants','attempts'))
     or (n.nspname='public' and c.relname='pedagogical_example_generation_claims'))
    and (has_table_privilege('anon',c.oid,'select') or has_table_privilege('anon',c.oid,'insert')
      or has_table_privilege('anon',c.oid,'update') or has_table_privilege('anon',c.oid,'delete')
      or has_table_privilege('authenticated',c.oid,'select') or has_table_privilege('authenticated',c.oid,'insert')
      or has_table_privilege('authenticated',c.oid,'update') or has_table_privilege('authenticated',c.oid,'delete'))
  ),
  'internal security tables have no direct anon or authenticated CRUD grants');
select public.check_teacher_test(has_table_privilege('service_role','public.pedagogical_example_generation_claims','insert')
  and has_table_privilege('service_role','public.pedagogical_example_generation_claims','delete'),
  'trusted Edge Function service role retains example-generation claim access');

set role anon;
select public.check_teacher_test(not has_function_privilege(current_user,'public.family_unlock_parent(text)','execute')
  and not has_function_privilege(current_user,'public.family_select_child(uuid)','execute'),
  'anonymous callers cannot unlock or select family profiles');
reset role;

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000005';
set role service_role;
select public.family_set_pin('00000000-0000-0000-0000-000000000005','00000000-0000-0000-0000-000000000005','654321');
insert into public.pedagogical_example_generation_claims(claim_key,expires_at)
  values('fixture-example-generation','infinity') on conflict do nothing;
delete from public.pedagogical_example_generation_claims where claim_key='fixture-example-generation';
reset role;

set role authenticated;
select public.check_teacher_test(not has_function_privilege(current_user,'public.family_set_pin(uuid,uuid,text)','execute')
  and not has_function_privilege(current_user,'public.family_pin_reauth_attempt(uuid,uuid)','execute'),
  'PIN storage and password-re-auth limiter are service-role only');
select public.check_teacher_test(public.family_unlock_parent('123456')->>'error'='invalid_pin',
  'incorrect parent PIN is rejected without issuing a grant');
select (public.family_unlock_parent('654321')->>'token') as test_parent_token \gset
select set_config('request.headers',jsonb_build_object('x-family-grant', :'test_parent_token')::text,false) is not null;
select public.check_teacher_test(public.family_parent_authorized(),
  'correct PIN issues a session-bound parent authorization');
select (public.family_select_child('00000000-0000-0000-0000-000000000004')->>'token') as test_child_token \gset
select set_config('request.headers',jsonb_build_object('x-family-grant', :'test_child_token')::text,false) is not null;
select public.check_teacher_test(not public.family_parent_authorized()
  and public.family_current_learner()='00000000-0000-0000-0000-000000000004'::uuid,
  'child selection grants only the authorized linked learner profile');
do $$ begin
  begin
    perform public.family_select_child('00000000-0000-0000-0000-000000000007');
    raise exception 'Unrelated child profile selected';
  exception when insufficient_privilege then raise notice 'PASS: unrelated family child selection denied'; end;
end $$;
select (public.family_unlock_parent('654321')->>'token') as restored_parent_token \gset
select set_config('request.headers',jsonb_build_object('x-family-grant', :'restored_parent_token')::text,false) is not null;
select public.check_teacher_test(public.family_parent_authorized(),
  'parent PIN can restore parent authorization after child profile switching');
do $$ declare attempt integer; result jsonb; begin
  for attempt in 1..3 loop result := public.family_unlock_parent('111111'); end loop;
  result := public.family_unlock_parent('111111');
  if result->>'error' <> 'rate_limited' then raise exception 'PIN attempt limit was not enforced'; end if;
  raise notice 'PASS: PIN attempts are rate limited across committed calls';
end $$;
reset role;

set role anon;
select public.check_teacher_test(not has_function_privilege(
  current_user, 'public.use_class_invitation(text,uuid,boolean)', 'execute'), 'anonymous join RPC denied');
reset role;

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select public.create_teacher_class('First class','fr','cm2','10000000-0000-0000-0000-000000000001','2026-2027') as class_one \gset
select public.create_teacher_class('Second class','fr','cm2','10000000-0000-0000-0000-000000000001','2026-2027') as class_two \gset
select (:'class_one'::jsonb->>'classId') as class_one_id, (:'class_one'::jsonb#>>'{invitation,code}') as code_one,
       (:'class_two'::jsonb->>'classId') as class_two_id, (:'class_two'::jsonb#>>'{invitation,code}') as code_two \gset
select public.check_teacher_test(:'code_one' ~ '^[A-HJ-NP-Z2-9]{12}$' and :'code_one' <> :'code_two', 'class creation issues unique 12-character codes');
select public.check_teacher_test(public.manage_class_invitation(:'class_one_id','status')->>'code' is null, 'status cannot recover raw code');

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
select public.check_teacher_test(jsonb_array_length(public.teacher_portal_rpc('enrollment_queue',jsonb_build_object('class_id',:'class_one_id'))) = 0, 'unrelated teacher cannot review another class requests');
with changed as (update public.classes set name = 'Other' where id = :'class_one_id' returning id)
select public.check_teacher_test(not exists(select 1 from changed), 'teacher cannot edit another class');
select set_config('test.target_class', :'class_one_id', false);
do $$
begin
  begin
    perform public.manage_class_invitation(current_setting('test.target_class')::uuid, 'rotate');
    raise exception 'Other teacher rotated the code';
  exception when insufficient_privilege then
    raise notice 'PASS: other teacher cannot rotate the code';
  end;
end $$;

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
do $$
begin
  begin
    perform public.create_teacher_class('Denied','fr','cm2','10000000-0000-0000-0000-000000000001','2026-2027');
    raise exception 'Non-teacher created a class';
  exception when insufficient_privilege then
    raise notice 'PASS: non-teacher cannot create class';
  end;
end $$;
select public.check_teacher_test(public.use_class_invitation(:'code_one',null,false) =
  '{"status":"preview","className":"First class","teacherName":"Fixture 1"}', 'student preview contains only class and teacher context');
select public.check_teacher_test(public.use_class_invitation(:'code_one',null,true)->>'status' = 'pending', 'student creates request but is not enrolled');
select public.check_teacher_test(public.use_class_invitation(:'code_one',null,true)->>'status' = 'pending', 'duplicate request remains pending without a duplicate row');
select public.check_teacher_test((select count(*)=0 from public.teacher_class_roster(:'class_one_id')), 'request cannot bypass teacher approval');
select public.check_teacher_test(public.use_class_invitation(:'code_two',null,true)->>'status' = 'pending', 'student can request another class without direct enrollment');
select public.check_teacher_test(public.use_class_invitation('bad',null,false)->>'status' = 'unavailable', 'invalid code uses generic response');
select public.check_teacher_test(public.use_class_invitation(:'code_one',null,false)->>'status' = 'unavailable', 'valid code is blocked after attempt budget is spent');
select public.check_teacher_test(not exists(select 1 from public.teacher_class_roster(:'class_one_id')), 'student cannot read the roster');

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select public.check_teacher_test(jsonb_array_length(public.teacher_portal_rpc('enrollment_queue',jsonb_build_object('class_id',:'class_one_id'))) = 1, 'duplicate submissions produce one teacher queue row');
select (public.teacher_portal_rpc('enrollment_queue',jsonb_build_object('class_id',:'class_one_id'))->0->>'id') as request_one \gset
select set_config('test.request_one', :'request_one', false);
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$
begin
  begin
    perform public.teacher_portal_rpc('enrollment_accept',jsonb_build_object('request_id',current_setting('test.request_one')));
    raise exception 'Unrelated teacher accepted another class request';
  exception when insufficient_privilege then raise notice 'PASS: cross-class request decision denied'; end;
end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select public.teacher_portal_rpc('enrollment_accept',jsonb_build_object('request_id',:'request_one'));
select public.check_teacher_test(exists(select 1 from public.class_student_links where class_id=:'class_one_id' and student_id='00000000-0000-0000-0000-000000000003'), 'approval atomically creates membership');
select public.check_teacher_test(public.teacher_unique_student_count() = 1, 'dashboard counts students across classes once');
select public.check_teacher_test((select count(*) from public.teacher_class_roster(:'class_one_id')) = 1, 'teacher can read own roster');
select public.manage_class_invitation(:'class_two_id','rotate')->>'code' as rotated \gset
select public.check_teacher_test(:'rotated' <> :'code_two', 'rotate produces a fresh code');

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000005';
select set_config('request.headers', '{}', false);
select public.check_teacher_test(public.use_class_invitation(:'rotated','00000000-0000-0000-0000-000000000004',true)->>'status' = 'unavailable',
  'family JWT without parent grant cannot enroll a child');
reset role;
select family_private.issue_grant('parent')->>'token' as parent_token \gset
select set_config('request.headers', jsonb_build_object('x-family-grant', :'parent_token')::text, false) is not null;
set role authenticated;
select public.check_teacher_test(public.use_class_invitation(:'rotated','00000000-0000-0000-0000-000000000007',true)->>'status' = 'unavailable',
  'parent cannot enroll another family child');
select public.check_teacher_test(public.use_class_invitation(:'code_two','00000000-0000-0000-0000-000000000004',true)->>'status' = 'unavailable',
  'old code fails after rotation');
select public.check_teacher_test(public.use_class_invitation(:'rotated','00000000-0000-0000-0000-000000000004',true)->>'status' = 'pending',
  'unlocked parent requests enrollment for linked child without direct membership');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select (public.teacher_portal_rpc('enrollment_queue',jsonb_build_object('class_id',:'class_two_id'))->0->>'id') as request_two \gset
select public.teacher_portal_rpc('enrollment_accept',jsonb_build_object('request_id',:'request_two'));
select (public.teacher_portal_rpc('announcement_publish',jsonb_build_object('class_id',:'class_two_id','title','Class update','body','Bring your workbook.'))->>'id') as announcement_id \gset
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
select public.check_teacher_test(public.teacher_portal_rpc('my_announcements',jsonb_build_object('class_id',:'class_two_id'))->0->>'id' = :'announcement_id', 'enrolled learner sees class announcement');
select public.check_teacher_test(public.teacher_portal_rpc('notifications')->0->>'event_type' = 'class_announcement', 'enrolled learner receives announcement notification');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000005';
select public.check_teacher_test(public.teacher_portal_rpc('my_announcements',jsonb_build_object('class_id',:'class_two_id','child_id','00000000-0000-0000-0000-000000000004'))->0->>'id' = :'announcement_id', 'authorized guardian sees enrolled child announcement');
select (public.teacher_portal_rpc('send_message',jsonb_build_object('class_id',:'class_two_id','child_id','00000000-0000-0000-0000-000000000004','body','Please share the weekly plan.'))->>'conversation_id') as conversation_id \gset
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select public.check_teacher_test(public.teacher_portal_rpc('notifications')->0->>'event_type' = 'private_message', 'guardian message notifies the teacher');
select public.check_teacher_test(jsonb_array_length(public.teacher_portal_rpc('conversations',jsonb_build_object('class_id',:'class_two_id'))) = 1, 'class teacher can access the guardian conversation');
select public.teacher_portal_rpc('send_message',jsonb_build_object('conversation_id',:'conversation_id','body','I will send the plan today.'));
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
select public.check_teacher_test(public.teacher_portal_rpc('messages',jsonb_build_object('conversation_id',:'conversation_id')) = '[]', 'student cannot read private parent-teacher messages');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
select public.check_teacher_test(not exists(select 1 from jsonb_array_elements(public.teacher_portal_rpc('notifications')) n where n->>'event_type'='class_announcement'), 'non-recipient classmate receives no announcement notification');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000005';
select public.check_teacher_test(jsonb_array_length(public.teacher_portal_rpc('messages',jsonb_build_object('conversation_id',:'conversation_id'))) = 2, 'guardian can read private conversation history');
select public.check_teacher_test(public.teacher_portal_rpc('notifications')->0->>'event_type' = 'private_message', 'teacher reply notifies the guardian');
select public.check_teacher_test(not exists(select from public.users where id = '00000000-0000-0000-0000-000000000007'),
  'parent cannot read another family learner');

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
with removed as (delete from public.class_student_links where class_id = :'class_two_id' returning id)
select public.check_teacher_test(not exists(select from removed), 'other teacher cannot remove roster links');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select public.manage_class_invitation(:'class_two_id','revoke');
with removed as (delete from public.class_student_links where class_id = :'class_two_id'
  and student_id = '00000000-0000-0000-0000-000000000004' returning id)
select public.check_teacher_test((select count(*) from removed) = 1, 'owner can remove a roster link');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
select public.check_teacher_test(public.teacher_portal_rpc('my_announcements',jsonb_build_object('class_id',:'class_two_id')) = '[]', 'removed learner loses announcement access');
select public.check_teacher_test(public.teacher_portal_rpc('messages',jsonb_build_object('conversation_id',:'conversation_id')) = '[]', 'removed learner cannot access a private conversation');
reset role;
select public.check_teacher_test(not exists(select 1 from family_private.parent_teacher_conversations where id=:'conversation_id'), 'class membership ending purges its private conversation');
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000006';
select public.check_teacher_test(public.use_class_invitation(:'rotated','00000000-0000-0000-0000-000000000007',true)->>'status' = 'unavailable',
  'revoked code fails');
select public.check_teacher_test(public.use_class_invitation(:'code_one','00000000-0000-0000-0000-000000000007',true)->>'status' = 'pending',
  'legacy guardian can request enrollment for linked child');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select (value->>'id') as approval_request from jsonb_array_elements(public.teacher_portal_rpc('enrollment_queue',jsonb_build_object('class_id',:'class_one_id')))
  where value->>'learner_id'='00000000-0000-0000-0000-000000000007' limit 1 \gset
select public.teacher_portal_rpc('enrollment_accept',jsonb_build_object('request_id',:'approval_request'));
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000005';
select public.check_teacher_test(public.use_class_invitation(:'code_one','00000000-0000-0000-0000-000000000004',true)->>'status' = 'pending',
  'linked guardian can request another class for the authorized child');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select (value->>'id') as refusal_request from jsonb_array_elements(public.teacher_portal_rpc('enrollment_queue',jsonb_build_object('class_id',:'class_one_id')))
  where value->>'learner_id'='00000000-0000-0000-0000-000000000004' limit 1 \gset
select public.teacher_portal_rpc('enrollment_refuse',jsonb_build_object('request_id',:'refusal_request'));
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
select public.check_teacher_test(public.teacher_portal_rpc('notifications')->0->>'event_type' = 'enrollment_refused', 'refusal sends an in-app notification to the learner');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000005';
select public.check_teacher_test(public.teacher_portal_rpc('notifications')->0->>'event_type' = 'enrollment_refused', 'refusal sends an in-app notification to the linked guardian');

reset role;
update family_private.class_invitations set expires_at = now() - interval '1 minute'
where class_id = :'class_one_id';
set role authenticated;
select public.check_teacher_test(public.use_class_invitation(:'code_one','00000000-0000-0000-0000-000000000007',true)->>'status' = 'unavailable',
  'expired code cannot create an enrollment');
