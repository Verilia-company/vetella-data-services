import {createHash} from 'node:crypto';
import {courses,replaceableOrder} from '../public/assets/commerce.js';
import {getSession,readLocal} from '../public/assets/contributor-state.js';
import {latestSponsorship,sponsorshipState} from '../public/assets/sponsorship.js';
import {sponsorshipReport} from './sponsorship.mjs';

export const testId='academy-ugx-v1';
export const prices=[5000,15000,30000,50000];
function assignment(email,course){
 const hash=createHash('sha256').update(JSON.stringify([testId,email.trim().toLowerCase(),course])).digest();
 return {id:hash.toString('hex'),price:prices[hash.readUInt32BE(0)%prices.length]};
}

// Called inside the authenticated request context. Never persist these overrides as catalogue settings.
export function prepareOffers(){
 const user=getSession(),email=user?.email,offers={};
 const orders=readLocal('vetella-course-orders',[]).filter(o=>o.email===email);
 const progress=readLocal('vetella-academy-progress-v1:'+email,{});
 for(const c of courses(true)){
   if(c.pricingMode==='fixed'||!c.published||c.draftOnly)continue;
   const range={testRange:'UGX 5,000–50,000'};
   if(user?.role==='admin'){offers[c.id]=range;continue;}
   if(user?.role!=='contributor'||user.paused){offers[c.id]={...range,price:prices[0],unassigned:true};continue;}
   const existing=orders.find(o=>o.course===c.id&&(o.status==='paid'||o.status==='pending'&&!replaceableOrder(o)));
   if(existing){
     offers[c.id]={...range,price:existing.price??existing.amount,locked:true};
     continue;
   }
   if(!c.price && (progress[c.id]||readLocal('courseCertificates',[]).some(r=>r.email===email&&r.course===c.id)
      ||readLocal('courseInvites',[]).some(r=>r.email===email&&r.course===c.id&&!r.order))){
     offers[c.id]={...range,price:0,legacyAccess:true};
     continue;
   }
   const price=assignment(email,c.id).price;
   offers[c.id]={...range,price,experiment:testId};
   // An accepted sponsorship replaces the assigned price until its offer expires.
   const sponsor=sponsorshipState(latestSponsorship(readLocal('sponsorships',[]),email,c.id),{orders});
   if(sponsor.status==='accepted')Object.assign(offers[c.id],{price:sponsor.record.amount,listPrice:price,
     sponsorship:sponsor.record.id,sponsorExpires:sponsor.record.expires});
 }
 return offers;
}
export const placements=['catalogue','learning','promotion','checkout'];
// One price view per learner and course, recorded the first time the assigned price is on screen.
// Views recorded before placements existed came from checkout only.
function view(course,placement,now){
 const offer=readLocal('courseOffers',{})[course];
 if(offer?.experiment!==testId)return;
 const email=getSession().email,{id,price}=assignment(email,course);
 const views=readLocal('priceViews',[]);
 let row=views.find(v=>v.id===id);
 if(!row)views.push(row={id,email,course,price,experiment:testId,placement,date:now});
 if(placement==='checkout'&&row.placement&&!row.checkout)row.checkout=now;
 return {offer,row};
}
export function recordExposure(ids,placement){
 const now=new Date().toISOString();
 return ids.filter(course=>view(course,placement,now)).length;
}
export function recordOffer(course,price){
 const offer=readLocal('courseOffers',{})[course];
 if(offer?.experiment!==testId||(offer.listPrice??offer.price)!==price)return;
 view(course,'checkout',new Date().toISOString());
 return testId;
}
// Course ids whose price this learner has already been counted for, so the client sends each once.
export function seenPrices(views,email){
 return views.filter(v=>v.email===email&&v.experiment===testId).map(v=>v.course);
}
const openedCheckout=v=>!v.placement||v.placement==='checkout'||Boolean(v.checkout);

export function priceReport(){
 const list=courses(true).filter(c=>!c.draftOnly);
 const views=readLocal('priceViews',[]).filter(v=>v.experiment===testId);
 const orders=readLocal('vetella-course-orders',[]).filter(o=>o.experiment===testId);
 const report=list.map(c=>{
   const rows=prices.map(price=>{
     const seen=views.filter(v=>v.course===c.id&&v.price===price);
     const sales=orders.filter(o=>o.course===c.id&&o.price===price);
     const paid=sales.filter(o=>o.status==='paid');
     const cash=paid.filter(o=>o.amount>0);
     return {price,views:seen.length,checkouts:seen.filter(openedCheckout).length,orders:new Set(sales.map(o=>o.email)).size,
       buyers:new Set(cash.map(o=>o.email)).size,points:paid.length-cash.length,
       pending:sales.filter(o=>o.status==='pending').length,refunds:sales.filter(o=>o.status==='refunded').length,
       revenue:cash.reduce((sum,o)=>sum+o.amount,0)};
   });
   return {id:c.id,title:c.title,active:Boolean(c.testRange),rows};
 });
 return {testId,courses:report,sponsorship:sponsorshipReport()};
}
