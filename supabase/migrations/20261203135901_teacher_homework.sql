create table family_private.class_homework (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  bank_id text not null,
  title text not null check (char_length(title) between 1 and 120),
  instructions text not null check (char_length(instructions) between 1 and 4000),
  starts_at timestamptz not null,
  due_at timestamptz not null check (due_at > starts_at),
  points integer check (points between 1 and 1000),
  retry_allowed boolean not null,
  written_response boolean not null,
  selected_students uuid[],
  status text not null default 'draft' check (status in ('draft','published','archived')),
  snapshot jsonb,
  created_at timestamptz not null default now(),
  published_at timestamptz,
  check (status <> 'published' or (snapshot is not null and published_at is not null))
);
create index class_homework_class_idx on family_private.class_homework(class_id, created_at desc);

create table family_private.homework_targets (
  homework_id uuid not null references family_private.class_homework on delete cascade,
  student_id uuid not null references public.users on delete cascade,
  primary key (homework_id, student_id)
);
create index homework_targets_student_idx on family_private.homework_targets(student_id, homework_id);

create table family_private.homework_attempts (
  id uuid primary key default gen_random_uuid(),
  homework_id uuid not null,
  student_id uuid not null,
  attempt_no integer not null check (attempt_no > 0),
  request_id uuid not null,
  answers jsonb not null,
  written_answer text,
  closed_correct integer not null,
  closed_total integer not null,
  submitted_at timestamptz not null default now(),
  teacher_points integer check (teacher_points >= 0),
  feedback text,
  returned_at timestamptz,
  foreign key (homework_id, student_id) references family_private.homework_targets on delete cascade,
  unique (homework_id, student_id, attempt_no),
  unique (homework_id, student_id, request_id)
);

alter table family_private.class_homework enable row level security;
alter table family_private.homework_targets enable row level security;
alter table family_private.homework_attempts enable row level security;
revoke all on family_private.class_homework, family_private.homework_targets, family_private.homework_attempts from public, anon, authenticated;

create function family_private.homework_questions(bank text)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_agg(q.payload order by q.position, q.id)
  from public.quiz_bank_questions q where q.bank_id::text = bank
$$;

-- The existing quiz renderer and validator agree on single choice and
-- unordered multi-choice. Reject banks the homework renderer cannot validate.
create function family_private.homework_compatible(questions jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(questions) = 'array' then
    jsonb_array_length(questions) between 1 and 50
    and (select count(distinct q->>'id') = count(*) from jsonb_array_elements(questions) q)
    and not exists (
      select from jsonb_array_elements(questions) q
      where coalesce(q->>'kind','') not in ('single','multi')
        or coalesce(q->>'id','') !~ '^[A-Za-z0-9_-]{1,128}$'
        or jsonb_typeof(q->'id') is distinct from 'string'
        or coalesce(q->>'prompt','') = ''
        or (q->'context_visual' is not null and q->'context_visual' <> 'null')
        or case when jsonb_typeof(q->'choices') = 'array' then
          (select count(*) < 2 or count(distinct c->>'id') <> count(*)
             or count(*) filter (where c->'correct' = 'true') < 1
             or (q->>'kind' = 'single' and count(*) filter (where c->'correct' = 'true') <> 1)
             or bool_or(coalesce(c->>'id','') !~ '^[A-Za-z0-9_-]{1,128}$'
               or jsonb_typeof(c->'id') is distinct from 'string' or coalesce(c->>'label','') = '')
           from jsonb_array_elements(q->'choices') c)
          else true end
    ) else false end
$$;

create function family_private.homework_public_questions(questions jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_agg(jsonb_build_object('id', q->'id', 'kind', q->'kind', 'prompt', q->'prompt',
    'choices', (select jsonb_agg(jsonb_build_object('id', c->'id', 'label', c->'label') order by ci)
    from jsonb_array_elements(q->'choices') with ordinality as choices(c, ci))) order by qi)
  from jsonb_array_elements(questions) with ordinality as questions(q, qi)
$$;

create function family_private.teacher_homework(class_key uuid, action text, input jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  work family_private.class_homework;
  class_row public.classes;
  key uuid := nullif(input->>'id','')::uuid;
  selected uuid[];
  questions jsonb;
  affected integer;
begin
  if not family_private.session_live() or not public.has_role(auth.uid(), 'teacher') then
    raise exception 'Teacher access required' using errcode = '42501';
  end if;
  select c.* into class_row from public.classes c join public.teachers t on c.teacher_id = t.id
    where c.id = class_key and t.user_id = auth.uid();
  if not found then raise exception 'Class access required' using errcode = '42501'; end if;

  if action = 'list' then
    return coalesce((select jsonb_agg(to_jsonb(h) - 'snapshot' order by h.created_at desc)
      from family_private.class_homework h where h.class_id = class_key), '[]');
  elsif action = 'banks' then
    return coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'title', b.title) order by b.title)
      from public.quiz_banks b
      where (class_row.subject_id is null or b.subject_id::text = class_row.subject_id)
        and (class_row.level_code is null or b.school_levels is null or cardinality(b.school_levels) = 0
          or exists(select from unnest(b.school_levels) level where lower(level) = lower(class_row.level_code)))
        and family_private.homework_compatible(family_private.homework_questions(b.id::text))), '[]');
  elsif action = 'preview' or action = 'save' then
    select family_private.homework_questions(b.id::text) into questions from public.quiz_banks b
    where b.id::text = input->>'bank_id'
      and (class_row.subject_id is null or b.subject_id::text = class_row.subject_id)
      and (class_row.level_code is null or b.school_levels is null or cardinality(b.school_levels) = 0
        or exists(select from unnest(b.school_levels) level where lower(level) = lower(class_row.level_code)));
    if not family_private.homework_compatible(questions) then
      raise exception 'Unsupported quiz bank' using errcode = '22023';
    end if;
    if action = 'preview' then return family_private.homework_public_questions(questions); end if;
  end if;

  if key is null then raise exception 'Homework ID required' using errcode = '22023'; end if;
  select * into work from family_private.class_homework where id = key and class_id = class_key for update;
  if action = 'save' then
    if found and work.status <> 'draft' then raise exception 'Draft required' using errcode = '22023'; end if;
    if jsonb_typeof(input->'selected_students') = 'array' then
      select array_agg(distinct value::uuid) into selected from jsonb_array_elements_text(input->'selected_students');
      if selected is null or exists(select from unnest(selected) s where not exists(
        select from public.class_student_links l where l.class_id = class_key and l.student_id = s))
      then raise exception 'Select enrolled students' using errcode = '22023'; end if;
    end if;
    insert into family_private.class_homework as h (
      id, class_id, bank_id, title, instructions, starts_at, due_at, points, retry_allowed, written_response, selected_students
    ) values (
      key, class_key, input->>'bank_id', btrim(input->>'title'), btrim(input->>'instructions'),
      (input->>'starts_at')::timestamptz, (input->>'due_at')::timestamptz, (input->>'points')::integer,
      coalesce((input->>'retry_allowed')::boolean,false), coalesce((input->>'written_response')::boolean,false), selected
    ) on conflict (id) do update set
      bank_id = excluded.bank_id, title = excluded.title, instructions = excluded.instructions,
      starts_at = excluded.starts_at, due_at = excluded.due_at, points = excluded.points,
      retry_allowed = excluded.retry_allowed, written_response = excluded.written_response,
      selected_students = excluded.selected_students
    where h.class_id = class_key and h.status = 'draft' returning * into work;
    if not found then raise exception 'Draft unavailable' using errcode = '42501'; end if;
    return to_jsonb(work) - 'snapshot';
  end if;

  if not found then raise exception 'Homework unavailable' using errcode = '42501'; end if;
  if action = 'publish' then
    if work.status = 'published' then return to_jsonb(work) - 'snapshot'; end if;
    if work.status <> 'draft' then raise exception 'Draft required' using errcode = '22023'; end if;
    questions := family_private.homework_questions(work.bank_id);
    if not family_private.homework_compatible(questions) then raise exception 'Unsupported quiz bank' using errcode = '22023'; end if;
    insert into family_private.homework_targets(homework_id, student_id)
      select key, l.student_id from public.class_student_links l
      where l.class_id = class_key and (work.selected_students is null or l.student_id = any(work.selected_students))
      for share of l;
    get diagnostics affected = row_count;
    if affected = 0 or (work.selected_students is not null and affected <> cardinality(work.selected_students)) then
      raise exception 'Check enrolled recipients before publishing' using errcode = '22023';
    end if;
    update family_private.class_homework set status = 'published', snapshot = questions, published_at = now() where id = key;
  elsif action = 'archive' then
    update family_private.class_homework set status = 'archived' where id = key;
  elsif action = 'review' then
    return jsonb_build_object('questions', family_private.homework_public_questions(work.snapshot), 'students',
      coalesce((select jsonb_agg(jsonb_build_object('student_id', t.student_id, 'name', concat_ws(' ',u.first_name,u.last_name),
        'attempts', coalesce((select jsonb_agg(to_jsonb(a) order by a.attempt_no desc)
          from family_private.homework_attempts a where a.homework_id = key and a.student_id = t.student_id), '[]'))
        order by u.last_name, u.first_name)
      from family_private.homework_targets t join public.users u on u.id = t.student_id where t.homework_id = key), '[]'));
  elsif action in ('review_save','return') then
    if work.status <> 'published' then raise exception 'Published homework required' using errcode = '22023'; end if;
    if char_length(coalesce(input->>'feedback','')) > 4000 or
      ((input->>'teacher_points') is not null and (work.points is null or (input->>'teacher_points')::integer > work.points))
    then raise exception 'Invalid review' using errcode = '22023'; end if;
    update family_private.homework_attempts a set feedback = input->>'feedback', teacher_points = (input->>'teacher_points')::integer,
      returned_at = case when action = 'return' then now() else null end
    where a.id = (input->>'attempt_id')::uuid and a.homework_id = key and a.returned_at is null
      and not exists (select from family_private.homework_attempts newer
        where newer.homework_id = key and newer.student_id = a.student_id and newer.attempt_no > a.attempt_no);
    if not found then raise exception 'Review unavailable' using errcode = '42501'; end if;
  else
    raise exception 'Invalid homework action' using errcode = '22023';
  end if;
  return jsonb_build_object('ok', true);
end
$$;

create function family_private.learner_homework(action text, input jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  student uuid;
  child uuid := nullif(input->>'child_id','')::uuid;
  key uuid := nullif(input->>'id','')::uuid;
  work family_private.class_homework;
  previous family_private.homework_attempts;
  answers jsonb := input->'answers';
  written text := nullif(btrim(input->>'written_answer'),'');
  request_key uuid := nullif(input->>'request_id','')::uuid;
  correct_count integer;
  next_attempt integer;
  question jsonb;
  answer jsonb;
begin
  if not family_private.session_live() then raise exception 'Homework access required' using errcode = '42501'; end if;
  if child is not null then
    if action is distinct from 'list' or not (family_private.parent_unlocked() or family_private.legacy_guardian())
      or not family_private.owns_child(child) then raise exception 'Homework unavailable' using errcode = '42501'; end if;
    select user_id into student from public.children where id = child and status = 'active';
  else
    student := family_private.learner_id();
  end if;
  if not exists(select from public.users where id = student and user_type = 'student' and approval_status = 'approved')
    then raise exception 'Homework unavailable' using errcode = '42501'; end if;

  if action = 'list' then
    return coalesce((select jsonb_agg(jsonb_build_object(
        'id', h.id, 'title', h.title, 'class_name', c.name, 'instructions', h.instructions, 'starts_at', h.starts_at,
        'due_at', h.due_at, 'points', h.points, 'written_response', h.written_response,
        'can_open', h.starts_at <= now() and (a.id is null or (a.returned_at is not null and h.retry_allowed)),
        'attempt_no', coalesce(a.attempt_no,0), 'submitted_at', a.submitted_at, 'returned_at', a.returned_at,
        'feedback', case when a.returned_at is not null then a.feedback end,
        'teacher_points', case when a.returned_at is not null then a.teacher_points end,
        'closed_correct', case when a.returned_at is not null then a.closed_correct end,
        'closed_total', case when a.returned_at is not null then a.closed_total end,
        'returned_work', case when a.returned_at is not null then jsonb_build_object(
          'questions', family_private.homework_public_questions(h.snapshot),
          'answers', a.answers, 'written_answer', a.written_answer
        ) end
      ) order by h.due_at, h.id)
      from family_private.homework_targets t join family_private.class_homework h on h.id = t.homework_id
      join public.classes c on c.id = h.class_id
      join public.class_student_links l on l.class_id = h.class_id and l.student_id = t.student_id
      left join lateral (select * from family_private.homework_attempts p
        where p.homework_id = t.homework_id and p.student_id = t.student_id order by p.attempt_no desc limit 1) a on true
      where t.student_id = student and h.status = 'published'), '[]');
  end if;

  select h.* into work from family_private.class_homework h
  join family_private.homework_targets t on t.homework_id = h.id and t.student_id = student
  join public.class_student_links l on l.class_id = h.class_id and l.student_id = student
  where h.id = key and h.status = 'published' and h.starts_at <= now()
  for update of h for share of l;
  if not found then raise exception 'Homework unavailable' using errcode = '42501'; end if;
  if action = 'submit' and exists(select from family_private.homework_attempts a
    where a.homework_id = key and a.student_id = student and a.request_id = request_key)
    then return jsonb_build_object('ok',true); end if;

  select * into previous from family_private.homework_attempts a
    where a.homework_id = key and a.student_id = student order by a.attempt_no desc limit 1;
  if previous.id is not null and (previous.returned_at is null or not work.retry_allowed) then
    raise exception 'Homework already submitted' using errcode = '42501';
  end if;
  next_attempt := coalesce(previous.attempt_no,0) + 1;
  if action = 'open' then
    return jsonb_build_object('questions', family_private.homework_public_questions(work.snapshot), 'attempt_no', next_attempt);
  end if;
  if action is distinct from 'submit' or request_key is null or (input->>'attempt_no')::integer is distinct from next_attempt
    or jsonb_typeof(answers) is distinct from 'object' or octet_length(answers::text) > 40000
    or (work.written_response and (written is null or char_length(written) > 4000))
    or (not work.written_response and written is not null) then
    raise exception 'Invalid submission' using errcode = '22023';
  end if;

  correct_count := 0;
  for question in select value from jsonb_array_elements(work.snapshot) loop
    answer := answers->(question->>'id');
    if question->>'kind' = 'single' then
      if not exists(select from jsonb_array_elements(question->'choices') c where c->'id' = answer) then
        raise exception 'Answer every question' using errcode = '22023';
      end if;
      if exists(select from jsonb_array_elements(question->'choices') c where c->'id' = answer and c->'correct' = 'true') then
        correct_count := correct_count + 1;
      end if;
    else
      if jsonb_typeof(answer) is distinct from 'array' then raise exception 'Answer every question' using errcode = '22023'; end if;
      if jsonb_array_length(answer) = 0 or exists(select from jsonb_array_elements(answer) v where not exists(
        select from jsonb_array_elements(question->'choices') c where c->'id' = v))
        or (select count(distinct v) <> count(*) from jsonb_array_elements(answer) v) then
        raise exception 'Invalid choice selection' using errcode = '22023';
      end if;
      if (select jsonb_agg(v order by v) from jsonb_array_elements(answer) v) =
        (select jsonb_agg(c->'id' order by c->'id') from jsonb_array_elements(question->'choices') c where c->'correct' = 'true') then
        correct_count := correct_count + 1;
      end if;
    end if;
  end loop;
  if (select count(*) from jsonb_object_keys(answers)) <> jsonb_array_length(work.snapshot) then
    raise exception 'Invalid answer set' using errcode = '22023';
  end if;
  insert into family_private.homework_attempts (
    homework_id, student_id, attempt_no, request_id, answers, written_answer, closed_correct, closed_total
  ) values (key, student, next_attempt, request_key, answers, written, correct_count, jsonb_array_length(work.snapshot));
  return jsonb_build_object('ok',true);
end
$$;

create function public.teacher_homework(class_key uuid, action text, input jsonb default '{}')
returns jsonb language sql security invoker set search_path = '' as $$
  select family_private.teacher_homework(class_key, action, input);
$$;
create function public.learner_homework(action text, input jsonb default '{}')
returns jsonb language sql security invoker set search_path = '' as $$
  select family_private.learner_homework(action, input);
$$;

revoke all on function family_private.homework_questions(text), family_private.homework_compatible(jsonb),
  family_private.homework_public_questions(jsonb) from public, anon, authenticated;
revoke all on function family_private.teacher_homework(uuid,text,jsonb), public.teacher_homework(uuid,text,jsonb),
  family_private.learner_homework(text,jsonb), public.learner_homework(text,jsonb) from public, anon;
grant execute on function family_private.teacher_homework(uuid,text,jsonb), public.teacher_homework(uuid,text,jsonb),
  family_private.learner_homework(text,jsonb), public.learner_homework(text,jsonb) to authenticated;
