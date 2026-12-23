const version='lifeos-shell-8'
const home=new URL('./',self.location).href
const files=['./','./app.webmanifest','./icon.png','./small.png'].map(p=>new URL(p,home).href)
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(files)).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('lifeos-shell-')&&key!==version)await caches.delete(key)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url)
 if(e.request.method!=='GET'||u.origin!==self.location.origin)return
 const key=e.request.mode==='navigate'&&['/lifeos/','/lifeos/index.html'].includes(u.pathname)?home:u.href
 if(!files.includes(key))return
 e.respondWith((async()=>{
  const c=await caches.open(version)
  try{
   const r=await fetch(e.request)
   if(r.ok&&!r.redirected){await c.put(key,r.clone());return r}
   return (await c.match(key))||r
  }catch{return (await c.match(key))||Response.error()}
 })())
})
