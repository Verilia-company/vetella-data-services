import {questionEditor} from './eligibility-form.js';
import {billingOptions,byTaskCurrency,defaultTaskCurrency,submissionLimit,taskCurrencies,taskCurrency,taskMoney} from './task-terms.js';
import {financialSummary} from './task-operations.js';
import {trainingRequirements,taskRequirements} from './task-readiness.js';
import {projects} from './projects.js';
import {assessments} from './competency.js';
import {courses,orders,money,suspended} from './commerce.js';
import {coursePath} from './course-view.mjs';
import {readLocal} from './contributor-state.js';
import {revisions} from './curriculum.js';
import {people,entries,tasks,discounts,skillTypes,profile,payoutTotals,taskCurrencyLocked} from './workspace-data.js';
import {tabPath,esc,hidden,submit,action,link,field,area,select,status,empty,dateLabel,metric,listing} from './workspace-ui.js';

export function receipts(rows,admin=false) {
  const catalog=courses(true);
  return listing(rows.map(o=>{
    const title=o.title??catalog.find(c=>c.id===o.course)?.title??'Course';
    const state=o.status==='paid'?'Paid':o.status==='pending'?'Awaiting payment':'Refunded';
    const ref=o.id.slice(0,8).toUpperCase();
    return {id:o.id,search:[title,o.email,o.id,o.code].join(' '),state,html:'<div class="row-top"><div><p class="row-meta">Receipt '+esc(ref)+' · '+dateLabel(o.date)+'</p><h3>'+esc(title)+'</h3></div>'+status(state)+'</div>'+
      '<p>'+money(o.amount)+(o.saving?' · Saved '+money(o.saving)+' with '+esc(o.code):'')+'</p>'+
      (admin?'<p>'+esc(o.email)+'</p>':'')+
      (admin && o.status==='pending'?'<form data-form="confirm-payment">'+hidden('id',o.id)+field('reference','Payment reference','','required minlength="2" maxlength="160"')+submit('Confirm received payment')+'</form>':admin && o.status==='paid'?'<details><summary>Refund order</summary><form data-form="refund">'+hidden('id',o.id)+'<p>Record a completed refund of '+money(o.amount)+' and revoke this purchase.</p>'+submit('Record refund')+'</form></details>':
      !admin && o.status==='paid'?link(coursePath(o.course),'Open course'):'')};
  }),{title:'orders',filters:['Awaiting payment','Paid','Refunded'],placeholder:'Course, email or receipt',emptyTitle:'No purchases yet',emptyText:'Orders appear here with the price paid and a receipt reference.',cta:admin?'':link('/academy','Explore courses')});
}
export function reviewCards(rows,admin=false) {
  return listing(rows.map(s=>{
    const history=s.history??[];
    return {id:s.id,search:s.title+' '+s.email,state:s.status,html:'<div class="row-top"><div><p class="row-meta">'+esc(admin?s.email:dateLabel(s.date))+'</p><h3>'+esc(s.title)+(s.number?' · Submission '+s.number:'')+'</h3></div>'+status(s.status)+'</div>'+
      (s.feedback?'<p class="work-feedback"><strong>Reviewer feedback</strong><br>'+esc(s.feedback)+'</p>':'')+
      '<details><summary>Submission details</summary><p class="work-text">'+esc(s.work)+'</p>'+
      (history.length?'<h4>Previous submissions</h4>'+history.map(h=>'<p>'+esc(h.status)+' · '+esc(dateLabel(h.date))+'</p><p class="work-text">'+esc(h.work)+'</p><p>'+esc(h.feedback??'')+'</p>').join(''):'')+'</details>'+
      (admin && s.status==='Submitted'?'<details><summary>Review work</summary><form data-form="review">'+hidden('id',s.id)+select('decision','Decision',[['Approved','Approve work'],['Revision requested','Request revision']])+area('feedback','Feedback for the contributor','',2000)+submit('Save decision')+'</form></details>':'')};
  }),{title:'submissions',filters:['Submitted','Revision requested','Approved'],emptyTitle:'No submissions yet',emptyText:admin?'Submitted tasks will enter this review queue.':'Start a task and submit your work to receive feedback.'});
}
function courseManagement() {
  const editions=revisions();
  const items=courses(true).map(c=>{
    const state=c.draftOnly || !c.published?'Draft':'Published';
    return {search:c.title+' '+c.category,state,html:'<div class="row-top"><div><p class="row-meta">'+esc(c.category)+' · '+c.lessons+' lessons</p><h3>'+esc(c.title)+'</h3></div>'+status(state)+'</div>'+
      '<p>'+(c.price?money(c.price):'Free')+' · Position '+c.position+(editions[c.id]?.draft?' · Curriculum draft saved':'')+'</p>'+
      '<p>'+c.videos+' video sessions ('+(c.playlists??0)+' playlists) · '+(c.readings??0)+' readings · '+(c.assessments?.length??1)+' assessments · '+c.questions+' questions</p>'+
      '<div class="work-row-actions">'+link('/course-studio?course='+encodeURIComponent(c.id),'Edit curriculum')+
      (!c.draftOnly?link(coursePath(c.id),'View course'):'')+'</div>'+
      '<details><summary>Pricing and visibility</summary><form data-form="course">'+hidden('id',c.id)+field('position','Catalogue position',c.position,'type="number" min="1" max="999" required')+
      field('price','Course price in UGX · 0 for free',c.price,'type="number" min="0" max="99999999" required')+
      select('published','Enrolment',[['yes','Open enrolment'],['no','Close enrolment']],c.published?'yes':'no')+
      (c.draftOnly?'<p>The course becomes available after the curriculum is published.</p>':'')+submit('Save settings')+'</form></details>'};
  });
  return '<div class="work-toolbar">'+link('/course-studio?new=1','Create course','primary')+link('/academy','View catalogue')+action('export-catalogue','Download inventory CSV')+'</div>'+
    listing(items,{title:'courses',filters:['Published','Draft'],placeholder:'Course title or specialty'});
}
function directory() {
  const invite='<section class="work-row"><h2>Invite an administrator</h2><form data-form="admin-invite">'+
    field('address','Google account email','','type="email" required maxlength="254" autocomplete="email"')+
    submit('Send invitation')+'</form><p data-invite-status role="status"></p></section>';
  return invite+listing(people().map(p=>{
    const state=suspended(p.email)?'Paused':'Active';
    const started=Object.keys(readLocal('vetella-academy-progress-v1:'+p.email,{})).length;
    const works=entries().filter(s=>s.email===p.email);
    const fields=p.role==='client'?[['Organisation',p.organisation],['Job title',p.jobTitle]]:
      [['Specialty',p.skill],['Languages',p.languages],['Availability',p.availability],
        ['Country',p.country],['State / province / region',p.region],['City',p.city],['Contact',p.contact],['Phone',p.phone],
        ['Language levels',p.languageRows?.map(x=>x.name+' · '+x.proficiency).join(', ')],
        ['Skills',p.skillRows?.map(x=>x.name+' · '+x.level+' · Paid work '+x.paid).join(', ')],
        ['Education',p.education],['Institution',p.institution],['Field',p.industry],['Occupation',p.occupation],['Experience',p.experience],
        ['Devices',p.devices?.join(', ')],['Operating systems',p.systems?.join(', ')],['Internet',p.connection],['Camera',p.camera],['Microphone',p.microphone],['Quiet room',p.quiet],
        ['Weekly hours',p.hours],['Days',p.days?.join(', ')],['Times',p.shifts?.join(', ')],['Earliest start',p.start],['Payout method',p.payout],
        ['Mobile money number',p.mobileMoneyNumber],['Bank account name',p.paymentAccountName],['Bank account number',p.paymentAccountNumber]];
    return {search:[p.name,p.email,...fields.map(([,value])=>value)].join(' '),state,html:'<div class="row-top"><div><h3>'+esc(p.name)+'</h3><p>'+esc(p.email)+' · '+(p.role==='client'?'Client':'Contributor')+'</p></div>'+status(state)+'</div>'+
      (p.role==='client'?'<p>'+projects().filter(item=>item.owner===p.email).length+' projects</p>':'<p>'+started+' courses started · '+works.length+' submissions</p>')+'<details><summary>Profile and account access</summary><dl class="work-definition">'+
      fields.map(([l,v])=>'<div><dt>'+l+'</dt><dd>'+esc(v||'Not supplied')+'</dd></div>').join('')+'</dl>'+
      '<form data-form="user">'+hidden('email',p.email)+hidden('intent',state==='Paused'?'activate':'pause')+submit(state==='Paused'?'Reactivate account':'Pause account','outline')+'</form></details>'};
  }),{title:'users',filters:['Active','Paused'],placeholder:'Name, email, language or specialty'});
}
function promotions() {
  const choices=[['','All paid courses'],...courses().map(c=>[c.id,c.title])];
  return '<details class="work-create"><summary>Create discount code</summary><form data-form="promo">'+
    field('code','Code','','required maxlength="24" pattern="[A-Za-z0-9\\-]{3,24}" placeholder="ACADEMY20"')+
    field('percent','Discount percentage','20','type="number" min="1" max="100" required')+
    select('course','Applies to',choices)+submit('Create discount')+'</form></details>'+
    listing(discounts().map(d=>({search:d.code,state:d.active?'Active':'Paused',html:'<div class="row-top"><h3>'+esc(d.code)+'</h3>'+status(d.active?'Active':'Paused')+'</div><p>'+d.percent+'% off · '+esc(choices.find(([v])=>v===d.course)?.[1]??'Course')+'</p>'+
      '<form data-form="promo-status">'+hidden('code',d.code)+hidden('active',!d.active)+submit(d.active?'Pause code':'Activate code','outline')+'</form>'})),
    {title:'codes',filters:['Active','Paused'],emptyTitle:'No discount codes',emptyText:'Create a percentage discount for one course or the entire paid catalogue.'});
}
export function earnings(rows,admin=false) {
  const approved=rows.filter(s=>s.status==='Approved' && s.reward>0);
  return byTaskCurrency(approved).map(([currency,group])=>{
    const {due,paid}=payoutTotals(group);
    return '<div class="summary-strip"><div><span>Awaiting payout · '+currency+'</span><strong>'+taskMoney(due,currency)+'</strong></div>'+
      '<div><span>Recorded as paid · '+currency+'</span><strong>'+taskMoney(paid,currency)+'</strong></div></div>';
  }).join('')+
    listing(approved.map(s=>({id:s.id,search:s.title+' '+s.email,state:s.paidAt?'Paid':'Due',html:'<div class="row-top"><div><h3>'+esc(s.title)+'</h3><p>'+taskMoney(s.reward,taskCurrency(s))+(admin?' · '+esc(s.email):'')+'</p></div>'+status(s.paidAt?'Paid':'Due')+'</div>'+
      (s.paidAt?'<p>Recorded '+dateLabel(s.paidAt)+'</p>':admin?'<details><summary>Record payout</summary><p>Confirm the contributor has received '+taskMoney(s.reward,taskCurrency(s))+'.</p><form data-form="payout">'+hidden('id',s.id)+submit('Record completed payout')+'</form></details>':'')})),
    {title:'payouts',filters:['Paid','Due'],emptyTitle:'No approved rewards yet',emptyText:'Rewards appear after a reviewer approves a task with a stated reward.'});
}
export function operations(tab,tasks) {
  if(tab==='Task finances')return financialSummary(entries())+earnings(entries(),true);
  const ledger=orders();
  if(tab==='Enquiries')return listing(readLocal('enquiries',[]).map(v=>({search:v.email+' '+v.organisation,state:v.status,html:'<h3>'+esc(v.organisation)+'</h3><p>'+esc(v.email)+' · '+dateLabel(v.date)+'</p><p>'+esc(v.service)+' · '+esc(v.timeline)+'</p><p class="work-text">'+esc(v.scope)+'</p>'+status(v.status)+(v.status==='New'?'<form data-form="resolve-enquiry">'+hidden('id',v.id)+submit('Mark handled')+'</form>':'')})),{title:'enquiries',filters:['New','Handled'],emptyTitle:'No enquiries yet'});
  if(tab==='Courses')return courseManagement();
  if(tab==='Users')return directory();
  if(tab==='Reviews')return reviewCards(entries(),true);
  if(tab==='Discounts')return promotions();
  if(tab==='Orders') {
    return '<div class="summary-strip"><div><span>Net sales</span><strong>'+money(ledger.filter(o=>o.status==='paid').reduce((n,o)=>n+o.amount,0))+'</strong></div><div><span>Refunded</span><strong>'+money(ledger.filter(o=>o.status==='refunded').reduce((n,o)=>n+o.amount,0))+'</strong></div></div>'+
      (ledger.length?action('export-orders','Export orders CSV'):'')+receipts(ledger,true);
  }
  const waiting=entries().filter(s=>s.status==='Submitted');
  const projectQueue=projects().filter(p=>['Brief received','Scoping','In production'].includes(p.status));
  const assessorQueue=assessments().filter(a=>['Awaiting assignment','Fresh task required','Awaiting assessment'].includes(a.status));
  const drafts=tasks.filter(t=>t.status==='draft');
  return '<div class="work-metrics">'+metric('Contributors',people().filter(p=>p.role!=='client').length,'users')+metric('Published tasks',tasks.filter(t=>t.status==='published').length,'tasks')+
    metric('Awaiting review',waiting.length,'reviews')+metric('Open courses',courses().filter(c=>c.published).length,'courses')+'</div>'+
    '<h2>Needs attention</h2><div class="work-rows">'+
    (waiting.length?'<article class="work-row"><h3>'+waiting.length+(waiting.length===1?' submission':' submissions')+' to review</h3><p>Inspect the work and give contributors a decision.</p>'+link(tabPath('reviews'),'Open review queue')+'</article>':'')+
    (drafts.length?'<article class="work-row"><h3>'+drafts.length+' unpublished tasks</h3>'+link(tabPath('tasks'),'Review task drafts')+'</article>':'')+
    (projectQueue.length?'<article class="work-row"><h3>'+projectQueue.length+' client projects in operations</h3>'+link(tabPath('projects'),'Open projects')+'</article>':'')+
    (assessorQueue.length?'<article class="work-row"><h3>'+assessorQueue.length+' specialty assessments need a reviewer</h3>'+link(tabPath('assessments'),'Open assessments')+'</article>':'')+
    (!projectQueue.length&&!assessorQueue.length&&!waiting.length&&!drafts.length?empty('Your review queue is clear','Published tasks and submitted work will appear in the workspace.',link(tabPath('tasks'),'Manage tasks')):'')+
    '</div><h2>Course operations</h2><div class="work-row-actions">'+link('/course-studio?new=1','Create a course')+link(tabPath('discounts'),'Manage discounts')+link(tabPath('orders'),'View orders')+'</div>';
}
export function taskForm(task) {
  const all=people().filter(p=>p.role==='contributor' && (!suspended(p.email) || p.email===task?.assignee));
  const specialties=new Set([...skillTypes,...tasks().map(item=>item.skill).filter(Boolean)]);
  const currency=task?taskCurrency(task):defaultTaskCurrency;
  const locked=taskCurrencyLocked(task);
  const amountAttrs='type="number" inputmode="decimal" min="0" max="99999999" step="'+(currency==='USD'?'.01':'1')+'"';
  const currencyField=locked?'<p>Task currency · '+esc(taskCurrencies[currency])+'</p>'+hidden('currency',currency):
    select('currency','Task currency',Object.entries(taskCurrencies),currency);
  return '<form data-form="task">'+hidden('id',task?.id??'')+
    field('title','Task title',task?.title,'required maxlength="100"')+
    area('description','Summary',task?.description,300)+area('instructions','Instructions',task?.instructions)+
    field('url','Materials link (optional)',task?.url,'maxlength="1600"')+
    currencyField+'<div class="work-pair">'+field('skill','Specialty',task?.skill??'', 'list="task-specialties" maxlength="80" required placeholder="Choose or type a specialty"')+
    '<datalist id="task-specialties">'+Array.from(specialties,skill=>'<option value="'+esc(skill)+'"></option>').join('')+'</datalist>'+
    field('reward','Reward on approval ('+currency+')',task?.reward??0,amountAttrs+' required')+'</div>'+
    '<details class="task-training"><summary>Training required to start</summary><fieldset><legend>Select all prerequisites, or leave empty for none</legend>'+
    trainingRequirements(task).map(([value,label])=>'<label><input type="checkbox" name="requirements" value="'+esc(value)+'" '+(taskRequirements(task).includes(value)?'checked':'')+'>'+esc(label)+'</label>').join('')+'</fieldset></details>'+
    select('requiresApproval','Eligibility approval',[['yes','Admin must approve applications'],['no','Start after meeting prerequisites']],task && !task.requiresApproval?'no':'yes')+
    '<label>Eligibility criteria (optional)<textarea name="criteria" rows="3" maxlength="2000">'+esc(task?.criteria??'')+'</textarea></label>'+
    questionEditor(task?.questions)+
    '<fieldset><legend>Submission schedule</legend><div class="work-pair">'+
    field('submissionLimit','Submissions per contributor',submissionLimit(task),'type="number" min="1" max="100" required')+
    field('submissionsOpen','Submissions open (optional)',task?.submissionsOpen,'type="date"')+
    field('submissionsClose','Last day for new submissions (optional)',task?.submissionsClose,'type="date"')+
    '</div><p>Use 1 for one-off tasks, or set a higher limit for repeat deliveries. Dates use Kampala time. Requested revisions can be sent after the deadline.</p></fieldset>'+
    '<fieldset><legend>Client billing</legend><div class="work-pair">'+
    select('billingBasis','Charge client',billingOptions,task?.billing?.basis??'submission')+
    field('billingRate','Client billing amount ('+currency+')',task?.billing?.rate,amountAttrs)+
    '</div><p>Leave billing blank if the amount is unknown. Rates use the selected currency and apply to future submissions.</p></fieldset>'+
    select('projectId','Linked client project',[['','Independent task'],...projects().filter(p=>p.status==='In production'||p.id===task?.projectId).map(p=>[p.id,p.title])],task?.projectId??'')+
    select('assignee','Visible to',[['','All contributors'],...all.map(p=>[p.email,p.name+' · '+p.email])],task?.assignee??'')+
    field('due','Target date (optional)',task?.due,'type="date"')+
    groupButtons(submit(task?'Save task changes':'Save task draft')+action('cancel-edit','Cancel'))+'</form>';
}
export const groupButtons=html=>'<div class="work-row-actions">'+html+'</div>';
