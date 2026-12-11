// =====================================================================
// تبويب "الكوبونات": كود خصم لمتجر بوقت انتهاء محدد. يظهر داخل كروت منتجات هذا المتجر بالتطبيق مع أيقونة نسخ.
// coupons/<id> = {store, code, note, terms, noExpiry, expires_at, isHidden, timestamp}
// القراءة عامة (التطبيق)، والكتابة للأدمن فقط (قواعد Firebase). أمازون مستبعد (سياستهم تمنع الخصومات).
// =====================================================================
let couponsData = {}, couponsListening = false, couponEditId = null, cpStoresSig = '';

function startCouponsListener() {
    if (couponsListening) return;
    couponsListening = true;
    database.ref('coupons').on('value', s => { couponsData = s.exists() ? s.val() : {}; renderCoupons(); },
        e => { couponsListening = false; console.warn('coupons denied', e); setErr('cpError', 'تعذر قراءة الكوبونات: انشر قواعد Firebase الجديدة (coupons).'); });
}

function cpStoreIds() { return Object.keys(allStoresMeta).filter(id => id !== 'all' && id !== 'amazon'); }
function cpStoreLabel(id) { return (allStoresMeta[id] && allStoresMeta[id].label) || id; }
function cpIsExpired(c) { return Number(c.expires_at) > 0 && Number(c.expires_at) <= Date.now(); }
function cpToLocalInput(ms) { const d = new Date(Number(ms)); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }

function fillCouponStoresIfNeeded() {
    const sig = cpStoreIds().join(',');
    if (sig === cpStoresSig) return;
    cpStoresSig = sig;
    const sel = document.getElementById('cpStore'), flt = document.getElementById('cpFilter');
    if (!sel) return;
    const ids = cpStoreIds(), cur = sel.value, fcur = flt ? flt.value : '';
    const opts = ids.map(id => `<option value="${esc(id)}">${esc(cpStoreLabel(id))}</option>`).join('');
    sel.innerHTML = '<option value="">— اختر المتجر —</option>' + opts;
    sel.value = ids.includes(cur) ? cur : '';
    if (flt) { flt.innerHTML = '<option value="">كل المتاجر</option>' + opts; flt.value = ids.includes(fcur) ? fcur : ''; }
}

// اختصارات المدة: تعبّي خانة تاريخ الانتهاء (وتقدر تعدّلها يدوياً)
function cpApplyPreset() {
    const h = document.getElementById('cpPreset').value;
    if (h) document.getElementById('cpEnd').value = cpToLocalInput(Date.now() + Number(h) * 3600000);
}

function resetCouponForm() {
    couponEditId = null;
    ['cpCode', 'cpNote', 'cpEnd', 'cpTerms'].forEach(id => { const e = document.getElementById(id); if (e) e.value = ''; });
    document.getElementById('cpStore').value = '';
    document.getElementById('cpPreset').value = '';
    document.getElementById('cpNoExpiry').checked = false;
    setErr('cpError', '');
    document.getElementById('cpSaveBtn').innerHTML = '<i class="fa-solid fa-floppy-disk"></i> إضافة الكوبون';
    document.getElementById('cpCancelBtn').style.display = 'none';
}

async function saveCoupon() {
    const v = id => document.getElementById(id).value.trim();
    const store = v('cpStore'), code = v('cpCode'), endStr = v('cpEnd');
    if (!store || !allStoresMeta[store] || store === 'amazon') return setErr('cpError', 'اختر المتجر (من المتاجر المضافة، وأمازون غير مدعوم).');
    if (!/^\S{3,40}$/.test(code)) return setErr('cpError', 'الكود من 3 إلى 40 حرف بدون مسافات.');
    const noExpiry = document.getElementById('cpNoExpiry').checked;
    const end = noExpiry ? 4102444800000 : endStr ? new Date(endStr).getTime() : 0;     // سنة 2100 = بدون انتهاء
    if (!end || isNaN(end)) return setErr('cpError', 'حدد تاريخ ووقت انتهاء الكوبون (إلزامي): الكوبونات لها صلاحية محددة.');
    if (end <= Date.now()) return setErr('cpError', 'وقت الانتهاء لازم يكون بالمستقبل.');
    const dup = Object.entries(couponsData).find(([id, c]) => id !== couponEditId && c.store === store && String(c.code).toLowerCase() === code.toLowerCase());
    if (dup) return setErr('cpError', 'هذا الكود موجود مسبقاً لنفس المتجر.');
    setErr('cpError', '');
    const old = couponEditId ? (couponsData[couponEditId] || {}) : {};
    const item = { ...old, store, code: code.slice(0, 40), note: v('cpNote').slice(0, 30), terms: v('cpTerms').slice(0, 300), noExpiry, expires_at: end, timestamp: old.timestamp || Date.now(), isHidden: !!old.isHidden };
    const id = couponEditId || ('cp_' + Date.now());
    const btn = document.getElementById('cpSaveBtn'); btn.disabled = true;
    try { await database.ref('coupons/' + id).set(item); resetCouponForm(); }
    catch (e) { setErr('cpError', 'تعذر الحفظ: ' + e.message); }
    btn.disabled = false;
}

function editCoupon(id) {
    const c = couponsData[id]; if (!c) return;
    couponEditId = id;
    document.getElementById('cpStore').value = c.store || '';
    document.getElementById('cpCode').value = c.code || '';
    document.getElementById('cpNote').value = c.note || '';
    document.getElementById('cpPreset').value = '';
    document.getElementById('cpEnd').value = Number(c.expires_at) > 0 && !c.noExpiry ? cpToLocalInput(c.expires_at) : '';
    document.getElementById('cpTerms').value = c.terms || '';
    document.getElementById('cpNoExpiry').checked = !!c.noExpiry;
    document.getElementById('cpSaveBtn').innerHTML = '<i class="fa-solid fa-floppy-disk"></i> حفظ التعديل';
    document.getElementById('cpCancelBtn').style.display = '';
    document.getElementById('cpForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
async function toggleCoupon(id) {
    const c = couponsData[id]; if (!c) return;
    try { await database.ref('coupons/' + id + '/isHidden').set(!c.isHidden); } catch (e) { setErr('cpError', 'تعذر التحديث: ' + e.message); }
}
async function deleteCoupon(id) {
    const c = couponsData[id]; if (!c) return;
    if (!confirm('حذف الكوبون ' + c.code + ' نهائياً؟')) return;
    try { await database.ref('coupons/' + id).remove(); if (couponEditId === id) resetCouponForm(); } catch (e) { setErr('cpError', 'تعذر الحذف: ' + e.message); }
}
async function cleanExpiredCoupons() {
    const ids = Object.keys(couponsData).filter(id => cpIsExpired(couponsData[id]));
    if (!ids.length) return setErr('cpError', 'ما فيه كوبونات منتهية.');
    if (!confirm('حذف ' + ids.length + ' كوبون منتهٍ نهائياً؟')) return;
    const u = {}; ids.forEach(id => { u['coupons/' + id] = null; });
    try { await database.ref().update(u); setErr('cpError', ''); } catch (e) { setErr('cpError', 'تعذر الحذف: ' + e.message); }
}

function renderCoupons() {
    fillCouponStoresIfNeeded();
    const body = document.getElementById('cpBody');
    if (!body) return;
    const f = (document.getElementById('cpFilter') || {}).value || '';
    const rows = Object.entries(couponsData).filter(([, c]) => c && (!f || c.store === f)).sort((a, b) => (b[1].timestamp || 0) - (a[1].timestamp || 0));
    body.innerHTML = rows.length ? rows.map(([id, c]) => {
        const exp = cpIsExpired(c);
        const st = exp ? '<span class="feed-chip off">منتهي</span>' : c.isHidden ? '<span class="feed-chip run">مخفي</span>' : '<span class="feed-chip on">ظاهر</span>';
        return `<tr>
            <td>${esc(cpStoreLabel(c.store))}</td>
            <td dir="ltr"><b>${esc(c.code)}</b>${c.note ? ` <small class="hint-inline" dir="auto">${esc(c.note)}</small>` : ''}</td>
            <td>${c.noExpiry ? 'بدون انتهاء' : Number(c.expires_at) > 0 ? esc(fmtExpiry(c.expires_at)) : '—'}</td>
            <td>${st}</td>
            <td>
                <button class="action-btn edit-btn" onclick="editCoupon(${attr(id)})" title="تعديل"><i class="fa-solid fa-pen-to-square"></i></button>
                <button class="action-btn" onclick="toggleCoupon(${attr(id)})" title="${c.isHidden ? 'إظهار' : 'إخفاء'}"><i class="fa-solid ${c.isHidden ? 'fa-eye' : 'fa-eye-slash'}"></i></button>
                <button class="action-btn" onclick="editStore(${attr(c.store)})" title="اسم المتجر وصورته"><i class="fa-solid fa-store"></i></button>
                <button class="action-btn delete-btn" onclick="deleteCoupon(${attr(id)})" title="حذف"><i class="fa-solid fa-trash"></i></button>
            </td></tr>`;
    }).join('') : '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:24px;">لا توجد كوبونات.</td></tr>';
}
