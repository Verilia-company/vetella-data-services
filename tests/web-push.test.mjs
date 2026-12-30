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

test('push priority keeps payment and work notices longer and wakes the phone', async () => {
  const { pushPriority } = await import('../server/web-push.mjs');
  assert.deepEqual(pushPriority({ id:'n1', tab:'purchases' }), { TTL:86400, urgency:'high' });
  assert.deepEqual(pushPriority({ id:'n2', tab:'certificates' }), { TTL:43200, urgency:'normal' });
  assert.deepEqual(pushPriority({ id:'discussion:7', tab:'tasks' }), { TTL:21600, urgency:'high' });
});

test('push shows the notice detail, carries its id and retries a busy push service once', async () => {
  const keys = webPush.generateVAPIDKeys();
  const vapid = pushConfig({ VAPID_PRIVATE_KEY:keys.privateKey, VAPID_PUBLIC_KEY:keys.publicKey });
  const calls = [];
  const result = await deliverPush({ id:'n1', subscription, title:'Course access is ready', detail:'Image detection',
    link:'/workspace/learning?item=c1', tab:'purchases' }, { vapid, pause:async()=>{}, send:async (_t, payload, options) => {
      calls.push({ message:JSON.parse(payload), options });
      if (calls.length === 1) throw Object.assign(new Error('Busy'), { statusCode:503 });
    }});
  assert.equal(result, 'sent');
  assert.equal(calls.length, 2);
  assert.equal(calls[0].message.body, 'Image detection');
  assert.equal(calls[0].message.notice, 'n1');
  assert.equal(calls[0].options.urgency, 'high');
  assert.equal(calls[0].options.TTL, 86400);
  let tries = 0;
  const rejected = await deliverPush({ id:'n1', subscription }, { vapid, pause:async()=>{}, send:async () => {
    tries++; throw Object.assign(new Error('Bad'), { statusCode:400 });
  }});
  assert.equal(rejected, 'failed');
  assert.equal(tries, 1);
});

test('several notices for one device become one push, and the outcome is reported in one call', async () => {
  const { deliverAll } = await import('../server/web-push.mjs');
  const keys = webPush.generateVAPIDKeys();
  const vapid = pushConfig({ VAPID_PRIVATE_KEY:keys.privateKey, VAPID_PUBLIC_KEY:keys.publicKey });
  const gone = { ...subscription, endpoint:'https://fcm.googleapis.com/fcm/send/gone' };
  const targets = [
    { id:'a', deviceId:'d1', subscription, title:'Payment received', detail:'Foundations', tab:'purchases' },
    { id:'b', deviceId:'d1', subscription, title:'Course access is ready', detail:'Foundations', tab:'purchases' },
    { id:'a', deviceId:'d2', subscription:gone, title:'Payment received', tab:'purchases' }
  ];
  const sent = [], reports = [];
  await deliverAll(targets, { vapid, report:async r => reports.push(r), send:async (target, payload) => {
    if (target.endpoint === gone.endpoint) throw Object.assign(new Error('Gone'), { statusCode:410 });
    sent.push(JSON.parse(payload));
  }});
  assert.equal(sent.length, 1);
  assert.match(sent[0].body, /And 1 more update\.$/);
  assert.equal(sent[0].link, '/workspace/notifications');
  assert.equal(sent[0].notice, undefined);
  assert.deepEqual(reports, [{ retired:['d2'], sent:1, failed:0 }]);
});

test('the service worker opens the tapped notice, badges the app and re-subscribes when the browser rotates keys', async () => {
  const handlers = new Map(), shown = [], opened = [], subscribed = [], messages = [], badges = [];
  const self = {
    location:{origin:'https://vetelladata.com'},
    navigator:{ setAppBadge:async n => badges.push(n), clearAppBadge:async () => badges.push(0) },
    addEventListener:(name, fn)=>handlers.set(name,fn),
    registration:{
      showNotification:async (title, data)=>shown.push({title,data}),
      getNotifications:async()=>shown.map(n=>({tag:n.data.tag})),
      pushManager:{subscribe:async options=>subscribed.push(options)}
    },
    clients:{matchAll:async()=>[{url:'https://vetelladata.com/academy',postMessage:m=>messages.push(m)}],openWindow:async url=>opened.push(url)}
  };
  runInNewContext(await readFile('public/workspace-sw.js','utf8'),{self,URL});
  let work;
  const waitUntil = promise => { work=promise; };
  handlers.get('push')({waitUntil,data:{json:()=>({title:'Payment received',body:'Foundations',notice:'n-1',tag:'vetella-push-x',link:'/workspace/purchases?item=o1'})}});
  await work;
  assert.equal(shown[0].data.badge,'/assets/vetella-push-badge.png');
  assert.equal(shown[0].data.icon,'/assets/vetella-push-mark.png');
  assert.equal(shown[0].data.image,'/assets/vetella-push-logo.png');
  for(const key of ['badge','icon','image']){
    const bytes=await readFile('public'+shown[0].data[key]);
    assert.equal(bytes.toString('ascii',1,4),'PNG');
  }
  assert.equal(shown[0].data.body,'Foundations');
  assert.deepEqual(badges,[1]);
  handlers.get('notificationclick')({waitUntil,notification:{...shown[0].data,close(){}}});
  await work;
  assert.equal(opened[0],'https://vetelladata.com/workspace/purchases?item=o1&pushed=n-1');
  const key = new Uint8Array([4,1,2]);
  handlers.get('pushsubscriptionchange')({waitUntil,oldSubscription:{options:{applicationServerKey:key}}});
  await work;
  assert.equal(subscribed[0].applicationServerKey,key);
  assert.equal(JSON.stringify(messages),'[{"type":"vetella-push-changed"}]');
});

test('separate incoming messages stay separate per phone and open the correct room without an inbox lookup',async()=>{
  const {flushChatAlerts}=await import('../server/web-push.mjs');
  const keys=webPush.generateVAPIDKeys();
  const vapid=pushConfig({VAPID_PRIVATE_KEY:keys.privateKey,VAPID_PUBLIC_KEY:keys.publicKey});
  const sent=[],reports=[];
  const targets=['a','b'].flatMap(deviceId=>['@community','@track:evaluation','task-1'].map((item,i)=>({
    id:'discussion:'+(i+1),deviceId,subscription,link:'/workspace/community?item='+item,tab:'community'
  })));
  let claims=0;
  const db=async(name,token,args)=>{
    assert.equal(token,'session');
    if(name==='workspace_owner_chat_alerts'){
      assert.deepEqual(args,{});
      return claims++===0?{more:true,targets:[...targets,targets[0]]}:{more:false,targets:[]};
    }
    assert.equal(name,'workspace_push_report');
    reports.push(args);
  };
  await flushChatAlerts(db,'session',{vapid,send:async(_,payload,options)=>{
    sent.push({message:JSON.parse(payload),options});
  }});
  assert.equal(sent.length,6);
  assert.equal(claims,2);
  assert.deepEqual(reports,[{retired_ids:[],sent_count:6,failed_count:0,opened_count:0}]);
  assert.equal(new Set(sent.map(s=>s.message.tag)).size,3);
  assert.deepEqual(sent.map(s=>s.message.link).sort(),targets.map(t=>t.link).sort());
  assert.ok(sent.every(s=>s.message.notice===undefined&&s.options.urgency==='high'));
});

test('direct messages are urgent and still open only the existing inbox thread',async()=>{
  const sent=[];
  const link='/workspace/notifications?item=thread-id';
  await deliverPush({id:'dm-1',subscription,tab:'profile',link},{send:async(_,payload,options)=>{
    sent.push({message:JSON.parse(payload),options});
  }});
  assert.equal(sent[0].options.urgency,'high');
  assert.equal(sent[0].message.link,link);
  assert.equal(sent[0].message.notice,'dm-1');
});
