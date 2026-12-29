-- Exercise the private authorization boundary inside a rolled-back subtransaction.
do $test$
declare owner_id uuid; lead_id uuid; first_id uuid; second_id uuid; a uuid; b uuid;
 ids uuid[]; pid text; j jsonb; member_id uuid; addr text; rid bigint;
begin
 begin
 select uid into strict owner_id from workspace_private.ops_ceo;
 if exists(select from workspace_private.ops_team) then raise exception 'Run on a fresh migration only'; end if;
 select array_agg(uid) into ids from (select uid from workspace_private.ops_active v join workspace_private.records r
   on r.kind='profile' and r.id=v.email and r.body->>'role'='contributor'
   where not exists(select from studio_private.admins s where s.email=v.email) order by uid limit 5) members;
 if cardinality(ids) is distinct from 5 then raise exception 'Missing test fixtures'; end if;
 lead_id:=ids[1]; first_id:=ids[2]; second_id:=ids[3]; a:=ids[4]; b:=ids[5];
 j:=jsonb_build_object('op','create','title','Test','description','Test','instructions','Work','skill','QA','reward','1','currency','USD','deadline','','url','');
 pid:=workspace_private.ops_run(owner_id,j)->>'project';
 perform workspace_private.ops_run(owner_id,jsonb_build_object('op','grant','project',pid,'role','project','email',(select email from workspace_private.ops_active where uid=lead_id)));
 perform workspace_private.ops_run(lead_id,j);
 if not (workspace_private.ops_run(owner_id,'{"op":"index"}')->>'super')::boolean then raise exception 'CEO missing'; end if;
 if (workspace_private.ops_run(lead_id,'{"op":"index"}')->>'super')::boolean then raise exception 'CEO escalation'; end if;
 perform workspace_private.ops_run(lead_id,j||jsonb_build_object('op','edit','project',pid,'status','published',
   'updated',(select body->>'updated' from workspace_private.records where kind='task' and id=pid)));
 perform workspace_private.ops_run(a,jsonb_build_object('op','intent','project',pid));
 begin
  perform workspace_private.ops_run(lead_id,'{"op":"read","project":"true-face-2026"}');
  raise exception 'Cross-project access';
 exception when insufficient_privilege then null; end;
 foreach member_id in array array[first_id,second_id] loop
   perform workspace_private.ops_run(owner_id,jsonb_build_object('op','grant','project',pid,'role','follow','email',(select email from workspace_private.ops_active where uid=member_id)));
 end loop;
 foreach member_id in array array[a,b] loop
   select email into addr from workspace_private.ops_active where uid=member_id;
   insert into workspace_private.records values('started',addr||'/'||pid,addr,to_jsonb(pid));
 end loop;
 j:=workspace_private.ops_run(first_id,jsonb_build_object('op','read','project',pid));
 if jsonb_array_length(j->'people')<>1 or j->>'settings' is not null then raise exception 'Bad allocation'; end if;
 perform workspace_private.ops_run(lead_id,jsonb_build_object('op','balance','project',pid));
 select member into strict a from workspace_private.ops_cases where task=pid and agent=first_id;
 select member into strict b from workspace_private.ops_cases where task=pid and agent=second_id;
 begin
  perform workspace_private.ops_run(first_id,jsonb_build_object('op','post','project',pid,'member',b,'note','x'));
  raise exception 'Cross-batch message';
 exception when insufficient_privilege then null; end;
 begin
  perform workspace_private.ops_run(first_id,jsonb_build_object('op','grant','project',pid));
  raise exception 'Escalation';
 exception when insufficient_privilege then null; end;
 perform workspace_private.ops_run(first_id,jsonb_build_object('op','report','project',pid,'member',a,'outcome','Contacted','note','Called'));
 select max(id) into rid from workspace_private.ops_reports where task=pid;
 j:=jsonb_build_object('op','review','project',pid,'report',rid,'decision','Confirmed');
 begin
  perform workspace_private.ops_run(lead_id,j);
 if not (workspace_private.ops_run(owner_id,'{"op":"index"}')->>'super')::boolean then raise exception 'CEO missing'; end if;
 if (workspace_private.ops_run(lead_id,'{"op":"index"}')->>'super')::boolean then raise exception 'CEO escalation'; end if;
 perform workspace_private.ops_run(lead_id,j||jsonb_build_object('op','edit','project',pid,'status','published',
   'updated',(select body->>'updated' from workspace_private.records where kind='task' and id=pid)));
 perform workspace_private.ops_run(a,jsonb_build_object('op','intent','project',pid));
  raise exception 'Unearned points' using errcode='XX000';
 exception when raise_exception then if sqlerrm<>'No verified success' then raise; end if; end;
 perform workspace_private.ops_run(first_id,jsonb_build_object('op','post','project',pid,'member',a,'note','Test message'));
 perform workspace_private.ops_run(a,jsonb_build_object('op','post','project',pid,'channel','personal','note','Reply'));
 perform workspace_private.ops_run(lead_id,jsonb_build_object('op','post','project',pid,'note','Announcement'));
 perform workspace_private.ops_run(lead_id,jsonb_build_object('op','assign','project',pid,'member',b,'agent',second_id));
 perform workspace_private.ops_run(owner_id,jsonb_build_object('op','points','project',pid,'points',3,'ugx',500));
 select email into addr from workspace_private.ops_active where uid=a;
 insert into workspace_private.records values('submission',pid,addr,jsonb_build_object('task',pid,'status','Approved','reviewedAt',clock_timestamp()));
 perform workspace_private.ops_run(lead_id,j);
 if not (workspace_private.ops_run(owner_id,'{"op":"index"}')->>'super')::boolean then raise exception 'CEO missing'; end if;
 if (workspace_private.ops_run(lead_id,'{"op":"index"}')->>'super')::boolean then raise exception 'CEO escalation'; end if;
 perform workspace_private.ops_run(lead_id,j||jsonb_build_object('op','edit','project',pid,'status','published',
   'updated',(select body->>'updated' from workspace_private.records where kind='task' and id=pid)));
 perform workspace_private.ops_run(a,jsonb_build_object('op','intent','project',pid));
 if not exists(select from workspace_private.ops_reports where id=rid and points=3 and ugx=1500) then raise exception 'Missing credit'; end if;
 begin
   perform workspace_private.ops_run(lead_id,j);
 if not (workspace_private.ops_run(owner_id,'{"op":"index"}')->>'super')::boolean then raise exception 'CEO missing'; end if;
 if (workspace_private.ops_run(lead_id,'{"op":"index"}')->>'super')::boolean then raise exception 'CEO escalation'; end if;
 perform workspace_private.ops_run(lead_id,j||jsonb_build_object('op','edit','project',pid,'status','published',
   'updated',(select body->>'updated' from workspace_private.records where kind='task' and id=pid)));
 perform workspace_private.ops_run(a,jsonb_build_object('op','intent','project',pid));
   raise exception 'Duplicate credit' using errcode='XX000';
 exception when raise_exception then if sqlerrm<>'Review unavailable' then raise; end if; end;
 perform workspace_private.ops_run(owner_id,jsonb_build_object('op','revoke','project',pid,'member',first_id));
 begin
  perform workspace_private.ops_run(first_id,jsonb_build_object('op','read','project',pid));
  raise exception 'Stale access';
 exception when insufficient_privilege then null; end;
 raise exception 'Rollback fixtures' using errcode='ZX001';
 exception when sqlstate 'ZX001' then null; end;
end $test$;
