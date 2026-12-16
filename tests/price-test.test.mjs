import test from 'node:test';
import assert from 'node:assert/strict';
import {stateFor,withState,flatten} from '../server/state.mjs';
import {perform} from '../server/actions.mjs';
import {courses} from '../public/assets/commerce.js';
import {prices} from '../server/price-test.mjs';
const id='foundations',email='first@example.test';
function open(who=email,rows=[],admin=false){
 const identity=who?{email:who,name:'Test',admin}:null;
 return stateFor({identity,editions:{},rows:[...rows,...(who&&!admin?[['profile',who,who,{email:who,role:'contributor'}]]:[])]},true);
}
const call=(s,a,i={})=>withState(s,()=>perform(s,a,i));
test('each course has stable account-specific prices and guest previews cannot read the paid lessons',()=>{
 const groups=new Map();
 for(let n=0;n<200;n++){
   const who='test'+n+'@example.test',s=open(who);
   const offers=s.data.courseOffers;
   assert.deepEqual(open(who).data.courseOffers,offers);
   for(const c of withState(s,()=>courses())){
     assert.ok(prices.includes(c.price));
     if(!groups.has(c.id))groups.set(c.id,new Set());
     groups.get(c.id).add(c.price);
   }
 }
 assert.ok(groups.size>=15);
 for(const set of groups.values())assert.equal(set.size,prices.length);
 const guest=open(null);
 assert.ok(guest.data.courseOffers[id].unassigned);
 assert.throws(()=>call(guest,'document',{id}),/Enrolment/);
 assert.throws(()=>call(open(),'document',{id}),/Enrolment/);
});
test('only authenticated checkout views count once, checkout validates amount, and admin stats separate refunds',()=>{
 const s=open(),price=s.data.courseOffers[id].price;
 assert.throws(()=>call(s,'price-report'),/admin/);
 assert.throws(()=>call(open(null),'price-view',{id,price}));
 assert.throws(()=>call(s,'price-view',{id,price:100}));
 assert.throws(()=>call(s,'order',{id,amount:1}),/price changed/);
 call(s,'price-view',{id,price});call(s,'price-view',{id,price});
 const order=call(s,'order',{id,amount:price});
 assert.equal(order.price,price);
 assert.equal(s.data.priceViews.length,1);
 assert.equal(call(s,'snapshot').data.priceViews,undefined);
 const report=()=>call(open('admin@example.test',[...flatten(s.data).values()],true),'price-report').courses.find(c=>c.id===id).rows.find(r=>r.price===price);
 assert.equal(report().views,1);assert.equal(report().pending,1);
 order.status='paid';order.amount=price-500;
 assert.equal(report().buyers,1);assert.equal(report().revenue,price-500);
 order.status='refunded';assert.equal(report().buyers,0);assert.equal(report().refunds,1);assert.equal(report().revenue,0);
});
test('prices count as seen the first time they are on screen, once per learner and course',()=>{
 const who='seen@example.test',s=open(who),price=s.data.courseOffers[id].price;
 const others=Object.keys(s.data.courseOffers).filter(c=>c!==id&&s.data.courseOffers[c].experiment).slice(0,2);
 assert.throws(()=>call(open(null),'price-seen',{ids:[id],placement:'catalogue'}),/contributor/);
 assert.throws(()=>call(open('admin@example.test',[],true),'price-seen',{ids:[id],placement:'catalogue'}),/contributor/);
 for(const input of [{ids:[id],placement:'email'},{ids:[],placement:'catalogue'},{ids:id,placement:'catalogue'},
   {ids:Array(51).fill(id),placement:'catalogue'},{ids:[7],placement:'catalogue'}])
   assert.throws(()=>call(s,'price-seen',input),/Invalid price view/);
 assert.equal(call(s,'price-seen',{ids:[id,id,...others,'missing-course'],placement:'catalogue'}).recorded,3);
 call(s,'price-seen',{ids:[id],placement:'learning'});
 assert.equal(s.data.priceViews.length,3,'a second sighting elsewhere is not a new view');
 const row=s.data.priceViews.find(v=>v.course===id);
 assert.equal(row.placement,'catalogue');assert.equal(row.price,price);assert.equal(row.checkout,undefined);
 const snap=call(s,'snapshot').data;
 assert.deepEqual(snap.seenPrices.sort(),[id,...others].sort(),'the client learns which prices are already counted');
 assert.equal(snap.priceViews,undefined);
 assert.equal(call(open('other@example.test',[...flatten(s.data).values()]),'snapshot').data.seenPrices.length,0,'never another learner’s views');
 call(s,'price-view',{id,price});
 assert.ok(row.checkout,'opening checkout later is recorded on the same view');
 const legacy={...row,id:'legacy',email:'old@example.test'};delete legacy.placement;delete legacy.checkout;
 s.data.priceViews.push(legacy);
 const result=call(open('admin@example.test',[...flatten(s.data).values()],true),'price-report').courses.find(c=>c.id===id).rows.find(r=>r.price===price);
 assert.equal(result.views,2);
 assert.equal(result.checkouts,2,'views from before placements were checkout views');
});

test('existing free progress, paid access and pending orders survive. Fixed mode pauses the test',()=>{
 const legacy=open(email,[['progress',email+'/'+id,email,{lessons:[0]}]]);
 assert.equal(legacy.data.courseOffers[id].price,0);
 const order={id:'legacy',email,course:id,amount:500,price:500,status:'pending'};
 const pending=open(email,[['order',order.id,email,order]]);
 assert.equal(pending.data.courseOffers[id].price,500);
 assert.equal(call(pending,'order',{id,amount:500}).id,order.id);
 order.status='paid';
 assert.equal(open(email,[['order',order.id,email,order]]).data.courseOffers[id].locked,true);
 const admin=open('admin@example.test',[],true);
 call(admin,'course',{id,position:1,price:24000,published:'yes',pricingMode:'fixed'});
 const fixed=open(email,[...flatten(admin.data).values()]);
 assert.equal(call(fixed,'quote',{id}).amount,24000);
 assert.equal(fixed.data.courseOffers[id],undefined);
});

test('course referrals follow the buyer’s assigned price across all four offers',()=>{
 const previous=process.env.WORKSPACE_SERVICE_KEY;
 process.env.WORKSPACE_SERVICE_KEY='testing-only';
 try{
  const owner=open('referrer@example.test');
  const invite=new URL(call(owner,'course-invite',{id}).path,'https://vetelladata.com').searchParams.get('invite');
  const seen=new Map();
  for(let n=0;n<100 && seen.size<prices.length;n++){
   const buyer=open('buyer'+n+'@example.test');
   const amount=buyer.data.courseOffers[id].price;
   if(seen.has(amount))continue;
   const order=call(buyer,'order',{id,amount,invite});
   const admin=open('admin@example.test',[...flatten(buyer.data).values()],true);
   call(admin,'confirm-payment',{id:order.id,reference:'test'+n});
   const [reward]=admin.data.learningRewards;
   assert.equal(reward.status,'Earned');
   assert.equal(reward.referrer,'referrer@example.test');
   seen.set(amount,reward.points);
  }
  assert.deepEqual(prices.map(price=>seen.get(price)),[10,30,60,100]);
 }finally{
  if(previous===undefined)delete process.env.WORKSPACE_SERVICE_KEY;
  else process.env.WORKSPACE_SERVICE_KEY=previous;
 }
});
