import {activity as studyActivity,savedStudy,learningAdmin} from './learning.mjs';
import {prepareOpportunity,publishUpcomingDraft,reserve,transition,invitePilot} from './opportunities.mjs';
import {editStaff,independentReview,saveStaff,staffRecord} from './staff.mjs';
import {campaign} from '../public/assets/promotion-rules.js';
import {courseLink,joinFree,onOrder,cancelOrder,pointQuote,placeOrder} from './course-referrals.mjs';
import {taskPlan} from './task-plan.mjs';
import {primaryMissing,meaningful,countries,validPhone} from '../public/assets/profile-options.js';
import {initialProfile,profileSection} from './profile.mjs';
import {agreements,policyVersion} from '../public/assets/workspace-consent.js';
import {certificateProof,issueCertificate,ownedCertificate} from './certificates.mjs';
import {creditReferral,inviteToTask,recordReferralPayout,registerReferral,syncReferral} from './referrals.mjs';
import {saveQuestions} from '../public/assets/eligibility-questions.js';
import {readFile} from 'node:fs/promises';
import {brotliDecompressSync} from 'node:zlib';
import {readLocal,writeLocal,getSession,progressKey} from '../public/assets/contributor-state.js';
import {catalogIndex} from '../public/assets/curriculum.js';
import {courses,owns,orders,belowMinimum} from '../public/assets/commerce.js';
import {entries,addDiscount,reviewWork,recordPayout,submitWork,taskCurrencyLocked,hasWorkSlot,progressStatuses,taskUpdates,tasks,tasksKey,profile,people,profilesKey,discounts} from '../public/assets/workspace-data.js';
import {createProject,updateProject,projects} from '../public/assets/projects.js';
import {requestAssessment,assignAssessment,sendAssessment,gradeAssessment,rubric,gates} from '../public/assets/competency.js';
import {billingOptions,defaultTaskCurrency,submissionLimit,taskCurrency} from '../public/assets/task-terms.js';
import {beginTask,decideEligibility,trainingRequirements} from '../public/assets/task-readiness.js';
import {alignedProgress,mergeCourseEdit} from '../public/assets/course-progress.js';
import {assessmentProgress,courseAssessments} from '../public/assets/course-assessments.mjs';
import {snapshot} from './state.mjs';
import {track,checkSample,trackMembers,trackSamples,latestSample} from '../public/assets/tracks.js';
async function readCourseSource() {
  const encoded = process.env.VETELLA_COURSES_BR_BASE64;
  if (encoded) return brotliDecompressSync(Buffer.from(encoded, 'base64')).toString('utf8');

  try {
    return await readFile(new URL('./courses.json', import.meta.url), 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    if (process.env.VERCEL_ENV === 'production') {
      throw new Error('Production course content is missing.');
    }
    return readFile(new URL('./courses.example.json', import.meta.url), 'utf8');
  }
}
const docs = JSON.parse(await readCourseSource());
const optional=(v,n=160)=>typeof v==='string'?v.trim().slice(0,n):'';
function required(value,min,max){if(typeof value!=='string'||value.trim().length<min||value.trim().length>max)throw Error('Check the required fields and text lengths.');return value.trim();}
function role(who){const u=getSession();if(!u||u.paused||u.role!==who)throw Error('This action requires an active '+who+' account.');return u;}
function courseDoc(id){if(!Object.hasOwn(catalogIndex(true),id))throw Error('Course unavailable.');return readLocal('vetella-curriculum-v1',{})[id]?.live??docs[id];}
function accessibleCourse(id){
 const u=getSession(),c=courses().find(c=>c.id===id);
 if(!c||u?.paused||!(u?.role==='admin'||owns(u?.email,id)||(c.published&&!c.draftOnly&&!c.price)))return null;
 return c;
}
function accessCourse(id){
 const c=accessibleCourse(id);
 if(!c)throw Error('Enrolment is required to open this course.');
 return c;
}
function taskDate(value){
 if(value==='')return '';
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))throw Error('Enter a valid submission date.');
 const date=new Date(value+'T00:00:00Z');
 if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==value)throw Error('Enter a valid submission date.');
 return value;
}
function taskAmount(value,currency,label) {
 const raw=typeof value==='number'?String(value):value;
 const pattern=currency==='USD'?/^\d+(?:\.\d{1,2})?$/:/^\d+$/;
 if(typeof raw!=='string'||!pattern.test(raw)||Number(raw)>99999999)
   throw Error('Enter a valid '+label+' in '+currency+'.');
 return Number(raw);
}
import {source as trainingSource} from './training.mjs';
import {externalAction} from './external-project.mjs';
function saveTask(input) {
 const current=tasks(),original=current.find(t=>t.id===input.id);

 if(original?.status==='ended')throw Error('Ended tasks cannot be edited or reopened.');
 if(input.id && !original)throw Error('This task is no longer available.');
 if(original && input.expected!==original.updated)throw Error('This task changed. Refresh before editing.');
 if(original?.external){
   if(original.external.provider!=='Train Plex'||input.mode!=='project-details')throw Error('Use Edit project details.');
   const lines=value=>{
     const items=required(value,1,8000).split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
     if(items.length>60)throw Error('Use up to 60 lines per section.');
     return items;
   };
   const video=required(input.video,1,500).replace(/^https:\/\/drive\.google\.com\/file\/d\/([\w-]+)(?:\/(?:view|preview))?\/?(?:\?.*)?$/,'$1');
   if(!/^[\w-]{10,160}$/.test(video))throw Error('Enter a Google Drive video link or file ID.');
   if(original.id==='true-face-2026'&&video!==trainingSource)throw Error('Changing the tracked video requires a matching playback configuration.');
   const edited={...original,title:required(input.title,1,100),description:required(input.description,1,300),
     projectDetails:required(input.projectDetails,1,4000),
     projectGuidance:{video,steps:lines(input.steps),guidelines:lines(input.guidelines)},
     updated:new Date().toISOString()};
   writeLocal(tasksKey,current.map(t=>t===original?edited:t));
   return edited.id;
 }
 const title=required(input.title,1,100),description=required(input.description,1,300),instructions=required(input.instructions,1,4000);
 const currency=input.currency??(original?taskCurrency(original):defaultTaskCurrency);
 if(currency!=='USD'&&!(currency==='UGX'&&original&&taskCurrency(original)==='UGX'))throw Error('Work is paid in US dollars.');
 if(original && currency!==taskCurrency(original)){
   if(taskCurrencyLocked(original))throw Error('Task currency is fixed once a contributor starts or submits work.');
   if(original.billing && input.billingRate==null)throw Error('Review the client billing amount when changing task currency.');
 }
 const url=optional(input.url,1600),reward=taskAmount(input.reward,currency,'contributor reward');
 if(url && !/^https?:\/\/[^\s]+$/i.test(url) && url!=='/resources/annotation-checklist')throw Error('Enter a complete HTTP or HTTPS materials link.');
 const skill=required(input.skill,1,80);
 if(input.assignee && profile(input.assignee)?.role!=='contributor')throw Error('Choose a registered contributor.');
 const selected=input.requirements??(input.requirement?[input.requirement]:[]);
 const allowed=new Set(trainingRequirements(original).map(([value])=>value));
 if(!Array.isArray(selected)||selected.some(value=>!allowed.has(value)))throw Error('Choose available training requirements.');
 const requirements=[...new Set(selected)];
 const questions=saveQuestions(input.questions??original?.questions??[]);
 const criteria=input.criteria==null?original?.criteria??'':input.criteria;
 if(typeof criteria!=='string'||criteria.trim().length>2000)throw Error('Use up to 2,000 characters for the eligibility criteria.');
 if(input.requiresApproval!=null && !['yes','no'].includes(input.requiresApproval))throw Error('Choose an eligibility approval mode.');
 const requiresApproval=input.requiresApproval==null?original?.requiresApproval??false:input.requiresApproval==='yes';
 const limit=input.submissionLimit==null?submissionLimit(original):Number(input.submissionLimit);
 if(!Number.isInteger(limit)||limit<1||limit>100)throw Error('Set 1–100 submissions per contributor.');
 const previousEntries=entries().filter(row=>row.task===original?.id);
 const counts=new Map();
 for(const row of previousEntries)counts.set(row.email,(counts.get(row.email)??0)+1);
 if([...counts.values()].some(count=>count>limit))throw Error('The limit cannot be lower than an existing contributor’s submissions.');
 const submissionsOpen=taskDate(input.submissionsOpen??original?.submissionsOpen??'');
 const submissionsClose=taskDate(input.submissionsClose??original?.submissionsClose??'');
 if(submissionsOpen && submissionsClose && submissionsOpen>submissionsClose)throw Error('The submission deadline must follow the opening date.');
 let billing=original?.billing;
 if(input.billingRate!=null){
   billing=undefined;
   if(input.billingRate!==''){
     const rate=taskAmount(input.billingRate,currency,'client billing amount'),basis=input.billingBasis;
     if(!billingOptions.some(option=>option[0]===basis))throw Error('Choose a billing basis.');
     if(previousEntries.some(row=>row.billingTerms && row.billingTerms.basis!==basis))
       throw Error('The billing basis is fixed after a priced submission. Edit the rate for future submissions or create a new task.');
     billing={basis,rate};
   }
 }

 if(input.projectId && !projects().some(p=>p.id===input.projectId && (p.status==='In production'||original?.projectId===p.id)))throw Error('Choose a project in production.');
 if(original && (original.projectId??'')!==(input.projectId??'') && previousEntries.length)throw Error('Submitted work stays linked to its project.');
 const plan=taskPlan(input,original,previousEntries,limit);
 const trackChoice=input.track??original?.track??'';
 if(trackChoice!==''&&trackChoice!=='none'&&!track(trackChoice))throw Error('Choose a track or leave it automatic.');
 const qaCost=taskAmount(input.qaCost===''?0:input.qaCost??original?.qaCost??0,currency,'QA cost');
 const t={...plan,...(trackChoice?{track:trackChoice}:{}),qaCost,id:original?.id??crypto.randomUUID(),title,description,instructions,url,reward,currency,skill,assignee:optional(input.assignee,254),requirements,questions,criteria:criteria.trim(),requiresApproval,submissionLimit:limit,submissionsOpen,submissionsClose,...(billing?{billing}:{}),projectId:optional(input.projectId),due:taskDate(input.due??''),status:input.publish===true?'published':original?.status??'draft',updated:new Date().toISOString()};
 prepareOpportunity(t,original,input);
 writeLocal(tasksKey,original?current.map(old=>old.id===t.id?t:old):[t,...current]);return t.id;
}
function updateOrder(i,from,to){
 const row=orders().find(o=>o.id===i.id);
 if(!row||row.status!==from)throw Error('Order status changed. Refresh and review it.');
 if(to==='paid' && row.iotecAttempt)throw Error('Check the active ioTec collection before manual confirmation.');
 row.status=to;row.updated=new Date().toISOString();row.reviewedBy=getSession().email;
 if(to==='paid')row.paymentReference=required(i.reference,2,160);
 onOrder(row);
}
function adminAction(a,i){
 role('admin');
 independentReview(a,i.id);
 switch(a){
 case 'track-review':{
   const row=trackSamples().find(s=>s.id===i.id);
   if(!row||row.status!=='Submitted')throw Error('This sample was already reviewed. Refresh to see the latest.');
   if(!['Qualified','Try again'].includes(i.decision))throw Error('Choose Qualified or Try again.');
   const feedback=i.decision==='Try again'?required(i.feedback,1,1000):optional(i.feedback,1000);
   Object.assign(row,{status:i.decision,feedback,reviewedAt:new Date().toISOString(),reviewedBy:getSession().email});
   return;
 }
 case 'opportunity-stage':return transition(i);
 case 'invite-pilot':{
   const t=tasks().find(t=>t.id===i.id);
   return invitePilot(i,taskAmount(i.rate,t?.currency,'pilot rate'),required(i.instructions,10,4000));
 }
 case 'task': return saveTask(i);
 case 'visibility': {const t=tasks().find(t=>t.id===i.id);if(t?.status==='ended')throw Error('Ended tasks cannot be reopened.');if(t?.pilotOf || (t?.stage && t.stage!=='Confirmed'))throw Error('Manage this opportunity from the pipeline.');if(!t||t.status!==i.previous)throw Error('Refresh the task before changing visibility.');if(t.upcoming)publishUpcomingDraft(t);t.status=t.status==='published'?'draft':'published';t.updated=new Date().toISOString();break;}
 case 'screen': {
   decideEligibility(i.id,i.decision,required(i.feedback,1,1000),i.key);
   const row=readLocal('taskEligibility',[]).find(item=>item.id===i.id);
   syncReferral(row.email,row.task);
   return;
 }
 case 'referral-payout': return recordReferralPayout(i.id);
 case 'review': {
   const verify=i.decision==='Approved'&&entries().some(s=>s.id===i.id&&s.task==='true-face-2026');
   if(verify&&i.vendorVerified!=='yes')throw Error('Confirm that Train Plex approved this full set under the Vetella vendor code.');
   reviewWork(i.id,i.decision,required(i.feedback,1,2000));
   const submission=entries().find(item=>item.id===i.id);
   if(verify)submission.vendorVerifiedAt=submission.reviewedAt;
   syncReferral(submission.email,submission.task);
   creditReferral(submission);
   return;
 }
 case 'payout': return recordPayout(i.id);
 case 'assign-assessment':return assignAssessment(i.id,i.brief,i.reference);
 case 'grade-assessment':return gradeAssessment(i.id,rubric.map((_,n)=>i['points'+n]?.trim()?Number(i['points'+n]):NaN),gates.map((_,n)=>({yes:true,no:false})[i['gate'+n]]),i.feedback);
 case 'campaign':{
   const c=courses(true).find(c=>c.id===i.id);
   if(!c)throw Error('Unknown course.');
   const settings=readLocal('vetella-course-settings',{});
   const promotion=campaign(i);
   const existing=Object.entries(settings).reduce((n,[key,s])=>n+(key===c.id?0:s.promotion?.art?.length||0),0);
   if(existing+(promotion.art?.length||0)>64000)throw Error('Thumbnail capacity reached. Remove a previous thumbnail first.');
   settings[c.id]={...settings[c.id],price:c.price,published:c.published,position:c.position,promotion};
   break;
 }
 case 'course':{
   const price=Number(i.price),position=Number(i.position);
   if(belowMinimum(price))throw Error('Set UGX 500 or more for Mobile Money, or 0 for a free course.');
   if(!courses(true).some(c=>c.id===i.id)||!Number.isInteger(price)||price<0||price>99999999||!Number.isInteger(position)||position<1||position>999||!['yes','no'].includes(i.published))throw Error('Invalid course settings.');
   readLocal('vetella-course-settings',{})[i.id]={...readLocal('vetella-course-settings',{})[i.id],price,position,published:i.published==='yes',...(['fixed','test'].includes(i.pricingMode)?{pricingMode:i.pricingMode}:{})};break;
 }
 case 'user':{
   if(!profile(i.email)||i.email===getSession().email||!['pause','activate'].includes(i.intent))throw Error('Choose an eligible account.');
   const list=readLocal('vetella-paused-users',[]).filter(e=>e!==i.email);
   if(i.intent==='pause')list.push(i.email);writeLocal('vetella-paused-users',list);break;
 }
 case 'promo':return addDiscount(i,courses().map(c=>c.id));
 case 'promo-status':{const d=discounts().find(v=>v.code===i.code);if(!d)throw Error('Unknown code.');d.active=i.active==='true';break;}
 case 'confirm-payment':return updateOrder(i,'pending','paid');
 case 'refund':return updateOrder(i,'paid','refunded');
 case 'resolve-enquiry':{const row=readLocal('enquiries',[]).find(v=>v.id===i.id);if(!row)throw Error('Unknown enquiry.');row.status='Handled';break;}
 default:throw Error('Unknown workspace action.');
 }
}
function courseProgress(i,quiz){
 const c=accessCourse(i.id),u=getSession(),doc=courseDoc(i.id);
 const records=readLocal(progressKey(),{}),previous=alignedProgress(records[i.id],c);
 if(quiz){
   const group=courseAssessments(doc).find(g=>g.id===i.group);
   if(!group||!Array.isArray(i.answers)||i.answers.length!==group.questions.length||i.answers.some((n,k)=>!Number.isInteger(n)||n<0||n>=group.questions[k].options.length))throw Error('Answer every question.');
   const matches=group.questions.map((q,n)=>q.answer===i.answers[n]);
   const score=matches.filter(Boolean).length;
   previous.quizResults[group.id]={score:Math.max(previous.quizResults[group.id]?.score??0,score),version:group.version??0};
   Object.assign(previous,assessmentProgress(previous,c));
   if(u?.role==='contributor'){
     records[i.id]=savedStudy(records[i.id],previous,c);
     writeLocal(progressKey(),records);
     issueCertificate(c);
   }
   return {record:previous,score,matches,explanations:group.questions.map(q=>q.why)};
 }
 role('contributor');
 const edit=alignedProgress(i.edit,c),base=alignedProgress(i.base,c);
 const merged=mergeCourseEdit(base,edit,previous,c);
 Object.assign(merged,assessmentProgress(previous,c)); // Only graded answers establish quiz credit.
 records[i.id]=savedStudy(records[i.id],merged,c);writeLocal(progressKey(),records);issueCertificate(c);return merged;
}
function onboardMember(u,i,quick=false){
   if(!['client','contributor'].includes(i.role))throw Error('Choose a workspace type.');
   const member={name:required(i.name,1,80),email:u.email,role:i.role};
   if(i.role==='contributor'){
     if(quick){
       if(!meaningful(member.name)||typeof i.country!=='string'||!Object.hasOwn(countries,i.country))throw Error('Enter your name and select your country of residence.');
       member.country=i.country;
       // The project team uses this number to follow up.
       const phone=String(i.phone??'').slice(0,26).replace(/[\s()-]/g,'');
       if(!validPhone(phone))throw Error('Enter your phone number with its country code, for example +256 700 123456.');
       member.phone=phone;
     }else{
     required(i.skill,1,80);required(i.languages,1,160);
     if(i.availability&&!['Open to work','Limited','Unavailable'].includes(i.availability))throw Error('Choose a valid availability.');
     required(i.country,1,80);
     Object.assign(member,initialProfile(i,member.name));
     }
     if(i.analytics==='yes'){member.analyticsOptIn=true;member.analyticsChoiceAt=new Date().toISOString();}
    member.mobileMoneyNumber=optional(i.mobileMoneyNumber,40);
    member.paymentAccountName=optional(i.paymentAccountName,100);
    member.paymentAccountNumber=optional(i.paymentAccountNumber,60);
   }
   if(!agreements.every(([key])=>i[key]===policyVersion))
     throw Error('Review and accept the current workspace consent, data handling and privacy policies.');
   member.agreements={version:policyVersion,acceptedAt:new Date().toISOString(),items:agreements.map(([key])=>key)};
   people().push(member);
}
import {recordOffer,recordExposure,placements,priceReport} from './price-test.mjs';
import {requestSponsorship,acceptSponsorship} from './sponsorship.mjs';
export function perform(state,a,i){
 if(a==='price-report'){role('admin');return priceReport();}
 if(a==='price-view'){
   role('contributor');
   if(typeof i.id!=='string'||!Number.isSafeInteger(i.price)||!recordOffer(i.id,i.price))throw Error('Offer unavailable.');
   return {ok:true};
 }
 if(a==='price-seen'){
   role('contributor');
   const ids=i.ids;
   if(!Array.isArray(ids)||!ids.length||ids.length>50||!ids.every(id=>typeof id==='string'&&id.length<=200)||!placements.includes(i.placement))
     throw Error('Invalid price view.');
   return {recorded:recordExposure([...new Set(ids)],i.placement)};
 }
 const u=state.user;
 if(a==='studio-read'){
   if(u?.role!=='admin'||u.paused)return {access:u?.canSwitch?'switch':'signin'};
   return {access:'admin',editions:state.data['vetella-curriculum-v1']};
 }
 if(a==='snapshot'){
   const view=snapshot(state);
   // Only include a lesson through the normal document authorisation and redaction path.
   if(typeof i?.course==='string' && accessibleCourse(i.course))
     view.course=perform(state,'document',{id:i.course});
   return view;
 }
 if(a==='enquiry'){
   const email=required(i.email,3,254).toLowerCase();
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Enter a valid email.');
   const row={id:crypto.randomUUID(),date:new Date().toISOString(),status:'New',email,organisation:required(i.organisation,2,160),scope:required(i.scope,10,5000),timeline:optional(i.timeline),service:optional(i.service)};
   readLocal('enquiries',[]).push(row);return {id:row.id};
 }
 if(u?.paused)throw Error('Your account is paused. Contact Vetella for assistance.');
 if(a==='document'||a==='editor-document'){
   if(a==='editor-document'){role('admin');return courseDoc(i.id);}
   accessCourse(i.id);const doc=structuredClone(courseDoc(i.id));
   for(const group of courseAssessments(doc))for(const q of group.questions){delete q.answer;delete q.why;}
   delete doc.originalQuestions;delete doc.originalCheckpoints;return doc;
 }
 if(a==='learning-report'||a==='study-reminder'){
   role('admin');
   return learningAdmin(state.data,courses(),courseDoc,i,a==='study-reminder');
 }
 if(a==='study-event'){
   role('contributor');
   const c=accessCourse(i.id),records=readLocal(progressKey(),{});
   records[c.id]=studyActivity(records[c.id],c,courseDoc(c.id),i);
   writeLocal(progressKey(),records);
   return {ok:true};
 }
 if(a==='quiz')return courseProgress(i,true);
 if(!u)throw Error('Sign in to continue.');
 if(a==='staff-signature'){
   role('admin');
   return {signature:staffRecord()?.signature||''};
 }
 if(a==='switch-workspace'){
   if(!u.canSwitch||!['admin','contributor'].includes(i.workspace))throw Error('Administrator access required.');
   if(i.workspace===u.role)return;
   if(i.workspace==='contributor'){
     const own=profile(u.email);
     if(own&&own.role!=='contributor')throw Error('This email already belongs to a client profile.');
     if(!own)onboardMember(u,{...i,role:'contributor'});
     if(!staffRecord())saveStaff({name:u.name,jobTitle:''});
   }
   saveStaff({workspace:i.workspace});
   return;
 }
 if(a==='onboard'){
   if(u.role!=='new')return;
   onboardMember(u,i,i.role==='contributor'&&['true-face-2026','voice'].includes(i.project));
   return;
 }
 if(a==='phone-save'){
   // A contributor's WhatsApp or phone number, used for payouts and project follow-up.
   role('contributor');
   const own=profile(u.email);
   if(!own)throw Error('Finish creating your workspace.');
   const phone=String(i.phone??'').slice(0,26).replace(/[\s()-]/g,'');
   if(!validPhone(phone))throw Error('Enter your number with its country code, for example +256 700 123456.');
   if(typeof i.whatsapp!=='boolean'||typeof i.payments!=='boolean')throw Error('Choose how we can use this number.');
   // Payments go to the same number, or to a different mobile money number given here.
   let money=phone;
   if(!i.payments){
     money=String(i.mobileMoney??'').slice(0,26).replace(/[\s()-]/g,'');
     if(!validPhone(money))throw Error('Enter your mobile money number with its country code, for example +256 770 123456.');
   }
   own.phone=phone;
   if(i.whatsapp)own.contact='WhatsApp';
   else if(!own.contact||own.contact==='WhatsApp')own.contact='Phone call';
   own.mobileMoneyNumber=money;
   if(!own.payout)own.payout='Mobile money';
   return;
 }
 if(a==='analytics-preference'){
   role('contributor');
   if(typeof i.enabled!=='boolean')throw Error('Choose a preference.');
   const own=profile(u.email);
   own.analyticsOptIn=i.enabled;
   own.analyticsChoiceAt=new Date().toISOString();
   return;
 }
 if(a==='profile' && i.expectedRole && i.expectedRole!==u.role)throw Error('Workspace changed. Reload before editing.');
 if(a==='profile' && i.section){
   role('contributor');
   const own=profile(u.email);
   if(!own)throw Error('Finish creating your workspace.');
   Object.assign(own,profileSection(own,i));
   return;
 }
 if(a==='profile'){
   const name=required(i.name,1,80);
   if(u.role==='admin'){
     editStaff(i,name);
     return;
   }
   const own=profile(u.email);
   if(!own || !['client','contributor'].includes(u.role))throw Error('Finish creating your workspace before editing your profile.');
   if(u.role==='client'){
     Object.assign(own,{name,organisation:optional(i.organisation??own.organisation,100),jobTitle:optional(i.jobTitle??own.jobTitle,100)});
     return;
   }
   const availability=optional(i.availability??own.availability);
   if(!['','Open to work','Limited','Unavailable'].includes(availability))throw Error('Choose a valid availability.');
   // The legacy form cannot supply proficiency or location details atomically.
   if(!meaningful(name) || !availability || ['country','region','skill','languages'].some(k=>k in i && i[k]!==own[k]))
     throw Error('Use My profile to update your contributor details.');
   Object.assign(own,{name,availability,
     mobileMoneyNumber:optional(i.mobileMoneyNumber??own.mobileMoneyNumber,40),
     paymentAccountName:optional(i.paymentAccountName??own.paymentAccountName,100),
     paymentAccountNumber:optional(i.paymentAccountNumber??own.paymentAccountNumber,60)});
   return;
 }
 if(a==='project-update')return updateProject(i.id,Number(i.revision),i.next,i.note,i.deliverable);
 if(a==='client-project'){role('client');return createProject(i);}
 if(u.role==='admin')return adminAction(a,i);
 role('contributor');
 if((a==='start'||a==='referral-link'||(a==='reserve' && i.withdraw!==true)) && primaryMissing(profile(u.email)).length)
   throw Error('Complete your required profile details in More → My profile before applying, booking or referring.');
 switch(a){
 case 'external-project':return externalAction(u,tasks().find(t=>t.id===i.id),i);
 case 'track-join':{
   const t=track(i.track);
   if(!t)throw Error('Choose a track.');
   if(!trackMembers().some(m=>m.email===u.email&&m.track===t.id))
     trackMembers().push({id:u.email+'/'+t.id,email:u.email,track:t.id,joined:new Date().toISOString(),equipment:[]});
   return;
 }
 case 'track-alerts':{
   const member=trackMembers().find(m=>m.email===u.email&&m.track===i.track);
   if(!member||typeof i.enabled!=='boolean')throw Error('Check your membership.');
   member.announcements=i.enabled;
   return;
 }
 case 'track-leave':{
   const list=trackMembers(),at=list.findIndex(m=>m.email===u.email&&m.track===i.track);
   if(at<0)throw Error('You are not in this track.');
   list.splice(at,1);
   return;
 }
 case 'track-equipment':{
   const t=track(i.track),member=trackMembers().find(m=>m.email===u.email&&m.track===i.track);
   if(!t||!member)throw Error('Join this track first.');
   if(!Array.isArray(i.items)||i.items.some(x=>!t.equipment.some(([id])=>id===x)))throw Error('Choose equipment from the list.');
   member.checkedAt=new Date().toISOString();
   member.equipment=t.equipment.map(([id])=>id).filter(id=>i.items.includes(id));
   return;
 }
 case 'track-sample':{
   const t=track(i.track);
   if(!t||!trackMembers().some(m=>m.email===u.email&&m.track===t.id))throw Error('Join this track first.');
   const last=latestSample(u.email,t.id);
   if(last?.status==='Submitted')throw Error('Your sample is waiting for review.');
   if(last?.status==='Qualified')throw Error('You are already qualified in this track.');
   if(trackSamples().filter(s=>s.email===u.email&&s.track===t.id).length>=3)throw Error('You have used all three attempts. Contact Support for another review.');
   trackSamples().push({id:crypto.randomUUID(),email:u.email,name:profile(u.email)?.name||u.name||'Contributor',track:t.id,
     submitted:new Date().toISOString(),status:'Submitted',...checkSample(t.id,i.answers)});
   return;
 }
 case 'reserve':return reserve(u,i);
 case 'referral-link':return inviteToTask(u.email,i.id);
 case 'start':{
   if(tasks().some(t=>t.external&&t.id===i.id))throw Error('Open project registration to sign both documents.');
   const invitation=registerReferral(u,i.id,i.ref);
   const result=beginTask(i.id,i.answers);
   if(invitation)readLocal('taskInvites',[]).push(invitation);
   syncReferral(u.email,i.id);
   return result;
 }
 case 'task-status':{
   const task=tasks().find(t=>t.id===i.task);
   if(task?.external)throw Error('Use project progress.');
   if(!hasWorkSlot(task,u.email))throw Error('Start a task you can still work on to update its status.');
   if(!progressStatuses.includes(i.status) || typeof i.note!=='string' || i.note.trim().length>1000)throw Error('Choose a status and use up to 1,000 characters for the note.');
   const id=u.email+'/'+task.id;
   writeLocal('taskUpdates',[{id,task:task.id,email:u.email,status:i.status,note:i.note.trim(),date:new Date().toISOString()},
     ...taskUpdates().filter(item=>item.id!==id)]);
   break;
 }
 case 'deliver':
   if(tasks().some(t=>t.external&&t.id===i.task))throw Error('Use the project resources. Never submit photos here.');
   submitWork(tasks().find(t=>t.id===i.task),u,required(i.work,1,6000),optional(i.submission,160));
   syncReferral(u.email,i.task);
   return;
 case 'request-assessment':return requestAssessment(i.id,i.evidence);
 case 'send-assessment':return sendAssessment(i.id,i.work);
 case 'lab':{
   accessCourse('image-detection');const boxes={};
   for(const k of ['cup','bottle']){const v=i[k];if(!Array.isArray(v)||v.length!==4||v.some(n=>n!==null&&(!Number.isInteger(n)||n<0||n>200)))throw Error('Invalid practice coordinates.');boxes[k]=v;}
   for(const k of ['f01','f03']){if(!['','negative','escalate','export'].includes(i[k]))throw Error('Invalid manifest decision.');boxes[k]=i[k];}
   writeLocal('lab:'+u.email,boxes);break;
 }
 case 'progress':return courseProgress(i,false);
 case 'course-certificate':{
   const record=ownedCertificate(i.id)??issueCertificate(accessCourse(i.id));
   if(!record)throw Error('Finish the lessons, practical and required assessments first.');
   return {id:record.id};
 }
 case 'share-certificate':{
   const record=ownedCertificate(i.id);
   if(!record)throw Error('This certificate is unavailable.');
   return {proof:certificateProof(record)};
 }
 case 'course-invite':return courseLink(i.id);
 case 'join-free':return joinFree(i.id,i.invite);
 case 'cancel-order':return cancelOrder(i.id);
 case 'sponsorship-request':return requestSponsorship(i.id);
 case 'sponsorship-accept':return acceptSponsorship(i.id,i.amount);
 case 'quote':return pointQuote(i.id,optional(i.code,24),i.points);
 case 'order':return placeOrder(i,optional(i.code,24));
 default:throw Error('This action is unavailable for your account.');
 }
}
