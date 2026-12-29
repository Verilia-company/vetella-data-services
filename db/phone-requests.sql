-- Phone number requests for contributors who have none. Apply once as database owner.
-- The server calls this from scheduled and request-triggered follow-up runs. It returns the
-- contributors due for their next email and records the round first, so a run on another
-- server cannot send it again. Rounds: 07:30 EAT on 30 Dec 2026, then 2, 5 and 9 days later,
-- each sent only between 07:30 and 20:00 EAT. Saving a phone number stops the emails.
create or replace function public.workspace_phone_requests_claim(service_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  start timestamptz:='2026-12-30 04:30+00';
  offsets int[]:=array[0,2,5,9];
  local_time time:=(now() at time zone 'Africa/Kampala')::time;
  claimed jsonb;
begin
  perform workspace_private.authorize(service_key);
  if now()<start or local_time<'07:30' or local_time>='20:00' then return '[]'::jsonb; end if;
  perform 1 from workspace_private.control for update;
  with due as (
    select p.id email,coalesce(nullif(btrim(p.body->>'name'),''),nullif(btrim(a.name),''),p.id) name,
      coalesce((r.body->>'sent')::int,0) sent
    from workspace_private.records p
    join workspace_private.ops_active a on a.email=p.id
    left join workspace_private.records r on r.kind='phoneRequest' and r.id=p.id
    where p.kind='profile' and p.body->>'role'='contributor'
      and coalesce(btrim(p.body->>'phone'),'')!~'^\+[1-9][0-9]{6,14}$'
      and coalesce((r.body->>'sent')::int,0)<array_length(offsets,1)
      and now()>=start+make_interval(days=>offsets[coalesce((r.body->>'sent')::int,0)+1])
      and (r.id is null or (r.body->>'last')::timestamptz<now()-interval '20 hours')
    order by p.id limit 90
  ), saved as (
    insert into workspace_private.records(kind,id,owner_email,body)
    select 'phoneRequest',email,email,jsonb_build_object('sent',sent+1,'last',now()) from due
    on conflict(kind,id) do update set owner_email=excluded.owner_email,body=excluded.body
    returning id
  )
  select coalesce(jsonb_agg(jsonb_build_object('email',d.email,'name',d.name,'stage',d.sent+1)),'[]'::jsonb)
    into claimed from due d join saved s on s.id=d.email;
  if jsonb_array_length(claimed)>0 then update workspace_private.control set revision=revision+1; end if;
  return claimed;
end $$;
revoke all on function public.workspace_phone_requests_claim(text) from public;
grant execute on function public.workspace_phone_requests_claim(text) to anonymous,authenticated;
notify pgrst,'reload schema';
