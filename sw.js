const V='ct-v1';
const FILES=['./','index.html','manifest.json','css/style.css','js/app.js','js/store.js','js/schema.js','js/tape-data.js','js/standards.js','js/sync.js','js/devices.js','js/charts.js','js/report.js','icons/icon.svg','icons/icon-192.png','icons/icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return; // GitHub API & CDN tidak di-cache
  e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(V).then(x=>x.put(e.request,c));return r}).catch(()=>caches.match(e.request).then(r=>r||caches.match('index.html'))));
});
self.addEventListener('sync',e=>{if(e.tag==='ct-sync')e.waitUntil(self.clients.matchAll().then(cs=>cs.forEach(c=>c.postMessage('sync'))))});
