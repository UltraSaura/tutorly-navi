-- Existing private links remain read-only. Editable links cover the drafts
-- present when the link is created.
alter table public.teacher_review_share_tokens
  add column if not exists can_edit boolean not null default false,
  add column if not exists editable_draft_ids uuid[] not null default '{}';

create table if not exists public.teacher_review_draft_edits (
  id uuid primary key default gen_random_uuid(),
  draft_id uuid not null,
  edited_at timestamptz not null default now(),
  editor_id uuid,
  share_hash text,
  previous_content jsonb not null,
  saved_content jsonb not null
);
alter table public.teacher_review_draft_edits enable row level security;
revoke all on public.teacher_review_draft_edits from public, anon, authenticated;

-- Called by the authenticated, permission-checked sharing function only.
create or replace function public.create_editable_teacher_review_share(p_hash text, p_expires_at timestamptz)
returns table(token_hash text, created_at timestamptz, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if p_hash !~ '^[a-f0-9]{64}$' or p_expires_at <= now() or p_expires_at > now() + interval '91 days' then
    raise exception 'invalid share';
  end if;
  return query
    insert into public.teacher_review_share_tokens as s
      (token_hash, expires_at, can_edit, editable_draft_ids)
    values (p_hash, p_expires_at, true,
      array(select v.id from public.topic_lesson_versions v where v.status = 'draft'))
    returning s.token_hash, s.created_at, s.expires_at;
end $$;
revoke all on function public.create_editable_teacher_review_share(text,timestamptz) from public, anon, authenticated;
grant execute on function public.create_editable_teacher_review_share(text,timestamptz) to service_role;

-- Upgrade an existing active link in place. Its token and expiry stay unchanged.
create or replace function public.enable_teacher_review_share_editing(p_hash text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'invalid share';
  end if;
  update public.teacher_review_share_tokens s
    set can_edit = true,
        editable_draft_ids = array(select v.id from public.topic_lesson_versions v where v.status = 'draft')
    where s.token_hash = p_hash and s.revoked_at is null
      and s.expires_at > now() and not s.can_edit;
  return found;
end $$;
revoke all on function public.enable_teacher_review_share_editing(text) from public, anon, authenticated;
grant execute on function public.enable_teacher_review_share_editing(text) to service_role;

create or replace function public.can_edit_teacher_review(p_token text, p_draft_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select case when coalesce(p_token, '') = '' then
    auth.uid() is not null and public.has_admin_permission(auth.uid(), 'content.write')
  else exists (
    select 1 from public.teacher_review_share_tokens s
    where s.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
      and s.can_edit and p_draft_id = any(s.editable_draft_ids) and s.revoked_at is null and s.expires_at > now()
  ) end
$$;
revoke all on function public.can_edit_teacher_review(text,uuid) from public;
grant execute on function public.can_edit_teacher_review(text,uuid) to anon, authenticated;

create or replace function public.save_teacher_review_draft(
  p_token text, p_draft_id uuid, p_expected jsonb, p_changes jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_hash text;
  v_scope uuid[];
  v_previous jsonb;
  v_next jsonb;
  v_change jsonb;
  v_path text[];
  v_last text;
  v_parent text;
  v_value text;
  v_fields text[] := array[
    'title','purpose','difficulty','lesson_goal','description','check_question',
    'remediation_hint','label','text','takeaway','content','question','hint',
    'success_feedback','error_feedback','explanation','context','instruction',
    'representation','reason','left','right','conclusion','expected_idea',
    'feedback','detect_if','remediation_strategy','correct_answer'
  ];
begin
  if coalesce(p_token, '') = '' then
    if auth.uid() is null or not public.has_admin_permission(auth.uid(), 'content.write') then
      raise exception 'forbidden' using errcode = '42501';
    end if;
  else
    v_hash := encode(extensions.digest(p_token, 'sha256'), 'hex');
    select s.editable_draft_ids into v_scope from public.teacher_review_share_tokens s
      where s.token_hash = v_hash and s.can_edit and p_draft_id = any(s.editable_draft_ids) and s.revoked_at is null and s.expires_at > now()
      for share;
    if not found or not (p_draft_id = any(v_scope)) then
      raise exception 'forbidden' using errcode = '42501';
    end if;
  end if;

  select v.lesson_content into v_previous from public.topic_lesson_versions v
    where v.id = p_draft_id and v.status = 'draft' for update;
  if not found then raise exception 'draft unavailable' using errcode = '42501'; end if;
  if v_previous is distinct from p_expected then
    raise exception 'draft changed; reload before saving' using errcode = '40001';
  end if;
  if jsonb_typeof(p_changes) is distinct from 'array' or jsonb_array_length(p_changes) not between 1 and 300 then
    raise exception 'invalid changes' using errcode = '22023';
  end if;
  v_next := v_previous;
  for v_change in select value from jsonb_array_elements(p_changes) loop
    if jsonb_typeof(v_change->'path') is distinct from 'array'
       or jsonb_typeof(v_change->'value') is distinct from 'string' then
      raise exception 'invalid change' using errcode = '22023';
    end if;
    select array_agg(value order by ordinality) into v_path
      from jsonb_array_elements_text(v_change->'path') with ordinality;
    if coalesce(array_length(v_path, 1), 0) not between 3 and 16
       or v_path[1] <> 'levels' or v_path[2] !~ '^[0-9]+$'
       or v_path[3] not in ('lesson','title','purpose','difficulty')
       or v_path && array['activity','visual','data','objective_ids','mastery','skills','id','type'] then
      raise exception 'invalid field path' using errcode = '22023';
    end if;
    v_last := v_path[array_length(v_path, 1)];
    v_parent := v_path[array_length(v_path, 1) - 1];
    if not (v_last = any(v_fields) or
      (v_last ~ '^[0-9]+$' and v_parent in ('success_criteria','hints','choices','steps'))) then
      raise exception 'field is not editable' using errcode = '22023';
    end if;
    if jsonb_typeof(v_next #> v_path) is distinct from 'string' then
      raise exception 'field does not exist' using errcode = '22023';
    end if;
    v_value := v_change->>'value';
    if length(trim(v_value)) = 0 or length(v_value) > 20000 then
      raise exception 'invalid field value' using errcode = '22023';
    end if;
    v_next := jsonb_set(v_next, v_path, to_jsonb(v_value), false);
  end loop;
  insert into public.teacher_review_draft_edits(draft_id, editor_id, share_hash, previous_content, saved_content)
    values (p_draft_id, case when v_hash is null then auth.uid() else null end, v_hash, v_previous, v_next);
  update public.topic_lesson_versions set lesson_content = v_next, updated_at = clock_timestamp()
    where id = p_draft_id and status = 'draft';
  return v_next;
end $$;
revoke all on function public.save_teacher_review_draft(text,uuid,jsonb,jsonb) from public;
grant execute on function public.save_teacher_review_draft(text,uuid,jsonb,jsonb) to anon, authenticated;
