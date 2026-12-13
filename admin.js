// admin.js
// ضع هنا apiKey و authDomain من: Firebase Console > Project settings > Your apps (Web)
const firebaseConfig = {
    apiKey: "AIzaSyCetjJ1u4IDEQewONkJOLGKN4GmNCoNJc4",
    authDomain: "proj-5252.firebaseapp.com",
    databaseURL: "https://proj-5252-default-rtdb.firebaseio.com"
};
if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}
const database = firebase.database();

let allStoresMeta = {};
let allBrandsMeta = {};
let allCategories = {};
let allProducts = [];
let allMessages = [];
let editingOrig = null; // المسار الأصلي للمنتج قيد التعديل (لنقله بدل تكراره)
let totalUsers = 0;
let currentMaintenanceMode = false;

// --- 🛡️ حماية XSS ---
function esc(v) {
    return String(v ?? '').replace(/[&<>"'`]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','`':'&#96;'}[c]));
}
function attr(v) { return esc(JSON.stringify(String(v ?? ''))); }
// المنتجات بالقاعدة المحلية: اللوحة تعرضها للقراءة فقط من ملفات الموقع (/data) لحد ما ترجع للسحابة
const ADMIN_RO = () => !window.ADMIN_READ_PRODUCTS;
function roBlocked() {
    if (!ADMIN_RO()) return false;
    alert('المنتجات للعرض فقط حالياً (قاعدتها على الكمبيوتر). التعديل يتم بطلبك من Claude.');
    return true;
}
function safeUrl(u) {
    if (!u || !String(u).trim()) return '';
    if (/^data:image\/(png|jpeg|gif|webp|svg\+xml);base64,[A-Za-z0-9+\/=]+$/.test(String(u))) return String(u);
    try { const x = new URL(u, location.href); return (x.protocol === 'https:' || x.protocol === 'http:') ? x.href : ''; }
    catch (e) { return ''; }
}
function editProductById(store, id) {
    const p = allProducts.find(x => x.store === store && x.id === id);
    if (p) editProduct(p);
}

// الدخول بحساب قوقل فقط (إيميل المالك ومفعّل)
const ADMIN_GOOGLE_EMAIL = 'baslfize@gmail.com';
const isAdminUser = u => !!u && u.email === ADMIN_GOOGLE_EMAIL && u.emailVerified;

// --- 🗂️ التصنيفات المعتمدة (نفس أسماء الموقع والبوتات) ---
const TAXONOMY = {
    "العطور": ["عطور نسائية", "عطور رجالية", "عطور للجنسين", "بخور وعود"],
    "الأجهزة المنزلية": ["ثلاجات وغسالات", "مكيفات ومراوح", "سخانات ودفايات", "أجهزة منزلية أخرى"],
    "الألعاب": ["ألعاب جماعية", "ألعاب ورقية وألغاز", "ألعاب تعليمية وإبداعية", "ألعاب تسلية"],
    "الصحة والتغذية": ["فيتامينات ومكملات", "عناية صحية", "أجهزة صحية"],
    "الحيوانات الأليفة": ["مستلزمات القطط", "مستلزمات الكلاب", "طيور وأسماك"],
    "الرياضة": ["أدوات رياضية", "تيشيرتات وقمصان", "جاكيتات وهوديز", "بناطيل وشورتات", "قبعات", "أحذية", "أطقم وبدلات", "ملابس داخلية", "جوارب", "شنط ومحافظ", "ملابس سباحة", "ملابس وأحذية رياضية", "كرات وألعاب ملاعب", "دراجات وسكوترات"],
    "الإلكترونيات": ["جوالات وملحقاته", "سماعات أذن", "سماعات رأس", "مكبرات صوت", "باور بانك", "راوترات ومقويات شبكة", "كاميرات وعدسات", "تلفزيونات", "ملحقات إلكترونية", "لابتوبات", "لابتوبات قيمنق"],
    "قيمنق": ["أجهزة الكونسول", "سماعات قيمنق", "ملحقات قيمنق", "شاشات قيمنق", "ألعاب فيديو", "لابتوبات قيمنق"],
    "البي سي": ["معالجات", "كروت شاشة", "لوحات أم", "ذاكرة RAM", "تخزين داخلي", "تخزين خارجي وفلاشات", "مزودات طاقة", "كيسات", "تبريد ومعجون حراري", "كيبورد وماوس", "شاشات كمبيوتر", "كاميرات ويب ومايكات", "محولات وكابلات", "حقائب وحوامل لابتوب", "أجهزة كمبيوتر مكتبية", "قطع الكمبيوتر", "ملحقات الكمبيوتر"],
    "الأحذية": ["أحذية رجالية", "أحذية نسائية", "أحذية رياضية رجالية", "أحذية رياضية نسائية", "أحذية رياضية للجنسين", "أحذية أطفال"],
    "كراسي ومكاتب": ["كراسي مكتب", "كراسي قيمنق", "مكاتب وطاولات"],
    "كاميرات مراقبة": ["كاميرات منزلية", "كاميرات خارجية", "ملحقات المراقبة"],
    "طابعات ثلاثية الأبعاد": ["طابعات", "خيوط وراتنج", "أدوات وملحقات"],
    "القهوة": ["مكائن القهوة", "مطاحن القهوة", "عدة وإكسسوارات القهوة"],
    "الساعات واللياقة": ["ساعات ذكية", "أجهزة لياقة"],
    "التخييم والرحلات": ["معدات تخييم", "إضاءة وطاقة"],
    "السيارات وملحقاتها": ["إكسسوارات داخلية", "ديكور سيارة", "مراتب ومقاعد وأغطية", "معطرات سيارة", "إضاءة وليدات سيارة", "كاميرات وأجهزة تتبع", "شواحن وملحقات", "عناية وتنظيف السيارة", "قطع غيار وأدوات", "صوتيات وشاشات", "إطارات وملحقاتها", "زيوت وسوائل", "رحلات وسحب"],
    "النظارات": ["نظارات شمسية", "نظارات طبية", "عدسات لاصقة", "إكسسوارات النظارات"],
    "قسم الرجال": ["تيشيرتات وقمصان", "جاكيتات وهوديز", "بناطيل وشورتات", "قبعات", "ملابس سباحة", "أطقم وبدلات", "ملابس داخلية", "جوارب", "شنط ومحافظ", "أحذية", "مستلزمات رجالية", "ملابس وإكسسوارات"],
    "قسم النساء": ["تيشيرتات وقمصان", "جاكيتات وهوديز", "بناطيل وشورتات", "فساتين وتنانير", "قبعات", "ملابس سباحة", "أطقم وبدلات", "ملابس داخلية", "جوارب", "شنط ومحافظ", "أحذية", "مجوهرات وساعات", "ملابس وحقائب"],
    "العناية والجمال": ["أجهزة تجميل وشعر", "مكياج وعناية", "العناية بالفم والأسنان"],
    "المطابخ": ["أجهزة تحضير الطعام", "قدور ومقالي", "صحون وأطباق", "فناجيل وبيالات", "كاسات وأكواب", "ترامس ودلال", "صواني وتقديم", "أدوات ومستلزمات"],
    "أدوات المنزل": ["منظفات", "أدوات تنظيف وترتيب", "أدوات منزلية", "أثاث وتنظيم"],
    "قسم المكاتب": ["أجهزة مكتبية", "قرطاسية وأدوات"],
    "قسم الديكورات": ["إضاءة ذكية وليدات", "تحف ولوحات", "مفروشات ومعطرات"],
    "قسم الأطفال": ["تيشيرتات وقمصان", "جاكيتات وهوديز", "بناطيل وشورتات", "فساتين وتنانير", "قبعات", "ملابس سباحة", "أطقم وبدلات", "ملابس داخلية", "جوارب", "شنط ومحافظ", "أحذية", "ملابس ومواليد", "شنط وإكسسوارات", "ألعاب أطفال", "مستلزمات العناية", "عربات وكراسي"],
    "أقسام أخرى": ["عام"]
};
let productsLimit = 100;

// الأقسام الرئيسية = المعتمدة + أي قسم موجود فعلاً في المنتجات
function allMainCats() {
    const set = new Set(Object.keys(TAXONOMY));
    Object.keys(metaCatMap).forEach(k => set.add(k));
    allProducts.forEach(p => p.main_category && set.add(p.main_category));
    return [...set];
}
function subCatsOf(main) {
    const set = new Set(TAXONOMY[main] || []);
    (metaCatMap[main] || []).forEach(s => set.add(s));
    allProducts.forEach(p => { if (p.main_category === main && p.sub_category) set.add(p.sub_category); });
    return [...set];
}
function setSelectOptions(sel, values, current) {
    const list = [...values];
    if (current && !list.includes(current)) list.push(current); // قسم قديم/مخصص: لا نفقده
    sel.innerHTML = list.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
    if (current) sel.value = current;
}
function fillMainSelect(current) { setSelectOptions(document.getElementById('prodMainCatInput'), allMainCats(), current); }
function fillSubSelect(main, current) { setSelectOptions(document.getElementById('prodSubCatInput'), subCatsOf(main), current); }

// نسبة الخصم تُحسب تلقائياً من السعرين
function calcDiscount() {
    const now = parseFloat(document.getElementById('prodPriceNowInput').value);
    const before = parseFloat(document.getElementById('prodPriceBeforeInput').value);
    const disc = document.getElementById('prodDiscInput');
    const hint = document.getElementById('prodDiscHint');
    if (now > 0 && before > now) {
        disc.value = Math.round((before - now) / before * 100);
        hint.textContent = 'تم حساب الخصم تلقائياً: ' + disc.value + '%';
    } else if (before && before <= now) {
        hint.textContent = 'السعر قبل الخصم لازم يكون أكبر من السعر الحالي.';
    }
}
function getProdImg() {
    const el = document.getElementById('prodImgInput');
    return el.dataset.full || el.value.trim();
}
function setProdImg(value, isData) {
    const el = document.getElementById('prodImgInput');
    if (isData) { el.dataset.full = value; el.value = '(صورة مرفوعة من الجهاز)'; }
    else { delete el.dataset.full; el.value = value || ''; }
    previewProductImage();
}
function previewProductImage(fromTyping) {
    const el = document.getElementById('prodImgInput');
    if (fromTyping === true) delete el.dataset.full; // المستخدم كتب رابط بنفسه
    const url = safeUrl(getProdImg());
    const img = document.getElementById('prodImgPreview');
    if (url) { img.src = url; img.style.display = 'block'; } else { img.removeAttribute('src'); img.style.display = 'none'; }
}
async function processProductSource(source) {
    formError('');
    if (!source) return formError('اسحب ملف صورة أو صورة من موقع.');
    try {
        if (typeof source === 'string') { setProdImg(source, false); return; }
        if (source.size > 8 * 1024 * 1024) return formError('الصورة كبيرة جداً (الحد 8 ميجابايت).');
        setProdImg(await toProductImage(await loadImage(await fileToDataUrl(source))), true);
    } catch (e) {
        console.error(e);
        formError(e.message || 'تعذر معالجة الصورة.');
    }
}
function onProductImageFile(input) {
    const file = input.files && input.files[0];
    if (file) processProductSource(file);
    input.value = '';
}
function formError(msg) {
    const el = document.getElementById('prodFormError');
    el.textContent = msg || '';
    el.style.display = msg ? 'block' : 'none';
    return false;
}
// ---- العروض المؤقتة: expires_at (توقيت بالميلي ثانية). بعده يختفي المنتج من التطبيق ----
function fmtExpiry(ts) { return new Date(Number(ts)).toLocaleString('ar-SA', { dateStyle: 'short', timeStyle: 'short' }); }
function setExpiryOptions(existing) {
    const sel = document.getElementById('prodExpiryInput');
    if (!sel) return;
    [...sel.querySelectorAll('option[value="keep"]')].forEach(o => o.remove());
    if (Number(existing) > 0) {
        const o = document.createElement('option');
        o.value = 'keep';
        o.textContent = (Number(existing) <= Date.now() ? 'منتهي منذ ' : 'ينتهي ') + fmtExpiry(existing) + ' (إبقاء)';
        sel.insertBefore(o, sel.firstChild);
        sel.value = 'keep';
    } else sel.value = '';
}
function isExpired(p) { return Number(p.expires_at) > 0 && Number(p.expires_at) <= Date.now(); }
function discOf(p) { return Number(p.discount_percentage ?? p.disc_percent) || 0; }
function resetProductForm() {
    ['prodEditId', 'prodEditStore', 'prodNameInput', 'prodBrandInput', 'prodPriceNowInput', 'prodPriceBeforeInput',
     'prodDiscInput', 'prodLinkInput', 'prodDescInput'].forEach(id => document.getElementById(id).value = '');
    setProdImg('', false);
    setupImageDrop('prodDrop', 'prodImgFile', processProductSource);
    document.getElementById('prodDealInput').value = '';
    document.getElementById('prodHiddenInput').checked = false;
    setExpiryOptions(null);
    document.getElementById('prodDiscHint').textContent = 'تُحسب النسبة تلقائياً من السعرين، وتقدر تعدّلها يدوياً.';
    formError('');
    previewProductImage();
    editingOrig = null;
}

// ======================= أدوات الصور =======================
function loadImage(src) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('الملف ليس صورة صالحة'));
        img.src = src;
    });
}
function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = () => reject(new Error('تعذر قراءة الملف'));
        r.readAsDataURL(file);
    });
}
// شعار الماركة: مربع 256×256 شفاف، الصورة في المنتصف بهوامش ثابتة (يظهر الشعار واضحاً مهما كان مقاس الأصل)
const LOGO_SIZE = 256, LOGO_PAD = 20;
function toLogo(img) {
    const w = img.naturalWidth || img.width || LOGO_SIZE, h = img.naturalHeight || img.height || LOGO_SIZE;
    const c = document.createElement('canvas');
    c.width = c.height = LOGO_SIZE;
    const k = Math.min((LOGO_SIZE - 2 * LOGO_PAD) / w, (LOGO_SIZE - 2 * LOGO_PAD) / h);
    const dw = w * k, dh = h * k;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (LOGO_SIZE - dw) / 2, (LOGO_SIZE - dh) / 2, dw, dh);
    return c.toDataURL('image/png');
}
// صورة المنتج: أطول ضلع 600 بكسل، خلفية بيضاء، JPEG مضغوط
async function toProductImage(img) {
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    let max = 600, q = 0.82, out = '';
    for (let i = 0; i < 4; i++) {
        const k = Math.min(1, max / Math.max(w, h));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, c.width, c.height);
        out = c.toDataURL('image/jpeg', q);
        if (out.length < 220 * 1024) break; // حجم معقول داخل قاعدة البيانات
        max = Math.round(max * 0.8); q = Math.max(0.6, q - 0.08);
    }
    return out;
}
// الرابط من عملية سحب (صورة مسحوبة من موقع تجي كرابط أو كـ HTML)
function urlFromDrop(dt) {
    const uri = (dt.getData('text/uri-list') || '').split(/[\r\n]+/).find(l => l && !l.startsWith('#'));
    if (uri && /^https?:/i.test(uri)) return uri;
    const html = dt.getData('text/html') || '';
    const mm = html.match(/src=["']([^"']+)["']/i);
    if (mm && /^https?:/i.test(mm[1])) return mm[1];
    const txt = (dt.getData('text/plain') || '').trim();
    return /^https?:\/\//i.test(txt) ? txt : '';
}
function setupImageDrop(zoneId, fileInputId, onSource) {
    const z = document.getElementById(zoneId);
    if (!z || z.dataset.ready) return;
    z.dataset.ready = '1';
    ['dragenter', 'dragover'].forEach(ev => z.addEventListener(ev, e => { e.preventDefault(); z.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(ev => z.addEventListener(ev, e => { e.preventDefault(); z.classList.remove('over'); }));
    z.addEventListener('drop', e => {
        const dt = e.dataTransfer;
        const file = [...(dt.files || [])].find(f => f.type.startsWith('image/'));
        if (file) { onSource(file); return; }
        const url = urlFromDrop(dt);
        if (url) onSource(url); else onSource(null);
    });
    z.addEventListener('click', () => document.getElementById(fileInputId).click());
    z.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); document.getElementById(fileInputId).click(); } });
}

// ======================= التحديد والنقل =======================
let selectedProducts = new Set();
let lastFilteredKeys = [];
let metaCatMap = {};   // التصنيفات المعرّفة في الأدمن (metadata/stores/all/categories)
let moveCtx = null;
const prodKey = p => [p.store, p.main_category, p.sub_category, p.id].join('|');
function parseKey(k) { const [store, main, sub, id] = k.split('|'); return { store, main, sub, id }; }

async function loadMetaCats() {
    try {
        const snap = await database.ref('metadata/stores/all/categories').once('value');
        metaCatMap = {};
        (snap.exists() ? (snap.val() || []) : []).filter(Boolean).forEach(c => {
            metaCatMap[c.name] = (c.subsList || []).filter(s => s !== 'الكل');
        });
    } catch (e) { console.warn('metaCats', e); }
}

function toggleSel(key, on) {
    if (on) selectedProducts.add(key); else selectedProducts.delete(key);
    updateBulkBar();
}
function toggleSelectAll(on) {
    lastFilteredKeys.forEach(k => on ? selectedProducts.add(k) : selectedProducts.delete(k));
    document.querySelectorAll('#productsTableBody input[type=checkbox]').forEach(cb => cb.checked = on);
    updateBulkBar();
}
function clearSelection() {
    selectedProducts.clear();
    document.querySelectorAll('#productsTableBody input[type=checkbox]').forEach(cb => cb.checked = false);
    updateBulkBar();
}
function updateBulkBar() {
    const n = selectedProducts.size;
    const bar = document.getElementById('bulkBar');
    if (!bar) return;
    bar.style.display = n ? 'flex' : 'none';
    document.getElementById('bulkCount').textContent = `تم تحديد ${n} منتج`;
    const all = document.getElementById('selAllProducts');
    if (all) all.checked = n > 0 && lastFilteredKeys.length > 0 && lastFilteredKeys.every(k => selectedProducts.has(k));
}

function openMoveSelected() {
    openMoveModal([...selectedProducts].map(parseKey), `${selectedProducts.size} منتج محدد`, null);
}

function fillMoveMain(current) { setSelectOptions(document.getElementById('moveMainSelect'), allMainCats(), current); }
function fillMoveSub(current) {
    const main = document.getElementById('moveMainSelect').value;
    setSelectOptions(document.getElementById('moveSubSelect'), subCatsOf(main), current);
}
async function openMoveModal(items, label, after) {
    if (!items.length) { alert('لا توجد منتجات للنقل.'); return; }
    moveCtx = { items: items, after: after || null };
    const from = [...new Set(items.map(i => `${i.main} > ${i.sub}`))];
    document.getElementById('moveSummary').innerHTML =
        `سيتم نقل <b>${items.length}</b> منتج (${esc(label)}).<br><small style="color:var(--text-muted);">من: ${esc(from.slice(0, 4).join(' ، '))}${from.length > 4 ? ' ...' : ''}</small>`;
    fillMoveMain(allMainCats()[0]);
    fillMoveSub();
    setErr('moveFormError', '');
    openModal('moveModal');
}
async function confirmMove() {
    if (!moveCtx) return;
    const main = document.getElementById('moveMainSelect').value;
    const sub = document.getElementById('moveSubSelect').value;
    if (!main || !sub) return setErr('moveFormError', 'اختر القسم الرئيسي والفرعي الجديد.');
    const todo = moveCtx.items.filter(i => !(i.main === main && i.sub === sub));
    if (!todo.length) return setErr('moveFormError', 'المنتجات المحددة أصلاً في هذا القسم.');

    const btn = document.getElementById('moveConfirmBtn');
    btn.disabled = true;
    setErr('moveFormError', '');
    try {
        for (let i = 0; i < todo.length; i += 100) {   // دفعات: كل دفعة عملية واحدة متزامنة
            const chunk = todo.slice(i, i + 100);
            const snaps = await Promise.all(chunk.map(it => database.ref(`${SR(it.store)}/${it.main}/${it.sub}/${it.id}`).once('value')));
            const updates = {};
            snaps.forEach((snap, j) => {
                const it = chunk[j];
                if (!snap.exists()) return;
                const data = snap.val();
                if ('main_category' in data) data.main_category = main;
                if ('sub_category' in data) data.sub_category = sub;
                updates[`${SR(it.store)}/${main}/${sub}/${it.id}`] = data;
                updates[`${SR(it.store)}/${it.main}/${it.sub}/${it.id}`] = null;
            });
            await database.ref().update(updates);
            applyLocal(updates);
        }
        const after = moveCtx.after;
        moveCtx = null;
        selectedProducts.clear();
        closeModals();
        if (after) await after();
        alert(`تم نقل ${todo.length} منتج إلى: ${main} > ${sub}`);
    } catch (e) {
        console.error(e);
        setErr('moveFormError', 'تعذر النقل: ' + (e.message || 'تأكد من تسجيل الدخول.'));
    } finally {
        btn.disabled = false;
    }
}

// ======================= التقييمات =======================
const starsStr = n => '★'.repeat(n) + '☆'.repeat(5 - n);
// آخر تقييم لكل جهاز (حتى لا يتضخم المتوسط بتكرار نفس المستخدم)
function ratingStats() {
    const rated = allMessages.filter(x => Number(x.rating) >= 1 && Number(x.rating) <= 5);
    const latest = {}, latestIdByUser = {};
    [...rated].sort((a, b) => (Number(a.timestamp) || 0) - (Number(b.timestamp) || 0)).forEach(x => {
        const k = x.userHash || x.id;
        latest[k] = Number(x.rating); latestIdByUser[k] = x.id;
    });
    const latestIds = new Set(Object.values(latestIdByUser));
    const vals = Object.values(latest);
    const dist = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    vals.forEach(v => dist[v]++);
    const avg = vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : 0;
    return { total: rated.length, raters: vals.length, avg: avg, dist: dist, low: dist[1] + dist[2], latestIds: latestIds };
}
function renderRatingPanel() {
    const st = ratingStats();
    const avgTxt = st.raters ? st.avg.toFixed(1) : '-';
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    set('rpAvg', avgTxt); set('rpRaters', st.raters); set('rpTotal', st.total); set('rpLow', st.low);
    set('avgRatingStat', avgTxt); set('ratersCountStat', st.raters);
    const stars = document.getElementById('rpAvgStars');
    if (stars) stars.textContent = st.raters ? starsStr(Math.round(st.avg)) : '';
    const bars = document.getElementById('rpBars');
    if (!bars) return;
    bars.innerHTML = [5, 4, 3, 2, 1].map(n => {
        const pct = st.raters ? Math.round(st.dist[n] / st.raters * 100) : 0;
        return `<div class="rbar ${n <= 2 ? 'low' : ''}" onclick="setMsgFilter('r${n}')" title="عرض تقييمات ${n} نجوم">
            <span class="rl">${'★'.repeat(n)}</span>
            <span class="track"><span class="fill" style="width:${pct}%"></span></span>
            <span class="rn">${st.dist[n]} (${pct}%)</span>
        </div>`;
    }).join('');
}
function setMsgFilter(value) {
    document.getElementById('msgFilter').value = value;
    if (value === 'low') document.getElementById('msgSort').value = 'low';
    filterMessages();
    const tbl = document.getElementById('messagesTableBody');
    if (tbl) tbl.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ======================= حالة النظام =======================
const BOT_LABELS = { noon: 'بوت نون', amazon: 'بوت أمازون', auditor: 'المدقق (تحديث الأسعار)' };
const DAY = 86400000;

function ago(ms) {
    if (!ms) return '—';
    const d = Math.max(0, Date.now() - ms);
    if (d < 60000) return 'قبل لحظات';
    if (d < 3600000) return 'قبل ' + Math.floor(d / 60000) + ' دقيقة';
    if (d < DAY) return 'قبل ' + Math.floor(d / 3600000) + ' ساعة';
    return 'قبل ' + Math.floor(d / DAY) + ' يوم';
}
function fmtTime(ms) { return ms ? new Date(ms).toLocaleString('ar-SA') : '—'; }

function listenBotStatus() {
    database.ref('botStatus').on('value', snap => {
        botStatusData = snap.exists() ? snap.val() : {};
        renderSystemStatus();
    }, err => console.warn('botStatus read denied', err));
}
async function refreshSystemStatus() {
    await fetchProducts();
    try { const s = await database.ref('botStatus').once('value'); botStatusData = s.exists() ? s.val() : {}; } catch (e) {}
    renderSystemStatus();
}

function botState(s) {
    if (!s) return { cls: 'idle', text: '⚪ لم يُشغَّل بعد (أو لم يرسل حالته)' };
    const hb = Date.now() - (s.updated_at || 0);
    if (s.status === 'running') {
        return hb > 20 * 60000
            ? { cls: 'bad', text: '🔴 متوقف؟ آخر نبضة ' + ago(s.updated_at) }
            : { cls: 'live', text: '🟢 يشتغل الآن' };
    }
    if (s.status === 'error') return { cls: 'bad', text: '🔴 فشل في آخر دورة' };
    const age = Date.now() - (s.last_ok_at || s.finished_at || 0);
    return { cls: age > 3 * DAY ? 'warn' : 'ok', text: '✅ آخر دورة ناجحة ' + ago(s.last_ok_at || s.finished_at) };
}

function freshnessInfo() {
    const nowS = Date.now() / 1000;
    const bots = allProducts.filter(p => !p.manual_lock);
    const buckets = [
        { label: 'اليوم', cls: 'ok', n: 0, test: a => a < 1 },
        { label: '1–3 أيام', cls: 'ok', n: 0, test: a => a < 3 },
        { label: '3–7 أيام', cls: 'warn', n: 0, test: a => a < 7 },
        { label: 'أكثر من أسبوع', cls: 'low', n: 0, test: a => a >= 7 }
    ];
    let noDate = 0, newest = 0;
    bots.forEach(p => {
        if (!p.last_audit) { noDate++; return; }
        newest = Math.max(newest, p.last_audit);
        const age = (nowS - p.last_audit) / 86400;
        const b = buckets.find(x => x.test(age));
        if (b) b.n++;
    });
    return { buckets, noDate, newest, total: bots.length };
}

function renderSystemStatus() {
    // ---- التنبيه العلوي ----
    const alertEl = document.getElementById('statusAlert');
    const dot = document.getElementById('statusDot');
    let kind = '', msg = '';
    if (!allProducts.length) { kind = 'warn'; msg = 'لا توجد منتجات في القاعدة حالياً.'; }
    else { kind = 'ok'; msg = '✅ ' + allProducts.length + ' منتج في القاعدة.'; }
    if (alertEl) { alertEl.className = 'status-alert ' + kind; alertEl.textContent = msg; alertEl.style.display = 'block'; }
    if (dot) dot.style.display = kind === 'bad' ? 'inline-block' : 'none';

    // ---- صحة المنتجات ----
    const noImg = allProducts.filter(p => !(p.image_url || p.image)).length;
    const noLink = allProducts.filter(p => !(p.product_url || p.link || p.url)).length;
    const noBrand = allProducts.filter(p => !p.brand || p.brand === 'عام').length;
    const hidden = allProducts.filter(p => p.isHidden).length;
    const manual = allProducts.filter(p => p.manual_lock).length;
    const card = (n, label, bad) => `<div class="rating-card"><span class="rc-num" ${bad && n ? 'style="color:#ff6b6b;"' : ''}>${n}</span><span class="rc-label">${label}</span></div>`;
    document.getElementById('healthCards').innerHTML =
        card(noImg, 'بدون صورة', true) + card(noLink, 'بدون رابط شراء', true) + card(noBrand, 'بدون ماركة', false) + card(hidden, 'مخفية', false) + card(manual, 'معدّلة يدوياً 🔒', false);
}

// ======================= إحصائيات الاستخدام =======================
function barList(containerId, entries, labelOf, favs) {
    const el = document.getElementById(containerId);
    if (!el) return;
    // النقاط كسور (تضاؤل زمني): نعرضها أرقاماً صحيحة ونخفي ما يقل عن 1
    favs = favs || {};
    const pts = Object.fromEntries(entries.map(([k, v]) => [k, Math.round(v)]));
    const top = [...new Set([...Object.keys(pts), ...Object.keys(favs)])].map(k => [k, pts[k] || 0]).filter(([k, v]) => v > 0 || favs[k])
        .sort((a, b) => b[1] - a[1] || (favs[b[0]] || 0) - (favs[a[0]] || 0)).slice(0, 8);
    const max = Math.max(1, ...top.map(([, v]) => v));
    el.innerHTML = top.length ? top.map(([k, v]) => `
        <div class="rbar static"><span class="rl txt" title="${esc(labelOf(k))}">${esc(labelOf(k))}</span>
        <span class="track"><span class="fill" style="width:${Math.round(v / max * 100)}%"></span></span><span class="rn" title="نقاط الاهتمام · عدد المفضلات">${v} · ❤${favs[k] || 0}</span></div>`).join('')
        : '<span style="color:var(--text-muted); font-size:13px;">لا توجد بيانات بعد.</span>';
}

async function loadUsageStats(force) {
    if (force) {
        try { const s = await database.ref('users').once('value'); usersData = s.exists() ? s.val() : {}; } catch (e) { console.warn(e); }
        try { const v = await database.ref('analytics/visits').once('value'); allVisits = v.exists() ? Object.values(v.val()) : []; } catch (e) {}
    }
    renderUsageStats();
}

function renderUsageStats() {
    if (!document.getElementById('usageCats')) return;
    const sum = { cats: {}, subs: {}, brands: {}, stores: {} };
    const favCount = {};
    let tracked = 0, favTotal = 0;
    Object.values(usersData || {}).forEach(u => {
        if (u && u.profile) {
            tracked++;
            ['cats', 'subs', 'brands', 'stores'].forEach(k => {
                Object.entries(u.profile[k] || {}).forEach(([name, w]) => { sum[k][name] = (sum[k][name] || 0) + Number(w || 0); });
            });
        }
        Object.keys((u && u.favorites) || {}).forEach(id => { favCount[id] = (favCount[id] || 0) + 1; favTotal++; });
    });
    const users = Object.keys(usersData || {}).length;
    // الأسماء القديمة كانت تُسجَّل بدون همزات: ندمجها مع الاسم المعتمد
    const nrm = s => String(s).replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').toLowerCase();
    const known = {};
    allMainCats().forEach(c => { known[nrm(c)] = c; subCatsOf(c).forEach(s => { known[nrm(s)] = known[nrm(s)] || s; }); });
    ['cats', 'subs'].forEach(k => {
        const merged = {};
        Object.entries(sum[k]).forEach(([name, w]) => { const key = known[nrm(name)] || name; merged[key] = (merged[key] || 0) + w; });
        sum[k] = merged;
    });
    // عدد المفضلات لكل قسم/فرع/ماركة/متجر (من منتجات المفضلة الموجودة حالياً)
    const favBy = { cats: {}, subs: {}, brands: {}, stores: {} };
    const prodById = {}; allProducts.forEach(p => { prodById[p.id] = p; });
    const keyOf = v => String(v || '').trim().toLowerCase().replace(/[.$#\[\]\/]/g, '_').slice(0, 60);   // نفس pKey بالتطبيق
    Object.entries(favCount).forEach(([id, n]) => {
        const p = prodById[id]; if (!p) return;
        [['cats', p.main_category], ['subs', p.sub_category], ['brands', p.brand], ['stores', p.store]].forEach(([k, v]) => {
            let key = keyOf(v); if (!key) return;
            if (k === 'cats' || k === 'subs') key = known[nrm(key)] || key;
            favBy[k][key] = (favBy[k][key] || 0) + n;
        });
    });
    const brandLabel = k => { const hit = Object.keys(allBrandsMeta).find(id => id.toLowerCase() === k); return hit ? allBrandsMeta[hit].label : k; };
    const storeLabel = k => { const hit = Object.keys(allStoresMeta).find(id => id.toLowerCase() === k); return hit ? allStoresMeta[hit].label : k; };

    document.getElementById('usageSummary').innerHTML = `
        <div class="rating-card"><span class="rc-num">${users}</span><span class="rc-label">إجمالي الأجهزة</span></div>
        <div class="rating-card"><span class="rc-num">${tracked}</span><span class="rc-label">أجهزة لها سجل تصفح</span></div>
        <div class="rating-card"><span class="rc-num">${favTotal}</span><span class="rc-label">إجمالي المفضلات</span></div>
        <div class="rating-card"><span class="rc-num">${tracked ? (favTotal / Math.max(users, 1)).toFixed(1) : '0'}</span><span class="rc-label">متوسط المفضلة لكل جهاز</span></div>`;
    barList('usageCats', Object.entries(sum.cats), k => k, favBy.cats);
    barList('usageSubs', Object.entries(sum.subs), k => k, favBy.subs);
    barList('usageBrands', Object.entries(sum.brands), brandLabel, favBy.brands);
    barList('usageStores', Object.entries(sum.stores), storeLabel, favBy.stores);

    // أكثر المنتجات إضافة للمفضلة
    const byId = {}; allProducts.forEach(p => { byId[p.id] = p; });
    const favAlive = Object.entries(favCount).filter(([id]) => byId[id]).sort((a, b) => b[1] - a[1]);
    const favGone = Object.entries(favCount).filter(([id]) => !byId[id]).reduce((s, [, n]) => s + n, 0);
    document.getElementById('topFavs').innerHTML = (favAlive.length ? favAlive.slice(0, 10).map(([id, n]) =>
        `<li>${esc(byId[id].name)} <span>${n} ❤</span></li>`).join('') : '<span style="color:var(--text-muted); font-size:13px;">لا توجد مفضلات على منتجات موجودة.</span>')
        + (favGone ? `<span style="display:block; color:var(--text-muted); font-size:12px; margin-top:8px;">(${favGone} مفضلة على منتجات انحذفت)</span>` : '');

    // الزيارات آخر 14 يوم
    const days = [];
    for (let i = 13; i >= 0; i--) { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i); days.push({ t: d.getTime(), n: 0 }); }
    (allVisits || []).forEach(ts => { const d = days.slice().reverse().find(x => ts >= x.t); if (d && ts < d.t + DAY) d.n++; });
    const mx = Math.max(1, ...days.map(d => d.n));
    document.getElementById('visitsChart').innerHTML = days.map(d =>
        `<div class="col" title="${new Date(d.t).toLocaleDateString('ar-SA')}: ${d.n}"><b>${d.n || ''}</b><i style="height:${Math.round(d.n / mx * 90)}%"></i>${new Date(d.t).getDate()}</div>`).join('');

    document.getElementById('usageNote').textContent =
        'الرقم الأول نقاط الاهتمام، و❤ عدد المفضلات. نقاط الاهتمام: فتح منتج = 1، إضافة للمفضلة = 3، الضغط على "مشاهدة العرض" = 5. تُحسب من الأجهزة اللي فعّلت التتبع (كل جهاز بمعرّف عشوائي بدون أي بيانات شخصية).';
}

// ======================= بلاغات المنتجات =======================
let allReports = [];
const expandedReps = new Set();
const REP_STATES = { new: 'جديد', review: 'قيد المراجعة', resolved: 'تم الحل', rejected: 'مرفوض' };

function listenReports() {
    database.ref('reports').on('value', snap => {
        allReports = snap.exists() ? Object.entries(snap.val()).map(([id, v]) => Object.assign({ id: id }, v)) : [];
        renderReports();
    }, err => console.warn('reports read denied', err));
}
function repGroupKey(r) { return r.store + '|' + r.productId; }

function repGroups(list) {
    const g = {};
    list.forEach(r => {
        const k = repGroupKey(r);
        const x = g[k] = g[k] || { key: k, store: r.store, productId: r.productId, name: r.name, price: r.price, url: r.url, reports: [], devices: new Set(), reasons: {} };
        x.reports.push(r);
        x.devices.add(r.userHash || r.id);
        x.reasons[r.reason] = (x.reasons[r.reason] || 0) + 1;
    });
    return Object.values(g).map(x => {
        x.reports.sort((a, b) => (Number(b.timestamp) || 0) - (Number(a.timestamp) || 0));
        x.latest = Number(x.reports[0].timestamp) || 0;
        const st = x.reports.map(r => r.status || 'new');
        x.status = st.includes('new') ? 'new' : st.includes('review') ? 'review' : st.every(s => s === 'resolved') ? 'resolved' : st.every(s => s === 'rejected') ? 'rejected' : 'resolved';
        return x;
    });
}

function findProductFor(store, id) { return allProducts.find(p => p.store === store && p.id === id); }

function renderReports() {
    const body = document.getElementById('repBody');
    if (!body) return;
    const nNew = allReports.filter(r => (r.status || 'new') === 'new').length;
    const badge = document.getElementById('repCountBadge');
    if (badge) { badge.textContent = nNew; badge.style.display = nNew ? 'inline-block' : 'none'; }
    const stat = document.getElementById('newReportsStat'); if (stat) stat.textContent = nNew;

    const urgent = repGroups(allReports.filter(r => ['new', 'review'].includes(r.status || 'new'))).filter(x => x.devices.size >= 3).length;
    document.getElementById('repSummary').innerHTML = [
        ['rc-num', nNew, 'بلاغات جديدة', nNew ? 'color:#ff6b6b;' : ''],
        ['rc-num', allReports.filter(r => r.status === 'review').length, 'قيد المراجعة', ''],
        ['rc-num', urgent, 'منتجات عاجلة (3+ أجهزة)', urgent ? 'color:#ff6b6b;' : ''],
        ['rc-num', allReports.filter(r => r.status === 'resolved').length, 'تم حلها', ''],
    ].map(c => `<div class="rating-card"><span class="${c[0]}" style="${c[3]}">${c[1]}</span><span class="rc-label">${c[2]}</span></div>`).join('');

    const sf = document.getElementById('repStatusFilter').value;
    const rf = document.getElementById('repReasonFilter').value;
    const q = (document.getElementById('repSearch').value || '').trim().toLowerCase();
    let list = allReports.filter(r => {
        const st = r.status || 'new';
        if (sf === 'open' && !['new', 'review'].includes(st)) return false;
        if (!['open', 'all'].includes(sf) && st !== sf) return false;
        if (rf !== 'all' && r.reason !== rf) return false;
        if (q && !(r.name || '').toLowerCase().includes(q)) return false;
        return true;
    });
    let groups = repGroups(list);
    const sort = document.getElementById('repSort').value;
    groups.sort((a, b) => sort === 'count' ? (b.devices.size - a.devices.size) || (b.latest - a.latest) : (b.latest - a.latest));
    document.getElementById('repCountLabel').textContent = `(${groups.length} منتج • ${list.length} بلاغ)`;

    if (!groups.length) {
        body.innerHTML = '<tr><td colspan="5" style="text-align:center; color:var(--text-muted); padding:30px;">لا توجد بلاغات مطابقة. 🎉</td></tr>';
        return;
    }
    body.innerHTML = groups.map(g => {
        const p = findProductFor(g.store, g.productId);
        const name = (p && (p.name || p.title)) || g.name || '(بدون اسم)';
        const img = safeUrl(p ? (p.image_url || p.image) : '') || 'https://via.placeholder.com/44';
        const storeLabel = (allStoresMeta[g.store] && allStoresMeta[g.store].label) || g.store;
        const price = p ? (p.price_now || p.price || '') : g.price;
        const url = safeUrl(p ? (p.product_url || p.link || '') : g.url) || safeUrl(g.url);
        const reasons = Object.entries(g.reasons).sort((a, b) => b[1] - a[1]).map(([r, n]) => `<span class="rep-chip">${esc(r)}<b>${n}</b></span>`).join('');
        const open = expandedReps.has(g.key);
        const k = attr(g.key);
        const detail = open ? `
            <tr class="rep-detail"><td colspan="5">
                <table><thead><tr><th>الوقت</th><th>السبب</th><th>التفاصيل</th><th>الحالة</th><th></th></tr></thead><tbody>
                ${g.reports.map(r => `<tr>
                    <td style="white-space:nowrap;">${esc(r.timestamp ? new Date(Number(r.timestamp)).toLocaleString('ar-SA') : '-')}</td>
                    <td>${esc(r.reason)}</td>
                    <td class="rep-note">${r.note ? esc(r.note) : '<span style="color:var(--text-muted);">—</span>'}</td>
                    <td><span class="rep-state ${esc(r.status || 'new')}">${esc(REP_STATES[r.status || 'new'] || r.status)}</span></td>
                    <td><button class="action-btn delete-btn" onclick="repDeleteOne(${attr(r.id)})" title="حذف هذا البلاغ"><i class="fa-solid fa-trash"></i></button></td>
                </tr>`).join('')}
                </tbody></table>
            </td></tr>` : '';
        return `
            <tr>
                <td>
                    <div class="rep-prod">
                        <img src="${esc(img)}" alt="" loading="lazy">
                        <div>
                            <div class="cell-name" title="${esc(name)}">${esc(name)}${g.devices.size >= 3 && ['new', 'review'].includes(g.status) ? '<span class="rep-urgent">عاجل</span>' : ''}</div>
                            <span class="cell-sub">${esc(storeLabel)} • ${esc(price)}${p ? '' : ' • <span style="color:#ff6b6b;">المنتج محذوف</span>'}${p && p.isHidden ? ' • <span style="color:#ffb84d;">مخفي</span>' : ''}</span>
                        </div>
                    </div>
                </td>
                <td><b>${g.devices.size}</b> <span class="cell-sub">${g.reports.length} بلاغ</span></td>
                <td>${reasons}</td>
                <td><span class="rep-state ${esc(g.status)}">${esc(REP_STATES[g.status])}</span></td>
                <td>
                    <div class="rep-actions">
                        <button class="action-btn" onclick="repToggle(${k})" title="عرض التفاصيل"><i class="fa-solid ${open ? 'fa-chevron-up' : 'fa-list'}"></i></button>
                        ${url ? `<a class="action-btn" href="${esc(url)}" target="_blank" rel="noopener" title="فتح صفحة المنتج في المتجر"><i class="fa-solid fa-arrow-up-right-from-square"></i></a>` : ''}
                        ${p ? `<button class="action-btn edit-btn" onclick="repEdit(${k})" title="تعديل المنتج"><i class="fa-solid fa-pen-to-square"></i></button>
                        <button class="action-btn" style="color:#ffb84d;" onclick="repHide(${k})" title="إخفاء المنتج من الموقع"><i class="fa-solid fa-eye-slash"></i></button>
                        <button class="action-btn delete-btn" onclick="repDeleteProduct(${k})" title="حذف المنتج"><i class="fa-solid fa-trash"></i></button>` : ''}
                        <button class="action-btn" style="color:#5fd47e;" onclick="repSetStatus(${k}, 'resolved')" title="تم الحل"><i class="fa-solid fa-circle-check"></i></button>
                        <button class="action-btn" style="color:#ffb84d;" onclick="repSetStatus(${k}, 'review')" title="قيد المراجعة"><i class="fa-solid fa-hourglass-half"></i></button>
                        <button class="action-btn" style="color:#aaa;" onclick="repSetStatus(${k}, 'rejected')" title="رفض البلاغات (المنتج سليم)"><i class="fa-solid fa-ban"></i></button>
                    </div>
                </td>
            </tr>${detail}`;
    }).join('');
}

function repToggle(key) { if (expandedReps.has(key)) expandedReps.delete(key); else expandedReps.add(key); renderReports(); }
function repGroupReports(key) { return allReports.filter(r => repGroupKey(r) === key); }

async function repSetStatus(key, status) {
    const changing = repGroupReports(key).filter(r => (r.status || 'new') !== status);
    const updates = reportNoticeUpdates(changing, status);   // إشعار للمُبلّغين داخل التطبيق
    changing.forEach(r => {
        updates['reports/' + r.id + '/status'] = status;
        updates['reports/' + r.id + '/handledAt'] = Date.now();
    });
    if (Object.keys(updates).length) await database.ref().update(updates);
}
function repEdit(key) {
    const [store, ...rest] = key.split('|');
    const p = findProductFor(store, rest.join('|'));
    if (!p) return;
    switchTab('products');
    editProductById(p.store, p.id);
}
async function repHide(key) {
    const [store, ...rest] = key.split('|');
    const p = findProductFor(store, rest.join('|'));
    if (!p) return;
    if (!confirm(`إخفاء "${p.name}" من الموقع وتحديد بلاغاته كـ "تم الحل"؟ (تقدر ترجعه من إدارة المنتجات)`)) return;
    await database.ref(`${SR(p.store)}/${p.main_category}/${p.sub_category}/${p.id}/isHidden`).set(true);
    const allCopy = await database.ref(`${SR(p.store)}/All/${p.id}`).once('value');
    if (allCopy.exists()) await database.ref(`${SR(p.store)}/All/${p.id}/isHidden`).set(true);
    await repSetStatus(key, 'resolved');
    applyLocal({ [`${SR(p.store)}/${p.main_category}/${p.sub_category}/${p.id}/isHidden`]: true });
}
async function repDeleteProduct(key) {
    const [store, ...rest] = key.split('|');
    const p = findProductFor(store, rest.join('|'));
    if (!p) return;
    if (!confirm(`حذف المنتج "${p.name}" نهائياً؟ لا يمكن التراجع. (الأفضل الإخفاء لو مو متأكد)`)) return;
    await database.ref(`${SR(p.store)}/${p.main_category}/${p.sub_category}/${p.id}`).remove();
    await database.ref(`${SR(p.store)}/All/${p.id}`).remove();
    await repSetStatus(key, 'resolved');
    applyLocal({ [`${SR(p.store)}/${p.main_category}/${p.sub_category}/${p.id}`]: null, [`${SR(p.store)}/All/${p.id}`]: null });
}
async function repDeleteOne(id) {
    if (confirm('حذف هذا البلاغ؟')) await database.ref('reports/' + id).remove();
}

// ======================= الرد على المستخدمين =======================
const SAFE_HASH = /^[A-Za-z0-9_-]{4,80}$/;
const EMAIL_OK = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const TS = () => firebase.database.ServerValue.TIMESTAMP;

function openReply(id) {
    const msg = allMessages.find(x => x.id === id);
    if (!msg) return;
    const canApp = SAFE_HASH.test(String(msg.userHash || ''));
    const contact = String(msg.contact || '').trim();
    const canEmail = EMAIL_OK.test(contact) && contact.length <= 120;
    document.getElementById('replyMsgId').value = id;
    const preview = msg.text ? esc(msg.text.slice(0, 160)) : (Number(msg.rating) ? 'تقييم ' + starsStr(Number(msg.rating)) : '-');
    document.getElementById('replyContext').innerHTML = `<b>${esc(msg.type || '')}</b>: ${preview}${msg.replyText ? `<br><small style="color:var(--text-muted);">ردك السابق: ${esc(msg.replyText)}</small>` : ''}`;
    document.getElementById('replyText').value = '';
    const inApp = document.getElementById('replyInApp'), em = document.getElementById('replyEmail');
    inApp.checked = canApp; inApp.disabled = !canApp;
    em.checked = canEmail && !canApp; em.disabled = !canEmail;
    document.getElementById('replyInAppLabel').textContent = canApp ? 'إرسال داخل التطبيق (يظهر له في 🔔 التنبيهات)' : 'داخل التطبيق: غير متاح (رسالة قديمة بدون معرّف جهاز)';
    document.getElementById('replyEmailLabel').textContent = canEmail ? 'إرسال نسخة على إيميله: ' + contact : 'الإيميل: غير متاح (المرسل ما كتب إيميل)';
    document.getElementById('replyHint').textContent = canEmail
        ? 'الإيميل يُرسل من إيميل التطبيق عبر مراقب الإيميل (message_notifier.py)، لازم يكون شغّال.'
        : (canApp ? 'المرسل ما ترك إيميل، فالرد يوصله داخل التطبيق بس.' : '');
    setErr('replyFormError', '');
    openModal('replyModal');
    document.getElementById('replyText').focus();
}

async function sendReply() {
    const id = document.getElementById('replyMsgId').value;
    const msg = allMessages.find(x => x.id === id);
    if (!msg) return;
    const text = document.getElementById('replyText').value.trim();
    const viaApp = document.getElementById('replyInApp').checked && !document.getElementById('replyInApp').disabled;
    const viaEmail = document.getElementById('replyEmail').checked && !document.getElementById('replyEmail').disabled;
    if (!text) return setErr('replyFormError', 'اكتب نص الرد.');
    if (!viaApp && !viaEmail) return setErr('replyFormError', 'اختر طريقة واحدة على الأقل للرد (داخل التطبيق أو الإيميل).');

    const btn = document.getElementById('replySendBtn');
    btn.disabled = true;
    try {
        const updates = {};
        const ctx = msg.text ? String(msg.text).slice(0, 80) : (Number(msg.rating) ? 'تقييمك للتطبيق' : '');
        if (viaApp) {
            const nid = database.ref('notifications/' + msg.userHash).push().key;
            const note = { type: 'reply', title: 'رد من فريق خصوماتي', body: text, ts: TS(), read: false };
            if (ctx) note.context = ctx;
            updates['notifications/' + msg.userHash + '/' + nid] = note;
        }
        if (viaEmail) {
            const oid = database.ref('outbox').push().key;
            updates['outbox/' + oid] = { to: String(msg.contact).trim(), body: text, messageId: id, status: 'pending', createdAt: TS() };
        }
        updates['messages/' + id + '/replied'] = true;
        updates['messages/' + id + '/repliedAt'] = TS();
        updates['messages/' + id + '/replyText'] = text;
        updates['messages/' + id + '/read'] = true;
        await database.ref().update(updates);
        closeModals();
    } catch (e) {
        console.error(e);
        setErr('replyFormError', 'تعذر الإرسال: ' + (e.message || 'تأكد من تسجيل الدخول.'));
    } finally {
        btn.disabled = false;
    }
}

// تنبيه المُبلّغ بنتيجة بلاغه داخل التطبيق
function reportNoticeUpdates(reports, status) {
    const updates = {};
    const done = new Set();
    reports.forEach(r => {
        const prev = r.status || 'new';
        if (['resolved', 'rejected'].includes(prev) || !['resolved', 'rejected'].includes(status)) return;
        const hash = String(r.userHash || '');
        if (!SAFE_HASH.test(hash)) return;
        const k = hash + '|' + r.productId;
        if (done.has(k)) return;
        done.add(k);
        const name = String(r.name || 'المنتج').slice(0, 60);
        const nid = database.ref('notifications/' + hash).push().key;
        updates['notifications/' + hash + '/' + nid] = status === 'resolved'
            ? { type: 'report', title: 'تم حل بلاغك', body: `شكراً لتنبيهك عن «${name}». راجعنا المنتج وتعاملنا مع الملاحظة.`, context: name, ts: TS(), read: false }
            : { type: 'report', title: 'راجعنا بلاغك', body: `راجعنا «${name}» وما لقينا فيه مشكلة. شكراً لاهتمامك وتعاونك معنا.`, context: name, ts: TS(), read: false };
    });
    return updates;
}

// مسار بيانات المتجر في Firebase: نون وأمازون كما هما، وأي متجر جديد يُخزَّن تحت shops/<id>
// (قاعدة واحدة في Firebase تغطي كل المتاجر الجديدة، فما تحتاج تعدّل القواعد عند إضافة متجر)
const SR = s => (s === 'noon' || s === 'amazon') ? s : 'shops/' + s;

// Simple Auth
function loginFail(e) {
    console.error(e);
    const el = document.getElementById('loginError');
    el.textContent = 'تعذر الدخول (' + ((e && (e.code || e.message)) || 'خطأ') + ')';
    el.style.display = 'block';
}

async function googleLogin() {
    const provider = new firebase.auth.GoogleAuthProvider();
    try {
        await firebase.auth().setPersistence(firebase.auth.Auth.Persistence.LOCAL);
        const r = await firebase.auth().signInWithPopup(provider);
        if (!isAdminUser(r.user)) { await firebase.auth().signOut(); throw new Error('هذا الحساب غير مسموح'); }
        enterDashboard();
    } catch (e) {
        // جوالات كثيرة تمنع النافذة المنبثقة: نكمل بالتحويل الكامل للصفحة
        if (['auth/popup-blocked', 'auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/operation-not-supported-in-this-environment'].includes(e.code)) {
            try { await firebase.auth().signInWithRedirect(provider); return; } catch (e2) { return loginFail(e2); }
        }
        loginFail(e);
    }
}

async function enterDashboard() {
    document.getElementById('loginOverlay').style.display = 'none';
    document.getElementById('dashboardWrapper').style.display = 'flex';
    localStorage.setItem('khz_owner', '1');   // جهاز دخل اللوحة = جهاز المالك (يقرأه script.js)
    // النسخة المرفوعة بدون «الخطوط» و«الأرباح» (تشتغل على كمبيوتر المالك فقط)
    if (!window.linesAct) document.getElementById('tab-lines').style.display = 'none';
    if (!window.renderEarnings) document.getElementById('tab-earnings').style.display = 'none';
    const tab = sessionStorage.getItem('adminTab');
    if (tab && document.getElementById('view-' + tab)) switchTab(tab);
    await initDashboard();
    // إعادة رسم التبويب بعد وصول البيانات (إلا لو غيّرته أثناء التحميل)
    if (tab && sessionStorage.getItem('adminTab') === tab && document.getElementById('view-' + tab)) switchTab(tab);
}

// بعد تحديث الصفحة: ادخل مباشرة لو الجلسة قائمة
window.addEventListener('load', async () => {
    try { await firebase.auth().getRedirectResult(); } catch (e) { loginFail(e); }
    const stop = firebase.auth().onAuthStateChanged(user => {
        stop();
        if (user && !isAdminUser(user)) { firebase.auth().signOut(); return; }
        if (isAdminUser(user) && document.getElementById('dashboardWrapper').style.display === 'none') enterDashboard();
    });
});

function logout() {
    sessionStorage.removeItem('adminTab');
    firebase.auth().signOut().finally(() => location.reload());
}

// Navigation
function switchTab(tabId) {
    sessionStorage.setItem('adminTab', tabId);
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.view-section').forEach(s => s.style.display = 'none');
    
    document.getElementById('tab-' + tabId).classList.add('active');
    document.getElementById('view-' + tabId).style.display = 'block';
    if (tabId === 'status') renderSystemStatus();
    if (tabId === 'reports') renderReports();
    if (tabId === 'stats') renderUsageStats();
    if (tabId === 'feeds' && window.startFeedListeners) { startFeedListeners(); renderFeeds(); }
    if (tabId === 'batch' && window.startBatchListener) { startBatchListener(); renderBatch(); }
    if (tabId === 'coupons' && window.startCouponsListener) { startCouponsListener(); renderCoupons(); }
    if (tabId === 'sources' && window.startSourcesListener) { startSourcesListener(); renderSources(); }
    if (tabId === 'broadcast' && window.startBroadcastListener) { startBroadcastListener(); renderBroadcasts(); }
    if (tabId === 'check' && window.renderCheck) renderCheck();
    if (tabId === 'earnings' && window.renderEarnings) renderEarnings();
}

// Initialization
async function initDashboard() {
    await seedDefaults();
    
    listenToLiveUsers();
    listenToMaintenanceMode();
    fetchStats().catch(e => console.error('fetchStats error:', e));
    try { await fetchStores(); } catch(e) { console.error('fetchStores error:', e); }
    try { await fetchBrands(); } catch(e) { console.error('fetchBrands error:', e); }
    try { await fetchDeals(); } catch(e) { console.error('fetchDeals error:', e); }
    try { fetchCategories(); } catch(e) { console.error('fetchCategories error:', e); }
    try { await fetchProducts(); } catch(e) { console.error('fetchProducts error:', e); }
    try { await fetchMessages(); } catch(e) { console.error('fetchMessages error:', e); }
    try { listenBotStatus(); } catch(e) { console.error('botStatus error:', e); }
    try { listenReports(); } catch(e) { console.error('reports error:', e); }
    try { renderUsageStats(); } catch(e) { console.error('usage error:', e); }
}

function listenToLiveUsers() {
    database.ref('presence').on('value', snap => {
        let count = snap.exists() ? Object.keys(snap.val()).length : 0;
        document.getElementById('adminLiveUsers').innerText = count;
    });
}

function listenToMaintenanceMode() {
    database.ref('metadata/siteSettings/maintenanceMode').on('value', snap => {
        currentMaintenanceMode = snap.val() === true;
        document.getElementById('maintenanceToggle').checked = currentMaintenanceMode;
    });
}

function toggleMaintenanceMode() {
    const isChecked = document.getElementById('maintenanceToggle').checked;
    if (confirm(isChecked ? 'هل أنت متأكد من إغلاق الموقع وإدخاله في وضع الصيانة للزوار؟' : 'هل تريد إعادة فتح الموقع للزوار؟')) {
        database.ref('metadata/siteSettings/maintenanceMode').set(isChecked);
    } else {
        document.getElementById('maintenanceToggle').checked = !isChecked; // Revert
    }
}

let allVisits = [];
let usersData = {};
let botStatusData = {};

async function fetchStats() {
    try {
        const usersSnap = await database.ref('users').once('value');
        if (usersSnap.exists()) {
            usersData = usersSnap.val();
            totalUsers = Object.keys(usersData).length;
            document.getElementById('totalUsersCount').innerText = totalUsers;
        }
    } catch(e) { console.error(e); }
    
    try {
        const accSnap = await database.ref('accounts').once('value');
        const accs = accSnap.exists() ? Object.values(accSnap.val()) : [];
        const el = document.getElementById('verifiedAccountsStat');
        if (el) el.textContent = accs.filter(x => x && x.verified).length;
    } catch (e) { console.warn('accounts read', e); }

    try {
        // Fetch Visitor Analytics
        const visitsSnap = await database.ref('analytics/visits').once('value');
        if (visitsSnap.exists()) {
            allVisits = Object.values(visitsSnap.val());
        } else {
            allVisits = [];
        }
        updateAnalyticsStats();
    } catch(e) { 
        console.error("Analytics fetch error:", e);
        allVisits = [];
    }
    loadClickStats();
}

async function loadClickStats() {
    const body = document.getElementById('clickStatsBody');
    if (!body) return;
    try {
        const snap = await database.ref('analytics/clicks').once('value');
        const d = snap.val() || {};
        const ymd = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10).replace(/-/g, '');
        const t0 = ymd(0), d7 = ymd(6), d30 = ymd(29);
        const rows = Object.entries(d).map(([s, days]) => {
            let a = 0, w = 0, m = 0, all = 0;
            Object.entries(days).forEach(([k, v]) => { all += v; if (k === t0) a += v; if (k >= d7) w += v; if (k >= d30) m += v; });
            return [(allStoresMeta[s] && allStoresMeta[s].label) || s, a, w, m, all];
        }).sort((x, y) => y[4] - x[4]);
        body.innerHTML = rows.length ? rows.map(r => `<tr><td>${esc(String(r[0]))}</td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td><td><b>${r[4]}</b></td></tr>`).join('')
            : '<tr><td colspan="5" style="text-align:center">يبدأ العدّاد من أول نقرة بعد التفعيل.</td></tr>';
    } catch (e) { console.warn('clicks read', e); }
}

function updateAnalyticsStats() {
    const filter = document.getElementById('analyticsFilter');
    if (!filter) return;
    
    const now = Date.now();
    let count = 0;
    
    if (filter.value === 'all') {
        count = allVisits.length;
    } else {
        let timeframe = 0;
        if (filter.value === '24h') timeframe = 24 * 60 * 60 * 1000;
        else if (filter.value === '7d') timeframe = 7 * 24 * 60 * 60 * 1000;
        else if (filter.value === '30d') timeframe = 30 * 24 * 60 * 60 * 1000;
        
        count = allVisits.filter(t => (now - t) <= timeframe).length;
    }
    
    const countEl = document.getElementById('analyticsVisitorsCount');
    if (countEl) countEl.innerText = count;
}

// --- STORES LOGIC ---
async function fetchStores() {
    allStoresMeta = {
        'noon': { label: 'noon', cssClass: 'noon-badge-logo' },
        'amazon': { label: 'AMAZON', cssClass: 'amazon-badge-logo' }
    };
    const metaSnap = await database.ref('metadata/stores').once('value');
    if (metaSnap.exists()) {
        const remoteMeta = metaSnap.val();
        for (let storeId in remoteMeta) {
            if (!allStoresMeta[storeId]) {
                allStoresMeta[storeId] = remoteMeta[storeId];
            } else {
                Object.assign(allStoresMeta[storeId], remoteMeta[storeId]);
            }
        }
    }
    
    delete allStoresMeta['all'];   // 'all' حامل للتصنيفات العامة وليس متجراً (قراءته ممنوعة بالقواعد)
    document.getElementById('totalStoresCount').innerText = Object.keys(allStoresMeta).length;
    renderStoresTable();
    populateStoreSelect();
    populateCategoryStoreSelect();
}

const STORE_BADGES = {
    'noon-badge-logo': 'أصفر (نون)',
    'amazon-badge-logo': 'برتقالي (أمازون)',
    'badge-blue': 'أزرق',
    'badge-red': 'أحمر',
    'badge-green': 'أخضر',
    'badge-purple': 'بنفسجي',
    'badge-orange': 'برتقالي (علي إكسبريس)',
    'badge-dark': 'أسود'
};
const SYSTEM_STORES = ['noon', 'amazon'];

function renderStoresTable() {
    const tbody = document.getElementById('storesTableBody');
    if (!tbody) return;
    const query = (document.getElementById('searchStore').value || '').trim().toLowerCase();
    const ids = Object.keys(allStoresMeta).filter(id => id !== 'all' &&
        (!query || id.includes(query) || (allStoresMeta[id].label || '').toLowerCase().includes(query)));
    if (!ids.length) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:var(--text-muted); padding:30px;">لا توجد متاجر مطابقة.</td></tr>';
        return;
    }
    const perStore = new Map();
    allProducts.forEach(p => perStore.set(p.store, (perStore.get(p.store) || 0) + 1));
    tbody.innerHTML = ids.map(storeId => {
        const meta = allStoresMeta[storeId];
        const isHidden = !!meta.isHidden;
        const count = perStore.get(storeId) || 0;
        return `
            <tr style="${isHidden ? 'opacity:0.5;' : ''}">
                <td dir="ltr" style="text-align:right;">${esc(storeId)}</td>
                <td>${esc(meta.label)}<span class="cell-sub">${count} منتج</span></td>
                <td><span ${storeBadgeAttrs(storeId)}>${esc(meta.label)}</span></td>
                <td>${isHidden ? '<span style="color:#ff4444;">مخفي</span>' : '<span style="color:#28a745;">ظاهر</span>'}</td>
                <td>
                    <button class="action-btn" style="color:${isHidden ? '#888' : '#28a745'};" onclick="toggleStoreVisibility(${attr(storeId)}, ${isHidden})" title="إخفاء/إظهار"><i class="fa-solid ${isHidden ? 'fa-eye-slash' : 'fa-eye'}"></i></button>
                    <button class="action-btn edit-btn" onclick="editStore(${attr(storeId)})" title="تعديل"><i class="fa-solid fa-pen-to-square"></i></button>
                    <button class="action-btn delete-btn" onclick="deleteStore(${attr(storeId)})" title="حذف"><i class="fa-solid fa-trash"></i></button>
                </td>
            </tr>`;
    }).join('');
}

function filterStoresTable() {
    renderStoresTable();
}

async function toggleStoreVisibility(storeId, currentStatus) {
    await database.ref('metadata/stores/' + storeId + '/isHidden').set(!currentStatus);
    await fetchStores(); // Refresh
}

function populateStoreSelect() {
    const selects = [document.getElementById('prodStoreInput'), document.getElementById('filterProductStore')];
    selects[1].innerHTML = '<option value="all">كل المتاجر</option>';
    
    Object.keys(allStoresMeta).forEach(storeId => {
        const lbl = allStoresMeta[storeId].label;
        selects[0].innerHTML += `<option value="${esc(storeId)}">${esc(lbl)} (${esc(storeId)})</option>`;
        selects[1].innerHTML += `<option value="${esc(storeId)}">${esc(lbl)} (${esc(storeId)})</option>`;
    });
}

// --- BRANDS LOGIC ---
async function fetchBrands() {
    const metaSnap = await database.ref('metadata/brands').once('value');
    if (metaSnap.exists()) {
        allBrandsMeta = metaSnap.val();
    } else {
        allBrandsMeta = {};
    }
    renderBrandsTable();
    populateBrandSelect();
}

function renderBrandsTable() {
    const tbody = document.getElementById('brandsTableBody');
    if (!tbody) return;
    const query = (document.getElementById('searchBrand').value || '').trim().toLowerCase();
    const ids = Object.keys(allBrandsMeta).filter(id =>
        !query || id.includes(query) || (allBrandsMeta[id].label || '').toLowerCase().includes(query));
    if (!ids.length) {
        tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; color:var(--text-muted); padding:30px;">لا توجد ماركات مطابقة.</td></tr>';
        return;
    }
    const perBrand = new Map();
    allProducts.forEach(p => { const b = String(p.brand || '').toLowerCase(); perBrand.set(b, (perBrand.get(b) || 0) + 1); });
    tbody.innerHTML = ids.map(brandId => {
        const meta = allBrandsMeta[brandId];
        const icon = safeUrl(meta.icon);
        const count = perBrand.get(brandId.toLowerCase()) || 0;
        return `
            <tr>
                <td dir="ltr" style="text-align:right;">${esc(brandId)}</td>
                <td>${esc(meta.label)}<span class="cell-sub">${count} منتج</span></td>
                <td>${icon ? `<img src="${esc(icon)}" alt="" style="width:40px;height:40px;object-fit:contain;">` : '<span style="color:var(--text-muted);">بدون شعار</span>'}</td>
                <td>
                    <button class="action-btn edit-btn" onclick="editBrand(${attr(brandId)})" title="تعديل"><i class="fa-solid fa-pen-to-square"></i></button>
                    <button class="action-btn delete-btn" onclick="deleteBrand(${attr(brandId)})" title="حذف"><i class="fa-solid fa-trash"></i></button>
                </td>
            </tr>`;
    }).join('');
}

function filterBrandsTable() {
    renderBrandsTable();
}

function populateBrandSelect() {
    const list = document.getElementById('brandOptions');
    if (!list) return;
    const names = new Set(Object.keys(allBrandsMeta));
    allProducts.forEach(p => p.brand && names.add(p.brand));
    list.innerHTML = [...names].sort().map(n => `<option value="${esc(n)}"></option>`).join('');
}

function setBrandIcon(value) {
    document.getElementById('brandIconInput').value = value || '';
    const img = document.getElementById('brandIconPreview');
    const url = safeUrl(value);
    if (url) { img.src = url; img.style.display = 'block'; } else { img.removeAttribute('src'); img.style.display = 'none'; }
}
function onBrandIconUrl() {
    const v = document.getElementById('brandIconUrl').value.trim();
    document.getElementById('brandIconFile').value = '';
    setBrandIcon(v);
}
// مصدر الشعار: ملف أو رابط. الملفات والروابط التي تسمح بالتحميل تتحوّل للمقاس الموحّد
async function processBrandSource(source) {
    setErr('brandFormError', '');
    if (!source) return setErr('brandFormError', 'اسحب ملف صورة أو صورة من موقع.');
    try {
        if (typeof source === 'string') {
            document.getElementById('brandIconUrl').value = source;
            try {
                const blob = await (await fetch(source)).blob();
                if (!blob.type.startsWith('image/')) throw new Error('not image');
                setBrandIcon(toLogo(await loadImage(await fileToDataUrl(blob))));
            } catch (e) {
                // الموقع المصدر يمنع التحميل المباشر: نستخدم الرابط كما هو
                setBrandIcon(source);
                setErr('brandFormError', 'تعذر توحيد مقاس هذا الرابط (الموقع يمنع ذلك)، تم استخدامه كما هو. الأفضل نزّل الصورة وارفعها من جهازك.');
            }
            return;
        }
        if (source.size > 2 * 1024 * 1024) return setErr('brandFormError', 'الصورة كبيرة جداً (الحد 2 ميجابايت).');
        document.getElementById('brandIconUrl').value = '';
        setBrandIcon(toLogo(await loadImage(await fileToDataUrl(source))));
    } catch (e) {
        console.error(e);
        setErr('brandFormError', e.message || 'تعذر معالجة الصورة.');
    }
}
function onBrandIconFile(input) {
    const file = input.files && input.files[0];
    if (file) processBrandSource(file);
    input.value = '';
}
async function normalizeAllBrandLogos() {
    const ids = Object.keys(allBrandsMeta).filter(id => safeUrl(allBrandsMeta[id].icon));
    if (!ids.length) return alert('ما فيه شعارات لتوحيدها.');
    if (!confirm(`سيتم تحويل ${ids.length} شعار لمقاس موحّد 256×256 بخلفية شفافة. الشعارات المرتبطة بروابط خارجية تُترك كما هي. متابعة؟`)) return;
    let done = 0, skipped = [];
    for (const id of ids) {
        try {
            const icon = allBrandsMeta[id].icon;
            const img = await loadImage(icon);
            const out = toLogo(img);   // يرمي خطأ لو الصورة من موقع خارجي بدون سماح (canvas tainted)
            await database.ref('metadata/brands/' + id + '/icon').set(out);
            done++;
        } catch (e) { skipped.push(id); }
    }
    await fetchBrands();
    alert(`تم توحيد ${done} شعار.` + (skipped.length ? `\nتُركت كما هي: ${skipped.join('، ')}` : ''));
}
// رفع صورة من الجهاز: تُصغَّر وتُحفظ داخل القاعدة (بدون حاجة لاستضافة)
function openAddBrandModal() {
    setupImageDrop('brandDrop', 'brandIconFile', processBrandSource);
    document.getElementById('brandModalTitle').innerText = 'إضافة ماركة جديدة';
    document.getElementById('brandEditId').value = '';
    document.getElementById('brandIdInput').value = '';
    document.getElementById('brandIdInput').disabled = false;
    document.getElementById('brandLabelInput').value = '';
    document.getElementById('brandIconFile').value = '';
    document.getElementById('brandIconUrl').value = '';
    setBrandIcon('');
    setErr('brandFormError', '');
    openModal('brandModal');
    document.getElementById('brandIdInput').focus();
}
function editBrand(id) {
    const meta = allBrandsMeta[id];
    if (!meta) return;
    setupImageDrop('brandDrop', 'brandIconFile', processBrandSource);
    document.getElementById('brandModalTitle').innerText = 'تعديل الماركة';
    document.getElementById('brandEditId').value = id;
    document.getElementById('brandIdInput').value = id;
    document.getElementById('brandIdInput').disabled = true;
    document.getElementById('brandLabelInput').value = meta.label || '';
    document.getElementById('brandIconFile').value = '';
    document.getElementById('brandIconUrl').value = (meta.icon || '').startsWith('data:') ? '' : (meta.icon || '');
    setBrandIcon(meta.icon || '');
    setErr('brandFormError', '');
    openModal('brandModal');
    document.getElementById('brandLabelInput').focus();
}

async function saveBrand() {
    const editId = document.getElementById('brandEditId').value;
    const id = editId || document.getElementById('brandIdInput').value.trim().toLowerCase();
    const label = document.getElementById('brandLabelInput').value.trim();
    const icon = document.getElementById('brandIconInput').value.trim();

    if (!ID_RE.test(id)) return setErr('brandFormError', 'المعرّف لازم يكون إنجليزي صغير (حروف وأرقام و - أو _) من 2 إلى 30 حرف بدون مسافات.');
    if (!label) return setErr('brandFormError', 'اكتب اسم الماركة الظاهر.');
    if (!editId && allBrandsMeta[id]) return setErr('brandFormError', 'هذا المعرّف مستخدم لماركة ثانية.');
    if (icon && !safeUrl(icon)) return setErr('brandFormError', 'رابط الشعار غير صالح (لازم يبدأ بـ https://).');

    try {
        await database.ref('metadata/brands/' + id).set({ label: label, icon: icon });
        closeModals();
        await fetchBrands();
    } catch (e) {
        console.error(e);
        setErr('brandFormError', 'تعذر الحفظ: ' + (e.message || 'تأكد من تسجيل الدخول.'));
    }
}

async function deleteBrand(id) {
    if (confirm('هل أنت متأكد من حذف هذه الماركة؟')) {
        await database.ref('metadata/brands/' + id).remove();
        await fetchBrands();
    }
}

function populateCategoryStoreSelect() {
    const select = document.getElementById('catStoreSelect');
    select.innerHTML = '<option value="" disabled selected>اختر المتجر...</option>';
    select.innerHTML += '<option value="all">كل المتاجر (عام)</option>';
    Object.keys(allStoresMeta).forEach(storeId => {
        select.innerHTML += `<option value="${esc(storeId)}">${esc(allStoresMeta[storeId].label)}</option>`;
    });
}

// --- CATEGORIES LOGIC ---
function productsOfStore(storeId) {
    return storeId === 'all' ? allProducts : allProducts.filter(p => p.store === storeId);
}
function itemsOf(list) { return list.map(p => ({ store: p.store, main: p.main_category, sub: p.sub_category, id: p.id })); }

async function loadStoreCategories() {
    const storeId = document.getElementById('catStoreSelect').value;
    if (!storeId) return;
    document.getElementById('categoriesManager').style.display = 'block';
    const snap = await database.ref('metadata/stores/' + storeId + '/categories').once('value');
    const categories = snap.exists() ? (snap.val() || []).filter(Boolean) : [];
    const prods = productsOfStore(storeId);
    const tbody = document.getElementById('categoriesTableBody');
    if (!categories.length) {
        tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; color:var(--text-muted); padding:30px;">لا توجد تصنيفات مخصصة لهذا المتجر. سيتم استخدام التصنيفات الافتراضية.</td></tr>';
    } else {
        tbody.innerHTML = categories.map((cat, index) => {
            const count = prods.filter(p => p.main_category === cat.name).length;
            return `
            <tr>
                <td style="font-weight:bold;">${esc(cat.name)}</td>
                <td style="color:var(--text-muted); font-size:13px;">${esc((cat.subsList || []).filter(s => s !== 'الكل').join(' ، '))}</td>
                <td>${count}</td>
                <td>
                    <button class="action-btn" style="color:#ff9900;" onclick="moveCategoryProducts(${attr(storeId)}, ${index})" title="نقل منتجات القسم"><i class="fa-solid fa-arrows-turn-right"></i></button>
                    <button class="action-btn edit-btn" onclick="editCategory(${index})" title="تعديل"><i class="fa-solid fa-pen-to-square"></i></button>
                    <button class="action-btn delete-btn" onclick="deleteCategory(${attr(storeId)}, ${index})" title="حذف"><i class="fa-solid fa-trash"></i></button>
                </td>
            </tr>`;
        }).join('');
    }
    renderOrphans(prods, categories);
}

// منتجات قسمها/فرعها غير موجود في قائمة التصنيفات (ما تظهر في الموقع تحت أي قسم)
function renderOrphans(prods, categories) {
    const box = document.getElementById('orphanBox');
    if (!categories.length) { box.style.display = 'none'; return; }
    const defined = {};
    categories.forEach(c => { defined[c.name] = new Set((c.subsList || []).filter(s => s !== 'الكل')); });
    const groups = {};
    prods.forEach(p => {
        const ok = defined[p.main_category] && defined[p.main_category].has(p.sub_category);
        if (!ok) { const k = p.main_category + ' > ' + p.sub_category; (groups[k] = groups[k] || []).push(p); }
    });
    const keys = Object.keys(groups);
    box.style.display = keys.length ? 'block' : 'none';
    window._orphanGroups = groups;
    document.getElementById('orphanCatsBody').innerHTML = keys.map(k => `
        <tr>
            <td>${esc(k)}</td>
            <td>${groups[k].length}</td>
            <td><button class="primary-btn" style="padding:6px 12px; font-size:13px;" onclick="moveOrphanGroup(${attr(k)})"><i class="fa-solid fa-arrows-turn-right"></i> نقل</button></td>
        </tr>`).join('');
}
function moveOrphanGroup(key) {
    const list = (window._orphanGroups || {})[key] || [];
    openMoveModal(itemsOf(list), `قسم غير معرّف: ${key}`, loadStoreCategories);
}
async function moveCategoryProducts(storeId, index) {
    if (roBlocked()) return;
    const snap = await database.ref('metadata/stores/' + storeId + '/categories').once('value');
    const cat = (snap.exists() ? (snap.val() || []).filter(Boolean) : [])[index];
    if (!cat) return;
    const list = productsOfStore(storeId).filter(p => p.main_category === cat.name);
    if (!list.length) return alert('ما فيه منتجات في هذا القسم.');
    openMoveModal(itemsOf(list), `كل منتجات قسم "${cat.name}"`, loadStoreCategories);
}

async function saveCategory() {
    const storeId = document.getElementById('catStoreSelect').value;
    const idxRaw = document.getElementById('catEditIndex').value;
    const name = document.getElementById('catNameInput').value.trim();
    const subs = [...new Set(document.getElementById('catSubsInput').value.split('\n').map(s => s.trim()).filter(s => s && s !== 'الكل'))];

    if (!name) return setErr('categoryFormError', 'اكتب اسم القسم الرئيسي.');
    if (!subs.length) return setErr('categoryFormError', 'اكتب قسم فرعي واحد على الأقل (كل قسم في سطر).');

    try {
        const ref = database.ref('metadata/stores/' + storeId + '/categories');
        const snap = await ref.once('value');
        const cats = snap.exists() ? (snap.val() || []).filter(Boolean) : [];
        if (cats.some((c, i) => c.name === name && String(i) !== idxRaw)) return setErr('categoryFormError', 'يوجد قسم رئيسي بنفس الاسم.');
        const entry = { name: name, subsList: ['الكل'].concat(subs) };
        if (idxRaw !== '' && cats[Number(idxRaw)]) cats[Number(idxRaw)] = entry; else cats.push(entry);
        await ref.set(cats);
        closeModals();
        await loadStoreCategories();
    } catch (e) {
        console.error(e);
        setErr('categoryFormError', 'تعذر الحفظ: ' + (e.message || 'تأكد من تسجيل الدخول.'));
    }
}

async function deleteCategory(storeId, index) {
    if (roBlocked()) return;
    const ref = database.ref('metadata/stores/' + storeId + '/categories');
    const snap = await ref.once('value');
    const cats = snap.exists() ? (snap.val() || []).filter(Boolean) : [];
    const cat = cats[index];
    if (!cat) return;
    const list = productsOfStore(storeId).filter(p => p.main_category === cat.name);
    const removeCat = async () => {
        const fresh = (await ref.once('value')).val() || [];
        const i = fresh.findIndex(c => c && c.name === cat.name);
        if (i >= 0) { fresh.splice(i, 1); await ref.set(fresh); }
        await loadStoreCategories();
    };
    if (list.length) {
        if (confirm(`في القسم "${cat.name}" ${list.length} منتج.\n\nحذف القسم لا يحذف المنتجات لكنها ما راح تظهر تحت أي قسم.\n\nاضغط "موافق" لنقل المنتجات لقسم ثاني أولاً (ثم يُحذف القسم تلقائياً)، أو "إلغاء" لإيقاف الحذف.`)) {
            openMoveModal(itemsOf(list), `كل منتجات قسم "${cat.name}" قبل حذفه`, removeCat);
        }
        return;
    }
    if (confirm(`حذف القسم "${cat.name}" بكل أقسامه الفرعية؟`)) await removeCat();
}

function openCategoryModal(index, cat) {
    const storeId = document.getElementById('catStoreSelect').value;
    if (!storeId) { alert('اختر المتجر أولاً!'); return; }
    document.getElementById('categoryModalTitle').innerText = cat ? 'تعديل التصنيف' : 'إضافة تصنيف جديد';
    document.getElementById('catEditIndex').value = index === null ? '' : String(index);
    document.getElementById('catNameInput').value = cat ? cat.name : '';
    document.getElementById('catSubsInput').value = cat ? (cat.subsList || []).filter(s => s !== 'الكل').join('\n') : '';
    document.getElementById('catNameOptions').innerHTML = allMainCats().map(c => `<option value="${esc(c)}"></option>`).join('');
    setErr('categoryFormError', '');
    openModal('categoryModal');
    document.getElementById('catNameInput').focus();
}
function openAddCategoryModal() { openCategoryModal(null, null); }
async function editCategory(index) {
    const storeId = document.getElementById('catStoreSelect').value;
    const snap = await database.ref('metadata/stores/' + storeId + '/categories').once('value');
    const cats = snap.exists() ? (snap.val() || []).filter(Boolean) : [];
    if (cats[index]) openCategoryModal(index, cats[index]);
}

// --- PRODUCTS LOGIC ---
// أقسام المتجر كل قسم لوحده، ومن فرع All المفاتيح فقط (محتواه نسخة مكررة تضاعف التحميل)
async function readStore(storeId) {
    const base = firebaseConfig.databaseURL + '/' + SR(storeId).split('/').map(encodeURIComponent).join('/');
    const keysOf = async path => { const r = await fetch(path + '.json?shallow=true'); if (!r.ok) throw new Error('shallow ' + r.status); return Object.keys(await r.json() || {}); };
    try {
        const names = (await keysOf(base)).filter(k => k !== 'All' && k !== 'last_update');
        if (!names.length) return null;
        const [allKeys, ...parts] = await Promise.all([keysOf(base + '/All'), ...names.map(k => database.ref(SR(storeId) + '/' + k).once('value'))]);
        const out = { All: Object.fromEntries(allKeys.map(k => [k, true])) };
        names.forEach((k, i) => { out[k] = parts[i].val(); });
        return out;
    } catch (e) {
        console.warn('قراءة كاملة للمتجر', storeId, e.message);
        return (await database.ref(SR(storeId)).once('value')).val();
    }
}
async function fetchProducts() {
    allProducts = [];
    allCopyIds = {};
    // المنتجات صارت بقاعدة محلية؛ قراءتها من قوقل تحرق حد التنزيل فنوقفها
    const stores = Object.keys(allStoresMeta);
    const results = await Promise.all(stores.map(async storeId => {      // كل المتاجر بالتوازي بدل واحد ورا الثاني
        try {
            if (ADMIN_RO()) {   // عرض فقط: ملف الموقع (مجاني، بدون حد تنزيل Firebase)
                const r = await fetch('/data/' + encodeURIComponent(storeId) + '.json');
                return r.ok ? await r.json() : null;
            }
            return await readStore(storeId);
        }
        catch (e) { console.warn('تعذر قراءة المتجر', storeId, '(غير موجود في قواعد Firebase؟)', e.code || e.message); return null; }
    }));
    stores.forEach((storeId, n) => {
        const storeData = results[n];
        if (!storeData) return;
        allCopyIds[storeId] = new Set(Object.keys(storeData.All || {}));      // مفاتيح فقط
        Object.keys(storeData).forEach(catKey => {
            if (catKey === 'last_update' || catKey === 'All') return;
            const subCats = storeData[catKey];
            if (typeof subCats !== 'object') return;
            Object.keys(subCats).forEach(subKey => {
                const prods = subCats[subKey];
                if (typeof prods !== 'object') return;
                Object.keys(prods).forEach(id => {
                    let item = prods[id];
                    if (item && (item.name || item.title)) {
                        item.id = id;
                        item.store = storeId;
                        item.main_category = catKey;
                        item.sub_category = subKey;
                        allProducts.push(item);
                    }
                });
            });
        });
    });

    document.getElementById('totalProductsCount').innerText = allProducts.length;
    await loadMetaCats();
    populateProductFilters();
    if (typeof renderReports === 'function') renderReports();
    renderProductsTable();
    if (typeof renderCheck === 'function') renderCheck();
}

function populateProductFilters() {
    const sel = document.getElementById('filterProductCat');
    if (!sel) return;
    const cur = sel.value;
    const cats = [...new Set(allProducts.map(p => p.main_category).filter(Boolean))].sort();
    sel.innerHTML = '<option value="all">كل الأقسام</option>' + cats.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
    sel.value = cats.includes(cur) ? cur : 'all';
    populateBrandSelect();
    renderStoresTable();  // تحديث عدّاد منتجات كل متجر
    renderBrandsTable();  // وعدّاد منتجات كل ماركة
}

function renderProductsTable() {
    const tbody = document.getElementById('productsTableBody');
    if (!tbody) return;

    const storeFilter = document.getElementById('filterProductStore').value;
    const catFilter = document.getElementById('filterProductCat').value;
    const statusFilter = document.getElementById('filterProductStatus').value;
    const query = (document.getElementById('searchProduct').value || '').trim().toLowerCase();

    let list = allProducts.filter(p => {
        if (storeFilter !== 'all' && p.store !== storeFilter) return false;
        if (catFilter !== 'all' && p.main_category !== catFilter) return false;
        if (statusFilter === 'visible' && p.isHidden) return false;
        if (statusFilter === 'hidden' && !p.isHidden) return false;
        if (statusFilter === 'manual' && !p.manual_lock) return false;
        if (statusFilter === 'expired' && !isExpired(p)) return false;
        if (statusFilter === 'expiring' && !(Number(p.expires_at) > Date.now() && Number(p.expires_at) - Date.now() <= 86400000)) return false;
        if (statusFilter === 'stale' && !(!p.manual_lock && p.last_audit && (Date.now() / 1000 - p.last_audit) > 7 * 86400)) return false;
        if (query && !((p.name || p.title || '') + ' ' + (p.brand || '')).toLowerCase().includes(query)) return false;
        return true;
    });
    list.sort((a, b) => (Number(b.timestamp || b.last_audit) || 0) - (Number(a.timestamp || a.last_audit) || 0));

    lastFilteredKeys = list.map(prodKey);
    const total = list.length;
    const shown = list.slice(0, productsLimit);
    document.getElementById('productsCountLabel').textContent = `(${shown.length} من ${total})` + (ADMIN_RO() ? ' • عرض فقط • الظاهر منها فقط' : '');
    document.getElementById('productsMoreBtn').style.display = total > shown.length ? 'inline-block' : 'none';

    if (!shown.length) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; color:var(--text-muted); padding:30px;">لا توجد منتجات مطابقة.</td></tr>';
        return;
    }

    tbody.innerHTML = shown.map(p => {
        const name = p.name || p.title || 'بدون اسم';
        const img = safeUrl(p.image_url || p.image || '') || 'https://via.placeholder.com/40';
        const price = (p.price_now || p.price || (p.no_price ? 'بدون سعر' : '0')).toString();
        const old = p.price_before ? p.price_before.toString() : '';
        const disc = discOf(p);
        const isHidden = !!p.isHidden;
        const storeLabel = (allStoresMeta[p.store] && allStoresMeta[p.store].label) || p.store;
        return `
            <tr style="${isHidden ? 'opacity:0.5;' : ''}">
                <td><input type="checkbox" data-k="${esc(prodKey(p))}" ${selectedProducts.has(prodKey(p)) ? 'checked' : ''} onchange="toggleSel(this.dataset.k, this.checked)"></td>
                <td><img src="${esc(img)}" alt="" loading="lazy"></td>
                <td>
                    <div class="cell-name" title="${esc(name)}">${esc(name)}${p.manual_lock ? ' <i class="fa-solid fa-lock lock-badge" title="معدّل يدوياً: المدقق الآلي لن يغيّره"></i>' : ''}</div>
                    <span class="cell-sub">${esc(p.brand || 'بدون ماركة')}</span>
                </td>
                <td>
                    <span class="price-now">${esc(price)}</span>
                    ${disc ? `<span class="disc-badge">${disc}%</span>` : ''}
                    ${old ? `<span class="cell-sub"><span class="price-old">${esc(old)}</span></span>` : ''}
                </td>
                <td><span class="store-badge-admin">${esc(storeLabel)}</span></td>
                <td>${esc(p.main_category)}<span class="cell-sub">${esc(p.sub_category)}</span></td>
                <td>${isHidden ? '<span style="color:#ff4444;">مخفي</span>' : (isExpired(p) ? '<span style="color:#ff4444;">منتهي</span>' : '<span style="color:#28a745;">ظاهر</span>')}${Number(p.expires_at) > 0 ? `<span class="cell-sub">${isExpired(p) ? 'انتهى ' : 'ينتهي '}${esc(fmtExpiry(p.expires_at))}</span>` : ''}</td>
                <td>${ADMIN_RO() ? '' : `
                    <button class="action-btn" style="color:${isHidden ? '#888' : '#28a745'};" onclick="toggleProductVisibility(${attr(p.store)}, ${attr(p.main_category)}, ${attr(p.sub_category)}, ${attr(p.id)}, ${isHidden})" title="إخفاء/إظهار"><i class="fa-solid ${isHidden ? 'fa-eye-slash' : 'fa-eye'}"></i></button>
                    <button class="action-btn edit-btn" onclick="editProductById(${attr(p.store)}, ${attr(p.id)})" title="تعديل"><i class="fa-solid fa-pen-to-square"></i></button>
                    <button class="action-btn delete-btn" onclick="deleteProduct(${attr(p.store)}, ${attr(p.main_category)}, ${attr(p.sub_category)}, ${attr(p.id)})" title="حذف"><i class="fa-solid fa-trash"></i></button>`}
                </td>
            </tr>`;
    }).join('');
    updateBulkBar();
}

function showMoreProducts() {
    productsLimit += 100;
    renderProductsTable();
}

function filterProductsTable() {
    productsLimit = 100;
    renderProductsTable();
}

let allCopyIds = {};
// تحديث الواجهة بعد تعديل محلي بدون إعادة تحميل كل القاعدة (هذا اللي كان يسبب التعليق)
function refreshProductsLocal() {
    document.getElementById('totalProductsCount').innerText = allProducts.length;
    populateProductFilters();
    if (typeof renderReports === 'function') renderReports();
    renderProductsTable();
    if (typeof renderCheck === 'function') renderCheck();
}

// يطبّق نفس تحديثات Firebase (مسار → قيمة) على النسخة اللي بالذاكرة، بدون إعادة تحميل
function applyLocal(up) {
    const map = new Map(allProducts.map(p => [[p.store, p.main_category, p.sub_category, p.id].join('|'), p]));
    for (const [path, val] of Object.entries(up)) {
        const s = path.split('/');
        if (s[0] !== 'shops' && s[0] !== 'noon' && s[0] !== 'amazon') continue;
        const store = s[0] === 'shops' ? s.splice(0, 2)[1] : s.shift();
        if (s[0] === 'All') {
            if (s.length === 2 && val === null) allCopyIds[store] && allCopyIds[store].delete(s[1]);
            else if (val !== null) (allCopyIds[store] = allCopyIds[store] || new Set()).add(s[1]);
            continue;
        }
        const [main, sub, id, field] = s, key = [store, main, sub, id].join('|');
        let p = map.get(key);
        if (field) { if (p) { if (val === null) delete p[field]; else p[field] = val; } continue; }
        if (val === null) { map.delete(key); continue; }
        p = Object.assign(p || {}, val, { store: store, main_category: main, sub_category: sub, id: id });
        Object.keys(p).forEach(k => { if (p[k] === null) delete p[k]; });
        map.set(key, p);
    }
    allProducts = [...map.values()];
    refreshProductsLocal();
}

function bulkPaths(p) {
    const base = `${SR(p.store)}/${p.main_category}/${p.sub_category}/${p.id}`;
    const paths = [base];
    if (allCopyIds[p.store] && allCopyIds[p.store].has(p.id)) paths.push(`${SR(p.store)}/All/${p.id}`);
    return paths;
}

function selectedProductObjs() {
    const keys = new Set(selectedProducts);
    return allProducts.filter(p => keys.has(prodKey(p)));
}

async function bulkSetHidden(hide) {
    if (roBlocked()) return;
    const list = selectedProductObjs();
    if (!list.length) return alert('ما حددت منتجات.');
    if (!confirm(`${hide ? 'إخفاء' : 'إظهار'} ${list.length} منتج؟`)) return;
    const up = {};
    list.forEach(p => bulkPaths(p).forEach(path => {
        up[path + '/isHidden'] = hide;
        up[path + '/hidden_reason'] = hide ? 'manual' : null;
    }));
    try {
        await database.ref().update(up);
        list.forEach(p => { p.isHidden = hide; p.hidden_reason = hide ? 'manual' : null; });
        selectedProducts.clear();
        refreshProductsLocal();
    } catch (e) { console.error(e); alert('تعذر التنفيذ: ' + (e.message || 'تأكد من تسجيل الدخول.')); }
}

async function bulkSetDuration() {
    if (roBlocked()) return;
    const list = selectedProductObjs();
    if (!list.length) return alert('ما حددت منتجات.');
    const v = document.getElementById('bulkDur').value;
    let exp = 0;
    if (v === 'custom') exp = new Date(document.getElementById('bulkDurAt').value).getTime();
    else if (v) exp = Date.now() + Number(v) * 3600000;
    if (!(exp > Date.now())) return alert('اختر مدة أو وقت انتهاء بالمستقبل.');
    if (!confirm(`تعديل مدة ${list.length} منتج؟ ينتهي: ${new Date(exp).toLocaleString('ar-SA')}`)) return;
    const up = {};
    list.forEach(p => bulkPaths(p).forEach(path => { up[path + '/expires_at'] = exp; up[path + '/deal_manual'] = true; }));
    try {
        await database.ref().update(up);
        list.forEach(p => { p.expires_at = exp; p.deal_manual = true; });
        selectedProducts.clear();
        refreshProductsLocal();
    } catch (e) { console.error(e); alert('تعذر التنفيذ: ' + (e.message || 'تأكد من تسجيل الدخول.')); }
}

async function bulkDelete() {
    if (roBlocked()) return;
    const list = selectedProductObjs();
    if (!list.length) return alert('ما حددت منتجات.');
    if (!confirm(`حذف ${list.length} منتج نهائياً؟ لا يمكن التراجع.`)) return;
    const up = {};
    list.forEach(p => bulkPaths(p).forEach(path => { up[path] = null; }));
    try {
        await database.ref().update(up);
        const gone = new Set(list.map(prodKey));
        allProducts = allProducts.filter(p => !gone.has(prodKey(p)));
        selectedProducts.clear();
        refreshProductsLocal();
    } catch (e) { console.error(e); alert('تعذر الحذف: ' + (e.message || 'تأكد من تسجيل الدخول.')); }
}

async function toggleProductVisibility(store, mainCat, subCat, id, currentStatus) {
    if (roBlocked()) return;
    const p = allProducts.find(x => x.store === store && x.id === id && x.main_category === mainCat && x.sub_category === subCat);
    const up = {};
    (p ? bulkPaths(p) : [`${SR(store)}/${mainCat}/${subCat}/${id}`]).forEach(path => { up[path + '/isHidden'] = !currentStatus; });
    await database.ref().update(up);
    if (p) p.isHidden = !currentStatus;
    refreshProductsLocal();
}

// --- MESSAGES LOGIC ---
async function fetchMessages() {
    database.ref('messages').on('value', snap => {
        allMessages = [];
        if (snap.exists()) {
            const data = snap.val();
            Object.keys(data).forEach(k => {
                let m = data[k];
                m.id = k;
                allMessages.push(m);
            });
        }
        allMessages.sort((a,b) => b.timestamp - a.timestamp);
        
        // Update badge
        const badge = document.getElementById('msgCountBadge');
        const unread = allMessages.filter(x => !x.read).length;
        if(unread > 0) {
            badge.style.display = 'inline-block';
            badge.innerText = unread;
        } else {
            badge.style.display = 'none';
        }
        
        renderRatingPanel();
        renderMessagesTable();
    });
}

function renderMessagesTable() {
    const tbody = document.getElementById('messagesTableBody');
    if(!tbody) return;
    tbody.innerHTML = '';
    
    const filter = document.getElementById('msgFilter').value;
    const searchEl = document.getElementById('searchMessage');
    const query = searchEl ? (searchEl.value || '').toLowerCase() : '';
    let displayMsgs = allMessages;
    
    const hasRating = x => Number(x.rating) >= 1 && Number(x.rating) <= 5;
    if (filter === 'unread') {
        displayMsgs = displayMsgs.filter(m => !m.read);
    } else if (filter === 'rating') {
        displayMsgs = displayMsgs.filter(hasRating);
    } else if (filter === 'low') {
        displayMsgs = displayMsgs.filter(m => hasRating(m) && Number(m.rating) <= 2);
    } else if (/^r[1-5]$/.test(filter)) {
        displayMsgs = displayMsgs.filter(m => Number(m.rating) === Number(filter[1]));
    } else if (filter !== 'all') {
        displayMsgs = displayMsgs.filter(m => m.type === filter);
    }
    if (query) {
        displayMsgs = displayMsgs.filter(m => m.text && m.text.toLowerCase().includes(query));
    }
    const sort = document.getElementById('msgSort').value;
    const t = x => Number(x.timestamp) || 0;
    displayMsgs = [...displayMsgs];
    if (sort === 'old') displayMsgs.sort((a, b) => t(a) - t(b));
    else if (sort === 'low' || sort === 'high') {
        displayMsgs.sort((a, b) => {
            const ra = hasRating(a) ? Number(a.rating) : null, rb = hasRating(b) ? Number(b.rating) : null;
            if (ra === null && rb === null) return t(b) - t(a);
            if (ra === null) return 1;
            if (rb === null) return -1;
            return (sort === 'low' ? ra - rb : rb - ra) || (t(b) - t(a));
        });
    }
    
    const latestIds = ratingStats().latestIds;
    displayMsgs.forEach(m => {
        const ts = Number(m.timestamp) || 0;
        let date = ts ? new Date(ts).toLocaleDateString('ar-SA') + ' ' + new Date(ts).toLocaleTimeString('ar-SA') : '-';
        const badges = {
            'شكوى': ['#ff4444', 'white', 'شكوى'],
            'اقتراح': ['#ffc107', 'black', 'اقتراح'],
            'تقييم': ['#f1c40f', 'black', 'تقييم ⭐'],
            'لدعمنا وضمان استمرارنا': ['#2ecc71', 'white', 'دعم 💖']
        };
        const bd = badges[m.type] || ['#888', 'white', m.type || '-'];
        let typeBadge = `<span style="background:${bd[0]}; color:${bd[1]}; padding:2px 8px; border-radius:10px; font-size:12px;">${esc(bd[2])}</span>`;
        const contact = String(m.contact || '').trim();
        const contactCell = !contact ? '<span style="color:var(--text-muted);">-</span>'
            : (contact.includes('@') ? `<a href="mailto:${esc(contact)}" style="color:var(--primary, #6c5ce7);">${esc(contact)}</a>` : esc(contact));
        const unreadStyle = m.read ? 'opacity:0.65;' : 'font-weight:bold;';

        tbody.innerHTML += `
            <tr style="${unreadStyle}">
                <td style="font-size:12px; color:var(--text-muted);">${date}</td>
                <td>${typeBadge}${hasRating(m) ? `<br><span class="msg-stars">${starsStr(Number(m.rating))}</span>${latestIds.has(m.id) ? '' : '<br><small style="color:var(--text-muted);">تقييم قديم (تم تحديثه)</small>'}` : ''}</td>
                <td style="max-width: 300px; white-space: normal;">${m.text ? esc(m.text) : '<span style="color:var(--text-muted);">(بدون تعليق)</span>'}${m.replied ? `<div class="rep-note" style="margin-top:6px;">↩ <span class="rep-state resolved">تم الرد</span> ${esc(m.replyText || '')}</div>` : ''}</td>
                <td style="font-size:12px;">${contactCell}</td>
                <td>
                    <button class="action-btn" style="color:#5fd47e;" onclick="openReply(${attr(m.id)})" title="رد"><i class="fa-solid fa-reply"></i></button>
                    <button class="action-btn" onclick="toggleMessageRead(${attr(m.id)}, ${m.read ? 'false' : 'true'})" title="${m.read ? 'إرجاع لغير مقروءة' : 'تحديد كمقروءة'}"><i class="fa-solid ${m.read ? 'fa-envelope' : 'fa-envelope-open'}"></i></button>
                    <button class="action-btn delete-btn" onclick="deleteMessage(${attr(m.id)})"><i class="fa-solid fa-trash"></i></button>
                </td>
            </tr>
        `;
    });
}

function filterMessages() {
    renderMessagesTable();
}

async function markAllMessagesRead() {
    const unread = allMessages.filter(x => !x.read);
    if (!unread.length) return;
    const updates = {};
    unread.forEach(x => { updates['messages/' + x.id + '/read'] = true; });
    await database.ref().update(updates);
}

async function toggleMessageRead(id, value) {
    await database.ref('messages/' + id + '/read').set(value);
}

async function deleteMessage(id) {
    if(confirm('هل أنت متأكد من حذف هذه الرسالة؟')) {
        await database.ref('messages/' + id).remove();
    }
}


// --- STORE / PRODUCT MODALS ---
function closeModals() {
    document.querySelectorAll('.admin-modal').forEach(m => m.style.display = 'none');
}
function openModal(id) {
    closeModals();
    document.getElementById(id).style.display = 'flex';
}
function setErr(id, msg) {
    const el = document.getElementById(id);
    if (!el) return false;
    el.textContent = msg || '';
    el.style.display = msg ? 'block' : 'none';
    return false;
}
const ID_RE = /^[a-z0-9_-]{2,30}$/;
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModals(); });
document.addEventListener('mousedown', e => { if (e.target.classList && e.target.classList.contains('admin-modal')) closeModals(); });

function fillStoreColors(current) {
    const sel = document.getElementById('storeClassInput');
    const opts = Object.assign({}, STORE_BADGES);
    if (current && !opts[current]) opts[current] = current; // كلاس مخصص قديم: لا نفقده
    sel.innerHTML = Object.keys(opts).map(k => `<option value="${esc(k)}">${esc(opts[k])}</option>`).join('');
    sel.value = current || 'badge-blue';
}
// لون شارة المتجر: لون مخصص (hex) لو موجود، وإلا الصنف الجاهز. يُستخدم بمعاينة الكروت بالأدمن
const HEX_RE = /^#[0-9a-fA-F]{6}$/;
function storeBadgeAttrs(storeId, isAmazon) {
    const m = (allStoresMeta && allStoresMeta[storeId]) || {};
    if (HEX_RE.test(m.color || '')) return `class="badge-custom" style="background:${m.color};color:${HEX_RE.test(m.textColor || '') ? m.textColor : '#fff'}"`;
    return `class="${esc(m.cssClass || (isAmazon ? 'amazon-badge-logo' : 'noon-badge-logo'))}"`;
}
function previewStoreBadge() {
    const el = document.getElementById('storeBadgePreview');
    const col = document.getElementById('storeColorInput').value, use = document.getElementById('storeColorUse').checked;
    el.className = use ? 'badge-custom' : (document.getElementById('storeClassInput').value || 'store-badge-admin');
    el.style.background = use ? col : '';
    const tUse = document.getElementById('storeTextColorUse').checked;
    el.style.color = tUse ? document.getElementById('storeTextColorInput').value : (use ? '#fff' : '');
    el.textContent = document.getElementById('storeLabelInput').value.trim() || '-';
}
function setStoreLogo(value) {
    document.getElementById('storeLogoInput').value = value || '';
    const img = document.getElementById('storeLogoPreview');
    const url = safeUrl(value);
    if (url) { img.src = url; img.style.display = 'block'; } else { img.removeAttribute('src'); img.style.display = 'none'; }
}
function onStoreLogoUrl() {
    document.getElementById('storeLogoFile').value = '';
    setStoreLogo(document.getElementById('storeLogoUrl').value.trim());
}
async function processStoreSource(source) {
    setErr('storeFormError', '');
    if (!source) return setErr('storeFormError', 'اسحب ملف صورة أو صورة من موقع.');
    try {
        if (typeof source === 'string') {
            document.getElementById('storeLogoUrl').value = source;
            try {
                const blob = await (await fetch(source)).blob();
                if (!blob.type.startsWith('image/')) throw new Error('not image');
                setStoreLogo(toLogo(await loadImage(await fileToDataUrl(blob))));
            } catch (e) {
                setStoreLogo(source);
                setErr('storeFormError', 'تعذر توحيد مقاس هذا الرابط (الموقع يمنع ذلك)، تم استخدامه كما هو. الأفضل نزّل الصورة وارفعها من جهازك.');
            }
            return;
        }
        if (source.size > 2 * 1024 * 1024) return setErr('storeFormError', 'الصورة كبيرة جداً (الحد 2 ميجابايت).');
        document.getElementById('storeLogoUrl').value = '';
        setStoreLogo(toLogo(await loadImage(await fileToDataUrl(source))));
    } catch (e) { setErr('storeFormError', e.message || 'تعذر معالجة الصورة.'); }
}
function onStoreLogoFile(input) {
    const file = input.files && input.files[0];
    if (file) processStoreSource(file);
    input.value = '';
}
function openAddStoreModal() {
    setupImageDrop('storeDrop', 'storeLogoFile', processStoreSource);
    setStoreLogo(''); document.getElementById('storeLogoUrl').value = '';
    document.getElementById('storeColorUse').checked = false; document.getElementById('storeColorInput').value = '#3366ff';
    document.getElementById('storeTextColorUse').checked = false; document.getElementById('storeTextColorInput').value = '#000000';
    document.getElementById('storeModalTitle').innerText = 'إضافة متجر جديد';
    document.getElementById('storeEditId').value = '';
    document.getElementById('storeIdInput').value = '';
    document.getElementById('storeIdInput').disabled = false;
    document.getElementById('storeLabelInput').value = '';
    fillStoreColors('');
    document.getElementById('storeHideImgInput').checked = false;
    document.getElementById('storeAffTemplateInput').value = '';
    setErr('storeFormError', '');
    previewStoreBadge();
    openModal('storeModal');
    document.getElementById('storeIdInput').focus();
}
function editStore(id) {
    const meta = allStoresMeta[id];
    if (!meta) return;
    setupImageDrop('storeDrop', 'storeLogoFile', processStoreSource);
    const lg = meta.logo || meta.icon || '';
    setStoreLogo(lg); document.getElementById('storeLogoUrl').value = lg.startsWith('data:') ? '' : lg;
    document.getElementById('storeColorUse').checked = HEX_RE.test(meta.color || ''); document.getElementById('storeColorInput').value = HEX_RE.test(meta.color || '') ? meta.color : '#3366ff';
    document.getElementById('storeTextColorUse').checked = HEX_RE.test(meta.textColor || ''); document.getElementById('storeTextColorInput').value = HEX_RE.test(meta.textColor || '') ? meta.textColor : '#000000';
    document.getElementById('storeModalTitle').innerText = 'تعديل المتجر';
    document.getElementById('storeEditId').value = id;
    document.getElementById('storeIdInput').value = id;
    document.getElementById('storeIdInput').disabled = true; // المعرّف مرتبط بالمنتجات ولا يتغيّر
    document.getElementById('storeLabelInput').value = meta.label || '';
    fillStoreColors(meta.cssClass || 'noon-badge-logo');
    document.getElementById('storeHideImgInput').checked = !!meta.hideImages;
    document.getElementById('storeAffTemplateInput').value = meta.affTemplate || '';
    setErr('storeFormError', '');
    previewStoreBadge();
    openModal('storeModal');
    document.getElementById('storeLabelInput').focus();
}

async function saveStore() {
    const editId = document.getElementById('storeEditId').value;
    const id = (editId || document.getElementById('storeIdInput').value.trim().toLowerCase());
    const label = document.getElementById('storeLabelInput').value.trim();
    const cssClass = document.getElementById('storeClassInput').value || 'badge-blue';

    if (!ID_RE.test(id)) return setErr('storeFormError', 'المعرّف لازم يكون إنجليزي صغير (حروف وأرقام و - أو _) من 2 إلى 30 حرف بدون مسافات.');
    if (id === 'all') return setErr('storeFormError', 'هذا المعرّف محجوز، اختر غيره.');
    if (!label) return setErr('storeFormError', 'اكتب اسم المتجر الظاهر للزوار.');
    if (!editId && allStoresMeta[id]) return setErr('storeFormError', 'هذا المعرّف مستخدم لمتجر ثاني.');

    try {
        // update بدل set: لا نمسح التصنيفات المخصصة المحفوظة تحت المتجر
        await database.ref('metadata/stores/' + id).update({ label: label, cssClass: cssClass, color: document.getElementById('storeColorUse').checked ? document.getElementById('storeColorInput').value : null, logo: document.getElementById('storeLogoInput').value.trim() || null, textColor: document.getElementById('storeTextColorUse').checked ? document.getElementById('storeTextColorInput').value : null, hideImages: !!document.getElementById('storeHideImgInput').checked, affTemplate: document.getElementById('storeAffTemplateInput').value.trim().slice(0, 600), isHidden: editId ? !!(allStoresMeta[id] && allStoresMeta[id].isHidden) : false });
        closeModals();
        await fetchStores();
    } catch (e) {
        console.error(e);
        setErr('storeFormError', 'تعذر الحفظ: ' + (e.message || 'تأكد من تسجيل الدخول.'));
    }
}

async function deleteStore(id) {
    if (SYSTEM_STORES.includes(id)) {
        alert('هذا متجر أساسي (يستخدمه البوتات) ولا يمكن حذفه. تقدر تخفيه بدل الحذف.');
        return;
    }
    const count = allProducts.filter(p => p.store === id).length;
    const warn = count ? `\n\nتنبيه: فيه ${count} منتج تابع له، وما راح تظهر في الموقع بعد الحذف (لكنها تبقى في قاعدة البيانات).` : '';
    if (confirm(`هل أنت متأكد من حذف المتجر "${id}"؟${warn}`)) {
        await database.ref('metadata/stores/' + id).remove();
        await fetchStores();
    }
}

// تحليل رابط المنتج + الصورة: الطلب إلى linkJobs/single ينفّذه feed_worker.py (الاسم من نص الرابط، الذكاء الاصطناعي للماركة والقسم والوصف)
async function analyzeProductLinks() {
    const url = document.getElementById('prodLinkInput').value.trim();
    const img = document.getElementById('prodImgInput').value.trim();
    const msg = document.getElementById('prodAnalyzeMsg');
    const btn = document.getElementById('prodAnalyzeBtn');
    if (!url) return formError('الصق رابط المنتج أولاً.');
    formError('');
    const reqId = Date.now();
    const ref = database.ref('linkJobs/single');
    let timer;
    const finish = text => { clearTimeout(timer); ref.off('value', onVal); btn.disabled = false; msg.textContent = text; };
    const onVal = s => {
        const j = s.val();
        if (!j || j.requestedAt !== reqId) return;
        if (j.status === 'done') { applyAnalysis(j.result || {}); finish('تم. راجع الحقول قبل الحفظ.' + (j.result && j.result.note ? ' (' + j.result.note + ')' : '')); }
        else if (j.status === 'error') { finish(''); formError((j.result && j.result.error) || 'فشل التحليل.'); }
    };
    btn.disabled = true;
    msg.textContent = 'جاري التحليل… (لازم feed_worker.py شغّال)';
    ref.on('value', onVal, e => { finish(''); formError('تعذر قراءة النتيجة: ' + e.message); });
    timer = setTimeout(() => finish('انتهت المهلة: تأكد أن feed_worker.py شغّال.'), 60000);
    try { await ref.set({ status: 'pending', url: url.slice(0, 2000), image: img.slice(0, 2000), requestedAt: reqId }); }
    catch (e) { finish(''); formError('تعذر إرسال الطلب: ' + e.message); }
}

function applyAnalysis(r) {
    if (r.name) document.getElementById('prodNameInput').value = r.name;
    if (r.brand && r.brand !== 'عام') document.getElementById('prodBrandInput').value = r.brand;
    if (r.description) document.getElementById('prodDescInput').value = r.description;
    const storeSel = document.getElementById('prodStoreInput');
    if (r.store && [...storeSel.options].some(o => o.value === r.store)) storeSel.value = r.store;
    if (r.main) { fillMainSelect(r.main); fillSubSelect(r.main, r.sub); }
    if (r.image) { setProdImg(r.image, false); previewProductImage(); }
}

const AMAZON_PRICE_ALLOWED = false;   // أمازون: السعر مقفول حتى تتوفر صلاحية رسمية

function openAddProductModal() {
    resetProductForm();
    document.getElementById('productModalTitle').innerText = 'إضافة منتج جديد';
    const firstMain = allMainCats()[0];
    fillMainSelect(firstMain);
    fillSubSelect(firstMain);
    document.getElementById('productModal').style.display = 'flex';
    document.getElementById('prodNameInput').focus();
}

function editProduct(p) {
    resetProductForm();
    document.getElementById('productModalTitle').innerText = 'تعديل منتج';
    document.getElementById('prodEditId').value = p.id;
    document.getElementById('prodEditStore').value = p.store;
    editingOrig = { store: p.store, main: p.main_category, sub: p.sub_category, id: p.id };

    document.getElementById('prodStoreInput').value = p.store;
    fillMainSelect(p.main_category);
    fillSubSelect(p.main_category, p.sub_category);

    document.getElementById('prodNameInput').value = p.name || p.title || '';
    document.getElementById('prodBrandInput').value = p.brand || '';
    document.getElementById('prodPriceNowInput').value = (p.price_now || p.price || '').toString().replace(/[^0-9.]/g, '');
    document.getElementById('prodPriceBeforeInput').value = (p.price_before || p.old_price || '').toString().replace(/[^0-9.]/g, '');
    document.getElementById('prodDiscInput').value = discOf(p) || '';
    { const im = p.image_url || p.image || ''; setProdImg(im, String(im).startsWith('data:')); }
    document.getElementById('prodLinkInput').value = p.product_url || p.link || p.url || '';
    document.getElementById('prodDescInput').value = p.description || p.desc || '';
    document.getElementById('prodDealInput').value = p.dealType || '';
    document.getElementById('prodHiddenInput').checked = !!p.isHidden;
    setExpiryOptions(p.expires_at);
    previewProductImage();
    document.getElementById('productModal').style.display = 'flex';
}

async function saveProduct() {
    if (roBlocked()) return;
    const editId = document.getElementById('prodEditId').value;
    const store = document.getElementById('prodStoreInput').value;
    const mainCat = document.getElementById('prodMainCatInput').value.trim();
    const subCat = document.getElementById('prodSubCatInput').value.trim();
    const name = document.getElementById('prodNameInput').value.trim();
    const brand = document.getElementById('prodBrandInput').value.trim();
    const now = parseFloat(document.getElementById('prodPriceNowInput').value);
    const before = parseFloat(document.getElementById('prodPriceBeforeInput').value);
    const discRaw = document.getElementById('prodDiscInput').value;
    const img = getProdImg();
    const link = document.getElementById('prodLinkInput').value.trim();
    const desc = document.getElementById('prodDescInput').value.trim();
    const deal = document.getElementById('prodDealInput').value;
    const hidden = document.getElementById('prodHiddenInput').checked;

    if (!name) return formError('اكتب اسم المنتج.');
    if (!store) return formError('اختر المتجر.');
    if (!mainCat || !subCat) return formError('اختر القسم الرئيسي والفرعي.');
    // السعر اختياري: لو تُرك فاضي لا يظهر شيء في التطبيق
    if (before && !(now > 0)) return formError('اكتب السعر الحالي، أو احذف السعر قبل الخصم.');
    if (before && before <= now) return formError('السعر قبل الخصم لازم يكون أكبر من السعر الحالي، أو اتركه فاضي.');
    if (img && !safeUrl(img)) return formError('الصورة غير صالحة: اسحب صورة أو اكتب رابطاً يبدأ بـ https://');
    if (link && !safeUrl(link)) return formError('رابط الشراء غير صالح (لازم يبدأ بـ https://).');

    let disc = discRaw === '' ? 0 : Number(discRaw);
    if (!disc && before > now) disc = Math.round((before - now) / before * 100);
    if (disc < 0 || disc > 99) return formError('نسبة الخصم لازم تكون بين 0 و 99.');

    const productId = editId || 'deal_' + Date.now();
    const productData = {
        name: name,
        brand: brand,
        dealType: deal,
        price_now: now > 0 ? now + ' ⃁' : '',
        price_before: before ? (before + ' ⃁') : '',
        no_price: !(now > 0),
        discount_percentage: disc,
        image_url: store === 'amazon' ? '' : img,   // أمازون: ممنوع صورة المنتج بدون Creators API (رد الدعم 2026-11-30)
        product_url: link,
        link: link,
        description: desc,
        timestamp: Date.now(),
        isHidden: hidden,
        manual_lock: true // يمنع المدقق الآلي من الكتابة فوق تعديلك اليدوي
    };
    if (!editId && now > 0) productData.lowest_price = now;
    {   // مدة العرض: '' = بدون انتهاء، 'keep' = لا نغيّر القيمة الحالية، رقم = ساعات من الآن
        const ex = document.getElementById('prodExpiryInput').value;
        if (ex === '') productData.expires_at = null;
        else if (ex !== 'keep') productData.expires_at = Date.now() + Number(ex) * 3600000;
    }
    if (store === 'amazon') {
        // سياسة أمازون: لا سعر ولا خصم يدوي. غيّر AMAZON_PRICE_ALLOWED إلى true لما نحصل صلاحية واجهتهم الرسمية (PA-API)
        if (!AMAZON_PRICE_ALLOWED) { productData.price_now = null; productData.price_before = null; productData.discount_percentage = null; productData.no_price = true; productData.price_set_at = null; }
        productData.affiliate = true; productData.source = 'amazon_links';   // بدونهما لا يظهر المنتج في التطبيق
    }

    const btn = document.getElementById('prodSaveBtn');
    btn.disabled = true;
    formError('');
    try {
        // لو تغيّر المتجر/القسم/الفرع احذف النسخة القديمة حتى ما يتكرر المنتج
        if (editId && editingOrig && editingOrig.id === editId &&
            (editingOrig.store !== store || editingOrig.main !== mainCat || editingOrig.sub !== subCat)) {
            await database.ref(`${SR(editingOrig.store)}/${editingOrig.main}/${editingOrig.sub}/${editId}`).remove();
        }
        await database.ref(`${SR(store)}/${mainCat}/${subCat}/${productId}`).update(productData);
        await database.ref(`${SR(store)}/All/${productId}`).update(productData); // نسخة All التي تعتمد عليها البوتات
        const local = {};
        const old = editId && editingOrig && editingOrig.id === editId ? allProducts.find(p => p.id === editId && p.store === editingOrig.store && p.main_category === editingOrig.main && p.sub_category === editingOrig.sub) : null;
        if (old && (old.store !== store || old.main_category !== mainCat || old.sub_category !== subCat)) local[`${SR(old.store)}/${old.main_category}/${old.sub_category}/${editId}`] = null;
        local[`${SR(store)}/${mainCat}/${subCat}/${productId}`] = Object.assign({}, old || {}, productData);
        local[`${SR(store)}/All/${productId}`] = productData;
        editingOrig = null;
        closeModals();
        applyLocal(local);
    } catch (e) {
        console.error(e);
        formError('تعذر الحفظ: ' + (e.message || 'تأكد من تسجيل الدخول وصلاحيات قاعدة البيانات.'));
    } finally {
        btn.disabled = false;
    }
}

async function cleanExpiredProducts() {
    const exp = allProducts.filter(isExpired);
    if (!exp.length) return alert('لا توجد منتجات منتهية.');
    if (!confirm(`حذف ${exp.length} منتج انتهت مدة عرضه؟ لا يمكن التراجع.`)) return;
    const updates = {};
    exp.forEach(p => {
        updates[`${SR(p.store)}/${p.main_category}/${p.sub_category}/${p.id}`] = null;
        updates[`${SR(p.store)}/All/${p.id}`] = null;
    });
    await database.ref().update(updates);
    applyLocal(updates);
}

async function deleteProduct(store, mainCat, subCat, id) {
    if (roBlocked()) return;
    if (confirm('هل أنت متأكد من حذف هذا المنتج؟ لا يمكن التراجع.')) {
        const up = {};
        up[`${SR(store)}/${mainCat}/${subCat}/${id}`] = null;
        up[`${SR(store)}/All/${id}`] = null;
        await database.ref().update(up);
        allProducts = allProducts.filter(p => !(p.store === store && p.id === id && p.main_category === mainCat && p.sub_category === subCat));
        selectedProducts.delete([store, mainCat, subCat, id].join('|'));
        refreshProductsLocal();
    }
}

// --- DEALS LOGIC ---
let allDealsMeta = {};

async function fetchDeals() {
    try {
        const snap = await database.ref('metadata/deals').once('value');
        if (snap.exists()) {
            allDealsMeta = snap.val();
        } else {
            allDealsMeta = {};
        }
        renderDealsTable();
        populateDealSelect();
    } catch(e) {
        console.error('fetchDeals error:', e);
    }
}

function renderDealsTable() {
    const tbody = document.getElementById('dealsTableBody');
    if (!tbody) return;
    const query = (document.getElementById('searchDeal').value || '').trim().toLowerCase();
    const ids = Object.keys(allDealsMeta).filter(id => {
        const meta = allDealsMeta[id];
        return !query || id.toLowerCase().includes(query) || (meta.label || '').toLowerCase().includes(query) || (meta.keywords || '').toLowerCase().includes(query);
    });
    if (!ids.length) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:var(--text-muted); padding:30px;">لا توجد عروض مطابقة.</td></tr>';
        return;
    }
    tbody.innerHTML = ids.map(dealId => {
        const meta = allDealsMeta[dealId];
        return `
            <tr style="${meta.isHidden ? 'opacity:0.5;' : ''}">
                <td dir="ltr" style="text-align:right;">${esc(dealId)}</td>
                <td>${esc(meta.label || '')}</td>
                <td style="color:var(--text-muted); font-size:13px;">${esc(meta.keywords || '-')}</td>
                <td>${meta.isHidden ? '<span style="color:#ff4444;">مخفي</span>' : '<span style="color:#28a745;">ظاهر</span>'}</td>
                <td>
                    <button class="action-btn edit-btn" onclick="openAddDealModal(${attr(dealId)})" title="تعديل"><i class="fa-solid fa-pen-to-square"></i></button>
                    <button class="action-btn delete-btn" onclick="deleteDeal(${attr(dealId)})" title="حذف"><i class="fa-solid fa-trash"></i></button>
                </td>
            </tr>`;
    }).join('');
}

function filterDealsTable() {
    renderDealsTable();
}

function populateDealSelect() {
    const select = document.getElementById('prodDealInput');
    if(!select) return;
    select.innerHTML = '<option value="">بدون عرض</option>';
    Object.keys(allDealsMeta).forEach(dealId => {
        const lbl = allDealsMeta[dealId].label || dealId;
        select.innerHTML += `<option value="${esc(dealId)}">${esc(lbl)}</option>`;
    });
}

function openAddDealModal(editId = '') {
    const meta = editId && allDealsMeta[editId] ? allDealsMeta[editId] : null;
    document.getElementById('dealModalTitle').innerText = meta ? 'تعديل العرض' : 'إضافة نوع عرض';
    document.getElementById('dealOldIdInput').value = meta ? editId : '';
    document.getElementById('dealIdInput').value = meta ? editId : '';
    document.getElementById('dealLabelInput').value = meta ? (meta.label || '') : '';
    document.getElementById('dealKeywordsInput').value = meta ? (meta.keywords || '') : '';
    document.getElementById('dealIsHiddenInput').checked = meta ? !!meta.isHidden : false;
    setErr('dealFormError', '');
    openModal('addDealModal');
    document.getElementById(meta ? 'dealLabelInput' : 'dealIdInput').focus();
}

async function saveDeal() {
    const oldId = document.getElementById('dealOldIdInput').value;
    const id = document.getElementById('dealIdInput').value.trim().toLowerCase();
    const label = document.getElementById('dealLabelInput').value.trim();
    const keywords = document.getElementById('dealKeywordsInput').value.trim();
    const isHidden = document.getElementById('dealIsHiddenInput').checked;

    if (!ID_RE.test(id)) return setErr('dealFormError', 'المعرّف لازم يكون إنجليزي صغير (حروف وأرقام و - أو _) من 2 إلى 30 حرف بدون مسافات.');
    if (!label) return setErr('dealFormError', 'اكتب اسم العرض الظاهر للزوار.');
    if (allDealsMeta[id] && id !== oldId) return setErr('dealFormError', 'هذا المعرّف مستخدم لعرض ثاني.');

    try {
        if (oldId && oldId !== id) await database.ref('metadata/deals/' + oldId).remove();
        await database.ref('metadata/deals/' + id).set({ label: label, keywords: keywords, isHidden: isHidden });
        closeModals();
        await fetchDeals();
    } catch (e) {
        console.error(e);
        setErr('dealFormError', 'تعذر الحفظ: ' + (e.message || 'تأكد من تسجيل الدخول.'));
    }
}

async function deleteDeal(id) {
    if(confirm('هل أنت متأكد من حذف هذا العرض؟')) {
        await database.ref('metadata/deals/' + id).remove();
        await fetchDeals();
    }
}

// --- SEED DEFAULTS ---
async function seedDefaults() {
    try {
        // Seed Deals
        const dealsSnap = await database.ref('metadata/deals').once('value');
        if (!dealsSnap.exists() || Object.keys(dealsSnap.val() || {}).length === 0) {
            console.log('Seeding default deals...');
            await database.ref('metadata/deals').set({
                '50plus': { label: 'خصم 50%+', keywords: 'خصم 50' },
                'best': { label: 'الأكثر مبيعاً', keywords: 'مبيعا,أفضل' },
                'seasonal': { label: 'عروض الموسم', keywords: 'موسم,شتاء,صيف' }
            });
        }
        
        // Seed Global Categories
        const catSnap = await database.ref('metadata/stores/all/categories').once('value');
        if (!catSnap.exists() || (catSnap.val() || []).length === 0) {
            console.log('Seeding default global categories...');
            const defaultCats = [
                { name: 'الإلكترونيات', subsList: ['الكل', 'جوالات وملحقاته', 'سماعات أذن', 'سماعات رأس', 'مكبرات صوت', 'باور بانك', 'راوترات ومقويات شبكة', 'كاميرات وعدسات', 'تلفزيونات', 'ملحقات إلكترونية', 'لابتوبات', 'لابتوبات قيمنق'] },
                { name: 'قيمنق', subsList: ['الكل', 'أجهزة الكونسول', 'سماعات قيمنق', 'ملحقات قيمنق', 'شاشات قيمنق', 'ألعاب فيديو', 'لابتوبات قيمنق'] },
                { name: 'قسم الرجال', subsList: ['الكل', 'تيشيرتات وقمصان', 'جاكيتات وهوديز', 'بناطيل وشورتات', 'قبعات', 'ملابس سباحة', 'أطقم وبدلات', 'ملابس داخلية', 'جوارب', 'شنط ومحافظ', 'أحذية', 'مستلزمات رجالية', 'ملابس وإكسسوارات'] },
                { name: 'قسم النساء', subsList: ['الكل', 'تيشيرتات وقمصان', 'جاكيتات وهوديز', 'بناطيل وشورتات', 'فساتين وتنانير', 'قبعات', 'ملابس سباحة', 'أطقم وبدلات', 'ملابس داخلية', 'جوارب', 'شنط ومحافظ', 'أحذية', 'مجوهرات وساعات', 'ملابس وحقائب'] },
                { name: 'العناية والجمال', subsList: ['الكل', 'عطور نسائية'] },
                { name: 'قسم المكاتب', subsList: ['الكل', 'أثاث مكتبي', 'قرطاسية وأدوات'] },
                { name: 'قسم الأطفال', subsList: ['الكل', 'تيشيرتات وقمصان', 'جاكيتات وهوديز', 'بناطيل وشورتات', 'فساتين وتنانير', 'قبعات', 'ملابس سباحة', 'أطقم وبدلات', 'ملابس داخلية', 'جوارب', 'شنط ومحافظ', 'أحذية', 'ملابس ومواليد', 'شنط وإكسسوارات', 'ألعاب أطفال', 'مستلزمات العناية', 'عربات وكراسي'] }
            ];
            await database.ref('metadata/stores/all/categories').set(defaultCats);
        }

        // Seed Brands
        const brandsSnap = await database.ref('metadata/brands').once('value');
        if (!brandsSnap.exists() || Object.keys(brandsSnap.val() || {}).length === 0) {
            console.log('Seeding default brands...');
            const defaultBrands = {
                'apple': { label: 'أبل', icon: 'assets/brands/apple.svg' },
                'samsung': { label: 'سامسونج', icon: 'assets/brands/samsung.svg' },
                'sony': { label: 'سوني', icon: 'assets/brands/sony.svg' },
                'nike': { label: 'نايك', icon: 'assets/brands/nike.svg' },
                'adidas': { label: 'أديداس', icon: 'assets/brands/adidas.svg' }
            };
            await database.ref('metadata/brands').set(defaultBrands);
        }
    } catch(e) {
        console.error('seed error:', e);
    }
}
