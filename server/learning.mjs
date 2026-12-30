import {createHash, randomUUID} from 'node:crypto';
import {alignedProgress,learningPath,lessonKeys} from '../public/assets/course-progress.js';
import {assessmentSpecs,hasPassingScore} from '../public/assets/course-assessments.mjs';

const hour=3600000;
const keyFor=v=>createHash('sha256').update(String(v.file||v.playlist||v.vimeo||v.id)).digest('hex').slice(0,24);
const dated=value=>Number.isFinite(Date.parse(value))?Date.parse(value):0;
export function savedStudy(raw,next,meta,now=Date.now()){
 const prior=alignedProgress(raw,meta);
 const study=structuredClone(raw?.study||{});
 const keys=lessonKeys(meta);
 const dates=new Map(study.completed||[]);
 for(const i of next.lessons)if(!prior.lessons.includes(i))dates.set(keys[i],now);
 study.completed=next.lessons.filter(i=>dates.has(keys[i])).map(i=>[keys[i],dates.get(keys[i])]);
 study.last=now;
 if(learningPath(next,meta).next==='completion')study.finished??=now;
 else delete study.finished;
 return {...next,study};
}

// Merge actual playback spans. Seeking to the end or replaying a span adds no extra coverage.
export function coverage(old,spans,duration){
 if(!Number.isFinite(duration)||duration<1||duration>86400||!Array.isArray(spans)||!spans.length||spans.length>60)
   throw Error('Invalid playback data.');
 for(const [a,b] of spans)
   if(!Number.isFinite(a)||!Number.isFinite(b)||a<0||b<=a||b>duration+2)throw Error('Invalid playback interval.');
 // Saved ranges can be longer than a newly reported duration (another device, or a shorter re-upload).
 const kept=old.map(([a,b])=>[a,Math.min(b,duration+2)]).filter(([a,b])=>Number.isFinite(a)&&Number.isFinite(b)&&a>=0&&b>a);
 const ranges=[];
 for(const span of [...kept,...spans].sort((a,b)=>a[0]-b[0])){
   const [a,b]=span;
   const last=ranges.at(-1);
   if(last&&a<=last[1]+0.05)last[1]=Math.max(last[1],b);
   else ranges.push([a,b]);
 }
 return ranges.sort((a,b)=>(b[1]-b[0])-(a[1]-a[0])).slice(0,100);
}
export function activity(raw,meta,doc,input,now=Date.now()){
 const row=raw??alignedProgress({},meta);
 const study=row.study??={};
 if(input.kind==='lesson'){
   const keys=lessonKeys(meta);
   if(!Number.isInteger(input.index)||!keys[input.index]||keys[input.index]!==input.key)throw Error('Refresh your lesson.');
   const opened=new Map(study.opened||[]);
   opened.set(input.key,now);
   study.opened=[...opened].filter(([k])=>keys.includes(k));
 }else if(input.kind==='video'){
   const v=doc.media?.videos?.[input.index];
   if(!Number.isInteger(input.index)||!v||String(v.file||v.playlist||v.vimeo||v.id)!==input.source)throw Error('Refresh your video.');
   const part=v.playlist?input.part:'';
   if(v.playlist&&!/^[a-zA-Z0-9_-]{11}$/.test(part||''))throw Error('Invalid playlist video.');
   const key=keyFor(v)+':'+part;
   const videos=study.videos??={};
   if(!videos[key]&&Object.keys(videos).length>=500)throw Error('Video history limit reached.');
   const prior=videos[key];
   const ranges=coverage(prior?.ranges||[],input.spans,input.duration);
   videos[key]={ranges,duration:input.duration,last:now,first:prior?.first||now,
     title:part?String(input.title||part).slice(0,160):v.title};
 }else throw Error('Unknown study event.');
 study.last=now;
 return row;
}
export function describe(data,person,c,doc,now=Date.now()){
 const {email,name}=person;
 const raw=data['vetella-academy-progress-v1:'+email]?.[c.id];
 const orders=data['vetella-course-orders'].filter(o=>o.email===email&&o.course===c.id&&o.status==='paid');
 const cert=data.courseCertificates.find(x=>x.email===email&&x.course===c.id);
 if(!raw&&!orders.length&&!cert)return;
 const p=alignedProgress(raw,c),path=learningPath(p,c),study=raw?.study||{};
 const last=study.last||null;
 const done=!!cert||path.next==='completion';
 const active=c.published&&!c.draftOnly&&!data['vetella-paused-users'].includes(email)&&(!c.price||orders.length>0);
 const notices=data.notifications.filter(n=>n.email===email);
 const reminded=Math.max(0,...notices.filter(n=>n.recordKind==='study-reminder').map(n=>dated(n.date)));
 const enrolled=Math.max(0,...orders.map(o=>dated(o.date)),...notices.filter(n=>['receipt','course-access'].includes(n.recordKind)&&orders.some(o=>o.id===n.recordId)).map(n=>dated(n.date)));
 // Never infer that an old, undated lesson was taken on the purchase date.
 const since=last||(!raw&&enrolled)||(raw?Math.max(enrolled,Date.parse('2026-12-19T16:00:00Z')):0);
 const due=!!since&&!done&&active&&now-since>=48*hour;
 const ready=due&&now-reminded>=72*hour;
 const opened=new Map(study.opened||[]),completed=new Map(study.completed||[]);
 const lessons=lessonKeys(c).map((k,i)=>({title:doc?.lessons?.[i]?.title||'Lesson '+(i+1),done:p.lessons.includes(i),
   opened:opened.get(k),completed:completed.get(k)}));
 const videos=(doc?.media?.videos||[]).flatMap(v=>{
   const prefix=keyFor(v)+':';
   const seen=Object.entries(study.videos||{}).filter(([k])=>k.startsWith(prefix));
   if(!seen.length)return [{title:v.title,lesson:v.lesson}];
   return seen.map(([k,item])=>{
     const seconds=item.ranges.reduce((n,[a,b])=>n+b-a,0);
     return {title:v.playlist?v.title+' · '+item.title:v.title,lesson:v.lesson,last:item.last,
       seconds:Math.round(seconds),duration:Math.round(item.duration),percent:Math.min(100,Math.floor(seconds*100/item.duration))};
   });
 });
 const tests=assessmentSpecs(c).map(g=>({title:g.title,score:p.quizResults[g.id]?.score,total:g.count,optional:g.optional,passed:hasPassingScore(p.quizResults[g.id],g)}));
 return {email,name,id:c.id,title:c.title,lessons,videos,tests,reviewed:p.reviewed,count:p.lessons.length,
   next:path.next,label:path.label,done,certificate:!!cert,finished:study.finished||cert?.date,last,enrolled,reminded,ready,due,active,
   status:done?'Completed':!active?'Inactive':due?'Delayed':!raw?'Not started':!last?'Undated':'In progress'};
}
export function learningAdmin(data,catalog,docFor,input,send=false,now=Date.now()){
 const rows=[];
 for(const person of data['vetella-test-profiles']){
   if(person.role!=='contributor'||send&&person.email!==input.email)continue;
   const enrolments=new Set([
     ...Object.keys(data['vetella-academy-progress-v1:'+person.email]||{}),
     ...data['vetella-course-orders'].filter(o=>o.email===person.email&&o.status==='paid').map(o=>o.course),
     ...data.courseCertificates.filter(x=>x.email===person.email).map(x=>x.course)
   ]);
   for(const c of catalog){
     if(!enrolments.has(c.id))continue;
     if(send&&c.id!==input.id)continue;
     const row=describe(data,person,c,docFor(c.id),now);
     if(row)rows.push(row);
   }
 }
 if(!send)return rows;
 const row=rows[0];
 if(!row?.ready)throw Error('This learner is no longer due for a reminder. Refresh progress.');
 const first=row.name?.trim().split(/\s+/)[0]||'there';
 const detail='Hi '+first+', '+(row.count?'you’ve finished '+row.count+' of '+row.lessons.length+' lessons in ':'your next step is waiting in ')+row.title+'. '+row.label+' when you have a few minutes. Your progress is saved.';
 const notice={id:randomUUID(),email:row.email,tab:'learning',title:'Ready for your next step?',detail,
   date:new Date(now).toISOString(),link:'/workspace/learning?course='+encodeURIComponent(row.id),actionable:false,
   recordKind:'study-reminder',recordId:row.id,step:row.next};
 data.notifications.push(notice);
 return {reminded:now};
}
