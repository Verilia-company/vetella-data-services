create table if not exists workspace_private.push_devices (
  id uuid primary key default gen_random_uuid(),
  endpoint text not null unique check(char_length(endpoint) <= 1500),
  owner_email text not null,
  keys jsonb not null,
  updated_at timestamptz not null default now(),
  last_test timestamptz
);
create index if not exists workspace_push_owner on workspace_private.push_devices(owner_email, updated_at desc);
revoke all on workspace_private.push_devices from public, anonymous, authenticated;

-- Daily delivery counts, kept for a year. No member details.
create table if not exists workspace_private.push_stats (
  day date primary key,
  sent integer not null default 0,
  failed integer not null default 0,
  expired integer not null default 0,
  opened integer not null default 0
);
revoke all on workspace_private.push_stats from public, anonymous, authenticated;

create or replace function public.workspace_push_device(service_key text, operation text, device_endpoint text, device_keys jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare email text; device workspace_private.push_devices%rowtype;
begin
  perform workspace_private.authorize(service_key);
  email:=workspace_private.identity();
  if email is null then raise insufficient_privilege; end if;

  if operation='disable' then
    delete from workspace_private.push_devices where owner_email=email and endpoint=device_endpoint;
    return jsonb_build_object('enabled',false);
  end if;

  if exists(select 1 from workspace_private.records where kind='paused' and id=email)
     or not (public.studio_access()='admin' or exists(select 1 from workspace_private.records
          where kind='profile' and id=email and body->>'role' in ('contributor','client')))
  then raise insufficient_privilege; end if;

  if operation='status' then
    return jsonb_build_object('enabled',exists(select 1 from workspace_private.push_devices
      where owner_email=email and endpoint=device_endpoint));
  end if;

  if operation='enable' then
    if device_endpoint is null or device_keys is null then raise invalid_parameter_value; end if;
    perform pg_advisory_xact_lock(hashtext('workspace-push:'||email));
    insert into workspace_private.push_devices as saved(endpoint,owner_email,keys)
      values(device_endpoint,email,device_keys)
    on conflict(endpoint) do update set
      id=case when saved.owner_email=email and saved.keys=device_keys then saved.id else excluded.id end,
      owner_email=email,keys=device_keys,updated_at=now();
    delete from workspace_private.push_devices where id in (
      select id from workspace_private.push_devices where owner_email=email order by updated_at desc,id offset 8
    );
    -- The workspace re-saves active devices at least weekly, so a device unseen for 90 days is gone.
    delete from workspace_private.push_devices where updated_at<now()-interval '90 days';
    return jsonb_build_object('enabled',true);
  end if;

  if operation='test' then
    update workspace_private.push_devices set last_test=now()
      where owner_email=email and endpoint=device_endpoint
        and (last_test is null or last_test<=now()-interval '30 seconds')
      returning * into device;
    if not found then
      return jsonb_build_object('status',case when exists(
        select 1 from workspace_private.push_devices where owner_email=email and endpoint=device_endpoint
      ) then 'wait' else 'disabled' end);
    end if;
    return jsonb_build_object('status','ready','deviceId',device.id,
      'subscription',jsonb_build_object('endpoint',device.endpoint,'keys',device.keys));
  end if;
  raise invalid_parameter_value;
end $$;

-- Devices that should receive these notices. Callers check access first.
create or replace function workspace_private.push_targets(notice_ids text[])
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if coalesce(cardinality(notice_ids),0)>500 then raise invalid_parameter_value; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id',n.id,'deviceId',d.id,
      'subscription',jsonb_build_object('endpoint',d.endpoint,'keys',d.keys),
      'title',n.body->>'title','detail',n.body->>'detail','link',n.body->>'link','tab',n.body->>'tab'))
    from workspace_private.records n
    join workspace_private.push_devices d on n.owner_email=d.owner_email or n.owner_email=''
    join neon_auth."user" u on lower(u.email)=d.owner_email and u."emailVerified" and not coalesce(u.banned,false)
    left join workspace_private.records prefs on prefs.kind='staffProfile' and prefs.id=d.owner_email
    where n.kind='notification' and n.id=any(notice_ids)
    and not exists(select 1 from workspace_private.records where kind='paused' and id=d.owner_email)
    and (case when n.owner_email='' then
      exists(select 1 from studio_private.admins a where a.email=d.owner_email and a.accepted)
      and coalesce(prefs.body->>'workspace','')<>'contributor'
      and not coalesce((prefs.body->'muted') ? (n.body->>'tab'),false)
    else
      not exists(select 1 from studio_private.admins a where a.email=d.owner_email and a.accepted)
      or prefs.body->>'workspace'='contributor' or n.body->>'tab'='profile'
    end)
  ),'[]'::jsonb);
end $$;
revoke all on function workspace_private.push_targets(text[]) from public,anonymous,authenticated;

create or replace function public.workspace_push_targets(service_key text, notice_ids text[])
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform workspace_private.authorize(service_key);
  if workspace_private.identity() is null then raise insufficient_privilege; end if;
  return workspace_private.push_targets(notice_ids);
end $$;

create or replace function public.workspace_push_retire(service_key text, device_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  perform workspace_private.authorize(service_key);
  if workspace_private.identity() is null then raise insufficient_privilege; end if;
  delete from workspace_private.push_devices where id=device_id;
  return found;
end $$;

-- One call per delivery run: counts the outcome and removes devices the push service reported gone.
create or replace function public.workspace_push_report(service_key text, retired_ids uuid[], sent_count integer, failed_count integer, opened_count integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare today date:=(now() at time zone 'Africa/Kampala')::date; gone integer;
begin
  perform workspace_private.authorize(service_key);
  if coalesce(cardinality(retired_ids),0)>1000 or least(sent_count,failed_count,opened_count)<0
     or greatest(sent_count,failed_count,opened_count)>10000 or opened_count>1 then raise invalid_parameter_value; end if;
  if opened_count=1 and workspace_private.identity() is null then raise insufficient_privilege; end if;
  delete from workspace_private.push_devices where id=any(retired_ids);
  get diagnostics gone=row_count;
  insert into workspace_private.push_stats as s(day,sent,failed,expired,opened)
    values(today,sent_count,failed_count,gone,opened_count)
  on conflict(day) do update set sent=s.sent+excluded.sent,failed=s.failed+excluded.failed,
    expired=s.expired+excluded.expired,opened=s.opened+excluded.opened;
  if random()<0.02 then delete from workspace_private.push_stats where day<today-365; end if;
  return true;
end $$;

create or replace function public.workspace_push_summary(service_key text, period_days integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare today date:=(now() at time zone 'Africa/Kampala')::date;
begin
  perform workspace_private.authorize(service_key);
  if public.studio_access() is distinct from 'admin' or period_days not in (1,7,30,90) then raise insufficient_privilege; end if;
  return (select jsonb_build_object('sent',coalesce(sum(sent),0),'failed',coalesce(sum(failed),0),
      'expired',coalesce(sum(expired),0),'opened',coalesce(sum(opened),0),
      'devices',(select count(*) from workspace_private.push_devices),
      'people',(select count(distinct owner_email) from workspace_private.push_devices))
    from workspace_private.push_stats where day>today-period_days);
end $$;

revoke all on function public.workspace_push_report(text,uuid[],integer,integer,integer),
  public.workspace_push_summary(text,integer) from public,anonymous,authenticated;
-- The payment follow-up job runs without a signed-in user, so it reports as the anonymous role.
grant execute on function public.workspace_push_report(text,uuid[],integer,integer,integer) to anonymous,authenticated;
grant execute on function public.workspace_push_summary(text,integer) to authenticated;

revoke all on function public.workspace_push_device(text,text,text,jsonb),
  public.workspace_push_targets(text,text[]),public.workspace_push_retire(text,uuid) from public,anonymous,authenticated;
grant execute on function public.workspace_push_device(text,text,text,jsonb),
  public.workspace_push_targets(text,text[]),public.workspace_push_retire(text,uuid) to authenticated;

notify pgrst,'reload schema';
