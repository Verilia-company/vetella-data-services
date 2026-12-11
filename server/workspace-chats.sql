-- Apply after workspace-community.sql. Never send the author email to the browser.
create or replace function public.workspace_chats(service_key text, include_tasks boolean)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor text; staff boolean;
begin
 perform workspace_private.authorize(service_key);
 actor:=workspace_private.identity();
 staff:=coalesce(public.studio_access()='admin',false);
 if workspace_private.discussion_room('@community',actor,staff) is null then
   raise exception using errcode='42501',message='Discussion access required';
 end if;
 return (with eligible as materialized (
   select '@community' as id,'Community' as title,'community' as room
   union all
   select t.id,t.body->>'title',workspace_private.discussion_room(t.id,actor,staff)
     from workspace_private.records t where include_tasks and t.kind='task'
 ), channels as (
   select room, jsonb_agg(jsonb_build_object('id',id,'title',title) order by title,id) tasks
   from eligible where room is not null group by room
 )
 select jsonb_agg(jsonb_build_object(
    'tasks',c.tasks,'project',c.room like 'project:%','date',last_msg.created_at,
    'preview',case when last_msg.recipient is not null then 'Private message'
                   when last_msg.author=actor then 'You · '||left(last_msg.message,100)
                   else last_msg.display_name||' · '||left(last_msg.message,100) end
 ) order by last_msg.id desc nulls last,c.room)
 from channels c left join lateral (
   select m.* from workspace_private.discussion_messages m
   where m.room=c.room and (m.recipient is null or m.recipient=actor or staff)
   order by m.id desc limit 1
 ) last_msg on true);
end $$;
revoke all on function public.workspace_chats(text,boolean) from public,anonymous,authenticated;
grant execute on function public.workspace_chats(text,boolean) to authenticated;
notify pgrst, 'reload schema';
