-- Follow-up team management. Apply once as database owner, after project-checkins.sql. Safe to run again.
--
-- The rule behind it: the system can take sign-ups back by itself, but only a project lead gives them out.
-- * New sign-ups wait in a pool until a project admin or the CEO assigns them. Nothing is shared out automatically.
-- * Each follow-up admin has an effort score from the last 7 days (out of 100):
--     50 reach      people contacted, out of the people they hold (at most 25 are needed for full marks)
--     20 feedback   share of those people with a follow-up report logged after the contact
--     20 steady     days with a contact or report, 5 of 7 for full marks
--     10 came back  share of those people who used the platform again after the contact
-- * Each admin has a limit of open sign-ups. A score of 60 or more earns 5 more places, at most every 3 days.
--   An admin who stays quiet is asked if everything is OK first. If still quiet, the limit is halved and people they
--   never contacted go back to the pool. People they have already contacted always stay with them.
-- * Time active is measured while project operations is open and in use. It starts when this file is applied.

alter table workspace_private.ops_team add column if not exists joined timestamptz;
alter table workspace_private.ops_team add column if not exists cap int;
alter table workspace_private.ops_team add column if not exists away_until date;
alter table workspace_private.ops_policy add column if not exists auto boolean not null default true;
alter table workspace_private.ops_policy add column if not exists quiet_days int not null default 3 check(quiet_days between 2 and 14);
alter table workspace_private.ops_policy add column if not exists starter int not null default 10 check(starter between 1 and 50);
-- People already on the team keep what they hold today.
update workspace_private.ops_team t set cap=greatest(10,ceil((select count(*) from workspace_private.ops_cases c where c.task=t.task and c.agent=t.uid)/5.0)::int*5) where cap is null;

create or replace function workspace_private.ops_team_start() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='INSERT' or new.position is distinct from old.position then
   new.joined:=now(); new.away_until:=null;
   new.cap:=coalesce((select starter from workspace_private.ops_policy where task=new.task),10);
 end if;
 return new;
end $$;
create or replace trigger ops_team_start before insert or update of position on workspace_private.ops_team
 for each row execute function workspace_private.ops_team_start();

create table if not exists workspace_private.ops_presence(
 task text not null, uid uuid not null, day date not null, seconds int not null default 0,
 first timestamptz not null default now(), last timestamptz not null default now(), primary key(task,uid,day)
);
create table if not exists workspace_private.ops_reviews(
 task text not null, uid uuid not null, day date not null, score int not null, people int not null, status text not null,
 cap_from int, cap_to int, released int not null default 0, stamp timestamptz not null default now(), primary key(task,uid,day)
);
revoke all on workspace_private.ops_presence,workspace_private.ops_reviews from public;

-- Cases lose an admin who left the team. They are never handed to anyone from here.
create or replace function workspace_private.ops_allocate(pid text, who uuid, balance boolean default false)
returns void language plpgsql set search_path='' as $$
declare freed int;
begin
 perform pg_advisory_xact_lock(hashtextextended(pid,337));
 update workspace_private.ops_cases c set agent=null,assigned=null where c.task=pid and c.agent is not null
   and not exists(select from workspace_private.ops_staff t where t.task=pid and t.uid=c.agent and t.position='follow');
 get diagnostics freed=row_count;
 if freed>0 then
   insert into workspace_private.ops_log(task,actor,event,detail) values(pid,who,'returned '||freed||' to new sign-ups',jsonb_build_object('count',freed));
 end if;
end $$;

-- How each follow-up admin on a project is doing now.
create or replace function workspace_private.ops_standing(pid text)
returns table(uid uuid,name text,email text,joined timestamptz,cap int,away_until date,open int,untouched uuid[],
 people int,touches int,reported int,returned int,days int,score int,parts jsonb,rank int,streak int,
 today_people int,today_seconds int,week_seconds int,last_work timestamptz,last_active timestamptz,quiet_since timestamptz,
 status text,spark int[],approved int)
language sql stable set search_path='' as $$
 with clock as (select (now() at time zone 'Africa/Kampala')::date today,
   coalesce((select p.quiet_days from workspace_private.ops_policy p where p.task=pid),3) quiet_days
 ), team as (
   select t.uid,coalesce(a.name,a.email) name,a.email,t.joined,coalesce(t.cap,10) cap,t.away_until
   from workspace_private.ops_team t join workspace_private.ops_active a on a.uid=t.uid where t.task=pid and t.position='follow'
 ), progress as materialized (
   select p.agent,p.member,p.email,p.assigned,p.approved,p.withdrawn,p.stage from workspace_private.ops_progress p where p.task=pid and p.agent is not null
 ), held as (
   select p.agent,count(*)::int open,min(p.assigned) since,
     coalesce(array_agg(p.member order by p.assigned,p.member) filter(where
       not exists(select from workspace_private.ops_touches t where t.task=pid and t.member=p.member and t.agent=p.agent)
       and not exists(select from workspace_private.ops_reports r where r.task=pid and r.member=p.member and r.agent=p.agent)),'{}') untouched
   from progress p where not p.withdrawn and not p.approved and p.stage not in ('Screening · Declined','Submitted') group by p.agent
 ), wins as (select p.agent,count(*)::int n from progress p where p.approved and not p.withdrawn group by p.agent
 ), week as (
   select t.agent,t.member,min(t.stamp) first,count(*) n from workspace_private.ops_touches t
   where t.task=pid and t.stamp>now()-interval '7 days' group by t.agent,t.member
 ), reach as (
   select w.agent,count(*)::int people,sum(w.n)::int touches,
     (count(*) filter(where exists(select from workspace_private.ops_reports r where r.task=pid and r.agent=w.agent and r.member=w.member and r.stamp>=w.first)))::int reported,
     (count(*) filter(where workspace_private.last_active(w.member,a.email)>w.first+interval '1 minute'))::int returned
   from week w left join workspace_private.ops_active a on a.uid=w.member group by w.agent
 ), work as (
   select distinct agent,(stamp at time zone 'Africa/Kampala')::date as on_day from workspace_private.ops_touches where task=pid and stamp>now()-interval '90 days'
   union select agent,(stamp at time zone 'Africa/Kampala')::date from workspace_private.ops_reports where task=pid and stamp>now()-interval '90 days'
 ), steady as (select w.agent,count(*)::int n from work w,clock c where w.on_day>c.today-7 group by w.agent
 ), runs as (
   select w.agent,w.on_day,max(w.on_day) over(partition by w.agent) newest,
     w.on_day+(row_number() over(partition by w.agent order by w.on_day desc))::int run from work w
 ), streaks as (select r.agent,(count(*) filter(where r.run=r.newest+1))::int n from runs r,clock c where r.newest>=c.today-1 group by r.agent
 ), lately as (
   select x.agent,max(x.stamp) at from (select agent,stamp from workspace_private.ops_touches where task=pid
     union all select agent,stamp from workspace_private.ops_reports where task=pid) x group by x.agent
 ), base as (
   select t.*,coalesce(h.open,0) open,coalesce(h.untouched,'{}') untouched,coalesce(r.people,0) people,coalesce(r.touches,0) touches,
     coalesce(r.reported,0) reported,coalesce(r.returned,0) returned,coalesce(s.n,0) days,coalesce(k.n,0) streak,l.at last_work,coalesce(w.n,0) approved,
     greatest(l.at,t.joined,h.since,case when t.away_until<c.today then (t.away_until+1)::timestamp at time zone 'Africa/Kampala' end) quiet_since,
     c.today,c.quiet_days
   from team t cross join clock c left join held h on h.agent=t.uid left join reach r on r.agent=t.uid left join steady s on s.agent=t.uid
   left join streaks k on k.agent=t.uid left join lately l on l.agent=t.uid left join wins w on w.agent=t.uid
 ), scored as (
   select b.*,round(50.0*least(1,b.people::numeric/least(25,greatest(5,b.open))))::int reach_pts,
     case when b.people>0 then round(20.0*b.reported/b.people)::int else 0 end feedback_pts,
     round(20.0*least(1,b.days/5.0))::int steady_pts,
     case when b.people>0 then round(10.0*b.returned/b.people)::int else 0 end back_pts
   from base b
 ), total as (select s.*,s.reach_pts+s.feedback_pts+s.steady_pts+s.back_pts score from scored s)
 select s.uid,s.name,s.email,s.joined,s.cap,s.away_until,s.open,s.untouched,s.people,s.touches,s.reported,s.returned,s.days,s.score,
   jsonb_build_object('reach',s.reach_pts,'feedback',s.feedback_pts,'steady',s.steady_pts,'back',s.back_pts),
   (rank() over(order by s.people desc,s.reported desc,s.touches desc))::int,s.streak,
   (select count(distinct t.member)::int from workspace_private.ops_touches t where t.task=pid and t.agent=s.uid and (t.stamp at time zone 'Africa/Kampala')::date=s.today),
   coalesce((select p.seconds from workspace_private.ops_presence p where p.task=pid and p.uid=s.uid and p.day=s.today),0),
   coalesce((select sum(p.seconds)::int from workspace_private.ops_presence p where p.task=pid and p.uid=s.uid and p.day>s.today-7),0),
   s.last_work,greatest(workspace_private.last_active(s.uid,s.email),s.last_work),s.quiet_since,
   case when s.away_until>=s.today then 'Away'
     when s.open>0 and s.quiet_since<now()-make_interval(days=>s.quiet_days) then 'Dormant'
     when s.score>=60 then 'Leading'
     when s.joined>now()-interval '3 days' then 'New'
     when s.open=0 then 'Free'
     when s.quiet_since<now()-make_interval(days=>s.quiet_days-1) then 'Slowing'
     else 'Active' end,
   (select array_agg((select count(distinct t.member)::int from workspace_private.ops_touches t where t.task=pid and t.agent=s.uid
      and (t.stamp at time zone 'Africa/Kampala')::date=s.today-d) order by d desc) from generate_series(0,13) d),
   s.approved
 from total s
$$;

-- Leads see everyone. A follow-up admin sees their own standing, their place, and who leads the week.
create or replace function workspace_private.ops_team_view(me uuid, pid text) returns jsonb language plpgsql stable set search_path='' as $$
declare lead boolean; rules jsonb; rows jsonb;
begin
 lead:=workspace_private.ops_owner(me) or exists(select from workspace_private.ops_team where task=pid and uid=me and position='project');
 select jsonb_build_object('auto',coalesce(p.auto,true),'quiet',coalesce(p.quiet_days,3),'starter',coalesce(p.starter,10),
   'timed',(select min(first) from workspace_private.ops_presence)) into rules
   from (select 1) one left join workspace_private.ops_policy p on p.task=pid;
 select coalesce(jsonb_agg(case when lead or s.uid=me then to_jsonb(s) end order by s.people desc,s.score desc,s.name) filter(where lead or s.uid=me),'[]'::jsonb) into rows
   from workspace_private.ops_standing(pid) s;
 if lead then
   return jsonb_build_object('admins',rows,'rules',rules,'reviews',coalesce((select jsonb_agg(to_jsonb(r) order by r.day desc)
     from workspace_private.ops_reviews r where r.task=pid and r.day>current_date-14 and (r.released>0 or r.cap_to is distinct from r.cap_from)),'[]'::jsonb));
 end if;
 return jsonb_build_object('me',rows->0,'rules',rules,'size',(select count(*) from workspace_private.ops_staff where task=pid and position='follow'),
   'leader',(select jsonb_build_object('name',split_part(btrim(s.name),' ',1),'people',s.people,'me',s.uid=me)
     from workspace_private.ops_standing(pid) s where s.people>0 order by s.rank,s.score desc limit 1));
end $$;

-- An alert for a team member that is not about one contributor. tab opens that part of project operations.
create or replace function workspace_private.ops_team_alert(akey text, pid text, who uuid, akind text, atitle text, adetail text, tab text, wait interval)
returns boolean language plpgsql set search_path='' as $$
begin
 if who is null or not exists(select from workspace_private.ops_active where uid=who) then return false; end if;
 insert into workspace_private.ops_alerts(key,task,recipient,member,kind,title,detail,link,email_after)
 values(akey,pid,who,null,akind,left(atitle,100),left(adetail,240),'/workspace/operations?project='||pid||coalesce('&tab='||tab,''),now()+wait)
 on conflict(key) do nothing;
 return found;
end $$;
create or replace function workspace_private.ops_leads(pid text) returns table(uid uuid) language sql stable set search_path='' as $$
 select t.uid from workspace_private.ops_team t where t.task=pid and t.position='project' union select c.uid from workspace_private.ops_ceo c
$$;

-- Runs with the alerts job between 08:00 and 20:00 EAT. Keys make each message go once.
create or replace function workspace_private.ops_team_review() returns void language plpgsql set search_path='' as $$
declare local timestamp:=now() at time zone 'Africa/Kampala'; today date:=(now() at time zone 'Africa/Kampala')::date;
 p record; s record; pol record; nkey text; asked timestamptz; next_cap int; freed uuid[]; waiting int; n int; top record; first_name text;
begin
 if local::time<'08:00' or local::time>='20:00' then return; end if;
 for p in select t.id pid,t.body->>'title' title from workspace_private.records t where t.kind='task' and t.body->>'status'='published'
   and exists(select from workspace_private.ops_team x where x.task=t.id) loop
   select coalesce(x.auto,true) auto,coalesce(x.starter,10) starter into pol from (select 1) one left join workspace_private.ops_policy x on x.task=p.pid;
   for s in select * from workspace_private.ops_standing(p.pid) loop
     first_name:=split_part(btrim(s.name),' ',1);
     nkey:='nudge:'||p.pid||':'||s.uid||':'||extract(epoch from s.quiet_since)::bigint;
     -- Praise: 10 and 20 people in a day, and streaks of 5, 10, 20 and 40 days.
     foreach n in array array[10,20] loop
       if s.today_people>=n then perform workspace_private.ops_team_alert('praise:day'||n||':'||p.pid||':'||s.uid||':'||today,p.pid,s.uid,'praise',
         '🔥 '||n||' people reached today','Great work, '||first_name||'. Every contact moves someone forward.',null,null); end if;
     end loop;
     if s.streak in (5,10,20,40) then
       perform workspace_private.ops_team_alert('praise:streak'||s.streak||':'||p.pid||':'||s.uid||':'||(s.last_work at time zone 'Africa/Kampala')::date,p.pid,s.uid,'praise',
         '⭐ '||s.streak||' days in a row','You have followed people up '||s.streak||' days running. Thank you, '||first_name||'.',null,null);
     end if;
     -- Someone ready for work.
     if s.status in ('New','Free') and s.open=0 and s.cap>0 then
       perform workspace_private.ops_team_alert('lead:ready:'||p.pid||':'||s.uid||':'||l.uid||':'||coalesce(extract(epoch from s.joined)::bigint,0),p.pid,l.uid,'team',
         s.name||' is ready for work','Give them a starter batch of '||pol.starter||'. It takes one tap.','team',interval '4 hours') from workspace_private.ops_leads(p.pid) l;
     end if;
     -- Quiet: ask first, tell the leads once it lasts.
     if s.status in ('Slowing','Dormant') then
       perform workspace_private.ops_team_alert(nkey,p.pid,s.uid,'nudge','Is everything OK, '||first_name||'?',
         s.open||case when s.open=1 then ' person is' else ' people are' end||' waiting for you on '||p.title||'. Contact one today, or tell us you are away.',null,interval '4 hours');
     end if;
     if s.status='Dormant' then
       perform workspace_private.ops_team_alert('lead:'||nkey||':'||l.uid,p.pid,l.uid,'team',s.name||' has gone quiet',
         s.open||' people assigned, '||cardinality(s.untouched)||' never contacted. Check on them or move the work.','team',interval '4 hours') from workspace_private.ops_leads(p.pid) l;
     end if;
     -- One review a day.
     if exists(select from workspace_private.ops_reviews r where r.task=p.pid and r.uid=s.uid and r.day=today) then continue; end if;
     next_cap:=s.cap; freed:='{}';
     select a.created into asked from workspace_private.ops_alerts a where a.key=nkey;
     if not pol.auto then null;
     elsif s.status='Leading' and s.cap<60 and s.open>=s.cap*0.6 and not exists(select from workspace_private.ops_reviews r where r.task=p.pid and r.uid=s.uid and r.cap_to>r.cap_from and r.day>today-3) then
       next_cap:=s.cap+5;
       perform workspace_private.ops_team_alert('praise:cap:'||p.pid||':'||s.uid||':'||today,p.pid,s.uid,'praise','🏆 You earned 5 more places',
         'Your effort score is '||s.score||', so you can now follow up '||next_cap||' people at once.',null,null);
     elsif s.status='Dormant' and asked<now()-interval '20 hours' then
       next_cap:=least(s.cap,greatest(5,s.cap/2));
       freed:=coalesce(s.untouched[1:greatest(0,s.open-next_cap)],'{}');
       if cardinality(freed)>0 then
         update workspace_private.ops_cases set agent=null,assigned=null where task=p.pid and agent=s.uid and member=any(freed);
         update workspace_private.ops_case_state set agent=null where task=p.pid and member=any(freed);
         insert into workspace_private.ops_log(task,actor,event,subject,detail) values(p.pid,null,'returned '||cardinality(freed)||' never-contacted sign-ups from',s.uid,
           jsonb_build_object('count',cardinality(freed),'members',to_jsonb(freed)));
       end if;
       if next_cap<s.cap or cardinality(freed)>0 then
         perform workspace_private.ops_team_alert('cap:'||p.pid||':'||s.uid||':'||today,p.pid,s.uid,'cap','Your limit is now '||next_cap,
           case when cardinality(freed)>0 then cardinality(freed)||' people you had not contacted went back to the team. ' else '' end||'Contact someone today and it starts growing again.',null,interval '4 hours');
       end if;
     end if;
     if next_cap<>s.cap then update workspace_private.ops_team set cap=next_cap where task=p.pid and uid=s.uid; end if;
     insert into workspace_private.ops_reviews(task,uid,day,score,people,status,cap_from,cap_to,released)
       values(p.pid,s.uid,today,s.score,s.people,s.status,s.cap,next_cap,cardinality(freed)) on conflict do nothing;
   end loop;
   -- New sign-ups waiting for a lead, at most three times a day.
   select count(*) into waiting from workspace_private.ops_progress c where c.task=p.pid and c.agent is null and not c.withdrawn and not c.approved and c.stage<>'Screening · Declined';
   if waiting>0 and exists(select from workspace_private.ops_team where task=p.pid and position='follow') then
     perform workspace_private.ops_team_alert('lead:pool:'||p.pid||':'||today||':'||floor(extract(hour from local)/4)||':'||l.uid,p.pid,l.uid,'team',
       waiting||case when waiting=1 then ' sign-up needs' else ' sign-ups need' end||' an admin','Nobody is following them up on '||p.title||' yet. Open Assign to share them out.','assign',interval '2 hours') from workspace_private.ops_leads(p.pid) l;
   end if;
   -- Monday: celebrate whoever reached the most people last week.
   if extract(isodow from today)=1 then
     select t.agent,split_part(btrim(coalesce(a.name,a.email)),' ',1) name,count(distinct t.member) people into top
       from workspace_private.ops_touches t join workspace_private.ops_staff a on a.task=t.task and a.uid=t.agent and a.position='follow'
       where t.task=p.pid and (t.stamp at time zone 'Africa/Kampala')::date between today-7 and today-1
       group by 1,2 order by 3 desc,1 limit 1;
     if top.people>=5 then
       perform workspace_private.ops_team_alert('praise:week:'||p.pid||':'||today||':'||m.uid,p.pid,m.uid,'praise',
         case when m.uid=top.agent then '🏆 You led the team last week' else '🏆 '||top.name||' led the team last week' end,
         case when m.uid=top.agent then 'You reached '||top.people||' people. Thank you.' else top.name||' reached '||top.people||' people. New week, new chance.' end,null,null)
       from (select uid from workspace_private.ops_team where task=p.pid union select uid from workspace_private.ops_ceo) m;
     end if;
   end if;
 end loop;
end $$;

-- Team actions. The caller is always the signed-in member.
create or replace function workspace_private.ops_team_op(me uuid, req jsonb) returns jsonb language plpgsql set search_path='' as $$
declare op text:=req->>'op'; pid text:=req->>'project'; pos text; lead boolean; who uuid:=nullif(req->>'agent','')::uuid; n int; g record; chosen date; sent boolean;
 today date:=(now() at time zone 'Africa/Kampala')::date; memo text:=nullif(btrim(req->>'note'),'');
begin
 if not exists(select from workspace_private.ops_active where uid=me) then raise insufficient_privilege; end if;
 select position into pos from workspace_private.ops_team where task=pid and uid=me;
 lead:=workspace_private.ops_owner(me) or coalesce(pos='project',false);
 if not lead and pos is distinct from 'follow' then raise insufficient_privilege; end if;
 if op='pulse' then
   -- Time counts only between two signals close together, by the database clock.
   if pos is not null then
     insert into workspace_private.ops_presence as p(task,uid,day) values(pid,me,today) on conflict(task,uid,day) do update set
       seconds=p.seconds+case when now()-p.last<=interval '150 seconds' then extract(epoch from now()-p.last)::int else 0 end,last=now();
   end if;
   return '{"ok":true}';
 elsif op='day' then
   chosen:=(req->>'day')::date;
   return jsonb_build_object('day',chosen,
     'contacts',coalesce((select jsonb_agg(jsonb_build_object('agent',t.agent,'member',t.member,'channel',t.channel,'stamp',t.stamp,
         'name',case when lead or c.agent=me then coalesce(u.name,u.email) end) order by t.stamp)
       from workspace_private.ops_touches t left join neon_auth."user" u on u.id=t.member left join workspace_private.ops_cases c on c.task=t.task and c.member=t.member
       where t.task=pid and (t.stamp at time zone 'Africa/Kampala')::date=chosen and (lead or t.agent=me)),'[]'::jsonb),
     'reports',coalesce((select jsonb_agg(jsonb_build_object('agent',r.agent,'member',r.member,'outcome',r.outcome,'note',case when lead or c.agent=me then r.note end,'stamp',r.stamp,
         'name',case when lead or c.agent=me then coalesce(u.name,u.email) end) order by r.stamp)
       from workspace_private.ops_reports r left join neon_auth."user" u on u.id=r.member left join workspace_private.ops_cases c on c.task=r.task and c.member=r.member
       where r.task=pid and (r.stamp at time zone 'Africa/Kampala')::date=chosen and (lead or r.agent=me)),'[]'::jsonb),
     'presence',coalesce((select jsonb_agg(jsonb_build_object('uid',p.uid,'seconds',p.seconds,'first',p.first,'last',p.last))
       from workspace_private.ops_presence p where p.task=pid and p.day=chosen and (lead or p.uid=me)),'[]'::jsonb));
 elsif op='away' then
   if pos is distinct from 'follow' then raise insufficient_privilege; end if;
   chosen:=nullif(req->>'until','')::date;
   if chosen is not null and (chosen<today or chosen>today+14) then raise exception 'Choose a date in the next 14 days'; end if;
   update workspace_private.ops_team set away_until=coalesce(chosen,case when away_until>=today then today-1 else away_until end) where task=pid and uid=me;
   if chosen is not null then
     perform workspace_private.ops_team_alert('lead:away:'||pid||':'||me||':'||chosen||':'||l.uid,pid,l.uid,'team',(select name from workspace_private.ops_active where uid=me)||' is away until '||to_char(chosen,'DD Mon'),
       'Their limit is protected. Move anyone who can’t wait.','team',interval '4 hours') from workspace_private.ops_leads(pid) l;
   end if;
   insert into workspace_private.ops_log(task,actor,event,subject) values(pid,me,case when chosen is null then 'back from leave' else 'away until '||to_char(chosen,'DD Mon') end,null);
   return jsonb_build_object('project',pid);
 end if;
 if not lead then raise insufficient_privilege; end if;
 if op='assign-many' then
   perform 1 from workspace_private.control for update;
   perform pg_advisory_xact_lock(hashtextextended(pid,337));
   -- Every move must still match what the lead saw, or none is made.
   update workspace_private.ops_cases c set agent=x.agent,assigned=case when x.agent is not null then now() end from jsonb_to_recordset(req->'pairs') x(member uuid,agent uuid,was uuid)
   where c.task=pid and c.member=x.member and c.agent is not distinct from x.was and x.agent is distinct from x.was and x.agent is distinct from c.member
     and (x.agent is null or exists(select from workspace_private.ops_staff s where s.task=pid and s.uid=x.agent and s.position='follow'))
     and exists(select from workspace_private.ops_progress p where p.task=pid and p.member=x.member and not p.approved and not p.withdrawn);
   get diagnostics n=row_count;
   if n=0 or n<>jsonb_array_length(req->'pairs') then raise exception 'Refresh the team'; end if;
   for g in select x.agent,count(*) n,to_jsonb(array_agg(x.member)) members from jsonb_to_recordset(req->'pairs') x(member uuid,agent uuid,was uuid) group by x.agent loop
     insert into workspace_private.ops_log(task,actor,event,subject,detail) values(pid,me,
       case when g.agent is null then 'returned '||g.n||' to new sign-ups' else 'assigned '||g.n||case when g.n=1 then ' sign-up' else ' sign-ups' end end,null,
       jsonb_strip_nulls(jsonb_build_object('agent',g.agent,'count',g.n,'members',g.members)));
   end loop;
   return jsonb_build_object('project',pid,'moved',n);
 elsif op='policy' then
   insert into workspace_private.ops_policy as x(task,auto,quiet_days,starter) values(pid,req->>'auto'='on',(req->>'quiet')::int,(req->>'starter')::int)
   on conflict(task) do update set auto=excluded.auto,quiet_days=excluded.quiet_days,starter=excluded.starter;
   insert into workspace_private.ops_log(task,actor,event) values(pid,me,'changed the team rules');
   return jsonb_build_object('project',pid);
 end if;
 if not exists(select from workspace_private.ops_staff where task=pid and uid=who and position='follow') then raise exception 'Choose an active follow-up admin'; end if;
 if op='cheer' then
   select workspace_private.ops_team_alert('cheer:'||(req->>'kind')||':'||pid||':'||who||':'||today,pid,who,case when req->>'kind'='thanks' then 'praise' else 'nudge' end,
     case when req->>'kind'='thanks' then '👏 '||split_part(btrim(a.name),' ',1)||' says thank you' else split_part(btrim(a.name),' ',1)||' is checking on you' end,
     coalesce(memo,case when req->>'kind'='thanks' then 'Your follow-ups are making a difference. Keep going.' else 'Is everything OK? Open your queue, or tell us you are away.' end),
     null,case when req->>'kind'='thanks' then interval '4 hours' else interval '1 hour' end) into sent
   from workspace_private.ops_active a where a.uid=me;
   if sent then insert into workspace_private.ops_log(task,actor,event,subject) values(pid,me,case when req->>'kind'='thanks' then 'thanked' else 'checked on' end,who); end if;
   return jsonb_build_object('project',pid,'sent',sent);
 elsif op='limit' then
   update workspace_private.ops_team set cap=(req->>'limit')::int where task=pid and uid=who;
   insert into workspace_private.ops_log(task,actor,event,subject) values(pid,me,'set a limit of '||(req->>'limit')::int||' for',who);
   return jsonb_build_object('project',pid);
 end if;
 raise insufficient_privilege;
end $$;
revoke all on function workspace_private.ops_team_start(),workspace_private.ops_standing(text),workspace_private.ops_team_view(uuid,text),
 workspace_private.ops_team_alert(text,text,uuid,text,text,text,text,interval),workspace_private.ops_leads(text),workspace_private.ops_team_review(),
 workspace_private.ops_team_op(uuid,jsonb) from public;

-- Route the new actions, add the team standing to each project read, and count a contact named in a report.
do $patch$
declare routine regprocedure:='public.workspace_operations(text,jsonb)'::regprocedure; old text; src text;
begin
 old:=pg_get_functiondef(routine);
 if position('ops_team_op' in old)>0 then return; end if;
 src:=replace(old,$a$ if payload->>'op'='touch' then return workspace_private.ops_touch(me,payload); end if;
$a$,$b$ if payload->>'op'='touch' then return workspace_private.ops_touch(me,payload); end if;
 if payload->>'op' in ('pulse','day','away','assign-many','policy','cheer','limit') then return workspace_private.ops_team_op(me,payload); end if;
 -- A contact made outside the app, named in the report, counts once unless the same channel was already recorded that day.
 if payload->>'op'='report' and payload->>'channel' is not null and not exists(select from workspace_private.ops_touches t where t.task=payload->>'project'
    and t.member=(payload->>'member')::uuid and t.agent=me and t.channel=payload->>'channel' and t.stamp>now()-interval '24 hours') then
   perform workspace_private.ops_touch(me,payload);
 end if;
$b$);
 if src=old then raise exception 'Check workspace_operations before applying'; end if;
 old:=src;
 src:=replace(src,$a$   insert into workspace_private.ops_seen values(payload->>'project',me,now())$a$,$b$   result:=result||jsonb_build_object('standing',workspace_private.ops_team_view(me,payload->>'project'));
   insert into workspace_private.ops_seen values(payload->>'project',me,now())$b$);
 if src=old then raise exception 'Check workspace_operations before applying'; end if;
 execute src;
end $patch$;

-- Alerts: run the team review first, and send one alert for a batch of assignments instead of one per person.
do $patch$
declare routine regprocedure:='public.workspace_ops_alerts(text)'::regprocedure; old text; src text; a int; b int;
begin
 old:=pg_get_functiondef(routine);
 if position('ops_team_review' in old)>0 then return; end if;
 a:=position('   if r.agent is distinct from r.old_agent then' in old);
 b:=position('   if r.stage is distinct from r.old_stage then' in old);
 if a=0 or b<a then raise exception 'Check workspace_ops_alerts before applying'; end if;
 src:=left(old,a-1)||substr(old,b);
 old:=src;
 src:=replace(src,$a$ -- Assignment and stage changes since the last run.$a$,$b$ perform workspace_private.ops_team_review();
 for r in select p.task,p.agent,count(*) n,min(p.member::text)::uuid member,min(coalesce(p.name,p.email)) who from workspace_private.ops_progress p
   join workspace_private.ops_case_state s using(task,member) where p.agent is distinct from s.agent and p.agent is not null group by p.task,p.agent loop
   if r.n=1 then perform workspace_private.ops_alert('assigned:'||r.task||':'||r.member||':'||extract(epoch from clock_timestamp())::bigint,r.task,r.agent,r.member,
     'assigned','New contributor in your queue',r.who||' was assigned to you for follow-up.',null);
   else perform workspace_private.ops_team_alert('assigned:'||r.task||':'||r.agent||':'||extract(epoch from clock_timestamp())::bigint,r.task,r.agent,
     'assigned',r.n||' new people in your queue','Say hello today: a first contact within a day works best.',null,interval '4 hours'); end if;
 end loop;
 for r in select p.task,s.agent,count(*) n,min(p.member::text)::uuid member,min(coalesce(p.name,p.email)) who from workspace_private.ops_progress p
   join workspace_private.ops_case_state s using(task,member) where p.agent is distinct from s.agent and s.agent is not null
     and exists(select from workspace_private.ops_team t where t.task=p.task and t.uid=s.agent) group by p.task,s.agent loop
   if r.n=1 then perform workspace_private.ops_alert('moved:'||r.task||':'||r.member||':'||extract(epoch from clock_timestamp())::bigint,r.task,r.agent,r.member,
     'moved','Contributor moved',r.who||' is no longer in your queue.',null);
   else perform workspace_private.ops_team_alert('moved:'||r.task||':'||r.agent||':'||extract(epoch from clock_timestamp())::bigint,r.task,r.agent,
     'moved',r.n||' people moved','They are no longer in your queue.',null,null); end if;
 end loop;
 -- Assignment and stage changes since the last run.$b$);
 if src=old then raise exception 'Check workspace_ops_alerts before applying'; end if;
 execute src;
end $patch$;

-- Morning summary: include thanks and team news that are not about one contributor.
do $patch$
declare routine regprocedure:='public.workspace_ops_digest_claim(text)'::regprocedure; old text; src text;
begin
 old:=pg_get_functiondef(routine);
 if position('''news''' in old)>0 then return; end if;
 src:=replace(old,$a$   union all select al.recipient,al.kind,coalesce(a.name,a.email),al.task,al.member from$a$,
  $b$   union all select al.recipient,case when al.kind='praise' then 'praise' else 'news' end,al.title,al.task,null from workspace_private.ops_alerts al join admins ad on ad.uid=al.recipient
       where al.member is null and al.kind in ('praise','assigned','moved','cap') and al.created>now()-interval '1 day'
   union all select al.recipient,al.kind,coalesce(a.name,a.email),al.task,al.member from$b$);
 if src=old then raise exception 'Check workspace_ops_digest_claim before applying'; end if;
 old:=src;
 src:=replace(src,$a$||i.task||'&person='||i.member))$a$,$b$||i.task||coalesce('&person='||i.member,'')))$b$);
 if src=old then raise exception 'Check workspace_ops_digest_claim before applying'; end if;
 execute src;
end $patch$;

do $patch$
declare routine regprocedure:='public.workspace_delete_account(text,text,text)'::regprocedure; old text; src text;
begin
 old:=pg_get_functiondef(routine);
 if position('ops_presence' in old)>0 then return; end if;
 src:=replace(old,$a$  delete from workspace_private.ops_seen where uid=any(user_ids);
$a$,$b$  delete from workspace_private.ops_seen where uid=any(user_ids);
  delete from workspace_private.ops_presence where uid=any(user_ids);
  delete from workspace_private.ops_reviews where uid=any(user_ids);
$b$);
 if src=old then raise exception 'Check workspace_delete_account before applying'; end if;
 execute src;
end $patch$;
notify pgrst,'reload schema';
