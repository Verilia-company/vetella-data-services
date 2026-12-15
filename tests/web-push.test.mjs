import test from 'node:test';
import assert from 'node:assert/strict';
import { createECDH, randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import webPush from 'web-push';
import { deliverPush, pushConfig, pushEndpoint, subscriptionKeys } from '../server/web-push.mjs';

const device = createECDH('prime256v1');
device.generateKeys();
const subscription = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/example',
  keys: { p256dh: device.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url') }
};

test('push validates provider endpoints and handset keys', () => {
  assert.equal(pushEndpoint(subscription.endpoint), subscription.endpoint);
  assert.ok(pushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/example'));
  assert.ok(pushEndpoint('https://web.push.apple.com/Q-example'));
  for (const endpoint of [
    'http://fcm.googleapis.com/wp/example', 'https://fcm.googleapis.com.attacker.test/wp/example',
    'https://fcm.googleapis.com@127.0.0.1/example', 'https://fcm.googleapis.com:8443/wp/example'
  ]) assert.equal(pushEndpoint(endpoint), null);
  assert.deepEqual(subscriptionKeys(subscription.keys), subscription.keys);
  assert.equal(subscriptionKeys({ ...subscription.keys, auth:'short' }), null);
});

test('push generates a VAPID-signed encrypted request and retires expired subscriptions', async () => {
  const keys = webPush.generateVAPIDKeys();
  const vapid = pushConfig({ VAPID_PRIVATE_KEY:keys.privateKey, VAPID_PUBLIC_KEY:keys.publicKey });
  const sent = await deliverPush({ id:'notice-1',subscription,title:'Task assigned',
    link:'/workspace/tasks?item=voice' },{ vapid,send:async (target,payload,options)=>{
      const message = JSON.parse(payload);
      assert.equal(message.title,'Task assigned');
      assert.equal(message.link,'/workspace/tasks?item=voice');
      const request = webPush.generateRequestDetails(target,payload,options);
      assert.match(request.headers.Authorization,/^vapid t=[^,]+, k=/);
      assert.equal(request.headers['Content-Encoding'],'aes128gcm');
      assert.ok(!request.body.includes('Task assigned'));
    }});
  assert.equal(sent,'sent');
  const expired = await deliverPush({ id:'notice-1',subscription,link:'https://example.test/' }, {
    vapid,send:async (_target,payload)=>{
      assert.equal(JSON.parse(payload).link,'/workspace/notifications');
      throw Object.assign(new Error('Gone'),{statusCode:410});
    }
  });
  assert.equal(expired,'expired');
});

test('the service worker displays a notification and opens a safe Vetella destination', async () => {
  const handlers = new Map(), shown = [], opened = [];
  const self = {
    location:{origin:'https://vetelladata.com'},
    addEventListener:(name, fn)=>handlers.set(name,fn),
    registration:{showNotification:async (title, data)=>shown.push({title,data})},
    clients:{matchAll:async()=>[],openWindow:async url=>opened.push(url)}
  };
  runInNewContext(await readFile('public/workspace-sw.js','utf8'),{self,URL});
  let work;
  const waitUntil = promise => { work=promise; };
  handlers.get('push')({waitUntil,data:{json:()=>({title:'Application received',link:'/workspace/tasks?item=voice'})}});
  await work;
  assert.equal(shown[0].title,'Application received');
  handlers.get('notificationclick')({waitUntil,notification:{...shown[0].data,close(){}}});
  await work;
  assert.deepEqual(opened,['https://vetelladata.com/workspace/tasks?item=voice']);
  handlers.get('notificationclick')({waitUntil,notification:{data:{link:'https://example.test/workspace/tasks'},close(){}}});
  await work;
  assert.equal(opened[1],'https://vetelladata.com/workspace/notifications');
});
