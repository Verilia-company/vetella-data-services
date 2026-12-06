import test from 'node:test';
import assert from 'node:assert/strict';
import {sendCommittedNotificationEmails} from '../server/notification-email.mjs';

const notice={email:'contributor@example.test',title:'Task assigned',detail:'Voice collection',link:'/workspace/tasks?item=voice'};
const row=(id,body=notice)=>['notification',id,body.email,body];
test('email delivery selects transactional notices and retries with the same idempotency key',async()=>{
  const requests=[];
  const send=async (url,config)=>{
    requests.push({url,config});
    return requests.length===1?Response.json({name:'internal_error'},{status:503}):Response.json({id:'email-1'});
  };
  const scoped=[row('assignment'),row('inbox-only',{...notice,title:'Task deadline changed'}),row('no-recipient',{...notice,email:''}),
    row('wrong-origin',{...notice,link:'https://example.test/tasks'})];
  const result=await sendCommittedNotificationEmails(scoped,{apiKey:'fixture',send});
  assert.deepEqual(result,[{id:'assignment',emailId:'email-1'},{id:'wrong-origin',error:'invalid_notification_link'}]);
  assert.equal(requests.length,2);
  assert.equal(requests[0].config.headers['Idempotency-Key'],'vetella-notice/assignment');
  assert.deepEqual(requests[0].config.headers,requests[1].config.headers);
  assert.deepEqual(JSON.parse(requests[1].config.body).to,[notice.email]);
  assert.match(JSON.parse(requests[1].config.body).text,/https:\/\/vetelladata\.com\/workspace\/tasks\?item=voice/);
});
