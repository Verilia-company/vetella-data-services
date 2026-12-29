import test from 'node:test';
import assert from 'node:assert/strict';
import {reminders,sendReminders} from '../server/project-reminders.mjs';
import {revision} from '../server/external-project.mjs';
import {journey} from '../public/assets/project-journey.js';
const now=Date.parse('2026-12-27T09:00Z'),ago=h=>new Date(now-h*3600000).toISOString();
const task={id:'true-face-2026',status:'published',external:{stages:['App installed','Vendor code entered','Blocked'],countries:['Uganda'],documents:[{},{}]}};
function fixture(hours){
 const email='test@example.org';
 const row={email,task:task.id,revision:revision(task),signatures:[{at:ago(hours+1)},{at:ago(hours)}]};
 const data={projectRegistrations:[row],'vetella-test-profiles':[{role:'contributor',email,country:'Uganda'}],
 'vetella-test-tasks':[task],'vetella-paused-users':[],'vetella-task-submissions':[],notifications:[]};
 const state={user:{role:'admin'},data};
 return {row,data,state,check:()=>reminders(state,now)};
}
test('idle project checks require admin, stop on progress, withdrawal, opt-out and submission',()=>{
 const {row,check,data,state}=fixture(3);
 assert.equal(check().length,1);
 assert.equal(reminders(state,Date.parse('2026-12-27T21:00Z')).length,0);
 state.user.role='contributor';assert.equal(check().length,0);state.user.role='admin';
 row.videoConfirmedAt=ago(1);assert.equal(check().length,0);
 delete row.videoConfirmedAt;
 row.reminders=false;assert.equal(check().length,0);row.reminders=true;
 row.withdrawn=true;assert.equal(check().length,0);delete row.withdrawn;
 data['vetella-task-submissions'].push({task:task.id,email:row.email});assert.equal(check().length,0);
});
test('signature timing, deduplication and cooldown',()=>{
 const {row,check,data}=fixture(0.5);
 assert.equal(check().length,0);
 row.signatures.shift();const notice=check()[0][3];
 assert.match(notice.detail,/second document/);
 data.notifications.push(notice);assert.equal(check().length,0);
 row.signatures.push({at:ago(4)});assert.equal(check().length,0);
 notice.date=ago(21);assert.equal(check().length,1);
 row.status='Blocked';assert.equal(journey(task,row).current,'Blocked');
});
test('fallback sends one email only if no device accepted push',async()=>{
 const changes=['success','failed','none'].map(id=>['notification',id]);
 const targets=async()=>[{id:'success'},{id:'success'},{id:'failed'}];
 let sent;
 await sendReminders(changes,{targets,push:async d=>d.id==='success'?'sent':'failed',email:async rows=>sent=rows.map(x=>x[1])});
 assert.deepEqual(sent.sort(),['failed','none']);
});

test('True Face reminders follow the current step and pause during support',()=>{
 const {row,check,data}=fixture(25);
 const detail=()=>check()[0][3].detail;
 assert.match(detail(),/guidelines/);
 row.guidelinesAt=ago(25);
 assert.match(detail(),/Google/);
 row.existingAppAt=ago(25);
 assert.match(detail(),/Copy code/);
 row.codeAccessAt=ago(25);
 assert.match(detail(),/Draft/);
 data.notifications.push({email:row.email,recordKind:'direct',date:ago(2)});
 assert.equal(check().length,0);
 data.notifications[0].date=ago(21);
 assert.equal(check().length,1);
 row.status='Blocked';
 assert.equal(check().length,0);
});
