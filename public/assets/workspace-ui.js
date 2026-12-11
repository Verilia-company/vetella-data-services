import {getSession} from './contributor-state.js';
import {esc} from './course-view.mjs';
export {esc};
export const hidden=(key,value)=>'<input type="hidden" name="'+key+'" value="'+esc(value??'')+'">';
export const submit=(label,kind='primary')=>'<button type="submit" class="button '+kind+'">'+esc(label)+'</button>';
export const action=(key,label,kind='outline')=>'<button type="button" class="button '+kind+'" data-action="'+esc(key)+'">'+esc(label)+'</button>';
export const link=(url,label,kind='outline')=>'<a class="button '+kind+'" href="'+esc(url)+'">'+esc(label)+'</a>';
export const option=(value,label,current)=>'<option value="'+esc(value)+'"'+(value===current?' selected':'')+'>'+esc(label)+'</option>';
export const field=(name,label,value='',extra='')=>'<label>'+esc(label)+'<input name="'+name+'" value="'+esc(value??'')+'" '+extra+'></label>';
export const area=(name,label,value='',max=4000)=>'<label>'+esc(label)+'<textarea name="'+name+'" rows="4" maxlength="'+max+'" required>'+esc(value??'')+'</textarea></label>';
export const select=(name,label,choices,current='')=>'<label>'+esc(label)+'<select name="'+name+'">'+choices.map(([v,l])=>option(v,l,current)).join('')+'</select></label>';
export const empty=(title,text,cta='')=>'<div class="work-empty"><h3>'+esc(title)+'</h3><p>'+esc(text)+'</p>'+cta+'</div>';
export const status=value=>'<span class="state-tag" data-tone="'+(['Approved','Published','Paid','Active','Completed','Awarded'].includes(value)?'good':['Revision requested','Paused','Due','Fresh task required'].includes(value)?'attention':'neutral')+'">'+esc(value)+'</span>';
const dateFormat=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric'});
export function dateLabel(value){const date=new Date(value);return value && Number.isFinite(date.getTime())?dateFormat.format(date):'';}
export const metric=(label,value,target)=>'<a class="work-metric" href="'+tabPath(target)+'"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong></a>';
export function listing(items,{title,filters=[],placeholder='Search records',emptyTitle='No records yet',emptyText='',cta=''}) {
  if(!items.length) return empty(emptyTitle,emptyText,cta);
  return '<div class="work-list" data-list><div class="list-tools"><label>Search '+esc(title)+'<input type="search" data-search placeholder="'+esc(placeholder)+'"></label>'+
    (filters.length?'<label>Status<select data-status><option value="">All statuses</option>'+filters.map(v=>option(v,v,'')).join('')+'</select></label>':'')+
    '</div><p class="list-count" data-count aria-live="polite">'+items.length+' shown</p><div class="work-rows">'+items.map(item=>
    '<article class="work-row" data-record'+(item.id?' data-record-id="'+esc(item.id)+'"':'')+' data-match="'+esc(item.search.toLowerCase())+'" data-state="'+esc(item.state??'')+'">'+item.html+'</article>').join('')+
    '</div><p hidden data-no-match>No matching records. Try another search or status.</p></div>';
}
export function filterList(element) {
  const list=element.closest('[data-list]');
  if(!list)return;
  const query=list.querySelector('[data-search]').value.toLowerCase().trim();
  const selected=list.querySelector('[data-status]')?.value;
  let count=0;
  list.querySelectorAll('[data-record]').forEach(row=>{
    row.hidden=!row.dataset.match.includes(query) || Boolean(selected && row.dataset.state!==selected);
    if(!row.hidden)count++;
  });
  list.querySelector('[data-count]').textContent=count+' shown';
  list.querySelector('[data-no-match]').hidden=count!==0;
}

export function tabPath(tab){
  const root='/'+getSession().role+'-portal';
  return tab==='overview'?root:root+'/'+tab;
}
