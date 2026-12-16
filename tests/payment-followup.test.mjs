import test from 'node:test';
import assert from 'node:assert/strict';
import {nextStep,closesAt,followUpStage,needsCall} from '../public/assets/payment-followup.js';
import {runFollowUp} from '../server/payment-followup-run.mjs';
import {academyMessage} from '../server/academy-email.mjs';
import {sponsorshipState} from '../public/assets/sponsorship.js';
import {wallet} from '../public/assets/learning-points.js';

const hour=3600e3,start=Date.parse('2026-12-10T06:00:00Z'),at=h=>start+h*hour;
const order=(fields={})=>({id:'order-'+Math.random().toString(36).slice(2),email:'learner@example.test',course:'foundations',
  title:'Annotation foundations',amount:15000,price:15000,currency:'UGX',status:'pending',date:new Date(start).toISOString(),...fields});
const row=o=>['order',o.id,o.email,o];

// A database stand-in for the follow-up functions. It records commits like workspace_followup_commit.
function fakeDb(rows,{claimed=true,conflicts=0}={}){
  const calls=[];let revision=7;
  const db=async(name,token,params)=>{
    calls.push([name,token,params]);
    if(name==='workspace_followup_load')return params.min_interval>0&&!claimed?null:{revision,rows:structuredClone(rows)};
    if(name==='workspace_followup_commit'){
      if(conflicts-->0){revision++;throw Object.assign(Error('Workspace changed'),{status:409});}
      assert.equal(params.expected,revision);
      return ++revision;
    }
    throw Error('unexpected '+name);
  };
  return {db,calls,commits:()=>calls.filter(([name])=>name==='workspace_followup_commit').map(([,,p])=>p.changes)};
}
const run=(rows,options={},fake=fakeDb(rows,options))=>{
  const delivered=[];
  return runFollowUp({db:fake.db,now:options.now,settle:options.settle,deliver:async(diff,ids)=>delivered.push({diff,ids})})
    .then(result=>({result,fake,delivered,changes:fake.commits().at(-1)??[]}));
};
const notices=changes=>changes.filter(([kind,,,value])=>kind==='notification'&&value).map(([,,,value])=>value);
const saved=changes=>Object.fromEntries(changes.filter(([kind])=>kind==='order').map(([,id,,value])=>[id,value]));

test('three reminders at 1 hour, 24 hours and 3 days, then the order closes a day after the final notice',()=>{
  const o=order();
  assert.equal(nextStep(o,at(0.5)),undefined);
  assert.deepEqual(nextStep(o,at(1)),{stage:1});
  o.followUp={reminders:1};
  assert.equal(nextStep(o,at(23)),undefined);
  assert.deepEqual(nextStep(o,at(24)),{stage:2});
  o.followUp={reminders:2};
  assert.deepEqual(nextStep(o,at(72)),{stage:3});
  o.followUp={reminders:3,final:new Date(at(72)).toISOString()};
  assert.equal(nextStep(o,at(95.9)),undefined);
  assert.deepEqual(nextStep(o,at(96)),{close:true});
  const late=order();
  assert.deepEqual(nextStep(late,at(240)),{stage:3},'an old order gets only the latest due reminder');
  late.followUp={reminders:3,final:new Date(at(240)).toISOString()};
  assert.equal(closesAt(late),at(264),'the final notice always promises a full day');
  assert.equal(nextStep(late,at(263)),undefined);
  for(const skip of [order({status:'paid'}),order({amount:0}),order({iotecAttempt:'waiting'})])
    assert.equal(nextStep(skip,at(100)),undefined);
});

test('a run sends the due reminder by in-app notice, then email and push, and flags larger orders for a call',async()=>{
  const small=order(),large=order({amount:30000,price:30000,email:'big@example.test'});
  const {result,changes,delivered,fake}=await run([row(small),row(large)],{now:at(25)});
  assert.deepEqual(result,{settled:0,reminded:2,closed:0,unreachable:0,notices:3});
  assert.equal(fake.calls[0][1],null,'the job runs without a member token');
  const sent=notices(changes);
  assert.deepEqual(sent.map(n=>[n.email,n.title,n.recordKind]).sort(),[
    ['','Call learner about unfinished payment','payment-call'],
    ['big@example.test','Your course order is still waiting','payment-reminder'],
    ['learner@example.test','Your course order is still waiting','payment-reminder']]);
  assert.ok(sent.every(n=>n.link.startsWith('/workspace/')&&n.actionable));
  assert.match(sent.find(n=>n.recordKind==='payment-call').detail,/big@example\.test/);
  assert.deepEqual(delivered[0].ids.sort(),changes.filter(([k])=>k==='notification').map(([,id])=>id).sort());
  const orders=saved(changes);
  assert.equal(orders[small.id].followUp.reminders,2);
  assert.ok(orders[large.id].followUp.call);
  assert.ok(needsCall(large,at(25))&&!needsCall(small,at(25)));
  const again=await run(Object.values(orders).map(row),{now:at(30)});
  assert.equal(again.changes.length,0,'nothing repeats before the next stage');
});

test('reminder emails go to the learner, name the failure reason and the closing time',async()=>{
  const o=order({lastFailure:{date:new Date(at(2)).toISOString(),reason:'Insufficient balance'}});
  const {changes}=await run([row(o)],{now:at(80)});
  const [notice]=notices(changes);
  assert.equal(notice.title,'Your course order closes tomorrow');
  const message=academyMessage(notice,changes);
  assert.equal(message.subject,'Your course order closes tomorrow');
  assert.match(message.text,/UGX 15,000 is reserved/);
  assert.match(message.text,/Insufficient balance/);
  assert.match(message.text,/closes on .* EAT/);
  assert.match(message.text,/vetelladata\.com\/academy\//,'the button opens the course checkout');
});

test('closing an order frees its points, referral and sponsorship, and tells the learner',async()=>{
  const sponsorship={id:'s1',email:'learner@example.test',course:'foundations',created:new Date(start-hour).toISOString(),
    expires:new Date(start+23*hour).toISOString(),amount:7500};
  const o=order({points:4,amount:11000,sponsorship:'s1',followUp:{reminders:3,final:new Date(at(72)).toISOString()}});
  const invite={id:'invite-1',course:'foundations',title:o.title,referrer:'friend@example.test',email:o.email,order:o.id,points:2};
  const reward={id:'invite-1',referrer:'friend@example.test',course:'foundations',title:o.title,points:2,status:'Awaiting payment',date:o.date};
  const {result,changes}=await run([row(o),['courseInvite',invite.id,invite.email,invite],['learningReward',reward.id,reward.referrer,reward]],{now:at(97)});
  assert.equal(result.closed,1);
  const closed=saved(changes)[o.id];
  assert.equal(closed.status,'expired');
  assert.deepEqual(changes.find(([kind])=>kind==='courseInvite'),['courseInvite','invite-1','learner@example.test',null]);
  assert.equal(changes.find(([kind])=>kind==='learningReward')[3].status,'Cancelled');
  assert.deepEqual(notices(changes).map(n=>n.title),['Course order closed']);
  assert.match(academyMessage(notices(changes)[0],changes).text,/no payment was received/);
  assert.equal(wallet(o.email,[],[closed]).reserved,0,'reserved points are released');
  assert.equal(sponsorshipState(sponsorship,{orders:[closed],now:at(97)}).status,'expired','the sponsored price is gone');
  assert.equal(followUpStage(closed),'Closed unpaid');
});

test('prompts are settled with ioTec first, and reminders wait while a prompt is unanswered',async()=>{
  const paid=order({iotecAttempt:'a1'}),failed=order({iotecAttempt:'a2'}),waiting=order({iotecAttempt:'a3'}),down=order({iotecAttempt:'a4'});
  const settle=async o=>{
    if(o.iotecAttempt==='a1'){o.status='paid';o.paymentReference='txn-1';return 'paid';}
    if(o.iotecAttempt==='a2'){delete o.iotecAttempt;o.lastFailure={reason:'Wrong PIN'};return 'failed';}
    if(o.iotecAttempt==='a4')throw Error('ioTec unreachable');
    return 'pending';
  };
  const {result,changes}=await run([paid,failed,waiting,down].map(row),{now:at(2),settle});
  assert.deepEqual({...result,notices:undefined},{settled:1,reminded:1,closed:0,unreachable:1,notices:undefined});
  const orders=saved(changes);
  assert.equal(orders[paid.id].status,'paid');
  assert.equal(orders[failed.id].followUp.reminders,1);
  assert.equal(orders[waiting.id],undefined);
  assert.equal(orders[down.id],undefined);
  const titles=notices(changes).map(n=>n.email+' '+n.title).sort();
  assert.deepEqual(titles,[' New course sale','learner@example.test Course access is ready',
    'learner@example.test Finish paying for your course','learner@example.test Mobile Money payment failed'].sort());
  assert.equal(followUpStage(waiting),'Prompt sent, no answer yet');
  assert.equal(followUpStage(orders[failed.id]),'Last attempt failed: Wrong PIN · 1 of 3 reminders sent');
});

test('runs are throttled, paused learners get nothing, and a conflicting save is retried from fresh data',async()=>{
  const throttled=await run([row(order())],{now:at(2),claimed:false});
  assert.deepEqual(throttled.result,{skipped:true});
  assert.equal(throttled.fake.commits().length,0);
  const pausedOrder=order({email:'paused@example.test'});
  const paused=await run([row(pausedOrder),['paused','paused@example.test','paused@example.test',true]],{now:at(30)});
  assert.equal(paused.changes.length,0);
  const retried=await run([row(order())],{now:at(2),conflicts:1});
  const loads=retried.fake.calls.filter(([name])=>name==='workspace_followup_load').map(([,,p])=>p.min_interval);
  assert.deepEqual(loads,[600,0],'the retry reloads without claiming another run');
  assert.equal(retried.fake.commits().length,2);
  assert.equal(retried.result.reminded,1);
});

test('server jobs call the Data API with a reused anonymous Neon Auth token',async t=>{
 const {database,forgetAnonymousToken}=await import('../server/workspace-db.mjs');
 forgetAnonymousToken();
 process.env.WORKSPACE_SERVICE_KEY='test';
 let issued=0,refuse=false;
 const calls=t.mock.method(globalThis,'fetch',async(url,options={})=>{
   if(String(url).endsWith('/auth/token/anonymous'))return Response.json({token:'anon-'+(++issued),expires_at:Math.floor(Date.now()/1000)+3600});
   if(refuse){refuse=false;return Response.json({code:'PGRST301',message:'expired'},{status:401});}
   return Response.json({ok:options.headers.Authorization});
 });
 assert.deepEqual(await database('workspace_followup_load',null,{min_interval:600}),{ok:'Bearer anon-1'});
 assert.deepEqual(await database('workspace_followup_push',null,{notice_ids:[]}),{ok:'Bearer anon-1'});
 assert.deepEqual(await database('workspace_load','Bearer member',{}),{ok:'Bearer member'});
 refuse=true;
 await assert.rejects(database('workspace_followup_load',null,{min_interval:600}));
 assert.deepEqual(await database('workspace_followup_load',null,{min_interval:600}),{ok:'Bearer anon-2'});
 assert.equal(calls.mock.calls.filter(c=>String(c.arguments[0]).endsWith('/token/anonymous')).length,2);
});
