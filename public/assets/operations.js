import {memberButton} from './member-panel.js';
import {campaignForm} from './promotion-admin.js';
import {paidPoints,freePoints} from './learning-points.js';

import {billingOptions,byTaskCurrency,defaultTaskCurrency,submissionLimit,taskCurrencies,taskCurrency,taskMoney} from './task-terms.js';
import {financialSummary} from './task-operations.js';
import {readiness,trainingRequirements,taskRequirements} from './task-readiness.js';
import {projects} from './projects.js';
import {assessments} from './competency.js';
import {courses,orders,money,suspended,owns} from './commerce.js';
import {coursePath} from './course-view.mjs';
import {learningPath,alignedProgress} from './course-progress.js';
import {offer} from './course-offer.js';
import {followUpStage,needsCall,closesAt} from './payment-followup.js';
import {failureSummary} from './payment-failure.js';
import {shareButton} from './share-link.js';
import {readLocal,progressKey,getSession} from './contributor-state.js';
import {revisions} from './curriculum.js';
import {primaryMissing} from './profile-options.js';
import {people,entries,tasks,discounts,skillTypes,profile,payoutTotals,taskCurrencyLocked} from './workspace-data.js';
import {tabPath,esc,hidden,submit,action,link,field,area,select,status,empty,dateLabel,metric,listing} from './workspace-ui.js';

// Why Mobile Money prompts failed in the last 30 days, and how many prompts succeeded.
function paymentFailures(orders){
  const groups=failureSummary(orders,30);
  if(!groups.length)return '';
  const failed=groups.reduce((n,g)=>n+g.count,0);
  const month=Date.now()-30*864e5;
  const paid=orders.filter(o=>o.status==='paid'&&o.reviewedBy==='ioTec'&&Date.parse(o.updated??o.date)>=month).length;
  return '<section class="payment-failures" aria-label="Why payments failed"><h3>Why payments failed · last 30 days</h3>'+
    '<p class="row-meta">'+paid+' Mobile Money payment'+(paid===1?'':'s')+' succeeded and '+failed+' attempt'+(failed===1?'':'s')+' failed. '+
    'Orders from before 16 Dec show only their latest failure.</p><ul>'+
    groups.map(g=>'<li><strong>'+g.count+'</strong> '+esc(g.label)+'</li>').join('')+'</ul></section>';
}
export function receipts(rows,admin=false) {
  const catalog=courses(true);
  return listing(rows.map(o=>{
    const title=o.title??catalog.find(c=>c.id===o.course)?.title??'Course';
    const state=o.status==='cancelled'?'Cancelled':o.status==='expired'?'Closed unpaid':o.status==='paid'?'Paid':o.status==='pending'?'Awaiting payment':'Refunded';
    const ref=o.id.slice(0,8).toUpperCase();
    return {id:o.id,search:[title,o.email,o.id,o.code].join(' '),state,html:'<div class="row-top"><div><p class="row-meta">Receipt '+esc(ref)+' · '+dateLabel(o.date)+'</p><h3>'+esc(title)+'</h3></div>'+status(state)+'</div>'+
      '<p>'+money(o.amount)+(o.points?' · '+o.points+' points':'')+(o.saving?' · Saved '+money(o.saving)+' with '+esc(o.code):'')+'</p>'+
      (!admin&&o.status==='pending'&&o.followUp?.final?'<p>This order closes on '+dateLabel(new Date(closesAt(o)).toISOString())+'. You can order again after that.</p>':'')+
      (!admin&&o.status==='expired'?'<p>Closed because no payment was received.</p>'+link(coursePath(o.course),'Order again'):'')+
      (!admin&&o.status==='pending'?link(coursePath(o.course),o.iotecAttempt?'Check payment':'Continue checkout'):'')+
      (!admin&&o.status==='pending'&&!o.iotecAttempt&&o.points?'<details><summary>Release reserved points</summary><form data-form="cancel-order">'+hidden('id',o.id)+'<p>Only cancel if you have not sent money. This releases '+o.points+' points.</p>'+submit('Cancel unpaid order')+'</form></details>':'')+
      (admin?'<p>'+esc(o.email)+'</p>':'')+
      (admin&&(o.status==='pending'||o.status==='expired')?'<p class="row-meta">'+(needsCall(o)?status('Call learner')+' ':'')+esc(followUpStage(o))+'</p>':'')+
      (admin && o.status==='pending' && o.iotecAttempt?'<p>ioTec collection pending · '+esc(o.iotecAttempt)+'</p>':admin && o.status==='pending'?'<form data-form="confirm-payment">'+hidden('id',o.id)+field('reference','Payment reference','','required minlength="2" maxlength="160"')+submit('Confirm received payment')+'</form>':admin && o.status==='paid'?'<details><summary>Refund order</summary><form data-form="refund">'+hidden('id',o.id)+'<p>Record a completed refund of '+money(o.amount)+' and revoke this purchase.</p>'+submit('Record refund')+'</form></details>':
      !admin && o.status==='paid'?link(coursePath(o.course),'Open course'):'')};
  }),{title:'orders',filters:['Awaiting payment','Paid','Refunded','Cancelled','Closed unpaid'],placeholder:'Course, email or receipt',emptyTitle:'No purchases yet',emptyText:'Orders appear here with the price paid and a receipt reference.',cta:admin?'':link('/academy','Explore courses')});
}
export function reviewCards(rows,admin=false,project=false) {
  return listing(rows.map(s=>{
    const history=s.history??[];
    return {id:s.id,search:s.title+' '+s.email,state:s.status,html:'<div class="row-top"><div><p class="row-meta">'+(admin?memberButton(s.email)+'<br>'+esc(s.email):esc(dateLabel(s.date)))+'</p><h3>'+esc(s.title)+(s.number?' · Submission '+s.number:'')+'</h3></div>'+status(s.status)+'</div>'+
      (s.feedback?'<p class="work-feedback"><strong>Reviewer feedback</strong><br>'+esc(s.feedback)+'</p>':'')+
      '<details'+(project?' open':'')+'><summary>Submission details</summary><p class="work-text">'+esc(s.work)+'</p>'+
      (history.length?'<h4>Previous submissions</h4>'+history.map(h=>'<p>'+esc(h.status)+' · '+esc(dateLabel(h.date))+'</p><p class="work-text">'+esc(h.work)+'</p><p>'+esc(h.feedback??'')+'</p>').join(''):'')+'</details>'+
      (admin && s.status==='Submitted'?'<details'+(project?' open':'')+'><summary>Review work</summary><form data-form="review">'+hidden('id',s.id)+select('decision','Decision',[['Approved','Approve work'],['Revision requested','Request revision']])+(s.task==='true-face-2026'?'<label><input type="checkbox" name="vendorVerified" value="yes"> Required for approval only. I verified that the Train Plex report credits Vetella’s vendor code for this approved full set.</label>':'')+area('feedback','Feedback for the contributor','',2000)+submit('Save decision')+'</form></details>':'')};
  }),{title:'submissions',filters:['Submitted','Revision requested','Approved'],emptyTitle:'No submissions yet',emptyText:admin?'Submitted tasks will enter this review queue.':'Start a task and submit your work to receive feedback.'});
}
// Permanent deletion. The server checks the typed email and refuses administrators and your own account.
function deleteAccountForm(p){
  return '<details class="danger-zone"><summary>Delete account permanently</summary>'+
    '<p>This removes '+esc(p.name||p.email)+'’s sign-in, profile, learning progress, certificates, applications, submissions, chats, notifications and devices. It can’t be undone.</p>'+
    '<p>Paid or refunded course orders, recorded payouts and price-test data are kept without their name or email, so revenue and test results stay correct.</p>'+
    '<form data-form="delete-account">'+hidden('email',p.email)+
    field('confirm','Type '+p.email+' to confirm','','required autocomplete="off" spellcheck="false" maxlength="254"')+
    submit('Delete account permanently','danger')+'</form></details>';
}
export function learnerCourses(user){
  return courseManagement(user);
}
function courseManagement(learner=null) {
  const editions=learner?{}:revisions();
  const records=learner?readLocal(progressKey(),{}):{};
  const pending=new Set(learner?orders().filter(o=>o.email===learner.email&&o.status==='pending').map(o=>o.course):[]);
  const items=courses(!learner).filter(c=>!learner||(!c.draftOnly&&(c.published||owns(learner.email,c.id)))).map(c=>{
    const owned=learner&&owns(learner.email,c.id);
    const unlocked=owned||!c.price;
    const path=learner&&unlocked?learningPath(alignedProgress(records[c.id],c),c):null;
    const state=learner?(path&&path.done===path.max?'Completed':path?.done?'In progress':owned?'Enrolled':pending.has(c.id)?'Payment pending':'Available'):
      c.draftOnly || !c.published?'Draft':'Published';
    const counts=[['videos',c.videos],['playlists',c.playlists],['readings',c.readings],['assessments',c.assessments?.length??1],['questions',c.questions]];
    const search=c.title+' '+c.category;
    const heading='<div class="course-heading"><span data-art="'+esc(c.id)+'"></span><div><div class="course-byline"><span>'+esc(c.category)+'</span>'+status(state)+'</div><h3>'+esc(c.title)+'</h3></div></div>'+
      '<div class="course-info"><span'+(learner&&!owned&&c.experiment?' data-price-course="'+esc(c.id)+'"':'')+'>'+(owned?'Purchased':!learner&&c.testRange?c.testRange:c.legacyAccess?'Enrolled':c.price?money(c.price):'Free')+'</span><span>'+c.lessons+' lessons</span><span>'+(learner?c.minutes+' min':'Position '+c.position)+'</span></div>';
    const resources='<div class="course-resources">'+counts.filter(([key,count])=>key!=='playlists'||count).map(([key,count])=>'<span data-resource="'+key+'">'+(count??0)+'</span>').join('')+'</div>';
    if(learner){
      const label=!unlocked?(pending.has(c.id)?'Continue checkout':'Enrol now'):path.done===path.max?'View completion':path.done?'Continue learning':'Start course';
      const url=coursePath(c.id)+(path?.done?'#'+path.next:'');
      return {search,state,html:heading+resources+
        (path?.done?'<div class="learn-progress"><progress aria-label="Course progress" value="'+path.done+'" max="'+path.max+'"></progress>'+Math.round(100*path.done/path.max)+'%</div>':'')+
        '<div class="learner-actions">'+link(url,label,'primary')+(c.published?shareButton('course',c.title,coursePath(c.id)):'')+'</div>'+
        (c.published?offer(c):'')};
    }
    return {search,state,html:heading+
      '<p>Course referrals · '+(c.testRange?'20% of payments in points':c.price?'Up to '+paidPoints(c.price)+' points per confirmed purchase':freePoints+' points per certificate')+'</p>'+
      (editions[c.id]?.draft?'<p>Curriculum draft saved</p>':'')+
      resources+
      '<div class="work-row-actions">'+link('/workspace/courses/editor?course='+encodeURIComponent(c.id),'Edit curriculum')+
      (!c.draftOnly?link(coursePath(c.id),'View course'):'')+'</div>'+
      campaignForm(c)+'<details><summary>Pricing and visibility</summary><form data-form="course">'+hidden('id',c.id)+field('position','Catalogue position',c.position,'type="number" min="1" max="999" required')+
      select('pricingMode','Pricing mode',[['test','A/B test · UGX 5,000–50,000'],['fixed','Fixed price']],c.pricingMode??'test')+
      field('price','Fixed price in UGX · used only in fixed mode',c.price,'type="number" min="0" max="99999999" required')+
      select('published','Enrolment',[['yes','Open enrolment'],['no','Close enrolment']],c.published?'yes':'no')+
      (c.draftOnly?'<p>The course becomes available after the curriculum is published.</p>':'')+submit('Save settings')+'</form></details>'};
  });
  if(learner)return '<div class="work-toolbar course-tools">'+link(tabPath('certificates'),'Certificates')+link(tabPath('purchases'),'Purchases')+'</div>'+
    listing(items,{title:'courses',filters:['Available','Enrolled','In progress','Completed','Payment pending'],placeholder:'Course title or specialty',emptyTitle:'No courses available',emptyText:'Check back for new courses.'});
  return '<div class="work-toolbar course-tools">'+link('/workspace/courses/editor?new=1','Create course','primary')+link('/academy','View catalogue')+link('/workspace/pricing','Price tests')+action('export-catalogue','Download inventory CSV')+'</div>'+
    listing(items,{title:'courses',filters:['Published','Draft'],placeholder:'Course title or specialty'});
}
function directory() {
  const invite='<section class="work-row"><h2>Invite an administrator</h2><form data-form="admin-invite">'+
    field('address','Google account email','','type="email" required maxlength="254" autocomplete="email"')+
    submit('Send invitation')+'</form><p data-invite-status role="status"></p></section>';
  return invite+listing(people().map(p=>{
    const state=suspended(p.email)?'Paused':p.role==='contributor'&&primaryMissing(p).length?'Incomplete':'Active';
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
    return {search:[p.name,p.email,...fields.map(([,value])=>value)].join(' '),state,html:'<div class="row-top"><div><h3>'+(memberButton(p.email)||esc(p.name))+'</h3><p>'+esc(p.email)+' · '+(p.role==='client'?'Client':'Contributor')+'</p></div>'+status(state)+'</div>'+
      (p.role==='client'?'<p>'+projects().filter(item=>item.owner===p.email).length+' projects</p>':'<p>'+started+' courses started · '+works.length+' submissions</p>')+'<details><summary>Profile and account access</summary><dl class="work-definition">'+
      fields.map(([l,v])=>'<div><dt>'+l+'</dt><dd>'+esc(v||'Not supplied')+'</dd></div>').join('')+'</dl>'+
      '<form data-form="user">'+hidden('email',p.email)+hidden('intent',state==='Paused'?'activate':'pause')+submit(state==='Paused'?'Reactivate account':'Pause account','outline')+'</form></details>'+
      (p.email===getSession()?.email?'':deleteAccountForm(p))};
  }),{title:'users',filters:['Active','Incomplete','Paused'],placeholder:'Name, email, language or specialty'});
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
export function earnings(rows,admin=false,project=false) {
  const approved=rows.filter(s=>s.status==='Approved' && s.reward>0);
  return byTaskCurrency(approved).map(([currency,group])=>{
    const {due,paid}=payoutTotals(group);
    return '<div class="summary-strip"><div><span>Awaiting payout · '+currency+'</span><strong>'+taskMoney(due,currency)+'</strong></div>'+
      '<div><span>Recorded as paid · '+currency+'</span><strong>'+taskMoney(paid,currency)+'</strong></div></div>';
  }).join('')+
    listing(approved.map(s=>({id:s.id,search:s.title+' '+s.email,state:s.paidAt?'Paid':'Due',html:'<div class="row-top"><div><h3>'+esc(s.title)+'</h3><p>'+taskMoney(s.reward,taskCurrency(s))+(s.earlyBonus?' including '+taskMoney(s.earlyBonus,taskCurrency(s))+' early bonus':'')+(admin?' · '+esc(s.email):'')+'</p></div>'+status(s.paidAt?'Paid':'Due')+'</div>'+
      (s.paidAt?'<p>Recorded '+dateLabel(s.paidAt)+'</p>':admin?'<details'+(project?' open':'')+'><summary>Record payout</summary><p>Confirm the contributor has received '+taskMoney(s.reward,taskCurrency(s))+'.</p><form data-form="payout">'+hidden('id',s.id)+submit('Record completed payout')+'</form></details>':'')})),
    {title:'payouts',filters:['Paid','Due'],emptyTitle:'No approved rewards yet',emptyText:'Rewards appear after a reviewer approves a task with a stated reward.'});
}
export function operations(tab,tasks) {
  if(tab==='Task finances')return financialSummary(entries())+earnings(entries(),true);
  const ledger=orders();
  if(tab==='Enquiries')return listing(readLocal('enquiries',[]).map(v=>({search:[v.email,v.organisation,v.service,v.id].join(' '),state:v.status,html:'<p class="row-meta">Reference '+esc(v.id.slice(0,8).toUpperCase())+'</p><h3>'+esc(v.organisation)+'</h3><p>'+esc(v.email)+' · '+dateLabel(v.date)+'</p><p>'+esc(v.service)+(v.timeline?' · '+esc(v.timeline):'')+'</p><p class="work-text">'+esc(v.scope)+'</p>'+status(v.status)+(v.status==='New'?'<form data-form="resolve-enquiry">'+hidden('id',v.id)+submit('Mark handled')+'</form>':'')})),{title:'enquiries',placeholder:'Reference, topic or email',filters:['New','Handled'],emptyTitle:'No enquiries yet'});
  if(tab==='Courses')return courseManagement();
  if(tab==='Users')return directory();
  if(tab==='Reviews')return reviewCards(entries(),true);
  if(tab==='Discounts')return promotions();
  if(tab==='Orders') {
    return '<div class="summary-strip"><div><span>Net sales</span><strong>'+money(ledger.filter(o=>o.status==='paid').reduce((n,o)=>n+o.amount,0))+'</strong></div><div><span>Refunded</span><strong>'+money(ledger.filter(o=>o.status==='refunded').reduce((n,o)=>n+o.amount,0))+'</strong></div></div>'+
      paymentFailures(ledger)+
      (ledger.length?action('export-orders','Export orders CSV'):'')+receipts(ledger,true);
  }
  const waiting=entries().filter(s=>s.status==='Submitted');
  const projectQueue=projects().filter(p=>['Brief received','Scoping','In production'].includes(p.status));
  const assessorQueue=assessments().filter(a=>['Awaiting assignment','Fresh task required','Awaiting assessment'].includes(a.status));
  const drafts=tasks.filter(t=>t.status==='draft');
  return '<div class="work-metrics">'+metric('Contributors',people().filter(p=>p.role!=='client').length,'users')+metric('Published tasks',tasks.filter(t=>t.status==='published'&&(!t.stage||t.stage==='Confirmed')).length,'tasks')+
    metric('Awaiting review',waiting.length,'reviews')+metric('Open courses',courses().filter(c=>c.published).length,'courses')+'</div>'+
    '<h2>Needs attention</h2><div class="work-rows">'+
    (waiting.length?'<article class="work-row"><h3>'+waiting.length+(waiting.length===1?' submission':' submissions')+' to review</h3><p>Inspect the work and give contributors a decision.</p>'+link(tabPath('reviews'),'Open review queue')+'</article>':'')+
    (drafts.length?'<article class="work-row"><h3>'+drafts.length+' unpublished tasks</h3>'+link(tabPath('tasks'),'Review task drafts')+'</article>':'')+
    (projectQueue.length?'<article class="work-row"><h3>'+projectQueue.length+' client projects in operations</h3>'+link(tabPath('projects'),'Open projects')+'</article>':'')+
    (assessorQueue.length?'<article class="work-row"><h3>'+assessorQueue.length+' specialty assessments need a reviewer</h3>'+link(tabPath('assessments'),'Open assessments')+'</article>':'')+
    (!projectQueue.length&&!assessorQueue.length&&!waiting.length&&!drafts.length?empty('Your review queue is clear','Published tasks and submitted work will appear in the workspace.',link(tabPath('tasks'),'Manage tasks')):'')+
    '</div><h2>Course operations</h2><div class="work-row-actions">'+link('/workspace/courses/editor?new=1','Create a course')+link(tabPath('discounts'),'Manage discounts')+link(tabPath('orders'),'View orders')+'</div>';
}
export function taskForm(task,source) {
  const all=people().filter(p=>p.role==='contributor' && (!suspended(p.email) || p.email===task?.assignee));
  const specialties=new Set([...skillTypes,...tasks().map(item=>item.skill).filter(Boolean)]);
  return {
    task, source,
    specialties:[...specialties],
    locked:taskCurrencyLocked(task),
    contributors:all,
    projects:projects().filter(p=>p.status==='In production'||p.id===task?.projectId),
    // A copy keeps the original's requirements, including courses that are no longer open.
    courses:trainingRequirements(task??source),
    requirements:taskRequirements(task??source).filter(v=>trainingRequirements(task??source).some(([id])=>id===v)),
    ready:(person,requirements)=>readiness({requirements},person.email).met
  };
}
export const groupButtons=html=>'<div class="work-row-actions">'+html+'</div>';

