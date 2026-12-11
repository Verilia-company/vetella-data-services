-- Apply after workspace.sql. Messages are accessible only through the authenticated RPC.
create table if not exists workspace_private.discussion_messages (
 id bigint generated always as identity primary key,
 room text not null,
 author text not null,
 display_name text not null,
 admin_author boolean not null,
 recipient text,
 parent_id bigint references workspace_private.discussion_messages(id),
 message text not null check (char_length(message) between 1 and 2000),
 created_at timestamptz not null default clock_timestamp()
);
create index if not exists discussion_room_messages
 on workspace_private.discussion_messages(room,id desc);
revoke all on workspace_private.discussion_messages from public, anonymous, authenticated;

create or replace function workspace_private.discussion_room(task_id text, actor text, administrator boolean)
returns text language sql stable set search_path='' as $$
 select coalesce('project:' || nullif(t.body->>'projectId',''), 'task:' || t.id)
 from workspace_private.records t
 where t.kind='task' and t.id=task_id and actor is not null
 and not exists (select 1 from workspace_private.records p where p.kind='paused' and p.id=actor)
 and (administrator or (
   t.body->>'status'='published'
   and coalesce(t.body->>'assignee','') in ('',actor)
   and exists (select 1 from workspace_private.records p where p.kind='profile'
     and p.id=actor and p.body->>'role'='contributor')
   and exists (select 1 from workspace_private.records s where s.kind='started'
     and s.id=actor || '/' || t.id and s.owner_email=actor)
 ))
$$;
revoke all on function workspace_private.discussion_room(text,text,boolean) from public, anonymous, authenticated;

create or replace function public.workspace_discussion(
 service_key text, task_id text, before_id bigint default null,
 post_body text default null, reply_to bigint default null, private_thread boolean default false
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor text;
 administrator boolean;
 channel text;
 parent workspace_private.discussion_messages%rowtype;
 recipient_email text;
 author_name text;
 clean_body text;
begin
 perform workspace_private.authorize(service_key);
 actor:=workspace_private.identity();
 administrator:=coalesce(public.studio_access()='admin',false);
 channel:=workspace_private.discussion_room(task_id,actor,administrator);
 if channel is null then raise exception using errcode='42501',message='Discussion access required'; end if;

 if post_body is not null then
   clean_body:=btrim(post_body);
   if char_length(clean_body) not between 1 and 2000 then
     raise exception 'Enter a message of up to 2,000 characters.';
   end if;
   if reply_to is not null then
     select * into parent from workspace_private.discussion_messages m
       where m.id=reply_to and m.room=channel
       and (m.recipient is null or m.recipient=actor or administrator);
     if not found then raise exception 'This message is unavailable.'; end if;
     -- A reply inherits its thread audience, including when written by an admin.
     recipient_email:=parent.recipient;
   elsif private_thread then
     if administrator then raise exception 'Reply to a private contributor message.'; end if;
     recipient_email:=actor;
   end if;
   select coalesce(nullif(p.body->>'name',''),nullif(u.name,''),'Contributor') into author_name
     from neon_auth."user" u left join workspace_private.records p on p.kind='profile' and p.id=actor
     where u.id::text=auth.user_id();
   insert into workspace_private.discussion_messages(room,author,display_name,admin_author,recipient,parent_id,message)
     values(channel,actor,case when administrator then 'Vetella operations' else left(coalesce(author_name,'Contributor'),80) end,
       administrator,recipient_email,reply_to,clean_body);
 end if;

 return (select jsonb_build_object('messages',coalesce(jsonb_agg(jsonb_build_object(
   'id',page.id::text,'mine',page.author=actor,'author',page.display_name,'admin',page.admin_author,
   'private',page.recipient is not null,'parent',page.parent_id::text,
   'quote',page.quote,'text',page.message,'date',page.created_at
 ) order by page.id),'[]'::jsonb),'older',count(*)=50)
 from (
   select m.*,left(p.message,120) as quote from workspace_private.discussion_messages m
     left join workspace_private.discussion_messages p on p.id=m.parent_id
     where m.room=channel and (m.recipient is null or m.recipient=actor or administrator)
     and (before_id is null or m.id<before_id)
     order by m.id desc limit 50
 ) page);
end $$;
revoke all on function public.workspace_discussion(text,text,bigint,text,bigint,boolean) from public, anonymous, authenticated;
grant execute on function public.workspace_discussion(text,text,bigint,text,bigint,boolean) to authenticated;
notify pgrst, 'reload schema';
