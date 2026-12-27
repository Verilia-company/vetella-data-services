import {test} from 'node:test';
import assert from 'node:assert/strict';
import {card,metadata,publicFields,artwork,sync} from '../server/project-card.mjs';
const task={status:'published',id:'sample',title:'Photo & video · Collection',reward:4,currency:'USD',submissionsClose:'2027-02-28',billing:{rate:8},external:{code:'private',countries:['Uganda']}};
const html='<head><title>Old</title><meta property="og:image" content="old"/><meta name="twitter:card" content="old"/></head><body>app</body>';
test('only eligible published fields, remove cache after closure',async()=>{
 for(const change of [{status:'draft'},{status:'ended'},{stage:'Pilot'},{pilotOf:'task'},{assignee:'user'},{private:true},{projectId:'client'}])assert.equal(publicFields({...task,...change}),null);
 const cache=new Map();
 await sync(cache,[['task','sample','',task]]);
 assert.ok(!JSON.stringify([...cache.values()]).match(/billing|private/));
 await sync(cache,[['task','sample','',{...task,status:'ended'}]]);
 assert.equal(card([...cache.values()][0]),null);
 assert.equal(metadata(html,null),html);
});
test('one preview per platform, preserves workspace, escapes title, changes image version',()=>{
 const data=publicFields(task);
 const c=card(data,'2026-12-27');
 const s=metadata(html,c);
 assert.equal(s.match(/property="og:image"/g).length,1);
 assert.ok(!s.includes('old')&&s.includes('Photo &amp; video')&&s.includes('<body>app</body>'));
 assert.ok(!metadata(html,card({...data,title:'</title><script>'})).includes('<script>'));
 assert.notEqual(c.image,card({...data,reward:9},'2026-12-27').image);
 assert.ok(artwork(c).includes('$4 per approval'));
 assert.ok(!artwork(card(data,'2027-03-01')).includes('$4'));
 assert.equal(card({...data,full:true}).timing,'All places filled');
});
test('True Face emphasises payment attribution without location branding or exposing the code',()=>{
 const preview=card({...publicFields(task),id:'true-face-2026',title:'True Face'},'2026-12-27');
 assert.match(artwork(preview),/VENDOR CODE REQUIRED/);
 assert.ok(artwork(preview).includes('Click to Make $4 Now'));
 assert.doesNotMatch(artwork(preview)+preview.description,/Uganda|private/i);
 assert.match(preview.description,/Train Plex/);
});
