import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/auth.mjs';
import {signedInSnapshot,dataApiToken} from '../public/assets/data-api-session.js';
import {finishGoogle} from '../public/assets/google-session.js';
import {startOneTap} from '../public/assets/google-one-tap.js';
const user={id:'a',email:'a@example.org',emailVerified:true};
const token='header.'+Buffer.from(JSON.stringify({sub:'a',exp:Date.now()/1000+600})).toString('base64url')+'.signature';
const session={data:{user,session:{id:'s',createdAt:new Date().toISOString(),token}}};

test('One Tap cannot launch another authorization redirect, while the manual button still can',async t=>{
 const url='https://accounts.google.com/example';
 const warnings=t.mock.method(console,'warn',()=>{});
 t.mock.method(globalThis,'fetch',async()=>Response.json({url,redirect:true}));
 async function send(body){
   const res={setHeader(){},end(data){this.data=JSON.parse(data);}};
   await handler({url:'/api/auth/sign-in/social',method:'POST',headers:{host:'vetelladata.com',
     'content-type':'application/json','x-vetella-auth':'1'},body},res);
   return res.data;
 }
 assert.deepEqual(await send({provider:'google',idToken:{token:'test'}}),{redirect:false,user:null});
 assert.deepEqual(await send({provider:'google',disableRedirect:true}),{redirect:true,url});
 assert.deepEqual(warnings.mock.calls.map(c=>c.arguments),[['auth.one_tap.redirect_suppressed']]);
});

test('the One Tap client requests direct verification and passes the confirmed identity to the page',async()=>{
 let callback,request,success;
 const id={initialize(o){callback=o.callback;},prompt(){}};
 globalThis.window={google:{accounts:{id}}};
 globalThis.document={createElement:()=>({}),head:{append:script=>script.onload()}};
 const auth={signIn:{social:async body=>{request=body;return {data:{user}};}}};
 startOneTap(auth,email=>email===user.email?'attempt':null,(url,id)=>{success=[url,id];},assert.fail);
 const credential='test.'+Buffer.from(JSON.stringify(user)).toString('base64url')+'.test';
 await callback({credential});
 assert.equal(request.disableRedirect,true);
 assert.equal(request.idToken.token,credential);
 assert.deepEqual(success,['attempt','a']);
 delete globalThis.window;
 delete globalThis.document;
});

test('One Tap waits for the cookie and refuses a different provider identity',async()=>{
 let n=0;
 globalThis.sessionStorage={setItem(){},removeItem(){}};
 const client={getSession:async()=>++n===1?{data:null}:session};
 const pending={email:user.email,started:Date.now()};
 assert.equal(await finishGoogle(client,pending,'a'),session);
 assert.equal(n,3);
 await assert.rejects(finishGoogle(client,pending,'b'),/confirm/);
});

test('two empty identity responses recover with a new token and the same user',async()=>{
 let reads=0,tokens=0;
 const client={getSession:async()=>session,token:async()=>{tokens++;return {data:{token}};}};
 const result=await signedInSnapshot(client,session,async current=>{
   assert.equal(await dataApiToken(client,current),token);
   return {user:++reads===3?user:null};
 });
 assert.equal(result.user,user);
 assert.equal(tokens,1);
 assert.equal(reads,3);
});

test('stop recovery on a changed email or denied access',async()=>{
 const client={getSession:async()=>({data:{user:{...user,email:'other@example.org'}}})};
 await assert.rejects(signedInSnapshot(client,session,async()=>({user:null})),/reconnect/);
 await assert.rejects(signedInSnapshot(client,session,async()=>{throw Object.assign(Error('Denied'),{status:403});}),/Denied/);
});
