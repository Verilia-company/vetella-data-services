import {profileMatch,capacity} from './task-plan.js';
import {screenAnswers} from './eligibility-questions.js';
import {passedAssessments} from './course-assessments.mjs';
import {getSession,readLocal,writeLocal} from './contributor-state.js';
import {courses,suspended} from './commerce.js';
import {assessments} from './competency.js';
import {alignedProgress} from './course-progress.js';
import {profile,canStart,startedTasks,tasks} from './workspace-data.js';
import {coursePath} from './course-view.mjs';

export function taskRequirements(task){
  return task?.requirements ?? (task?.requirement ? [task.requirement] : []);
}
export function trainingRequirements(task) {
  const choices=[],selected=taskRequirements(task);
  for(const c of courses().filter(c=>c.published || selected.some(value=>value.endsWith(':'+c.id)))){
    choices.push(['course:'+c.id,'Course completion · '+c.title]);
    if(c.specialty)choices.push(['assessment:'+c.id,'Reviewer assessment · '+c.title]);
  }
  return choices;
}
export function readiness(task,email) {
  const remaining=taskRequirements(task).map(value=>requirementStatus(value,email)).filter(item=>!item.met);
  return {met:remaining.length===0,remaining};
}
function requirementStatus(value,email){
  const [mode,id]=value.split(':');
  const c=courses().find(c=>c.id===id);
  if(!c)return {met:false,title:'Course under review',label:'Contact operations',url:'/contact'};
  const record=readLocal('vetella-academy-progress-v1:'+email,{})[id];
  const p=alignedProgress(record,c);
  const completed=p.lessons.length===c.lessons && p.reviewed && passedAssessments(p,c);
  const assessed=mode==='assessment';
  const met=assessed?assessments().some(r=>r.email===email && r.course===id && r.status==='Awarded'):completed;
  return {met,title:(assessed?'Reviewer assessment · ':'Course completion · ')+c.title,
    label:assessed && completed?'Open assessments':'View required course',url:assessed && completed?'/workspace/assessments':coursePath(id)};
}
const eligibilityRows=()=>readLocal('taskEligibility',[]);
export const eligibilityKey=task=>JSON.stringify([task.questions??[],task.criteria??'',...(Object.keys(task.rules??{}).length?[Object.entries(task.rules).sort()]:[])]);
export function taskApplication(task,email) {
  const record=eligibilityRows().find(item=>item.task===task.id && item.email===email);
  return record?.criteriaKey===eligibilityKey(task)?record:null;
}
export function decideEligibility(id,decision,feedback,key) {
  if(getSession()?.role!=='admin'||!['Approved','Declined'].includes(decision))throw Error('Choose a screening decision.');
  const rows=eligibilityRows(),record=rows.find(item=>item.id===id);
  const task=tasks().find(item=>item.id===record?.task);
  if(!task?.requiresApproval || record.status!=='Pending' || record.date!==key || record.criteriaKey!==eligibilityKey(task))
    throw Error('The application or screening criteria changed. Refresh the task.');
  Object.assign(record,{status:decision,feedback,reviewedAt:new Date().toISOString()});
}
export function beginTask(id,answers) {
  const user=getSession(),task=tasks().find(t=>t.id===id);
  if(user?.role!=='contributor'||suspended(user.email)||!canStart(task,user.email))throw Error('This task is unavailable.');
  const started=startedTasks(user.email);
  if(started.includes(id))return null;
  if(capacity(task))throw Error(capacity(task));
  if(!profileMatch(task.rules,profile(user.email)).eligible)throw Error('Your profile does not meet the task requirements.');
  if(!readiness(task,user.email).met)throw Error('Complete the listed training requirement before starting this task.');
  const prior=taskApplication(task,user.email);
  if(task.requiresApproval && prior?.status==='Pending')return 'Pending';
  if(!task.requiresApproval || prior?.status!=='Approved'){
    const questions=task.questions??[];
    const replies=questions.length?screenAnswers(questions,answers):[];
    if(questions.length || task.requiresApproval){
      const key=user.email+'/'+id;
      const row={id:key,email:user.email,task:id,date:new Date().toISOString(),criteriaKey:eligibilityKey(task),
        answers:replies};
      if(task.requiresApproval)row.status='Pending';
      writeLocal('taskEligibility',[row,...eligibilityRows().filter(item=>item.id!==key)]);
      if(task.requiresApproval)return 'Pending';
    }
  }
  if(task.peopleCap)task.joined=(task.joined??0)+1;
  writeLocal('vetella-test-started:'+user.email,[...started,id]);
  return null;
}
