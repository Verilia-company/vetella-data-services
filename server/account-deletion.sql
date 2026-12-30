-- Permanent account deletion by an administrator. Apply after server/workspace.sql, server/web-push.sql,
-- server/activity.sql, server/navigation.sql, server/agent.sql and server/workspace-discussion.sql.
-- Everything runs in one transaction: either the whole account is removed or nothing changes.
--
-- Removed: the sign-in (sessions and Google links cascade), profile, learning progress, certificates,
-- applications, submissions, notifications, chats, push devices, analytics, setup and guide history,
-- project team places and open project invitations, and agent access.
-- Kept without personal details, under a random alias: paid or refunded course orders, contributor
-- payouts already recorded, and price-test views and sponsorships, so revenue and test results stay correct.
create or replace function public.workspace_delete_account(service_key text, target_email text, confirm_email text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  admin_email text;
  target text:=lower(trim(coalesce(target_email,'')));
  alias text:='deleted-'||substr(md5(gen_random_uuid()::text),1,12);
  quoted text;
  pattern text;
  user_ids uuid[];
  origins text[];
  kept integer:=0; removed integer:=0; scrubbed integer:=0; messages integer:=0; n integer;
begin
  perform workspace_private.authorize(service_key);
  admin_email:=workspace_private.identity();
  if admin_email is null or public.studio_access() is distinct from 'admin'
     or exists(select 1 from workspace_private.records where kind='paused' and id=admin_email) then
    raise insufficient_privilege using message='Administrator access required';
  end if;
  if target='' or target<>lower(trim(coalesce(confirm_email,''))) then
    raise exception using errcode='P0001',message='Type the account email exactly to confirm.';
  end if;
  if target=admin_email then raise exception using errcode='P0001',message='You can''t delete your own account.'; end if;
  if exists(select 1 from studio_private.admins where email=target and accepted) then
    raise exception using errcode='P0001',message='This person is an administrator. Remove their administrator access first.';
  end if;
  select coalesce(array_agg(id),'{}') into user_ids from neon_auth."user" where lower(email)=target;
  if cardinality(user_ids)=0 and not exists(select 1 from workspace_private.records where owner_email=target) then
    raise exception using errcode='P0001',message='No account uses this email.';
  end if;
  quoted:=to_jsonb(target)::text;
  -- The email as a whole word, so ann@example.com never matches joann@example.com or ann@example.com.au,
  -- but still matches at the end of a sentence ("... from ann@example.com.").
  pattern:='(^|[^a-z0-9._%+-])'||regexp_replace(target,'([.+*?^$()\[\]{}|\\-])','\\\1','g')||'(\.?($|[^a-z0-9.-]))';

  -- Referral records owned by the referrer name the referred member. Find them before the profile goes.
  select coalesce(array_agg(x),'{}') into origins from (
    select id as x from workspace_private.records where kind='taskInvite' and owner_email=target
    union select body->'referralOrigin'->>'id' from workspace_private.records where kind='profile' and id=target) s
  where x is not null;

  -- Payment and test records are kept under the alias.
  update workspace_private.records set owner_email=alias,body=jsonb_set(body,'{email}',to_jsonb(alias))
    where owner_email=target and (kind in ('priceView','sponsorship') or (kind='order' and body->>'status' in ('paid','refunded')));
  get diagnostics n=row_count; kept:=kept+n;
  update workspace_private.records set owner_email=alias,body=jsonb_strip_nulls(jsonb_build_object(
      'id',body->'id','email',alias,'task',body->'task','title',body->'title','status',body->'status',
      'reward',body->'reward','currency',body->'currency','date',body->'date','reviewedAt',body->'reviewedAt','paidAt',body->'paidAt',
      'billingAmount',body->'billingAmount','billingTerms',body->'billingTerms'))
    where owner_email=target and kind='submission' and body ? 'paidAt';
  get diagnostics n=row_count; kept:=kept+n;

  update workspace_private.records set body=body||'{"name":"Deleted member"}'
    where (kind='referral' and id=any(origins)) or (kind='referralReward' and body->>'referral'=any(origins));
  get diagnostics n=row_count; scrubbed:=scrubbed+n;
  -- A task assigned only to this member keeps an assignee (the alias, below), so it doesn't open to everyone.
  -- A referrer can no longer earn from this member's unpaid or free enrolments.
  update workspace_private.records set body=body||'{"status":"Cancelled"}'
    where kind='learningReward' and body->>'status' in ('Awaiting payment','Learning')
      and id in (select id from workspace_private.records where kind='courseInvite' and owner_email=target);
  get diagnostics n=row_count; scrubbed:=scrubbed+n;

  -- Everything else the member owns, plus administrator notices and enquiries that mention them.
  delete from workspace_private.records where owner_email=target
    or (kind='notification' and owner_email='' and lower(body::text)~pattern)
    or (kind='enquiry' and lower(body->>'email')=target);
  get diagnostics removed=row_count;
  -- Any remaining mention, such as a reviewer field, becomes the alias.
  update workspace_private.records set body=replace(body::text,quoted,to_jsonb(alias)::text)::jsonb
    where strpos(body::text,quoted)>0;
  get diagnostics n=row_count; scrubbed:=scrubbed+n;

  -- Chats: messages without replies are deleted. A message others replied to keeps its place, emptied.
  delete from workspace_private.chat_files where message_id in
    (select id from workspace_private.discussion_messages where author=target or recipient=target);
  delete from workspace_private.discussion_messages m where (m.author=target or m.recipient=target)
    and not exists(select 1 from workspace_private.discussion_messages c where c.parent_id=m.id);
  get diagnostics messages=row_count;
  update workspace_private.discussion_messages set message='This message was deleted.',
      author=case when author=target then alias else author end,
      display_name=case when author=target then 'Deleted member' else display_name end,
      recipient=case when recipient=target then alias else recipient end
    where author=target or recipient=target;
  get diagnostics n=row_count; messages:=messages+n;

  delete from workspace_private.push_devices where owner_email=target;
  delete from workspace_private.activity where actor=target;
  delete from workspace_private.navigation_visits where actor=target;
  delete from workspace_private.pwa_usage where actor=target;
  delete from workspace_private.setup_steps where actor=target;
  delete from workspace_private.guide_limits where actor=target;
  delete from workspace_private.guide_requests where actor=target;
  delete from workspace_private.guide_delivery where member=target;
  -- Project operations: open invitations to this address close, so a new account with it inherits nothing.
  update workspace_private.ops_invites set status='Cancelled',responded=now() where lower(email)=target and status='Pending';
  update workspace_private.ops_invites set email=alias where lower(email)=target;
  delete from workspace_private.ops_team where uid=any(user_ids);
  update workspace_private.ops_cases set agent=null,assigned=null where agent=any(user_ids);
  delete from workspace_private.ops_cases where member=any(user_ids);
  delete from workspace_private.ops_touches where member=any(user_ids);
  delete from workspace_private.ops_checkins where member=any(user_ids);
  insert into workspace_private.voice_trash(key) select object_key from workspace_private.voice_profiles where email=target
    union select key from workspace_private.voice_uploads where email=target on conflict do nothing;
  delete from workspace_private.voice_profiles where email=target;
  delete from workspace_private.voice_uploads where email=target;
  delete from workspace_private.ops_checkin_prefs where member=any(user_ids);
  delete from workspace_private.ops_checkin_rounds where member=any(user_ids);
  delete from workspace_private.ops_case_state where member=any(user_ids);
  delete from workspace_private.ops_alerts where member=any(user_ids) or recipient=any(user_ids);
  delete from workspace_private.ops_seen where uid=any(user_ids);
  delete from workspace_private.ops_digests where uid=any(user_ids);
  update workspace_private.delivery_log set recipient=alias where lower(recipient)=target;
  delete from workspace_private.agent_posts where owner_id=any(user_ids::text[]);
  delete from workspace_private.agent_grants where owner_id=any(user_ids::text[]) or actor=target;
  delete from studio_private.admins where email=target;
  -- Pending sign-in and verification codes: identifiers look like sign-in-otp-<email>.
  delete from neon_auth.verification where lower(identifier)=target or right(lower(identifier),length(target)+5)='-otp-'||target
    or lower(value)~pattern or value=any(user_ids::text[]);
  delete from neon_auth.invitation where lower(email)=target;
  delete from neon_auth."user" where id=any(user_ids);

  update workspace_private.control set revision=revision+1;
  return jsonb_build_object('signIn',cardinality(user_ids)>0,'removed',removed,'kept',kept,'scrubbed',scrubbed,'messages',messages);
end $$;
revoke all on function public.workspace_delete_account(text,text,text) from public,anonymous,authenticated;
grant execute on function public.workspace_delete_account(text,text,text) to authenticated;

notify pgrst,'reload schema';
