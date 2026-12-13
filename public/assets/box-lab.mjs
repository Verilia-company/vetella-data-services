import {readDraft,writeDraft,forgetDraft} from "./tab-drafts.js";
const reference={cup:[20,10,60,60],bottle:[100,20,40,70]};
export function overlap(a,b){
  if(!Array.isArray(a)||a.length!==4||a.some(n=>!Number.isFinite(n))||a[2]<=0||a[3]<=0)return 0;
  const width=Math.max(0,Math.min(a[0]+a[2],b[0]+b[2])-Math.max(a[0],b[0]));
  const height=Math.max(0,Math.min(a[1]+a[3],b[1]+b[3])-Math.max(a[1],b[1]));
  const intersection=width*height;
  return intersection/(a[2]*a[3]+b[2]*b[3]-intersection);
}
export const drawLabels=['Left (x)','Top (y)','Width','Height'];
const notes={negative:'Reviewed negative',escalate:'Escalate missing geometry',export:'Export a box'};
export function scoreBoxes(state){
  const checks=Object.entries(reference).map(([name,box])=>{
    const a=state[name];
    const inBounds=Array.isArray(a)&&a.length===4&&a.every(Number.isInteger)&&a[0]>=0&&a[1]>=0&&a[2]>0&&a[3]>0&&a[0]+a[2]<=200&&a[1]+a[3]<=100;
    const overlapScore=inBounds?overlap(a,box):0;
    return {name,pass:inBounds && overlapScore>=.85,label:name+' overlap '+Math.round(overlapScore*100)+'%'+(!inBounds?' · check dimensions and frame bounds':'')};
  });
  checks.push({name:'F01',pass:state.f01==='negative',label:'F01 · '+(notes[state.f01]??'No decision')},
    {name:'F03',pass:state.f03==='escalate',label:'F03 · '+(notes[state.f03]??'No decision')});
  return checks;
}
export function labMarkup(){
  const options='<option value="">Choose a decision</option>'+Object.entries(notes).map(([key,label])=>'<option value="'+key+'">'+label+'</option>').join('');
  return '<section id="box-lab" class="learn-box"><p class="eyebrow">Interactive practice</p><h2>Label a synthetic frame</h2><p>Draw one box around the cup and one around the bottle in F02. Use the visible outer edge, including the cup handle. Coordinates start at the upper left of the 200 × 100 frame.</p>'+
    '<div class="box-lab" data-box-lab><div class="box-target"><label>Object to label<select data-object><option value="cup">Cup</option><option value="bottle">Bottle</option></select></label></div>'+
    '<svg viewBox="0 0 200 100" role="img" aria-label="Synthetic frame F02 with a cup on the left and a bottle to its right" data-canvas><rect width="200" height="100" fill="#d7e8ee"/><defs><pattern id="box-grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#a3bbc7" stroke-width=".5"/></pattern></defs><rect width="200" height="100" fill="url(#box-grid)"/><ellipse cx="66" cy="38" rx="12.5" ry="15.5" fill="none" stroke="#754a30" stroke-width="3"/><rect x="20" y="10" width="43" height="60" rx="5" fill="#b6764e"/><ellipse cx="41.5" cy="15" rx="21.5" ry="5" fill="#794c35"/><path d="M111 20H129V34L140 47V90H100V47L111 34Z" fill="#3a7282"/><rect x="110" y="20" width="20" height="6" fill="#2d5366"/><rect data-shape="cup" fill="none" stroke="#2638a0" stroke-width="1.5"/><rect data-shape="bottle" fill="none" stroke="#17624e" stroke-dasharray="3 1" stroke-width="1.5"/></svg>'+
    '<p class="row-meta">Drag between opposite corners, or enter the four values below.</p><fieldset class="box-inputs"><legend>Selected box in pixels</legend>'+drawLabels.map((label,i)=>'<label>'+label+'<input data-coord="'+i+'" type="number" inputmode="numeric" min="0" max="'+(i%2?100:200)+'" step="1"></label>').join('')+'</fieldset>'+
    '<div class="box-decisions"><label>F01 has no target objects<select data-decision="f01">'+options+'</select></label><label>F03 lists a cup with no geometry or source image<select data-decision="f03">'+options+'</select></label></div>'+
    '<p>For this exercise, each box passes at 85% intersection over union. Divide the overlapping area by the total area covered by either box. Review the two manifest decisions separately.</p>'+
    '<button type="button" class="button primary" data-check-boxes>Check my labels</button><div data-result role="status"></div><button type="button" class="button outline" data-attach hidden>Add results to my practical</button></div></section>';
}
export function mountBoxLab(root,storageKey,persist=true,cloud=null){
  const empty={cup:[0,0,0,0],bottle:[0,0,0,0],f01:'',f03:''};
  const key=['box-lab',storageKey];
  let saved=cloud?readDraft(key)??cloud.saved:null;
  try{saved??=persist?JSON.parse(localStorage.getItem(storageKey)):null;}catch{}
  const state={...empty};for(const key of Object.keys(reference))if(Array.isArray(saved?.[key]) && saved[key].length===4 && saved[key].every(n=>n===null||Number.isFinite(n)))state[key]=saved[key];
  for(const key of ['f01','f03'])if(Object.hasOwn(notes,saved?.[key]))state[key]=saved[key];
  const svg=root.querySelector('[data-canvas]'),select=root.querySelector('[data-object]'),fields=[...root.querySelectorAll('[data-coord]')];
  const result=root.querySelector('[data-result]'),attach=root.querySelector('[data-attach]');
  function render(){
    for(const key of Object.keys(reference)){
      const rect=root.querySelector('[data-shape="'+key+'"]');
      ['x','y','width','height'].forEach((attr,i)=>rect.setAttribute(attr,Math.max(0,state[key][i]??0)));
    }
    fields.forEach((field,i)=>{const value=state[select.value][i];field.value=value??'';});
  }
  function dirty(){
    result.textContent='';attach.hidden=true;if(cloud)writeDraft(key,state);if(persist && !cloud)try{localStorage.setItem(storageKey,JSON.stringify(state));}catch{result.textContent='Practice is available in this tab. This browser could not save the draft.';}
  }
  select.addEventListener('change',render);
  fields.forEach((field,i)=>field.addEventListener('input',()=>{state[select.value][i]=field.value===''?null:Number(field.value);render();dirty();}));
  for(const input of root.querySelectorAll('[data-decision]')){
    input.value=state[input.dataset.decision];
    input.addEventListener('change',()=>{state[input.dataset.decision]=input.value;dirty();});
  }
  const point=e=>{const r=svg.getBoundingClientRect();return [Math.min(200,Math.max(0,Math.round((e.clientX-r.left)*200/r.width))),Math.min(100,Math.max(0,Math.round((e.clientY-r.top)*100/r.height)))];};
  let stroke;
  svg.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return;
    stroke={id:e.pointerId,start:point(e),prior:[...state[select.value]]};svg.setPointerCapture(e.pointerId);
  });
  function draw(e){
    if(stroke?.id!==e.pointerId)return;
    const [x,y]=point(e),[a,b]=stroke.start;
    state[select.value]=[Math.min(x,a),Math.min(y,b),Math.abs(x-a),Math.abs(y-b)];render();
  }
  svg.addEventListener('pointermove',draw);
  svg.addEventListener('pointerup',e=>{if(stroke?.id!==e.pointerId)return;draw(e);stroke=null;dirty();});
  svg.addEventListener('pointercancel',e=>{if(stroke?.id===e.pointerId){state[select.value]=stroke.prior;stroke=null;render();}});
  root.querySelector('[data-check-boxes]').addEventListener('click',async()=>{
    if(cloud){try{const copy=structuredClone(state);await cloud.save(copy);if(JSON.stringify(copy)===JSON.stringify(state))forgetDraft(key);}catch(e){result.textContent=e.message;return;}}
    const checks=scoreBoxes(state);
    result.replaceChildren();
    const heading=document.createElement('p');heading.textContent=checks.filter(c=>c.pass).length+' of four checks passed.';result.append(heading);
    const list=document.createElement('ul');for(const c of checks){const row=document.createElement('li');row.textContent=(c.pass?'Passed · ':'Review · ')+c.label;list.append(row);}result.append(list);
    attach.hidden=!checks.every(c=>c.pass);
  });
  attach.addEventListener('click',()=>{
    const work=document.querySelector('#academy-work');
    const evidence='F02 cup ['+state.cup.join(', ')+']; bottle ['+state.bottle.join(', ')+']. F01 reviewed negative. F03 escalated for missing geometry.';
    if(!work.value.includes(evidence))work.value=[work.value.trim(),evidence].filter(Boolean).join('\n\n');
    work.dispatchEvent(new Event('input',{bubbles:true}));work.focus();result.textContent='Results added to your practical draft.';
  });
  render();
}
