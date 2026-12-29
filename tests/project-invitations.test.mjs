import test from 'node:test';
import assert from 'node:assert/strict';
import {operationInput} from '../server/project-operations.mjs';
import {projectInvitationMessage,sendProjectInvitationEmail} from '../server/notification-email.mjs';
const project='true-face-2026',member=crypto.randomUUID(),invite=crypto.randomUUID();

test('roles are offered by invitation to a chosen member or an email, never granted directly',()=>{
 assert.throws(()=>operationInput({op:'grant',project,role:'follow',email:'a@example.com'}));
 assert.deepEqual(operationInput({op:'invite',project,member,role:'follow',email:'x@example.com',uid:'forged'}),{op:'invite',project,member,role:'follow'});
 assert.throws(()=>operationInput({op:'invite',project,member,role:'super'}));
 assert.throws(()=>operationInput({op:'invite',project,member:'Jane Doe',role:'project'}));
});
test('an email without an account can be invited; it must be a full address',()=>{
 assert.deepEqual(operationInput({op:'invite',project,email:' New.Person@Example.org ',role:'follow'}),{op:'invite',project,email:'new.person@example.org',role:'follow'});
 for(const email of ['','new.person','a@b','two words@example.org','x'.repeat(250)+'@example.org'])
   assert.throws(()=>operationInput({op:'invite',project,email,role:'follow'}),email);
});
test('name or email search needs two characters and a project',()=>{
 assert.deepEqual(operationInput({op:'candidates',project,query:'  Ja '}),{op:'candidates',project,query:'Ja'});
 assert.throws(()=>operationInput({op:'candidates',project,query:'a'}));
 assert.throws(()=>operationInput({op:'candidates',query:'jane'}));
 assert.throws(()=>operationInput({op:'candidates',project,query:'x'.repeat(255)}));
});
test('invitees answer by invitation ID only; admins resend or cancel by ID',()=>{
 assert.deepEqual(operationInput({op:'accept',invite,project:'other',member}),{op:'accept',invite});
 assert.deepEqual(operationInput({op:'decline',invite}),{op:'decline',invite});
 assert.throws(()=>operationInput({op:'accept',invite:'all'}));
 assert.deepEqual(operationInput({op:'resend',project,invite}),{op:'resend',project,invite});
 assert.deepEqual(operationInput({op:'cancel-invite',project,invite}),{op:'cancel-invite',project,invite});
});
const sample={id:invite,email:'jane@example.com',name:'Jane',role:'follow',title:'True Face',from:'Enock',sent:'2026-12-29T20:00:00Z'};
test('invitation email names the project, the role and a sign-in link back to the invitation',()=>{
 const m=projectInvitationMessage(sample);
 assert.equal(m.subject,'You’re invited to join True Face as a follow-up admin');
 assert.match(m.text,/Enock invited you to join True Face as a follow-up admin\./);
 assert.ok(m.text.includes('https://vetelladata.com/auth?next=%2Fworkspace%2Foperations%3Finvite%3D'+invite));
 assert.match(projectInvitationMessage({...sample,role:'project'}).subject,/as a project admin$/);
});
test('someone without an account is told to sign up with the invited address',()=>{
 const m=projectInvitationMessage({...sample,name:sample.email,newcomer:true});
 assert.match(m.text,/^Hello,/);
 assert.match(m.text,/Create your Vetella account and accept the invitation/);
 assert.ok(m.text.includes('Sign up with this email address (jane@example.com)'));
 assert.doesNotMatch(projectInvitationMessage(sample).text,/Create your Vetella account/);
});
test('each send has its own idempotency key and failures are reported, not thrown',async()=>{
 const calls=[],logged=[];
 const send=async(url,options)=>{calls.push(options);return {ok:true,json:async()=>({id:'em_1'})};};
 const log=async(...a)=>logged.push(a);
 assert.deepEqual(await sendProjectInvitationEmail(sample,{apiKey:'k',send,log}),{emailId:'em_1'});
 await sendProjectInvitationEmail({...sample,sent:'2026-12-29T20:20:00Z'},{apiKey:'k',send,log});
 assert.notEqual(calls[0].headers['Idempotency-Key'],calls[1].headers['Idempotency-Key']);
 assert.deepEqual(JSON.parse(calls[0].body).to,['jane@example.com']);
 assert.deepEqual(await sendProjectInvitationEmail(sample,{apiKey:'',send,log}),{error:'email_not_configured'});
 assert.deepEqual(await sendProjectInvitationEmail(sample,{apiKey:'k',send:async()=>{throw Error('down')},log}),{error:'resend_unreachable'});
 assert.equal(logged.length,4);
});
