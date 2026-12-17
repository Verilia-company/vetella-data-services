import test from 'node:test';
import assert from 'node:assert/strict';
import {digest,exchange,invoke,manage,prepare,registration,resource} from '../server/agent.mjs';
import handler from '../api/mcp.mjs';
process.env.WORKSPACE_SERVICE_KEY='unit-test';
const brief={title:'Speech',description:'Record sentences.',instructions:'Record at home.',currency:'USD',reward:4,skill:'Speech',peopleCap:5,submissionLimit:2,mode:'upcoming',questions:['Which language?']};
test('assistant tasks respect existing task and bonus rules and ignore no unexpected fields',()=>{
 const {task,hash}=prepare(brief);
 assert.equal(task.stage,'Upcoming');
 assert.equal(task.requiresApproval,true);
 assert.equal(task.status,'published');
 assert.equal(prepare({...brief,mode:'live'}).task.stage,undefined);
 assert.equal(prepare({...brief,mode:'draft'}).task.status,'draft');
 assert.equal(prepare({...brief}).hash,hash);
 for(const patch of [{mode:'publish'},{reward:0},{currency:'UGX',reward:2.5},{assignee:'someone'},{publish:true},{id:'existing'},{requiresApproval:'no'},{billingRate:100},{peopleCap:0},{submissionLimit:101},{questions:[{}]},{submissionsClose:'2030-02-30'}])assert.throws(()=>prepare({...brief,...patch}));
});
test('preview is bound to terms and session and cannot call arbitrary admin operations',async()=>{
 const writes=[];
 const db=async(op,args)=>{writes.push(op);return args};
 const {approval}=await invoke('preview_task',brief,'admin',db);
 await assert.rejects(invoke('post_task',{brief:{...brief,reward:10},approval},'admin',db));
 await assert.rejects(invoke('post_task',{brief,approval},'other',db));
 await assert.rejects(invoke('payout',{brief,approval},'admin',db));
 const res=await invoke('post_task',{brief,approval},'admin',db);
 assert.equal(res.task.reward,4);
 assert.deepEqual(writes,['verify','post']);
 assert.equal((await manage({op:'manual',brief},db)).hash,res.hash);
});
test('ChatGPT callback binding and PKCE, no raw tokens passed to storage',async()=>{
 const redirect_uri='https://chatgpt.com/connector_platform_oauth_redirect';
 const {client_id}=registration({redirect_uris:[redirect_uri]});
 const verifier='a'.repeat(48);
 const params={redirect_uri,client_id,response_type:'code',resource,state:'abc',code_challenge_method:'S256',code_challenge:digest(verifier)};
 let stored;
 const db=async(op,args)=>{
   if(op==='connect')stored=args;
   else if(op==='exchange'){assert.equal(args.code,stored.code);assert.equal(args.challenge,stored.challenge);stored=args}
 };
 for(const patch of [{redirect_uri:'https://invalid.example.com/'},{resource:'https://invalid.example.com/'},{code_challenge_method:'plain'},{client_id:'wrong'}])
   await assert.rejects(manage({op:'connect',params:{...params,...patch}},db));
 const callback=new URL((await manage({op:'connect',params},db)).url);
 assert.equal(callback.searchParams.get('state'),'abc');
 const code=callback.searchParams.get('code');
 assert.notEqual(stored.code,code);
 const tokens=await exchange({grant_type:'authorization_code',client_id,code,redirect_uri,code_verifier:verifier},db);
 assert.equal(stored.newAccess,digest(tokens.access_token));
 assert.equal(stored.newRefresh,digest(tokens.refresh_token));
});
test('MCP discovery is public and calls require authorization',async()=>{
 function request(method,params={}){
  return handler({method:'POST',body:{id:1,jsonrpc:'2.0',method,params},headers:{}},
  {setHeader(){},status(code){this.code=code;return this},json(body){return {code:this.code,body}}});
 }
 const list=await request('tools/list');
 assert.deepEqual(list.body.result.tools.map(t=>t.name),['preview_task','post_task','get_task_status']);
 assert.equal((await request('tools/call',{name:'post_task'})).code,401);
 assert.equal((await request('initialize')).body.result.serverInfo.name,'vetella-task-admin');
});
test('assistant can open reservations without confirmed pay or without the bonus',()=>{
 const pending=prepare({...brief,reward:0,payPending:true}).task;
 assert.equal(pending.stage,'Upcoming');assert.equal(pending.payPending,true);
 assert.equal(prepare({...brief,earlyBonus:false}).task.earlyBonus,false);
 assert.equal(prepare({...brief}).task.earlyBonus,undefined);
 assert.throws(()=>prepare({...brief,mode:'live',reward:0,payPending:true}));
 assert.throws(()=>prepare({...brief,payPending:'yes'}));
 assert.throws(()=>prepare({...brief,reward:0,payPending:false}));
});
