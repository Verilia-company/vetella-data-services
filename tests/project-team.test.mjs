import test from 'node:test';
import assert from 'node:assert/strict';
import {ago,dayName,dealPairs,decisions,duration,eatDay,needsAdmin,nextStep,splitPlan,starterBatch} from '../public/assets/project-team.js';
import {operationInput} from '../server/project-operations.mjs';
import {digestMessage} from '../server/ops-checkins.mjs';
const admin=(uid,status,score,open,cap,more={})=>({uid,name:uid,status,score,open,cap,untouched:[],people:0,reported:0,days:0,parts:{feedback:0},...more});
const person=(id,agent=null)=>({id,agent,approved:false,withdrawn:false,stage:'Started'});
const project='true-face-2026';

test('more work goes to the hardest working, never past a limit or to quiet and away admins',()=>{
 const team=[admin('strong','Leading',80,10,40),admin('steady','Active',20,10,40),admin('quiet','Dormant',0,10,40),admin('away','Away',70,0,40)];
 const {counts,left}=splitPlan(20,team);
 assert.deepEqual(counts,{strong:16,steady:4,quiet:0,away:0});
 assert.equal(left,0);
 const full=splitPlan(20,[admin('strong','Leading',80,38,40),admin('steady','Active',20,10,12)]);
 assert.deepEqual(full,{counts:{strong:2,steady:2},left:16});
});
test('a new admin gets a fair start before they have a score',()=>{
 const {counts}=splitPlan(12,[admin('new','New',0,0,10),admin('strong','Leading',80,0,40)]);
 assert.deepEqual(counts,{new:4,strong:8});
});
test('assignments record who held each person, and nobody follows up themselves',()=>{
 const pairs=dealPairs([person('a'),person('b','x'),person('c')],{a:2,y:1});
 assert.equal(pairs.length,3);
 assert.ok(pairs.every(p=>p.member!==p.agent));
 assert.equal(pairs.find(p=>p.member==='b').was,'x');
 assert.equal(new Set(pairs.map(p=>p.member)).size,3);
});
test('a starter batch takes waiting sign-ups, then people a quiet admin never contacted, and only half of a working admin’s',()=>{
 const people=[person('n1'),person('q1','quiet'),person('q2','quiet'),person('w1','works'),person('w2','works'),{...person('gone'),withdrawn:true}];
 const team=[admin('new','New',0,0,10),admin('quiet','Dormant',0,2,10,{untouched:['q1','q2']}),admin('works','Active',40,2,10,{untouched:['w1','w2']})];
 const {pairs,from}=starterBatch(team[0],team,people,10);
 assert.deepEqual(pairs.map(p=>p.member),['n1','q1','q2','w1']);
 assert.deepEqual(from,{'new sign-ups':1,quiet:2,works:1});
 assert.equal(starterBatch(team[0],team,people,2).pairs.length,2);
 assert.equal(needsAdmin(people[5]),false);
});
test('leads see waiting people, quiet admins, new admins and who to thank',()=>{
 const kinds=decisions([admin('star','Leading',80,10,20,{people:18}),admin('quiet','Dormant',0,5,10,{untouched:['a']}),admin('new','New',0,0,10)],3,{starter:10}).map(d=>d.kind);
 assert.deepEqual(kinds,['pool','quiet','ready','star']);
 assert.deepEqual(decisions([admin('fine','Active',40,10,20,{people:3})],0,{starter:10}),[]);
});
test('each admin is told the most useful next step',()=>{
 assert.match(nextStep(admin('a','Active',0,5,10,{untouched:['x','y']})),/2 people you have not contacted/);
 assert.match(nextStep(admin('a','Active',0,5,10,{people:5,reported:2})),/feedback for 3 people/);
});
test('days follow East Africa time and durations read naturally',()=>{
 const now=Date.parse('2027-01-01T22:30:00Z');
 assert.equal(eatDay(0,now),'2027-01-02');
 assert.equal(dayName('2027-01-01',now),'Yesterday');
 assert.equal(duration(45*60),'45 min');assert.equal(duration(7800),'2h 10m');assert.equal(duration(0),'0 min');
 assert.equal(ago('2027-01-01T20:30:00Z',now),'2h ago');
});
test('team actions forward only checked fields',()=>{
 const a=crypto.randomUUID(),b=crypto.randomUUID();
 assert.deepEqual(operationInput({op:'assign-many',project,pairs:[{member:a,agent:b,was:null,role:'super'}]}),{op:'assign-many',project,pairs:[{member:a,agent:b,was:null}]});
 assert.throws(()=>operationInput({op:'assign-many',project,pairs:[]}));
 assert.throws(()=>operationInput({op:'assign-many',project,pairs:[{member:a,agent:'all'}]}));
 assert.throws(()=>operationInput({op:'assign-many',project,pairs:[{member:a,agent:b},{member:a,agent:b}]}));
 assert.throws(()=>operationInput({op:'balance',project}));
 assert.throws(()=>operationInput({op:'day',project,day:'2027-02-30'}));
 assert.deepEqual(operationInput({op:'away',project,until:''}),{op:'away',project,until:''});
 assert.throws(()=>operationInput({op:'cheer',project,agent:a,kind:'fire'}));
 assert.throws(()=>operationInput({op:'limit',project,agent:a,limit:'201'}));
 assert.throws(()=>operationInput({op:'policy',project,auto:'on',quiet:'1',starter:'10'}));
 const report={op:'report',project,member:a,outcome:'Contacted',note:'Called'};
 assert.equal('channel' in operationInput({...report,channel:''}),false);
 assert.equal(operationInput({...report,channel:'Call'}).channel,'Call');
 assert.throws(()=>operationInput({...report,channel:'Chat'}));
});
test('the morning summary opens with thanks and counts only work to do',()=>{
 const mail=digestMessage({name:'Amara',items:[{kind:'due',who:'Ben',link:'/b'},{kind:'praise',who:'You earned 5 more places',link:'/a'}]});
 assert.match(mail.subject,/1 to look at/);
 assert.ok(mail.text.indexOf('Well done:')<mail.text.indexOf('has a follow-up due'));
 assert.equal(digestMessage({name:'A',items:[{kind:'praise',who:'x',link:'/a'}]}).subject,'Your follow-up team update');
});
