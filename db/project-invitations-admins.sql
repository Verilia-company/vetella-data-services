-- Let platform admins take project roles by invitation. Apply once as database owner
-- in one transaction, after project-invitations-email.sql.
-- Members with a contributor or client profile stay eligible; accepted platform
-- admins become eligible too. Paused, banned and unverified accounts stay excluded.
create or replace view workspace_private.ops_eligible as
 select u.uid,u.email,coalesce(nullif(btrim(p.body->>'name'),''),nullif(btrim(u.name),''),u.email) name
 from workspace_private.ops_active u
 left join workspace_private.records p
   on p.kind='profile' and p.id=u.email and p.body->>'role' in ('contributor','client')
 where p.id is not null or exists(select from studio_private.admins a where a.email=u.email and a.accepted);

do $patch$
declare routine regprocedure:='workspace_private.ops_invite(uuid,jsonb)'::regprocedure; old text; src text;
begin
 old:=pg_get_functiondef(routine);
 src:=replace(old,$a$       if exists(select from studio_private.admins a where a.email=mine) then raise exception 'invite:ineligible'; end if;
$a$,'');
 src:=replace(src,$a$(exists(select from studio_private.admins a where a.email=addr)
        or exists(select from workspace_private.records p where p.kind='paused'$a$,
   $b$(exists(select from workspace_private.records p where p.kind='paused'$b$);
 if src=old or position('studio_private.admins' in src)>0 then raise exception 'Check ops_invite before applying'; end if;
 execute src;
end $patch$;
notify pgrst,'reload schema';
