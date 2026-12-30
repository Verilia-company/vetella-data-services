-- Native speaker voice profiles: language profile, one lossless reading per person, consent and admin review.
-- Audio lives in Neon object storage; the database keeps only the object key and what was measured.
create table if not exists workspace_private.voice_profiles(
 email text primary key,
 native text not null check(native in ('lg','sw','rw','hi','ar','en','es','de','fr','it')),
 dialect text check(length(dialect) between 1 and 60),
 gender text not null check(gender in ('Female','Male','Prefer not to say')),
 age text not null check(age in ('18–24','25–34','35–44','45–59','60+')),
 others jsonb not null default '[]' check(jsonb_typeof(others)='array' and jsonb_array_length(others)<=8),
 script text not null check(length(script) between 1 and 40),
 object_key text not null, bytes bigint not null check(bytes between 1 and 41943040),
 seconds numeric(6,1) not null check(seconds between 85 and 200), sample_rate int not null check(sample_rate between 16000 and 96000),
 quality jsonb not null default '{}',
 consent_at timestamptz not null, consent_version text not null,
 status text not null default 'New' check(status in ('New','Shortlisted','Contacted','Not a fit')),
 note text check(length(note)<=1000), reviewed_by text, reviewed_at timestamptz,
 created timestamptz not null default now(), updated timestamptz not null default now()
);
create index if not exists voice_profiles_native on workspace_private.voice_profiles(native,status);
-- Upload slots handed out before the browser sends the file straight to storage.
create table if not exists workspace_private.voice_uploads(key text primary key, email text not null, created timestamptz not null default now());
create index if not exists voice_uploads_email on workspace_private.voice_uploads(email,created desc);
-- Objects to delete from storage: replaced or removed recordings, abandoned uploads and deleted accounts.
create table if not exists workspace_private.voice_trash(key text primary key, queued timestamptz not null default now());
revoke all on workspace_private.voice_profiles,workspace_private.voice_uploads,workspace_private.voice_trash from public;

create or replace function public.workspace_voice(service_key text, request jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me text; admin boolean; own jsonb; v record; k text; old text; who text:=lower(request->>'email');
begin
 perform workspace_private.authorize(service_key);
 me:=workspace_private.identity();
 if me is null or exists(select from workspace_private.records where kind='paused' and id=me) then raise insufficient_privilege using message='Sign in required'; end if;
 admin:=public.studio_access()='admin';
 select body into own from workspace_private.records where kind='profile' and id=me;
 if request->>'op'='context' then
   return jsonb_build_object('role',case when admin then 'admin' else coalesce(own->>'role','new') end,
     'contact',jsonb_build_object('name',coalesce(own->>'name',(select name from neon_auth."user" where lower(email)=me limit 1)),
       'email',me,'phone',own->>'phone','country',own->>'country'),
     'voice',(select to_jsonb(p)-'object_key'-'note'-'reviewed_by' from workspace_private.voice_profiles p where p.email=me));
 end if;
 if request->>'op' in ('reserve','save','remove') and coalesce(own->>'role','')<>'contributor' then
   raise exception 'Use a contributor account to add a voice profile'; end if;
 if request->>'op'='reserve' then
   if (select count(*) from workspace_private.voice_uploads where email=me and created>now()-interval '1 day')>=8 then
     raise exception 'You have tried many uploads today. Try again tomorrow'; end if;
   k:='voices/'||gen_random_uuid()||'.flac';
   insert into workspace_private.voice_uploads(key,email) values(k,me);
   return jsonb_build_object('key',k);
 end if;
 if request->>'op'='save' then
   if not exists(select from workspace_private.voice_uploads where key=request->>'key' and email=me and created>now()-interval '3 hours') then
     raise exception 'The upload expired. Record again'; end if;
   select object_key into old from workspace_private.voice_profiles where email=me;
   insert into workspace_private.voice_profiles as p(email,native,dialect,gender,age,others,script,object_key,bytes,seconds,sample_rate,quality,consent_at,consent_version)
   values(me,request->>'native',nullif(request->>'dialect',''),request->>'gender',request->>'age',coalesce(request->'others','[]'),request->>'script',
     request->>'key',(request->>'bytes')::bigint,(request->>'seconds')::numeric,(request->>'sampleRate')::int,coalesce(request->'quality','{}'),now(),request->>'consentVersion')
   on conflict(email) do update set native=excluded.native,dialect=excluded.dialect,gender=excluded.gender,age=excluded.age,others=excluded.others,
     script=excluded.script,object_key=excluded.object_key,bytes=excluded.bytes,seconds=excluded.seconds,sample_rate=excluded.sample_rate,
     quality=excluded.quality,consent_at=excluded.consent_at,consent_version=excluded.consent_version,
     status='New',note=null,reviewed_by=null,reviewed_at=null,updated=now();
   delete from workspace_private.voice_uploads where key=request->>'key';
   if old is not null and old<>request->>'key' then insert into workspace_private.voice_trash(key) values(old) on conflict do nothing; end if;
   return jsonb_build_object('ok',true,'voice',(select to_jsonb(p)-'object_key'-'note'-'reviewed_by' from workspace_private.voice_profiles p where p.email=me));
 end if;
 if request->>'op'='remove' then
   delete from workspace_private.voice_profiles where email=me returning object_key into old;
   if old is not null then insert into workspace_private.voice_trash(key) values(old) on conflict do nothing; end if;
   return jsonb_build_object('ok',true);
 end if;
 if request->>'op'='audio' then
   select object_key into k from workspace_private.voice_profiles where email=case when admin and who is not null then who else me end;
   if k is null then raise exception 'Recording not found'; end if;
   return jsonb_build_object('key',k);
 end if;
 if not admin then raise insufficient_privilege using message='Administrator access required'; end if;
 if request->>'op'='list' then
   return jsonb_build_object('voices',coalesce((select jsonb_agg(to_jsonb(p)-'object_key'||jsonb_build_object(
       'name',coalesce(nullif(btrim(r.body->>'name'),''),u.name,p.email),'phone',r.body->>'phone','country',r.body->>'country',
       'city',r.body->>'city','region',r.body->>'region') order by p.updated desc)
     from workspace_private.voice_profiles p left join workspace_private.records r on r.kind='profile' and r.id=p.email
     left join lateral (select name from neon_auth."user" where lower(email)=p.email limit 1) u on true),'[]'::jsonb));
 end if;
 if request->>'op'='review' then
   update workspace_private.voice_profiles set status=request->>'status',note=nullif(btrim(request->>'note'),''),reviewed_by=me,reviewed_at=now()
   where email=who;
   if not found then raise exception 'Voice profile not found'; end if;
   return jsonb_build_object('ok',true);
 end if;
 raise exception 'Check the voice request';
end $$;

-- Storage cleanup, run by the server: forget objects it deleted, queue abandoned uploads, hand out what to delete next.
create or replace function public.workspace_voice_trash(service_key text, done text[])
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform workspace_private.authorize(service_key);
 delete from workspace_private.voice_trash where key=any(coalesce(done,'{}'));
 with stale as (delete from workspace_private.voice_uploads u where created<now()-interval '1 day' returning key)
 insert into workspace_private.voice_trash(key) select key from stale s
 where not exists(select from workspace_private.voice_profiles p where p.object_key=s.key) on conflict do nothing;
 return coalesce((select jsonb_agg(key) from (select key from workspace_private.voice_trash order by queued limit 50) x),'[]'::jsonb);
end $$;

revoke all on function public.workspace_voice(text,jsonb),public.workspace_voice_trash(text,text[]) from public;
grant execute on function public.workspace_voice(text,jsonb) to authenticated;
grant execute on function public.workspace_voice_trash(text,text[]) to anonymous,authenticated;

-- Deleting an account removes the voice profile and queues its recording for deletion from storage.
do $patch$
declare routine regprocedure:='public.workspace_delete_account(text,text,text)'::regprocedure; old text; src text;
begin
 old:=pg_get_functiondef(routine);
 if position('voice_profiles' in old)>0 then return; end if;
 src:=replace(old,$a$  delete from workspace_private.ops_checkins where member=any(user_ids);
$a$,$b$  delete from workspace_private.ops_checkins where member=any(user_ids);
  insert into workspace_private.voice_trash(key) select object_key from workspace_private.voice_profiles where email=target
    union select key from workspace_private.voice_uploads where email=target on conflict do nothing;
  delete from workspace_private.voice_profiles where email=target;
  delete from workspace_private.voice_uploads where email=target;
$b$);
 if src=old then raise exception 'Check workspace_delete_account before applying'; end if;
 execute src;
end $patch$;
notify pgrst,'reload schema';
