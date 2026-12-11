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
