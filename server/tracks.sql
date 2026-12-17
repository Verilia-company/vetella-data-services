-- Track forums. Apply after workspace-community.sql, workspace-chats.sql and workspace-discussion-notifications.sql.
-- A Track room is '@track:<id>' to the app and 'track:<id>' in discussion_messages. Members are trackMember records.

create or replace function workspace_private.discussion_room(task_id text, actor text, administrator boolean)
returns text language sql stable set search_path='' as $$
 -- Rooms never overlap: community, track:<id>, project:<id> and task:<id>.
 select 'community'::text
 where task_id='@community' and actor is not null
 and not exists (select 1 from workspace_private.records p where p.kind='paused' and p.id=actor)
 and (administrator or exists (
   select 1 from workspace_private.records p where p.kind='profile'
     and p.id=actor and p.body->>'role'='contributor'
 ))
 union all
 select 'track:' || substr(task_id,8)
 where task_id in ('@track:language','@track:video','@track:annotation','@track:evaluation') and actor is not null
 and not exists (select 1 from workspace_private.records p where p.kind='paused' and p.id=actor)
 and (administrator or (
   exists (select 1 from workspace_private.records p where p.kind='profile'
     and p.id=actor and p.body->>'role'='contributor')
   and exists (select 1 from workspace_private.records m where m.kind='trackMember'
     and m.id=actor || '/' || substr(task_id,8) and m.owner_email=actor)
 ))
 union all
 select coalesce('project:' || nullif(t.body->>'projectId',''), 'task:' || t.id)
 from workspace_private.records t
 where task_id<>'@community' and task_id not like '@track:%' and t.kind='task' and t.id=task_id and actor is not null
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

create or replace function public.workspace_chats(service_key text, include_tasks boolean)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor text; staff boolean;
begin
 perform workspace_private.authorize(service_key);
 actor:=workspace_private.identity();
 staff:=coalesce(public.studio_access()='admin',false) and not workspace_private.contributing(actor);
 if workspace_private.discussion_room('@community',actor,staff) is null then
   raise exception using errcode='42501',message='Discussion access required';
 end if;
 return (with eligible as materialized (
   select '@community' as id,'Community' as title,'community' as room
   union all
   select '@track:' || k,title,workspace_private.discussion_room('@track:' || k,actor,staff)
     from (values ('language','Language & Transcription'),('video','Egocentric & Video Collection'),
                  ('annotation','Annotation'),('evaluation','AI/ML Evaluation')) tr(k,title)
   union all
   select t.id,t.body->>'title',workspace_private.discussion_room(t.id,actor,staff)
     from workspace_private.records t where include_tasks and t.kind='task'
 ), channels as (
   select room, jsonb_agg(jsonb_build_object('id',id,'title',title) order by title,id) tasks
   from eligible where room is not null group by room
 )
 select jsonb_agg(jsonb_build_object(
    'tasks',c.tasks,'project',c.room like 'project:%','track',c.room like 'track:%','date',last_msg.created_at,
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
revoke all on function public.workspace_chats(text,boolean) from public, anonymous, authenticated;
grant execute on function public.workspace_chats(text,boolean) to authenticated;

-- Same as before, plus each contributor's sign-in profile picture. Admin posts stay as "Vetella operations".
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
 administrator:=coalesce(public.studio_access()='admin',false) and not workspace_private.contributing(actor);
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
   'quote',page.quote,'text',page.message,'date',page.created_at,'photo',page.photo
 ) order by page.id),'[]'::jsonb),'older',count(*)=50)
 from (
   select m.*,left(p.message,120) as quote,
     case when not m.admin_author then (select u.image from neon_auth."user" u
       where lower(u.email)=lower(m.author) and u.image like 'https://%' limit 1) end as photo
   from workspace_private.discussion_messages m
     left join workspace_private.discussion_messages p on p.id=m.parent_id
     where m.room=channel and (m.recipient is null or m.recipient=actor or administrator)
     and (before_id is null or m.id<before_id)
     order by m.id desc limit 50
 ) page);
end $$;
revoke all on function public.workspace_discussion(text,text,bigint,text,bigint,boolean) from public, anonymous, authenticated;
grant execute on function public.workspace_discussion(text,text,bigint,text,bigint,boolean) to authenticated;

-- Replies in a Track forum notify the person replied to, if they are still a member.
create or replace function workspace_private.notify_discussion_reply()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  recipient_email text;
  recipient_admin boolean;
  task_id text;
  notice_id text;
  notice_title text;
  notice_link text;
begin
  if new.recipient is not null then
    recipient_email:=case when new.admin_author then new.recipient else '' end;
    recipient_admin:=not new.admin_author;
    notice_title:=case when new.admin_author then 'Vetella replied privately' else 'Private message for Vetella' end;
  elsif new.parent_id is not null then
    select author,admin_author into recipient_email,recipient_admin
      from workspace_private.discussion_messages where id=new.parent_id and room=new.room;
    notice_title:=case when new.room like 'track:%' then 'Reply in your track forum' else 'Reply in task discussion' end;
  end if;

  if recipient_email is null or recipient_email=new.author then return new; end if;

  if new.room like 'track:%' then
    if recipient_email<>'' and workspace_private.discussion_room('@' || new.room,recipient_email,recipient_admin) is distinct from new.room
      then return new; end if;
    notice_link:='/workspace/community?item=' || '@' || new.room;
  else
    -- The recipient may have joined a different task in this project room.
    select t.id into task_id from workspace_private.records t
      where t.kind='task'
        and coalesce('project:' || nullif(t.body->>'projectId',''),'task:' || t.id)=new.room
        and (recipient_email='' or workspace_private.discussion_room(t.id,recipient_email,recipient_admin)=new.room)
      order by t.id limit 1;
    if task_id is null then return new; end if;
    notice_link:='/workspace/tasks?item=' || task_id || '&discussion=1';
  end if;

  notice_id:='discussion:' || new.id::text;
  insert into workspace_private.records(kind,id,owner_email,body)
    values('notification',notice_id,recipient_email,jsonb_build_object(
      'id',notice_id,'email',recipient_email,'title',notice_title,
      'detail','Open the discussion to read the message.',
      'link',notice_link,
      'date',to_char(new.created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
      'actionable',false
    ));
  return new;
end $$;
revoke all on function workspace_private.notify_discussion_reply() from public, anonymous, authenticated;
notify pgrst, 'reload schema';
