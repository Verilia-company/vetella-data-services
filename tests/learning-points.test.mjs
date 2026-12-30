import {readFileSync} from 'node:fs';
const foundations={live:JSON.parse(readFileSync(new URL('../server/courses.example.json',import.meta.url))).foundations};
import test from 'node:test';
import assert from 'node:assert/strict';
import {stateFor,withState,flatten,changes} from '../server/state.mjs';
import {perform} from '../server/actions.mjs';
import {wallet} from '../public/assets/learning-points.js';
import {courseAssessments} from '../public/assets/course-assessments.mjs';
process.env.WORKSPACE_SERVICE_KEY='learning-test-only';
const promoter='promoter@example.test',admin='admin@example.test',id='annotation';
function portal(){
 const db=new Map();
 function call(email,action,input={}){
   const rows=[...db.values()].filter(row=>email===admin || row[2]===email || ['settings','coupon'].includes(row[0]));
   if(email!==admin)rows.push(["profile",email,email,{email,role:"contributor"}]);
   const state=stateFor({identity:{email,name:'Member',admin:email===admin},rows:structuredClone(rows),editions:{foundations}});
   const before=flatten(structuredClone(state.data));
   const result=withState(state,()=>perform(state,action,input));
   for(const row of changes(before,flatten(state.data))){
     const key=row[0]+'\n'+row[1];
     if(row[3]===null)db.delete(key);else db.set(key,row);
   }
   return result;
 }
 function balance(email=promoter){
   const data=call(email,'snapshot').data;
   return wallet(email,data.learningRewards,data['vetella-course-orders']);
 }
 const link=(id,actor=promoter)=>new URL(call(actor,'course-invite',{id}).path,'https://vetelladata.com').searchParams.get('invite');
 return {call,balance,link};
}
test('five confirmed referrals unlock a course once, with no cash referral commission',()=>{
 const {call,balance,link}=portal(),invite=link(id);
 assert.throws(()=>call(promoter,'order',{id,invite,amount:50000}),/Invalid referral/);
 assert.throws(()=>call('buyer','join-free',{id:'foundations',invite}),/Invalid referral/);
 for(let n=0;n<5;n++){
   const order=call('buyer'+n,'order',{id,invite,amount:50000});
   assert.equal(balance().available,100*n);
   call(admin,'confirm-payment',{id:order.id,reference:'test'+n});
   assert.throws(()=>call(admin,'confirm-payment',{id:order.id,reference:'test'}),/status changed/);
   assert.equal(balance().available,100*(n+1));
 }
 const data=call(promoter,'snapshot').data;
 assert.equal(data.courseInvites,undefined);
 assert.equal(data.referralRewards.length,0);
 assert.ok(!JSON.stringify(data.learningRewards).includes("buyer"));
 const receipt=call(promoter,'order',{id,points:500,amount:0,invite:link(id,'someone')});
 assert.equal(receipt.status,'paid');
 assert.equal(balance().available,0);
 assert.equal(balance('someone').available,0);
 assert.ok(call(promoter,'document',{id}).lessons.length);
 assert.equal(call(promoter,'order',{id,points:500,amount:0}).id,receipt.id);
 call(admin,'refund',{id:receipt.id});
 assert.equal(balance().available,500);
});
test('mixed payments reserve points, allow cancellation, and reverse rewards on refund',()=>{
 const {call,link,balance}=portal();
 const buyer='learner',invite=link(id);
 const order=call(buyer,'order',{id,invite,amount:50000});
 call(admin,'confirm-payment',{id:order.id,reference:'test'});
 assert.throws(()=>call(promoter,'order',{id,amount:0,points:500}),/available points/);
 assert.throws(()=>call(promoter,'order',{id,amount:0,points:-1}),/available points/);
 const next={id,points:100,invite:link(id,buyer),amount:40000};
 const pending=call(promoter,'order',next);
 assert.equal(balance().reserved,100);
 call(promoter,'cancel-order',{id:pending.id});
 assert.equal(balance().available,100);
 const mixed=call(promoter,'order',next);
 call(admin,'confirm-payment',{id:mixed.id,reference:'mixed'});
 assert.equal(balance(buyer).available,80);
 call(admin,'refund',{id:mixed.id});
 assert.equal(balance(buyer).available,0);
 assert.equal(balance().available,100);
});
test('a free invitation awards 25 only once after assessed completion',()=>{
 const {call,link,balance}=portal(), id='foundations',invite=link(id),email='learner';
 call(email,'join-free',{id,invite});
 assert.equal(balance().available,0);
 assert.throws(()=>call(email,'join-free',{id,invite}),/already/);
 const doc=call(admin,'editor-document',{id});
 call(email,'progress',{id,base:{},edit:{lessonKeys:doc.lessons.map(l=>l.key),lessons:doc.lessons.map((_,i)=>i),work:'A sufficiently detailed explanation of data review and quality checks.',reviewed:true}});
 assert.equal(balance().available,0);
 for(const group of courseAssessments(doc).filter(g=>!g.optional))
   call(email,'quiz',{id,group:group.id,answers:group.questions.map(q=>q.answer)});
 call(email,'course-certificate',{id});
 assert.equal(balance().available,25);
});
test('discounts reduce the award, pending orders cannot double-spend, and refunds offset future rewards',()=>{
 const {call,link,balance}=portal();
 call(admin,'promo',{code:'SAVE10',percent:'10',course:id});
 const purchase=call('buyer','order',{id,code:'SAVE10',invite:link(id),amount:45000});
 call(admin,'confirm-payment',{id:purchase.id,reference:'test'});
 assert.equal(balance().available,90);
 const mixed=call(promoter,'order',{id,points:90,amount:41000});
 assert.throws(()=>call(promoter,'quote',{id,points:1}),/available points/);
 call(admin,'confirm-payment',{id:mixed.id,reference:'test2'});
 call(admin,'refund',{id:purchase.id});
 assert.equal(balance().available,0);
 assert.equal(balance().reversed,90);
});

import {payment} from '../server/iotec.mjs';
test('ioTec verifies the persisted order and settles once, never from browser claims',async t=>{
 const {call}=portal(),email='learner';
 const row=call(email,'order',{id,amount:50000});
 const state=stateFor({identity:{email},rows:[['profile',email,email,{email,role:'contributor'}],['order',row.id,email,row]],editions:{foundations}});
 const run=(action,extra={})=>withState(state,()=>payment(state,action,{id:row.id,amount:1,status:'paid',phone:'0771234567',...extra}));
 const saved=process.env;
 process.env={...saved,IOTEC_CLIENT_ID:'test',IOTEC_CLIENT_SECRET:'test',IOTEC_WALLET_ID:'wallet'};
 t.after(()=>{process.env=saved});
 let count=0,txn;
 t.mock.method(globalThis,'fetch',async (url,init)=>{
   if(url.endsWith('/token'))return Response.json({access_token:'mock'});
   if(url.endsWith('/collect')){
     count++;
     const body=JSON.parse(init.body);
     assert.equal(body.amount,50000);
     assert.equal(body.payer,'256771234567');
     txn={...body,status:'Pending',id:'receipt'};
   }
   return Response.json(txn);
 });
 await assert.rejects(run('payment-start',{id:'foreign'}));
 await assert.rejects(run('payment-start',{phone:'invalid'}));
 const start=await run('payment-start');
 assert.equal(count,0);
 await start.send();
 assert.equal(count,1);
 assert.equal((await run('payment-start')).send,undefined);
 assert.equal((await run('payment-check')).status,'pending');
 txn.status='Success';
 for(const [field,value] of Object.entries({amount:1,currency:'USD',externalId:'bad',walletId:'foreign'})){
   const original=txn[field];txn[field]=value;
   await assert.rejects(run('payment-check'),/verified/);
   txn[field]=original;
 }
 assert.equal(row.status,'pending');
 txn.status='Failed';
 assert.equal((await run('payment-check')).status,'failed');
 assert.equal(row.iotecAttempt,undefined);
 row.iotecAttempt=txn.externalId;
 txn.status='Success';
 assert.equal((await run('payment-check')).status,'paid');
 assert.equal(row.paymentReference,'receipt');
 assert.equal((await run('payment-check')).status,'paid');
 assert.equal(count,1);
});

test('ioTec dispatch follows commit, rejects safely and never resends on an uncertain delivery',async t=>{
 const {default:handler}=await import('../api/workspace.mjs');
 const saved=process.env;
 process.env={...saved,IOTEC_CLIENT_ID:'test',IOTEC_CLIENT_SECRET:'test',IOTEC_WALLET_ID:'test',VERCEL_ENV:'development'};
 t.after(()=>{process.env=saved});
 const email='learner',order=portal().call(email,'order',{id,amount:50000});
 let current=order,posts=0,conflict=true;
 t.mock.method(globalThis,'fetch',async (url,init)=>{
   if(url.endsWith('/token'))return Response.json({access_token:'mock'});
   if(url.endsWith('/workspace_load'))return Response.json({revision:1,identity:{email},rows:[
     ['profile',email,email,{email,role:'contributor'}],['order',order.id,email,current]],editions:{foundations}});
   if(url.endsWith('/workspace_commit')){
     if(conflict){conflict=false;return Response.json({code:'40001'},{status:409});}
     current=JSON.parse(init.body).changes.find(([kind])=>kind==='order')[3];
     return Response.json(2);
   }
   if(url.endsWith('/collect')){
     if(!current.iotecAttempt)throw Error('No reservation');
     posts++;
     if(posts===1)return Response.json({},{status:400});
     throw Error('timeout');
   }
   throw Error('Unexpected call');
 });
 const start=()=>handler({method:'POST',headers:{authorization:'Bearer abcdefghijklmnopqrstuvwxyz'},
   body:{action:'payment-start',input:{id:order.id,phone:'0771234567'}}},
   {setHeader(){},status(){return this},json(data){return data}});
 assert.equal((await start()).status,'failed');
 assert.equal(current.iotecAttempt,undefined);
 current.paymentTimes=[];
 assert.equal((await start()).status,'unknown');
 assert.ok(current.iotecAttempt);
 assert.equal((await start()).status,'pending');
 assert.equal(posts,2);
});

test('Mobile Money minimum applies after discounts and points, with a fresh quote for legacy orders',()=>{
 const {call}=portal();
 const settings={id,price:500,position:1,published:'yes'};
 assert.throws(()=>call(admin,'course',{...settings,price:100}),/500/);
 call(admin,'course',settings);
 assert.equal(call('buyer','order',{id,amount:500}).amount,500);
 const email='test@example.test';
 const legacy={id:'old',email,course:id,currency:'UGX',price:100,amount:100,status:'pending',points:0};
 const state=stateFor({identity:{email},rows:[['profile',email,email,{email,role:'contributor'}],
   ['settings',id,'',settings],['order','old',email,legacy],['learningReward','earned',email,{id:'earned',referrer:email,points:5,status:'Earned'}]],editions:{foundations}});
 const order=input=>withState(state,()=>perform(state,'order',{id,...input}));
 assert.equal(order({amount:500}).id,'old');
 assert.throws(()=>order({amount:400,points:1,replace:'old'}),/500/);
 assert.equal(legacy.status,'pending');
 const fresh=order({amount:500,replace:'old'});
 assert.equal(legacy.status,'cancelled');
 assert.equal(fresh.amount,500);
 assert.equal(order({amount:500,replace:'old'}).id,fresh.id);
});

test('a payment prompt ioTec never received frees the order after 15 minutes',async t=>{
 const {call}=portal(),email='learner';
 const row=call(email,'order',{id,amount:50000});
 const state=stateFor({identity:{email},rows:[['profile',email,email,{email,role:'contributor'}],['order',row.id,email,row]],editions:{foundations}});
 const run=(action,extra={})=>withState(state,()=>payment(state,action,{id:row.id,phone:'0771234567',...extra}));
 const saved=process.env;
 process.env={...saved,IOTEC_CLIENT_ID:'test',IOTEC_CLIENT_SECRET:'test',IOTEC_WALLET_ID:'wallet'};
 t.after(()=>{process.env=saved});
 t.mock.method(globalThis,'fetch',async url=>{
   if(url.endsWith('/token'))return Response.json({access_token:'mock'});
   if(url.endsWith('/collect'))throw Error('timeout');
   return new Response('{}',{status:404});
 });
 const start=await run('payment-start');
 await assert.rejects(start.send());
 assert.equal((await run('payment-check')).status,'pending');
 assert.ok(row.iotecAttempt);
 row.paymentTimes=[Date.now()-16*60e3];
 assert.equal((await run('payment-check')).status,'failed');
 assert.equal(row.iotecAttempt,undefined);
 assert.match(row.lastFailure.reason,/did not reach/);
});
