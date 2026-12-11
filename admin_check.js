// =====================================================================
// تبويب "الفحص": المنتجات اللي ما انفحصت اليوم أو فشل فحصها، وتراجعها بدل ما تفتح المنتجات كلها.
// - أمازون: يفحصه link_checker.py يومياً. المنتج يظهر هنا لو فشل (غير متوفر/رابط ميت) أو تأخر فحصه أكثر من 36 ساعة.
// - نون وغيره: ما ينفحص آلياً (حماية الموقع تمنع الأدوات الآلية)، فيظهر هنا لو مرّ عليه أكثر من 72 ساعة بدون فحص يدوي.
// (v2) كروت مثل الموقع + تعديل البيانات + مقارنة بالمتجر + مدة عرض يدوية + حذف.
// الإجراءات: «سليم» (يجدد عمره ويسجّل الفحص) / تحديث (فتح التعديل) / إخفاء / حذف.
// الحقول: checked_at, avail (ok|unavailable|dead), fail_count, hidden_reason (auto|manual)
// =====================================================================
const CHECK_WINDOW_H = { amazon: 36 };          // غير المذكور = 72 ساعة
const CHECK_LIFE_DAYS = { amazon: 14 };         // غير المذكور = 30 يوم
let checkSel = new Set();

function cWindow(p) { return (CHECK_WINDOW_H[p.store] || 72) * 3600000; }
function cLife(p) { return (CHECK_LIFE_DAYS[p.store] || 30) * 86400000; }
function cPaths(p) { return [`${SR(p.store)}/${p.main_category}/${p.sub_category}/${p.id}`, `${SR(p.store)}/All/${p.id}`]; }
function cKey(p) { return p.store + '|' + p.id; }
function cAgo(ts) {
    if (!ts) return 'ما انفحص';
    const h = Math.floor((Date.now() - Number(ts)) / 3600000);
    return h < 1 ? 'قبل أقل من ساعة' : h < 24 ? 'قبل ' + h + ' ساعة' : 'قبل ' + Math.floor(h / 24) + ' يوم';
}

// يرجع سبب الظهور بالقائمة، أو null لو المنتج سليم ومفحوص
function checkReason(p) {
    if (p.isHidden && p.hidden_reason !== 'auto') return null;     // مخفي يدوياً: خارج القائمة
    if (isExpired(p)) return { t: 'انتهت المدة وبحاجة للفحص', c: 'off', hard: true, exp: true };
    if (p.avail === 'dead') return { t: 'رابط ميت', c: 'off', hard: true };
    if (p.avail === 'unavailable') return { t: 'غير متوفر', c: 'off', hard: true };
    const last = Number(p.checked_at) || 0;
    if (!last) return { t: p.store === 'amazon' ? 'ما انفحص بعد' : 'يحتاج فحص يدوي', c: 'run' };
    if (Date.now() - last > cWindow(p)) return { t: p.store === 'amazon' ? 'تأخر فحصه' : 'يحتاج فحص يدوي', c: 'run' };
    return null;
}

let chLimit = 40;
function chAsin(p) {
    const m = String(p.source_url || p.link || p.product_url || '').match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/i) || String(p.id || '').match(/amz_([A-Z0-9]{10})/i);
    return m ? m[1].toUpperCase() : '';
}
function chStoreUrl(p) {      // رابط المتجر للمقارنة (أمازون: رابط نظيف بدون وسم الأفلييت)
    if (p.store === 'amazon') { const a = chAsin(p); if (a) return 'https://www.amazon.sa/dp/' + a; }
    return safeUrl(p.source_url || p.link || p.product_url) || '';
}
function chNoDeal(p) {
    if (p.store === 'amazon') return p.deal_checked_at ? (p.has_real_deal === false || !(Number(p.ref_discount) >= 5)) : false;
    return !(parseFloat(String(p.price_before || '').replace(/[^\d.]/g, '')) > parseFloat(String(p.price_now || '').replace(/[^\d.]/g, '')));
}
function chMissing(p) {
    if (!p.name) return true;
    return p.store !== 'amazon' && (!/^https:\/\//i.test(p.image_url || p.image || '') || !p.price_now);
}
function checkRows() {
    const kind = (document.getElementById('chKind') || {}).value || 'all';
    const store = (document.getElementById('chStore') || {}).value || '';
    const q = ((document.getElementById('chSearch') || {}).value || '').trim().toLowerCase();
    return allProducts.map(p => ({ p, r: checkReason(p) })).filter(({ p, r }) => {
        if (store && p.store !== store) return false;
        if (q && !(String(p.name || '') + ' ' + (p.brand || '') + ' ' + p.id).toLowerCase().includes(q)) return false;
        if (kind === 'review') return !!r;
        if (kind === 'hard') return !!(r && r.hard);
        if (kind === 'expired') return !!(r && r.exp);
        if (kind === 'nodeal') return chNoDeal(p);
        if (kind === 'missing') return chMissing(p);
        return true;
    }).sort((a, b) => (b.r && b.r.hard ? 1 : 0) - (a.r && a.r.hard ? 1 : 0) || (Number(a.p.checked_at) || 0) - (Number(b.p.checked_at) || 0));
}

function chCardDoc(p) {
    const css = new URL('styles.css', location.href).href;
    const am = p.store === 'amazon';
    const pimg = p.image_url || p.image || '';
    const img = am ? BATCH_AMZ_ICON : (/^https:\/\//i.test(pimg) ? pimg : BATCH_NO_IMG);
    const label = (allStoresMeta[p.store] && allStoresMeta[p.store].label) || p.store || '';
    const now = p.price_now, bef = p.price_before;
    const n = parseFloat(String(now || '').replace(/[^\d.]/g, '')), b = parseFloat(String(bef || '').replace(/[^\d.]/g, ''));
    const disc = n > 0 && b > n ? Math.round((1 - n / b) * 100) : 0;
    const rating = Number(p.rating) > 0 ? `<div class="card-rating"><i class="fa-solid fa-star"></i> ${esc(Number(p.rating).toFixed(1))}${Number(p.reviews_count) > 0 ? ' <span>(' + esc(p.reviews_count) + ')</span>' : ''}</div>` : '';
    const price = am ? '<span class="price-now">اكتشف المنتج في أمازون</span>'
        : `${now ? `<span class="price-now">${esc(now)}</span>` : ''}${disc ? `<span class="price-old">${esc(bef)}</span><span class="discount-badge" style="margin:0;padding:1px 4px;font-size:9px;">${disc}%</span>` : ''}`;
    return `<!doctype html><html lang="ar" dir="rtl" data-theme="light"><head><meta charset="utf-8">
<link rel="stylesheet" href="${esc(css)}"><link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
<style>body{margin:0;padding:6px;background:var(--bg-color);overflow:hidden}.card{width:100%;pointer-events:none}</style></head><body>
<div class="card classic-card"><div class="store-badge"><div ${storeBadgeAttrs(p.store, am)}>${esc(label)}</div></div>
<div class="card-image-container"><img src="${esc(img)}" alt="" referrerpolicy="no-referrer"></div>
<div class="product-info"><div class="product-title">${esc(p.name || '')}</div>${rating}<div class="price-container">${price}</div></div></div></body></html>`;
}

function chDealInfo(p) {
    if (p.store !== 'amazon') return '';
    if (!p.deal_checked_at) return '<div class="ch-ref">مرجع أمازون: ما انفحص بعد</div>';
    const d = Number(p.ref_discount) || 0;
    return `<div class="ch-ref ${p.has_real_deal ? 'ok' : 'no'}">مرجع داخلي (لا يظهر للزوار): ${p.has_real_deal ? 'خصم حقيقي ' + d + '%' : 'بدون خصم حقيقي'}${p.ref_price_before ? ' · ' + esc(p.ref_price_before) + ' ← ' + esc(p.ref_price_now) : (p.ref_price_now ? ' · ' + esc(p.ref_price_now) : '')}${p.deal_label ? ' · «' + esc(p.deal_label) + '»' : ''}</div>`;
}
function chEnd(p) {
    const e = Number(p.expires_at) || 0;
    if (!e) return 'بدون مدة';
    const left = e - Date.now();
    if (left <= 0) return 'منتهي';
    const h = Math.floor(left / 3600000);
    return 'ينتهي بعد ' + (h < 48 ? h + ' ساعة' : Math.floor(h / 24) + ' يوم') + (p.deal_manual ? ' (يدوي)' : '');
}
function chLocalDt(ts) { const d = new Date(Number(ts) || Date.now() + 86400000); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); }

function chCard(p, r) {
    const k = cKey(p), id = 'ch' + Math.abs([...k].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7));
    const am = p.store === 'amazon', url = chStoreUrl(p);
    const f = (field, label, val, extra) => `<label class="ch-f"><span>${label}</span><input class="modal-input" data-f="${field}" value="${esc(val ?? '')}" ${extra || ''}></label>`;
    return `<div class="ch-card" data-k="${esc(k)}" id="${id}">
        <div class="ch-top"><label><input type="checkbox" ${checkSel.has(k) ? 'checked' : ''} onchange="chToggle(${attr(k)}, this.checked)" aria-label="تحديد"> تحديد</label>
            ${r ? `<span class="feed-chip ${r.c}">${esc(r.t)}</span>` : '<span class="feed-chip ok">سليم</span>'}
            ${p.isHidden ? '<span class="feed-chip off">مخفي</span>' : ''}</div>
        <div class="ch-body">
            <iframe class="amz-card-frame" title="معاينة الكرت" loading="lazy" srcdoc="${esc(chCardDoc(p))}"></iframe>
            <div class="ch-form">
                ${f('name', 'الاسم', p.name)}${f('brand', 'الماركة', p.brand)}
                ${am ? '' : `<div class="ch-row">${f('price_now', 'السعر الآن', p.price_now)}${f('price_before', 'قبل الخصم', p.price_before)}</div>${f('image', 'رابط الصورة', p.image_url || p.image, 'dir="ltr"')}`}
                <div class="ch-row">${f('rating', 'التقييم', p.rating)}${f('reviews_count', 'عدد المراجعات', p.reviews_count)}</div>
                ${chDealInfo(p)}
                <div class="ch-meta">${esc((allStoresMeta[p.store] && allStoresMeta[p.store].label) || p.store)} · ${esc(p.main_category)} / ${esc(p.sub_category)} · فحص: ${esc(cAgo(p.checked_at))} · <b>${esc(chEnd(p))}</b></div>
                <div class="ch-dur"><span>مدة العرض:</span>
                    <select class="modal-input" data-f="dur" onchange="chDurPick(this)"><option value="">— اختر —</option><option value="3">3 ساعات</option><option value="6">6 ساعات</option><option value="12">12 ساعة</option><option value="24">24 ساعة</option><option value="72">3 أيام</option><option value="168">7 أيام</option><option value="custom">وقت محدد…</option><option value="none">بدون مدة (30 يوم)</option></select>
                    <input type="datetime-local" class="modal-input" data-f="durAt" value="${chLocalDt(p.expires_at)}" style="display:none"></div>
            </div>
        </div>
        <div class="ch-act">
            ${url ? `<a class="cancel-btn" href="${esc(url)}" target="_blank" rel="noopener noreferrer"><i class="fa-solid fa-arrow-up-right-from-square"></i> المتجر</a>` : ''}
            <button class="primary-btn" onclick="chSave(${attr(k)})"><i class="fa-solid fa-floppy-disk"></i> حفظ</button>
            <button class="primary-btn" style="background:#28a745" onclick="chOk(${attr(k)})"><i class="fa-solid fa-circle-check"></i> سليم</button>
            <button class="cancel-btn" onclick="chHide(${attr(k)})"><i class="fa-solid fa-eye-slash"></i> إخفاء</button>
            <button class="cancel-btn" style="color:#ff6b6b" onclick="chDelete(${attr(k)})"><i class="fa-solid fa-trash"></i> حذف</button>
        </div></div>`;
}

function renderCheck() {
    const box = document.getElementById('chBody');
    const badge = document.getElementById('chBadge');
    const all = allProducts.map(p => checkReason(p)).filter(Boolean).length;
    if (badge) { badge.textContent = all ? all : ''; badge.style.display = all ? '' : 'none'; }
    if (!box) return;
    const sel = document.getElementById('chStore');
    if (sel && sel.options.length <= 1) {
        const ids = [...new Set(allProducts.map(p => p.store))];
        sel.innerHTML = '<option value="">كل المتاجر</option>' + ids.map(id => `<option value="${esc(id)}">${esc((allStoresMeta[id] && allStoresMeta[id].label) || id)}</option>`).join('');
    }
    const rows = checkRows();
    document.getElementById('chCount').textContent = rows.length + ' منتج من أصل ' + allProducts.length;
    const shown = rows.slice(0, chLimit);
    box.innerHTML = shown.length ? shown.map(({ p, r }) => chCard(p, r)).join('') +
        (rows.length > shown.length ? `<div style="grid-column:1/-1;text-align:center"><button class="cancel-btn" onclick="chLimit+=40;renderCheck()">عرض المزيد (${rows.length - shown.length})</button></div>` : '')
        : '<div style="grid-column:1/-1;text-align:center;color:var(--text-muted);padding:24px;">ما فيه منتجات بهذا الفلتر 🎉</div>';
    document.getElementById('chSelCount').textContent = checkSel.size;
}

function chDurPick(sel) { const at = sel.parentElement.querySelector('[data-f=durAt]'); at.style.display = sel.value === 'custom' ? '' : 'none'; }
function chToggle(k, on) { on ? checkSel.add(k) : checkSel.delete(k); document.getElementById('chSelCount').textContent = checkSel.size; }
function chSelectAll(on) { checkSel = on ? new Set(checkRows().map(x => cKey(x.p))) : new Set(); renderCheck(); }
function chFind(k) { return allProducts.find(p => cKey(p) === k); }
function chTargets(k) { return k ? [chFind(k)].filter(Boolean) : [...checkSel].map(chFind).filter(Boolean); }

async function chApply(list, fn) {
    const up = {};
    list.forEach(p => cPaths(p).forEach(path => fn(p, (field, v) => { up[path + '/' + field] = v; }, path)));
    if (Object.keys(up).length) await database.ref().update(up);
    checkSel = new Set();
    applyLocal(up);
}

// حفظ تعديلات الكرت (الحقول + المدة اليدوية) في مساري المنتج
async function chSave(k) {
    const p = chFind(k), card = document.querySelector(`.ch-card[data-k="${CSS.escape(k)}"]`);
    if (!p || !card) return;
    const v = {}; card.querySelectorAll('[data-f]').forEach(e => { v[e.dataset.f] = e.value.trim(); });
    if (!v.name) return setErr('chError', 'الاسم مطلوب.');
    if (p.store !== 'amazon' && v.image && !/^https:\/\//i.test(v.image)) return setErr('chError', 'رابط الصورة لازم يبدأ بـ https://');
    const rt = v.rating === '' ? null : Number(v.rating), rc = v.reviews_count === '' ? null : Number(String(v.reviews_count).replace(/[^\d]/g, ''));
    if (rt !== null && !(rt >= 0 && rt <= 5)) return setErr('chError', 'التقييم من 0 إلى 5.');
    let exp = null, manual = null;
    if (v.dur === 'custom') { exp = new Date(v.durAt).getTime(); if (!(exp > Date.now())) return setErr('chError', 'وقت الانتهاء لازم يكون بالمستقبل.'); manual = true; }
    else if (v.dur === 'none') { exp = Date.now() + cLife(p); manual = false; }
    else if (v.dur) { exp = Date.now() + Number(v.dur) * 3600000; manual = true; }
    setErr('chError', '');
    await chApply([p], (q, set) => {
        set('name', v.name); set('brand', v.brand || null); set('rating', rt); set('reviews_count', rc);
        if (q.store !== 'amazon') { set('price_now', v.price_now || null); set('price_before', v.price_before || null); set('image_url', v.image || null); set('image', null); }
        if (exp) { set('expires_at', exp); set('deal_manual', manual); }
    });
}

async function chOk(k) {
    const list = chTargets(k); if (!list.length) return setErr('chError', 'اختر منتجات أولاً.');
    const now = Date.now();
    await chApply(list, (p, set) => {
        set('checked_at', now); set('avail', 'ok'); set('fail_count', 0);
        if (!p.deal_manual || isExpired(p)) { set('expires_at', now + cLife(p)); set('deal_manual', false); }
        if (p.hidden_reason === 'auto') { set('isHidden', false); set('hidden_reason', null); }
    });
}
async function chHide(k) {
    const list = chTargets(k); if (!list.length) return setErr('chError', 'اختر منتجات أولاً.');
    if (!confirm('إخفاء ' + list.length + ' منتج من الموقع؟ (تقدر ترجعه من إدارة المنتجات)')) return;
    await chApply(list, (p, set) => { set('isHidden', true); set('hidden_reason', 'manual'); set('checked_at', Date.now()); });
}
async function chDelete(k) {
    const list = chTargets(k); if (!list.length) return setErr('chError', 'اختر منتجات أولاً.');
    if (!confirm('حذف ' + list.length + ' منتج نهائياً؟ لا يمكن التراجع.')) return;
    const up = {};
    list.forEach(p => cPaths(p).forEach(path => { up[path] = null; }));
    await database.ref().update(up);
    checkSel = new Set();
    applyLocal(up);
}
