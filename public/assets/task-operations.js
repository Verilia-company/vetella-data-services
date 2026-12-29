import {memberButton} from './member-panel.js';
import {journey} from './project-journey.js';
import {suspended} from './commerce.js';
import {entries,people,startedTasks,taskStatus,taskUpdate} from './workspace-data.js';
import {taskApplication} from './task-readiness.js';
import {billingOptions,byTaskCurrency,minorAmount,submissionLimit,taskCurrency,taskFinancials,taskMoney} from './task-terms.js';
import {listing,area,dateLabel,esc,hidden,select,status,submit} from './workspace-ui.js';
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
      '<div><dt>Actual Vetella share after referral rewards</dt><dd>'+amount(totals.retained-pricedCosts)+'</dd></div>'+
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
    (total && f.billing!==null?'<h4>Remaining pipeline · '+total+(total===1?' set':' sets')+'</h4>'+
      '<dl class="task-finance">'+metric('Client billing',money(f.billing))+metric('Contributor shares',money(f.shares))+metric('Vetella before costs',money((minorAmount(f.billing)-minorAmount(f.shares))/100))+'</dl>'+
      '<p>Estimate if all outstanding registrations and sets in review are approved. Excludes revisions and previously approved sets.</p>':'')+
    (approved?'<h4>Approved work</h4>'+financialSummary(rows,currency):'<p>No sets approved yet. Registration alone does not create a bill or payout.</p>');
}

const earningsLink=task=>getSession()?.opsOwner?'<span data-share-task="'+esc(task.id)+'" data-share-currency="'+taskCurrency(task)+'"></span><a class="button outline" href="/workspace/operations?earnings=1&amp;project='+encodeURIComponent(task.id)+'">Admin earnings</a>':'';
export async function showVerifiedShares(app,api){
 const panels=[...app.querySelectorAll('[data-share-task]')];
 if(!panels.length)return;
 try{
   const figures=await api('project-ops',{op:'figures'});
   for(const el of panels){
     const f=figures[el.dataset.shareTask];
     if(!el.isConnected||!f)continue;
     const currency=el.dataset.shareCurrency;
     const amount=n=>n==null?'—':taskMoney(n/(currency==='USD'?100:1),currency);
     el.style.cssText='display:block;flex-basis:100%;font-weight:600;padding-block:10px;line-height:1.7';
     el.textContent='Potential Vetella share · '+amount(f.potential)+'  |  Actual share · '+amount(f.retained)+'  |  '+f.approved+' of '+f.active+' active contributors verified';
   }
 }catch{for(const el of panels)if(el.isConnected)el.textContent='Open Admin earnings to check the latest figures.';}
}
export function projectFinances(tasks,rows){
  if(getSession()?.role!=='admin')return '';
  const projects=tasks.filter(t=>t.status==='ended'||t.external&&(t.status==='published'||rows.some(r=>r.task===t.id)));
  if(!projects.length)return '';
  return '<section class="project-finances"><div class="row-top"><h2>Project finances</h2><button type="button" class="button outline" data-action="refresh-finances">Refresh</button></div>'+
    projects.map(t=>'<article class="work-row"><h3>'+esc(t.title)+'</h3>'+(t.status==='ended'&&t.reward==null?'<p>Awaiting contributor rate confirmation. No balances posted yet.</p>':t.status==='ended'?financialSummary(rows.filter(r=>r.task===t.id),taskCurrency(t)):projectFigures(t,rows.filter(r=>r.task===t.id)))+
      '<div class="work-row-actions"><a class="button outline" href="/workspace/tasks?item='+encodeURIComponent(t.id)+'">Open project</a> <a class="button outline" href="/workspace/tasks?item='+encodeURIComponent(t.id)+'&amp;view=reviews">Review submissions</a> '+earningsLink(t)+'</div></article>').join('')+'</section>';
}

export function taskAdministration(task,view) {
  if(getSession()?.role!=='admin')return '';

  const rows=entries().filter(row=>row.task===task.id);
  const currency=taskCurrency(task);
  const money=value=>taskMoney(value,currency);
  const registrations=readLocal('projectRegistrations',[]).filter(r=>r.task===task.id);
  const registry=new Map(registrations.map(r=>[r.email,r]));
  const participants=people().filter(person=>registry.has(person.email)||startedTasks(person.email).includes(task.id)||rows.some(row=>row.email===person.email));
  if(task.status==='ended'){
    const known=new Set(participants.map(p=>p.email));
    for(const row of rows)if(!known.has(row.email)){
      participants.push({email:row.email,name:'Awaiting account setup'});
      known.add(row.email);
    }
  }
  const counts=[['Participants',participants.length],['In review',rows.filter(r=>r.status==='Submitted').length],['Approved',rows.filter(r=>r.status==='Approved').length]];
  const phase=person=>{
    const record=registry.get(person.email);
    return task.external&&record?journey(task,record,rows.find(r=>r.email===person.email)).current:null;
  };
  const milestones=[
    ['Registration started',r=>r.signatures.length>0],['Documents signed',r=>r.signatures.length===2],
    ['Guidelines accepted',r=>r.guidelinesAt],['Optional video started',r=>r.playedAt],['Optional quiz passed',r=>r.trainingPassedAt],
    ['Code accessed',r=>r.codeAccessAt],['Store link tapped',r=>r.storeAt],
    ['Review requested',(r,s)=>s],['Approved',(r,s)=>s?.status==='Approved'],['Paid',(r,s)=>s?.paidAt]
  ];
  const hit=(p,i)=>{
    const r=registry.get(p.email);
    return r&&!r.withdrawn&&milestones[i][1](r,rows.find(s=>s.email===p.email));
  };
  if(view==='overview'){
    const funnel=task.id==='true-face-2026'?'<article class="work-row"><h3>Project milestones</h3><p>Tap a row to see participants. Earlier self-reported activity is excluded from training counts. People with Train Plex already installed can skip the store.</p>'+
    milestones.map(([label],i)=>{
      const n=participants.filter(p=>hit(p,i)).length;
      return '<a style="display:grid;gap:6px;padding:10px 0;color:inherit;text-decoration:none" href="/workspace/tasks?item='+encodeURIComponent(task.id)+'&amp;view=people&amp;milestone='+i+'"><span style="display:flex;justify-content:space-between">'+esc(label)+'<b>'+n+' ›</b></span><progress aria-label="'+esc(label)+'" style="width:100%;accent-color:#365ed5;height:8px" max="'+Math.max(1,participants.length)+'" value="'+n+'"></progress></a>';
    }).join('')+'</article>':'';
    const stages=new Map();
    if(task.external)for(const person of participants){
      const name=phase(person);
      if(name)stages.set(name,(stages.get(name)||0)+1);
    }
    const links=[...stages].map(([name,count])=>'<a class="button outline" href="/workspace/tasks?item='+encodeURIComponent(task.id)+'&amp;view=people&amp;stage='+encodeURIComponent(name)+'">'+esc(name)+' · '+count+'</a>').join('');
    return '<div class="project-counts">'+counts.map(([label,n])=>'<div><strong>'+n+'</strong><span>'+label+'</span></div>').join('')+'</div>'+funnel+(task.external?'<article class="work-row"><h3>Where contributors are now</h3><p>Playback and the quiz are recorded here. App actions do not prove partner approval.</p><div class="work-row-actions">'+links+'</div></article>':'');
  }
  if(view==='finances'&&task.status==='ended'&&task.reward==null)return '<p>Awaiting contributor rate confirmation. No balances posted yet.</p>';
  if(view==='finances'){
    const basis=billingOptions.find(([key])=>key===task.billing?.basis)?.[1];
    return '<section class="work-row"><h3>Project finances</h3>'+
      (task.external?projectFigures(task,rows):'<p>'+(basis?money(task.billing.rate)+' · '+esc(basis):'Billing rate unset')+'</p>'+financialSummary(rows,currency))+earningsLink(task)+'</section>';
  }
  const stage=typeof location==='undefined'?null:new URLSearchParams(location.search).get('stage');
  const filter=typeof location==='undefined'?null:new URLSearchParams(location.search).get('milestone');
  const index=filter!==null&&task.id==='true-face-2026'&&/^[0-9]$/.test(filter)?Number(filter):-1;
  const roster=participants.filter(person=>(!stage||phase(person)===stage)&&(index<0||hit(person,index))).map(person=>{
    const own=rows.filter(row=>row.email===person.email);
    const amount=taskFinancials(own);
    const update=taskUpdate(task.id,person.email);
    const profileStatus=suspended(person.email)?'Paused':task.assignee && task.assignee!==person.email?'Reassigned':taskStatus(task,person.email,own);
    const r=registry.get(person.email);
    const label=phase(person)??(suspended(person.email)?'Paused':r?.withdrawn?'Withdrawn':own.length?profileStatus:r?.status|| (r?'Signing documents':profileStatus));
    const proof=r?'<p>'+r.signatures.length+' of 2 documents signed</p>'+r.signatures.map(s=>
      '<p class="row-meta">'+esc(s.document.title)+' · '+esc(s.signer)+' · '+esc(new Date(s.at).toLocaleString('en-GB',{timeZone:'Africa/Kampala'}))+' EAT</p>').join(''):'';
    const checkpoints=r&&task.id==='true-face-2026'?'<details><summary>View progress evidence</summary><ul>'+[
       ['Guidelines accepted',r.guidelinesAt],['Playback saved · '+Math.floor(r.watchedSeconds||0)+'s',r.playedAt],
       ['Quiz passed and video confirmed',r.trainingPassedAt],['Code accessed',r.codeAccessAt],['Code copied',r.codeCopiedAt],
       ['Store link tapped',r.storeAt],['Already installed · reported',r.existingAppAt],
       ['Review requested',r.fullSetConfirmedAt],['Vendor verified by reviewer',own[0]?.vendorVerifiedAt],['Payment recorded',own[0]?.paidAt]
      ].map(([name,at])=>'<li>'+esc(name)+' · '+(at?esc(new Date(at).toLocaleString('en-GB',{timeZone:'Africa/Kampala'}))+' EAT':'Pending')+'</li>').join('')+'</ul></details>':'';
    return {state:label,search:person.name+' '+person.email+' '+(update?.note||''),html:'<div class="row-top"><h3>'+(task.id==='true-face-2026'&&memberButton(person.email)||esc(person.name))+'</h3>'+status(label)+'</div><p>'+esc(person.email)+'</p>'+
      (update?.note?'<p class="work-text">'+esc(update.note)+'</p>':'')+proof+checkpoints+
      '<p>'+own.length+' / '+submissionLimit(task)+' submitted · '+own.filter(row=>row.status==='Approved').length+' approved</p>'+
      '<p>Earned '+money(amount.shares)+' · Paid '+money(amount.paid)+' · Due '+money(amount.due)+'</p>'};
  });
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
  return (stage||index>=0?'<div class="row-top"><h3>'+esc(stage||milestones[index][0])+'</h3><a href="/workspace/tasks?item='+encodeURIComponent(task.id)+'&amp;view=people">All participants</a></div>':'')+(applications?'<h3>Eligibility applications</h3>'+(task.criteria?'<p class="work-text">'+esc(task.criteria)+'</p>':'')+applications:'')+
    listing(roster,{title:'participants',filters:[...new Set(roster.map(r=>r.state))],emptyTitle:'No participants yet',emptyText:'Contributors appear here when they start or sign a document.'});
}
