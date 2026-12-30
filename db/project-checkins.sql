-- Progress check-ins and follow-up admin alerts. Apply once as database owner, after
-- project-operations-touches.sql and project-operations-last-active.sql. Safe to run again.
--
-- Check-ins: twice a day (from 09:00 and 15:00 EAT) contributors on an active project are asked how far they
-- are, whether they need help, and may attach up to 3 screenshots or PDFs. The afternoon round goes only to
-- people who have not checked in that day, and not to those who chose once a day.
-- Alerts: the assigned follow-up admin is told about help requests, private replies, blockers, revisions,
-- new or moved contributors, due follow-ups and successes, by push first. Urgent alerts are emailed if no push
-- reached a device, or if the admin has not opened project operations within the wait. A morning summary email
-- covers what is still open. Project leads are alerted when a help request is unanswered for 4 hours.

create table if not exists workspace_private.ops_checkins(
 id bigint generated always as identity primary key, task text not null, member uuid not null,
 progress text not null, help boolean not null default false, topic text, note text, created timestamptz not null default now(),
 check(progress in ('Not started','Registering','Working on it','Almost done','Finished','Submitted')),
 check(not help or topic in ('Signing documents','Using the app','Uploading or submitting','Payment','Something else')),
 check(length(coalesce(note,''))<=1500)
);
create index if not exists ops_checkins_case on workspace_private.ops_checkins(task,member,created desc);
create table if not exists workspace_private.ops_checkin_files(
 id bigint generated always as identity primary key, checkin bigint not null references workspace_private.ops_checkins(id) on delete cascade,
 filename text not null, mime text not null, bytes bytea not null, check(length(bytes)<=1572864)
);
create index if not exists ops_checkin_files_checkin on workspace_private.ops_checkin_files(checkin);
create table if not exists workspace_private.ops_checkin_prefs(member uuid primary key, frequency text not null check(frequency in ('twice','daily')), updated timestamptz not null default now());
create table if not exists workspace_private.ops_checkin_rounds(task text not null, member uuid not null, day date not null, round smallint not null,
 channel text, sent timestamptz not null default now(), primary key(task,member,day,round));
create table if not exists workspace_private.ops_case_state(task text not null, member uuid not null, agent uuid, stage text, updated timestamptz not null default now(), primary key(task,member));
create table if not exists workspace_private.ops_alerts(
 id bigint generated always as identity primary key, key text not null unique, task text not null, recipient uuid not null, member uuid,
 kind text not null, title text not null, detail text not null, link text not null, created timestamptz not null default now(),
 pushed timestamptz, delivered boolean, email_after timestamptz, emailed timestamptz
);
create index if not exists ops_alerts_recipient on workspace_private.ops_alerts(recipient,created desc);
create index if not exists ops_alerts_pending on workspace_private.ops_alerts(created) where pushed is null or (emailed is null and email_after is not null);
create table if not exists workspace_private.ops_seen(task text not null, uid uuid not null, at timestamptz not null, primary key(task,uid));
create table if not exists workspace_private.ops_digests(uid uuid not null, day date not null, sent timestamptz not null default now(), primary key(uid,day));
-- Nothing before this moment produces alerts or check-in rounds; the first round is the next day.
create table if not exists workspace_private.ops_alert_control(id int primary key check(id=1), started timestamptz not null);
insert into workspace_private.ops_alert_control values(1,now()) on conflict do nothing;
revoke all on workspace_private.ops_checkins,workspace_private.ops_checkin_files,workspace_private.ops_checkin_prefs,workspace_private.ops_checkin_rounds,
 workspace_private.ops_case_state,workspace_private.ops_alerts,workspace_private.ops_seen,workspace_private.ops_digests,workspace_private.ops_alert_control from public;

-- When a contributor last used the platform (workspace opens, page visits, installed app, sign-in sessions).
create or replace function workspace_private.last_active(person uuid, mail text) returns timestamptz language sql stable set search_path='' as $$
 select greatest(
  (select max(a.latest) from workspace_private.activity a where a.actor=mail),
  (select max(v.visited_at) from workspace_private.navigation_visits v where v.actor=mail),
  (select u.opened_at from workspace_private.pwa_usage u where u.actor=mail),
  (select max(s."updatedAt") from neon_auth.session s where s."userId"=person))
$$;

-- Projects a contributor can check in on: published, joined, not finished or withdrawn.
create or replace function workspace_private.checkin_cases(mail text) returns table(task text,member uuid,title text,stage text,agent uuid)
language sql stable set search_path='' as $$
 select p.task,p.member,t.body->>'title',p.stage,p.agent from workspace_private.ops_progress p
 join workspace_private.records t on t.kind='task' and t.id=p.task and t.body->>'status'='published'
 where p.email=lower(mail) and not p.withdrawn and not coalesce(p.approved,false)
   and p.stage not in ('Submitted','Approved','Paid','Withdrawn','Screening · Declined')
$$;

-- The check-in page. link_email is set only by the server after it verifies a signed email link;
-- otherwise the signed-in member answers for themselves.
create or replace function public.workspace_checkin(service_key text, link_email text, request jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare mail text; c record; cid bigint; f jsonb; n int:=0; total int:=0; pid text:=request->>'project';
begin
 perform workspace_private.authorize(service_key);
 mail:=lower(coalesce(nullif(link_email,''),workspace_private.identity()));
 if mail is null or not exists(select from workspace_private.ops_active where email=mail) then raise insufficient_privilege; end if;
 if request->>'op'='context' then
   return jsonb_build_object('name',(select coalesce(nullif(btrim(p.body->>'name'),''),a.name) from workspace_private.ops_active a
       left join workspace_private.records p on p.kind='profile' and p.id=a.email where a.email=mail),
     'frequency',coalesce((select frequency from workspace_private.ops_checkin_prefs f join workspace_private.ops_active a on a.uid=f.member where a.email=mail),'twice'),
     'projects',coalesce((select jsonb_agg(jsonb_build_object('id',k.task,'title',k.title,'stage',k.stage,
       'last',(select jsonb_build_object('progress',x.progress,'help',x.help,'topic',x.topic,'note',x.note,'created',x.created)
         from workspace_private.ops_checkins x where x.task=k.task and x.member=k.member order by x.id desc limit 1)) order by k.title)
       from workspace_private.checkin_cases(mail) k),'[]'::jsonb));
 end if;
 if request->>'op'<>'save' then raise exception 'Check the check-in'; end if;
 select * into c from workspace_private.checkin_cases(mail) k where k.task=pid;
 if not found then raise exception 'This project no longer needs check-ins'; end if;
 if (select count(*) from workspace_private.ops_checkins where member=c.member and created>now()-interval '1 hour')>=6 then
   raise exception 'Too many check-ins. Try again later'; end if;
 insert into workspace_private.ops_checkins(task,member,progress,help,topic,note)
 values(pid,c.member,request->>'progress',coalesce((request->>'help')::boolean,false),
   case when (request->>'help')::boolean then request->>'topic' end,nullif(btrim(request->>'note'),'')) returning id into cid;
 for f in select * from jsonb_array_elements(coalesce(request->'files','[]'::jsonb)) loop
   n:=n+1;
   if n>3 or f->>'mime' not in ('image/jpeg','image/png','image/webp','application/pdf') then raise exception 'Attach up to 3 photos or PDFs'; end if;
   total:=total+length(decode(f->>'data','base64'));
   if total>3145728 then raise exception 'Attachments are too large'; end if;
   insert into workspace_private.ops_checkin_files(checkin,filename,mime,bytes) values(cid,left(f->>'name',120),f->>'mime',decode(f->>'data','base64'));
 end loop;
 if request->>'frequency' in ('twice','daily') then
   insert into workspace_private.ops_checkin_prefs values(c.member,request->>'frequency',now())
   on conflict(member) do update set frequency=excluded.frequency,updated=now();
 end if;
 return jsonb_build_object('ok',true,'id',cid::text,'help',coalesce((request->>'help')::boolean,false),'assigned',c.agent is not null);
end $$;

-- Contributors due for a check-in reminder now. Records the round before returning it, so it goes once.
create or replace function public.workspace_checkin_claim(service_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare local timestamp:=now() at time zone 'Africa/Kampala'; rnd smallint; today date:=(now() at time zone 'Africa/Kampala')::date; claimed jsonb;
begin
 perform workspace_private.authorize(service_key);
 rnd:=case when local::time>='09:00' and local::time<'14:00' then 1 when local::time>='15:00' and local::time<'20:00' then 2 end;
 if rnd is null or today<=(select (started at time zone 'Africa/Kampala')::date from workspace_private.ops_alert_control) then return '[]'::jsonb; end if;
 perform pg_advisory_xact_lock(hashtext('vetella-checkin-claim'));
 with due as (
   select k.task,k.member,t.body->>'title' title,k.email,coalesce(nullif(btrim(p.body->>'name'),''),k.name,k.email) name
   from workspace_private.ops_progress k
   join workspace_private.records t on t.kind='task' and t.id=k.task and t.body->>'status'='published'
   left join workspace_private.records p on p.kind='profile' and p.id=k.email
   left join workspace_private.ops_checkin_prefs f on f.member=k.member
   where not k.withdrawn and not coalesce(k.approved,false) and k.stage not in ('Submitted','Approved','Paid','Withdrawn','Screening · Declined')
     and not exists(select from workspace_private.ops_checkin_rounds r where r.task=k.task and r.member=k.member and r.day=today and r.round=rnd)
     and (rnd=1 or coalesce(f.frequency,'twice')='twice')
     and not exists(select from workspace_private.ops_checkins x where x.task=k.task and x.member=k.member
       and (case when rnd=1 then x.created>now()-interval '6 hours' else (x.created at time zone 'Africa/Kampala')::date=today end))
   order by k.task,k.email limit 90
 ), saved as (
   insert into workspace_private.ops_checkin_rounds(task,member,day,round) select task,member,today,rnd from due
   on conflict do nothing returning task,member
 )
 select coalesce(jsonb_agg(jsonb_build_object('task',d.task,'member',d.member,'title',d.title,'email',d.email,'name',d.name,'round',rnd,
   'devices',coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'endpoint',v.endpoint,'keys',v.keys)) from workspace_private.push_devices v
     where v.owner_email=d.email and not exists(select from studio_private.admins s where s.email=d.email and s.accepted)),'[]'::jsonb))),'[]'::jsonb)
 into claimed from due d join saved s using(task,member);
 return claimed;
end $$;

create or replace function public.workspace_checkin_report(service_key text, results jsonb)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform workspace_private.authorize(service_key);
 update workspace_private.ops_checkin_rounds r set channel=x.channel
 from jsonb_to_recordset(results) x(task text,member uuid,round smallint,channel text)
 where r.task=x.task and r.member=x.member and r.round=x.round and r.day=(now() at time zone 'Africa/Kampala')::date;
end $$;

-- Adds one alert; the key makes it happen once. Only an active member of the project team receives it.
create or replace function workspace_private.ops_alert(akey text, pid text, who uuid, person uuid, akind text, atitle text, adetail text, wait interval)
returns void language plpgsql set search_path='' as $$
begin
 if who is null or not exists(select from workspace_private.ops_active where uid=who) then return; end if;
 insert into workspace_private.ops_alerts(key,task,recipient,member,kind,title,detail,link,email_after)
 values(akey,pid,who,person,akind,left(atitle,100),left(adetail,240),
   '/workspace/operations?project='||pid||coalesce('&person='||person::text,''),now()+wait)
 on conflict(key) do nothing;
end $$;

-- Finds new events, then returns alerts to push now and alerts due by email. Both are marked as taken.
create or replace function public.workspace_ops_alerts(service_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r record; started timestamptz; label text; local_time time:=(now() at time zone 'Africa/Kampala')::time; push jsonb; mail jsonb;
begin
 perform workspace_private.authorize(service_key);
 perform pg_advisory_xact_lock(hashtext('vetella-ops-alerts'));
 select c.started into started from workspace_private.ops_alert_control c;
 -- Assignment and stage changes since the last run. A contributor seen for the first time is only recorded.
 for r in select p.task,p.member,p.agent,p.stage,coalesce(p.name,p.email) who,s.agent old_agent,s.stage old_stage,s.task is null fresh
   from workspace_private.ops_progress p left join workspace_private.ops_case_state s using(task,member) loop
   if r.fresh then insert into workspace_private.ops_case_state values(r.task,r.member,r.agent,r.stage,now()); continue; end if;
   if r.agent is not distinct from r.old_agent and r.stage is not distinct from r.old_stage then continue; end if;
   if r.agent is distinct from r.old_agent then
     perform workspace_private.ops_alert('assigned:'||r.task||':'||r.member||':'||extract(epoch from clock_timestamp())::bigint,r.task,r.agent,r.member,
       'assigned','New contributor in your queue',r.who||' was assigned to you for follow-up.',null);
     perform workspace_private.ops_alert('moved:'||r.task||':'||r.member||':'||extract(epoch from clock_timestamp())::bigint,r.task,r.old_agent,r.member,
       'moved','Contributor moved',r.who||' was moved to another follow-up admin.',null);
   end if;
   if r.stage is distinct from r.old_stage then
     if r.stage in ('Blocked','Revision requested') then
       perform workspace_private.ops_alert('stage:'||r.task||':'||r.member||':'||r.stage||':'||extract(epoch from clock_timestamp())::bigint,r.task,r.agent,r.member,'blocker',
         r.who||case when r.stage='Blocked' then ' is blocked' else ' must revise their work' end,
         case when r.stage='Blocked' then 'They reported a blocker. Call or WhatsApp them.' else 'Their submission needs changes. Help them fix it.' end,interval '1 hour');
     elsif r.stage in ('Submitted','Approved','Paid') then
       perform workspace_private.ops_alert('stage:'||r.task||':'||r.member||':'||r.stage||':'||extract(epoch from clock_timestamp())::bigint,r.task,r.agent,r.member,'success',
         r.who||case r.stage when 'Submitted' then ' submitted their work' when 'Approved' then ' was approved' else ' was paid' end,
         'Log a follow-up report if you have not yet.',null);
     end if;
   end if;
   update workspace_private.ops_case_state set agent=r.agent,stage=r.stage,updated=now() where task=r.task and member=r.member;
 end loop;
 -- Help requests from check-ins go to the assigned admin, or to the project leads when nobody is assigned.
 for r in select x.id,x.task,x.member,x.topic,x.note,c.agent,coalesce(a.name,a.email) who from workspace_private.ops_checkins x
   join workspace_private.ops_cases c using(task,member) join workspace_private.ops_active a on a.uid=x.member
   where x.help and x.created>greatest(started,now()-interval '2 days') loop
   label:=r.who||' needs help · '||r.topic;
   if r.agent is not null then
     perform workspace_private.ops_alert('help:'||r.id,r.task,r.agent,r.member,'help',label,coalesce(r.note,'They asked for help in their check-in.'),interval '30 minutes');
   else
     perform workspace_private.ops_alert('lead:help:'||r.id||':'||l.uid,r.task,l.uid,r.member,'lead-help',label,'Nobody is assigned to follow them up.',interval '30 minutes')
     from (select uid from workspace_private.ops_team where task=r.task and position='project' union select uid from workspace_private.ops_ceo) l;
   end if;
 end loop;
 -- Private replies from contributors.
 for r in select m.id,c.task,c.member,c.agent,m.message,coalesce(a.name,a.email) who from workspace_private.discussion_messages m
   join workspace_private.ops_active a on a.email=m.recipient join workspace_private.ops_cases c on c.member=a.uid and m.room='task:'||c.task
   where not m.admin_author and m.recipient is not null and m.created_at>greatest(started,now()-interval '2 days') and c.agent is not null loop
   perform workspace_private.ops_alert('reply:'||r.id,r.task,r.agent,r.member,'reply',r.who||' replied',left(r.message,200),interval '1 hour');
 end loop;
 -- Follow-ups the admin scheduled in a report.
 for r in select h.id,h.task,h.member,h.agent,coalesce(a.name,a.email) who from workspace_private.ops_reports h
   join workspace_private.ops_cases c using(task,member) join workspace_private.ops_active a on a.uid=h.member
   where h.follow_at<=now() and h.follow_at>greatest(started,now()-interval '2 days') and c.agent=h.agent
     and not exists(select from workspace_private.ops_reports n where n.task=h.task and n.member=h.member and n.id>h.id) loop
   perform workspace_private.ops_alert('due:'||r.id,r.task,r.agent,r.member,'due','Follow up with '||r.who,'The follow-up you scheduled is due now.',interval '1 hour');
 end loop;
 -- Help still unanswered after 4 hours: tell the project leads.
 for r in select al.id,al.task,al.member,al.title from workspace_private.ops_alerts al
   where al.kind='help' and al.created<now()-interval '4 hours' and al.created>now()-interval '3 days'
     and not exists(select from workspace_private.ops_touches t where t.task=al.task and t.member=al.member and t.stamp>al.created)
     and not exists(select from workspace_private.ops_reports h where h.task=al.task and h.member=al.member and h.stamp>al.created)
     and not exists(select from workspace_private.discussion_messages m join workspace_private.ops_active a on a.email=m.recipient
       where a.uid=al.member and m.room='task:'||al.task and m.admin_author and m.created_at>al.created) loop
   perform workspace_private.ops_alert('lead:'||r.id||':'||l.uid,r.task,l.uid,r.member,'lead-help','Unanswered for 4 hours · '||r.title,
     'The follow-up admin has not contacted them yet.',interval '30 minutes')
   from (select uid from workspace_private.ops_team where task=r.task and position='project' union select uid from workspace_private.ops_ceo) l;
 end loop;
 -- An alert is settled once the admin opens project operations, contacts or reports on the contributor after it.
 update workspace_private.ops_alerts al set email_after=null where al.emailed is null and al.email_after is not null and (
   exists(select from workspace_private.ops_seen s where s.task=al.task and s.uid=al.recipient and s.at>al.created)
   or exists(select from workspace_private.ops_touches t where t.task=al.task and t.member=al.member and t.agent=al.recipient and t.stamp>al.created)
   or exists(select from workspace_private.ops_reports h where h.task=al.task and h.member=al.member and h.stamp>al.created));
 -- Push everything new to the recipient's devices.
 with taken as (
   update workspace_private.ops_alerts set pushed=now() where pushed is null and created>now()-interval '1 day' returning *
 )
 select coalesce(jsonb_agg(jsonb_build_object('alert',t.id::text,'id','ops:'||t.id,'deviceId',d.id,'subscription',jsonb_build_object('endpoint',d.endpoint,'keys',d.keys),
     'title',t.title,'detail',t.detail,'link',t.link,'tab','tasks')),'[]'::jsonb)
 into push from taken t join workspace_private.ops_active a on a.uid=t.recipient join workspace_private.push_devices d on d.owner_email=a.email;
 -- Alerts without any device count as undelivered at once.
 update workspace_private.ops_alerts set delivered=false,email_after=case when email_after is not null then now() end
 where pushed>now()-interval '1 minute' and delivered is null
   and not exists(select from workspace_private.push_devices v join workspace_private.ops_active a on a.email=v.owner_email where a.uid=recipient);
 -- Emails go out between 07:00 and 21:00 EAT, one per admin, covering every alert that is due.
 if local_time>='07:00' and local_time<'21:00' then
   with due as (
     update workspace_private.ops_alerts set emailed=now()
     where emailed is null and email_after is not null and email_after<=now() and created>now()-interval '2 days' returning *
   )
   select coalesce(jsonb_agg(jsonb_build_object('email',a.email,'name',a.name,'alerts',x.items)),'[]'::jsonb) into mail
   from (select recipient,jsonb_agg(jsonb_build_object('id',id::text,'title',title,'detail',detail,'link',link,'created',created) order by created) items
     from due group by recipient) x join workspace_private.ops_active a on a.uid=x.recipient;
 end if;
 return jsonb_build_object('push',push,'email',coalesce(mail,'[]'::jsonb));
end $$;

-- Records whether each pushed alert reached a device; urgent ones that reached none are emailed next.
create or replace function public.workspace_ops_alerts_report(service_key text, reached text[], missed text[], unsent text[])
returns void language plpgsql security definer set search_path='' as $$
begin
 perform workspace_private.authorize(service_key);
 update workspace_private.ops_alerts set delivered=true where id::text=any(reached);
 update workspace_private.ops_alerts set delivered=false,email_after=case when email_after is not null then now() end
 where id::text=any(missed) and not (id::text=any(reached));
 update workspace_private.ops_alerts set emailed=null where id::text=any(unsent);
end $$;

-- Morning summary for each follow-up admin, between 08:00 and 12:00 EAT, once a day, only when something is open.
create or replace function public.workspace_ops_digest_claim(service_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare local timestamp:=now() at time zone 'Africa/Kampala'; today date:=(now() at time zone 'Africa/Kampala')::date; result jsonb;
begin
 perform workspace_private.authorize(service_key);
 if local::time<'08:00' or local::time>='12:00' then return '[]'::jsonb; end if;
 perform pg_advisory_xact_lock(hashtext('vetella-ops-digest'));
 with admins as (
   select distinct t.uid,a.email,a.name from workspace_private.ops_team t join workspace_private.ops_active a using(uid)
   where t.position='follow' and not exists(select from workspace_private.ops_digests d where d.uid=t.uid and d.day=today)
 ), mine as (
   select ad.uid,p.task,p.member,coalesce(p.name,p.email) who,p.email from admins ad
   join workspace_private.ops_progress p on p.agent=ad.uid and not p.withdrawn and not coalesce(p.approved,false)
 ), items as (
   select m.uid,'help' kind,m.who,m.task,m.member from mine m where exists(select from workspace_private.ops_alerts al where al.kind='help' and al.member=m.member
       and al.task=m.task and al.created>now()-interval '2 days' and not exists(select from workspace_private.ops_reports h where h.task=m.task and h.member=m.member and h.stamp>al.created))
   union all select m.uid,'due',m.who,m.task,m.member from mine m join lateral (select h.follow_at from workspace_private.ops_reports h
       where h.task=m.task and h.member=m.member order by h.id desc limit 1) h on h.follow_at<=now()+interval '12 hours'
   union all select m.uid,'feedback',m.who,m.task,m.member from mine m where exists(select from workspace_private.ops_touches t where t.task=m.task and t.member=m.member
       and t.agent=m.uid and t.stamp<now()-interval '24 hours' and not exists(select from workspace_private.ops_reports h where h.task=m.task and h.member=m.member
       and h.agent=m.uid and h.stamp>t.stamp))
   union all select m.uid,'quiet',m.who,m.task,m.member from mine m where coalesce(workspace_private.last_active(m.member,m.email),'-infinity')<now()-interval '3 days'
       and not exists(select from workspace_private.ops_touches t where t.task=m.task and t.member=m.member and t.stamp>now()-interval '3 days')
   union all select al.recipient,al.kind,coalesce(a.name,a.email),al.task,al.member from workspace_private.ops_alerts al join admins ad on ad.uid=al.recipient
       join workspace_private.ops_active a on a.uid=al.member where al.kind in ('assigned','success','moved') and al.created>now()-interval '1 day'
 ), marked as (
   insert into workspace_private.ops_digests(uid,day) select uid,today from admins on conflict do nothing returning uid
 )
 select coalesce(jsonb_agg(jsonb_build_object('email',ad.email,'name',ad.name,'items',
   (select jsonb_agg(jsonb_build_object('kind',i.kind,'who',i.who,'link','/workspace/operations?project='||i.task||'&person='||i.member)) from items i where i.uid=ad.uid))),'[]'::jsonb)
 into result from admins ad join marked using(uid) where exists(select from items i where i.uid=ad.uid);
 return result;
end $$;

revoke all on function public.workspace_checkin(text,text,jsonb),public.workspace_checkin_claim(text),public.workspace_checkin_report(text,jsonb),
 public.workspace_ops_alerts(text),public.workspace_ops_alerts_report(text,text[],text[],text[]),public.workspace_ops_digest_claim(text) from public;
grant execute on function public.workspace_checkin(text,text,jsonb),public.workspace_checkin_claim(text),public.workspace_checkin_report(text,jsonb),
 public.workspace_ops_alerts(text),public.workspace_ops_alerts_report(text,text[],text[],text[]),public.workspace_ops_digest_claim(text) to anonymous,authenticated;
revoke all on function workspace_private.ops_alert(text,text,uuid,uuid,text,text,text,interval),workspace_private.last_active(uuid,text),
 workspace_private.checkin_cases(text) from public;

-- Project operations: record when each team member opens a project (it settles their alerts), list check-ins,
-- and open a check-in file. Same visibility as people: leads see all, a follow-up admin sees their contributors.
do $patch$
declare routine regprocedure:='public.workspace_operations(text,jsonb)'::regprocedure; old text; src text;
begin
 old:=pg_get_functiondef(routine);
 if position('ops_checkins' in old)>0 then return; end if;
 src:=replace(old,$a$ if payload->>'op'='touch' then return workspace_private.ops_touch(me,payload); end if;
$a$,$b$ if payload->>'op'='touch' then return workspace_private.ops_touch(me,payload); end if;
 if payload->>'op'='checkin-file' then
   return (select jsonb_build_object('name',f.filename,'mime',f.mime,'data',encode(f.bytes,'base64'))
     from workspace_private.ops_checkin_files f join workspace_private.ops_checkins x on x.id=f.checkin
     join workspace_private.ops_cases c on c.task=x.task and c.member=x.member
     where f.id=(payload->>'file')::bigint and x.task=payload->>'project' and exists(select from workspace_private.ops_active where uid=me)
       and (workspace_private.ops_owner(me) or exists(select from workspace_private.ops_team s where s.task=x.task and s.uid=me and s.position='project')
         or (c.agent=me and exists(select from workspace_private.ops_team s where s.task=x.task and s.uid=me and s.position='follow'))));
 end if;
$b$);
 if src=old then raise exception 'Check workspace_operations before applying'; end if;
 old:=src;
 src:=replace(src,$a$   -- Contacts in the last 90 days$a$,$b$   insert into workspace_private.ops_seen values(payload->>'project',me,now()) on conflict(task,uid) do update set at=excluded.at;
   result:=result||jsonb_build_object('checkins',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'member',x.member,'progress',x.progress,
       'help',x.help,'topic',x.topic,'note',x.note,'created',x.created,
       'files',coalesce((select jsonb_agg(jsonb_build_object('id',f.id::text,'name',f.filename,'mime',f.mime,'size',length(f.bytes)) order by f.id)
         from workspace_private.ops_checkin_files f where f.checkin=x.id),'[]'::jsonb)) order by x.id desc)
     from (select x.* from workspace_private.ops_checkins x join workspace_private.ops_cases c using(task,member)
       where x.task=payload->>'project' and x.created>now()-interval '30 days'
       and (workspace_private.ops_owner(me) or exists(select from workspace_private.ops_team s where s.task=x.task and s.uid=me and s.position='project') or c.agent=me)
       order by x.id desc limit 400) x),'[]'::jsonb));
   -- Contacts in the last 90 days$b$);
 if src=old then raise exception 'Check workspace_operations before applying'; end if;
 execute src;
end $patch$;

-- Account deletion removes the person's check-ins, files and alerts about them.
do $patch$
declare routine regprocedure:='public.workspace_delete_account(text,text,text)'::regprocedure; old text; src text;
begin
 old:=pg_get_functiondef(routine);
 if position('ops_checkins' in old)>0 then return; end if;
 src:=replace(old,$a$  delete from workspace_private.ops_touches where member=any(user_ids);
$a$,$b$  delete from workspace_private.ops_touches where member=any(user_ids);
  delete from workspace_private.ops_checkins where member=any(user_ids);
  delete from workspace_private.ops_checkin_prefs where member=any(user_ids);
  delete from workspace_private.ops_checkin_rounds where member=any(user_ids);
  delete from workspace_private.ops_case_state where member=any(user_ids);
  delete from workspace_private.ops_alerts where member=any(user_ids) or recipient=any(user_ids);
  delete from workspace_private.ops_seen where uid=any(user_ids);
  delete from workspace_private.ops_digests where uid=any(user_ids);
$b$);
 if src=old then raise exception 'Check workspace_delete_account before applying'; end if;
 execute src;
end $patch$;
notify pgrst,'reload schema';
