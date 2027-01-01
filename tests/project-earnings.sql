-- Roll back all test fixtures. Execute in a transaction as database owner, after project-earnings-approved.sql.
do $test$
declare boss uuid; lead1 uuid; lead2 uuid; f1 uuid; f2 uuid; a uuid; b uuid; c uuid; ids uuid[];
 pid text:=gen_random_uuid()::text; member_id uuid; email1 text; sid text; q jsonb; params jsonb; snap jsonb; rid uuid; stmt jsonb;
begin
 begin
   select uid into strict boss from workspace_private.ops_ceo;
   select array_agg(uid) into ids from (select uid from workspace_private.ops_active where uid<>boss order by uid limit 7) v;
   if cardinality(ids) is distinct from 7 then raise exception 'Missing test fixtures'; end if;
   lead1:=ids[1];lead2:=ids[2];f1:=ids[3];f2:=ids[4];a:=ids[5];b:=ids[6];c:=ids[7];
   insert into workspace_private.records(kind,id,owner_email,body) values('task',pid,'',jsonb_build_object('id',pid,'currency','USD','status','draft'));
   insert into workspace_private.ops_team(task,uid,position) values(pid,lead1,'project'),(pid,lead2,'project'),(pid,f1,'follow'),(pid,f2,'follow');
   insert into workspace_private.ops_cases(task,member,agent) values(pid,a,f1),(pid,b,f2),(pid,c,f2);
   if workspace_private.ops_lead(pid) is not null then raise exception 'Multiple leads'; end if;
   perform workspace_private.ops_book(boss,jsonb_build_object('op','lead','project',pid,'member',lead1));
   params:=jsonb_build_object('op','quote','project',pid,'reference','Test-Receipt-A');
   foreach member_id in array array[a,b,c] loop
     select email into email1 from workspace_private.ops_active where uid=member_id;
     sid:=gen_random_uuid()::text;
     insert into workspace_private.records(kind,id,owner_email,body)
       values('submission',sid,email1,jsonb_build_object('task',pid,'status',case when member_id=c then 'Submitted' else 'Approved' end,
          'currency','USD','billingTerms',jsonb_build_object('basis','submission','rate',6),'reward',4,'billingAmount',6,'reviewedAt',now()));
     if member_id=a then
       insert into workspace_private.records(kind,id,owner_email,body) values('referralReward',sid,'',jsonb_build_object('id',sid,'reward',0.40));
     end if;
   end loop;
   snap:=workspace_private.ops_earnings(boss,pid);
   if (snap#>>'{finance,potential}')::int is distinct from 560 or (snap#>>'{finance,retained}')::int is distinct from 360
     or (snap->>'potential')::int is distinct from 168 or (snap->>'verified')::int is distinct from 108 then raise exception 'Wrong forecast %',snap; end if;
   q:=workspace_private.ops_book(boss,params);
   if (q->>'net')::int<>360 or (q->>'pool')::int<>108 or (q->>'leadPool')::int<>32 then raise exception 'Incorrect Finance base'; end if;
   stmt:=params||jsonb_build_object('op','book','version',q->>'version');
   begin
     perform workspace_private.ops_book(lead1,stmt);
     raise exception 'Unauthorized receipt';
   exception when insufficient_privilege then null; end;
   perform workspace_private.ops_book(boss,stmt);
   select id into strict rid from workspace_private.ops_receipts where task=pid;
   if (select sum(amount) from workspace_private.ops_shares where receipt=rid)<>108 then raise exception 'Rounding error'; end if;
   snap:=workspace_private.ops_earnings(f1,pid);
   if jsonb_array_length(snap->'ledger')<>1 or snap->>'history' is not null or snap->>'finance' is not null
     or (snap#>>'{ledger,0,amount}')::int<>38 or (snap->>'estimate')::int<>0 then raise exception 'First admin'; end if;
   if (workspace_private.ops_earnings(f2,pid)#>>'{ledger,0,amount}')::int<>38 then raise exception 'Second admin'; end if;
   if (workspace_private.ops_earnings(lead1,pid)#>>'{ledger,0,amount}')::int<>32 then raise exception 'Lead admin'; end if;
   if workspace_private.ops_earnings(lead2,pid)->'ledger'<>'[]'::jsonb then raise exception 'Other admin'; end if;
   begin
     perform workspace_private.ops_book(boss,stmt);
     raise exception 'Duplicate receipt' using errcode='XX000';
   exception when raise_exception then if sqlerrm<>'No approved balance' then raise; end if; end;
   perform workspace_private.ops_book(boss,jsonb_build_object('op','settle','project',pid,'member',f1,'category','follow','receipt',rid,'reference','Test-paid'));
   if workspace_private.ops_earnings(f1,pid)#>>'{ledger,0,paid}' is null then raise exception 'Payout record'; end if;
   -- Zero rates must leave the follow-up pool available for later allocation.
   update workspace_private.records set body=body||'{"status":"Approved","billingAmount":100006}' where kind='submission' and id=sid;
   update workspace_private.ops_cases set agent=null where task=pid;
   params:=params||'{"reference":"Test-Receipt-B"}';
   q:=workspace_private.ops_book(boss,params);
   if (q->>'net')::int<>10000200 or jsonb_array_length(q->'lines')<>1 then raise exception 'Held funds'; end if;
   perform workspace_private.ops_book(boss,params||jsonb_build_object('op','book','version',q->>'version'));
   select id into strict rid from workspace_private.ops_receipts where task=pid and reference='Test-Receipt-B';
   update workspace_private.ops_cases set agent=f2 where task=pid;
   params:=jsonb_build_object('project',pid,'op','quote','receipt',rid);
   q:=workspace_private.ops_book(boss,params);
   if (q->>'leadPool')::int<>0 or (q->>'followPool')::int<>2100042 then raise exception 'Re-release'; end if;
   -- One of the three approvals was already paid to this admin, so only two count now.
   if (q#>>'{lines,0,wins}')::int<>2 then raise exception 'Approval counted twice'; end if;
   perform workspace_private.ops_book(boss,params||jsonb_build_object('op','release','version',q->>'version'));
   if (workspace_private.ops_earnings(boss,pid)#>>'{history,0,held}')::int<>0 then raise exception 'Unreleased'; end if;
   update workspace_private.records set body=body||'{"currency":"UGX"}' where kind='task' and id=pid;
   insert into workspace_private.records(kind,id,owner_email,body) values('submission',gen_random_uuid()::text,'',
     jsonb_build_object('status','Approved','task',pid,'reward',10000,'billingAmount',30000,'currency','UGX'));
   insert into workspace_private.records(kind,id,owner_email,body) values('submission',gen_random_uuid()::text,'',
     jsonb_build_object('status','Approved','task',pid,'reward',10000,'currency','UGX'));
   snap:=workspace_private.ops_earnings(boss,pid);
   if (snap#>>'{finance,retained}')::int is distinct from 20000 or (snap->>'verified')::int is distinct from 6000
      or (snap#>>'{finance,unpriced}')::int is distinct from 1 then raise exception 'UGX or missing terms'; end if;
   raise exception 'Rollback fixtures' using errcode='ZX001';
 exception when sqlstate 'ZX001' then null; end;
end $test$;
