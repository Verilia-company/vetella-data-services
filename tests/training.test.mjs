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
