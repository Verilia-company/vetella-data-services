// The server scopes data. Keep management controls out of the contributor dashboard.
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const icons={People:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 3a4 4 0 1 0 .01 8A4 4 0 0 0 9 3 M17 4q6 4 0 7 M18 15q4 1 4 6',Reports:'M5 3h14v18H5z M9 8h6 M9 12h6 M9 16h3',Chat:'M3 4h18v13H9l-6 4z',Team:'M12 2l9 4v6q-1 6-9 10-8-4-9-10V6z M8 12l3 3 5-6',Refresh:'M20 10a8 8 0 1 0 0 5 M20 4v6h-6'};
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="2"><path d="'+icons[k]+'"/></svg>';
const style=`<style>
:host{display:block;min-width:0;font:15px/1.5 system-ui;color:#152b50;overflow-wrap:anywhere}
*{box-sizing:border-box}section{background:#f5f8ff;border:1px solid #d7e1f1;padding:clamp(12px,3vw,24px);margin:12px 0;border-radius:22px}
button,input,select,textarea{font:inherit;max-width:100%;min-width:0;border:1px solid #cdd9ec;background:white;color:#142b53;padding:10px 12px;border-radius:12px;min-height:44px}
input,textarea,select{width:100%;font-size:16px}button{display:inline-flex;align-items:center;justify-content:center;gap:6px;font-weight:650;cursor:pointer}button:hover{border-color:#2157d6}
button.primary,button[aria-pressed=true]{background:#214dc6;color:white;border-color:#214dc6}button:disabled{opacity:.6}
.row,nav{display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:space-between}nav button{flex:1;font-size:14px}
.grid,form,article{display:grid;gap:10px;min-width:0}article{background:white;border-radius:15px;padding:14px;border:1px solid #dee6f4}
small{color:#506583;font-size:13px}b{font-size:16px}h2,p{margin:0}h2{font-size:21px}strong{color:#1749c7}
.warn{color:#a43813}summary{cursor:pointer;padding:8px 0;font-weight:600}form{margin-top:8px}
.stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}.stats div{background:white;border-radius:12px;padding:10px}.stats b{display:block;font-size:21px}
.person{text-align:left;display:grid;justify-content:stretch;gap:2px;width:100%}.person span{font-size:14px;font-weight:400}
@media(max-width:430px){nav{display:grid;grid-template-columns:1fr 1fr}button{padding:9px}.stats div{padding:7px}}
</style>`;
const success=p=>['Approved','Paid'].includes(p.stage);
const failed=p=>['Rejected','Failed'].includes(p.stage);
const rate=(list,test)=>list.length?Math.round(100*list.filter(test).length/list.length)+'%':'—';
const option=(v,label=v,selected=false)=>'<option value="'+esc(v)+'" '+(selected?'selected':'')+'>'+esc(label)+'</option>';
const submit=label=>'<button class="primary">'+label+'</button>';
const noteBox='<textarea name="detail" aria-label="Message" required maxlength="1800" placeholder="Write a message"></textarea>';
export function teamPanel(node,api){
 if(!node)return;
 const shadow=node.shadowRoot||node.attachShadow({mode:'open'});
 const view=document.createElement('div');shadow.replaceChildren(view);
 let data,tab='People',person='',open=false,filter='',busy=false,disposed=false,timer,notice='',query='';
 const get=s=>view.querySelector(s);
 async function load(input={},quiet=false){
  if(busy||disposed)return;
  busy=true;
  view.querySelectorAll('button').forEach(b=>b.disabled=true);
  try{
   const next=await api('team',{project:data?.project,...input});
   if(disposed)return;
   if(next?.error)throw Error();
   if(!next?.projects){view.innerHTML='';data=null;clearInterval(timer);return}
   if(data?.project!==next.project){tab='People';person=filter=query=''}
   if(input.op){notice='Saved';if(input.op==='assign')person=''}
   else if(!quiet)notice='';
   data=next;
   if(!quiet||!shadow.activeElement)draw();
  }catch{
   if(!disposed&&data){
    if(get('[role=status]'))get('[role=status]').textContent='Unable to sync. Check your access and retry.';
   }
  }finally{busy=false;view.querySelectorAll('button').forEach(b=>b.disabled=false)}
 }
 function draw(){
  const {manager,root,project,projects,award,points}=data;
  const rows=data.people||[],team=data.team||[],logs=data.reports||[],messages=data.messages||[];
  const agents=team.filter(t=>t.duty==='follow');
  const active=rows.find(p=>p.person===person);
  const title=projects.find(p=>p.id===project)?.title;
  const mine=logs.filter(l=>l.person===person);
  const action=(op,label,value='')=>`<button type="button" data-op="${op}" data-value="${esc(value)}">${label}</button>`;
  const chat=to=>`<form data-kind="post">${noteBox}${submit(to?'Message contributor':'Post to project')}</form>`+
   messages.filter(m=>(m.recipient||'')===to).map(m=>`<article><small>${esc(m.display_name)} · ${esc(new Date(m.created_at).toLocaleString())}</small><p>${esc(m.message)}</p>${!to&&manager?action('hide','Remove message',m.id):''}</article>`).join('');
  const report=l=>`<article><small>${esc(l.actor)} · ${esc(new Date(l.at_time).toLocaleString())}</small><b>${esc(l.person)}</b><p>${esc(l.detail)}</p><strong>${esc(l.review)} · ${l.points} pts</strong>
  ${manager&&l.review==='Pending'?'<div class="row">'+(rows.some(p=>p.person===l.person&&success(p))?action('confirm','Confirm '+award+' pts',l.seq):'<small>Awaiting approval</small>')+action('decline','Decline',l.seq)+'</div>':''}</article>`;
  let body='';
  if(tab==='People'&&active){
   body=`${action('back','← All people')}<article><h2>${esc(active.name||person)}</h2><p>${esc(person)} · ${esc(active.phone)}</p>
   <strong>${esc(active.stage)}</strong><p>${esc(active.milestone)} ${esc(active.issue)}</p><small>${esc(active.activity)} · Assigned to ${esc(active.agent||'nobody')}</small>
   ${manager?agents.length?`<form data-kind="assign"><label>Assign to<select name="detail">${agents.map(a=>option(a.member,a.member,a.member===active.agent)).join('')}</select></label>${submit('Update allocation')}</form>`:'Add follow-up admins in Team.':
   `<form data-kind="report"><label>Outcome<select name="outcome">${['Reached','No reply','Technical issue','Needs help','Completed'].map(v=>option(v)).join('')}</select></label><textarea name="detail" required maxlength="950" placeholder="What happened? What’s next?" aria-label="Report details"></textarea><label>Next follow-up<input type="date" name="next"></label>${submit('Save report')}</form>`}</article>
   <details><summary>Private project chat</summary>${chat(person)}</details>${mine.map(report).join('')}`;
  }else if(tab==='People'){
   person='';
   body=`<div class="stats">${[['People',rows.length],['Success',rate(rows,success)],['Failure',rate(rows,failed)]].map(([k,v])=>'<div><small>'+k+'</small><b>'+v+'</b></div>').join('')}</div>
   <small>Of all allocations or signups. Only failed or rejected work counts as failure.</small>
   <select aria-label="Filter by stage" id="stage">${option('','All stages')}${[...new Set(rows.map(p=>p.stage))].map(s=>option(s,s+' ('+rows.filter(p=>p.stage===s).length+')',filter===s)).join('')}</select>
   <input id="search" aria-label="Find a contributor" placeholder="Search by name or email" value="${esc(query)}">
   ${rows.filter(p=>!filter||p.stage===filter).sort((a,b)=>Number(b.stage==='Blocked')-Number(a.stage==='Blocked')).map(p=>`<button class="person" data-op="person" data-value="${esc(p.person)}"><b>${esc(p.name||p.person)}</b><span class="${failed(p)||p.stage==='Blocked'?'warn':''}">${esc([p.stage,p.milestone,p.issue].filter(Boolean).join(' · '))}</span><small>${esc(p.person)}${manager?' · '+esc(p.agent||'Unassigned'):''}</small></button>`).join('')||'<p>No people in this view.</p>'}`;
  }else if(tab==='Reports')body=`<p>${manager?'Review reports after verified approval.':points+' confirmed points.'} One credit per contributor · ${award} pts</p>${logs.map(report).join('')||'No reports yet.'}`;
  else if(tab==='Chat')body=chat('');
  else if(tab==='Team'&&manager){
   const editor=edit=>`<form data-kind="${edit?'edit':'create'}"><label>Title<input required minlength="3" maxlength="100" name="detail" value="${edit?esc(title):''}"></label><label>Description<textarea name="description" required maxlength="3000">${edit?esc(data.description):''}</textarea></label>${submit(edit?'Save changes':'Create draft')}</form>`;
   body=`${root?`<article><b>Project access</b><form data-kind="grant"><input aria-label="Verified account email" required type="email" name="person" placeholder="Account email"><select aria-label="Role" name="detail">${option('follow','Follow-up admin')}${option('lead','Project admin')}${option('remove','Remove project access')}</select>${submit('Update access')}</form></article>`:''}
   ${team.map(a=>{const batch=rows.filter(p=>p.agent===a.member);return `<article><b>${esc(a.member)}</b><small>${a.duty==='lead'?'Project admin':batch.length+' allocated · '+rate(batch,success)+' success · '+rate(batch,failed)+' failure · '+logs.filter(l=>l.actor===a.member).reduce((n,l)=>n+l.points,0)+' pts'}</small></article>`}).join('')}
   <details><summary>Edit project</summary>${editor(true)}</details><details><summary>+ New project</summary>${editor(false)}</details>
   ${root?`<details><summary>Success points</summary><form data-kind="rule"><label>Points per confirmed success<input type="number" required min="1" max="9999" name="detail" value="${award}"></label>${submit('Save points')}</form></details>`:''}`;
  }
  view.innerHTML=style+`<section class="grid"><div class="row"><div><small>${root?'Super admin':manager?'Project admin':'Follow-up admin'}</small><h2>Project desk</h2></div>${action('toggle',open?'Close':'Open desk')}</div>
  ${open?`<select id="project" aria-label="Project">${projects.map(p=>option(p.id,p.title+' · '+p.status,p.id===project)).join('')}</select>
  <nav>${(manager?['People','Reports','Chat','Team']:['People','Reports']).map(k=>`<button aria-pressed="${k===tab}" data-tab="${k}">${icon(k)}${k}</button>`).join('')}</nav>
  <div class="row"><small role="status">${notice||'Updates every 45s when idle'}</small>${action('refresh',icon('Refresh')+' Refresh')}</div>${body}`:''}</section>`;
  search();
 }
 function search(){view.querySelectorAll('.person').forEach(b=>b.style.display=b.textContent.toLowerCase().includes(query.toLowerCase())?'':'none')}
 view.oninput=e=>{if(e.target.id==='search'){query=e.target.value;search()}};
 view.onchange=e=>{if(e.target.id==='stage'){filter=e.target.value;draw()}if(e.target.id==='project')load({project:e.target.value})};
 view.onclick=e=>{
  const b=e.target.closest('button');if(!b||busy)return;
  const {op,value,tab:t}=b.dataset;
  notice='';
  if(t){tab=t;person=''}
  else if(op==='toggle')open=!open;
  else if(op==='back'||op==='person')person=value;
  else if(op==='refresh')return load();
  else if(['hide','confirm','decline'].includes(op)){
   if(confirm(b.textContent+'?'))load({op,person:data.reports?.find(l=>String(l.seq)===value)?.person,detail:value});
   return;
  }else return;
  draw();
 };
 view.onsubmit=e=>{
  e.preventDefault();const op=e.target.dataset.kind;
  const input={op,person:person||undefined,...Object.fromEntries(new FormData(e.target))};
  if(op==='report')input.detail=input.outcome+' · '+input.detail+(input.next?' · Next '+input.next:'');
  if(op==='grant'&&!confirm(input.person+' · '+input.detail+' on this project?'))return;
  load(input);
 };
 load();
 timer=setInterval(()=>{if(open&&!document.hidden&&!shadow.activeElement&&!get('details[open]')&&![...view.querySelectorAll('textarea')].some(t=>t.value))load({},true)},45000);
 return ()=>{disposed=true;clearInterval(timer);view.innerHTML='';view.onchange=view.onclick=view.oninput=view.onsubmit=null};
}
