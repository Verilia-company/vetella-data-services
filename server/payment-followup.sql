-- Payment follow-up runs on the server without a signed-in user.
-- Apply after server/web-push.sql and server/sale-recipients.sql, which define the shared private functions used here.
-- Every function requires the workspace service key. The job can read unfinished orders and the
-- referral records attached to them, and can change only those records and add notices.
create table if not exists workspace_private.followup_runs(
  singleton boolean primary key check(singleton),
  last_run timestamptz not null
);
revoke all on workspace_private.followup_runs from public, anonymous, authenticated;

-- min_interval > 0 claims a run only if the last one started at least that many seconds ago, and returns
-- null otherwise. min_interval = 0 reloads for a retry after a conflicting commit.
create or replace function public.workspace_followup_load(service_key text, min_interval integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare claimed boolean;
begin
  perform workspace_private.authorize(service_key);
  if min_interval is null or min_interval<0 or min_interval>86400 then raise invalid_parameter_value; end if;
  if min_interval>0 then
    insert into workspace_private.followup_runs values(true,now())
    on conflict(singleton) do update set last_run=now()
      where workspace_private.followup_runs.last_run<=now()-make_interval(secs=>min_interval)
    returning true into claimed;
    if claimed is null then return null; end if;
  end if;
  return jsonb_build_object('revision',(select revision from workspace_private.control),
    'rows',(select coalesce(jsonb_agg(jsonb_build_array(r.kind,r.id,r.owner_email,r.body) order by r.kind,r.id),'[]'::jsonb)
      from workspace_private.records r
      where (r.kind='order' and r.body->>'status'='pending') or r.kind='paused'
        or (r.kind='courseInvite' and exists(select 1 from workspace_private.records o
          where o.kind='order' and o.id=r.body->>'order' and o.body->>'status'='pending'))
        or (r.kind='learningReward' and exists(select 1 from workspace_private.records i
          join workspace_private.records o on o.kind='order' and o.id=i.body->>'order' and o.body->>'status'='pending'
          where i.kind='courseInvite' and i.id=r.id))));
end $$;

create or replace function public.workspace_followup_commit(service_key text, expected bigint, changes jsonb)
returns bigint language plpgsql security definer set search_path='' as $$
declare current_revision bigint; x jsonb; record_kind text; existing jsonb;
begin
  perform workspace_private.authorize(service_key);
  if jsonb_typeof(changes) is distinct from 'array' or jsonb_array_length(changes)>500 then raise invalid_parameter_value; end if;
  select revision into current_revision from workspace_private.control for update;
  if current_revision<>expected then raise exception using errcode='40001',message='Workspace changed'; end if;
  for x in select value from jsonb_array_elements(changes) loop
    record_kind:=x->>0;
    select body into existing from workspace_private.records r where r.kind=x->>0 and r.id=x->>1;
    if record_kind='order' then
      -- Only an unfinished order can change, and it is never deleted.
      if existing->>'status' is distinct from 'pending' or x->3='null'::jsonb then raise invalid_parameter_value; end if;
    elsif record_kind='courseInvite' then
      if existing is null then raise invalid_parameter_value; end if;
    elsif record_kind='notification' then
      if existing is not null or x->3='null'::jsonb then raise invalid_parameter_value; end if;
    elsif record_kind is distinct from 'learningReward' then
      raise insufficient_privilege using message='Payment follow-up cannot change this record';
    end if;
    if x->3='null'::jsonb then delete from workspace_private.records r where r.kind=x->>0 and r.id=x->>1;
    else insert into workspace_private.records(kind,id,owner_email,body) values(x->>0,x->>1,x->>2,x->3)
      on conflict(kind,id) do update set owner_email=excluded.owner_email,body=excluded.body;
    end if;
  end loop;
  update workspace_private.control set revision=revision+1 returning revision into current_revision;
  return current_revision;
end $$;

create or replace function public.workspace_followup_push(service_key text, notice_ids text[])
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform workspace_private.authorize(service_key);
  return workspace_private.push_targets(notice_ids);
end $$;

create or replace function public.workspace_followup_sale_recipients(service_key text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform workspace_private.authorize(service_key);
  return workspace_private.sale_recipients();
end $$;

revoke all on function public.workspace_followup_load(text,integer),public.workspace_followup_commit(text,bigint,jsonb),
  public.workspace_followup_push(text,text[]),public.workspace_followup_sale_recipients(text) from public;
grant execute on function public.workspace_followup_load(text,integer),public.workspace_followup_commit(text,bigint,jsonb),
  public.workspace_followup_push(text,text[]),public.workspace_followup_sale_recipients(text) to anonymous,authenticated;

notify pgrst,'reload schema';
