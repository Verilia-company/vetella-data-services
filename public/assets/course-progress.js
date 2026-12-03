import {assessmentSpecs,assessmentProgress,hasPassingScore,mergeAssessmentScores} from './course-assessments.mjs';
export const lessonKeys = meta => meta.lessonKeys ?? Array.from({length:meta.lessons},(_,i)=>'lesson-'+(i+1));
export function alignedProgress(raw,meta) {
  const record=raw ?? {};
  const indices=Array.isArray(record.lessons)?record.lessons:[];
  const original=Array.isArray(record.lessonKeys)?record.lessonKeys:null;
  const checked=new Set();
  for(const index of indices){
    if(Number.isInteger(index) && index>=0) checked.add(original?original[index]:'lesson-'+(index+1));
  }
  const keys=lessonKeys(meta);
  const work=typeof record.work==='string'?record.work.trim().slice(0,8000):'';
  return {lessonKeys:keys,lessons:keys.map((k,i)=>checked.has(k)?i:-1).filter(i=>i>=0),work,
    reviewed:Boolean(work.length>=40 && record.reviewed && (record.practicalVersion??0)===(meta.practicalVersion??0)),
    practicalVersion:meta.practicalVersion??0,...assessmentProgress(record,meta),examVersion:meta.examVersion??0};
}

// Apply only the fields changed in this tab. Parallel work on other lessons and courses survives.
export function mergeCourseEdit(base,edit,stored,meta) {
  const before=alignedProgress(base,meta),local=alignedProgress(edit,meta),remote=alignedProgress(stored,meta);
  const previous=new Set(before.lessons),current=new Set(local.lessons),merged=new Set(remote.lessons);
  for(let i=0;i<meta.lessons;i++){
    if(previous.has(i)!==current.has(i)){if(current.has(i))merged.add(i);else merged.delete(i);}
  }
  const workChanged=local.work!==before.work,reviewChanged=local.reviewed!==before.reviewed;
  if((workChanged||reviewChanged) && remote.work!==before.work && remote.work!==local.work) {
    throw Error('The practical changed in another tab. Copy your draft, then reload to compare the saved version.');
  }
  const work=workChanged?local.work:remote.work;
  const reviewed=workChanged||reviewChanged?local.reviewed:remote.reviewed;
  return {...remote,lessons:[...merged].sort((a,b)=>a-b),work,reviewed,...mergeAssessmentScores(remote,local,meta)};
}

export function learningPath(record,meta) {
  const keys=lessonKeys(meta), completed=new Set(record.lessons);
  const groups=assessmentSpecs(meta).filter(group=>!group.optional);
  const quizResults=assessmentProgress(record,meta).quizResults;
  const pending=groups.filter(group=>!hasPassingScore(quizResults[group.id],group));
  const done=completed.size+Number(record.reviewed)+groups.length-pending.length;
  const max=keys.length+1+groups.length;
  const nextQuiz=group=>({next:'quiz-'+group.id,label:'Continue '+group.title,done,max});
  for(const [i,key] of keys.entries()) {
    if(!completed.has(i))return {next:'lesson-'+(i+1),label:'Continue lesson '+(i+1),done,max};
    const checkpoint=pending.find(group=>group.lessonKey===key);
    if(checkpoint)return nextQuiz(checkpoint);
  }
  if(!record.reviewed)return {next:'capstone',label:'Open practical',done,max};
  if(pending.length)return nextQuiz(pending[0]);
  return {next:'completion',label:'View completion',done,max};
}
