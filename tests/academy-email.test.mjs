import test from 'node:test';
import assert from 'node:assert/strict';
import {recordNotifications} from '../server/notifications.mjs';
import {sendCommittedNotificationEmails} from '../server/notification-email.mjs';

const email='learner@example.test';
const order={id:'abc12345-42',email,course:'foundations',title:'AI <Basics>',amount:500,status:'pending',iotecAttempt:'attempt'};
const paid={...order,status:'paid',paymentReference:'REF-42'};
async function simulate(kind,row,old,action='payment-check'){
  const state={data:{notifications:[]},user:action==='refund'?{email:'staff@example.test',role:'admin'}:{email,role:'contributor'}};
  const diff=[[kind,row.id,row.email,row]];
  const before=new Map([[kind+'\n'+row.id,[kind,row.id,row.email,old]]]);
  recordNotifications(state,diff,before,action);
  for(const item of state.data.notifications)diff.push(['notification',item.id,item.email,item]);
  const messages=[];
  const results=await sendCommittedNotificationEmails(diff,{
    apiKey:'fake',pause:async()=>{},saleRecipients:async()=>['one@example.test','two@example.test','one@example.test'],
    send:async(url,{body,headers})=>{
      messages.push({...JSON.parse(body),key:headers['Idempotency-Key']});
      return Response.json({id:'accepted'});
    }
  });
  assert.ok(results.every(r=>r.emailId));
  return {messages,notices:state.data.notifications};
}
test('automatic payment delivers a private receipt and separate sale alerts once',async()=>{
  const {messages,notices}=await simulate('order',paid,order);
  assert.deepEqual(notices.map(n=>n.email),[email,'']);
  assert.deepEqual(messages.map(m=>m.to),[[email],['one@example.test'],['two@example.test']]);
  assert.equal(new Set(messages.map(m=>m.key)).size,3);
  const [receipt,...admins]=messages;
  for(const value of ['UGX 500','REF-42','EAT','Start learning','/academy/foundations','AI &lt;Basics&gt;','workspace-192.png','Thank you for learning with Vetella','Explore more Academy courses'])assert.ok(receipt.html.includes(value));
  assert.ok(admins.every(m=>!m.html.includes('REF-42')&&m.text.includes('/workspace/orders')));
  assert.equal((await simulate('order',paid,paid)).messages.length,0);
  assert.equal((await simulate('order',{...paid,amount:0,points:5},undefined)).messages.length,1);
});
test('definitive failure, refund, reward and certificate email the intended recipients',async()=>{
  const failed={...order,iotecAttempt:undefined};
  for(const action of ['payment-start','payment-check']){
    const {messages}=await simulate('order',failed,order,action);
    assert.match(messages[0].text,/unsuccessful/);
    assert.deepEqual(messages[0].to,[email]);
  }
  assert.equal((await simulate('order',order,order)).messages.length,0);
  const refund=await simulate('order',{...paid,status:'refunded'},paid,'refund');
  assert.match(refund.messages[0].text,/Refund recorded/);assert.deepEqual(refund.messages[0].to,[email]);
  const certificate={id:'VA-test',title:'Basics',email};
  const issued=await simulate('certificate',certificate,undefined,'progress');
  assert.match(issued.messages[0].text,/workspace\/certificates/);
  assert.equal((await simulate('certificate',certificate,certificate)).messages.length,0);
  const reward={id:'inv',referrer:'ref@example.test',points:5,status:'Earned',title:'Basics'};
  const earned=await simulate('learningReward',reward);
  assert.deepEqual(earned.messages[0].to,[reward.referrer]);
  assert.match(earned.messages[0].text,/5 points/);
  assert.equal((await simulate('learningReward',reward,reward)).messages.length,0);
});
