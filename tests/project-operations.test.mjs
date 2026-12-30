import test from 'node:test';
import assert from 'node:assert/strict';
import {operationInput} from '../server/project-operations.mjs';
import {metrics,money} from '../public/assets/project-operations.js';
const project='true-face-2026';
test('only validated fields cross the operations boundary',()=>{
 assert.deepEqual(operationInput({op:'read',project,actor:'forged',role:'super',service_key:'a'}),{op:'read',project});
 assert.throws(()=>operationInput({op:'grant',project,role:'super',email:'a@example.com'}));
 assert.throws(()=>operationInput({op:'report',project,note:'x',member:'bad'}));
 assert.throws(()=>operationInput({op:'assign',project,member:crypto.randomUUID(),agent:'all'}));
 assert.throws(()=>operationInput({op:'points',project,points:'0',ugx:'-8'}));
 assert.throws(()=>operationInput({op:'review',project,report:'5',decision:'Paid'}));
 assert.throws(()=>operationInput({op:'post',project,note:' '}));
 assert.deepEqual(operationInput({op:'thread',project,channel:'personal',member:crypto.randomUUID()}),{op:'thread',project,channel:'personal'});
});
test('new projects cannot override billing, status or ownership',()=>{
 const d={op:'create',title:'Image QA',description:'Review',instructions:'Check labels',skill:'QA',reward:'5',currency:'USD',billing:20,status:'published',owner:'self'};
 const clean=operationInput(d);
 assert.equal(clean.currency,'USD');
 assert.equal(operationInput({...d,reward:'0.01'}).reward,'0.01');
 assert.throws(()=>operationInput({...d,reward:'1.234'}));
 assert.throws(()=>operationInput({...d,currency:'UGX'}),/USD/);
 assert.equal(clean.billing,undefined);
 assert.equal(clean.status,undefined);
 assert.equal(clean.owner,undefined);
 assert.throws(()=>operationInput({...d,url:'javascript:alert(0)'}));
 assert.throws(()=>operationInput({...d,deadline:'2027-02-30'}));
});
test('rates use unique cases, with blocked and pending separated from failed checks',()=>{
 assert.equal(metrics([]).rate,'—');
 assert.deepEqual(metrics([{stage:'Blocked'},{stage:'Submitted'},{stage:'Revision requested'},{stage:'Approved',approved:true}]),
   {n:4,success:1,rejected:1,rate:'25%',failure:'25%'});
});
test('receipt, lead and payout commands accept neither user-supplied money nor weights',()=>{
 const version='f'.repeat(32);
 assert.deepEqual(operationInput({op:'book',project,reference:'Ref-5',net:'1',currency:'USD',amount:'200',version,weight:99}),
    {op:'book',project,reference:'Ref-5',version});
 assert.deepEqual(operationInput({op:'figures',project,member:'abc'}),{op:'figures'});
 assert.throws(()=>operationInput({op:'book',project,reference:'abc'}));
 assert.throws(()=>operationInput({op:'release',project,receipt:'abc',version}));
 assert.throws(()=>operationInput({op:'settle',project,member:crypto.randomUUID(),receipt:crypto.randomUUID(),category:'lead'}));
 assert.throws(()=>operationInput({op:'lead',project,member:'all'}));
});
test('contact taps carry only a contributor and a known channel',()=>{
 const member=crypto.randomUUID();
 assert.deepEqual(operationInput({op:'touch',project,member,channel:'WhatsApp',agent:crypto.randomUUID()}),{op:'touch',project,member,channel:'WhatsApp'});
 assert.throws(()=>operationInput({op:'touch',project,member,channel:'SMS'}));
 // Private chat is recorded by the database when a message is sent, not by the browser.
 assert.throws(()=>operationInput({op:'touch',project,member,channel:'Chat'}));
 assert.throws(()=>operationInput({op:'touch',project,member:'everyone',channel:'Call'}));
});

test('display dollar cents and preserve historical receipt units',()=>{
 assert.equal(money(168,'USD'),'$1.68');
 assert.equal(money(0,'USD'),'$0.00');
 assert.equal(money(2500,'UGX').replace(/\s/g,''),'UGX2,500');
});
