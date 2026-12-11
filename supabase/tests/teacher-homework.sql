\set ON_ERROR_STOP on
\ir teacher-class-mvp.sql
reset role;

create table public.quiz_banks (id text primary key, title text, subject_id text, school_levels text[]);
create table public.quiz_bank_questions (
  id text primary key, bank_id text references public.quiz_banks, payload jsonb, position integer
);
\ir ../migrations/20261203135901_teacher_homework.sql

-- The isolated fixture includes the portal migration before the homework
-- migration; production applies it later, after these relations exist.
create trigger homework_assignment_notification after insert on family_private.homework_targets
for each row execute function family_private.notify_homework_event();
create trigger homework_return_notification after update of returned_at on family_private.homework_attempts
for each row execute function family_private.notify_homework_event();

insert into public.quiz_banks values ('choices','Fixture quiz','10000000-0000-0000-0000-000000000001',array['CM2']);
insert into public.quiz_bank_questions values
  ('one','choices','{"id":"one","kind":"single","prompt":"Original question","choices":[{"id":"a","label":"A","correct":true},{"id":"b","label":"B","correct":false}]}',1),
  ('two','choices','{"id":"two","kind":"multi","prompt":"Select two","choices":[{"id":"a","label":"A","correct":true},{"id":"b","label":"B","correct":true},{"id":"c","label":"C","correct":false}]}',2);
-- The first class contains student 3 and student 7 after the A fixture.
select set_config('test.class_key', :'class_one_id', false) is not null;
select set_config('test.homework_key', '20000000-0000-0000-0000-000000000001', false) is not null;
select set_config('test.payload', jsonb_build_object(
 'id', current_setting('test.homework_key'), 'bank_id','choices','title','Week 1','instructions','Choose and explain.',
 'starts_at',now() - interval '1 day','due_at',now() - interval '1 hour','points',5,'retry_allowed',true,'written_response',true,
 'selected_students',jsonb_build_array('00000000-0000-0000-0000-000000000003'))::text,false) is not null;

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$
begin
  begin
    perform public.teacher_homework(current_setting('test.class_key')::uuid,'publish',current_setting('test.payload')::jsonb);
    raise exception 'Other teacher published work';
  exception when insufficient_privilege then raise notice 'PASS: cross-class publishing forbidden'; end;
end $$;

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select public.check_teacher_test(public.teacher_homework(:'class_one_id','save', current_setting('test.payload')::jsonb)->>'status' = 'draft', 'teacher saves draft');
select public.check_teacher_test(public.teacher_homework(:'class_one_id','list')->0->>'title' = 'Week 1', 'teacher lists draft');
do $$
begin
  begin
    perform public.teacher_homework(current_setting('test.class_key')::uuid,'save',
      current_setting('test.payload')::jsonb || '{"selected_students":["00000000-0000-0000-0000-000000000004"]}');
    raise exception 'Unenrolled recipient accepted';
  exception when invalid_parameter_value then raise notice 'PASS: draft rejects unenrolled recipients'; end;
end $$;
select public.teacher_homework(:'class_one_id','publish', current_setting('test.payload')::jsonb || '{"selected_students":null}');
select public.check_teacher_test(jsonb_array_length(public.teacher_homework(:'class_one_id','review',current_setting('test.payload')::jsonb)->'students') = 1,
  'publish ignores client attempts to broaden stored recipients');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
select public.check_teacher_test(public.teacher_portal_rpc('notifications')->0->>'event_type' = 'homework_assigned', 'target learner receives homework notification');

reset role;
update public.quiz_bank_questions set payload = payload || '{"prompt":"Edited source"}' where id = 'one';
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000007';
select public.check_teacher_test(public.learner_homework('list') = '[]', 'non-targeted classmate sees no selected homework');
do $$
begin
  begin
    perform public.learner_homework('open',current_setting('test.payload')::jsonb);
    raise exception 'Non-targeted student opened assignment';
  exception when insufficient_privilege then raise notice 'PASS: non-targeted student cannot open'; end;
end $$;

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
select public.check_teacher_test(public.learner_homework('open',current_setting('test.payload')::jsonb)#>>'{questions,0,prompt}' = 'Original question',
  'published snapshot unchanged by source edit');
select public.check_teacher_test(not (public.learner_homework('open',current_setting('test.payload')::jsonb)#>'{questions,0,choices,0}' ? 'correct'),
  'learner snapshot omits answer keys');
select set_config('test.submission', jsonb_build_object('id', current_setting('test.homework_key'),
 'request_id','30000000-0000-0000-0000-000000000001', 'attempt_no',1, 'answers','{"one":"a","two":["b","a"]}'::jsonb,
 'written_answer','My reasoning','score',900)::text,false) is not null;
select public.learner_homework('submit',current_setting('test.submission')::jsonb);
select public.learner_homework('submit',current_setting('test.submission')::jsonb);
do $$
begin
  begin
    perform public.learner_homework('submit', current_setting('test.submission')::jsonb ||
      '{"request_id":"30000000-0000-0000-0000-000000000002","attempt_no":2}');
    raise exception 'Retry allowed before return';
  exception when insufficient_privilege then raise notice 'PASS: retry blocked until explicit return'; end;
end $$;

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select public.teacher_homework(:'class_one_id','review',current_setting('test.payload')::jsonb) as review \gset
select public.check_teacher_test(jsonb_array_length(:'review'::jsonb#>'{students,0,attempts}') = 1, 'duplicate submit is idempotent');
select public.check_teacher_test(:'review'::jsonb#>>'{students,0,attempts,0,closed_correct}' = '2', 'server grades frozen choices and ignores supplied score');
select public.check_teacher_test(:'review'::jsonb#>>'{students,0,attempts,0,returned_at}' is null and
  :'review'::jsonb#>>'{students,0,attempts,0,written_answer}' = 'My reasoning', 'open work awaits teacher review');
select set_config('test.review', jsonb_build_object('id', current_setting('test.homework_key'), 'attempt_id',
  :'review'::jsonb#>>'{students,0,attempts,0,id}', 'feedback','Explain step two.', 'teacher_points',4)::text,false) is not null;
select public.teacher_homework(:'class_one_id','review_save',current_setting('test.review')::jsonb);

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
select public.check_teacher_test(public.learner_homework('list')#>>'{0,feedback}' is null, 'draft feedback hidden from learner');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select public.teacher_homework(:'class_one_id','return',current_setting('test.review')::jsonb);
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
select public.check_teacher_test(public.teacher_portal_rpc('notifications')->0->>'event_type' = 'homework_returned', 'returned homework and feedback generate learner notification');
select public.check_teacher_test(public.learner_homework('list')#>>'{0,feedback}' = 'Explain step two.', 'returned feedback visible');
select public.check_teacher_test(public.learner_homework('list')#>>'{0,returned_work,written_answer}' = 'My reasoning'
  and not (public.learner_homework('list')#>'{0,returned_work,questions,0,choices,0}' ? 'correct'),
  'returned work includes learner answers without answer keys');
select public.check_teacher_test(public.learner_homework('open',current_setting('test.payload')::jsonb)->>'attempt_no' = '2', 'enabled retry opens second attempt');
select public.learner_homework('submit', current_setting('test.submission')::jsonb ||
  '{"request_id":"30000000-0000-0000-0000-000000000002","attempt_no":2,"answers":{"one":"b","two":["c"]}}');
select public.check_teacher_test(public.learner_homework('list')#>>'{0,attempt_no}' = '2', 'second attempt retained');

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000006';
select public.check_teacher_test(public.learner_homework('list','{"child_id":"00000000-0000-0000-0000-000000000007"}') = '[]', 'guardian sees own child only');
do $$
begin
  begin
    perform public.learner_homework('list','{"child_id":"00000000-0000-0000-0000-000000000003"}');
    raise exception 'Unrelated child accessible';
  exception when insufficient_privilege then raise notice 'PASS: unrelated child blocked'; end;
end $$;

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select public.teacher_homework(:'class_one_id','archive',current_setting('test.payload')::jsonb);
select public.check_teacher_test(public.teacher_homework(:'class_one_id','list')->0->>'status' = 'archived', 'teacher archives homework');
select public.check_teacher_test(jsonb_array_length(public.teacher_homework(:'class_one_id','review',current_setting('test.payload')::jsonb)#>'{students,0,attempts}') = 2,
  'archive preserves both immutable submissions');
select public.check_teacher_test(public.teacher_homework(:'class_one_id','review',current_setting('test.payload')::jsonb)#>>'{students,0,attempts,0,closed_correct}' = '0',
  'incorrect closed answers receive zero credit');


select set_config('test.whole', (current_setting('test.payload')::jsonb || jsonb_build_object(
  'id','20000000-0000-0000-0000-000000000002', 'selected_students',null, 'retry_allowed',false))::text,false) is not null;
select public.teacher_homework(:'class_one_id','save', current_setting('test.whole')::jsonb);
select public.teacher_homework(:'class_one_id','publish', current_setting('test.whole')::jsonb);
select public.check_teacher_test(jsonb_array_length(public.teacher_homework(:'class_one_id','review',current_setting('test.whole')::jsonb)->'students') = 2,
  'whole class snapshots every current roster member');

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000006';
select public.check_teacher_test(jsonb_array_length(public.learner_homework('list','{"child_id":"00000000-0000-0000-0000-000000000007"}')) = 1,
  'linked guardian can retrieve whole-class homework');
do $$
begin
  begin
    perform public.learner_homework(null,current_setting('test.submission')::jsonb ||
      '{"child_id":"00000000-0000-0000-0000-000000000007","id":"20000000-0000-0000-0000-000000000002"}');
    raise exception 'Parent submitted a child assignment';
  exception when insufficient_privilege then raise notice 'PASS: parent read access cannot submit'; end;
end $$;

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000007';
select public.learner_homework('submit',current_setting('test.submission')::jsonb ||
  '{"id":"20000000-0000-0000-0000-000000000002"}');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select public.teacher_homework(:'class_one_id','review',current_setting('test.whole')::jsonb) as whole_review \gset
select public.teacher_homework(:'class_one_id','return',jsonb_build_object(
  'id','20000000-0000-0000-0000-000000000002','attempt_id',:'whole_review'::jsonb#>>'{students,1,attempts,0,id}'));
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000007';
select public.check_teacher_test(public.learner_homework('list')#>>'{0,can_open}' = 'false', 'returned homework stays closed when retry disabled');
do $$
begin
  begin
    perform public.learner_homework('submit',current_setting('test.submission')::jsonb ||
      '{"id":"20000000-0000-0000-0000-000000000002","request_id":"30000000-0000-0000-0000-000000000002","attempt_no":2}');
    raise exception 'Disabled retry accepted';
  exception when insufficient_privilege then raise notice 'PASS: server rejects disabled retry'; end;
end $$;


set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000006';
select (public.teacher_portal_rpc('send_message',jsonb_build_object('class_id',:'class_one_id','child_id','00000000-0000-0000-0000-000000000007','body','A private message before access ends.'))->>'conversation_id') as ended_conversation \gset
reset role;
delete from public.guardian_child_links where guardian_id='00000000-0000-0000-0000-000000000006' and child_id='00000000-0000-0000-0000-000000000007';
select public.check_teacher_test(not exists(select 1 from family_private.parent_teacher_conversations where id=:'ended_conversation'), 'guardian access ending purges its private conversation');
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
delete from public.class_student_links where class_id = :'class_one_id'
  and student_id = '00000000-0000-0000-0000-000000000007';
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000007';
select public.check_teacher_test(public.learner_homework('list') = '[]', 'roster removal revokes access to targeted assignments');
