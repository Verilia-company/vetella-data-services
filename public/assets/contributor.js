import {certificateView,downloadCertificate,myCertificates,showCertificateShare} from './certificates-view.js';
import {enableSharing,shareButton} from './share-link.js';
import {referralBalances,referralView,showReferralLink} from './workspace-referrals.js';
import {enableQuestionEditor,formAnswers,formQuestions,prepareQuestionEditors,questionInputs} from './eligibility-form.js';
import {showWorkspaceIcon} from './workspace-install.js';
import {inboxMarkup,openInbox} from './workspace-inbox.js';
import {workspaceShell} from './workspace-shell.js';
import {profileView} from './workspace-profile.js';
import {api,change,signOut} from './workspace-cloud.js';
import {authPath,currentPage} from './auth-route.js';
import {discussionMarkup,enableDiscussions} from './task-discussion.js';
import {byTaskCurrency,submissionLimit,submissionWindow,taskCurrency,taskMoney} from './task-terms.js';
import {taskAdministration} from './task-operations.js';
import {readiness,taskApplication} from './task-readiness.js';
import {projects} from './projects.js';
import {clientOverview,projectView,briefDraftKey} from './projects-view.js';
import {competencyView} from './competency-view.js';
import {credentialText,assessments} from './competency.js';
import {getSession,progressKey,readLocal} from './contributor-state.js';
import {courses,orders,owns,suspended} from './commerce.js';
import {coursePath} from './course-view.mjs';
import {alignedProgress,learningPath} from './course-progress.js';
import {operations,receipts,reviewCards,earnings,taskForm,groupButtons} from './operations.js';
import {tasks,entries,profile,canStart,canDeliver,hasWorkSlot,submissionsFor,startedTasks,taskStatus,progressStatuses,taskUpdate,payoutTotals,downloadCSV} from './workspace-data.js';
import {tabPath,esc,action,link,submit,hidden,select,status,empty,listing,dateLabel,metric,filterList} from './workspace-ui.js';

const app=document.querySelector('#contributor-app');
enableQuestionEditor(app);
enableSharing(app);
const adminTabs={overview:'Overview',projects:'Projects',tasks:'Tasks',reviews:'Reviews',assessments:'Assessments',courses:'Courses',users:'Users',orders:'Orders',discounts:'Discounts',payouts:'Task finances',enquiries:'Enquiries',notifications:'Notifications',referrals:'Referrals',profile:'My profile'};
const clientTabs={overview:'Overview',projects:'Projects',notifications:'Notifications',profile:'My profile'};
const learnerTabs={overview:'Overview',tasks:'Tasks',learning:'My learning',certificates:'Certificates',submissions:'Submissions',assessments:'Assessments',earnings:'Earnings',purchases:'Purchases',notifications:'Notifications',referrals:'Referrals',profile:'My profile'};
let editingTask=null, message='', openTask=null, openedRecord='';
const openDiscussions=new Set();
enableDiscussions(app,(id,closed)=>id?openDiscussions.add(id):openDiscussions.delete(closed));
const draftKey=(email,id,submission='')=>'vetella-work-draft:'+email+':'+id+(submission?':'+submission:'');
function deliveryForm(task,user,submission){
  const id=submission?.id??'';
  const work=sessionStorage.getItem(draftKey(user.email,task.id,id))??submission?.work??'';
  return '<form data-form="deliver">'+hidden('task',task.id)+hidden('submission',id)+
    '<label>'+(submission?'Revised work for submission '+(submission.number??1):'Work or delivery notes')+
    '<textarea name="work" rows="4" required maxlength="6000" data-task-draft="'+esc(task.id)+'">'+esc(work)+'</textarea></label>'+
    submit(submission?'Resubmit for review':'Submit new work for review')+'<small data-draft-status>Draft saved on this device as you type.</small></form>';
}

const taskShare=task=>task.status==='published' && !task.assignee?
  shareButton('task',task.title,'/workspace/tasks?'+new URLSearchParams({item:task.id})):'';

function tasksView(user,admin=false) {
  const list=tasks().filter(t=>admin||canStart(t,user.email));
  if(admin && editingTask!==null) {
    const t=list.find(t=>t.id===editingTask);
    return '<section class="work-row"><h2>'+(t?'Edit task':'New task')+'</h2>'+taskForm(t)+'</section>';
  }
  const projectTitles=admin?new Map(projects().map(p=>[p.id,p.title])):new Map();
  const rows=list.map(task=>{
    const qualification=admin?null:readiness(task,user.email);
    const own=submissionsFor(task.id,user.email);
    const progress=taskStatus(task,user.email,own);
    const active=startedTasks(user.email).includes(task.id);
    const application=admin||active?null:taskApplication(task,user.email);
    const eligibility={Pending:'Application pending',Approved:'Eligible to start',Declined:'Application declined'};
    const state=admin?(task.status==='published'?'Published':'Draft'):!active && !qualification.met?'Training required':eligibility[application?.status]??progress;
    const details=(task.instructions?'<p class="work-text">'+esc(task.instructions)+'</p>':'')+
      (task.url?'<p><a href="'+esc(task.url)+'" target="_blank" rel="noopener">Open task materials ↗</a></p>':'');
    let controls=details;
    if(admin) {
      controls+=taskAdministration(task)+groupButtons(action('edit:'+task.id,'Edit task')+action('toggle:'+task.id,state==='Draft'?'Publish task':'Unpublish task'));
    } else if(!active) {
      if(task.criteria)controls+='<h4>Eligibility criteria</h4><p class="work-text">'+esc(task.criteria)+'</p>';
      if(!qualification.met){
        controls+=qualification.remaining.map(item=>'<p>Required · '+esc(item.title)+'</p>'+link(item.url,item.label)).join('');
      } else if(application?.status==='Pending'){
        controls+='<p>Vetella will review your application before you can start.</p>';
      } else if(application?.status==='Approved' || (!task.requiresApproval && !task.questions?.length)){
        controls+=action('start:'+task.id,'Start task','primary');
      } else {
        if(application?.feedback)controls+='<p class="work-feedback">'+esc(application.feedback)+'</p>';
        controls+='<form data-form="start">'+hidden('id',task.id)+
          questionInputs(task.questions??[])+
          submit(task.requiresApproval?'Apply for task':'Submit answers and start task')+'</form>';
      }
    } else {
      const update=taskUpdate(task.id,user.email);
      const limit=submissionLimit(task);
      controls+='<p>'+own.length+' of '+limit+' submission slots used.</p>';
      if(hasWorkSlot(task,user.email))controls+='<form data-form="task-status">'+hidden('task',task.id)+
        select('status','Progress status',progressStatuses.map(value=>[value,value]),update?.status??'In progress')+
        '<label>Note for admins (optional)<textarea name="note" rows="2" maxlength="1000">'+esc(update?.note??'')+'</textarea></label>'+
        submit('Save status','outline')+'</form>';
      for(const entry of own.filter(row=>canDeliver(task,user.email,row,own))){
        controls+='<details><summary>Revise submission '+(entry.number??1)+'</summary><p class="work-feedback">'+esc(entry.feedback??'')+'</p>'+
          deliveryForm(task,user,entry)+'</details>';
      }
      if(canDeliver(task,user.email,null,own))controls+=deliveryForm(task,user,null);
      else if(own.length<limit)controls+='<p>'+esc(submissionWindow(task))+'</p>';
      if(own.length)controls+=link(tabPath('submissions'),'View submissions');
    }
    if(!admin && task.status==='published' && !task.assignee && task.reward>0)
      controls+='<div class="referral-share">'+action('refer:'+task.id,'Copy referral link')+
        '<label data-referral-link hidden>Referral link<input type="url" readonly></label><p data-referral-status aria-live="polite"></p></div>';
    const discussion=(admin||active) && readLocal('taskDiscussionsEnabled',false)?discussionMarkup(task,admin,openDiscussions.has(task.id)):'';
    const projectTitle=projectTitles.get(task.projectId);
    const assignee=task.assignee?(profile(task.assignee)?.name??task.assignee):'All contributors';
    return {state,search:[task.title,task.skill,task.description,assignee,projectTitle].join(' '),html:'<div class="row-top"><div><p class="row-meta">'+esc(task.skill??'Annotation')+'</p><h3>'+esc(task.title)+'</h3></div>'+status(state)+'</div><p>'+esc(task.description)+'</p>'+
      '<p class="task-terms">'+(task.reward?taskMoney(task.reward,taskCurrency(task))+' per approval':'Unpaid task')+' · '+(submissionLimit(task)===1?'One-off':submissionLimit(task)+' submissions per contributor')+(task.due?' · Target '+esc(task.due):'')+(admin?' · '+esc(assignee):'')+(projectTitle?' · '+esc(projectTitle):'')+'</p>'+
      taskShare(task)+'<details data-task-detail="'+esc(task.id)+'" '+(openTask===task.id?'open':'')+'><summary>'+(admin?'Manage task':active?'Open work':'View task')+'</summary>'+discussion+controls+'</details>'};
  });
  return (admin?'<div class="work-toolbar">'+action('create-task','Create task','primary')+'</div>':'')+listing(rows,{title:'tasks',placeholder:'Task or specialty',
    filters:admin?['Published','Draft']:['Available','Training required','Application pending','Eligible to start','Application declined',...progressStatuses,'Submitted','Revision requested','Approved'],emptyTitle:'No tasks available',emptyText:admin?'Create a task draft to prepare your next assignment.':'New assignments appear here when the team publishes them.'});
}
function learningRows(user) {
  const records=readLocal(progressKey(),{});
  return courses().flatMap(c=>{
    const record=records[c.id],purchased=owns(user.email,c.id);
    if(!record && !purchased)return [];
    const item=alignedProgress(record,c);
    const {done,max,next,label}=learningPath(item,c);
    const available=purchased || c.published && !c.price;
    const started=done>0 || item.work.length>0 || Object.keys(item.quizResults).length>0;
    const state=done===max?'Completed':started?'In progress':'Enrolled';
    return [{name:c.title,done,max,next:available?label:'Review access',url:coursePath(c.id)+(available?'#'+next:''),state,search:c.title+' '+c.category,
      html:'<div class="row-top"><div><p class="row-meta">'+esc(c.category)+'</p><h3>'+esc(c.title)+'</h3></div>'+status(state)+'</div>'+
      '<progress value="'+done+'" max="'+max+'" aria-label="'+esc(c.title)+' progress"></progress><p>'+done+' of '+max+' steps complete</p>'+
      '<div class="work-row-actions">'+link(coursePath(c.id)+(available?'#'+next:''),available?label:'Review access')+
      (c.published && !c.draftOnly?shareButton('course',c.title,coursePath(c.id)):'')+'</div>'}];
  });
}
function contributorView(tab,user) {
  const mine=entries().filter(s=>s.email===user.email);
  if(tab==='tasks')return tasksView(user);
  if(tab==='submissions')return reviewCards(mine);
  if(tab==='certificates')return certificateView();
  if(tab==='earnings')return earnings(mine)+referralBalances()+link(tabPath('referrals'),'View referral rewards');
  if(tab==='purchases')return receipts(orders().filter(o=>o.email===user.email));
  const p=profile(user.email)??user;
  const learning=learningRows(user);
  if(tab==='learning')return '<div class="work-toolbar">'+link('/academy','Browse Academy','primary')+link(tabPath('certificates'),'My certificates')+'</div>'+listing(learning,{title:'learning',filters:['Enrolled','In progress','Completed'],emptyTitle:'Start your first course',emptyText:'Choose a course to follow its lessons and build a practical submission.',cta:link('/academy','Explore courses')});
  const awaiting=mine.filter(s=>s.status==='Submitted'),revision=mine.find(s=>s.status==='Revision requested' && tasks().some(t=>t.id===s.task && canStart(t,user.email)));
  const next=learning.find(c=>c.state!=='Completed');
  const ready=assessments().find(r=>r.email===user.email && r.status==='Task assigned');
  const available=tasks().filter(t=>canStart(t,user.email) && readiness(t,user.email).met && taskStatus(t,user.email)==='Available').sort((a,b)=>Number(b.skill===p.skill)-Number(a.skill===p.skill));
  const opportunity=available[0];
  const balance=byTaskCurrency([...mine.filter(row=>row.status==='Approved' && row.reward>0),...readLocal('referralRewards',[]).map(row=>({...row,status:'Approved'}))]).map(([currency,group])=>
    taskMoney(payoutTotals(group).due,currency)).join(' · ');
  const active=tasks().filter(t=>canStart(t,user.email) && hasWorkSlot(t,user.email));
  const title=revision?revision.title:next?.name??'Choose your first course';
  const cta=revision?action('open-task:'+revision.task,'Revise submission','primary'):link(next?.url??'/academy',next?.next??'Browse courses','primary');
  return '<div class="work-focus"><div><p class="eyebrow">'+(revision?'Changes requested':next?'Continue learning':'Vetella Academy')+'</p><h2>'+esc(title)+'</h2>'+
    (revision?'<p>'+esc(revision.feedback)+'</p>':next?'<div class="focus-progress"><progress max="'+next.max+'" value="'+next.done+'" aria-label="Current course progress"></progress><span>'+next.done+' of '+next.max+' steps complete</span></div>':'')+cta+'</div></div>'+
    '<div class="work-metrics">'+metric('Available tasks',available.length,'tasks')+
    metric('Courses in progress',learning.filter(c=>c.state!=='Completed').length,'learning')+metric('Awaiting review',awaiting.length,'submissions')+
    metric('Vetella owes you',balance,'earnings')+'</div>'+
    '<div class="work-toolbar">'+link(tabPath('referrals'),'Track my referrals')+'</div>'+
    (active.length?'<div class="row-top"><h2>Current tasks</h2></div><div class="work-rows">'+active.map(task=>
      '<article class="work-row row-top"><h3>'+esc(task.title)+'</h3>'+status(taskStatus(task,user.email))+
      '<div class="work-row-actions">'+action('open-task:'+task.id,'Open task')+taskShare(task)+'</div></article>').join('')+'</div>':'')+
    (ready?'<article class="work-row"><p class="row-meta">Reviewer-assigned specialty task</p><h3>'+esc(ready.title)+'</h3>'+link(tabPath('assessments'),'Open assessment')+'</article>':'')+
    (opportunity?'<div class="row-top"><h2>Available work</h2><a href="'+tabPath('tasks')+'">All tasks</a></div><article class="work-row"><p class="row-meta">'+esc(opportunity.skill??'Annotation')+'</p><h3>'+esc(opportunity.title)+'</h3><p>'+esc(opportunity.description)+'</p><div class="work-row-actions">'+action('open-task:'+opportunity.id,'View task')+taskShare(opportunity)+'<span>'+esc(opportunity.reward?taskMoney(opportunity.reward,taskCurrency(opportunity))+' on approval':'Practice task')+'</span></div></article>':'')+
    '<div class="row-top"><h2>Recent submissions</h2><a href="'+tabPath('submissions')+'">View all</a></div>'+
    (mine.length?'<div class="work-rows">'+mine.slice(0,3).map(s=>'<article class="work-row row-top"><a href="'+tabPath('submissions')+'">'+esc(s.title)+'</a>'+status(s.status)+'</article>').join('')+'</div>':
    empty('No submissions yet','Open a task to see the instructions, materials and reward.',link(tabPath('tasks'),'Explore tasks')));
}
function render() {
  const user=getSession();
  if(!user || user.paused || user.role==='new'){location.replace(authPath(currentPage()));return;}
  const admin=user.role==='admin',tabs=admin?adminTabs:user.role==='client'?clientTabs:learnerTabs;
  const requested=location.pathname.split('/')[2] || location.hash.slice(1);
  const tab=Object.hasOwn(tabs,requested)?requested:'overview';
  const path=tabPath(tab);
  const query=new URLSearchParams(location.search);
  const hadReferral=query.has('ref');
  query.delete('ref');
  if(location.pathname!==path || location.hash || hadReferral)
    history.replaceState(history.state,'',path+(query.size?'?'+query:''));
  const record=query.get('item');
  const focusRecord=record && openedRecord!==tab+'/'+record;
  if(focusRecord && tab==='tasks'){
    openTask=record;
    if(new URLSearchParams(location.search).has('discussion'))openDiscussions.add(record);
  }
  const title=tab==='overview'?(admin?'Operations overview':'Welcome, '+(user.name||'there')):tabs[tab];
  const content=tab==='referrals'?referralView(admin):tab==='notifications'?inboxMarkup():tab==='profile'?profileView(user):tab==='projects'?projectView(user):
    user.role==='client'?clientOverview():tab==='assessments'?competencyView(user):
    admin?(tab==='tasks'?tasksView(user,true):operations(tabs[tab],tasks())):contributorView(tab,user);
  const missingTask=tab==='tasks' && record && !tasks().some(task=>task.id===record);
  const body=missingTask?'<p class="work-feedback">This task is unavailable for your account. Browse the tasks below.</p>'+content:content;
  const view={user,tabs,tab,title,message,content:body,unread:readLocal('notificationUnread',0)};
  if(app.renderPortal)app.renderPortal(view);
  else app.innerHTML=workspaceShell(view);
  if(app.renderPortal && record && tab==='tasks' && user.role==='contributor'){
    const selected=app.querySelector('[data-task-detail="'+CSS.escape(record)+'"]');
    if(selected){
      selected.open=true;
      selected.closest('[data-record]').classList.add('vd-selected');
      selected.closest('[data-list]').classList.add('vd-detail');
    }
  }
  prepareQuestionEditors(app);
  if(tab==='notifications')openInbox(app);
  if(focusRecord){
    openedRecord=tab+'/'+record;
    const id=CSS.escape(record);
    const target=app.querySelector('[data-task-detail="'+id+'"], [data-record-id="'+id+'"]');
    if(target){
      if(target.matches('details'))target.open=true;
      requestAnimationFrame(()=>{
        if(!target.isConnected)return;
        const focus=target.closest('.vd-selected');
        if(focus && query.has('discussion'))(focus.querySelector('[data-discussion]')??focus).scrollIntoView({block:'start'});
        else if(focus)window.scrollTo(0,0);
        else target.scrollIntoView({block:'center'});
      });
    }
  } else if(!record)openedRecord='';
}
function notify(text) {
  const target=app.querySelector('[role=status]');
  if(!target)return;
  target.textContent=text;target.focus();
}
app.addEventListener('submit',async event=>{
  const form=event.target,kind=form.dataset.form;
  if(!kind)return;
  event.preventDefault();
  const fields=new FormData(form);
  const input=Object.fromEntries([...fields].map(([k,v])=>[k,v.trim()]));
  if(kind==='task'){
    input.requirements=fields.getAll('requirements');
    input.questions=formQuestions(form);
  }
  if(kind==='start')input.answers=formAnswers(form,fields);
  if(kind==='task' && input.id)input.expected=tasks().find(t=>t.id===input.id)?.updated;
  app.inert=true;
  try {
    if(kind==='admin-invite'){
      const email=input.address,status=form.closest('.work-row').querySelector('[data-invite-status]');
      const result=await api('admin-invite',{address:email});
      status.textContent=result.status==='already_admin'?email+' is already an administrator.':'Invitation email sent to '+email+'.';
      return;
    }
    const result=await change(kind,input);
    if(kind==='deliver'){sessionStorage.removeItem(draftKey(getSession().email,input.task,input.submission));openTask=input.task;}
    if(kind==='client-project')sessionStorage.removeItem(briefDraftKey);
    if(kind==='task'){editingTask=null;openTask=result;}
    if(kind==='task-status')openTask=input.task;
    if(kind==='start')openTask=input.id;
    if(kind==='screen')openTask=form.closest('[data-task-detail]')?.dataset.taskDetail;
    message=({'start':result==='Pending'?'Application sent for review.':'Task started.','deliver':'Work submitted for review.','onboard':'Workspace created.','client-project':'Project brief submitted.','confirm-payment':'Payment recorded. Course access is active.','review':'Review saved.','payout':'Payout recorded.','profile':'Profile saved.','screen':'Eligibility decision saved.'})[kind]??'Changes saved.';
    if(kind==='onboard' && redirectToCourse())return;
    render();notify(message);
  } catch(error){
    if(kind==='admin-invite')form.closest('.work-row').querySelector('[data-invite-status]').textContent=error.message;
    else notify(error.message);
  }finally{app.inert=false;}
});
app.addEventListener('click',async event=>{
  const el=event.target.closest('[data-action]');
  if(!el)return;
  const [a,id]=el.dataset.action.split(':'),user=getSession();
  try {
    message='';
    if(a==='logout'){await signOut();return;}
    if(a==='app-icon'){await showWorkspaceIcon();return;}
    if(a==='open-menu'){app.querySelector('#workspace-more')?.showModal();return;}
    if(a==='close-menu'){app.querySelector('#workspace-more')?.close();return;}
    if(user?.role==='admin') {
      if(a==='edit')editingTask=id;
      if(a==='create-task')editingTask='';
      if(a==='cancel-edit')editingTask=null;
      if(a==='toggle'){
        await change('visibility',{id,previous:tasks().find(t=>t.id===id)?.status});
        openTask=id;message='Task visibility updated.';
      }
      if(a==='export-catalogue'){
        downloadCSV('vetella-course-inventory.csv',['Course','Category','Access','Price UGX','Minutes','Lessons','Individual videos','Playlists','Reader resources','Questions','Visibility'],
          courses(true).map(c=>[c.title,c.category,c.price?'Paid':'Free',c.price,c.minutes,c.lessons,c.videos-(c.playlists??0),c.playlists??0,c.readings??0,c.questions,c.draftOnly||!c.published?'Closed':'Open']));return;
      }
      if(a==='export-orders'){
        downloadCSV('vetella-orders.csv',['Receipt','Date','Contributor','Course','Gross UGX','Discount UGX','Net order UGX','Status'],
          orders().map(o=>[o.id,o.date,o.email,o.title??o.course,o.price??o.amount,o.saving??0,o.amount,o.status]));return;
      }
    }
    if(user?.role==='contributor') {
      if(a==='claim-certificate'){
        await change('course-certificate',{id});
        message='Your certificate is ready.';
      }
      if(a==='download-certificate'||a==='share-certificate'){
        const record=myCertificates().find(item=>item.id===id);
        if(!record)return;
        el.disabled=true;
        try{
          if(a==='download-certificate')await downloadCertificate(record);
          else await showCertificateShare(record,el.closest('[data-record-id]').querySelector('[data-certificate-share]'));
        }finally{el.disabled=false;}
        return;
      }
      if(a==='refer'){
        el.disabled=true;
        const feedback=el.parentElement.querySelector('[data-referral-status]');
        try{
          const {path}=await api('referral-link',{id});
          const copied=await showReferralLink(el,path);
          feedback.textContent=copied?'Referral link copied.':'Select and copy your referral link.';
        }catch(error){feedback.textContent=error.message;}
        finally{el.disabled=false;}
        return;
      }
      if(a==='credential'){
        const url=URL.createObjectURL(new Blob([credentialText(id)],{type:'text/plain;charset=utf-8'}));
        const file=document.createElement('a');file.href=url;file.download='Vetella-specialty-'+id+'.txt';file.click();
        setTimeout(()=>URL.revokeObjectURL(url),1000);return;
      }
      if(a==='open-task'){openTask=id;navigate(tabPath('tasks'));return;}
      if(a==='start' && canStart(tasks().find(t=>t.id===id),user.email)){
        const result=await change('start',{id});
        openTask=id;message=result==='Pending'?'Application sent for review.':'Task started. Your work saves as a draft until you submit.';
      }
    }
    render();
    if(a==='edit'||a==='create-task')app.querySelector('[name=title]')?.focus();
    else if(a==='start')app.querySelector('[data-task-draft="'+CSS.escape(id)+'"]')?.focus();
    else if(message)notify(message);
  } catch(error){notify(error.message);}
});
app.addEventListener('input',event=>{
  const el=event.target;
  if(el.name==='currency' && el.form?.dataset.form==='task'){
    const labels={reward:'Reward on approval',billingRate:'Client billing amount'};
    for(const [name,label] of Object.entries(labels)){
      const amount=el.form.elements.namedItem(name);
      amount.step=el.value==='USD'?'.01':'1';
      amount.labels[0].firstChild.textContent=label+' ('+el.value+')';
    }
  }
  if(el.matches('[data-search],[data-status]'))filterList(el);
  if(el.dataset.taskDraft && getSession()?.role==='contributor'){
    try {sessionStorage.setItem(draftKey(getSession().email,el.dataset.taskDraft,el.form.elements.submission.value),el.value);}
    catch {el.closest('form').querySelector('[data-draft-status]').textContent='Draft could not be saved. Keep this tab open.';}
  }
});
function navigate(path){
  if(location.pathname!==path)history.pushState(null,'',path);
  onTabChange();
}
app.addEventListener('click',event=>{
  const anchor=event.target.closest('a[href]');
  if(!anchor || event.defaultPrevented || event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || anchor.target || anchor.hasAttribute('download'))return;
  const url=new URL(anchor.href);
  const root=tabPath('overview');
  if(url.origin!==location.origin || url.search || url.hash || !(url.pathname===root || url.pathname.startsWith(root+'/')))return;
  event.preventDefault();
  navigate(url.pathname);
});
function onTabChange(){
  editingTask=null;message='';render();window.scrollTo(0,0);
  app.querySelector('h1')?.focus({preventScroll:true});
}
function redirectToCourse(){
  const id=new URLSearchParams(location.search).get('course');
  if(getSession()?.role==='contributor' && courses().some(c=>c.id===id)){location.replace(coursePath(id));return true;}
  return false;
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
export function openDashboard(){
  const user=getSession();
  if(user && !user.paused && ['admin','contributor','client'].includes(user.role)){
    document.title=({admin:'Admin',client:'Client',contributor:'Contributor'})[user.role]+' dashboard | Vetella';
  }
  window.addEventListener('popstate',onTabChange);
  if(!redirectToCourse())render();
}
