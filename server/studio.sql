create schema if not exists studio_private;
revoke all on schema studio_private from public, authenticated, anonymous;
create table if not exists studio_private.admins(
 email text primary key, accepted boolean not null default false,
 invited_by text, invited_at timestamptz not null default now()
);
create table if not exists studio_private.courses(
 id text primary key, version integer not null, draft jsonb, live jsonb, published_at timestamptz
);
create or replace function studio_private.identity() returns text language sql stable security definer set search_path='' as $$
 select lower(u.email) from neon_auth."user" u
 where u.id::text=auth.user_id() and u."emailVerified" and not coalesce(u.banned,false)
 and exists(select 1 from neon_auth.account a where a."userId"=u.id and a."providerId"='google')
$$;
create or replace function studio_private.require_admin() returns text language plpgsql stable security definer set search_path='' as $$
declare who text:=studio_private.identity();
begin
 if not exists(select 1 from studio_private.admins a where a.email=who and a.accepted) then
 raise insufficient_privilege using message='Course administrator access required'; end if;
 return who;
end $$;
create or replace function public.studio_access() returns text language sql stable security definer set search_path='' as $$
 select coalesce((select case when accepted then 'admin' else 'invited' end from studio_private.admins where email=studio_private.identity()),'viewer')
$$;
create or replace function public.studio_accept() returns boolean language plpgsql security definer set search_path='' as $$
begin
 update studio_private.admins set accepted=true where email=studio_private.identity() and not accepted;
 return found;
end $$;
create or replace function public.studio_invite(address text) returns text language plpgsql security definer set search_path='' as $$
declare who text:=studio_private.require_admin(); target text:=lower(trim(address)); existing boolean;
begin
 if target is null or length(target)>254 or target !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Enter a valid email address'; end if;
 insert into studio_private.admins(email,invited_by) values(target,who) on conflict do nothing;
 select accepted into existing from studio_private.admins where email=target;
 return case when existing then 'already_admin' else 'invited' end;
end $$;
create or replace function public.studio_editions(editing boolean default false) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if editing then perform studio_private.require_admin(); end if;
 return (select coalesce(jsonb_object_agg(id,jsonb_build_object('version',version,'live',live,'publishedAt',published_at,'draft',case when editing then draft end)),'{}'::jsonb)
 from studio_private.courses where editing or live is not null);
end $$;
create or replace function public.studio_save(document jsonb, expected integer, publish boolean) returns int language plpgsql security definer set search_path='' as $$
declare course_id text:=document->>'id'; next_version int;
begin
 perform studio_private.require_admin();
 if course_id is null or course_id !~ '^[a-z0-9][a-z0-9-]{0,99}$' or course_id in ('constructor','prototype') or expected is null or expected<0 or publish is null or jsonb_typeof(document->'lessons') is distinct from 'array' or jsonb_typeof(document->'media') is distinct from 'object' or octet_length(document::text)>2000000 then raise exception 'Invalid course document'; end if;
 if expected=0 then
 insert into studio_private.courses(id,version,draft,live,published_at)
 values(course_id,1,case when not publish then document end,case when publish then document end,case when publish then now() end) on conflict do nothing returning version into next_version;
 else
 update studio_private.courses c set version=c.version+1,draft=case when not publish then document end,live=case when publish then document else c.live end,published_at=case when publish then now() else c.published_at end
 where c.id=course_id and c.version=expected returning c.version into next_version;
 end if;
 if next_version is null then raise exception 'Course changed elsewhere. Reload before saving.'; end if;
 return next_version;
end $$;
revoke all on function public.studio_access(),public.studio_accept(),public.studio_invite(text),public.studio_editions(boolean),public.studio_save(jsonb,integer,boolean) from public,anonymous,authenticated;
grant execute on function public.studio_access(),public.studio_accept(),public.studio_invite(text),public.studio_editions(boolean),public.studio_save(jsonb,integer,boolean) to authenticated;
grant execute on function public.studio_editions(boolean) to anonymous;
notify pgrst,'reload schema';
