import test from 'node:test';
import assert from 'node:assert/strict';
import {stateFor,withState,flatten,changes} from '../server/state.mjs';
import {perform} from '../server/actions.mjs';
import {payoutTotals} from '../public/assets/workspace-data.js';
const m='member@example.test',c='client@example.test',a='ops@example.test';
function fixture(email,role,rows=[],extra={}) {
 const identity=email?{email,name:'Member',admin:role==='admin'}:null;
 const base=email&&['contributor','client'].includes(role)?[['profile',email,email,{email,name:'Member',role}]]:[];
 return stateFor({identity,rows:[...base,...rows],editions:{},...extra});
}
const run=(s,a,i={})=>withState(s,()=>perform(s,a,i));
test('registration binds verified Google identity and accepts only workspace roles',()=>{
 const s=fixture(m,'new');assert.throws(()=>run(s,'onboard',{name:'Alice',role:'admin'}));
 run(s,'onboard',{name:'Alice',email:a,role:'contributor'});
 assert.equal(s.data['vetella-test-profiles'][0].email,m);
 assert.throws(()=>run(fixture(null),'profile',{name:'X'}));assert.throws(()=>run(fixture(m,'contributor',[],{paused:true}),'progress',{}));
});
test('only published, accessible course content reaches learners and quiz keys stay on the server',()=>{
 const guest=fixture(null),doc=run(guest,'document',{id:'foundations'});
 assert.ok(doc.lessons.length);assert.ok(!Object.hasOwn(doc.questions[0],'answer'));
 assert.throws(()=>run(guest,'document',{id:'annotation'}));
 assert.throws(()=>run(guest,'editor-document',{id:'foundations'}));
 const closed=fixture(null,null,[['settings','foundations','',{price:0,published:false}]]);assert.throws(()=>run(closed,'document',{id:'foundations'}));
});
test('payment requires confirmation and payment references, including refund revocation',()=>{
 const s=fixture(m,'contributor'),o=run(s,'order',{id:'annotation',amount:50000});assert.equal(o.status,'pending');
 assert.equal(run(s,'order',{id:'annotation',amount:50000}).id,o.id);
 assert.throws(()=>run(s,'confirm-payment',{id:o.id,reference:'manual'}));assert.throws(()=>run(s,'document',{id:'annotation'}));
 const admin=fixture(a,'admin',[['order',o.id,m,o]]);run(admin,'confirm-payment',{id:o.id,reference:'verified-123'});
 assert.ok(run(s,'document',{id:'annotation'}).lessons.length);run(admin,'refund',{id:o.id});assert.throws(()=>run(s,'document',{id:'annotation'}));
});
test('workspace tasks require an actual assignment, start, submission, review and approved payout',()=>{
 const admin=fixture(a,'admin'),id=run(admin,'task',{title:'Review labels',description:'Check images',instructions:'Review exceptions',reward:'100',skill:'Image annotation'});
 run(admin,'visibility',{id,previous:'draft'});const task=admin.data['vetella-test-tasks'][0];
 const s=fixture(m,'contributor',[['task',id,'',task]]);assert.throws(()=>run(s,'deliver',{task:id,work:'review'}));
 run(s,'start',{id});run(s,'deliver',{task:id,work:'review'});const entry=s.data['vetella-task-submissions'][0];admin.data['vetella-task-submissions']=[entry];assert.throws(()=>run(admin,'payout',{id:entry.id}));
 run(admin,'review',{id:entry.id,decision:'Approved',feedback:'Good work'});run(admin,'payout',{id:entry.id});assert.throws(()=>run(admin,'payout',{id:entry.id}));
});
test('client project ownership and revision checks',()=>{
 const owner=fixture(c,'client'),id=run(owner,'client-project',{title:'Dataset',organisation:'Example',workstream:'Evaluation',scope:'Prepare and review a sample dataset.'});
 const r=owner.data['vetella-projects-v1'][0],foreign=fixture(m,'client',[['project',id,c,r]]);
 assert.throws(()=>run(foreign,'project-update',{id,revision:1,next:'',note:'Please update.'}));
 const admin=fixture(a,'admin',[['project',id,c,r]]);
 run(admin,'project-update',{id,revision:1,next:'Scoping',note:'Scoping has started.'});
 assert.throws(()=>run(admin,'project-update',{id,revision:1,next:'Scope for approval',note:'Ready to review.'}));
});
test('server grades answers and backup imports cannot assign quiz credit',()=>{
 const s=fixture(m,'contributor'),admin=fixture(a,'admin'),doc=run(admin,'editor-document',{id:'foundations'});
 const progress=run(s,'progress',{id:'foundations',edit:{lessons:[0],score:5,quizResults:{final:{score:5,version:0}}},base:{}});
 assert.equal(progress.score,null);const result=run(s,'quiz',{id:'foundations',group:'final',answers:doc.questions.map(q=>q.answer)});
 assert.equal(result.score,doc.questions.length);assert.equal(result.record.quizResults.final.score,doc.questions.length);
 const next=run(s,'progress',{id:'foundations',base:progress,edit:{lessons:[0,1]}});assert.equal(next.quizResults.final.score,result.score);
});
test('private reviewer keys and discount codes stay out of member snapshots',()=>{
 const x={id:'r',email:m,rounds:[{reference:'private',brief:'mark'}]},s=fixture(m,'contributor',[['assessment','r',m,x],['coupon','CODE','',{code:'CODE'}]]);
 const view=run(s,'snapshot');assert.equal(view.data['vetella-competency-reviews-v1'][0].rounds[0].reference,undefined);assert.equal(view.data['vetella-discounts'],undefined);assert.equal(x.rounds[0].reference,'private');
});
test('database changes include only touched records with correct ownership',()=>{
 const s=fixture(m,'contributor');const before=flatten(structuredClone(s.data));run(s,'profile',{name:'New name'});const diff=changes(before,flatten(s.data));assert.equal(diff.length,1);assert.deepEqual(diff[0].slice(0,3),['profile',m,m]);
});

test('all entry points preserve only recognized local return destinations',async()=>{
 const {destination,authPath}=await import('../public/assets/auth-route.js');
 const origin='https://vetella-data-services.vercel.app';
 for(const path of ['/workspace','/workspace/projects?area=client','/admin-portal/tasks','/client-portal/projects','/contributor-portal/learning','/admin-portal#users','/client-portal#projects','/course-studio?course=foundations','/contributor-portal?area=client#projects','/academy/annotation#capstone']){
   assert.equal(new URL(authPath(path,origin),origin).searchParams.get('next'),path);
 }
 for(const path of ['https://example.com/course-studio','//example.com/academy','/auth','/api/workspace'])assert.equal(destination(path,origin),'/workspace');
});

test('admins can save, edit and reuse a custom task specialty',async()=>{
 const {taskForm}=await import('../public/assets/operations.js');
 const admin=fixture(a,'admin'),input={title:'Review clips',description:'Check motion',instructions:'Mark each turn',reward:0,skill:'  Motion capture  '};
 const id=run(admin,'task',input),task=admin.data['vetella-test-tasks'][0];
 assert.equal(task.skill,'Motion capture');
 assert.match(withState(admin,()=>taskForm()),/<option value="Motion capture">/);
 assert.match(withState(admin,()=>taskForm(task)),/name="skill" value="Motion capture"/);
 run(admin,'task',{...input,id,expected:task.updated,skill:'Pose review'});
 assert.equal(admin.data['vetella-test-tasks'][0].skill,'Pose review');
 for(const skill of [' ', 'a'.repeat(81)])assert.throws(()=>run(admin,'task',{...input,skill}));
});

test('task starts enforce every prerequisite and store replies to the current questions once',async()=>{
 const {trainingRequirements,readiness}=await import('../public/assets/task-readiness.js');
 const admin=fixture(a,'admin');
 const requirements=withState(admin,()=>trainingRequirements().filter(([key])=>key.startsWith('assessment:')).slice(0,2).map(([key])=>key));
 assert.equal(requirements.length,2);
 const questions=['What equipment can you use?','When can you start?'];
 const id=run(admin,'task',{title:'Capture',description:'Capture task',instructions:'Review clips',reward:0,skill:'Video collection',requirements,questions});
 run(admin,'visibility',{id,previous:'draft'});
 const task=admin.data['vetella-test-tasks'][0];
 const s=fixture(m,'contributor',[['task',id,'',task]]);
 const answers=questions.map(question=>({question,answer:'Sample reply'}));
 for(const req of requirements){
   assert.throws(()=>run(s,'start',{id,answers}),/training/);
   s.data['vetella-competency-reviews-v1'].push({id:req,email:m,course:req.split(':')[1],status:'Awarded',rounds:[]});
 }
 assert.throws(()=>run(s,'start',{id}),/eligibility/);
 assert.throws(()=>run(s,'start',{id,answers:answers.toReversed()}),/eligibility/);
 run(s,'start',{id,answers});run(s,'start',{id,answers});
 assert.equal(s.data.taskEligibility.length,1);
 const row=[...flatten(s.data).values()].find(([kind])=>kind==='eligibility');
 assert.equal(row[2],m);
 assert.deepEqual(run(fixture(a,'admin',[row]),'snapshot').data.taskEligibility[0].answers,answers);
 assert.deepEqual(run(fixture(c,'client',[row]),'snapshot').data.taskEligibility,[]);
 assert.equal(withState(admin,()=>readiness({requirement:requirements[0]},m)).met,false);
});

test('contributors update only their own active task and reviews control their unpaid balance',()=>{
 const admin=fixture(a,'admin');
 const id=run(admin,'task',{title:'Review labels',description:'Check images',instructions:'Review exceptions',reward:'25000',skill:'Image annotation'});
 run(admin,'visibility',{id,previous:'draft'});
 const task=admin.data['vetella-test-tasks'][0];
 const member=fixture(m,'contributor',[['task',id,'',task]]);
 assert.throws(()=>run(member,'task-status',{task:id,status:'Blocked',note:''}));
 run(member,'start',{id});
 assert.throws(()=>run(member,'task-status',{task:id,status:'Approved',note:''}));
 run(member,'task-status',{task:id,status:'Blocked',note:'Missing source file.'});
 run(member,'task-status',{task:id,status:'Ready to submit',note:''});
 const saved=run(member,'snapshot').data.taskUpdates;
 assert.equal(saved.length,1);
 assert.equal(saved[0].status,'Ready to submit');
 assert.equal(flatten(member.data).get('taskUpdate\n'+m+'/'+id)[2],m);
 const other=fixture('other@example.test','contributor',[['taskUpdate',saved[0].id,m,saved[0]]]);
 assert.deepEqual(run(other,'snapshot').data.taskUpdates,[]);
 run(member,'deliver',{task:id,work:'Checked the source labels.'});
 assert.deepEqual(member.data.taskUpdates,[]);
 const submission=member.data['vetella-task-submissions'][0];
 admin.data['vetella-task-submissions']=[submission];
 assert.deepEqual(payoutTotals([submission]),{due:0,paid:0});
 run(admin,'review',{id:submission.id,decision:'Approved',feedback:'Work accepted.'});
 assert.deepEqual(payoutTotals(admin.data['vetella-task-submissions']),{due:25000,paid:0});
 run(admin,'payout',{id:submission.id});
 assert.deepEqual(payoutTotals(admin.data['vetella-task-submissions']),{due:0,paid:25000});
});
