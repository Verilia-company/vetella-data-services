import {createHash,randomUUID} from 'node:crypto';
import {getSession,readLocal} from '../public/assets/contributor-state.js';
import {courses,orders,replaceableOrder} from '../public/assets/commerce.js';
import {
  sponsorTest,sponsorArms,sponsorFloor,closed,sponsorable,choiceAmounts,halfAmount,
  latestSponsorship,sponsorshipState,offerWindow
} from '../public/assets/sponsorship.js';

export const sponsorships=()=>readLocal('sponsorships',[]);

// Independent of the price split: a different test ID gives every price an even mix of options.
export function sponsorArm(email,course){
  const hash=createHash('sha256').update(JSON.stringify([sponsorTest,email.trim().toLowerCase(),course])).digest();
  return sponsorArms[hash.readUInt32BE(0)%sponsorArms.length];
}

function ownState(id,now){
  const email=getSession().email;
  return sponsorshipState(latestSponsorship(sponsorships(),email,id),{orders:orders().filter(o=>o.email===email),now});
}

export function requestSponsorship(id,now=Date.now()){
  const email=getSession().email;
  const course=courses().find(c=>c.id===id);
  if(!course?.published || course.draftOnly || !sponsorable(course))throw Error('Sponsorship is unavailable for this course.');
  if(orders().some(o=>o.email===email && o.course===id && (o.status==='paid' || o.status==='pending' && !replaceableOrder(o))))
    throw Error('You already have an order for this course.');
  const state=ownState(id,now);
  if(state.status==='offered'||state.status==='accepted')return state.record;
  if(state.status!=='none')throw Error('You can request sponsorship for this course again on '+new Date(state.retry).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})+'.');
  const listPrice=course.listPrice??course.price;
  const arm=sponsorArm(email,id);
  const created=new Date(now).toISOString();
  const record={id:randomUUID(),email,course:id,title:course.title,experiment:sponsorTest,arm,listPrice,
    created,expires:offerWindow(created),
    ...(arm==='choose'?{options:choiceAmounts(listPrice)}:arm==='half'?{offer:halfAmount(listPrice)}:{})};
  sponsorships().push(record);
  return record;
}

export function acceptSponsorship(id,amount,now=Date.now()){
  const state=ownState(id,now);
  if(state.status!=='offered' && state.status!=='accepted')throw Error('This sponsorship offer has expired.');
  const record=state.record;
  if(record.arm==='name'){
    // The accepted range is enforced here but never shown to the learner.
    if(!Number.isSafeInteger(amount)||amount<=0)throw Error('Enter a whole amount in UGX.');
    if(amount>=record.listPrice)throw Error('Enter an amount below your price of UGX '+record.listPrice.toLocaleString('en')+'.');
    if(amount<sponsorFloor)throw Error('This amount is too low for a sponsorship. Enter a higher amount.');
  }else if(!Number.isSafeInteger(amount)||(record.arm==='choose'?!record.options.includes(amount):amount!==record.offer))
    throw Error('Choose one of the offered amounts.');
  record.amount=amount;
  record.accepted=new Date(now).toISOString();
  return record;
}

// Results by option and by assigned price, overall and for each course. A learner requests once per course.
export function sponsorshipReport(now=Date.now()){
  const all=sponsorships().filter(r=>r.experiment===sponsorTest);
  return {testId:sponsorTest,all:summarize(all,now),
    courses:Object.fromEntries([...new Set(all.map(r=>r.course))].map(id=>[id,summarize(all.filter(r=>r.course===id),now)]))};
}
function summarize(rows,now){
  const sales=orders().filter(o=>o.sponsorship);
  const certificates=readLocal('courseCertificates',[]);
  const summary=group=>{
    const ids=new Set(group.map(r=>r.id));
    const own=sales.filter(o=>ids.has(o.sponsorship));
    const paid=own.filter(o=>o.status==='paid');
    const cash=paid.filter(o=>o.amount>0);
    const accepted=group.filter(r=>r.amount);
    return {requests:group.length,accepted:accepted.length,
      expired:group.filter(r=>!own.some(o=>o.sponsorship===r.id&&!closed.includes(o.status)) && Date.parse(r.expires)<=now).length,
      orders:own.filter(o=>!closed.includes(o.status)).length,buyers:cash.length,pending:own.filter(o=>o.status==='pending').length,
      refunds:own.filter(o=>o.status==='refunded').length,revenue:cash.reduce((sum,o)=>sum+o.amount,0),
      chosen:accepted.length?Math.round(accepted.reduce((sum,r)=>sum+r.amount,0)/accepted.length):0,
      completions:paid.filter(o=>certificates.some(c=>c.email===o.email&&c.course===o.course)).length};
  };
  return {
    arms:sponsorArms.map(arm=>({arm,...summary(rows.filter(r=>r.arm===arm))})),
    requests:Object.fromEntries([...new Set(rows.map(r=>r.listPrice))].map(price=>[price,rows.filter(r=>r.listPrice===price).length]))
  };
}
