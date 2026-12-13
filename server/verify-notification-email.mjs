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

// Exercise Academy templates against the simulator only, including the admin path.
const learner=stateFor({identity:{email:to},rows:[],editions:{}});
const sampleOrder={email:to,title:'Sample Academy course',course:'foundations',amount:500,status:'pending',iotecAttempt:'simulation'};
const transactions=[
  ['order','sample-paid',to,{...sampleOrder,id:'sample-paid',status:'paid',paymentReference:'TEST-RECEIPT'}],
  ['order','sample-failed',to,{...sampleOrder,id:'sample-failed',iotecAttempt:undefined}],
  ['order','sample-refund',to,{...sampleOrder,id:'sample-refund',status:'refunded'}],
  ['learningReward','sample-points',to,{id:'sample-points',title:sampleOrder.title,points:5,status:'Earned',referrer:to}],
  ['certificate','sample-certificate',to,{id:'sample-certificate',title:sampleOrder.title,email:to}]
];
const previous=new Map([['order\nsample-failed',['order','sample-failed',to,sampleOrder]]]);
for(const entry of transactions){
  const [kind,id]=entry;
  const actor=kind==='learningReward'||id==='sample-refund'?'reviewer@example.test':to;
  learner.user={email:actor};
  recordNotifications(learner,[entry],previous,'payment-check');
}
const notices=learner.data.notifications.map(n=>['notification',n.id,n.email,n]);
if(notices.length!==6||notices.some(([, ,email])=>email && email!==to))throw Error('Unexpected simulator recipient');
await new Promise(resolve=>setTimeout(resolve,600));
const academy=await sendCommittedNotificationEmails([...transactions,...notices],{saleRecipients:async()=>[to]});
if(academy.length!==6||academy.some(r=>!r.emailId))throw Error('Academy email simulation failed');
console.info('Six Academy simulations accepted by Resend');
