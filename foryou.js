// =====================================================================
// محرك "لك": تتبع ذكي + ترتيب حسب التشابه والتنويع والتدوير
// يعتمد على دوال script.js (allDeals, userFavorites, createCardHTML, esc, attr, getDisc ...)
// =====================================================================

const FY = { HALF_LIFE_DAYS: 14, MAX_TAGS: 60, SIZE: 36, DAY: 86400000 };

let userProfile = { cats: {}, subs: {}, brands: {}, stores: {}, tags: {}, price: { n: 0, mu: 0, m2: 0 }, ts: 0 };
let userFavTs = {};      // وقت إضافة كل منتج للمفضلة (للأحدث أولاً)
let profileSaveTimer = null;
let fyShuffle = 0;       // زر "تحديث" يغيّر الترتيب

// ---------------------------------------------------------------------
// أدوات
// ---------------------------------------------------------------------
function pKey(v) { return String(v || '').trim().toLowerCase().replace(/[.$#\[\]\/]/g, '_').slice(0, 60); }
function lsGet(key, def) { try { const v = JSON.parse(localStorage.getItem(key)); return v === null || v === undefined ? def : v; } catch (e) { return def; } }
function lsSet(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {} }

function rngFor(seedStr) {
    let h = 2166136261;
    for (const ch of String(seedStr)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
    let a = h >>> 0;
    return function () {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// ---------------------------------------------------------------------
// كلمات المنتج (نوع المنتج): تطبيع عربي/إنجليزي + مرادفات أساسية
// ---------------------------------------------------------------------
function normText(s) {
    return String(s || '').toLowerCase()
        .replace(/[ً-ٰٟـ]/g, '')
        .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
}
const SYN_RAW = {
    iphone: 'ايفون', ipad: 'ايباد', macbook: 'ماك', airpods: 'ايربودز', galaxy: 'جالكسي', 'جالاكسي': 'جالكسي',
    laptop: 'لابتوب', 'لابتوبات': 'لابتوب', 'حاسوب': 'لابتوب', phone: 'جوال', smartphone: 'جوال', 'هاتف': 'جوال', 'موبايل': 'جوال', mobile: 'جوال',
    perfume: 'عطر', 'عطور': 'عطر', headphones: 'سماعه', headset: 'سماعه', earbuds: 'سماعه', 'سماعات': 'سماعه', 'سماعة': 'سماعه',
    charger: 'شاحن', 'شواحن': 'شاحن', cable: 'كيبل', 'سلك': 'كيبل', 'كيبل': 'كيبل', powerbank: 'باور', watch: 'ساعه', 'ساعات': 'ساعه',
    tv: 'تلفزيون', 'تلفاز': 'تلفزيون', 'تلفزيونات': 'تلفزيون', keyboard: 'كيبورد', 'لوحة': 'كيبورد', mouse: 'ماوس', camera: 'كاميرا', 'كاميرات': 'كاميرا',
    router: 'راوتر', 'راوترات': 'راوتر', ps5: 'بلايستيشن', playstation: 'بلايستيشن', xbox: 'اكسبوكس', 'ايفون': 'ايفون'
};
const SYN = {}; Object.entries(SYN_RAW).forEach(([k, v]) => { SYN[normText(k)] = normText(v); });
const STOP = new Set(['من', 'في', 'مع', 'على', 'الي', 'عن', 'او', 'ذو', 'ذات', 'جديد', 'جديده', 'اصلي', 'اصليه', 'اسود', 'ابيض', 'ازرق', 'احمر', 'اخضر', 'ذهبي', 'فضي',
    'رمادي', 'بنفسجي', 'وردي', 'سعه', 'جيجابايت', 'جيجا', 'تيرا', 'بوصه', 'مل', 'وات', 'ملي', 'امبير', 'لون', 'ثنائي', 'الشريحه', 'اللاسلكيه', 'ذكي', 'ذكيه',
    'للجنسين', 'جودة', 'عالي', 'عاليه', 'مميز', 'خاص', 'مجموعه', 'قطعه', 'حجم', 'للبيع', 'the', 'and', 'for', 'with', 'gb', 'tb', 'ml', 'inch', 'black', 'white', 'blue', 'red', 'new', 'pro']);

function tokenize(text) {
    const out = [];
    normText(text).split(/[^\p{L}\p{N}]+/u).forEach(w => {
        if (w.length < 3 || /^\d+$/.test(w) || STOP.has(w)) return;
        const t = SYN[w] || w;
        if (!out.includes(t)) out.push(t);
    });
    return out.slice(0, 10);
}
function itemTokens(it) {
    if (!it._t) it._t = tokenize((it.name || '') + ' ' + (it.brand || ''));
    return it._t;
}
function priceOf(it) {
    const n = parseFloat(String(it.price_now || it.price || '').replace(/[^0-9.]/g, ''));
    return n > 0 ? n : 0;
}

// ---------------------------------------------------------------------
// ملف الاهتمامات: تحميل (مع تضاؤل زمني) + تسجيل + حفظ
// ---------------------------------------------------------------------
async function loadUserProfile() {
    try {
        if (!(await dbCheck)) return;
        const snap = await database.ref('users/' + userHash + '/profile').once('value');
        if (snap.exists()) {
            const v = snap.val();
            userProfile = {
                cats: v.cats || {}, subs: v.subs || {}, brands: v.brands || {}, stores: v.stores || {}, tags: v.tags || {},
                price: v.price || { n: 0, mu: 0, m2: 0 }, ts: Number(v.ts) || 0
            };
            // الاهتمام القديم يضعف: الوزن يتنصّف كل 14 يوم بدون نشاط
            if (userProfile.ts) {
                const f = Math.pow(0.5, (Date.now() - userProfile.ts) / (FY.HALF_LIFE_DAYS * FY.DAY));
                if (f < 0.98) {
                    ['cats', 'subs', 'brands', 'stores', 'tags'].forEach(k => {
                        Object.keys(userProfile[k]).forEach(x => { userProfile[k][x] *= f; if (userProfile[k][x] < 0.15) delete userProfile[k][x]; });
                    });
                }
            }
        }
    } catch (e) { console.error(e); }
}
function scheduleSave() {
    clearTimeout(profileSaveTimer);
    profileSaveTimer = setTimeout(() => {
        userProfile.ts = Date.now();
        if (!dbDown) database.ref('users/' + userHash + '/profile').set(userProfile).catch(console.error);
    }, 1500);
}
function addW(bucket, key, w) {
    const k = pKey(key);
    if (!k) return;
    const v = Math.max(0, (bucket[k] || 0) + w);
    if (v) bucket[k] = v; else delete bucket[k];
}
function trimTags() {
    const keys = Object.keys(userProfile.tags);
    if (keys.length <= FY.MAX_TAGS) return;
    keys.sort((a, b) => userProfile.tags[b] - userProfile.tags[a]).slice(FY.MAX_TAGS).forEach(k => delete userProfile.tags[k]);
}
function addPrice(item) {
    const p = priceOf(item);
    if (!p) return;
    const x = Math.log(p), s = userProfile.price;
    s.n += 1;
    const d = x - s.mu; s.mu += d / s.n; s.m2 += d * (x - s.mu);   // متوسط وتباين (Welford)
}

// weight: فتح=1 | بقاء طويل=1–2 | مفضلة=3 | زيارة المتجر=5 | تجاهل=-2
function trackInteraction(item, weight) {
    if (!item) return;
    addW(userProfile.cats, item.main_category, weight);
    addW(userProfile.subs, item.sub_category, weight);
    addW(userProfile.brands, item.brand, weight);
    addW(userProfile.stores, item.store, weight);
    itemTokens(item).forEach(t => addW(userProfile.tags, t, weight * 0.7));
    trimTags();
    if (weight >= 3) addPrice(item);
    scheduleSave();
}

// وقت البقاء على صفحة منتج
function fyDwellProduct(item, secs) {
    if (!item || secs < 8) return;
    trackInteraction(item, secs >= 30 ? 2 : 1);
}
// وقت التصفح داخل قسم
let fyBrowse = null;
function fyEnterBrowse(cat) { fyLeaveBrowse(); fyBrowse = { cat: cat, since: Date.now() }; }
function fyLeaveBrowse() {
    if (!fyBrowse) return;
    const secs = (Date.now() - fyBrowse.since) / 1000;
    if (secs >= 10) { addW(userProfile.cats, fyBrowse.cat, Math.min(5, secs / 20)); scheduleSave(); }
    fyBrowse = null;
}
document.addEventListener('visibilitychange', () => { if (document.hidden) fyLeaveBrowse(); });
window.addEventListener('pagehide', fyLeaveBrowse);

function fyOnSearch(q) {
    tokenize(q).forEach(t => addW(userProfile.tags, t, 2));
    trimTags();
    scheduleSave();
}

// المنتجات التي فتحها / عرضناها / تجاهلها (على الجهاز فقط)
function fyMarkViewed(id) {
    const v = lsGet('fy_viewed', {}); v[id] = Date.now();
    const keys = Object.keys(v);
    if (keys.length > 300) keys.sort((a, b) => v[a] - v[b]).slice(0, keys.length - 300).forEach(k => delete v[k]);
    lsSet('fy_viewed', v);
}
function fyMarkSeen(ids) {
    const seen = lsGet('fy_seen', {}), now = Date.now();
    ids.forEach(id => { seen[id] = (seen[id] || []).filter(t => now - t < 5 * FY.DAY).concat(now).slice(-4); });
    const keys = Object.keys(seen);
    if (keys.length > 500) keys.sort((a, b) => Math.max(...seen[a]) - Math.max(...seen[b])).slice(0, keys.length - 500).forEach(k => delete seen[k]);
    lsSet('fy_seen', seen);
}

// ---------------------------------------------------------------------
// التشابه والتقييم
// ---------------------------------------------------------------------
function jaccard(a, b) {
    if (!a.length || !b.length) return 0;
    const sb = new Set(b); let inter = 0;
    a.forEach(x => { if (sb.has(x)) inter++; });
    return inter / (a.length + b.length - inter);
}
function priceClose(pa, pb) {
    if (!pa || !pb) return 0.4;
    const r = Math.log(pa / pb);
    return Math.exp(-(r * r) / 0.5);
}
// تشابه منتجين (0..1): نفس النوع/الفرع أهم شي، ثم الماركة وكلمات الاسم والسعر
function similarity(a, b) {
    return 0.38 * (a.sub_category && a.sub_category === b.sub_category ? 1 : 0)
        + 0.14 * (a.main_category === b.main_category ? 1 : 0)
        + 0.16 * (a.brand && String(a.brand).toLowerCase() === String(b.brand).toLowerCase() ? 1 : 0)
        + 0.24 * jaccard(itemTokens(a), itemTokens(b))
        + 0.08 * priceClose(priceOf(a), priceOf(b));
}

function buildForYou() {
    const now = Date.now(), prof = userProfile;
    const viewed = lsGet('fy_viewed', {}), dismissed = lsGet('fy_dismissed', {}), seen = lsGet('fy_seen', {});
    const rnd = rngFor(userHash + '|' + Math.floor(now / (3 * 3600 * 1000)) + '|' + fyShuffle);   // يتغير كل 3 ساعات أو بزر التحديث

    const favItems = allDeals.filter(d => userFavorites.has(d.id)).sort((a, b) => (userFavTs[b.id] || 0) - (userFavTs[a.id] || 0));
    const mx = k => Math.max(1, ...Object.values(prof[k] || {}), 1);
    const m = { cats: mx('cats'), subs: mx('subs'), brands: mx('brands'), stores: mx('stores'), tags: mx('tags') };
    const aff = (k, key) => { const w = (prof[k] || {})[pKey(key)] || 0; return w ? Math.log1p(w) / Math.log1p(m[k]) : 0; };
    const sigma = prof.price.n >= 3 ? Math.max(0.45, Math.sqrt(prof.price.m2 / prof.price.n)) : 0.9;
    const hasHistory = Object.keys(prof.cats).length > 0 || favItems.length > 0;
    const recent = favItems.slice(0, 6);

    const cands = allDeals.filter(d => !d.isHidden && !userFavorites.has(d.id) && !dismissed[d.id]);
    const scored = cands.map(d => {
        const toks = itemTokens(d);
        let simFav = 0;
        recent.forEach((f, i) => { simFav = Math.max(simFav, similarity(f, d) * (1 - i * 0.1)); });
        const tagA = Math.min(1, toks.reduce((s, t) => s + Math.log1p((prof.tags || {})[t] || 0), 0) / (Math.log1p(m.tags) * 3));
        const p = priceOf(d);
        const priceA = prof.price.n && p ? Math.exp(-Math.pow(Math.log(p) - prof.price.mu, 2) / (2 * sigma * sigma)) : 0.5;
        const disc = Math.min(1, getDisc(d) / 70);
        const ageDays = d.last_audit ? (now / 1000 - d.last_audit) / 86400 : 5;
        const fresh = ageDays < 2 ? 1 : ageDays < 5 ? 0.6 : 0.3;
        let score = 0.30 * simFav + 0.16 * aff('subs', d.sub_category) + 0.10 * aff('cats', d.main_category) + 0.12 * aff('brands', d.brand)
            + 0.14 * tagA + 0.05 * priceA + 0.08 * disc + 0.03 * aff('stores', d.store) + 0.02 * fresh;
        if (viewed[d.id] && now - viewed[d.id] < 14 * FY.DAY) score -= 0.35;                     // سبق وفتحه: لا نكرره
        const shown = (seen[d.id] || []).filter(t => now - t < 3 * FY.DAY).length;
        score -= 0.12 * Math.min(shown, 4);                                                    // عُرض قبل: نعطي غيره فرصة
        score += (rnd() - 0.5) * 0.08;                                                          // تنويع خفيف
        return { d: d, score: score, disc: disc, fresh: fresh };
    }).sort((a, b) => b.score - a.score);

    // حجم القائمة يتناسب مع عدد المنتجات (لو المنتجات قليلة نعرض جزء منها ونترك الباقي للتدوير)
    const size = Math.max(12, Math.min(FY.SIZE, Math.round(cands.length * 0.5)));
    const kk = Math.min(1, size / FY.SIZE);
    const N = n => Math.max(3, Math.round(n * kk));
    const viewedSet = new Set(cands.filter(d => viewed[d.id] && now - viewed[d.id] < 14 * FY.DAY).map(d => d.id));

    // اختيار متنوع: حد أقصى لكل ماركة وفرع داخل القسم الواحد. ما فتحه المستخدم قبل ما يتكرر (إلا للتعبئة)
    const used = new Set();
    function pick(list, n, caps, allowViewed) {
        const c = Object.assign({ brand: 2, sub: 4, main: 99 }, caps || {});
        const out = [], bc = {}, sc = {}, mc = {};
        const take = (x, strict) => {
            const b = pKey(x.d.brand), s = pKey(x.d.sub_category), mm = pKey(x.d.main_category);
            if (strict && ((bc[b] || 0) >= c.brand || (sc[s] || 0) >= c.sub || (mc[mm] || 0) >= c.main)) return false;
            out.push(x.d); used.add(x.d.id); bc[b] = (bc[b] || 0) + 1; sc[s] = (sc[s] || 0) + 1; mc[mm] = (mc[mm] || 0) + 1;
            return true;
        };
        const ok = x => !used.has(x.d.id) && (allowViewed || !viewedSet.has(x.d.id));
        for (const x of list) { if (out.length >= n) break; if (ok(x)) take(x, true); }
        for (const x of list) { if (out.length >= n) break; if (ok(x)) take(x, false); }   // تخفيف القيود لو ما كفى
        return out;
    }
    const short = it => String(it.name || '').split(/\s+/).slice(0, 3).join(' ');
    const sections = [];
    const add = (title, items, note) => { if (items.length) sections.push({ title: title, items: items, note: note || '' }); };

    // 1) مثل اللي أعجبك: كل مفضلة حديثة تجيب منتجات شبيهة بها
    recent.slice(0, 3).forEach((f, fi) => {
        const sim = scored.map(x => ({ d: x.d, score: similarity(f, x.d) + (rnd() - 0.5) * 0.04 })).filter(x => x.score > 0.28).sort((a, b) => b.score - a.score);
        add('لأنك أعجبت بـ «' + short(f) + '»', pick(sim, N(fi === 0 ? 6 : 4), { brand: 3, sub: 5 }));
    });

    // 2) نفس نوع اللي يعجبك أكثر (الفرع الأعلى اهتماماً)
    const topSub = Object.entries(prof.subs).sort((a, b) => b[1] - a[1])[0];
    if (topSub) {
        const subName = (allDeals.find(d => pKey(d.sub_category) === topSub[0]) || {}).sub_category;
        if (subName) add('المزيد من ' + subName, pick(scored.filter(x => pKey(x.d.sub_category) === topSub[0]), N(8), { brand: 3, sub: 8 }));
    }

    // 3) القسم الأكثر تصفحاً
    const topCat = Object.entries(prof.cats).sort((a, b) => b[1] - a[1])[0];
    if (topCat) {
        const catName = (allDeals.find(d => pKey(d.main_category) === topCat[0]) || {}).main_category;
        if (catName) add('لأنك تتصفح ' + catName, pick(scored.filter(x => pKey(x.d.main_category) === topCat[0]), N(8), { brand: 2, sub: 2 }));
    }

    // 4) ماركاتك المفضلة
    const topBrands = Object.entries(prof.brands).sort((a, b) => b[1] - a[1]).slice(0, 2).map(e => e[0]);
    if (topBrands.length) {
        const label = topBrands.map(b => (allDeals.find(d => pKey(d.brand) === b) || {}).brand || b).join(' و');
        add('من ماركاتك المفضلة (' + label + ')', pick(scored.filter(x => topBrands.includes(pKey(x.d.brand))), N(8), { brand: 5, sub: 3 }));
    }

    // 5) أقوى الخصومات
    const byDisc = [...scored].map(x => ({ d: x.d, score: x.disc + x.score * 0.3 })).sort((a, b) => b.score - a.score);
    add('أقوى الخصومات الآن', pick(byDisc, N(8), { brand: 2, sub: 3 }));

    // 6) اكتشف شي جديد: من أقسام ما تصفحتها كثير
    const top2 = Object.entries(prof.cats).sort((a, b) => b[1] - a[1]).slice(0, 2).map(e => e[0]);
    const explore = scored.filter(x => !top2.includes(pKey(x.d.main_category)))
        .map(x => ({ d: x.d, score: x.disc * 0.6 + x.fresh * 0.15 + rnd() * 0.35 })).sort((a, b) => b.score - a.score);
    add('اكتشف أقساماً جديدة', pick(explore, N(8), { brand: 1, sub: 2, main: 3 }));

    // 7) تعبئة: القائمة لازم تكون مليانة دائماً
    const total = sections.reduce((s, x) => s + x.items.length, 0);
    if (total < size) add('المزيد لك', pick(scored, size - total, { brand: 2, sub: 4 }, total + (size - total) > 0 && size - total > scored.filter(x => !used.has(x.d.id) && !viewedSet.has(x.d.id)).length));

    return { sections: sections, hasHistory: hasHistory, favCount: favItems.length };
}

// ---------------------------------------------------------------------
// العرض
// ---------------------------------------------------------------------
function showForYouView() {
    setActiveNav('navForYou');
    isShowingFavorites = true; // زر الرجوع يعيدك للرئيسية
    document.getElementById('searchSuggestions').style.display = 'none';
    if (window.closeProductModal) window.closeProductModal();

    const res = buildForYou();
    showProductsView('لك');
    const box = document.getElementById('cardsContainer');
    const hint = res.hasHistory
        ? 'تتحدث عروضك حسب اللي تتصفحه وتحبه، وتتنوّع كل فترة.'
        : 'تصفّح المنتجات وأضف للمفضلة، وبنتعلم ذوقك ونعرض لك عروض تناسبك.';
    box.innerHTML = `<div class="fy-bar"><span>${esc(hint)}</span><button class="fy-refresh" onclick="fyRefresh()"><i class="fa-solid fa-rotate"></i> تحديث</button></div>` +
        (res.sections.length ? res.sections.map(sec => `
            <div class="fy-title">${esc(sec.title)}</div>
            ${sec.items.map(d => `<div class="fy-card">${createCardHTML(d)}<button class="fy-x" title="لا يهمني" aria-label="لا يهمني" onclick="fyDismiss(event, ${attr(d.id)})">×</button></div>`).join('')}`).join('')
            : '<div style="grid-column:1/-1; text-align:center; padding:50px;">لا توجد عروض حالياً.</div>');
    const inlineCats = document.getElementById('inlineSubCategories');
    if (inlineCats) inlineCats.style.display = 'none';
    fyMarkSeen(res.sections.flatMap(s => s.items.map(d => d.id)));
}
window.fyRefresh = function () { fyShuffle++; showForYouView(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
window.fyDismiss = function (e, id) {
    e.stopPropagation();
    const dismissed = lsGet('fy_dismissed', {}); dismissed[id] = Date.now(); lsSet('fy_dismissed', dismissed);
    trackInteraction(allDeals.find(d => d.id === id), -2);   // "لا يهمني": نخفف اهتمامه بهذا النوع والماركة
    const wrap = e.currentTarget.closest('.fy-card');
    if (wrap) { wrap.style.transition = 'opacity .25s'; wrap.style.opacity = '0'; setTimeout(() => wrap.remove(), 250); }
};

// تحديث العروض تلقائياً كل 15 دقيقة (لو الصفحة مفتوحة): البوتات تحدّث الأسعار والمنتجات
async function refreshDealsSilently() {
    if (document.hidden) return;
    try {
        await fetchAllData();
        if (typeof renderHome === 'function') renderHome();
        const nav = document.getElementById('navForYou');
        if (nav && nav.classList.contains('active') && !document.querySelector('.product-modal.active')) showForYouView();
    } catch (e) { console.warn('refresh failed', e); }
}
