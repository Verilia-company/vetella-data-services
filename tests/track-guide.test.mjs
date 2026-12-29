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
