import {eligibilityKey} from '../public/assets/task-readiness.js';
import {notificationInbox} from './notifications.mjs';
import {AsyncLocalStorage} from 'node:async_hooks';
import {configureContext} from '../public/assets/contributor-state.js';
import {metaFor} from '../public/assets/curriculum.js';
import {validPhone} from '../public/assets/profile-options.js';
const contexts=new AsyncLocalStorage();
configureContext(()=>contexts.getStore());
export const withState=(state,fn)=>contexts.run(state,fn);
import {prepareOffers,seenPrices} from './price-test.mjs';
import {projectView,trueFaceDetails,termsFor} from './external-project.mjs';
import {source as trueFaceVideoSource} from './training.mjs';
const lists={
 projectRegistration:['projectRegistrations','id','email'],
 reservation:['reservations','id','email'],
 sponsorship:['sponsorships','id','email'],
 priceView:['priceViews','id','email'],
 certificate:['courseCertificates','id','email'],
 courseInvite:['courseInvites','id','email'],learningReward:['learningRewards','id','referrer'],
 taskInvite:['taskInvites','id','email'],
 referral:['referrals','id','referrer'],referralReward:['referralRewards','id','referrer'],
 notification:['notifications','id','email'],notificationRead:['notificationReads','id','email'],
 staffProfile:['staffProfiles','email','email'],
 eligibility:['taskEligibility','id','email'],
 profile:['vetella-test-profiles','email','email'],task:['vetella-test-tasks','id'],
 taskUpdate:['taskUpdates','id','email'],
 submission:['vetella-task-submissions','id','email'],order:['vetella-course-orders','id','email'],
 project:['vetella-projects-v1','id','owner'],assessment:['vetella-competency-reviews-v1','id','email'],
 coupon:['vetella-discounts','code'],enquiry:['enquiries','id'],
 trackMember:['trackMembers','id','email'],trackSample:['trackSamples','id','email']
};
export function stateFor(load,experiment=false) {
 // Never use request fields to confer administrative access.
 const actor=load.identity;
 const ownStaff=actor?.admin&&load.rows.find(([kind,id])=>kind==='staffProfile'&&id===actor.email)?.[3];
 const contributing=ownStaff?.workspace==='contributor'&&load.rows.some(([k,id,,v])=>k==='profile'&&id===actor.email&&v.role==='contributor');
 const data=Object.fromEntries(Object.values(lists).map(([key])=>[key,[]]));
 data['vetella-course-settings']={};data['vetella-paused-users']=[];
 for(const [kind,id,owner,value] of load.rows){
   if(kind==='staffProfile'&&(!actor?.admin||id!==actor.email))continue;
   if(contributing&&owner!==actor.email&&!['settings','coupon'].includes(kind)&&
      !(kind==='task'&&value.status==='published'&&(!value.assignee||value.assignee===actor.email)))continue;
   if(lists[kind]) data[lists[kind][0]].push(value);
   else if(kind==='lab')data['lab:'+owner]=value;
   else if(kind==='settings') data['vetella-course-settings'][id]=value;
   else if(kind==='paused') data['vetella-paused-users'].push(id);
   else if(kind==='progress') (data['vetella-academy-progress-v1:'+owner]??={})[id.slice(owner.length+1)]=value;
   else if(kind==='started') (data['vetella-test-started:'+owner]??=[]).push(value);
 }
 for(const [key] of Object.values(lists))data[key].sort((a,b)=>(b.updated??b.date??b.requested??'').localeCompare(a.updated??a.date??a.requested??''));
 data.projectStats=load.projectStats??{};
 data['vetella-curriculum-v1']=load.editions;
 const identity=load.identity,p=identity && data['vetella-test-profiles'].find(v=>v.email===identity.email);
 const staff=identity?.admin && data.staffProfiles.find(record=>record.email===identity.email);
 const memberRole=['client','contributor'].includes(p?.role)?p.role:'new';
 const user=identity?{name:(!contributing&&staff?.name) || p?.name || identity.name,email:identity.email,role:identity.admin&&!contributing?'admin':memberRole,paused:load.paused}:null;
 if(user&&!load.paused){
   // Contributors without a valid phone are asked for one before using the workspace.
   if(user.role==='contributor'&&!validPhone(p?.phone)){
     user.needsPhone=true;
     user.phoneDraft={phone:String(p?.phone??''),mobileMoney:String(p?.mobileMoneyNumber??'')};
   }
   if(identity.owner)user.opsOwner=true;
   if(identity.operations)user.opsTeam=true;
   if(identity.projectInbox)user.opsInbox=true;
   if(identity.projectInvites)user.opsInvites=true;
 }
 if(user&&identity.admin&&!load.paused){
   user.canSwitch=true;
   user.memberRole=memberRole;
 }
 const state={data,user};
 if(experiment)data.courseOffers=withState(state,prepareOffers);
 return state;
}
export function flatten(data){
 const rows=new Map();
 const add=(kind,id,owner,value)=>rows.set(kind+'\n'+id,[kind,id,owner??'',value]);
 for(const [kind,[key,id,owner]] of Object.entries(lists)) for(const item of data[key]) add(kind,item[id],item[owner],item);
 for(const [id,s] of Object.entries(data['vetella-course-settings']))add('settings',id,'',s);
 for(const email of data['vetella-paused-users'])add('paused',email,email,true);
 for(const [key,value] of Object.entries(data)){
   if(key.startsWith('lab:'))add('lab',key.slice(4),key.slice(4),value);
   if(key.startsWith('vetella-academy-progress-v1:')){const email=key.slice('vetella-academy-progress-v1:'.length);for(const [id,v] of Object.entries(value))add('progress',email+'/'+id,email,v);}
   if(key.startsWith('vetella-test-started:')){const email=key.slice('vetella-test-started:'.length);for(const id of value)add('started',email+'/'+id,email,id);}
 }
 return rows;
}
export function changes(before,after){
 const result=[];
 for(const [k,v] of after)if(JSON.stringify(before.get(k))!==JSON.stringify(v))result.push(v);
 for(const [k,v] of before)if(!after.has(k))result.push([...v.slice(0,3),null]);
 return result;
}
export function snapshot(state){
 const {user}=state,admin=user?.role==='admin' && !user.paused;
 const {'vetella-curriculum-v1':docs,priceViews,taskInvites,courseInvites,notifications,notificationReads,...workspaceData}=state.data;
 const data=structuredClone(workspaceData);
 data.courseCertificates=data.courseCertificates.filter(item=>user?.role==='contributor' && !user.paused && item.email===user.email)
   .map(({email,...certificate})=>certificate);
 data.staffProfiles=admin?data.staffProfiles.filter(record=>record.email===user.email)
   .map(({signature,...record})=>({...record,hasSignature:Boolean(signature)})):[];
 data.notificationUnread=withState(state,()=>notificationInbox(state).unread);
 data.taskDiscussionsEnabled=process.env.WORKSPACE_DISCUSSIONS==='enabled';
 data.catalog={};
 for(const [id,edition] of Object.entries(docs)){
   const doc=edition.live??(admin?edition.draft:null);
   if(doc)data.catalog[id]={...metaFor(doc),draftOnly:!edition.live};
 }
 for(const person of data['vetella-test-profiles'])delete person.referralOrigin;
 for(const task of data['vetella-test-tasks']){
   if(task.external?.provider!=='Train Plex')continue;
   task.projectDetails??=trueFaceDetails;
   const raw=process.env.TRAINPLEX_RESOURCES;
   const kit=raw?{...JSON.parse(raw),...task.projectGuidance}:undefined;
   if(kit&&task.id==='true-face-2026'&&process.env.TRUE_FACE_VIDEO_CONFIG&&!task.projectGuidance?.video)kit.video=trueFaceVideoSource;
   delete task.projectGuidance;
   if(admin)task.external=termsFor(task).external;
   if(admin && kit)task.projectGuidance={steps:kit.steps,guidelines:kit.guidelines,video:kit.video};
   if(!admin){
     const me=user?.role==='contributor'&&!user.paused?data['vetella-test-profiles'].find(p=>p.email===user.email):null;
     task.external=projectView(task,me,data.projectRegistrations,kit,
       me&&data['vetella-task-submissions'].find(s=>s.task===task.id&&s.email===me.email));
   }
 }
 if(!admin){
   data.reservations=data.reservations.filter(r=>user?.role==='contributor' && r.email===user.email);
   data.sponsorships=data.sponsorships.filter(r=>user?.role==='contributor' && r.email===user.email);
   if(user?.role==='contributor' && !user.paused && data.courseOffers)data.seenPrices=seenPrices(priceViews,user.email);
   data.learningRewards=data.learningRewards.filter(row=>user?.role==='contributor' && row.referrer===user.email);
   data.referrals=data.referrals.filter(row=>user?.role==='contributor' && row.referrer===user.email);
   data.referralRewards=data.referralRewards.filter(row=>user?.role==='contributor' && row.referrer===user.email);
   data.projectRegistrations=data.projectRegistrations.filter(r=>r.email===user?.email);
   data.taskEligibility=data.taskEligibility.filter(item=>item.email===user?.email);
   data.taskUpdates=data.taskUpdates.filter(item=>item.email===user?.email);
   data.trackMembers=data.trackMembers.filter(item=>item.email===user?.email);
   data.trackSamples=data.trackSamples.filter(item=>item.email===user?.email);
   const started=data['vetella-test-started:'+user?.email]??[];
   for(const task of data['vetella-test-tasks']){
     if(task.stage && task.stage!=='Confirmed'){
       for(const key of Object.keys(task))if(!['id','title','skill','description','stage','status','currency','reward','reserved','peopleCap','deliveryCap','updated','criteria','rules','requirements','earlyBonus','payPending','track','template'].includes(key))delete task[key];
     }
     delete task.billing;
     delete task.qaCost;
     const currentKey=eligibilityKey(task);
     for(const question of task.questions??[])if(typeof question==='object')delete question.pass;
     for(const row of data.taskEligibility.filter(r=>r.task===task.id))
       row.criteriaKey=row.criteriaKey===currentKey?eligibilityKey(task):null;
     if(task.requiresApproval && !started.includes(task.id)){
       delete task.instructions;
       delete task.url;
     }
   }
   for(const row of data.taskEligibility)if(!data['vetella-test-tasks'].some(t=>t.id===row.task))delete row.criteriaKey;
   for(const submission of data['vetella-task-submissions']){
     delete submission.billingTerms;
     delete submission.billingAmount;
   }
   delete data['vetella-discounts'];delete data.enquiries;
   for(const item of data['vetella-competency-reviews-v1'])for(const r of item.rounds)delete r.reference;
 }
 return {user,data};
}
