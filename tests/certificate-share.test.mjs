import test from 'node:test';
import assert from 'node:assert/strict';
import {certificateShare} from '../public/assets/certificate-share.js';

test('social actions share only the complete signed verification URL',()=>{
  const html=certificateShare({title:'<img> & AI'},'/certificate?proof=Ab_-3.signature','https://vetelladata.com');
  const links=Array.from(html.matchAll(/href="([^"]+)"/g),m=>new URL(m[1]));
  assert.deepEqual(links.map(link=>link.hostname),['www.linkedin.com','wa.me','www.facebook.com','twitter.com']);
  for(const link of links){
    assert.equal(link.protocol,'https:');
    assert.deepEqual([...link.searchParams.values()],['https://vetelladata.com/certificate?proof=Ab_-3.signature']);
  }
  assert.ok(!html.includes('<img>'));
  assert.match(html,/data-copy-proof/);
  assert.match(html,/data-share-link/);
});
