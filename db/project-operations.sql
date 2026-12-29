-- Apply once as database owner in one transaction. Provision the singleton
-- separately using the verified account UUID, never from a browser request.
create table workspace_private.ops_ceo(
 singleton boolean primary key default true check(singleton), uid uuid unique not null
);
create table workspace_private.ops_team(
 task text not null, uid uuid not null, position text not null check(position in ('project','follow')),
 primary key(task,uid)
);
create table workspace_private.ops_policy(
 task text primary key, points integer not null default 1 check(points between 1 and 10000),
 ugx integer check(ugx between 0 and 10000000)
);
create table workspace_private.ops_cases(
 task text not null, member uuid not null, agent uuid, joined timestamptz default now(),
 assigned timestamptz, activity timestamptz, primary key(task,member), check(agent<>member)
);
create table workspace_private.ops_log(
 id bigint generated always as identity primary key, task text not null, actor uuid,
 event text not null, subject uuid, detail jsonb, stamp timestamptz default now()
);
create table workspace_private.ops_reports(
 id bigint generated always as identity primary key, task text not null, member uuid not null, agent uuid not null,
 outcome text not null, note text not null, follow_at timestamptz, stamp timestamptz default now(),
 decision text check(decision in ('Confirmed','Declined')), reviewer uuid, reviewed timestamptz,
 points integer, ugx bigint, check(reviewer<>agent)
);
create unique index ops_one_credit on workspace_private.ops_reports(task,member) where decision='Confirmed';
create index ops_cases_agent on workspace_private.ops_cases(task,agent);
create index ops_reports_member on workspace_private.ops_reports(task,member,stamp);
create index ops_log_task on workspace_private.ops_log(task,id);
create view workspace_private.ops_active as
 select u.id uid,lower(u.email) email,u.name
 from neon_auth."user" u
 where u."emailVerified" and not coalesce(u.banned,false)
 and not exists(select from workspace_private.records p where p.kind='paused' and p.id=lower(u.email));
create view workspace_private.ops_staff as
 select t.*,a.name,a.email from workspace_private.ops_team t join workspace_private.ops_active a using(uid);
create view workspace_private.ops_progress as
 select c.*,u.name,u.email, r.body->>'helpTopic' help, up.body->>'note' update_note,
 coalesce(r.body->>'withdrawn' is not null,false) withdrawn,
 s.approved, s.approved_at,
 case when r.body->>'withdrawn' is not null then 'Withdrawn'
      when s.paid then 'Paid' when s.approved then 'Approved'
      when s.redo then 'Revision requested' when s.submitted then 'Submitted'
      when r.body->>'helpTopic' is not null or r.body->>'status'='Blocked' or up.body->>'status'='Blocked' then 'Blocked'
      when r.body is not null and jsonb_array_length(r.body->'signatures')<2 then 'Signing documents'
      when r.body->>'codeAccessAt' is not null then 'Code accessed'
      when r.body ?| array['storeAt','existingAppAt'] then 'Partner handoff'
      when r.body ? 'guidelinesAt' then 'Guidelines reviewed'
      when up.body is not null then up.body->>'status'
      when r.body is not null then coalesce(r.body->>'status','Registered')
      when st.id is not null then 'Started'
      when el.body is not null then 'Screening · '||coalesce(el.body->>'status','Applied')
      when re.id is not null then 'Reserved' else 'Registration started' end stage
 from workspace_private.ops_cases c join workspace_private.ops_active u on u.uid=c.member
 left join workspace_private.records r on r.kind='projectRegistration' and r.id=u.email||'/'||c.task
 left join workspace_private.records up on up.kind='taskUpdate' and up.id=u.email||'/'||c.task
 left join workspace_private.records st on st.kind='started' and st.id=u.email||'/'||c.task
 left join workspace_private.records el on el.kind='eligibility' and el.id=u.email||'/'||c.task
 left join lateral (select id from workspace_private.records where kind='reservation' and owner_email=u.email and body->>'task'=c.task limit 1) re on true
 left join lateral (
   select coalesce(bool_or(body->>'status'='Approved'),false) approved,
    min((body->>'reviewedAt')::timestamptz) filter(where body->>'status'='Approved') approved_at,
    bool_or(body->>'paidAt' is not null) paid,bool_or(body->>'status'='Revision requested') redo,
    bool_or(body->>'status'='Submitted') submitted
   from workspace_private.records where kind='submission' and owner_email=u.email and body->>'task'=c.task
 ) s on true;

create function workspace_private.ops_allocate(pid text, who uuid, balance boolean default false)
returns void language plpgsql set search_path='' as $alloc$
declare person uuid; chosen uuid;
begin
 perform pg_advisory_xact_lock(hashtextextended(pid,337));
 -- Preserve contacted cases during rebalancing. Revoked or paused staff lose access immediately.
 update workspace_private.ops_cases c set agent=null,assigned=null where task=pid and agent is not null
 and (not exists(select from workspace_private.ops_staff t where t.task=pid and t.uid=c.agent and t.position='follow')
 or (balance and not exists(select from workspace_private.ops_reports h where h.task=pid and h.member=c.member)
 and not exists(select from workspace_private.ops_progress p where p.task=pid and p.member=c.member and (p.approved or p.withdrawn))));
 for person in select member from workspace_private.ops_progress where task=pid and agent is null
   and not withdrawn and not approved order by joined,member loop
   select t.uid into chosen from workspace_private.ops_staff t
   left join workspace_private.ops_cases c on c.task=pid and c.agent=t.uid
   where t.task=pid and t.position='follow' and t.uid<>person
   group by t.uid order by count(c.member),t.uid limit 1;
   if chosen is not null then
     update workspace_private.ops_cases set agent=chosen,assigned=now() where task=pid and member=person;
     insert into workspace_private.ops_log(task,actor,event,subject,detail)
       values(pid,who,'Allocated',person,jsonb_build_object('agent',chosen));
   end if;
 end loop;
end $alloc$;

create function workspace_private.ops_protect() returns trigger language plpgsql security definer set search_path='' as $protect$
begin
 if exists(select from workspace_private.ops_ceo c join neon_auth."user" u on c.uid=u.id where lower(u.email)=new.id)
 then raise insufficient_privilege; end if;
 return new;
end $protect$;
create trigger ops_protect before insert or update on workspace_private.records for each row when(new.kind='paused')
 execute function workspace_private.ops_protect();

create function workspace_private.ops_capture() returns trigger language plpgsql security definer set search_path='' as $capture$
declare pid text; person uuid; added boolean;
begin
 pid:=case when new.kind='started' then new.body#>>'{}' else new.body->>'task' end;
 if pid is null then return new; end if;
 select uid into person from workspace_private.ops_active where email=new.owner_email;
 if person is null then return new; end if;
 insert into workspace_private.ops_cases(task,member,activity) values(pid,person,now())
 on conflict(task,member) do nothing;
 added:=found;
 if not added then
   update workspace_private.ops_cases set activity=now() where task=pid and member=person;
 elsif exists(select from workspace_private.ops_team where task=pid and position='follow') then
   perform workspace_private.ops_allocate(pid,null);
 end if;
 return new;
end $capture$;
create trigger ops_capture after insert or update on workspace_private.records
 for each row when (new.kind in ('started','projectRegistration','reservation','taskUpdate','submission','eligibility'))
 execute function workspace_private.ops_capture();

insert into workspace_private.ops_cases(task,member,joined,activity)
 select t.id,u.uid,coalesce(min(d.dt),now()),max(d.dt)
 from workspace_private.records r join workspace_private.ops_active u on u.email=r.owner_email
 join workspace_private.records t on t.kind='task' and t.id=case when r.kind='started' then r.body#>>'{}' else r.body->>'task' end
 cross join lateral (select coalesce(r.body->>'date',r.body->>'lastActivityAt',r.body#>>'{signatures,0,at}')::timestamptz dt) d
 where r.kind in ('started','projectRegistration','reservation','taskUpdate','submission','eligibility')
 group by t.id,u.uid;

create function workspace_private.ops_owner(person uuid) returns boolean language sql stable set search_path='' as $owner$
 select exists(select from workspace_private.ops_ceo c join workspace_private.ops_active u using(uid)
 join studio_private.admins a on a.email=u.email and a.accepted where c.uid=person)
$owner$;

create function workspace_private.ops_run(me uuid, req jsonb) returns jsonb language plpgsql set search_path='' as $ops$
declare
 op text:=req->>'op'; pid text:=req->>'project'; super boolean; manager boolean; agent_role boolean;
 actor text; target uuid; assignee uuid; pos text; doc jsonb; msg text:=btrim(req->>'note');
 item workspace_private.ops_progress%rowtype; report workspace_private.ops_reports%rowtype;
 cfg workspace_private.ops_policy%rowtype; change_time text; result jsonb; private_email text; mid bigint;
begin
 select email into actor from workspace_private.ops_active where uid=me;
 if actor is null then raise insufficient_privilege; end if;
 super:=workspace_private.ops_owner(me);
 if op='index' then
   return jsonb_build_object('super',super,'me',me,'projects',coalesce((
    select jsonb_agg(jsonb_build_object('id',t.id,'title',t.body->>'title','status',t.body->>'status',
       'role',case when super then 'super' else s.position end) order by t.body->>'status'='published' desc,t.body->>'title')
    from workspace_private.records t left join workspace_private.ops_team s on s.task=t.id and s.uid=me
    where t.kind='task' and (super or s.uid is not null)),'[]'),
    'threads',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'title',t.body->>'title'))
       from workspace_private.records t where t.kind='task' and exists(select from workspace_private.discussion_messages m
       where m.room='task:'||t.id and m.recipient=actor) and exists(select from workspace_private.ops_progress c
       where c.member=me and c.task=t.id and not c.withdrawn)),'[]'));
 end if;
 if op in ('create','edit','assign','grant','revoke','balance','points','review','report','intent','post','moderate') then
   perform 1 from workspace_private.control for update;
 end if;
 if op='create' then
   if not super and not exists(select from workspace_private.ops_team where uid=me and position='project') then raise insufficient_privilege; end if;
   pid:=gen_random_uuid()::text;
   doc:=jsonb_build_object('id',pid,'status','draft','reward',(req->>'reward')::numeric,'currency',req->>'currency',
    'submissionLimit',1,'template','Custom','questions','[]'::jsonb,'requirements','[]'::jsonb,'rules','{}'::jsonb,
    'assignee','','track','none','requiresApproval',false,'projectId','','joined',0,'received',0);
   if not super then insert into workspace_private.ops_team values(pid,me,'project'); end if;
 else
   select body into doc from workspace_private.records where kind='task' and id=pid;
   if doc is null then raise insufficient_privilege; end if;
 end if;
 select position into pos from workspace_private.ops_team where uid=me and task=pid;
 manager:=super or coalesce(pos='project',false);
 agent_role:=coalesce(pos='follow',false);
 if op='intent' then
   if doc->>'status'<>'published' or coalesce(doc->>'assignee','') not in ('',actor)
      or not exists(select from workspace_private.records where kind='profile' and id=actor and body->>'role'='contributor') then raise insufficient_privilege; end if;
   insert into workspace_private.ops_cases(task,member,activity) values(pid,me,now()) on conflict do nothing;
   if found then perform workspace_private.ops_allocate(pid,me); end if;
   return '{"ok":true}';
 end if;
 if op in ('thread','post') and req->>'channel'='personal' then
   target:=me;
   if not exists(select from workspace_private.discussion_messages m where m.room='task:'||pid and m.recipient=actor)
      or not exists(select from workspace_private.ops_progress c where c.task=pid and c.member=me and not c.withdrawn)
      then raise insufficient_privilege; end if;
   private_email:=actor;
 elsif not manager and not agent_role then raise insufficient_privilege;
 elsif op in ('assign','report','thread','post') then
   target:=(req->>'member')::uuid;
   if target is not null then
     select * into item from workspace_private.ops_progress where task=pid and member=target;
     if not found or (not manager and item.agent is distinct from me) then raise insufficient_privilege; end if;
     private_email:=item.email;
   elsif not manager or op in ('assign','report') then raise insufficient_privilege; end if;
 end if;
 if op='read' then
   if exists(select from workspace_private.ops_cases c where c.task=pid and c.agent is not null
     and not exists(select from workspace_private.ops_staff t where t.task=pid and t.uid=c.agent and t.position='follow')) then
      perform workspace_private.ops_allocate(pid,me);
   end if;
   select * into cfg from workspace_private.ops_policy where task=pid;
   return jsonb_build_object('project',pid,
     'settings',case when manager then jsonb_build_object('title',doc->>'title','description',doc->>'description',
       'instructions',case when doc ? 'external' then doc->>'projectDetails' else doc->>'instructions' end,
       'skill',doc->>'skill','url',doc->>'url','deadline',doc->>'submissionsClose','external',doc ? 'external',
       'updated',doc->>'updated','status',doc->>'status','points',coalesce(cfg.points,1),'ugx',cfg.ugx) end,
     'people',coalesce((select jsonb_agg(jsonb_build_object('id',p.member,'email',p.email,'name',p.name,
       'stage',p.stage,'help',p.help,'note',p.update_note,'activity',p.activity,'agent',p.agent,
       'approved',p.approved,'withdrawn',p.withdrawn,'assigned',p.assigned,'approvedAt',p.approved_at,
       'lastSent',(select max(created_at) from workspace_private.discussion_messages m where m.room='task:'||pid
          and m.recipient=p.email and m.admin_author),
       'lastReply',(select max(created_at) from workspace_private.discussion_messages m where m.room='task:'||pid
          and m.recipient=p.email and not m.admin_author)))
       from workspace_private.ops_progress p where p.task=pid and (manager or p.agent=me)),'[]'),
     'team',coalesce((select jsonb_agg(jsonb_build_object('id',t.uid,'name',u.name,'email',lower(u.email),
       'role',t.position,'active',a.uid is not null)) from workspace_private.ops_team t
       join neon_auth."user" u on u.id=t.uid left join workspace_private.ops_active a on a.uid=t.uid
       where t.task=pid and (manager or t.uid=me)),'[]'),
     'reports',coalesce((select jsonb_agg(to_jsonb(h) order by h.id desc) from workspace_private.ops_reports h
       join workspace_private.ops_cases c using(task,member)
       where h.task=pid and (manager or (c.agent=me and h.agent=me))),'[]'),
     'totals',coalesce((select jsonb_agg(to_jsonb(g)) from (
       select h.agent,sum(h.points) points,sum(h.ugx) ugx,count(*) credits
       from workspace_private.ops_reports h where h.task=pid and h.decision='Confirmed' and (manager or h.agent=me)
       group by h.agent) g),'[]'),
     'log',case when manager then (select jsonb_agg(to_jsonb(l)) from (
       select event,stamp,ops_log.actor,subject,detail from workspace_private.ops_log where task=pid order by id desc limit 60) l) end);
 end if;
 if op in ('thread','post') then
   if op='post' then
     if item.withdrawn or coalesce(length(msg),0) not between 1 and 2000 then raise exception 'Message unavailable'; end if;
     insert into workspace_private.discussion_messages(room,author,display_name,admin_author,recipient,message)
     values('task:'||pid,actor,case when target=me then 'Contributor' else 'Vetella operations' end,
        target is distinct from me,private_email,msg) returning id into mid;
   end if;
   return jsonb_build_object('posted',mid::text,'messages',coalesce((select jsonb_agg(to_jsonb(m) order by m.created_at) from (
      select id::text,created_at,display_name,message,author=actor mine,admin_author
      from workspace_private.discussion_messages where room='task:'||pid and recipient is not distinct from private_email
      order by discussion_messages.id desc limit 100) m),'[]'));
 end if;
 if op='report' then
   if not agent_role or target=me or item.withdrawn or item.approved or coalesce(length(msg),0) not between 3 and 1200
     or coalesce(req->>'outcome','') not in ('Contacted','No response','Needs help','Resolved','Escalated') then raise exception 'Invalid follow-up'; end if;
   insert into workspace_private.ops_reports(task,member,agent,outcome,note,follow_at)
    values(pid,target,me,req->>'outcome',msg,nullif(req->>'next','')::timestamptz);
   return '{"ok":true}';
 end if;
 if not manager then raise insufficient_privilege; end if;
 change_time:=to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
 if op in ('create','edit') then
   if op='edit' and (coalesce(doc->>'submissionsOpen','')>coalesce(nullif(req->>'deadline',''),'9999-12-31') or doc->>'updated' is distinct from req->>'updated' or doc->>'status'='ended' or doc ? 'pilotOf'
      or coalesce(doc->>'stage','Confirmed')<>'Confirmed') then raise exception 'Refresh project'; end if;
   doc:=doc||jsonb_build_object('title',req->>'title','description',req->>'description','updated',change_time);
   if doc ? 'external' then doc:=doc||jsonb_build_object('projectDetails',req->>'instructions');
   else
     doc:=doc||jsonb_build_object('skill',req->>'skill','instructions',req->>'instructions','url',req->>'url',
      'due',req->>'deadline','submissionsClose',req->>'deadline','status',case when op='edit' and req->>'status'='published' then 'published' else 'draft' end);
   end if;
   insert into workspace_private.records(kind,id,owner_email,body) values('task',pid,'',doc)
     on conflict(kind,id) do update set body=excluded.body;
   update workspace_private.control set revision=revision+1;
 elsif op in ('grant','revoke') then
   if not super then raise insufficient_privilege; end if;
   if op='grant' then
     select u.uid into target from workspace_private.ops_active u join workspace_private.records r
       on r.kind='profile' and r.id=u.email and r.body->>'role' in ('contributor','client')
       where u.email=lower(btrim(req->>'email')) and not exists(select from studio_private.admins a where a.email=u.email);
     if target is null or target=me then raise exception 'Select an active member'; end if;
     insert into workspace_private.ops_team values(pid,target,req->>'role') on conflict(task,uid) do update set position=excluded.position;
   else
     target:=(req->>'member')::uuid;
     delete from workspace_private.ops_team where task=pid and uid=target;
     if not found then raise exception 'Refresh team'; end if;
   end if;
   perform workspace_private.ops_allocate(pid,me,op='grant' and req->>'role'='follow');
 elsif op='balance' then perform workspace_private.ops_allocate(pid,me,true);
 elsif op='assign' then
   assignee:=(req->>'agent')::uuid;
   if item.approved or item.withdrawn or target=assignee or not exists(select from workspace_private.ops_staff where task=pid and uid=assignee and position='follow')
      then raise exception 'Choose an active follow-up admin'; end if;
   update workspace_private.ops_cases set agent=assignee,assigned=now() where member=target and task=pid;
 elsif op='points' then
   if not super then raise insufficient_privilege; end if;
   insert into workspace_private.ops_policy values(pid,(req->>'points')::int,nullif(req->>'ugx','')::int)
    on conflict(task) do update set points=excluded.points,ugx=excluded.ugx;
 elsif op='review' then
   select * into report from workspace_private.ops_reports where task=pid and id=(req->>'report')::bigint and decision is null;
   if not found or report.agent=me or report.member=me or coalesce(req->>'decision','') not in ('Confirmed','Declined') then raise exception 'Review unavailable'; end if;
   target:=report.member;
   select * into cfg from workspace_private.ops_policy where task=pid;
   if req->>'decision'='Confirmed' and not exists(select from workspace_private.ops_progress p
     where p.task=pid and p.member=target and p.approved and not p.withdrawn and p.agent=report.agent
     and report.stamp<=p.approved_at and report.stamp>=p.assigned) then raise exception 'No verified success'; end if;
   update workspace_private.ops_reports set decision=req->>'decision',reviewer=me,reviewed=now(),
    points=case when req->>'decision'='Confirmed' then coalesce(cfg.points,1) end,
    ugx=case when req->>'decision'='Confirmed' then coalesce(cfg.points,1)::bigint*cfg.ugx end where id=report.id;
 elsif op='moderate' then
   update workspace_private.discussion_messages set message='[Removed by project admin]'
    where room='task:'||pid and recipient is null and id=(req->>'message')::bigint and not admin_author
    and not exists(select from workspace_private.chat_files f where f.message_id=discussion_messages.id);
   if not found then raise exception 'Message unavailable'; end if;
 else raise insufficient_privilege; end if;
 insert into workspace_private.ops_log(task,actor,event,subject,detail)
 values(pid,me,op,target,jsonb_strip_nulls(jsonb_build_object('role',req->>'role','agent',assignee,'report',report.id,
 'decision',req->>'decision','message',req->>'message','points',req->>'points','ugx',req->>'ugx')));
 return jsonb_build_object('project',pid);
end $ops$;

create function public.workspace_operations(service_key text,payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $rpc$
begin
 perform workspace_private.authorize(service_key);
 return workspace_private.ops_run(auth.user_id()::uuid,payload);
end $rpc$;
revoke all on function public.workspace_operations(text,jsonb) from public,anonymous;
grant execute on function public.workspace_operations(text,jsonb) to authenticated;

-- Add navigation flags to the verified identity without widening the rows in workspace_load.
do $patch$
declare src text; old text; routine regprocedure;
begin
 routine:='public.workspace_load(text)'::regprocedure;
 old:=pg_get_functiondef(routine);
 src:=replace(old,$a$'admin',admin)$a$,$b$'admin',admin,
 'owner',workspace_private.ops_owner(u.id),
 'operations',exists(select from workspace_private.ops_team t where t.uid=u.id),
 'projectInbox',exists(select from workspace_private.discussion_messages m where m.recipient=v_email and m.room like 'task:%' and m.admin_author))$b$);
 if src=old then raise exception 'Check workspace_load before applying'; end if;
 execute src;
 foreach routine in array array['public.studio_invite(text)'::regprocedure,'public.workspace_promotions(text,text,text)'::regprocedure] loop
   old:=pg_get_functiondef(routine);
   src:=replace(old,E'\nbegin\n',E'\nbegin\n'||$guard$
     if not workspace_private.ops_owner(auth.user_id()::uuid) then raise insufficient_privilege; end if;
     if exists(select from workspace_private.ops_team t join neon_auth."user" u on u.id=t.uid
       where lower(u.email)=lower(btrim($guard$||case when old like '%studio_invite(%' then 'address' else 'target_email' end||$guard$))) then
       raise exception 'Remove scoped access before granting full access';
     end if;
   $guard$);
   if src=old then raise exception 'Check promotion routine before applying'; end if;
   execute src;
 end loop;
end $patch$;
