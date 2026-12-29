-- Project role invitations. Apply once as database owner in one transaction,
-- after project-operations.sql and project-earnings.sql.
-- The CEO searches verified members by name or email and invites them as a
-- project admin or follow-up admin. Access starts only when the invitee accepts.
create table workspace_private.ops_invites(
 id uuid primary key default gen_random_uuid(),
 task text not null, uid uuid not null, position text not null check(position in ('project','follow')),
 invited_by uuid not null, created timestamptz not null default now(), sent timestamptz not null default now(),
 status text not null default 'Pending' check(status in ('Pending','Accepted','Declined','Cancelled')),
 responded timestamptz
);
create unique index ops_invite_open on workspace_private.ops_invites(task,uid) where status='Pending';
create index ops_invite_person on workspace_private.ops_invites(uid) where status='Pending';
create index ops_invite_task on workspace_private.ops_invites(task,created);

-- The same people the earlier direct grant accepted: verified, active contributors
-- or clients without platform admin access or an outstanding admin invitation.
create view workspace_private.ops_eligible as
 select u.uid,u.email,coalesce(nullif(btrim(p.body->>'name'),''),nullif(btrim(u.name),''),u.email) name
 from workspace_private.ops_active u join workspace_private.records p
   on p.kind='profile' and p.id=u.email and p.body->>'role' in ('contributor','client')
 where not exists(select from studio_private.admins a where a.email=u.email);

create function workspace_private.ops_invite(me uuid, req jsonb) returns jsonb language plpgsql set search_path='' as $inv$
declare
 op text:=req->>'op'; pid text:=req->>'project'; q text; title text; target uuid; role text;
 inv workspace_private.ops_invites%rowtype; person workspace_private.ops_eligible%rowtype;
begin
 if not exists(select from workspace_private.ops_active where uid=me) then raise insufficient_privilege; end if;
 -- The invitee answers their own invitation.
 if op in ('accept','decline') then
   perform 1 from workspace_private.control for update;
   select * into inv from workspace_private.ops_invites where id=(req->>'invite')::uuid for update;
   if inv.id is null or inv.uid<>me then raise insufficient_privilege; end if;
   if inv.status<>'Pending' then raise exception 'invite:closed'; end if;
   if op='accept' then
     if not exists(select from workspace_private.ops_eligible where uid=me) then raise exception 'invite:ineligible'; end if;
     if not exists(select from workspace_private.records where kind='task' and id=inv.task and coalesce(body->>'status','')<>'ended')
       then raise exception 'invite:project'; end if;
     insert into workspace_private.ops_team values(inv.task,me,inv.position)
       on conflict(task,uid) do update set position=excluded.position;
   end if;
   update workspace_private.ops_invites set status=case when op='accept' then 'Accepted' else 'Declined' end,responded=now() where id=inv.id;
   if op='accept' then perform workspace_private.ops_allocate(inv.task,me,inv.position='follow'); end if;
   insert into workspace_private.ops_log(task,actor,event,subject,detail)
     values(inv.task,me,'invitation '||case when op='accept' then 'accepted' else 'declined' end,me,jsonb_build_object('role',inv.position));
   return jsonb_build_object('project',inv.task,'status',case when op='accept' then 'Accepted' else 'Declined' end,'role',inv.position);
 end if;

 if not workspace_private.ops_owner(me) then raise insufficient_privilege; end if;
 select body->>'title' into title from workspace_private.records where kind='task' and id=pid;
 if title is null then raise insufficient_privilege; end if;

 if op='candidates' then
   q:=lower(btrim(coalesce(req->>'query','')));
   if length(q)<2 then return jsonb_build_object('query',q,'matches','[]'::jsonb); end if;
   return jsonb_build_object('query',q,'matches',coalesce((select jsonb_agg(jsonb_build_object('id',x.uid,'name',x.name,'email',x.email,
       'current',x.current,'pending',x.pending) order by x.rank,x.name) from (
     select e.uid,e.name,e.email,t.position current,i.position pending,
       case when e.email=q then 0 when lower(e.name)=q then 1 when lower(e.name) like q||'%' or e.email like q||'%' then 2 else 3 end rank
     from workspace_private.ops_eligible e
     left join workspace_private.ops_team t on t.task=pid and t.uid=e.uid
     left join workspace_private.ops_invites i on i.task=pid and i.uid=e.uid and i.status='Pending'
     where e.uid<>me and (strpos(e.email,q)>0 or strpos(lower(e.name),q)>0)
     order by rank,e.name limit 8) x),'[]'::jsonb));
 end if;

 perform 1 from workspace_private.control for update;
 if op='invite' then
   target:=(req->>'member')::uuid; role:=req->>'role';
   select * into person from workspace_private.ops_eligible where uid=target;
   if person.uid is null or target=me then raise exception 'invite:ineligible'; end if;
   if exists(select from workspace_private.records where kind='task' and id=pid and body->>'status'='ended') then raise exception 'invite:project'; end if;
   if exists(select from workspace_private.ops_team where task=pid and uid=target and position=role) then raise exception 'invite:member'; end if;
   -- A new role replaces an unanswered invitation for the same project.
   update workspace_private.ops_invites set status='Cancelled',responded=now() where task=pid and uid=target and status='Pending';
   insert into workspace_private.ops_invites(task,uid,position,invited_by) values(pid,target,role,me) returning * into inv;
   insert into workspace_private.ops_log(task,actor,event,subject,detail) values(pid,me,'invited',target,jsonb_build_object('role',role));
 elsif op in ('resend','cancel-invite') then
   select * into inv from workspace_private.ops_invites where id=(req->>'invite')::uuid and task=pid for update;
   if inv.id is null or inv.status<>'Pending' then raise exception 'invite:closed'; end if;
   if op='cancel-invite' then
     update workspace_private.ops_invites set status='Cancelled',responded=now() where id=inv.id;
     insert into workspace_private.ops_log(task,actor,event,subject,detail) values(pid,me,'invitation cancelled',inv.uid,jsonb_build_object('role',inv.position));
     return jsonb_build_object('project',pid);
   end if;
   if inv.sent>now()-interval '10 minutes' then raise exception 'invite:wait'; end if;
   update workspace_private.ops_invites set sent=now() where id=inv.id returning * into inv;
   select * into person from workspace_private.ops_eligible where uid=inv.uid;
   if person.uid is null then raise exception 'invite:ineligible'; end if;
 else raise insufficient_privilege; end if;
 -- The API emails this invitation after the transaction commits.
 return jsonb_build_object('project',pid,'invite',jsonb_build_object('id',inv.id,'email',person.email,'name',person.name,
   'role',inv.position,'title',title,'sent',inv.sent,'from',(select name from workspace_private.ops_active where uid=me)));
end $inv$;

-- Pending and recently answered invitations for one project (CEO view).
create function workspace_private.ops_invite_list(pid text) returns jsonb language sql stable set search_path='' as $list$
 select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'member',i.uid,'name',coalesce(e.name,a.name,a.email,'Former member'),'email',a.email,
   'role',i.position,'status',i.status,'created',i.created,'sent',i.sent,'responded',i.responded) order by i.status<>'Pending',i.created desc),'[]'::jsonb)
 from workspace_private.ops_invites i
 left join workspace_private.ops_active a on a.uid=i.uid
 left join workspace_private.ops_eligible e on e.uid=i.uid
 where i.task=pid and (i.status='Pending' or (i.status in ('Accepted','Declined') and i.responded>now()-interval '14 days'))
$list$;

-- Invitations waiting for this person's answer.
create function workspace_private.ops_my_invites(me uuid) returns jsonb language sql stable set search_path='' as $mine$
 select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'project',i.task,'title',t.body->>'title','role',i.position,
   'from',coalesce(f.name,'Vetella'),'sent',i.sent) order by i.sent desc),'[]'::jsonb)
 from workspace_private.ops_invites i
 join workspace_private.records t on t.kind='task' and t.id=i.task
 left join workspace_private.ops_active f on f.uid=i.invited_by
 where i.uid=me and i.status='Pending'
$mine$;

create or replace function public.workspace_operations(service_key text,payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $rpc$
declare me uuid:=auth.user_id()::uuid; result jsonb;
begin
 perform workspace_private.authorize(service_key);
 if payload->>'op'='figures' then
   if not workspace_private.ops_owner(me) then raise insufficient_privilege; end if;
   return (select coalesce(jsonb_object_agg(t.id,jsonb_build_object('retained',f.retained,
     'potential',case when g.active>0 and f.unpriced=0 then f.retained+g.extra end,'active',g.active,'approved',g.verified)),'{}')
     from (select id,coalesce(body->>'currency','UGX') cur from workspace_private.records where kind='task') t
     cross join lateral workspace_private.ops_finance(t.id,t.cur) f
     cross join lateral workspace_private.ops_forecast(t.id,t.cur) g);
 end if;
 if payload->>'op' in ('lead','quote','book','release','settle') then
   return workspace_private.ops_book(me,payload);
 end if;
 if payload->>'op' in ('candidates','invite','resend','cancel-invite','accept','decline') then
   return workspace_private.ops_invite(me,payload);
 end if;
 -- Project roles are granted only through accepted invitations.
 if payload->>'op'='grant' then raise insufficient_privilege; end if;
 result:=workspace_private.ops_run(me,payload);
 if payload->>'op'='index' then
   result:=result||jsonb_build_object('invitations',workspace_private.ops_my_invites(me));
 elsif payload->>'op'='read' then
   result:=result||jsonb_build_object('earnings',workspace_private.ops_earnings(me,payload->>'project'));
   if workspace_private.ops_owner(me) then
     result:=result||jsonb_build_object('invites',workspace_private.ops_invite_list(payload->>'project'));
   end if;
 end if;
 return result;
end $rpc$;

-- Tell the workspace when someone has an invitation to answer.
do $patch$
declare routine regprocedure:='public.workspace_load(text)'::regprocedure; old text; src text;
begin
 old:=pg_get_functiondef(routine);
 src:=replace(old,$a$'operations',exists($a$,$b$'projectInvites',exists(select from workspace_private.ops_invites i where i.uid=u.id and i.status='Pending'),
 'operations',exists($b$);
 if src=old then raise exception 'Check workspace_load before applying'; end if;
 execute src;
end $patch$;
notify pgrst,'reload schema';
