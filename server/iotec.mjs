import {randomUUID} from 'node:crypto';
import {onOrder} from './course-referrals.mjs';
import {failureKind} from '../public/assets/payment-failure.js';

// The last ten prompts for an order and how each ended, for buyers' guidance and the admin failure summary.
export function recordAttempt(row,result,reason=''){
  const attempt={at:new Date().toISOString(),result,...(result==='paid'?{}:{reason,kind:result==='rejected'?'rejected':failureKind(reason)})};
  row.paymentAttempts=[...(row.paymentAttempts??[]).slice(-9),attempt];
  if(result!=='paid')row.lastFailure={date:attempt.at,reason};
  return attempt;
}

export function configured(){
  return !!(process.env.IOTEC_CLIENT_ID && process.env.IOTEC_CLIENT_SECRET && process.env.IOTEC_WALLET_ID);
}
async function request(path,init){
  try{
    const r=await fetch(path,{...init,redirect:'error',signal:AbortSignal.timeout(8000)});
    if(r.ok)return await r.json();
    if(path===base+'collect' && [400,401,403,422].includes(r.status))return {rejected:true};
    // ioTec has no collection with this external id: the prompt never reached it.
    if(path.startsWith(base+'external-id/') && r.status===404)return {notFound:true};
  }catch{}
  throw Error('Payment service unavailable. Check your order before retrying.');
}
async function token(){
  if(!configured())throw Error('Mobile Money is not available yet.');
  const data=await request('https://id.iotec.io/connect/token',{method:'POST',body:new URLSearchParams({
    grant_type:'client_credentials',client_id:process.env.IOTEC_CLIENT_ID,client_secret:process.env.IOTEC_CLIENT_SECRET
  })});
  if(!data.access_token)throw Error('Payment service unavailable.');
  return {Authorization:'Bearer '+data.access_token,'Content-Type':'application/json'};
}
const base='https://pay.iotec.io/api/collections/';
export async function payment(state,action,input){
  const {user,data}=state;
  const orders=data['vetella-course-orders'];
  const row=orders.find(o=>o.id===input.id&&o.email===user?.email);
  if(user?.role!=='contributor'||user.paused||!row)throw Error('Choose your own course order.');
  if(row.status==='paid')return {status:'paid'};
  if(row.status!=='pending'||row.currency!=='UGX'||!Number.isSafeInteger(row.amount)||row.amount<500||row.amount>1e9)
    throw Error('This order needs assistance. Contact Vetella.');
  const attempt=row.iotecAttempt;
  if(action==='payment-start'){
    if(attempt)return {status:'pending'};
    const payer=String(input.phone??'').replace(/[ ()-]/g,'').replace(/^0|^\+256/,'256');
    if(!/^2567\d{8}$/.test(payer))throw Error('Enter a Ugandan Mobile Money number.');
    const recent=orders.filter(o=>o.email===user.email).flatMap(o=>o.paymentTimes??[]).filter(t=>Date.now()-t<3600000);
    if(recent.length>=8||recent.some(t=>Date.now()-t<30000))throw Error('Please wait before requesting another prompt.');
    const headers=await token();
    const externalId=randomUUID();
    row.iotecAttempt=externalId;
    row.paymentTimes=[...(row.paymentTimes??[]).filter(t=>Date.now()-t<3600000),Date.now()];
    const body=JSON.stringify({category:'MobileMoney',currency:'UGX',walletId:process.env.IOTEC_WALLET_ID,
      externalId,payer,amount:row.amount,payerNote:'Vetella course '+row.id.slice(0,8),payeeNote:'Course '+row.id});
    // The API invokes this only after the revision-checked reservation commits.
    return {status:'pending',reservation:externalId,send:()=>request(base+'collect',{method:'POST',headers,body})};
  }
  if(action!=='payment-check'||!attempt)return {status:'idle'};
  const status=await settleAttempt(row);
  return status==='failed'?{status,...failureDetail(row)}:{status};
}

// Asks ioTec for the result of the order's current prompt. Used by checkout and by payment follow-up.
export async function settleAttempt(row){
  const attempt=row.iotecAttempt;
  const txn=await request(base+'external-id/'+encodeURIComponent(attempt),{headers:await token()});
  if(txn.notFound){
    // Give a just-sent prompt time to register, then free the order so the learner can try again.
    const sent=Math.max(0,...(row.paymentTimes??[]));
    if(Date.now()-sent<15*60e3)return 'pending';
    delete row.iotecAttempt;
    recordAttempt(row,'failed','The payment prompt did not reach Mobile Money.');
    return 'failed';
  }
  if(!txn.id||typeof txn.id!=='string'||txn.externalId!==attempt||txn.walletId!==process.env.IOTEC_WALLET_ID||
     txn.category!=='MobileMoney'||txn.currency!=='UGX'||txn.amount!==row.amount)
    throw Error('Payment details could not be verified. Contact Vetella before paying again.');
  if(['Failed','Cancelled','Rejected'].includes(txn.status)){
    delete row.iotecAttempt;
    recordAttempt(row,'failed',failureReason(txn));
    return 'failed';
  }
  if(txn.status!=='Success')return 'pending';
  row.paymentReference=txn.id;
  row.status='paid';
  row.updated=new Date().toISOString();
  row.reviewedBy='ioTec';
  delete row.lastFailure;
  recordAttempt(row,'paid');
  onOrder(row);
  return 'paid';
}
export function failureDetail(row){
  const last=row.paymentAttempts?.at(-1);
  return last && last.result!=='paid'?{kind:last.kind,reason:last.reason}:{kind:'other',reason:row.lastFailure?.reason??''};
}
// A short, plain reason from the provider, or the transaction status when none is given.
function failureReason(txn){
  const text=typeof txn.statusMessage==='string'?txn.statusMessage.replace(/[\u0000-\u001f<>]/g,' ').replace(/\s+/g,' ').trim():'';
  return (text||txn.status).slice(0,120);
}

export async function verifyIoTec(){
  if(!configured())throw Error('ioTec configuration incomplete');
  await token();
}
