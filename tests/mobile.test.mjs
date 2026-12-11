import test from 'node:test';
import assert from 'node:assert/strict';
import {hydrate} from '../public/assets/contributor-state.js';
import {mobileView} from '../public/assets/mobile-view.js';
import {destination} from '../public/assets/auth-route.js';

test('mobile dashboard isolates assignments and separates currencies, revisions and rewards',()=>{
  const user={email:'one@example.org',name:'Test'};
  const task={status:'published',title:'Recording',currency:'USD',reward:4};
  const data={
    'vetella-test-tasks':[{...task,id:'a'},{...task,id:'b',assignee:'other'},{...task,id:'c',status:'draft'}],
    ['vetella-test-started:'+user.email]:['a'],
    'vetella-task-submissions':[
      {task:'a',email:user.email,status:'Revision requested'},
      {email:user.email,status:'Approved',reward:5000,currency:'UGX'},
      {email:user.email,status:'Approved',reward:4,currency:'USD',paidAt:'2026-12-10'},
      {email:'other',status:'Approved',reward:500,currency:'USD'}],
    referralRewards:[{reward:0.4,currency:'USD'}]
  };
  hydrate({user,data});
  const result=mobileView(user);
  assert.equal(result.jobs.length,1);
  assert.equal(result.jobs[0].status,'Revision requested');
  assert.equal(result.jobs[0].group,'Active');
  assert.equal(result.balances[0],'$0.40');
  assert.match(result.balances[1],/UGX\s5,000/);
  hydrate({user,data:{}});
  assert.deepEqual(mobileView(user).balances,['$0.00']);
});
test('only same-origin mobile return URLs survive sign in',()=>{
  const origin='https://vetelladata.com';
  assert.equal(destination('/mobile#Tasks',origin),'/mobile#Tasks');
  assert.equal(destination('https://example.org/mobile',origin),'/workspace');
});

import {workspaceLanding} from '../public/assets/workspace-landing.js';
test('production workspace preserves role, PWA and legacy destinations',()=>{
  assert.equal(workspaceLanding('contributor','?welcome=contributor'),null);
  assert.equal(workspaceLanding('contributor','','#Tasks'),null);
  assert.equal(workspaceLanding('contributor','','#earnings'),'/contributor-portal/earnings');
  assert.equal(workspaceLanding('contributor','?course=foundations'),'/contributor-portal?course=foundations');
  assert.equal(workspaceLanding('admin'),'/admin-portal');
  assert.equal(workspaceLanding('client','?area=client'),'/client-portal?area=client');
  assert.equal(workspaceLanding('contributor','','#//other.example'),null);
});
