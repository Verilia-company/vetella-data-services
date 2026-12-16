import {profileMatch,capacity} from './task-plan.js';
import {chooseCourse,slots} from './promotion-rules.js';
import {courses,orders,money,owns} from './commerce.js';
import {readLocal,progressKey,getSession} from './contributor-state.js';
import {coursePath,esc} from './course-view.mjs';
import {wallet,coursePoints} from './learning-points.js';
import {learningPath,alignedProgress} from './course-progress.js';
import {profile,canStart,tasks,startedTasks,entries} from './workspace-data.js';
import {api} from './workspace-cloud.js';
import {priceSeen} from './price-exposure.js';

const day=()=>new Date(Date.now()+10800000).toISOString().slice(0,10);
function storage(key,value){
  try{
    if(value!==undefined)localStorage.setItem(key,String(value));
    return Number(localStorage.getItem(key))||0;
  }catch{return 0;}
}
const seen=new Set();
function frequency(id){
  return 'academy:feature:'+day()+':'+id;
}
function context(slot,id,user){
  const person=user?profile(user.email)||{}:{};
  const exclude=[...readLocal('courseCertificates',[]).map(c=>c.course)];
  if(slot==='completion')exclude.push(id);
  const required=[];
  let related='';
  if(['overview','tasks','detail','earnings','submissions'].includes(slot)){
    const started=startedTasks(user.email);
    const revisions=entries().filter(e=>['Rejected','Revision requested'].includes(e.status)).map(e=>e.task);
    for(const task of tasks()){
      if(!canStart(task,user.email)||slot==='detail'&&task.id!==id||slot==='submissions'&&!revisions.includes(task.id))continue;
      if(!profileMatch(task.rules||{},person).eligible||capacity(task))continue;
      if(task.submissionsClose&&task.submissionsClose.slice(0,10)<day())continue;
      if(slot==='detail'||slot==='submissions')related+=' '+task.skill+' '+task.title;
      if(!started.includes(task.id))for(const req of task.requirements??[task.requirement]){
        if(req?.startsWith('course:'))required.push(req.slice(7));
      }
    }
  }
  if(slot==='services'){
    const service=location.pathname.split('/').pop();
    related=({'language-qa':'language text translation','voice-production':'speech voice audio','dataset-validation':'quality assurance','document-data':'document OCR','services':'annotation'})[service]||service.replace(/-/g,' ');
  }
  if(slot==='completion'){
    const last=courses().find(c=>c.id===id);
    related=id==='foundations'?'annotation':id==='annotation'?'quality governance':last?.category;
  }
  return {slot,person,required,related,exclude,day:day()};
}
export function mountPromotion(root,slot,id=''){
  const user=getSession();
  if(!root||!Object.hasOwn(slots,slot)||user&&(user.role!=='contributor'||user.paused))return;
  const ctx=context(slot,id,user);
  const email=user?.email;
  let progress=readLocal(progressKey(),{});
  if(!user)try{progress=JSON.parse(localStorage.getItem(progressKey()))||{};}catch{}
  const list=courses().filter(c=>ctx.required.includes(c.id)||(
    storage('academy:hide:'+c.id)<Date.now()&&
    (seen.has(slot+':'+c.id)||storage(frequency(c.id))<(c.promotion?.limit||1))
  )).map(c=>{
    const raw=progress[c.id];
    const path=raw&&learningPath(alignedProgress(raw,c),c);
    const retry=Boolean(path?.next.startsWith('quiz-')&&raw.quizResults?.[path.next.slice(5)]);
    return {...c,retry,started:Boolean(path?.done||raw?.work||Object.keys(raw?.quizResults||{}).length||owns(email,c.id)),complete:Boolean(path&&path.done===path.max),
      pending:orders().some(o=>o.email===email&&o.course===c.id&&o.status==='pending')};
  });
  if(slot==='detail'&&!ctx.required.length&&!ctx.related)return;
  const pick=chooseCourse(list,ctx);
  if(!pick)return;
  const {course:c,needed,featured,affinity}=pick;
  const points=wallet(email,readLocal('learningRewards',[]),orders()).available;
  const gap=Math.max(0,coursePoints(c.price)-points);
  const label=slot==='community'?'Pinned course':needed?'Required training':c.retry?'Practise before your next attempt':c.started?'Pick up where you left off':slot==='completion'?'Keep learning':
    slot==='services'?'Learn this skill':slot==='submissions'?'Practise this skill':featured?'Featured course':affinity?'Based on your skills':'Vetella Academy';
  const button=c.started?'Continue learning':!needed&&c.promotion?.cta||(!c.price?'Start free course':gap?'Explore course':'Use learning points');
  const cost=c.unassigned?c.testRange:c.started?'Enrolled':!c.price?'Free':money(c.price)+' · '+(gap?points?gap+' more points needed':coursePoints(c.price)+' learning points to unlock':'Enough points to unlock');
  const url=new URL(coursePath(c.id),location.origin);
  const artwork=!needed&&c.promotion?.art;
  url.searchParams.set('placement',slot);
  root.innerHTML=`<aside class="academy-pick" aria-label="Course recommendation">
    <div class="pick-icon">${artwork?'<img src="'+esc(artwork)+'" alt="">':'<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="m2 9 10-5 10 5-10 5Z M6 11v6q6 5 12 0v-6M22 9v8"/></svg>'}</div>
    <div class="pick-info"><span>${esc(label)}</span><h3>${esc(c.title)}</h3>
    ${!needed&&c.promotion?.headline?'<p>'+esc(c.promotion.headline)+'</p>':''}
    <p>${esc(cost)} · ${c.lessons} lessons</p></div>
    <a href="${esc(url.pathname+url.search)}">${esc(button)} <span aria-hidden="true">→</span></a>
    ${needed?'':'<button type="button" aria-label="Hide this recommendation for a week">×</button>'}
  </aside>`;
  const track=event=>{
    if(ctx.person.analyticsOptIn===true)api('promotion-event',{event,slot,id:c.id}).catch(()=>{});
  };
  const key=slot+':'+c.id;
  const observe=()=>{
    if(seen.has(key))return;
    seen.add(key);
    storage(frequency(c.id),storage(frequency(c.id))+1);
    track('viewed');
    if(!c.unassigned&&!c.started&&c.price)priceSeen([c.id],'promotion');
  };
  if(!('IntersectionObserver' in window)){root.replaceChildren();return;}
  const observer=new IntersectionObserver(([entry])=>{
    if(entry.intersectionRatio>=.5){observe();observer.disconnect();}
  },{threshold:.5});
  observer.observe(root.firstElementChild);
  root.querySelector('a').onclick=()=>{observe();track('clicked');};
  const close=root.querySelector('button');
  if(close)close.onclick=()=>{
    storage('academy:hide:'+c.id,Date.now()+7*86400000);
    track('dismissed');observer.disconnect();root.replaceChildren();
  };
  return ()=>observer.disconnect();
}
