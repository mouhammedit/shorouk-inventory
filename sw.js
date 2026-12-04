const V="shorouk-inv-v33";
const FILES=["./","./index.html","./manifest.json","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./apple-touch-icon.png","./favicon.png","./fb.js","./fb-config.js"];
const NET=["index.html","fb.js","fb-config.js"];
const SCOPE=new URL("./",self.location.href).pathname;
function rel(u){const p=u.pathname;if(p.indexOf(SCOPE)===0)return p.slice(SCOPE.length);return p.replace(/^\/+/,"")}
function put(c,k,res){try{c.put(k,res)}catch(e){}}
self.addEventListener("install",e=>{e.waitUntil(caches.open(V).then(c=>Promise.all(FILES.map(f=>fetch(new Request(f,{cache:"reload"})).then(r=>{if(!r.ok)throw 0;return c.put(f,r)})))).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",e=>{const q=e.request;if(q.method!=="GET")return;const u=new URL(q.url);if(u.origin!==self.location.origin)return;
 const nav=q.mode==="navigate",r0=rel(u);
 if(nav||r0===""||NET.indexOf(r0)>=0){
  e.respondWith(fetch(new Request(q.url,{cache:"no-cache"})).then(res=>{if(res.ok){caches.open(V).then(c=>{put(c,"./"+r0,res.clone());if(nav||r0===""){put(c,"./index.html",res.clone());put(c,"./",res.clone())}})}return res})
   .catch(()=>caches.match(nav||r0===""?"./index.html":"./"+r0,{ignoreSearch:true}).then(x=>x||caches.match("./index.html",{ignoreSearch:true}))));
  return}
 e.respondWith(caches.match(q,{ignoreSearch:true}).then(x=>x||fetch(q).then(res=>{if(res.ok)caches.open(V).then(c=>put(c,q,res.clone()));return res}).catch(()=>caches.match("./index.html",{ignoreSearch:true}))))});
