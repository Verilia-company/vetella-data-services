import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {activity,describe,learningAdmin,savedStudy} from '../server/learning.mjs';
import {alignedProgress} from '../public/assets/course-progress.js';
import {meter} from '../public/assets/study-events.mjs';
import {authenticated,mailEvent,logEmail} from '../server/mail-log.mjs';
import {sendCommittedNotificationEmails} from '../server/notification-email.mjs';

const c={id:'demo',title:'Training',published:true,lessons:2,questions:1};
const doc={lessons:[{title:'Start'},{title:'End'}],media:{videos:[{id:'clip',title:'Overview',lesson:1}]}};
const who={name:'Test',email:'a@example.org',role:'contributor'};
const key='vetella-academy-progress-v1:'+who.email;
const hour=3600000,now=Date.UTC(2026,11,19);
const fixture=()=>({[key]:{demo:alignedProgress({},c)},'vetella-test-profiles':[who],'vetella-paused-users':[],
 'vetella-course-orders':[],notifications:[],courseCertificates:[]});
const info={id:c.id,email:who.email};
const send=(d,time=now)=>learningAdmin(d,[c],()=>doc,info,true,time);
const video={kind:'video',index:0,source:'clip',duration:100,spans:[[0,45]]};
test('seek jumps do not count, repeats merge, marks preserve evidence',()=>{
 const d=fixture(),row=d[key].demo;
 let tick=0;
 const m=meter(input=>activity(row,c,doc,{...video,...input},now),()=>tick);
 m.sample(1,100,true);tick=1000;m.sample(99,100,true);m.flush();
 assert.equal(row.study,undefined);
 activity(row,c,doc,video,now);
 activity(row,c,doc,{...video,spans:[[35,60]]},now);
 d[key].demo=savedStudy(row,{...row,lessons:[0]},c,now);
 const report=describe(d,who,c,doc,now);
 assert.equal(report.videos[0].percent,60);assert.equal(report.lessons[0].completed,now);
 assert.equal(report.next,'lesson-2');
 assert.throws(()=>activity(row,c,doc,{...video,source:'wrong'}));
});
test('lesson view is separate from completion; undated, paused and completed learners excluded',()=>{
 const d=fixture();assert.throws(()=>send(d));
 assert.ok(describe(d,who,c,doc,now+80*hour).ready);
 activity(d[key].demo,c,doc,{kind:'lesson',index:0,key:'lesson-1'},now-52*hour);
 const report=describe(d,who,c,doc,now);assert.equal(report.count,0);assert.ok(report.lessons[0].opened);
 d['vetella-paused-users'].push(who.email);assert.throws(()=>send(d));
 d['vetella-paused-users']=[];d.courseCertificates.push({...info,course:'demo'});assert.throws(()=>send(d));
});
test('48 hour delay, learner cooldown and direct next-step email',async()=>{
 const d=fixture();
 d[key].demo=savedStudy(null,{...d[key].demo,lessons:[0]},c,now-48*hour);
 assert.throws(()=>send(d,now-1));send(d);assert.throws(()=>send(d,now+71*hour));
 const notice=d.notifications[0];let body;
 const [result]=await sendCommittedNotificationEmails([['notification',notice.id,who.email,notice]],{
 apiKey:'mock',send:async(url,opts)=>{body=JSON.parse(opts.body);return {ok:true,json:async()=>({id:'test'})}}});
 assert.equal(result.emailId,'test');assert.deepEqual(body.to,[who.email]);assert.match(body.text,/demo#lesson-2/);
 send(d,now+72*hour);
});
test('paid learners without activity appear and completed practical plus assessment counts',()=>{
 const d=fixture();delete d[key].demo;
 d['vetella-course-orders']=[{...who,status:'paid',course:c.id,date:new Date(now-49*hour).toISOString()}];
 assert.equal(describe(d,who,c,doc,now).ready,true);
 d[key].demo=alignedProgress({lessons:[0,1],reviewed:true,work:'a'.repeat(48),quizResults:{final:{score:1,version:0}}},c);
 assert.equal(describe(d,who,c,doc,now).done,true);assert.throws(()=>send(d));
});
test('delivery receipts require valid recent signatures and correct sender',async()=>{
 const raw=Buffer.from('{"type":"email.sent"}'),secret=Buffer.from('fixture'),id='msg_123',timestamp=now/1000;
 const sig=createHmac('sha256',secret).update(id+'.'+timestamp+'.').update(raw).digest('base64');
 const headers={'svix-id':id,'svix-timestamp':String(timestamp),'svix-signature':'v1,'+sig},token='whsec_'+secret.toString('base64');
 assert.ok(authenticated(raw,headers,token,now));
 assert.ok(!authenticated(raw,headers,token,now+360000));
 assert.ok(!authenticated(Buffer.from('other'),headers,token,now));
 const event={type:'email.bounced',data:{from:'Vetella <notifications@notify.vetelladata.com>',email_id:'id',to:[who.email],subject:'Demo'}};
 assert.equal(mailEvent(event).status,'bounced');event.data.from='someone@example.org';assert.equal(mailEvent(event),null);
 let entry;await logEmail(who.email,'Demo',{error:'resend_422'},(n,t,p)=>entry=p.item);assert.equal(entry.status,'failed');
});
import {coverage} from '../server/learning.mjs';
test('saved video ranges longer than a newly reported duration do not block progress',()=>{
 const ranges=coverage([[0,600]],[[10,20]],597);
 assert.deepEqual(ranges,[[0,599]]);
 assert.deepEqual(coverage([[0,50]],[[60,90]],100),[[60,90],[0,50]].sort((a,b)=>(b[1]-b[0])-(a[1]-a[0])));
 assert.throws(()=>coverage([],[[10,700]],597),/interval/);
});
