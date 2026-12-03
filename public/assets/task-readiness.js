import {passedAssessments} from './course-assessments.mjs';
import {getSession,readLocal,writeLocal} from './contributor-state.js';
import {courses,suspended} from './commerce.js';
import {assessments} from './competency.js';
import {alignedProgress} from './course-progress.js';
import {canStart,startedTasks,tasks} from './workspace-data.js';
import {coursePath} from './course-view.mjs';

export function trainingRequirements(task) {
  const choices=[['','No training prerequisite']];
  for(const c of courses().filter(c=>c.published || task?.requirement?.endsWith(':'+c.id))){
    choices.push(['course:'+c.id,'Course completion · '+c.title]);
    if(c.specialty)choices.push(['assessment:'+c.id,'Reviewer assessment · '+c.title]);
  }
  return choices;
}
export function readiness(task,email) {
  if(!task?.requirement)return {met:true};
  const [mode,id]=task.requirement.split(':');
  const c=courses().find(c=>c.id===id);
  if(!c)return {met:false,title:'Course under review',label:'Contact operations',url:'/contact'};
  const record=readLocal('vetella-academy-progress-v1:'+email,{})[id];
  const p=alignedProgress(record,c);
  const completed=p.lessons.length===c.lessons && p.reviewed && passedAssessments(p,c);
  const assessed=mode==='assessment';
  const met=assessed?assessments().some(r=>r.email===email && r.course===id && r.status==='Awarded'):completed;
  return {met,title:(assessed?'Reviewer assessment · ':'Course completion · ')+c.title,
    label:assessed && completed?'Open assessments':'View required course',url:assessed && completed?'/contributor-portal#assessments':coursePath(id)};
}
export function beginTask(id) {
  const user=getSession(),task=tasks().find(t=>t.id===id);
  if(user?.role!=='contributor'||suspended(user.email)||!canStart(task,user.email))throw Error('This task is unavailable.');
  const started=startedTasks(user.email);
  if(started.includes(id))return;
  if(!readiness(task,user.email).met)throw Error('Complete the listed training requirement before starting this task.');
  writeLocal('vetella-test-started:'+user.email,[...started,id]);
}
