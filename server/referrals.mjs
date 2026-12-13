import {canRefer} from '../public/assets/task-invite.js';
import {createCipheriv,createDecipheriv,createHmac,randomBytes,randomUUID} from 'node:crypto';
import {readLocal} from '../public/assets/contributor-state.js';
import {entries,profile,startedTasks,tasks} from '../public/assets/workspace-data.js';
import {taskApplication} from '../public/assets/task-readiness.js';
import {minorAmount,taskCurrency} from '../public/assets/task-terms.js';

function linkKey(){
  if(!process.env.WORKSPACE_SERVICE_KEY)throw Error('Referral links are temporarily unavailable.');
  return createHmac('sha256',process.env.WORKSPACE_SERVICE_KEY).update('vetella task referral v1').digest();
}

export function inviteToTask(email,taskId){
  const task=tasks().find(row=>row.id===taskId);
  if(!canRefer(task))throw Error('Choose an available task open to all contributors.');
  const iv=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',linkKey(),iv);
  const body=Buffer.concat([cipher.update(JSON.stringify({email,task:task.id,title:task.title}),'utf8'),cipher.final()]);
  const token=Buffer.concat([iv,cipher.getAuthTag(),body]).toString('base64url');
  const query=new URLSearchParams({item:task.id,ref:token});
  return {path:'/workspace/tasks?'+query};
}

export function taskOrigin(email,id){
  const saved=readLocal('taskInvites',[]).find(r=>r.email===email && r.task===id);
  if(saved)return saved;
  // Honour earlier task-specific commitments without creating new profile associations.
  const legacy=profile(email)?.referralOrigin;
  return legacy?.task===id?legacy:null;
}

export function registerReferral(member,id,token){
  if(!token || taskOrigin(member.email,id))return;
  if(startedTasks(member.email).includes(id) ||
    readLocal('taskEligibility',[]).some(r=>r.email===member.email && r.task===id) ||
    entries().some(r=>r.email===member.email && r.task===id))return;
  const task=tasks().find(t=>t.id===id);
  if(!canRefer(task))throw Error('This task is no longer open for referrals.');
  const key=linkKey();
  let invite;
  try{
    if(typeof token!=='string'||!/^[A-Za-z0-9_-]{38,2400}$/.test(token))throw Error();
    const bytes=Buffer.from(token,'base64url');
    const cipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12));
    cipher.setAuthTag(bytes.subarray(12,28));
    invite=JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString());
    if(!invite.email || invite.task!==id || invite.email===member.email)throw Error();
  }catch{throw Error('This referral link is invalid. Ask for a new link or continue without it.');}
  return {id:randomUUID(),email:member.email,referrer:invite.email,task:id,title:task.title,
    name:member.name,joinedAt:new Date().toISOString()};
}

export function syncReferral(email,id){
  const origin=taskOrigin(email,id);
  if(!origin)return;
  const task=tasks().find(item=>item.id===id);
  const work=entries().filter(row=>row.email===email && row.task===id);
  const approved=work.filter(row=>row.status==='Approved').length;
  const pending=work.filter(row=>row.status==='Submitted').length;
  const application=task?taskApplication(task,email):null;
  const status=pending?'Under review':work.some(row=>row.status==='Revision requested')?'Revision requested':
    approved?'Approved':startedTasks(email).includes(id)?'Started':
    ({Pending:'Application pending',Approved:'Eligible to start',Declined:'Application declined'})[application?.status]??'Signed up';
  const rows=readLocal('referrals',[]);
  const {email:privateEmail,...publicFields}=origin;
  const summary={...publicFields,title:task?.title??origin.title,status,submitted:work.length,approved};
  const previous=rows.findIndex(row=>row.id===origin.id);
  if(previous<0)rows.push(summary);
  else rows[previous]=summary;
}

export function creditReferral(submission){
  if(!submission || submission.status!=='Approved' || !(submission.reward>0))return;
  const origin=taskOrigin(submission.email,submission.task);
  if(origin?.task!==submission.task)return;
  const rows=readLocal('referralRewards',[]);
  if(rows.some(item=>item.id===submission.id))return;
  const currency=taskCurrency(submission);
  const scale=currency==='USD'?100:1;
  const units=scale===100?minorAmount(submission.reward):Math.round(submission.reward);
  const reward=Math.floor((units+5)/10)/scale;
  if(reward<=0)return;
  rows.push({id:submission.id,referral:origin.id,referrer:origin.referrer,task:submission.task,title:submission.title,
    name:origin.name,currency,reward,date:submission.reviewedAt});
}

export function recordReferralPayout(id){
  const row=readLocal('referralRewards',[]).find(item=>item.id===id);
  if(!row || row.paidAt)throw Error('This referral reward is unavailable or already paid.');
  row.paidAt=new Date().toISOString();
}
