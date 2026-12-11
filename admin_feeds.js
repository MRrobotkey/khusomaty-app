// =====================================================================
// تبويب "مصادر المتاجر": إضافة متجر من ملف منتجات (CSV/JSON/XML) بدون كود
// الإعدادات: storeSources/<id>   الملف المرفوع: feedUploads/<id>   الطلبات: feedJobs/<id>
// العامل (feed_worker.py) يستمع للطلبات وينفّذ المعاينة/الاستيراد ويكتب النتيجة.
// =====================================================================
let feedSources = {}, feedJobs = {}, feedSel = null, feedUploadText = null, feedListening = false;
const FEED_RESERVED = ['noon', 'amazon', 'all'];
const FEED_FIELDS = [
    ['name', 'اسم المنتج'], ['price', 'السعر الحالي'], ['old_price', 'السعر قبل الخصم'],
    ['url', 'رابط المنتج'], ['image', 'رابط الصورة'], ['brand', 'الماركة'], ['category', 'التصنيف'], ['id', 'المعرّف']
];
const FEED_REASONS = { 'بدون اسم': 'بدون اسم', 'بدون سعر': 'بدون سعر', 'رابط غير صالح': 'رابط غير صالح', 'خصم أقل من الحد الأدنى': 'خصم أقل من الحد الأدنى' };

function feedAgo(ts) {
    if (!ts) return 'لم يُستورد بعد';
    const d = Math.max(0, Date.now() - Number(ts));
    if (d < 60000) return 'قبل لحظات';
    if (d < 3600000) return 'قبل ' + Math.floor(d / 60000) + ' دقيقة';
    if (d < 86400000) return 'قبل ' + Math.floor(d / 3600000) + ' ساعة';
    return 'قبل ' + Math.floor(d / 86400000) + ' يوم';
}

function startFeedListeners() {
    if (feedListening) return;
    feedListening = true;
    database.ref('storeSources').on('value', s => { feedSources = s.exists() ? s.val() : {}; renderFeeds(); }, e => console.warn('storeSources denied', e));
    database.ref('feedJobs').on('value', s => { feedJobs = s.exists() ? s.val() : {}; renderFeeds(); }, e => console.warn('feedJobs denied', e));
    setInterval(renderFeedWorker, 10000);
}

function renderFeedWorker() {
    const el = document.getElementById('feedWorkerBanner');
    if (!el) return;
    const hb = feedJobs._worker && feedJobs._worker.heartbeat;
    const alive = hb && Date.now() - hb < 60000;
    el.className = 'feed-banner ' + (alive ? 'ok' : 'warn');
    el.innerHTML = alive
        ? '<i class="fa-solid fa-circle-check"></i> العامل شغّال: المعاينة والاستيراد بيتنفذون فوراً.'
        : '<i class="fa-solid fa-triangle-exclamation"></i> العامل متوقف: الطلبات تنتظر. شغّل <b dir="ltr">python feed_worker.py</b> (أو <b dir="ltr">Main_bot.py</b> يشغّله تلقائياً).';
}

function renderFeeds() {
    const body = document.getElementById('feedsTableBody');
    if (!body) return;
    renderFeedWorker();
    const ids = Object.keys(feedSources);
    if (!ids.length) {
        body.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:24px;">ما أضفت مصادر بعد. اضغط «إضافة مصدر» وابدأ بالملف التجريبي.</td></tr>';
    } else {
        body.innerHTML = ids.map(id => {
            const c = feedSources[id] || {}, meta = (typeof allStoresMeta !== 'undefined' && allStoresMeta[id]) || {};
            const src = c.source || {};
            const srcTxt = src.upload ? 'ملف مرفوع' : (src.url || '-');
            const job = feedJobs[id], busy = job && (job.status === 'pending' || job.status === 'running');
            const lr = c.lastRun;
            const lrTxt = lr ? `${feedAgo(lr.at)} · ${lr.rows || 0} صف · جديد ${lr.new || 0}` : 'لم يُستورد بعد';
            return `<tr>
                <td><span class="${esc(meta.cssClass || 'badge-blue')}">${esc(c.label || meta.label || id)}</span> <small dir="ltr" style="color:var(--text-muted)">${esc(id)}</small></td>
                <td dir="ltr" style="max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${esc(srcTxt)}">${esc(srcTxt)}</td>
                <td>${esc(lrTxt)}${busy ? ' <span class="feed-chip run">قيد التنفيذ…</span>' : ''}</td>
                <td>${c.enabled === false ? '<span class="feed-chip off">متوقف</span>' : '<span class="feed-chip on">مفعّل</span>'}</td>
                <td class="feed-actions">
                    <button class="cancel-btn" ${busy ? 'disabled' : ''} onclick="feedRequest(${attr(id)}, 'preview')"><i class="fa-solid fa-eye"></i> معاينة</button>
                    <button class="primary-btn" ${busy ? 'disabled' : ''} onclick="feedRequest(${attr(id)}, 'import')"><i class="fa-solid fa-download"></i> استيراد</button>
                    <button class="cancel-btn" onclick="openFeedModal(${attr(id)})"><i class="fa-solid fa-pen"></i></button>
                    <button class="cancel-btn" onclick="deleteFeed(${attr(id)})"><i class="fa-solid fa-trash"></i></button>
                </td></tr>`;
        }).join('');
    }
    renderFeedResult();
}

// ---------- الطلبات ----------
async function feedRequest(id, action) {
    if (action === 'import' && !confirm('بيتم استيراد المنتجات وكتابتها في التطبيق (وحذف ما اختفى من الملف). تكمل؟')) return;
    feedSel = id;
    try {
        await database.ref('feedJobs/' + id).set({ action: action, status: 'pending', requestedAt: Date.now() });
    } catch (e) { alert('تعذر إرسال الطلب: ' + e.message); }
}

async function deleteFeed(id) {
    if (!confirm('حذف إعدادات المصدر؟ (منتجات المتجر الحالية ما تنحذف، احذفها من إدارة المنتجات لو تبي)')) return;
    try {
        await database.ref('storeSources/' + id).remove();
        await database.ref('feedUploads/' + id).remove();
        await database.ref('feedJobs/' + id).remove();
        if (feedSel === id) feedSel = null;
    } catch (e) { alert('تعذر الحذف: ' + e.message); }
}

// ---------- نتائج المعاينة/الاستيراد ----------
function renderFeedResult() {
    const box = document.getElementById('feedResult');
    if (!box) return;
    const id = feedSel, job = id && feedJobs[id];
    if (!job) { box.innerHTML = ''; return; }
    const head = `<h4>${job.action === 'import' ? 'نتيجة الاستيراد' : 'نتيجة المعاينة (ما انكتب شي في التطبيق)'}: <span dir="ltr">${esc(id)}</span></h4>`;
    if (job.status === 'pending') { box.innerHTML = head + '<p class="feed-wait"><i class="fa-solid fa-hourglass-half"></i> بانتظار العامل…</p>'; return; }
    if (job.status === 'running') { box.innerHTML = head + '<p class="feed-wait"><i class="fa-solid fa-spinner fa-spin"></i> جاري القراءة والتحويل…</p>'; return; }
    const r = job.result || {};
    if (r.error) { box.innerHTML = head + `<p class="form-error" style="display:block">${esc(r.error)}</p>`; return; }
    const stat = (n, l, cls) => `<div class="feed-stat ${cls || ''}"><b>${esc(n)}</b><span>${esc(l)}</span></div>`;
    const reasons = Object.entries(r.reasons || {}).map(([k, v]) => `${esc(FEED_REASONS[k] || k)}: ${esc(v)}`).join(' · ');
    const cats = (r.categories || []).slice(0, 20).map(c => `<span class="feed-chip">${esc(c.name)} <b>${esc(c.count)}</b></span>`).join(' ');
    const sample = (r.sample || []).map(s => `<div class="feed-sample">
        ${s.image ? `<img src="${esc(/^https?:/.test(s.image) ? s.image : '')}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<div class="feed-noimg"><i class="fa-regular fa-image"></i></div>'}
        <div><b>${esc(s.name)}</b><br>${esc(s.price)} ${s.old ? `<s style="color:var(--text-muted)">${esc(s.old)}</s>` : ''} <span class="feed-chip on">-${esc(s.discount)}%</span><br>
        <small>${esc(s.brand || 'بدون ماركة')} · ${esc(s.main)} › ${esc(s.sub)}</small></div></div>`).join('');
    box.innerHTML = head + `
        <div class="feed-stats">${stat(r.rows || 0, 'صفوف بالملف')}${stat(r.new || 0, 'منتج جديد', 'g')}${stat(r.updated || 0, 'محدّث')}${stat(r.skipped || 0, 'متخطّى', r.skipped ? 'w' : '')}${stat(r.removed || 0, 'سيُحذف/حُذف')}${stat(r.ai_calls || 0, 'استدعاء AI')}</div>
        ${r.warning ? `<p class="feed-banner warn">${esc(r.warning)}</p>` : ''}
        ${reasons ? `<p class="hint-inline">سبب التخطّي: ${reasons}</p>` : ''}
        ${cats ? `<p><b>التصنيفات في الملف:</b> ${cats}</p>` : ''}
        <div class="feed-samples">${sample || '<p class="hint-inline">ما فيه منتجات صالحة. راجع ربط الأعمدة أو الحد الأدنى للخصم.</p>'}</div>
        ${(r.columns || []).length ? `<p class="hint-inline">أعمدة الملف: <span dir="ltr">${esc(r.columns.join(', '))}</span></p>` : ''}
        ${job.action !== 'import' && (r.new || r.updated) ? `<button class="primary-btn" onclick="feedRequest(${attr(id)}, 'import')"><i class="fa-solid fa-download"></i> تمام، استورد الآن</button>` : ''}`;
}

// ---------- نافذة الإعداد ----------
function feedCatRowHtml(k, main, sub) {
    const mains = allMainCats();
    const mOpts = mains.map(m => `<option value="${esc(m)}" ${m === main ? 'selected' : ''}>${esc(m)}</option>`).join('');
    const subs = subCatsOf(main && mains.includes(main) ? main : mains[0]);
    const sOpts = subs.map(s => `<option value="${esc(s)}" ${s === sub ? 'selected' : ''}>${esc(s)}</option>`).join('');
    return `<div class="feed-catrow"><input class="modal-input fc-k" value="${esc(k)}" placeholder="التصنيف في الملف" dir="auto">
        <select class="modal-input fc-m" onchange="feedMainChanged(this)">${mOpts}</select>
        <select class="modal-input fc-s">${sOpts}</select>
        <button class="cancel-btn" onclick="this.parentNode.remove()" aria-label="حذف"><i class="fa-solid fa-times"></i></button></div>`;
}
function feedMainChanged(sel) {
    const s = sel.parentNode.querySelector('.fc-s');
    s.innerHTML = subCatsOf(sel.value).map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
}
function addFeedCatRow(k, main, sub) {
    document.getElementById('feedCatRows').insertAdjacentHTML('beforeend', feedCatRowHtml(k || '', main || allMainCats()[0], sub || ''));
}
function addFeedCatsFromPreview() {
    const id = document.getElementById('feedIdInput').value.trim().toLowerCase();
    const r = feedJobs[id] && feedJobs[id].result;
    if (!r || !(r.categories || []).length) return setErr('feedFormError', 'سوّ معاينة أول (احفظ ثم «معاينة») عشان تظهر تصنيفات الملف هنا.');
    setErr('feedFormError', '');
    const have = new Set([...document.querySelectorAll('#feedCatRows .fc-k')].map(i => i.value.trim().toLowerCase()));
    r.categories.forEach(c => { if (!have.has(String(c.name).toLowerCase())) addFeedCatRow(c.name, 'أقسام أخرى', 'عام'); });
}

function feedToggleSource() {
    const up = document.getElementById('feedModeUpload').checked;
    document.getElementById('feedUrlBox').style.display = up ? 'none' : 'block';
    document.getElementById('feedFileBox').style.display = up ? 'block' : 'none';
}
function feedToggleType() {
    const t = document.getElementById('feedType').value;
    document.getElementById('feedJsonBox').style.display = t === 'json' ? 'block' : 'none';
    document.getElementById('feedXmlBox').style.display = t === 'xml' ? 'block' : 'none';
}
function feedFileChosen(inp) {
    const f = inp.files && inp.files[0];
    feedUploadText = null;
    if (!f) return;
    if (f.size > 3 * 1024 * 1024) { inp.value = ''; return setErr('feedFormError', 'الملف أكبر من 3 ميجا. استخدم رابط بدل الرفع للملفات الكبيرة.'); }
    const rd = new FileReader();
    rd.onload = () => {
        feedUploadText = String(rd.result);
        document.getElementById('feedFileName').textContent = f.name + ' (' + Math.round(f.size / 1024) + ' كيلوبايت)';
        const n = f.name.toLowerCase();
        document.getElementById('feedType').value = n.endsWith('.json') ? 'json' : n.endsWith('.xml') ? 'xml' : 'csv';
        feedToggleType(); setErr('feedFormError', '');
    };
    rd.readAsText(f, 'utf-8');
}

function openFeedModal(id) {
    const c = id ? (feedSources[id] || {}) : {}, src = c.source || {}, map = c.mapping || {};
    feedUploadText = null;
    document.getElementById('feedModalTitle').textContent = id ? 'تعديل مصدر المتجر' : 'إضافة مصدر متجر';
    const idInp = document.getElementById('feedIdInput');
    idInp.value = id || ''; idInp.disabled = !!id;
    const meta = (id && allStoresMeta[id]) || {};
    document.getElementById('feedLabelInput').value = c.label || meta.label || '';
    const sel = document.getElementById('feedColorInput');
    sel.innerHTML = Object.keys(STORE_BADGES).map(k => `<option value="${esc(k)}">${esc(STORE_BADGES[k])}</option>`).join('');
    sel.value = c.css_class || meta.cssClass || 'badge-blue';
    document.getElementById(src.upload ? 'feedModeUpload' : 'feedModeUrl').checked = true;
    document.getElementById('feedUrlInput').value = src.url || '';
    document.getElementById('feedFileInput').value = '';
    document.getElementById('feedFileName').textContent = src.upload ? 'فيه ملف مرفوع سابقاً (ارفع ملف جديد لو تبي تستبدله)' : '';
    document.getElementById('feedType').value = src.type || 'csv';
    document.getElementById('feedItemsKey').value = src.items_key || '';
    document.getElementById('feedItemTag').value = src.item_tag || '';
    document.getElementById('feedAffiliate').value = c.affiliate_url || '';
    document.getElementById('feedMinDisc').value = c.min_discount != null ? c.min_discount : 5;
    document.getElementById('feedStale').value = c.stale_days != null ? c.stale_days : 3;
    document.getElementById('feedMaxAi').value = c.max_ai_calls != null ? c.max_ai_calls : 50;
    document.getElementById('feedEnabled').checked = c.enabled !== false;
    const cols = ((feedJobs[id] || {}).result || {}).columns || [];
    document.getElementById('feedColList').innerHTML = cols.map(x => `<option value="${esc(x)}">`).join('');
    document.getElementById('feedMapBox').innerHTML = FEED_FIELDS.map(([k, l]) =>
        `<label>${esc(l)}<input class="modal-input fm" data-f="${k}" list="feedColList" value="${esc(map[k] || '')}" placeholder="تلقائي" dir="ltr"></label>`).join('');
    document.getElementById('feedCatRows').innerHTML = '';
    let cm = c.category_map || [];
    if (!Array.isArray(cm)) cm = Object.entries(cm).map(([k, v]) => ({ k: k, main: v[0], sub: v[1] }));
    cm.forEach(e => e && addFeedCatRow(e.k, e.main, e.sub));
    const dc = c.default_category || [];
    const dm = document.getElementById('feedDefMain');
    dm.innerHTML = allMainCats().map(m => `<option value="${esc(m)}">${esc(m)}</option>`).join('');
    dm.value = dc[0] || 'أقسام أخرى';
    feedDefMainChanged(dc[1] || 'عام');
    feedToggleSource(); feedToggleType(); setErr('feedFormError', '');
    openModal('feedModal');
}
function feedDefMainChanged(cur) {
    const s = document.getElementById('feedDefSub');
    setSelectOptions(s, subCatsOf(document.getElementById('feedDefMain').value), typeof cur === 'string' ? cur : '');
}

async function saveFeed(thenPreview) {
    const id = document.getElementById('feedIdInput').value.trim().toLowerCase();
    const label = document.getElementById('feedLabelInput').value.trim();
    const upload = document.getElementById('feedModeUpload').checked;
    const url = document.getElementById('feedUrlInput').value.trim();
    const aff = document.getElementById('feedAffiliate').value.trim();
    const existing = feedSources[id];
    const isNew = !document.getElementById('feedIdInput').disabled;
    if (!/^[a-z0-9_]{2,30}$/.test(id)) return setErr('feedFormError', 'المعرّف: إنجليزي صغير وأرقام و _ فقط (2 إلى 30 حرف).');
    if (FEED_RESERVED.includes(id)) return setErr('feedFormError', 'هذا المعرّف محجوز (نون وأمازون لهم بوتات خاصة).');
    if (isNew && existing) return setErr('feedFormError', 'فيه مصدر بنفس المعرّف، عدّله من القائمة.');
    if (!label) return setErr('feedFormError', 'اكتب اسم المتجر الظاهر للزوار.');
    if (upload) {
        if (!feedUploadText && !(existing && existing.source && existing.source.upload)) return setErr('feedFormError', 'اختر ملف المنتجات.');
    } else if (!/^https?:\/\//i.test(url)) return setErr('feedFormError', 'رابط الملف لازم يبدأ بـ http:// أو https://');
    if (aff && !/\{url(_encoded)?\}/.test(aff)) return setErr('feedFormError', 'رابط الإحالة لازم يحتوي {url} أو {url_encoded} مكان رابط المنتج.');

    const type = document.getElementById('feedType').value;
    const source = { type: type };
    if (upload) source.upload = true; else source.url = url;
    if (type === 'json' && document.getElementById('feedItemsKey').value.trim()) source.items_key = document.getElementById('feedItemsKey').value.trim();
    if (type === 'xml') source.item_tag = document.getElementById('feedItemTag').value.trim() || 'item';
    const mapping = {};
    document.querySelectorAll('#feedMapBox .fm').forEach(i => { if (i.value.trim()) mapping[i.dataset.f] = i.value.trim(); });
    const catMap = [];
    document.querySelectorAll('#feedCatRows .feed-catrow').forEach(r => {
        const k = r.querySelector('.fc-k').value.trim();
        if (k) catMap.push({ k: k, main: r.querySelector('.fc-m').value, sub: r.querySelector('.fc-s').value });
    });
    const clamp = (v, lo, hi, d) => { const n = parseInt(v, 10); return isNaN(n) ? d : Math.min(hi, Math.max(lo, n)); };
    const cfg = {
        label: label, css_class: document.getElementById('feedColorInput').value || 'badge-blue',
        enabled: document.getElementById('feedEnabled').checked, source: source,
        mapping: Object.keys(mapping).length ? mapping : null,
        affiliate_url: aff || null,
        min_discount: clamp(document.getElementById('feedMinDisc').value, 0, 95, 5),
        stale_days: clamp(document.getElementById('feedStale').value, 1, 90, 3),
        max_ai_calls: clamp(document.getElementById('feedMaxAi').value, 0, 1000, 50),
        category_map: catMap.length ? catMap : null,
        default_category: [document.getElementById('feedDefMain').value, document.getElementById('feedDefSub').value]
    };
    try {
        if (upload && feedUploadText) await database.ref('feedUploads/' + id).set(feedUploadText);
        await database.ref('storeSources/' + id).update(cfg);
        // يظهر المتجر في التطبيق ولوحة التحكم (بدون مسح تصنيفاته لو موجود)
        const m = allStoresMeta[id];
        await database.ref('metadata/stores/' + id).update({ label: label, cssClass: cfg.css_class, isHidden: m ? !!m.isHidden : false });
        if (typeof fetchStores === 'function') fetchStores();
    } catch (e) { return setErr('feedFormError', 'تعذر الحفظ: ' + e.message); }
    closeModals();
    if (thenPreview) feedRequest(id, 'preview');
}
