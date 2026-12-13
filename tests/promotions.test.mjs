import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseCourse,campaign} from '../public/assets/promotion-rules.js';
import {perform} from '../server/actions.mjs';
import {stateFor,withState,flatten} from '../server/state.mjs';
const course={id:'annotation',published:true,title:'Image annotation',price:50000};
const other={id:'qa',published:true,title:'Quality',promotion:campaign({slot:'all'})};
const ctx={slot:'overview',day:'2026-12-13'};
test('training outranks campaigns and never advertises inaccessible or completed courses',()=>{
 const needed={...ctx,required:['annotation']};
 assert.equal(chooseCourse([other,course],needed).course.id,'annotation');
 for(const patch of [{published:false},{pending:true},{complete:true},{draftOnly:true}]){
   assert.equal(chooseCourse([{...course,...patch}],needed),undefined);
 }
 assert.equal(chooseCourse([course],{...ctx,exclude:['annotation']}),undefined);
 assert.equal(chooseCourse([other,course],ctx).course.id,'qa');
});
test('campaign windows and all audience filters must match',()=>{
 const person={skill:'Image annotation',country:'Uganda',experience:'Under 1 year'};
 const promotion=campaign({slot:'overview',start:ctx.day,end:ctx.day,country:person.country,interest:person.skill,experience:person.experience});
 const list=[{...course,promotion}];
 assert.ok(chooseCourse(list,{...ctx,person}));
 for(const miss of [{day:'2026-12-14'},{day:'2026-12-12'},{person:{}},{slot:'home'},{person:{...person,country:'Kenya'}}])
   assert.equal(chooseCourse(list,{...ctx,person,...miss}),undefined);
 assert.throws(()=>campaign({slot:'all',start:'2026-02-30'}));
 assert.throws(()=>campaign({slot:'other'}));
 assert.throws(()=>campaign({slot:'home',headline:'x'.repeat(81)}));
});
test('admin campaign survives edits to catalogue settings and cannot be changed by learners',()=>{
 const email='tester@example.org';
 const make=admin=>stateFor({identity:{admin,email},rows:[['profile',email,email,{email,role:'contributor'}]],editions:{}});
 const state=make(true),user=make(false);
 const input={id:course.id,slot:'home',headline:'Get started'};
 assert.throws(()=>withState(user,()=>perform(user,'campaign',input)));
 withState(state,()=>{
   perform(state,'campaign',input);
   const settings=state.data['vetella-course-settings'];
   assert.equal(settings.annotation.price,50000);
   perform(state,'course',{id:course.id,position:2,price:40000,published:'yes'});
   assert.equal(settings.annotation.promotion.headline,input.headline);
   assert.ok(flatten(state.data));
 });
});
test('task recommendations avoid unrelated courses and prioritize learner skills',()=>{
 assert.equal(chooseCourse([course],{...ctx,slot:'detail',related:'Translation'}),undefined);
 assert.equal(chooseCourse([{id:'foundations',published:true},course],{...ctx,person:{skill:'Image annotation'}}).course.id,'annotation');
});
test('placements do not alter payment totals or create a referral',()=>{
 const email='learner@example.org';
 const s=stateFor({identity:{email},rows:[['profile',email,email,{email,role:'contributor'}]],editions:{}});
 const order=withState(s,()=>perform(s,'order',{id:'annotation',amount:50000,placement:'overview'}));
 assert.equal(order.placement,'overview');
 assert.equal(order.amount,50000);
 assert.equal(order.status,'pending');
 assert.equal(s.data.courseInvites.length,0);
 assert.equal(s.data.learningRewards.length,0);
});
test('restrict promotion thumbnails to bounded JPEG data',()=>{
 for(const art of ['https://external.example/image','data:image/svg+xml,test','data:image/jpeg;base64,/9j/'+ 'a'.repeat(9000)]){
   assert.throws(()=>campaign({slot:'home',art}));
 }
});
test('chat pins require explicit placement',()=>{
 const chat={...ctx,slot:'community'};
 assert.equal(chooseCourse([course,other],chat),undefined);
 assert.ok(chooseCourse([{...course,promotion:campaign({slot:'community'})}],chat));
});
