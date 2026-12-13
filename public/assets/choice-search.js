// Keep native selects as the single source of truth for validation, drafts,
// dependent fields and React's controlled values. Only search while open.
export const searchable = field =>
  field.options.length >= 8 && !field.multiple && field.size <= 1 && !field.matches(":disabled");

const normalize = text => text.normalize("NFKD").replace(/\p{M}/gu,"")
  .toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();

export function searchChoices(items,query) {
  const terms=normalize(query).split(" ");
  const first=[],rest=[];
  for(const item of items){
    const key=normalize(item.label);
    if(terms.every(term=>key.includes(term)))
      (key.startsWith(terms[0])?first:rest).push(item);
  }
  return first.concat(rest);
}

function labelFor(field){
  const label=field.labels?.[0]?.cloneNode(true);
  label?.querySelectorAll("select,button,small,svg").forEach(el=>el.remove());
  return field.getAttribute("aria-label") ||
    document.getElementById(field.getAttribute("aria-labelledby"))?.textContent ||
    label?.textContent.trim() || field.name || "options";
}

export function installChoiceSearch(){
  const listeners=new AbortController();
  let active;
  function open(field,seed=""){
    if(active?.field===field)return;
    active?.close(false);
    const session=new AbortController();
    const listen=(node,type,fn,capture=false)=>node?.addEventListener(type,fn,{capture,signal:session.signal});
    const box=document.createElement("div");
    box.className="vt-picker";
    box.innerHTML=`<div class="vt-search">
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
      <input type="text" role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls="vt-choices" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="done"/>
      <button type="button" tabindex="-1" aria-label="Close search">×</button></div>
      <div id="vt-choices" role="listbox"></div><div class="vt-count" role="status"></div>`;
    const input=box.querySelector("input"), button=box.querySelector("button");
    const list=box.querySelector("[role=listbox]"), status=box.querySelector("[role=status]");
    const name=labelFor(field);
    input.placeholder="Search "+name;
    input.setAttribute("aria-label",input.placeholder);
    list.setAttribute("aria-label",name);
    input.value=seed;
    const viewport=window.visualViewport;
    let matches=[],index=-1;
    function close(restore=true){
      if(session.signal.aborted)return;
      session.abort(); observer.disconnect();
      active=null;
      box.remove();
      if(restore&&field.isConnected)field.focus({preventScroll:true});
    }
    function position(){
      if(!field.isConnected||!field.getClientRects().length||!searchable(field))return close(false);
      const r=field.getBoundingClientRect();
      const left=viewport?.offsetLeft||0,top=viewport?.offsetTop||0;
      const bottom=top+(viewport?.height||innerHeight);
      const width=Math.min(Math.max(260,r.width),(viewport?.width||innerWidth)-20);
      const h=Math.max(44,r.height);
      const y=Math.max(top+8,Math.min(r.top,bottom-h-8));
      const above=y-top-14,below=bottom-y-h-14;
      const up=below<200 && above>below;
      box.style.left=Math.max(left+10,Math.min(r.left,left+(viewport?.width||innerWidth)-width-10))+"px";
      box.style.top=y+"px";
      box.style.width=width+"px";
      box.style.height=h+"px";
      list.style.maxHeight=Math.max(44,Math.min(300,up?above:below))+"px";
      list.classList.toggle("vt-up",up);
    }
    function highlight(next){
      list.children[index]?.removeAttribute("data-active");
      index=next;
      const row=list.children[index];
      if(!row){input.removeAttribute("aria-activedescendant");return;}
      row.dataset.active="";
      input.setAttribute("aria-activedescendant",row.id);
      if(row.offsetTop<list.scrollTop)list.scrollTop=row.offsetTop;
      else if(row.offsetTop+row.offsetHeight>list.scrollTop+list.clientHeight)
        list.scrollTop=row.offsetTop+row.offsetHeight-list.clientHeight;
    }
    function render(){
      const options=Array.from(field.options).filter(o=>!o.matches(":disabled")&&!o.closest("[hidden]")&&(!field.required||o.value));
      matches=searchChoices(options,input.value);
      list.replaceChildren();
      const rows=document.createDocumentFragment();
      for(const [i,option] of matches.entries()){
        const row=document.createElement("div");
        row.setAttribute("role","option");
        row.id="vt-choice-"+i;
        row.setAttribute("aria-selected",String(option.selected));
        row.textContent=option.label;
        rows.append(row);
      }
      list.append(rows);
      status.textContent=matches.length+" results";
      if(!matches.length){
        status.textContent="No matches. Try another search.";
        const empty=document.createElement("div");
        empty.textContent=status.textContent;
        list.append(empty);
      }
      list.scrollTop=0;
      highlight(matches.length?(input.value?0:Math.max(0,matches.indexOf(field.selectedOptions[0]))):-1);
      button.setAttribute("aria-label",input.value?"Clear search":"Close search");
    }
    function choose(option){
      if(!option || option.closest("select")!==field || option.matches(":disabled"))return;
      const previous=field.selectedIndex;
      field.selectedIndex=option.index;
      close();
      if(previous!==field.selectedIndex){
        for(const type of ["input","change"])field.dispatchEvent(new Event(type,{bubbles:true}));
      }
    }
    const observer=new MutationObserver(()=>{
      if(!field.isConnected||!box.isConnected)return close(false);
      position();render();
    });
    observer.observe(field,{childList:true,subtree:true,attributes:true,characterData:true});
    active={field,close};
    (field.closest("dialog[open]")||document.body).append(box);
    position();render();
    listen(input,"input",render);
    listen(input,"keydown",e=>{
      if(e.isComposing)return;
      if(e.key==="Tab"){close();return;}
      if(!["ArrowDown","ArrowUp","Enter","Escape"].includes(e.key))return;
      e.preventDefault();e.stopPropagation();
      if(e.key==="Escape")return close();
      if(e.key==="Enter")return choose(matches[index]);
      if(matches.length)highlight(Math.max(0,Math.min(matches.length-1,index+(e.key==="ArrowDown"?1:-1))));
    });
    listen(box,"mousedown",e=>{if(e.target!==input)e.preventDefault();});
    listen(button,"click",()=>{
      if(!input.value)return close();
      input.value="";render();input.focus();
    });
    listen(list,"click",e=>{
      const row=e.target.closest('[role="option"]');
      if(row)choose(matches[Array.prototype.indexOf.call(list.children,row)]);
    });
    const outside=e=>{if(!box.contains(e.target))close(false);};
    listen(document,"pointerdown",outside,true);
    listen(document,"focusin",outside,true);
    listen(window,"resize",position);
    listen(viewport,"resize",position);
    listen(viewport,"scroll",position);
    listen(document,"scroll",e=>{
      if(box.contains(e.target))return;
      const r=field.getBoundingClientRect();
      if(r.bottom<0||r.top>innerHeight)close(false);
      else position();
    },true);
    input.focus({preventScroll:true});
  }
  function handle(e){
    const field=e.target;
    if(!(field instanceof HTMLSelectElement)||!searchable(field)||e.defaultPrevented)return;
    let seed="";
    if(e.type==="keydown"){
      if(e.metaKey||e.ctrlKey||e.isComposing)return;
      if(!["Enter"," ","ArrowDown","ArrowUp"].includes(e.key)){
        if(e.key.length!==1||e.altKey)return;
        seed=e.key;
      }
    }else if(e.button!==0)return;
    e.preventDefault();
    open(field,seed);
  }
  for(const type of ["mousedown","click","keydown"])
    document.addEventListener(type,handle,{capture:true,signal:listeners.signal});
  return ()=>{listeners.abort();active?.close(false);};
}
