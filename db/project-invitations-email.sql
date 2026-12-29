-- Invite people who don't have a Vetella account yet. Apply once as database owner
-- in one transaction, after project-invitations.sql.
-- An invitation always records the email it was sent to. It is tied to an account
-- (uid) at once when one exists, or when the person signs in with that verified
-- email and accepts.
alter table workspace_private.ops_invites add column email text;
update workspace_private.ops_invites i set email=lower(u.email) from neon_auth."user" u where u.id=i.uid;
alter table workspace_private.ops_invites alter column email set not null;
alter table workspace_private.ops_invites alter column uid drop not null;
create unique index ops_invite_email_open on workspace_private.ops_invites(task,email) where status='Pending';
create index ops_invite_address on workspace_private.ops_invites(email) where status='Pending' and uid is null;

create or replace function workspace_private.ops_invite(me uuid, req jsonb) returns jsonb language plpgsql set search_path='' as $inv$
declare
 op text:=req->>'op'; pid text:=req->>'project'; q text; title text; target uuid; role text; mine text; addr text;
 inv workspace_private.ops_invites%rowtype; person workspace_private.ops_eligible%rowtype;
begin
 select email into mine from workspace_private.ops_active where uid=me;
 if mine is null then raise insufficient_privilege; end if;
 -- The invitee answers their own invitation, matched by account or by verified email.
 if op in ('accept','decline') then
   perform 1 from workspace_private.control for update;
   select * into inv from workspace_private.ops_invites where id=(req->>'invite')::uuid for update;
   if inv.id is null or not coalesce(inv.uid=me or (inv.uid is null and inv.email=mine),false) then raise insufficient_privilege; end if;
   if inv.status<>'Pending' then raise exception 'invite:closed'; end if;
   if op='accept' then
     if not exists(select from workspace_private.ops_eligible where uid=me) then
       if exists(select from studio_private.admins a where a.email=mine) then raise exception 'invite:ineligible'; end if;
       raise exception 'invite:profile';
     end if;
     if not exists(select from workspace_private.records where kind='task' and id=inv.task and coalesce(body->>'status','')<>'ended')
       then raise exception 'invite:project'; end if;
     insert into workspace_private.ops_team values(inv.task,me,inv.position)
       on conflict(task,uid) do update set position=excluded.position;
   end if;
   update workspace_private.ops_invites set uid=me,status=case when op='accept' then 'Accepted' else 'Declined' end,responded=now() where id=inv.id;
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
     left join workspace_private.ops_invites i on i.task=pid and i.email=e.email and i.status='Pending'
     where e.uid<>me and (strpos(e.email,q)>0 or strpos(lower(e.name),q)>0)
     order by rank,e.name limit 8) x),'[]'::jsonb),
     -- An unanswered invitation already sent to this exact address, if any.
     'pending',(select position from workspace_private.ops_invites where task=pid and email=q and status='Pending'));
 end if;

 perform 1 from workspace_private.control for update;
 if op='invite' then
   role:=req->>'role';
   if nullif(req->>'member','') is not null then
     target:=(req->>'member')::uuid;
     select * into person from workspace_private.ops_eligible where uid=target;
     if person.uid is null then raise exception 'invite:ineligible'; end if;
     addr:=person.email;
   else
     addr:=lower(btrim(coalesce(req->>'email','')));
     if addr!~'^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or length(addr)>254 then raise exception 'invite:email'; end if;
     select * into person from workspace_private.ops_eligible where email=addr;
     target:=person.uid;
     -- Without an eligible account, refuse platform admins and paused or banned accounts.
     if target is null and (exists(select from studio_private.admins a where a.email=addr)
        or exists(select from workspace_private.records p where p.kind='paused' and p.id=addr)
        or exists(select from neon_auth."user" u where lower(u.email)=addr and coalesce(u.banned,false)))
       then raise exception 'invite:ineligible'; end if;
   end if;
   if target=me or addr=mine then raise exception 'invite:ineligible'; end if;
   if exists(select from workspace_private.records where kind='task' and id=pid and body->>'status'='ended') then raise exception 'invite:project'; end if;
   if exists(select from workspace_private.ops_team where task=pid and uid=target and position=role) then raise exception 'invite:member'; end if;
   -- A new role replaces an unanswered invitation for the same project.
   update workspace_private.ops_invites set status='Cancelled',responded=now()
     where task=pid and status='Pending' and (email=addr or uid=target);
   insert into workspace_private.ops_invites(task,uid,email,position,invited_by) values(pid,target,addr,role,me) returning * into inv;
   insert into workspace_private.ops_log(task,actor,event,subject,detail)
     values(pid,me,'invited',target,jsonb_strip_nulls(jsonb_build_object('role',role,'email',case when target is null then addr end)));
 elsif op in ('resend','cancel-invite') then
   select * into inv from workspace_private.ops_invites where id=(req->>'invite')::uuid and task=pid for update;
   if inv.id is null or inv.status<>'Pending' then raise exception 'invite:closed'; end if;
   if op='cancel-invite' then
     update workspace_private.ops_invites set status='Cancelled',responded=now() where id=inv.id;
     insert into workspace_private.ops_log(task,actor,event,subject,detail) values(pid,me,'invitation cancelled',inv.uid,jsonb_build_object('role',inv.position));
     return jsonb_build_object('project',pid);
   end if;
   if inv.sent>now()-interval '10 minutes' then raise exception 'invite:wait'; end if;
   select * into person from workspace_private.ops_eligible where uid=inv.uid or (inv.uid is null and email=inv.email) limit 1;
   if inv.uid is not null and person.uid is null then raise exception 'invite:ineligible'; end if;
   update workspace_private.ops_invites set sent=now() where id=inv.id returning * into inv;
   addr:=inv.email;
 else raise insufficient_privilege; end if;
 -- The API emails this invitation after the transaction commits.
 return jsonb_build_object('project',pid,'invite',jsonb_build_object('id',inv.id,'email',addr,'name',coalesce(person.name,addr),
   'newcomer',person.uid is null,'role',inv.position,'title',title,'sent',inv.sent,
   'from',(select name from workspace_private.ops_active where uid=me)));
end $inv$;

create or replace function workspace_private.ops_invite_list(pid text) returns jsonb language sql stable set search_path='' as $list$
 select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'member',i.uid,'name',coalesce(e.name,a.name,i.email),'email',i.email,
   'registered',exists(select from neon_auth."user" u where lower(u.email)=i.email),
   'role',i.position,'status',i.status,'created',i.created,'sent',i.sent,'responded',i.responded) order by i.status<>'Pending',i.created desc),'[]'::jsonb)
 from workspace_private.ops_invites i
 left join workspace_private.ops_active a on a.uid=i.uid
 left join workspace_private.ops_eligible e on e.uid=i.uid or (i.uid is null and e.email=i.email)
 where i.task=pid and (i.status='Pending' or (i.status in ('Accepted','Declined') and i.responded>now()-interval '14 days'))
$list$;

create or replace function workspace_private.ops_my_invites(me uuid) returns jsonb language sql stable set search_path='' as $mine$
 select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'project',i.task,'title',t.body->>'title','role',i.position,
   'from',coalesce(f.name,'Vetella'),'sent',i.sent) order by i.sent desc),'[]'::jsonb)
 from workspace_private.ops_invites i
 join workspace_private.records t on t.kind='task' and t.id=i.task
 left join workspace_private.ops_active f on f.uid=i.invited_by
 where i.status='Pending' and (i.uid=me or (i.uid is null and i.email=(select email from workspace_private.ops_active where uid=me)))
$mine$;

do $patch$
declare routine regprocedure:='public.workspace_load(text)'::regprocedure; old text; src text;
begin
 old:=pg_get_functiondef(routine);
 src:=replace(old,$a$i.uid=u.id and i.status='Pending')$a$,
   $b$i.status='Pending' and (i.uid=u.id or (i.uid is null and u."emailVerified" and i.email=lower(u.email))))$b$);
 if src=old then raise exception 'Check workspace_load before applying'; end if;
 execute src;
end $patch$;
notify pgrst,'reload schema';
