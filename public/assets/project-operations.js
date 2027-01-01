import {mountTrainplex,plexCard,plexFields,plexStage,plexStyles,plexToggle,plexUploads,stages as plexStages} from './trainplex-roster.js';
import {dealPairs,eatDay,needsAdmin,shiftDay,splitPlan,starterBatch,teamStyles,teamViews} from './project-team.js';
const html=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=t=>t?new Date(t).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Africa/Kampala'})+' EAT':'';
export const money=(minor,currency)=>new Intl.NumberFormat('en-US',{style:'currency',currency,currencyDisplay:currency==='USD'?'symbol':'code',maximumFractionDigits:currency==='USD'?2:0}).format(minor/(currency==='USD'?100:1));
const icons={
 earnings:'M3 6h17v14H3zM3 6l13-3v3m4 5h-6v4h6',
 back:'M20 12H4m7-7-7 7 7 7',phone:'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',mail:'M3 5h18v14H3zM3 6l9 7 9-7', next:'m9 6 6 6-6 6', add:'M5 12h14M12 5v14',
 chat:'M4 4h16v13H9l-5 4zM8 9h8m-8 4h5',queue:'M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1',
 team:'M15 21v-2a6 6 0 0 0-12 0v2M9 4a4 4 0 1 0 .01 0M16 5a4 4 0 0 1 0 7m2 3q4 1 4 6',
 report:'M5 3h14v18H5zM9 8h6M9 12h6M9 16h4',feedback:'M4 4h16v13H9l-5 4zM8 10.5l2.5 2.5L16 7.5',edit:'M4 16 16 4l4 4L8 20H4zM13 7l4 4',
 trophy:'M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4m10-4h3a3 3 0 0 1-3 4m-5 4v4m-4 2h8',flame:'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2 1-4 3-5 0 2 1 3 2 3 1-3-1-5 1-9',
 moon:'M20 14a8 8 0 1 1-9-11 7 7 0 0 0 9 11',clock:'M12 3a9 9 0 1 0 .01 0M12 7v5l3 2',spark:'M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z',check:'M5 12l5 5 9-10',
 refresh:'M20 10a8 8 0 1 0-1 7M20 4v6h-6',send:'M3 3l18 9-18 9 4-9zM7 12h14'
};
const icon=k=>icons[k]?'<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[k]+'"/></svg>':'';
const btn=(label,action,key='',style='',symbol='')=>'<button type="button" class="'+style+'" data-act="'+action+'" data-key="'+html(key)+'">'+icon(symbol)+html(label)+'</button>';
const field=(label,key,val='',more='')=>'<label>'+label+'<input name="'+key+'" value="'+html(val)+'" '+more+'></label>';
const area=(label,key,val='',max=1200)=>'<label>'+label+'<textarea required name="'+key+'" maxlength="'+max+'" rows="3">'+html(val)+'</textarea></label>';
const option=(key,label,selected)=>'<option value="'+html(key)+'" '+(key===selected?'selected':'')+'>'+html(label)+'</option>';
const submit=(label,symbol)=>'<button class="primary">'+icon(symbol)+label+'</button>';
const blank=t=>'<p class="empty">'+html(t)+'</p>';
const roleName={follow:'Follow-up admin',project:'Project admin',super:'CEO · Super admin'};
const issue=p=>['Revision requested','Blocked','Screening · Declined'].includes(p.stage);
const failed=p=>['Revision requested','Screening · Declined'].includes(p.stage);
const open=p=>!p.approved&&!p.withdrawn;
const reply=p=>p.lastReply&&(!p.lastSent||Date.parse(p.lastReply)>Date.parse(p.lastSent));
const ratio=(a,b)=>b?Math.round(100*a/b)+'%':'—';
export function metrics(people){
 const n=people.length;
 const success=people.filter(p=>p.approved&&!p.withdrawn).length;
 const rejected=people.filter(p=>failed(p)&&!p.withdrawn).length;
 return {n,success,rejected,rate:ratio(success,n),failure:ratio(rejected,n)};
}
const styles=`
:host{display:block;background:#f4f7fc;color:#122846;min-height:100dvh;font:15px/1.45 system-ui,sans-serif;--blue:#174fd2;--soft:#eaf1ff;--line:#dfe7f2;--quiet:#526780;--panel:white;color-scheme:light}
*{box-sizing:border-box}main{margin:auto;max-width:1100px;padding:22px 24px 70px;overflow-wrap:anywhere}h1,h2,h3,p,ul{margin:0}h1{font-size:clamp(24px,4vw,34px);letter-spacing:-.035em;line-height:1.2}h2{font-size:19px;letter-spacing:-.02em}h3{font-size:16px}small,.sub{color:var(--quiet);font-size:13px}small{display:block}a,button{display:inline-flex;align-items:center;justify-content:center;gap:7px;font:inherit;font-weight:650;font-size:14px;cursor:pointer;color:var(--blue);text-decoration:none;border-radius:11px;border:1px solid var(--line);padding:9px 14px;min-height:43px;background:var(--panel)}button:hover,a:hover,.active{background:var(--soft);border-color:#abc6ff}button:disabled{opacity:.6;cursor:wait}button.primary{background:var(--blue);border-color:transparent;color:white}button.primary:hover{background:#113b9d}.flat{background:none;border:none;padding-inline:4px}.danger{color:#9c372b}svg{flex:none}
header,.row,.bar,.tabs,.actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap}header,.bar,.row{justify-content:space-between}header{margin-bottom:18px}.bar{margin:16px 0}.grow{flex:1;min-width:0}.row{padding:16px 0;border-bottom:1px solid var(--line)}.row:last-child{border:none}.row strong{display:block}.panel,.stats{background:var(--panel);border-radius:20px;border:1px solid var(--line);padding:20px;margin:14px 0}.panel>h2{margin-bottom:12px}.hero{background:linear-gradient(108deg,#102a59,#164cc1);border-radius:22px;color:white;padding:23px;display:grid;gap:13px}.hero small{color:#dce8ff;font-weight:600}.hero select{background:#fff;color:#142b52;font-size:16px;font-weight:650;max-width:100%}.hero .bar{margin:0}.hero button{color:#123f97}
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}.stat b{font-size:26px;font-variant-numeric:tabular-nums;display:block;letter-spacing:-.04em}.tabs{gap:6px;margin:18px 0}.tabs button{flex:auto;padding:8px 12px}.tabs .active{background:#163c85;color:white}.tag{font-size:12px;padding:5px 10px;border-radius:20px;background:var(--soft);color:#1c50b0;font-weight:650;display:inline-block}.warn{background:#fff1db;color:#914500}.good{color:#10624b;background:#dff7ed}.empty{padding:26px 10px;text-align:center;color:var(--quiet)}
input,select,textarea{width:100%;min-width:0;max-width:100%;font:inherit;border:1px solid #cbd7e7;border-radius:10px;padding:11px 12px;color:inherit;background:var(--panel);font-weight:400}textarea{resize:vertical}label,form,.stack{display:grid;gap:7px;min-width:0}label{font-weight:600;font-size:14px}form,.stack{gap:15px}form button{justify-self:start}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.grid>.panel{margin-top:0}.filters{display:grid;grid-template-columns:2fr 1fr 1fr;gap:10px}.person{width:100%;text-align:left;justify-content:flex-start;color:inherit;gap:14px;padding:14px 7px;border:0;border-bottom:1px solid var(--line);border-radius:0;font-weight:400}.person strong{font-size:15px}.avatar{display:grid;place-items:center;flex:none;width:40px;height:40px;border-radius:50%;background:#e9f0fe;color:#144aaf;font-weight:700}.notice{position:sticky;top:8px;z-index:3;background:#102953;color:#fff;padding:13px 16px;border-radius:12px;box-shadow:0 6px 20px #163e751a}.notice:empty{display:none}.thread{max-height:50dvh;overflow:auto;display:flex;flex-direction:column;gap:10px;margin-bottom:16px}.bubble{align-self:flex-start;max-width:88%;background:#f1f4fa;padding:12px 16px;border-radius:15px 15px 15px 2px;white-space:pre-wrap}.mine{align-self:flex-end;background:var(--soft);border-radius:15px 15px 2px 15px}.bubble small{margin:3px 0}.bubble .flat{min-height:30px;padding:0;font-size:12px}.note{white-space:pre-wrap}.barline{height:6px;background:#e4ecfa;border-radius:6px;margin-top:8px;overflow:hidden}.barline i{background:#2764e1;display:block;height:100%}summary{cursor:pointer;font-weight:650}.hint{margin-top:8px}*:focus-visible{outline:3px solid #438aff;outline-offset:2px}
.matches .picked-row{background:#eef4ff}.matches{display:grid;border:1px solid var(--line);border-radius:12px;overflow:hidden}.matches:empty{display:none}.matches .person{border-bottom:1px solid var(--line)}.matches .person:last-child{border:none}.matches p{padding:14px;color:var(--quiet)}.picked{display:flex;align-items:center;gap:12px;flex-wrap:wrap;background:var(--soft);border-radius:12px;padding:10px 12px}.invite-row .actions{gap:8px}
.income{width:100%;justify-content:flex-start;text-align:left;padding:14px;color:#123878;border-color:#bcd3ff;gap:12px}.income strong{font-size:16px}.income-stats .stat b{font-size:clamp(16px,2vw,22px);overflow-wrap:anywhere}.split{border-radius:10px;background:#184bc5;height:10px;overflow:hidden}.split i{display:block;width:30%;height:100%;background:#27b8ab}

@media(max-width:650px){main{padding:12px 12px 60px}.panel,.hero,.stats{padding:15px;border-radius:16px}.stats,.grid{grid-template-columns:1fr 1fr}.grid{grid-template-columns:minmax(0,1fr)}.filters{grid-template-columns:1fr 1fr}.filters input{grid-column:1/-1}.tabs button{font-size:13px;padding:7px 10px}.person{display:grid;grid-template-columns:1fr auto;gap:6px}.person .avatar{display:none}.person .tag{grid-column:1;justify-self:start}.person svg{grid-column:2;grid-row:1/3}.actions button{flex:auto}.row .grow{flex-basis:100%}input,select,textarea{font-size:16px}.hero .bar{gap:6px}.bar{gap:10px}.stat b{font-size:23px}}
`+teamStyles+plexStyles;
export function mountOperations(node,call,{account=''}={}){
 const root=node.shadowRoot||node.attachShadow({mode:'open'});
 root.innerHTML='<style>'+styles+'</style><main><header><a class="flat" href="/workspace">'+icon('back')+' Workspace</a>'+btn('Refresh','refresh','','flat','refresh')+'</header><div role="status" class="notice"></div><div id="body">Opening project operations…</div></main>';
 const $=q=>root.querySelector(q),body=$('#body');
 const query=new URLSearchParams(location.search);
 const views=['trainplex','queue','assign','feedback','reports','earnings','team','chat','edit','create'];
 // The open project, tab, person and list filters live in the address, so a refresh reopens the same view.
 let index,project,data,person=query.get('person'),admin=query.get('admin'),
  day=/^\d{4}-\d{2}-\d{2}$/.test(query.get('day')||'')&&query.get('day')<=eatDay()?query.get('day'):eatDay(),
  days={},source='',picked=new Set(),counts=null,edited=false,used=Date.now(),
  tab=views.includes(query.get('tab'))?query.get('tab'):query.has('earnings')?'earnings':query.has('team')?'team':'queue',
  inbox=query.has('inbox'),busy=false,closed=false;
 let search=query.get('q')||'',filter=query.get('filter')||'',owner=query.get('batch')||'',timer,noticeTimer,chosen=null,found=[],lookup,lookupTimer,addressPending=null,typedPick=null;
 const isLead=()=>!inbox&&project?.role!=='follow';
 const view=teamViews({html,icon,btn,option});
 const standing=()=>data.standing||{};
 const admins=()=>standing().admins||[];
 const team=()=>data.team.filter(t=>t.role==='follow'&&t.active);
 const name=id=>data.team.find(t=>t.id===id)?.name||data.people.find(p=>p.id===id)?.name||(id===index.me?'You':id?'Former staff or member':'Automatic');
 const reportFor=p=>data.reports.find(r=>r.member===p.id&&r.agent===p.agent);
 const request=(op,extras={})=>call({op,project:project?.id,...extras});
 // A short-lived copy of what this account last loaded, kept for this browser tab only.
 // A refresh within two minutes reuses it; saving anything or pressing Refresh reloads from the database.
 const cacheKey=account?'vetella-ops:v1:'+account.toLowerCase():'',cacheAge=120000;
 function cached(name){
   if(!cacheKey)return null;
   try{const entry=JSON.parse(sessionStorage.getItem(cacheKey)||'{}')[name];return entry&&Date.now()-entry.at<cacheAge?entry.data:null;}catch{return null;}
 }
 function keep(name,value){
   if(!cacheKey)return;
   try{
     const all=JSON.parse(sessionStorage.getItem(cacheKey)||'{}');
     for(const k of Object.keys(all))if(Date.now()-all[k].at>=cacheAge)delete all[k];
     all[name]={at:Date.now(),data:value};
     sessionStorage.setItem(cacheKey,JSON.stringify(all));
   }catch{try{sessionStorage.removeItem(cacheKey);}catch{}}
 }
 async function fetchIndex(reuse){
   const saved=reuse&&cached('index');if(saved)return saved;
   const fresh=await call({op:'index'});keep('index',fresh);return fresh;
 }
 async function fetchProject(reuse){
   const name='read:'+project.id,saved=reuse&&cached(name);if(saved)return saved;
   const fresh=await request('read');keep(name,fresh);return fresh;
 }
 function notify(message){clearTimeout(noticeTimer);$('.notice').textContent=message;if(message)noticeTimer=setTimeout(()=>$('.notice').textContent='',7000);}
 async function run(fn){
   if(busy||closed)return;
   busy=true;
   try{await fn();}
   catch(e){
     if(e.status===403||e.status===401||!index)body.innerHTML=blank('No workspace data available.')+btn('Reload','refresh');
     notify(e.message||'Please retry.');
   }finally{busy=false;}
 }
 async function load(id=project?.id,reuse=false){
   index=await fetchIndex(reuse);
   const waiting=index.invitations||[];
   if(waiting.length&&(query.has('invite')||!index.projects.length&&!index.threads.length)){project=null;body.innerHTML=invitations(true);return;}
   if(!index.projects.length&&index.threads.length)inbox=true;
   const options=inbox?index.threads:index.projects;
   project=options.find(t=>t.id===id)||options[0];
   if(!project){body.innerHTML=blank(query.has('invite')?'This invitation is no longer open. It may have been cancelled or already answered.':inbox?'No private conversations yet.':'No project access assigned to your account.');return;}
   if(inbox)tab='chat';
   else{
     data=await fetchProject(reuse);
     if(tab==='trainplex'&&project.id!=='true-face-2026')tab='queue';
     if(!isLead()&&!['queue','feedback','reports','earnings'].includes(tab))tab='queue';
     if(person&&!data.people.some(p=>p.id===person))person=null;
     if(admin&&!adminRow())admin=null;
     counts=null;edited=false;picked=new Set([...picked].filter(id=>pool().some(p=>p.id===id)));
   }
   if(!closed)await render();
 }
 function remember(){
   if(!project)return;
   const next=new URLSearchParams();
   if(inbox)next.set('inbox','1');
   if(query.has('invite'))next.set('invite',query.get('invite'));
   next.set('project',project.id);
   if(!inbox&&tab!=='queue')next.set('tab',tab);
   if(person)next.set('person',person);
   if(admin&&!inbox&&!person){next.set('admin',admin);if(day!==eatDay())next.set('day',day);}
   if(owner)next.set('batch',owner);
   if(filter)next.set('filter',filter);
   if(search)next.set('q',search);
   const url=location.pathname+'?'+next;
   if(url!==location.pathname+location.search)history.replaceState(history.state,'',url);
 }
 const adminRow=()=>isLead()?admins().find(a=>a.uid===admin):standing().me?.uid===admin?standing().me:null;
 // People the Assign tab is sharing out: new sign-ups, or those an admin has never contacted.
 const pool=()=>{const untouched=new Set(admins().find(a=>a.uid===source)?.untouched);return data.people.filter(p=>source?untouched.has(p.id):needsAdmin(p));};
 const chosenPeople=()=>pool().filter(p=>!picked.size||picked.has(p.id));
 const plan=()=>counts??=splitPlan(chosenPeople().length,admins().filter(a=>a.uid!==source)).counts;
 async function showDay(){
   const key=project.id+day,el=$('#dayreport');
   if(!el||days[key]&&day!==eatDay()&&el.dataset.key===key)return;
   const report=await request('day',{day}).catch(()=>null);
   if(!report){if($('#dayreport')&&!days[key])$('#dayreport').innerHTML=blank('This day could not be loaded. Press Refresh.');return;}
   days[key]=report;
   if($('#dayreport')&&project.id+day===key){$('#dayreport').innerHTML=admin?view.dayPeople({admin:adminRow(),rules:standing().rules,day,report}):view.dayTeam({admins:admins(),rules:standing().rules,day,report});$('#dayreport').dataset.key=key;}
 }
 const roleHelp={project:'Manage sign-ups, the follow-up team, project chat and settings for this project.',follow:'Help the contributors assigned to you finish their work and report on their progress.'};
 // Invitations waiting for this person's answer. Access starts only after Accept.
 function invitations(alone){
   const waiting=index.invitations||[];
   if(!waiting.length)return '';
   return (alone?'<div class="hero"><small>Vetella</small><h1>Project invitations</h1></div>':'')+'<section class="panel"><h2>'+(alone?'Review your invitation':'Project invitations')+'</h2>'+
     waiting.map(i=>'<article class="row invite-row"><div class="grow"><strong>'+html(i.title)+'</strong><small>'+roleName[i.role]+' · invited by '+html(i.from)+' · '+date(i.sent)+'</small><p class="hint">'+roleHelp[i.role]+'</p></div>'+
       '<div class="actions">'+btn('Decline','decline-invite',i.id,'')+btn('Accept','accept-invite',i.id,'primary')+'</div></article>').join('')+'</section>';
 }
 // Search results for the CEO's name or email lookup.
 function showMatches(){
   const el=$('#matches');if(!el)return;
   const typed=$('#who')?.value.trim()||'';
   typedPick=null;sendReady();
   if(typed.length<2){el.innerHTML='';return;}
   if(lookup!==typed.toLowerCase()){el.innerHTML='<p>Searching…</p>';return;}
   // A full email with no matching account can still be invited: they sign up from the email.
   const address=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed)?typed.toLowerCase():'';
   // A full email is enough to send: it is the member who uses it, or a newcomer.
   if(address)typedPick=found.find(m=>m.email===address)||{email:address,name:address,newcomer:true};
   sendReady();
   const byEmail=address&&!found.some(m=>m.email===address)?'<button type="button" class="person picked-row" data-act="pick-email" data-key="'+html(address)+'"><span class="avatar">@</span><span class="grow"><strong>Invite '+html(address)+'</strong><small>No Vetella account yet. Press Send invitation and they’ll sign up from the email.</small></span>'+
     (addressPending?'<span class="tag warn">Invited · '+roleName[addressPending]+'</span>':'')+'</button>':'';
   el.innerHTML=found.length||byEmail?found.map((m,i)=>'<button type="button" class="person" data-act="pick" data-key="'+i+'"><span class="avatar">'+html((m.name||'?')[0].toUpperCase())+'</span><span class="grow"><strong>'+html(m.name)+'</strong><small>'+html(m.email)+'</small></span>'+
       (m.current?'<span class="tag good">'+roleName[m.current]+'</span>':m.pending?'<span class="tag warn">Invited · '+roleName[m.pending]+'</span>':'')+'</button>').join('')+byEmail:
     '<p>'+(typed.includes('@')?'No account uses '+html(typed)+'. Finish typing the full email address to invite them.':'No member matches “'+html(typed)+'”. Check the spelling, or type their full email address to invite them.')+'</p>';
 }
 function sendReady(){
   const send=$('form[data-op=invite] button.primary');
   if(send)send.disabled=!(chosen||typedPick);
 }
 function findPeople(){
   clearTimeout(lookupTimer);
   const typed=$('#who')?.value.trim()||'';
   showMatches();
   if(typed.length<2)return;
   lookupTimer=setTimeout(async()=>{
     try{
       const result=await request('candidates',{query:typed});
       if(($('#who')?.value.trim()||'').toLowerCase()!==result.query)return;
       found=result.matches;addressPending=result.pending||null;lookup=result.query;showMatches();
     }catch(e){const el=$('#matches');if(el)el.innerHTML='<p>'+html(e.message||'Search is unavailable. Please retry.')+'</p>';}
   },250);
 }
 function inviteForm(){
   return '<section class="panel"><h2>Invite to this project</h2><form data-op="invite">'+
    (chosen?'<div class="picked"><span class="avatar">'+(chosen.newcomer?'@':html(chosen.name[0].toUpperCase()))+'</span><span class="grow"><strong>'+html(chosen.name)+'</strong><small>'+(chosen.newcomer?'Not on Vetella yet · they’ll sign up from the email':html(chosen.email))+'</small></span>'+btn('Change','unpick','','flat')+'</div>':
      '<label>Name or email<input id="who" autocomplete="off" maxlength="254" placeholder="Start typing a name or email" aria-describedby="matches-help"></label><div id="matches" class="matches" role="listbox" aria-label="Matching members"></div><small id="matches-help">Choose a member, or type a full email to invite someone new. They’ll get an email and access starts once they accept.</small>')+
    '<label>Project role<select name="role">'+option('follow','Follow-up admin')+option('project','Project admin')+'</select></label>'+
    '<button class="primary"'+(chosen?'':' disabled')+'>'+icon('send')+'Send invitation</button></form></section>';
 }
 function pendingInvites(){
   const rows=data.invites||[];
   const label={Pending:['Pending','warn'],Accepted:['Accepted','good'],Declined:['Declined','']};
   return '<section class="panel"><div class="bar"><h2>Pending invitations</h2><span class="tag">'+rows.filter(r=>r.status==='Pending').length+' waiting</span></div>'+
    (rows.map(r=>'<article class="row invite-row"><div class="grow"><strong>'+html(r.name)+'</strong><small>'+(r.email&&r.email!==r.name?html(r.email)+' · ':'')+roleName[r.role]+(r.status==='Pending'&&r.registered===false?' · Not signed up yet':'')+'</small><small>'+
      (r.status==='Pending'?'Emailed '+date(r.sent):r.status+' '+date(r.responded))+'</small></div><span class="tag '+label[r.status][1]+'">'+label[r.status][0]+'</span>'+
      (r.status==='Pending'?'<div class="actions">'+btn('Resend','resend',r.id,'','send')+btn('Cancel','cancel-invite',r.id,'danger')+'</div>':'')+'</article>').join('')||blank('No pending invitations. Invite someone above.'))+
    '<small class="hint">Accepted and declined invitations stay listed for 14 days.</small></section>';
 }
 function stat(label,value,hint=''){return '<div class="stat"><small>'+label+'</small><b>'+html(value)+'</b><small>'+html(hint)+'</small></div>';}
 function earningsCard(){
   const e=data.earnings;
   if(!e)return '';
   const due=e.ledger.filter(r=>!r.paid&&r.currency===e.currency).reduce((sum,r)=>sum+r.amount,0);
   return '<button class="income" type="button" data-act="tab" data-key="earnings">'+icon('earnings')+
     '<span class="grow"><strong>'+(index.super?'Team earnings':'My earnings')+'</strong><small>'+'Verified '+money(e.verified,e.currency)+' · Potential '+(e.potential==null?'—':money(e.potential,e.currency))+'</small></span>'+
     '<span><strong>'+money(due,e.currency)+'</strong><small>Due</small></span>'+icon('next')+'</button>';
 }
 function earningsView(){
   const e=data.earnings;
   if(!e)return blank('Refresh to load earnings.');
   const currency=e.currency,finance=e.finance;
   const title=index.super?'Team earnings':e.isLead?'Project lead earnings':project.role==='follow'?'My follow-up earnings':'My project earnings';
   const stats=[...new Set([currency,...e.ledger.map(r=>r.currency)])].map(cur=>{
     const rows=e.ledger.filter(r=>r.currency===cur);
     const total=rows.reduce((n,r)=>n+r.amount,0);
     const paid=rows.reduce((n,r)=>n+(r.paid?r.amount:0),0);
     return '<div class="stats income-stats">'+stat('Potential',cur===currency&&e.potential!=null?money(e.potential,cur):'—','If all active sign-ups succeed')+
       stat('Verified',money(cur===currency?e.verified:total,cur),'Based on approved work')+stat('Due',money(total-paid,cur),'Unpaid balance')+stat('Paid',money(paid,cur),'Recorded payouts')+'</div>';
   }).join('');
   const batch=metrics(data.people);
   const explanation='<p class="sub">Verified earnings include paid and unpaid work. '+money(e.estimate,currency)+' awaits client payment. The split can change until payment is confirmed.</p>';
   const progress=index.super?'':'<section class="panel"><div class="bar"><strong>'+(isLead()?'Project approvals':'My approvals')+'</strong><strong>'+batch.success+'</strong></div><div class="barline"><i style="width:'+(batch.n?batch.rate:'0%')+'"></i></div><small class="hint">'+batch.success+' of '+batch.n+' approved</small></section>';
   const splitRow=(title,pool,lead)=>'<div class="row"><div class="grow"><strong>'+title+'</strong><small>Lead · '+(pool==null?'—':money(lead,currency))+'</small><small>Follow-up team · '+(pool==null?'—':money(pool-lead,currency))+'</small></div><strong>'+(pool==null?'—':money(pool,currency))+'</strong></div>';
   const bookedLead=(e.history||[]).filter(r=>r.currency===currency).reduce((n,r)=>n+r.leadPool,0);
   const bookedPool=(e.history||[]).filter(r=>r.currency===currency).reduce((n,r)=>n+r.pool,0);
   const split=finance?splitRow('Potential',e.potential,bookedLead+Math.round((e.potential-bookedPool)*0.3))+splitRow('Verified',e.verified,bookedLead+Math.round(e.estimate*0.3)):'';
   const help='<section class="panel"><h2>How we share earnings</h2><div class="split" aria-hidden="true"><i></i></div>'+
     '<div class="bar"><strong>30% to the lead</strong><strong>70% to follow-up admins</strong></div>'+
     split+'<details class="hint"><summary>How amounts are calculated</summary><p class="sub hint">The team receives 30% of Vetella’s share in Finances. The lead receives 9% of Vetella’s share. Follow-up admins share 21% by the number of people they got approved.</p>'+
     '<p class="sub hint">Potential includes one approved set per remaining active sign-up, including revisions. It excludes withdrawals and declined applications. The forecast assumes everyone active is approved, so individual shares can move in either direction.</p>'+
     '<p class="sub hint">If you got 6 of the team’s 10 new approvals, you receive 60% of the follow-up share. Each approval counts once, in the next client payment. Having more people assigned never lowers your pay. Estimates can change until payment is confirmed. Success points are tracked separately.</p>'+
     (e.unpriced||finance?.unpriced?'<p class="sub hint">Finances excludes approved work without billing terms.</p>':'')+
     (!index.super&&project.role==='project'&&!e.isLead?'<p class="hint">Only the designated project lead receives the lead share.</p>':'')+'</details></section>';
   const leads=data.team.filter(t=>t.active&&t.role==='project');
   const controls=!finance?'':'<section class="panel stack"><h2>Project lead</h2>'+
     (leads.length?'<form data-op="lead"><label>Lead for future allocations<select name="member" required>'+option('','Select a project admin')+leads.map(t=>option(t.id,t.name||t.email,e.lead)).join('')+'</select></label>'+submit('Save lead','team')+'</form>':
       '<p>Assign a project admin in Team. A sole project admin becomes the lead automatically.</p>'+btn('Manage team','tab','team','','team'))+
     '</section><section class="panel"><h2>From Project finances</h2>'+
     '<div class="row">Vetella share after referral rewards<strong>'+money(finance.retained,currency)+'</strong></div>'+
     '<div class="row">Already confirmed<strong>'+money(finance.booked,currency)+'</strong></div>'+
     '<div class="row">Unconfirmed balance<strong>'+money(finance.available,currency)+'</strong></div>'+
     (finance.available>0?'<form data-op="quote"><p class="sub">Confirm only once the client has paid for the entire unconfirmed balance. This records a receipt and locks the split. It does not send money.</p>'+
       field('Client payment reference','reference','','minlength="3" maxlength="100" required')+submit('Preview split','earnings')+'</form>':
       '<small>No new approved balance to confirm.</small>')+'</section>';
   const receipts=!finance||!e.history?.length?'':'<section class="panel"><h2>Client payment history</h2>'+e.history.map(r=>
      '<div class="row"><div class="grow"><strong>'+html(r.reference)+'</strong><small>'+date(r.date)+' · Vetella '+money(r.net,r.currency)+' · Team '+money(r.pool,r.currency)+'</small></div>'+
      (r.held?btn('Review held '+money(r.held,r.currency),'held',r.id):'<span class="tag good">Allocated</span>')+'</div>').join('')+'</section>';
   const ledger='<section class="panel"><h2>'+(index.super?'Staff payouts':'My earnings history')+'</h2>'+
     (e.ledger.map((r,i)=>{
       const label=r.category==='lead'?'Project lead':'Follow-up · '+r.wins+' approved · '+(100*r.weight).toFixed(2)+'% of follow-up pool';
       return '<div class="row"><div class="grow"><strong>'+html(index.super?(r.name||name(r.who)):r.category==='lead'?'Project lead':'Follow-up admin')+'</strong><small>'+date(r.date)+' · '+html(label)+'</small>'+
         (r.paid?'<small>Paid '+date(r.paid)+'</small>':'')+'</div><strong>'+money(r.amount,r.currency)+'</strong>'+
         (r.paid?'<span class="tag good">Paid</span>':!r.amount?'<small>Rounded to zero</small>':index.super?btn('Record payout','settle',i):'<span class="tag warn">Due</span>')+'</div>';
     }).join('')||blank('Confirmed earnings will appear here once a client payment is recorded.'))+'</section>';
   const comparison=!finance?'':'<section class="panel"><h2>Vetella’s share</h2><div class="grid">'+stat('Potential',finance.potential==null?'—':money(finance.potential,currency),finance.active+' active sign-ups')+stat('Actual',money(finance.retained,currency),finance.approved+' verified contributors')+'</div><div class="barline"><i style="width:'+Math.min(100,100*finance.approved/Math.max(1,finance.active))+'%"></i></div><small class="hint">After contributor and referral rewards. Only approved work adds to the actual share.</small></section>';
   return comparison+'<h2>'+title+'</h2>'+stats+explanation+progress+help+controls+receipts+ledger;
 }
 async function preview(fields){
   const q=await request('quote',fields);
   const held=q.leadPool+q.followPool-q.lines.reduce((sum,r)=>sum+r.amount,0);
   if(fields.receipt&&!q.lines.length){notify('No eligible recipients yet. Check the lead, and that follow-up admins have new approvals.');return;}
   const lines=q.lines.map(r=>name(r.uid)+' ('+(r.category==='lead'?'lead':r.wins+' approved')+')  '+money(r.amount,q.currency));
   const promptText=[project.title,fields.receipt?'Allocate held funds':'Confirm full client payment · '+q.reference,
     'Vetella share  '+money(q.net,q.currency),'Team pool  '+money(q.pool,q.currency),...lines,
     ...(held?['On hold pending eligible staff  '+money(held,q.currency)]:[]),
     'Save these earnings? No money will be sent.'].join('\n');
   if(!confirm(promptText))return;
   await request(fields.receipt?'release':'book',{...fields,version:q.version});
   await load();notify('Allocation saved. No transfer was made.');
 }
 function summary(){
   const m=metrics(data.people);
   const points=data.totals.reduce((n,r)=>n+Number(r.points),0);
   const waiting=data.people.filter(p=>open(p)&&(issue(p)||reply(p)||!reportFor(p)||Date.parse(reportFor(p)?.follow_at)<=Date.now())).length;
   return (isLead()||!standing().me?'':view.momentum({...standing()}))+earningsCard()+'<div class="stats">'+stat(isLead()?'Sign-ups':'My allocations',m.n,waiting+' need attention')+
     stat('Success rate',m.rate,m.success+' approved')+stat('Failure rate',m.failure,m.rejected+' failed checks')+stat('Confirmed points',points,
     isLead()?data.people.filter(p=>open(p)&&!p.agent).length+' unassigned':'Reviewed reports')+'</div>';
 }
 function queue(){
   return '<section class="panel"><div class="bar"><h2>'+(isLead()?'Project sign-ups':'My follow-ups')+'</h2><small id="count"></small></div><div class="filters">'+
    '<input type="search" aria-label="Find contributor" placeholder="Search name, email or phone" value="'+html(search)+'">'+
    '<select aria-label="Filter by stage" id="filter">'+[['','All stages'],['attention','Needs attention'],['reply','Awaiting reply'],['issues','Blocked or failed'],['due','Due now'],['idle','Not active for 3+ days'],['help','Asked for help in a check-in'],...new Set(data.people.map(p=>p.stage))].map(v=>Array.isArray(v)?option(...v,filter):option(v,v,filter)).join('')+
     (data.plex?'<optgroup label="On TrainPlex">'+plexStages.filter(s=>data.people.some(p=>plexOf(p)===s)).map(s=>option('plex:'+s,s,filter)).join('')+'</optgroup>':'')+'</select>'+
    (isLead()?'<select aria-label="Filter by admin" id="owner">'+option('','All admins',owner)+option('none','Unassigned',owner)+team().map(t=>option(t.id,t.name,owner)).join('')+'</select>':'')+
    '</div><div id="list"></div></section><details class="panel"><summary>Where people are getting stuck</summary>'+
    '<p class="sub hint">Success counts people with approved work. Failure counts those currently declined at screening or asked to revise. Both rates use all visible sign-ups. Blocked, withdrawn and pending cases are shown separately.</p>'+
    [...new Set(data.people.map(p=>p.stage))].map(s=>{
      const n=data.people.filter(p=>p.stage===s).length;
      return '<div class="row"><div class="grow">'+html(s)+'<div class="barline"><i style="width:'+ratio(n,data.people.length)+'"></i></div></div><strong>'+n+'</strong></div>';
    }).join('')+'</details>';
 }
 function list(){
   const rows=data.people.map(p=>{
     const r=reportFor(p),due=Date.parse(r?.follow_at)<=Date.now()&&open(p);
     const flag=open(p)&&(askedHelp(p)||reply(p)||issue(p)||due||!r||['Needs help','Escalated'].includes(r.outcome));
     return {p,r,due,flag,score:askedHelp(p)?6:reply(p)?5:due?4:flag&&issue(p)?3:flag?2:open(p)?1:0};
   }).filter(({p,flag,due})=>
    (!owner||(p.agent||'none')===owner)&&(!search||(p.name+' '+p.email+' '+(p.phone||'')).toLowerCase().includes(search.toLowerCase()))&&
    (!filter||filter===p.stage||filter==='issues'&&issue(p)||filter==='reply'&&reply(p)||filter==='due'&&due||filter==='attention'&&flag||filter==='idle'&&idle(p)||filter==='help'&&askedHelp(p)||filter==='plex:'+plexOf(p))
   ).sort((a,b)=>b.score-a.score||Date.parse(b.p.activity||0)-Date.parse(a.p.activity||0));
   $('#count').textContent=rows.length+' of '+data.people.length;
   $('#list').innerHTML=rows.map(({p,r,due})=>'<button type="button" class="person" data-act="person" data-key="'+html(p.id)+'"><span class="avatar">'+html((p.name||p.email).slice(0,1).toUpperCase())+'</span><span class="grow"><strong>'+html(p.name||p.email)+'</strong><small>'+
    html([p.phone||'',isLead()?(p.agent?name(p.agent):'Unassigned'):'',askedHelp(p)?'Asked for help':reply(p)?'New reply':due?'Follow-up due':r?.outcome||'',checkinsOf(p)[0]?'Says: '+checkinsOf(p)[0].progress:'',data.plex&&!p.withdrawn?'TrainPlex: '+plexOf(p)+(data.plex[p.id]?.stage&&!['Not yet joined','Not started'].includes(plexOf(p))?', '+plexUploads(data.plex[p.id]).toLowerCase():''):'',!p.withdrawn&&p.unregistered?'Can’t see chat':'',seen(p)].filter(Boolean).join(' · '))+'</small></span><span class="tag '+(issue(p)?'warn':p.approved?'good':'')+'">'+html(p.stage)+'</span>'+icon('next')+'</button>').join('')||blank('No matching contributors.');
 }
 // When the contributor last used the platform, in words: Active now, Active 3h ago, Last active 4 days ago.
 function seen(p){
   const t=Date.parse(p.lastActive);
   if(!t)return 'No visits recorded';
   const m=Math.max(0,(Date.now()-t)/60000);
   return m<15?'Active now':m<60?'Active '+Math.round(m)+' min ago':m<1440?'Active '+Math.round(m/60)+'h ago':
     'Last active '+(m<2880?'yesterday':Math.round(m/1440)+' days ago');
 }
 const plexOf=p=>data.plex&&!p.withdrawn?plexStage(data.plex[p.id]):'';
 const idle=p=>!(Date.parse(p.lastActive)>Date.now()-3*86400000);
 // Progress check-ins the contributor sent; a help request stays open until the assigned admin reports after it.
 const checkinsOf=p=>(data.checkins||[]).filter(c=>c.member===p.id);
 function askedHelp(p){
   const c=checkinsOf(p).find(c=>c.help),r=reportFor(p);
   return !!c&&open(p)&&(!r||Date.parse(r.stamp)<Date.parse(c.created));
 }
 const size=n=>n>1048576?(n/1048576).toFixed(1)+' MB':Math.ceil(n/1024)+' KB';
 function checkinRow(c,withName){
   const p=withName&&data.people.find(x=>x.id===c.member);
   return '<article class="row"><div class="grow"><strong>'+(p?html(p.name||p.email)+' · ':'')+html(c.progress)+'</strong><small>'+date(c.created)+'</small>'+
    (c.help?'<p><span class="tag warn">Needs help · '+html(c.topic)+'</span></p>':'')+(c.note?'<p class="note">'+html(c.note)+'</p>':'')+
    (c.files.length?'<div class="actions" style="justify-content:flex-start">'+c.files.map(f=>btn(f.name+' · '+size(f.size),'checkin-file',f.id,'flat','report')).join('')+'</div>':'')+'</div>'+
    (p?btn('Open','person',p.id,'flat','next'):'')+'</article>';
 }
 function checkinPanel(p){
   const list=checkinsOf(p).slice(0,6);
   return '<section class="panel"><h2>Progress check-ins</h2><p class="sub">What '+html(first(p))+' reported in the twice-daily check-in. Screenshots are private to their follow-up admin and the project leads.</p>'+
    (list.map(c=>checkinRow(c,false)).join('')||blank('No check-ins yet.'))+'</section>';
 }
 const first=p=>String(p.name||'').trim().split(/\s+/)[0]||'This contributor';
 // Ways to reach a contributor for follow-up, from their profile.
 function contacts(p){
   const digits=(p.phone||'').replace(/\D/g,'');
   const prefers=p.contact?'<span class="tag">Prefers '+html(p.contact==='Phone call'?'phone calls':p.contact)+'</span>':'';
   return '<div class="actions">'+
    (digits?'<a data-touch="Call" href="tel:+'+digits+'">'+icon('phone')+'Call '+html(p.phone)+'</a><a data-touch="WhatsApp" href="https://wa.me/'+digits+'" target="_blank" rel="noopener">'+icon('chat')+'WhatsApp</a>':'')+
    (p.email?'<a data-touch="Email" href="mailto:'+html(p.email)+'">'+icon('mail')+'Email</a>':'')+prefers+
    (digits?'':'<small>No phone number on their profile.</small>')+'</div>';
 }
 // Counts a call or message made without the buttons above, such as from the admin's own phone.
 const outside='<label>Reached them outside the app?<select name="channel">'+option('','No, I used the buttons')+option('Call','Yes, by call')+option('WhatsApp','Yes, by WhatsApp')+option('Email','Yes, by email')+'</select></label>';
 function detail(p){
   return '<div class="bar">'+(tab==='feedback'?btn('Feedback','tab','feedback','flat','back'):btn('All sign-ups','tab','queue','flat','back'))+'<span class="tag">'+html(p.stage)+'</span></div><div class="panel stack"><div><h2>'+html(p.name)+'</h2><small>'+html(p.email)+'</small><small>'+html(seen(p))+(p.lastActive?' · '+html(date(p.lastActive)):'')+'</small></div>'+contacts(p)+'<div><strong>'+html(p.stage)+'</strong><small>'+html(date(p.activity))+'</small><p>'+html(p.help||p.note||'')+'</p></div>'+
    (isLead()&&open(p)?'<form data-op="assign"><label>Follow-up admin<select name="agent" required>'+option('','Choose an admin')+team().filter(t=>t.id!==p.id).map(t=>option(t.id,t.name,p.agent)).join('')+'</select></label>'+submit('Save assignment','team')+'</form>':'')+'</div>'+
    (data.plex&&!p.withdrawn?'<section class="panel"><h2>TrainPlex</h2>'+plexCard(data.plex[p.id],p.id)+'</section>':'')+
    (!p.withdrawn?'<div class="grid"><section class="panel"><h2>Private conversation</h2>'+
    (p.unregistered?'<p class="tag warn hint" role="note">'+html(first(p))+' hasn’t finished registering, so they can’t see chat messages yet. Call or WhatsApp them instead.</p>':'')+thread()+'</section>'+
    (!isLead()&&open(p)?'<section class="panel"><h2>Log a follow-up</h2><form data-op="report"><label>Outcome<select name="outcome">'+['Contacted','No response','Needs help','Resolved','Escalated'].map(s=>option(s,s)).join('')+'</select></label>'+
    area('What happened?','note')+outside+field('Next follow-up · local time','next','','type="datetime-local"')+submit('Save report','report')+'</form></section>':'')+'</div>':'')+checkinPanel(p)+reports(p.id);
 }
 // Contacts grouped by admin and contributor. Taps since that admin's latest report on the contributor await feedback.
 function contacted(){
   const groups=new Map();
   for(const t of data.touches||[]){
     const k=t.agent+'|'+t.member;
     if(!groups.has(k))groups.set(k,{agent:t.agent,member:t.member,touches:[]});
     groups.get(k).touches.push(t);
   }
   return [...groups.values()].map(g=>{
     const p=data.people.find(x=>x.id===g.member);
     const report=data.reports.find(r=>r.member===g.member&&r.agent===g.agent);
     const since=g.touches.filter(t=>!report||Date.parse(t.stamp)>Date.parse(report.stamp));
     const shown=since.length?since:g.touches;
     return {...g,p,report,last:g.touches[0].stamp,channels:[...new Set(shown.map(t=>t.channel))],
       waiting:since.length>0&&!!p&&open(p)};
   }).filter(g=>g.p).sort((a,b)=>b.waiting-a.waiting||Date.parse(b.last)-Date.parse(a.last));
 }
 const channelName={Call:'Call',WhatsApp:'WhatsApp',Email:'Email',Chat:'Private chat'};
 function feedback(){
   const list=contacted(),waiting=list.filter(g=>g.waiting),done=list.filter(g=>!g.waiting);
   const row=g=>{
     const p=g.p,mine=g.agent===index.me&&p.agent===index.me&&!isLead();
     return '<article class="row"><div class="grow"><strong>'+html(p.name||p.email)+'</strong><small>'+
      html(g.channels.map(c=>channelName[c]).join(', ')+' · '+date(g.last)+(isLead()?' · '+name(g.agent):''))+'</small><small>'+html(seen(p))+'</small>'+
      (g.waiting&&mine?'<form data-op="report" data-member="'+html(p.id)+'" class="stack"><label>Follow-up status<select name="outcome">'+
        ['Contacted','No response','Needs help','Resolved','Escalated'].map(s=>option(s,s)).join('')+'</select></label>'+
        area('What happened?','note')+outside+field('Next follow-up · local time','next','','type="datetime-local"')+submit('Save feedback','send')+'</form>':
       g.waiting?'<p><span class="tag warn">Awaiting feedback</span></p>':
       g.report?'<p><span class="tag '+(['Needs help','Escalated'].includes(g.report.outcome)?'warn':g.report.outcome==='Resolved'?'good':'')+'">'+html(g.report.outcome)+'</span></p><p class="note">'+html(g.report.note)+'</p><small>Feedback · '+date(g.report.stamp)+(g.report.follow_at?' · Next follow-up '+date(g.report.follow_at):'')+'</small>':
       '<small>'+html(p.withdrawn?'Withdrew':'Approved')+' · no feedback needed</small>')+
      '</div><span class="tag '+(issue(p)?'warn':p.approved?'good':'')+'">'+html(p.stage)+'</span>'+btn('Open','person',p.id,'flat','next')+'</article>';
   };
   const recent=(data.checkins||[]).filter(c=>Date.parse(c.created)>Date.now()-3*86400000&&data.people.some(p=>p.id===c.member));
   const helpNow=recent.filter(c=>c.help&&askedHelp(data.people.find(p=>p.id===c.member)));
   const checks=recent.length?'<section class="panel"><h2>Check-ins · last 3 days</h2><p class="sub">Contributors answer twice a day: how far they are and whether they need help. Help requests come first.</p>'+
     [...helpNow,...recent.filter(c=>!helpNow.includes(c))].slice(0,40).map(c=>checkinRow(c,true)).join('')+'</section>':'';
   return checks+'<section class="panel"><h2>Awaiting feedback</h2><p class="sub">'+(isLead()?'Contributors your follow-up admins reached by call, WhatsApp, email or private chat, and whether they have reported back.':
     'Contributors you reached by call, WhatsApp, email or private chat. Say what happened and set the follow-up status.')+'</p>'+
    (waiting.map(row).join('')||blank('Nothing waiting. Contacts you make from a contributor’s page appear here.'))+'</section>'+
    (done.length?'<section class="panel"><h2>Feedback given</h2>'+done.map(row).join('')+'</section>':'');
 }
 function reports(member){
   const records=data.reports.filter(r=>!member||r.member===member);
   return '<section class="panel"><h2>Follow-up reports</h2><p class="sub">One credit per contributor and project. A report must precede verified approval. A separate reviewer confirms success points. No automatic payout.</p>'+
    (records.map(r=>{
      const p=data.people.find(x=>x.id===r.member),credited=data.reports.some(x=>x.member===r.member&&x.decision==='Confirmed');
      const eligible=p?.approved&&!p.withdrawn&&p.agent===r.agent&&Date.parse(r.stamp)>=Date.parse(p.assigned)&&Date.parse(r.stamp)<=Date.parse(p.approvedAt);
      return '<article class="row"><div class="grow"><strong>'+html(p?.name||p?.email||'Unavailable member')+' · '+html(r.outcome)+'</strong><small>'+html(name(r.agent))+' · '+date(r.stamp)+'</small><p class="note">'+html(r.note)+'</p>'+
       (r.follow_at?'<small>Next follow-up · '+date(r.follow_at)+'</small>':'')+'</div>'+
       (r.decision?'<span class="tag">'+html(r.decision)+(r.points?' · '+r.points+' pts':'')+'</span>':
       credited?'<small>Already credited</small>':isLead()&&r.agent!==index.me&&r.member!==index.me?'<div class="actions">'+(eligible?btn('Confirm '+data.settings.points+' pts','confirm',r.id,'primary'): '<small>Awaiting verified outcome</small>')+btn('Decline','decline',r.id,'danger')+'</div>':'<small>Pending review</small>')+'</article>';
    }).join('')||blank('No follow-up reports yet.'))+'</section>';
 }
 function teamPanel(){
   const cfg=data.settings;
   const leads=data.team.filter(t=>t.role==='project'||!t.active);
   return view.team({admins:admins(),rules:standing().rules,waiting:data.people.filter(needsAdmin).length,day,report:days[project.id+day]})+
    (index.super?inviteForm()+pendingInvites():'')+
    (leads.length?'<section class="panel"><h2>Project admins</h2>'+leads.map(t=>'<article class="row"><div class="grow"><strong>'+html(t.name)+'</strong><small>'+html(t.email)+' · '+roleName[t.role]+(t.active?'':' · Unavailable')+'</small></div>'+
      (index.super?btn('Remove','revoke',t.id,'danger'):'')+'</article>').join('')+'</section>':'')+view.rules(standing().rules)+
    (index.super?'<section class="panel"><h2>Success points</h2><form data-op="points">'+field('Points per verified success','points',cfg.points,'type="number" min="1" max="10000" required')+
    '<small>Points track performance. The Earnings tab uses people approved.</small>'+submit('Save points','edit')+'</form></section>':'')+
    '<details class="panel"><summary>Recent changes</summary>'+(data.log||[]).map(l=>'<div class="row"><span>'+html(l.actor?name(l.actor):'Automatic')+' · '+html(l.event)+(l.subject?' · '+html(name(l.subject)):'')+(l.detail?.agent?' → '+html(name(l.detail.agent)):'')+'</span><small>'+date(l.stamp)+'</small></div>').join('')+'</details>';
 }
 function editor(create){
   const s=create?{}:data.settings;
   if(s.status==='ended')return blank('This project has ended.');
   return '<section class="panel"><h2>'+(create?'New project':'Project settings')+'</h2><form data-op="'+(create?'create':'edit')+'">'+
    field('Project name','title',s.title,'required maxlength="100"')+area('Short description','description',s.description,300)+area(s.external?'Project details':'Instructions','instructions',s.instructions,4000)+
    (s.external?'<small>Signed terms, deadlines and partner resources are protected.</small>':'<div class="grid">'+field('Skill','skill',s.skill,'required maxlength="80"')+field('Deadline','deadline',s.deadline,'type="date"')+'</div>'+field('Resource URL','url',s.url,'placeholder="https://"')+
      (create?field('Contributor reward (USD)','reward','','type="number" inputmode="decimal" step="0.01" min="0" required')+'<input type="hidden" name="currency" value="USD">':
      '<label>Visibility<select name="status">'+option('draft','Draft',s.status)+option('published','Published',s.status)+'</select></label>'))+
     submit(create?'Create draft':'Save project','edit')+'</form></section>';
 }
 function thread(){return '<div id="thread" class="thread" aria-live="polite"></div><form data-op="post">'+area('Message','note','',2000)+'<small>Keep personal documents and project files out of chat.</small>'+submit('Send','send')+'</form>';}
 const threadScope=()=>inbox?{channel:'personal'}:person?{member:person}:{};
 async function messages(){
   const el=$('#thread');
   if(!el)return;
   const {messages}=await request('thread',threadScope());
   if(!el.isConnected)return;
   const bottom=el.scrollHeight-el.scrollTop<=el.clientHeight+40;
   el.innerHTML=messages.map(m=>'<div class="bubble '+(m.mine?'mine':'')+'"><small>'+html(m.display_name)+' · '+date(m.created_at)+'</small>'+html(m.message)+
     (isLead()&&!person&&!m.admin_author&&!m.message.startsWith('[Removed')?'<br>'+btn('Remove message','moderate',m.id,'flat danger'):'')+'</div>').join('')||blank('No messages yet.');
   if(bottom)el.scrollTop=el.scrollHeight;
 }
 async function render(){
   const choices=inbox?index.threads:index.projects;
   const waiting=contacted().filter(g=>g.waiting).length;
   const unassigned=!inbox&&isLead()?data.people.filter(needsAdmin).length:0;
   const tabs=[['queue',isLead()?'Sign-ups':'My queue'],...(isLead()?[['team','Team'],['spark','Assign'+(unassigned?' · '+unassigned:''),'assign']]:[]),...(isLead()&&project.id==='true-face-2026'?[['report','TrainPlex','trainplex']]:[]),['feedback','Feedback'+(waiting?' · '+waiting:''),'feedback'],['report','Reports','reports'],['earnings','Earnings'],...(isLead()?[['chat','Project chat'],['edit','Settings']]:[])];
   body.innerHTML='<div class="hero"><div class="bar"><div><small>'+(inbox?'Vetella':roleName[project.role])+'</small><h1>'+(inbox?'Private messages':'Project operations')+'</h1></div>'+
    (!inbox&&(index.super||index.projects.some(t=>t.role==='project'))?btn('New project','tab','create','','add'):'')+'</div>'+
    '<select id="project" aria-label="Current project">'+choices.map(t=>option(t.id,t.title+(inbox?'':' · '+t.status),project.id)).join('')+'</select></div>'+
    invitations(false)+
    (inbox?'<section class="panel"><h2>Project team</h2>'+thread()+'</section>':
      '<nav class="tabs">'+tabs.map(([symbol,label,k=symbol])=>btn(label,'tab',k,k===tab?'active':'',symbol)).join('')+'</nav>'+
       (person?detail(data.people.find(p=>p.id===person)):
       admin&&adminRow()?view.admin({admin:adminRow(),rules:standing().rules,day,report:days[project.id+day],lead:isLead(),canRemove:index.super}):
       tab==='assign'?view.assign({admins:admins(),people:pool(),source,picked,counts:plan()}):
       tab==='trainplex'?'<div id="trainplex"></div>':tab==='earnings'?earningsView():tab==='queue'?summary()+queue():tab==='team'?teamPanel():tab==='reports'?summary()+reports():tab==='feedback'?feedback():
       tab==='chat'?'<section class="panel"><h2>Shared project chat</h2>'+thread()+'</section>':editor(tab==='create')));
   if($('#trainplex'))mountTrainplex($('#trainplex'),fields=>call({...fields,project:'true-face-2026'}));
   if($('#list'))list();
   remember();
   void showDay();
   await messages();
 }
 root.addEventListener('input',e=>{if(e.target.type==='search'){search=e.target.value;list();remember();}if(e.target.id==='who')findPeople();});
 root.addEventListener('change',e=>{
   const el=e.target;
   if(el.name==='stage')plexToggle(el);
   if(el.id==='filter'){filter=el.value;list();remember();}
   if(el.id==='owner'){owner=el.value;list();remember();}
   if(el.id==='day'&&el.value&&el.value<=eatDay()){day=el.value;run(render);}
   if(el.id==='source'){source=el.value;picked.clear();counts=null;edited=false;run(render);}
   if(el.dataset.pick){el.checked?picked.add(el.dataset.pick):picked.delete(el.dataset.pick);counts=null;edited=false;run(render);}
   if(el.id==='project')run(async()=>{person=admin=null;source='';picked.clear();owner=search=filter='';if(tab!=='earnings')tab='queue';await load(el.value,true);});
 });
 root.addEventListener('click',e=>{
   const button=e.target.closest('[data-act]');if(!button)return;
   const {act,key}=button.dataset;
   run(async()=>{
     if(act==='refresh'){await load();return;}
     if(act==='pick'){chosen=found[Number(key)];found=[];lookup=undefined;await render();$('select[name=role]')?.focus();return;}
     if(act==='pick-email'){chosen={email:key,name:key,newcomer:true};found=[];lookup=undefined;await render();$('select[name=role]')?.focus();return;}
     if(act==='unpick'){chosen=null;await render();$('#who')?.focus();return;}
     if(act==='accept-invite'||act==='decline-invite'){
       const invite=index.invitations.find(i=>i.id===key);
       if(act==='decline-invite'&&!confirm('Decline the '+roleName[invite.role].toLowerCase()+' role for '+invite.title+'?'))return;
       const result=await call({op:act==='accept-invite'?'accept':'decline',invite:key});
       query.delete('invite');history.replaceState(history.state,'',location.pathname+(query.toString()?'?'+query:''));
       if(result.status==='Accepted'){tab='queue';await load(result.project);notify('Welcome to '+invite.title+'. You’re now a '+roleName[invite.role].toLowerCase()+'.');}
       else{await load();notify('Invitation declined.');}
       return;
     }
     if(act==='resend'){const result=await request('resend',{invite:key});await load();notify(result.notice);return;}
     if(act==='held'){await preview({receipt:key});return;}
     if(act==='checkin-file'){
       const opened=window.open('','_blank');
       const f=await request('checkin-file',{file:key});
       if(!f){opened?.close();notify('This file is not available to you.');return;}
       const bytes=Uint8Array.from(atob(f.data),c=>c.charCodeAt(0));
       const url=URL.createObjectURL(new Blob([bytes],{type:f.mime}));
       if(opened)opened.location.href=url;else{const a=document.createElement('a');a.href=url;a.download=f.name;a.click();}
       setTimeout(()=>URL.revokeObjectURL(url),60000);return;
     }
     if(act==='settle'){
       const row=data.earnings.ledger[Number(key)];
       const reference=prompt('Record a completed payout of '+money(row.amount,row.currency)+' to '+(row.name||name(row.who))+'. Enter the transfer reference. This will not send money.');
       if(!reference?.trim())return;
       await request('settle',{receipt:row.id,category:row.category,member:row.who,reference});
       await load();notify('Payout recorded.');return;
     }
     if(act==='day'){const next=shiftDay(day,Number(key));if(next<=eatDay()){day=next;await render();}return;}
     if(act==='step'){const [id,by]=key.split(':');counts={...plan(),[id]:Math.max(0,(plan()[id]||0)+Number(by))};edited=true;await render();root.querySelector('[data-act=step][data-key="'+key+'"]')?.focus();return;}
     if(act==='pick-none'){picked.clear();counts=null;edited=false;await render();return;}
     if(act==='cheer'){
       const [kind,agent]=key.split(':');
       const result=await request('cheer',{kind,agent});
       notify(!result.sent?'You already sent this today.':kind==='thanks'?'Thank-you sent to '+name(agent)+'.':'Check-in sent to '+name(agent)+'.');return;
     }
     if(act==='back'){await request('away',{until:''});await load();notify('Welcome back.');return;}
     if(act==='starter'){
       const to=admins().find(a=>a.uid===key),{pairs,from}=starterBatch(to,admins(),data.people,standing().rules.starter);
       if(!pairs.length){notify('Nobody is free to move yet. New sign-ups will appear in Assign.');return;}
       if(!confirm('Give '+to.name+' '+pairs.length+(pairs.length===1?' person':' people')+'?\n'+Object.entries(from).map(([who,n])=>n+' from '+who).join('\n')+'\nNobody who has already been contacted will move.'))return;
       await request('assign-many',{pairs});await load();notify(to.name+' has '+pairs.length+' new people.');return;
     }
     if(act==='assign-plan'){
       const pairs=dealPairs(chosenPeople(),plan());
       if(!pairs.length)return;
       await request('assign-many',{pairs});picked.clear();counts=null;edited=false;await load();notify(pairs.length+(pairs.length===1?' person':' people')+' assigned. Their admins have been told.');return;
     }
     if(act==='move'){source=key;picked.clear();counts=null;edited=false;person=admin=null;tab='assign';await render();window.scrollTo(0,0);return;}
     if(act==='person')person=key;
     else if(act==='admin'){person=null;admin=key;}
     else if(act==='tab'){person=admin=null;if(key!=='assign'||tab==='assign')source='';picked.clear();counts=null;edited=false;tab=key;}
     else if(act==='batch'){person=admin=null;tab='queue';owner=key;filter=search='';}
     else{
       const actions={'cancel-invite':['Cancel this invitation? The link in their email will stop working.',{invite:key}],revoke:['Remove access? Their people go back to Assign.',{member:key}],moderate:['Remove this shared message?',{message:key}],confirm:['Credit this verified outcome once?',{report:key,decision:'Confirmed'}],decline:['Decline this report?',{report:key,decision:'Declined'}]};
       const [question,payload]=actions[act];
       if(!confirm(question))return;
       await request(payload.decision?'review':act,payload);
       if(act==='revoke')admin=null;
       await load();notify('Changes saved.');return;
     }
     await render();window.scrollTo(0,0);
   });
 });
 // Record a follow-up admin opening a call, WhatsApp chat or email to their assigned contributor.
 root.addEventListener('click',e=>{
   const link=e.target.closest('a[data-touch]'),p=person&&data?.people.find(x=>x.id===person);
   if(!link||!p||p.agent!==index.me||isLead())return;
   request('touch',{member:p.id,channel:link.dataset.touch}).then(quietly).catch(()=>{});
 });
 // Refresh the loaded project without redrawing the page, so the Feedback tab is current when opened.
 async function quietly(){
   const fresh=await request('read').catch(()=>null);
   if(!fresh||fresh.project!==project?.id)return;
   keep('read:'+project.id,fresh);data=fresh;
   const label=root.querySelector('[data-act="tab"][data-key="feedback"]');
   if(label){const n=contacted().filter(g=>g.waiting).length;label.lastChild.textContent='Feedback'+(n?' · '+n:'');}
 }
 root.addEventListener('submit',e=>{
   e.preventDefault();
   const form=e.target,op=form.dataset.op,fields=Object.fromEntries(new FormData(form));
   if(busy)return;
   run(async()=>{
     if(op==='invite'){
       const pick=chosen||typedPick;
       if(!pick)return;
       if(!confirm('Invite '+pick.name+' as '+roleName[fields.role].toLowerCase()+' for '+project.title+'? They’ll get an email and access starts once they accept.'))return;
       if(pick.newcomer)fields.email=pick.email;else fields.member=pick.id;
     }
     if(op==='post')Object.assign(fields,threadScope());
     if(op==='assign'||op==='report')fields.member=form.dataset.member||person;
     if(fields.next)fields.next=new Date(fields.next).toISOString();
     if(op==='limit')fields.agent=form.dataset.agent;
     if(op==='plex-set'){for(const k of Object.keys(fields))delete fields[k];Object.assign(fields,plexFields(form));}
     if(op==='edit'){
       const s=data.settings;
       fields.updated=s.updated;
       if(s.external)Object.assign(fields,{skill:s.skill,url:'',deadline:s.deadline,status:s.status});
       if(fields.status==='published'&&s.status!=='published'&&!confirm('Publish this project for contributors?'))return;
     }
     const button=form.querySelector('button');button.disabled=true;
     try{
       if(op==='quote'){await preview(fields);return;}
       const result=await request(op,fields);
       if(op==='post'){form.reset();await messages();$('#thread').scrollTop=$('#thread').scrollHeight;if(fields.member)void quietly();return;}
       if(op==='create'){tab='edit';owner=filter=search='';}
       await load(result.project||project.id);
       if(op==='invite'){chosen=null;typedPick=null;}
       notify(result.notice||(op==='create'?'Draft created. Review it before publishing.':'Saved.'));
     }finally{button.disabled=false;}
   });
 });
 // Time at work: one signal a minute while the page is open and was used in the last five minutes.
 for(const kind of ['pointerdown','keydown','scroll'])window.addEventListener(kind,touched,{passive:true});
 function touched(){used=Date.now();}
 const pulse=()=>{if(!closed&&!document.hidden&&!inbox&&project?.role&&project.role!=='super'&&Date.now()-used<300000)request('pulse').catch(()=>{});};
 const beat=setInterval(pulse,60000);setTimeout(pulse,3000);
 // An invitation link always reads fresh so a new invitation shows at once.
 run(()=>load(query.get('project'),!query.has('invite')));
 timer=setInterval(()=>{
   if(closed||document.hidden||!project||busy)return;
   run(async()=>{
     if($('#thread'))await messages();
     if(inbox||!['queue','feedback','reports','team','assign','earnings'].includes(tab))return;
     const fresh=await request('read');
     keep('read:'+project.id,fresh);
     // Clocks that tick every minute are not a change worth redrawing for.
     const steady=value=>JSON.stringify(value,(k,v)=>['today_seconds','week_seconds','last_active','timed'].includes(k)?undefined:v);
     if(steady(fresh)===steady(data)){data=fresh;void showDay();return;}
     if(person||root.activeElement?.matches('input,select,textarea')||tab==='team'&&(chosen||$('#who')?.value||root.querySelector('details[open]'))||tab==='assign'&&(edited||picked.size)||tab==='feedback'&&[...root.querySelectorAll('textarea')].some(t=>t.value)||root.querySelector('form[data-op="quote"] input')?.value){
       const current=fresh.people.find(p=>p.id===person);
       if(person&&!current){person=null;data=fresh;await render();return;}
       notify(current?'Latest stage · '+current.stage+' — refresh to see changes.':'Project updated. Refresh to see changes.');
       return;
     }
     data=fresh;await render();
   });
 },30000);
 return ()=>{closed=true;clearInterval(beat);for(const kind of ['pointerdown','keydown','scroll'])window.removeEventListener(kind,touched);clearInterval(timer);clearTimeout(noticeTimer);};
}
