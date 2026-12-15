create table if not exists workspace_private.navigation_visits (
 actor text not null,
 session_id uuid not null,
 visit_number integer not null check(visit_number between 1 and 1000),
 path text not null,
 visited_at timestamptz not null default now(),
 standalone boolean not null,
 primary key(actor,session_id,visit_number)
);
create index if not exists navigation_by_actor on workspace_private.navigation_visits(actor,visited_at desc);
create index if not exists navigation_retention on workspace_private.navigation_visits(visited_at);

create table if not exists workspace_private.pwa_usage (
 actor text primary key,
 installed_at timestamptz,
 opened_at timestamptz
);

revoke all on workspace_private.navigation_visits,workspace_private.pwa_usage from public,anonymous,authenticated;

create or replace function public.workspace_record_navigation(
 service_key text, navigation_id uuid, visit_number integer, page_path text, standalone_mode boolean
) returns boolean language plpgsql security definer set search_path='' as $$
declare actor_email text;
begin
 perform workspace_private.authorize(service_key);
 actor_email:=workspace_private.identity();
 if actor_email is null
   or not exists(select 1 from workspace_private.records where kind='profile' and id=actor_email and body->>'role'='contributor')
   or exists(select 1 from workspace_private.records where kind='paused' and id=actor_email)
   or (public.studio_access()='admin' and not exists(
      select 1 from workspace_private.records where kind='staffProfile' and id=actor_email and body->>'workspace'='contributor'))
 then return false; end if;

 if navigation_id is null or visit_number is null or visit_number not between 1 and 1000
    or standalone_mode is null or (page_path is not null and page_path !~ '^/([a-z0-9-]{1,64}(/[a-z0-9-]{1,64})?)?$')
 then raise invalid_parameter_value; end if;

 if page_path is not null then
   insert into workspace_private.navigation_visits(actor,session_id,visit_number,path,standalone)
   values(actor_email,navigation_id,visit_number,page_path,standalone_mode)
   on conflict do nothing;
 end if;

 if page_path is null or standalone_mode then
   insert into workspace_private.pwa_usage as usage(actor,installed_at,opened_at)
   values(actor_email,case when page_path is null then now() end,case when standalone_mode then now() end)
   on conflict(actor) do update set
      installed_at=coalesce(usage.installed_at,excluded.installed_at),
      opened_at=coalesce(usage.opened_at,excluded.opened_at)
   where (usage.installed_at is null and excluded.installed_at is not null)
      or (usage.opened_at is null and excluded.opened_at is not null);
 end if;

 if random()<0.02 then
   delete from workspace_private.navigation_visits
   where visited_at<date_trunc('day',now(),'Africa/Kampala')-interval '89 days';
 end if;
 return true;
end $$;

create or replace function public.workspace_navigation_report(
 service_key text, period_days integer, contributor_email text, session_offset integer
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare admin_email text; since timestamptz;
begin
 perform workspace_private.authorize(service_key);
 admin_email:=workspace_private.identity();
 if admin_email is null or public.studio_access() is distinct from 'admin'
   or exists(select 1 from workspace_private.records where kind='paused' and id=admin_email)
   or exists(select 1 from workspace_private.records where kind='staffProfile' and id=admin_email and body->>'workspace'='contributor')
 then raise insufficient_privilege; end if;

 if contributor_email is null then
   return coalesce((select jsonb_agg(jsonb_build_object('email',actor,'installedAt',installed_at,'openedAt',opened_at))
     from workspace_private.pwa_usage
     where exists(select 1 from workspace_private.records where kind='profile' and id=actor and body->>'role'='contributor')), '[]'::jsonb);
 end if;

 if period_days is null or period_days not in (1,7,30,90) or session_offset is null or session_offset<0
 then raise invalid_parameter_value; end if;

 since:=date_trunc('day',now(),'Africa/Kampala')-make_interval(days=>period_days-1);
 return (
   with sessions as (
     select session_id,min(visited_at) earliest,max(visited_at) latest,bool_or(standalone) as app
     from workspace_private.navigation_visits
     where actor=contributor_email and visited_at>=since
     group by session_id order by latest desc,session_id limit 21 offset session_offset
   ),
   pages as (
     select s.*,(
       select jsonb_agg(jsonb_build_object('path',v.path,'at',v.visited_at) order by v.visit_number)
       from workspace_private.navigation_visits v
       where v.actor=contributor_email and v.session_id=s.session_id and v.visited_at>=since
     ) visits
     from sessions s order by latest desc,session_id limit 20
   )
   select jsonb_build_object(
     'sessions',coalesce((select jsonb_agg(jsonb_build_object('id',session_id,'startedAt',earliest,
        'endedAt',latest,'app',app,'visits',visits) order by latest desc,session_id) from pages),'[]'::jsonb),
     'hasMore',(select count(*)>20 from sessions)
   )
 );
end $$;

revoke all on function public.workspace_record_navigation(text,uuid,integer,text,boolean),
  public.workspace_navigation_report(text,integer,text,integer) from public,anonymous,authenticated;
grant execute on function public.workspace_record_navigation(text,uuid,integer,text,boolean),
  public.workspace_navigation_report(text,integer,text,integer) to authenticated;

notify pgrst,'reload schema';
