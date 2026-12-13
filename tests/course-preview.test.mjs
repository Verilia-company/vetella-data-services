import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import sharp from 'sharp';
import catalogue from '../public/assets/academy-index.js';
import {coursePreview,preview} from '../public/assets/course-preview.js';

test('course graphics name the actual subject and do not include private invite fields',()=>{
 const ids=Object.keys(catalogue);
 assert.equal(new Set(ids.map(id=>preview(id).headline)).size,ids.length);
 for(const id of ids){
   const card=coursePreview('academy/'+id);
   assert.equal(card.first+' '+card.second,catalogue[id].title);
   assert.match(card.description,/certificate/);
   assert.ok(card.facts.includes(catalogue[id].lessons+' lessons'));
   assert.doesNotMatch(JSON.stringify(card),/invite=|@example|UGX/);
 }
 assert.equal(coursePreview('academy'),null);
 assert.equal(coursePreview('academy/annotation-certification'),null);
 assert.equal(preview('studio-123').image,preview('classroom').image);
});
test('course HTML provides fast, public previews without fetching the workspace',{
 skip:!existsSync('dist/academy/annotation.html')
},async()=>{
 for(const id of [...Object.keys(catalogue),'classroom']){
   const card=preview(id);
   const html=readFileSync('dist/academy/'+id+'.html','utf8').split('</head>')[0];
   assert.equal(html.match(/property="og:image"/g)?.length,1);
   for(const tag of ['property="og:image"','name="twitter:image"']){
     assert.ok(html.includes(tag+' content="https://vetelladata.com'+card.image+'"'),id);
   }
   assert.ok(html.includes('property="og:title" content="'+card.hook.replaceAll('&','&amp;')),id);
   assert.doesNotMatch(html,/Open a published Vetella Academy course|invite=/);
   const file=readFileSync('dist'+card.image);
   const meta=await sharp(file).metadata();
   assert.deepEqual([meta.format,meta.width,meta.height],['jpeg',1200,1200]);
   assert.ok(file.length<300000);
 }
});
