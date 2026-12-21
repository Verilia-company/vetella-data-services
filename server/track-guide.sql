begin;
create table if not exists workspace_private.guide_requests (
 source bigint primary key, actor text not null, started timestamptz default clock_timestamp(), answered boolean default false
);
create index if not exists guide_started on workspace_private.guide_requests(started);
create or replace function public.workspace_track_guide(service_key text,task_id text,source_id text,answer text)
returns boolean language plpgsql security definer set search_path='' as $$
declare
 who text;
 channel text;
begin
 perform workspace_private.authorize(service_key);
 who:=workspace_private.identity();
 if task_id is null or task_id not in ('@community','@track:language','@track:video','@track:annotation','@track:evaluation') then return false; end if;
 channel:=workspace_private.discussion_room(task_id,who,coalesce(public.studio_access()='admin',false) and not workspace_private.contributing(who));
 if channel is null or not exists(select 1 from workspace_private.discussion_messages m
  where m.id=source_id::bigint and m.author=who and m.room=channel and m.recipient is null
  and m.created_at>now()-interval '2 minutes' and m.message ~* '^@(guide|groq)([[:space:]]|$)') then return false; end if;
 if answer is null then
   perform pg_catalog.pg_advisory_xact_lock(27419439);
   delete from workspace_private.guide_requests where started<now()-interval '2 days';
   if exists(select 1 from workspace_private.guide_requests g where g.actor=who and started>clock_timestamp()-interval '15 seconds')
    or (select count(*) from workspace_private.guide_requests where started>clock_timestamp()-interval '1 day')>=500 then return false; end if;
   insert into workspace_private.guide_requests(source,actor) values(source_id::bigint,who) on conflict do nothing;
   return found;
 end if;
 update workspace_private.guide_requests g set answered=true where source=source_id::bigint and g.actor=who and not answered;
 if not found then return false; end if;
 insert into workspace_private.discussion_messages(room,author,display_name,admin_author,parent_id,message)
 values(channel,'@guide','Vetella Guide · Automated',false,source_id::bigint,answer);
 return true;
end $$;
revoke all on function public.workspace_track_guide(text,text,text,text) from public;
grant execute on function public.workspace_track_guide(text,text,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
