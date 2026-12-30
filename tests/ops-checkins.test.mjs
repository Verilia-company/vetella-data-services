import test from 'node:test';
import assert from 'node:assert/strict';
import {alertMessage,checkinMessage,checkinRequest,digestMessage,runCheckins,runOpsAlerts,runOpsDigest,signCheckinLink,verifyCheckinLink}
  from '../server/ops-checkins.mjs';
import {operationInput} from '../server/project-operations.mjs';

const secret='test-service-key';
process.env.WORKSPACE_SERVICE_KEY??=secret;
const png=Buffer.from('89504e470d0a1a0a0000','hex').toString('base64');

test('check-in links name one email, expire after four days and cannot be altered', () => {
  const now=Date.parse('2026-12-31T06:00:00Z');
  const link=signCheckinLink('Someone@Example.com',{now,secret});
  assert.equal(verifyCheckinLink(link,{now,secret}),'someone@example.com');
  assert.equal(verifyCheckinLink(link,{now:now+3.9*86400e3,secret}),'someone@example.com');
  assert.equal(verifyCheckinLink(link,{now:now+4.1*86400e3,secret}),null);
  assert.equal(verifyCheckinLink(link,{now,secret:'other'}),null);
  const [body,sig]=link.split('.');
  const forged=Buffer.from(JSON.stringify({e:'admin@example.com',x:JSON.parse(Buffer.from(body,'base64url')).x})).toString('base64url');
  assert.equal(verifyCheckinLink(forged+'.'+sig,{now,secret}),null);
  assert.equal(verifyCheckinLink('nonsense',{now,secret}),null);
});

test('check-in answers are checked before they reach the database', () => {
  const ok={op:'save',project:'true-face-2026',progress:'Working on it',help:true,topic:'Using the app',note:' Camera crashes ',frequency:'daily',
    files:[{name:'error.png',mime:'image/png',data:png}]};
  const clean=checkinRequest(ok);
  assert.equal(clean.note,'Camera crashes');
  assert.equal(clean.files.length,1);
  assert.deepEqual(checkinRequest({op:'context',project:'x',extra:1}),{op:'context'});
  assert.equal(checkinRequest({...ok,help:false}).topic,null);
  for(const bad of [{...ok,op:'delete'},{...ok,progress:'Done'},{...ok,topic:'Other'},{...ok,help:'yes'},{...ok,project:'../x'},
    {...ok,topic:'Something else',note:''},{...ok,frequency:'hourly'},{...ok,note:'x'.repeat(1501)},
    {...ok,files:[1,2,3,4]},{...ok,files:[{name:'a.png',mime:'image/png',data:Buffer.from('not a png').toString('base64')}]},
    {...ok,files:[{name:'a.exe',mime:'application/x-msdownload',data:png}]},{...ok,files:[{name:'a/b.png',mime:'image/png',data:png}]}])
    assert.throws(()=>checkinRequest(bad),{status:400});
});

test('operations accept a check-in file request only with a numeric id', () => {
  assert.deepEqual(operationInput({op:'checkin-file',project:'true-face-2026',file:'42'}),{op:'checkin-file',project:'true-face-2026',file:'42'});
  assert.throws(()=>operationInput({op:'checkin-file',project:'true-face-2026',file:'1 or 1=1'}),{status:400});
});

function harness(rows){
  const calls=[],emails=[];
  const db=async(name,token,params)=>{calls.push([name,params]);return typeof rows[name]==='function'?rows[name](params):rows[name];};
  const send=async(url,request)=>{const batch=JSON.parse(request.body);emails.push(...batch);
    return {ok:true,json:async()=>({data:batch.map((_,n)=>({id:'email-'+n}))})};};
  return {calls,emails,options:{db,send,apiKey:'key',log:async()=>{},vapid:{subject:'x'}}};
}

test('check-in reminders go by push first and by email only when no device took it', async () => {
  const due=[{task:'true-face-2026',member:'m1',email:'one@example.com',name:'Ann One',title:'True Face',round:1,devices:[{id:'d1',endpoint:'e',keys:{}}]},
    {task:'true-face-2026',member:'m2',email:'two@example.com',name:'Ben Two',title:'True Face',round:1,devices:[{id:'d2'}]},
    {task:'true-face-2026',member:'m3',email:'three@example.com',name:'',title:'True Face',round:1,devices:[]}];
  const h=harness({workspace_checkin_claim:due,workspace_push_report:null,workspace_checkin_report:null});
  const pushed=[];
  const result=await runCheckins({...h.options,push:async target=>{pushed.push(target);return target.subscription.id==='d1'?'sent':'expired';}});
  assert.deepEqual(result,{push:1,email:2,failed:0});
  assert.deepEqual(h.emails.map(e=>e.to[0]),['two@example.com','three@example.com']);
  assert.match(pushed[0].link,/^\/workspace\/checkin\?project=true-face-2026$/);
  assert.match(h.emails[0].text,/https:\/\/vetelladata\.com\/workspace\/checkin\?project=true-face-2026&link=/);
  assert.match(h.emails[0].text,/never send face photos or ID documents/);
  const report=h.calls.find(c=>c[0]==='workspace_checkin_report')[1].results;
  assert.deepEqual(report.map(r=>r.channel),['push','email','email']);
  assert.deepEqual(h.calls.find(c=>c[0]==='workspace_push_report')[1].retired_ids,['d2']);
});

test('admin alerts are pushed, and missed or due ones are reported back and emailed', async () => {
  const h=harness({
    workspace_ops_alerts:{push:[{alert:'1',id:'ops:1',deviceId:'d1',subscription:{id:'ok'},title:'A needs help',detail:'x',link:'/workspace/operations?project=p&person=m'},
      {alert:'2',id:'ops:2',deviceId:'d2',subscription:{id:'down'},title:'B replied',detail:'y',link:'/workspace/operations?project=p&person=n'}],
      email:[{email:'admin@example.com',name:'Ada Admin',alerts:[{id:'5',title:'C needs help',detail:'z',link:'/workspace/operations?project=p&person=o'}]}]},
    workspace_ops_alerts_report:null,workspace_push_report:null});
  const result=await runOpsAlerts({...h.options,push:async t=>t.subscription.id==='ok'?'sent':'failed'});
  assert.equal(result.pushed,1);
  const report=h.calls.find(c=>c[0]==='workspace_ops_alerts_report')[1];
  assert.deepEqual(report,{reached:['1'],missed:['2'],unsent:[]});
  assert.equal(h.emails.length,1);
  assert.match(h.emails[0].text,/https:\/\/vetelladata\.com\/workspace\/operations\?project=p&person=o/);
});

test('emails that fail are handed back so the next run tries again', async () => {
  const h=harness({workspace_ops_alerts:{push:[],email:[{email:'a@example.com',name:'A',alerts:[{id:'7',title:'T',detail:'',link:'/workspace/operations?project=p'}]}]},
    workspace_ops_alerts_report:null});
  await runOpsAlerts({...h.options,send:async()=>({ok:false,status:500,json:async()=>({})})});
  assert.deepEqual(h.calls.find(c=>c[0]==='workspace_ops_alerts_report')[1].unsent,['7']);
});

test('morning summary lists each kind with links', async () => {
  const items=[{kind:'quiet',who:'Q',link:'/workspace/operations?project=p&person=1'},{kind:'help',who:'H',link:'/workspace/operations?project=p&person=2'}];
  const message=digestMessage({name:'Ada Admin',items});
  assert.match(message.subject,/2 to look at/);
  assert.ok(message.text.indexOf('asked for help')<message.text.indexOf('not been active'));
  const h=harness({workspace_ops_digest_claim:[{email:'a@example.com',name:'Ada',items}]});
  assert.deepEqual(await runOpsDigest(h.options),{sent:1});
  assert.match(alertMessage({name:'',alerts:[{title:'T',detail:'',link:'/workspace/operations'}]}).text,/Hello there/);
  assert.match(checkinMessage({name:'Ann',title:'True Face',round:2,email:'a@example.com',task:'true-face-2026'},{secret}).subject,/afternoon/);
});
