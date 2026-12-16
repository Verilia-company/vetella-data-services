import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/workspace.mjs';

const response=()=>({setHeader(){},status(n){this.code=n;return this},json(body){this.body=body;return this}});
const post=(res,input)=>handler({method:'POST',headers:{authorization:'Bearer mocksession00000000'},body:{action:'delete-account',input}},res);

test('account deletion requires the email typed twice before calling the database',async t=>{
 process.env.WORKSPACE_SERVICE_KEY='test';
 const request=t.mock.method(globalThis,'fetch',async()=>Response.json({}));
 for(const input of [{},{email:'a@example.test'},{confirm:'a@example.test'},{email:' ',confirm:' '},{email:'a@example.test',confirm:'x'.repeat(255)}]){
   const res=response(); await post(res,input);
   assert.equal(res.code,400);
 }
 assert.equal(request.mock.calls.length,0);
});

test('account deletion sends the normalised emails and returns the summary',async t=>{
 process.env.WORKSPACE_SERVICE_KEY='test';
 const summary={signIn:true,removed:8,kept:3,scrubbed:5,messages:3};
 const request=t.mock.method(globalThis,'fetch',async()=>Response.json(summary));
 t.mock.method(console,'info',()=>{});
 const res=response(); await post(res,{email:' Member@Example.test ',confirm:'member@example.test'});
 assert.equal(res.code,200);
 assert.deepEqual(res.body,summary);
 assert.equal(request.mock.calls.length,1);
 assert.match(request.mock.calls[0].arguments[0],/workspace_delete_account$/);
 assert.deepEqual(JSON.parse(request.mock.calls[0].arguments[1].body),{target_email:'member@example.test',confirm_email:'member@example.test',service_key:'test'});
});

test('account deletion passes the database reason through',async t=>{
 process.env.WORKSPACE_SERVICE_KEY='test';
 const replies=[
   [{code:'P0001',message:'This person is an administrator. Remove their administrator access first.'},400],
   [{code:'42501',message:'Administrator access required'},403],
 ];
 for(const [body,status] of replies){
   t.mock.method(globalThis,'fetch',async()=>Response.json(body,{status:400}));
   const res=response(); await post(res,{email:'member@example.test',confirm:'member@example.test'});
   assert.equal(res.code,status);
   assert.equal(res.body.error,status===403?'Administrator access required.':body.message);
   globalThis.fetch.mock.restore();
 }
});
