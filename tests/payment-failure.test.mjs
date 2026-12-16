import test from 'node:test';
import assert from 'node:assert/strict';
import {failureKind,failureAdvice,failureSummary} from '../public/assets/payment-failure.js';
import {recordAttempt} from '../server/iotec.mjs';

test('provider failure messages fall into plain groups',()=>{
  for(const [reason,kind] of [
    ['Insufficient funds','balance'],['Payer has insufficient balance','balance'],
    ['Transaction timed out','timeout'],['Request expired','timeout'],
    ['Invalid PIN entered','pin'],['Transaction cancelled by user','declined'],['Rejected','declined'],
    ['Daily limit exceeded','limit'],['Subscriber not registered for mobile money','number'],
    ['Failed','other'],['','other']
  ])assert.equal(failureKind(reason),kind,reason);
  assert.match(failureAdvice('balance',5000),/too low for UGX 5,000/);
  assert.match(failureAdvice('other',5000,'Network error'),/\(Network error\)/);
});

test('each prompt outcome is kept, ten at most, with the latest failure on the order',()=>{
  const row={id:'o1',amount:5000};
  for(let i=0;i<11;i++)recordAttempt(row,'failed','Insufficient funds');
  assert.equal(row.paymentAttempts.length,10);
  assert.deepEqual({...row.paymentAttempts.at(-1),at:undefined},{at:undefined,result:'failed',reason:'Insufficient funds',kind:'balance'});
  assert.equal(row.lastFailure.reason,'Insufficient funds');
  recordAttempt(row,'rejected','Mobile Money request was not accepted');
  assert.equal(row.paymentAttempts.at(-1).kind,'rejected');
  recordAttempt(row,'paid');
  assert.deepEqual(Object.keys(row.paymentAttempts.at(-1)).sort(),['at','result']);
});

test('the admin summary counts failures from the last 30 days, using older orders’ last failure',()=>{
  const now=Date.parse('2026-12-16T12:00:00Z');
  const orders=[
    {id:'a',paymentAttempts:[{at:'2026-12-16T01:00:00Z',result:'failed',kind:'balance'},{at:'2026-12-16T01:01:00Z',result:'failed',kind:'balance'},{at:'2026-12-16T01:02:00Z',result:'paid'}]},
    {id:'b',lastFailure:{date:'2026-12-15T10:00:00Z',reason:'Transaction timed out'}},
    {id:'c',lastFailure:{date:'2026-10-01T10:00:00Z',reason:'Insufficient funds'}}
  ];
  assert.deepEqual(failureSummary(orders,30,now),[
    {kind:'balance',label:'Low balance',count:2},{kind:'timeout',label:'Prompt not approved in time',count:1}
  ]);
});
