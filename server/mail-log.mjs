import {createHmac,timingSafeEqual,randomUUID} from 'node:crypto';
import {database} from './workspace-db.mjs';

export async function logEmail(recipient,subject,result,db=database){
 if(db===database&&process.env.VERCEL_ENV!=='production')return;
 const now=new Date().toISOString();
 const item={id:result.emailId||randomUUID(),recipient,subject,sent:now,updated:now,
   status:result.emailId?'accepted':result.error==='resend_unreachable'?'unknown':'failed',
   reason:result.error||null};
 try{await db('workspace_mail_event',null,{item})}
 catch{console.error('Could not log notification outcome',item.id)}
}
export function authenticated(raw,headers,secret,now=Date.now()){
 const stamp=headers['svix-timestamp'],id=headers['svix-id'];
 if(!id||!secret?.startsWith('whsec_')||!/^\d+$/.test(stamp)||Math.abs(now/1000-Number(stamp))>300)return false;
 const expected=createHmac('sha256',Buffer.from(secret.slice(6),'base64')).update(id+'.'+stamp+'.').update(raw).digest();
 return String(headers['svix-signature']||'').split(' ').some(value=>{
   if(!value.startsWith('v1,'))return false;
   const valueBytes=Buffer.from(value.slice(3),'base64');
   return valueBytes.length===expected.length&&timingSafeEqual(valueBytes,expected);
 });
}
export function mailEvent(event){
 const d=event.data,status=event.type?.split('.')[1];
 if(!d?.email_id||!/(?:^|<)(notifications|accounts)@notify\.vetelladata\.com>?$/i.test(d.from||''))return null;
 if(!['sent','delivered','delivery_delayed','failed','bounced','suppressed','complained'].includes(status))return null;
 const updated=event.created_at||new Date().toISOString();
 return {id:d.email_id,status,updated,sent:d.created_at||updated,recipient:[d.to].flat().join(', '),
   subject:d.subject||'Vetella email',reason:d.failed?.reason||d.bounce?.message||d.suppressed?.message||null};
}
