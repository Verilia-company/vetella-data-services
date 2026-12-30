// Progress check-in: how far a contributor has got, whether they need help, and up to 3 screenshots.
// Opened from a signed email link (no sign-in) or from a push notification in the signed-in workspace.
const html=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const steps=[
 ['Not started','I haven’t started yet'],['Registering','Signing up or signing the documents'],['Working on it','Working on the task'],
 ['Almost done','Almost done'],['Finished','Finished, not yet submitted'],['Submitted','Submitted my work']];
export const topics=['Signing documents','Using the app','Uploading or submitting','Payment','Something else'];
const types=['image/jpeg','image/png','image/webp','application/pdf'];
const styles=`
:host{display:block;background:#f4f7fc;color:#122846;min-height:100dvh;font:16px/1.5 system-ui,sans-serif;color-scheme:light;--blue:#174fd2;--line:#dfe7f2;--quiet:#526780}
*{box-sizing:border-box}main{margin:auto;max-width:560px;padding:18px 14px 60px;overflow-wrap:anywhere}h1,h2,p{margin:0}h1{font-size:26px;letter-spacing:-.03em;line-height:1.2}
h2{font-size:17px}.brand{display:flex;align-items:center;gap:8px;font-weight:700;margin-bottom:16px}.panel{background:white;border:1px solid var(--line);border-radius:18px;padding:18px;display:grid;gap:12px;margin-top:14px}
.sub{color:var(--quiet);font-size:14px}fieldset{border:none;padding:0;margin:0;display:grid;gap:8px}legend{font-weight:700;font-size:17px;margin-bottom:8px;padding:0}
.choice{display:flex;align-items:center;gap:10px;border:1px solid #cbd7e7;border-radius:12px;padding:12px 14px;font-weight:550;cursor:pointer;background:white}
.choice:has(input:checked){border-color:var(--blue);background:#eef4ff;color:#123878}.choice input{width:20px;height:20px;accent-color:var(--blue);margin:0;flex:none}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:8px}.chips{display:flex;flex-wrap:wrap;gap:8px}.chips .choice{padding:9px 12px;font-size:14px}
textarea{width:100%;font:inherit;font-weight:400;border:1px solid #cbd7e7;border-radius:12px;padding:12px;resize:vertical;min-height:90px}label.text{display:grid;gap:6px;font-weight:650}
button,.button{font:inherit;font-weight:700;border-radius:12px;border:1px solid #cbd7e7;background:white;color:#163c85;padding:11px 16px;cursor:pointer;text-decoration:none;display:inline-flex;justify-content:center;align-items:center;gap:6px}
button.primary,.button.primary{background:var(--blue);border-color:var(--blue);color:white;width:100%;padding:14px;font-size:17px}button:disabled{opacity:.6;cursor:wait}
.files{display:grid;gap:8px}.file{display:flex;justify-content:space-between;align-items:center;gap:8px;border:1px solid var(--line);border-radius:10px;padding:8px 10px;font-size:14px}
.file button{padding:5px 10px;font-size:13px}.warn{background:#fff6e5;border:1px solid #f2d39b;color:#6b4a00;border-radius:12px;padding:10px 12px;font-size:14px}
.error{color:#a0201c;font-weight:600}.error:empty{display:none}.done{text-align:center;justify-items:center}.done .mark{width:56px;height:56px;border-radius:50%;background:#e2f6ec;color:#16804a;display:grid;place-items:center;font-size:30px}
.tabs{display:flex;gap:6px;flex-wrap:wrap}.tabs button{padding:7px 12px;font-size:14px}.tabs .on{background:#163c85;color:white;border-color:#163c85}
input[type=file]{font:inherit;font-size:14px}[hidden]{display:none!important}`;
const brand='<div class="brand"><img src="/assets/workspace-192.png" width="30" height="30" alt="">Vetella AI Data Services</div>';

// Photos are made smaller before upload; screenshots stay readable at 1600 px.
export async function shrink(file){
  if(file.type==='application/pdf'){
    if(file.size>1.5*1048576)throw Error(file.name+' is larger than 1.5 MB.');
    return {name:file.name,mime:file.type,data:await base64(file)};
  }
  if(!types.includes(file.type))throw Error(file.name+' is not a photo, screenshot or PDF.');
  const bitmap=await createImageBitmap(file).catch(()=>{throw Error(file.name+' could not be read.');});
  const scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
  const blob=await new Promise(done=>canvas.toBlob(done,'image/jpeg',.82));
  if(!blob||blob.size>1.5*1048576)throw Error(file.name+' is too large.');
  return {name:file.name.replace(/\.[a-z0-9]+$/i,'')+'.jpg',mime:'image/jpeg',data:await base64(blob)};
}
async function base64(blob){
  const bytes=new Uint8Array(await blob.arrayBuffer());let text='';
  for(let i=0;i<bytes.length;i+=32768)text+=String.fromCharCode(...bytes.subarray(i,i+32768));
  return btoa(text);
}

export function mountCheckin(node,{call,signIn,project:wanted}){
  const root=node.shadowRoot||node.attachShadow({mode:'open'});
  let context,project,files=[],sending=false;
  const show=body=>{root.innerHTML='<style>'+styles+'</style><main>'+brand+body+'</main>';};
  const fail=(message,expired)=>show('<div class="panel"><h1>'+(expired?'This link has expired':'Something went wrong')+'</h1><p class="sub">'+html(message)+'</p>'+(signIn?'<a class="button primary" href="'+html(signIn)+'">Sign in to update your progress</a>':'<button class="primary" data-retry>Try again</button>')+'</div>');
  async function load(){
    show('<div class="panel"><p class="sub">Loading your projects…</p></div>');
    try{context=await call({op:'context'});}
    catch(e){return fail(e.message,e.status===401);}
    if(!context.projects.length)return show('<div class="panel done"><div class="mark">✓</div><h1>Nothing to update</h1><p class="sub">You have no projects in progress right now. Thank you!</p><a class="button" href="/workspace">Open my workspace</a></div>');
    project=context.projects.find(p=>p.id===wanted)||context.projects[0];
    form();
  }
  function form(){
    const last=project.last||{},first=(context.name||'').trim().split(/\s+/)[0];
    const faces=project.id==='true-face-2026';
    show('<h1>'+(first?'Hi '+html(first)+', how is it going?':'How is it going?')+'</h1><p class="sub" style="margin-top:6px">Takes under a minute. Your follow-up admin reads every update.</p>'+
      (context.projects.length>1?'<div class="tabs" style="margin-top:14px">'+context.projects.map(p=>'<button type="button" data-project="'+html(p.id)+'" class="'+(p.id===project.id?'on':'')+'">'+html(p.title)+'</button>').join('')+'</div>':'')+
      '<form novalidate><div class="panel"><h2>'+html(project.title)+'</h2>'+
      (last.created?'<p class="sub">Your last update: '+html(last.progress)+' · '+new Date(last.created).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Africa/Kampala'})+' EAT</p>':'')+
      '<fieldset><legend>How far have you got?</legend>'+steps.map(([value,label])=>'<label class="choice"><input type="radio" name="progress" value="'+value+'" '+(last.progress===value?'checked':'')+'>'+html(label)+'</label>').join('')+'</fieldset></div>'+
      '<div class="panel"><fieldset><legend>Do you need help?</legend><div class="pair"><label class="choice"><input type="radio" name="help" value="no">No, I’m fine</label><label class="choice"><input type="radio" name="help" value="yes">Yes, I need help</label></div></fieldset>'+
      '<fieldset data-topics hidden><legend style="font-size:15px">With what?</legend><div class="chips">'+topics.map(t=>'<label class="choice"><input type="radio" name="topic" value="'+html(t)+'">'+html(t)+'</label>').join('')+'</div></fieldset>'+
      '<label class="text"><span data-note-label>Anything to add? (optional)</span><textarea name="note" maxlength="1500" placeholder="What did you do? What is stopping you?"></textarea></label></div>'+
      '<div class="panel"><h2>Screenshots (optional)</h2><p class="sub">Add up to 3 screenshots of an error or a PDF. They go only to your follow-up admin and the project leads.</p>'+
      (faces?'<p class="warn"><b>Never upload face photos or ID documents here.</b> Send only screenshots of an error message or a screen you are stuck on.</p>':'')+
      '<div class="files"></div><input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple aria-label="Add screenshots"></div>'+
      '<div class="panel"><label class="choice"><input type="checkbox" name="daily" '+(context.frequency==='daily'?'checked':'')+'>Only ask me once a day</label>'+
      '<p class="error" role="alert"></p><button class="primary">Send update</button></div></form>');
    drawFiles();
  }
  function drawFiles(){
    const list=root.querySelector('.files');if(!list)return;
    list.innerHTML=files.map((f,i)=>'<div class="file"><span>'+html(f.name)+' · '+Math.ceil(f.data.length*.75/1024)+' KB</span><button type="button" data-remove="'+i+'">Remove</button></div>').join('');
    root.querySelector('input[type=file]').hidden=files.length>=3;
  }
  const error=text=>{const e=root.querySelector('.error');if(e)e.textContent=text;};
  root.addEventListener('change',async event=>{
    const t=event.target;
    if(t.name==='help'){
      const help=t.value==='yes';
      root.querySelector('[data-topics]').hidden=!help;
      root.querySelector('[data-note-label]').textContent=help?'Describe the problem':'Anything to add? (optional)';
    }
    if(t.type==='file'){
      error('');
      const picked=[...t.files],room=3-files.length;
      for(const file of picked.slice(0,room)){
        try{files.push(await shrink(file));}catch(e){error(e.message);}
      }
      if(picked.length>room)error('You can attach up to 3 files.');
      t.value='';drawFiles();
    }
  });
  root.addEventListener('click',event=>{
    const t=event.target.closest('button');if(!t)return;
    if(t.dataset.remove!=null){files.splice(Number(t.dataset.remove),1);drawFiles();}
    if(t.dataset.project){project=context.projects.find(p=>p.id===t.dataset.project);files=[];form();}
    if(t.dataset.retry!=null)load();
    if(t.dataset.again!=null){files=[];load();}
  });
  root.addEventListener('submit',async event=>{
    event.preventDefault();
    if(sending)return;
    const data=new FormData(event.target),progress=data.get('progress'),help=data.get('help'),topic=data.get('topic'),note=String(data.get('note')||'').trim();
    if(!progress)return error('Choose how far you have got.');
    if(!help)return error('Tell us whether you need help.');
    if(help==='yes'&&!topic)return error('Choose what you need help with.');
    if(help==='yes'&&topic==='Something else'&&!note)return error('Describe the problem so your admin can help.');
    sending=true;const button=root.querySelector('button.primary');button.disabled=true;button.textContent='Sending…';error('');
    try{
      const result=await call({op:'save',project:project.id,progress,help:help==='yes',topic:help==='yes'?topic:null,note:note||null,
        frequency:data.get('daily')?'daily':'twice',files});
      files=[];
      show('<div class="panel done"><div class="mark">✓</div><h1>Thank you!</h1><p class="sub">'+
        (result.help?(result.assigned?'Your follow-up admin has been told and will contact you soon. Keep your phone near you.':'The project team has been told and will contact you soon.'):'Your update was sent to your follow-up admin.')+
        '</p><a class="button primary" href="/workspace">Open my workspace</a>'+(context.projects.length>1?'<button type="button" data-again>Update another project</button>':'')+'</div>');
    }catch(e){
      sending=false;button.disabled=false;button.textContent='Send update';
      if(e.status===401)return fail(e.message,true);
      error(e.message||'Please retry.');
    }finally{sending=false;}
  });
  load();
}

// Calls the check-in API with the signed link, or with the member's session.
export function linkCaller(link){
  return async input=>{
    const response=await fetch('/api/workspace',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'checkin',input:{...input,link}})});
    const body=await response.json().catch(()=>({error:'The workspace service is unavailable. Please retry.'}));
    if(!response.ok)throw Object.assign(Error(body.error||'Please retry.'),{status:response.status});
    return body;
  };
}
