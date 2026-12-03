import {passedAssessments,requiredQuestionCount} from './course-assessments.mjs';
import {getSession,readLocal,writeLocal,progressKey} from './contributor-state.js';
import {courses,suspended,owns} from './commerce.js';
import {alignedProgress} from './course-progress.js';

const key='vetella-competency-reviews-v1';
import {rubric,gates,reviewStates} from './assessment-standard.mjs';
export {rubric,gates,reviewStates};
export const assessments=()=>readLocal(key,[]);
const now=()=>new Date().toISOString();
function requireRole(role){
  const user=getSession();
  if(user?.role!==role || suspended(user.email)) throw Error('Sign in with an active '+role+' account.');
  return user;
}
function narrative(value,label,min=20){
  if(typeof value!=='string' || value.trim().length<min || value.trim().length>8000)
    throw Error('Enter '+min+' to 8,000 characters for '+label+'.');
  return value.trim();
}
export function specialtyEligibility() {
  const user=requireRole('contributor');
  const records=readLocal(progressKey(),{});
  return courses().filter(c=>c.specialty && (c.published && !c.price || owns(user.email,c.id))).map(c=>{
    const p=alignedProgress(records[c.id],c);
    const ready=p.lessons.length===c.lessons && p.reviewed && passedAssessments(p,c);
    return {course:c,progress:p,ready};
  });
}
export function requestAssessment(courseId,evidence) {
  const user=requireRole('contributor');
  const match=specialtyEligibility().find(m=>m.course.id===courseId);
  if(!match?.ready) throw Error('Complete the specialty lessons, practical and quiz before requesting review.');
  const rows=assessments();
  if(rows.some(r=>r.course===courseId && r.email===user.email)) throw Error('An assessment record already exists for this specialty.');
  const item={id:crypto.randomUUID(),course:courseId,title:match.course.title,email:user.email,
    name:user.name??user.email,portfolio:narrative(evidence,'your evidence'),practical:match.progress.work,
    quiz:match.progress.score,questions:requiredQuestionCount(match.course),requested:now(),status:reviewStates[0],rounds:[]};
  writeLocal(key,[item,...rows]);
}
function transition(id,role,allowed,update){
  const user=requireRole(role),rows=assessments();
  const item=rows.find(r=>r.id===id && (role==='admin' || r.email===user.email));
  if(!item || !allowed.includes(item.status)) throw Error('This assessment has moved on. Reopen the current record.');
  update(item,user);
  writeLocal(key,rows);
}
export function assignAssessment(id,brief,reference){
  transition(id,'admin',['Awaiting assignment','Fresh task required'],(item,reviewer)=>{
    const instruction=narrative(brief,'the fresh task');
    if(item.rounds.some(r=>r.brief===instruction)) throw Error('Use a fresh sample for this attempt.');
    item.rounds.push({brief:instruction,reference:narrative(reference,'the reference labels'),assignedAt:now(),assignedBy:reviewer.email});
    item.status='Task assigned';
  });
}
export function sendAssessment(id,work){
  transition(id,'contributor',['Task assigned'],item=>{
    Object.assign(item.rounds.at(-1),{work:narrative(work,'your task response',40),submittedAt:now()});
    item.status='Awaiting assessment';
  });
}
export function gradeAssessment(id,points,checks,notes){
  transition(id,'admin',['Awaiting assessment'],(item,reviewer)=>{
    if(points.length!==rubric.length || points.some((n,i)=>!Number.isInteger(n)||n<0||n>rubric[i][1])) throw Error('Score every criterion within its allowed range.');
    if(checks.length!==gates.length || checks.some(c=>typeof c!=='boolean')) throw Error('Record a decision for every critical gate.');
    const score=points.reduce((sum,n)=>sum+n,0);
    const pass=score>=85 && checks.every(Boolean);
    const reviewedAt=now();
    Object.assign(item.rounds.at(-1),{points:[...points],checks:[...checks],score,notes:narrative(notes,'review feedback'),reviewer:reviewer.email,reviewedAt,pass});
    item.status=pass?'Awarded':'Fresh task required';
    if(pass) item.credential={id:'VT-'+item.id.toUpperCase(),issued:reviewedAt};
  });
}
export function credentialText(id) {
  const user=requireRole('contributor');
  const item=assessments().find(r=>r.id===id && r.email===user.email && r.status==='Awarded');
  if(!item) throw Error('A completed assessment is required.');
  const round=item.rounds.at(-1);
  return ['VETELLA ACADEMY','Reviewer-assessed specialty','',item.title,item.name,item.email,
    'Issued '+item.credential.issued.slice(0,10),item.credential.id,'','Reviewer '+round.reviewer,
    ...rubric.map(([label,max],i)=>label+'  '+round.points[i]+'/'+max),'Total  '+round.score+'/100',
    '',...gates.map(g=>'Passed · '+g),'',round.notes,'','Issued by Vetella Academy following independent review.'].join('\n');
}
