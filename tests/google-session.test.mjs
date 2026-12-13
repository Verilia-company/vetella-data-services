import test from "node:test";
import assert from "node:assert/strict";
import {checkGoogle,finishGoogle,beginGoogle,googleAttempt,workspaceSession} from "../public/assets/google-session.js";
import {signedInSnapshot} from "../public/assets/data-api-session.js";
const now=Date.now();
const session=(id,createdAt=now)=>({data:{user:{id,email:id+'@example.org'},session:{id:'s-'+id,createdAt:new Date(createdAt).toISOString()}}});
const attempt={started:now,email:"admin@example.org"};
const store=new Map();
globalThis.sessionStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
globalThis.location={origin:"https://vetelladata.com"};
test("reject stale OAuth sessions and One Tap email mismatches",()=>{
  assert.throws(()=>checkGoogle(session("old",now-3600000),{started:now}));
  assert.throws(()=>checkGoogle(session("other"),attempt));
  assert.throws(()=>checkGoogle({data:null},attempt));
  assert.equal(checkGoogle(session("admin"),attempt),"admin");
});
test("only consume the current Google attempt and check the following workspace navigation",async()=>{
  const start=()=>new URL(beginGoogle("/workspace/tasks?item=x")).searchParams;
  const old=start(),next=start();
  assert.throws(()=>googleAttempt(old));
  const pending=googleAttempt(next);
  let n=0;
  const client={getSession:async options=>{
    assert.equal(options.query.disableCookieCache,true);
    assert.equal(options.fetchOptions.cache,"no-store");
    return session(n++?"other":"admin");
  }};
  await assert.rejects(finishGoogle(client,pending));
  await finishGoogle({getSession:async()=>session("admin")},pending);
  assert.throws(()=>googleAttempt(next));
  await assert.rejects(workspaceSession(client));
  assert.equal((await workspaceSession({getSession:async()=>session("admin")})).data.user.id,"admin");
});
test("never accept another email from workspace identity lookup",async()=>{
  await assert.rejects(signedInSnapshot({},session("admin"),async()=>({user:{email:"old@example.org"}})),/account changed/);
});
