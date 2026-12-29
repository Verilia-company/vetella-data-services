-- Apply once in a transaction. Set LOCAL vetella.team_owner_email to the verified administrator email first.
create table workspace_private.team_owner(uid text primary key, singleton boolean unique default true check(singleton) not null);

insert into workspace_private.team_owner(uid) select u.id::text from neon_auth."user" u join studio_private.admins a on a.email=lower(u.email) and a.accepted where u."emailVerified" and lower(u.email)=current_setting('vetella.team_owner_email');

create table workspace_private.team_roles(project text, member text, uid text not null, duty text not null check(duty in ('lead','follow')), primary key(project,member));

create table workspace_private.team_cases(project text,person text,agent text not null, since_at timestamptz default now(),primary key(project,person));

create table workspace_private.team_log(seq bigint generated always as identity primary key,project text,person text,actor text,op text,detail text,at_time timestamptz default clock_timestamp(),points int default 0,review text,reviewer text);

create unique index team_one_success on workspace_private.team_log(project,person) where points>0;

create table workspace_private.team_rules(project text primary key,award int check(award between 1 and 10000));

create view workspace_private.team_roster as
with linked as (
select distinct case when kind='started' then body#>>'{}' else body->>'task' end project, owner_email person
from workspace_private.records where kind in ('projectRegistration','started','submission','taskUpdate','eligibility') and owner_email<>''
)
select l.*,p.body->>'name' as name,p.body->>'phone' phone,
coalesce(s.body->>'status',r.body->>'status',u.body->>'status',case when r.id is not null then 'Signing documents' when b.id is not null then 'Started' else 'Eligibility' end) stage,
coalesce(r.body->>'beforeBlock',case when r.body?'fullSetConfirmedAt' then 'Full set' when r.body?'vendorCodeConfirmedAt' then 'Vendor code' when r.body?'codeAccessAt' then 'Code accessed' when r.body?'guidelinesAt' then 'Guidelines' when r.body?'trainingPassedAt' then 'Training' end) milestone,
u.body->>'note' issue,coalesce(s.body->>'date',r.body->>'lastActivityAt',u.body->>'date') activity
from linked l
left join workspace_private.records p on p.kind='profile' and p.id=l.person
left join workspace_private.records b on b.kind='started' and b.id=l.person||'/'||l.project
left join workspace_private.records r on r.kind='projectRegistration' and r.owner_email=l.person and r.body->>'task'=l.project
left join workspace_private.records u on u.kind='taskUpdate' and u.owner_email=l.person and u.body->>'task'=l.project
left join lateral(select body from workspace_private.records where kind='submission' and owner_email=l.person and body->>'task'=l.project order by (body->>'status' in ('Approved','Paid')) desc,body->>'date' desc limit 1)s on true;

revoke all on workspace_private.team_owner,workspace_private.team_roles,workspace_private.team_cases,workspace_private.team_log,workspace_private.team_rules,workspace_private.team_roster from public,authenticated;

create function workspace_private.team_work(me text, aid text, req jsonb) returns jsonb language plpgsql set search_path=pg_catalog,workspace_private as $$
declare
 root boolean:=exists(select from team_owner where uid=aid);
 pid text:=req->>'project'; who text:=lower(trim(req->>'person')); action text:=coalesce(req->>'op','read');
 note text:=trim(req->>'detail'); duty_now text; manager boolean; can_create boolean; allowed boolean;
 target_id text; item record; chosen text; projects jsonb; award_now int;
begin
 if me is null or aid is null or exists(select from records where kind='paused' and id=me) then return '{}'::jsonb; end if;
 select root or exists(select from team_roles where uid=aid and member=me and duty='lead') into can_create;
 if action='create' and can_create and length(note) between 3 and 100 then
  pid:=gen_random_uuid()::text;
  update control set revision=revision+1;
  insert into records(kind,id,owner_email,body) values ('task',pid,'',jsonb_build_object('id',pid,'title',note,'description',left(req->>'description',3000),'status','draft','reward',0,'currency','USD','instructions','','skill','Image collection','url',''));
  if not root then insert into team_roles values(pid,me,aid,'lead'); end if;
  insert into team_log(project,actor,op,detail) values(pid,me,action,note);
  action:='read';
 end if;
 select jsonb_agg(jsonb_build_object('id',t.id,'title',t.body->>'title','status',t.body->>'status') order by t.body->>'title') into projects from records t
 where t.kind='task' and (root or exists(select from team_roles where project=t.id and member=me and uid=aid));
 if projects is null then return '{}'::jsonb;end if;
 pid:=coalesce(nullif(pid,''),projects->0->>'id');
 perform pg_advisory_xact_lock(hashtextextended('team:'||pid,0));
 select duty into duty_now from team_roles where project=pid and member=me and uid=aid;
 manager:=root or coalesce(duty_now='lead',false);
 if (not manager and duty_now is null) or not exists(select from records where kind='task' and id=pid) then return '{}'::jsonb;end if;
 if action='grant' and root and note in ('lead','follow','remove') and who<>me then
  if note='remove' then delete from team_roles where project=pid and member=who;
  else
   select id::text into target_id from neon_auth."user" where lower(email)=who and "emailVerified" and not coalesce(banned,false);
   if target_id is null then return '{"error":"Choose an existing verified account."}'::jsonb;end if;
   insert into team_roles values(pid,who,target_id,note) on conflict(project,member) do update set duty=excluded.duty,uid=excluded.uid;
  end if;
  if note='follow' then
   -- Redistribute untouched cases as the roster grows. Keep reported work with its owner.
   delete from team_cases c where c.project=pid and not exists(select from team_log l where l.project=pid and l.person=c.person and l.op in ('assign','report','post'));
  end if;
  if note<>'follow' then delete from team_cases where project=pid and agent=who;end if;
 elsif action='rule' and root and note~'^[1-9][0-9]{0,3}$' then
  insert into team_rules values(pid,note::int) on conflict(project) do update set award=excluded.award;
 elsif action='edit' and manager and length(note) between 3 and 100 then
  update control set revision=revision+1;
  update records set body=body||jsonb_build_object('title',note,'description',left(req->>'description',3000)) where kind='task' and id=pid;
 elsif action in ('assign','report','post','hide','confirm','decline','read') then null;
 else return '{"error":"Action unavailable."}'::jsonb;end if;
 for item in select person from team_roster v where v.project=pid and stage not in ('Withdrawn','Approved','Paid','Rejected') and not exists(select from team_cases c where c.project=pid and c.person=v.person) order by person loop
  select member into chosen from team_roles a where a.project=pid and duty='follow' and member<>item.person and not exists(select from records where kind='paused' and id=a.member)
  order by (select count(*) from team_cases c where c.project=pid and c.agent=a.member),member limit 1;
  if chosen is not null then
   insert into team_cases values(pid,item.person,chosen,now());
   insert into team_log(project,person,actor,op,detail) values(pid,item.person,me,'auto',chosen);
  end if;
 end loop;
 select exists(select from team_roster v where v.project=pid and v.person=who and (manager or exists(select from team_cases c where c.project=pid and c.person=who and agent=me))) into allowed;
 select coalesce((select award from team_rules where project=pid),1) into award_now;
 if action='assign' and manager and allowed and note<>who and exists(select from team_roles where project=pid and member=note and duty='follow') then
  insert into team_cases values(pid,who,note,now()) on conflict(project,person) do update set agent=excluded.agent,since_at=now();
 elsif action='report' and allowed and length(note) between 4 and 1200 and exists(select from team_cases where project=pid and person=who and agent=me) then
  insert into team_log(project,person,actor,op,detail,review) values(pid,who,me,action,note,'Pending');
 elsif action in ('confirm','decline') and manager then
  update team_log l set review=case when action='confirm' then 'Confirmed' else 'Declined' end,reviewer=me,points=case when action='confirm' then award_now else 0 end
  where l.project=pid and l.person=who and l.seq::text=note and review='Pending' and actor<>me and (action='decline' or (
   exists(select from team_roster where project=pid and person=who and stage in ('Approved','Paid'))
   and not exists(select from team_log where project=pid and person=who and points>0)));
  if not found then return '{"error":"Check the approval or previous credit."}'::jsonb; end if;
 elsif action='post' and (allowed or (manager and who is null)) and length(note) between 1 and 1800 then
  insert into discussion_messages(room,author,display_name,admin_author,recipient,message) values('task:'||pid,me,case when manager then 'Project admin' else 'Follow-up team' end,true,who,note);
 elsif action='hide' and manager then
  update discussion_messages set message='[Removed by project admin]' where room='task:'||pid and id::text=note and recipient is null;
 elsif action not in ('read','grant','rule','edit') then return '{"error":"Check your access and input."}'::jsonb; end if;
 if action='confirm' then
  update team_log set review='Already credited',reviewer=me where project=pid and person=who and review='Pending';
 end if;
 if action not in ('read','report') then
 insert into team_log(project,person,actor,op,detail) values(pid,who,me,action,case when action='post' then 'Message sent' else note end);
 end if;
 return jsonb_build_object('projects',projects,'project',pid,'root',root,'manager',manager,'create',can_create,'award',award_now,
 'description',(select body->>'description' from records where kind='task' and id=pid),
 'team',case when manager then (select jsonb_agg(jsonb_build_object('member',member,'duty',duty)) from team_roles where project=pid) end,
 'people',(select jsonb_agg(to_jsonb(v)||jsonb_build_object('agent',c.agent)) from team_roster v left join team_cases c using(project,person) where v.project=pid and (manager or c.agent=me)),
 'reports',(select jsonb_agg(to_jsonb(l) order by seq desc) from team_log l where l.project=pid and op='report' and (manager or (actor=me and exists(select from team_cases where project=pid and person=l.person and agent=me)))),
 'points',(select coalesce(sum(points),0) from team_log where project=pid and actor=me),
 'messages',(select jsonb_agg(to_jsonb(m) order by id desc) from (select id::text,display_name,message,recipient,created_at from discussion_messages d where room='task:'||pid and (manager or exists(select from team_cases where project=pid and person=d.recipient and agent=me)) order by d.id desc limit 100)m));
end $$;

revoke all on function workspace_private.team_work(text,text,jsonb) from public,authenticated;

create function public.workspace_team(service_key text,req jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform workspace_private.authorize(service_key);
 return workspace_private.team_work(workspace_private.identity(),auth.user_id()::text,req);
end $$;

revoke all on function public.workspace_team(text,jsonb) from public;

grant execute on function public.workspace_team(text,jsonb) to authenticated;
