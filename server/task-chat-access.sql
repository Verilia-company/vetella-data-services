begin;
CREATE OR REPLACE FUNCTION workspace_private.discussion_room(task_id text, actor text, administrator boolean)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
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
 select 'task:' || t.id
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
   and (t.body->'external' is null or exists (
     select 1 from workspace_private.records r join workspace_private.records person
       on person.kind='profile' and person.id=actor
     where r.kind='projectRegistration' and r.owner_email=actor and r.id=actor || '/' || t.id
       and r.body->>'task'=t.id and r.body->>'withdrawn' is null
       and jsonb_array_length(r.body->'signatures')=2
       -- Signed under the original terms or the international edition, as termsFor() allows.
       and exists (select 1 from (values (t.body->'external'),(t.body->'external'->'international')) e(ed)
         where jsonb_typeof(e.ed)='object'
         and case when e.ed->>'scope'='international' then coalesce(person.body->>'country','')<>''
           else coalesce((e.ed->'countries') ? (person.body->>'country'),false) end
         and r.body->'signatures'->0->'document'=e.ed->'documents'->0
         and r.body->'signatures'->1->'document'=e.ed->'documents'->1
         and r.body->'signatures'->0->>'version'=e.ed->>'version'
         and r.body->'signatures'->1->>'version'=e.ed->>'version')
   ))
 ))
$function$
;
CREATE OR REPLACE FUNCTION workspace_private.notify_discussion_reply()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    select t.id into task_id from workspace_private.records t
      where t.kind='task'
        and 'task:' || t.id=new.room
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
end $function$
;
CREATE OR REPLACE FUNCTION public.workspace_track_guide(service_key text, task_id text, source_id text, answer text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 who text;
 channel text;
begin
 perform workspace_private.authorize(service_key);
 who:=workspace_private.identity();
 if task_id is null then return false; end if;
 channel:=workspace_private.discussion_room(task_id,who,coalesce(public.studio_access()='admin',false) and not workspace_private.contributing(who));
 if channel is null or not exists(select 1 from workspace_private.discussion_messages m
  where m.id=source_id::bigint and m.author=who and m.room=channel and m.recipient is null
  and m.created_at>now()-interval '2 minutes' and not m.admin_author and not exists(
    select 1 from workspace_private.chat_files f where f.message_id=m.id
  )) then return false; end if;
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
end $function$
;
commit;
