import {getSession,readLocal} from '../public/assets/contributor-state.js';
import {tasks,profile,taskCurrencyLocked} from '../public/assets/workspace-data.js';
import {places,reservations,bonus} from '../public/assets/opportunity.js';
import {profileMatch} from '../public/assets/task-plan.js';
import {readiness} from '../public/assets/task-readiness.js';

const next={
 Upcoming:['Pilot','On hold','Confirmed','Closed'],
 Pilot:['On hold','Confirmed','Closed'],
 'On hold':['Upcoming','Pilot','Closed']
};
function validate(t){
 if(t.assignee||!bonus(t))throw Error('Choose all contributors and a reward large enough for a 10% bonus.');
 if(t.submissionsClose && t.submissionsClose<new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Kampala'}).format(new Date()))
   throw Error('Update the expired submission deadline first.');
}
export function prepareOpportunity(t,old,input){
 if(old?.pilotOf)throw Error('Pilot terms are locked. Create a separate task for additional work.');
 if(old?.stage){
   Object.assign(t,{stage:old.stage,reserved:old.reserved});
   if(t.assignee||t.currency!==old.currency||t.reward<old.reward||places(t)<old.reserved)
     throw Error('Keep the promised rate, currency and reserved capacity. Opportunities must remain open to all.');
 }else if(input.upcoming===true && t.status==='draft'){
   t.upcoming=true;
 }else if(input.upcoming===true && input.publish===true){
   if(old&&(old.status!=='draft'||taskCurrencyLocked(old)||readLocal('taskEligibility',[]).some(r=>r.task===old.id)))
     throw Error('Start with a new or unused draft.');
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
 if(i.stage!=='Closed'&&i.stage!=='On hold')validate(t);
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
   requirements:t.requirements,rules:t.rules,template:'Custom',specs:{},qaCost:0};
 if(!bonus(pilot))throw Error('Enter a paid pilot rate large enough for the bonus.');
 r.pilot=pilot.id;
 tasks().push(pilot);
}
