begin;
create table if not exists workspace_private.setup_steps(
 actor text, stage text, first_at timestamptz default now(), primary key(actor,stage)
);
create table if not exists workspace_private.guide_posts(
 slot date, room text, primary key(slot,room)
);
create table if not exists workspace_private.guide_delivery(
 notice text primary key, member text, track text, slot date, attempts integer default 0,
 next_at timestamptz default now(), outcome text, unique(member,track,slot)
);
create table if not exists workspace_private.guide_limits(
 actor text primary key, last_at timestamptz, day date, hits integer
);
create or replace function workspace_private.guide_join() returns trigger language plpgsql security definer set search_path='' as $$
declare k text:=new.body->>'track'; label text; first_name text; milestone text;
begin
 if new.kind='profile' and tg_op='INSERT' and new.body->>'role'='contributor' then milestone:='profile';
 elsif new.kind='trackSample' then milestone:='sample';
 elsif new.kind='trackMember' and tg_op='INSERT' then
   milestone:='joined';
   label:=case k when 'language' then 'Language & Transcription' when 'video' then 'Egocentric & Video Collection' when 'annotation' then 'Annotation' when 'evaluation' then 'AI/ML Evaluation' end;
   if label is not null then
     select split_part(btrim(body->>'name'),' ',1) into first_name from workspace_private.records where kind='profile' and id=new.owner_email;
     if first_name is null or first_name !~ '^[[:alpha:]’''-]{1,30}$' then first_name:='A contributor';end if;
     insert into workspace_private.discussion_messages(room,author,display_name,admin_author,message)
       values('community','@guide','Vetella Guide · Automated',false,first_name||' has joined the '||label||' track.'),
       ('track:'||k,'@guide','Vetella Guide · Automated',false,first_name||' has joined the track. Welcome! What would you like to learn first?');
   end if;
 elsif new.kind='trackMember' and new.body ? 'checkedAt' then milestone:='equipment';
 end if;
 if milestone is not null then
   insert into workspace_private.setup_steps(actor,stage) values(new.owner_email,milestone) on conflict do nothing;
 end if;
 return new;
end $$;
revoke all on function workspace_private.guide_join() from public;
create or replace trigger guide_milestones after insert or update on workspace_private.records
 for each row when (new.kind in ('trackMember','trackSample','profile')) execute function workspace_private.guide_join();
create or replace function public.workspace_guide_step(service_key text,stage_name text,period_days int)
returns jsonb language plpgsql security definer set search_path='' as $$
declare who text;
begin
 perform workspace_private.authorize(service_key);
 who:=workspace_private.identity();
 if who is null then raise insufficient_privilege;end if;
 if stage_name='report' then
   perform studio_private.require_admin();
   return (select coalesce(jsonb_object_agg(stage,n),'{}') from (
     select stage,count(*) n from workspace_private.setup_steps where (first_at at time zone 'Africa/Kampala')::date>
      (now() at time zone 'Africa/Kampala')::date-period_days group by stage
   ) counts);
 elsif stage_name in ('basics','consent') and not exists(select 1 from workspace_private.records where kind='profile' and id=who) then
   insert into workspace_private.setup_steps(actor,stage) values(who,stage_name) on conflict do nothing;
 elsif stage_name='private' then
   insert into workspace_private.guide_limits as g values(who,now(),current_date,1)
    on conflict(actor) do update set last_at=now(),day=current_date,hits=case when g.day=current_date then g.hits+1 else 1 end
    where g.last_at<now()-interval '10 seconds' and (g.day<>current_date or g.hits<12);
   return to_jsonb(found);
 end if;
 return 'true'::jsonb;
end $$;
revoke all on function public.workspace_guide_step(text,text,int) from public;
grant execute on function public.workspace_guide_step(text,text,int) to authenticated;
create or replace function public.workspace_guide_schedule(service_key text,operation text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare local_now timestamp:=now() at time zone 'Africa/Kampala'; today date:=local_now::date;
 post jsonb; k text; dest text; member_row record; nid text; detail text; targets jsonb;
begin
 perform workspace_private.authorize(service_key);
 if operation='finish' then
   update workspace_private.guide_delivery set outcome=case when payload->>'status' in ('push','email') then payload->>'status'
      when attempts>=3 then 'failed' else null end
    where notice=payload->>'id' and outcome is null;
   return 'true'::jsonb;
 end if;
 if extract(hour from local_now)<8 or extract(hour from local_now)>=19 then return '[]'::jsonb;end if;
 if operation='publish' and payload->>'day'=today::text then
   for post in select value from jsonb_array_elements(payload->'posts') loop
     k:=post->>'track';detail:=post->>'text';
     if k not in ('community','language','evaluation','annotation','video') or length(detail) not between 1 and 1000 then continue;end if;
     dest:=case when k='community' then k else 'track:'||k end;
     insert into workspace_private.guide_posts values(today,dest) on conflict do nothing;
     if not found then continue; end if;
     insert into workspace_private.discussion_messages(room,author,display_name,admin_author,message)
      values(dest,'@guide','Vetella Guide · Automated',false,detail);
     if k='community' then continue;end if;
     for member_row in select r.owner_email as email from workspace_private.records r
       join neon_auth."user" u on lower(u.email)=r.owner_email and u."emailVerified" and not coalesce(u.banned,false)
       where r.kind='trackMember' and r.body->>'track'=k and coalesce(r.body->>'announcements','true')<>'false'
       and workspace_private.discussion_room('@'||dest,r.owner_email,false)=dest loop
       nid:=gen_random_uuid()::text;
       insert into workspace_private.guide_delivery(notice,member,track,slot) values(nid,member_row.email,k,today) on conflict do nothing;
       if found then
         insert into workspace_private.records(kind,id,owner_email,body)
         values('notification',nid,member_row.email,jsonb_build_object('id',nid,'email',member_row.email,'tab','community','title',post->>'title',
          'detail',detail,'recordKind','guide-announcement','link','/workspace/community?item=@'||dest,'date',now(),'actionable',false));
       end if;
     end loop;
   end loop;
 end if;
 if operation not in ('publish','claim') then raise invalid_parameter_value; end if;
 with due as (
   select g.notice from workspace_private.guide_delivery g
    join workspace_private.records r on r.kind='trackMember' and r.id=g.member||'/'||g.track and r.owner_email=g.member
    join neon_auth."user" u on lower(u.email)=g.member and u."emailVerified" and not coalesce(u.banned,false)
    where g.slot=today and g.next_at<=now() and g.outcome is null and g.attempts<3
     and coalesce(r.body->>'announcements','true')<>'false' and workspace_private.discussion_room('@track:'||g.track,g.member,false) is not null
    order by g.next_at limit 6 for update of g skip locked
 ), leased as (
   update workspace_private.guide_delivery g set attempts=attempts+1,next_at=now()+interval '10 minutes' from due
    where g.notice=due.notice returning g.notice)
 select coalesce(jsonb_agg(n.body),'[]') into targets from leased l join workspace_private.records n on n.kind='notification' and n.id=l.notice;
 return targets;
end $$;
revoke all on function public.workspace_guide_schedule(text,text,jsonb) from public;
grant execute on function public.workspace_guide_schedule(text,text,jsonb) to anonymous;
notify pgrst,'reload schema';
commit;
