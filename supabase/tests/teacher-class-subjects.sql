\set ON_ERROR_STOP on
\ir teacher-homework.sql
reset role;
-- Match the existing hosted subject catalog's name column in the fixture.
alter table public.subjects add column name text;
update public.subjects set name='Mathematics' where id='10000000-0000-0000-0000-000000000001';
insert into public.subjects(id,country_code,is_active,name) values
 ('10000000-0000-0000-0000-000000000002','FR',true,'French'),
 ('10000000-0000-0000-0000-000000000003','CA',true,'Canadian history'),
 ('10000000-0000-0000-0000-000000000004','FR',true,'Secondary only');
insert into public.objectives values ('10000000-0000-0000-0000-000000000002','CM2'),
 ('10000000-0000-0000-0000-000000000003','CM2'),('10000000-0000-0000-0000-000000000004','6eme');
insert into public.school_levels values ('FR','6eme');
\ir ../migrations/20261219143841_teacher_class_subject_workspaces.sql
select public.check_teacher_test(not has_table_privilege('authenticated','family_private.class_subject_workspaces','select')
  and not has_table_privilege('anon','family_private.class_subject_workspaces','insert')
  and (select relrowsecurity from pg_class where oid='family_private.class_subject_workspaces'::regclass)
  and not has_function_privilege('anon','public.teacher_class_subjects(uuid,text,jsonb)','execute'),
  'subject table private, RLS enabled, RPC authenticated only');

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select public.create_teacher_class('CM2 B','fr','cm2',null,'2026-2027')->>'classId' as primary_class \gset
select set_config('test.primary_class',:'primary_class',false);
select public.check_teacher_test(jsonb_array_length(public.teacher_class_subjects(:'primary_class','list')->'available')=2,
  'only active country and level curriculum subjects available');
select public.teacher_class_subjects(:'primary_class','add_curriculum','{"subject_id":"10000000-0000-0000-0000-000000000001"}');
select public.teacher_class_subjects(:'primary_class','add_all');
select public.teacher_class_subjects(:'primary_class','add_custom','{"name":"Art Studio"}');
select public.teacher_class_subjects(:'primary_class','add_custom','{"name":" art studio "}');
select public.check_teacher_test(jsonb_array_length(public.teacher_class_subjects(:'primary_class','list')->'subjects')=3,
  'two curriculum subjects and one deduplicated custom subject in a single class');
select (item->>'id') as math_workspace from jsonb_array_elements(public.teacher_class_subjects(:'primary_class','list')->'subjects') item where item->>'name'='Mathematics' \gset
select (item->>'id') as custom_workspace from jsonb_array_elements(public.teacher_class_subjects(:'primary_class','list')->'subjects') item where item->>'name'='Art Studio' \gset
select set_config('test.math_workspace',:'math_workspace',false);
select set_config('test.custom_workspace',:'custom_workspace',false);
do $$ begin
  begin
    perform public.teacher_class_subjects(current_setting('test.primary_class')::uuid,'add_curriculum','{"subject_id":"10000000-0000-0000-0000-000000000003"}');
    raise exception 'Wrong country accepted';
  exception when invalid_parameter_value then raise notice 'PASS: wrong curriculum country rejected'; end;
  begin
    perform public.teacher_class_subjects(current_setting('test.primary_class')::uuid,'add_custom','{"name":"Mathematics"}');
    raise exception 'Duplicate official name accepted';
  exception when invalid_parameter_value then raise notice 'PASS: duplicate official name rejected'; end;
  begin
    perform public.create_teacher_class('Secondary','fr','6eme',null,'2026-2027');
    raise exception 'Subjectless secondary class accepted';
  exception when invalid_parameter_value then raise notice 'PASS: sixth grade still requires a subject'; end;
end $$;
reset role;
insert into public.class_student_links(class_id,student_id) values(:'primary_class','00000000-0000-0000-0000-000000000003');
set role authenticated;
select public.check_teacher_test((select count(*)=1 from public.teacher_class_roster(:'primary_class')),
  'one shared pupil roster for all subject workspaces');
select public.check_teacher_test(jsonb_array_length(public.teacher_class_subjects(:'primary_class','homework_banks',jsonb_build_object('workspace_id',:'math_workspace')))=1,
  'official subject filters compatible quiz banks');
select public.teacher_class_subjects(:'primary_class','save_homework',current_setting('test.whole')::jsonb || jsonb_build_object(
 'id','20000000-0000-0000-0000-000000000003','workspace_id',:'math_workspace'));
select public.teacher_class_subjects(:'primary_class','save_homework',current_setting('test.whole')::jsonb || jsonb_build_object(
 'id','20000000-0000-0000-0000-000000000004','workspace_id',:'custom_workspace'));
select public.check_teacher_test(jsonb_array_length(public.teacher_homework(:'primary_class','list'))=2
 and jsonb_array_length(public.teacher_class_subjects(:'primary_class','homework_list',jsonb_build_object('workspace_id',:'math_workspace')))=1
 and jsonb_array_length(public.teacher_class_subjects(:'primary_class','homework_list',jsonb_build_object('workspace_id',:'custom_workspace')))=1,
 'workspace homework is separate but all class homework remains available');
select public.teacher_homework(:'primary_class','publish','{"id":"20000000-0000-0000-0000-000000000003"}');
select public.teacher_class_subjects(:'primary_class','archive',jsonb_build_object('workspace_id',:'math_workspace'));
select public.check_teacher_test(jsonb_array_length(public.teacher_homework(:'primary_class','list'))=2,'archive preserves assigned homework');
select public.teacher_class_subjects(:'primary_class','add_all');
select public.check_teacher_test(exists(select from jsonb_array_elements(public.teacher_class_subjects(:'primary_class','list')->'subjects') item
  where item->>'id'=:'math_workspace' and item->>'archived'='true'), 'add all does not silently restore archived subjects');
select public.teacher_class_subjects(:'primary_class','restore',jsonb_build_object('workspace_id',:'math_workspace'));
select public.create_teacher_class('CM2 C','fr','cm2',null,'2026-2027')->>'classId' as other_primary \gset
select set_config('test.other_primary',:'other_primary',false);
do $$ begin
  begin
    perform public.teacher_class_subjects(current_setting('test.other_primary')::uuid,'archive',
      jsonb_build_object('workspace_id',current_setting('test.math_workspace')));
    raise exception 'Another class workspace archived';
  exception when insufficient_privilege then raise notice 'PASS: workspace identifier cannot cross class boundaries'; end;
end $$;

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$ begin
  begin
    perform public.teacher_class_subjects(current_setting('test.primary_class')::uuid,'list');
    raise exception 'Other teacher saw subject workspaces';
  exception when insufficient_privilege then raise notice 'PASS: other teacher cannot access subject workspaces'; end;
  begin
    perform public.teacher_class_subjects(current_setting('test.primary_class')::uuid,'add_custom','{"name":"Unauthorized"}');
    raise exception 'Other teacher added subject';
  exception when insufficient_privilege then raise notice 'PASS: other teacher cannot create subjects'; end;
end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
select public.check_teacher_test(exists(select from jsonb_array_elements(public.learner_homework('list')) item
  where item->>'id'='20000000-0000-0000-0000-000000000003'), 'pupil receives subject homework via existing class membership');
do $$ begin
  begin
    perform public.teacher_class_subjects(current_setting('test.primary_class')::uuid,'list');
    raise exception 'Student saw teacher subject workspaces';
  exception when insufficient_privilege then raise notice 'PASS: student cannot access teacher subjects'; end;
end $$;
reset role;
