-- Apply after workspace-community.sql. The existing message RPC controls the audience.
create table if not exists workspace_private.chat_files (
 message_id bigint primary key references workspace_private.discussion_messages(id) on delete cascade,
 filename text not null check (length(filename) between 1 and 120),
 mime text not null,
 bytes bytea not null check (octet_length(bytes) between 1 and 2097152),
 uploader text not null,
 uploaded_at timestamptz not null default now()
);

create index if not exists chat_uploads on workspace_private.chat_files(uploader,uploaded_at);

revoke all on workspace_private.chat_files from public,anonymous,authenticated;

create or replace function public.workspace_media(service_key text,task_id text,before_id bigint,
 post_body text,reply_to bigint,private_thread boolean,upload jsonb,download_id bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor text;
 staff boolean;
 channel text;
 result jsonb;
 mid bigint;
begin
 perform workspace_private.authorize(service_key);
 actor:=workspace_private.identity();
 staff:=coalesce(public.studio_access()='admin',false) and not workspace_private.contributing(actor);
 channel:=workspace_private.discussion_room(task_id,actor,staff);
 if channel is null then raise exception using errcode='42501',message='Discussion access required'; end if;
 if download_id is not null then
   select jsonb_build_object('data',replace(encode(f.bytes,'base64'),chr(10),''),'mime',f.mime,'name',f.filename)
   into result from workspace_private.chat_files f join workspace_private.discussion_messages m on m.id=f.message_id
   where m.id=download_id and m.room=channel and (m.recipient is null or m.recipient=actor or staff);
   if result is null then raise exception using errcode='42501',message='Discussion access required'; end if;
   return result;
 end if;
 if upload is not null then
   if post_body is null then raise exception 'Missing message.'; end if;
   perform pg_advisory_xact_lock(hashtext(actor));
   if (select count(*) from workspace_private.chat_files where uploader=actor and uploaded_at>now()-interval '1 hour')>=30
     then raise exception 'Upload limit reached. Try again later.'; end if;
 end if;
 result:=public.workspace_discussion(service_key,task_id,before_id,post_body,reply_to,private_thread);
 if post_body is not null then
   mid:=currval(pg_get_serial_sequence('workspace_private.discussion_messages','id'));
   result:=result || jsonb_build_object('posted',mid::text);
 end if;
 if upload is not null then
   insert into workspace_private.chat_files(message_id,filename,mime,bytes,uploader)
   values(mid,upload->>'name',upload->>'mime',decode(upload->>'data','base64'),actor);
 end if;
 return jsonb_set(result,'{messages}',coalesce((
   select jsonb_agg(case when f.message_id is null then e.msg else e.msg || jsonb_build_object('file',
     jsonb_build_object('name',f.filename,'mime',f.mime,'size',octet_length(f.bytes))) end order by e.pos)
   from jsonb_array_elements(result->'messages') with ordinality e(msg,pos)
   left join workspace_private.chat_files f on f.message_id=(e.msg->>'id')::bigint
 ),'[]'::jsonb));
end $$;

revoke all on function public.workspace_media(text,text,bigint,text,bigint,boolean,jsonb,bigint) from public,anonymous,authenticated;

grant execute on function public.workspace_media(text,text,bigint,text,bigint,boolean,jsonb,bigint) to authenticated;

notify pgrst, 'reload schema';
