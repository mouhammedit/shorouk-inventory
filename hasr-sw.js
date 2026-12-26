/* hasr-sw.js — service worker لتبويب «حصر وتحليل» فقط
   v48.69: التنقل بيتخدم من الكاش فورًا، والنسخة الجديدة بتتحمّل في الخلفية
   وبتخزن في نفس الكاش، ولما تخلص الـSW بيبعت رسالة للصفحة تعرض شريط «تحديث».
   مفيش reload تلقائي — القرار للمستخدم. لو مفيش كاش (أول فتح) بنجيب من الشبكة. */
const CACHE = "hasr-prod-v48.81"; /* VERALIGN */
const PAGE = "./index.html";
/* v48.78: المكتبات المفصولة — تتخزن وقت التثبيت عشان تشتغل أوفلاين */
const LIBS = ["./qr-lib.js", "./pdf-lib.js", "./xlsx-lib.js"];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll([PAGE].concat(LIBS)))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) =>
        Promise.all(
          ks.filter((k) =>
            (k.startsWith("hasr-") && k !== CACHE) || k.startsWith("shorouk-inv-"),
          ).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

const SCOPE_PATH = new URL(self.registration.scope).pathname;
const PAGE_PATH = SCOPE_PATH + "index.html";
const isOurPage = (p) => p === SCOPE_PATH || p === PAGE_PATH;

function sameBytes(a, b) {
  if (!a || !b) return false;
  if (a.byteLength !== b.byteLength) return false;
  const x = new Uint8Array(a), y = new Uint8Array(b);
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
  return true;
}

/* بنجيب النسخة اللي على السيرفر ونقارنها باللي في الكاش.
   لو مختلفة: بنخزنها ونبعت رسالة للصفحات. */
async function refresh(req, cache) {
  try {
    const res = await fetch(req, { cache: "no-store" });
    if (!res || !res.ok) return;
    const fresh = await res.arrayBuffer();
    const cur = await cache.match(PAGE, { ignoreSearch: true });
    const old = cur ? await cur.clone().arrayBuffer() : null;
    if (!old) return;                    /* أول مرة: مفيش نسخة قديمة → مفيش شريط */
    if (sameBytes(old, fresh)) return;
    await cache.put(
      PAGE,
      new Response(fresh, { headers: { "Content-Type": "text/html; charset=utf-8" } }),
    );
    let ver = "";
    try {
      const head = new TextDecoder().decode(new Uint8Array(fresh).slice(0, 400000));
      const m = head.match(/v4\d\.\d+[-\w.]*/);
      if (m) ver = m[0];
    } catch (e) {}
    const cs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    cs.forEach((c) => c.postMessage({ type: "hasr-update", ver: ver }));
  } catch (e) {}
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (req.mode !== "navigate" || !isOurPage(url.pathname)) return;

  const cacheP = caches.open(CACHE);
  const hitP = cacheP.then((c) => c.match(PAGE, { ignoreSearch: true }));

  /* التحديث في الخلفية مضمون إن الـSW ما يتقفلش قبل ما يخلص */
  e.waitUntil(
    Promise.all([cacheP, hitP]).then(([c, hit]) => (hit ? refresh(req, c) : null)),
  );

  e.respondWith(
    hitP.then((hit) => {
      if (hit) return hit;                       /* فوري من الكاش */
      return fetch(req).then((res) => {          /* أول فتح: من الشبكة */
        if (res && res.ok) {
          const copy = res.clone();
          cacheP.then((c) => c.put(PAGE, copy)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match(PAGE, { ignoreSearch: true }).then((p) => p || Response.error()));
    }),
  );
});
