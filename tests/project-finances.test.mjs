import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hydrate} from '../public/assets/contributor-state.js';
import {registrationForecast,projectFinances} from '../public/assets/task-operations.js';
import {taskFinancials} from '../public/assets/task-terms.js';
const t={id:'photo',external:{},title:'Image & video',status:'published',currency:'USD',reward:4,billing:{basis:'submission',rate:6}};
const records=['a','b','c','d','e','f'].map(email=>({task:t.id,email,signatures:[{},{}]}));
records[4].withdrawn=true;
records[5].signatures.pop();
const rows=['Approved','Submitted','Revision requested'].map((status,i)=>({task:t.id,email:records[i].email,status,reward:4,currency:'USD',billingTerms:{basis:'submission',rate:5},...(i===0?{billingAmount:5}:{})}));
test('each signed participant is counted once and estimates exclude approved work and revisions',()=>{
  assert.deepEqual(registrationForecast(t,rows,records),{registered:4,waiting:1,pending:1,revisions:1,billing:11,shares:8});
  assert.deepEqual(taskFinancials(rows),{billing:5,paid:0,due:4,retained:1,shares:4,unpriced:0});
  assert.equal(taskFinancials([{...rows[0],paidAt:'today'}]).due,0);
  assert.equal(registrationForecast({...t,billing:{basis:'task',rate:10}},rows,records).billing,null);
});
test('admin sees estimates before first approval, contributor cannot see the breakdown',()=>{
  const data={projectRegistrations:records.slice(0,2)};
  hydrate({user:{role:'admin'},data});
  const view=projectFinances([t],[]);
  for(const word of ['Image &amp; video','$12.00','$8.00','$4.00','No sets approved'])assert.ok(view.includes(word),word);
  hydrate({user:{role:'contributor'},data});
  assert.equal(projectFinances([t],[]),'');
});

import {taskAdministration} from '../public/assets/task-operations.js';
import {projectView} from '../public/assets/projects-view.js';
test('admin participant cards and finances are scoped to the requested project',()=>{
  const user={role:'admin',email:'admin@example.org'};
  const data={'vetella-test-profiles':[{email:'a',name:'Person A'},{email:'b',name:'Person B'}],
    projectRegistrations:[{task:t.id,email:'a',signatures:[{at:'2026-12-27',document:{title:'Consent'},signer:'Person A'}]}],
    'vetella-task-submissions':[{task:'elsewhere',email:'b',status:'Approved',billingAmount:9000,reward:5000}],
    'vetella-projects-v1':[{id:'client',title:'Client work',status:'In production',owner:'test',history:[],scope:'Our scope',organisation:'Company',workstream:'Image'}]};
  hydrate({user,data});
  const roster=taskAdministration(t,'people');
  assert.match(roster,/Person A/);
  assert.match(roster,/1 of 2 documents signed/);
  assert.doesNotMatch(roster,/Person B|<table/);
  assert.match(taskAdministration(t,'finances'),/No sets approved/);
  assert.match(projectView(user),/projects\?item=client/);
  assert.match(projectView(user,'client'),/Our scope/);
  hydrate({user:{role:'contributor'},data});
  assert.equal(taskAdministration(t,'people'),'');
});
