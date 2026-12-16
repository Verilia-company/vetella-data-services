import test from 'node:test';
import assert from 'node:assert/strict';
import {activityEvent,report,recordActivity} from '../server/activity.mjs';
import handler from '../api/workspace.mjs';
import {navigationPath} from '../public/assets/navigation-path.js';
const email='person@example.org';
test('records internally and only exports opt-in pseudonymous actions',async t=>{
 process.env.VERCEL_ENV='production';
 process.env.WORKSPACE_SERVICE_KEY='test';
 process.env.POSTHOG_PROJECT_TOKEN='test';
 const member={email,role:'contributor'};
 const state={user:member,data:{'vetella-test-profiles':[member]}};
 const db=t.mock.fn(async()=>true);
 const request=t.mock.method(globalThis,'fetch',async()=>Response.json({}));
 recordActivity(db,'token',state,'workspace opened');
 assert.equal(request.mock.calls.length,0);
 member.analyticsOptIn=true;
 recordActivity(db,'token',state,'workspace opened');
 assert.equal(db.mock.calls.length,2);
 assert.equal(request.mock.calls.length,1);
 assert.ok(!request.mock.calls[0].arguments[1].body.includes(email));
 assert.equal(activityEvent('start','Pending'),'application sent');
 assert.equal(activityEvent('discussion-post'),undefined);
});
test('Kampala reporting counts people once and separates sessions from activity',()=>{
 const date='2026-12-12T21:10:00Z';
 const data={'vetella-test-profiles':[{email,role:'contributor'}],referrals:[],courseCertificates:[],
 'vetella-task-submissions':Array(2).fill({email,date,reviewedAt:date,status:'Approved',reward:4})};
 const r=report(data,{accounts:[[email,date,date,3]],activity:[[email,'workspace opened',date,4],[email,'task started',date,2]],pwa:[{email,openedAt:date,installedAt:null}]},1,Date.parse(date));
 assert.equal(r.daily[0].date,'2026-12-13');
 assert.equal(r.daily[0].count,1);
 assert.equal(r.metrics['Productive contributors'],1);
 assert.equal(r.metrics.Approvals,2);
 assert.equal(r.metrics['Contributor sessions'],3);
 assert.equal(r.members[0].opens,4);
 assert.equal(r.metrics['Contributors with PWA activity (all time)'],1);
 assert.deepEqual(r.members[0].pwa,{openedAt:date,installedAt:null});
});
test('contributors cannot request analytics',async t=>{
 process.env.WORKSPACE_SERVICE_KEY='test';
 const request=t.mock.method(globalThis,'fetch',async()=>Response.json({identity:{email},rows:[['profile',email,email,{email,role:'contributor'}]],editions:{}}));
 const res={setHeader(){},status(n){this.code=n;return this},json(){}};
 for(const action of ['analytics','analytics-sessions']){
   await handler({method:'POST',headers:{authorization:'Bearer mocksession00000000'},body:{action,input:{days:30,email,offset:0}}},res);
   assert.equal(res.code,403);
 }
 assert.equal(request.mock.calls.length,2);
});

test('navigation submits canonical paths and assigns contributor identity in the database',async t=>{
 process.env.WORKSPACE_SERVICE_KEY='test';
 const id='643250c6-5b34-4e91-be8f-de0aa96fccee';
 const request=t.mock.method(globalThis,'fetch',async()=>Response.json(true));
 const res={setHeader(){},status(n){this.code=n;return this},json(){}};
 const post=input=>handler({method:'POST',headers:{authorization:'Bearer mocksession00000000'},body:{
   action:'navigation-event',input:{id,sequence:2,standalone:false,...input}
 }},res);

 assert.equal(navigationPath('/academy/foundations.html'),'/academy/foundations');
 for(const path of ['/workspace/tasks?ref=private','/workspace/profile#draft','/auth','/https://external.test',undefined]){
   await post({path});
   assert.equal(res.code,400);
 }
 assert.equal(request.mock.calls.length,0);
 await post({path:'/workspace/tasks',email:'ignored@example.test'});
 assert.equal(res.code,200);
 assert.match(request.mock.calls[0].arguments[0],/workspace_record_navigation$/);
 assert.deepEqual(JSON.parse(request.mock.calls[0].arguments[1].body),{
   navigation_id:id,visit_number:2,page_path:'/workspace/tasks',standalone_mode:false,service_key:'test'
 });
 await post({path:null});
 assert.equal(res.code,200);
 assert.equal(JSON.parse(request.mock.calls[1].arguments[1].body).page_path,null);
});

test('analytics include push delivery counts when available',()=>{
 const empty={'vetella-test-profiles':[],'vetella-task-submissions':[],referrals:[],courseCertificates:[]};
 const r=report(empty,{activity:[],accounts:[],push:{sent:9,opened:4,failed:1,people:3}},30);
 assert.equal(r.metrics['Push notifications delivered'],9);
 assert.equal(r.metrics['Push notifications opened'],4);
 assert.equal(r.metrics['People with push on (now)'],3);
 assert.equal(report(empty,{activity:[],accounts:[]},30).metrics['Push notifications delivered'],undefined);
});
