create schema if not exists workspace_private;
revoke all on schema workspace_private from public, anonymous, authenticated;
create table if not exists workspace_private.control(
 singleton boolean primary key check(singleton), key_hash text not null, revision bigint not null default 0
);
create table if not exists workspace_private.records(
 kind text not null, id text not null, owner_email text not null default '', body jsonb not null,
 primary key(kind,id)
);
create index if not exists workspace_owner on workspace_private.records(owner_email,kind);
create table if not exists workspace_private.enquiry_limit(
 fingerprint text primary key, bucket timestamptz not null, hits integer not null
);
create or replace function workspace_private.authorize(service_key text) returns void
 language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select 1 from workspace_private.control where key_hash=encode(sha256(convert_to(service_key,'UTF8')),'hex')) then
 raise insufficient_privilege using message='Service access required'; end if;
end $$;
create or replace function workspace_private.identity() returns text language sql stable security definer set search_path='' as $$
 select lower(u.email) from neon_auth."user" u where u.id::text=auth.user_id()
 and u."emailVerified" and not coalesce(u.banned,false)
$$;
create or replace function public.workspace_load(service_key text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_email text; admin boolean; identity jsonb; paused boolean;
begin
 perform workspace_private.authorize(service_key);
 v_email:=workspace_private.identity();
 admin:=public.studio_access()='admin';
 if v_email is not null then
 select jsonb_build_object('email',v_email,'name',u.name,'id',u.id,'admin',admin)
 into identity from neon_auth."user" u where u.id::text=auth.user_id();
 end if;
 select exists(select 1 from workspace_private.records r where r.kind='paused' and r.id=v_email) into paused;
 return jsonb_build_object('identity',identity,'paused',paused,'revision',(select revision from workspace_private.control),
 'editions',(select coalesce(jsonb_object_agg(id,jsonb_build_object('version',version,'live',live,'draft',case when admin then draft end)),'{}') from studio_private.courses where live is not null or admin),
 'projectStats',(select coalesce(jsonb_object_agg(id,counts),'{}') from (
 select p.id,jsonb_build_array(count(distinct t.id),count(s.id) filter(where s.body->>'status'='Submitted'),count(s.id) filter(where s.body->>'status'='Approved')) as counts
 from workspace_private.records p left join workspace_private.records t on t.kind='task' and t.body->>'projectId'=p.id
 left join workspace_private.records s on s.kind='submission' and s.body->>'task'=t.id
 where p.kind='project' and p.owner_email=v_email and not paused group by p.id) aggregate_rows),
 'rows',(select coalesce(jsonb_agg(jsonb_build_array(kind,id,owner_email,body) order by id),'[]') from workspace_private.records r
 where kind in ('settings','coupon') or (not paused and (admin or owner_email=v_email or
 (kind='task' and body->>'status'='published' and coalesce(body->>'assignee','') in ('',v_email)
 and exists(select 1 from workspace_private.records p where p.kind='profile' and p.id=v_email and p.body->>'role'='contributor'))))));
end $$;
create or replace function public.workspace_commit(service_key text,expected bigint,changes jsonb, fingerprint text default null) returns bigint
language plpgsql security definer set search_path='' as $$
declare current_revision bigint; x jsonb; actor text; n integer;
begin
 perform workspace_private.authorize(service_key);
 select revision into current_revision from workspace_private.control for update;
 if current_revision<>expected then raise exception using errcode='40001',message='Workspace changed'; end if;
 actor:=workspace_private.identity();
 if actor is null and (fingerprint is null or jsonb_array_length(changes)<>1 or changes->0->>0 is distinct from 'enquiry') then
 raise insufficient_privilege using message='Sign in required'; end if;
 if fingerprint is not null then
 insert into workspace_private.enquiry_limit values(fingerprint,date_trunc('hour',now()),1)
 on conflict(fingerprint) do update set bucket=excluded.bucket,hits=case when workspace_private.enquiry_limit.bucket=excluded.bucket then workspace_private.enquiry_limit.hits+1 else 1 end returning hits into n;
 if n>5 then raise exception 'Too many enquiries. Try again in an hour.'; end if;
 end if;
 for x in select value from jsonb_array_elements(changes) loop
 if x->3='null'::jsonb then delete from workspace_private.records where kind=x->>0 and id=x->>1;
 else insert into workspace_private.records(kind,id,owner_email,body) values(x->>0,x->>1,x->>2,x->3)
 on conflict(kind,id) do update set owner_email=excluded.owner_email,body=excluded.body;
 end if;
 end loop;
 update workspace_private.control set revision=revision+1 returning revision into current_revision;
 return current_revision;
end $$;
revoke all on function public.workspace_load(text),public.workspace_commit(text,bigint,jsonb,text) from public;
grant execute on function public.workspace_load(text),public.workspace_commit(text,bigint,jsonb,text) to anonymous,authenticated;
insert into workspace_private.records(kind,id,body) values('task','practice-labels',
 '{"id":"practice-labels","title":"Practice image annotation","description":"Review the example labeling criteria and identify ambiguous cases.","instructions":"Open the checklist and describe two cases you would escalate to a reviewer.","url":"/resources/annotation-checklist","status":"published","skill":"Image annotation","reward":0}'::jsonb) on conflict do nothing;
notify pgrst,'reload schema';
