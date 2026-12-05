-- Apply after workspace-discussion.sql. Keep conversation content in the discussion.
create or replace function workspace_private.notify_discussion_reply()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  recipient_email text;
  recipient_admin boolean;
  task_id text;
  notice_id text;
  notice_title text;
begin
  if new.recipient is not null then
    recipient_email:=case when new.admin_author then new.recipient else '' end;
    recipient_admin:=not new.admin_author;
    notice_title:=case when new.admin_author then 'Vetella replied privately' else 'Private message for Vetella' end;
  elsif new.parent_id is not null then
    select author,admin_author into recipient_email,recipient_admin
      from workspace_private.discussion_messages where id=new.parent_id and room=new.room;
    notice_title:='Reply in task discussion';
  end if;

  if recipient_email is null or recipient_email=new.author then return new; end if;

  -- The recipient may have joined a different task in this project room.
  select t.id into task_id from workspace_private.records t
    where t.kind='task'
      and coalesce('project:' || nullif(t.body->>'projectId',''),'task:' || t.id)=new.room
      and (recipient_email='' or workspace_private.discussion_room(t.id,recipient_email,recipient_admin)=new.room)
    order by t.id limit 1;
  if task_id is null then return new; end if;

  notice_id:='discussion:' || new.id::text;
  insert into workspace_private.records(kind,id,owner_email,body)
    values('notification',notice_id,recipient_email,jsonb_build_object(
      'id',notice_id,'email',recipient_email,'title',notice_title,
      'detail','Open the discussion to read the message.',
      'link','/workspace/tasks?item=' || task_id || '&discussion=1',
      'date',to_char(new.created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
      'actionable',false
    ));
  return new;
end $$;

revoke all on function workspace_private.notify_discussion_reply() from public, anonymous, authenticated;
create or replace trigger workspace_discussion_notification after insert on workspace_private.discussion_messages
  for each row execute function workspace_private.notify_discussion_reply();
