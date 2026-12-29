-- Disposable database only. Run from tests/ with psql -v ON_ERROR_STOP=1 -f project-team-isolated.sql
begin;
create schema workspace_private; create schema neon_auth; create schema studio_private;create schema auth;create role authenticated;
create table neon_auth."user"(id text, email text, "emailVerified" boolean,banned boolean);
create table studio_private.admins(email text,accepted boolean);
create table workspace_private.control(revision bigint);
insert into workspace_private.control values(1);
create table workspace_private.records(kind text,id text,owner_email text,body jsonb, primary key(kind,id));
create table workspace_private.discussion_messages(id bigint generated always as identity, room text,author text,display_name text,admin_author boolean,recipient text,message text,created_at timestamptz default now());
insert into workspace_private.records values('task','true-face-2026','','{"title":"Project"}');
insert into workspace_private.records select 'started',i::text,i||'@example.invalid','"true-face-2026"'::jsonb from generate_series(1,9)i;
insert into neon_auth."user" values('boss','owner@example.invalid',true,false);
insert into studio_private.admins values('owner@example.invalid',true);
set local vetella.team_owner_email='owner@example.invalid';
\ir ../server/project-team.sql
do $test$
declare res jsonb;boss text;pid text:='true-face-2026'; sample text;
begin
select uid into strict boss from workspace_private.team_owner;
if workspace_private.team_work('fake@example.invalid','fake','{}')<>'{}'::jsonb then raise exception 'invalid role';end if;
begin
insert into workspace_private.team_roles values(pid,'a@example.invalid','a','follow'),(pid,'b@example.invalid','b','follow');
res:=workspace_private.team_work('a@example.invalid','a',jsonb_build_object('project',pid));
if jsonb_array_length(res->'people')<1 or exists(select from jsonb_array_elements(res->'people') x where x->>'agent'<>'a@example.invalid') then raise exception 'allocation';end if;
sample:=res->'people'->0->>'person';
res:=workspace_private.team_work('b@example.invalid','b',jsonb_build_object('project',pid,'op','report','person',sample,'detail','test'));
if not res?'error' then raise exception 'cross team'; end if;
res:=workspace_private.team_work('a@example.invalid','a',jsonb_build_object('project',pid,'op','report','person',sample,'detail','test'));
if res->'reports'->0->>'review' is distinct from 'Pending' then raise exception 'missing report'; end if;
insert into workspace_private.records values('submission','fixture',sample,jsonb_build_object('task',pid,'status','Approved'));
res:=workspace_private.team_work('test@example.invalid',boss,jsonb_build_object('op','confirm','person',sample,'project',pid,'detail',res->'reports'->0->>'seq'));
if res->'reports'->0->>'points' is distinct from '1' then raise exception 'no credit';end if;
res:=workspace_private.team_work('test@example.invalid',boss,'{"op":"create","detail":"Temporary project","description":"test"}');
if not res?'projects' then raise exception 'create';end if;
raise exception sqlstate 'Z0001';
exception when sqlstate 'Z0001' then null;end;
end $test$;
rollback;
