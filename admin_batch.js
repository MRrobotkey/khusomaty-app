// =====================================================================
// تبويب "إضافة دفعة": الصق روابط منتجات كثيرة (رابط المنتج ثم رابط صورته، سطر لكل منتج)
// ← تحليل الكل مرة وحدة (feed_worker.py) ← معاينة وتعديل ← حفظ الكل دفعة وحدة.
// الطلب: linkJobs/batch   الحفظ: <المتجر>/<قسم>/<فرعي>/<معرّف> و <المتجر>/All/<معرّف>
// لا يُفتح أي موقع متجر ولا يُسحب منه شي، فقط نص الروابط.
// =====================================================================
const BATCH_AMZ_IMG = /^https:\/\/([a-z0-9-]+\.)*(media-amazon\.com|ssl-images-amazon\.com|images-amazon\.com|amazon-adsystem\.com)\//i;
let batchJob = null, batchListening = false, batchRows = [], batchWaiting = 0;

function startBatchListener() {
    if (batchListening) return;
    batchListening = true;
    database.ref('linkJobs/batch').on('value', s => { batchJob = s.exists() ? s.val() : null; renderBatch(); }, e => console.warn('linkJobs denied', e));
}

async function batchAnalyze() {
    const text = document.getElementById('batchInput').value.trim();
    if (!text) return setErr('batchError', 'الصق رابط منتج واحد على الأقل.');
    setErr('batchError', '');
    document.getElementById('batchDone').textContent = '';
    batchRows = [];
    try { await database.ref('linkJobs/batch').set({ status: 'pending', mode: 'batch', input: text.slice(0, 60000), requestedAt: Date.now() }); }
    catch (e) { setErr('batchError', 'تعذر إرسال الطلب: ' + e.message); }
}

function batchStoreOptions(cur) {
    const ids = Object.keys(allStoresMeta).filter(id => id !== 'all');
    return '<option value="">— اختر المتجر —</option>' + ids.map(id =>
        `<option value="${esc(id)}" ${id === cur ? 'selected' : ''}>${esc(allStoresMeta[id].label || id)}</option>`).join('');
}
function batchOptions(list, cur) {
    const l = [...list]; if (cur && !l.includes(cur)) l.push(cur);
    return l.map(v => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(v)}</option>`).join('');
}

// متجر جديد: نتعرف عليه من نطاق الرابط لو معرّفه في «إدارة المتاجر» جزء من النطاق. والسعر من الإضافة (لغير أمازون)
function batchEnrich(row) {
    if (!row.store) {
        let host = '';
        try { host = new URL(row.url).hostname.replace(/[^a-z0-9]/gi, '').toLowerCase(); } catch (e) { /* رابط غير صالح */ }
        row.store = Object.keys(allStoresMeta).find(id => id !== 'all' && id.length >= 3 && host.includes(id.replace(/[^a-z0-9]/gi, '').toLowerCase())) || '';
    }
    const ext = batchExtPrices[row.url];
    if (row.store !== 'amazon' && ext) { row.price_now = ext.price_now; row.price_before = ext.price_before; if (ext.image) row.image = ext.image; }
    return row;
}

function renderBatch() {
    const box = document.getElementById('batchResult');
    if (!box) return;
    const job = batchJob;
    if (!job || job.mode !== 'batch') { box.innerHTML = ''; return; }
    if (job.status === 'pending') { box.innerHTML = '<p class="feed-wait"><i class="fa-solid fa-hourglass-half"></i> بانتظار العامل (feed_worker.py)…</p>'; return; }
    if (job.status === 'running') { box.innerHTML = '<p class="feed-wait"><i class="fa-solid fa-spinner fa-spin"></i> جاري التحليل والتصنيف…</p>'; return; }
    const r = job.result || {};
    if (r.error) { box.innerHTML = `<p class="form-error" style="display:block">${esc(r.error)}</p>`; return; }
    if (!batchRows.length || batchRows._for !== job.finishedAt) {
        batchRows = (r.items || []).map(i => batchEnrich(Object.assign({ include: i.status === 'ok' && !!i.name }, i)));
        batchRows._for = job.finishedAt;
    }
    const sm = r.summary || {};
    const mains = allMainCats();
    const rows = batchRows.map((it, i) => {
        if (it.status !== 'ok') {
            return `<tr class="amz-skip"><td></td><td></td><td colspan="2" dir="auto">${esc(it.name || it.url.slice(0, 70))}</td><td><span class="feed-chip ${it.status === 'dup' ? 'run' : 'off'}">${esc(it.reason)}</span></td></tr>`;
        }
        const low = it.confidence < 0.7;
        return `<tr class="${low ? 'amz-low' : ''}">
            <td><input type="checkbox" ${it.include ? 'checked' : ''} onchange="batchRows[${i}].include=this.checked; batchCount()" aria-label="تضمين"></td>
            <td style="width:200px">${batchCardFrame(i, it)}</td>
            <td>
                <input class="modal-input" value="${esc(it.name)}" maxlength="150" dir="auto" oninput="batchRows[${i}].name=this.value; batchRefresh(${i})" aria-label="الاسم">
                <textarea class="modal-input amz-desc" rows="2" maxlength="260" dir="auto" oninput="batchRows[${i}].description=this.value" aria-label="الوصف" placeholder="وصف قصير">${esc(it.description || '')}</textarea>
                <div class="amz-fields">
                    <input class="modal-input amz-img" type="url" dir="ltr" placeholder="رابط الصورة" value="${esc(it.image || '')}" oninput="batchRows[${i}].image=this.value.trim(); batchRefresh(${i})" aria-label="رابط الصورة">
                    <input class="modal-input" value="${esc(it.brand || '')}" maxlength="40" placeholder="الماركة" oninput="batchRows[${i}].brand=this.value" aria-label="الماركة">
                </div>
                ${it.store === 'amazon' ? '' : `<div class="amz-fields">
                    <input class="modal-input" type="number" min="0" step="0.01" placeholder="السعر الحالي" value="${esc(it.price_now || '')}" oninput="batchRows[${i}].price_now=this.value" aria-label="السعر الحالي">
                    <input class="modal-input" type="number" min="0" step="0.01" placeholder="السعر السابق (اختياري)" value="${esc(it.price_before || '')}" oninput="batchRows[${i}].price_before=this.value" aria-label="السعر السابق">
                </div>`}
                <small class="hint-inline">${it.note ? esc(it.note) : ''}${it.store && !allStoresMeta[it.store] ? ' المتجر «' + esc(it.store) + '» غير مضاف في إدارة المتاجر: أضفه أول ثم اخترْه.' : ''}</small>
            </td>
            <td><select class="modal-input" onchange="batchRows[${i}].store=this.value; batchRefresh(${i})">${batchStoreOptions(it.store)}</select>
                <select class="modal-input" onchange="batchMain(${i}, this)" style="margin-top:6px">${batchOptions(mains, it.main)}</select>
                <select class="modal-input" id="batchSub${i}" onchange="batchRows[${i}].sub=this.value" style="margin-top:6px">${batchOptions(subCatsOf(it.main), it.sub)}</select></td>
            <td>${!it.name ? '<span class="feed-chip off">اكتب الاسم</span>' : low ? '<span class="feed-chip run">راجع القسم</span>' : `<span class="feed-chip on">ثقة ${Math.round(it.confidence * 100)}%</span>`}</td></tr>`;
    }).join('');
    box.innerHTML = `
        <div class="feed-stats">
            <div class="feed-stat g"><b>${esc(sm.ok || 0)}</b><span>جاهز للإضافة</span></div>
            <div class="feed-stat"><b>${esc(sm.dup || 0)}</b><span>مكرر/موجود</span></div>
            <div class="feed-stat ${sm.bad ? 'w' : ''}"><b>${esc(sm.bad || 0)}</b><span>مرفوض</span></div>
            <div class="feed-stat"><b>${esc(sm.with_image || 0)}</b><span>بصورة</span></div>
            <div class="feed-stat ${sm.low_conf ? 'w' : ''}"><b>${esc(sm.low_conf || 0)}</b><span>تحتاج مراجعة</span></div>
        </div>
        ${sm.ai === false ? '<p class="feed-banner warn">مفتاح OpenAI غير موجود عند العامل: التصنيف والوصف ما اشتغلوا.</p>' : ''}
        ${sm.ai_error ? `<p class="feed-banner warn">تعذر الذكاء الاصطناعي: ${esc(sm.ai_error)}</p>` : ''}
        ${sm.truncated ? '<p class="feed-banner warn">تم تحليل أول 100 منتج فقط. أعد الباقي في دفعة ثانية.</p>' : ''}
        <div class="table-container"><table>
            <thead><tr><th style="width:40px"></th><th>معاينة الكرت</th><th>الاسم والوصف (عدّلهم لو تبي)</th><th>المتجر والتصنيف</th><th>الحالة</th></tr></thead>
            <tbody>${rows}</tbody></table></div>
        <label for="batchDeal" style="display:block;margin:14px 0 4px">العرض لكل المنتجات المحفوظة (اختياري: يظهر شريطاً بالرئيسية)</label>
        <select id="batchDeal" class="modal-input" style="max-width:260px" onchange="window.batchDealVal=this.value">
            <option value="">بدون عرض</option>${Object.keys(typeof allDealsMeta === 'object' ? allDealsMeta : {}).map(id => `<option value="${esc(id)}" ${window.batchDealVal === id ? 'selected' : ''}>${esc(allDealsMeta[id].label || id)}</option>`).join('')}
        </select>
        <label for="batchExpiry" style="display:block;margin:14px 0 4px">مدة العرض لكل المنتجات المحفوظة</label>
        <select id="batchExpiry" class="modal-input" style="max-width:260px" onchange="window.batchExpiryVal=this.value">
            ${[['', 'بدون انتهاء'], ['5', 'ينتهي بعد 5 ساعات'], ['12', 'ينتهي بعد 12 ساعة'], ['24', 'ينتهي بعد 24 ساعة'], ['72', 'ينتهي بعد 3 أيام'], ['168', 'ينتهي بعد 7 أيام']]
                .map(([v, t]) => `<option value="${v}" ${(window.batchExpiryVal || '') === v ? 'selected' : ''}>${t}</option>`).join('')}
        </select>
        <button class="primary-btn" id="batchSaveBtn" onclick="batchSave()" style="margin-top:10px"><i class="fa-solid fa-floppy-disk"></i> حفظ المحدد (<span id="batchSel">0</span>)</button>`;
    batchCount();
}

// ---------- معاينة الكرت: نفس شكل كرت التطبيق ----------
const BATCH_NO_IMG = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="#eef1f4"/><g fill="none" stroke="#9aa5b1" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"><rect x="85" y="100" width="130" height="100" rx="12"/><circle cx="125" cy="138" r="12"/><path d="M95 190l40-36 30 26 20-16 25 26"/></g></svg>');
const BATCH_AMZ_ICON = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300"><rect width="300" height="300" fill="#fff7ec"/><g fill="none" stroke="#e08a1e" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"><path d="M95 120h110l12 110a8 8 0 0 1-8 9H91a8 8 0 0 1-8-9z"/><path d="M122 140v-12a28 28 0 0 1 56 0v12"/></g></svg>');
function batchImgOk(it) {
    const u = it.image || '';
    return it.store !== 'amazon' && /^https:\/\//i.test(u);   // أمازون: بدون صورة (سياسة أمازون)
}
function batchCardDoc(it) {
    const css = new URL('styles.css', location.href).href;
    const img = it.store === 'amazon' ? BATCH_AMZ_ICON : (batchImgOk(it) ? it.image : BATCH_NO_IMG);
    const label = (allStoresMeta[it.store] && allStoresMeta[it.store].label) || it.store || '';
    return `<!doctype html><html lang="ar" dir="rtl" data-theme="light"><head><meta charset="utf-8">
<link rel="stylesheet" href="${esc(css)}"><link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
<style>body{margin:0;padding:6px;background:var(--bg-color);overflow:hidden}.card{width:100%;pointer-events:none}</style></head><body>
<div class="card classic-card">
  <button class="fav-btn" tabindex="-1"><i class="fa-regular fa-heart"></i></button>
  <div class="store-badge"><div class="${it.store === 'amazon' ? 'amazon-badge-logo' : 'noon-badge-logo'}">${esc(label)}</div></div>
  <div class="card-image-container"><img src="${esc(img)}" alt="" referrerpolicy="no-referrer"></div>
  <div class="product-info"><div class="product-title">${esc(it.name || '')}</div>
    <div class="price-container">${it.store === 'amazon' ? '<span class="price-now">اكتشف المنتج في أمازون</span>' : ''}</div></div>
</div></body></html>`;
}
function batchCardFrame(i, it) {
    return `<iframe id="batchFrame${i}" class="amz-card-frame" title="معاينة الكرت" loading="lazy" srcdoc="${esc(batchCardDoc(it))}"></iframe>`;
}
let batchTimers = {};
function batchRefresh(i) {
    clearTimeout(batchTimers[i]);
    batchTimers[i] = setTimeout(() => { const f = document.getElementById('batchFrame' + i); if (f) f.srcdoc = batchCardDoc(batchRows[i]); }, 350);
}

function batchMain(i, sel) {
    batchRows[i].main = sel.value;
    const subs = subCatsOf(sel.value);
    batchRows[i].sub = subs.includes(batchRows[i].sub) ? batchRows[i].sub : (subs[0] || 'عام');
    document.getElementById('batchSub' + i).innerHTML = batchOptions(subs, batchRows[i].sub);
}
function batchCount() {
    const n = batchRows.filter(r => r.status === 'ok' && r.include).length;
    const el = document.getElementById('batchSel'); if (el) el.textContent = n;
}

// السعر والخصم (اختياري، لغير أمازون): نسبة الخصم تُحسب من السعرين
// قالب رابط الشراكة للمتجر (metadata/stores/<id>/affTemplate): نحوّل رابط المنتج (بدون ذيل التتبع) لرابط شراكة. {URL} = رابط المنتج مرمّز بنفس طريقة DCM
function wrapAffLink(storeId, url) {
    const tpl = String((allStoresMeta[storeId] || {}).affTemplate || '');
    if (!tpl.includes('{URL}') || !/^https:\/\//i.test(url)) return url;
    let clean = url;
    try { const u = new URL(url); clean = u.origin + u.pathname; } catch (e) { return url; }
    const enc = clean.replace(/[^A-Za-z0-9%{}\-_.~]/g, c => encodeURIComponent(c));
    return tpl.replace('{URL}', enc);
}

function batchPriceFields(r) {
    const now = r.store === 'amazon' ? 0 : Number(r.price_now) || 0, before = Number(r.price_before) || 0;
    if (now <= 0) return { price_now: '', price_before: '', no_price: true, discount_percentage: 0 };
    const old = before > now ? before : 0;
    return { price_now: now + ' ⃁', price_before: old ? old + ' ⃁' : '', no_price: false, discount_percentage: old ? Math.round((1 - now / old) * 100) : 0 };
}

async function batchSave() {
    const sel = batchRows.filter(r => r.status === 'ok' && r.include);
    if (!sel.length) return setErr('batchError', 'ما اخترت أي منتج.');
    for (const r of sel) {
        const label = String(r.name).slice(0, 40);
        if (String(r.name).trim().length < 3) return setErr('batchError', 'الاسم قصير: ' + label);
        if (!r.store || !allStoresMeta[r.store]) return setErr('batchError', 'اختر المتجر (من المتاجر المضافة) لهذا المنتج: ' + label);
        if (!r.main || !r.sub) return setErr('batchError', 'اختر القسم لهذا المنتج: ' + label);
        if (r.store !== 'amazon' && r.image && !batchImgOk(r)) return setErr('batchError', 'رابط الصورة لازم يبدأ بـ https://: ' + label);
    }
    setErr('batchError', '');
    const btn = document.getElementById('batchSaveBtn'); btn.disabled = true;
    const base = Date.now(), updates = {};
    sel.forEach((r, i) => {
        const id = r.pid || ('deal_' + base + '_' + i);
        const item = {
            name: String(r.name).trim().slice(0, 150), brand: r.brand || '', dealType: window.batchDealVal || '', description: String(r.description || '').trim().slice(0, 260),
            ...batchPriceFields(r),
            image_url: r.store === 'amazon' ? '' : (r.image || ''), product_url: wrapAffLink(r.store, batchLinkMap[r.url] || r.url), link: wrapAffLink(r.store, batchLinkMap[r.url] || r.url), ...(wrapAffLink(r.store, batchLinkMap[r.url] || r.url) !== r.url ? { source_url: r.url } : {}),
            timestamp: base, isHidden: false, manual_lock: true
        };
        if (window.batchExpiryVal) item.expires_at = base + Number(window.batchExpiryVal) * 3600000;   // عرض مؤقت
        if (r.store === 'amazon') { item.affiliate = true; item.source = 'amazon_links'; }
        updates[`${SR(r.store)}/${r.main}/${r.sub}/${id}`] = item;
        updates[`${SR(r.store)}/All/${id}`] = item;
    });
    try {
        await database.ref().update(updates);
        document.getElementById('batchDone').textContent = 'تمت إضافة ' + sel.length + ' منتج. (لو متجرها مخفي، أظهره من إدارة المتاجر.)';
        await database.ref('linkJobs/batch').remove();
        document.getElementById('batchInput').value = '';
        batchRows = [];
        if (batchFromExt) window.postMessage({ src: 'khusomati-admin', type: 'clear' }, '*');   // مسح مجموعة الإضافة بعد الحفظ
        if (typeof fetchProducts === 'function') fetchProducts();
    } catch (e) { setErr('batchError', 'تعذر الحفظ: ' + e.message); btn.disabled = false; }
}

// استلام المنتجات المجموعة من إضافة «جامع منتجات خصوماتي» مباشرة (بدون ملفات): تتحول لأسطر وتُحلَّل كلها دفعة وحدة
// (المتجر والقسم والماركة تحددها المحلل). السعر والتقييم عند الإضافة فقط ولا يُنشران قبل موافقة المتجر.
let batchFromExt = false, batchExtPrices = {}, batchLinkMap = {};   // رابط → سعر من الإضافة (لا يمر على المحلل)
window.addEventListener('message', ev => {
    const d = ev.data;
    if (ev.source !== window || !d || d.src !== 'khusomati-ext') return;
    if (d.type === 'items') {
        clearTimeout(window._extWait);
        const items = (d.items || []).filter(i => i && /^https?:\/\//.test(i.url || '') && i.name);
        if (!items.length) return setErr('batchError', 'الإضافة ما فيها منتجات. افتح صفحات المنتجات واضغط «أضف» من الإضافة أولاً.');
        const lines = items.map(i => i.url + ' | ' + String(i.name).replace(/\s+/g, ' ').slice(0, 200));
        const box = document.getElementById('batchInput');
        box.value = (box.value.trim() ? box.value.trim() + '\n' : '') + lines.join('\n');
        batchFromExt = true;
        // السعر والصورة لا يمران على المحلل (روابط صور بعض المتاجر بدون امتداد فيعدّها منتجاً): ندمجها هنا بالرابط
        items.forEach(i => { batchExtPrices[i.url] = { price_now: i.price || '', price_before: i.price_before || '', image: /^https:\/\//.test(i.image || '') ? i.image : '' }; });
        document.getElementById('batchDone').textContent = 'تم استلام ' + items.length + ' منتج من الإضافة، جاري التحليل...';
        batchAnalyze();
    } else if (d.type === 'cleared') { batchFromExt = false; }
});
function batchFromExtension() {
    setErr('batchError', '');
    window.postMessage({ src: 'khusomati-admin', type: 'get' }, '*');
    clearTimeout(window._extWait);
    window._extWait = setTimeout(() => setErr('batchError', 'الإضافة ما ردّت. تأكد أنها مثبتة ومحدّثة، وأن الأدمن مفتوح من localhost:8765/admin.html (أو فعّل «Allow access to file URLs» للإضافة لو تفتحه كملف).'), 1500);
}

// استيراد ملف aliexpress_tool.py export: نفس مسار الإضافة (يدخل المحلل ثم المعاينة ثم الحفظ). المتجر يُتعرف عليه من النطاق إن وُجد معرّف aliexpress.
function batchFromAliFile(input) {
    const f = input.files && input.files[0]; input.value = '';
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
        try {
            const items = JSON.parse(rd.result);
            if (!Array.isArray(items) || !items.length) return setErr('batchError', 'الملف فاضي أو صيغته غلط.');
            // رابط التتبع طويل (يتجاوز حد المحلل 60000 حرف): نحلل برابط قصير للمنتج ونرجّع رابط التتبع عند الحفظ
            items.forEach(i => { if (i.pid) { const short = 'https://www.aliexpress.com/item/' + i.pid + '.html'; batchLinkMap[short] = i.url; i.url = short; } });
            window.postMessage({ src: 'khusomati-ext', type: 'items', items }, '*');
        } catch (e) { setErr('batchError', 'ملف غير صالح: ' + e.message); }
    };
    rd.readAsText(f, 'utf-8');
}
