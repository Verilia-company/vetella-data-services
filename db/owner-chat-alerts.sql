-- Transactional queue for shared posts only. A post and its queue entry
-- commit together, including Guide replies, track welcomes and challenges.
-- Private discussions and direct messages retain their recipient-only delivery.
create table if not exists workspace_private.owner_chat_queue (
  message_id bigint primary key references workspace_private.discussion_messages(id) on delete cascade
);
revoke all on workspace_private.owner_chat_queue from public, anonymous, authenticated;

create or replace function workspace_private.enqueue_owner_chat() returns trigger
language plpgsql security definer set search_path='' as $body$
begin
  insert into workspace_private.owner_chat_queue(message_id) values(new.id) on conflict do nothing;
  return new;
end
$body$;
revoke all on function workspace_private.enqueue_owner_chat() from public, anonymous, authenticated;

create or replace trigger enqueue_owner_chat after insert on workspace_private.discussion_messages
for each row when (new.recipient is null) execute function workspace_private.enqueue_owner_chat();

-- The worker resolves recipients after commit and never returns message text.
-- Competing workers claim disjoint batches. Only disposable queue IDs are consumed.
create or replace function public.workspace_owner_chat_alerts(service_key text)
returns jsonb language plpgsql security definer set search_path='' as $body$
declare result jsonb;
begin
  perform workspace_private.authorize(service_key);
  with batch as (
    select message_id from workspace_private.owner_chat_queue
    order by message_id limit 40 for update skip locked
  ), claimed as (
    delete from workspace_private.owner_chat_queue q using batch b
    where q.message_id=b.message_id returning q.message_id
  ), posts as materialized (
    select m.id, m.author, m.room, m.parent_id, 'discussion:' || m.id as notice,
      case when m.room='community' then '@community'
           when m.room like 'track:%' then '@'||m.room
           when m.room like 'task:%' and substr(m.room,6) ~ '^[a-zA-Z0-9_-]+$' then substr(m.room,6) end as task_key
    from claimed c join workspace_private.discussion_messages m on m.id=c.message_id
    where m.recipient is null and m.created_at>now()-interval '6 hours'
  ), eligible as materialized (
    select a.email,d.id,d.endpoint,d.keys,prefs.body as prefs
    from workspace_private.ops_ceo c join workspace_private.ops_active a on a.uid=c.uid
    join workspace_private.push_devices d on d.owner_email=a.email
    left join workspace_private.records prefs on prefs.kind='staffProfile' and prefs.id=a.email
    where workspace_private.ops_owner(a.uid)
      and coalesce(prefs.body->>'workspace','')<>'contributor'
      and not coalesce((prefs.body->'muted') ? 'community',false)
  ), existing as materialized (
    -- A human reply can already be on the normal notification path.
    select x->>'id' as notice,x->>'deviceId' as device
    from jsonb_array_elements(workspace_private.push_targets(array(
      select notice from posts where parent_id is not null and author<>'@guide'
    ))) x
  )
  select jsonb_build_object('more',(select count(*) from claimed)=40,
    'targets',coalesce(jsonb_agg(jsonb_build_object(
      'id',p.notice,'deviceId',e.id,'tab','community',
      'subscription',jsonb_build_object('endpoint',e.endpoint,'keys',e.keys),
      'title',case p.room
        when 'community' then 'Vetella Community'
        when 'track:evaluation' then 'AI/ML Evaluation'
        when 'track:annotation' then 'Annotation'
        when 'track:video' then 'Egocentric & Video Collection'
        when 'track:language' then 'Language & Transcription'
        else 'Vetella project chat' end,
      'detail',case when p.author='@guide' then 'New message from Vetella Guide.'
        when p.parent_id is not null then 'New reply in the chat.' else 'New message in the chat.' end,
      'link','/workspace/community?item='||p.task_key
    ) order by p.id),'[]'::jsonb)) into result
  from posts p join eligible e on e.email<>p.author
  where p.task_key is not null
    and workspace_private.discussion_room(p.task_key,e.email,true)=p.room
    and not exists(select from existing x where x.notice=p.notice and x.device=e.id::text);
  return result;
end
$body$;
revoke all on function public.workspace_owner_chat_alerts(text) from public;
grant execute on function public.workspace_owner_chat_alerts(text) to anonymous, authenticated;
notify pgrst, 'reload schema';
