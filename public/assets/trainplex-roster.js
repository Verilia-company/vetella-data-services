// TrainPlex progress for True Face. Anyone without a saved status has not joined yet.
export const stages=['Not yet joined','Not started','In progress','Awaiting review','Sent to QC','Sent back','Approved & paid','Rejected'];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>new Date(Date.now()+10800000).toISOString().slice(0,10);
const date=d=>d?new Date(d).toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'Africa/Kampala'}):'';
const opt=(id,title,value)=>'<option value="'+esc(id)+'" '+(id===value?'selected':'')+'>'+esc(title)+'</option>';
export const plexStage=r=>r?.stage||'Not yet joined';
export const plexPhotos=r=>(r?.selfies||0)+(r?.poses||0)+(r?.historical||0);
export const plexUploads=r=>{
 const n=plexPhotos(r);
 return n?n+(n===1?' photo':' photos')+(r.returned?' · '+r.returned+' sent back':''):'No uploads made';
};
// Contributor pay for one accepted True Face set, in US dollars. A set counts as earned once TrainPlex accepts it.
const setPay=4,dollars=n=>'$'+n;
export const plexMoney=r=>({'Sent to QC':dollars(setPay)+' earned · not paid yet','Approved & paid':dollars(setPay)+' earned · TrainPlex paid'})[plexStage(r)]||'No money earned';
export const plexTone=r=>({'Approved & paid':'good','Sent back':'warn','Rejected':'warn'})[plexStage(r)]||(r?.returned?'warn':'');
// The card on a person's page and in the TrainPlex list. Saving sends data-plex (the contributor) with the form.
export function plexCard(r,id){
 const stage=plexStage(r),blank=['Not yet joined','Not started'].includes(stage);
 const fact=(title,value,more='')=>'<div><small>'+title+'</small><b>'+esc(value)+'</b>'+(more?'<small>'+esc(more)+'</small>':'')+'</div>';
 const count=(title,key)=>'<label>'+title+'<input name="'+key+'" type="number" inputmode="numeric" min="0" max="9999" required value="'+(r?.[key]||0)+'"></label>';
 return '<div class="plexfacts">'+fact('Status',stage,r?.worked?'Last worked '+date(r.worked):'')+
   fact('Uploads',plexUploads(r),plexPhotos(r)?r.selfies+' selfies · '+r.poses+' poses · '+r.historical+' historical':'')+fact('Money',plexMoney(r))+'</div>'+
  '<form data-op="plex-set" data-plex="'+esc(id)+'" data-version="'+(r?.version||0)+'"><label>Update status<select name="stage">'+stages.map(s=>opt(s,s,stage)).join('')+'</select></label>'+
  '<div class="plexcounts"'+(blank?' hidden':'')+'>'+count('Selfies','selfies')+count('Head poses','poses')+count('Historical','historical')+count('Sent back','returned')+'</div>'+
  '<div class="plexcounts two"'+(stage==='Not yet joined'?' hidden':'')+'><label>TrainPlex number (optional)<input name="trainer" maxlength="26" autocomplete="off" value="'+esc(r?.trainer||'')+'" placeholder="3415"></label>'+
  '<label>Last worked (optional)<input name="worked" type="date" max="'+today()+'" value="'+esc(r?.worked||'')+'"></label></div>'+
  (r?.claim&&!r.trainer?'<small>They sent us this ID: '+esc(r.claim)+'</small>':'')+
  '<button class="primary">Save TrainPlex status</button>'+(r?.updated?'<small>Updated '+date(r.updated)+(r.by?' by '+esc(r.by):'')+'</small>':'')+'</form>';
}
// Hide the counts that do not apply to the chosen status.
export function plexToggle(select){
 const [counts,about]=select.form.querySelectorAll('.plexcounts');
 counts.hidden=['Not yet joined','Not started'].includes(select.value);
 about.hidden=select.value==='Not yet joined';
}
export function plexFields(form){
 const f=Object.fromEntries(new FormData(form));
 const gone=f.stage==='Not yet joined',blank=gone||f.stage==='Not started';
 const n=k=>blank?0:Number(f[k]);
 return {member:form.dataset.plex,version:Number(form.dataset.version),stage:f.stage,selfies:n('selfies'),poses:n('poses'),historical:n('historical'),returned:n('returned'),
   trainer:gone?null:f.trainer.trim()||null,worked:gone?null:f.worked||null};
}
export const plexStyles=`
.plexfacts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:0 0 12px}.plexfacts>div{padding:10px 12px;border-radius:12px;background:#eef3ff;color:#14254a}.plexfacts b{display:block;font-size:15px;line-height:1.3}.plexfacts small{display:block;color:#4b5b80}
.plexcounts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}.plexcounts.two{grid-template-columns:repeat(2,minmax(0,1fr))}.plexcounts[hidden]{display:none}
@media(max-width:560px){.plexfacts{grid-template-columns:1fr 1fr}.plexfacts>div:last-child{grid-column:1/-1}.plexcounts{grid-template-columns:1fr 1fr}}
`;
const words=s=>String(s||'').toLowerCase().replace(/[^\p{L}\p{N} ]/gu,' ').split(/\s+/).filter(Boolean).sort().join(' ');
// What vendors see in the TrainPlex list, matched to our statuses. Accepted there means sent to QC, not paid.
const report={draft:'In progress',submitted:'Awaiting review',accepted:'Sent to QC'};
export const header='Number,Name,Status,Selfies,Poses,Historical,Last worked';
export function parseTrainplex(text,observed,{status={},loose=[],people=[]}={}){
 const lines=text.trim().split(/\r?\n/),seen=new Set(),used=new Set();
 if(lines[0].replaceAll('\t',',').toLowerCase()===header.toLowerCase())lines.shift();
 if(!lines.length||lines.length>200)throw Error('Paste 1 to 200 rows.');
 return lines.map((line,i)=>{
  const cells=line.split(line.includes('\t')?'\t':',').map(s=>s.trim());
  const [id='',label,state='',a,b,c,worked]=cells,trainer=id.toUpperCase();
  const stage=report[state.toLowerCase()]||stages.find(s=>s.toLowerCase()===state.toLowerCase());
  const fail=why=>{throw Error('Row '+(i+1)+' · '+why)};
  if(cells.length<6||cells.length>7||!label||label.length>100||!stage||!/^([A-Z]{2,12})?[0-9]{3,14}$/.test(trainer))
    fail('Check the number, name, status and column order. Use tabs for names with commas.');
  if(seen.has(trainer))fail('This number appears twice.');
  seen.add(trainer);
  if(![a,b,c].every(v=>/^\d{1,4}$/.test(v)))fail('Enter a whole number for each photo count.');
  if(worked&&(!/^\d{4}-\d\d-\d\d$/.test(worked)||!Number.isFinite(Date.parse(worked))||new Date(worked).toISOString().slice(0,10)!==worked||worked>observed))fail('Check the last worked date.');
  const linked=Object.entries(status).find(([,r])=>r.trainer===trainer),single=loose.find(r=>r.trainer===trainer);
  // Suggest a contributor only when exactly one has the same name.
  const same=linked||single?[]:people.filter(p=>words(p.name)===words(label)&&!status[p.id]?.trainer);
  const member=linked?.[0]||(same.length===1?same[0].id:null);
  const old=linked?.[1]||single||status[member];
  if(member&&used.has(member))fail('This contributor is already on another row.');
  used.add(member||i);
  if(old?.observed>observed)fail('A newer update is already saved.');
  return {trainer,label,stage,selfies:+a,poses:+b,historical:+c,returned:old?.returned||0,worked:worked||null,observed,active:true,version:old?.version||0,member};
 });
}
const css=`
:host{display:block;min-width:0;color:inherit;font:14px/1.48 system-ui;overflow-wrap:anywhere;--line:rgba(128,147,183,.35)}
*{box-sizing:border-box;min-width:0}h2,p{margin:0}h2{font-size:20px;letter-spacing:-.5px}small{display:block;font-size:12px;opacity:.85}
.wrap{display:grid;gap:12px;margin-top:12px}
.top{background:#102c65;color:white;padding:18px;border-radius:18px;display:grid;gap:13px}.figures{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}.figures b{font-size:23px;display:block}
.row{display:flex;align-items:center;flex-wrap:wrap;gap:8px;justify-content:space-between}.grow{flex:1 1 155px}
form,section{border:1px solid var(--line);border-radius:18px;padding:16px;display:grid;gap:12px}details form{border:0;padding:0}
button,input,select,textarea{border:1px solid var(--line);border-radius:11px;color:inherit;background:transparent;padding:10px;font:inherit;min-height:44px;max-width:100%}
button{cursor:pointer;font-weight:650}button:disabled{opacity:.55}.primary{background:#164aca;color:white;border:0}button:hover{box-shadow:0 0 0 2px #7193ef}
input,select,textarea,label{display:block;width:100%;font-weight:500}label input,label textarea,label select{margin-top:4px}input,select,textarea{font-size:16px}option{color:#14254a;background:white}
.find{display:grid;grid-template-columns:2fr 1fr;gap:10px}.chips{display:flex;gap:8px;overflow-x:auto;padding:3px}.chips button{flex:none;white-space:nowrap;border-radius:22px;padding:8px 14px}.chips [aria-pressed=true]{background:#164aca;color:white;border-color:#164aca}
.person{border:1px solid var(--line);border-radius:14px;margin:8px 0}.person summary{display:flex;align-items:center;gap:10px;padding:12px 14px;cursor:pointer;list-style:none}.person summary::-webkit-details-marker{display:none}.person[open] summary{border-bottom:1px solid var(--line)}.person .open{padding:14px}
.tag{padding:4px 10px;background:#e4edff;color:#173e9b;border-radius:14px;font-size:12px;font-weight:700;white-space:nowrap}.good{background:#d5f5e5;color:#11604b}.warn{background:#ffe9cf;color:#7a3d00}
.tip{padding:12px;background:#4285ff12;border-radius:12px}[role=status]:not(:empty){padding:12px;border-radius:12px;background:#fff1cc;color:#674001}code{display:block;white-space:pre-wrap}
@media(max-width:560px){.find{grid-template-columns:1fr 1fr}.figures{grid-template-columns:1fr 1fr}form,section{padding:12px}}
`+plexStyles;
export function mountTrainplex(host,call){
 const root=host.shadowRoot||host.attachShadow({mode:'open'});
 root.innerHTML='<style>'+css+'</style><div class="wrap"><div role="status" aria-live="polite">Loading TrainPlex…</div><div id="view"></div></div>';
 const $=s=>root.querySelector(s),view=$('#view'),note=$('[role=status]');
 let data,batch,busy=false;
 // The chosen filters stay through a refresh of the page.
 const key='trainplex-view',saved=(()=>{try{return JSON.parse(sessionStorage.getItem(key))||{}}catch{return {}}})();
 let query=saved.query||'',filter=saved.filter||'',admin=saved.admin||'';
 const remember=()=>{try{sessionStorage.setItem(key,JSON.stringify({query,filter,admin}))}catch{}};
 // Everyone, one follow-up admin's people, or those without an admin.
 const group=()=>data.people.filter(p=>!admin||(p.admin||'none')===admin);
 const button=(title,act,id='',style='')=>'<button type="button" class="'+style+'" data-do="'+act+'" data-id="'+esc(id)+'">'+title+'</button>';
 const tell=text=>{note.textContent=text;if(text)note.scrollIntoView({block:'nearest'})};
 const pickPerson=value=>opt('','Not linked',value||'')+data.people.map(p=>opt(p.id,(p.name||'Contributor')+' · '+p.email,value)).join('');
 function list(){
  const rows=group().filter(p=>(!filter||plexStage(data.status[p.id])===filter)&&
    [p.name,p.email,data.status[p.id]?.trainer].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
   .sort((a,b)=>(plexStage(data.status[a.id])==='Not yet joined')-(plexStage(data.status[b.id])==='Not yet joined'));
  $('#list').innerHTML=rows.map(p=>{
   const r=data.status[p.id];
   return '<details class="person" data-person="'+esc(p.id)+'"><summary><span class="grow"><strong>'+esc(p.name||p.email)+'</strong><small>'+esc([plexUploads(r),plexMoney(r),p.admin||'No follow-up admin'].join(' · '))+'</small></span><span class="tag '+plexTone(r)+'">'+esc(plexStage(r))+'</span></summary><div class="open"></div></details>';
  }).join('')||'<p class="tip">Nobody matches this view.</p>';
 }
 function home(){
  const admins=[...new Set(data.people.map(p=>p.admin).filter(Boolean))].sort();
  if(admin&&admin!=='none'&&!admins.includes(admin))admin='';
  const all=group(),photos=admin?all.reduce((sum,p)=>sum+plexPhotos(data.status[p.id]),0):data.summary.photos;
  const n=name=>all.filter(p=>plexStage(data.status[p.id])===name).length,earned=n('Sent to QC')+n('Approved & paid');
  view.innerHTML='<div class="wrap"><div class="top"><div class="row"><h2>TrainPlex</h2><div class="row">'+button('Paste rows','import')+button('Refresh','reload')+'</div></div>'+
   '<div class="figures"><div><b>'+(all.length-n('Not yet joined'))+' of '+all.length+'</b>Joined</div><div><b>'+photos+'</b>Photos</div><div><b>'+dollars(setPay*earned)+'</b>Earned · '+earned+(earned===1?' person':' people')+'</div><div><b>'+dollars(setPay*n('Approved & paid'))+'</b>Paid by TrainPlex</div></div></div>'+
   '<div class="chips" role="group" aria-label="Filter by status">'+['',...stages.filter(x=>n(x)||x===filter)].map(x=>'<button type="button" data-do="filter" data-id="'+esc(x)+'" aria-pressed="'+(x===filter)+'">'+(x?esc(x)+' · '+n(x):'Everyone · '+all.length)+'</button>').join('')+'</div>'+
   '<div class="find"><input aria-label="Search people" placeholder="Name, email or number" id="find" value="'+esc(query)+'"><select aria-label="Filter by admin" id="admin">'+opt('','All admins',admin)+admins.map(a=>opt(a,a,admin)).join('')+(data.people.some(p=>!p.admin)||admin==='none'?opt('none','No follow-up admin',admin):'')+'</select></div><div id="list"></div>'+
   (data.loose.length?'<section><h2>On TrainPlex, not linked</h2>'+data.loose.map((r,i)=>'<div class="row"><span class="grow"><strong>'+esc(r.label)+'</strong><small>'+esc(r.trainer+' · '+r.stage+' · '+plexUploads(r))+'</small></span><select class="grow" data-link="'+i+'" aria-label="Link '+esc(r.label)+'">'+pickPerson('')+'</select>'+button('Remove','drop',i)+'</div>').join('')+'</section>':'')+
   '<small>Updated by hand. TrainPlex status never approves a Vetella payout.</small></div>';
  list();
 }
 function paste(text='',observed=today()){
  view.innerHTML='<form id="paste"><div class="row"><h2>Paste TrainPlex rows</h2>'+button('Back','back')+'</div><p>One person per line, with tabs or commas. Dates as YYYY-MM-DD.</p><code>'+header+'</code>'+
  '<small>Statuses: Draft, Submitted or Accepted as TrainPlex shows them, or '+esc(stages.slice(1).join(', '))+'.</small><label>Report date<input name="observed" type="date" required max="'+today()+'" value="'+observed+'"></label>'+
  '<label>Rows<textarea name="lines" rows="7" placeholder="3415,Example Name,Draft,2,0,0" required>'+esc(text)+'</textarea></label><button class="primary">Check rows</button></form>';
 }
 function preview(text,observed){
  view.innerHTML='<section><div class="row"><h2>Check '+batch.length+(batch.length===1?' row':' rows')+'</h2>'+button('Edit rows','revise')+'</div>'+batch.map((r,i)=>'<div class="row"><span class="grow"><strong>'+esc(r.label)+'</strong><small>'+esc(r.trainer+' · '+r.stage+' · '+plexUploads(r))+'</small></span><select class="grow" data-row="'+i+'" aria-label="Contributor for '+esc(r.label)+'">'+pickPerson(r.member)+'</select></div>').join('')+button('Save '+batch.length+(batch.length===1?' row':' rows'),'publish','','primary')+'</section>';
  preview.text=text;preview.observed=observed;
 }
 async function refresh(rows){
  const next=await call(rows?{op:'plex-publish',rows}:{op:'plex-list'});
  data=next;home();if(rows)tell('Saved.');
 }
 async function run(fn){
  if(busy)return;
  busy=true;tell('');
  try{await fn()}catch(e){
    if(!data||e.status===403||e.status===401){data=null;view.innerHTML=button('Reload','reload');}
    tell(e.message||'Could not load TrainPlex. Please retry.');
  }finally{busy=false;}
 }
 root.addEventListener('toggle',e=>{
  const box=e.target.open&&e.target.querySelector?.('.open');
  if(box&&!box.innerHTML)box.innerHTML=plexCard(data.status[e.target.dataset.person],e.target.dataset.person);
 },true);
 root.addEventListener('input',e=>{if(e.target.id==='find'){query=e.target.value;list();remember();}});
 root.addEventListener('change',e=>{
  const el=e.target;
  if(el.name==='stage')plexToggle(el);
  if(el.id==='admin'){admin=el.value;home();remember();$('#admin').focus();}
  if(el.dataset.row){const r=batch[el.dataset.row];r.member=el.value||null;
    const old=Object.values(data.status).find(x=>x.trainer===r.trainer)||data.loose.find(x=>x.trainer===r.trainer)||data.status[r.member];r.version=old?.version||0;}
  if(el.dataset.link&&el.value){const r=data.loose[el.dataset.link];run(()=>refresh([{...r,member:el.value}]));}
 });
 root.addEventListener('click',e=>{
  const b=e.target.closest('[data-do]');if(!b)return;
  run(async()=>{
   const {do:act,id}=b.dataset;
   if(act==='reload')return refresh();
   if(act==='back')home();
   if(act==='filter'){filter=id;home();remember();}
   if(act==='import')paste();
   if(act==='revise')paste(preview.text,preview.observed);
   if(act==='publish')await refresh(batch);
   if(act==='drop'&&confirm('Remove '+data.loose[id].label+' from the list?'))await refresh([{...data.loose[id],active:false}]);
  });
 });
 root.addEventListener('submit',e=>{
  e.preventDefault();e.stopPropagation();
  run(async()=>{
   if(e.target.id==='paste'){
    const f=Object.fromEntries(new FormData(e.target));
    batch=parseTrainplex(f.lines,f.observed,data);preview(f.lines,f.observed);host.scrollIntoView({block:'start'});return;
   }
   await call({op:'plex-set',...plexFields(e.target)});
   await refresh();tell('Saved.');
  });
 });
 run(()=>refresh());
}
