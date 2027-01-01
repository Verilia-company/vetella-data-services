import test from 'node:test';
import assert from 'node:assert/strict';
import {parseTrainplex,plexCard,plexMoney,plexStage,plexUploads,stages as shown} from '../public/assets/trainplex-roster.js';
import {operationInput} from '../server/project-operations.mjs';
import {stages} from '../server/trainplex.mjs';
const project='true-face-2026',op='plex-publish',observed='2026-12-29';
const text='3415,Demo Person,Draft,2,0,0,2026-12-29';
test('private endpoints never accept a supplied identity, role or other project',()=>{
 const fields={project,member:'someone',manager:true,actor:'other',trainer:' trnplx12345 '};
 for(const op of ['plex-mine','plex-list'])assert.deepEqual(operationInput({...fields,op}),{project,op});
 assert.deepEqual(operationInput({...fields,op:'plex-claim'}),{project,op:'plex-claim',trainer:'TRNPLX12345'});
 assert.throws(()=>operationInput({...fields,op:'plex-list',project:'other'}));
 assert.throws(()=>operationInput({...fields,op:'plex-claim',trainer:'123456'}));
});
test('without a saved status a person has not joined, uploaded or earned',()=>{
 assert.deepEqual([plexStage(),plexUploads(),plexMoney()],['Not yet joined','No uploads made','No money earned']);
 assert.match(plexCard(undefined,'x'),/Not yet joined[\s\S]*No uploads made[\s\S]*No money earned/);
 assert.equal(plexMoney({stage:'Sent to QC'}),'$4 earned · not paid yet');
 for(const stage of ['In progress','Awaiting review','Sent back','Rejected'])assert.equal(plexMoney({stage}),'No money earned');
 assert.equal(plexMoney({stage:'Approved & paid'}),'$4 earned · TrainPlex paid');
 assert.equal(plexUploads({selfies:5,poses:4,historical:7,returned:3}),'16 photos · 3 sent back');
 assert.deepEqual(shown,stages);
});
test('a status update forwards only checked fields',()=>{
 const member=crypto.randomUUID(),set={op:'plex-set',project,member,stage:'In progress',selfies:5,poses:4,historical:7,returned:3,worked:'2026-12-28',trainer:'3363',version:0};
 assert.deepEqual(operationInput({...set,label:'x',approved:true,editor:'me'}),set);
 assert.equal(operationInput({...set,trainer:''}).trainer,null);
 for(const patch of [{stage:'Paid'},{member:'id'},{returned:17},{selfies:-1},{poses:1.5},{worked:'2999-01-01'},{trainer:'12'},{version:-1}])
   assert.throws(()=>operationInput({...set,...patch}),JSON.stringify(patch));
});
test('a pasted report uses TrainPlex words, and accepted there is sent to QC',()=>{
 const row=parseTrainplex(text,observed)[0];
 const save=patch=>operationInput({project,op,rows:[{...row,approved:true,...patch}]});
 assert.deepEqual(save({}).rows[0],row);
 assert.equal(row.stage,'In progress');
 assert.equal(parseTrainplex(text.replace('Draft','ACCEPTED'),observed)[0].stage,'Sent to QC');
 assert.equal(parseTrainplex(text.replace('Draft','Submitted'),observed)[0].stage,'Awaiting review');
 for(const patch of [{stage:'Paid'},{worked:'2026-02-30'},{observed:'2026-12-28'},{poses:-2},{historical:0.1},{member:'id'},{version:-1}])
   assert.throws(()=>save(patch));
});
test('pasting keeps saved links and suggests a contributor only for one exact name',()=>{
 const a=crypto.randomUUID(),b=crypto.randomUUID(),c=crypto.randomUUID();
 const saved={status:{[a]:{trainer:'3415',version:2,returned:1,observed}},loose:[],people:[{id:a,name:'Other Name'},{id:b,name:'Patience Sample'},{id:c,name:'Twin Name'},{id:crypto.randomUUID(),name:'twin name'}]};
 const rows=parseTrainplex([text,'3343,Sample PATIENCE,Accepted,5,4,6','3344,Twin Name,Draft,0,0,0'].join('\n'),observed,saved);
 assert.deepEqual(rows.map(r=>[r.member,r.version]),[[a,2],[b,0],[null,0]]);
 for(const value of [text+'\n'+text,text.replace(',0,',',,')])assert.throws(()=>parseTrainplex(value,observed,saved));
 assert.throws(()=>parseTrainplex(text,'2026-12-28',saved));
});
