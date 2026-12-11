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

import {workspaceRoute} from '../public/assets/workspace-landing.js';
import {tabPath} from '../public/assets/workspace-ui.js';
import {readFileSync} from 'node:fs';
test('route consolidation keeps record links and routes only to sections permitted for the session',()=>{
 const resolve=(path,tabs={overview:'Home',tasks:'Tasks',learning:'Learn'})=>workspaceRoute(new URL(path,'https://vetelladata.com'),tabs).path;
 assert.equal(resolve('/workspace#Tasks'),'/workspace/tasks');
 assert.equal(resolve('/workspace#Learn'),'/workspace/learning');
 assert.equal(resolve('/workspace#More'),'/workspace/more');
 assert.equal(resolve('/workspace/tasks?item=abc&discussion=1'),'/workspace/tasks?item=abc&discussion=1');
 assert.equal(resolve('/workspace/tasks?item=abc&discussion=1',{tasks:'Tasks',community:'Chats'}),'/workspace/community?item=abc');
 assert.equal(resolve('/workspace/community?item=abc',{projects:'Projects'}),'/workspace');
 assert.equal(resolve('/workspace/users?item=123'),'/workspace');
 assert.equal(resolve('/workspace/users?item=123',{users:'Users'}),'/workspace/users?item=123');
 assert.equal(resolve('/workspace?course=foundations'),'/workspace?course=foundations');
 assert.equal(resolve('/workspace#//other.example'),'/workspace');
 assert.equal(tabPath('overview'),'/workspace');
 assert.equal(tabPath('profile'),'/workspace/profile');
});
test('old portals redirect to the same workspace and details resolve to its single shell',()=>{
 const {redirects,rewrites}=JSON.parse(readFileSync('vercel.json','utf8'));
 for(const from of ['admin-portal','contributor-portal','client-portal','mobile']){
  assert.equal(redirects.find(r=>r.source==='/'+from).destination,'/workspace');
  if(from!=='mobile')assert.equal(redirects.find(r=>r.source==='/'+from+'/:section').destination,'/workspace/:section');
 }
 assert.equal(rewrites.find(r=>r.source==='/workspace/:section').destination,'/workspace');
});
