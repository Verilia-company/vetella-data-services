self.addEventListener('activate',event=>{
  if(self.registration.navigationPreload)event.waitUntil(self.registration.navigationPreload.enable());
});
self.addEventListener('fetch',event=>{
  if(event.request.mode!=='navigate')return;
  const url=new URL(event.request.url);
  if(url.origin!==self.location.origin || !/^\/(?:workspace|mobile|(?:admin|client|contributor)-portal)(?:\/|$)/.test(url.pathname))return;
  event.respondWith((async()=>await event.preloadResponse || await fetch(event.request))().catch(()=>new Response(
    '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Vetella Workspace</title><main><h1>You’re offline</h1><p>Reconnect to open your workspace.</p><a href="/workspace">Try again</a></main>',
    {status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}}
  )));
});

self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));

function pushDestination(path, notice) {
  try {
    const url = new URL(path, self.location.origin);
    if (url.origin === self.location.origin && /^\/workspace\/[a-z-]+$/.test(url.pathname)) {
      if (typeof notice === 'string' && /^[A-Za-z0-9:._-]{1,120}$/.test(notice)) url.searchParams.set('pushed', notice);
      return url.href;
    }
  } catch {}
  return new URL('/workspace/notifications',self.location.origin).href;
}

// The installed app icon shows how many Vetella notifications are waiting on this device.
async function updateBadge() {
  const badge = self.navigator?.setAppBadge;
  if (!badge || !self.registration.getNotifications) return;
  const waiting = (await self.registration.getNotifications())
    .filter(notice => notice.tag?.startsWith('vetella-push-')).length;
  await (waiting ? self.navigator.setAppBadge(waiting) : self.navigator.clearAppBadge?.());
}

self.addEventListener('push',event=>{
  let payload;
  try { payload = event.data?.json(); } catch {}
  event.waitUntil((async()=>{
    await self.registration.showNotification(payload?.title || 'Vetella Workspace',{
      body:payload?.body || 'You have a new workspace notification.',
      tag:payload?.tag,
      icon:'/assets/vetella-push-mark.png',
      badge:'/assets/vetella-push-badge.png',
      image:'/assets/vetella-push-logo.png',
      data:{ link:pushDestination(payload?.link, payload?.notice) }
    });
    await updateBadge().catch(()=>{});
  })());
});

self.addEventListener('notificationclick',event=>{
  event.notification.close();
  event.waitUntil((async()=>{
    await updateBadge().catch(()=>{});
    const link = pushDestination(event.notification.data?.link);
    const windows = await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const open = windows.find(client=>client.url===link);
    if (open) return open.focus();
    const workspace = windows.find(client=>new URL(client.url).origin===self.location.origin &&
      /^\/workspace(?:[/?#]|$)/.test(client.url.slice(self.location.origin.length)));
    if (workspace) {
      const navigated = await workspace.navigate(link).catch(()=>null);
      if (navigated) return navigated.focus();
    }
    return self.clients.openWindow(link);
  })());
});

self.addEventListener('notificationclose',event=>event.waitUntil(updateBadge().catch(()=>{})));

// Browsers occasionally replace a subscription. Subscribe again with the same server key, then let any
// open workspace page save it; otherwise the workspace saves it the next time it opens.
self.addEventListener('pushsubscriptionchange',event=>{
  event.waitUntil((async()=>{
    const key = event.oldSubscription?.options?.applicationServerKey;
    if (!event.newSubscription && key) {
      await self.registration.pushManager.subscribe({ userVisibleOnly:true, applicationServerKey:key }).catch(()=>null);
    }
    for (const client of await self.clients.matchAll({type:'window',includeUncontrolled:true}))
      client.postMessage({ type:'vetella-push-changed' });
  })());
});
