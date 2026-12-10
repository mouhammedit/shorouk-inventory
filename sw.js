const V="shorouk-inv-v47.11";
const FILES=["./","./index.html","./manifest.json","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./apple-touch-icon.png","./favicon.png","./fb.js","./fb-config.js"];
const NET=["index.html","fb.js","fb-config.js"];
const SCOPE=new URL("./",self.location.href).pathname;
function rel(u){const p=u.pathname;if(p.indexOf(SCOPE)===0)return p.slice(SCOPE.length);return p.replace(/^\/+/,"")}
function put(c,k,res){try{c.put(k,res)}catch(e){}}
/* install: أي ملف مش موجود ميوقفش التثبيت */
self.addEventListener("install",e=>{e.waitUntil(caches.open(V).then(c=>Promise.all(FILES.map(f=>fetch(new Request(f,{cache:"reload"})).then(r=>{if(r.ok)return c.put(f,r)}).catch(()=>{})))).then(()=>self.skipWaiting()).catch(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()).catch(()=>{}))});
function fromCache(key){return caches.match(key,{ignoreSearch:true}).then(h=>h||caches.match("./index.html",{ignoreSearch:true})).catch(()=>undefined)}
self.addEventListener("fetch",e=>{
 const q=e.request;
 try{
  if(q.method!=="GET")return;
  const u=new URL(q.url);
  if(u.origin!==self.location.origin)return;
  const nav=q.mode==="navigate",r0=rel(u),key=nav||r0===""?"./index.html":"./"+r0;
  if(nav||r0===""||NET.indexOf(r0)>=0){
   /* network-first بسيط مع مهلة، وأي فشل بيرجع للكاش — وعمره ما يرجّع فراغ */
   e.respondWith(new Promise(done=>{
     let fin=false;
     const ok=r=>{if(fin)return;fin=true;done(r)};
     const cacheIt=res=>{try{const a=res.clone(),b=res.clone(),c2=res.clone();caches.open(V).then(cc=>{put(cc,"./"+r0,a);if(nav||r0===""){put(cc,"./index.html",b);put(cc,"./",c2)}}).catch(()=>{})}catch(x){}};
     const fallback=()=>{fromCache(key).then(r=>{if(r)return ok(r);ok(new Response("",{status:504,statusText:"offline"}))})};
     const tm=setTimeout(fallback,3500);
     fetch(q).then(res=>{clearTimeout(tm);if(res&&res.ok)cacheIt(res);ok(res)}).catch(()=>{clearTimeout(tm);fallback()});
   }));
   return}
  e.respondWith(caches.match(q,{ignoreSearch:true}).then(x=>x||fetch(q).then(res=>{if(res.ok)caches.open(V).then(c=>put(c,q,res.clone())).catch(()=>{});return res}).catch(()=>fromCache("./index.html"))).catch(()=>fromCache("./index.html")));
 }catch(err){
  /* لو أي حاجة رمت، نسيب المتصفح يجيب من الشبكة */
 }
});
