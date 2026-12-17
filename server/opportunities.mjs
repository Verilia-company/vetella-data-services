import {getSession,readLocal} from '../public/assets/contributor-state.js';
import {tasks,profile,taskCurrencyLocked} from '../public/assets/workspace-data.js';
import {places,reservations,bonus,hasBonus} from '../public/assets/opportunity.js';
import {profileMatch} from '../public/assets/task-plan.js';
import {readiness} from '../public/assets/task-readiness.js';

const next={
 Upcoming:['Pilot','On hold','Confirmed','Closed'],
 Pilot:['On hold','Confirmed','Closed'],
 'On hold':['Upcoming','Pilot','Closed']
};
function payTermsReady(t,confirming){
 if(t.payPending){
   if(confirming)throw Error('Confirm the contributor pay in Edit terms before confirming production.');
   return;
 }
 if(!(t.reward>0))throw Error('Set the contributor pay, or mark it as to be confirmed.');
 if(hasBonus(t)&&!bonus(t))throw Error('Raise the pay so the 10% bonus is at least one cent or shilling, or turn the bonus off.');
}
function validate(t,confirming=false){
 if(t.assignee)throw Error('Choose all contributors. Opportunities must remain open to all.');
 payTermsReady(t,confirming);
 if(t.submissionsClose && t.submissionsClose<new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Kampala'}).format(new Date()))
   throw Error('Update the expired submission deadline first.');
}
const flag=(value,fallback)=>value==null?fallback:value===true||value==='yes';
// Early bonus (default on) and "pay to be confirmed" apply to opportunities only.
function terms(t,old,input){
 if(flag(input.earlyBonus,old?.earlyBonus!==false))delete t.earlyBonus;else t.earlyBonus=false;
 if(flag(input.payPending,!!old?.payPending))t.payPending=true;else delete t.payPending;
}
export function prepareOpportunity(t,old,input){
 if(old?.pilotOf)throw Error('Pilot terms are locked. Create a separate task for additional work.');
 if(old?.stage){
   Object.assign(t,{stage:old.stage,reserved:old.reserved});
   terms(t,old,input);
   if(t.payPending&&!old.payPending)throw Error('Pay is already confirmed. Keep the promised rate.');
   if(t.assignee||!old.payPending&&(t.currency!==old.currency||t.reward<old.reward)||places(t)<old.reserved)
     throw Error('Keep the promised rate, currency and reserved capacity. Opportunities must remain open to all.');
   if(old.reserved>0&&hasBonus(old)&&!hasBonus(t))
     throw Error('People reserved with the 10% early bonus. Keep it, or close this opportunity and post a new one.');
   if(t.stage!=='Closed')payTermsReady(t,t.stage==='Confirmed');
 }else if(input.upcoming===true && t.status==='draft'){
   t.upcoming=true;
   terms(t,old,input);
 }else if(input.upcoming===true && input.publish===true){
   if(old&&(old.status!=='draft'||taskCurrencyLocked(old)||readLocal('taskEligibility',[]).some(r=>r.task===old.id)))
     throw Error('Start with a new or unused draft.');
   terms(t,old,input);
   validate(t);
   Object.assign(t,{stage:'Upcoming',reserved:0});
 }
}
function find(i){
 const t=tasks().find(t=>t.id===i.id&&t.stage&&t.status==='published');
 if(!t)throw Error('This opportunity is unavailable.');
 return t;
}
export function publishUpcomingDraft(t){
 const nextTask={...t,status:'published'};
 prepareOpportunity(nextTask,t,{upcoming:true,publish:true});
 Object.assign(t,{stage:nextTask.stage,reserved:0});
 delete t.upcoming;
}
export function reserve(user,i){
 const t=find(i),list=reservations(),row=list.find(r=>r.email===user.email&&r.task===t.id);
 if(!next[t.stage])throw Error('Reservations have ended.');
 if(i.withdraw===true){
   if(!row||row.pilot)throw Error('No removable reservation. Contact Support about a pilot.');
   list.splice(list.indexOf(row),1);
   t.reserved--;
   return;
 }
 validate(t);
 if(!['Upcoming','Pilot'].includes(t.stage)||i.stage!==t.stage||i.expected!==t.updated)
   throw Error('Review the latest opportunity before reserving.');
 if(!['Now','Within a week','Later'].includes(i.availability))throw Error('Choose your availability.');
 if(row){row.availability=i.availability;return;}
 if(t.reserved>=places(t))throw Error('All reservations have been taken.');
 list.push({id:crypto.randomUUID(),task:t.id,email:user.email,date:new Date().toISOString(),availability:i.availability});
 t.reserved++;
}
export function transition(i){
 const t=find(i);
 if(i.expected!==t.updated || !Object.hasOwn(next,t.stage)||!next[t.stage].includes(i.stage))
   throw Error('Refresh the pipeline and check the stage.');
 if(i.stage!=='Closed'&&i.stage!=='On hold')validate(t,i.stage==='Confirmed');
 t.stage=i.stage;
 t.updated=new Date().toISOString();
}
export function invitePilot(i,rate,instructions){
 const t=find(i),r=reservations().find(r=>r.task===t.id&&r.id===i.reservation);
 if(t.stage!=='Pilot'||t.updated!==i.expected||!r||r.pilot||r.email===getSession().email)
   throw Error('Select a reserved contributor without an existing pilot.');
 const p=profile(r.email);
 if(p?.role!=='contributor'||readLocal('vetella-paused-users',[]).includes(r.email)||
   !profileMatch(t.rules,p).eligible||!readiness(t,r.email).met)
   throw Error('Review profile and training requirements before inviting.');
 const pilot={id:crypto.randomUUID(),pilotOf:t.id,title:'Pilot · '+t.title.slice(0,92),skill:t.skill,
   description:'Paid pilot only. Review the terms before starting. Production is not guaranteed.',
   instructions,assignee:r.email,status:'published',updated:new Date().toISOString(),reward:rate,currency:t.currency,
   submissionLimit:1,requiresApproval:t.requiresApproval,criteria:t.criteria,questions:t.questions,
   requirements:t.requirements,rules:t.rules,template:'Custom',specs:{},qaCost:0,...(hasBonus(t)?{}:{earlyBonus:false})};
 if(!(rate>0)||hasBonus(pilot)&&!bonus(pilot))throw Error(hasBonus(pilot)?'Enter a paid pilot rate large enough for the bonus.':'Enter a paid pilot rate.');
 r.pilot=pilot.id;
 tasks().push(pilot);
}
