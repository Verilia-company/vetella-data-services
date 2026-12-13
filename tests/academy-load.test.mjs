import test from 'node:test';
import assert from 'node:assert/strict';
import {readAcademy} from '../public/assets/academy-load.js';
import {perform} from '../server/actions.mjs';

test('Academy retries a dropped read once and returns the successful response',async()=>{
 let calls=0;
 const value=await readAcademy(async()=>{
   if(!calls++)throw new TypeError('Failed to fetch');
   return 'catalogue';
 });
 assert.equal(value,'catalogue');
 assert.equal(calls,2);
});
test('Academy stops on permissions errors and bounds stalled reads',async()=>{
 let calls=0;
 await assert.rejects(readAcademy(async()=>{
   calls++;
   throw Object.assign(Error('No access'),{status:403});
 }),/No access/);
 assert.equal(calls,1);
 await assert.rejects(readAcademy(()=>{calls++;return new Promise(()=>{});},10),/Timed out/);
 assert.equal(calls,3);
});
test('Studio returns drafts only to an active administrator, even with a forged role input',()=>{
 const editions={example:{version:1,draft:{title:'Unpublished'}}};
 const load=user=>perform({user,data:{'vetella-curriculum-v1':editions}},'studio-read',{role:'admin'});
 for(const user of [null,{role:'new'},{role:'client'},{role:'contributor'},{role:'admin',paused:true}]){
   assert.deepEqual(load(user),{access:'signin'});
 }
 assert.deepEqual(load({role:'contributor',canSwitch:true}),{access:'switch'});
 assert.deepEqual(load({role:'admin'}),{access:'admin',editions});
});
