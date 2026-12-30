import {stateFor,withState,flatten,changes} from './state.mjs';
import {followUp} from './payment-followup.mjs';
import {recordNotifications} from './notifications.mjs';
import {settleAttempt,configured} from './iotec.mjs';
import {database} from './workspace-db.mjs';
import {sendCommittedNotificationEmails} from './notification-email.mjs';
import {deliverAll, pushReporter,pushConfig} from './web-push.mjs';
import {runPhoneRequests} from './phone-requests.mjs';
import {runOpsJobs} from './ops-checkins.mjs';

// The database lets one run start every ten minutes across all servers.
export const runInterval=600;
// Checks settled payments, sends due reminders and closes expired orders. Runs without a signed-in user.
export async function runFollowUp({minInterval=runInterval,db=database,settle=configured()?settleAttempt:undefined,
  now=Date.now(),deliver=deliverNotices}={}){
  let load=await db('workspace_followup_load',null,{min_interval:minInterval});
  if(!load)return {skipped:true};
  for(let attempt=0;;attempt++){
    const state=stateFor({identity:null,editions:{},paused:false,rows:load.rows});
    const before=flatten(structuredClone(state.data));
    const result=await withState(state,()=>followUp(state,{settle,now}));
    let diff=changes(before,flatten(state.data));
    if(diff.length){
      withState(state,()=>recordNotifications(state,diff,before,'payment-followup'));
      diff=changes(before,flatten(state.data));
    }
    if(!diff.length)return result;
    try{await db('workspace_followup_commit',null,{expected:load.revision,changes:diff});}
    catch(error){
      if(error.status!==409 || attempt>=2)throw error;
      load=await db('workspace_followup_load',null,{min_interval:0});
      continue;
    }
    const notices=diff.filter(([kind,,,row])=>kind==='notification'&&row).map(([,id])=>id);
    await deliver(diff,notices,db);
    return {...result,notices:notices.length};
  }
}

async function deliverNotices(diff,ids,db){
  const emails=await sendCommittedNotificationEmails(diff,{saleRecipients:()=>db('workspace_followup_sale_recipients',null,{})});
  for(const item of emails)if(item.error)console.error('Payment follow-up email failed',item.id,item.error);
  const vapid=pushConfig();
  if(!vapid || !ids.length)return;
  const targets=await db('workspace_followup_push',null,{notice_ids:ids});
  await deliverAll(targets,{vapid,report:pushReporter(db,null)});
}

// After a workspace request: at most one attempt per server every five minutes, never delaying the response.
let lastAttempt=0;
export function scheduleFollowUp(waitUntil,now=Date.now()){
  if(now-lastAttempt<300e3)return;
  lastAttempt=now;
  waitUntil(runFollowUp().catch(error=>console.warn('Payment follow-up did not complete',error.status??'',error.dbCode??error.message)));
  waitUntil(runPhoneRequests().catch(error=>console.warn('Phone requests did not complete',error.status??'',error.dbCode??error.message)));
  waitUntil(runOpsJobs());
}
