import {complete} from './profile-fixture.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {stateFor,withState,changes,flatten} from '../server/state.mjs';
import {recordNotifications,notificationInbox} from '../server/notifications.mjs';
import {perform} from '../server/actions.mjs';
import {opportunityView} from '../public/assets/opportunity-view.js';
import {mobileView} from '../public/assets/mobile-view.js';
import {taskFinancials} from '../public/assets/task-terms.js';
const admin='manager',a='early',b='later';
function setup(extra={}){
 const db=new Map();
 for(const email of [a,b])db.set('profile\n'+email,['profile',email,email,{email,...complete,name:email,role:'contributor'}]);
 function call(email,action,input={}){
  const rows=[...db.values()].filter(([kind,,owner,t])=>email===admin||owner===email||kind==='task'&&t.status==='published'&&(!t.assignee||t.assignee===email));
  const s=stateFor({identity:{email,admin:email===admin},rows:structuredClone(rows),editions:{}});
  return withState(s,()=>{
   if(action==='view')return opportunityView(s.user).rows[0];
   if(action==='inbox')return notificationInbox(s).items;
   if(action==='jobs')return mobileView(s.user).jobs;
   const before=flatten(structuredClone(s.data));
   const result=perform(s,action,input);
   recordNotifications(s,changes(before,flatten(s.data)),before,action);
   for(const row of changes(before,flatten(s.data))){
    const key=row[0]+'\n'+row[1];
    if(row[3]===null)db.delete(key);else db.set(key,row);
   }
   return result;
  });
 }
 const form={title:'Speech collection',description:'Unconfirmed study',instructions:'Private details',skill:'Speech',currency:'USD',
   billingRate:'9',billingBasis:'submission',reward:'4.75',peopleCap:1,publish:true,upcoming:true,...extra};
 const id=call(admin,'task',form);
 const data=email=>call(email,'snapshot').data;
 const current=()=>data(admin)['vetella-test-tasks'].find(t=>t.id===id);
 const input=()=>({id,stage:current().stage,expected:current().updated,availability:'Now'});
 const stage=stage=>call(admin,'opportunity-stage',{...input(),stage});
 const reserve=email=>call(email,'reserve',input());
 return {call,id,stage,input,reserve,data,form};
}
test('reservations are scoped, capacity limited, private and cannot unlock unconfirmed work',()=>{
 const {call,id,input,reserve,stage,data,form}=setup();
 reserve(a);reserve(a);
 assert.equal(call(admin,'view').count,1);
 assert.equal(call(b,'view').roster.length,0);
 assert.equal(data(b)['vetella-test-tasks'][0].instructions,undefined);
 assert.equal(data(b)['vetella-test-tasks'][0].billing,undefined);
 assert.throws(()=>reserve(b),/taken/);
 assert.deepEqual(call(a,'jobs'),[]);
 assert.throws(()=>call(a,'start',{id}),/unavailable/);
 assert.throws(()=>call(a,'referral-link',{id}),/open to all/);
 assert.throws(()=>call(b,'opportunity-stage',{...input(),stage:'Confirmed'}));
 assert.throws(()=>call(admin,'task',{...form,...input(),reward:'3'}),/promised/);
 stage('On hold');
 assert.throws(()=>reserve(a));
 call(a,'reserve',{id,withdraw:true});
 stage('Upcoming');reserve(b);stage('Confirmed');
 assert.throws(()=>reserve(a));
 assert.ok(call(b,'inbox').some(n=>n.title==='Opportunity · Confirmed'));
 assert.throws(()=>stage('Closed'));
});
test('individual paid pilot remains payable after cancellation and cannot be reassigned or duplicated',()=>{
 const {call,id,input,reserve,stage,data}=setup();
 reserve(a);stage('Pilot');
 const request={...input(),reservation:call(admin,'view').roster[0].id,rate:'5',instructions:'Read these lines before Friday.'};
 call(admin,'invite-pilot',request);
 assert.throws(()=>call(admin,'invite-pilot',request));
 const pilot=call(a,'view').roster[0].pilot;
 assert.ok(pilot);
 assert.equal(call(b,'jobs').length,0);
 assert.throws(()=>call(b,'start',{id:pilot}));
 stage('Closed');
 assert.throws(()=>call(a,'start',{id}));
 call(a,'start',{id:pilot});
 call(a,'deliver',{task:pilot,work:'sample'});
 const row=data(a)['vetella-task-submissions'][0];
 call(admin,'review',{id:row.id,decision:'Approved',feedback:'Accepted'});
 assert.equal(data(a)['vetella-task-submissions'][0].reward,5.5);
 assert.equal(call(admin,'view').roster[0].result,'Approved');
});
test('approved work includes the bonus once across revisions and repeat submissions, without changing other payouts',()=>{
 const {call,id,reserve,stage,data}=setup({peopleCap:2,submissionLimit:2});
 reserve(a);stage('Confirmed');
 for(const who of [a,b])call(who,'start',{id});
 for(const who of [a,a,b]){
   call(who,'deliver',{task:id,work:'sample',earlyBonus:1000});
   const row=data(who)['vetella-task-submissions'].find(r=>r.status==='Submitted');
   call(admin,'review',{id:row.id,decision:'Revision requested',feedback:'Correct'});
   call(who,'deliver',{task:id,submission:row.id,work:'fix'});
   call(admin,'review',{id:row.id,decision:'Approved',feedback:'OK'});
 }
 assert.deepEqual(data(a)['vetella-task-submissions'].map(r=>r.reward),[5.23,5.23]);
 assert.equal(data(b)['vetella-task-submissions'][0].reward,4.75);
 assert.equal(taskFinancials(data(admin)['vetella-task-submissions']).retained,11.79);
});
test('shilling bonuses round to whole units and work requires normal screening',()=>{
 const {call,id,reserve,stage}=setup({currency:'UGX',reward:505,requiresApproval:'yes'});
 reserve(a);stage('Confirmed');
 assert.equal(call(a,'start',{id}),'Pending');
 assert.throws(()=>call(a,'deliver',{task:id,work:'sample'}));
 assert.match(call(a,'jobs')[0].reward,/556/);
});

test('draft publication opens reservations and includes both bonuses in the forecast',()=>{
 const {call,id,reserve}=setup({publish:false,reward:'10',billingRate:20,qaCost:1});
 call(admin,'visibility',{id,previous:'draft'});
 assert.throws(()=>call(a,'start',{id}),/unavailable/);
 reserve(a);
 const f=call(admin,'view').forecast;
 assert.equal(f.retained,'$6.90');
 assert.equal(f.bonuses,'$1.00');
 assert.equal(f.referral,'$1.10');
});
test('reservations can open before pay is agreed and production waits for a confirmed rate',()=>{
 const {call,id,input,reserve,stage,form}=setup({reward:'0',payPending:true});
 const v=call(a,'view');
 assert.equal(v.pending,true);assert.equal(v.estimate,null);assert.equal(v.bonus,true);
 reserve(a);
 assert.throws(()=>stage('Confirmed'),/Confirm the contributor pay/);
 stage('Pilot');stage('On hold');stage('Upcoming');
 // While pending the rate may change, even downwards.
 call(admin,'task',{...form,...input(),reward:'5',payPending:true});
 call(admin,'task',{...form,...input(),reward:'4',payPending:false});
 assert.equal(call(a,'view').pending,false);
 assert.ok(call(a,'inbox').some(n=>n.title==='Opportunity · pay confirmed'&&/\$4\.00 per approval \+ 10% early bonus/.test(n.detail)));
 assert.throws(()=>call(admin,'task',{...form,...input(),reward:'4',payPending:true}),/already confirmed/);
 assert.throws(()=>call(admin,'task',{...form,...input(),reward:'3'}),/promised/);
 stage('Confirmed');
 assert.throws(()=>setup({reward:'0'}),/mark it as to be confirmed/);
});
test('the early bonus can be turned off before anyone reserves, but not taken away afterwards',()=>{
 const {call,input,reserve,stage,data}=setup({reward:'4',earlyBonus:false});
 const v=call(a,'view');
 assert.equal(v.bonus,false);assert.equal(v.total,v.base);
 assert.equal(data(a)['vetella-test-tasks'][0].earlyBonus,false);
 reserve(a);stage('Pilot');
 const request={...input(),reservation:call(admin,'view').roster[0].id,rate:'5',instructions:'Read these lines before Friday.'};
 call(admin,'invite-pilot',request);
 const pilot=call(a,'view').roster[0].pilot;
 call(a,'start',{id:pilot});call(a,'deliver',{task:pilot,work:'sample'});
 const row=data(a)['vetella-task-submissions'][0];
 call(admin,'review',{id:row.id,decision:'Approved',feedback:'Accepted'});
 assert.equal(data(a)['vetella-task-submissions'][0].reward,5);
 // A tiny rate is fine without a bonus; with a bonus it must round to at least one cent.
 setup({reward:'0.04',earlyBonus:false});
 assert.throws(()=>setup({reward:'0.04'}),/bonus off/);
 const on=setup({reward:'4'});
 on.reserve(a);
 assert.throws(()=>on.call(admin,'task',{...on.form,...on.input(),earlyBonus:false}),/reserved with the 10% early bonus/);
 const off=setup({reward:'4'});
 off.call(admin,'task',{...off.form,...off.input(),earlyBonus:false});
 assert.equal(off.call(a,'view').bonus,false);
});
