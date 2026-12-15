import {preliminary,payTerms} from './opportunity.js';
import {approvedBilling,minorAmount,submissionLimit,submissionWindow,taskCurrency} from './task-terms.js';
import {readLocal, writeLocal, getSession} from './contributor-state.js';
export const tasksKey='vetella-test-tasks';
const submissionsKey='vetella-task-submissions';
export const profilesKey='vetella-test-profiles';
export {specialties as skillTypes} from './profile-options.js';
export const tasks=()=>readLocal(tasksKey,[]);
export const entries=()=>readLocal(submissionsKey,[]);
export const progressStatuses=['In progress','Blocked','Ready to submit'];
export const taskUpdates=()=>readLocal('taskUpdates',[]);
export const taskUpdate=(task,email)=>taskUpdates().find(item=>item.task===task && item.email===email);
export function payoutTotals(rows) {
  const {due,paid}=rows.reduce((totals,item)=>{
    if(item.status==='Approved' && item.reward>0)totals[item.paidAt?'paid':'due']+=minorAmount(item.reward);
    return totals;
  },{due:0,paid:0});
  return {due:due/100,paid:paid/100};
}
export const discounts=()=>readLocal('vetella-discounts',[]);
export const people=()=>readLocal(profilesKey,[]);
export const profile=email=>people().find(p=>p.email===email);
export const startedTasks=email=>readLocal('vetella-test-started:'+email,[]);
export function taskCurrencyLocked(task){
  return Boolean(task && (entries().some(row=>row.task===task.id) ||
    people().some(person=>startedTasks(person.email).includes(task.id))));
}

export function canStart(task,email) {
  return !preliminary(task) && task?.status==='published' && (!task.assignee || task.assignee===email);
}
export const submissionsFor=(task,email,all=entries())=>all.filter(s=>s.task===task && s.email===email);
export function taskStatus(task,email,all=entries()) {
  const rows=submissionsFor(task.id,email,all), update=taskUpdate(task.id,email);
  if(rows.some(row=>row.status==='Revision requested'))return update?.status??'Revision requested';
  if(rows.some(row=>row.status==='Submitted'))return 'Submitted';
  if(rows.length>=submissionLimit(task))return 'Approved';
  return update?.status??(startedTasks(email).includes(task.id)?'In progress':'Available');
}
export function hasWorkSlot(task,email) {
  if(!canStart(task,email) || !startedTasks(email).includes(task.id))return false;
  const rows=submissionsFor(task.id,email);
  return (rows.length<submissionLimit(task) && (!task.deliveryCap || task.received<task.deliveryCap)) || rows.some(row=>row.status==='Revision requested');
}
export function canDeliver(task,email,prior,rows=task?submissionsFor(task.id,email):[]) {
  if(!canStart(task,email) || !startedTasks(email).includes(task.id))return false;
  return prior ? prior.status==='Revision requested' : rows.length<submissionLimit(task) && (!task.deliveryCap || task.received<task.deliveryCap) && !submissionWindow(task);
}
export function submitWork(task,user,work,submissionId='') {
  const rows=entries();
  const own=submissionsFor(task?.id,user?.email,rows);
  // Historical one-off callers could resubmit without passing the submission ID.
  const prior=submissionId ? own.find(s=>s.id===submissionId) :
    submissionLimit(task)===1 ? own.find(s=>s.status==='Revision requested') : undefined;
  if(user?.role!=='contributor' || (submissionId && !prior) || !work.trim() || !canDeliver(task,user.email,prior,own))
    throw Error('Check your assignment, available submission slots and deadlines.');
  const date=new Date().toISOString();
  const history=prior?[...(prior.history??[]),{date:prior.reviewedAt??prior.date,status:prior.status,work:prior.work,feedback:prior.feedback}]:[];
  const billingTerms=prior ? prior.billingTerms : task.billing;
  const entry={id:prior?.id??crypto.randomUUID(),task:task.id,title:task.title,email:user.email,work,status:'Submitted',date,history,
    number:prior?.number??(prior?1:own.length+1),...(prior?{reward:prior.reward,...(prior.earlyBonus?{baseReward:prior.baseReward,earlyBonus:prior.earlyBonus}:{})}:payTerms(task,user.email)),currency:taskCurrency(prior??task),
    ...(billingTerms?{billingTerms}:{})};
  if(!prior && task.deliveryCap)task.received=(task.received??0)+1;
  writeLocal(submissionsKey,[entry,...rows.filter(s=>s.id!==entry.id)]);
  writeLocal('taskUpdates',taskUpdates().filter(item=>item.task!==task.id || item.email!==user.email));
}
export function reviewWork(id,decision,feedback) {
  const all=entries(),item=all.find(s=>s.id===id);
  if(getSession()?.role!=='admin'||item?.status!=='Submitted') throw Error('This submission is no longer awaiting review.');
  if(!feedback.trim()||!['Approved','Revision requested'].includes(decision)) throw Error('Choose a decision and enter feedback.');
  const billing=decision==='Approved'?{billingAmount:approvedBilling(item,all)}:{};
  writeLocal(submissionsKey,all.map(s=>s.id===id?{...s,...billing,status:decision,feedback,reviewedAt:new Date().toISOString()}:s));
}
export function recordPayout(id) {
  const all=entries(),item=all.find(s=>s.id===id);
  if(getSession()?.role!=='admin'||item?.status!=='Approved'||!item.reward||item.paidAt) throw Error('This payout cannot be recorded.');
  writeLocal(submissionsKey,all.map(s=>s.id===id?{...s,paidAt:new Date().toISOString()}:s));
}
export function addDiscount(input,courseIds) {
  const code=input.code.trim().toUpperCase();
  const percent=Number(input.percent);
  if(!/^[A-Z0-9-]{3,24}$/.test(code)) throw Error('Use 3–24 letters, numbers or hyphens for the code.');
  if(!Number.isInteger(percent)||percent<1||percent>100) throw Error('Enter a discount between 1 and 100 percent.');
  if(input.course && !courseIds.includes(input.course)) throw Error('Choose an available course.');
  if(discounts().some(d=>d.code===code)) throw Error('A discount with this code already exists.');
  writeLocal('vetella-discounts',[{code,percent,course:input.course,active:true},...discounts()]);
}
export function downloadCSV(filename,columns,rows) {
  const cell=value=>{
    let text=String(value??'');
    if (/^[\s]*[=+@-]/.test(text)) text="'"+text;
    return '"'+text.replaceAll('"','""')+'"';
  };
  const csv=[columns,...rows].map(row=>row.map(cell).join(',')).join('\r\n');
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));
  link.download=filename;
  link.click(); setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
