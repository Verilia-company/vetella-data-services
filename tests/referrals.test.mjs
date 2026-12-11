import {policyVersion} from '../public/assets/workspace-consent.js';
const accepted={consent:policyVersion,dataPolicy:policyVersion,privacyPolicy:policyVersion};
import test from 'node:test';
import assert from 'node:assert/strict';
import {perform} from '../server/actions.mjs';
import {changes,flatten,stateFor,withState} from '../server/state.mjs';
import {recordNotifications} from '../server/notifications.mjs';

const inviter='inviter@example.test',member='member@example.test',admin='admin@example.test';
const task={id:'referred-task',title:'Voice pilot',currency:'USD',reward:4.75,status:'published',requiresApproval:true,
  submissionLimit:2,questions:['Languages?'],billing:{basis:'submission',rate:12}};
function portal(){
  const records=new Map();
  for(const row of [
    ['profile',inviter,inviter,{email:inviter,name:'Inviter',role:'contributor'}],
    ['task',task.id,'',task],
    ['task','other-task','',{...task,id:'other-task',requiresApproval:false,questions:[]}],
    ['task','private-task','',{...task,id:'private-task',assignee:inviter}]
  ])records.set(row[0]+'\n'+row[1],row);
  return (email,action,input={})=>{
    const rows=[...records.values()].filter(([kind,,owner,body])=>email===admin || owner===email ||
      kind==='task' && records.has('profile\n'+email) && (!body.assignee || body.assignee===email));
    const state=stateFor({identity:{email,admin:email===admin},rows:structuredClone(rows),editions:{}});
    const before=flatten(structuredClone(state.data));
    return withState(state,()=>{
      const result=perform(state,action,input);
      recordNotifications(state,changes(before,flatten(state.data)),before,action);
      for(const row of changes(before,flatten(state.data))){
        const key=row[0]+'\n'+row[1];
        if(row[3]===null)records.delete(key);
        else records.set(key,row);
      }
      return result;
    });
  };
}
test('task referrals survive onboarding and credit only approved referred-task work',t=>{
  const previous=process.env.WORKSPACE_SERVICE_KEY;
  process.env.WORKSPACE_SERVICE_KEY='fixture-only-workspace-key';
  t.after(()=>{if(previous===undefined)delete process.env.WORKSPACE_SERVICE_KEY;else process.env.WORKSPACE_SERVICE_KEY=previous;});
  const call=portal(),view=email=>call(email,'snapshot').data;
  assert.throws(()=>call(inviter,'referral-link',{id:'private-task'}),/open to all/);
  const {path}=call(inviter,'referral-link',{id:task.id});
  const url=new URL(path,'https://example.test');
  assert.equal(url.searchParams.get('item'),task.id);
  assert.ok(!path.includes(inviter));
  const ref=url.searchParams.get('ref');
  const profile={...accepted,name:'Member',role:'contributor',skill:'Speech and transcription',languages:'Luganda',availability:'Open to work',country:'Uganda',region:'Central'};
  assert.throws(()=>call(member,'onboard',{...profile,ref:'x'+ref}),/invalid/);
  assert.deepEqual(call(member,'onboard',{...profile,ref}),{task:task.id});
  assert.equal(view(inviter).referrals[0].status,'Signed up');
  assert.equal(view(member).referrals.length,0);
  assert.equal(view(member)['vetella-test-profiles'][0].referralOrigin,undefined);
  assert.equal(call(member,'onboard',{...profile,ref}),undefined);
  assert.equal(view(inviter).referrals.length,1);
  call(member,'start',{id:task.id,answers:[{question:'Languages?',answer:'Private answer'}]});
  assert.equal(view(inviter).referrals[0].status,'Application pending');
  const application=view(admin).taskEligibility[0];
  call(admin,'screen',{id:application.id,key:application.date,decision:'Approved',feedback:'Eligible'});
  assert.equal(view(inviter).referrals[0].status,'Eligible to start');
  call(member,'start',{id:task.id});
  assert.equal(view(inviter).referrals[0].status,'Started');

  function deliver(id){
    call(member,'deliver',{task:id,work:'Private work'});
    return view(admin)['vetella-task-submissions'].find(row=>row.task===id && row.status==='Submitted').id;
  }
  const first=deliver(task.id);
  assert.equal(view(inviter).referrals[0].status,'Under review');
  call(admin,'review',{id:first,decision:'Revision requested',feedback:'Clarify'});
  assert.equal(view(inviter).referrals[0].status,'Revision requested');
  assert.equal(view(inviter).referralRewards.length,0);
  call(member,'deliver',{task:task.id,submission:first,work:'Revised private work'});
  call(admin,'review',{id:first,decision:'Approved',feedback:'Accepted'});
  assert.equal(view(inviter).referralRewards[0].reward,.48);
  assert.equal(view(member)['vetella-task-submissions'][0].reward,4.75);
  assert.throws(()=>call(admin,'review',{id:first,decision:'Approved',feedback:'Accepted'}),/awaiting review/);
  const second=deliver(task.id);
  call(admin,'review',{id:second,decision:'Approved',feedback:'Accepted'});
  call(member,'start',{id:'other-task'});
  call(admin,'review',{id:deliver('other-task'),decision:'Approved',feedback:'Accepted'});
  assert.equal(view(inviter).referralRewards.length,2);
  assert.equal(view(inviter).referrals[0].approved,2);
  assert.equal(view(inviter).notificationUnread,2);
  assert.doesNotMatch(JSON.stringify(view(inviter).referrals),/Private answer|Private work|member@example/);
  assert.throws(()=>call(inviter,'referral-payout',{id:first}));
  call(admin,'referral-payout',{id:first});
  assert.ok(view(inviter).referralRewards.find(row=>row.id===first).paidAt);
  assert.equal(view(admin)['vetella-task-submissions'].find(row=>row.id===first).paidAt,undefined);
  assert.throws(()=>call(admin,'referral-payout',{id:first}),/already paid/);
});
