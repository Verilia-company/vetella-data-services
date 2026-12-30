import {database} from './workspace-db.mjs';
import {calendar,announce} from './guide-calendar.mjs';
import {deliverPush,pushConfig,pushReporter,flushChatAlerts} from './web-push.mjs';
import {sendCommittedNotificationEmails} from './notification-email.mjs';
export async function runGuide(now=Date.now()){
 if(process.env.VERCEL_ENV!=='production'||process.env.GUIDE_PAUSED==='yes')return;
 const hour=new Date(now+10800000).getUTCHours(),plan=calendar(now);
 if(!plan.posts.length||hour<8||hour>=19)return;
 const job=(operation,payload)=>database('workspace_guide_schedule',null,{operation,payload});
 const notices=await job('publish',plan);
 await flushChatAlerts(database,null);
 if(!notices?.length)return;
 const vapid=pushConfig();
 const devices=vapid?await database('workspace_followup_push',null,{notice_ids:notices.map(n=>n.id)}):[];
 const stats={sent:0,failed:0,retired:[]};
 let tail=Promise.resolve();
 function email(n){
   const send=tail.then(async()=>{
     const [result]=await sendCommittedNotificationEmails([['notification',n.id,n.email,n]]);
     return result;
   });
   tail=send.catch(()=>{}).then(()=>new Promise(resolve=>setTimeout(resolve,600)));
   return send;
 }
 await Promise.all(notices.map(async n=>{
   const status=await announce(n,devices.filter(d=>d.id===n.id),{email,push:async d=>{
     const result=await deliverPush(d,{vapid});
     if(result==='expired')stats.retired.push(d.deviceId);else stats[result]++;
     return result;
   }});
   await job('finish',{id:n.id,status});
 }));
 if(devices.length)await pushReporter(database,null)(stats);
}
let last=0;
export function scheduleGuide(waitUntil){
 if(Date.now()-last<120000)return;
 last=Date.now();
 // Also catch committed posts after an interrupted request or a deployment.
 waitUntil(flushChatAlerts(database,null));
 waitUntil(runGuide().catch(e=>console.warn('Guide schedule failed',e.dbCode||e.status||'unavailable')));
}
