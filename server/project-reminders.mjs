import {randomUUID} from 'node:crypto';
import {journey} from '../public/assets/project-journey.js';
import {revision,termsFor} from './external-project.mjs';
import {submissionWindow} from '../public/assets/task-terms.js';

const hour=3600000;
export function reminders(state,now=Date.now()){
 const {user,data}=state;
 if(user?.role!=='admin'||user.paused)return [];
 const localHour=new Date(now+3*hour).getUTCHours();
 if(localHour<8||localHour>=20)return [];
 const task=data['vetella-test-tasks'].find(t=>t.id==='true-face-2026');
 if(!task?.external||task.status!=='published'||task.assignee||submissionWindow(task,new Date(now)))return [];

 const changes=[];
 for(const r of data.projectRegistrations){
   if(r.task!==task.id||r.withdrawn||r.reminders===false||r.revision!==revision(termsFor(task,r))||!r.signatures.length||r.status==='Submitted')continue;
   const email=r.email;
   if(data['vetella-paused-users'].includes(email)||!data['vetella-test-profiles'].some(p=>p.email===email&&p.role==='contributor'&&p.country))continue;
   if(data['vetella-task-submissions'].some(s=>s.email===email&&s.task===task.id))continue;
   const last=Math.max(...[r.signatures.at(-1).at,r.history?.at(-1)?.date,r.videoConfirmedAt,r.lastActivityAt].filter(Boolean).map(Date.parse));
   const idle=(now-last)/hour;
   const partial=r.signatures.length===1;
   const stage=partial?(idle>=0.5?1:0):idle>=48?4:idle>=24?3:idle>=3?2:0;
   if(!stage||idle>168)continue;
   const prior=data.notifications.filter(n=>n.email===email&&n.recordKind==='project-reminder'&&n.recordId===task.id);
   if(prior.length>=3||prior.some(n=>now-Date.parse(n.date)<20*hour||n.recordVersion>=stage))continue;
   const help=stage===4||r.status==='Blocked';
   const next=journey(task,r).next;
   const detail=partial?'Your first signature is saved. Review the second document if you still want to participate.':
     help?'Stuck on a step? Open the project and choose Get project support. Please keep your photos in Train Plex.':
     'Your progress is saved. '+next+'. If you have already finished, update your progress in Vetella.';
   const id=randomUUID();
   const notice={id,email,tab:'tasks',title:help?'Need help with True Face?':'Continue your True Face project',detail:detail+' Payment requires the Vetella vendor code in Train Plex.',
     link:'/workspace/tasks?item='+task.id,date:new Date(now).toISOString(),actionable:false,recordKind:'project-reminder',recordId:task.id,recordVersion:stage};
   changes.push(['notification',id,email,notice]);
   if(changes.length===10)break;
 }
 return changes;
}

export async function sendReminders(changes,{targets,push,email}){
 let devices=[];
 try{devices=await targets(changes.map(c=>c[1]));}catch{console.warn('Project push lookup unavailable');}
 const fallback=[];
 await Promise.all(changes.map(async change=>{
   const matches=devices.filter(d=>d.id===change[1]);
   const results=await Promise.allSettled(matches.map(push));
   if(!results.some(r=>r.status==='fulfilled'&&r.value==='sent'))fallback.push(change);
 }));
 if(fallback.length)await email(fallback);
}
