create or replace function studio_private.require_admin() returns text language plpgsql stable security definer set search_path='' as $$
declare who text:=studio_private.identity();
begin
 if not exists(select 1 from studio_private.admins a where a.email=who and a.accepted)
 or exists(select 1 from workspace_private.records r where r.kind='paused' and r.id=who) then
 raise insufficient_privilege using message='Active administrator access required'; end if;
 return who;
end $$;
-- Full curriculum documents, including answer keys, are for the editor only.
create or replace function public.studio_editions(editing boolean default false) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform studio_private.require_admin();
 return (select coalesce(jsonb_object_agg(id,jsonb_build_object('version',version,'live',live,'publishedAt',published_at,'draft',case when editing then draft end)),'{}'::jsonb)
 from studio_private.courses where editing or live is not null);
end $$;
revoke execute on function public.studio_editions(boolean) from anonymous;
notify pgrst,'reload schema';
