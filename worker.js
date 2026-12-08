// وسيط بيانات المنتجات: GET /db/<متجر> يجمع أقسام المتجر من Firebase (بدون فرع All المكرر) ويمررها مضغوطة من Cloudflare
// ويحتفظ بنسخة 10 دقائق (Firebase ما يضغط، وحد تنزيله المجاني 10GB بالشهر). ما يحلل الـJSON: يلصق الأجزاء كما هي.
const DB = 'https://proj-5252-default-rtdb.firebaseio.com/';
const TTL = 600;

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const m = url.pathname.match(/^\/db\/([a-z0-9_]{2,40})$/);
    if (!m || req.method !== 'GET') return new Response('not found', { status: 404 });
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
