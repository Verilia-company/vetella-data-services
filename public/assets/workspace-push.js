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

export async function releaseBrowserPush(api) {
  if (!('serviceWorker' in navigator)) return;
  const worker = await navigator.serviceWorker.getRegistration('/');
  const subscription = await worker?.pushManager?.getSubscription();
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
