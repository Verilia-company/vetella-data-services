-- Mark contributors who can't open the project chat (not registered, or not finished signing), so
-- the project team knows chat messages won't reach them and calls or uses WhatsApp instead.
-- Uses the same check as the chat itself. Apply once as database owner, after project-operations-contacts.sql.
do $patch$
declare routine regprocedure:='public.workspace_operations(text,jsonb)'::regprocedure; old text; src text;
begin
 old:=pg_get_functiondef(routine);
 if position('''unregistered''' in old)>0 then return; end if;
 src:=replace(old,$a$'phone',nullif(btrim(r.body->>'phone'),''),'contact',nullif(btrim(r.body->>'contact'),''))) order by x.n)$a$,
  $b$'phone',nullif(btrim(r.body->>'phone'),''),'contact',nullif(btrim(r.body->>'contact'),''),
       'unregistered',case when workspace_private.discussion_room(payload->>'project',x.p->>'email',false) is null then true end)) order by x.n)$b$);
 if src=old then raise exception 'Check workspace_operations before applying'; end if;
 execute src;
end $patch$;
notify pgrst,'reload schema';
