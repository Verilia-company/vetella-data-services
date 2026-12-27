import {suspended} from './commerce.js';
import {entries,people,startedTasks,taskStatus,taskUpdate} from './workspace-data.js';
import {taskApplication} from './task-readiness.js';
import {billingOptions,byTaskCurrency,minorAmount,submissionLimit,taskCurrency,taskFinancials,taskMoney} from './task-terms.js';
import {area,dateLabel,esc,hidden,select,status,submit} from './workspace-ui.js';
import {getSession,readLocal} from './contributor-state.js';

export function financialSummary(rows,fallback) {
  return byTaskCurrency(rows.filter(row=>row.status==='Approved'),fallback).map(([currency,group])=>{
    const totals=taskFinancials(group);
    const amounts=new Map(readLocal('referralRewards',[]).map(row=>[row.id,minorAmount(row.reward)]));
    const costs=group.reduce((sum,row)=>sum+(amounts.get(row.id)??0),0)/100;
    const pricedCosts=group.reduce((sum,row)=>sum+(row.billingAmount==null?0:amounts.get(row.id)??0),0)/100;
    const amount=value=>taskMoney(value,currency);
    return '<dl class="task-finance" aria-label="Task finances in '+currency+'"><div><dt>Billable on approval · '+currency+'</dt><dd>'+amount(totals.billing)+'</dd></div>'+
      '<div><dt>Contributor shares</dt><dd>'+amount(totals.shares)+'</dd></div>'+
      '<div><dt>Early bonuses included in shares</dt><dd>'+amount(group.reduce((sum,r)=>sum+minorAmount(r.earlyBonus||0),0)/100)+'</dd></div>'+
      '<div><dt>Referral rewards</dt><dd>'+amount(costs)+'</dd></div>'+
      '<div><dt>Vetella share after referral rewards</dt><dd>'+amount(totals.retained-pricedCosts)+'</dd></div>'+
      '<div><dt>Contributor payouts recorded</dt><dd>'+amount(totals.paid)+'</dd></div>'+
      '<div><dt>Contributor payouts due</dt><dd>'+amount(totals.due)+'</dd></div></dl>'+
      (totals.unpriced?'<p>'+totals.unpriced+' approved submissions lack billing terms and are excluded from Vetella’s share.</p>':'');
  }).join('')+'<p>Use approved work amounts to reconcile client invoices and receipts.</p>';
}

// Forecast only unsubmitted one-set registrations. Submissions keep their original rates.
export function registrationForecast(task,rows,registrations){
  const signed=new Set(registrations.filter(r=>r.task===task.id&&!r.withdrawn&&r.signatures?.length===2).map(r=>r.email));
  const submitted=new Set(rows.map(r=>r.email));
  const waiting=[...signed].filter(email=>!submitted.has(email)).length;
  const pending=rows.filter(r=>r.status==='Submitted');
  const revisions=rows.filter(r=>r.status==='Revision requested').length;
  const priced=task.billing?.basis==='submission' && submissionLimit(task)===1 &&
    pending.every(r=>r.billingTerms?.basis==='submission'&&taskCurrency(r)===taskCurrency(task));
  const billing=priced?(waiting*minorAmount(task.billing.rate)+pending.reduce((sum,r)=>sum+minorAmount(r.billingTerms.rate),0))/100:null;
  const shares=priced?(waiting*minorAmount(task.reward)+pending.reduce((sum,r)=>sum+minorAmount(r.reward),0))/100:null;
  return {registered:signed.size,waiting,pending:pending.length,revisions,billing,shares};
}

function projectFigures(task,rows){
  const currency=taskCurrency(task);
  const money=n=>taskMoney(n,currency);
  const f=registrationForecast(task,rows,readLocal('projectRegistrations',[]));
  const approved=rows.filter(r=>r.status==='Approved').length;
  const metric=(label,value)=>'<div><dt>'+label+'</dt><dd>'+value+'</dd></div>';
  const rate=task.billing?.basis==='submission' && submissionLimit(task)===1;
  const total=f.waiting+f.pending;
  return (rate?'<p>Per approved set · '+money(task.billing.rate)+' client billing · '+money(task.reward)+' contributor · '+money((minorAmount(task.billing.rate)-minorAmount(task.reward))/100)+' Vetella before costs</p>':'')+
    '<dl class="task-finance">'+metric('Registered',f.registered)+metric('Awaiting submission',f.waiting)+metric('In review',f.pending)+metric('Revision requested',f.revisions)+metric('Approved',approved)+'</dl>'+
    (total && f.billing!==null?'<h4>Potential value · '+total+(total===1?' set':' sets')+'</h4>'+
      '<dl class="task-finance">'+metric('Client billing',money(f.billing))+metric('Contributor shares',money(f.shares))+metric('Vetella before costs',money((minorAmount(f.billing)-minorAmount(f.shares))/100))+'</dl>'+
      '<p>Estimate if all outstanding registrations and sets in review are approved. Excludes revisions and previously approved sets.</p>':'')+
    (approved?'<h4>Approved work</h4>'+financialSummary(rows,currency):'<p>No sets approved yet. Registration alone does not create a bill or payout.</p>');
}

export function projectFinances(tasks,rows){
  if(getSession()?.role!=='admin')return '';
  const projects=tasks.filter(t=>t.external&&(t.status==='published'||rows.some(r=>r.task===t.id)));
  if(!projects.length)return '';
  return '<section class="project-finances"><div class="row-top"><h2>Project finances</h2><button type="button" class="button outline" data-action="refresh-finances">Refresh</button></div>'+
    projects.map(t=>'<article class="work-row"><h3>'+esc(t.title)+'</h3>'+projectFigures(t,rows.filter(r=>r.task===t.id))+
      '<div class="work-row-actions"><a class="button outline" href="/workspace/tasks?item='+encodeURIComponent(t.id)+'">Manage project</a> <a class="button outline" href="/workspace/reviews">Review submissions</a></div></article>').join('')+'</section>';
}

export function taskAdministration(task) {
  const rows=entries().filter(row=>row.task===task.id);
  const currency=taskCurrency(task);
  const money=value=>taskMoney(value,currency);
  const participants=people().filter(person=>startedTasks(person.email).includes(task.id) || rows.some(row=>row.email===person.email));
  const roster=participants.map(person=>{
    const own=rows.filter(row=>row.email===person.email);
    const amount=taskFinancials(own);
    const update=taskUpdate(task.id,person.email);
    const profileStatus=suspended(person.email)?'Paused':task.assignee && task.assignee!==person.email?'Reassigned':taskStatus(task,person.email,own);
    return '<tr><th scope="row">'+esc(person.name)+'<small>'+esc(person.email)+'</small></th>'+
      '<td>'+status(profileStatus)+(update?.note?'<p class="work-text">'+esc(update.note)+'</p>':'')+'</td>'+
      '<td>'+own.length+' / '+submissionLimit(task)+'<small>'+own.filter(row=>row.status==='Approved').length+' approved</small></td>'+
      '<td>'+money(amount.shares)+'</td><td>'+money(amount.paid)+'</td><td>'+money(amount.due)+'</td></tr>';
  }).join('');
  const signed=task.external?readLocal('projectRegistrations',[]).filter(r=>r.task===task.id).map(r=>
    '<details><summary>'+esc(r.email)+' · '+r.signatures.length+' of 2 signed · '+esc(r.status||'Registration started')+'</summary>'+
    r.signatures.map(s=>'<p>'+esc(s.document.title)+' · '+esc(s.signer)+' · '+esc(s.at)+' · '+esc(s.version)+'</p>').join('')+'</details>').join(''):'';
  const applications=readLocal('taskEligibility',[]).filter(item=>item.task===task.id).map(record=>{
    const current=taskApplication(task,record.email);
    const label=current?.status??(record.status?'Previous criteria':'Answers recorded');
    return '<details><summary>'+esc(record.email)+' · '+esc(label)+'</summary><p>'+esc(dateLabel(record.date))+'</p>'+
      '<dl>'+record.answers.map(reply=>'<dt>'+esc(reply.question)+'</dt><dd class="work-text">'+esc(reply.answer)+'</dd>').join('')+'</dl>'+
      (record.feedback?'<p class="work-text">'+esc(record.feedback)+'</p>':'')+
      (task.requiresApproval && current?.status==='Pending'?'<form data-form="screen">'+hidden('id',record.id)+hidden('key',record.date)+
        select('decision','Screening result',[['Approved','Pass and grant access'],['Declined','Decline access']])+
        area('feedback','Feedback for contributor','',1000)+submit('Save decision')+'</form>':'')+'</details>';
  }).join('');
  const basis=billingOptions.find(([key])=>key===task.billing?.basis)?.[1];
  return '<section class="task-administration"><h4>Delivery progress</h4><p>'+participants.length+(task.peopleCap?' / '+task.peopleCap:'')+' contributors · '+rows.length+' received · '+rows.filter(r=>r.status==='Approved').length+(task.deliveryCap?' / '+task.deliveryCap:'')+' approved</p><h4>Task finances</h4>'+
    (task.external?projectFigures(task,rows):'<p>Current client rate · '+(basis?money(task.billing.rate)+' · '+esc(basis):'Billing rate unset')+'</p>'+financialSummary(rows,currency))+
    (task.external?'<h4>Registration signatures</h4>'+signed:'')+
    '<h4>Participants ('+participants.length+')</h4>'+
    (roster?'<div class="table-scroll" role="region" tabindex="0" aria-label="Task participants and payouts"><table class="participant-table">'+
      '<thead><tr><th scope="col">Contributor</th><th scope="col">Status</th><th scope="col">Submissions</th><th scope="col">Earned</th><th scope="col">Paid</th><th scope="col">Due</th></tr></thead><tbody>'+roster+'</tbody></table></div>':
      '<p>Contributors appear here after starting the task.</p>')+
    '<h4>Eligibility applications</h4>'+(task.criteria?'<p class="work-text">'+esc(task.criteria)+'</p>':'')+
    (applications||'<p>No applications yet.</p>')+'</section>';
}
