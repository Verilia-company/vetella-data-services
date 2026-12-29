// Same-tab recovery only. Never submit restored values automatically.
const prefix='vetella:form:1:';
const keyFor=parts=>prefix+JSON.stringify(parts);
export function readDraft(parts){
  try{
    const key=keyFor(parts), item=JSON.parse(sessionStorage.getItem(key));
    if(item && item.until>Date.now())return item.value;
    if(item)sessionStorage.removeItem(key);
  }catch{}
  return null;
}
export function writeDraft(parts,value){
  try{
    sessionStorage.setItem(keyFor(parts),JSON.stringify({until:Date.now()+86400000,value}));
    return true;
  }catch{return false;}
}
export function forgetDraft(parts){
  try{sessionStorage.removeItem(keyFor(parts));}catch{}
}
export function forgetSessionDrafts(){
  try{
    for(const key of Object.keys(sessionStorage))
      if([prefix,'vetella:task:v1:','vetella-work-draft:','vetella-client-brief-draft','vetella-ops:'].some(p=>key.startsWith(p)))
        sessionStorage.removeItem(key);
  }catch{}
}
const keys=new WeakMap();
const blocked=/^(password|otp|token|secret|mobileMoneyNumber|paymentAccountName|paymentAccountNumber|analytics)$/i;
export function clearFormDraft(form){
  keys.get(form)?.clear();
}
export function bindDraft(form,parts,beforeRestore){
  if(!form||keys.has(form))return;
  const controls=Array.from(form.elements).filter(el=>
    /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)&&
    (el.name||el.id)&&!blocked.test(el.name||el.id)&&
    !['file','hidden','password','submit','button','reset','image'].includes(el.type)&&
    !/password|one-time-code|cc-/.test(el.autocomplete||'')&&
    !(el.name==='reference'&&form.dataset.form==='confirm-payment')&&
    !el.closest('[data-consent]'));
  if(!controls.length)return;
  const check=el=>el.type==='checkbox'||el.type==='radio';
  const values=()=>controls.map(el=>check(el)?el.checked:el.value);
  const signature=controls.map(el=>[el.name||el.id,el.type,check(el)?el.value:'',el.closest('[data-response]')?.dataset.response]);
  const key=[...parts,JSON.stringify(signature)];
  keys.set(form,{clear(){
    forgetDraft(key);
    baseline=values();
    form.querySelector('[data-draft-notice]')?.remove();
  }});
  const saved=readDraft(key);
  let baseline=values();
  if(Array.isArray(saved)&&saved.length===controls.length){
    controls.forEach((el,i)=>{
      beforeRestore?.(el);
      if(check(el))el.checked=saved[i]===true;
      else if(typeof saved[i]==='string'&&(!el.options||Array.from(el.options).some(o=>o.value===saved[i])))el.value=saved[i];
    });
    for(let node=form.closest('details');node;node=node.parentElement?.closest('details'))node.open=true;
    if(!form.matches('[data-onboard]')){
      const note=document.createElement('small');
      note.dataset.draftNotice='';
      note.textContent='Draft restored in this tab.';
      note.setAttribute('role','status');
      form.prepend(note);
    }
  }
  function save(event){
    if(!controls.includes(event.target))return;
    const current=values();
    if(current.every((v,i)=>baseline[i]===v))return forgetDraft(key);
    if(!writeDraft(key,current)&&!form.querySelector('[data-draft-error]')){
      form.insertAdjacentHTML('beforeend','<small data-draft-error role="alert">This tab could not save your draft. Keep it open until you submit.</small>');
    }
  }
  form.addEventListener('input',save);
  form.addEventListener('change',save);
  form.addEventListener('reset',()=>{
    form.querySelector('[data-draft-notice]')?.remove();
    forgetDraft(key);
  });
}
export function watchWorkspaceForms(root,user,filterList){
  const lists=new WeakSet();
  function restoreList(list){
    if(lists.has(list))return;
    lists.add(list);
    const search=list.querySelector('[data-search]'),status=list.querySelector('[data-status]');
    if(!search)return;
    const key=['list',user.email,location.pathname,list.dataset.kind];
    const saved=readDraft(key);
    if(saved){
      search.value=saved.search;
      if(status)status.value=saved.status;
      filterList(search);
    }
    list.addEventListener('input',event=>{
      if(event.target===search||event.target===status)
        writeDraft(key,{search:search.value,status:status?.value});
    });
  }
  function bind(form){
    const type=form.dataset.form;
    if(!type||type==='deliver')return;
    const ids=Array.from(form.querySelectorAll('input[type=hidden]')).map(el=>[el.name,el.value]);
    bindDraft(form,['workspace',user.email,user.role,type,ids]);
  }
  const visit=node=>{
    if(node.nodeType!==1)return;
    if(node.matches('form[data-form]'))bind(node);
    node.querySelectorAll('form[data-form]').forEach(bind);
    if(node.matches('[data-list]'))restoreList(node);
    node.querySelectorAll('[data-list]').forEach(restoreList);
  };
  visit(root);
  const observer=new MutationObserver(records=>{
    for(const record of records)record.addedNodes.forEach(visit);
  });
  observer.observe(root,{childList:true,subtree:true});
}
