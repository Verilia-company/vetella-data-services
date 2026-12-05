import {readLocal, writeLocal, getSession} from './contributor-state.js';
export const tasksKey='vetella-test-tasks';
const submissionsKey='vetella-task-submissions';
export const profilesKey='vetella-test-profiles';
export const skillTypes=['Image annotation','Video collection','Speech and transcription','Text annotation','Model evaluation','Dataset QA'];
export const tasks=()=>readLocal(tasksKey,[]);
export const entries=()=>readLocal(submissionsKey,[]);
export const progressStatuses=['In progress','Blocked','Ready to submit'];
export const taskUpdates=()=>readLocal('taskUpdates',[]);
export const taskUpdate=(task,email)=>taskUpdates().find(item=>item.task===task && item.email===email);
export function payoutTotals(rows) {
  return rows.reduce((totals,item)=>{
    if(item.status==='Approved' && item.reward>0)totals[item.paidAt?'paid':'due']+=item.reward;
    return totals;
  },{due:0,paid:0});
}
export const discounts=()=>readLocal('vetella-discounts',[]);
export const people=()=>readLocal(profilesKey,[]);
export const profile=email=>people().find(p=>p.email===email);
export const startedTasks=email=>readLocal('vetella-test-started:'+email,[]);
export function canStart(task,email) {
  return task?.status==='published' && (!task.assignee || task.assignee===email);
}
export function taskStatus(task,email,all=entries()) {
  const entry=all.find(s=>s.email===email && s.task===task.id);
  if(entry && entry.status!=='Revision requested')return entry.status;
  return taskUpdate(task.id,email)?.status ?? entry?.status ?? (startedTasks(email).includes(task.id)?'In progress':'Available');
}
export function canDeliver(task,email,prior) {
  return canStart(task,email) && startedTasks(email).includes(task.id) && (!prior || prior.status==='Revision requested');
}
export function submitWork(task,user,work) {
  const rows=entries();
  const prior=rows.find(s=>s.task===task?.id && s.email===user?.email);
  if (user?.role!=='contributor' || !work.trim() || !canDeliver(task,user.email,prior)) throw Error('Start an available task and enter your work before submitting.');
  const date=new Date().toISOString();
  const history=prior?[...(prior.history??[]),{date:prior.reviewedAt??prior.date,status:prior.status,work:prior.work,feedback:prior.feedback}]:[];
  const entry={id:prior?.id??crypto.randomUUID(),task:task.id,title:task.title,email:user.email,work,status:'Submitted',date,history,
    reward:prior?.reward??task.reward??0};
  writeLocal(submissionsKey,[entry,...rows.filter(s=>s.id!==entry.id)]);
  writeLocal('taskUpdates',taskUpdates().filter(item=>item.task!==task.id || item.email!==user.email));
}
export function reviewWork(id,decision,feedback) {
  const all=entries(),item=all.find(s=>s.id===id);
  if(getSession()?.role!=='admin'||item?.status!=='Submitted') throw Error('This submission is no longer awaiting review.');
  if(!feedback.trim()||!['Approved','Revision requested'].includes(decision)) throw Error('Choose a decision and enter feedback.');
  writeLocal(submissionsKey,all.map(s=>s.id===id?{...s,status:decision,feedback,reviewedAt:new Date().toISOString()}:s));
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
