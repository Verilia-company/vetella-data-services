-- Last time each contributor used the platform, for the project team: the latest of opening the workspace,
-- moving between pages, opening the installed app, and sign-in session activity.
-- Apply once as database owner, after project-operations-chat-access.sql. Safe to run again.
create index if not exists activity_actor on workspace_private.activity(actor,latest desc);
do $patch$
declare routine regprocedure:='public.workspace_operations(text,jsonb)'::regprocedure; old text; src text;
begin
 old:=pg_get_functiondef(routine);
 if position('''lastActive''' in old)>0 then return; end if;
 src:=replace(old,$a$'unregistered',case when workspace_private.discussion_room(payload->>'project',x.p->>'email',false) is null then true end)) order by x.n)$a$,
  $b$'unregistered',case when workspace_private.discussion_room(payload->>'project',x.p->>'email',false) is null then true end,
       'lastActive',greatest(
         (select max(a.latest) from workspace_private.activity a where a.actor=x.p->>'email'),
         (select max(v.visited_at) from workspace_private.navigation_visits v where v.actor=x.p->>'email'),
         (select u.opened_at from workspace_private.pwa_usage u where u.actor=x.p->>'email'),
         (select max(s."updatedAt") from neon_auth.session s where s."userId"::text=x.p->>'id')))) order by x.n)$b$);
 if src=old then raise exception 'Check workspace_operations before applying'; end if;
 execute src;
end $patch$;
notify pgrst,'reload schema';
