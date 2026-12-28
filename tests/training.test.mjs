import test from 'node:test';
import assert from 'node:assert/strict';
import {checkpoint,trainingView,validTicket,source} from '../server/training.mjs';
import {journey} from '../public/assets/project-journey.js';
import handler from '../api/project-video.mjs';
test('the old video checkbox cannot expose the code, store links or quiz completion',()=>{
 const r={signatures:[{},{}],status:'App installed',videoConfirmedAt:'old'};
 const kit={video:source,code:'TEST123',guidelines:['Use TEST123 at https://example.org/private'],ios:'hidden',steps:['secret']};
 assert.doesNotMatch(JSON.stringify(trainingView(r,kit)),/TEST123|example.org|hidden|secret/);
 assert.equal(journey({},r).steps.filter(s=>s.done).length,2);
 assert.throws(()=>checkpoint(r,{operation:'video-confirmed'},new Date().toISOString()));
});
test('video links require a valid unexpired ticket and range checking',async()=>{
 process.env.WORKSPACE_SERVICE_KEY='test-only';
 const row={guidelinesAt:'ok'},view=trainingView(row,{video:source});
 const {exp,mac}=Object.fromEntries(new URL(view.player,'https://example.org').searchParams);
 assert.ok(validTicket(exp,mac));
 assert.ok(!validTicket('1000000000000',mac));
 const res={setHeader(){},status(n){this.code=n;return this},end(){}};
 await handler({query:{},method:'GET'},res);
 assert.equal(res.code,403);
 await handler({query:{exp,mac},method:'GET',headers:{range:'bytes=9999999999-'}},res);
 assert.equal(res.code,416);
});
test('seeking ahead, changed clock and arbitrary progress cannot unlock review',()=>{
 const now=new Date().toISOString(),r={guidelinesAt:now};
 checkpoint(r,{operation:'playback',seconds:0},now);
 assert.throws(()=>checkpoint(r,{operation:'playback',seconds:398},now));
 assert.throws(()=>checkpoint(r,{operation:'playback',seconds:100},new Date(Date.now()+3600000).toISOString()));
 assert.throws(()=>checkpoint(r,{operation:'progress',status:'Ready to submit'},now));
 assert.throws(()=>checkpoint(r,{operation:'submit'},now));
});
test('missing video never blocks the partner handoff or review and never earns video credit',()=>{
 const now=new Date().toISOString(),r={signatures:[{},{}]},kit={code:'test-code',android:'store',guidelines:[]};
 const act=(operation,fields={})=>checkpoint(r,{operation,...fields},now);
 assert.throws(()=>act('code-access',{method:'copy'}));
 act('guidelines',{agreed:true});
 const view=trainingView(r,kit);
 assert.equal(view.player,undefined);
 assert.equal(view.code,'test-code');
 assert.equal(view.android,'store');
 assert.equal(journey({},r).next,'Get Train Plex or use your installed app');
 act('code-access',{method:'reveal'});
 assert.throws(()=>act('submit'));
 act('app-access',{store:'existing'});
 act('submit');
 assert.equal(r.trainingPassedAt,undefined);
 assert.equal(r.videoConfirmedAt,undefined);
 assert.equal(journey({},r).next,'Request review');
 assert.ok(journey({},r,{status:'Approved',paidAt:now}).steps.every(s=>s.done));
});

test('server-only video replacement uses its own duration, size and gated source',async()=>{
 const previous=process.env.TRUE_FACE_VIDEO_CONFIG;
 try{
  process.env.TRUE_FACE_VIDEO_CONFIG=JSON.stringify({source:'replacement-test-id',duration:294.605,size:9689319});
  process.env.WORKSPACE_SERVICE_KEY='test-only';
  const configured=await import('../server/training.mjs?replacement');
  assert.equal(configured.source,'replacement-test-id');
  assert.equal(configured.size,9689319);
  assert.equal(configured.minimum,280);
  const kit={video:configured.source,code:'private-test-code'};
  assert.equal(configured.trainingView({},kit).player,undefined);
  assert.equal(configured.trainingView({},kit).alternate,undefined);
  assert.equal(configured.trainingView({},kit).code,undefined);
  const ready=configured.trainingView({guidelinesAt:'ok',watchedSeconds:395},kit);
  assert.equal(ready.seconds,294.605);
  assert.ok(ready.player.startsWith('/api/project-video?'));
  assert.match(ready.alternate,/replacement-test-id/);
 }finally{if(previous===undefined)delete process.env.TRUE_FACE_VIDEO_CONFIG;else process.env.TRUE_FACE_VIDEO_CONFIG=previous;}
});
