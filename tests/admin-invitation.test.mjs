import test from 'node:test';
import assert from 'node:assert/strict';

const previous={
  workspaceEnv:process.env.WORKSPACE_ENV,
  serviceKey:process.env.WORKSPACE_SERVICE_KEY,
  resendKey:process.env.RESEND_API_KEY,
  fetch:globalThis.fetch
};
process.env.WORKSPACE_ENV='development';
process.env.WORKSPACE_SERVICE_KEY='fixture-service-key';
process.env.RESEND_API_KEY='fixture-resend-key';
const {default:handler}=await import('../api/workspace.mjs?admin-invitation-test');
test.after(()=>{
  for(const [key,value] of [['WORKSPACE_ENV',previous.workspaceEnv],['WORKSPACE_SERVICE_KEY',previous.serviceKey],['RESEND_API_KEY',previous.resendKey]]){
    if(value===undefined)delete process.env[key];else process.env[key]=value;
  }
  globalThis.fetch=previous.fetch;
});

function invoke(address){
  const result={};
  const response={
    setHeader() {},
    status(code){result.status=code;return this;},
    json(body){result.body=body;return body;}
  };
  return handler({method:'POST',headers:{authorization:'Bearer abcdefghijklmnop'},body:{action:'admin-invite',input:{address}}},response)
    .then(()=>result);
}

test('admin invitation API creates the protected invite before emailing and rejects non-admins',async()=>{
  const requests=[];
  let deny=false;
  globalThis.fetch=async(url,options)=>{
    requests.push({url,options});
    if(url.endsWith('/studio_invite'))return deny?Response.json({code:'42501'},{status:403}):Response.json('invited');
    if(url==='https://api.resend.com/emails')return Response.json({id:'invite-email-1'});
    throw Error('Unexpected request: '+url);
  };

  const sent=await invoke(' Invitee@Example.test ');
  assert.deepEqual(sent,{status:200,body:{status:'sent'}});
  assert.ok(requests[0].url.endsWith('/studio_invite'));
  assert.equal(requests[0].options.headers.Authorization,'Bearer abcdefghijklmnop');
  assert.deepEqual(JSON.parse(requests[0].options.body),{address:'invitee@example.test'});
  assert.equal(JSON.parse(requests[1].options.body).to[0],'invitee@example.test');

  requests.length=0;
  deny=true;
  const rejected=await invoke('other@example.test');
  assert.equal(rejected.status,403);
  assert.equal(requests.length,1);
});
