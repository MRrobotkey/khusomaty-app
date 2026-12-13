// وسيط بيانات المنتجات: GET /db/<متجر> يجمع أقسام المتجر من Firebase (بدون فرع All المكرر) ويمررها مضغوطة من Cloudflare
// ويحتفظ بنسخة 10 دقائق (Firebase ما يضغط، وحد تنزيله المجاني 10GB بالشهر). ما يحلل الـJSON: يلصق الأجزاء كما هي.
const DB = 'https://proj-5252-default-rtdb.firebaseio.com/';
const TTL = 600;

const NOT_FOUND_HTML = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>الصفحة غير موجودة | خصوماتي SA</title><link rel="icon" href="/favicon.ico"><style>
:root{color-scheme:light dark}body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f4f6f5;color:#1f2d3a;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;text-align:center;padding:24px}
@media(prefers-color-scheme:dark){body{background:#12171c;color:#e8eef2}.box{background:#1b232b!important}a.s{background:#23303a!important;color:#e8eef2!important}}
.box{background:#fff;border-radius:20px;padding:34px 26px;max-width:420px;width:100%;box-shadow:0 4px 18px rgba(0,0,0,.12)}
.logo{font-size:34px;font-weight:900}.logo sup{font-size:13px;color:#1b7f46}.n{font-size:64px;font-weight:900;color:#1b7f46;margin:8px 0 0;line-height:1}
p{margin:10px 0 20px;line-height:1.8}a.b{display:block;background:#1b7f46;color:#fff;text-decoration:none;border-radius:12px;padding:13px;font-weight:700}
.l{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:14px}a.s{background:#eef2f0;color:#1f2d3a;text-decoration:none;border-radius:10px;padding:8px 12px;font-size:14px}
</style></head><body><div class="box"><div class="logo">خصوماتي<sup>SA</sup></div><div class="n">404</div><p>هذي الصفحة غير موجودة أو انتقلت لمكان ثاني.<br>ارجع للرئيسية وشوف أحدث العروض والخصومات.</p><a class="b" href="/">الرئيسية</a><div class="l"><a class="s" href="/perfumes">العطور</a><a class="s" href="/clothing">الملابس</a><a class="s" href="/shoes">الأحذية</a><a class="s" href="/kitchen">المطبخ</a><a class="s" href="/electronics">الإلكترونيات</a><a class="s" href="/beauty">العناية والجمال</a></div></div></body></html>`;


export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const m = url.pathname.match(/^\/db\/([a-z0-9_]{2,40})$/);
    if (!m || req.method !== 'GET') {
      // أي رابط غير موجود: صفحة 404 بشعار الموقع (بدل نص عادي)
      if (req.method === 'GET' || req.method === 'HEAD') return new Response(req.method === 'HEAD' ? null : NOT_FOUND_HTML, { status: 404, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
      return new Response('not found', { status: 404 });
    }
    const store = m[1];
    const root = (store === 'noon' || store === 'amazon') ? store : 'shops/' + store;

    const key = new Request(url.origin + url.pathname);
    const hit = await caches.default.match(key);
    if (hit) return hit;

    const head = await fetch(DB + root + '.json?shallow=true');
    if (!head.ok) return new Response('upstream ' + head.status, { status: 502 });
    const names = Object.keys((await head.json()) || {}).filter(k => k !== 'All' && k !== 'last_update');
    const parts = await Promise.all(names.map(n => fetch(DB + root + '/' + encodeURIComponent(n) + '.json')));
    if (parts.some(p => !p.ok)) return new Response('upstream error', { status: 502 });

    const { readable, writable } = new TransformStream();
    const text = new TextEncoder();
    const write = async s => { const w = writable.getWriter(); await w.write(text.encode(s)); w.releaseLock(); };
    ctx.waitUntil((async () => {
      await write('{');
      for (let i = 0; i < parts.length; i++) {
        await write((i ? ',' : '') + JSON.stringify(names[i]) + ':');
        await parts[i].body.pipeTo(writable, { preventClose: true });
      }
      await write('}');
      await writable.close();
    })());

    const res = new Response(readable, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=' + TTL } });
    ctx.waitUntil(caches.default.put(key, res.clone()));
    return res;
  }
};
