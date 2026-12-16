import {randomUUID} from 'node:crypto';
import {onOrder} from './course-referrals.mjs';

import {reminderHours,callAmount,nextStep,closesAt} from '../public/assets/payment-followup.js';
export {reminderHours,callAmount,closeHours,nextStep,closesAt,followUpStage,needsCall} from '../public/assets/payment-followup.js';
const money=n=>'UGX '+Number(n).toLocaleString('en');
const closeFormat=new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Kampala',weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});

function notice(email,tab,title,detail,order,recordKind,now){
  return {id:randomUUID(),email,tab,title,detail,link:'/workspace/'+tab+'?item='+encodeURIComponent(order.id),
    date:new Date(now).toISOString(),actionable:true,recordKind,recordId:order.id};
}
const reminderTitles=['Finish paying for your course','Your course order is still waiting','Your course order closes tomorrow'];

// Reminder, call flag and closure for one order. Changes the order and adds notices to the list.
export function applyStep(order,step,notices,now=Date.now()){
  const title=order.title||'Academy course',detail=title+' · '+money(order.amount);
  if(step.close){
    order.status='expired';
    order.updated=new Date(now).toISOString();
    onOrder(order);
    notices.push(notice(order.email,'purchases','Course order closed',detail,order,'order-expired',now));
    return;
  }
  const followUp=order.followUp={...order.followUp,reminders:step.stage,last:new Date(now).toISOString()};
  if(step.stage===reminderHours.length)followUp.final=followUp.last;
  notices.push(notice(order.email,'purchases',reminderTitles[step.stage-1],detail,order,'payment-reminder',now));
  if(step.stage>=2 && order.amount>=callAmount && !followUp.call){
    followUp.call=followUp.last;
    notices.push(notice('','orders','Call learner about unfinished payment',detail+' · '+order.email,order,'payment-call',now));
  }
}
export const closeLabel=order=>closeFormat.format(new Date(closesAt(order)))+' EAT';

// Settles prompts with ioTec, then sends due reminders and closes expired orders.
// `settle` resolves to 'paid', 'failed' or 'pending' and may throw when ioTec is unreachable.
export async function followUp(state,{settle,now=Date.now()}={}){
  const {data}=state;
  const paused=new Set(data['vetella-paused-users']);
  const result={settled:0,reminded:0,closed:0,unreachable:0};
  for(const order of data['vetella-course-orders'].filter(o=>o.status==='pending')){
    if(order.iotecAttempt && settle){
      try{
        const status=await settle(order);
        if(status==='paid')result.settled++;
      }catch{result.unreachable++;}
    }
    if(paused.has(order.email))continue;
    const step=nextStep(order,now);
    if(!step)continue;
    applyStep(order,step,data.notifications,now);
    result[step.close?'closed':'reminded']++;
  }
  return result;
}
