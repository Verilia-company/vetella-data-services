import test from 'node:test';
import assert from 'node:assert/strict';
import {respond} from '../server/track-guide.mjs';
const input={task:'@track:video',visibility:'shared',text:'@guide courses'};
test('only public explicit track mentions without uploads',async()=>{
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
