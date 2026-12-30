import test from 'node:test';
import assert from 'node:assert/strict';
import {parseTrainplex} from '../public/assets/trainplex-roster.js';
import {operationInput} from '../server/project-operations.mjs';
const project='true-face-2026',op='plex-publish',observed='2026-12-29';
const text='TRNPLX12345,Demo,In progress,0,0,0,2026-12-29';
test('private endpoints never accept a supplied identity, role or other project',()=>{
 const fields={project,member:'someone',manager:true,actor:'other',trainer:' trnplx12345 '};
 for(const op of ['plex-mine','plex-list'])assert.deepEqual(operationInput({...fields,op}),{project,op});
 assert.deepEqual(operationInput({...fields,op:'plex-claim'}),{project,op:'plex-claim',trainer:'TRNPLX12345'});
 assert.throws(()=>operationInput({...fields,op:'plex-list',project:'other'}));
 assert.throws(()=>operationInput({...fields,op:'plex-claim',trainer:'123456'}));
});
test('a zero photo count is valid, published counts are whole and no approval passes through',()=>{
 const row=parseTrainplex(text,observed)[0];
 const save=patch=>operationInput({project,op,rows:[{...row,approved:true,...patch}]});
 assert.deepEqual(save({}).rows[0],{...row,verified:false});
 for(const patch of [{stage:'Paid'},{worked:'2026-02-30'},{observed:'2026-12-28'},{poses:-2},{historical:0.1},{member:'id'},{version:-1}])
   assert.throws(()=>save(patch));
});
test('pasting updates preserves verified links and does not guess by trainer name',()=>{
 const row={...parseTrainplex(text,observed)[0],member:crypto.randomUUID(),version:2};
 const next=parseTrainplex([text.replace('In progress','Accepted'),text.replace('12345','98765').replaceAll(',','\t')].join('\n'),observed,[row]);
 assert.equal(next[0].member,row.member);
 assert.equal(next[0].version,2);
 assert.equal(next[1].member,null);
 assert.equal(next[0].stage,'Accepted');
 for(const value of [text+'\n'+text,text.replace('Demo','Someone else'),text.replace(',0,',',,')])
  assert.throws(()=>parseTrainplex(value,observed,[row]));
});
