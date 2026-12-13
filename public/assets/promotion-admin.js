import {field,select,hidden,submit,esc} from './workspace-ui.js';
import {countries,specialties,choices} from './profile-options.js';
import {slots} from './promotion-rules.js';
import {orders,money} from './commerce.js';

export function campaignForm(c){
  const p=c.promotion||{};
  const audience=(key,label,list)=>select(key,label,[['','Everyone'],...list.map(x=>[x,x])],p[key]);
  const stats=Object.entries(slots).map(([key,label])=>{
    const paid=orders().filter(o=>o.status==='paid'&&o.course===c.id&&o.placement===key);
    return paid.length?'<li>'+esc(label)+' · '+paid.length+' paid · '+money(paid.reduce((n,o)=>n+o.amount,0))+'</li>':'';
  }).join('');
  return '<details><summary>Course promotion · '+esc(slots[p.slot]||({off:'Paused',all:'Featured everywhere'})[p.slot]||'Automatic')+'</summary>'+
    '<form data-form="campaign">'+hidden('id',c.id)+
    select('slot','Placement',[['auto','Automatic recommendations'],['off','Pause promotions'],['all','Feature across pages (excludes chat)'],...Object.entries(slots)],p.slot||'auto')+
    '<p>Choose a placement to feature this course there only. Required training stays visible. Ties follow catalogue order.</p>'+
    field('headline','Headline (optional)',p.headline,'maxlength="80"')+field('cta','Button label (optional)',p.cta,'maxlength="26"')+
    '<label>Public course thumbnail (optional)<input type="file" data-pick-upload accept="image/png,image/jpeg,image/webp"></label>'+
    (p.art?'<img alt="Current thumbnail" width="72" src="'+esc(p.art)+'">'+hidden('art',p.art)+'<label><input type="checkbox" name="removeArt"> Remove thumbnail</label>':'')+
    field('start','First day (Kampala)',p.start,'type="date"')+field('end','Last day (Kampala)',p.end,'type="date"')+
    select('limit','Daily views per browser',[['1','Once'],['3','Three times'],['5','Five times']],String(p.limit||1))+
    audience('interest','Specialty',specialties)+audience('country','Country',Object.keys(countries))+audience('experience','Experience',choices.experience)+
    submit('Save promotion')+'</form>'+(stats?'<p>Paid orders by referring page</p><ul>'+stats+'</ul>':'')+'</details>';
}
