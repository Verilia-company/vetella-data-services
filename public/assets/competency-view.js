import {esc,hidden,field,area,submit,link,select,status,listing,action,dateLabel} from './workspace-ui.js';
import {assessments,rubric,gates,reviewStates,specialtyEligibility} from './competency.js';

const wrapForm=(kind,id,body,cta)=>'<form data-form="'+kind+'">'+hidden('id',id)+body+submit(cta)+'</form>';
function roundsView(item,admin){
  return item.rounds.map((r,i)=>'<details '+(i===item.rounds.length-1?'open':'')+'><summary>Attempt '+(i+1)+' · '+esc(dateLabel(r.assignedAt))+'</summary>'+
    '<h4>Fresh task</h4><p class="work-text">'+esc(r.brief)+'</p>'+
    (admin?'<h4>Reviewer reference</h4><p class="work-text">'+esc(r.reference)+'</p>':'')+
    (r.work?'<h4>Submitted response</h4><p class="work-text">'+esc(r.work)+'</p>':'')+
    (r.reviewedAt?'<h4>Decision · '+r.score+'/100</h4><dl class="work-definition">'+rubric.map(([label,max],i)=>
      '<div><dt>'+esc(label)+'</dt><dd>'+r.points[i]+' / '+max+'</dd></div>').join('')+'</dl><ul>'+gates.map((g,i)=>'<li>'+esc(g)+' · '+(r.checks[i]?'Passed':'Failed')+'</li>').join('')+'</ul>'+
      '<p class="work-feedback">'+esc(r.notes)+'</p>':'')+'</details>').join('');
}
function controls(r,admin){
  if(admin && ['Awaiting assignment','Fresh task required'].includes(r.status)) return wrapForm('assign-assessment',r.id,
    area('brief','Fresh sample and contributor instructions')+area('reference','Reviewer reference labels and acceptance criteria'),'Assign fresh task');
  if(!admin && r.status==='Task assigned') return wrapForm('send-assessment',r.id,area('work','Your labels, exception decisions and export checks','',8000),'Submit for assessment');
  if(admin && r.status==='Awaiting assessment') return wrapForm('grade-assessment',r.id,
    '<fieldset><legend>Score the fresh task</legend>'+rubric.map(([label,max],i)=>field('points'+i,label+' (out of '+max+')','','type="number" min="0" max="'+max+'" required')).join('')+'</fieldset>'+
    '<fieldset><legend>Critical gates</legend>'+gates.map((g,i)=>select('gate'+i,g,[['','Choose result'],['yes','Passed'],['no','Failed']])).join('')+'</fieldset>'+
    '<p>A score of at least 85/100 and three passed gates earns the specialty credential.</p>'+area('feedback','Reasons for the decision and actionable feedback'),'Record assessment');
  if(!admin && r.credential)return action('credential:'+r.id,'Download credential','primary');
  return '';
}
export function competencyView(user){
  const admin=user.role==='admin';
  const rows=assessments().filter(r=>admin || r.email===user.email);
  const available=admin?[]:specialtyEligibility().filter(m=>m.ready && !rows.some(r=>r.course===m.course.id));
  const forms=available.map(({course})=>'<details class="work-create"><summary>Request review · '+esc(course.title)+'</summary>'+
    wrapForm('request-assessment',course.id,area('evidence','Portfolio evidence, sample identifiers and export checks','',8000),'Submit evidence')+'</details>').join('');
  const caseList=listing(rows.map(r=>({id:r.id,state:r.status,search:[r.title,r.name,r.email,r.credential?.id].join(' '),
    html:'<div class="row-top"><div><p class="row-meta">'+esc(admin?r.email:dateLabel(r.requested))+'</p><h3>'+esc(r.title)+'</h3></div>'+status(r.status)+'</div>'+
      '<details><summary>Original evidence and course result</summary><p>Course quiz · '+r.quiz+'/'+r.questions+'</p><h4>Portfolio evidence</h4><p class="work-text">'+esc(r.portfolio)+'</p><h4>Saved practical</h4><p class="work-text">'+esc(r.practical)+'</p></details>'+
      roundsView(r,admin)+controls(r,admin)})),{title:'assessments',filters:reviewStates,emptyTitle:admin?'No assessment requests yet':'No assessments in progress',
    emptyText:admin?'Completed specialty courses can be submitted for independent assessment.':available.length?'Submit your portfolio evidence above to begin.':'Finish a specialty course to request a reviewer assessment.'});
  return '<p class="workspace-intro">'+(admin?'Assign a fresh sample, compare the submitted output with your reference, then document the competency decision.':'Complete a specialty course, submit evidence and demonstrate your skills on a fresh reviewer task.')+'</p>'+
    '<div class="work-toolbar">'+link('/academy/annotation-certification','Competency standard')+'</div>'+forms+caseList;
}
