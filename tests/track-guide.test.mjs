import test from 'node:test';
import assert from 'node:assert/strict';
import {respond} from '../server/track-guide.mjs';
const input={task:'@track:video',visibility:'shared',text:'@guide courses'};
test('reject invalid rooms, private posts, uploads and incidental mentions',async()=>{
 for(const patch of [{task:'@track:invalid'},{task:'task'},{visibility:'private'},{file:{}},{text:'hey @guide'}]){
   await respond({...input,...patch},'3',()=>assert.fail());
 }
});
test('local answers for all four tracks, respecting reservation',async()=>{
 for(const id of ['community','language','video','annotation','evaluation']){
   for(const topic of ['courses','equipment','sample']){
    const calls=[];
    await respond({...input,task:id==='community'?'@community':'@track:'+id,text:'@guide '+topic},'3',(_,r)=>calls.push(r.answer));
    assert.equal(calls.length,2);assert.equal(calls[0],null);assert.ok(calls[1].length>25 && calls[1].length<=2000);
   }
 }
 let count=0;await respond(input,'3',()=>{count++;return false});assert.equal(count,1);
});
test('external requests require opt-in and only include the question, with fallback',async()=>{
 process.env.TRACK_GROQ='enabled';process.env.GROQ_API_KEY='mock';
 let calls=0,answer,body;
 global.fetch=async(_,args)=>{assert.equal(_,'https://api.groq.com/openai/v1/chat/completions');calls++;body=JSON.parse(args.body);if(calls>1)throw Error();return {ok:true,json:async()=>({choices:[{finish_reason:'stop',message:{content:'Use daylight.'}}]})}};
 const ask=(text,shareWithGroq)=>respond({...input,text,shareWithGroq,parent:'42'},'3',(_,r)=>{answer=r.answer;return true});
 await ask('@groq lighting',false);await ask('@groq me@example.org',true);await ask('@guide courses',true);assert.equal(calls,0);
 await ask('@groq lighting',true);assert.deepEqual(body.messages.slice(1),[{role:'user',content:'lighting'}]);assert.equal(body.include_reasoning,false);assert.match(answer,/Groq AI/);
 await ask('@groq equipment',true);assert.match(answer,/Equipment checklist/);
});

import {workspaceRooms} from '../public/assets/chat-rooms.js';
test('separate rooms even under one project and no access after withdrawal',()=>{
 const me={email:'a@example.org',role:'contributor'};
 const task={id:'a',status:'published',projectId:'same'};
 const rooms=workspaceRooms(me,[task,{...task,id:'b'},{...task,id:'c'},{...task,id:'d',external:{withdrawn:true,ready:false}},{...task,id:'e',external:{ready:false}},{...task,id:'f',assignee:'someone'}],['a','b','d','e','f'],true);
 assert.deepEqual(rooms.map(r=>r.tasks.map(t=>t.id)),[['@community'],['a'],['b']]);
 assert.deepEqual(workspaceRooms({...me,paused:true},[task],['a'],true),[]);
});
test('questions get replies without a mention, private messages and small talk do not',async()=>{
 process.env.TRACK_GROQ='disabled';
 for(const task of ['true-face-2026','@track:language','@community','regular-task']){
   const replies=[];
   await respond({task,text:'How do I start',visibility:'shared'},'5',(_,r)=>replies.push(r.answer));
   assert.equal(replies.length,2);assert.ok(replies[1]);
 }
 const base={task:'true-face-2026',text:'Where is the vendor code?',visibility:'shared'};
 for(const patch of [{text:'Good morning'},{text:'Thanks for the help!'},{visibility:'private'},{file:{}}])
    await respond({...base,...patch},'6',()=>assert.fail());
 let reply;
 await respond(base,'7',(_,r)=>{reply=r.answer;return true});
 assert.match(reply,/Copy code/);
});
test('automatic AI sends predefined topics only, excluding free text',async()=>{
 process.env.TRACK_GROQ='enabled';process.env.GROQ_API_KEY='mock';
 let body,reply;
 global.fetch=async(_,args)=>{body=JSON.parse(args.body);return {ok:true,json:async()=>({choices:[{finish_reason:'stop',message:{content:'Open Resources.'}}]})}};
 await respond({task:'true-face-2026',text:'Hi, where can Miriam download the app?',visibility:'shared'},'8',(_,r)=>{reply=r.answer;return true});
 assert.ok(!JSON.stringify(body).includes('Miriam'));assert.match(reply,/Groq AI/);
});

test('verification and vendor questions receive distinct local answers',async()=>{
 const ask=async(task,text)=>{
   let answer;
   await respond({task,text,visibility:'shared'},'9',(_,r)=>{answer=r.answer;return true});
   return answer;
 };
 assert.match(await ask('@community','hello, the TrainPlex code is not coming'),/Google with the same email/);
 assert.match(await ask('true-face-2026','My verification code failed'),/Google/);
 assert.match(await ask('@community','Is my vendor code the referral field?'),/pause and ask/);
 assert.match(await ask('true-face-2026','I submitted without a code'),/Don’t submit again/);
 assert.match(await ask('true-face-2026','Why is my set in draft?'),/existing set/);
 assert.match(await ask('true-face-2026','It says Accepted. What next?'),/request review once/);
 assert.equal(await ask('@track:video','verification code failed'),undefined);
});

import {learnerReply} from '../server/learner-replies.mjs';
import {roomTrack} from '../public/assets/tracks.js';
const room='@track:evaluation';
const message=(id,text,props={})=>({id,text,author:'Vetella Guide · Automated',date:new Date(60000*Number(id)).toISOString(),...props});
const welcome=(id,name='Sam')=>message(id,name+' has joined the track. Welcome! What would you like to learn first?');
const learner=(id,text,props={})=>message(id,text,{mine:true,author:'Sam Doe',...props});
async function conversation(rows,task=room,reserve=true){
 const calls=[],last=rows.at(-1);
 await respond({task,visibility:'shared',text:last.text,parent:last.parent},last.id,(name,args)=>{
   assert.equal(name,'workspace_track_guide');
   assert.equal(args.source_id,last.id);
   calls.push(args.answer);
   return reserve;
 },rows);
 return calls;
}

test('a plain welcome answer starts a lesson and the next turn explains the choice locally',async()=>{
 let requests=0;
 global.fetch=async()=>{requests++;throw Error('no network')};
 const rows=[welcome('1','Other'),welcome('2'),learner('3','Learn first')];
 const [reserved,lesson]=await conversation(rows);
 assert.equal(reserved,null);
 assert.match(lesson,/Human Evaluation of AI Outputs/);
 assert.match(lesson,/Reply A or B/);
 rows.push(message('4',lesson,{parent:'3'}));
 const [,feedback]=await conversation([...rows,learner('5','B because I can verify it')]);
 assert.match(feedback,/right.*source.*crop rotation/);
 assert.match((await conversation([...rows,learner('5','A',{parent:'4'})]))[1],/check that choice/);
 assert.equal(requests,0);
 assert.deepEqual(await conversation([...rows,learner('5','B')],room,false),[null]);
 const quick=learner('5','B',{date:new Date(241000).toISOString()});
 assert.equal(learnerReply(roomTrack(room),[...rows,quick],'5').delay,14500);
});

test('recognises learner intent across tracks and keeps concurrent welcomes separate',async()=>{
 for(const track of ['language','evaluation','annotation','video']){
   const task='@track:'+track;
   const [,answer]=await conversation([welcome('1'),welcome('2','Other'),learner('3','I am a beginner')],task);
   assert.ok(answer.includes(roomTrack(task).courses[0][1]));
 }
 const challenge=message('1','What evidence would you ask for before giving it a high score?');
 const [,tip]=await conversation([challenge,learner('2','A reliable source')]);
 assert.match(tip,/source itself/);
 assert.match((await conversation([challenge,welcome('2','Other'),learner('3','A reference',{parent:'1'})]))[1],/source itself/);
 const [,help]=await conversation([welcome('1'),learner('2','How do I learn?')]);
 assert.match(help,/Academy/);
 assert.match((await conversation([welcome('1'),learner('2','How do I earn?')]))[1],/support/);
});

test('no auto coaching on unrelated, stale, private, forged, file or peer messages',async()=>{
 const start=learner('2','Learn first');
 for(const rows of [[start],[welcome('1','Other'),start],[welcome('1'),learner('45','Learn first')],
    [welcome('1'),learner('2','Thanks!')],[welcome('1'),learner('2','Good morning')],
    [welcome('1'),learner('2','Learn first @Jane')],[welcome('1'),learner('2','Learn first https://example.org')],
    [welcome('1'),learner('2','Learn first',{file:{}})],[welcome('1'),learner('2','Learn first',{private:true})],
    [welcome('1'),learner('2','Learn first',{admin:true})],[welcome('1'),learner('2','Learn first',{mine:false})],
    [welcome('1'),message('2','Ready?',{author:'Peer'}),learner('3','Learn first',{parent:'2'})],
    [welcome('1'),start,learner('3','Learn first')],
    [message('1','Which skill would you like to practise first?',{parent:'42'}),start]]){
   assert.deepEqual(await conversation(rows),[]);
 }
 await respond({task:room,visibility:'shared',text:start.text,messages:[welcome('1'),start]},'2',()=>assert.fail());
 assert.deepEqual(await conversation([welcome('1'),start],'true-face-2026'),[]);
});

test('shared challenges, learner choices and quick replies use the correct turn',async t=>{
 const rows=[welcome('1'),learner('2','Ranking answers')];
 const [,lesson]=await conversation(rows);
 assert.match(lesson,/Preference/);
 rows.push(message('3',lesson,{parent:'2'}));
 assert.match((await conversation([...rows,learner('4','B?')]))[1],/right/);
 assert.match((await conversation([...rows,learner('4','Check a reliable source')]))[1],/verify/);
 assert.deepEqual(await conversation([...rows,learner('4','A',{mine:false})]),[]);
 const fast=[...rows,learner('4','B',{date:new Date(181000).toISOString()})];
 t.mock.timers.enable({apis:['setTimeout']});
 const pending=conversation(fast);
 t.mock.timers.tick(15500);
 assert.match((await pending)[1],/right/);
});
test('respond to a track choice in community and exclude sensitive statements',async()=>{
 const prompt=message('1','What would you like to learn this week?');
 assert.match((await conversation([prompt,learner('2','Transcription')],'@community'))[1],/Language & Transcription/);
 for(const q of ['I want to learn about payments','I want to learn to earn','My OTP is not working']){
   assert.deepEqual(await conversation([welcome('1'),learner('2',q)]),[]);
 }
});
test('a learner can answer a group challenge with a sentence starting with When',async()=>{
 const prompt=message('1','When could a shorter AI answer be more useful than a detailed one?');
 const [,feedback]=await conversation([prompt,learner('2','When time is limited')]);
 assert.match(feedback,/one-sentence direction/);
});
