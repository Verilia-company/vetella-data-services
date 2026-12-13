-- Only the workspace server may resolve recipients. Never include this list in a snapshot.
create or replace function public.workspace_sale_recipients(service_key text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform workspace_private.authorize(service_key);
  if workspace_private.identity() is null then
    raise insufficient_privilege using message='Sign in required';
  end if;
  return (select coalesce(jsonb_agg(a.email order by a.email),'[]'::jsonb)
    from studio_private.admins a where a.accepted
      and exists(select 1 from neon_auth."user" u where lower(u.email)=a.email
        and u."emailVerified" and not coalesce(u.banned,false))
      and not exists(select 1 from workspace_private.records r where r.id=a.email and
        (r.kind='paused' or (r.kind='staffProfile' and r.body->'muted' ? 'orders'))));
end $$;
revoke all on function public.workspace_sale_recipients(text) from public,anonymous,authenticated;
grant execute on function public.workspace_sale_recipients(text) to authenticated;
