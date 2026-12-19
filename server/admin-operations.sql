begin;
create table if not exists workspace_private.delivery_log(
 message_id text primary key, recipient text not null, subject text not null,
 status text not null, reason text, sent timestamptz not null, updated timestamptz not null
);
alter table workspace_private.delivery_log add column if not exists is_test boolean not null default false;
create index if not exists delivery_recent on workspace_private.delivery_log(sent desc);
revoke all on workspace_private.delivery_log from public,anonymous,authenticated;
create or replace function public.workspace_mail_event(service_key text, item jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 perform workspace_private.authorize(service_key);
 if item->>'status' not in ('accepted','sent','delivery_delayed','delivered','failed','bounced','complained','suppressed','unknown') then raise exception 'Invalid state'; end if;
 insert into workspace_private.delivery_log as existing(message_id,recipient,subject,status,reason,sent,updated)
 values(left(item->>'id',140),left(item->>'recipient',320),left(item->>'subject',240),item->>'status',left(item->>'reason',250),
 (item->>'sent')::timestamptz,(item->>'updated')::timestamptz)
 on conflict(message_id) do update set status=excluded.status,reason=excluded.reason,
 sent=least(existing.sent,excluded.sent),updated=excluded.updated
 where excluded.status<>'accepted' and
 (existing.status='accepted' or (excluded.updated>=existing.updated and
 case when existing.status in ('failed','bounced','suppressed','complained') then excluded.status='complained'
      when existing.status='delivered' then excluded.status in ('bounced','complained')
      when existing.status='delivery_delayed' then excluded.status<>'sent'
      else true end));
 return true;
end $$;
create or replace function public.workspace_mail_history(service_key text, cursor_at timestamptz default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform workspace_private.authorize(service_key);
 perform studio_private.require_admin();
 return (select coalesce(jsonb_agg(to_jsonb(r) order by r.sent desc),'[]'::jsonb) from
 (select * from workspace_private.delivery_log where cursor_at is null or sent<cursor_at order by sent desc limit 500) r);
end $$;
-- Direct promotions are bound to the verified identity. Existing invitations keep the Google check.
alter table studio_private.admins add column if not exists promoted_user_id text;
create or replace function studio_private.identity() returns text language sql stable security definer set search_path='' as $$
 select lower(u.email) from neon_auth."user" u
 left join studio_private.admins a on a.email=lower(u.email)
 where u.id::text=auth.user_id() and u."emailVerified" and not coalesce(u.banned,false)
 and case when a.promoted_user_id is not null then a.promoted_user_id=u.id::text and a.accepted
 else exists(select 1 from neon_auth.account n where n."userId"=u.id and n."providerId"='google') end
$$;
create or replace function public.workspace_promotions(service_key text, target_email text, target_id text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor text; granted text;
begin
 perform workspace_private.authorize(service_key);
 actor:=studio_private.require_admin();
 if target_email is not null then
   if target_email=actor then raise insufficient_privilege; end if;
   perform 1 from workspace_private.control for update;
   insert into studio_private.admins as existing(email,accepted,invited_by,invited_at,promoted_user_id)
   select lower(u.email),true,actor,now(),u.id::text from neon_auth."user" u
   join workspace_private.records p on p.kind='profile' and p.id=lower(u.email) and p.body->>'role' in ('client','contributor')
   where lower(u.email)=target_email and u.id::text=target_id and u."emailVerified" and not coalesce(u.banned,false)
   and not exists(select from workspace_private.records where kind='paused' and id=target_email)
   on conflict(email) do update set accepted=true,invited_by=actor,invited_at=now(),promoted_user_id=excluded.promoted_user_id
   where not existing.accepted returning email into granted;
   if granted is null then raise exception 'Account is no longer eligible'; end if;
   update workspace_private.control set revision=revision+1;
   return jsonb_build_object('promoted',granted);
 end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('email',p.id,'name',p.body->>'name','role',p.body->>'role','id',u.id,
 'admin',coalesce(a.accepted,false),'eligible',coalesce(u."emailVerified",false) and not coalesce(u.banned,false) and not coalesce(a.accepted,false)
 and not exists(select from workspace_private.records where kind='paused' and id=p.id)) order by p.id),'[]'::jsonb)
 from workspace_private.records p left join neon_auth."user" u on lower(u.email)=p.id left join studio_private.admins a on a.email=p.id
 where p.kind='profile' and p.body->>'role' in ('client','contributor'));
end $$;
revoke all on function public.workspace_promotions(text,text,text),public.workspace_mail_history(text,timestamptz),public.workspace_mail_event(text,jsonb) from public,anonymous,authenticated;
grant execute on function public.workspace_promotions(text,text,text),public.workspace_mail_history(text,timestamptz) to authenticated;
grant execute on function public.workspace_mail_event(text,jsonb) to anonymous;
notify pgrst,'reload schema';
commit;
