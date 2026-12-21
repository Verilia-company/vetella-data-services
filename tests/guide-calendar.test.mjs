import test from 'node:test';
import assert from 'node:assert/strict';
import {calendar,announce} from '../server/guide-calendar.mjs';
import {initialProfile} from '../server/profile.mjs';
import {specialties} from '../public/assets/profile-options.js';
import {sendCommittedNotificationEmails} from '../server/notification-email.mjs';
test('Kampala weekdays, no weekend campaigns, different exercises',()=>{
 const week=Array.from({length:7},(_,i)=>calendar(Date.UTC(2026,11,20+i,22)));
 assert.deepEqual(week.map(d=>d.posts.length),[1,4,1,4,1,0,0]);
 assert.equal(week[0].day,'2026-12-21');
 assert.deepEqual(week[1].posts.map(x=>x.track).sort(),['annotation','evaluation','language','video']);
 assert.notEqual(week[1].posts[0].text,week[3].posts[0].text);
});
test('one successful push suppresses email, no device or all failures send one fallback',async()=>{
 for(const devices of [[],['expired'],['sent','failed'],['failed','expired'],['sent','sent'],['throws']]){
   let n=0;
   const status=await announce({},devices,{push:async d=>{if(d==='throws')throw Error();return d},email:async()=>{n++;return {emailId:'abc'}}});
   assert.equal(n,devices.includes('sent')?0:1);assert.equal(status,n?'email':'push');
 }
 assert.equal(await announce({},[],{email:async()=>({error:'failed'})}),'failed');
});
test('announcement email uses exact recipient, link and stable idempotency key',async()=>{
 const notice={id:'id1',email:'example@example.org',recordKind:'guide-announcement',title:'Practice',detail:'Try this',link:'/workspace/community?item=@track:video'};
 let sent;
 const [result]=await sendCommittedNotificationEmails([['notification',notice.id,notice.email,notice]],{apiKey:'mock',send:async(_,opts)=>{sent=opts;return {ok:true,json:async()=>({id:'simulated'})}}});
 assert.equal(result.emailId,'simulated');assert.deepEqual(JSON.parse(sent.body).to,[notice.email]);assert.ok(JSON.parse(sent.body).text.includes(notice.link));assert.equal(sent.headers['Idempotency-Key'],'vetella-notice/id1');
});
test('onboarding keeps single language, accepts extra languages and rejects duplicates',()=>{
 const input={country:'Uganda',region:'Kampala',city:'Kampala',phone:'+256700123456',contact:'Email',skill:specialties[0],availability:'Open to work',level:'Beginner',paid:'No',languages:'English',proficiency:'Fluent'};
 const profile=(otherLanguages)=>initialProfile({...input,otherLanguages},'Example Member');
 assert.equal(profile().languages,'English');
 const second={name:'Luganda',proficiency:'Native'};
 assert.equal(profile([second,{name:'Swahili',proficiency:'Basic'}]).languages,'English, Luganda, Swahili');
 assert.throws(()=>profile([second,second]));
 assert.throws(()=>profile([{...second,proficiency:''}]));
});
