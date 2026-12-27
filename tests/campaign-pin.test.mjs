import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chatPins} from '../public/assets/tracks.js';
const today='2026-12-27';
const task={id:'true-face-2026',track:'none',title:'True Face',status:'published',external:{code:'private'},submissionsClose:'2027-02-28'};
test('one public True Face pin in community and all tracks, no member-only content',()=>{
 const pins=chatPins([task,{id:'video-test',title:'Video',track:'video',status:'published'}],today);
 for(const key of ['@community','@track:video','@track:language','@track:evaluation','@track:annotation']){
   assert.equal(pins[key].filter(p=>p.featured).length,1);
   assert.equal(pins[key][0].href,'/workspace/tasks?item=true-face-2026');
 }
 assert.equal(pins['@track:video'][1].id,'video-test');
 assert.ok(!JSON.stringify(pins).includes('private'));
 assert.equal(chatPins([{...task,track:'video'}],today)['@track:video'].length,1);
});
test('never feature private, full or unavailable work',()=>{
 for(const change of [{status:'draft'},{assignee:'test'},{peopleCap:2,joined:2},{deliveryCap:1,received:1},{submissionsClose:'2026-12-25'},{submissionsOpen:'2027-01-02'},{stage:'Closed'}]){
   assert.ok(Object.values(chatPins([{...task,...change}],today)).every(list=>!list.length));
 }
});
