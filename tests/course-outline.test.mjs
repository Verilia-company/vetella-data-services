import test from 'node:test';
import assert from 'node:assert/strict';
import courses from '../server/courses.example.json' with {type:'json'};
import {coursePage} from '../public/assets/course-view.mjs';

test('desktop and mobile outlines link to the same lessons and nested checkpoints',()=>{
 for(const course of Object.values(courses)){
  const html=coursePage({...course,checkpoints:[{id:'sample-review',title:'Review & check',lessonKey:course.lessons[0].key,questions:course.questions}]});
  const links=[...html.matchAll(/<nav class="course-steps [^>]+>(.*?)<\/nav>/gs)].map(([,nav])=>[...nav.matchAll(/href="([^"]+)"/g)].map(([,href])=>href));
  assert.equal(links.length,2);
  assert.deepEqual(links[0],links[1]);
  assert.ok(links[0].includes('#quiz-sample-review'));
  for(const href of links[0].filter(v=>v.startsWith('#')))assert.ok(html.includes('id="'+href.slice(1)+'"'),href);
  assert.ok(html.includes('data-close-outline'));
  assert.ok(html.includes('data-next-step'));
 }
});
