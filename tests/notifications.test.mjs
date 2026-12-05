import assert from 'node:assert/strict';
import test from 'node:test';
import {stateFor,withState,flatten,changes,snapshot} from '../server/state.mjs';
import {notificationInbox,recordNotifications,markNotifications} from '../server/notifications.mjs';
import {perform} from '../server/actions.mjs';

const member='contributor@example.test';
const admin='admin@example.test';
const task={id:'task-1',title:'Annotate frames',skill:'Image annotation',status:'published',assignee:member,currency:'USD',reward:4.75,submissionMode:'single'};
const rows=[
  ['profile',member,member,{email:member,role:'contributor',skill:task.skill}],
  ['task',task.id,'',task],
  ['started',member+'/'+task.id,member,task.id]
];
const load=(email,records=rows,administrator=false)=>stateFor({identity:{email,admin:administrator},rows:structuredClone(records),editions:{}});
const inbox=state=>withState(state,()=>notificationInbox(state));
function run(state,action,input){
  const before=flatten(structuredClone(state.data));
  return withState(state,()=>{
    const result=perform(state,action,input);
    recordNotifications(state,changes(before,flatten(state.data)),before,action);
    return result;
  });
}

test('submission review and USD payout alert the right workspace accounts',()=>{
  const contributor=load(member);
  run(contributor,'deliver',{task:task.id,work:'Completed frames'});
  const [submission]=contributor.data['vetella-task-submissions'];
  assert.equal(inbox(contributor).unread,0);
  const staff=load(admin,[...flatten(contributor.data).values()],true);
  const [review]=inbox(staff).items;
  assert.equal(review.title,'Submission ready for review');
  assert.equal(review.actionable,true);
  withState(staff,()=>markNotifications(staff,review.id));
  assert.equal(inbox(staff).unread,0);
  const otherAdmin=load('other@example.test',[...flatten(staff.data).values()],true);
  assert.equal(inbox(otherAdmin).unread,1);

  run(staff,'review',{id:submission.id,decision:'Approved',feedback:'Private reviewer feedback'});
  run(staff,'payout',{id:submission.id});
  assert.equal(inbox(staff).items.find(item=>item.id===review.id).actionable,false);
  const records=[...flatten(staff.data).values()];
  const updated=load(member,records);
  const personal=inbox(updated).items;
  assert.equal(personal.length,2);
  const approval=personal.find(item=>item.title==='Submission approved');
  const payout=personal.find(item=>item.title==='Payout recorded');
  assert.match(approval.detail,/\$4\.75 added/);
  assert.match(payout.link,/^\/workspace\/earnings\?item=/);
  assert.doesNotMatch(JSON.stringify(personal),/Private reviewer feedback/);
  withState(updated,()=>markNotifications(updated,'all'));
  assert.equal(inbox(updated).unread,0);
  assert.equal(snapshot(updated).data.notificationReads,undefined);
  assert.equal(snapshot(updated).data.notifications,undefined);

  const client=load('client@example.test',[...records,['profile','client@example.test','client@example.test',{email:'client@example.test',role:'client'}]]);
  assert.equal(inbox(client).unread,0);
  assert.throws(()=>withState(client,()=>markNotifications(client,approval.id)),/unavailable/);
});

test('deadlines and eligible new work respect Kampala dates and task access',()=>{
  const now=new Date('2026-12-06T21:30:00Z');
  const next={...task,id:'task-2',assignee:'',updated:'2026-12-06T10:00:00Z'};
  const other={...next,id:'task-3',assignee:'other@example.test'};
  const state=load(member,[
    rows[0],
    ['task',task.id,'',{...task,due:'2026-12-08'}],
    rows[2],
    ['task',next.id,'',next],
    ['task',other.id,'',other]
  ]);
  const result=withState(state,()=>notificationInbox(state,now));
  assert.deepEqual(result.items.map(item=>item.title),['Opportunity in your specialty','Task deadline approaching']);
  assert.equal(result.items[1].actionable,true);
});
