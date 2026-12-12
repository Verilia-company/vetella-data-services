import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/workspace.mjs';
import {regions} from '../public/assets/profile-regions.js';

test('workspace endpoint loads and rejects unsupported methods before session lookup',async()=>{
 const res={setHeader(){},status(code){this.code=code;return this},json(body){return body}};
 await handler({method:'GET'},res);
 assert.equal(res.code,process.env.VERCEL_ENV==='preview'?403:405);
});
test('profile regions include both standard country data and local district additions',()=>{
 assert.ok(regions('Kenya').some(name=>name.startsWith('Nairobi')));
 assert.ok(regions('Uganda').includes('Kampala'));
 assert.deepEqual(regions(''),[]);
});
