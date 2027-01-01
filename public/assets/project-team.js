// Follow-up team management: who reached whom, effort, assignment and recognition.
// The database scores effort and takes work back from quiet admins. A lead decides who gets it, with a suggested split.

export const eatDay=(offset=0,now=Date.now())=>new Date(now+3*3600000+offset*86400000).toISOString().slice(0,10);
export const shiftDay=(day,by)=>new Date(Date.parse(day)+by*86400000).toISOString().slice(0,10);
const clock=t=>new Date(t).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Africa/Kampala'});
export function dayName(day,now=Date.now()){
 if(day===eatDay(0,now))return 'Today';
 if(day===eatDay(-1,now))return 'Yesterday';
 return new Date(day+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
}
export const duration=seconds=>{
 const m=Math.round((seconds||0)/60);
 return m<1?(seconds>0?'Under 1 min':'0 min'):m<60?m+' min':Math.floor(m/60)+'h'+(m%60?' '+m%60+'m':'');
};
export function ago(t,now=Date.now()){
 if(!t)return '';
 const m=Math.max(0,(now-Date.parse(t))/60000);
 return m<5?'now':m<60?Math.round(m)+' min ago':m<1440?Math.round(m/60)+'h ago':m<2880?'yesterday':Math.round(m/1440)+' days ago';
}
// 'Active 2h ago', or that they have never opened the platform.
const seen=t=>t?'Active '+ago(t):'Not seen yet';
const plural=(n,one,many=one+'s')=>n+' '+(n===1?one:many);
const place=n=>n+(n%100>10&&n%100<14?'th':['th','st','nd','rd'][n%10]||'th');

// How much work each admin should get next: in proportion to effort, within their limit.
// Quiet and away admins get nothing. New admins have no score yet, so they start from a middle weight.
const weight=a=>['Away','Dormant'].includes(a.status)?0:['New','Free'].includes(a.status)?Math.max(a.score,40):Math.max(a.score,5)*(a.status==='Slowing'?.5:1);
export const room=a=>Math.max(0,a.cap-a.open);
export function splitPlan(count,admins){
 const counts=Object.fromEntries(admins.map(a=>[a.uid,0]));
 let left=count;
 // One at a time to whoever is furthest below their share, so limits are respected and rounding is fair.
 while(left>0){
   const next=admins.filter(a=>weight(a)>0&&counts[a.uid]<room(a))
     .sort((a,b)=>(counts[a.uid]+1)/weight(a)-(counts[b.uid]+1)/weight(b)||b.score-a.score||a.uid.localeCompare(b.uid))[0];
   if(!next)break;
   counts[next.uid]++;left--;
 }
 return {counts,left};
}
// Turns numbers per admin into named assignments, dealt in turn so nobody gets only the oldest cases.
export function dealPairs(people,counts){
 const left={...counts},order=Object.keys(left),pairs=[],queue=[...people];
 let moved=true;
 while(queue.length&&moved){
   moved=false;
   for(const agent of order){
     if(!left[agent])continue;
     const i=queue.findIndex(p=>p.id!==agent&&(p.agent||null)!==agent);
     if(i<0)continue;
     const [p]=queue.splice(i,1);
     pairs.push({member:p.id,agent,was:p.agent||null});left[agent]--;moved=true;
     if(!queue.length)break;
   }
 }
 return pairs;
}
export const needsAdmin=p=>!p.agent&&!p.approved&&!p.withdrawn&&p.stage!=='Screening · Declined';
// A first batch for an admin: waiting sign-ups first, then people quiet admins never contacted, then other never-contacted people.
// Nobody who already has a contact is moved.
export function starterBatch(admin,admins,people,size){
 const want=Math.min(size,room(admin)),byId=new Map(people.map(p=>[p.id,p])),pairs=[],from={};
 const take=(p,label)=>{
   if(pairs.length>=want||!p||p.id===admin.uid)return;
   pairs.push({member:p.id,agent:admin.uid,was:p.agent||null});from[label]=(from[label]||0)+1;
 };
 people.filter(needsAdmin).forEach(p=>take(p,'new sign-ups'));
 const others=admins.filter(a=>a.uid!==admin.uid&&a.status!=='New').sort((a,b)=>(b.status==='Dormant')-(a.status==='Dormant')||b.untouched.length-a.untouched.length);
 for(const other of others){
   // An admin who is working keeps enough for the week; a quiet one can give everything they never started.
   const spare=other.status==='Dormant'?other.untouched.length:Math.floor(other.untouched.length/2);
   other.untouched.slice(0,spare).forEach(id=>take(byId.get(id),other.name));
 }
 return {pairs,from};
}
// What a project admin or the CEO should decide now, most urgent first.
export function decisions(admins,waiting,rules){
 const list=[];
 if(waiting)list.push({kind:'pool',tone:'blue',symbol:'queue',title:plural(waiting,'sign-up')+' waiting for an admin',text:'We suggest a split by effort. You decide.',acts:[['Assign','tab','assign','primary']]});
 for(const a of admins){
   if(['New','Free'].includes(a.status)&&!a.open)list.push({kind:'ready',tone:'blue',symbol:'spark',title:a.name+' is ready to start',text:'Starter batch of '+Math.min(rules.starter,room(a))+'.',acts:[['Give starter batch','starter',a.uid,'primary']]});
   else if(a.status==='Dormant')list.push({kind:'quiet',tone:'red',symbol:'moon',title:a.name+' is quiet',text:plural(a.open,'person','people')+' waiting, '+a.untouched.length+' never contacted.',
     acts:[['Check in','cheer','checkin:'+a.uid,''],...(a.untouched.length?[['Move '+a.untouched.length,'move',a.uid,'primary']]:[])]});
 }
 const active=admins.filter(a=>a.people>0),total=active.reduce((n,a)=>n+a.people,0),top=active[0];
 if(top&&admins.length>1&&total>=5&&top.people/total>=.5)list.push({kind:'star',tone:'green',symbol:'trophy',title:top.name+' reached '+top.people+' of the team’s '+total,text:room(top)?'Room for '+room(top)+' more people.':'At their limit of '+top.cap+'.',acts:[['Say thanks','cheer','thanks:'+top.uid,'']]});
 return list;
}
// The one thing that would help this admin most right now.
export function nextStep(me){
 if(!me.open)return 'You have no one assigned yet. Your project admin will give you your first people.';
 if(me.untouched.length)return 'Say hello to '+plural(me.untouched.length,'person','people')+' you have not contacted yet.';
 if(me.people>me.reported)return 'Log feedback for '+plural(me.people-me.reported,'person','people')+' you contacted. Worth up to '+(20-me.parts.feedback)+' points.';
 if(me.days<5)return 'Contact someone on '+plural(5-me.days,'more day')+' this week to score full marks for steady work.';
 return 'You are on top of everything. Keep checking on your people.';
}

const statusLook={Leading:['good','trophy'],Active:['','check'],New:['','spark'],Free:['','spark'],Slowing:['warn','clock'],Dormant:['bad','moon'],Away:['grey','clock']};
const statusName={Dormant:'Quiet',Free:'Ready'};
const scoreParts=[['reach','People reached',50],['feedback','Feedback logged',20],['steady','Steady days',20],['back','Came back',10]];
export const teamStyles=`
.ring{--p:0;flex:none;width:54px;height:54px;border-radius:50%;display:grid;place-items:center;background:conic-gradient(#2764e1 calc(var(--p)*1%),#dde7f8 0);position:relative;font-weight:750;font-size:16px;font-variant-numeric:tabular-nums}.ring:before{content:"";position:absolute;inset:5px;border-radius:50%;background:var(--panel)}.ring span{position:relative}.ring.big{width:84px;height:84px;font-size:25px}.ring.big:before{inset:8px}
.tag svg{width:13px;height:13px;vertical-align:-2px;margin-right:4px}.tag.bad{background:#fdeaea;color:#9b2626}.tag.grey{background:#edf0f5;color:#4b5b72}
.decide{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:12px;margin:14px 0}.decide article{display:grid;grid-template-rows:auto 1fr auto;grid-template-columns:auto 1fr;gap:4px 12px;background:var(--panel);border:1px solid var(--line);border-radius:18px;padding:16px}.decide .mark{grid-row:1/3;width:40px;height:40px;border-radius:12px;display:grid;place-items:center;background:var(--soft);color:#1c50b0}.decide .green .mark{background:#dff7ed;color:#10624b}.decide .red .mark{background:#fdeaea;color:#9b2626}.decide p{color:var(--quiet);font-size:14px}.decide .actions{grid-column:1/-1;margin-top:8px;align-self:end}.decide .actions button{flex:1}
.admin{width:100%;display:grid;grid-template-columns:auto minmax(0,1.5fr) 126px minmax(0,1fr) auto;gap:6px 16px;align-items:center;text-align:left;justify-content:stretch;color:inherit;font-weight:400;border:0;border-bottom:1px solid var(--line);border-radius:0;padding:16px 6px}.admin:last-child{border:0}.admin strong{font-size:16px;display:inline}.admin .who{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.spark{display:flex;align-items:flex-end;gap:2px;height:34px}.spark i{flex:1;max-width:8px;min-height:2px;background:#a9c3f5;border-radius:3px 3px 0 0}.spark i.now{background:#2764e1}.spark i.nil{background:#dde4ef}
.load{display:grid;gap:5px;font-size:13px;color:var(--quiet)}.load .barline{margin:0}
.daybar{display:flex;align-items:center;gap:6px}.daybar button{min-width:43px;padding:0}.daybar label{position:relative;display:block;min-width:112px;text-align:center}.daybar input{position:absolute;inset:0;opacity:0;cursor:pointer}.daybar label:focus-within{outline:3px solid #438aff;border-radius:8px}
.reach{width:100%;display:grid;grid-template-columns:minmax(84px,150px) 1fr auto;gap:12px;align-items:center;border:0;border-radius:8px;color:inherit;font-weight:500;text-align:left;justify-content:stretch;padding:6px}.reach .track{height:14px;display:block}.reach .track i{display:block;height:100%;background:#2764e1;border-radius:0 4px 4px 0}.reach b{font-variant-numeric:tabular-nums;min-width:26px;text-align:right}
.channels{display:flex;gap:14px;flex-wrap:wrap;color:var(--quiet);font-size:14px}.channels span{display:inline-flex;gap:5px;align-items:center}.channels b{color:#122846}
.score{display:grid;gap:12px}.score div{display:grid;grid-template-columns:1fr auto;font-size:14px}.score .barline{grid-column:1/-1;display:block;margin-top:5px}
.met{display:grid;grid-template-columns:54px 1fr auto;gap:4px 12px;padding:13px 0;border-bottom:1px solid var(--line);align-items:start}.met:last-child{border:0}.met time{color:var(--quiet);font-size:13px;padding-top:2px}.met .channels{margin-top:3px;gap:10px}
.me{display:grid;grid-template-columns:auto 1fr;gap:12px 18px;align-items:center}.me .wide{grid-column:1/-1}.me h2{margin:0}.pills{display:flex;gap:8px;flex-wrap:wrap}.next{background:var(--soft);border-radius:12px;padding:12px 14px;font-weight:600;color:#17408f}
.share{display:grid;grid-template-columns:auto 1fr auto;gap:12px;align-items:center;padding:12px 0;border-bottom:1px solid var(--line)}.stepper{display:flex;align-items:center;gap:4px}.stepper b{min-width:34px;text-align:center;font-size:18px;font-variant-numeric:tabular-nums}.stepper button{width:43px;padding:0;font-size:20px}
.pick{display:flex;gap:12px;align-items:center;padding:11px 4px;border-bottom:1px solid var(--line);font-weight:400;cursor:pointer}.pick:last-child{border:0}.pick input{width:20px;height:20px;flex:none}.sticky{position:sticky;bottom:10px;z-index:2;width:100%;box-shadow:0 8px 24px #163e7533}.avatar.small{width:34px;height:34px;font-size:14px}
@media(max-width:650px){.admin{grid-template-columns:auto 1fr auto;padding:14px 2px;gap:8px 12px}.admin .ring{grid-row:1}.admin .spark,.admin .load{grid-row:2}.admin .spark{grid-column:1;width:54px;height:28px;gap:1px}.admin .load{grid-column:2/4}.admin>svg{grid-row:1;grid-column:3}.reach{grid-template-columns:86px 1fr auto;padding:6px 0}.ring.big{width:70px;height:70px;font-size:21px}.daybar{width:100%}.daybar label{flex:1}.met{grid-template-columns:46px 1fr}.met .tag{grid-column:2;justify-self:start}}
`;

// ui: {html,icon,btn,option,date}. Each view returns markup; project-operations.js handles the clicks.
export function teamViews({html,icon,btn,option}){
 const initial=name=>html((name||'?')[0].toUpperCase());
 const ring=(score,big='')=>'<span class="ring '+big+'" style="--p:'+score+'" role="img" aria-label="Effort score '+score+' of 100"><span aria-hidden="true">'+score+'</span></span>';
 const chip=a=>{const [tone,symbol]=statusLook[a.status]||['','check'];return '<span class="tag '+tone+'">'+icon(symbol)+(a.status==='Away'?'Away until '+dayName(a.away_until):statusName[a.status]||a.status)+'</span>';};
 const meter=(value,max)=>'<span class="barline"><i style="width:'+Math.min(100,100*value/Math.max(1,max))+'%"></i></span>';
 const spark=values=>{
   const top=Math.max(1,...values);
   return '<span class="spark" role="img" aria-label="People reached each day for 14 days: '+values.join(', ')+'">'+values.map((n,i)=>'<i title="'+dayName(eatDay(i-13))+': '+plural(n,'person','people')+'" class="'+(n?i===13?'now':'':'nil')+'" style="height:'+(n?Math.max(12,100*n/top):6)+'%"></i>').join('')+'</span>';
 };
 const channelIcon={Call:'phone',WhatsApp:'chat',Email:'mail',Chat:'feedback'},channelLabel={Chat:'In-app chat',Call:'Call',WhatsApp:'WhatsApp',Email:'Email'};
 function channels(contacts){
   return '<div class="channels">'+Object.keys(channelIcon).map(c=>'<span>'+icon(channelIcon[c])+channelLabel[c]+' <b>'+new Set(contacts.filter(t=>t.channel===c).map(t=>t.member)).size+'</b></span>').join('')+'</div>';
 }
 const dayBar=day=>'<div class="daybar">'+'<button type="button" data-act="day" data-key="-1" aria-label="Previous day">'+icon('back')+'</button><label><strong>'+dayName(day)+'</strong><input type="date" id="day" aria-label="Choose a day" value="'+day+'" max="'+eatDay()+'"></label>'+
   '<button type="button" data-act="day" data-key="1" aria-label="Next day"'+(day>=eatDay()?' disabled':'')+'>'+icon('next')+'</button></div>';
 const timed=(rules,day)=>rules.timed&&day>=eatDay(0,Date.parse(rules.timed));
 const loading='<p class="empty">Loading the day…</p>';

 function dayTeam({admins,rules,day,report}){
   if(!report)return loading;
   const rows=admins.map(a=>({a,n:new Set(report.contacts.filter(t=>t.agent===a.uid).map(t=>t.member)).size})).sort((x,y)=>y.n-x.n||y.a.score-x.a.score);
   const total=rows.reduce((n,r)=>n+r.n,0),top=Math.max(1,...rows.map(r=>r.n));
   const seconds=report.presence.filter(p=>admins.some(a=>a.uid===p.uid)).reduce((n,p)=>n+p.seconds,0);
   return '<div class="bar"><p><strong style="font-size:26px">'+total+'</strong> '+(total===1?'person':'people')+' contacted by '+plural(rows.filter(r=>r.n).length,'admin')+(timed(rules,day)?' · '+duration(seconds)+' active':'')+'</p></div>'+channels(report.contacts)+
     '<div style="margin-top:12px">'+rows.map(({a,n})=>'<button type="button" class="reach" data-act="admin" data-key="'+a.uid+'"><span>'+html(a.name.split(' ')[0])+'</span><span class="track"><i style="width:'+(100*n/top)+'%"></i></span><b>'+n+'</b></button>').join('')+'</div>';
 }
 function team({admins,rules,waiting,day,report}){
   const cards=decisions(admins,waiting,rules);
   return (cards.length?'<div class="decide">'+cards.slice(0,6).map(c=>'<article class="'+c.tone+'"><span class="mark">'+icon(c.symbol)+'</span><strong>'+html(c.title)+'</strong><p>'+html(c.text)+'</p><div class="actions">'+c.acts.map(([label,act,key,style])=>btn(label,act,key,style)).join('')+'</div></article>').join('')+'</div>':'')+
     '<section class="panel"><div class="bar" style="margin-top:0"><h2>People reached</h2>'+dayBar(day)+'</div><div id="dayreport">'+dayTeam({admins,rules,day,report})+'</div></section>'+
     '<section class="panel"><h2>This week’s ranking</h2><p class="sub">By people reached in 7 days. The ring is the effort score. Tap anyone for details.</p>'+
     (admins.map(a=>'<button type="button" class="admin" data-act="admin" data-key="'+a.uid+'">'+ring(a.score)+'<span><span class="who"><strong>'+(a.people?a.rank+'. ':'')+html(a.name)+'</strong>'+chip(a)+'</span><small>'+plural(a.people,'person','people')+' · '+plural(a.reported,'report')+(a.streak>1?' · '+a.streak+'-day streak':'')+'</small><small>'+seen(a.last_active)+(a.today_seconds?' · '+duration(a.today_seconds)+' today':'')+'</small></span>'+
       spark(a.spark)+'<span class="load"><span>'+a.open+' of '+a.cap+' places</span>'+meter(a.open,a.cap)+'</span>'+icon('next')+'</button>').join('')||'<p class="empty">No follow-up admins yet. Invite one below.</p>')+'</section>';
 }
 // Everyone one admin contacted on a day, one row per person.
 function dayPeople({admin,rules,day,report}){
   if(!report)return loading;
   const contacts=report.contacts.filter(t=>t.agent===admin.uid),people=new Map();
   for(const t of contacts){if(!people.has(t.member))people.set(t.member,[]);people.get(t.member).push(t);}
   const here=report.presence.find(p=>p.uid===admin.uid);
   const reports=report.reports.filter(r=>r.agent===admin.uid);
   const rows=[...people].map(([id,list])=>{
     const r=reports.filter(x=>x.member===id).at(-1);
     return '<article class="met"><time>'+clock(list[0].stamp)+'</time><div><strong>'+html(list[0].name||'Moved to another admin')+'</strong><div class="channels">'+list.map(t=>'<span>'+icon(channelIcon[t.channel])+channelLabel[t.channel]+(list.length>1?' '+clock(t.stamp):'')+'</span>').join('')+'</div>'+(r?.note?'<p class="sub note">'+html(r.note)+'</p>':'')+'</div>'+
       (r?'<span class="tag '+(r.outcome==='Resolved'?'good':['Needs help','Escalated'].includes(r.outcome)?'warn':'')+'">'+html(r.outcome)+'</span>':'<span class="tag grey">No feedback yet</span>')+'</article>';
   }).join('');
   return '<div class="stats">'+[['People contacted',people.size,''],['Time active',timed(rules,day)?duration(here?.seconds):'—',timed(rules,day)?'in project operations':'Not tracked yet'],['First seen',here?clock(here.first):'—',here?'EAT':''],['Last seen',here?clock(here.last):'—',here?'EAT':'']]
     .map(([l,v,h])=>'<div class="stat"><small>'+l+'</small><b>'+v+'</b><small>'+h+'</small></div>').join('')+'</div>'+channels(contacts)+(rows||'<p class="empty">No contacts recorded '+(day===eatDay()?'yet today':'on this day')+'.</p>');
 }
 const breakdown=a=>'<div class="score">'+scoreParts.map(([key,label,max])=>'<div><span>'+label+'</span><b>'+a.parts[key]+' / '+max+'</b>'+meter(a.parts[key],max)+'</div>').join('')+'</div>';
 function admin({admin:a,rules,day,report,lead,canRemove}){
   return '<div class="bar">'+btn(lead?'Team':'My queue','tab',lead?'team':'queue','flat','back')+chip(a)+'</div>'+
     '<section class="panel me">'+ring(a.score,'big')+'<div><h2>'+html(a.name)+'</h2>'+(lead?'<small>'+html(a.email)+'</small>':'')+'<small>'+seen(a.last_active)+(a.week_seconds?' · '+duration(a.week_seconds)+' this week':'')+'</small></div>'+
     (lead?'<div class="actions wide">'+btn('Say thanks','cheer','thanks:'+a.uid,'primary','trophy')+btn('Check in','cheer','checkin:'+a.uid,'','chat')+btn('See their queue','batch',a.uid,'','queue')+(a.untouched.length?btn('Move '+a.untouched.length+' never contacted','move',a.uid,'','team'):'')+'</div>':'')+'</section>'+
     '<section class="panel"><div class="bar" style="margin-top:0"><h2>Who '+(lead?'they':'you')+' contacted</h2>'+dayBar(day)+'</div><div id="dayreport">'+dayPeople({admin:a,rules,day,report})+'</div></section>'+
     '<div class="grid"><section class="panel"><h2>Effort score</h2>'+breakdown(a)+'</section><section class="panel stack"><h2>Workload</h2><div class="load"><span>'+a.open+' of '+a.cap+' places used · '+a.untouched.length+' never contacted</span>'+meter(a.open,a.cap)+'</div><div>'+spark(a.spark)+'<small>People reached each day, last 14 days</small></div>'+
     (lead?'<form data-op="limit" data-agent="'+a.uid+'"><label>Limit of open people<input name="limit" type="number" min="0" max="200" value="'+a.cap+'" required></label><button>Save limit</button></form>':'')+(canRemove?btn('Remove from project','revoke',a.uid,'danger'):'')+'</section></div>';
 }
 // The Assign tab. source is '' for new sign-ups or an admin's id to move their people.
 function assign({admins,people,source,picked,counts}){
   const chosen=picked.size?people.filter(p=>picked.has(p.id)):people,given=Object.values(counts).reduce((n,x)=>n+x,0),short=chosen.length-given;
   const targets=admins.filter(a=>a.uid!==source).sort((a,b)=>counts[b.uid]-counts[a.uid]||b.score-a.score);
   return '<section class="panel"><div class="bar" style="margin-top:0"><h2>'+(source?'Move people':'Assign people')+'</h2><select id="source" aria-label="Who to assign" style="width:auto">'+option('','New sign-ups',source)+admins.filter(a=>a.open).map(a=>option(a.uid,'Never contacted by '+a.name,source)).join('')+'</select></div>'+
     (!people.length?'<p class="empty">'+(source?'They have contacted everyone.':'Everyone has an admin. New sign-ups wait here until you assign them.')+'</p></section>':
     '<p class="sub">Suggested by effort and free places. Adjust before you assign.</p>'+targets.map(a=>'<div class="share">'+ring(a.score)+'<div><strong>'+html(a.name)+'</strong> '+chip(a)+'<small>'+(a.open+(counts[a.uid]||0))+' of '+a.cap+' places'+(a.open+(counts[a.uid]||0)>a.cap?' · over their limit':'')+'</small></div><div class="stepper"><button type="button" data-act="step" data-key="'+a.uid+':-1" aria-label="One fewer for '+html(a.name)+'"'+(counts[a.uid]?'':' disabled')+'>−</button><b aria-live="polite">'+(counts[a.uid]||0)+'</b><button type="button" data-act="step" data-key="'+a.uid+':1" aria-label="One more for '+html(a.name)+'"'+(short>0?'':' disabled')+'>+</button></div></div>').join('')+
     '<p class="hint sub">'+(short>0?plural(short,'person','people')+' will stay '+(source?'where they are':'unassigned')+'. Use + to go over a limit.':'Everyone is covered.')+'</p>'+
     '<button type="button" class="primary sticky" data-act="assign-plan"'+(given?'':' disabled')+'>'+icon('team')+'Assign '+plural(given,'person','people')+'</button></section>'+
     '<section class="panel"><div class="bar" style="margin-top:0"><h2>'+(picked.size?picked.size+' chosen':'Everyone below')+'</h2>'+(picked.size?btn('Clear','pick-none','','flat'):'<small>Tick names to assign only those</small>')+'</div>'+people.map(p=>'<label class="pick"><input type="checkbox" data-pick="'+html(p.id)+'"'+(picked.has(p.id)?' checked':'')+'><span class="avatar small">'+initial(p.name||p.email)+'</span><span class="grow"><strong>'+html(p.name||p.email)+'</strong><small>'+seen(p.lastActive)+(p.phone?'':' · no phone')+'</small></span><span class="tag">'+html(p.stage)+'</span></label>').join('')+'</section>');
 }
 function rules(r){
   return '<details class="panel"><summary>Team rules</summary><form data-op="policy" class="hint"><label>When an admin goes quiet<select name="auto">'+option('on','Ask first, then reduce their limit',r.auto?'on':'off')+option('off','Only tell me',r.auto?'on':'off')+'</select></label>'+
     '<div class="grid"><label>Quiet after (days)<input name="quiet" type="number" min="2" max="14" value="'+r.quiet+'" required></label><label>Starter batch<input name="starter" type="number" min="1" max="50" value="'+r.starter+'" required></label></div>'+
     '<small>A score of 60 earns 5 more places every 3 days. People an admin has already contacted are never taken away automatically.</small><button class="primary">Save rules</button></form></details>';
 }
 // What a follow-up admin sees above their queue.
 function momentum({me:a,size,leader,rules:r}){
   if(!a)return '';
   const hello={Leading:'Outstanding work',Active:'Good going',Slowing:'Your people are waiting',Dormant:'We miss you',New:'Welcome to the team',Free:'Ready when you are',Away:'Enjoy your time away'}[a.status];
   return '<section class="panel me">'+ring(a.score,'big')+'<div><h2>'+hello+', '+html(a.name.split(' ')[0])+'</h2><div class="pills hint">'+(a.people?'<span class="tag '+(a.rank===1?'good':'')+'">'+icon('trophy')+place(a.rank)+' of '+size+'</span>':'')+
     (a.streak>1?'<span class="tag good">'+icon('flame')+a.streak+'-day streak</span>':'')+'<span class="tag">'+a.today_people+' reached today</span><span class="tag">'+a.open+' of '+a.cap+' places</span></div></div>'+
     '<p class="next wide">'+html(nextStep(a))+'</p>'+(leader&&!leader.me?'<small class="wide">'+html(leader.name)+' leads this week with '+plural(leader.people,'person','people')+'.</small>':'')+
     '<div class="actions wide">'+btn('My days','admin',a.uid,'','report')+(a.status==='Away'?btn('I’m back','back','','primary'):'')+'</div>'+
     '<details class="wide"><summary>How my score works</summary><div class="hint">'+breakdown(a)+'</div><p class="sub hint">Last 7 days. Reach 60 to earn 5 more places. After '+r.quiet+' quiet days your limit can drop, unless you tell us you are away.</p></details>'+
     (a.status==='Away'?'':'<details class="wide"><summary>I’ll be away</summary><form data-op="away" class="hint"><label>Until<input type="date" name="until" min="'+eatDay()+'" max="'+eatDay(14)+'" required></label><button>Save</button></form></details>')+'</section>';
 }
 return {team,dayTeam,admin,dayPeople,assign,rules,momentum};
}
