-- Teacher portal completion: approval-gated enrollment and private class communications.
-- All private data is accessed through server-checked RPCs; no client-supplied recipient lists.
begin;

create table family_private.class_enrollment_requests (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  learner_id uuid not null references public.users(id) on delete cascade,
  requested_by uuid not null references auth.users(id) on delete cascade,
  guardian_child_id uuid references public.children(id) on delete set null,
  status text not null default 'pending' check(status in ('pending','accepted','refused')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  unique(id,class_id,learner_id)
);
create unique index class_enrollment_one_pending on family_private.class_enrollment_requests(class_id,learner_id) where status='pending';
create index class_enrollment_teacher_queue on family_private.class_enrollment_requests(class_id,status,created_at desc);

create table family_private.portal_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null check(event_type in ('enrollment_request','enrollment_accepted','enrollment_refused','homework_assigned','homework_returned','private_message','class_announcement')),
  title text not null,
  body text not null default '',
  href text not null default '/',
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index portal_notifications_recipient on family_private.portal_notifications(recipient_id,created_at desc);

create table family_private.parent_teacher_conversations (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  learner_id uuid not null references public.users(id) on delete cascade,
  guardian_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(class_id,learner_id,guardian_id)
);
create table family_private.parent_teacher_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references family_private.parent_teacher_conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check(char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index parent_teacher_messages_conversation on family_private.parent_teacher_messages(conversation_id,created_at);

create table family_private.class_announcements (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  title text not null check(char_length(btrim(title)) between 1 and 160),
  body text not null check(char_length(btrim(body)) between 1 and 6000),
  status text not null default 'published' check(status in ('published','withdrawn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz not null default now()
);
create table family_private.class_announcement_recipients (
  announcement_id uuid not null references family_private.class_announcements(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  learner_id uuid not null references public.users(id) on delete cascade,
  primary key(announcement_id,recipient_id,learner_id)
);
create index class_announcement_recipient_lookup on family_private.class_announcement_recipients(recipient_id,announcement_id);

alter table family_private.class_enrollment_requests enable row level security;
alter table family_private.portal_notifications enable row level security;
alter table family_private.parent_teacher_conversations enable row level security;
alter table family_private.parent_teacher_messages enable row level security;
alter table family_private.class_announcements enable row level security;
alter table family_private.class_announcement_recipients enable row level security;
revoke all on family_private.class_enrollment_requests,family_private.portal_notifications,
  family_private.parent_teacher_conversations,family_private.parent_teacher_messages,
  family_private.class_announcements,family_private.class_announcement_recipients
  from public,anon,authenticated;

-- Keep the existing function surface for old invitation links, but redemption now
-- creates a request and cannot add a class_student_links row.
create or replace function family_private.manage_class_invitation(target_class uuid, action text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare secret text; expiry timestamptz; alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; i integer;
begin
  if not family_private.session_live() or not public.has_role(auth.uid(),'teacher') or not exists(
    select 1 from public.classes c join public.teachers t on t.id=c.teacher_id where c.id=target_class and t.user_id=auth.uid()
  ) then raise exception 'Class access required' using errcode='42501'; end if;
  if action='rotate' then
    secret := '';
    for i in 1..12 loop secret := secret || substr(alphabet, (get_byte(extensions.gen_random_bytes(1),0) % length(alphabet))+1, 1); end loop;
    expiry := now()+interval '30 days';
    insert into family_private.class_invitations(class_id,code_hash,expires_at)
    values(target_class,extensions.digest(secret,'sha256'),expiry)
    on conflict(class_id) do update set code_hash=excluded.code_hash, expires_at=excluded.expires_at, revoked_at=null;
  elsif action='revoke' then
    update family_private.class_invitations set revoked_at=now() where class_id=target_class;
  elsif action='status' then
    select expires_at into expiry from family_private.class_invitations where class_id=target_class and revoked_at is null and expires_at>now();
  else raise exception 'Invalid invitation action' using errcode='22023'; end if;
  return jsonb_build_object('code',secret,'expiresAt',expiry);
end $$;

create or replace function family_private.use_class_invitation(invite_code text,target_child uuid,redeem boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare learner uuid; invitation record; existing_status text;
begin
  if not family_private.session_live() or not family_private.spend_attempt(auth.uid(),'class_invitation') then return '{"status":"unavailable"}'::jsonb; end if;
  if invite_code is null or invite_code !~ '^[A-HJ-NP-Z2-9]{12}$' then return '{"status":"unavailable"}'::jsonb; end if;
  if target_child is not null then
    if not (family_private.parent_unlocked() or family_private.legacy_guardian()) or not family_private.owns_child(target_child) then return '{"status":"unavailable"}'::jsonb; end if;
    select user_id into learner from public.children where id=target_child and status='active';
  else learner:=family_private.learner_id(); end if;
  if learner is null or not exists(select 1 from public.users where id=learner and user_type='student' and approval_status='approved') then return '{"status":"unavailable"}'::jsonb; end if;
  select i.class_id,c.name,u.first_name,u.last_name into invitation from family_private.class_invitations i
    join public.classes c on c.id=i.class_id join public.teachers t on t.id=c.teacher_id join public.users u on u.id=t.user_id
    where i.code_hash=extensions.digest(upper(invite_code),'sha256') and i.revoked_at is null and i.expires_at>now()
      and u.approval_status='approved' and exists(select 1 from public.user_roles where user_id=t.user_id and role='teacher')
    for share of i;
  if not found then return '{"status":"unavailable"}'::jsonb; end if;
  if exists(select 1 from public.class_student_links where class_id=invitation.class_id and student_id=learner) then return '{"status":"already_enrolled"}'::jsonb; end if;
  select status into existing_status from family_private.class_enrollment_requests where class_id=invitation.class_id and learner_id=learner order by created_at desc limit 1;
  if not redeem then return jsonb_build_object('status','preview','className',invitation.name,'teacherName',concat_ws(' ',invitation.first_name,invitation.last_name)); end if;
  insert into family_private.class_enrollment_requests(class_id,learner_id,requested_by,guardian_child_id)
    values(invitation.class_id,learner,auth.uid(),target_child) on conflict do nothing;
  if not found then
    select status into existing_status from family_private.class_enrollment_requests where class_id=invitation.class_id and learner_id=learner and status='pending';
  else
    insert into family_private.portal_notifications(recipient_id,event_type,title,body,href)
      select t.user_id,'enrollment_request','New class enrollment request','A student requested to join your class.','/teacher/classes/'||invitation.class_id::text
      from public.classes c join public.teachers t on t.id=c.teacher_id where c.id=invitation.class_id;
  end if;
  return jsonb_build_object('status',coalesce(existing_status,'pending'));
end $$;

create or replace function public.teacher_portal_rpc(action text,input jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare cls uuid:=nullif(input->>'class_id','')::uuid; req uuid:=nullif(input->>'request_id','')::uuid; learner uuid; child uuid; actor uuid:=auth.uid(); conv uuid; ann uuid; v_body text; result jsonb;
begin
  if not family_private.session_live() then raise exception 'Session required' using errcode='42501'; end if;
  if action='enrollment_queue' then
    if not public.has_role(actor,'teacher') then raise exception 'Teacher required' using errcode='42501'; end if;
    return coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'class_id',r.class_id,'class_name',c.name,'learner_id',r.learner_id,'first_name',u.first_name,'last_name',u.last_name,'status',r.status,'created_at',r.created_at) order by r.created_at desc)
      from family_private.class_enrollment_requests r join public.classes c on c.id=r.class_id join public.teachers t on t.id=c.teacher_id join public.users u on u.id=r.learner_id
      where t.user_id=actor and (cls is null or c.id=cls)), '[]'::jsonb);
  elsif action in ('enrollment_accept','enrollment_refuse') then
    if not public.has_role(actor,'teacher') then raise exception 'Teacher required' using errcode='42501'; end if;
    select to_jsonb(r) into result from family_private.class_enrollment_requests r join public.classes c on c.id=r.class_id join public.teachers t on t.id=c.teacher_id where r.id=req and t.user_id=actor for update of r;
    if not found or result->>'status' <> 'pending' then raise exception 'Request unavailable' using errcode='42501'; end if;
    if action='enrollment_accept' then
      insert into public.class_student_links(class_id,student_id) values((result->>'class_id')::uuid,(result->>'learner_id')::uuid) on conflict(class_id,student_id) do nothing;
      update family_private.class_enrollment_requests set status='accepted',decided_at=now() where id=req;
      v_body:='Your request to join the class was accepted.';
      perform family_private.portal_notification_for_learner((result->>'learner_id')::uuid,'enrollment_accepted','Enrollment accepted',v_body,'/dashboard');
    else
      update family_private.class_enrollment_requests set status='refused',decided_at=now() where id=req;
      v_body:='Your request to join the class was refused.';
      perform family_private.portal_notification_for_learner((result->>'learner_id')::uuid,'enrollment_refused','Enrollment update',v_body,'/dashboard');
    end if;
    return '{"ok":true}'::jsonb;
  elsif action='notifications' then
    return coalesce((select jsonb_agg(to_jsonb(n) order by n.created_at desc) from family_private.portal_notifications n where n.recipient_id=actor),'[]'::jsonb);
  elsif action='notification_read' then
    update family_private.portal_notifications set read_at=now() where id=nullif(input->>'id','')::uuid and recipient_id=actor;
    return '{"ok":true}'::jsonb;
  elsif action='notifications_read_all' then
    update family_private.portal_notifications set read_at=now() where recipient_id=actor and read_at is null;
    return '{"ok":true}'::jsonb;
  elsif action='enrollment_status' then
    learner:=family_private.learner_id(); child:=nullif(input->>'child_id','')::uuid;
    if child is not null then
      if not ((family_private.parent_unlocked() or family_private.legacy_guardian()) and family_private.owns_child(child)) then raise exception 'Guardian access required' using errcode='42501'; end if;
      select user_id into learner from public.children where id=child and status='active';
    end if;
    return coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'class_id',r.class_id,'class_name',c.name,'status',r.status,'created_at',r.created_at,'decided_at',r.decided_at) order by r.created_at desc)
      from family_private.class_enrollment_requests r join public.classes c on c.id=r.class_id where r.learner_id=learner
        and (r.requested_by=actor or exists(select 1 from public.children ch join public.guardian_child_links gl on gl.child_id=ch.id join public.guardians g on g.id=gl.guardian_id where ch.user_id=learner and g.user_id=actor and family_private.owns_child(ch.id)))), '[]'::jsonb);
  elsif action='guardian_classes' then
    child:=nullif(input->>'child_id','')::uuid;
    if child is null or not ((family_private.parent_unlocked() or family_private.legacy_guardian()) and family_private.owns_child(child)) then raise exception 'Guardian access required' using errcode='42501'; end if;
    select user_id into learner from public.children where id=child and status='active';
    return coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'teacher_name',concat_ws(' ',u.first_name,u.last_name)) order by c.name)
      from public.class_student_links l join public.classes c on c.id=l.class_id join public.teachers t on t.id=c.teacher_id join public.users u on u.id=t.user_id where l.student_id=learner),'[]'::jsonb);
  elsif action='student_classes' then
    learner:=family_private.learner_id();
    return coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'teacher_name',concat_ws(' ',u.first_name,u.last_name)) order by c.name)
      from public.class_student_links l join public.classes c on c.id=l.class_id join public.teachers t on t.id=c.teacher_id join public.users u on u.id=t.user_id where l.student_id=learner),'[]'::jsonb);
  elsif action='conversations' then
    return family_private.portal_conversations(actor,cls,nullif(input->>'child_id','')::uuid);
  elsif action='messages' then
    return family_private.portal_messages(nullif(input->>'conversation_id','')::uuid);
  elsif action='message_read' then
    conv:=nullif(input->>'conversation_id','')::uuid;
    if not family_private.portal_conversation_allowed(conv) then raise exception 'Conversation unavailable' using errcode='42501'; end if;
    update family_private.parent_teacher_messages set read_at=now() where conversation_id=conv and sender_id<>actor and read_at is null;
    return '{"ok":true}'::jsonb;
  elsif action='send_message' then
    conv:=nullif(input->>'conversation_id','')::uuid; v_body:=btrim(coalesce(input->>'body',''));
    if char_length(v_body) not between 1 and 4000 then raise exception 'Invalid message' using errcode='22023'; end if;
    if conv is null then
      learner:=nullif(input->>'learner_id','')::uuid; child:=nullif(input->>'child_id','')::uuid;
      if child is not null then
        if not (family_private.parent_unlocked() or family_private.legacy_guardian()) or not family_private.owns_child(child) then raise exception 'Guardian access required' using errcode='42501'; end if;
        select user_id into learner from public.children where id=child and status='active';
      end if;
      if not exists(select 1 from public.class_student_links l where l.class_id=cls and l.student_id=learner) then raise exception 'Active class membership required' using errcode='42501'; end if;
      if public.has_role(actor,'teacher') then
        if not exists(select 1 from public.classes c join public.teachers t on t.id=c.teacher_id where c.id=cls and t.user_id=actor) then raise exception 'Class access required' using errcode='42501'; end if;
        select g.user_id into child from public.children ch join public.guardian_child_links l on l.child_id=ch.id join public.guardians g on g.id=l.guardian_id where ch.user_id=learner order by g.user_id limit 1;
        if child is null then raise exception 'Guardian unavailable' using errcode='42501'; end if;
      else
        child:=actor;
        if not exists(select 1 from public.guardian_child_links l join public.guardians g on g.id=l.guardian_id join public.children ch on ch.id=l.child_id where g.user_id=actor and ch.user_id=learner and family_private.owns_child(ch.id)) then raise exception 'Guardian access required' using errcode='42501'; end if;
      end if;
      insert into family_private.parent_teacher_conversations(class_id,learner_id,guardian_id) values(cls,learner,child) on conflict(class_id,learner_id,guardian_id) do update set class_id=excluded.class_id returning id into conv;
    end if;
    if not family_private.portal_conversation_allowed(conv) then raise exception 'Conversation unavailable' using errcode='42501'; end if;
    insert into family_private.parent_teacher_messages(conversation_id,sender_id,body) values(conv,actor,v_body);
    perform family_private.notify_conversation_other(conv,actor);
    return jsonb_build_object('conversation_id',conv);
  elsif action in ('announcements','my_announcements') then return family_private.portal_announcements(cls,nullif(input->>'child_id','')::uuid);
  elsif action in ('announcement_publish','announcement_edit','announcement_withdraw') then
    if not public.has_role(actor,'teacher') or not exists(select 1 from public.classes c join public.teachers t on t.id=c.teacher_id where c.id=cls and t.user_id=actor) then raise exception 'Class access required' using errcode='42501'; end if;
    ann:=nullif(input->>'id','')::uuid; v_body:=btrim(coalesce(input->>'body',''));
    if action='announcement_publish' then
      if char_length(btrim(coalesce(input->>'title',''))) not between 1 and 160 or char_length(v_body) not between 1 and 6000 then raise exception 'Invalid announcement' using errcode='22023'; end if;
      insert into family_private.class_announcements(class_id,author_id,title,body) values(cls,actor,btrim(input->>'title'),v_body) returning id into ann;
      insert into family_private.class_announcement_recipients(announcement_id,recipient_id,learner_id)
        select ann,l.student_id,l.student_id from public.class_student_links l where l.class_id=cls
        union
        select ann,g.user_id,ch.user_id from public.class_student_links l join public.children ch on ch.user_id=l.student_id and ch.status='active'
          join public.guardian_child_links gl on gl.child_id=ch.id join public.guardians g on g.id=gl.guardian_id where l.class_id=cls;
      insert into family_private.portal_notifications(recipient_id,event_type,title,body,href)
        select distinct on (r.recipient_id) r.recipient_id,'class_announcement',btrim(input->>'title'),'A new announcement was posted.',
          case when r.recipient_id=r.learner_id then '/class-updates' else '/guardian/child/'||coalesce((select ch.id::text from public.children ch where ch.user_id=r.learner_id order by ch.id limit 1),'')||'/announcements' end
        from family_private.class_announcement_recipients r where r.announcement_id=ann order by r.recipient_id,r.learner_id;
    elsif action='announcement_edit' then
      update family_private.class_announcements set title=btrim(input->>'title'),body=v_body,updated_at=now() where id=ann and class_id=cls and author_id=actor and status='published';
    else update family_private.class_announcements set status='withdrawn',updated_at=now() where id=ann and class_id=cls and author_id=actor; end if;
    return jsonb_build_object('id',ann);
  else raise exception 'Unknown portal action' using errcode='22023'; end if;
end $$;

-- Minimal recipient helper: direct student account and all linked guardian accounts.
create function family_private.portal_notification_for_learner(target uuid,kind text,heading text,message text,destination text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into family_private.portal_notifications(recipient_id,event_type,title,body,href) values(target,kind,heading,message,destination);
  insert into family_private.portal_notifications(recipient_id,event_type,title,body,href)
    select distinct g.user_id,kind,heading,message,'/guardian' from public.children c join public.guardian_child_links l on l.child_id=c.id join public.guardians g on g.id=l.guardian_id where c.user_id=target;
end $$;

create function family_private.portal_conversation_allowed(conversation uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from family_private.parent_teacher_conversations x
    join public.classes c on c.id=x.class_id join public.teachers t on t.id=c.teacher_id
    where x.id=conversation and family_private.session_live() and
      ((public.has_role(auth.uid(),'teacher') and t.user_id=auth.uid()) or
       ((family_private.parent_unlocked() or family_private.legacy_guardian()) and x.guardian_id=auth.uid() and exists(
         select 1 from public.children ch join public.guardian_child_links gl on gl.child_id=ch.id join public.guardians g on g.id=gl.guardian_id
         where ch.user_id=x.learner_id and g.user_id=auth.uid() and family_private.owns_child(ch.id))))
      and exists(select 1 from public.class_student_links l where l.class_id=x.class_id and l.student_id=x.learner_id));
$$;

-- Parent-teacher history has no archive/export surface yet. Purge it immediately
-- when either side loses the relationship that authorized access.
create function family_private.purge_conversations_on_membership_end() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from family_private.parent_teacher_conversations
    where class_id=old.class_id and learner_id=old.student_id;
  return old;
end $$;
create trigger purge_teacher_conversations_on_membership_end
  after delete on public.class_student_links for each row
  execute function family_private.purge_conversations_on_membership_end();

create function family_private.purge_conversations_on_guardian_link_end() returns trigger
language plpgsql security definer set search_path = '' as $$
declare learner uuid; guardian uuid;
begin
  select c.user_id into learner from public.children c where c.id=old.child_id;
  select g.user_id into guardian from public.guardians g where g.id=old.guardian_id;
  if learner is not null and guardian is not null then
    delete from family_private.parent_teacher_conversations
      where learner_id=learner and guardian_id=guardian;
  end if;
  return old;
end $$;
create trigger purge_teacher_conversations_on_guardian_link_end
  after delete on public.guardian_child_links for each row
  execute function family_private.purge_conversations_on_guardian_link_end();

create function family_private.portal_conversations(actor uuid,target_class uuid,target_child uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'class_id',x.class_id,'class_name',c.name,'learner_id',x.learner_id,'child_name',u.first_name,'guardian_id',x.guardian_id,'guardian_name',gu.first_name,'last_message',m.body,'last_at',m.created_at,'unread_count',coalesce(unread.count,0)) order by m.created_at desc nulls last),'[]'::jsonb)
  from family_private.parent_teacher_conversations x join public.classes c on c.id=x.class_id join public.users u on u.id=x.learner_id
  join public.users gu on gu.id=x.guardian_id left join lateral(select body,created_at from family_private.parent_teacher_messages where conversation_id=x.id order by created_at desc limit 1)m on true
  left join lateral(select count(*)::integer as count from family_private.parent_teacher_messages unread where unread.conversation_id=x.id and unread.sender_id<>auth.uid() and unread.read_at is null) unread on true
  where family_private.portal_conversation_allowed(x.id) and (target_class is null or x.class_id=target_class) and (target_child is null or x.learner_id=(select user_id from public.children where id=target_child));
$$;
create function family_private.portal_messages(conversation uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select case when family_private.portal_conversation_allowed(conversation) then coalesce((select jsonb_agg(to_jsonb(m) order by m.created_at) from family_private.parent_teacher_messages m where m.conversation_id=conversation),'[]'::jsonb) else '[]'::jsonb end;
$$;
create function family_private.notify_conversation_other(conversation uuid,sender uuid) returns void language plpgsql security definer set search_path = '' as $$
declare c family_private.parent_teacher_conversations; teacher uuid;
begin
  select * into c from family_private.parent_teacher_conversations where id=conversation;
  select t.user_id into teacher from public.classes cl join public.teachers t on t.id=cl.teacher_id where cl.id=c.class_id;
  if sender=c.guardian_id then insert into family_private.portal_notifications(recipient_id,event_type,title,body,href) values(teacher,'private_message','New parent message','A guardian sent a private message.','/teacher/classes/'||c.class_id::text);
  else insert into family_private.portal_notifications(recipient_id,event_type,title,body,href)
    select c.guardian_id,'private_message','New teacher message','Your teacher sent a private message.','/guardian/child/'||ch.id::text||'/messages' from public.children ch where ch.user_id=c.learner_id order by ch.id limit 1; end if;
end $$;
create function family_private.portal_announcements(target_class uuid,target_child uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare learner uuid; out jsonb;
begin
  if public.has_role(auth.uid(),'teacher') then
    if not exists(select 1 from public.classes c join public.teachers t on t.id=c.teacher_id where c.id=target_class and t.user_id=auth.uid()) then raise exception 'Class access required' using errcode='42501'; end if;
    select coalesce(jsonb_agg(to_jsonb(a) order by a.published_at desc),'[]'::jsonb) into out from family_private.class_announcements a where a.class_id=target_class;
  else
    if target_child is not null then
      if not ((family_private.parent_unlocked() or family_private.legacy_guardian()) and family_private.owns_child(target_child)) then raise exception 'Guardian access required' using errcode='42501'; end if;
      select user_id into learner from public.children where id=target_child and status='active';
    else learner:=family_private.learner_id(); end if;
    select coalesce(jsonb_agg(to_jsonb(a) || jsonb_build_object('class_name',c.name) order by a.published_at desc),'[]'::jsonb) into out from family_private.class_announcement_recipients r join family_private.class_announcements a on a.id=r.announcement_id join public.classes c on c.id=a.class_id
      where r.recipient_id=auth.uid() and r.learner_id=learner and (target_class is null or a.class_id=target_class) and a.status='published'
        and exists(select 1 from public.class_student_links l where l.class_id=a.class_id and l.student_id=learner);
  end if;
  return coalesce(out,'[]'::jsonb);
end $$;

create function family_private.notify_homework_event() returns trigger language plpgsql security definer set search_path = '' as $$
declare student uuid; work_id uuid; work_title text;
begin
  if tg_table_name='homework_targets' and tg_op='INSERT' then
    student:=new.student_id; work_id:=new.homework_id;
    select h.title into work_title from family_private.class_homework h where h.id=work_id;
    perform family_private.portal_notification_for_learner(student,'homework_assigned','New homework assignment',coalesce(work_title,'New class homework'),'/homework');
    return new;
  elsif tg_table_name='homework_attempts' and tg_op='UPDATE' and old.returned_at is null and new.returned_at is not null then
    student:=new.student_id; work_id:=new.homework_id;
    select h.title into work_title from family_private.class_homework h where h.id=work_id;
    perform family_private.portal_notification_for_learner(student,'homework_returned','Homework returned',coalesce(work_title,'Your teacher returned your work.'),'/homework');
    return new;
  end if;
  return null;
end $$;
do $$
begin
  if to_regclass('family_private.homework_targets') is not null then
    execute 'create trigger homework_assignment_notification after insert on family_private.homework_targets for each row execute function family_private.notify_homework_event()';
  end if;
  if to_regclass('family_private.homework_attempts') is not null then
    execute 'create trigger homework_return_notification after update of returned_at on family_private.homework_attempts for each row execute function family_private.notify_homework_event()';
  end if;
end $$;

revoke all on function public.teacher_portal_rpc(text,jsonb),family_private.portal_notification_for_learner(uuid,text,text,text,text),
  family_private.portal_conversation_allowed(uuid),family_private.portal_conversations(uuid,uuid,uuid),family_private.portal_messages(uuid),
  family_private.purge_conversations_on_membership_end(),family_private.purge_conversations_on_guardian_link_end(),
  family_private.notify_conversation_other(uuid,uuid),family_private.portal_announcements(uuid,uuid),
  family_private.notify_homework_event() from public,anon,authenticated;
grant execute on function public.teacher_portal_rpc(text,jsonb) to authenticated;
commit;
