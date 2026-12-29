const APP="qaher-app-2.3.0", FILES=["./","index.html","leaflet.css","leaflet.js","core.js","web.js","app.js","sync.js","search.js","manifest.webmanifest","icon-180.png","icon-512.png"];
self.addEventListener("install",e=>{ self.skipWaiting(); e.waitUntil(caches.open(APP).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:"reload"}))))); });
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith("qaher-app-")&&x!==APP).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
const TILE=/^https:\/\/(tiles\.maps\.eox\.at|tile\.openstreetmap\.org|a\.tile\.opentopomap\.org)\//;
self.addEventListener("fetch",e=>{ const u=e.request.url; if(e.request.method!=="GET") return;
  if(TILE.test(u)) return e.respondWith((async()=>{ const hit=await caches.match(u); if(hit) return hit; const r=await fetch(e.request); if(r.ok){ const c=await caches.open("qaher-view"); c.put(u,r.clone()).then(async()=>{ if(Math.random()<.02){ const k=await c.keys(); for(let i=0;i<k.length-4000;i++) c.delete(k[i]); } }).catch(()=>{}); } return r; })());
  if(u.startsWith(self.registration.scope)) e.respondWith(caches.open(APP).then(c=>c.match(e.request,{ignoreSearch:true})).then(h=>h||fetch(e.request))); });
