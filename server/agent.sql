-- Single-purpose OAuth grants and task receipts. Only the server holds the service key.
create table if not exists workspace_private.agent_grants(
 owner_id text primary key, actor text not null, client_id text not null, redirect_uri text not null,
 challenge text not null, code_hash text unique, access_hash text unique, refresh_hash text unique,
 code_until timestamptz, access_until timestamptz, expires timestamptz not null
);
create table if not exists workspace_private.agent_posts(
 owner_id text not null, request_hash text not null, task_id text unique not null,
 channel text not null, created timestamptz default now(), primary key(owner_id,request_hash)
);
revoke all on workspace_private.agent_grants,workspace_private.agent_posts from public,anonymous,authenticated;

create or replace function public.vetella_agent(service_key text, op text, args jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid text; who text; g workspace_private.agent_grants; tid text; t jsonb;
begin
 perform workspace_private.authorize(service_key);
 if op in ('connect','revoke','dashboard','manual') then
   who:=studio_private.require_admin();
   uid:=auth.user_id()::text;
   if uid is null or who is null then raise insufficient_privilege; end if;
   if op='revoke' then
     delete from workspace_private.agent_grants where owner_id=uid;
     return '{"revoked":true}';
   elsif op='dashboard' then
     return jsonb_build_object('expires',(select expires from workspace_private.agent_grants where owner_id=uid and expires>now() and access_hash is not null),
      'recent',(select coalesce(jsonb_agg(q),'[]') from (select p.task_id as id,p.created,p.channel,r.body->>'title' as title,r.body->>'status' as status,r.body->>'stage' as stage
      from workspace_private.agent_posts p join workspace_private.records r on r.kind='task' and r.id=p.task_id where p.owner_id=uid order by p.created desc limit 12) q));
   elsif op='connect' then
     insert into workspace_private.agent_grants(owner_id,actor,client_id,redirect_uri,challenge,code_hash,code_until,expires)
     values(uid,who,args->>'client',args->>'redirect',args->>'challenge',args->>'code',now()+interval '3 minutes',now()+interval '30 days')
     on conflict(owner_id) do update set actor=excluded.actor,client_id=excluded.client_id,redirect_uri=excluded.redirect_uri,
       challenge=excluded.challenge,code_hash=excluded.code_hash,code_until=excluded.code_until,expires=excluded.expires,
       access_hash=null,refresh_hash=null,access_until=null;
     return '{"ok":true}';
   end if;
 else
   select * into g from workspace_private.agent_grants where expires>now() and
    case op when 'exchange' then code_hash=args->>'code' and code_until>now() and challenge=args->>'challenge' and redirect_uri=args->>'redirect' and client_id=args->>'client'
    when 'refresh' then refresh_hash=args->>'refresh' and client_id=args->>'client'
    else access_hash=args->>'access' and access_until>now() end for update;
   if not found then raise insufficient_privilege; end if;
   uid:=g.owner_id; who:=g.actor;
   if not exists(select 1 from neon_auth."user" u join studio_private.admins a on a.email=lower(u.email)
      where u.id::text=uid and a.email=who and a.accepted and u."emailVerified" and not coalesce(u.banned,false))
      or workspace_private.contributing(who) or exists(select 1 from workspace_private.records where kind='paused' and id=who)
      then raise insufficient_privilege; end if;
   if op in ('exchange','refresh') then
     update workspace_private.agent_grants set code_hash=null,access_hash=args->>'newAccess',refresh_hash=args->>'newRefresh',
       access_until=now()+interval '1 hour' where owner_id=uid;
     return '{"ok":true}';
   end if;
   if op='verify' then return '{"ok":true}'; end if;
 end if;
 if op not in ('manual','post','status') then raise insufficient_privilege; end if;
 if op='status' then
   select task_id into tid from workspace_private.agent_posts where owner_id=uid and task_id=args->>'id';
 else
   perform 1 from workspace_private.control for update;
   select task_id into tid from workspace_private.agent_posts where owner_id=uid and request_hash=args->>'hash';
   if tid is null then
     if (select count(*) from workspace_private.agent_posts where owner_id=uid and created>now()-interval '1 hour')>=20 then
       return '{"error":"Hourly posting limit reached. Try again later."}';
     end if;
     t:=args->'task'; tid:=t->>'id';
     if t->>'status' not in ('draft','published') or coalesce(t->>'assignee','')<>'' or coalesce(t->>'projectId','')<>'' then raise insufficient_privilege; end if;
     insert into workspace_private.records(kind,id,body) values('task',tid,t);
     insert into workspace_private.agent_posts(owner_id,request_hash,task_id,channel) values(uid,args->>'hash',tid,op);
     update workspace_private.control set revision=revision+1;
   end if;
 end if;
 select body into t from workspace_private.records where kind='task' and id=tid;
 if t is null then return '{"error":"Task unavailable."}';end if;
 return jsonb_build_object('id',tid,'title',t->>'title','status',t->>'status','stage',t->>'stage');
end $$;
revoke execute on function public.vetella_agent(text,text,jsonb) from public;
grant execute on function public.vetella_agent(text,text,jsonb) to anonymous,authenticated;
notify pgrst,'reload schema';
