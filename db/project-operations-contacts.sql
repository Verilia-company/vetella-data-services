-- Give the project team each contributor's phone number and preferred contact
-- method for follow-up. Apply once as database owner, after project-invitations-admins.sql.
-- Only contributors the reader already sees are enriched: project admins see the whole
-- project, follow-up admins only the people assigned to them.
do $patch$
declare routine regprocedure:='public.workspace_operations(text,jsonb)'::regprocedure; old text; src text;
begin
 old:=pg_get_functiondef(routine);
 src:=replace(old,$a$   result:=result||jsonb_build_object('earnings',workspace_private.ops_earnings(me,payload->>'project'));
$a$,$b$   result:=result||jsonb_build_object('earnings',workspace_private.ops_earnings(me,payload->>'project'));
   if jsonb_typeof(result->'people')='array' then
     result:=jsonb_set(result,'{people}',coalesce((select jsonb_agg(x.p||jsonb_strip_nulls(jsonb_build_object(
       'phone',nullif(btrim(r.body->>'phone'),''),'contact',nullif(btrim(r.body->>'contact'),''))) order by x.n)
       from jsonb_array_elements(result->'people') with ordinality x(p,n)
       left join workspace_private.records r on r.kind='profile' and r.id=x.p->>'email'),'[]'::jsonb));
   end if;
$b$);
 if src=old then raise exception 'Check workspace_operations before applying'; end if;
 execute src;
end $patch$;
notify pgrst,'reload schema';
