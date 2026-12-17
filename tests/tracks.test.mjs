import {complete} from './profile-fixture.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {stateFor,withState,changes,flatten,snapshot} from '../server/state.mjs';
import {recordNotifications,notificationInbox} from '../server/notifications.mjs';
import {perform} from '../server/actions.mjs';
import {trackMatch,taskTrack,pinnedTasks,checkSample,trackStatus,tracks} from '../public/assets/tracks.js';

const admin='manager',other='reviewer',a='speaker',b='filmer';
function setup(){
 const db=new Map();
 for(const email of [a,b])db.set('profile\n'+email,['profile',email,email,{email,...complete,name:'Name '+email,role:'contributor',skill:email===a?'Translation':'Video collection',skillRows:[{name:email===a?'Translation':'Video collection',level:'Intermediate',paid:'Yes'}]}]);
 function call(email,action,input={}){
  const rows=[...db.values()].filter(([kind,,owner,t])=>[admin,other].includes(email)||owner===email||kind==='task'&&t.status==='published'&&(!t.assignee||t.assignee===email));
  const s=stateFor({identity:{email,admin:[admin,other].includes(email)},rows:structuredClone(rows),editions:{}});
  return withState(s,()=>{
   if(action==='inbox')return notificationInbox(s).items;
   if(action==='snapshot')return snapshot(s).data;
   if(action==='status')return trackStatus(input.email,input.track);
   const before=flatten(structuredClone(s.data));
   const result=perform(s,action,input);
   recordNotifications(s,changes(before,flatten(s.data)),before,action);
   for(const row of changes(before,flatten(s.data))){
    const key=row[0]+'\n'+row[1];
    if(row[3]===null)db.delete(key);else db.set(key,row);
   }
   return result;
  });
 }
 return {call,db};
}
const languageSample={language:'Luganda',recording:'https://drive.google.com/file/d/abc/view',translation:'Wasuze otya nno. Leero nja kunnyonnyola olugendo lwange okugenda mu katale. Nzuukuka mangu, ne nkwata boda boda.'};

test('profiles suggest tracks but anyone can join any track',()=>{
 const {call}=setup();
 assert.equal(trackMatch({skill:'Translation'},'language'),true);
 assert.equal(trackMatch({skill:'Translation'},'video'),false);
 call(a,'track-join',{track:'video'});
 call(a,'track-join',{track:'video'});
 assert.equal(call(a,'snapshot').trackMembers.length,1);
 assert.equal(call(b,'snapshot').trackMembers.length,0);
 assert.throws(()=>call(a,'track-join',{track:'cooking'}),/Choose a track/);
 call(a,'track-equipment',{track:'video',items:['camera','storage','nope'].slice(0,2)});
 assert.deepEqual(call(a,'snapshot').trackMembers[0].equipment,['camera','storage']);
 assert.throws(()=>call(a,'track-equipment',{track:'video',items:['spaceship']}));
 call(a,'track-leave',{track:'video'});
 assert.equal(call(a,'snapshot').trackMembers.length,0);
});
test('samples need links anyone can open, reach admins, and follow review decisions',()=>{
 const {call}=setup();
 assert.throws(()=>call(a,'track-sample',{track:'language',answers:languageSample}),/Join this track/);
 call(a,'track-join',{track:'language'});
 assert.throws(()=>call(a,'track-sample',{track:'language',answers:{...languageSample,recording:'not a link'}}),/share link/);
 assert.throws(()=>call(a,'track-sample',{track:'language',answers:{...languageSample,recording:'http://drive.google.com/x'}}),/share link/);
 call(a,'track-sample',{track:'language',answers:languageSample});
 assert.throws(()=>call(a,'track-sample',{track:'language',answers:languageSample}),/waiting for review/);
 assert.equal(call(a,'status',{email:a,track:'language'}),'Sample submitted');
 const notice=call(admin,'inbox').find(n=>n.title==='Track sample to review');
 assert.ok(notice&&notice.actionable&&/Language & Transcription/.test(notice.detail));
 const id=call(admin,'snapshot').trackSamples[0].id;
 assert.throws(()=>call(a,'track-review',{id,decision:'Qualified'}));
 assert.throws(()=>call(admin,'track-review',{id,decision:'Try again'}),/required/);
 call(admin,'track-review',{id,decision:'Try again',feedback:'Your link is private. Share it with anyone who has the link.'});
 assert.ok(call(a,'inbox').some(n=>n.title==='Sample needs another try · Language & Transcription'&&/private/.test(n.detail)));
 assert.equal(call(admin,'inbox').find(n=>n.title==='Track sample to review').actionable,false);
 call(a,'track-sample',{track:'language',answers:languageSample});
 const second=call(admin,'snapshot').trackSamples.find(s=>s.status==='Submitted').id;
 call(other,'track-review',{id:second,decision:'Qualified'});
 assert.equal(call(a,'status',{email:a,track:'language'}),'Qualified');
 assert.ok(call(a,'inbox').some(n=>n.title==='You’re qualified · Language & Transcription'));
 assert.throws(()=>call(a,'track-sample',{track:'language',answers:languageSample}),/already qualified/);
});
test('each track validates its own sample, including the quiz score and word counts',()=>{
 assert.throws(()=>checkSample('annotation',{quiz:['Positive'],screenshot:'https://x.com/a'}),/Answer every/);
 const quiz=checkSample('annotation',{quiz:['Negative','Positive','Neutral','Positive','Positive'],screenshot:'https://dropbox.com/s/a'});
 assert.equal(quiz.score,4);assert.equal(quiz.outOf,5);
 const reason=Array(160).fill('clear').join(' ');
 const ok={choice:'A',reason,prompt:'What is the dosage of paracetamol for a child of 12 kg?',answer:'About 10 to 15 mg per kg every six hours, so 120 to 180 mg, no more than four doses in 24 hours.'};
 assert.equal(checkSample('evaluation',ok).answers.choice,'A');
 assert.throws(()=>checkSample('evaluation',{...ok,reason:'Too short but long enough in characters '.repeat(12)}),/150–300 words/);
 assert.equal(checkSample('video',{clip:'https://drive.google.com/a',device:'Tecno Spark 10',activity:'Making tea'}).answers.setup,undefined);
 for(const t of tracks)assert.ok(t.equipment.length&&t.sample.fields.length&&t.courses.length);
});
test('tasks get a track automatically and are pinned to that forum; members hear about new work',()=>{
 const {call}=setup();
 assert.equal(taskTrack({template:'Audio transcription'}),'language');
 assert.equal(taskTrack({template:'Custom',skill:'Bounding boxes'}),'annotation');
 assert.equal(taskTrack({template:'Video collection',track:'evaluation'}),'evaluation');
 assert.equal(taskTrack({template:'Video collection',track:'none'}),null);
 call(b,'track-join',{track:'video'});
 const form={title:'Kitchen clips',description:'Film cooking at home',instructions:'Private',skill:'Video collection',template:'Video collection',currency:'USD',reward:'3',publish:true};
 const id=call(admin,'task',form);
 assert.ok(call(b,'inbox').some(n=>n.title==='New in Egocentric & Video Collection'&&n.detail==='Kitchen clips'));
 assert.ok(!call(a,'inbox').some(n=>n.title.startsWith('New in')));
 const tasksNow=call(admin,'snapshot')['vetella-test-tasks'];
 assert.deepEqual(pinnedTasks(tasksNow,'video').map(t=>t.id),[id]);
 assert.equal(pinnedTasks(tasksNow,'video')[0].href,'/workspace/tasks?item='+id);
 assert.deepEqual(pinnedTasks([{...tasksNow[0],submissionsClose:'2020-01-01'}],'video'),[]);
 assert.throws(()=>call(admin,'task',{...form,track:'cooking'}),/Choose a track/);
});
