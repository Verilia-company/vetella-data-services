import {reservations,bonus,places,hasBonus} from './opportunity.js';
import {tasks,entries,profile,startedTasks} from './workspace-data.js';
import {readiness,taskApplication} from './task-readiness.js';
import {profileMatch,projection} from './task-plan.js';
import {suspended} from './commerce.js';
import {taskMoney} from './task-terms.js';

export function opportunityView(user,change,render){
 const admin=user.role==='admin',all=tasks(),work=entries();
 const rows=all.filter(t=>t.stage&&t.status==='published').map(t=>{
   const money=n=>taskMoney(n,t.currency),extra=bonus(t);
   const roster=reservations().filter(r=>r.task===t.id&&(admin||r.email===user.email)).sort((a,b)=>a.date.localeCompare(b.date)).map(r=>{
     const p=profile(r.email),pilot=all.find(a=>a.id===r.pilot),entry=pilot&&work.find(w=>w.task===pilot.id);
     return {...r,name:p?.name||r.email,
       ready:!!p&&!suspended(r.email)&&profileMatch(t.rules,p).eligible&&readiness(t,r.email).met,
       pilotPay:pilot?money(pilot.reward+bonus(pilot)):null,
       result:pilot?(entry?.status||(startedTasks(r.email).includes(pilot.id)?'Started':taskApplication(pilot,r.email)?.status||'Invited')):null};
   });
   const plan=admin?projection({...t,peopleCap:t.peopleCap||(t.deliveryCap?undefined:t.reserved||1),billingBasis:t.billing?.basis,billingRate:t.billing?.rate}):null;
   return {id:t.id,title:t.title,description:t.description,stage:t.stage,skill:t.skill,criteria:t.criteria,
     cap:Number.isFinite(places(t))?places(t):null,count:t.reserved,roster,currency:t.currency,
     training:admin?[]:readiness(t,user.email).remaining,base:money(t.reward),
     bonus:hasBonus(t),pending:!!t.payPending,estimate:t.payPending&&t.reward>0?money(t.reward):null,total:money(t.reward+extra),extra:money(extra),
     forecast:plan?{units:plan.count,revenue:plan.gross==null?'Unpriced':money(plan.gross),bonuses:money(plan.early),
       retained:plan.retained==null?'Unpriced':money(plan.retained),negative:plan.retained<0,referral:money(plan.fees)}:null,
     run:async(action,input)=>{await change(action,{...input,id:t.id,expected:t.updated});render()}};
 });
 return {admin,rows};
}
