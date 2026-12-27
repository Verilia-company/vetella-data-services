import test from 'node:test';
import assert from 'node:assert/strict';
import {direct} from '../server/direct.mjs';
import {notificationInbox} from '../server/notifications.mjs';
import {sendCommittedNotificationEmails} from '../server/notification-email.mjs';
import {hydrate} from '../public/assets/contributor-state.js';
import {memberCard,memberButton} from '../public/assets/member-panel.js';

const member='member@example.test',staff='staff@example.test';
const data={'vetella-test-profiles':[{email:member,name:'A <B>',role:'contributor',paymentAccountNumber:'sensitive'}],'vetella-paused-users':[]};
const admin={user:{email:staff,role:'admin',name:'Staff'},data};
const user={user:{email:member,role:'contributor'},data};
const payload={member,text:'Please review your feedback.',requestId:crypto.randomUUID()};
const {result:{thread},writes}=direct(admin,[],payload,true);
test('only the initiating admin and identified member can exchange messages',()=>{
 assert.throws(()=>direct(user,[],payload,true));
 for(const actor of [{...admin.user,email:'other'}, {...user.user,email:'other'}, {...user.user,paused:true},null]){
   assert.throws(()=>direct({data,user:actor},writes,{thread}),{status:403});
 }
 assert.equal(direct(user,writes,{}).result.threads.length,1);
 assert.equal(direct(user,writes,{thread}).result.messages[0].mine,false);
 assert.equal(direct(admin,writes,payload,true).writes.length,0);
 assert.throws(()=>direct(admin,writes,{...payload,text:' '},true));
 const reply=direct(user,writes,{thread,text:'Thanks',requestId:crypto.randomUUID(),member:'someone-else',staff:'other'},true);
 assert.equal(reply.writes[1][2],staff);
 assert.equal(reply.writes[0][2],member);
 assert.equal(direct(admin,[...writes,...reply.writes],{member}).result.messages.length,2);
});
test('one email with a reply link and a notification without message text',async()=>{
 const notice=writes[1][3];
 assert.equal(notice.email,member);
 assert.ok(!JSON.stringify(notice).includes(payload.text));
 let sent=[];
 await sendCommittedNotificationEmails(writes,{apiKey:'test',send:async(_,options)=>{
   sent.push(JSON.parse(options.body)); return Response.json({id:'test'});
 }});
 assert.equal(sent.length,1);
 assert.deepEqual(sent[0].to,[member]);
 assert.ok(sent[0].text.includes(payload.text));
 assert.ok(sent[0].text.includes('/workspace/notifications?item='+thread));
});
test('historical admin review and payment alerts resolve by record id',()=>{
 for(const [recordKind,key] of [['submission','vetella-task-submissions'],['payment-call','vetella-course-orders'],['track-sample','trackSamples']]){
   const state={user:admin.user,data:{...data,[key]:[{email:member,id:'row'}],notificationReads:[],notifications:[{id:'event',email:'',recordKind,recordId:'row'}]}};
   assert.equal(notificationInbox(state).items[0].member,member);
 }
});
test('member card is restricted, escapes names and omits bank details',()=>{
 hydrate(admin);
 assert.match(memberButton(member),/View profile/);
 const html=memberCard(member);
 assert.ok(html.includes('A &lt;B&gt;')&&!html.includes('sensitive'));
 hydrate(user);
 assert.equal(memberCard(member),'');
 assert.equal(memberButton(member),'');
});
