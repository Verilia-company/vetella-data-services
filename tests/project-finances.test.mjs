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
