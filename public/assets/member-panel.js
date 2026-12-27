import {getSession,readLocal} from './contributor-state.js';
import {esc,dateLabel} from './workspace-ui.js';
import {completion} from './profile-options.js';
import {track} from './tracks.js';
import {taskCurrency,taskMoney} from './task-terms.js';
import {courses} from './commerce.js';
import {alignedProgress} from './course-progress.js';

const person=email=>readLocal('vetella-test-profiles',[]).find(p=>p.email===email);
export function memberButton(email){
 const p=getSession()?.role==='admin'&&person(email);
 return p?'<button type="button" style="color:inherit;text-align:left;min-height:40px;font-weight:700;text-decoration:underline;text-underline-offset:4px;overflow-wrap:anywhere" data-member="'+esc(email)+'">'+esc(p.name||email)+' · View profile</button>':'';
}
const section=(title,rows,open=false)=>'<details '+(open?'open':'')+'><summary>'+title+'</summary>'+
 (rows.length?rows.map(([k,v])=>'<p><strong>'+esc(k)+'</strong><br>'+esc(v||'—')+'</p>').join(''):'<p>No records yet.</p>')+'</details>';
const join=values=>values.filter(Boolean).join(' · ');
export function memberCard(email){
 if(getSession()?.role!=='admin')return '';
 const p=person(email);
 if(!p)return '';
 const own=key=>readLocal(key,[]).filter(x=>x.email===email);
 const task=id=>readLocal('vetella-test-tasks',[]).find(t=>t.id===id)?.title||id;
 const paused=readLocal('vetella-paused-users',[]).includes(email);
 const submissions=own('vetella-task-submissions'),approved=submissions.filter(x=>x.status==='Approved');
 const progress=readLocal('vetella-academy-progress-v1:'+email,{});
 const work=own('projectRegistrations'),started=readLocal('vetella-test-started:'+email,[]);
 const info=completion(p);
 const catalog=courses(true);
 return '<div class="mp-body"><small>Admin view · '+esc(p.role)+(paused?' · Paused':'')+'</small><h2>'+esc(p.name||email)+'</h2><p>'+esc(join([p.skill,p.city,p.region,p.country]))+'</p>'+
 (p.role==='contributor'?'<p>'+info.percent+'% complete · '+submissions.length+' submissions · '+approved.length+' approved</p>':'')+
 (paused||email===getSession().email?'':'<button class="mp-main" data-start>Private chat</button>')+
 section('Profile & contact',[
 ['Contact',join([email,p.phone,p.contact])],['Organisation',join([p.organisation,p.jobTitle])],
 ['Languages',p.languageRows?.map(x=>join([x.name,x.proficiency])).join(', ')||p.languages],
 ['Skills',p.skillRows?.map(x=>join([x.name,x.level,x.paid&&'Paid work '+x.paid])).join(', ')||p.skill],
 ['Background',join([p.education,p.institution,p.industry,p.occupation,p.experience])],
 ['Equipment',join([p.devices,p.systems,p.connection,p.camera&&'Camera '+p.camera,p.microphone&&'Mic '+p.microphone,p.quiet&&'Quiet room '+p.quiet])],
 ['Availability',join([p.availability,p.hours,p.days,p.shifts,p.start])],
 ['Outstanding sections',p.role==='contributor'&&info.sections.filter(s=>!s.done).map(s=>s.title).join(', ')]
 ].filter(([,v])=>v),true)+
 section('Projects & applications',[
 ...readLocal('vetella-projects-v1',[]).filter(x=>x.owner===email).map(x=>[x.title,x.status]),
 ...work.map(x=>[task(x.task),x.withdrawn?'Withdrawn':join([x.status,(x.signatures?.length||0)+'/2 signed',x.guidelinesAt&&'Guidelines read',dateLabel(x.lastActivityAt)])]),
 ...started.filter(id=>!work.some(x=>x.task===id)).map(id=>[task(id),'Joined']),
 ...own('taskEligibility').map(x=>[task(x.task),'Application · '+x.status]),
 ...own('taskUpdates').map(x=>[task(x.task),x.status])])+
 section('Reviews & feedback',submissions.map(x=>[x.title,join([x.status,dateLabel(x.date),x.feedback])]))+
 section('Tracks & assessments',[
 ...own('trackMembers').map(x=>[track(x.track)?.title||x.track,'Joined '+dateLabel(x.joined)]),
 ...own('trackSamples').map(x=>[track(x.track)?.title||x.track,join([x.status,x.outOf&&x.score+'/'+x.outOf,x.feedback])]),
 ...own('vetella-competency-reviews-v1').map(x=>[x.title,x.status])])+
 section('Academy & orders',[
 ...Object.entries(progress).map(([id,r])=>{const c=catalog.find(x=>x.id===id);return [c?.title||id,c?alignedProgress(r,c).lessons.length+'/'+c.lessons+' lessons completed':'Course archived']}),
 ...own('vetella-course-orders').map(o=>[o.title||o.course,join([o.status,dateLabel(o.date)])])])+
 '<div data-awards><small>Checking certificates…</small></div>'+
 section('Referrals',[
 ...readLocal('referrals',[]).filter(x=>x.referrer===email).map(x=>[x.title,dateLabel(x.date)||'Referred']),
 ...readLocal('referralRewards',[]).filter(x=>x.referrer===email).map(x=>[x.title,taskMoney(x.reward,taskCurrency(x))+(x.paidAt?' paid':' due')])])+
 section('Earnings',[
 ...(p.payout?[['Preferred method',p.payout]]:[]),
 ...approved.map(x=>[x.title,taskMoney(x.reward||0,taskCurrency(x))+(x.paidAt?' paid · '+dateLabel(x.paidAt):' awaiting payout')])])+'</div>';
}
const stamp=value=>new Date(value).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
export function installMessages(app,api){
 let panel,version=0,timer;
 function show(title,markup){
   clearInterval(timer);
   if(!panel?.open){
     panel=document.createElement('dialog');
     panel.className='mp';
     document.body.append(panel);
     panel.addEventListener('close',e=>{e.target.remove();if(panel===e.target){clearInterval(timer);version++}});
     panel.showModal();
   }
   panel.setAttribute('aria-label',title);
   panel.innerHTML=`<style>
    dialog.mp{margin:auto;padding:0;width:min(94vw,520px);max-height:90dvh;border:0;border-radius:20px;color:#132443;background:#fff;font:16px/1.5 system-ui;overflow-wrap:anywhere;overscroll-behavior:contain}
    .mp::backdrop{background:#07193799}.mp header{position:sticky;top:0;background:#193b91;color:white;display:flex;align-items:center;justify-content:space-between;padding:8px 16px;font-weight:700}
    .mp button,.mp summary{cursor:pointer;font-weight:650;padding:10px 4px;min-height:44px}.mp button{color:inherit}
    .mp .mp-body{padding:16px}.mp h2{font-size:22px;font-weight:750}.mp p{margin:6px 0 12px}.mp details,.mp .mp-row{border-top:1px solid #dce3ef;margin-top:8px}
    .mp .mp-main{background:#c9f568;color:#10214a;border-radius:14px;width:100%}.mp .mp-row{text-align:left;width:100%}
    .mp small{display:block;font-size:13px;color:#475875}.mp textarea{display:block;background:white;color:#132443;border:1px solid #8393b0;border-radius:12px;padding:10px;margin:8px 0;width:100%}
    .mp [role=log]{max-height:40dvh;overflow:auto;min-height:80px}.mp [role=log] p{background:#edf2fa;padding:10px 14px;max-width:88%;border-radius:15px;white-space:pre-wrap;width:fit-content}
    .mp [role=log] .mine{margin-left:auto;background:#dcf4b6}.mp button:disabled{opacity:.55}
    </style><header>${esc(title)}<button aria-label="Close" type="button">Close</button></header>`+markup;
   panel.scrollTop=0;
   panel.querySelector('header button').onclick=()=>panel.close();
   panel.querySelector('header button').focus();
   return ++version;
 }
 function profile(email){
   const html=memberCard(email);
   if(!html)return;
   show('Member profile',html);
   const awards=panel.querySelector('[data-awards]');
   api('member-awards',{member:email}).then(r=>{
     awards.innerHTML=section('Certificates',r.awards.map(a=>[a.title,dateLabel(a.date)]));
   }).catch(()=>{awards.textContent='Could not load certificates.'});
   const start=panel.querySelector('[data-start]');
   if(start)start.onclick=()=>open({member:email});
 }
 async function open(target={}){
   const load=show('Private messages','<p class="mp-body">Loading…</p>');
   let data;
   try{data=await api('direct',target)}
   catch(e){if(load===version)panel.querySelector('p').textContent=e.message;return}
   if(load!==version||!panel.open)return;
   if(data.threads){
     show('Private messages','<div class="mp-body">'+(data.threads.length?data.threads.map(t=>'<button class="mp-row" data-thread="'+esc(t.thread)+'">'+esc(t.name)+'<small>'+esc(join([t.member,stamp(t.date)]))+'</small></button>').join(''):'No private conversations yet.')+'</div>');
     panel.querySelectorAll('[data-thread]').forEach(b=>b.onclick=()=>open({thread:b.dataset.thread}));
     return;
   }
   const current=show('Private chat',`<div class="mp-body"><button data-list>‹ Messages</button>
    ${data.member?memberButton(data.member):'<h2>'+esc(data.name)+'</h2>'}
    <small>${esc(data.member||'Vetella administrator')}</small>
    <div role="log" aria-label="Messages"></div><form><textarea required maxlength="2000" rows="2" aria-label="Message" placeholder="Write a private message"></textarea>
    <small>Also sent by email. Push alerts hide message text. Avoid sensitive details.</small>
    <div role="status"></div><button class="mp-main">Send message</button></form></div>`);
   const log=panel.querySelector('[role=log]'),form=panel.querySelector('form'),field=form.querySelector('textarea'),status=form.querySelector('[role=status]');
   panel.querySelector('[data-list]').onclick=()=>open();
   const card=panel.querySelector('[data-member]');
   if(card)card.onclick=()=>profile(data.member);
   let last,requestId,busy=false,reading=false;
   function draw(next){
     if(current!==version||!panel.open)return;
     if(next.thread)target={thread:next.thread};
     if(last===next.messages.at(-1)?.id&&log.children.length)return;
     const bottom=!last||busy||log.scrollHeight-log.scrollTop-log.clientHeight<60;
     last=next.messages.at(-1)?.id;
     log.innerHTML=next.messages.map(m=>'<p class="'+(m.mine?'mine':'')+'">'+esc(m.text)+'<small>'+esc(stamp(m.date))+'</small></p>').join('')||'<small>Start a conversation with '+esc(data.name)+'.</small>';
     if(bottom)log.scrollTop=log.scrollHeight;
   }
   draw(data);
   field.oninput=()=>{requestId=null};
   form.onsubmit=async e=>{
     e.preventDefault();
     if(busy||!field.value.trim())return;
     busy=true;field.disabled=form.querySelector('button').disabled=true;status.textContent='Sending…';
     requestId??=crypto.randomUUID();
     try{
       draw(await api('direct-send',{...target,text:field.value,requestId}));
       field.value='';requestId=null;status.textContent='Sent in chat';
     }catch(error){status.textContent=error.message}
     finally{busy=false;field.disabled=form.querySelector('button').disabled=false;field.focus()}
   };
   timer=setInterval(async()=>{
     if(busy||reading||document.hidden||!panel.open)return;
     reading=true;
     const before=last;
     try{const next=await api('direct',target);if(!busy&&last===before)draw(next)}
     catch{if(!busy)status.textContent='Couldn’t refresh. Retrying…'}
     finally{reading=false}
   },20000);
 }
 app.addEventListener('click',e=>{
   const member=e.target.closest('[data-member]');
   if(member)profile(member.dataset.member);
   if(e.target.closest('[data-direct-inbox]'))open();
 });
 return thread=>open({thread});
}
