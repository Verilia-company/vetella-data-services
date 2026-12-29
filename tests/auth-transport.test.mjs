import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/auth.mjs';
import {finishGoogle} from '../public/assets/google-session.js';

const host='vetelladata.com';
const origin='https://'+host;
async function run(url,headers={},method='GET',body){
 const result={headers:{},setHeader(k,v){this.headers[k]=v;},end(value){this.body=value;}};
 await handler({url,headers:{host,'x-vetella-auth':'1',...headers},method,body},result);
 return result;
}
test('only first-party requests reach fixed Neon endpoints',async t=>{
 t.mock.method(globalThis,'fetch',async()=>{throw Error('unexpected fetch');});
 assert.equal((await run('/api/auth/get-session',{origin:'https://other.example'})).statusCode,403);
 assert.equal((await run('/api/auth/token',{'x-vetella-auth':undefined})).statusCode,403);
 assert.equal((await run('/api/auth/admin/list-users')).statusCode,404);
 assert.equal((await run('/api/auth/sign-in/email')).statusCode,404);
 assert.equal(globalThis.fetch.mock.callCount(),0);
});
test('preserve verifier and JWT, scope session cookies and discard unrelated cookies',async t=>{
 const mock=t.mock.method(globalThis,'fetch',async()=>Response.json({ok:true},{headers:[
  ['Set-Cookie','__Secure-neon-auth.session_token=test; Domain=example.org; SameSite=None; Secure; Partitioned; Max-Age=600'],
  ['Set-Cookie','unrelated=bad'],['Set-Auth-Jwt','jwt']
 ]}));
 const response=await run('/api/auth/get-session?neon_auth_session_verifier=test&extra=private',{cookie:'other=secret; __Secure-neon-auth.session_challenge=x'});
 const [url,options]=mock.mock.calls[0].arguments;
 assert.equal(url.search,'?neon_auth_session_verifier=test');
 assert.equal(url.pathname,'/neondb/auth/get-session');
 assert.equal(options.headers.cookie,'__Secure-neon-auth.session_challenge=x');
 assert.equal(response.headers['set-auth-jwt'],'jwt');
 assert.deepEqual(response.headers['Set-Cookie'],['__Secure-neon-auth.session_token=test; Max-Age=600; Path=/; HttpOnly; Secure; SameSite=Lax']);
 assert.match(response.headers['Cache-Control'],/no-store/);
});
test('OTP throttling passes through without retrying a send',async t=>{
 const mock=t.mock.method(globalThis,'fetch',async()=>Response.json({message:'wait'},{status:429,headers:{'retry-after':'60'}}));
 const r=await run('/api/auth/email-otp/send-verification-otp',{origin,'content-type':'application/json'},'POST',{email:'a@example.org',type:'email-verification'});
 assert.equal(r.statusCode,429);
 assert.equal(r.headers['retry-after'],'60');
 assert.equal(mock.mock.callCount(),1);
});
test('retry a missing confirmation once without changing identity',async()=>{
 globalThis.sessionStorage={setItem(){},removeItem(){}};
 const now=Date.now();
 const data={user:{id:'a',email:'a@example.org'},session:{id:'s',createdAt:new Date(now).toISOString()}};
 let count=0;
 const client={getSession:async()=>({data:++count===2?null:data})};
 assert.equal((await finishGoogle(client,{started:now})).data,data);
 assert.equal(count,3);
});
