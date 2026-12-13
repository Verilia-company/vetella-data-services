create table if not exists workspace_private.activity (
 actor text not null, day date not null, event text not null,
 latest timestamptz not null default now(), hits integer not null default 1,
 primary key(day,actor,event)
);

revoke all on workspace_private.activity from public,anonymous,authenticated;

create or replace function public.workspace_activity(service_key text, activity_name text, period_days integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor_email text; today date := (now() at time zone 'Africa/Kampala')::date;
begin
 perform workspace_private.authorize(service_key);
 actor_email:=workspace_private.identity();
 if actor_email is null or exists(select 1 from workspace_private.records where kind='paused' and id=actor_email)
 then raise insufficient_privilege; end if;
 if activity_name is not null then
   if activity_name not in ('workspace opened','task started','application sent','work submitted','course progress saved','profile updated','status updated','referral created','certificate requested','onboarding completed') then raise invalid_parameter_value; end if;
   insert into workspace_private.activity as a(actor,day,event) values(actor_email,today,activity_name)
     on conflict(day,actor,event) do update set hits=a.hits+1,latest=now();
   if random()<0.02 then delete from workspace_private.activity where day<=today-90; end if;
   return 'true'::jsonb;
 end if;
 if public.studio_access() is distinct from 'admin' or period_days is null or period_days not in (1,7,30,90)
 then raise insufficient_privilege; end if;
 return jsonb_build_object(
 'activity',coalesce((select jsonb_agg(jsonb_build_array(actor,event,latest,hits) order by latest desc)
 from workspace_private.activity where day>today-period_days),'[]'::jsonb),
 'accounts',coalesce((select jsonb_agg(jsonb_build_array(lower(u.email),u."createdAt",s.recent,s.sessions))
 from neon_auth."user" u left join (
 select "userId",max("createdAt") recent,count(*) filter(where ("createdAt" at time zone 'Africa/Kampala')::date>today-period_days) sessions
 from neon_auth.session group by "userId") s on s."userId"=u.id where u."emailVerified"),'[]'::jsonb));
end $$;

revoke all on function public.workspace_activity(text,text,integer) from public,anonymous,authenticated;

grant execute on function public.workspace_activity(text,text,integer) to authenticated;

notify pgrst, 'reload schema';
