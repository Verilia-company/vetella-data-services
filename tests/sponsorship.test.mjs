import test from 'node:test';
import assert from 'node:assert/strict';
import {stateFor,withState,flatten} from '../server/state.mjs';
import {perform} from '../server/actions.mjs';
import {recordNotifications} from '../server/notifications.mjs';
import {sponsorArm} from '../server/sponsorship.mjs';
import {sponsorFloor,choiceAmounts,halfAmount} from '../public/assets/sponsorship.js';

const id='foundations';
const profile=who=>['profile',who,who,{email:who,role:'contributor'}];
function open(who,rows=[],admin=false){
  const identity=who?{email:who,name:'Test',admin}:null;
  const own=rows.filter(([kind,key])=>!(kind==='profile'&&key===who));
  return stateFor({identity,editions:{},rows:[...own,...(who&&!admin?[profile(who)]:[])]},true);
}
const reopen=(s,who=s.user.email,admin=false)=>open(who,[...flatten(s.data).values()],admin);
const call=(s,a,i={})=>withState(s,()=>perform(s,a,i));
const offer=s=>s.data.courseOffers[id];
// Find learners by their assigned price and sponsorship option for this course.
function learner(match){
  for(let n=0;n<2000;n++){
    const who='sponsor'+n+'@example.test',s=open(who);
    if(match(offer(s).price,sponsorArm(who,id)))return s;
  }
  throw Error('No matching learner');
}
const above=arm=>learner((price,a)=>price>10000&&a===arm);
const hoursAgo=h=>new Date(Date.now()-h*3600e3).toISOString();

test('only assigned prices above UGX 10,000 can request sponsorship, and the options split evenly',()=>{
  const cheap=learner(price=>price===5000);
  assert.throws(()=>call(cheap,'sponsorship-request',{id}),/unavailable/);
  const arms=new Map();
  for(let n=0;n<300;n++){const a=sponsorArm('split'+n+'@example.test',id);arms.set(a,(arms.get(a)??0)+1);}
  assert.equal(arms.size,3);
  for(const count of arms.values())assert.ok(count>70,'each option gets a fair share');
  assert.equal(sponsorArm('A@Example.test ',id),sponsorArm('a@example.test',id));
});

test('choose option: fixed amounts below the assigned price, sponsored checkout, no discount codes',()=>{
  let s=above('choose');
  const email=s.user.email,list=offer(s).price;
  const record=call(s,'sponsorship-request',{id});
  assert.equal(record.arm,'choose');
  assert.deepEqual(record.options,choiceAmounts(list));
  assert.ok(record.options.every(n=>n>=sponsorFloor&&n<list));
  assert.equal(Date.parse(record.expires)-Date.parse(record.created),24*3600e3);
  assert.equal(call(s,'sponsorship-request',{id}).id,record.id,'a second request returns the same offer');
  assert.throws(()=>call(s,'sponsorship-accept',{id,amount:6000}),/offered amounts/);
  call(s,'sponsorship-accept',{id,amount:7500});
  s=reopen(s);
  assert.equal(offer(s).price,7500);
  assert.equal(offer(s).listPrice,list);
  assert.throws(()=>call(s,'quote',{id,code:'ANY'}),/combined with a sponsorship/);
  assert.equal(call(s,'quote',{id}).amount,7500);
  assert.throws(()=>call(s,'order',{id,amount:list}),/price changed/);
  const order=call(s,'order',{id,amount:7500});
  assert.equal(order.amount,7500);
  assert.equal(order.price,list,'orders keep the assigned price for the price results');
  assert.equal(order.sponsoredPrice,7500);
  assert.equal(order.sponsorship,record.id);
  assert.equal(s.data.priceViews.find(v=>v.email===email).price,list);
  assert.throws(()=>call(s,'sponsorship-request',{id}),/already have an order/);
});

test('name option: any whole amount from the floor up to below the assigned price',()=>{
  let s=above('name');
  const list=offer(s).price;
  call(s,'sponsorship-request',{id});
  for(const amount of [6000.5,'6000',0,-5000])
    assert.throws(()=>call(s,'sponsorship-accept',{id,amount}),/whole amount/);
  for(const amount of [list,list+1])
    assert.throws(()=>call(s,'sponsorship-accept',{id,amount}),/below your price/);
  for(const amount of [1,sponsorFloor-1])
    assert.throws(()=>call(s,'sponsorship-accept',{id,amount}),err=>/too low/.test(err.message)&&!/5,000|5000/.test(err.message),
      'a low amount is refused without revealing the floor');
  call(s,'sponsorship-accept',{id,amount:sponsorFloor});
  call(s,'sponsorship-accept',{id,amount:6200});
  s=reopen(s);
  assert.equal(offer(s).price,6200,'the learner can change the amount before ordering');
});

test('half option: redeems exactly 50% of the assigned price',()=>{
  let s=above('half');
  const list=offer(s).price;
  const record=call(s,'sponsorship-request',{id});
  assert.equal(record.offer,halfAmount(list));
  assert.equal(record.offer,list/2);
  assert.throws(()=>call(s,'sponsorship-accept',{id,amount:list/2-500}),/offered amounts/);
  call(s,'sponsorship-accept',{id,amount:list/2});
  s=reopen(s);
  assert.equal(offer(s).price,list/2);
});

test('offers expire after 24 hours, then a learner waits 30 days to ask again',()=>{
  let s=above('half');
  const list=offer(s).price;
  const record=call(s,'sponsorship-request',{id});
  call(s,'sponsorship-accept',{id,amount:record.offer});
  Object.assign(record,{created:hoursAgo(25),expires:hoursAgo(1)});
  s=reopen(s);
  assert.equal(offer(s).price,list,'the assigned price returns after expiry');
  assert.equal(offer(s).sponsorship,undefined);
  assert.throws(()=>call(s,'order',{id,amount:record.offer}),/price changed/);
  assert.throws(()=>call(s,'sponsorship-accept',{id,amount:record.offer}),/expired/);
  assert.throws(()=>call(s,'sponsorship-request',{id}),/again on/);
  const stored=s.data.sponsorships[0];
  Object.assign(stored,{created:hoursAgo(31*24),expires:hoursAgo(30*24)});
  assert.notEqual(call(s,'sponsorship-request',{id}).id,stored.id);
});

test('an order placed before expiry keeps the sponsored amount',()=>{
  let s=above('choose');
  const record=call(s,'sponsorship-request',{id});
  call(s,'sponsorship-accept',{id,amount:5000});
  s=reopen(s);
  const order=call(s,'order',{id,amount:5000});
  s.data.sponsorships[0].expires=hoursAgo(1);
  s=reopen(s);
  const kept=s.data['vetella-course-orders'].find(o=>o.id===order.id);
  assert.equal(kept.amount,5000);
  assert.equal(kept.status,'pending');
  assert.equal(kept.sponsorship,record.id);
  // Cancelling an unpaid sponsored order frees an offer that is still valid.
  s.data.sponsorships[0].expires=new Date(Date.now()+3600e3).toISOString();
  call(s,'cancel-order',{id:order.id});
  s=reopen(s);
  assert.equal(offer(s).price,5000);
});

test('learners only see their own offers, and the admin report counts each option',()=>{
  let s=above('half');
  const record=call(s,'sponsorship-request',{id});
  call(s,'sponsorship-accept',{id,amount:record.offer});
  s=reopen(s);
  const order=call(s,'order',{id,amount:record.offer});
  order.status='paid';
  s.data.courseCertificates.push({id:'cert-1',email:s.user.email,course:id});
  const other=open('other@example.test',[...flatten(s.data).values()]);
  assert.deepEqual(call(other,'snapshot').data.sponsorships,[]);
  assert.equal(call(s,'snapshot').data.sponsorships.length,1);
  assert.throws(()=>call(s,'price-report'),/admin/);
  const admin=open('admin@example.test',[...flatten(s.data).values()],true);
  const report=call(admin,'price-report').sponsorship;
  const half=report.all.arms.find(a=>a.arm==='half');
  assert.deepEqual({requests:half.requests,accepted:half.accepted,buyers:half.buyers,revenue:half.revenue,completions:half.completions,chosen:half.chosen},
    {requests:1,accepted:1,buyers:1,revenue:record.offer,completions:1,chosen:record.offer});
  assert.equal(report.all.requests[record.listPrice],1);
  assert.equal(report.courses[id].arms.find(a=>a.arm==='half').requests,1);
});

test('a new offer notifies the learner with its expiry time',()=>{
  const s=above('choose');
  const record=call(s,'sponsorship-request',{id});
  withState(s,()=>recordNotifications(s,[['sponsorship',record.id,record.email,record]],new Map(),'sponsorship-request'));
  const notice=s.data.notifications.find(n=>n.recordKind==='sponsorship');
  assert.equal(notice.email,record.email);
  assert.equal(notice.title,'Sponsorship offer · 24 hours');
  assert.match(notice.detail,/Expires .*Kampala time/);
});
