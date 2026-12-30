const stages=['Not started','In progress','With QC','Accepted'];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>new Date(Date.now()+10800000).toISOString().slice(0,10);
const photos=r=>r.selfies+r.poses+r.historical;
const date=d=>d?new Date(d).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'Africa/Kampala'}):'—';
const opt=(id,title,value)=>'<option value="'+esc(id)+'" '+(id===value?'selected':'')+'>'+esc(title)+'</option>';
const button=(title,act,id='',style='')=>'<button type="button" class="'+style+'" data-do="'+act+'" data-id="'+esc(id)+'">'+title+'</button>';
const input=(label,key,value='',extra='')=>'<label>'+label+'<input name="'+key+'" value="'+esc(value)+'" '+extra+'></label>';
const header='Trainer ID,Name,Status,Selfies,Poses,Historical,Last worked';
export function parseTrainplex(text,observed,existing=[]){
 const lines=text.trim().split(/\r?\n/),seen=new Set();
 if(lines[0].replaceAll('\t',',').toLowerCase()===header.toLowerCase())lines.shift();
 if(!lines.length||lines.length>200)throw Error('Paste 1 to 200 rows.');
 return lines.map((line,i)=>{
  const cells=line.split(line.includes('\t')?'\t':',').map(s=>s.trim());
  const [id,label,status,a,b,c,worked]=cells,trainer=id.toUpperCase();
  const stage=stages.find(s=>s.toLowerCase()===status?.toLowerCase());
  const old=existing.find(r=>r.trainer===trainer);
  const fail=why=>{throw Error('Row '+(i+1)+' · '+why)};
  if(cells.length<6||cells.length>7||!label||label.length>100||!stage||!/^([A-Z]{2,12})[0-9]{3,14}$/.test(trainer))
    fail('Check ID, name, status and column order. Use tabs for names with commas.');
  if(seen.has(trainer))fail('Duplicate trainer ID.');
  seen.add(trainer);
  if(![a,b,c].every(v=>/^\d{1,4}$/.test(v)))fail('Enter a whole number for each photo count.');
  if(worked&&(!/^\d{4}-\d\d-\d\d$/.test(worked)||!Number.isFinite(Date.parse(worked))||new Date(worked).toISOString().slice(0,10)!==worked||worked>observed))fail('Check the last worked date.');
  if(old&&old.observed>observed)fail('A newer report is already saved.');
  if(old&&(old.label.toLowerCase()!==label.toLowerCase()||!old.active))fail('Review this changed name or archived ID individually.');
  return {trainer,label,stage,selfies:+a,poses:+b,historical:+c,worked:worked||null,observed,active:true,version:old?.version||0,member:old?.member||null};
 });
}
const css=`
:host{display:block;min-width:0;color:inherit;font:14px/1.48 system-ui;overflow-wrap:anywhere;--line:rgba(128,147,183,.35)}
*{box-sizing:border-box;min-width:0}h2,h3,p{margin:0}h2{font-size:20px;letter-spacing:-.5px}small{display:block;font-size:12px;opacity:.82}
section,form,article{border:1px solid var(--line);border-radius:18px;padding:16px;display:grid;gap:14px}article{gap:7px;padding:14px;margin:8px 0}
.top{background:#102c65;color:white;padding:18px;border-radius:18px;display:grid;gap:13px}.figures{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.figures b{font-size:23px;display:block}
.row{display:flex;align-items:center;flex-wrap:wrap;gap:8px;justify-content:space-between}.grow{flex:1 1 155px}.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
button,input,select,textarea{border:1px solid var(--line);border-radius:11px;color:inherit;background:transparent;padding:10px;font:inherit;min-height:44px;max-width:100%}
button{cursor:pointer;font-weight:650}button:disabled{opacity:.55}.primary{background:#164aca;color:white;border:0}.light{background:#cdf36b;color:#102142;border:0}button:hover{box-shadow:0 0 0 2px #7193ef}
input,select,textarea,label{display:block;width:100%;font-weight:500}input,textarea,select{margin-top:4px;font-size:16px}option{color:#14254a;background:white}
label:has(input[type=checkbox]){display:flex;gap:10px;align-items:center}input[type=checkbox]{width:20px;min-height:20px;flex:none}
.tag{padding:4px 9px;background:#e4edff;color:#173e9b;border-radius:14px;font-size:12px;font-weight:700}.good{background:#d5f5e5;color:#11604b}
.wrap{display:grid;gap:12px;margin-top:12px}.tip{padding:12px;background:#4285ff12;border-radius:12px}
[role=status]:not(:empty){padding:12px;border-radius:12px;background:#fff1cc;color:#674001}
summary{cursor:pointer;font-weight:650}code{display:block;white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0}
@media(max-width:460px){.pair{grid-template-columns:1fr}section,form{padding:12px}.top{padding:14px}.figures{gap:5px}.figures b{font-size:21px}}
`;
export function mountTrainplex(host,call){
 const root=host.shadowRoot||host.attachShadow({mode:'open'});
 root.innerHTML='<style>'+css+'</style><div class="wrap"><div role="status" aria-live="polite">Checking the TrainPlex list…</div><div id="view"></div></div>';
 const $=s=>root.querySelector(s),view=$('#view'),note=$('[role=status]');
 let data,selected,batch,query='',filter='',busy=false;
 const person=id=>data.people.find(p=>p.id===id);
 const label=r=>person(r.member)?.name||person(r.member)?.email||(r.member?'Review inactive link':'Unmatched');
 const tell=text=>{note.textContent=text;if(text)note.scrollIntoView({block:'nearest'})};
 const top=()=>host.scrollIntoView({block:'start'});
 const matching=r=>data.people.filter(p=>p.claim===r.trainer);
 function list(){
  const rows=data.rows.filter(r=>(filter==='Archived'?!r.active:r.active&&(!filter||(filter==='Unmatched'?!r.member:r.stage===filter)))&&
    [r.label,r.trainer,label(r),person(r.member)?.email].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  $('#list').innerHTML=rows.map(r=>`<article><div class="row"><strong class="grow">${esc(r.label)}</strong><span class="tag ${r.stage==='Accepted'?'good':''}">${r.active?r.stage:'Archived'}</span></div>
    <small>${esc(r.trainer)} · ${photos(r)} photos · Last worked ${date(r.worked)}</small>
    <div class="row"><span class="grow">${esc(label(r))}<small>Report ${date(r.observed)}${matching(r).some(p=>p.id!==r.member)?' · Check suggested ID':''}</small></span>${button('Review','edit',r.trainer)}</div></article>`).join('')||'<p class="tip">No entries in this view.</p>';
 }
 function home(){
  const s=data.summary,unmatched=data.rows.filter(r=>r.active&&!r.member).length;
  const pending=data.people.filter(p=>p.claim&&!data.rows.some(r=>r.active&&r.trainer===p.claim&&r.member===p.id));
  view.innerHTML=`<div class="wrap"><div class="top"><div class="row"><h2>TrainPlex active list</h2>${button('Refresh','reload')}</div>
   <div class="figures"><div><b>${s.total}</b>On list</div><div><b>${s.photos}</b>Photos</div><div><b>${s.accepted}</b>Accepted</div></div>
   <small>${s.waiting} not started · ${s.started} in progress · ${s.qc} with QC</small>
   <small>${s.total?'Report dates '+date(s.earliest)+(s.latest!==s.earliest?' – '+date(s.latest):''):'No report entered yet'} · Manual updates</small>
   <div class="row">${button('+ Add trainer','add','','light')}${button('Paste rows','import')}</div></div>
   <p class="tip">Only link a verified account. Contributors see their own status and group totals. TrainPlex acceptance does not approve a Vetella payout.</p>
   ${pending.length?'<details><summary>IDs to check · '+pending.length+'</summary>'+pending.map(p=>'<article><b>'+esc(p.name)+'</b><small>'+esc(p.email)+'</small><div class="row">'+esc(p.claim)+button('Check ID','check',p.claim)+'</div></article>').join('')+'</details>':''}
   <div class="row"><input class="grow" aria-label="Search active list" placeholder="Name or ID" id="find" value="${esc(query)}">
   <select class="grow" id="scope" aria-label="List filter">${opt('','All active',filter)+opt('Unmatched','Unmatched · '+unmatched,filter)+[...stages,'Archived'].map(v=>opt(v,v,filter)).join('')}</select></div>
   <div id="list"></div></div>`;
  list();
 }
 function edit(id=''){
  selected=data.rows.find(r=>r.trainer===id)||{trainer:id,active:true,version:0};
  const r=selected;
  const candidates=data.people.slice().sort((a,b)=>Number(!!b.claim&&b.claim===id)-Number(!!a.claim&&a.claim===id));
  view.innerHTML=`<form id="record"><div class="row"><h2>${r.version?'Update trainer':'Add trainer'}</h2>${button('Back','back')}</div>
    <p class="tip">Use a TrainPlex row for one participant. Check the individual record if a trainer has several participants.</p>
    <div class="pair">${input('Trainer ID','trainer',r.trainer,'required maxlength="26" '+(r.version?'readonly':'placeholder="TRNPLX…"'))}${input('Name on TrainPlex','label',r.label,'required maxlength="100"')}</div>
    <label>TrainPlex status<select name="stage" required>${opt('','Choose status',r.stage)+stages.map(s=>opt(s,s,r.stage)).join('')}</select></label>
    <div class="figures">${['selfies','poses','historical'].map((k,i)=>input(['Selfies','Poses','Historical'][i],k,r[k]??0,'required type="number" inputmode="numeric" min="0" max="9999"')).join('')}</div>
    <div class="pair">${input('Last worked (optional)','worked',r.worked,'type="date" max="'+today()+'"')}${input('Report date','observed',r.observed||today(),'required type="date" max="'+today()+'"')}</div>
    <label>Find a contributor<input type="search" id="personSearch" placeholder="Search name, email or suggested ID" autocomplete="off"></label>
    <label>Vetella contributor<select name="member">${opt('','Keep unmatched',r.member)}${candidates.map(p=>opt(p.id,(p.claim&&p.claim===id?'ID suggested · ':'')+(p.name||'Contributor')+' · '+p.email,r.member)).join('')}</select></label>
    <p id="match" class="tip"></p><label id="verify"><input type="checkbox" name="verified">I verified this trainer ID belongs to the selected contributor.</label>
    ${r.version?'<small>Last saved by '+esc(r.by||'Project team')+' · '+date(r.updated)+' · Version '+r.version+'</small>':''}
    <button class="primary">${!r.active?'Restore to active list':'Save to active list'}</button>
    ${r.version&&r.active?button('Archive and unlink','archive'):''}</form>`;
  check();
 }
 function check(){
  const f=$('#record').elements,id=f.trainer.value.trim().toUpperCase(),p=person(f.member.value);
  const matches=matching({trainer:id}).filter(x=>x.claim);
  if(!selected.version&&data.rows.some(x=>x.trainer===id)){
    f.trainer.setCustomValidity('This trainer ID is already saved. Use Review to update it.');
  }else f.trainer.setCustomValidity('');
  $('#match').textContent=(p?'Selected account · '+p.email+(p.claim?' · Suggested '+p.claim:''):'Unmatched entries only count towards group totals.')+
   (matches.length?' ID submitted by '+matches.map(x=>x.name||x.email).join(', ')+'. Check the identity before linking.':'');
  f.verified.checked=false;f.verified.required=!!p&&p.id!==selected.member;
  $('#verify').style.display=f.verified.required?'flex':'none';
 }
 function paste(){
  view.innerHTML=`<form id="paste"><div class="row"><h2>Paste TrainPlex rows</h2>${button('Back','back')}</div>
  <p>Use this column order with tabs or commas. One participant per trainer ID. Enter dates as YYYY-MM-DD.</p><code>${header}</code>
  <small>Statuses · ${stages.join(' / ')}</small>${input('Report date','observed',today(),'type="date" required max="'+today()+'"')}
  <label>Rows<textarea name="lines" rows="7" placeholder="TRNPLX12345,Example,In progress,2,0,0" required></textarea></label>
  <small>New IDs start unmatched. Existing links are kept. Missing IDs stay on the list until archived.</small><button class="primary">Preview updates</button></form>`;
 }
 async function refresh(rows){
  data=await call(rows?{op:'plex-publish',rows}:{op:'plex-list'});
  if(rows){query='';filter='';}
  home();tell(rows?'Saved '+rows.length+' '+(rows.length===1?'entry.':'entries.'):'');
 }
 async function run(fn){
  if(busy)return;
  busy=true;tell('');
  try{await fn()}catch(e){
    if(!data||e.status===403||e.status===401){data=null;view.innerHTML=button('Reload','reload');}
    tell(e.message||'Could not load the report. Please retry.');
  }finally{busy=false;}
 }
 root.addEventListener('input',e=>{
   if(e.target.id==='find'){query=e.target.value;list();}
   if(e.target.id==='personSearch'){
     const select=$('#record').elements.member,term=e.target.value.toLowerCase().trim();
     const matches=data.people.filter(p=>[p.name,p.email,p.claim].join(' ').toLowerCase().includes(term));
     const picked=person(select.value);
     if(picked&&!matches.includes(picked))matches.unshift(picked);
     select.innerHTML=opt('','Keep unmatched',select.value)+matches.map(p=>opt(p.id,(p.name||'Contributor')+' · '+p.email,select.value)).join('');
     return;
   }
   if(['member','trainer'].includes(e.target.name))check();
 });
 root.addEventListener('change',e=>{if(e.target.id==='scope'){filter=e.target.value;list();}});
 root.addEventListener('click',e=>{
  const b=e.target.closest('[data-do]');if(!b)return;
  run(async()=>{
   const {do:act,id}=b.dataset;
   if(act==='reload')return refresh();
   if(act==='back')home();
   if(act==='add'||act==='check'||act==='edit')edit(id);
   if(act==='import')paste();
   if(act==='archive'){
    if(!confirm('Archive this ID and remove its contributor link?'))return;
    await refresh([{...selected,member:null,active:false}]);
   }
   if(act==='publish')await refresh(batch);
   if(act==='revise'){$('#paste').style.display='grid';$('#preview').remove();}
   top();
  });
 });
 root.addEventListener('submit',e=>{
  e.preventDefault();e.stopPropagation();
  run(async()=>{
   const f=Object.fromEntries(new FormData(e.target));
   if(e.target.id==='paste'){
     batch=parseTrainplex(f.lines,f.observed,data.rows);
     e.target.style.display='none';
     view.insertAdjacentHTML('beforeend','<section id="preview"><h2>Check '+batch.length+(batch.length===1?' row':' rows')+'</h2>'+batch.map(r=>'<article><b>'+esc(r.label)+' · '+esc(r.trainer)+'</b>'+r.stage+' · '+photos(r)+' photos<small>'+esc(label(r))+' · '+date(r.observed)+'</small></article>').join('')+button('Publish updates','publish','','primary')+button('Edit rows','revise')+'</section>');
   }else{
     const row={...f,member:f.member||null,verified:f.verified==='on',worked:f.worked||null,active:true,version:selected.version,selfies:+f.selfies,poses:+f.poses,historical:+f.historical};
     if(selected.member&&selected.member!==row.member&&!confirm('This removes the previous contributor’s access to this status. Continue?'))return;
     await refresh([row]);
   }
   top();
  });
 });
 run(()=>refresh());
}
