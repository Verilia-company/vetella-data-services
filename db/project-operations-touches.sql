-- Follow-up contact tracking: each time a follow-up admin taps Call, WhatsApp or Email for a contributor,
-- or sends them a private chat message, it is recorded. The Feedback tab then lists those people so the
-- admin can log what happened and the follow-up status (an ops_reports entry).
-- Apply once as database owner, after project-operations.sql, project-operations-contacts.sql and
-- project-operations-chat-access.sql. Safe to run again.
create table if not exists workspace_private.ops_touches(
 id bigint generated always as identity primary key, task text not null, member uuid not null, agent uuid not null,
 channel text not null check(channel in ('Call','WhatsApp','Email','Chat')), stamp timestamptz not null default now()
);
create index if not exists ops_touches_task on workspace_private.ops_touches(task,agent,stamp desc);
create index if not exists ops_touches_member on workspace_private.ops_touches(member);
revoke all on workspace_private.ops_touches from public;

-- Only the follow-up admin assigned to the contributor is recorded. Project admins can open the same
-- links but are not follow-up admins, so their taps are not counted. Repeated taps on the same channel
-- within 10 minutes count once.
create or replace function workspace_private.ops_touch(me uuid, req jsonb) returns jsonb language plpgsql set search_path='' as $$
declare pid text:=req->>'project'; target uuid; assigned uuid; pos text;
begin
 if not exists(select from workspace_private.ops_active where uid=me) then raise insufficient_privilege; end if;
 if coalesce(req->>'channel','') not in ('Call','WhatsApp','Email','Chat') then raise exception 'Invalid follow-up'; end if;
 target:=(req->>'member')::uuid;
 select position into pos from workspace_private.ops_team where uid=me and task=pid;
 select c.agent into assigned from workspace_private.ops_progress c where c.task=pid and c.member=target;
 if not found then raise insufficient_privilege; end if;
 if pos is distinct from 'follow' or assigned is distinct from me then
   if workspace_private.ops_owner(me) or pos='project' then return '{"ok":true}'; end if;
   raise insufficient_privilege;
 end if;
 if not exists(select from workspace_private.ops_touches t where t.task=pid and t.member=target and t.agent=me
    and t.channel=req->>'channel' and t.stamp>now()-interval '10 minutes') then
   insert into workspace_private.ops_touches(task,member,agent,channel) values(pid,target,me,req->>'channel');
 end if;
 return '{"ok":true}';
end $$;
revoke all on function workspace_private.ops_touch(uuid,jsonb) from public;

do $patch$
declare routine regprocedure:='public.workspace_operations(text,jsonb)'::regprocedure; old text; src text;
begin
 old:=pg_get_functiondef(routine);
 if position('ops_touch' in old)>0 then return; end if;
 src:=replace(old,$a$ result:=workspace_private.ops_run(me,payload);
$a$,$b$ if payload->>'op'='touch' then return workspace_private.ops_touch(me,payload); end if;
 result:=workspace_private.ops_run(me,payload);
 -- A private message from the assigned follow-up admin counts as a chat contact.
 if payload->>'op'='post' and payload->>'member' is not null and payload->>'channel' is distinct from 'personal' then
   perform workspace_private.ops_touch(me,payload||'{"channel":"Chat"}');
 end if;
$b$);
 if src=old then raise exception 'Check workspace_operations before applying'; end if;
 old:=src;
 src:=replace(src,$a$   if workspace_private.ops_owner(me) then
     result:=result||jsonb_build_object('invites'$a$,$b$   -- Contacts in the last 90 days: a follow-up admin sees their own, on contributors still assigned to them.
   result:=result||jsonb_build_object('touches',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'member',t.member,
       'agent',t.agent,'channel',t.channel,'stamp',t.stamp) order by t.id desc)
     from (select t.* from workspace_private.ops_touches t join workspace_private.ops_cases c using(task,member)
       where t.task=payload->>'project' and t.stamp>now()-interval '90 days'
       and (workspace_private.ops_owner(me) or exists(select from workspace_private.ops_team s where s.task=t.task and s.uid=me and s.position='project')
         or (t.agent=me and c.agent=me))
       order by t.id desc limit 1000) t),'[]'::jsonb));
   if workspace_private.ops_owner(me) then
     result:=result||jsonb_build_object('invites'$b$);
 if src=old then raise exception 'Check workspace_operations before applying'; end if;
 execute src;
end $patch$;

-- Account deletion removes contact records about the deleted contributor.
do $patch$
declare routine regprocedure:='public.workspace_delete_account(text,text,text)'::regprocedure; old text; src text;
begin
 old:=pg_get_functiondef(routine);
 if position('ops_touches' in old)>0 then return; end if;
 src:=replace(old,$a$  delete from workspace_private.ops_cases where member=any(user_ids);
$a$,$b$  delete from workspace_private.ops_cases where member=any(user_ids);
  delete from workspace_private.ops_touches where member=any(user_ids);
$b$);
 if src=old then raise exception 'Check workspace_delete_account before applying'; end if;
 execute src;
end $patch$;
notify pgrst,'reload schema';
