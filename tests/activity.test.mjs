import test from 'node:test';
import assert from 'node:assert/strict';
import {activityEvent,report,recordActivity} from '../server/activity.mjs';
import handler from '../api/workspace.mjs';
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
 const r=report(data,{accounts:[[email,date,date,3]],activity:[[email,'workspace opened',date,4],[email,'task started',date,2]]},1,Date.parse(date));
 assert.equal(r.daily[0].date,'2026-12-13');
 assert.equal(r.daily[0].count,1);
 assert.equal(r.metrics['Productive contributors'],1);
 assert.equal(r.metrics.Approvals,2);
 assert.equal(r.metrics['Contributor sessions'],3);
 assert.equal(r.members[0].opens,4);
});
test('contributors cannot request analytics',async t=>{
 process.env.WORKSPACE_SERVICE_KEY='test';
 const request=t.mock.method(globalThis,'fetch',async()=>Response.json({identity:{email},rows:[['profile',email,email,{email,role:'contributor'}]],editions:{}}));
 const res={setHeader(){},status(n){this.code=n;return this},json(){}};
 await handler({method:'POST',headers:{authorization:'Bearer mocksession00000000'},body:{action:'analytics',input:{days:30}}},res);
 assert.equal(res.code,403);
 assert.equal(request.mock.calls.length,1);
});
