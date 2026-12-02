const V="shorouk-inv-v20";const FILES=["./","./index.html","./manifest.json","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./apple-touch-icon.png","./favicon.png","./fb.js","./fb-config.js"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(V).then(c=>Promise.all(FILES.map(f=>fetch(new Request(f,{cache:"reload"})).then(r=>{if(!r.ok)throw 0;return c.put(f,r)})))).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",e=>{const q=e.request;if(q.method!=="GET")return;
 const u=new URL(q.url);const shell=q.mode==="navigate"||u.pathname.endsWith("/index.html")||u.pathname.endsWith("/fb-config.js")||u.pathname.endsWith("/");
 if(shell){e.respondWith(fetch(q,{cache:"no-cache"}).then(res=>{if(res.ok){const cp=res.clone();caches.open(V).then(c=>{c.put("./index.html",cp.clone());c.put("./",cp)})}return res}).catch(()=>caches.match("./index.html")));return}
 e.respondWith(caches.match(q,{ignoreSearch:true}).then(r=>r||fetch(q).then(res=>{if(res.ok){const cp=res.clone();caches.open(V).then(c=>c.put(q,cp))}return res}).catch(()=>caches.match("./index.html"))))});
