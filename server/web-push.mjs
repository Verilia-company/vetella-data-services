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

// How long a push service keeps an undelivered notice, and how urgently it wakes the phone.
const urgent = new Set(['purchases', 'orders', 'earnings', 'tasks', 'reviews', 'assessments', 'submissions']);
export function pushPriority({ id = '', tab = '' } = {}) {
  if (String(id).startsWith('discussion:') || tab === 'direct') return { TTL: 6 * 3600, urgency: 'high' };
  return urgent.has(tab) ? { TTL: 24 * 3600, urgency: 'high' } : { TTL: 12 * 3600, urgency: 'normal' };
}

const retryable = error => !error.statusCode || error.statusCode === 429 || error.statusCode >= 500;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

export async function deliverPush({ id, subscription, title, detail, link, tab, count = 1, test = false, chatOnly = false },
  { vapid, send = webPush.sendNotification.bind(webPush), pause = wait }) {
  const endpoint = pushEndpoint(subscription?.endpoint);
  const keys = subscriptionKeys(subscription?.keys);
  if (!endpoint || !keys) return 'expired';
  const topic = createHash('sha256').update(id).digest('base64url').slice(0, 32);
  const more = count > 1 ? (count === 2 ? 'And 1 more update.' : 'And ' + (count - 1) + ' more updates.') : '';
  const text = typeof detail === 'string' && detail.trim() ? detail.trim().slice(0, 140) : 'Open Vetella Workspace to view the update.';
  const payload = JSON.stringify({
    title: test ? 'Vetella test notification' : (title || 'Vetella Workspace').slice(0, 100),
    body: test ? 'Browser notifications are working on this device.' : count > 1 ? text + '\n' + more : text,
    link: count > 1 ? '/workspace/notifications' : workspaceLink(link),
    notice: count > 1 || test || chatOnly ? undefined : String(id).slice(0, 120),
    tag: 'vetella-push-' + topic
  });
  const { TTL, urgency } = test ? { TTL: 600, urgency: 'high' } : pushPriority({ id, tab: tab === 'profile' && link?.startsWith('/workspace/notifications?item=') ? 'direct' : tab });
  for (let attempt = 0; ; attempt++) {
    try {
      await send({ endpoint, keys }, payload, { vapidDetails: vapid, TTL, urgency, timeout: 3500, topic });
      return 'sent';
    } catch (error) {
      if (error.statusCode === 404 || error.statusCode === 410) return 'expired';
      if (attempt === 0 && retryable(error)) {
        const after = Number(error.headers?.['retry-after']);
        await pause(Number.isFinite(after) && after > 0 ? Math.min(after * 1000, 2000) : 1000);
        continue;
      }
      console.warn('Browser push delivery failed', Number(error.statusCode) || 'network');
      return 'failed';
    }
  }
}

// Several notices for the same device become one notification, so a single action never buzzes a phone twice.
export function groupTargets(targets) {
  const devices = new Map();
  for (const target of targets) {
    // Coalesce related activity notices, never two distinct chat messages.
    const key = String(target.id).startsWith('discussion:') ? target.deviceId + ':' + target.id : target.deviceId;
    const group = devices.get(key);
    if (group?.ids.includes(target.id)) continue;
    if (!group) devices.set(key, { ...target, count: 1, ids: [target.id] });
    else {
      group.count++;
      group.ids.push(target.id);
      if (pushPriority(target).urgency === 'high') group.tab = urgent.has(group.tab) ? group.tab : target.tab;
    }
  }
  return [...devices.values()].map(group => group.count > 1 ? { ...group, id: group.ids.sort().join('|') } : group);
}

// Delivers to every device, then records the outcome and removes expired devices in one call.
export async function deliverAll(targets, { vapid, report, send, pause }) {
  const outcome = { sent: 0, failed: 0, retired: [] };
  const groups = groupTargets(targets);
  for (let index = 0; index < groups.length; index += 16) {
    await Promise.allSettled(groups.slice(index, index + 16).map(async target => {
      const result = await deliverPush(target, { vapid, send, pause });
      if (result === 'expired') outcome.retired.push(target.deviceId);
      else outcome[result]++;
    }));
  }
  if (groups.length) await report({ retired: outcome.retired, sent: outcome.sent, failed: outcome.failed });
  return outcome;
}

const reporter = (database, token) => ({ retired, sent, failed }) =>
  database('workspace_push_report', token, { retired_ids: retired, sent_count: sent, failed_count: failed, opened_count: 0 });

export function queuePush(waitUntil, database, token, ids) {
  const vapid = pushConfig();
  if (!vapid || !ids.length) return;
  waitUntil((async () => {
    const targets = await database('workspace_push_targets', token, { notice_ids: ids });
    await deliverAll(targets, { vapid, report: reporter(database, token) });
  })().catch(() => console.warn('Workspace browser push could not be queued.')));
}

export function pushReporter(database, token) { return reporter(database, token); }

// The database checks room access, subscription ownership and existing reply
// delivery. No client-supplied room, recipient or body enters this worker.
export async function flushChatAlerts(database, token, options = {}) {
  const vapid = options.vapid ?? pushConfig();
  if (!vapid) return;
  try {
    for (let n = 0; n < 4; n++) {
      const { targets, more } = await database('workspace_owner_chat_alerts', token, {});
      await deliverAll(targets.map(t => ({ ...t, chatOnly: true })), {
        vapid, report: reporter(database, token), send: options.send, pause: options.pause
      });
      if (!more) break;
    }
  } catch {
    console.warn('Chat notification delivery unavailable.');
  }
}
