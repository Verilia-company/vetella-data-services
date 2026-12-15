import {setupFields} from './profile-fixture.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {stateFor,flatten,withState} from '../server/state.mjs';
import {perform} from '../server/actions.mjs';
import {policyVersion} from '../public/assets/workspace-consent.js';
import {certificateArt} from '../public/assets/certificate-art.js';

const email='director@example.test',other='other@example.test';
const setup={...setupFields,workspace:'contributor',name:'Member',country:'Uganda',skill:'Image annotation',languages:'English',
  consent:policyVersion,dataPolicy:policyVersion,privacyPolicy:policyVersion};
const load=(rows=[],admin=true,paused=false)=>stateFor({identity:{email,name:'Director',admin},rows,paused,editions:{}});
const reload=s=>load([...flatten(s.data).values()]);
const run=(s,a,i={})=>withState(s,()=>perform(s,a,i));
const signature='data:image/jpeg;base64,/9j/AA==';

test('separate profiles and restricted snapshots on a round trip',()=>{
 const s=load([['staffProfile',other,other,{email:other,signature}],['profile',other,other,{email:other,role:'client'}],
  ['task','private','',{status:'draft',id:'private'}],['task','open','',{status:'published',id:'open'}]]);
 assert.throws(()=>run(s,'switch-workspace',{...setup,privacyPolicy:''}),/consent/);
 run(s,'profile',{name:'Admin',jobTitle:'CEO',department:'Leadership',phone:'+256700000000',signature,workspace:'contributor',email:other});
 assert.equal(run(s,'staff-signature').signature,signature);
 const view=run(s,'snapshot').data;
 assert.equal(view.staffProfiles.length,1);
 assert.equal(view.staffProfiles[0].hasSignature,true);
 assert.ok(!JSON.stringify(view).includes(signature));
 run(s,'switch-workspace',setup);
 const m=reload(s);
 assert.equal(m.user.role,'contributor');
 assert.equal(m.user.name,'Member');
 const v=run(m,'snapshot').data;
 assert.equal(v.staffProfiles.length,0);
 assert.deepEqual(v['vetella-test-tasks'].map(r=>r.id),['open']);
 assert.deepEqual(v['vetella-test-profiles'].map(r=>r.email),[email]);
 assert.throws(()=>run(m,'staff-signature'));
 assert.throws(()=>run(m,'profile',{name:'Staff',expectedRole:'admin'}));
 run(m,'switch-workspace',{workspace:'admin'});
 const back=reload(m);
 assert.equal(back.user.name,'Admin');
 assert.equal(run(back,'staff-signature').signature,signature);
 run(back,'switch-workspace',{workspace:'contributor'});
 assert.equal(reload(back).data['vetella-test-profiles'].length,1);
});
test('no role escalation or client overwrite',()=>{
 for(const s of [load([],false),load([],true,true),load([['profile',email,email,{email,role:'client'}]])]){
   assert.throws(()=>run(s,'switch-workspace',{...setup,canSwitch:true,admin:true}));
   assert.throws(()=>run(s,'switch-workspace',{workspace:'owner'}));
 }
});
test('personal alerts are filterable and staff uploads are restricted',()=>{
 const s=load([['notification','alert','',{email:'',tab:'orders',id:'alert',date:'2026-12-13'}]]);
 assert.equal(run(s,'snapshot').data.notificationUnread,1);
 run(s,'profile',{name:'Admin',muted:['orders']});
 assert.equal(run(s,'snapshot').data.notificationUnread,0);
 for(const input of [{muted:['bad']},{country:'bad'},{signature:'https://example.test'},{photo:'data:image/svg+xml,abc'}])
   assert.throws(()=>run(s,'profile',{name:'Admin',...input}));
});
test('personal and referred work needs an independent reviewer',()=>{
 const s=load([['submission','1',email,{email,id:'1'}],['submission','2',other,{id:'2',email:other,task:'x'}],
  ['taskInvite','i',other,{id:'i',email:other,referrer:email,task:'x'}],['order','3',email,{id:'3',email}]]);
 for(const [a,id] of [['review','1'],['payout','1'],['review','2'],['confirm-payment','3']])
   assert.throws(()=>run(s,a,{id}),/Another administrator/);
});
test('visual signature is opt-in and signer name is escaped',()=>{
 const cert={name:'Learner',id:'V',date:'2026-12-13',title:'QA'};
 assert.doesNotMatch(certificateArt(cert),/<image/);
 assert.match(certificateArt({...cert,signer:{signature,name:'A & B'}}),/A &amp; B/);
});
