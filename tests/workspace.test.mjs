import {complete,setupFields} from './profile-fixture.mjs';
import {completion} from "../public/assets/profile-options.js";
import {policyVersion} from '../public/assets/workspace-consent.js';
const accepted={consent:policyVersion,dataPolicy:policyVersion,privacyPolicy:policyVersion};
import test from 'node:test';
import assert from 'node:assert/strict';
import {stateFor,withState,flatten,changes} from '../server/state.mjs';
import {perform} from '../server/actions.mjs';
import {recordNotifications} from '../server/notifications.mjs';
import {sendCommittedNotificationEmails} from '../server/notification-email.mjs';
import {operations} from '../public/assets/operations.js';
import {payoutTotals} from '../public/assets/workspace-data.js';
import {approvedBilling,byTaskCurrency,submissionWindow,taskCurrency,taskFinancials,taskMoney} from '../public/assets/task-terms.js';
const m='member@example.test',c='client@example.test',a='ops@example.test';
function fixture(email,role,rows=[],extra={}) {
 const identity=email?{email,name:'Member',admin:role==='admin'}:null;
 const base=email&&['contributor','client'].includes(role)?[['profile',email,email,{...(role==='contributor'?complete:{}),email,name:'Member',role}]]:[];
 return stateFor({identity,rows:[...base,...rows],editions:{},...extra});
}
const run=(s,a,i={})=>withState(s,()=>perform(s,a,i));
test('admin user management includes an administrator invitation form',()=>{
 const admin=fixture(a,'admin');
 const html=withState(admin,()=>operations('Users',[]));
 assert.match(html,/data-form="admin-invite"/);
 assert.match(html,/Google account email/);
 assert.match(html,/Send invitation/);
 assert.doesNotMatch(html,/data-invite-share|Create invitation/);
});
test('registration binds verified Google identity and accepts only workspace roles',()=>{
 const s=fixture(m,'new');assert.throws(()=>run(s,'onboard',{name:'Alice',role:'admin'}));
 assert.throws(()=>run(s,'onboard',{name:'Alice',role:'contributor'}),/required fields/);
 run(s,'onboard',{...setupFields,...accepted,name:' Alice ',role:'contributor',skill:'Speech and transcription',languages:' Luganda ',availability:'Open to work',country:' Uganda ',region:' Central ',mobileMoneyNumber:' +256700123456 ',paymentAccountName:' Alice Example ',paymentAccountNumber:' 001234500 '});
 assert.equal(s.data['vetella-test-profiles'][0].email,m);
 const {agreements:receipt,...saved}=s.data['vetella-test-profiles'][0];
 assert.equal(receipt.version,policyVersion);
 assert.ok(Number.isFinite(Date.parse(receipt.acceptedAt)));
 assert.deepEqual(receipt.items,Object.keys(accepted));
 assert.deepEqual(saved,{...complete,languageRows:[{name:'Luganda',proficiency:'Fluent'}],skillRows:[{name:'Speech and transcription',level:'Beginner',paid:'No'}],name:'Alice',email:m,role:'contributor',skill:'Speech and transcription',languages:'Luganda',availability:'Open to work',country:'Uganda',region:'Central',mobileMoneyNumber:'+256700123456',paymentAccountName:'Alice Example',paymentAccountNumber:'001234500'});
 const withoutPayment=fixture('optional@example.test','new');
 run(withoutPayment,'onboard',{...setupFields,...accepted,name:'Member',role:'contributor',skill:'Image annotation',languages:'English',availability:'Limited',country:'Uganda',region:'Central'});
 assert.equal(withoutPayment.data['vetella-test-profiles'][0].paymentAccountNumber,'');
 assert.throws(()=>run(fixture('no-country@example.test','new'),'onboard',{name:'Member',role:'contributor',skill:'Image annotation',languages:'English',availability:'Limited',region:'Central'}),/required fields/);
 const quick=fixture('quick@example.test','new');
 const input={...setupFields,...accepted,name:'Member',role:'contributor',skill:'Image annotation',languages:'English'};
 for(const key of [...Object.keys(setupFields),'name','skill','languages']){
   assert.throws(()=>run(quick,'onboard',{...input,[key]:' '}),key);
   assert.equal(quick.data['vetella-test-profiles'].length,0);
 }
 for(const invalid of [{phone:'0700123456'},{phone:'+111111111'},{region:'Not listed'},{city:'N/A'},{contact:'SMS'},{level:'guru'},{languages:'English, Luganda'}])
   assert.throws(()=>run(quick,'onboard',{...input,...invalid}));
 assert.throws(()=>run(fixture(m,'new'),'onboard',{name:'Alice',role:'contributor',skill:'Image annotation',languages:'English',availability:'Ready'}),/valid availability/);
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
 const s=fixture(m,'contributor');const before=flatten(structuredClone(s.data));run(s,'profile',{name:'New name',country:'Uganda',region:'Kampala'});const diff=changes(before,flatten(s.data));assert.equal(diff.length,1);assert.deepEqual(diff[0].slice(0,3),['profile',m,m]);
});

test('all entry points preserve only recognized local return destinations',async()=>{
 const {destination,authPath}=await import('../public/assets/auth-route.js');
 const origin='https://vetella-data-services.vercel.app';
 for(const path of ['/workspace','/workspace/projects?area=client','/admin-portal/tasks','/client-portal/projects','/contributor-portal/learning','/admin-portal#users','/client-portal#projects','/workspace/courses/editor?course=foundations','/workspace/courses/editor?new=1','/contributor-portal?area=client#projects','/academy/annotation#capstone']){
   assert.equal(new URL(authPath(path,origin),origin).searchParams.get('next'),path);
 }
 assert.equal(destination('/course-studio',origin),'/workspace/courses');
 assert.equal(destination('/course-studio?course=foundations',origin),'/workspace/courses/editor?course=foundations');
 assert.equal(destination('/workspace/courses?new=1',origin),'/workspace/courses/editor?new=1');
 for(const path of ['https://example.com/course-studio','//example.com/academy','/auth','/api/workspace'])assert.equal(destination(path,origin),'/workspace');
});

test('admins can save, edit and reuse a custom task specialty',async()=>{
 const {taskForm}=await import('../public/assets/operations.js');
 const admin=fixture(a,'admin'),input={title:'Review clips',description:'Check motion',instructions:'Mark each turn',reward:0,skill:'  Motion capture  '};
 const id=run(admin,'task',input),task=admin.data['vetella-test-tasks'][0];
 assert.equal(task.skill,'Motion capture');
 assert.ok(withState(admin,()=>taskForm()).specialties.includes('Motion capture'));
 assert.equal(withState(admin,()=>taskForm(task)).task.skill,'Motion capture');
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

test('manual eligibility gates task entry and invalidates outdated screening decisions',()=>{
 const admin=fixture(a,'admin');
 const form={title:'Review samples',description:'Check labels',instructions:'Flag ambiguity',reward:'12000',skill:'Image annotation',
   requiresApproval:'yes',criteria:'Prior review experience.',questions:['Relevant experience?']};
 const id=run(admin,'task',form);
 run(admin,'visibility',{id,previous:'draft'});
 const member=fixture(m,'contributor',[['task',id,'',admin.data['vetella-test-tasks'][0]]]);
 const answers=[{question:form.questions[0],answer:'Two projects.'}];
 assert.equal(run(member,'start',{id,answers}),'Pending');
 assert.equal(run(member,'snapshot').data['vetella-test-tasks'][0].instructions,undefined);
 assert.equal(run(member,'start',{id}),'Pending');
 assert.throws(()=>run(member,'deliver',{task:id,work:'Work before approval'}));
 const application=member.data.taskEligibility[0];
 admin.data.taskEligibility=member.data.taskEligibility;
 assert.throws(()=>run(admin,'screen',{id:application.id,key:'old',decision:'Approved',feedback:'Pass'}));
 run(admin,'screen',{id:application.id,key:application.date,decision:'Declined',feedback:'More detail needed.'});
 assert.throws(()=>run(member,'start',{id}));
 assert.equal(run(member,'start',{id,answers}),'Pending');
 const second=member.data.taskEligibility[0];
 admin.data.taskEligibility=member.data.taskEligibility;
 run(admin,'screen',{id:second.id,key:second.date,decision:'Approved',feedback:'Pass'});
 const old=admin.data['vetella-test-tasks'][0];
 run(admin,'task',{...form,id,expected:old.updated,criteria:'Three previous projects.'});
 member.data['vetella-test-tasks']=admin.data['vetella-test-tasks'];
 assert.equal(run(member,'start',{id,answers}),'Pending');
 assert.equal(flatten(member.data).has('started\n'+m+'/'+id),false);
 admin.data.taskEligibility=member.data.taskEligibility;
 const final=member.data.taskEligibility[0];
 run(admin,'screen',{id:final.id,key:final.date,decision:'Approved',feedback:'Eligible.'});
 run(member,'start',{id});
 assert.equal(flatten(member.data).has('started\n'+m+'/'+id),true);
});

test('a saved task application sends the applicant one email with profile, courses and help links',async()=>{
 const admin=fixture(a,'admin');
 const id=run(admin,'task',{title:'Review samples',description:'Check labels',instructions:'Flag ambiguity',
   reward:'12000',skill:'Image annotation',requiresApproval:'yes',publish:true});
 const member=fixture(m,'contributor',[['task',id,'',admin.data['vetella-test-tasks'][0]]]);
 const requests=[];
 function apply(){
   const before=flatten(structuredClone(member.data));
   assert.equal(run(member,'start',{id}),'Pending');
   withState(member,()=>recordNotifications(member,changes(before,flatten(member.data)),before,'start'));
   return sendCommittedNotificationEmails(changes(before,flatten(member.data)),{apiKey:'fixture',
     send:async (url,{body})=>{
       requests.push({url,...JSON.parse(body)});
       return Response.json({id:'application-email'});
     }});
 }
 assert.equal((await apply()).length,1);
 assert.ok(member.data.notifications.some(notice=>notice.recordKind==='eligibility'&&notice.email===''));
 assert.deepEqual(await apply(),[]);
 assert.equal(requests.length,1);
 const [email]=requests;
 assert.equal(email.url,'https://api.resend.com/emails');
 assert.deepEqual(email.to,[m]);
 assert.equal(email.subject,'We received your Vetella task application');
 assert.match(email.text,/Review samples.*pending review/);
 for(const path of ['/workspace/tasks?item='+id,'/workspace/profile','/academy','/help'])
   assert.ok(email.text.includes('https://vetelladata.com'+path+'\n'),path);
});

test('repeat deliveries have separate review slots and preserve agreed rates and privacy',()=>{
 const admin=fixture(a,'admin');
 const form={title:'Review samples',description:'Check labels',instructions:'Flag ambiguity',reward:'12000',skill:'Image annotation',
   submissionLimit:'2',billingBasis:'contributor',billingRate:'40000'};
 const id=run(admin,'task',form);
 run(admin,'visibility',{id,previous:'draft'});
 let task=admin.data['vetella-test-tasks'][0];
 const member=fixture(m,'contributor',[['task',id,'',task]]);
 run(member,'start',{id});
 assert.throws(()=>run(member,'deliver',{task:id,submission:'foreign-submission',work:'Other work'}));
 run(member,'deliver',{task:id,work:'First batch'});
 admin.data['vetella-task-submissions']=member.data['vetella-task-submissions'];
 assert.throws(()=>run(admin,'task',{...form,id,expected:task.updated,billingBasis:'submission'}),/billing basis/);
 run(admin,'task',{...form,id,expected:task.updated,billingRate:'50000',reward:'15000'});
 task=admin.data['vetella-test-tasks'][0];
 member.data['vetella-test-tasks']=[task];
 run(member,'deliver',{task:id,work:'Second batch'});
 assert.throws(()=>run(member,'deliver',{task:id,work:'Third batch'}));
 const [second,first]=member.data['vetella-task-submissions'];
 assert.deepEqual([first.number,second.number],[1,2]);
 admin.data['vetella-task-submissions']=member.data['vetella-task-submissions'];
 run(admin,'review',{id:first.id,decision:'Revision requested',feedback:'Clarify labels.'});
 member.data['vetella-task-submissions']=admin.data['vetella-task-submissions'];
 member.data['vetella-test-tasks'][0]={...task,submissionsClose:'2000-01-01'};
 run(member,'deliver',{task:id,submission:first.id,work:'First batch, revised'});
 assert.equal(member.data['vetella-task-submissions'].length,2);
 admin.data['vetella-task-submissions']=member.data['vetella-task-submissions'];
 run(admin,'review',{id:first.id,decision:'Approved',feedback:'Accepted.'});
 run(admin,'review',{id:second.id,decision:'Approved',feedback:'Accepted.'});
 const rows=admin.data['vetella-task-submissions'];
 assert.deepEqual(taskFinancials(rows),{billing:40000,shares:27000,paid:0,due:27000,retained:13000,unpriced:0});
 assert.equal(rows.find(row=>row.id===first.id).history.length,1);
 member.data['vetella-task-submissions']=rows;
 const view=run(member,'snapshot').data;
 assert.equal(view['vetella-test-tasks'][0].billing,undefined);
 assert.ok(view['vetella-task-submissions'].every(row=>!('billingAmount' in row) && !('billingTerms' in row)));
 assert.equal(payoutTotals(view['vetella-task-submissions']).due,27000);
});

test('submission windows use Kampala dates and reject invalid dates',()=>{
 const task={submissionsOpen:'2027-01-02',submissionsClose:'2027-01-02'};
 assert.match(submissionWindow(task,new Date('2027-01-01T20:59:59Z')),/open/);
 assert.equal(submissionWindow(task,new Date('2027-01-01T21:00:00Z')),'');
 assert.match(submissionWindow(task,new Date('2027-01-02T21:00:00Z')),/closed/);
 const admin=fixture(a,'admin');
 assert.throws(()=>run(admin,'task',{title:'Reviews',description:'Check',instructions:'Review',reward:'0',skill:'QA',submissionsOpen:'2027-02-29'}),/valid submission date/);
});

test('billing counts once per task across contributors or separately per submission',()=>{
 const prior={task:'same',email:m,billingAmount:0,status:'Approved'};
 const item={task:'same',email:c,billingTerms:{basis:'task',rate:30000}};
 assert.equal(approvedBilling(item,[prior]),0);
 assert.equal(approvedBilling({...item,billingTerms:{basis:'contributor',rate:30000}},[prior]),30000);
 assert.equal(approvedBilling({...item,billingTerms:{basis:'submission',rate:30000}},[prior]),30000);
});

test('workspace profiles save within their authenticated role and cannot change account ownership',()=>{
 const contributor=fixture(m,'contributor');
 run(contributor,'profile',{name:' Updated Contributor ',skill:'Dataset QA',languages:'English',availability:'Limited',country:'Uganda',region:'Kampala',mobileMoneyNumber:'+256700000000',paymentAccountName:'Updated Contributor',paymentAccountNumber:'000400',email:a,role:'admin'});
 const memberRows=flatten(contributor.data);
 assert.deepEqual(memberRows.get('profile\n'+m),['profile',m,m,{...complete,email:m,name:'Updated Contributor',role:'contributor',skill:'Dataset QA',languages:'English',availability:'Limited',country:'Uganda',region:'Kampala',mobileMoneyNumber:'+256700000000',paymentAccountName:'Updated Contributor',paymentAccountNumber:'000400'}]);
 assert.equal(memberRows.has('profile\n'+a),false);
 assert.throws(()=>run(contributor,'profile',{name:'Changed',availability:'Bad value'}),/valid availability/);

 const client=fixture(c,'client');
 run(client,'profile',{name:'Updated Client',organisation:'Example Co',jobTitle:'Project Lead'});
 assert.equal(flatten(client.data).get('profile\n'+c)[3].organisation,'Example Co');

 const admin=fixture(a,'admin');
 run(admin,'profile',{name:'Updated Admin',jobTitle:'Operations Lead',role:'contributor'});
 const staff=flatten(admin.data).get('staffProfile\n'+a);
 assert.deepEqual(staff,['staffProfile',a,a,{email:a,name:'Updated Admin',jobTitle:'Operations Lead'}]);
 assert.equal(fixture(a,'admin',[staff]).user.name,'Updated Admin');
 assert.equal(fixture(a,'new',[staff]).user.role,'new');
 assert.deepEqual(run(fixture(m,'contributor',[staff]),'snapshot').data.staffProfiles,[]);
 assert.throws(()=>run(fixture(c,'client',[],{paused:true}),'profile',{name:'Changed'}),/paused/);
});

test('new tasks use dollar cents while legacy balances remain in shillings',()=>{
 const admin=fixture(a,'admin');
 const terms={title:'Review labels',description:'Check images',instructions:'Review exceptions',reward:'4.75',skill:'Image annotation',
   billingRate:'8.20',billingBasis:'submission'};
 assert.throws(()=>run(admin,'task',{...terms,reward:'4.751'}),/reward in USD/);
 assert.throws(()=>run(admin,'task',{...terms,currency:'UGX'}),/paid in US dollars/);
 const id=run(admin,'task',terms);
 run(admin,'visibility',{id,previous:'draft'});
 const task=admin.data['vetella-test-tasks'][0];
 assert.equal(taskCurrency(task),'USD');
 const member=fixture(m,'contributor',[['task',id,'',task]]);
 run(member,'start',{id});
 admin.data['vetella-test-started:'+m]=[id];
 admin.data['vetella-test-profiles']=[{email:m,role:'contributor'}];
 assert.throws(()=>run(admin,'task',{...terms,id,expected:task.updated,currency:'UGX',reward:'1000',billingRate:'2000'}),/paid in US dollars/);
 run(member,'deliver',{task:id,work:'Reviewed the labels.'});
 const row=member.data['vetella-task-submissions'][0];
 assert.equal(row.currency,'USD');
 admin.data['vetella-task-submissions']=[row];
 run(admin,'review',{id:row.id,decision:'Approved',feedback:'Accepted.'});
 const [approved]=admin.data['vetella-task-submissions'];
 assert.equal(approved.billingAmount,8.2);
 assert.equal(taskCurrency({reward:0,currency:'UGX'}),'USD');
 const legacy={status:'Approved',reward:15000,billingAmount:25000};
 const totals=byTaskCurrency([legacy,approved]).map(([currency,rows])=>[currency,taskFinancials(rows)]);
 assert.deepEqual(totals.map(([currency,t])=>[currency,t.due,t.retained]),[['USD',4.75,3.45],['UGX',15000,10000]]);
 assert.equal(taskMoney(totals[0][1].due,'USD'),'$4.75');
 assert.match(taskMoney(totals[1][1].due,'UGX'),/^UGX\s15,000$/);
});

test('eligibility forms preserve legacy screening and validate each typed response',()=>{
 const admin=fixture(a,'admin');
 const legacy='Tell us about your experience.';
 const structured=[
   {prompt:'Choose languages',type:'checkboxes',required:true,options:['English','Luganda','Swahili']},
   {prompt:'Choose device',type:'dropdown',required:false,options:['Phone','Desktop']},
   {prompt:'Available this week?',type:'choice',required:true,options:['Yes','No']},
   {prompt:'City',type:'short',required:true}
 ];
 const input={title:'Language pilot',description:'Record speech',instructions:'Read the prompt',reward:'0',
   skill:'Speech and transcription',requiresApproval:'yes',questions:[{prompt:legacy,type:'paragraph',required:true},...structured]};
 assert.throws(()=>run(admin,'task',{...input,questions:[{...structured[0],options:['English','English']}]}),/different/);
 const id=run(admin,'task',input);
 run(admin,'visibility',{id,previous:'draft'});
 const task=admin.data['vetella-test-tasks'][0];
 assert.equal(task.questions[0],legacy);
 const member=fixture(m,'contributor',[['task',id,'',task]]);
 const answers=[
   {question:legacy,answer:'Two voice projects'},
   {question:'Choose languages',answer:['Luganda','English']},
   {question:'Choose device',answer:''},
   {question:'Available this week?',answer:'Yes'},
   {question:'City',answer:'Kampala'}
 ];
 assert.throws(()=>run(member,'start',{id,answers:answers.with(1,{...answers[1],answer:[]})}),/eligibility/);
 assert.throws(()=>run(member,'start',{id,answers:answers.with(1,{...answers[1],answer:['French']})}),/eligibility/);
 assert.throws(()=>run(member,'start',{id,answers:answers.with(3,{...answers[3],answer:'Maybe'})}),/eligibility/);
 assert.equal(run(member,'start',{id,answers}),'Pending');
 assert.deepEqual(member.data.taskEligibility[0].answers,[
   answers[0],{question:answers[1].question,answer:'English\nLuganda'},answers[3],answers[4]
 ]);
});

test('new clients must accept all three current notices before a profile is saved',()=>{
 const state=fixture('newclient@example.test','new');
 const input={...accepted,name:'Client',role:'client'};
 for(const key of Object.keys(accepted)){
   assert.throws(()=>run(state,'onboard',{...input,[key]:'old'}),/consent/);
   assert.equal(state.data['vetella-test-profiles'].length,0);
 }
 run(state,'onboard',input);
 assert.equal(state.data['vetella-test-profiles'][0].agreements.version,policyVersion);
});

test('progressive contributor profile validates choices and completes without payment details',()=>{
 const s=fixture(m,'contributor'),p=s.data['vetella-test-profiles'][0];
 for (const key of Object.keys(complete))delete p[key];
 for(const action of ['reserve','start','referral-link'])assert.throws(()=>run(s,action,{id:'test'}),/required profile/);
 p.agreements={version:policyVersion};
 const save=(section,input)=>run(s,'profile',{section,...input});
 assert.throws(()=>save('basics',{name:'Alice',country:'Invalid'}),/listed option/);
 save('basics',{name:'Alice',country:'Uganda',region:'Kampala',city:'Kampala',email:c,role:'admin',agreements:null});
 assert.equal(p.email,m);
 assert.equal(p.role,'contributor');
 assert.equal(p.agreements.version,policyVersion);
 assert.equal(completion(p).next.id,'location');
 assert.throws(()=>save('location',{country:'Uganda',region:'California'}),/listed option/);
 save('location',{country:'Uganda',region:'Kampala',city:'Kampala',contact:'Email',phone:'+256 700 123456'});
 const lang={name:'Luganda',proficiency:'Basic'};
 assert.throws(()=>save('languages',{languageRows:[lang,lang]}),/only once/);
 save('languages',{languageRows:[lang,{name:'English',proficiency:'Basic'}]});
 assert.equal(p.languages,'Luganda, English');
 save('skills',{skillRows:[{name:'Image annotation',level:'Beginner',paid:'Yes'}]});
 save('background',{education:'Primary',occupation:'Student',industry:'Healthcare',experience:'New to this field'});
 assert.throws(()=>save('equipment',{devices:['Unknown']}),/listed option/);
 save('equipment',{devices:['Android phone'],connection:'Mobile data',camera:'No camera',quiet:'Yes',microphone:'Built-in'});
 save('schedule',{availability:'Limited',hours:'Under 5',days:['Mon'],shifts:['Morning'],start:'Immediately'});
 assert.equal(completion(p).percent,100);
 assert.throws(()=>save('basics',{name:'Alice',country:'Kenya'}));
 assert.throws(()=>save('schedule',{availability:''}));
 assert.throws(()=>save('location',{country:'Uganda',city:'Kampala',region:'Kampala',contact:'Email',phone:''}));
 assert.throws(()=>run(s,'profile',{name:'Alice',skill:'Other'}));
 assert.equal(p.phone,'+256700123456');
 assert.deepEqual(completion(p).missing,[]);
 save('basics',{name:'Alice',country:'Kenya',region:'Mombasa',city:'Mombasa'});
 assert.equal(p.city,'Mombasa');
 assert.throws(()=>save('location',{country:'Uganda',region:'Kampala'}),/country changed/);
 assert.throws(()=>run(fixture(c,'client'),'profile',{section:'schedule',availability:'Unavailable'}));
});

import {profileMatch,projection} from '../public/assets/task-plan.js';
test('matching binds levels to the specified language and does not gate on preferences',()=>{
 const rules={languages:{mode:'required',values:['Luganda']},proficiency:{mode:'required',values:['Fluent']},devices:{mode:'preferred',values:['Laptop']}};
 const p={languageRows:[{name:'Luganda',proficiency:'Basic'},{name:'English',proficiency:'Fluent'}]};
 assert.equal(profileMatch(rules,p).eligible,false);
 p.languageRows[0].proficiency='Fluent';
 assert.equal(profileMatch(rules,p).eligible,true);
 assert.equal(profileMatch(rules,{...p,devices:['Laptop']}).preferred.length,1);
});
test('projection handles three billing methods, unset rates and referral rounding',()=>{
 const t={currency:'USD',peopleCap:100,submissionLimit:5,deliveryCap:500,billingRate:6,reward:4,qaCost:0.3};
 assert.equal(projection(t).retained,650);
 assert.equal(projection({...t,billingBasis:'contributor'}).gross,600);
 assert.equal(projection({...t,billingBasis:'task'}).gross,6);
 assert.equal(projection({...t,billingRate:''}).retained,null);
 assert.equal(projection({...t,reward:0.05}).fees,5);
});
test('publication, screening, quotas and revisions are enforced across separate snapshots',()=>{
 const admin=fixture(a,'admin');
 const input={publish:true,title:'Record',description:'Intro',instructions:'Film',skill:'Video collection',reward:4,template:'Video collection',specs:{Resolution:'1080p'},rules:{country:{mode:'required',values:['Uganda']}},peopleCap:1,deliveryCap:1,submissionLimit:2,billingRate:6,billingBasis:'submission',qaCost:0.30,questions:[{type:'choice',prompt:'Available?',required:true,options:['Yes','No'],pass:'Yes'}]};
 assert.throws(()=>run(admin,'task',{...input,deliveryCap:3}),/capacity|limit/);
 assert.throws(()=>run(admin,'task',{...input,rules:{fake:{mode:'required',values:['x']}}}));
 const id=run(admin,'task',input);
 const task=admin.data['vetella-test-tasks'][0];
 assert.equal(task.status,'published');
 const member=fixture(m,'contributor',[['task',id,'',task]]);
 const start=answer=>run(member,'start',{id,answers:[{question:'Available?',answer}]});
 member.data['vetella-test-profiles'][0].country='Kenya';
 assert.throws(()=>start('Yes'),/profile/);
 member.data['vetella-test-profiles'][0].country='Uganda';
 assert.throws(()=>start('No'),/requirement/);
 start('Yes');
 const snapshot=run(member,'snapshot').data,view=snapshot['vetella-test-tasks'][0];
 assert.equal(view.questions[0].pass,undefined);
 assert.ok(!snapshot.taskEligibility[0].criteriaKey.includes('"pass"'));
 assert.equal(view.billing,undefined);assert.equal(view.qaCost,undefined);
 assert.equal(view.specs.Resolution,'1080p');
 assert.equal(view.joined,1);
 const other=fixture(c,'contributor',[['task',id,'',member.data['vetella-test-tasks'][0]]]);
 assert.throws(()=>run(other,'start',{id}),/places/);
 run(member,'deliver',{task:id,work:'one'});
 assert.throws(()=>run(member,'deliver',{task:id,work:'two'}),/slots/);
 const entry=member.data['vetella-task-submissions'][0];
 admin.data['vetella-task-submissions']=[entry];
 run(admin,'review',{id:entry.id,decision:'Revision requested',feedback:'Retry'});
 member.data['vetella-task-submissions']=admin.data['vetella-task-submissions'];
 run(member,'deliver',{task:id,submission:entry.id,work:'revised'});
 assert.equal(member.data['vetella-test-tasks'][0].received,1);
});

test('course snapshots avoid a second fetch while enforcing enrolment and answer privacy',()=>{
 const guest=fixture(null);
 assert.equal(run(guest,'snapshot').course,undefined);
 const unlocked=run(guest,'snapshot',{course:'foundations'});
 assert.deepEqual(unlocked.course,run(guest,'document',{id:'foundations'}));
 assert.equal(unlocked.course.questions[0].answer,undefined);
 assert.equal(run(guest,'snapshot',{course:'annotation'}).course,undefined);
 assert.equal(run(guest,'snapshot',{course:'missing'}).course,undefined);
 assert.equal(run(fixture(m,'contributor',[],{paused:true}),'snapshot',{course:'foundations'}).course,undefined);
});

test('learner catalogue shares admin visuals while limiting actions and unpublished courses',async()=>{
 const {learnerCourses}=await import('../public/assets/operations.js');
 const s=fixture(m,'contributor');
 s.data['vetella-course-settings']={foundations:{published:false}};
 const html=withState(s,()=>learnerCourses({email:m}));
 assert.match(html,/class="course-heading"/);
 assert.match(html,/class="course-resources"/);
 assert.match(html,/Enrol now/);
 assert.match(html,/Start course/);
 assert.match(html,/data-course-invite/);
 assert.doesNotMatch(html,/AI Data Services Foundations|Pricing and visibility|Edit curriculum|data-form="course"|Create course/);
});

test('support enquiries are searchable by reference and hidden from non-admin snapshots',()=>{
 const guest=fixture(null);
 const {id}=run(guest,'enquiry',{organisation:'Support · Course <issue>',email:m,service:'Courses and certificates',scope:'I cannot download my certificate.'});
 const row=guest.data.enquiries.find(item=>item.id===id);
 assert.equal(row.status,'New');
 const admin=fixture(a,'admin',[['enquiry',id,null,row]]);
 const list=withState(admin,()=>operations('Enquiries',[]));
 assert.ok(list.includes(id.slice(0,8).toUpperCase()));
 assert.match(list,/Course &lt;issue&gt;/);
 for(const [email,role] of [[null,null],[m,'contributor'],[c,'client']]){
   const view=run(fixture(email,role,[['enquiry',id,null,row]]),'snapshot');
   assert.equal(view.data.enquiries,undefined);
 }
 run(admin,'resolve-enquiry',{id});
 assert.equal(admin.data.enquiries[0].status,'Handled');
});

test('directory distinguishes incomplete profiles and prioritizes required sections',()=>{
 const person={email:m,name:'Member',role:'contributor',...complete};
 const render=()=>{
   const admin=fixture(a,'admin',[['profile',m,m,person]]);
   return withState(admin,()=>operations('Users',[]));
 };
 assert.doesNotMatch(render(),/data-state="Incomplete"/);
 delete person.availability;
 assert.equal(completion(person).next.id,'schedule');
 assert.match(render(),/Incomplete/);
 const s=fixture(m,'contributor');
 s.data['vetella-test-profiles']=[person];
 assert.throws(()=>run(s,'start',{id:'example'}),/required profile/);
 run(s,'profile',{section:'schedule',availability:'Limited'});
 assert.deepEqual(completion(person).missing,[]);
});
