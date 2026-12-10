// Service Worker: يخزن هيكل التطبيق فقط. بيانات Firebase دائماً من الشبكة.
const CACHE = 'khusoomati-v81';
const SHELL = [
  './', './index.html', './privacy.html', './styles.css?v=46', './foryou.js?v=5', './notifications.js?v=4', './account.js?v=4', './script.js?v=79', './info.js?v=1',
  './manifest.json', './icons/icon-192.png?v=2', './icons/icon-512.png?v=2'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== 'khz-data').map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;            // Firebase/CDN/صور المتاجر: بدون تدخل
  if (url.pathname.startsWith('/db/')) return;           // بيانات المنتجات: التطبيق يحفظها بنفسه
  if (url.pathname.endsWith('/admin.html') || url.pathname.endsWith('/admin.js')) return; // لوحة الأدمن لا تُخزن

  // الصفحات: الشبكة أولاً، وإن فشلت (بدون إنترنت) من الكاش
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy));
        return res;
      }).catch(() => caches.match(req).then(r => r || caches.match('./index.html')))
    );
    return;
  }

  // باقي الملفات: الشبكة أولاً (يرى المستخدم آخر نسخة فوراً)، والكاش فقط عند انقطاع الإنترنت
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req))
  );
});
