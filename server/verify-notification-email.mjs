import {recordNotifications} from './notifications.mjs';
import {changes,flatten,stateFor,withState} from './state.mjs';
import {sendCommittedNotificationEmails} from './notification-email.mjs';

const to='delivered@resend.dev';
const task={id:'email-test',title:'Vetella test task',status:'published',assignee:to};
const sample={email:to,title:'Vetella notification delivery test',currency:'USD',reward:1};
const state=stateFor({identity:{email:'test-admin@example.test',admin:true},rows:[],editions:{}});
const before=flatten(state.data);
const edits=[
  ['task',task.id,'',task],
  ['submission','email-test-review',to,{...sample,status:'Revision requested'}],
  ['submission','email-test-payment',to,{...sample,status:'Approved',paidAt:new Date().toISOString()}],
  ['referralReward','email-test-referral',to,{...sample,referrer:to,paidAt:new Date().toISOString()}]
];
withState(state,()=>recordNotifications(state,edits,before,'verification'));
const diff=changes(before,flatten(state.data));
const delivery=[];
for(const row of diff){
  const results=await sendCommittedNotificationEmails([row]);
  delivery.push(...results);
  if(results.length)await new Promise(resolve=>setTimeout(resolve,550));
}
if(delivery.length!==4 || delivery.some(row=>row.error))
  throw Error('Notification email verification failed: '+delivery.map(row=>row.error??'accepted').join(', '));
for(const row of delivery)console.info('Notification email accepted by Resend:',row.emailId);
