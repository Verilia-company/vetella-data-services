import {createHmac} from 'node:crypto';
import {waitUntil} from '@vercel/functions';
const events=new Map(Object.entries({
 onboard:'onboarding completed',profile:'profile updated',deliver:'work submitted',
 progress:'course progress saved','task-status':'status updated',
 'referral-link':'referral created','course-certificate':'certificate requested'
}));
export function activityEvent(action,result){
 if(action==='start')return result==='Pending'?'application sent':'task started';
 return events.get(action);
}
export function capturePayload(event,email,key){
 return {event,properties:{
   distinct_id:createHmac('sha256',key).update('analytics:v1:'+email).digest('hex'),
   $process_person_profile:false,$geoip_disable:true,$ip:null
 }};
}
export function recordActivity(database,token,state,event,promotion){
 const user=state.user;
 if(!event||!user||user.paused||user.role==='admin'||process.env.VERCEL_ENV!=='production')return;
 const member=state.data['vetella-test-profiles'].find(p=>p.email===user.email);
 if(member?.role!=='contributor')return;
 if(!promotion)waitUntil(database('workspace_activity',token,{activity_name:event,period_days:null})
   .catch(()=>console.warn('Activity recording failed')));
 if(member.analyticsOptIn!==true||!process.env.POSTHOG_PROJECT_TOKEN)return;
 const payload=capturePayload(event,user.email,process.env.WORKSPACE_SERVICE_KEY);
 if(promotion)Object.assign(payload.properties,promotion);
 waitUntil(fetch('https://us.i.posthog.com/i/v0/e/',{
   method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(3500),
   body:JSON.stringify({api_key:process.env.POSTHOG_PROJECT_TOKEN,...payload})
 }).then(r=>{if(!r.ok)console.warn('Analytics status',r.status)}).catch(()=>console.warn('Analytics delivery failed')));
}

export function report(data,{activity,accounts,pwa=[],push=null},days,now=Date.now()){
 const day=t=>Math.floor((Date.parse(t)+10800000)/86400000);
 const end=Math.floor((now+10800000)/86400000);
 const inside=t=>day(t)>end-days&&day(t)<=end;
 const profiles=data['vetella-test-profiles'].filter(p=>p.role==='contributor');
 const users=new Map(profiles.map(p=>[p.email,{name:p.name,email:p.email,country:p.country||'Unknown',opens:0,submitted:0,approved:0,history:[]}]));
 for(const {email,installedAt,openedAt} of pwa){
   const user=users.get(email);
   if(user)user.pwa={installedAt,openedAt};
 }
 const daily=Array.from({length:days},(_,i)=>({date:new Date((end-days+1+i)*86400000).toISOString().slice(0,10),users:new Set()}));
 for(const [email,registered,login,count] of accounts){
   const u=users.get(email);
   if(u)Object.assign(u,{registered,login,sessions:Number(count||0)});
 }
 for(const [email,event,at,count] of activity){
   const u=users.get(email);
   if(!u||!inside(at))continue;
   u.history.push({event,at,count});
   if(event==='workspace opened')u.opens+=count;
   daily[day(at)-end+days-1].users.add(email);
 }
 const rows=data['vetella-task-submissions'];
 const approved=rows.filter(r=>r.status==='Approved'&&inside(r.reviewedAt));
 const pending=rows.filter(r=>r.status==='Submitted');
 const revisions=rows.filter(r=>r.status==='Revision requested'&&inside(r.reviewedAt));
 for(const r of rows){
   const u=users.get(r.email);
   if(!u)continue;
   if(inside(r.date))u.submitted++;
   if(r.status==='Approved'&&inside(r.reviewedAt))u.approved++;
 }
 const members=[...users.values()];
 const tasks=new Map();
 for(const r of rows){
   if(!inside(r.date)&&!inside(r.reviewedAt))continue;
   const t=tasks.get(r.task)||{title:r.title,submitted:0,approved:0};
   if(inside(r.date))t.submitted++;
   if(approved.includes(r))t.approved++;
   tasks.set(r.task,t);
 }
 const alerts=[];
 const overdue=pending.filter(r=>now-Date.parse(r.date)>48*3600000).length;
 const unpaid=rows.filter(r=>r.status==='Approved'&&r.reward>0&&!r.paidAt).length;
 if(overdue)alerts.push(overdue+' submissions waiting over 48 hours for review');
 if(unpaid)alerts.push(unpaid+' approved submissions awaiting payout');
 if(revisions.length>=3&&revisions.length>approved.length)alerts.push('More revision requests than approvals in this period');
 return {members,alerts,tasks:[...tasks.values()],daily:daily.map(d=>({date:d.date,count:d.users.size})),
 metrics:{
 'Active contributors':members.filter(u=>u.history.length).length,
 'Productive contributors':new Set(approved.map(r=>r.email)).size,
 'New accounts':accounts.filter(a=>inside(a[1])).length,
 'Contributor sessions':members.reduce((n,u)=>n+(u.sessions||0),0),
 'Contributors with PWA activity (all time)':members.filter(u=>u.pwa).length,
 'New contributor profiles':profiles.filter(p=>inside(p.agreements?.acceptedAt)).length,
 'Task referrals':data.referrals.filter(r=>inside(r.joinedAt)).length,
 'Certificates issued':data.courseCertificates.filter(c=>inside(c.date)).length,
 'Approvals':approved.length,
 'Revision requests':revisions.length,
 'Awaiting review now':pending.length,
 ...(push?{
 'Push notifications delivered':push.sent,
 'Push notifications opened':push.opened,
 'Push notifications failed':push.failed,
 'People with push on (now)':push.people
 }:{})
 }};
}
