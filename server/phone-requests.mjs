import {createHash} from 'node:crypto';
import {database} from './workspace-db.mjs';
import {logEmail} from './mail-log.mjs';

// Contributors without a phone number get up to four emails asking for their WhatsApp number.
// The database decides who is due (first round 07:30 EAT on 30 Dec 2026, then 2, 5 and 9 days later,
// only between 07:30 and 20:00 EAT) and records each round before it is sent, so no one gets it twice.
const subjects=['Add your WhatsApp number to get paid on Vetella','Reminder: add your WhatsApp number on Vetella',
  'Your Vetella payouts need a WhatsApp number','Last reminder: add your WhatsApp number on Vetella'];
const link='https://vetelladata.com/auth?next='+encodeURIComponent('/workspace');

export function phoneRequestMessage({name,stage}){
  return {
    subject:subjects[Math.min(Math.max(stage,1),subjects.length)-1],
    text:[
      'Hello '+(name||'there')+',',
      'We don’t have a phone number for your Vetella account yet. Vetella pays contributors by mobile money on this number, and your project team uses WhatsApp to help you finish your work.',
      'Add your WhatsApp number, with its country code (for example +256 700 123456)\n'+link,
      'If you receive mobile money on a different number, you can add that number too.',
      'It takes less than a minute: you’ll be asked for it as soon as you open your workspace.',
      'Vetella AI Data Services'
    ].join('\n\n')
  };
}

export async function runPhoneRequests({db=database,apiKey=process.env.RESEND_API_KEY,send=fetch,log=logEmail}={}){
  const due=await db('workspace_phone_requests_claim',null,{});
  if(!Array.isArray(due)||!due.length)return {sent:0};
  const batch=due.map(item=>({from:'Vetella Data <notifications@notify.vetelladata.com>',to:[item.email],...phoneRequestMessage(item)}));
  let results;
  if(!apiKey)results=due.map(()=>({error:'email_not_configured'}));
  else try{
    const key=createHash('sha256').update(due.map(d=>d.email+'/'+d.stage).join(',')).digest('hex').slice(0,32);
    const response=await send('https://api.resend.com/emails/batch',{method:'POST',headers:{
      Authorization:'Bearer '+apiKey,'Content-Type':'application/json','Idempotency-Key':'vetella-phone-request/'+key
    },body:JSON.stringify(batch),signal:AbortSignal.timeout(15000)});
    const body=await response.json();
    results=due.map((_,n)=>response.ok&&body.data?.[n]?.id?{emailId:body.data[n].id}:{error:'resend_'+response.status});
  }catch{results=due.map(()=>({error:'resend_unreachable'}));}
  await Promise.all(due.map((item,n)=>log(item.email,batch[n].subject,results[n])));
  const failed=results.filter(r=>r.error).length;
  if(failed)console.error('Phone request emails failed',failed,results.find(r=>r.error)?.error);
  return {sent:due.length-failed,failed};
}
