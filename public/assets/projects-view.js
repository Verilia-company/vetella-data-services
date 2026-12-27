import {tasks,entries,profile} from './workspace-data.js';
import {getSession,readLocal} from './contributor-state.js';
import {projects,projectStates,transitions} from './projects.js';
import {tabPath,esc,hidden,field,area,select,submit,status,listing,dateLabel,metric} from './workspace-ui.js';

export const projectWorkstreams=['Data collection','Image and video annotation','Speech and language','Document and OCR','Model evaluation','Dataset QA','Public sector pilot','Other'];
export const briefDraftKey='vetella-client-brief-draft';
export function draftBrief(){
  try{const d=JSON.parse(sessionStorage.getItem(briefDraftKey));return d?.email===getSession()?.email?d:{};}catch{return {};}
}
function compose(prefill){
  const options=projectWorkstreams.map(v=>[v,v]);
  if(prefill.workstream && !projectWorkstreams.includes(prefill.workstream)) options.unshift([prefill.workstream,prefill.workstream]);
  return '<details class="work-create" '+(prefill.scope?'open':'')+'><summary>New project brief</summary><form data-form="client-project">'+
    field('title','Project name',prefill.title,'required minlength="3" maxlength="100"')+field('organisation','Organisation',prefill.organisation,'required maxlength="100"')+
    select('workstream','Workstream',options,prefill.workstream)+field('timeline','Target timeline',prefill.timeline,'maxlength="100"')+
    area('scope','Use case, expected volume, languages and deliverables',prefill.scope,5000)+submit('Submit project brief')+'</form></details>';
}
function projectRow(p,admin,full=false) {
  const options=transitions[p.status]?.[admin?'admin':'client']??[];
  const taskIds=new Set(tasks().filter(t=>t.projectId===p.id).map(t=>t.id));
  const work=entries().filter(s=>taskIds.has(s.task));
  const counts=readLocal('projectStats',{})[p.id]??[taskIds.size,work.filter(s=>s.status==='Submitted').length,work.filter(s=>s.status==='Approved').length];
  const readiness=counts[0]?'<dl class="project-stats">'+[['Linked tasks',counts[0]],['Submitted',counts[1]],['Approved',counts[2]]].map(([label,count])=>'<div><dt>'+label+'</dt><dd>'+count+'</dd></div>').join('')+'</dl>':'';
  if(admin&&!full)return {id:p.id,state:p.status,search:[p.title,p.organisation,p.owner,p.workstream,p.id].join(' '),
    html:'<div class="row-top"><h3>'+esc(p.title)+'</h3>'+status(p.status)+'</div><p>'+esc(p.organisation)+'</p>'+readiness+
      '<a class="button primary" href="/workspace/projects?item='+encodeURIComponent(p.id)+'">Open project</a>'};
  const release=options.some(([s])=>s==='Delivery for review');
  const form=p.status==='Completed'?'':'<details'+(full?' open':'')+'><summary>'+ (options.length?'Update project':'Send an update')+'</summary><form data-form="project-update">'+hidden('id',p.id)+hidden('revision',p.revision)+
    select('next','Action',[['','Add a comment'],...options])+
    area('note','Comments, scope or delivery notes','',5000)+(release?field('deliverable','Delivery link (optional)','','type="url" maxlength="1600" placeholder="https://"'):'')+
    submit('Save project update')+'</form></details>';
  return {id:p.id,state:p.status,search:[p.title,p.organisation,p.owner,p.workstream,p.id].join(' '),html:'<div class="row-top"><div><p class="row-meta">'+esc(p.workstream)+' · '+esc(p.organisation)+'</p><h3>'+esc(p.title)+'</h3></div>'+status(p.status)+'</div>'+
    '<p>Opened '+dateLabel(p.date)+(p.timeline?' · Target '+esc(p.timeline):'')+'</p>'+readiness+
    (admin && p.status==='In production'?'<a href="'+tabPath('tasks')+'">Manage contributor tasks</a>':'')+
    '<details'+(full?' open':'')+'><summary>Project brief</summary><p class="work-text">'+esc(p.scope)+'</p>'+ (admin?'<p>Client · '+esc(p.owner)+'</p>':'')+'</details>'+
    '<details'+(full?' open':'')+'><summary>Project activity ('+p.history.length+')</summary><ol class="activity-log">'+[...p.history].reverse().map(h=>'<li><strong>'+esc(h.label)+'</strong><p class="row-meta">'+esc(h.by)+' · '+dateLabel(h.date)+'</p>'+(h.note?'<p class="work-text">'+esc(h.note)+'</p>':'')+(h.url?'<a href="'+esc(h.url)+'" target="_blank" rel="noopener">Open delivery</a>':'')+'</li>').join('')+'</ol></details>'+form};
}
export function projectView(user,record){
  const admin=user.role==='admin',list=projects().sort((a,b)=>b.updated.localeCompare(a.updated));
  if(admin&&record){
    const project=list.find(p=>p.id===record);
    const back='<a href="/workspace/projects">← All projects</a>';
    if(!project)return back;
    const linked=tasks().filter(t=>t.projectId===record).map(t=>'<a class="button outline" href="/workspace/tasks?item='+encodeURIComponent(t.id)+'">'+esc(t.title)+'</a>').join('');
    return '<section class="project-page">'+back+'<article class="work-row">'+projectRow(project,true,true).html+'</article>'+linked+'</section>';
  }
  return (admin?'':compose({organisation:profile(user.email)?.organisation,...draftBrief()}))+listing(list.map(p=>projectRow(p,admin)),{title:'projects',filters:projectStates,placeholder:'Project, organisation or workstream',
    emptyTitle:admin?'No client briefs yet':'Submit your first project brief',emptyText:admin?'Submitted briefs appear here for scoping and delivery.':'Open a new project brief above. You can review the scope, follow delivery and request changes here.'});
}
export function clientOverview(){
  const list=projects();
  const awaiting=list.filter(p=>['Scope for approval','Delivery for review'].includes(p.status));
  return '<div class="work-focus"><p class="eyebrow">'+(awaiting.length?'Awaiting your decision':'Client projects')+'</p><h2>'+esc(awaiting[0]?.title??'Your project workspace')+'</h2>'+
    '<a class="button primary" href="'+tabPath('projects')+'">'+(awaiting.length?'Review project':'Open projects')+'</a></div><div class="work-metrics">'+
    metric('Active projects',list.filter(p=>p.status!=='Completed').length,'projects')+metric('Awaiting your decision',awaiting.length,'projects')+metric('Completed deliveries',list.filter(p=>p.status==='Completed').length,'projects')+'</div>';
}
