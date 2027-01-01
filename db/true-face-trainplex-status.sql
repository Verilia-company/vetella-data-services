-- TrainPlex status for every True Face sign-up. Apply after true-face-trainplex.sql and project-team.sql. Safe to run again.
-- Anyone without a saved status counts as Not yet joined, with no uploads made and no money earned.
-- Project leads can update everyone. A follow-up admin can update the people assigned to them.
-- Never alters a Vetella submission, approval, balance or referral.
alter table workspace_private.true_face_list add column if not exists id bigint generated always as identity;
alter table workspace_private.true_face_list add column if not exists returned int not null default 0 check(returned between 0 and 9999);
alter table workspace_private.true_face_list drop constraint if exists true_face_list_pkey;
alter table workspace_private.true_face_list add constraint true_face_list_pkey primary key(id);
alter table workspace_private.true_face_list alter column trainer drop not null;
alter table workspace_private.true_face_list drop constraint if exists true_face_list_trainer_key;
alter table workspace_private.true_face_list add constraint true_face_list_trainer_key unique(trainer);
-- TrainPlex shows a short participant number to vendors and a longer ID with letters to contributors.
alter table workspace_private.true_face_list drop constraint if exists true_face_list_trainer_check;
alter table workspace_private.true_face_list add constraint true_face_list_trainer_check check(trainer ~ '^([A-Z]{2,12})?[0-9]{3,14}$');
alter table workspace_private.true_face_list drop constraint if exists true_face_list_known;
alter table workspace_private.true_face_list add constraint true_face_list_known check(trainer is not null or member is not null);
alter table workspace_private.true_face_list drop constraint if exists true_face_list_stage_check;
update workspace_private.true_face_list set stage='Sent to QC' where stage in ('With QC','Accepted');
alter table workspace_private.true_face_list add constraint true_face_list_stage_check check(stage in
 ('Not yet joined','Not started','In progress','Awaiting review','Sent to QC','Sent back','Approved & paid','Rejected'));
alter table workspace_private.true_face_list drop constraint if exists true_face_list_member_fkey;
alter table workspace_private.true_face_list add constraint true_face_list_member_fkey foreign key(member) references neon_auth."user"(id) on delete cascade;
alter table workspace_private.true_face_changes add column if not exists entry bigint;
alter table workspace_private.true_face_changes drop constraint if exists true_face_changes_pkey;
alter table workspace_private.true_face_changes alter column trainer drop not null;
create unique index if not exists true_face_changes_entry on workspace_private.true_face_changes(entry,version);

-- Save one status. own: find the entry by contributor first, otherwise by TrainPlex number.
create or replace function workspace_private.plex_save(me uuid, r jsonb, own boolean) returns void language plpgsql set search_path='' as $$
declare o workspace_private.true_face_list%rowtype; num text:=nullif(r->>'trainer',''); who uuid:=(r->>'member')::uuid;
 kept boolean:=coalesce((r->>'active')::boolean,true); blank boolean:=r->>'stage' in ('Not yet joined','Not started');
 today date:=(now() at time zone 'Africa/Kampala')::date; seen date; entry_id bigint; v int;
begin
 perform pg_advisory_xact_lock(209436302);
 if not own and num is not null then select * into o from workspace_private.true_face_list where trainer=num; end if;
 if o.id is null and who is not null then select * into o from workspace_private.true_face_list where member=who; end if;
 if (r->>'version')::int is distinct from coalesce(o.version,0) then raise serialization_failure; end if;
 if who is not null and not exists(select from workspace_private.ops_progress p where p.task='true-face-2026' and p.member=who and not p.withdrawn) then raise exception 'member'; end if;
 seen:=coalesce((r->>'observed')::date,today);
 if seen>today or seen<o.observed then raise exception 'date'; end if;
 v:=coalesce(o.version,0)+1;
 if o.id is null then
   insert into workspace_private.true_face_list(trainer,label,member,stage,selfies,poses,historical,returned,worked,observed,active,version,editor)
   values(num,btrim(r->>'label'),who,r->>'stage',0,0,0,0,null,seen,kept,v,me) returning id into entry_id;
 else entry_id:=o.id; end if;
 update workspace_private.true_face_list set trainer=num,label=btrim(r->>'label'),member=case when kept then who end,stage=r->>'stage',
   selfies=case when blank then 0 else (r->>'selfies')::int end,poses=case when blank then 0 else (r->>'poses')::int end,
   historical=case when blank then 0 else (r->>'historical')::int end,returned=case when blank then 0 else coalesce((r->>'returned')::int,0) end,
   worked=case when r->>'stage'<>'Not yet joined' then (r->>'worked')::date end,observed=seen,active=kept,version=v,editor=me,updated=now() where id=entry_id;
 insert into workspace_private.true_face_changes(entry,trainer,version,editor,member,stage,active,observed,photos)
   select id,trainer,version,editor,member,stage,active,observed,selfies+poses+historical from workspace_private.true_face_list where id=entry_id;
end $$;

-- Saved statuses this person may see, by contributor: everyone for a lead, their own people for a follow-up admin.
create or replace function workspace_private.plex_seen(me uuid, every boolean) returns jsonb language sql stable set search_path='' as $$
 select coalesce(jsonb_object_agg(p.member,jsonb_strip_nulls(jsonb_build_object('claim',c.trainer)||case when l.id is null then '{}' else
   jsonb_build_object('trainer',l.trainer,'stage',l.stage,'selfies',l.selfies,'poses',l.poses,'historical',l.historical,'returned',l.returned,
     'worked',l.worked,'observed',l.observed,'version',l.version,'updated',l.updated,'by',a.name) end)) filter(where l.id is not null or c.member is not null),'{}')
 from workspace_private.ops_progress p left join workspace_private.true_face_list l on l.member=p.member and l.active
   left join workspace_private.true_face_claims c on c.member=p.member left join workspace_private.ops_active a on a.uid=l.editor
 where p.task='true-face-2026' and not p.withdrawn and (every or p.agent=me)
$$;
revoke all on function workspace_private.plex_save(uuid,jsonb,boolean),workspace_private.plex_seen(uuid,boolean) from public;

create or replace function public.workspace_trainplex(service_key text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 me uuid; actor text; operation text:=payload->>'op'; pid constant text:='true-face-2026'; who uuid;
 manager boolean; summary jsonb; r jsonb;
begin
 perform workspace_private.authorize(service_key);
 me:=auth.user_id()::uuid;
 select email into actor from workspace_private.ops_active where uid=me;
 if actor is null or payload->>'project' is distinct from pid then raise insufficient_privilege;end if;
 manager:=coalesce(workspace_private.ops_owner(me)
    or (coalesce(public.studio_access()='admin',false) and not workspace_private.contributing(actor))
    or exists(select from workspace_private.ops_staff s where s.uid=me and s.task=pid and s.position='project'),false);
 if operation in ('plex-mine','plex-claim') then
   if workspace_private.discussion_room(pid,actor,false) is distinct from 'task:'||pid then raise insufficient_privilege;end if;
   -- An ID suggestion never grants access and does not reveal whether that ID exists.
   if operation='plex-claim' then
     insert into workspace_private.true_face_claims(member,trainer) values(me,payload->>'trainer')
       on conflict(member) do update set trainer=excluded.trainer,updated=now();
   end if;
 elsif operation='plex-set' then
   who:=(payload->>'member')::uuid;
   if not manager and not exists(select from workspace_private.ops_progress p join workspace_private.ops_staff s on s.task=p.task and s.uid=me and s.position='follow'
      where p.task=pid and p.member=who and p.agent=me) then raise insufficient_privilege; end if;
   perform workspace_private.plex_save(me,payload||jsonb_build_object('label',left(coalesce((select l.label from workspace_private.true_face_list l where l.member=who),
     (select nullif(btrim(p.name),'') from workspace_private.ops_progress p where p.task=pid and p.member=who),'Contributor'),100)),true);
   return jsonb_build_object('row',workspace_private.plex_seen(me,manager)->(who::text));
 elsif operation in ('plex-list','plex-publish') then
   if not manager then raise insufficient_privilege; end if;
   if operation='plex-publish' then
     if jsonb_typeof(payload->'rows') is distinct from 'array' or jsonb_array_length(payload->'rows') not between 1 and 200 then raise invalid_parameter_value;end if;
     for r in select value from jsonb_array_elements(payload->'rows') loop perform workspace_private.plex_save(me,r,false); end loop;
   end if;
 else raise invalid_parameter_value;
 end if;
 select jsonb_build_object('people',(select count(*) from workspace_private.ops_progress p where p.task=pid and not p.withdrawn),
   'total',coalesce(sum(n),0),'photos',coalesce(sum(photos),0),'stages',coalesce(jsonb_object_agg(stage,n),'{}'),'latest',max(latest)) into summary
 from (select stage,count(*) n,sum(selfies+poses+historical) photos,max(observed) latest
   from workspace_private.true_face_list where active and stage<>'Not yet joined' group by stage) s;
 if operation in ('plex-mine','plex-claim') then
   return jsonb_build_object('summary',summary,'claim',(select trainer from workspace_private.true_face_claims where member=me),
     'row',(select jsonb_build_object('trainer',trainer,'stage',stage,'selfies',selfies,'poses',poses,'historical',historical,'returned',returned,
       'worked',worked,'observed',observed,'updated',updated) from workspace_private.true_face_list where member=me and active));
 end if;
 return jsonb_build_object('summary',summary,'status',workspace_private.plex_seen(me,true),
   'loose',coalesce((select jsonb_agg(to_jsonb(t)-'editor' order by t.label) from workspace_private.true_face_list t where t.active and t.member is null),'[]'),
   'people',coalesce((select jsonb_agg(jsonb_build_object('id',p.member,'name',p.name,'email',p.email,'stage',p.stage,'admin',a.name) order by p.name)
     from workspace_private.ops_progress p left join workspace_private.ops_active a on a.uid=p.agent where p.task=pid and not p.withdrawn),'[]'));
end
$fn$;
revoke all on function public.workspace_trainplex(text,jsonb) from public, anonymous;
grant execute on function public.workspace_trainplex(text,jsonb) to authenticated;

-- Show the status on each person in project operations.
do $patch$
declare routine regprocedure:='public.workspace_operations(text,jsonb)'::regprocedure; old text; src text;
begin
 old:=pg_get_functiondef(routine);
 if position('plex_seen' in old)>0 then return; end if;
 src:=replace(old,$a$   insert into workspace_private.ops_seen values(payload->>'project',me,now())$a$,$b$   if payload->>'project'='true-face-2026' then
     result:=result||jsonb_build_object('plex',workspace_private.plex_seen(me,workspace_private.ops_owner(me) or exists(select from workspace_private.ops_team s where s.task='true-face-2026' and s.uid=me and s.position='project')));
   end if;
   insert into workspace_private.ops_seen values(payload->>'project',me,now())$b$);
 if src=old then raise exception 'Check workspace_operations before applying'; end if;
 execute src;
end $patch$;
notify pgrst,'reload schema';
