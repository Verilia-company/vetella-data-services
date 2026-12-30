// Voice talent list for administrators: filter native speakers, listen, contact and mark who fits a client.
import {voiceLanguages,genders,ages,statuses,languageOf} from './voice-options.js';
const html=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clock=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
const digits=p=>String(p||'').replace(/[^\d]/g,'');
const shareUrl=code=>'https://vetelladata.com/voices'+(code?'?lang='+code:'');
const styles=`
:host{display:block;background:#f4f7fc;color:#122846;min-height:100dvh;font:15px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;color-scheme:light;--blue:#174fd2;--line:#dfe7f2;--quiet:#526780}
*{box-sizing:border-box}main{margin:auto;max-width:1040px;padding:18px 14px 60px}h1,h2,p{margin:0}h1{font-size:26px;letter-spacing:-.02em}
.top{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}.sub{color:var(--quiet);font-size:14px}
.panel{background:white;border:1px solid var(--line);border-radius:16px;padding:14px;margin-top:12px}
.counts{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.counts button{border-radius:999px;padding:6px 12px;font-size:14px}.counts .on{background:#163c85;color:white;border-color:#163c85}
.filters{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}select,input,textarea{width:100%;font:inherit;border:1px solid #cbd7e7;border-radius:10px;padding:9px 10px;background:white;color:inherit}
textarea{min-height:60px;resize:vertical;font-weight:400}
button,.button{font:inherit;font-weight:650;border-radius:10px;border:1px solid #cbd7e7;background:white;color:#163c85;padding:8px 12px;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;gap:6px;justify-content:center}
button.primary{background:var(--blue);border-color:var(--blue);color:white}button:disabled{opacity:.6}
.card{display:grid;grid-template-columns:1fr 280px;gap:14px}@media(max-width:760px){.card{grid-template-columns:1fr}}
.name{font-size:17px;font-weight:750}.meta{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}.pill{background:#eef4ff;color:#123878;border-radius:999px;padding:3px 10px;font-size:13px;font-weight:600}
.badge{border-radius:999px;padding:3px 10px;font-size:13px;font-weight:750;background:#e2f6ec;color:#16804a}.badge.Fair{background:#fff4d6;color:#8a5a00}.badge.Poor{background:#fde4e2;color:#a0201c}
.contact{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.side{display:grid;gap:8px;align-content:start}audio{width:100%}
.share{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.share button{font-size:13px;padding:6px 10px}.empty{text-align:center;padding:30px}
.error{color:#a0201c;font-weight:600}.error:empty{display:none}.saved{color:#16804a;font-size:13px;font-weight:650}[hidden]{display:none!important}`;
export function toCsv(rows){
 const cell=v=>{const s=String(v??'');return /[",\n]/.test(s)||/^[=+\-@]/.test(s)?'"'+(/^[=+\-@]/.test(s)?"'":'')+s.replaceAll('"','""')+'"':s;};
 const head=['Name','Email','Phone','Country','City','Language','Dialect','Gender','Age','Also speaks','Length','Quality','Status','Note','Recorded'];
 return [head,...rows.map(v=>[v.name,v.email,v.phone,v.country,v.city,languageOf(v.native)?.name,v.dialect,v.gender,v.age,(v.others||[]).join('; '),
   clock(Number(v.seconds)),v.quality?.label,v.status,v.note,String(v.updated||'').slice(0,10)])].map(r=>r.map(cell).join(',')).join('\n');
}
export function matches(v,f){
 const q=f.q.trim().toLowerCase();
 return (!f.native||v.native===f.native)&&(!f.dialect||v.dialect===f.dialect)&&(!f.gender||v.gender===f.gender)&&(!f.age||v.age===f.age)&&
   (!f.status||v.status===f.status)&&(!q||[v.name,v.email,v.phone,v.country,v.city,v.note,...(v.others||[])].some(x=>String(x||'').toLowerCase().includes(q)));
}
export function mountVoiceReview(node,call){
 const root=node.shadowRoot||node.attachShadow({mode:'open'});
 let voices=[],f={native:'',dialect:'',gender:'',age:'',status:'',q:''};
 const show=body=>{root.innerHTML='<style>'+styles+'</style><main>'+body+'</main>';};
 const $=s=>root.querySelector(s);
 async function load(){
   show('<p class="sub">Loading voice talent…</p>');
   try{({voices}=await call({op:'list'}));}
   catch(e){return show('<div class="panel"><h1>Voice talent</h1><p class="error">'+html(e.message)+'</p><button data-retry>Try again</button></div>');}
   render();
 }
 function select(name,label,options,value){
   return '<label class="sub">'+label+'<select name="'+name+'"><option value="">All</option>'+options.map(([v,t])=>'<option value="'+html(v)+'"'+(v===value?' selected':'')+'>'+html(t)+'</option>').join('')+'</select></label>';
 }
 function render(){
   const shown=voices.filter(v=>matches(v,f)),lang=languageOf(f.native);
   const dialects=[...new Set(voices.filter(v=>v.native===f.native&&v.dialect).map(v=>v.dialect))].sort();
   show('<div class="top"><div><h1>Voice talent</h1><p class="sub">'+voices.length+' native speaker'+(voices.length===1?'':'s')+' · '+voices.filter(v=>v.status==='New').length+' to review</p></div>'+
     '<div style="display:flex;gap:8px"><a class="button" href="/workspace">Workspace</a><button data-csv>Download CSV ('+shown.length+')</button></div></div>'+
     '<div class="panel"><b>Share the sign-up link</b><p class="sub">Each link shows its own flyer when posted on LinkedIn, WhatsApp, Facebook or X.</p><div class="share">'+
     '<button data-copy="">All languages</button>'+voiceLanguages.map(l=>'<button data-copy="'+l.code+'">'+html(l.name)+'</button>').join('')+'</div></div>'+
     '<div class="counts">'+[['','All',voices.length],...voiceLanguages.map(l=>[l.code,l.name,voices.filter(v=>v.native===l.code).length])].map(([c,n,k])=>'<button data-native="'+c+'" class="'+(f.native===c?'on':'')+'">'+html(n)+' · '+k+'</button>').join('')+'</div>'+
     '<div class="panel filters">'+(lang?.dialects?select('dialect','Dialect',dialects.map(d=>[d,d]),f.dialect):'')+select('gender','Gender',genders.map(g=>[g,g]),f.gender)+
     select('age','Age',ages.map(a=>[a,a]),f.age)+select('status','Status',statuses.map(s=>[s,s]),f.status)+
     '<label class="sub">Search<input name="q" value="'+html(f.q)+'" placeholder="Name, phone, country…"></label></div>'+
     (shown.length?shown.map(card).join(''):'<div class="panel empty"><p class="sub">'+(voices.length?'No one matches these filters.':'No voice profiles yet. Share the link above to invite native speakers.')+'</p></div>'));
 }
 function card(v){
   const l=languageOf(v.native),q=v.quality||{},phone=digits(v.phone);
   return '<article class="panel card" data-email="'+html(v.email)+'"><div><div class="name">'+html(v.name)+'</div><p class="sub">'+html([v.city,v.region,v.country].filter(Boolean).join(', '))+'</p>'+
     '<div class="meta"><span class="pill">'+html(l?.name)+(v.dialect?' · '+html(v.dialect):'')+'</span><span class="pill">'+html(v.gender)+'</span><span class="pill">'+html(v.age)+'</span>'+
     (v.others?.length?'<span class="pill">Also: '+html(v.others.join(', '))+'</span>':'')+'</div>'+
     '<p class="sub">'+clock(Number(v.seconds))+' · '+Math.round(Number(v.sample_rate)/100)/10+' kHz lossless · '+(Number(v.bytes)/1048576).toFixed(1)+' MB · '+
     (q.label?'<span class="badge '+html(q.label)+'">'+html(q.label)+'</span>':'')+(Number.isFinite(q.snrDb)?' SNR '+Math.round(q.snrDb)+' dB':'')+(Number.isFinite(q.noiseDb)?' · noise '+Math.round(q.noiseDb)+' dBFS':'')+
     ' · recorded '+html(new Date(v.updated).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}))+'</p>'+
     '<div class="contact">'+(phone?'<a class="button" href="tel:+'+phone+'">Call</a><a class="button" target="_blank" rel="noopener" href="https://wa.me/'+phone+'">WhatsApp</a>':'')+
     '<a class="button" href="mailto:'+html(v.email)+'">Email</a><span class="sub" style="align-self:center">'+html(v.phone||'')+' · '+html(v.email)+'</span></div></div>'+
     '<div class="side"><div data-player><button data-play>▶ Play recording</button></div>'+
     '<select data-status>'+statuses.map(s=>'<option'+(s===v.status?' selected':'')+'>'+s+'</option>').join('')+'</select>'+
     '<textarea data-note maxlength="1000" placeholder="Notes for the team (accent, tone, suitable projects)">'+html(v.note||'')+'</textarea>'+
     '<button class="primary" data-save>Save</button><span class="saved" data-saved></span><span class="error" data-error></span></div></article>';
 }
 root.addEventListener('click',async e=>{
   const t=e.target.closest('button');if(!t)return;
   if(t.hasAttribute('data-retry'))return load();
   if(t.hasAttribute('data-native')){f={...f,native:t.dataset.native,dialect:''};return render();}
   if(t.hasAttribute('data-copy')){const url=shareUrl(t.dataset.copy);await navigator.clipboard?.writeText(url).catch(()=>{});t.textContent='Copied ✓';setTimeout(render,1200);return;}
   if(t.hasAttribute('data-csv')){
     const url=URL.createObjectURL(new Blob(['\ufeff'+toCsv(voices.filter(v=>matches(v,f)))],{type:'text/csv'}));
     Object.assign(document.createElement('a'),{href:url,download:'voice-talent.csv'}).click();setTimeout(()=>URL.revokeObjectURL(url),5000);return;
   }
   const article=t.closest('[data-email]');if(!article)return;
   const email=article.dataset.email;
   if(t.hasAttribute('data-play')){
     const holder=t.closest('[data-player]');holder.innerHTML='<p class="sub">Loading…</p>';
     try{const {url}=await call({op:'audio',email});holder.innerHTML='<audio controls autoplay src="'+html(url)+'"></audio>';}
     catch(err){holder.innerHTML='<p class="error">'+html(err.message)+'</p>';}
   }
   if(t.hasAttribute('data-save')){
     const status=article.querySelector('[data-status]').value,note=article.querySelector('[data-note]').value;
     t.disabled=true;article.querySelector('[data-error]').textContent='';
     try{
       await call({op:'review',email,status,note});
       Object.assign(voices.find(v=>v.email===email)||{},{status,note});
       article.querySelector('[data-saved]').textContent='Saved';setTimeout(()=>{const s=article.querySelector('[data-saved]');if(s)s.textContent='';},2000);
     }catch(err){article.querySelector('[data-error]').textContent=err.message;}
     t.disabled=false;
   }
 });
 root.addEventListener('change',e=>{
   const n=e.target.name;if(!n||n==='q')return;
   f={...f,[n]:e.target.value};render();
 });
 root.addEventListener('input',e=>{
   if(e.target.name!=='q')return;
   f.q=e.target.value;const at=e.target.selectionStart;render();const box=$('[name=q]');box.focus();box.setSelectionRange(at,at);
 });
 load();
}
