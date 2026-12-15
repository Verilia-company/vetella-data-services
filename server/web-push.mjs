import { createHash, ECDH } from 'node:crypto';
import webPush from 'web-push';

const providers = new Set([
  'fcm.googleapis.com', 'updates.push.services.mozilla.com', 'push.services.mozilla.com', 'web.push.apple.com'
]);

export function pushEndpoint(value) {
  if (typeof value !== 'string' || value.length > 1500 || !/^https:\/\//.test(value) || /[\s\\]/.test(value)) return null;
  const url = URL.parse(value);
  if (!url || url.username || url.password || url.port || url.hash || url.pathname === '/') return null;
  if (!providers.has(url.hostname) && !/^[a-z0-9-]+\.(?:push\.apple\.com|notify\.windows\.com)$/.test(url.hostname)) return null;
  return url.href;
}

function keyBytes(value, size) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  const bytes = Buffer.from(value, 'base64url');
  return bytes.length === size && bytes.toString('base64url') === value ? bytes : null;
}

export function subscriptionKeys(keys) {
  const publicKey = keyBytes(keys?.p256dh, 65);
  if (!keyBytes(keys?.auth, 16) || publicKey?.[0] !== 4) return null;
  try {
    ECDH.convertKey(publicKey, 'prime256v1');
    return { p256dh: keys.p256dh, auth: keys.auth };
  } catch { return null; }
}

export function pushConfig(env = process.env) {
  const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey } = env;
  if (!keyBytes(publicKey, 65) || !keyBytes(privateKey, 32)) return null;
  return { publicKey, privateKey, subject: 'mailto:info@vetella.tech' };
}

function workspaceLink(value) {
  if (typeof value !== 'string' || !value.startsWith('/workspace/')) return '/workspace/notifications';
  const url = URL.parse(value, 'https://vetelladata.com');
  return url?.origin === 'https://vetelladata.com' && /^\/workspace\/[a-z-]+$/.test(url.pathname)
    ? url.pathname + url.search
    : '/workspace/notifications';
}

export async function deliverPush({ id, subscription, title, link, test = false }, { vapid, send = webPush.sendNotification.bind(webPush) }) {
  const endpoint = pushEndpoint(subscription?.endpoint);
  const keys = subscriptionKeys(subscription?.keys);
  if (!endpoint || !keys) return 'expired';
  const topic = createHash('sha256').update(id).digest('base64url').slice(0, 32);
  const payload = JSON.stringify({
    title: test ? 'Vetella test notification' : (title || 'Vetella Workspace').slice(0, 100),
    body: test ? 'Browser notifications are working on this device.' : 'Open Vetella Workspace to view the update.',
    link: workspaceLink(link),
    tag: 'vetella-push-' + topic
  });
  try {
    await send({ endpoint, keys }, payload, { vapidDetails: vapid, TTL: 3600, timeout: 3500, topic });
    return 'sent';
  } catch (error) {
    if (error.statusCode === 404 || error.statusCode === 410) return 'expired';
    console.warn('Browser push delivery failed', Number(error.statusCode) || 'network');
    return 'failed';
  }
}

export function queuePush(waitUntil, database, token, ids) {
  const vapid = pushConfig();
  if (!vapid || !ids.length) return;
  waitUntil((async () => {
    const targets = await database('workspace_push_targets', token, { notice_ids: ids });
    for (let index = 0; index < targets.length; index += 16) {
      await Promise.allSettled(targets.slice(index, index + 16).map(async target => {
        if (await deliverPush(target, { vapid }) === 'expired') {
          await database('workspace_push_retire', token, { device_id: target.deviceId });
        }
      }));
    }
  })().catch(() => console.warn('Workspace browser push could not be queued.')));
}
