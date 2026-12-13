-- Leave the authenticated admin entitlement intact so members can switch back.
-- Apply after workspace, studio and discussion functions are installed.
do $migration$
declare f regprocedure; src text; patched text;
begin
  execute $ddl$
    create or replace function workspace_private.contributing(actor text)
    returns boolean language sql stable set search_path='' as $body$
      select exists(select 1 from workspace_private.records s
        join workspace_private.records p on p.id=s.id and p.kind='profile'
        where s.kind='staffProfile' and s.id=actor and s.body->>'workspace'='contributor'
          and p.body->>'role'='contributor')
    $body$
  $ddl$;
  revoke all on function workspace_private.contributing(text) from public;
  foreach f in array array[
    'public.workspace_load(text)'::regprocedure,
    'public.workspace_chats(text,boolean)'::regprocedure,
    'public.workspace_discussion(text,text,bigint,text,bigint,boolean)'::regprocedure,
    'public.workspace_media(text,text,bigint,text,bigint,boolean,jsonb,bigint)'::regprocedure,
    'studio_private.require_admin()'::regprocedure
  ] loop
    src:=pg_get_functiondef(f);
    if position('workspace_private.contributing(' in src)>0 then continue; end if;
    if f='public.workspace_load(text)'::regprocedure then
      patched:=replace(src,'select exists(select 1 from workspace_private.records r where r.kind=''paused''',
        'admin:=admin and not workspace_private.contributing(v_email);
 select exists(select 1 from workspace_private.records r where r.kind=''paused''');
      patched:=replace(patched,'admin or owner_email=v_email','(admin and kind<>''staffProfile'') or owner_email=v_email');
      if position('kind<>''staffProfile''' in patched)=0 then raise exception 'Unexpected staff visibility rules'; end if;
    elsif f='studio_private.require_admin()'::regprocedure then
      patched:=replace(src,'if not exists(select 1 from studio_private.admins','if workspace_private.contributing(who) or not exists(select 1 from studio_private.admins');
    else
      patched:=replace(src,'coalesce(public.studio_access()=''admin'',false)','coalesce(public.studio_access()=''admin'',false) and not workspace_private.contributing(actor)');
    end if;
    if position('workspace_private.contributing(' in patched)=0 then raise exception 'Unexpected definition of %',f; end if;
    execute patched;
  end loop;
end $migration$;
