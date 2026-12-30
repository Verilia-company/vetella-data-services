import {recordOffer} from './price-test.mjs';
import {slots} from '../public/assets/promotion-rules.js';
import {createCipheriv,createDecipheriv,createHmac,randomBytes,randomUUID} from 'node:crypto';
import {getSession,readLocal,progressKey} from '../public/assets/contributor-state.js';
import {courses,orders,quote,belowMinimum,replaceableOrder} from '../public/assets/commerce.js';
import {coursePath} from '../public/assets/course-view.mjs';
import {wallet,paidPoints,freePoints,pointValue,coursePoints} from '../public/assets/learning-points.js';

const invites=()=>readLocal('courseInvites',[]);
const awards=()=>readLocal('learningRewards',[]);
const balance=email=>wallet(email,awards(),orders());
const key=()=>createHmac('sha256',process.env.WORKSPACE_SERVICE_KEY).update('vetella academy points v1').digest();

export function courseLink(id){
  quote(id);
  const iv=randomBytes(12), cipher=createCipheriv('aes-256-gcm',key(),iv);
  const payload=Buffer.concat([cipher.update(JSON.stringify([id,getSession().email])),cipher.final()]);
  const token=Buffer.concat([iv,cipher.getAuthTag(),payload]).toString('base64url');
  const path=coursePath(id);
  return {path:path+(path.includes('?')?'&':'?')+'invite='+token};
}

function attach(course,token,order){
  const email=getSession().email;
  if(!token)return;
  if(invites().some(i=>i.email===email && i.course===course.id) ||
     orders().some(o=>o.email===email && o.course===course.id && !['cancelled','expired'].includes(o.status)) ||
     readLocal(progressKey(),{})[course.id] ||
     readLocal('courseCertificates',[]).some(c=>c.email===email && c.course===course.id))
    throw Error('You already started this course. Continue without a referral.');
  let referrer;
  try{
    if(typeof token!=='string'||!/^[\w-]{40,2400}$/.test(token))throw Error();
    const b=Buffer.from(token,'base64url');
    const cipher=createDecipheriv('aes-256-gcm',key(),b.subarray(0,12));
    cipher.setAuthTag(b.subarray(12,28));
    const [id,owner]=JSON.parse(Buffer.concat([cipher.update(b.subarray(28)),cipher.final()]).toString());
    if(id!==course.id||!owner||owner===email)throw Error();
    referrer=owner;
  }catch{throw Error('Invalid referral for this course. Continue without the invitation.');}
  const invite={id:randomUUID(),course:course.id,title:course.title,referrer,email,order:order?.id,
    points:order?paidPoints(order.amount):freePoints};
  invites().push(invite);
  publish(invite,order?'Awaiting payment':'Learning');
}
function publish(invite,status){
  const {id,referrer,course,title,points}=invite;
  const row={id,referrer,course,title,points,status,date:new Date().toISOString()};
  const list=awards(),index=list.findIndex(r=>r.id===id);
  if(index<0)list.push(row);
  else list[index]=row;
}
export function joinFree(id,token){
  const q=quote(id);
  if(q.price || !token)throw Error('Choose a free course invitation.');
  attach({id,title:q.title},token);
}
export function onCertificate(id){
  const invite=invites().find(i=>!i.order&&i.course===id&&i.email===getSession().email);
  if(invite && courses().some(c=>c.id===id && !c.price && c.published))publish(invite,'Earned');
}
export function onOrder(row){
  const invite=invites().find(i=>i.order===row.id);
  if(!invite)return;
  publish(invite,row.status==='refunded'?'Reversed':row.status==='paid'?'Earned':'Cancelled');
  if(row.status==='cancelled'||row.status==='expired')invites().splice(invites().indexOf(invite),1);
}
export function cancelOrder(id){
  const row=orders().find(o=>o.id===id && o.email===getSession().email && o.status==='pending');
  if(row?.iotecAttempt)throw Error('Check your Mobile Money payment first.');
  if(!row)throw Error('Only pending orders can be cancelled.');
  row.status='cancelled';
  row.updated=new Date().toISOString();
  onOrder(row);
}
export function pointQuote(id,code,points=0){
  const q=quote(id,code);
  if(!Number.isSafeInteger(points)||points<0||points>coursePoints(q.amount)||points>balance(getSession().email).available)
    throw Error('Check the available points and order total.');
  const credit=Math.min(q.amount,points*pointValue);
  return {...q,credit,points,amount:q.amount-credit};
}
export function placeOrder(i,code){
  const email=getSession().email;
  const existing=orders().find(o=>o.email===email&&o.course===i.id&&['pending','paid'].includes(o.status));
  if(existing && !(replaceableOrder(existing)&&i.replace===existing.id))return existing;
  const q=pointQuote(i.id,code,i.points);
  if(!q.price)throw Error('Open the free course directly.');
  if(q.amount!==i.amount)throw Error('The price changed. Review the current total.');
  if(belowMinimum(q.amount))throw Error('Mobile Money requires at least UGX 500. Adjust your discount or points.');
  const experiment=recordOffer(i.id,q.listPrice??q.price);
  if(experiment)q.experiment=experiment;
  // Keep the assigned price on the order so price results group sponsored orders with their price.
  if(q.sponsorship){q.sponsoredPrice=q.price;q.price=q.listPrice;}
  delete q.listPrice;
  if(existing){
    // Only supersede a legacy, unpayable order after the learner accepts a fresh quote.
    const invitation=invites().find(v=>v.order===existing.id);
    if(invitation && q.amount){
      // A fresh quote starts a fresh payment timeline: reminders and closing count from now.
      const now=new Date().toISOString();
      Object.assign(existing,q,{date:now,updated:now});
      delete existing.followUp;delete existing.lastFailure;
      invitation.points=paidPoints(q.amount);
      publish(invitation,'Awaiting payment');
      return existing;
    }
    cancelOrder(existing.id);
  }
  const order={...q,id:randomUUID(),email,course:i.id,date:new Date().toISOString(),currency:'UGX',status:q.amount?'pending':'paid'};
  if(typeof i.placement==='string'&&Object.hasOwn(slots,i.placement))order.placement=i.placement;
  if(q.amount)attach({id:i.id,title:q.title},i.invite,order);
  orders().unshift(order);
  return order;
}
