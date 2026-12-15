import {catalogIndex,revisions} from './curriculum.js';
import {readLocal} from './contributor-state.js';
import {discounts} from './workspace-data.js';

export function courses(includeDrafts=false) {
  const settings=readLocal('vetella-course-settings',{});
  const editions=revisions();
  const offers=readLocal('courseOffers',{});
  return Object.entries(catalogIndex(includeDrafts)).map(([id,meta],index)=>({
    ...meta,id,price:id==='annotation'?50000:0,position:index+1,published:true,...settings[id],...offers[id],
    draftOnly:meta.draftOnly??(id.startsWith('studio-') && !editions[id]?.live)
  })).sort((a,b)=>a.position-b.position);
}
export const orders=()=>readLocal('vetella-course-orders',[]);
export const minimumPayment=500;
export const belowMinimum=amount=>amount>0 && amount<minimumPayment;
export const replaceableOrder=o=>o?.status==='pending' && !o.iotecAttempt && !o.points && belowMinimum(o.amount);
export const money=value=>'UGX '+Number(value).toLocaleString('en');
export const owns=(email,id)=>orders().some(o=>o.email===email && o.course===id && o.status==='paid');
export const suspended=email=>readLocal('vetella-paused-users',[]).includes(email);
export function quote(id,code='') {
  const course=courses().find(c=>c.id===id);
  if(!course?.published || course.draftOnly) throw Error('This course is closed to enrolment.');
  const coupon=code.trim().toUpperCase();
  const offer=coupon && discounts().find(d=>d.code===coupon && d.active && (!d.course||d.course===id));
  if(coupon && course.sponsorship) throw Error('Discount codes can’t be combined with a sponsorship.');
  if(coupon && !offer) throw Error('This discount is unavailable for this course.');
  const saving=Math.round(course.price*(offer?.percent??0)/100);
  return {title:course.title,price:course.price,code:coupon,saving,amount:course.price-saving,
    ...(course.sponsorship?{sponsorship:course.sponsorship,listPrice:course.listPrice}:{})};
}
