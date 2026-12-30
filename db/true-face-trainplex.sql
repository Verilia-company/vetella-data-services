-- Each row is a single participant in the True Face vendor report.
-- Never alter a Vetella submission, approval, balance or referral here.
create table if not exists workspace_private.true_face_list (
 trainer text primary key check(trainer ~ '^[A-Z]{2,12}[0-9]{3,14}$'),
 label text not null check(length(btrim(label)) between 1 and 100),
 member uuid unique references neon_auth."user"(id) on delete set null,
 stage text not null check(stage in ('Not started','In progress','With QC','Accepted')),
 selfies int not null check(selfies between 0 and 9999),
 poses int not null check(poses between 0 and 9999),
 historical int not null check(historical between 0 and 9999),
 worked date, observed date not null check(worked is null or worked<=observed),
 active boolean not null, version int not null,
 editor uuid not null, updated timestamptz not null default now()
);
create table if not exists workspace_private.true_face_claims (
 member uuid primary key references neon_auth."user"(id) on delete cascade,
 trainer text not null check(trainer ~ '^[A-Z]{2,12}[0-9]{3,14}$'), updated timestamptz not null default now()
);
create table if not exists workspace_private.true_face_changes (
 trainer text not null, version int not null, editor uuid not null, member uuid,
 stage text not null, active boolean not null, observed date not null,
 photos int not null, stamp timestamptz not null default now(), primary key(trainer,version)
);
revoke all on workspace_private.true_face_list, workspace_private.true_face_claims, workspace_private.true_face_changes from public, anonymous, authenticated;

create or replace function public.workspace_trainplex(service_key text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 me uuid; actor text; operation text:=payload->>'op'; pid constant text:='true-face-2026';
 manager boolean; summary jsonb; personal jsonb; r jsonb; picked uuid;
 oldrow workspace_private.true_face_list%rowtype; saved workspace_private.true_face_list%rowtype;
begin
 perform workspace_private.authorize(service_key);
 me:=auth.user_id()::uuid;
 select email into actor from workspace_private.ops_active where uid=me;
 if actor is null or payload->>'project' is distinct from pid then raise insufficient_privilege;end if;
 manager:=workspace_private.ops_owner(me)
    or (coalesce(public.studio_access()='admin',false) and not workspace_private.contributing(actor))
    or exists(select from workspace_private.ops_staff s where s.uid=me and s.task=pid and s.position='project');
 if operation in ('plex-mine','plex-claim') then
   if workspace_private.discussion_room(pid,actor,false) is distinct from 'task:'||pid then raise insufficient_privilege;end if;
   -- An ID suggestion never grants access and does not reveal whether that ID exists.
   if operation='plex-claim' then
     insert into workspace_private.true_face_claims(member,trainer) values(me,payload->>'trainer')
       on conflict(member) do update set trainer=excluded.trainer,updated=now();
   end if;
 elsif operation in ('plex-list','plex-publish') then
   if not coalesce(manager,false) then raise insufficient_privilege; end if;
   if operation='plex-publish' then
     if jsonb_typeof(payload->'rows') is distinct from 'array' or jsonb_array_length(payload->'rows') not between 1 and 200 then raise invalid_parameter_value;end if;
     perform pg_advisory_xact_lock(209436302);
     for r in select value from jsonb_array_elements(payload->'rows') loop
       select * into oldrow from workspace_private.true_face_list where trainer=r->>'trainer';
       if (r->>'version')::int is distinct from coalesce(oldrow.version,0) then raise serialization_failure; end if;
       if (r->>'observed')::date>(now() at time zone 'Africa/Kampala')::date
         or (r->>'observed')::date<oldrow.observed then raise exception 'date'; end if;
       picked:=(r->>'member')::uuid;
       if picked is not null and not exists(
          select from workspace_private.ops_progress p where p.task=pid and p.member=picked
          and not p.withdrawn and workspace_private.discussion_room(pid,p.email,false)='task:'||pid
       ) then raise exception 'member'; end if;
       if picked is not null and (r->>'active')::boolean is not true then raise invalid_parameter_value;end if;
       if picked is not null and oldrow.member is distinct from picked and r->>'verified' is distinct from 'true' then raise exception 'verify';end if;
       insert into workspace_private.true_face_list(trainer,label,member,stage,selfies,poses,historical,worked,observed,active,version,editor)
         values(r->>'trainer',btrim(r->>'label'),picked,r->>'stage',(r->>'selfies')::int,(r->>'poses')::int,
           (r->>'historical')::int,(r->>'worked')::date,(r->>'observed')::date,(r->>'active')::boolean,coalesce(oldrow.version,0)+1,me)
       on conflict(trainer) do update set label=excluded.label,member=excluded.member,stage=excluded.stage,
         selfies=excluded.selfies,poses=excluded.poses,historical=excluded.historical,worked=excluded.worked,observed=excluded.observed,
         active=excluded.active,version=excluded.version,editor=me,updated=now()
       returning * into saved;
       insert into workspace_private.true_face_changes(trainer,version,editor,member,stage,active,observed,photos)
          values(saved.trainer,saved.version,me,saved.member,saved.stage,saved.active,saved.observed,saved.selfies+saved.poses+saved.historical);
     end loop;
   end if;
 else raise invalid_parameter_value;
 end if;
 select jsonb_build_object('total',count(*),'photos',coalesce(sum(selfies+poses+historical),0),
    'accepted',count(*) filter(where stage='Accepted'),'qc',count(*) filter(where stage='With QC'),
    'started',count(*) filter(where stage='In progress'),'waiting',count(*) filter(where stage='Not started'),
    'latest',max(observed),'earliest',min(observed)) into summary
 from workspace_private.true_face_list where active;
 if operation in ('plex-mine','plex-claim') then
   select jsonb_build_object('trainer',trainer,'stage',stage,'selfies',selfies,'poses',poses,
     'historical',historical,'worked',worked,'observed',observed,'updated',updated) into personal
   from workspace_private.true_face_list where member=me and active;
   return jsonb_build_object('summary',summary,'row',personal,'claim',(select trainer from workspace_private.true_face_claims where member=me));
 end if;
 return jsonb_build_object('summary',summary,
   'rows',coalesce((select jsonb_agg((to_jsonb(t)-'editor')||jsonb_build_object('by',a.name) order by t.active desc,t.updated desc,t.trainer)
     from workspace_private.true_face_list t left join workspace_private.ops_active a on a.uid=t.editor),'[]'),
   'people',coalesce((select jsonb_agg(jsonb_build_object('id',p.member,'name',p.name,'email',p.email,'claim',c.trainer) order by p.name)
     from workspace_private.ops_progress p left join workspace_private.true_face_claims c on c.member=p.member
     where p.task=pid and not p.withdrawn and workspace_private.discussion_room(pid,p.email,false)='task:'||pid),'[]'));
end
$fn$;
revoke all on function public.workspace_trainplex(text,jsonb) from public, anonymous;
grant execute on function public.workspace_trainplex(text,jsonb) to authenticated;
notify pgrst, 'reload schema';
