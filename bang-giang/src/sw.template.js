/* Service worker NoteRenderer: lưu toàn bộ ứng dụng để dùng khi không có mạng. */
const VERSION = __VERSION__;
const PRECACHE = __PRECACHE__;
const BASE = new URL('./', self.location).href;
const APP_CACHE = 'nr-app-' + VERSION;
const FONT_CACHE = 'nr-fonts-v1';
const FONT_CSS = __FONT_CSS__;

/** Lưu sẵn phông Google (bộ chữ Latin + tiếng Việt) – không bắt buộc, lỗi thì bỏ qua */
async function cacheFonts() {
  if (!FONT_CSS) return;
  try {
    const c = await caches.open(FONT_CACHE);
    let res = await c.match(FONT_CSS);
    if (!res) {
      res = await fetch(FONT_CSS, { mode: 'cors', credentials: 'omit' });
      if (!res.ok) return;
      await c.put(FONT_CSS, res.clone());
    }
    const css = await res.text();
    const urls = [];
    const re = /\/\*\s*(latin|vietnamese)\s*\*\/[^}]*?url\((https:[^)]+)\)/g;
    let m;
    while ((m = re.exec(css))) urls.push(m[2]);
    await Promise.all(urls.map(async (u) => {
      if (await c.match(u)) return;
      const r = await fetch(u, { mode: 'cors', credentials: 'omit' });
      if (r.ok) await c.put(u, r);
    }));
  } catch (e) { /* không có mạng: thử lại lần sau */ }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(APP_CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting())
  );
  cacheFonts();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith('nr-app-') && k !== APP_CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim()).then(() => { cacheFonts(); })
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Font Google: lưu lại lần đầu, sau đó dùng offline
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.open(FONT_CACHE).then(async (c) => {
        const hit = await c.match(req);
        if (hit) return hit;
        try {
          const res = await fetch(req);
          if (res.ok || res.type === 'opaque') c.put(req, res.clone());
          return res;
        } catch (e) {
          return new Response('', { status: 504 });
        }
      })
    );
    return;
  }

  if (url.origin !== self.location.origin) return;
  // máy chủ AI / API: luôn đi thẳng ra mạng, không lưu đệm
  if (url.pathname.startsWith('/api/')) return;

  // Điều hướng trang: trả index.html từ bộ nhớ đệm (chạy offline)
  if (req.mode === 'navigate') {
    event.respondWith(
      caches.match(BASE, { cacheName: APP_CACHE }).then((hit) => hit || fetch(req))
    );
    return;
  }

  // Tài nguyên pdf.js không tải trước (CMap): lưu lại khi dùng lần đầu
  if (url.href.startsWith(BASE + 'pdfjs/')) {
    event.respondWith(
      caches.open(FONT_CACHE).then(async (c) => {
        const hit = (await caches.match(req, { cacheName: APP_CACHE })) || (await c.match(req));
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) c.put(req, res.clone());
        return res;
      })
    );
    return;
  }

  event.respondWith(
    caches.match(req, { cacheName: APP_CACHE }).then((hit) => hit || fetch(req))
  );
});
