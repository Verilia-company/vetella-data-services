import assert from 'node:assert/strict';
import test from 'node:test';
import {perform} from '../server/actions.mjs';
import {certificateProof,verifyCertificate} from '../server/certificates.mjs';
import {stateFor,withState,flatten} from '../server/state.mjs';
import {courseAssessments} from '../public/assets/course-assessments.mjs';

const owner='learner@example.test', id='foundations';
function load(email,rows=[]){
  return stateFor({identity:{email,name:'Amina K.',admin:false},rows:[
    ['profile',email,email,{email,name:'Amina K.',role:'contributor'}],...rows
  ],editions:{}});
}
const run=(state,action,input={})=>withState(state,()=>perform(state,action,input));
test('completed graded coursework issues one owner-only certificate with an authentic share proof',()=>{
  const state=load(owner);
  const document=run(state,'document',{id});
  const cards=courseAssessments(document).filter(group=>!group.optional);
  const practical='A sufficiently detailed explanation of data review and quality checks.';
  const edit={lessons:document.lessons.map((_,i)=>i),work:practical,reviewed:true,quizResults:Object.fromEntries(cards.map(group=>[group.id,{score:group.questions.length,version:group.version??0}]))};
  run(state,'progress',{id,base:{},edit});
  assert.throws(()=>run(state,'course-certificate',{id}),/required assessments/);

  const graded=load(owner);
  const staff=stateFor({identity:{email:'staff@example.test',name:'Staff',admin:true},rows:[],editions:{}});
  const current=run(staff,'editor-document',{id});
  graded.data['vetella-curriculum-v1'][id]={live:current};
  const task=run(graded,'progress',{id,base:{},edit:{...edit,lessonKeys:current.lessons.map(lesson=>lesson.key)}});
  assert.equal(task.reviewed,true);
  for(const group of courseAssessments(current).filter(group=>!group.optional))
    run(graded,'quiz',{id,group:group.id,answers:group.questions.map(question=>question.answer)});
  const records=graded.data.courseCertificates;
  assert.equal(records.length,1);
  assert.equal(run(graded,'course-certificate',{id}).id,records[0].id);
  assert.equal(run(graded,'course-certificate',{id}).id,records[0].id);
  const other=load('someone-else@example.test',[...flatten(graded.data).values()]);
  assert.deepEqual(run(other,'snapshot').data.courseCertificates,[]);
  assert.throws(()=>run(other,'share-certificate',{id}),/unavailable/);
  assert.equal(run(graded,'snapshot').data.courseCertificates[0].email,undefined);
  const proof=certificateProof(records[0],'fixture-key');
  const publicRecord=verifyCertificate(proof,'fixture-key');
  assert.equal(publicRecord.name,'Amina K.');
  assert.equal(publicRecord.title,current.title);
  assert.equal(publicRecord.email,undefined);
  assert.equal(verifyCertificate('e'+proof,'fixture-key'),null);
  assert.equal(verifyCertificate(proof,'wrong-key'),null);
});
