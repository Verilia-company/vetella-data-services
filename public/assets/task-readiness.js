import {passedAssessments} from './course-assessments.mjs';
import {getSession,readLocal,writeLocal} from './contributor-state.js';
import {courses,suspended} from './commerce.js';
import {assessments} from './competency.js';
import {alignedProgress} from './course-progress.js';
import {canStart,startedTasks,tasks} from './workspace-data.js';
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
export function beginTask(id,answers) {
  const user=getSession(),task=tasks().find(t=>t.id===id);
  if(user?.role!=='contributor'||suspended(user.email)||!canStart(task,user.email))throw Error('This task is unavailable.');
  const started=startedTasks(user.email);
  if(started.includes(id))return;
  if(!readiness(task,user.email).met)throw Error('Complete the listed training requirement before starting this task.');
  const questions=task.questions??[];
  if(questions.length){
    if(!Array.isArray(answers) || answers.length!==questions.length || questions.some((question,i)=>{
      const reply=answers[i];
      return reply?.question!==question || typeof reply.answer!=='string' || !reply.answer.trim() || reply.answer.trim().length>2000;
    }))throw Error('Answer every current eligibility question before starting.');
    const responses=readLocal('taskEligibility',[]);
    responses.push({id:user.email+'/'+id,email:user.email,task:id,date:new Date().toISOString(),
      answers:questions.map((question,i)=>({question,answer:answers[i].answer.trim()}))});
    writeLocal('taskEligibility',responses);
  }
  writeLocal('vetella-test-started:'+user.email,[...started,id]);
}
