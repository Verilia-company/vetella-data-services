-- Share follow-up pay by people approved, not by success rate. Apply after project-earnings.sql. Safe to run again.
-- Each approval counts once: people already counted in a confirmed client payment are not counted again in the next one.
-- Receipts that are already confirmed keep the split they were saved with.
create or replace function workspace_private.ops_split(pid text,lead_amount bigint,follow_amount bigint,all_verified boolean default false)
returns jsonb language sql stable set search_path='' as $f$
 with counts as (
   select s.uid,count(p.member) n,greatest(0,count(p.member) filter(where not p.withdrawn and (p.approved or (all_verified and p.stage<>'Screening · Declined')))
     -coalesce((select sum(h.successes) from workspace_private.ops_shares h join workspace_private.ops_receipts r on r.id=h.receipt
       where r.task=pid and h.payee=s.uid and h.category='follow'),0))::bigint wins
   from workspace_private.ops_staff s left join workspace_private.ops_progress p on p.task=s.task and p.agent=s.uid
   where s.task=pid and s.position='follow' group by s.uid
 ), weights as (
   select *,wins::numeric(50,30)/sum(wins) over() weight from counts where wins>0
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
