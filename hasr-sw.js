/* hasr-sw.js — service worker لتبويب «حصر وتحليل» فقط
   بيخزّن الصفحة نفسها (وكل اللي بتطلبه من نفس الأصل) عشان التبويب يفتح أوفلاين.
   مستقل تماماً عن أي SW تاني في المشروع. */
const CACHE = "hasr-prod-v48.03"; /* VERALIGN */
const PAGE = "./index.html";

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll([PAGE]))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      /* بنمسح كاشات الحصر بس (hasr-*) — أي كاش تاني على نفس الأصل
         (زي كاش نسخة الجرد cyclecount-live-v1) بيفضل في حاله. */
      .then((ks) =>
        Promise.all(
          ks.filter((k) =>
            /* كاشاتنا القديمة + كاشات النسخة القديمة من التطبيق (shorouk-inv-*) اللي كانت بتتحكم في نفس المسار.
               كاش نسخة الجرد الشغالة (cyclecount-live-*) بيفضل زي ما هو عن قصد. */
            (k.startsWith("hasr-") && k !== CACHE) || k.startsWith("shorouk-inv-"),
          ).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

/* بنخدم صفحتنا بس — أي صفحة أو طلب تاني على نفس الأصل بيمشي على الشبكة عادي،
   فمفيش أي تدخّل في التابات التانية وهي أونلاين. */
const SCOPE_PATH = new URL(self.registration.scope).pathname;   /* "/" أو "/hasr/" */
const PAGE_PATH = SCOPE_PATH + "index.html";
const isOurPage = (p) => p === SCOPE_PATH || p === PAGE_PATH;

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  /* التنقل لصفحة تانية (أو أي طلب مش تبعنا) — مش شغلنا */
  if (req.mode !== "navigate" || !isOurPage(url.pathname)) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() =>
        caches
          .match(req, { ignoreSearch: true })
          .then((h) => h || caches.match(PAGE, { ignoreSearch: true }))
          .then((p) => p || Response.error()),
      ),
  );
});
