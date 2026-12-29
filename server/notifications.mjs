import {canStart,hasWorkSlot,startedTasks} from '../public/assets/workspace-data.js';
import {readiness} from '../public/assets/task-readiness.js';
import {taskCurrency,taskMoney,submissionWindow} from '../public/assets/task-terms.js';
import {track,taskTrack} from '../public/assets/tracks.js';

const link=(tab,id)=>'/workspace/'+tab+(id?'?item='+encodeURIComponent(id):'');
const limit=80;
const expiryFormat=new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Kampala',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
const dayFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Kampala',year:'numeric',month:'2-digit',day:'2-digit'});

export function recordNotifications(state,updates,before,action) {
  const {data,user}=state;
  const pending=data.notifications;
  const date=new Date().toISOString();
  const add=(email,tab,title,detail,id,actionable=false,recordKind='',recordId='',recordVersion)=>{
    // These confirmations can originate in the recipient's own session.
    if(email===user?.email && !['receipt','payment-failed','certificate','course-access','task-application','sponsorship'].includes(recordKind))return;
    pending.push({id:crypto.randomUUID(),email,tab,title,detail,link:link(tab,id),date,actionable,recordKind,recordId,recordVersion});
  };
  for(const [kind,id,,row] of updates){
    if(!row)continue;
    const old=before.get(kind+'\n'+id)?.[3];
    switch(kind){
    case 'task':
      if(row.stage && old && old.stage!==row.stage){
        for(const r of data.reservations.filter(r=>r.task===id))
          add(r.email,'opportunities','Opportunity · '+row.stage,row.title,id);
      }
      if(row.stage && old?.stage && old.payPending && !row.payPending){
        const pay=taskMoney(row.reward,taskCurrency(row))+' per approval'+(row.earlyBonus===false?'':' + 10% early bonus');
        for(const r of data.reservations.filter(r=>r.task===id))
          add(r.email,'opportunities','Opportunity · pay confirmed',row.title+' · '+pay,id);
      }
      if(row.status==='published' && old?.status!=='published' && !row.assignee && !row.pilotOf){
        const t=track(taskTrack(row));
        if(t)for(const m of (data.trackMembers??[]).filter(m=>m.track===t.id))
          add(m.email,row.stage&&row.stage!=='Confirmed'?'opportunities':'tasks','New in '+t.title,row.title,id);
      }
      if(row.status==='published' && row.assignee && (old?.assignee!==row.assignee || old?.status!=='published'))
        add(row.assignee,'tasks','Task assigned',row.title,id,true,'task',id);
      if(row.status==='published' && old?.status==='published' && (old.submissionsClose!==row.submissionsClose || old.due!==row.due)){
        const recipients=new Set([row.assignee,...data['vetella-test-profiles'].map(p=>p.email)
          .filter(email=>canStart(row,email)&&startedTasks(email).includes(id))].filter(Boolean));
        for(const email of recipients)add(email,'tasks','Task deadline changed',row.title,id,true,'task-deadline',id);
      }
      break;
    case 'eligibility': {
      const title=data['vetella-test-tasks'].find(task=>task.id===row.task)?.title;
      if(row.status==='Pending' && (old?.status!=='Pending' || old.criteriaKey!==row.criteriaKey)){
        add('','tasks','Eligibility application to review','A contributor applied to join a task.',row.task,true,'eligibility',id);
        add(row.email,'tasks','Application received',title??'Your Vetella task',row.task,false,'task-application',id);
      }
      if(row.status==='Approved'||row.status==='Declined')
        add(row.email,'tasks',row.status==='Approved'?'You’re eligible to start':'Eligibility application declined',
          title??'Open Tasks for your screening decision.',row.task,row.status==='Approved','eligibility-approved',id);
      break;
    }
    case 'taskUpdate':
      if(row.status==='Blocked' && old?.status!=='Blocked'){
        const task=data['vetella-test-tasks'].find(t=>t.id===row.task);
        const detail=task?.id==='true-face-2026'&&row.note?task.title+' · '+row.note:task?.title??'Open the task to review the blocker.';
        add('','tasks','Contributor reported a blocker',detail,row.task,true,'taskUpdate',id,row.date);
      }
      break;
    case 'submission': {
      if(row.status==='Submitted' && old?.status!=='Submitted')add('','reviews','Submission ready for review',row.title,id,true,'submission',id);
      if(row.status==='Revision requested' && old?.status!=='Revision requested')
        add(row.email,'submissions','Revision requested',row.title,id,true,'submission-revision',id);
      if(row.status==='Approved' && old?.status!=='Approved')
        add(row.email,'submissions','Submission approved',row.reward>0?
          taskMoney(row.reward,taskCurrency(row))+' added to your balance · '+row.title:row.title,id);
      if(row.paidAt && !old?.paidAt)
        add(row.email,'earnings','Payout recorded',taskMoney(row.reward,taskCurrency(row))+' · '+row.title,id);
      break;
    }
    case 'learningReward':
      if(row.points && row.status!==old?.status && ['Earned','Reversed'].includes(row.status))
        add(row.referrer,'referrals',row.status==='Earned'?'Learning points earned':'Learning points reversed',row.points+(row.points===1?' point · ':' points · ')+row.title,id,false,'learning-reward',id);
      break;
    case 'referralReward':
      if(!old || (row.paidAt && !old.paidAt))add(row.referrer,'referrals',row.paidAt?'Referral payout recorded':'Referral reward earned',
        taskMoney(row.reward,taskCurrency(row))+' · '+row.title,id);
      break;
    case 'project': {
      const heading=row.history?.at(-1)?.label??'Project updated';
      if(!old)add('','projects','New client brief',row.title,id,true,'project',id,row.revision);
      else if(user?.role==='admin')
        add(row.owner,'projects',heading,row.title,id,['Scope for approval','Delivery for review'].includes(row.status),'project',id,row.revision);
      else add('','projects',heading,row.title,id,true,'project',id,row.revision);
      break;
    }
    case 'assessment':
      if(row.status===old?.status)break;
      if(['Awaiting assignment','Awaiting assessment'].includes(row.status))
        add('','assessments',row.status==='Awaiting assignment'?'Specialty assessment requested':'Assessment ready for review',row.title,id,true,'assessment',id,row.status);
      else add(row.email,'assessments',row.status==='Awarded'?'Specialty credential awarded':row.status,row.title,id,['Task assigned','Fresh task required'].includes(row.status),'assessment',id,row.status);
      break;
    case 'certificate':
      if(!old)add(row.email,'certificates','Your certificate is ready',row.title,id,false,'certificate',id);
      break;
    case 'order': {
      const title=row.title||'Academy course';
      const amount='UGX '+Number(row.amount).toLocaleString('en');
      const detail=title+' · '+amount;
      if(row.status==='pending' && !old)add('','orders','Course order awaiting payment',title,id,true,'order',id);
      if(row.status==='pending' && old?.iotecAttempt && !row.iotecAttempt &&
         ['payment-start','payment-check','payment-followup'].includes(action))
        add(row.email,'purchases','Mobile Money payment failed',detail,id,false,'payment-failed',id);
      if(row.status==='paid' && old?.status!=='paid'){
        if(row.amount>0){
          add(row.email,'purchases','Course access is ready',detail,id,false,'receipt',id);
          add('','orders','New course sale',detail,id,false,'sale',id);
        }else add(row.email,'purchases','Course access is ready',title,id,false,'course-access',id);
      }
      if(row.status==='refunded' && old?.status!=='refunded')
        add(row.email,'purchases','Course order refunded',row.amount?detail:title,id,false,'course-refund',id);
      break;
    }
    case 'sponsorship':
      if(!old)add(row.email,'learning','Sponsorship offer · 24 hours',row.title+' · Expires '+expiryFormat.format(new Date(row.expires))+' (Kampala time)',
        undefined,true,'sponsorship',id);
      break;
    case 'trackSample': {
      const title=track(row.track)?.title??'Track';
      if(row.status==='Submitted' && old?.status!=='Submitted')
        add('','tracks','Track sample to review',row.name+' · '+title,row.track,true,'track-sample',id);
      if(old?.status==='Submitted' && row.status==='Qualified')
        add(row.email,'tracks','You’re qualified · '+title,row.feedback||'Your sample was approved.',row.track);
      if(old?.status==='Submitted' && row.status==='Try again')
        add(row.email,'tracks','Sample needs another try · '+title,row.feedback,row.track);
      break;
    }
    case 'paused':
      if(!old)add(id,'profile','Workspace access paused','Vetella paused your workspace access.');
      break;
    }
  }
  if(action==='user' && user?.role==='admin'){
    for(const [kind,email,,row] of updates)if(kind==='paused' && row===null)
      add(email,'profile','Workspace access restored','You can use your workspace again.');
  }
}

function contributorReminders(user,data,now) {
  const today=dayFormat.format(now),soon=dayFormat.format(new Date(now.getTime()+2*86400000));
  const oldest=now.getTime()-7*86400000;
  const results=[];
  const started=startedTasks(user.email);
  const add=(task,id,title,detail,date,actionable)=>{
    results.push({id,tab:'tasks',title,detail,link:link('tasks',task.id),date,actionable});
  };
  const specialty=data['vetella-test-profiles'].find(p=>p.email===user.email)?.skill?.toLowerCase().trim();
  for(const task of data['vetella-test-tasks']){
    if(task.stage==='Upcoming' && specialty && task.skill?.toLowerCase().trim()===specialty && Date.parse(task.updated)>=oldest &&
       !data.reservations.some(r=>r.email===user.email && r.task===task.id))
      results.push({id:'upcoming:'+task.id,tab:'opportunities',title:'Upcoming · reservations open',detail:task.title,link:link('opportunities',task.id),date:task.updated});
    if(!canStart(task,user.email))continue;
    const due=task.submissionsClose||task.due;
    if(/^\d{4}-\d{2}-\d{2}$/.test(due??'') && due>=today && due<=soon && hasWorkSlot(task,user.email))
      add(task,'deadline:'+task.id+':'+due,'Task deadline approaching',task.title+' · '+due,new Date(Date.parse(due+'T00:00:00+03:00')-2*86400000).toISOString(),true);
    if(specialty && !task.assignee && !started.includes(task.id) &&
      (!due || due>=today) && Date.parse(task.updated)>=oldest && task.skill?.toLowerCase().trim()===specialty && readiness(task,user.email).met){
      add(task,'opportunity:'+task.id,'Opportunity in your specialty',task.title,task.updated,false);
    }
  }
  return results;
}

function requiresAttention(item,data,user) {
  if(!item.actionable)return false;
  const id=item.recordId;
  switch(item.recordKind){
  case 'eligibility':return data.taskEligibility.some(row=>row.id===id && row.status==='Pending');
  case 'eligibility-approved':{
    const application=data.taskEligibility.find(row=>row.id===id);
    return application?.status==='Approved' && !startedTasks(user.email).includes(application.task);
  }
  case 'task':{
    const task=data['vetella-test-tasks'].find(row=>row.id===id);
    return canStart(task,user.email) && !startedTasks(user.email).includes(id);
  }
  case 'task-deadline':{
    const task=data['vetella-test-tasks'].find(row=>row.id===id);
    return hasWorkSlot(task,user.email) && !submissionWindow(task);
  }
  case 'taskUpdate':return data.taskUpdates.some(row=>row.id===id && row.status==='Blocked' && (!item.recordVersion||row.date===item.recordVersion));
  case 'submission':return data['vetella-task-submissions'].some(row=>row.id===id && row.status==='Submitted');
  case 'submission-revision':return data['vetella-task-submissions'].some(row=>row.id===id && row.status==='Revision requested');
  case 'order':case 'payment-reminder':case 'payment-call':
    return data['vetella-course-orders'].some(row=>row.id===id && row.status==='pending');
  case 'project':return data['vetella-projects-v1'].some(row=>row.id===id && row.revision===item.recordVersion && row.status!=='Completed');
  case 'assessment':return data['vetella-competency-reviews-v1'].some(row=>row.id===id && row.status===item.recordVersion);
  case 'track-sample':return (data.trackSamples??[]).some(row=>row.id===id && row.status==='Submitted');
  default:return true;
  }
}

function memberFor(row,data){
  const sources=new Map([['submission','vetella-task-submissions'],['assessment','vetella-competency-reviews-v1'],
    ['eligibility','taskEligibility'],['taskUpdate','taskUpdates'],['project','vetella-projects-v1'],
    ['track-sample','trackSamples'],...['order','sale','payment-call','payment-reminder'].map(k=>[k,'vetella-course-orders'])]);
  const source=data[sources.get(row.recordKind)]?.find(r=>r.id===row.recordId);
  const email=row.recordKind==='direct'?row.member:source?.email||source?.owner;
  return email&&data['vetella-test-profiles']?.some(p=>p.email===email)?{member:email}:{};
}

export function notificationInbox(state,now=new Date()) {
  const {data,user}=state;
  if(!user || user.paused || user.role==='new')return {items:[],unread:0};
  const seen=new Set(data.notificationReads.filter(row=>row.email===user.email).map(row=>row.notice));
  const muted=data.staffProfiles?.find(p=>p.email===user.email)?.muted??[];
  const accessible=data.notifications.filter(row=>user.role==='admin'
    ? row.email===''&&!muted.includes(row.tab)||row.email===user.email&&row.tab==='profile'
    : row.email===user.email);
  if(user.role==='contributor')accessible.push(...contributorReminders(user,data,now));
  const items=accessible.sort((a,b)=>b.date.localeCompare(a.date)).slice(0,limit).map(row=>({
    ...(user.role==='admin'?memberFor(row,data):{}),
    id:row.id,title:row.title,detail:row.detail,link:row.link,date:row.date,
    actionable:requiresAttention(row,data,user),read:seen.has(row.id)
  }));
  return {items,unread:items.filter(row=>!row.read).length};
}

export function markNotifications(state,id) {
  const {data,user}=state;
  if(!user || user.paused || user.role==='new')throw Object.assign(Error('An active workspace account is required.'),{status:403});
  const {items}=notificationInbox(state);
  if(id!=='all' && !items.some(row=>row.id===id))throw Error('This notification is unavailable.');
  const selected=items.filter(row=>!row.read && (id==='all'||row.id===id));
  for(const row of selected)data.notificationReads.push({
    id:user.email+'/'+row.id,email:user.email,notice:row.id,date:new Date().toISOString()
  });
  return notificationInbox(state);
}

