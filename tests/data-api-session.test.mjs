import test from 'node:test';
import assert from 'node:assert/strict';
import {dataApiToken,signedInSnapshot} from '../public/assets/data-api-session.js';

const user={id:'google-user',emailVerified:true};
const jwt=(sub,exp=Date.now()/1000+60)=>'header.'+Buffer.from(JSON.stringify({sub,exp})).toString('base64url')+'.signature';
const session=(token,identity=user)=>({data:{user:identity,session:{token}}});

test('uses a current JWT for the signed-in user and requests a fresh JWT when necessary',async ()=>{
  const good=jwt(user.id);
  let calls=0;
  const client={token:async ({fetchOptions})=>{
    calls++;
    assert.equal(fetchOptions.headers['X-Force-Fetch'],'true');
    return {data:{token:good}};
  }};
  assert.equal(await dataApiToken(client,session(good)),good);
  assert.equal(calls,0);
  for(const stale of [jwt('anonymous-user'),jwt(user.id,0),'opaque-session','not.a.jwt']){
    assert.equal(await dataApiToken(client,session(stale)),good);
  }
  assert.equal(calls,4);
  await assert.rejects(dataApiToken({token:async()=>({data:{token:jwt('another-user')}})},session('opaque')),error=>error.status===401);
});

test('recovers a verified Google session when the first workspace snapshot has no identity',async ()=>{
  const initial=session(jwt(user.id));
  const fresh=session(jwt(user.id,Date.now()/1000+120));
  let attempt=0;
  const result=await signedInSnapshot({getSession:async ({fetchOptions})=>{
    assert.equal(fetchOptions.cache,'no-store');
    return fresh;
  }},initial,async current=>{
    assert.equal(current,attempt===0?initial:fresh);
    return {user:attempt++===0?null:{role:'new'}};
  });
  assert.equal(result.user.role,'new');
});

test('keeps real email verification and reports a verified session failure separately',async ()=>{
  const client={getSession:async()=>session(jwt(user.id))};
  const empty=async()=>({user:null});
  assert.deepEqual(await signedInSnapshot({},session('',{...user,emailVerified:false}),empty),{user:null});
  await assert.rejects(signedInSnapshot(client,session(jwt(user.id)),empty),/couldn’t open your workspace/);
  await assert.rejects(signedInSnapshot({getSession:async()=>session(jwt('different'),{id:'different'})},session(jwt(user.id)),empty),/reconnect/);
});
