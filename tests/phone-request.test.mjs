import test from 'node:test';
import assert from 'node:assert/strict';
import {stateFor,withState} from '../server/state.mjs';
import {perform} from '../server/actions.mjs';
import {phoneRequestMessage,runPhoneRequests} from '../server/phone-requests.mjs';

const email='member@example.org';
const member=(extra={})=>stateFor({rows:[['profile',email,email,{email,name:'Sample Member',role:'contributor',country:'Uganda',...extra}]],identity:{email},editions:{}});

test('contributors without a valid phone are asked for one; others are not',()=>{
  assert.equal(member().user.needsPhone,true);
  assert.equal(member({phone:'0700123456'}).user.needsPhone,true);
  assert.equal(member({phone:'+256700123456'}).user.needsPhone,undefined);
  const client=stateFor({rows:[['profile',email,email,{email,name:'Client',role:'client'}]],identity:{email},editions:{}});
  assert.equal(client.user.needsPhone,undefined);
});

test('saving the number sets phone, WhatsApp preference and mobile money payouts',()=>{
  const state=member();
  const run=i=>withState(state,()=>perform(state,'phone-save',i));
  for(const phone of ['','0700123456','+11111111'])
    assert.throws(()=>run({phone,whatsapp:true,payments:true}),/country code/);
  assert.throws(()=>run({phone:'+256700123456'}),/how we can use/);
  run({phone:'+256 (700) 123-456',whatsapp:true,payments:true});
  const p=state.data['vetella-test-profiles'][0];
  assert.deepEqual([p.phone,p.contact,p.mobileMoneyNumber,p.payout],['+256700123456','WhatsApp','+256700123456','Mobile money']);
  assert.equal(stateFor({rows:[['profile',email,email,p]],identity:{email},editions:{}}).user.needsPhone,undefined);
});

test('a different mobile money number is saved alongside the WhatsApp number',()=>{
  const state=member({contact:'Email',payout:'Bank transfer'});
  const run=i=>withState(state,()=>perform(state,'phone-save',{phone:'+256700123456',whatsapp:false,payments:false,...i}));
  assert.throws(()=>run({}),/mobile money number/);
  assert.throws(()=>run({mobileMoney:'0771234567'}),/mobile money number/);
  run({mobileMoney:'+256 771 234 567'});
  const p=state.data['vetella-test-profiles'][0];
  assert.deepEqual([p.phone,p.contact,p.mobileMoneyNumber,p.payout],['+256700123456','Email','+256771234567','Bank transfer']);
});

test('reminder emails explain payouts and WhatsApp and link to the workspace',()=>{
  const first=phoneRequestMessage({name:'Amina',stage:1});
  assert.equal(first.subject,'Add your WhatsApp number to get paid on Vetella');
  assert.match(first.text,/^Hello Amina,/);
  assert.match(first.text,/mobile money/);
  assert.ok(first.text.includes('https://vetelladata.com/auth?next=%2Fworkspace'));
  assert.equal(phoneRequestMessage({name:'Amina',stage:4}).subject,'Last reminder: add your WhatsApp number on Vetella');
});

test('due contributors are emailed in one batch and every outcome is logged',async()=>{
  const due=[{email:'a@example.org',name:'A',stage:1},{email:'b@example.org',name:'B',stage:2}];
  const logged=[];let request;
  const result=await runPhoneRequests({db:async name=>{assert.equal(name,'workspace_phone_requests_claim');return due;},apiKey:'test',
    send:async(url,options)=>{request={url,options};return {ok:true,json:async()=>({data:[{id:'e1'},{id:'e2'}]})};},
    log:async(to,subject,r)=>logged.push([to,subject,r])});
  assert.deepEqual(result,{sent:2,failed:0});
  assert.equal(request.url,'https://api.resend.com/emails/batch');
  assert.deepEqual(JSON.parse(request.options.body).map(m=>m.to[0]),['a@example.org','b@example.org']);
  assert.match(request.options.headers['Idempotency-Key'],/^vetella-phone-request\/[0-9a-f]{32}$/);
  assert.deepEqual(logged.map(l=>l[2]),[{emailId:'e1'},{emailId:'e2'}]);
  assert.deepEqual(await runPhoneRequests({db:async()=>[],send:()=>{throw Error('no send');}}),{sent:0});
  const down=await runPhoneRequests({db:async()=>due,apiKey:'test',send:async()=>{throw Error('down');},log:async()=>{}});
  assert.deepEqual(down,{sent:0,failed:2});
});

test('the prompt starts from saved numbers and an unticked WhatsApp box clears that preference',()=>{
  const state=member({phone:'0700123456',mobileMoneyNumber:'+256771234567',contact:'WhatsApp'});
  assert.deepEqual(state.user.phoneDraft,{phone:'0700123456',mobileMoney:'+256771234567'});
  withState(state,()=>perform(state,'phone-save',{phone:'+256700123456',whatsapp:false,payments:false,mobileMoney:'+256771234567'}));
  const p=state.data['vetella-test-profiles'][0];
  assert.deepEqual([p.phone,p.contact,p.mobileMoneyNumber],['+256700123456','Phone call','+256771234567']);
});
