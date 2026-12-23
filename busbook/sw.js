const name='busbook-v2'
self.oninstall=e=>e.waitUntil(caches.open(name).then(c=>c.addAll(['./','./app.js?v=2','./icon.png','./app.webmanifest'])))
self.onfetch=e=>{if(e.request.url.startsWith(self.registration.scope)&&e.request.method==='GET')e.respondWith(fetch(e.request).catch(()=>caches.open(name).then(c=>c.match(e.request))))}
