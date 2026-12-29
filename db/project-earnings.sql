-- Apply after project-operations.sql. All amounts are integer cents (USD) or shillings (UGX).
alter table workspace_private.ops_team add column is_lead boolean not null default false;
create unique index ops_one_lead on workspace_private.ops_team(task) where is_lead;
create function workspace_private.ops_reset_lead() returns trigger language plpgsql set search_path='' as $f$
begin
 if new.position<>'project' then new.is_lead:=false; end if;
 return new;
end $f$;
create trigger ops_reset_lead before update of position on workspace_private.ops_team
 for each row execute function workspace_private.ops_reset_lead();

create table workspace_private.ops_receipts(
 id uuid primary key default gen_random_uuid(), task text not null,
 currency text not null check(currency in ('USD','UGX')), reference text not null,
 net bigint not null check(net>0), pool bigint not null check(pool>=0 and pool<=net),
 lead_pool bigint not null check(lead_pool between 0 and pool),
 booked_by uuid not null, booked_at timestamptz not null default clock_timestamp()
);
create unique index ops_receipt_once on workspace_private.ops_receipts(task,lower(btrim(reference)));
create table workspace_private.ops_shares(
 receipt uuid not null references workspace_private.ops_receipts(id), payee uuid not null,
 category text not null check(category in ('lead','follow')),
 amount bigint not null check(amount>=0), successes int, assigned int, weight numeric,
 allocated_at timestamptz not null default clock_timestamp(),
 paid_at timestamptz, paid_by uuid, payment_ref text,
 primary key(receipt,payee,category)
);
create unique index ops_receipt_lead on workspace_private.ops_shares(receipt) where category='lead';
create index ops_shares_account on workspace_private.ops_shares(payee,receipt);

-- Use the same populations as the dashboard. Keep the exact count ratio before
-- formatting percentages. A single project admin is the default lead.
create function workspace_private.ops_lead(pid text) returns uuid language sql stable set search_path='' as $f$
 select case when count(*)=1 then (array_agg(uid))[1] else (array_agg(uid) filter(where is_lead))[1] end
 from workspace_private.ops_team where task=pid and position='project'
$f$;
create function workspace_private.ops_split(pid text,lead_amount bigint,follow_amount bigint,all_verified boolean default false)
returns jsonb language sql stable set search_path='' as $f$
 with counts as (
   select s.uid,count(p.member) n,count(p.member) filter(where not p.withdrawn and (p.approved or (all_verified and p.stage<>'Screening · Declined'))) wins
   from workspace_private.ops_staff s left join workspace_private.ops_progress p on p.task=s.task and p.agent=s.uid
   where s.task=pid and s.position='follow' group by s.uid
 ), rates as (
   select *,wins::numeric(50,30)/n rate from counts where wins>0 and n>0
 ), weights as (
   select *,rate/sum(rate) over() weight from rates
 ), shares as (
   select *,floor(follow_amount*weight)::bigint base,follow_amount*weight-floor(follow_amount*weight) fraction from weights
 ), ranked as (
   select *,row_number() over(order by fraction desc,uid) priority,follow_amount-sum(base) over() extra from shares
 ), lines as (
   select uid,'follow' category,base+case when priority<=extra then 1 else 0 end amount,wins,n,weight
   from ranked where follow_amount>0
   union all
   select uid,'lead',lead_amount,null,null,null from workspace_private.ops_staff
   where task=pid and position='project' and uid=workspace_private.ops_lead(pid) and lead_amount>0
 )
 select coalesce(jsonb_agg(to_jsonb(lines) order by category,uid),'[]') from lines
$f$;

-- Mirrors financialSummary and taskFinancials, including referralReward.id = submission.id.
-- Compute amounts in cents before rounding the aggregate to the settlement unit.
create function workspace_private.ops_finance(pid text,cur text)
returns table(retained bigint,booked bigint,available bigint,unpriced bigint)
language sql stable set search_path='' as $f$
 with approved as (
   select round((s.body->>'billingAmount')::numeric*100) billing,
       round(coalesce((s.body->>'reward')::numeric,0)*100) contributor,
       round(coalesce((r.body->>'reward')::numeric,0)*100) referral
   from workspace_private.records s left join workspace_private.records r
     on r.kind='referralReward' and r.id=s.id
   where s.kind='submission' and s.body->>'task'=pid and s.body->>'status'='Approved'
     and coalesce(s.body->>'currency','UGX')=cur
 ), amounts as (
   select round(coalesce(sum(billing-contributor-referral),0)/case when cur='USD' then 1 else 100 end)::bigint net,
     (select coalesce(sum(net),0)::bigint from workspace_private.ops_receipts where task=pid and currency=cur) prior,
     count(*) filter(where billing is null) missing from approved
 )
 select net,prior,greatest(0,net-prior),missing from amounts
$f$;

-- Scenario: one approved set per remaining active contributor. Preserve the
-- price on work already submitted and the referral policy used at review.
create function workspace_private.ops_forecast(pid text,cur text)
returns table(extra bigint,active bigint,verified bigint) language sql stable set search_path='' as $f$
 with cases as (
   select p.email,p.approved,
     case when s.id is null then t.body->'billing' else s.body->'billingTerms' end terms,
     case when s.id is null then t.body->>'reward' else s.body->>'reward' end reward,
     coalesce(s.body->>'currency',t.body->>'currency','UGX') as currency,
     exists(select from workspace_private.records r where r.owner_email=p.email and
       ((r.kind='taskInvite' and r.body->>'task'=pid) or
        (r.kind='profile' and r.body#>>'{referralOrigin,task}'=pid))) referred
   from workspace_private.ops_progress p
   join workspace_private.records t on t.kind='task' and t.id=pid
   left join lateral (select id,body from workspace_private.records r where r.kind='submission'
     and r.owner_email=p.email and r.body->>'task'=pid
     order by r.body->>'date' desc,r.id limit 1) s on true
   where p.task=pid and not p.withdrawn and p.stage<>'Screening · Declined'
 ), prices as (
   select approved,case when currency=cur and terms->>'basis' in ('submission','contributor')
     then round((terms->>'rate')::numeric*100)-round(reward::numeric*100)
     -case when not referred then 0 when cur='USD' then floor((round(reward::numeric*100)+5)/10)
       else floor((round(reward::numeric)+5)/10)*100 end end delta
   from cases
 )
 select case when count(*) filter(where not approved and delta is null)>0 then null
     else round(coalesce(sum(delta) filter(where not approved),0)/case when cur='USD' then 1 else 100 end)::bigint end,
   count(*),count(*) filter(where approved)
 from prices
$f$;

-- Read back only this account's personal share. The CEO sees the full reconciliation.
create function workspace_private.ops_earnings(me uuid,pid text) returns jsonb language plpgsql set search_path='' as $f$
declare boss boolean:=workspace_private.ops_owner(me); cur text; retained_amount bigint; pending bigint; unpriced int;
 lead_uid uuid; booked bigint; projected bigint; draft jsonb; history jsonb; ledger jsonb;
 extra_amount bigint; active_count bigint; approved_count bigint; future_pool bigint; future_lines jsonb;
 current_alloc bigint; future_alloc bigint; accrued bigint;
begin
 if not boss and not exists(select from workspace_private.ops_staff where uid=me and task=pid) then raise insufficient_privilege; end if;
 select coalesce(body->>'currency','UGX') into cur from workspace_private.records where kind='task' and id=pid;
 if cur is null then raise insufficient_privilege; end if;

 lead_uid:=workspace_private.ops_lead(pid);
 select f.retained,f.booked,f.available,f.unpriced into retained_amount,booked,pending,unpriced
 from workspace_private.ops_finance(pid,cur) f;
 select f.extra,f.active,f.verified into extra_amount,active_count,approved_count from workspace_private.ops_forecast(pid,cur) f;
 if unpriced>0 then extra_amount:=null; end if;
 if extra_amount is not null and active_count>0 then
   future_pool:=round(greatest(0,retained_amount+extra_amount-booked)*0.30);
   future_lines:=workspace_private.ops_split(pid,round(future_pool*0.30)::bigint,future_pool-round(future_pool*0.30)::bigint,true);
 end if;
 projected:=round(pending*0.30);
 draft:=workspace_private.ops_split(pid,round(projected*0.30)::bigint,projected-round(projected*0.30)::bigint);
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'currency',r.currency,'date',r.booked_at,
    'who',s.payee,'category',s.category,'amount',s.amount,'wins',s.successes,'n',s.assigned,
    'weight',s.weight,'paid',s.paid_at,'name',case when boss then u.name end)
    order by r.booked_at desc,s.category,s.payee),'[]') into ledger
 from workspace_private.ops_receipts r join workspace_private.ops_shares s on s.receipt=r.id
 left join neon_auth."user" u on u.id=s.payee
 where r.task=pid and (boss or s.payee=me);
 select coalesce(sum((x->>'amount')::bigint),0) into accrued from jsonb_array_elements(ledger) x where x->>'currency'=cur;
 if boss then
   select coalesce(sum(pool),0) into accrued from workspace_private.ops_receipts where task=pid and currency=cur;
   current_alloc:=projected;
   future_alloc:=future_pool;
 else
   select coalesce(sum((x->>'amount')::bigint),0) into current_alloc from jsonb_array_elements(draft) x where x->>'uid'=me::text;
   if future_pool is not null then
     select coalesce(sum((x->>'amount')::bigint),0) into future_alloc from jsonb_array_elements(future_lines) x where x->>'uid'=me::text;
   end if;
 end if;
 if boss then
   select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'currency',r.currency,'date',r.booked_at,
     'reference',r.reference,'net',r.net,'pool',r.pool,'leadPool',r.lead_pool,
     'held',r.pool-(select coalesce(sum(amount),0) from workspace_private.ops_shares s where s.receipt=r.id))
     order by r.booked_at desc),'[]') into history from workspace_private.ops_receipts r where r.task=pid;
 end if;
 return jsonb_build_object('currency',cur,'lead',case when boss then lead_uid end,
   'isLead',coalesce(me=lead_uid,false),
   'verified',accrued+current_alloc,'potential',accrued+future_alloc,'unpriced',unpriced>0,
   'finance',case when boss then jsonb_build_object('retained',retained_amount,'potential',case when active_count>0 then retained_amount+extra_amount end,
       'active',active_count,'approved',approved_count,'booked',booked,'available',pending,'unpriced',unpriced) end,
   'estimate',current_alloc,
   'ledger',ledger,'history',history);
end $f$;

create function workspace_private.ops_book(me uuid,req jsonb) returns jsonb language plpgsql set search_path='' as $f$
declare
 pid text:=req->>'project'; op text:=req->>'op'; who uuid:=(req->>'member')::uuid;
 ref text:=btrim(req->>'reference'); cur text; net_amount numeric; admin_amount bigint;
 lead_amount bigint; follow_amount bigint; lines jsonb; snapshot jsonb; rid uuid:=(req->>'receipt')::uuid;
begin
 perform 1 from workspace_private.control for update;
 if not workspace_private.ops_owner(me) then raise insufficient_privilege; end if;
 select coalesce(body->>'currency','UGX') into cur from workspace_private.records where kind='task' and id=pid;
 if cur is null then raise insufficient_privilege; end if;
 if op='lead' then
   if not exists(select from workspace_private.ops_staff where task=pid and uid=who and position='project') then raise exception 'Lead unavailable'; end if;
   update workspace_private.ops_team set is_lead=false where task=pid and is_lead;
   update workspace_private.ops_team set is_lead=true where task=pid and uid=who;
 elsif op='settle' then
   if coalesce(length(ref),0) not between 3 and 100 then raise exception 'Payment reference required'; end if;
   update workspace_private.ops_shares s set paid_at=clock_timestamp(),paid_by=me,payment_ref=ref
   where receipt=rid and payee=who and category=req->>'category' and amount>0 and paid_at is null
     and exists(select from workspace_private.ops_receipts r where r.id=rid and r.task=pid);
   if not found then raise exception 'Payment no longer outstanding'; end if;
 elsif op in ('quote','book','release') then
   if rid is null then
     if op='release' or coalesce(length(ref),0) not between 3 and 100 then raise exception 'Invalid receipt'; end if;
     select f.available into net_amount from workspace_private.ops_finance(pid,cur) f;
     if net_amount<=0 then raise exception 'No approved balance'; end if;
     admin_amount:=round(net_amount*0.30);
     lead_amount:=round(admin_amount*0.30);
     follow_amount:=admin_amount-lead_amount;
   else
     if op='book' then raise exception 'Invalid receipt'; end if;
     select r.currency,r.net,r.pool,r.reference,
       r.lead_pool-coalesce(sum(s.amount) filter(where s.category='lead'),0),
       r.pool-r.lead_pool-coalesce(sum(s.amount) filter(where s.category='follow'),0)
       into cur,net_amount,admin_amount,ref,lead_amount,follow_amount
     from workspace_private.ops_receipts r left join workspace_private.ops_shares s on s.receipt=r.id
     where r.task=pid and r.id=rid group by r.id;
     if not found or lead_amount+follow_amount<=0 then raise exception 'No funds on hold'; end if;
   end if;
   lines:=workspace_private.ops_split(pid,lead_amount,follow_amount);
   snapshot:=jsonb_build_object('currency',cur,'net',net_amount,'pool',admin_amount,'leadPool',lead_amount,
     'followPool',follow_amount,'lines',lines,'reference',ref,'receipt',rid,'task',pid);
   if op='quote' then return snapshot||jsonb_build_object('version',md5(snapshot::text)); end if;
   if req->>'version' is distinct from md5(snapshot::text) then raise exception 'Preview changed'; end if;
   if rid is null then
     insert into workspace_private.ops_receipts(task,currency,reference,net,pool,lead_pool,booked_by)
       values(pid,cur,ref,net_amount,admin_amount,lead_amount,me) returning id into rid;
   elsif jsonb_array_length(lines)=0 then raise exception 'No eligible staff'; end if;
   insert into workspace_private.ops_shares(receipt,payee,category,amount,successes,assigned,weight)
     select rid,uid,category,amount,wins,n,weight from jsonb_to_recordset(lines)
       as split(uid uuid, category text, amount bigint,wins int,n int,weight numeric);
   if (select sum(amount) from workspace_private.ops_shares where receipt=rid)>admin_amount then raise exception 'Overallocated'; end if;
 else raise insufficient_privilege; end if;
 insert into workspace_private.ops_log(task,actor,event,subject,detail)
 values(pid,me,op,who,jsonb_build_object('receipt',rid));
 return jsonb_build_object('project',pid);
end $f$;

create or replace function public.workspace_operations(service_key text,payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $rpc$
declare me uuid:=auth.user_id()::uuid; result jsonb;
begin
 perform workspace_private.authorize(service_key);
 if payload->>'op'='figures' then
   if not workspace_private.ops_owner(me) then raise insufficient_privilege; end if;
   return (select coalesce(jsonb_object_agg(t.id,jsonb_build_object('retained',f.retained,
     'potential',case when g.active>0 and f.unpriced=0 then f.retained+g.extra end,'active',g.active,'approved',g.verified)),'{}')
     from (select id,coalesce(body->>'currency','UGX') cur from workspace_private.records where kind='task') t
     cross join lateral workspace_private.ops_finance(t.id,t.cur) f
     cross join lateral workspace_private.ops_forecast(t.id,t.cur) g);
 end if;
 if payload->>'op' in ('lead','quote','book','release','settle') then
   return workspace_private.ops_book(me,payload);
 end if;
 result:=workspace_private.ops_run(me,payload);
 if payload->>'op'='read' then
   result:=result||jsonb_build_object('earnings',workspace_private.ops_earnings(me,payload->>'project'));
 end if;
 return result;
end $rpc$;
notify pgrst,'reload schema';
