-- Apply after workspace-discussion.sql. Existing authenticated discussion RPC supplies the actor.
create or replace function workspace_private.discussion_room(task_id text, actor text, administrator boolean)
returns text language sql stable set search_path='' as $$
 -- This room cannot overlap a task: or project: channel.
 select 'community'::text
 where task_id='@community' and actor is not null
 and not exists (select 1 from workspace_private.records p where p.kind='paused' and p.id=actor)
 and (administrator or exists (
   select 1 from workspace_private.records p where p.kind='profile'
     and p.id=actor and p.body->>'role'='contributor'
 ))
 union all
 select coalesce('project:' || nullif(t.body->>'projectId',''), 'task:' || t.id)
 from workspace_private.records t
 where task_id<>'@community' and t.kind='task' and t.id=task_id and actor is not null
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
