// =====================================================================
// تبويب "الشركات والروابط": سجل لكل شركة عندنا: من أي شبكة/برنامج، ورابط لوحة الشراكة، ومن وين نجيب روابط المنتجات، وحالتها.
// الحفظ بمسار analytics/sources/<id> (للأدمن فقط حسب قواعد Firebase). لا تكتب فيه كلمات سر.
// =====================================================================
let srcData = {}, srcListening = false, srcEditId = null;

// خيارات جاهزة: اختيار بدل النسخ واللصق. اختيار الشبكة يعبّي روابطها تلقائياً.
const SRC_NETWORKS = {
    'Amazon Associates (أمازون)': { dash: 'https://affiliate-program.amazon.sa', links: 'https://www.amazon.sa/deals' },
    'Admitad': { dash: 'https://www.admitad.com', links: 'https://www.admitad.com' },
    'LinkAraby': { dash: 'https://www.linkaraby.com', links: 'https://www.linkaraby.com' },
    'AliExpress Affiliate Portal': { dash: 'https://portals.aliexpress.com', links: 'https://portals.aliexpress.com' },
    'Impact': { dash: 'https://impact.com', links: 'https://impact.com' },
    'DCM': { dash: '', links: '' },
    'برنامج نون للشركاء': { dash: '', links: 'https://www.noon.com/saudi-ar/' },
    'مباشر من الشركة': { dash: '', links: '' },
    'أخرى': { dash: '', links: '' }
};
const SRC_HOW = ['Deeplink من لوحة الشبكة', 'API (أداة جاهزة)', 'توليد رابط من حساب الشراكة', 'من صفحة العروض بالمتجر', 'Feed / ملف منتجات', 'مباشر من الشركة', 'أخرى'];
const SRC_STATUS = ['نشط', 'بانتظار الموافقة', 'قيد التقديم', 'قيد الدراسة', 'مخفي', 'متوقف / محذوف'];

function srcOpts(list, cur, placeholder) {
    const all = list.slice();
    if (cur && !all.includes(cur)) all.push(cur);          // قيمة قديمة مو بالقائمة تبقى ظاهرة
    return `<option value="">${placeholder}</option>` + all.map(x => `<option value="${esc(x)}"${x === cur ? ' selected' : ''}>${esc(x)}</option>`).join('');
}
function srcFillSelects(r) {
    r = r || {};
    const ids = Object.keys(allStoresMeta).filter(id => id !== 'all');
    const sel = document.getElementById('src_store');
    sel.innerHTML = '<option value="">— اختر الشركة/المتجر —</option>' + ids.map(id => `<option value="${esc(id)}"${id === r.store ? ' selected' : ''}>${esc((allStoresMeta[id] && allStoresMeta[id].label) || id)}</option>`).join('') + '<option value="__other"' + (r.store === '__other' ? ' selected' : '') + '>شركة أخرى (غير موجودة بالتطبيق)</option>';
    document.getElementById('src_network').innerHTML = srcOpts(Object.keys(SRC_NETWORKS), r.network, '— الشبكة/البرنامج —');
    document.getElementById('src_linksNote').innerHTML = srcOpts(SRC_HOW, r.linksNote, '— كيف نجيب الرابط —');
    document.getElementById('src_status').innerHTML = srcOpts(SRC_STATUS, r.status, '— الحالة —');
}
function srcPickStore() {
    const id = document.getElementById('src_store').value, n = document.getElementById('src_name');
    if (id && id !== '__other' && !n.value) n.value = (allStoresMeta[id] && allStoresMeta[id].label) || id;
}
function srcPickNetwork() {
    const n = SRC_NETWORKS[document.getElementById('src_network').value];
    if (!n) return;
    if (n.dash) document.getElementById('src_dashUrl').value = n.dash;
    if (n.links) document.getElementById('src_linksUrl').value = n.links;
}
async function srcQuickStatus(id, v) { await database.ref('analytics/sources/' + id).update({ status: v, updated: Date.now() }); }

function startSourcesListener() {
    if (srcListening) return;
    srcListening = true;
    srcFillSelects();
    database.ref('analytics/sources').on('value', s => { srcData = s.exists() ? s.val() : {}; renderSources(); },
        e => { srcListening = false; console.warn('sources denied', e); setErr('srcError', 'تعذر قراءة السجل: تأكد من تسجيل الدخول.'); });
}

function srcLink(u, label) {
    const s = safeUrl(u);
    return s ? `<a href="${esc(s)}" target="_blank" rel="noopener noreferrer" style="color:var(--primary,#6c5ce7);">${esc(label || 'فتح')} <i class="fa-solid fa-arrow-up-right-from-square" style="font-size:11px;"></i></a>` : '<span style="color:var(--text-muted);">—</span>';
}

function renderSources() {
    const body = document.getElementById('srcBody');
    if (!body) return;
    const q = (document.getElementById('srcSearch').value || '').trim().toLowerCase();
    const rows = Object.entries(srcData).map(([id, v]) => Object.assign({ id }, v))
        .filter(r => !q || [r.name, r.network, r.status, r.notes].join(' ').toLowerCase().includes(q))
        .sort((a, b) => (a.order || 99) - (b.order || 99) || String(a.name).localeCompare(String(b.name), 'ar'));
    body.innerHTML = rows.length ? rows.map(r => `
        <tr>
            <td><b>${esc(r.name)}</b>${r.store ? `<span class="cell-sub">متجر: ${esc(r.store)}</span>` : ''}</td>
            <td>${esc(r.network || '—')}</td>
            <td>${srcLink(r.dashUrl, 'لوحة الشراكة')}</td>
            <td>${srcLink(r.linksUrl, 'مكان الروابط')}${r.linksNote ? `<span class="cell-sub">${esc(r.linksNote)}</span>` : ''}</td>
            <td><select class="modal-input" style="min-width:130px;" onchange="srcQuickStatus(${attr(r.id)}, this.value)">${srcOpts(SRC_STATUS, r.status, '—')}</select></td>
            <td style="max-width:260px;white-space:normal;font-size:12px;">${esc(r.notes || '')}</td>
            <td>
                <button class="action-btn edit-btn" onclick="editSource(${attr(r.id)})" title="تعديل"><i class="fa-solid fa-pen-to-square"></i></button>
                <button class="action-btn delete-btn" onclick="deleteSource(${attr(r.id)})" title="حذف"><i class="fa-solid fa-trash"></i></button>
            </td>
        </tr>`).join('') : '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:24px;">لا يوجد شي.</td></tr>';
}

const SRC_FIELDS = ['name', 'network', 'dashUrl', 'linksUrl', 'linksNote', 'status', 'store', 'notes'];

function resetSourceForm() {
    srcEditId = null;
    SRC_FIELDS.forEach(f => { document.getElementById('src_' + f).value = ''; });
    srcFillSelects();
    document.getElementById('srcSaveBtn').innerHTML = '<i class="fa-solid fa-floppy-disk"></i> إضافة';
    document.getElementById('srcCancelBtn').style.display = 'none';
    setErr('srcError', '');
}

function editSource(id) {
    const r = srcData[id]; if (!r) return;
    srcEditId = id;
    srcFillSelects(r);
    SRC_FIELDS.forEach(f => { document.getElementById('src_' + f).value = r[f] || ''; });
    document.getElementById('srcSaveBtn').innerHTML = '<i class="fa-solid fa-floppy-disk"></i> حفظ التعديل';
    document.getElementById('srcCancelBtn').style.display = '';
    document.getElementById('src_name').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function saveSource() {
    const v = {};
    SRC_FIELDS.forEach(f => { v[f] = document.getElementById('src_' + f).value.trim(); });
    if (!v.name) return setErr('srcError', 'اسم الشركة مطلوب.');
    for (const f of ['dashUrl', 'linksUrl']) if (v[f] && !/^https?:\/\//i.test(v[f])) return setErr('srcError', 'الروابط لازم تبدأ بـ https://');
    v.updated = Date.now();
    if (srcEditId && srcData[srcEditId] && srcData[srcEditId].order) v.order = srcData[srcEditId].order;
    try {
        const ref = srcEditId ? database.ref('analytics/sources/' + srcEditId) : database.ref('analytics/sources').push();
        await ref.update(v);
        resetSourceForm();
    } catch (e) { console.error(e); setErr('srcError', 'تعذر الحفظ: ' + (e.message || 'تأكد من تسجيل الدخول.')); }
}

async function deleteSource(id) {
    const r = srcData[id];
    if (r && confirm(`حذف «${r.name}» من السجل؟`)) await database.ref('analytics/sources/' + id).remove();
}
