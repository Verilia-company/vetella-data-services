import { getSession } from './contributor-state.js';

const controls = '<section class="workspace-inbox" aria-label="Browser notifications" data-browser-push>'+
  '<strong>Browser notifications</strong>'+
  '<p class="inbox-status" role="status">Checking this device…</p>'+
  '<div class="inbox-tools"><button type="button" data-push-toggle hidden></button>'+
  '<button type="button" data-push-test hidden>Send a test</button></div></section>';

export const pushMarkup = () => controls;

function keyArray(key) {
  const encoded = key.replaceAll('-', '+').replaceAll('_', '/');
  return Uint8Array.from(atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, '=')), character => character.charCodeAt(0));
}

function usesKey(subscription, key) {
  const current = subscription?.options.applicationServerKey;
  return current && new Uint8Array(current).join() === key.join();
}

const syncKey = 'vetella.push.sync', askKey = 'vetella.push.ask', offKey = 'vetella.push.off';
const week = 7 * 864e5;
const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const write = (key, value) => { try { value == null ? localStorage.removeItem(key) : localStorage.setItem(key, JSON.stringify(value)); } catch {} };
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const apple = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) || navigator.platform==='MacIntel' && navigator.maxTouchPoints>1;

async function save(api, subscription, email) {
  await api('browser-push', { operation:'enable', ...subscription.toJSON() });
  write(syncKey, { email, endpoint:subscription.endpoint, at:Date.now() });
  write(offKey, null);
}

async function subscribe(worker, api) {
  const configured = await api('browser-push', { operation:'status', endpoint:null });
  if (!configured.configured) throw Error('Browser notifications are temporarily unavailable.');
  const key = keyArray(configured.publicKey);
  let subscription = await worker.pushManager.getSubscription();
  if (subscription && !usesKey(subscription, key)) { await subscription.unsubscribe(); subscription = null; }
  return subscription ?? worker.pushManager.subscribe({ userVisibleOnly:true, applicationServerKey:key });
}

// Runs each time the workspace opens: keeps this device's subscription saved, without asking anything.
export async function syncBrowserPush(api, email, { force = false } = {}) {
  if (!email || !pushSupported() || Notification.permission !== 'granted' || read(offKey) === email) return;
  const worker = await navigator.serviceWorker.getRegistration('/') ?? await navigator.serviceWorker.register('/workspace-sw.js');
  const current = await worker.pushManager.getSubscription();
  const saved = read(syncKey);
  if (!force && current && saved?.email === email && saved.endpoint === current.endpoint && Date.now() - saved.at < week) return;
  // subscribe() also replaces a subscription made with an older server key.
  await save(api, await subscribe(worker, api), email);
}

export function watchBrowserPush(api, email) {
  if (!pushSupported()) return;
  navigator.serviceWorker.addEventListener('message', event => {
    if (event.data?.type === 'vetella-push-changed') void syncBrowserPush(api, email, { force:true }).catch(() => {});
  });
}

const reasons = {
  payment: 'Vetella can tell you the moment your payment goes through and your course is ready, even if you close the app.',
  submission: 'Vetella can tell you when your submission is reviewed or paid, even when the app is closed.',
  application: 'Vetella can tell you when your task application is reviewed, even when the app is closed.',
  admin: 'Get alerts for new orders, submissions, assessments and messages, even when the app is closed.',
  start: 'Get alerts for new tasks, reviews, payouts and course updates, even when the app is closed.'
};

let asking = false;
function sheetStyles() {
  if (document.querySelector('link[data-push-ask]')) return Promise.resolve();
  const link = Object.assign(document.createElement('link'), { rel:'stylesheet', href:'/assets/push-ask.css' });
  link.dataset.pushAsk = '';
  const loaded = new Promise(resolve => { link.onload = link.onerror = resolve; });
  document.head.append(link);
  return loaded;
}
// A request styled like the phone's own permission dialog. Allow opens the browser's real prompt.
export async function offerBrowserPush(api, email, reason = 'start') {
  if (asking || !email || !pushSupported() || Notification.permission !== 'default' || read(offKey) === email) return;
  const ask = read(askKey) ?? { count:0, until:0 };
  const contextual = reason !== 'start' && reason !== 'admin';
  if (Date.now() < (contextual ? Math.min(ask.until, (ask.at ?? 0) + 864e5) : ask.until) || ask.count >= 4) return;
  asking = true;
  try {
    while (document.querySelector('dialog[open]')) await new Promise(resolve =>
      document.querySelector('dialog[open]').addEventListener('close', resolve, { once:true }));
    await sheetStyles();
    const message = reasons[reason] ?? reasons.start;
    const ios = apple();
    const sheet = document.createElement('dialog');
    sheet.className = 'push-ask ' + (ios ? 'ios' : 'android');
    sheet.setAttribute('aria-labelledby', 'push-ask-title');
    sheet.setAttribute('aria-describedby', 'push-ask-message');
    sheet.innerHTML = '<div class="push-ask-body" tabindex="-1" autofocus><img src="/assets/workspace-192.png" alt="" width="52" height="52">' +
      '<h2 id="push-ask-title"></h2><p id="push-ask-message"></p></div>' +
      '<div class="push-ask-actions">' + (ios
        ? '<button type="button" data-later>Not Now</button><button type="button" data-allow>Allow</button>'
        : '<button type="button" data-allow>Allow</button><button type="button" data-later>Not now</button>') + '</div>';
    sheet.querySelector('h2').textContent = ios ? '“Vetella” Would Like to Send You Notifications' : 'Allow Vetella to send you notifications?';
    sheet.querySelector('p').textContent = message;
    document.body.append(sheet);
    const snooze = () => {
      const count = ask.count + 1;
      write(askKey, { count, at:Date.now(), until:Date.now() + [3, 14, 45, 90][Math.min(count - 1, 3)] * 864e5 });
    };
    // Ask the browser inside the tap itself: Safari and Chrome only show the prompt during a user gesture.
    const choice = await new Promise(resolve => {
      sheet.querySelector('[data-later]').onclick = () => resolve('later');
      sheet.querySelector('[data-allow]').onclick = () => resolve(Notification.requestPermission());
      sheet.addEventListener('cancel', () => resolve('later'), { once:true });
      sheet.showModal();
    });
    if (choice === 'later') { snooze(); sheet.close(); return; }
    sheet.inert = true;
    try {
      const permission = await choice;
      if (permission !== 'granted') { snooze(); return; }
      const worker = await navigator.serviceWorker.register('/workspace-sw.js');
      const ready = worker.active ? worker : await navigator.serviceWorker.ready;
      await save(api, await subscribe(ready, api), email);
      write(askKey, null);
    } catch { snooze(); }
    finally { sheet.close(); }
  } finally { asking = false; }
}

// Opened from a push: mark that notice read and count the open.
export function consumePushOpen(api) {
  const url = new URL(location.href);
  const notice = url.searchParams.get('pushed');
  if (!notice) return;
  url.searchParams.delete('pushed');
  history.replaceState(history.state, '', url);
  if (/^[A-Za-z0-9:._-]{1,120}$/.test(notice)) void api('notification-read', { id:notice, push:true }).catch(() => {});
}

export function showAppBadge(count) {
  if (!('setAppBadge' in navigator)) return;
  void (count > 0 ? navigator.setAppBadge(count) : navigator.clearAppBadge()).catch(() => {});
}

export async function releaseBrowserPush(api) {
  if (!('serviceWorker' in navigator)) return;
  const worker = await navigator.serviceWorker.getRegistration('/');
  const subscription = await worker?.pushManager?.getSubscription();
  write(syncKey, null);
  showAppBadge(0);
  const release = subscription ? [
    subscription.unsubscribe(), api('browser-push', { operation:'disable', endpoint:subscription.endpoint })
  ] : [];
  if (worker?.getNotifications) {
    release.push(worker.getNotifications().then(notices => {
      for (const notice of notices) if (notice.tag.startsWith('vetella-push-')) notice.close();
    }));
  }
  await Promise.allSettled(release);
}

export async function openBrowserPush(panel, api, onEnabled) {
  if (!panel) return;
  const status = panel.querySelector('[role=status]');
  const toggle = panel.querySelector('[data-push-toggle]');
  const test = panel.querySelector('[data-push-test]');
  const show = text => { status.textContent = text; };
  if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)) {
    show(/iPhone|iPad|iPod/i.test(navigator.userAgent) || navigator.platform==='MacIntel' && navigator.maxTouchPoints>1
      ? 'Add Vetella to your Home Screen, then enable notifications from the installed app.'
      : 'Browser notifications are unavailable on this device.');
    return;
  }

  let worker, subscription, key, enabled;
  const action = (operation, fields = {}) => api('browser-push', { operation, ...fields });
  const draw = () => {
    toggle.hidden = false;
    test.hidden = !enabled;
    toggle.textContent = enabled ? 'Turn off on this device' : 'Enable on this device';
    show(enabled ? 'This device can receive Vetella notifications.' :
      Notification.permission==='denied' ? 'Allow notifications for Vetella in your browser settings, then reopen this page.' :
        'Get workspace updates on this device, even when this tab is closed.');
    toggle.disabled = !enabled && Notification.permission==='denied';
    test.disabled = false;
  };

  try {
    worker = await navigator.serviceWorker.register('/workspace-sw.js');
    if (!worker.active) worker = await navigator.serviceWorker.ready;
    subscription = await worker.pushManager.getSubscription();
    const configured = await action('status', { endpoint:subscription?.endpoint ?? null });
    if (!configured.configured) { show('Browser notifications are temporarily unavailable.'); return; }
    key = keyArray(configured.publicKey);
    enabled = configured.enabled && Boolean(usesKey(subscription, key));
  } catch {
    show('Couldn’t check browser notifications. Reopen this page to retry.');
    return;
  }
  if (!panel.isConnected) return;
  draw();

  toggle.onclick = async () => {
    toggle.disabled = test.disabled = true;
    try {
      if (enabled) {
        await action('disable', { endpoint:subscription.endpoint });
        write(offKey, getSession()?.email ?? null);
        write(syncKey, null);
        enabled = false;
        await subscription.unsubscribe();
        subscription = null;
      } else {
        if (subscription && !usesKey(subscription, key)) {
          await subscription.unsubscribe();
          subscription = null;
        }
        subscription ??= await worker.pushManager.subscribe({ userVisibleOnly:true, applicationServerKey:key });
        await action('enable', subscription.toJSON());
        write(syncKey, { email:getSession()?.email, endpoint:subscription.endpoint, at:Date.now() });
        write(offKey, null);
        enabled = true;
        onEnabled?.();
      }
      draw();
    } catch (error) {
      draw();
      if (Notification.permission!=='denied')show(error.status ? error.message : 'Couldn’t change browser notifications. Try again.');
    }
  };

  test.onclick = async () => {
    toggle.disabled = test.disabled = true;
    try {
      await action('test', { endpoint:subscription.endpoint });
      show('Test sent. Check this device’s notifications.');
    } catch (error) {
      if (error.status===410) {
        enabled = false;
        await subscription.unsubscribe().catch(()=>{});
        subscription = null;
        draw();
      }
      show(error.status ? error.message : 'Couldn’t send a test. Try again.');
    } finally {
      toggle.disabled = test.disabled = false;
    }
  };
}
