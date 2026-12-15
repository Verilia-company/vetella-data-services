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

function pushDestination(path) {
  try {
    const url = new URL(path, self.location.origin);
    if (url.origin === self.location.origin && /^\/workspace\/[a-z-]+$/.test(url.pathname)) return url.href;
  } catch {}
  return new URL('/workspace/notifications',self.location.origin).href;
}

self.addEventListener('push',event=>{
  let payload;
  try { payload = event.data?.json(); } catch {}
  event.waitUntil(self.registration.showNotification(payload?.title || 'Vetella Workspace',{
    body:payload?.body || 'You have a new workspace notification.',
    tag:payload?.tag,
    icon:'/assets/workspace-192.png',
    badge:'/assets/workspace-192.png',
    data:{ link:pushDestination(payload?.link) }
  }));
});

self.addEventListener('notificationclick',event=>{
  event.notification.close();
  event.waitUntil((async()=>{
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
