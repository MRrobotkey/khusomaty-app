// --- ⚙️ إعدادات الفايربيس ---
// --- 👤 جهاز المالك (?me=1 أو دخول لوحة الأدمن): ما تنحسب زياراته ولا نقراته، والروابط تفتح مباشرة بدون عمولة ---
const OWNER = (() => {
    try {
        const me = new URLSearchParams(location.search).get('me');
        if (me === '1') localStorage.setItem('khz_owner', '1');
        if (me === '0') localStorage.removeItem('khz_owner');
        if (me !== null) setTimeout(() => alert(me === '0' ? 'تم إلغاء وضع المالك على هذا الجهاز' : 'تم: هذا جهاز المالك، ما تنحسب نقراته'), 300);
        return localStorage.getItem('khz_owner') === '1';
    } catch (e) { return false; }
})();

// الرابط المباشر للمنتج من رابط العمولة ('' = ما ينعرف)
function directUrl(url, item) {
    try {
        let u = new URL(url);
        const inner = u.searchParams.get('ulp') || (u.hostname === 'go.urtrackinglink.com' && u.searchParams.get('url'));
        if (inner) u = new URL(inner);
        else if (u.hostname === 's.click.aliexpress.com') return safeUrl(item && item.source_url);
        else if (u.pathname.startsWith('/g/') || /^(s|go|amzn)\./.test(u.hostname)) return '';
        const drop = ['tag', 'linkCode', 'linkId', 'ref_', 'ref', 'utm_source', 'utm_medium', 'utm_campaign', 'adjust_deeplink_js'];
        [...u.searchParams].forEach(([k, v]) => { if (drop.includes(k) || v.includes('{')) u.searchParams.delete(k); });
        return safeUrl(u.href);
    } catch (e) { return ''; }
}

function openAsOwner(url, item) {
    let target = directUrl(url, item);
    if (!target && confirm('رابط عمولة ما ينعرف رابطه المباشر. تفتحه وتنحسب نقرة؟')) target = url;
    if (target) window.open(target, '_blank', 'noopener,noreferrer');
}

document.addEventListener('click', e => {      // الروابط المباشرة (كروت صفحات الأقسام والبنرات) على جهاز المالك
    const a = OWNER && e.target.closest && e.target.closest('a.card[data-s], a.banner-card, a.coupon-go');
    if (a) { e.preventDefault(); openAsOwner(a.href, null); }
}, true);

const firebaseConfig = { databaseURL: "https://proj-5252-default-rtdb.firebaseio.com" };
if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}
const database = firebase.database();

// --- 👤 إدارة المستخدم المجهول (Hash) ---
let userHash = localStorage.getItem('userHash');
if (!userHash) {
    userHash = 'user_' + Math.random().toString(36).substr(2, 9) + '_' + Date.now();
    localStorage.setItem('userHash', userHash);
}

// --- 🛡️ حماية XSS: كل نص قادم من قاعدة البيانات يمر من هنا قبل innerHTML ---
function esc(v) {
    return String(v ?? '').replace(/[&<>"'`]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','`':'&#96;'}[c]));
}
// قيمة آمنة داخل سمة onclick="fn(...)" كنص JS
function attr(v) { return esc(JSON.stringify(String(v ?? ''))); }
// يسمح فقط بروابط http/https
function safeUrl(u) {
    if (!u || !String(u).trim()) return '';
    if (/^data:image\/(png|jpeg|gif|webp|svg\+xml);base64,[A-Za-z0-9+\/=]+$/.test(String(u))) return String(u);
    try { const x = new URL(u, location.href); return (x.protocol === 'https:' || x.protocol === 'http:') ? x.href : ''; }
    catch (e) { return ''; }
}

// منتجات روابط الشراكة: بدون سعر ثابت (السعر يتغير، والمعتمد سعر المتجر)
const NO_PRICE_TEXT = 'اكتشف المنتج في أمازون';
const AFFILIATE_PRICE_TTL = 24 * 3600;   // سعر أمازون المُدخل يدوياً يُخفى بعد 24 ساعة (يتغير بسرعة)
function expireAffiliatePrice(item) {
    if (item.affiliate && item.price_set_at && (Date.now() / 1000 - Number(item.price_set_at)) > AFFILIATE_PRICE_TTL) {
        item.no_price = true; item.price_now = ''; item.price_before = ''; item.discount_percentage = 0;
    }
    return item;
}
// أمازون: لا سعر ولا خصم ولا تقييم إلا من رابطهم أو واجهتهم الرسمية (سياسة البرنامج) - تُزال حتى لو وُجدت في قاعدة البيانات
function stripAmazonCommerce(item) {
    item.no_price = true; item.price_now = ''; item.price_before = ''; item.lowest_price = 0;
    item.discount_percentage = 0; item.disc_percent = 0; item.rating = 0; item.reviews_count = 0;
    return item;
}
const NO_IMG = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300"><rect width="300" height="300" fill="#eef1f4"/><g fill="none" stroke="#9aa5b1" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"><rect x="85" y="100" width="130" height="100" rx="12"/><circle cx="125" cy="138" r="12"/><path d="M95 190l40-36 30 26 20-16 25 26"/></g></svg>');
// أمازون: لا نعرض صورة المنتج إلا عبر Creators API (رد دعم أمازون 2026-11-30) - أيقونة محايدة بدلها
const AMZ_IMG = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300"><rect width="300" height="300" fill="#fff7ec"/><g fill="none" stroke="#e08a1e" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"><path d="M95 120h110l12 110a8 8 0 0 1-8 9H91a8 8 0 0 1-8-9z"/><path d="M122 140v-12a28 28 0 0 1 56 0v12"/></g></svg>');
// إخفاء صور المنتجات لمتجر (metadata/stores/<id>/hideImages)، ونعرض شعار المتجر (أو اسمه) بدل الصورة
function imageHidden(item) {
    const m = (window.appStoresMeta || {})[item.store] || {};
    return !!m.hideImages;
}
const _storeImgCache = {};
function storeImg(storeId) {
    const m = (window.appStoresMeta || {})[storeId] || {};
    const logo = safeUrl(m.logo || m.icon || '');
    if (logo) return logo;
    const label = String(m.label || storeId || '').slice(0, 14);
    if (!_storeImgCache[label]) {
        const esc2 = label.replace(/[<>&"]/g, '');
        _storeImgCache[label] = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300"><rect width="300" height="300" fill="#f1efff"/><circle cx="150" cy="150" r="92" fill="#ffffff" stroke="#d9d4ff" stroke-width="4"/><text x="150" y="168" text-anchor="middle" font-family="Tahoma,Arial,sans-serif" font-size="' + (esc2.length > 8 ? 30 : 40) + '" font-weight="800" fill="#6c5ce7">' + esc2 + '</text></svg>');
    }
    return _storeImgCache[label];
}
function itemImg(item) {
    if (item.store === 'amazon') return AMZ_IMG;
    if (imageHidden(item)) return storeImg(item.store);
    return safeUrl(item.image_url || item.image || '') || NO_IMG;
}
// صورة الكرت: 400 تكفيه، والأكبر يثقل التمرير. لا تنزل عن 400: نون يرجّع الأصل الكبير مع 300
const cardImg = (url) => url.replace(/([?&]width=)(\d+)/, (m, k, w) => w > 400 ? k + 400 : m);
// الخصم: البوتات تخزنه في discount_percentage والمنتجات اليدوية في disc_percent
function getDisc(item) {
    return parseInt(item.discount_percentage ?? item.disc_percent) || 0;
}

// المتغيرات العالمية
let allDeals = [];
// الألعاب الإلكترونية: ما تدخل خلط الرئيسية ولا العروض (عشان ما تتداخل مع الأجهزة والملابس)؛ تظهر بس لو اختار الزائر قسمها
const GAMES_MAIN = 'الألعاب الإلكترونية';
let gameDeals = [];
const poolWithGames = () => allDeals.concat(gameDeals);
const dealsOfCat = c => (c === GAMES_MAIN ? gameDeals : allDeals);
let userFavorites = new Set();
let userInterests = {};
let isShowingFavorites = false;
let currentStore = 'all';
let currentMainCategory = 'all';
let activeSubCategories = new Set();

let appCategories = [
    { name: 'الألعاب الإلكترونية', subsList: ['الكل', 'ألعاب PC', 'ألعاب بلايستيشن', 'ألعاب إكسبوكس'] },
    { name: 'الإلكترونيات', subsList: ['الكل', 'جوالات وملحقاته', 'سماعات أذن', 'سماعات رأس', 'مكبرات صوت', 'باور بانك', 'راوترات ومقويات شبكة', 'كاميرات وعدسات', 'تلفزيونات', 'ملحقات إلكترونية', 'لابتوبات', 'لابتوبات قيمنق'] },
    { name: 'قيمنق', subsList: ['الكل', 'أجهزة الكونسول', 'سماعات قيمنق', 'ملحقات قيمنق', 'شاشات قيمنق', 'ألعاب فيديو', 'لابتوبات قيمنق'] },
    { name: 'البي سي', subsList: ['الكل', 'معالجات', 'كروت شاشة', 'لوحات أم', 'ذاكرة RAM', 'تخزين داخلي', 'تخزين خارجي وفلاشات', 'مزودات طاقة', 'كيسات', 'تبريد ومعجون حراري', 'كيبورد وماوس', 'شاشات كمبيوتر', 'كاميرات ويب ومايكات', 'محولات وكابلات', 'حقائب وحوامل لابتوب', 'أجهزة كمبيوتر مكتبية', 'قطع الكمبيوتر', 'ملحقات الكمبيوتر'] },
    { name: 'كراسي ومكاتب', subsList: ['الكل', 'كراسي مكتب', 'كراسي قيمنق', 'مكاتب وطاولات'] },
    { name: 'كاميرات مراقبة', subsList: ['الكل', 'كاميرات منزلية', 'كاميرات خارجية', 'ملحقات المراقبة'] },
    { name: 'طابعات ثلاثية الأبعاد', subsList: ['الكل', 'طابعات', 'خيوط وراتنج', 'أدوات وملحقات'] },
    { name: 'القهوة', subsList: ['الكل', 'مكائن القهوة', 'مطاحن القهوة', 'عدة وإكسسوارات القهوة'] },
    { name: 'الساعات واللياقة', subsList: ['الكل', 'ساعات ذكية', 'أجهزة لياقة'] },
    { name: 'التخييم والرحلات', subsList: ['الكل', 'معدات تخييم', 'إضاءة وطاقة'] },
    { name: 'السيارات وملحقاتها', subsList: ['الكل', 'إكسسوارات داخلية', 'ديكور سيارة', 'مراتب ومقاعد وأغطية', 'معطرات سيارة', 'إضاءة وليدات سيارة', 'كاميرات وأجهزة تتبع', 'شواحن وملحقات', 'عناية وتنظيف السيارة', 'قطع غيار وأدوات', 'صوتيات وشاشات', 'إطارات وملحقاتها', 'زيوت وسوائل', 'رحلات وسحب'] },
    { name: 'النظارات', subsList: ['الكل', 'نظارات شمسية', 'نظارات طبية', 'عدسات لاصقة', 'إكسسوارات النظارات'] },
    { name: 'العطور', subsList: ['الكل', 'عطور نسائية', 'عطور رجالية', 'عطور للجنسين', 'بخور وعود'] },
    { name: 'الأجهزة المنزلية', subsList: ['الكل', 'ثلاجات وغسالات', 'مكيفات ومراوح', 'سخانات ودفايات', 'أجهزة منزلية أخرى'] },
    { name: 'الألعاب', subsList: ['الكل', 'ألعاب جماعية', 'ألعاب ورقية وألغاز', 'ألعاب تعليمية وإبداعية', 'ألعاب تسلية'] },
    { name: 'الصحة والتغذية', subsList: ['الكل', 'فيتامينات ومكملات', 'عناية صحية', 'أجهزة صحية'] },
    { name: 'الحيوانات الأليفة', subsList: ['الكل', 'مستلزمات القطط', 'مستلزمات الكلاب', 'طيور وأسماك'] },
    { name: 'الرياضة', subsList: ['الكل', 'أدوات رياضية', 'تيشيرتات وقمصان', 'جاكيتات وهوديز', 'بناطيل وشورتات', 'قبعات', 'أطقم وبدلات', 'ملابس داخلية', 'جوارب', 'شنط ومحافظ', 'ملابس سباحة', 'ملابس وأحذية رياضية', 'كرات وألعاب ملاعب', 'دراجات وسكوترات'] },
    { name: 'قسم الرجال', subsList: ['الكل', 'تيشيرتات وقمصان', 'جاكيتات وهوديز', 'بناطيل وشورتات', 'قبعات', 'ملابس سباحة', 'أطقم وبدلات', 'ملابس داخلية', 'جوارب', 'شنط ومحافظ', 'مستلزمات رجالية', 'ملابس وإكسسوارات'] },
    { name: 'قسم النساء', subsList: ['الكل', 'تيشيرتات وقمصان', 'جاكيتات وهوديز', 'بناطيل وشورتات', 'فساتين وتنانير', 'قبعات', 'ملابس سباحة', 'أطقم وبدلات', 'ملابس داخلية', 'جوارب', 'شنط ومحافظ', 'مجوهرات وساعات', 'ملابس وحقائب'] },
    { name: 'العناية والجمال', subsList: ['الكل', 'أجهزة تجميل وشعر', 'مكياج وعناية', 'العناية بالفم والأسنان'] },
    { name: 'المطابخ', subsList: ['الكل', 'أجهزة تحضير الطعام', 'قدور ومقالي', 'صحون وأطباق', 'فناجيل وبيالات', 'كاسات وأكواب', 'ترامس ودلال', 'صواني وتقديم', 'أدوات ومستلزمات'] },
    { name: 'أدوات المنزل', subsList: ['الكل', 'منظفات', 'أدوات تنظيف وترتيب', 'أدوات منزلية', 'أثاث وتنظيم'] },
    { name: 'قسم المكاتب', subsList: ['الكل', 'أجهزة مكتبية', 'قرطاسية وأدوات'] },
    { name: 'قسم الديكورات', subsList: ['الكل', 'إضاءة ذكية وليدات', 'تحف ولوحات', 'مفروشات ومعطرات'] },
    { name: 'الأحذية', subsList: ['الكل', 'أحذية رجالية', 'أحذية نسائية', 'أحذية رياضية رجالية', 'أحذية رياضية نسائية', 'أحذية رياضية للجنسين', 'أحذية أطفال'] },
    { name: 'قسم الأطفال', subsList: ['الكل', 'تيشيرتات وقمصان', 'جاكيتات وهوديز', 'بناطيل وشورتات', 'فساتين وتنانير', 'قبعات', 'ملابس سباحة', 'أطقم وبدلات', 'ملابس داخلية', 'جوارب', 'شنط ومحافظ', 'ملابس ومواليد', 'شنط وإكسسوارات', 'ألعاب أطفال', 'مستلزمات العناية', 'عربات وكراسي'] }
];

// العروض تُقرأ من ملفات الموقع (data/ يكتبها export_data.py) عشان ما نستهلك Firebase، ويشتغل الموقع لو توقف
const staticJson = async path => {
    try {
        const res = await fetch('/data/' + path + '.json');
        if (res.ok && (res.headers.get('content-type') || '').includes('json')) return res;
    } catch (e) { /* بدون إنترنت */ }
    return null;
};

// هل قاعدة البيانات ترد؟ لو متوقفة ما ننتظرها: المفضلة من الجهاز والمراسلة بالإيميل
const dbCheck = (async () => {
    try {
        const c = new AbortController();
        setTimeout(() => c.abort(), 4000);
        return (await fetch(firebaseConfig.databaseURL + '/metadata/siteSettings/maintenanceMode.json', { signal: c.signal })).ok;
    } catch (e) { return false; }
})();

const saveLocalFavs = () => lsSet('khz_favs', Object.fromEntries([...userFavorites].map(id => [id, userFavTs[id] || 0])));
let dbDown = false;                         // القاعدة ما ردّت: ما نكتب اهتمامات/ملف ناقص فوق المحفوظ
dbCheck.then(up => { dbDown = !up; });
const noteFav = id => {                     // نحفظ على الجهاز، ولو القاعدة متوقفة نسجّل التغيير لنرفعه لاحقاً
    saveLocalFavs();
    dbCheck.then(up => { if (!up) lsSet('khz_favs_ops', { ...lsGet('khz_favs_ops', {}), [id]: userFavorites.has(id) ? Date.now() : null }); });
};
const mailTeam = (subject, body) => { location.href = 'mailto:contact@khusomati.com?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body); };

// تهيئة النظام
async function initApp() {
    const splashStart = Date.now();
    initTheme();
    updateThemeIcon();
    initPresence();
    
    // مراقبة حالة الصيانة بشكل حي
    database.ref('metadata/siteSettings/maintenanceMode').on('value', snap => {
        if(snap.val() === true) {
            document.getElementById('maintenanceOverlay').style.display = 'flex';
        } else {
            document.getElementById('maintenanceOverlay').style.display = 'none';
        }
    });
    
    // زيارة سابقة: نعرض المنتجات المحفوظة على الجهاز فوراً، وبعدها نحدّثها من الشبكة
    let pageCatDone = false;
    const showPageCat = () => { if (window.PAGE_CATS && !pageCatDone) { pageCatDone = true; pageTab(initialPageTab()); } };
    await fetchAllData(true);
    if (allDeals.length) { renderHome(); showPageCat(); window.hideSplash && window.hideSplash(); }

    // جلب بيانات المستخدم والعروض بالتوازي (بدل الانتظار واحد بعد الثاني)
    await Promise.all([fetchUserData(), loadUserProfile(), fetchAllData(), loadCoupons(), loadBanners()]);
    
    // بناء المتاجر وعرض المنتجات
    renderHome();
    showPageCat();   // صفحة قسم (مثل /perfumes): نفس الموقع والقسم مختار

    // بدء خوارزمية الإشعارات
    startSmartNotifications();
    if (typeof startNotifications === 'function') startNotifications();
    if (typeof initAccount === 'function') initAccount();
    setInterval(refreshDealsSilently, 15 * 60 * 1000);   // العروض تتجدد تلقائياً كل 15 دقيقة

    // إخفاء الإنترو: بعد جاهزية البيانات وبحد أدنى 1.2 ثانية ليظهر النبض
    setTimeout(() => window.hideSplash && window.hideSplash(), Math.max(0, 1200 - (Date.now() - splashStart)));
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initApp);
else initApp();

// --- 🌐 نظام التواجد (Live Users) ---
function initPresence() {
    const amOnline = database.ref('.info/connected');
    // معرّف عشوائي للجلسة حتى لا يكشف قائمة الحضور الـ userHash الحقيقي
    const userRef = database.ref('presence/p_' + Math.random().toString(36).slice(2, 11));
    
    amOnline.on('value', function(snapshot) {
        if (snapshot.val() && !OWNER) {
            userRef.onDisconnect().remove();
            userRef.set(Date.now()); // Set timestamp instead of just true
            logVisit();
        }
    });

    database.ref('presence').on('value', function(snapshot) {
        const count = snapshot.numChildren();
        const el = document.getElementById('liveUsersCount');
        if (el) el.innerText = count;
    });
}

function logVisit() {
    const lastVisit = localStorage.getItem('last_visit_time');
    const now = Date.now();
    // Only log once per hour (3600000 ms) per device
    if (!lastVisit || now - parseInt(lastVisit) > 3600000) {
        database.ref('analytics/visits').push(now);
        localStorage.setItem('last_visit_time', now.toString());
    }
}

// --- 🎨 الثيم و التنقل ---
function initTheme() {
    const savedTheme = localStorage.getItem('theme') || 'light';
    document.documentElement.setAttribute('data-theme', savedTheme);
}

function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme');
    const newTheme = current === 'light' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', newTheme);
    localStorage.setItem('theme', newTheme);
}

// تكبير الكروت (اختياري): يحفظ الاختيار، ويبقي الكرت اللي قدام الزائر بمكانه
function toggleCards() {
    const root = document.documentElement, big = root.getAttribute('data-cards') !== 'big';
    const card = [...document.querySelectorAll('.card')].find(c => c.getBoundingClientRect().top >= 150);
    const top = card && card.getBoundingClientRect().top;
    if (big) root.setAttribute('data-cards', 'big'); else root.removeAttribute('data-cards');
    if (card && top < innerHeight && scrollY > 0) window.scrollBy(0, card.getBoundingClientRect().top - top);
    try { localStorage.setItem('khz_cards', big ? 'big' : ''); } catch (e) {}
    window.dispatchEvent(new Event('resize'));
}

function toggleThemeBottom() {
    toggleTheme();
    updateThemeIcon();
}

function updateThemeIcon() {
    const current = document.documentElement.getAttribute('data-theme');
    const icon = document.getElementById('themeIcon');
    if (icon) {
        if (current === 'dark') {
            icon.className = 'fa-solid fa-sun';
        } else {
            icon.className = 'fa-solid fa-moon';
        }
    }
}

// التبديل بين الواجهات
function setActiveNav(navId) {
    document.querySelectorAll('.nav-item').forEach(btn => btn.classList.remove('active'));
    if (navId) {
        const el = document.getElementById(navId);
        if (el) el.classList.add('active');
    }
}

function hideSideViews() {
    if (window.hideAccountView) hideAccountView();
    if (window.hideInfoView) hideInfoView();
}

function backToHome() {
    hideSideViews();
    fyLeaveBrowse();
    setActiveNav('navHome');
    isShowingFavorites = false;
    document.getElementById('searchInput').value = '';
    document.getElementById('searchSuggestions').style.display = 'none';
    
    document.getElementById('productsView').style.display = 'none';
    document.getElementById('storeCategoriesView').style.display = 'none';
    document.getElementById('homeView').style.display = 'block';
    
    if (window.closeProductModal) window.closeProductModal();
}

function showStoreCategoriesView(storeName) {
    hideSideViews();
    fyLeaveBrowse();
    document.getElementById('storeCategoriesTitle').innerText = 'أقسام متجر ' + storeName;
    document.getElementById('homeView').style.display = 'none';
    document.getElementById('productsView').style.display = 'none';
    document.getElementById('storeCategoriesView').style.display = 'block';
}

function backToStoreCategories() {
    hideSideViews();
    fyLeaveBrowse();
    if (isShowingFavorites || currentMainCategory === 'all' || currentMainCategory === 'search') {
        backToHome();
        return;
    }
    backToHome();   // التصنيفات صارت في الرئيسية تحت شريط المتاجر
}

function showProductsView(title) {
    hideSideViews();
    fyLeaveBrowse();
    document.getElementById('productsTitle').innerText = title;
    document.getElementById('homeView').style.display = 'none';
    document.getElementById('storeCategoriesView').style.display = 'none';
    document.getElementById('productsView').style.display = 'block';
    ['storeCatsStrip', 'storeSubsStrip'].forEach(id => { const el = document.getElementById(id); if (el) el.style.display = 'none'; });
}

function toggleFavoritesView() {
    setActiveNav('navFav');
    isShowingFavorites = true;
    document.getElementById('searchSuggestions').style.display = 'none';
    
    if (window.closeProductModal) window.closeProductModal();
    let favItems = poolWithGames().filter(d => userFavorites.has(d.id));
    showProductsView('مفضلتي');
    renderGrid(favItems);
    const inlineCats = document.getElementById('inlineSubCategories');
    if(inlineCats) inlineCats.style.display = 'none';
}

// --- 📦 جلب البيانات من Firebase ---
async function fetchUserData() {
    const addFav = ([id, ts]) => { userFavorites.add(id); userFavTs[id] = ts === true ? 0 : (Number(ts) || 0); };
    const local = lsGet('khz_favs', {});
    if (!(await dbCheck)) { Object.entries(local).forEach(addFav); return; }
    const ref = database.ref('users/' + userHash + '/favorites');
    const ops = lsGet('khz_favs_ops', {});
    if (Object.keys(ops).length) {          // إضافات وحذف صارت والقاعدة متوقفة (null = حذف)، والباقي ما ينلمس
        try { await ref.update(ops); lsSet('khz_favs_ops', {}); } catch (e) { console.warn('favorites sync', e); }
    }
    const favSnap = await ref.once('value');
    Object.entries(favSnap.val() || {}).forEach(addFav);
    saveLocalFavs();
    
    const intSnap = await database.ref('users/' + userHash + '/interests').once('value');
    if (intSnap.exists()) {
        userInterests = intSnap.val();
    }
}

async function fetchAllData(local) {
    try {
        const savedMeta = local ? JSON.parse(localStorage.getItem('khz_meta2') || 'null') : null;
        if (local && !savedMeta) return;
        // Fetch dynamic stores from metadata
        const metaRes = local ? null : await staticJson('meta');
        const meta = metaRes ? await metaRes.json() : null;
        const metaSnap = local ? null : meta ? { val: () => meta.stores } : await database.ref('metadata/stores').once('value');
        const fetchedStores = local ? savedMeta : metaSnap.val();
        // الافتراضي بعد وصول الأسماء، مو قبله: المعروض يبقى بأسماء متاجره أثناء التحديث
        window.appStoresMeta = {
            'noon': { label: 'noon', cssClass: 'noon-badge-logo' },
            'amazon': { label: 'AMAZON', cssClass: 'amazon-badge-logo' }
        };
        let storesList = ['noon', 'amazon'];
        if (fetchedStores) {
            for (let k in fetchedStores) {
                if (!window.appStoresMeta[k]) {
                    window.appStoresMeta[k] = fetchedStores[k];
                } else {
                    Object.assign(window.appStoresMeta[k], fetchedStores[k]);
                }
            }
        }
        
        // Build storesList excluding hidden ones
        // 'all' في metadata/stores مجرد حامل للتصنيفات العامة وليس متجراً (قراءته ممنوعة بعد نشر القواعد وكانت تكسر تحميل كل المنتجات)
        storesList = Object.keys(window.appStoresMeta).filter(k => !window.appStoresMeta[k].isHidden && k !== 'all');
        
        // Fetch brands
        window.appBrandsMeta = {};
        if (meta) window.appBrandsMeta = meta.brands || {};
        else if (!local) window.appBrandsMeta = (await database.ref('metadata/brands').once('value')).val() || {};

        // Fetch deals
        window.appDealsMeta = {};
        if (meta) window.appDealsMeta = meta.deals || {};
        else if (!local) window.appDealsMeta = (await database.ref('metadata/deals').once('value')).val() || {};
        
        // تحميل المتاجر بالتوازي، ومن غير فرع "All" المكرر
        const storeResults = await Promise.all(storesList.map(async s => { try { return [s, await loadStoreData(s, local)]; } catch (e) { console.warn('تعذر تحميل متجر', s, e); return [s, null]; } }));
        // نعلّم إن نسخة الجهاز كاملة بعد ما تنحفظ كل المتاجر (لو انقطع أول تحميل ما نعرض نسخة ناقصة)
        if (!local && metaSnap && storeResults.every(r => r[1])) try { localStorage.setItem('khz_meta2', JSON.stringify(metaSnap.val())); } catch (e) { /* مساحة الجهاز ممتلئة */ }

        let stockOut = new Set();   // منتجات أبلغ عنها زوّار كفاية «نفذت الكمية»
        if (!local) try { stockOut = await loadStockOut(); } catch (e) { /* ما نعطّل التحميل */ }

        allDeals = [];   // بعد التحميل مو قبله: المعروض يبقى شغّال أثناء التحديث
        for (const [s, storeData] of storeResults) {

            if (storeData) {
                Object.keys(storeData).forEach(categoryKey => {
                    if (categoryKey === 'last_update' || categoryKey === 'All') return;
                    const subCategories = storeData[categoryKey];
                    if (typeof subCategories === 'object') {
                        Object.keys(subCategories).forEach(subKey => {
                            const products = subCategories[subKey];
                            if (typeof products === 'object') {
                                Object.keys(products).forEach(id => {
                                    let item = products[id];
                                    // أمازون: نعرض فقط ما أُضيف عبر أداة الروابط (source=amazon_links)؛ بيانات البوت القديمة المسحوبة لا تظهر
                                    if (item && s === 'amazon') item = item.source === 'amazon_links' ? stripAmazonCommerce(item) : null;
                                    if (item) expireAffiliatePrice(item);
                                    if (item && item.name && (item.price_now || item.no_price) && !item.isHidden && !stockOut.has(id) && !(Number(item.expires_at) > 0 && Number(item.expires_at) <= Date.now())) {   // العروض المؤقتة المنتهية لا تظهر
                                        item.store = s;
                                        item.id = id;
                                        item.main_category = categoryKey;
                                        item.sub_category = subKey;
                                        allDeals.push(item);
                                    }
                                });
                            }
                        });
                    }
                });
            }
        }

        // إزالة التكرار
        allDeals = Array.from(new Map(allDeals.map(item => [item.id || item.product_url, item])).values());
        gameDeals = allDeals.filter(d => d.main_category === GAMES_MAIN);
        allDeals = allDeals.filter(d => d.main_category !== GAMES_MAIN);
        
    } catch (e) {
        console.error(e);
    }
}

// بلاغات «نفذت الكمية»: stockReports/<منتج>/<جهاز> = وقت البلاغ. المنتج ينخفي لما يبلّغ عنه جهازان مختلفان أو أكثر خلال 72 ساعة
const STOCK_MIN_REPORTS = 2, STOCK_WINDOW_MS = 72 * 3600 * 1000;
async function loadStockOut() {
    const snap = await Promise.race([database.ref('stockReports').once('value'), new Promise((_, rej) => setTimeout(rej, 4000))]);
    const v = snap.val() || {}, now = Date.now(), out = new Set();
    for (const id in v) {
        if (Object.values(v[id]).filter(t => now - Number(t) < STOCK_WINDOW_MS).length >= STOCK_MIN_REPORTS) out.add(id);
    }
    return out;
}

// يجلب أقسام المتجر كل قسم لوحده بالتوازي ويتجاوز "All" (نسخة مكررة تضاعف حجم التحميل)
// مسار بيانات المتجر: نون وأمازون كما هما، والمتاجر الجديدة تحت shops/<id>
const storeRoot = st => (st === 'noon' || st === 'amazon') ? st : 'shops/' + st;

async function loadStoreData(store, local) {
    const key = '/db/' + store;
    const box = window.caches ? await caches.open('khz-data').catch(() => null) : null;
    if (local) { const hit = box && await box.match(key); return hit ? hit.json() : null; }
    const keep = data => { if (box) box.put(key, new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } })).catch(() => {}); return data; };
    try {
        const res = (await staticJson(store)) || await fetch(key);   // ملف الموقع، وإلا worker.js
        if (res.ok && (res.headers.get('content-type') || '').includes('json')) {
            if (box) await box.put(key, res.clone()).catch(() => {});
            return await res.json();
        }
    } catch (e) { /* نكمل بالقراءة المباشرة */ }
    try {
        const url = firebaseConfig.databaseURL + '/' + storeRoot(store).split('/').map(encodeURIComponent).join('/') + '.json?shallow=true';
        const res = await fetch(url);
        if (!res.ok) throw new Error('shallow failed ' + res.status);
        const keys = Object.keys(await res.json() || {}).filter(k => k !== 'All' && k !== 'last_update');
        const parts = await Promise.all(keys.map(k => database.ref(storeRoot(store) + '/' + k).once('value')));
        const out = {};
        keys.forEach((k, i) => { out[k] = parts[i].val(); });
        return keep(out);
    } catch (e) {
        console.warn('fallback to full read for', store, e);
        const snap = await database.ref(storeRoot(store)).once('value');
        return snap.val();
    }
}

// --- 🖼️ بناء الكروت (Cards) ---
function createCardHTML(item) {
    const displayPriceNow = item.price_now ? item.price_now.toString().replace('ر.س', '⃁') : (item.store === 'amazon' ? NO_PRICE_TEXT : '');   // غير أمازون: السعر فاضي = لا يظهر شيء
    const displayPriceBefore = item.price_before ? item.price_before.toString().replace('ر.س', '⃁') : '';
    const isFav = userFavorites.has(item.id);
    const favClass = isFav ? 'active' : '';
    const favIcon = isFav ? '<i class="fa-solid fa-heart"></i>' : '<i class="fa-regular fa-heart"></i>';
    const imgUrl = itemImg(item);

    let storeBadge = '';
    if (((window.appStoresMeta || {})[item.store] || {}).noName) {
        // متجر بدون اسم (metadata/stores/<id>/noName): ما نعرض له أي تسمية
    } else if (window.appStoresMeta && window.appStoresMeta[item.store]) {
        let meta = window.appStoresMeta[item.store];
        const hexOk = v => /^#[0-9a-fA-F]{6}$/.test(v || '');
        const txt = hexOk(meta.textColor) ? `color:${meta.textColor};` : '';      // لون خط اسم المتجر (اختياري من الأدمن)
        storeBadge = hexOk(meta.color)
            ? `<div class="badge-custom" style="background:${meta.color};${txt}">${esc(meta.label || item.store)}</div>`
            : `<div class="${esc(meta.cssClass || 'noon-badge-logo')}"${txt ? ` style="${txt}"` : ''}>${esc(meta.label || item.store)}</div>`;
    } else {
        storeBadge = item.store === 'amazon' 
            ? '<div class="amazon-badge-logo">AMAZON</div>' 
            : item.store === 'noon' ? '<div class="noon-badge-logo">noon</div>' : '';
    }
        
    return `
        <div class="card classic-card" tabindex="0" role="button" onclick="openProductById(${attr(item.id)})" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openProductById(${attr(item.id)})}">
            <button class="fav-btn ${favClass}" onclick="toggleFavorite(event, ${attr(item.id)})" id="fav-btn-${esc(item.id)}">
                ${favIcon}
            </button>
            <div class="store-badge${((window.appStoresMeta?.[item.store] || {}).label || item.store || '').length > 14 ? ' long' : ''}">${storeBadge}</div>
            
            <div class="card-image-container">
                <img src="${esc(cardImg(imgUrl))}" alt="صورة المنتج" loading="lazy" decoding="async">
            </div>
            
            <div class="product-info">
                ${item.brand && item.brand !== 'ماركة عامة' && item.brand !== 'عام' ? `<div class="card-brand">${esc(item.brand)}</div>` : ''}
                <div class="product-title">${esc(item.name)}</div>
                ${Number(item.rating) > 0 ? `<div class="card-rating" aria-label="التقييم ${esc(Number(item.rating).toFixed(1))}"><i class="fa-solid fa-star"></i> ${esc(Number(item.rating).toFixed(1))}${Number(item.reviews_count) > 0 ? ` <span>(${esc(fmtCount(item.reviews_count))})</span>` : ''}</div>` : ''}
                <div class="price-container">
                    ${displayPriceNow ? `<span class="price-now${item.price_now ? '' : ' price-txt'}">${esc(displayPriceNow)}</span>` : ''}
                    ${displayPriceBefore && displayPriceBefore !== "0" && displayPriceBefore !== "0.0" ? `
                        <div style="display:flex; align-items:center; gap:5px;">
                            <span class="price-old">${esc(displayPriceBefore)}</span>
                            <span class="discount-badge" style="margin:0; padding:1px 4px; font-size:9px;">${getDisc(item)}%</span>
                        </div>
                    ` : ''}
                </div>
                ${couponFor(item) ? `<div class="card-code"><i class="fa-solid fa-ticket" aria-hidden="true"></i> كود <b dir="ltr">${esc(couponFor(item).code)}</b></div>` : ''}
            </div>
        </div>
    `;
}

// ===== الرئيسية: شريط المتاجر + شريط التصنيفات + كل المنتجات =====
let homeCategory = null;                 // 'sel' لو فيه تصنيف/فرع مختار (الاختيار نفسه بـ selMains/selSubs)
let selMains = new Set(), selSubs = new Set();   // تصنيفات رئيسية كاملة، وفروع بصيغة «التصنيف|الفرع»
function selActive() { return selMains.size > 0 || selSubs.size > 0; }
function matchSel(d) { return selMains.has(d.main_category) || selSubs.has(d.main_category + '|' + d.sub_category); }
function syncHomeCat() {
    homeCategory = selActive() ? 'sel' : null;
    const c = document.getElementById('catsBtnCount'), n = selMains.size + selSubs.size;
    if (c) { c.textContent = n; c.style.display = n ? 'inline-block' : 'none'; }
}
let storePageId = null, storePageCat = null, storePageSub = null;

// شعار المتجر: صورة من metadata/stores/<id>/logo (أو icon) إن وُجدت، وإلا الشعار الافتراضي
function storeLogoHtml(storeId, label, meta) {
    const url = safeUrl(meta && (meta.logo || meta.icon));
    if (url) return `<img src="${esc(url)}" alt="${esc(label)}" loading="lazy">`;
    if (storeId === 'amazon') return '<i class="fa-brands fa-amazon" style="color:#FF9900;"></i>';
    if (storeId === 'noon') return '<span class="logo-noon">noon</span>';
    return `<span class="logo-letter">${esc(String(label).charAt(0))}</span>`;
}

// سحب بالماوس لليمين/اليسار على الشريط (الجوال يسحب باللمس أصلاً)
function enableDragScroll(el) {
    if (!el || el.dataset.drag) return;
    el.dataset.drag = '1';
    let down = false, moved = false, startX = 0, startLeft = 0;
    el.addEventListener('mousedown', e => { down = true; moved = false; startX = e.pageX; startLeft = el.scrollLeft; });
    window.addEventListener('mousemove', e => {
        if (!down) return;
        const dx = e.pageX - startX;
        if (!moved && Math.abs(dx) > 5) { moved = true; el.classList.add('dragging'); }
        if (moved) el.scrollLeft = startLeft - dx;
    });
    window.addEventListener('mouseup', () => { down = false; el.classList.remove('dragging'); });
    el.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
}

// أسهم تدل على وجود المزيد داخل الشريط (تختفي إذا ما بقي شيء)
function addScrollArrows(el) {
    if (!el) return;
    if (!el._arrows) {
        const wrap = document.createElement('div');
        wrap.className = 'scroll-wrap';
        el.parentNode.insertBefore(wrap, el);
        wrap.appendChild(el);
        const make = (cls, icon, dir, label) => {
            const b = document.createElement('button');
            b.type = 'button'; b.className = 'scroll-arrow ' + cls; b.setAttribute('aria-label', label);
            b.innerHTML = `<i class="fa-solid ${icon}"></i>`;
            b.onclick = () => el.scrollBy({ left: dir * el.clientWidth * 0.7, behavior: 'smooth' });
            wrap.appendChild(b);
            return b;
        };
        const more = make('more', 'fa-chevron-left', -1, 'المزيد');     // الواجهة RTL: المزيد جهة اليسار
        const back = make('back', 'fa-chevron-right', 1, 'السابق');
        el._arrows = () => {
            const max = el.scrollWidth - el.clientWidth, pos = Math.abs(el.scrollLeft);
            more.classList.toggle('show', max > 4 && pos < max - 4);
            back.classList.toggle('show', max > 4 && pos > 4);
        };
        el.addEventListener('scroll', el._arrows, { passive: true });
        window.addEventListener('resize', el._arrows);
    }
    requestAnimationFrame(el._arrows);
}

// أقسام العروض الموسمية: كل عرض ظاهر (من تبويب العروض بالأدمن) وله منتجات يظهر شريطاً بعنوانه بين التصنيفات والمنتجات
function renderHomeDeals() {
    const box = document.getElementById('homeDeals');
    if (!box) return;
    const meta = window.appDealsMeta || {};
    const groups = homeCategory ? [] : Object.keys(meta)
        .filter(id => meta[id] && !meta[id].isHidden)
        .map(id => ({ label: meta[id].label || id, items: allDeals.filter(d => d.dealType === id).slice(0, 20) }))
        .filter(g => g.items.length);
    box.innerHTML = groups.map(g => `<section class="deal-block"><h3 class="deal-title">${esc(g.label)}</h3><div class="chip-strip deal-row">${g.items.map(createCardHTML).join('')}</div></section>`).join('');
    box.querySelectorAll('.deal-row').forEach(el => { enableDragScroll(el); addScrollArrows(el); });
}

function renderHomeStores() {
    const grid = document.getElementById('homeStoresGrid');
    if (!grid) return;
    enableDragScroll(grid);
    const coupons = activeCoupons().length
        ? `<button type="button" class="tile store-tile coupons-tile" onclick="openCouponsPage()" aria-label="كوبونات"><span class="tile-logo"><img src="assets/coupons.webp" alt=""></span><span>كوبونات</span></button><span class="strip-sep" aria-hidden="true"></span>`
        : '';
    grid.innerHTML = coupons + Object.keys(window.appStoresMeta || {})
        
        .filter(id => id !== 'all' && !window.appStoresMeta[id].isHidden && !window.appStoresMeta[id].hideFromStrip && !window.appStoresMeta[id].noName)
        .map(id => {
            const meta = window.appStoresMeta[id];
            const label = meta.label || id;
            return `<button type="button" class="tile store-tile${label.length > 14 ? ' long' : ''}" onclick="openStorePage(${attr(id)})" aria-label="${esc(label)}"><span class="tile-logo">${storeLogoHtml(id, label, meta)}</span><span>${esc(label)}</span></button>`;
        }).join('');
}

function categoriesOf(items) {
    const seen = [];
    items.forEach(d => { if (d.main_category && !seen.includes(d.main_category)) seen.push(d.main_category); });
    return seen;
}
function chipsHtml(cats, active, handler) {
    const on = c => active instanceof Set ? active.has(c) : c === active;
    return cats.map(c => `<button type="button" class="sub-category-chip${on(c) ? ' selected' : ''}" onclick="${handler}(${attr(c)})">${esc(c)}</button>`).join('');
}

function renderHomeCats() {
    const el = document.getElementById('homeCatsStrip');
    if (!el) return;
    const cats = categoriesOf(poolWithGames());
    enableDragScroll(el);
    el.innerHTML = chipsHtml(cats, selMains, 'toggleHomeCategory');
    addScrollArrows(el);
}
// صفحات الأقسام (/perfumes, /clothing): تبويبات تصنيف داخل الصفحة. كل تبويب = تصنيفات رئيسية (m) و/أو فروع «التصنيف|الفرع» (s)
function pageTabSel(t) { return JSON.stringify([[...(t.m || [])].sort(), [...(t.s || [])].sort()]); }
function pageTab(i) {
    const t = (window.PAGE_TABS || [])[i];
    if (!t) return;
    selMains.clear(); selSubs.clear();
    (t.m || []).forEach(m => selMains.add(m));
    (t.s || []).forEach(k => selSubs.add(k));
    refreshCatSelection();
    if (history.replaceState && !/^#info-/.test(location.hash)) history.replaceState(null, '', i ? '?t=' + i : location.pathname);
}
function initialPageTab() { const n = +(location.search.match(/[?&]t=(\d+)/) || [])[1]; return (window.PAGE_TABS || [])[n] ? n : 0; }
function syncPageTabs() {
    const box = document.getElementById('pageTabs');
    if (!box || !window.PAGE_TABS) return;
    const cur = pageTabSel({ m: [...selMains], s: [...selSubs] });
    box.querySelectorAll('button').forEach((b, i) => b.classList.toggle('selected', pageTabSel(PAGE_TABS[i]) === cur));
}
function toggleHomeCategory(c) {
    if (selMains.has(c)) selMains.delete(c); else { selMains.add(c); [...selSubs].forEach(k => { if (k.startsWith(c + '|')) selSubs.delete(k); }); }
    refreshCatSelection();
}
function refreshCatSelection() {
    const head = document.getElementById('pageHead');
    const pc = window.PAGE_CATS || [];
    if (head) head.style.display = ([...selMains].some(m => pc.includes(m)) || [...selSubs].some(k => pc.includes(k.split('|')[0]))) ? '' : 'none';
    syncPageTabs();
    syncHomeCat();
    renderActiveCatsBar();
    renderHomeCats();
    renderHomeBanners();
    renderHomeDeals();
    renderHomeGrid();
}
// الرئيسية بدون تصنيف: نوزّع المنتجات بالتناوب بين المتاجر (منتج من كل متجر بالدور) حتى ما يسيطر متجر، ونطبق سقف homeLimit
// (اختياري لكل متجر من metadata/stores/<id>/homeLimit). صفحة المتجر وفلتر التصنيف يعرضون كل شي.
function fmtCount(n) { n = Number(n) || 0; return n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, '') + 'k' : String(n); }
function mixByStore(items, noCap) {
    const meta = window.appStoresMeta || {}, groups = new Map(), taken = {};
    items.forEach(d => { if (!groups.has(d.store)) groups.set(d.store, []); groups.get(d.store).push(d); });
    const out = [];
    let added = true;
    for (let round = 0; added; round++) {
        added = false;
        for (const [store, list] of groups) {
            const cap = (!noCap && Number((meta[store] || {}).homeLimit)) || Infinity;
            if (round < list.length && (taken[store] || 0) < cap) { out.push(list[round]); taken[store] = (taken[store] || 0) + 1; added = true; }
        }
    }
    return out;
}
// ترتيب الرئيسية: عشوائي بكل فتحة للتطبيق، ويميل لاهتمامات الزائر (الأقسام/الماركات/المتاجر من «لك»)، مع خلط المتاجر.
// الترتيب ثابت طول الجلسة (ما يتقلب وأنت تتصفح)، ويتجدد لو رجعت بعد غياب 10 دقائق أو أكثر.
const homeRank = new Map();
let homeHiddenAt = 0;
function homeOrder(items) {
    const p = (typeof userProfile === 'object' && userProfile) || {};
    const top = {};
    ['cats', 'subs', 'brands', 'stores'].forEach(k => { top[k] = Math.max(1, ...Object.values(p[k] || {}).map(Number)); });
    const like = (bucket, value) => (typeof pKey === 'function' ? Number((p[bucket] || {})[pKey(value)] || 0) : 0) / top[bucket];
    items.forEach(d => {
        if (homeRank.has(d.id)) return;
        const score = like('cats', d.main_category) + like('subs', d.sub_category) + like('brands', d.brand) + like('stores', d.store);
        homeRank.set(d.id, Math.pow(Math.random(), 1 / (1 + 3 * score)));     // الأعلى اهتماماً يطلع أقرب، ويبقى للصدفة نصيب
    });
    return items.slice().sort((a, b) => homeRank.get(b.id) - homeRank.get(a.id));
}
document.addEventListener('visibilitychange', () => {
    if (document.hidden) { homeHiddenAt = Date.now(); return; }
    if (!homeHiddenAt || Date.now() - homeHiddenAt < 600000) return;
    homeRank.clear();
    const home = document.getElementById('homeView');
    if (home && home.style.display !== 'none') renderHomeGrid();
});
// صفحة 50%: ترتيب عشوائي مخلوط بين المتاجر، يتجدد عند فتحها لو مر 10 دقائق على آخر خلط
const deals50Rank = new Map();
let deals50At = 0;
function deals50Order(items) {
    if (Date.now() - deals50At >= 600000) { deals50Rank.clear(); deals50At = Date.now(); }
    items.forEach(d => { if (!deals50Rank.has(d.id)) deals50Rank.set(d.id, Math.random()); });
    return mixByStore(items.slice().sort((a, b) => deals50Rank.get(a.id) - deals50Rank.get(b.id)), true);
}
function renderHomeGrid() {
    const box = document.getElementById('homeCards');
    if (!box) return;
    fillCards(box, selActive() ? homeOrder(poolWithGames().filter(matchSel)) : mixByStore(homeOrder(allDeals)));
}
function renderHome() { renderHomeStores(); renderHomeCats(); renderHomeBanners(); renderHomeDeals(); renderHomeGrid(); }

// صفحة المتجر: صفحة مستقلة بمنتجات المتجر وشريط تصنيفاته (حتى لا تثقل الرئيسية)
function openStorePage(storeId) {
    isShowingFavorites = false;
    currentStore = storeId;
    currentMainCategory = 'all';
    storePageId = storeId; storePageCat = null; storePageSub = null;
    document.getElementById('searchSuggestions').style.display = 'none';
    const label = ((window.appStoresMeta || {})[storeId] || {}).label || storeId;
    showProductsView(label);
    renderInlineSubCategories();   // يخفي فروع التصنيف
    renderStorePage();
    window.scrollTo(0, 0);
}
function renderStorePage() {
    const items = allDeals.filter(d => d.store === storePageId);
    const strip = document.getElementById('storeCatsStrip');
    // متاجر الأواني (قصر الأواني، السيف): المطابخ أول، وفروعها تظهر على طول بدون ما تختار القسم
    const kitchenStore = items.filter(d => d.main_category === 'المطابخ').length > items.length * 0.6;
    const order = kitchenStore ? ['المطابخ'] : ['قسم الرجال', 'قسم النساء', 'قسم الأطفال'];
    const rank = c => { const i = order.indexOf(c); return i < 0 ? order.length : i; };
    const cats = categoriesOf(items).sort((a, b) => rank(a) - rank(b));
    if (storePageCat && !cats.includes(storePageCat)) storePageCat = null;
    if (strip) {
        strip.style.display = cats.length > 1 ? 'flex' : 'none';
        strip.innerHTML = chipsHtml(cats, storePageCat, 'toggleStoreCategory');
        enableDragScroll(strip);
        addScrollArrows(strip);
    }
    // فروع القسم المختار (أو قسم المتجر الوحيد): قبعات، جاكيتات، أحذية رياضية...
    const main = storePageCat || (cats.length === 1 ? cats[0] : kitchenStore ? 'المطابخ' : null);
    const inMain = main ? items.filter(d => d.main_category === main) : [];
    const subOrder = (defaultGlobalCategories.find(c => c.name === main) || {}).subsList || [];
    const subs = [...new Set(inMain.map(d => d.sub_category).filter(Boolean))].sort((a, b) => subOrder.indexOf(a) - subOrder.indexOf(b));
    if (storePageSub && !subs.includes(storePageSub)) storePageSub = null;
    const subStrip = document.getElementById('storeSubsStrip');
    if (subStrip) {
        subStrip.style.display = subs.length > 1 ? 'flex' : 'none';
        subStrip.innerHTML = chipsHtml(subs, storePageSub, 'toggleStoreSub');
        enableDragScroll(subStrip);
        addScrollArrows(subStrip);
    }
    renderGrid(storePageSub ? inMain.filter(d => d.sub_category === storePageSub) : storePageCat ? inMain : kitchenStore ? [...items].sort((a, b) => rank(a.main_category) - rank(b.main_category)) : items);
}
function toggleStoreSub(s) {
    storePageSub = storePageSub === s ? null : s;
    renderStorePage();
}
function toggleStoreCategory(c) {
    storePageCat = storePageCat === c ? null : c;
    storePageSub = null;
    renderStorePage();
}

function showDiscount50() {
    setActiveNav('navDeals50');
    filterByDealType('50plus');
}

// عرض المنتجات على دفعات (20 كل مرة) مع زر «عرض المزيد»، حتى يوصل الزائر لأسفل الصفحة (الخصوصية والإيميل)
function fillCards(container, items) {
    container._fill = (container._fill || 0) + 1;
    const token = container._fill;
    container._src = items;     // الأصل قبل الفلتر: نعيد العرض منه لما يتغير الفلتر
    items = applyFlt(items);
    if (items.length === 0) {
        container.innerHTML = `<div style="grid-column: 1/-1; text-align: center; padding: 50px;">${fltActive() ? 'ما فيه عروض بهذا الفلتر، جرّب خصم أقل أو امسح الفلتر.' : 'لا يوجد نتائج لعرضها حالياً.'}</div>`;
        return;
    }
    container.innerHTML = '';
    const PAGE = 20;
    let shown = 0;
    const step = () => {
        if (container._fill !== token) return;
        const next = items.slice(shown, shown + PAGE);
        container.insertAdjacentHTML('beforeend', next.map(item => createCardHTML(item)).join(''));
        shown += next.length;
        if (shown >= items.length) return;
        const more = document.createElement('button');
        more.type = 'button';
        more.className = 'cards-more';
        more.textContent = 'عرض المزيد';
        more.onclick = () => { more.remove(); step(); };
        container.appendChild(more);
    };
    step();
}

function renderGrid(items) {
    fillCards(document.getElementById('cardsContainer'), items);
}

// ===== فلتر الخصم والسعر (زر «فلتر» تحت المتاجر) =====
// disc: أقل نسبة خصم، sort: '' | 'asc' (الأقل للأعلى) | 'desc'. يمر عليه كل عرض منتجات من fillCards.
const FLT = { disc: 0, sort: '' };
const FLT_DISCS = [20, 30, 40, 50, 60, 70, 80, 90];
let fltDraft = { disc: 0, sort: '' };
function priceNum(d) { const n = parseFloat(String(d.price_now || '').replace(/[^0-9.]/g, '')); return n > 0 ? n : 0; }
function fltActive() { return FLT.disc > 0 || !!FLT.sort; }
function applyFlt(items) {
    if (!fltActive()) return items;
    let r = FLT.disc ? items.filter(d => getDisc(d) >= FLT.disc) : items.slice();
    if (FLT.sort) {
        const dir = FLT.sort === 'asc' ? 1 : -1;
        r = r.map(d => [d, priceNum(d)]).sort((a, b) => (a[1] ? 0 : 1) - (b[1] ? 0 : 1) || (a[1] - b[1]) * dir).map(x => x[0]);   // بدون سعر (أمازون) يروح آخر القائمة
    }
    return r;
}
function renderFltRows() {
    const chips = [];
    if (FLT.disc) chips.push(`<button type="button" class="flt-chip" onclick="setFlt('disc',0)">خصم ${FLT.disc}% وفوق <i class="fa-solid fa-xmark"></i></button>`);
    if (FLT.sort) chips.push(`<button type="button" class="flt-chip" onclick="setFlt('sort','')">${FLT.sort === 'asc' ? 'الأرخص أول' : 'الأغلى أول'} <i class="fa-solid fa-xmark"></i></button>`);
    document.querySelectorAll('.flt-chips').forEach(el => { el.innerHTML = chips.join(''); });
    document.querySelectorAll('.flt-btn').forEach(b => b.classList.toggle('on', fltActive()));
}
function rerenderFiltered() {
    renderFltRows();
    ['homeCards', 'cardsContainer'].forEach(id => {
        const box = document.getElementById(id);
        if (box && box._src) fillCards(box, box._src);
    });
}
function setFlt(key, val) { FLT[key] = val; rerenderFiltered(); }
function renderFltSheet() {
    const opt = (on, click, label) => `<button type="button" class="flt-opt${on ? ' on' : ''}" onclick="${click}">${label}</button>`;
    document.getElementById('fltSheet').innerHTML = `
        <div class="flt-head"><h3>الفلتر</h3><button type="button" class="icon-btn" onclick="closeFilter()" aria-label="إغلاق"><i class="fa-solid fa-xmark"></i></button></div>
        <div class="flt-body">
            <h4>نسبة الخصم</h4>
            <div class="flt-opts">${opt(!fltDraft.disc, 'fltPick(\'disc\',0)', 'الكل')}${FLT_DISCS.map(p => opt(fltDraft.disc === p, `fltPick('disc',${p})`, p + '% وفوق')).join('')}</div>
            <h4>السعر</h4>
            <div class="flt-opts">${opt(!fltDraft.sort, 'fltPick(\'sort\',\'\')', 'بدون ترتيب')}${opt(fltDraft.sort === 'asc', 'fltPick(\'sort\',\'asc\')', 'من الأقل للأعلى')}${opt(fltDraft.sort === 'desc', 'fltPick(\'sort\',\'desc\')', 'من الأعلى للأقل')}</div>
        </div>
        <div class="flt-foot"><button type="button" class="cat-apply" onclick="applyFilterSheet()">عرض النتائج</button><button type="button" class="cat-clear" onclick="clearFilterSheet()">مسح</button></div>`;
}
function fltPick(key, val) { fltDraft[key] = val; renderFltSheet(); }
function openFilter() {
    fltDraft = { disc: FLT.disc, sort: FLT.sort };
    renderFltSheet();
    document.getElementById('fltSheet').classList.add('open');
    document.getElementById('fltOverlay').classList.add('open');
}
function closeFilter() {
    document.getElementById('fltSheet').classList.remove('open');
    document.getElementById('fltOverlay').classList.remove('open');
}
function applyFilterSheet() { FLT.disc = fltDraft.disc; FLT.sort = fltDraft.sort; closeFilter(); rerenderFiltered(); }
function clearFilterSheet() { FLT.disc = 0; FLT.sort = ''; closeFilter(); rerenderFiltered(); }

// --- الفلترة حسب المتاجر وأنواع العروض (Stores & Deal Types) ---

function snapMergeUnique(arr1, arr2) {
    let result = [...arr1];
    arr2.forEach(cat2 => {
        if (!result.find(cat1 => cat1.name === cat2.name)) {
            result.push(cat2);
        }
    });
    return result;
}

async function filterByStore(storeId) {
    isShowingFavorites = false;
    currentStore = storeId;
    document.getElementById('searchSuggestions').style.display = 'none';
    
    let storeName = "جميع المتاجر";
    if (storeId === 'amazon') storeName = "أمازون";
    else if (storeId === 'noon') storeName = "نون";
    else storeName = storeId; // Fallback
    
    let globalCats = [...defaultGlobalCategories];
    const catsOf = id => Object.values(((window.appStoresMeta || {})[id] || {}).categories || {});   // محمّلة مع المتاجر
    if (catsOf('all').length > 0) {
        globalCats = snapMergeUnique(globalCats, catsOf('all'));
    }

    if (storeId === 'all') {
        appCategories = globalCats;
    } else {
        if (catsOf(storeId).length > 0) {
            appCategories = snapMergeUnique(globalCats, catsOf(storeId));
        } else {
            appCategories = globalCats;
        }
    }
    
    renderStoreCategories(appCategories);
    showStoreCategoriesView(storeName);
}

function filterByCategory(category) {
    isShowingFavorites = false;
    currentMainCategory = category;
    activeSubCategories.clear();
    document.getElementById('searchSuggestions').style.display = 'none';
    
    let filtered = dealsOfCat(category).filter(d => d.main_category === category || (d.name && d.name.includes(category)));
    if (currentStore !== 'all') {
        filtered = filtered.filter(d => d.store === currentStore);
    }
    
    if(filtered.length === 0) {
        filtered = allDeals.filter(d => d.main_category && d.main_category.includes(category.split(' ')[0]));
        if (currentStore !== 'all') {
            filtered = filtered.filter(d => d.store === currentStore);
        }
    }
    
    let storeName = currentStore === 'amazon' ? 'أمازون' : (currentStore === 'noon' ? 'نون' : '');
    showProductsView(category);
    renderInlineSubCategories();
    renderGrid(filtered);
    fyEnterBrowse(category);
}

function toggleSubCategory(subCategory) {
    if (subCategory === 'الكل') {
        activeSubCategories.clear();
    } else {
        if (activeSubCategories.has(subCategory)) {
            activeSubCategories.delete(subCategory);
        } else {
            activeSubCategories.add(subCategory);
        }
    }
    
    // Re-render the inline chips to update selection classes
    renderInlineSubCategories();
    
    // Filter deals
    let filtered = dealsOfCat(currentMainCategory).filter(d => d.main_category === currentMainCategory || (d.name && d.name.includes(currentMainCategory)));
    if (currentStore !== 'all') {
        filtered = filtered.filter(d => d.store === currentStore);
    }
    
    if (activeSubCategories.size > 0) {
        filtered = filtered.filter(d => {
            for (let sub of activeSubCategories) {
                if ((d.sub_category && d.sub_category === sub) || (d.name && d.name.includes(sub))) {
                    return true;
                }
            }
            return false;
        });
    }
    
    renderGrid(filtered);
}

function renderInlineSubCategories() {
    const container = document.getElementById('inlineSubCategories');
    const catData = appCategories.find(c => c.name === currentMainCategory);
    
    if (catData && catData.subsList && catData.subsList.length > 0) {
        container.style.display = 'flex';
        container.innerHTML = '';
        
        catData.subsList.forEach(sub => {
            const chip = document.createElement('div');
            
            // Check active state
            if (sub === 'الكل' && activeSubCategories.size === 0) {
                chip.className = 'sub-category-chip selected';
            } else if (activeSubCategories.has(sub)) {
                chip.className = 'sub-category-chip selected';
            } else {
                chip.className = 'sub-category-chip';
            }
            
            chip.innerText = sub;
            chip.onclick = () => toggleSubCategory(sub);
            container.appendChild(chip);
        });
    } else {
        container.style.display = 'none';
        container.innerHTML = '';
    }
}

function filterByBrand(brand) {
    isShowingFavorites = false;
    currentStore = 'all';
    currentMainCategory = 'all';
    document.getElementById('searchSuggestions').style.display = 'none';
    
    // Some basic mapping since brand strings might differ slightly
    const brandMap = {
        'ابل': 'apple',
        'سامسونج': 'samsung',
        'سوني': 'sony',
        'نايك': 'nike',
        'اديداس': 'adidas'
    };
    
    let enBrand = brandMap[brand] || brand;
    let filtered = allDeals.filter(d => (d.name && d.name.toLowerCase().includes(enBrand.toLowerCase())) || (d.name && d.name.includes(brand)));
    
    showProductsView('ماركة ' + brand);
    renderInlineSubCategories();
    renderStoreCategories(categories);
}

// Global default categories backup
let defaultGlobalCategories = [
    { name: 'الألعاب الإلكترونية', subsList: ['الكل', 'ألعاب PC', 'ألعاب بلايستيشن', 'ألعاب إكسبوكس'] },
    { name: 'الإلكترونيات', subsList: ['الكل', 'جوالات وملحقاته', 'سماعات أذن', 'سماعات رأس', 'مكبرات صوت', 'باور بانك', 'راوترات ومقويات شبكة', 'كاميرات وعدسات', 'تلفزيونات', 'ملحقات إلكترونية', 'لابتوبات', 'لابتوبات قيمنق'] },
    { name: 'قيمنق', subsList: ['الكل', 'أجهزة الكونسول', 'سماعات قيمنق', 'ملحقات قيمنق', 'شاشات قيمنق', 'ألعاب فيديو', 'لابتوبات قيمنق'] },
    { name: 'البي سي', subsList: ['الكل', 'معالجات', 'كروت شاشة', 'لوحات أم', 'ذاكرة RAM', 'تخزين داخلي', 'تخزين خارجي وفلاشات', 'مزودات طاقة', 'كيسات', 'تبريد ومعجون حراري', 'كيبورد وماوس', 'شاشات كمبيوتر', 'كاميرات ويب ومايكات', 'محولات وكابلات', 'حقائب وحوامل لابتوب', 'أجهزة كمبيوتر مكتبية', 'قطع الكمبيوتر', 'ملحقات الكمبيوتر'] },
    { name: 'كراسي ومكاتب', subsList: ['الكل', 'كراسي مكتب', 'كراسي قيمنق', 'مكاتب وطاولات'] },
    { name: 'كاميرات مراقبة', subsList: ['الكل', 'كاميرات منزلية', 'كاميرات خارجية', 'ملحقات المراقبة'] },
    { name: 'طابعات ثلاثية الأبعاد', subsList: ['الكل', 'طابعات', 'خيوط وراتنج', 'أدوات وملحقات'] },
    { name: 'القهوة', subsList: ['الكل', 'مكائن القهوة', 'مطاحن القهوة', 'عدة وإكسسوارات القهوة'] },
    { name: 'الساعات واللياقة', subsList: ['الكل', 'ساعات ذكية', 'أجهزة لياقة'] },
    { name: 'التخييم والرحلات', subsList: ['الكل', 'معدات تخييم', 'إضاءة وطاقة'] },
    { name: 'السيارات وملحقاتها', subsList: ['الكل', 'إكسسوارات داخلية', 'ديكور سيارة', 'مراتب ومقاعد وأغطية', 'معطرات سيارة', 'إضاءة وليدات سيارة', 'كاميرات وأجهزة تتبع', 'شواحن وملحقات', 'عناية وتنظيف السيارة', 'قطع غيار وأدوات', 'صوتيات وشاشات', 'إطارات وملحقاتها', 'زيوت وسوائل', 'رحلات وسحب'] },
    { name: 'النظارات', subsList: ['الكل', 'نظارات شمسية', 'نظارات طبية', 'عدسات لاصقة', 'إكسسوارات النظارات'] },
    { name: 'العطور', subsList: ['الكل', 'عطور نسائية', 'عطور رجالية', 'عطور للجنسين', 'بخور وعود'] },
    { name: 'الأجهزة المنزلية', subsList: ['الكل', 'ثلاجات وغسالات', 'مكيفات ومراوح', 'سخانات ودفايات', 'أجهزة منزلية أخرى'] },
    { name: 'الألعاب', subsList: ['الكل', 'ألعاب جماعية', 'ألعاب ورقية وألغاز', 'ألعاب تعليمية وإبداعية', 'ألعاب تسلية'] },
    { name: 'الصحة والتغذية', subsList: ['الكل', 'فيتامينات ومكملات', 'عناية صحية', 'أجهزة صحية'] },
    { name: 'الحيوانات الأليفة', subsList: ['الكل', 'مستلزمات القطط', 'مستلزمات الكلاب', 'طيور وأسماك'] },
    { name: 'الرياضة', subsList: ['الكل', 'أدوات رياضية', 'تيشيرتات وقمصان', 'جاكيتات وهوديز', 'بناطيل وشورتات', 'قبعات', 'أطقم وبدلات', 'ملابس داخلية', 'جوارب', 'شنط ومحافظ', 'ملابس سباحة', 'ملابس وأحذية رياضية', 'كرات وألعاب ملاعب', 'دراجات وسكوترات'] },
    { name: 'قسم الرجال', subsList: ['الكل', 'تيشيرتات وقمصان', 'جاكيتات وهوديز', 'بناطيل وشورتات', 'قبعات', 'ملابس سباحة', 'أطقم وبدلات', 'ملابس داخلية', 'جوارب', 'شنط ومحافظ', 'مستلزمات رجالية', 'ملابس وإكسسوارات'] },
    { name: 'قسم النساء', subsList: ['الكل', 'تيشيرتات وقمصان', 'جاكيتات وهوديز', 'بناطيل وشورتات', 'فساتين وتنانير', 'قبعات', 'ملابس سباحة', 'أطقم وبدلات', 'ملابس داخلية', 'جوارب', 'شنط ومحافظ', 'مجوهرات وساعات', 'ملابس وحقائب'] },
    { name: 'العناية والجمال', subsList: ['الكل', 'أجهزة تجميل وشعر', 'مكياج وعناية', 'العناية بالفم والأسنان'] },
    { name: 'المطابخ', subsList: ['الكل', 'أجهزة تحضير الطعام', 'قدور ومقالي', 'صحون وأطباق', 'فناجيل وبيالات', 'كاسات وأكواب', 'ترامس ودلال', 'صواني وتقديم', 'أدوات ومستلزمات'] },
    { name: 'أدوات المنزل', subsList: ['الكل', 'منظفات', 'أدوات تنظيف وترتيب', 'أدوات منزلية', 'أثاث وتنظيم'] },
    { name: 'قسم المكاتب', subsList: ['الكل', 'أجهزة مكتبية', 'قرطاسية وأدوات'] },
    { name: 'قسم الديكورات', subsList: ['الكل', 'إضاءة ذكية وليدات', 'تحف ولوحات', 'مفروشات ومعطرات'] },
    { name: 'الأحذية', subsList: ['الكل', 'أحذية رجالية', 'أحذية نسائية', 'أحذية رياضية رجالية', 'أحذية رياضية نسائية', 'أحذية رياضية للجنسين', 'أحذية أطفال'] },
    { name: 'قسم الأطفال', subsList: ['الكل', 'تيشيرتات وقمصان', 'جاكيتات وهوديز', 'بناطيل وشورتات', 'فساتين وتنانير', 'قبعات', 'ملابس سباحة', 'أطقم وبدلات', 'ملابس داخلية', 'جوارب', 'شنط ومحافظ', 'ملابس ومواليد', 'شنط وإكسسوارات', 'ألعاب أطفال', 'مستلزمات العناية', 'عربات وكراسي'] }
];


function renderStoreCategories(categories, gridId = 'storeCategoriesGrid') {
    const grid = document.getElementById(gridId);
    if (!grid) return;
    
    grid.innerHTML = '';
    
    // Some basic colors/icons mapping for default categories to look pretty
    const catStyles = {
        'الإلكترونيات': { color: '#2196F3', icon: 'fa-mobile-screen' },
        'قيمنق': { color: '#9C27B0', icon: 'fa-gamepad' },
        'قسم الرجال': { color: '#795548', icon: 'fa-shirt' },
        'قسم النساء': { color: '#E91E63', icon: 'fa-person-dress' },
        'العناية والجمال': { color: '#FF5252', icon: 'fa-wand-magic-sparkles' },
        'قسم المكاتب': { color: '#009688', icon: 'fa-book' },
        'قسم الأطفال': { color: '#03A9F4', icon: 'fa-child-reaching' },
        'البي سي': { color: '#3F51B5', icon: 'fa-microchip' },
        'كراسي ومكاتب': { color: '#8D6E63', icon: 'fa-chair' },
        'كاميرات مراقبة': { color: '#607D8B', icon: 'fa-video' },
        'طابعات ثلاثية الأبعاد': { color: '#FF9800', icon: 'fa-cube' },
        'القهوة': { color: '#6D4C41', icon: 'fa-mug-hot' },
        'المطابخ': { color: '#FF7043', icon: 'fa-kitchen-set' },
        'أدوات المنزل': { color: '#26A69A', icon: 'fa-broom' },
        'الساعات واللياقة': { color: '#E53935', icon: 'fa-heart-pulse' },
        'التخييم والرحلات': { color: '#43A047', icon: 'fa-campground' },
        'السيارات وملحقاتها': { color: '#455A64', icon: 'fa-car' },
        'النظارات': { color: '#00ACC1', icon: 'fa-glasses' },
        'العطور': { color: '#8E24AA', icon: 'fa-spray-can-sparkles' },
        'الأجهزة المنزلية': { color: '#546E7A', icon: 'fa-plug' },
        'الألعاب': { color: '#F4511E', icon: 'fa-dice' },
        'الصحة والتغذية': { color: '#2E7D32', icon: 'fa-capsules' },
        'الحيوانات الأليفة': { color: '#A1887F', icon: 'fa-paw' },
        'الرياضة': { color: '#1E88E5', icon: 'fa-futbol' }
    };
    
    const fallbackColors = ['#ff9f43', '#00d2d3', '#5f27cd', '#ff6b6b', '#10ac84'];
    
    categories.forEach((cat, index) => {
        let style = catStyles[cat.name];
        if (!style) {
            style = { color: fallbackColors[index % fallbackColors.length], icon: 'fa-tags' };
        }
        
        let iconHtml = `<div class="box-icon" style="color: ${style.color};"><i class="fa-solid ${style.icon}"></i></div>`;
        
        grid.innerHTML += `
            <div class="box-card-small classic-card"  onclick="filterByCategory(${attr(cat.name)})" style="--cat-color: ${style.color};">
                ${iconHtml}
                <h3 class="box-name" style="margin-top:10px;">${esc(cat.name)}</h3>
            </div>
        `;
    });
}

function filterByDealType(type) {
    isShowingFavorites = false;
    currentStore = 'all';
    currentMainCategory = 'all';
    let filtered = [];
    let title = "";
    document.getElementById('searchSuggestions').style.display = 'none'; // إخفاء الاقتراحات
    
    if (type === '50plus') {
        filtered = deals50Order(allDeals.filter(d => getDisc(d) >= 50));
        title = "خصم 50% فأكثر";
    } 
    else if (type === 'best') {
        const topInterest = Object.keys(userInterests).sort((a, b) => userInterests[b] - userInterests[a])[0];
        if (topInterest) {
            let userFavDeals = allDeals.filter(d => d.main_category === topInterest).sort(() => 0.5 - Math.random()).slice(0, 10);
            let otherDeals = allDeals.sort(() => 0.5 - Math.random()).slice(0, 10);
            filtered = [...userFavDeals, ...otherDeals];
        } else {
            filtered = allDeals.sort(() => 0.5 - Math.random()).slice(0, 20);
        }
        title = "أفضل العروض لك";
    } 
    else if (type === 'seasonal') {
        const seasonalKeywords = ['صيف', 'شتاء', 'جمعة', 'أصفر', 'أسود', 'عيد', 'رمضان'];
        filtered = allDeals.filter(d => seasonalKeywords.some(kw => (d.name || '').includes(kw)));
        if(filtered.length === 0) filtered = allDeals.slice(0, 10); // Fallback
        title = "العروض الموسمية";
    }
    
    showProductsView(title);
    renderInlineSubCategories();
    renderGrid(filtered);
}

function filterByBrand(brandId) {
    isShowingFavorites = false;
    currentStore = 'all';
    currentMainCategory = 'all';
    document.getElementById('searchSuggestions').style.display = 'none';
    
    const brandMeta = window.appBrandsMeta[brandId];
    if(!brandMeta) return;
    
    let filtered = allDeals.filter(d => {
        const b = String(d.brand || '').toLowerCase();
        if (b === String(brandId).toLowerCase() || b === String(brandMeta.label).toLowerCase()) return true;
        if (d.name && d.name.toLowerCase().includes(brandMeta.label.toLowerCase())) return true;
        if (d.title && d.title.toLowerCase().includes(brandMeta.label.toLowerCase())) return true;
        return false;
    });
    let title = "منتجات ماركة: " + brandMeta.label;
    
    showProductsView(title);
    renderInlineSubCategories();
    renderGrid(filtered);
}

// --- ❤️ نظام المفضلة ---
function toggleFavorite(event, productId) {
    event.stopPropagation();
    const btn = event.currentTarget;
    
    if (userFavorites.has(productId)) {
        userFavorites.delete(productId);
        btn.classList.remove('active');
        btn.innerHTML = '<i class="fa-regular fa-heart"></i>';
        database.ref('users/' + userHash + '/favorites/' + productId).remove();
        trackInteraction(allDeals.find(d => d.id === productId), -1.5);
        database.ref('favIndex/' + productId + '/' + userHash).remove();
    } else {
        userFavorites.add(productId);
        btn.classList.add('active');
        btn.innerHTML = '<i class="fa-solid fa-heart"></i>';
        database.ref('users/' + userHash + '/favorites/' + productId).set(Date.now());
        userFavTs[productId] = Date.now();
        database.ref('favIndex/' + productId + '/' + userHash).set(true);
        trackInteraction(allDeals.find(d => d.id === productId), 3);
    }
    noteFav(productId);
}



// --- 🧠 تتبع الاهتمامات والإشعارات الذكية ---
function trackInterest(category) {
    if(!category) return;
    userInterests[category] = (userInterests[category] || 0) + 1;
    if (!dbDown) database.ref('users/' + userHash + '/interests').set(userInterests);
}

function startSmartNotifications() {
    if (!("Notification" in window)) return;
    
    if (Notification.permission === "default") {
        Notification.requestPermission();
    }

    // تشغيل كل ساعتين
    setInterval(() => {
        if (Notification.permission !== "granted") return;
        
        const topInterest = Object.keys(userInterests).sort((a, b) => userInterests[b] - userInterests[a])[0];
        if (!topInterest) return;

        const deals = allDeals.filter(d => d.main_category === topInterest && getDisc(d) >= 30);
        if (deals.length > 0) {
            const bestDeal = deals[Math.floor(Math.random() * deals.length)];
            new Notification("عرض جديد يهمك", {
                body: `خصم ${getDisc(bestDeal)}% على ${bestDeal.name}`,
                icon: 'favicon.ico'
            });
        }
    }, 2 * 60 * 60 * 1000); 
}

// --- 🔍 البحث الذكي (Autocomplete) ---
function handleSmartSearch() {
    const input = document.getElementById('searchInput').value.trim().toLowerCase();
    const suggestionsBox = document.getElementById('searchSuggestions');
    
    if (input.length < 2) {
        suggestionsBox.style.display = 'none';
        return;
    }

    const matches = searchDeals(input);
    
    if (matches.length > 0) {
        suggestionsBox.innerHTML = matches.slice(0, 5).map(m => {
            let imgUrl = itemImg(m);
            
            return `
                <div class="suggestion-box" onclick="executeSearch(${attr(m.id)})">
                    <img src="${esc(imgUrl)}" alt="صورة المنتج" class="sug-img">
                    <div class="sug-info">
                        <div class="sug-title">${esc(m.name)}</div>
                        <div class="sug-price">${m.price_now ? esc(m.price_now) + ' ريال' : (m.store === 'amazon' ? esc(NO_PRICE_TEXT) : '')}</div>
                    </div>
                    <i class="fa-solid fa-arrow-left" style="color:var(--text-gray); font-size:14px; margin-right:10px;"></i>
                </div>
            `;
        }).join('');
        suggestionsBox.style.display = 'flex'; // vertical list dropdown
    } else {
        suggestionsBox.style.display = 'none';
    }
}

function submitSearch(event) {
    event.preventDefault();
    const input = document.getElementById('searchInput').value.trim().toLowerCase();
    const suggestionsBox = document.getElementById('searchSuggestions');
    
    suggestionsBox.style.display = 'none';
    if (input.length < 2) return;
    
    const matches = searchDeals(input);
    fyOnSearch(input);
    
    isShowingFavorites = false;
    currentMainCategory = 'search';
    currentStore = 'all';
    showProductsView('نتائج البحث عن: ' + input);
    renderInlineSubCategories(); // يمسح فلاتر الفروع
    renderGrid(matches);
    
    // إخفاء الكيبورد في الجوال بعد البحث
    document.getElementById('searchInput').blur();
}

function openProductById(id) {
    const item = poolWithGames().find(d => d.id === id);
    if (item) openProductModal(item);
}

function executeSearch(productId) {
    document.getElementById('searchInput').value = '';
    document.getElementById('searchSuggestions').style.display = 'none';
    
    const item = poolWithGames().find(d => d.id === productId);
    if(item) {
        openProductModal(item);
    }
}

// --- ⏲️ Timer Logic ---
function startTimer() {
    let timerElement = document.getElementById('timerValue');
    if (!timerElement) return;
    
    // Set for 5 hours, 20 mins, 0 secs
    let timeInSecs = 5 * 3600 + 20 * 60; 
    
    setInterval(() => {
        if (timeInSecs <= 0) timeInSecs = 5 * 3600; 
        let h = Math.floor(timeInSecs / 3600);
        let m = Math.floor((timeInSecs % 3600) / 60);
        let s = timeInSecs % 60;
        
        timerElement.innerText = 
            (h < 10 ? "0"+h : h) + ":" + 
            (m < 10 ? "0"+m : m) + ":" + 
            (s < 10 ? "0"+s : s);
            
        timeInSecs--;
    }, 1000);
}

document.addEventListener("DOMContentLoaded", () => {
    startTimer();
    
    // Close modal if clicked outside
    document.getElementById('productModal').addEventListener('click', function(e) {
        if (e.target === this) {
            closeProductModal();
        }
    });
});

// --- 📦 Product Details Modal ---
let currentModalProduct = null;
let modalOpenedAt = 0;

window.openProductModal = function(item) {
    trackInterest(item.main_category);
    trackInteraction(item, 1);
    fyMarkViewed(item.id);
    modalOpenedAt = Date.now();
    currentModalProduct = item;
    
    const modal = document.getElementById('productModal');
    let img = item.image_url || item.image || '';
    let name = item.name || item.title || 'منتج';
    let brand = item.brand || 'ماركة عامة';
    let priceStr = (item.price_now || item.price || (item.no_price ? (item.store === 'amazon' ? NO_PRICE_TEXT : '') : "0")).toString();
    let oldPriceStr = (item.price_before || item.old_price || "0").toString();
    
    let displayPriceNow = priceStr.replace('ر.س', '⃁');
    let displayPriceBefore = oldPriceStr.replace('ر.س', '⃁');
    
    let descRaw = item.description || item.desc || 'لا يوجد وصف متاح لهذا المنتج حالياً.';
    if (item.affiliate && item.price_now) descRaw += ' (السعر كما في أمازون وقت الإضافة وقد يتغير، والمعتمد السعر في صفحة أمازون عند الشراء.)';
    
    document.getElementById('modalImg').src = itemImg(item);
    document.getElementById('modalName').innerText = name;
    document.getElementById('modalBrand').innerText = brand;
    document.getElementById('modalDesc').innerText = descRaw;
    document.getElementById('modalPrice').innerText = displayPriceNow;
    
    if (displayPriceBefore && displayPriceBefore !== "0" && displayPriceBefore !== "0.0" && displayPriceBefore !== "⃁0") {
        document.getElementById('modalOldPrice').innerText = displayPriceBefore;
    } else {
        document.getElementById('modalOldPrice').innerText = '';
    }
    
    // تقييم المنتج الحقيقي من المتجر (كان رقم ثابت 4.5 لكل المنتجات!)
    const ratingBox = document.querySelector('.modal-rating');
    const rv = Number(item.rating);
    if (ratingBox) {
        if (rv > 0) {
            document.getElementById('modalRating').textContent = rv.toFixed(1);
            const cnt = Number(item.reviews_count);
            ratingBox.lastElementChild.textContent = cnt > 0 ? '(' + cnt + ' تقييم)' : '';
            ratingBox.style.display = '';
        } else { ratingBox.style.display = 'none'; }
    }

    document.getElementById('modalCoupon').innerHTML = couponStripHtml(item);   // كوبون المتجر داخل صفحة المنتج فوق البلاغ
    updateModalFavBtn();
    modal.classList.add('active');
};

window.closeProductModal = function() {
    document.getElementById('productModal').classList.remove('active');
    if (currentModalProduct && modalOpenedAt) fyDwellProduct(currentModalProduct, (Date.now() - modalOpenedAt) / 1000);
    modalOpenedAt = 0;
    currentModalProduct = null;
};

// عدّاد نقرات «اذهب للعرض» لكل متجر (يوم بيوم) في analytics/clicks/<متجر>/<يوم>؛ يُقرأ من لوحة الأدمن
function trackClick(store) {
    try {
        if (OWNER || !/^[a-z0-9_]{2,40}$/.test(store || '')) return;
        const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        // increment وليس transaction: الزائر له صلاحية كتابة بس، والـ transaction تحتاج قراءة
        database.ref('analytics/clicks/' + store + '/' + day).set(firebase.database.ServerValue.increment(1)).catch(() => {});
    } catch (e) { /* العدّاد ما يعطّل الشراء */ }
}
document.addEventListener('click', e => {      // كروت صفحات الأقسام الثابتة (/perfumes, /clothing) روابط مباشرة للمتجر
    const a = e.target.closest && e.target.closest('a.card[data-s]');
    if (a) trackClick(a.dataset.s);
});

window.openModalUrl = function() {
    if (currentModalProduct) {
        trackClick(currentModalProduct.store);
        let url = currentModalProduct.link || currentModalProduct.url || currentModalProduct.product_url;
        url = safeUrl(url);
        trackInteraction(currentModalProduct, 5);
        if (url && OWNER) openAsOwner(url, currentModalProduct);
        else if (url) window.open(url, '_blank', 'noopener,noreferrer');
    }
};

window.toggleModalFavorite = function() {
    if (!currentModalProduct) return;
    const id = currentModalProduct.id;
    if (userFavorites.has(id)) {
        userFavorites.delete(id);
        database.ref('users/' + userHash + '/favorites/' + id).remove();
        trackInteraction(currentModalProduct, -1.5);
        database.ref('favIndex/' + id + '/' + userHash).remove();
    } else {
        userFavorites.add(id);
        database.ref('users/' + userHash + '/favorites/' + id).set(Date.now());
        userFavTs[id] = Date.now();
        database.ref('favIndex/' + id + '/' + userHash).set(true);
        trackInteraction(currentModalProduct, 3);
    }
    noteFav(id);
    updateModalFavBtn();
    
    let gridBtn = document.getElementById('fav-btn-' + id);
    if (gridBtn) {
        if (userFavorites.has(id)) {
            gridBtn.innerHTML = '<i class="fa-solid fa-heart"></i>';
            gridBtn.classList.add('active');
        } else {
            gridBtn.innerHTML = '<i class="fa-regular fa-heart"></i>';
            gridBtn.classList.remove('active');
        }
    }
};

function updateModalFavBtn() {
    const btn = document.getElementById('modalFavBtn');
    if (currentModalProduct && userFavorites.has(currentModalProduct.id)) {
        btn.innerHTML = '<i class="fa-solid fa-heart" style="color:#e74c3c;"></i>';
    } else {
        btn.innerHTML = '<i class="fa-regular fa-heart"></i>';
    }
}

// --- 🚪 Secret Admin Door ---
let adminClickCount = 0;
let adminClickTimer = null;
window.secretAdminDoor = function() {
    adminClickCount++;
    if (adminClickTimer) clearTimeout(adminClickTimer);
    
    // Reset click count after 2 seconds
    adminClickTimer = setTimeout(() => { adminClickCount = 0; }, 2000);
    
    if (adminClickCount >= 5) {
        adminClickCount = 0;
        window.location.href = 'admin.html';
    }
};

// الضغط على الشعار: يرجّعك للرئيسية ويحدّث التطبيق لآخر نسخة (بدون ما تقفله وتفتحه). التأخير القصير يخلي ضغطات الباب السري (5 ضغطات) تشتغل
let brandRefreshTimer = null;
window.brandTap = function() {
    if (window.PAGE_CATS) { location.href = '/'; return; }   // من صفحة قسم (مثل /perfumes) للرئيسية
    secretAdminDoor();
    backToHome();
    clearTimeout(brandRefreshTimer);
    brandRefreshTimer = setTimeout(hardRefresh, 700);
};
async function hardRefresh() {
    document.body.style.transition = 'opacity .2s'; document.body.style.opacity = '.45';
    try {
        if ('serviceWorker' in navigator) (await navigator.serviceWorker.getRegistrations()).forEach(r => r.unregister());
        if (window.caches) await Promise.all((await caches.keys()).map(k => caches.delete(k)));
    } catch (e) { /* نكمل التحديث حتى لو تعذر مسح الكاش */ }
    location.replace(location.pathname + '?r=' + Date.now());
}
if (/[?&]r=\d+/.test(location.search)) history.replaceState(null, '', location.pathname);

// --- 🖼️ بانرات الرئيسية: سحب جانبي، نقاط، أسهم للكمبيوتر، وتبديل تلقائي ---
(function () {
    const box = document.getElementById('heroBanners');
    if (!box) return;
    if (window.PAGE_CATS) { box.remove(); return; }     // صفحات الأقسام (عطور/ملابس) بدون بانرات الرئيسية
    const track = document.getElementById('hbTrack'), slides = [...track.children], dots = [...box.querySelectorAll('.hb-dot')];
    let cur = 0, timer = null, idleUntil = 0, onScreen = true;
    const fit = () => { const img = slides[cur].querySelector('img'), h = img && img.getBoundingClientRect().height; if (h > 20) track.style.height = Math.round(h) + 'px'; };
    const setOn = i => { cur = i; dots.forEach((d, k) => { d.classList.toggle('on', k === i); k === i ? d.setAttribute('aria-current', 'true') : d.removeAttribute('aria-current'); }); fit(); };
    const go = i => {
        i = (i + slides.length) % slides.length;
        const delta = slides[i].getBoundingClientRect().left - track.getBoundingClientRect().left;   // يشتغل يمين-يسار ويسار-يمين
        track.scrollTo({ left: track.scrollLeft + delta, behavior: 'smooth' });
    };
    const touch = () => { idleUntil = Date.now() + 8000; };
    const ind = box.querySelector('.hb-ind');
    const moveInd = p => {      // النقطة السودا تنزلق بين النقاط بنفس تقدم السحب
        p = Math.max(0, Math.min(slides.length - 1, p));
        const i = Math.min(slides.length - 2, Math.floor(p)), f = p - i, c = d => d.offsetLeft + d.offsetWidth / 2 - 4;
        ind.style.transform = 'translateX(' + (c(dots[i]) + (c(dots[i + 1]) - c(dots[i])) * f).toFixed(1) + 'px)';
    };
    let raf = 0;     // الشريحة الحالية من موضع التمرير (مو من نسبة الظهور: ارتفاع الشريط يقص الشريحة الأطول)
    track.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { const p = Math.abs(track.scrollLeft) / (track.clientWidth || 1); moveInd(p); const i = Math.min(slides.length - 1, Math.round(p)); if (i !== cur) setOn(i); }); }, { passive: true });
    new IntersectionObserver(es => { onScreen = es[0].isIntersecting; }, { threshold: 0.5 }).observe(box);
    dots.forEach((d, i) => d.addEventListener('click', () => { touch(); go(i); }));
    box.querySelector('.hb-prev').addEventListener('click', () => { touch(); go(cur - 1); });
    box.querySelector('.hb-next').addEventListener('click', () => { touch(); go(cur + 1); });
    ['pointerdown', 'touchstart', 'wheel', 'mouseenter'].forEach(ev => track.addEventListener(ev, touch, { passive: true }));
    slides.forEach(s => s.querySelector('img').addEventListener('load', fit));
    const place = () => { fit(); moveInd(Math.abs(track.scrollLeft) / (track.clientWidth || 1)); };
    window.addEventListener('resize', place);
    window.addEventListener('load', place);
    timer = setInterval(() => { if (!document.hidden && !document.querySelector('.watan') && onScreen && box.offsetParent !== null && Date.now() > idleUntil) go(cur + 1); }, 5000);
    place();
})();

// --- 🇸🇦 إعلان الوطن: يطلع مرة وحدة بعد شاشة البداية، ومع الإغلاق ينتقل لبانر الرئيسية (والضغط على البانر يفتحه) ---
(function () {
    const slide = document.getElementById('watanSlide');
    if (!slide || window.PAGE_CATS) return;
    const KEY = 'khz_watan3';
    const font = document.createElement('link');     // خط الرقعة: حروف العناوين فقط
    font.rel = 'stylesheet'; font.href = 'https://fonts.googleapis.com/css2?family=Aref+Ruqaa:wght@700&display=swap&text=' + encodeURIComponent('بالغوا بالدفاع عن وطنكم فالأوطان لا تحيا إلا بأبنائها');
    document.head.appendChild(font);
    window.openWatan = () => {
        if (document.querySelector('.watan')) return;
        const back = document.activeElement, el = document.createElement('div');
        el.className = 'watan';
        el.innerHTML = `<div class="watan-card" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="watanTitle">
            <button type="button" class="watan-x" aria-label="إغلاق"><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M1 1l10 10M11 1L1 11"/></svg></button>
            <div class="watan-top"><img class="watan-emblem" src="assets/banners/watan-emblem.svg" width="200" height="172" alt="سيفان ونخلة">
            <h2 id="watanTitle">بالغوا بالدفاع<br>عن وطنكم</h2>
            <strong>فالأوطان لا تحيا إلا بأبنائها</strong></div>
            <div class="watan-law"><div>المادة<b>34</b></div><p>الدفاع عن العقيدة الإسلامية، والمجتمع، والوطن واجب على كل مواطن.</p></div>
        </div>`;
        const card = el.firstElementChild, x = card.querySelector('.watan-x');
        const onKey = e => { if (e.key === 'Escape') close(); else if (e.key === 'Tab') { e.preventDefault(); x.focus(); } };
        const close = () => {
            document.removeEventListener('keydown', onKey);
            try { localStorage.setItem(KEY, '1'); } catch (e) { /* التخزين ممنوع */ }
            document.body.style.overflow = '';
            el.classList.add('out');
            const track = slide.parentNode;      // البانرات تتحرك تلقائياً: نرجعها لبانر الوطن ونوقفها شوي
            track.scrollTo({ left: 0, behavior: 'instant' }); track.dispatchEvent(new Event('pointerdown'));
            const a = card.getBoundingClientRect(), b = slide.getBoundingClientRect();
            const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
            card.animate(still ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: 'none', opacity: 1 },
                { transform: `translate(${b.left + b.width / 2 - a.left - a.width / 2}px, ${b.top + b.height / 2 - a.top - a.height / 2}px) scale(${b.width / a.width}, ${b.height / a.height})`, opacity: 0 }],
                { duration: still ? 150 : 420, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
            setTimeout(() => { el.remove(); if (back && back.focus) back.focus({ preventScroll: true }); }, still ? 150 : 420);
        };
        x.addEventListener('click', close);
        el.addEventListener('click', e => { if (e.target === el) close(); });
        document.addEventListener('keydown', onKey);
        document.body.style.overflow = 'hidden';
        document.body.appendChild(el);
        card.focus({ preventScroll: true });     // التركيز على البطاقة مو الزر، عشان حلقة × ما تطلع إلا مع الكيبورد
    };
    let seen = null; try { seen = localStorage.getItem(KEY); } catch (e) { /* التخزين ممنوع */ }
    if (seen || location.hash) return;     // شافه قبل، أو داخل من رابط لصفحة معينة
    const bg = new Image(); bg.src = 'assets/banners/watan-bg.webp';     // ننتظر الصورة (3 ثواني كحد أقصى) عشان ما يطلع الإعلان بدونها
    const ready = Promise.race([bg.decode().catch(() => {}), new Promise(r => setTimeout(r, 3000))]);
    const wait = setInterval(() => { if (!document.getElementById('splash')) { clearInterval(wait); ready.then(window.openWatan); } }, 150);
})();

// --- ⬇️ السحب للأسفل للتحديث (مثل التطبيقات الكبيرة): يحدّث العروض بدون إعادة تحميل الصفحة ---
(function () {
    const MAX = 110, GO = 80;
    let y0 = null, dy = 0, busy = false, ind = null;
    const blocked = () => !!document.querySelector('.product-modal.active, .modal.active, .flt-sheet.open, .cat-overlay.open, .watan') || document.getElementById('maintenanceOverlay').style.display === 'flex';
    const make = () => { ind = document.createElement('div'); ind.className = 'ptr'; ind.innerHTML = '<i class="fa-solid fa-arrows-rotate"></i>'; document.body.appendChild(ind); };
    const place = (d, spin) => { if (!ind) make(); ind.style.transform = 'translate(-50%,' + (d - 50) + 'px)'; ind.style.opacity = Math.min(1, d / GO); ind.classList.toggle('spin', !!spin); ind.firstChild.style.transform = spin ? '' : 'rotate(' + (d * 3) + 'deg)'; };
    document.addEventListener('touchstart', e => { y0 = (!busy && window.scrollY <= 0 && e.touches.length === 1 && !blocked()) ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
    document.addEventListener('touchmove', e => {
        if (y0 === null) return;
        dy = Math.min(MAX, (e.touches[0].clientY - y0) * 0.5);
        if (dy > 6 && window.scrollY <= 0) place(dy, false); else if (dy <= 0) { y0 = null; if (ind) ind.style.opacity = 0; }
    }, { passive: true });
    document.addEventListener('touchend', async () => {
        if (y0 === null) return;
        const go = dy >= GO / 2 + 10; y0 = null;
        if (!go) { if (ind) ind.style.opacity = 0; return; }
        busy = true; place(GO / 2 + 20, true);
        const t = Date.now();
        try {
            await refreshDealsSilently();
            if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistration().then(r => r && r.update()).catch(() => {});
        } catch (e) { /* نكمل */ }
        setTimeout(() => { if (ind) ind.style.opacity = 0; busy = false; }, Math.max(0, 700 - (Date.now() - t)));
    }, { passive: true });
})();

// --- 💬 Support Messages ---
const RATING_LABELS = ['', 'سيء جداً', 'سيء', 'مقبول', 'جيد', 'ممتاز'];
let supportRating = 0;
window.setRating = function(n) {
    supportRating = n;
    document.querySelectorAll('#starPicker button').forEach(b => {
        const on = Number(b.dataset.v) <= n;
        b.classList.toggle('on', on);
        b.setAttribute('aria-checked', Number(b.dataset.v) === n ? 'true' : 'false');
    });
    document.getElementById('ratingLabel').textContent = n ? RATING_LABELS[n] : '';
};
const SUPPORT_UI = {
    'تقييم': { label: 'تعليقك (اختياري)', ph: 'وش أعجبك؟ وش نحسّنه؟', btn: 'إرسال التقييم' },
    'اقتراح': { label: 'اقتراحك', ph: 'وش تتمنى نضيفه أو نحسّنه؟', btn: 'إرسال الاقتراح' },
    'شكوى': { label: 'وش المشكلة؟', ph: 'اشرح لنا المشكلة اللي واجهتك بالتفصيل...', btn: 'إرسال الشكوى' },
    'لدعمنا وضمان استمرارنا': { label: 'رسالتك', ph: 'اكتب لنا رسالتك...', btn: 'إرسال الرسالة' }
};
window.setSupportType = function(type) {
    document.getElementById('supportType').value = type;
    document.querySelectorAll('#supportModal .stype').forEach(b => b.classList.toggle('active', b.dataset.type === type));
    onSupportTypeChange();
};
window.updateSupportCount = function() {
    const n = document.getElementById('supportText').value.length;
    document.getElementById('supportCount').textContent = n + ' / 1000';
};
window.onSupportTypeChange = function() {
    const type = document.getElementById('supportType').value;
    const ui = SUPPORT_UI[type] || SUPPORT_UI['اقتراح'];
    const isRating = type === 'تقييم';
    document.getElementById('ratingRow').classList.toggle('show', isRating);
    document.getElementById('supportTextLabel').textContent = ui.label;
    document.getElementById('supportText').placeholder = ui.ph;
    document.getElementById('supportSendBtn').textContent = ui.btn;
    document.getElementById('supportStatus').textContent = '';
    let prev = '';
    try { prev = localStorage.getItem('my_rating') || ''; } catch (e) {}
    if (isRating && prev && !supportRating) document.getElementById('ratingLabel').textContent = 'تقييمك السابق: ' + prev + ' من 5 (تقدر تغيّره)';
};
window.openSupportModal = function() {
    document.getElementById('supportText').value = '';
    document.getElementById('supportContact').value = '';
    document.getElementById('supportStatus').textContent = '';
    updateSupportCount();
    setRating(0);
    setSupportType('تقييم');
    document.getElementById('supportModal').classList.add('active');
};
window.closeSupportModal = function() {
    document.getElementById('supportModal').classList.remove('active');
};
window.submitSupportMessage = async function() {
    const status = document.getElementById('supportStatus');
    const btn = document.getElementById('supportSendBtn');
    const say = (msg, bad) => { status.textContent = msg; status.style.color = bad ? '#e74c3c' : '#2ecc71'; };

    // فخ البوتات: الحقل المخفي لازم يبقى فاضي
    if (document.getElementById('supportWebsite').value) return;

    const type = document.getElementById('supportType').value;
    const isRating = type === 'تقييم';
    const text = document.getElementById('supportText').value.trim();
    const contact = document.getElementById('supportContact').value.trim();
    if (isRating && !supportRating) { say('اختر عدد النجوم أولاً.', true); return; }
    if (!isRating && !text) { say('الرجاء كتابة نص الرسالة أولاً!', true); return; }
    if (text.length > 1000) { say('الرسالة طويلة (الحد 1000 حرف).', true); return; }

    // حد زمني: رسالة كل دقيقة لكل جهاز (يمنع التكرار والإزعاج)
    let last = 0;
    try { last = parseInt(localStorage.getItem('last_support_msg') || '0'); } catch (e) {}
    const wait = 60000 - (Date.now() - last);
    if (wait > 0) { say('انتظر ' + Math.ceil(wait / 1000) + ' ثانية قبل إرسال رسالة أخرى.', true); return; }

    const payload = {
        type: type,
        contact: contact,
        userHash: userHash,
        read: false,
        timestamp: firebase.database.ServerValue.TIMESTAMP
    };
    if (text) payload.text = text;
    if (isRating) payload.rating = supportRating;
    if (!(await dbCheck)) {
        mailTeam('خصوماتي: ' + type, (isRating ? 'التقييم: ' + supportRating + ' من 5\n' : '') + text + (contact ? '\n\nللتواصل: ' + contact : ''));
        say('فتحنا لك الإيميل، أرسل الرسالة منه.', false);
        return;
    }

    btn.disabled = true;
    say('جاري الإرسال...', false);
    try {
        await database.ref('messages').push(payload);
        try {
            localStorage.setItem('last_support_msg', String(Date.now()));
            if (isRating) localStorage.setItem('my_rating', String(supportRating));
        } catch (e) {}
        say(isRating ? 'شكراً لتقييمك!' : 'تم إرسال رسالتك بنجاح. شكراً لتواصلك معنا!', false);
        document.getElementById('supportText').value = '';
        setTimeout(() => { closeSupportModal(); say('', false); }, 1500);
    } catch (e) {
        console.error(e);
        say('تعذر الإرسال، حاول مرة أخرى لاحقاً.', true);
    } finally {
        btn.disabled = false;
    }
};

// --- 🚩 الإبلاغ عن منتج ---
let reportItem = null, reportReason = '';
window.openReportModal = function() {
    if (!currentModalProduct) return;
    reportItem = currentModalProduct;
    reportReason = '';
    document.querySelectorAll('#reportReasons .rreason').forEach(b => { b.classList.remove('active'); b.setAttribute('aria-checked', 'false'); });
    document.getElementById('reportNote').value = '';
    document.getElementById('reportCount').textContent = '0 / 300';
    document.getElementById('reportNoteHint').textContent = '(اختياري)';
    document.getElementById('reportStatus').textContent = '';
    const img = document.getElementById('reportImg');
    const u = safeUrl(reportItem.image_url || reportItem.image || '');
    if (u) img.src = u; else img.removeAttribute('src');
    document.getElementById('reportName').textContent = reportItem.name || reportItem.title || 'منتج';
    const reportMeta = (window.appStoresMeta || {})[reportItem.store] || {};
    document.getElementById('reportStore').textContent = reportMeta.noName ? '' : reportMeta.label || reportItem.store || '';
    document.getElementById('reportModal').classList.add('active');
};
window.closeReportModal = function() {
    document.getElementById('reportModal').classList.remove('active');
};
window.setReportReason = function(btn) {
    reportReason = btn.dataset.r;
    document.querySelectorAll('#reportReasons .rreason').forEach(b => { const on = b === btn; b.classList.toggle('active', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); });
    document.getElementById('reportNoteHint').textContent = reportReason === 'أخرى' ? '(مطلوب)' : '(اختياري)';
};
window.submitReport = async function() {
    const status = document.getElementById('reportStatus');
    const btn = document.getElementById('reportSendBtn');
    const say = (msg, bad) => { status.textContent = msg; status.style.color = bad ? '#e74c3c' : '#2ecc71'; };
    if (document.getElementById('reportWebsite').value) return;   // فخ البوتات
    if (!reportItem) return;
    if (!reportReason) { say('اختر سبب البلاغ أولاً.', true); return; }
    const note = document.getElementById('reportNote').value.trim();
    if (reportReason === 'أخرى' && !note) { say('اكتب تفاصيل المشكلة.', true); return; }

    // حماية من التكرار: بلاغ عن نفس المنتج مرة كل 24 ساعة، وبلاغ كل 20 ثانية لكل جهاز
    const done = lsGet('rep_done', {}), now = Date.now();
    if (done[reportItem.id] && now - done[reportItem.id] < 86400000) { say('سبق وأبلغت عن هذا المنتج، شكراً لك.', true); return; }
    const wait = 20000 - (now - Number(lsGet('rep_last', 0)));
    if (wait > 0) { say('انتظر ' + Math.ceil(wait / 1000) + ' ثانية قبل بلاغ آخر.', true); return; }

    btn.disabled = true;
    say('جاري الإرسال...', false);
    try {
        const payload = {
            productId: String(reportItem.id).slice(0, 120),
            store: String(reportItem.store || '').slice(0, 30),
            name: String(reportItem.name || reportItem.title || '').slice(0, 150),
            main: String(reportItem.main_category || '').slice(0, 60),
            sub: String(reportItem.sub_category || '').slice(0, 60),
            price: String(reportItem.price_now || reportItem.price || '').slice(0, 40),
            url: (safeUrl(reportItem.product_url || reportItem.link || reportItem.url) || '').slice(0, 300),
            reason: reportReason,
            userHash: userHash,
            status: 'new',
            timestamp: firebase.database.ServerValue.TIMESTAMP
        };
        if (note) payload.note = note;
        if (!(await dbCheck)) {
            mailTeam('خصوماتي: بلاغ عن منتج', `السبب: ${payload.reason}\nالمنتج: ${payload.name}\nالمتجر: ${payload.store}\n${payload.url}\n${note}`);
            say('فتحنا لك الإيميل، أرسل البلاغ منه.', false);
            return;
        }
        await database.ref('reports').push(payload);
        if (reportReason === 'المنتج غير متوفر') database.ref('stockReports/' + String(reportItem.id).slice(0, 120) + '/' + userHash).set(Date.now()).catch(() => {});
        done[reportItem.id] = now; lsSet('rep_done', done); lsSet('rep_last', now);
        say('وصل بلاغك، شكراً لك. بنراجع المنتج.', false);
        setTimeout(() => { closeReportModal(); say('', false); }, 1600);
    } catch (e) {
        console.error(e);
        say('تعذر الإرسال، حاول مرة أخرى لاحقاً.', true);
    } finally {
        btn.disabled = false;
    }
};

// إمكانية الوصول: العناصر القابلة للضغط (متاجر، ماركات، أقسام، اقتراحات) تُفتح بالكيبورد (Tab ثم Enter)
(function () {
    const sel = '.box-card-small, .suggestion-box';
    const enhance = () => document.querySelectorAll(sel).forEach(el => { if (!el.hasAttribute('tabindex')) { el.tabIndex = 0; el.setAttribute('role', 'button'); } });
    new MutationObserver(enhance).observe(document.body, { childList: true, subtree: true });
    document.addEventListener('keydown', e => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches(sel)) { e.preventDefault(); e.target.click(); }
    });
    enhance();
})();


// ===== كوبون المتجر داخل صفحة المنتج (فوق زر البلاغ): كود + أيقونة نسخ + المدة المتبقية. coupons/<id> من تبويب الكوبونات بالأدمن =====
let appCoupons = [];
async function loadCoupons() {
    try {
        const res = await staticJson('coupons');
        const data = res ? await res.json() : (await database.ref('coupons').once('value')).val();
        appCoupons = Object.entries(data || {}).map(([id, c]) => Object.assign({ id }, c))
            .filter(c => c && (c.code || c.url) && c.store && !c.isHidden)
            .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    } catch (e) { appCoupons = []; }
    renderHomeStores();     // دائرة «كوبونات» والكود على الكروت تظهر حتى لو انرسمت الصفحة قبل وصول الكوبونات
    if (allDeals.length) { renderHomeDeals(); renderHomeGrid(); }
}
// أحدث كوبون ساري لمتجر المنتج. أمازون مستبعد (سياستهم تمنع عرض الخصومات). يُفحص الانتهاء عند كل رسم للكرت
function couponFor(item) {
    if (!item || item.store === 'amazon') return null;
    const now = Date.now();
    return appCoupons.find(c => c.code && c.store === item.store && Number(c.expires_at) > now) || null;
}
function couponLeftText(c) {
    if (c.noExpiry) return '';
    const h = Math.max(1, Math.ceil((Number(c.expires_at) - Date.now()) / 3600000));
    return h < 24 ? 'ينتهي خلال ' + h + ' ساعة' : 'ينتهي خلال ' + Math.ceil(h / 24) + ' يوم';
}
function couponStripHtml(item) {
    const c = couponFor(item);
    if (!c) return '';
    return `<button type="button" class="card-coupon" aria-label="نسخ كود الخصم ${esc(c.code)}" onclick="copyCoupon(event, ${attr(c.id)}, this)">
        <span class="cpn-label"><i class="fa-solid fa-ticket" aria-hidden="true"></i> ${esc([c.note || 'كود خصم', couponLeftText(c)].filter(Boolean).join(' · '))}</span>
        <span class="cpn-row"><code dir="ltr">${esc(c.code)}</code><i class="fa-regular fa-copy" aria-hidden="true"></i></span></button>`;
}
function activeCoupons() {
    const now = Date.now(), seen = new Set();
    return appCoupons.filter(c => c.store !== 'amazon' && Number(c.expires_at) > now && !seen.has(c.store) && seen.add(c.store));
}
function openCouponsPage() {
    isShowingFavorites = false;
    document.getElementById('searchSuggestions').style.display = 'none';
    const inlineCats = document.getElementById('inlineSubCategories');
    if (inlineCats) inlineCats.style.display = 'none';
    showProductsView('كوبونات الخصم');
    const box = document.getElementById('cardsContainer');
    box._fill = (box._fill || 0) + 1;     // يوقف أي دفعات منتجات سابقة
    box._src = null;                      // صفحة الكوبونات ما يمر عليها الفلتر
    box.innerHTML = activeCoupons().map(c => {
        const meta = (window.appStoresMeta || {})[c.store] || {};
        const label = meta.label || c.store;
        const hasDeals = allDeals.some(d => d.store === c.store);
        return `<article class="coupon-box"><header><span class="coupon-logo">${storeLogoHtml(c.store, label, meta)}</span><h3>${esc(label)}</h3></header>
            ${c.terms ? `<p>${esc(c.terms)}</p>` : ''}
            ${couponStripHtml({ store: c.store })}
            ${!c.code && safeUrl(c.url) ? `<a class="cards-more coupon-go" href="${esc(safeUrl(c.url))}" target="_blank" rel="noopener noreferrer sponsored">تسوق من ${esc(label)}</a>` : ''}
            ${hasDeals ? `<button type="button" class="cards-more" onclick="openStorePage(${attr(c.store)})">عروض ${esc(label)}</button>` : ''}</article>`;
    }).join('');
    window.scrollTo(0, 0);
}
function copyCoupon(ev, id, btn) {
    ev.stopPropagation();
    const c = appCoupons.find(x => x.id === id);
    if (!c || btn.classList.contains('copied')) return;
    const done = () => {
        const html = btn.innerHTML;
        btn.classList.add('copied');
        btn.innerHTML = '<span>تم النسخ ✓</span>';
        setTimeout(() => { btn.innerHTML = html; btn.classList.remove('copied'); }, 1600);
    };
    const fallback = () => {
        const ta = document.createElement('textarea'); ta.value = c.code; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); done(); } catch (e) { /* يقدر ينسخه يدوياً من الكرت */ }
        ta.remove();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(c.code).then(done, fallback); else fallback();
}


// ===== البحث الذكي: يتجاوز الهمزات والمد والتشكيل والتاء المربوطة، ويفهم المرادفات (جوال/هاتف/موبايل، ايفون/iphone)،
// ويبحث بالاسم والماركة والتصنيف والوصف، ويتسامح مع الخطأ الإملائي البسيط. كل كلمة بالاستعلام لازم تتطابق (وإلا يرجع لنتائج جزئية) =====
function normSearch(s) {
    return String(s || '').toLowerCase()
        .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
        .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
        .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
        .replace(/[^a-z0-9\u0600-\u06FF]+/g, ' ').trim();
}
function stemSearch(w) {
    w = w.replace(/^(وال|بال|كال|فال|لل)(?=.{3})/, m => m === 'لل' ? '' : '');
    if (w.length > 4 && w.startsWith('ال')) w = w.slice(2);
    if (w.length > 4 && /(ات|ون|ين)$/.test(w)) w = w.slice(0, -2);
    else if (w.length > 3 && /[ه]$/.test(w)) w = w.slice(0, -1);
    return w;
}
const SEARCH_SYN = [
    'ايفون iphone', 'ابل apple', 'سامسونج سامسونك samsung جالكسي galaxy', 'جوال جوالات هاتف هواتف موبايل تلفون phone smartphone mobile',
    'سماعه سماعات headphone headphones earbuds earphones earphone buds ايربودز', 'ايربودز airpods', 'لابتوب لابتوبات laptop notebook', 'كمبيوتر حاسب حاسوب pc computer',
    'شاشه شاشات monitor display', 'تلفزيون تلفاز tv television', 'سوني sony', 'بلايستيشن بلاي ستيشن playstation ps5 ps4 ps', 'اكس بوكس اكسبوكس xbox',
    'نينتندو nintendo سويتش switch', 'قهوه كوفي coffee اسبريسو اكسبريسو espresso', 'ماكينه مكينه machine maker', 'مطحنه طاحونه grinder',
    'كرسي كراسي chair', 'مكتب مكاتب desk office', 'عطر عطور perfume fragrance parfum', 'سبلاش mist splash', 'كاميرا كاميرات camera cam',
    'مكنسه مكانس vacuum', 'ساعه ساعات watch smartwatch', 'باور power', 'بانك bank', 'شاحن chargers charger', 'راوتر router', 'واي وايفاي wifi',
    'طابعه طابعات printer', 'العاب لعبه games game gaming قيمنق', 'ماوس فاره فارة mouse', 'كنترول كونترول تحكم controller gamepad جويستك joystick', 'كيبورد keyboard مفاتيح', 'انكر anker', 'هواوي huawei',
    'شاومي xiaomi ريدمي redmi', 'لوجيتك logitech', 'لينوفو lenovo', 'ديل dell', 'اسوس ايسوس asus', 'كورسير corsair', 'فيليبس philips', 'لوريال loreal',
    'نيفيا nivea', 'غارنيير جارنير garnier', 'ليغو ليجو lego', 'روبوروك roborock', 'جوجل قوقل google بيكسل pixel', 'مطبخ مطابخ kitchen', 'فنجان فنجال فناجيل فناجين بيالات بياله', 'كاسه كاسات كوب اكواب', 'صحن صحون اطباق', 'ترمس ترامس دله دلال',
    'تخييم كشته camping', 'مناديل tissue', 'غساله washer washing', 'ثلاجه fridge refrigerator', 'مكيف ac', 'ريجين مينوكسيديل rogaine'
].map(g => g.split(' ').map(t => normSearch(t)).filter(Boolean));
const SEARCH_SYN_MAP = {};
SEARCH_SYN.forEach(g => g.forEach(t => { (SEARCH_SYN_MAP[t] = SEARCH_SYN_MAP[t] || new Set()); g.forEach(x => SEARCH_SYN_MAP[t].add(x)); }));
// اتجاه واحد: «مواعين» تطلّع الصحون والقدور والفناجيل والكاسات، بدون ما يطلّع البحث عن الصحون قدور
['مواعين', 'ماعون'].forEach(t => { SEARCH_SYN_MAP[normSearch(t)] = new Set(['صحون', 'قدور', 'فناجيل', 'كاسات'].map(normSearch)); });
function searchVariants(tok) {
    const out = new Set([tok, stemSearch(tok)]);
    [tok, stemSearch(tok)].forEach(t => { if (SEARCH_SYN_MAP[t]) SEARCH_SYN_MAP[t].forEach(x => out.add(x)); });
    return [...out].filter(Boolean);
}
function editOne(a, b) {   // مسافة تحرير ≤ 1
    if (a === b) return true;
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0, j = 0, d = 0;
    while (i < a.length && j < b.length) {
        if (a[i] === b[j]) { i++; j++; continue; }
        if (++d > 1) return false;
        if (a.length > b.length) i++; else if (a.length < b.length) j++; else { i++; j++; }
    }
    return d + (a.length - i) + (b.length - j) <= 1;
}
function searchDoc(d) {
    if (d._sd && d._sdn === d.name) return d._sd;
    const f = (t) => normSearch(t), words = (t) => f(t).split(' ').filter(Boolean);
    const strong = [d.name || d.title, d.brand && d.brand !== 'ماركة عامة' ? d.brand : ''].join(' ');
    const cat = [d.main_category, d.sub_category].join(' ');
    d._sdn = d.name;
    d._sd = { strong: f(strong), cat: f(cat), desc: f(d.description || ''), sw: words(strong).map(stemSearch), cw: words(cat).map(stemSearch) };
    return d._sd;
}
function scoreToken(doc, variants) {
    let best = 0;
    for (const v of variants) {
        const short = v.length < 3;
        const esc = v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const re = new RegExp('(^| )[وبلكفس]?' + esc);   // بداية كلمة (مع حرف جر/عطف اختياري: بالعطر، للجوال)
        if (doc.sw.includes(v)) best = Math.max(best, 10);
        else if (!short && re.test(doc.strong)) best = Math.max(best, 8);
        if (doc.cw.includes(v)) best = Math.max(best, 6);
        else if (!short && re.test(doc.cat)) best = Math.max(best, 5);
        if (v.length >= 4 && re.test(doc.desc)) best = Math.max(best, 2);
        if (best < 4 && v.length >= 4) {   // خطأ إملائي بسيط
            if (doc.sw.some(w => editOne(v, w)) || doc.cw.some(w => editOne(v, w))) best = Math.max(best, 3);
        }
    }
    if (variants.some(v => doc.cw.includes(v))) best += 3;   // من قسم الكلمة نفسها يطلع أول («صحون»: الصحون قبل صابون الصحون)
    return best;
}
function searchDeals(query) {
    const toks = normSearch(query).split(' ').filter(Boolean);
    if (!toks.length) return [];
    // متجر بدون اسم: البحث بأحد أسمائه (searchAlias) يطلّع منتجاته
    const whole = toks.join('');
    const hidden = Object.entries(window.appStoresMeta || {}).find(([, m]) => m.noName && Object.values(m.searchAlias || {}).some(a => normSearch(a).replace(/ /g, '') === whole));
    if (hidden) return allDeals.filter(d => d.store === hidden[0]);
    const vars = toks.map(searchVariants);
    const scored = allDeals.map((d, idx) => {
        const doc = searchDoc(d);
        const s = vars.map(v => scoreToken(doc, v));
        return { d, idx, hit: s.filter(x => x > 0).length, total: s.reduce((a, b) => a + b, 0), min: Math.min(...s) };
    });
    let res = scored.filter(x => x.hit === toks.length);
    if (!res.length && toks.length > 1) res = scored.filter(x => x.hit >= Math.ceil(toks.length / 2));   // لو ما طابق الكل: النتائج الجزئية
    if (res.some(x => x.min >= 5)) res = res.filter(x => x.min >= 5);   // وجود تطابق قوي (اسم/ماركة/تصنيف): نستبعد التطابقات الضعيفة (من الوصف فقط)
    return res.sort((a, b) => b.hit - a.hit || b.total - a.total || a.idx - b.idx).map(x => x.d);
}


// ===== بنرات المتاجر (من برامج الشراكة): banners/<id> = {store,title,image,link,w,h,isHidden,expires_at}. تظهر شريطاً بالرئيسية =====
let appBanners = [];
async function loadBanners() {
    try {
        const res = await staticJson('banners');
        const data = res ? await res.json() : (await database.ref('banners').once('value')).val();
        appBanners = Object.entries(data || {}).map(([id, b]) => Object.assign({ id }, b))
            .filter(b => b && b.image && b.link && !b.isHidden && !(Number(b.expires_at) > 0 && Number(b.expires_at) <= Date.now()))
            .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    } catch (e) { appBanners = []; }
}
function renderHomeBanners() {
    const box = document.getElementById('homeBanners');
    if (!box) return;
    const list = homeCategory ? [] : appBanners.filter(b => safeUrl(b.image) && safeUrl(b.link));
    box.innerHTML = list.length ? `<div class="chip-strip banner-row">${list.map(b => `<a class="banner-card" href="${esc(safeUrl(b.link))}" target="_blank" rel="noopener noreferrer sponsored" aria-label="${esc(b.title || 'عرض')}" style="aspect-ratio:${Number(b.w) > 0 && Number(b.h) > 0 ? b.w + '/' + b.h : '1200/628'}"><img src="${esc(safeUrl(b.image))}" alt="${esc(b.title || '')}" loading="lazy" draggable="false"></a>`).join('')}</div>` : '';
    box.querySelectorAll('.banner-row').forEach(el => { enableDragScroll(el); addScrollArrows(el); });
}

// ===== قائمة التصنيفات (☰): تصنيفات رئيسية + فروع، اختيار متعدد، والمنتجات تتصفّى فوراً =====
// الشجرة = التصنيفات الافتراضية + تصنيفات الأدمن (metadata/stores/*/categories) + أي تصنيف/فرع موجود فعلاً بالمنتجات. الأرقام = عدد المنتجات الظاهرة.
let catDrawerOpen = {};
function catTree() {
    const tree = new Map(), counts = { main: {}, sub: {} };
    const add = (m, subs) => { if (!m) return; if (!tree.has(m)) tree.set(m, new Set()); (subs || []).forEach(s => { if (s && s !== 'الكل') tree.get(m).add(s); }); };
    defaultGlobalCategories.forEach(c => add(c.name, c.subsList));
    Object.values(window.appStoresMeta || {}).forEach(sm => {
        const cs = sm && sm.categories;
        (Array.isArray(cs) ? cs : Object.values(cs || {})).forEach(c => { if (c) add(c.name, Array.isArray(c.subsList) ? c.subsList : Object.values(c.subsList || {})); });
    });
    poolWithGames().forEach(d => {
        add(d.main_category, [d.sub_category]);
        counts.main[d.main_category] = (counts.main[d.main_category] || 0) + 1;
        const k = d.main_category + '|' + d.sub_category; counts.sub[k] = (counts.sub[k] || 0) + 1;
    });
    return { tree, counts };
}
function openCatDrawer() {
    renderCatDrawer();
    document.getElementById('catDrawer').classList.add('open');
    document.getElementById('catOverlay').classList.add('open');
}
function closeCatDrawer(showResults) {
    document.getElementById('catDrawer').classList.remove('open');
    document.getElementById('catOverlay').classList.remove('open');
    if (showResults && selActive()) {
        backToHome();
        const box = document.getElementById('activeCatsBar') || document.getElementById('homeCards');
        if (box) box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
}
function renderCatDrawer() {
    const box = document.getElementById('catDrawerList');
    if (!box) return;
    const { tree, counts } = catTree();
    // التصنيف أو الفرع اللي ما فيه ولا منتج يختفي، ويظهر بمكانه تلقائياً أول ما يصير فيه منتج
    const shown = [...tree.entries()].filter(([m]) => counts.main[m] || selMains.has(m));
    box.innerHTML = shown.map(([m, subs]) => {
        const n = counts.main[m] || 0, mainOn = selMains.has(m);
        const open = catDrawerOpen[m] || [...selSubs].some(k => k.startsWith(m + '|'));
        const subsHtml = [...subs].filter(s => counts.sub[m + '|' + s] || selSubs.has(m + '|' + s)).map(s => {
            const k = m + '|' + s, c = counts.sub[k] || 0, on = mainOn || selSubs.has(k);
            return `<button type="button" class="cat-sub${on ? ' on' : ''}${c ? '' : ' empty'}" onclick="toggleDrawerSub(${attr(m)},${attr(s)})"><i class="fa-regular ${on ? 'fa-square-check' : 'fa-square'}"></i><span>${esc(s)}</span><small>${c}</small></button>`;
        }).join('');
        return `<div class="cat-group${open ? ' open' : ''}"><div class="cat-main-row">
            <button type="button" class="cat-main${mainOn ? ' on' : ''}${n ? '' : ' empty'}" onclick="toggleDrawerMain(${attr(m)})"><i class="fa-regular ${mainOn ? 'fa-square-check' : 'fa-square'}"></i><span>${esc(m)}</span><small>${n}</small></button>
            <button type="button" class="cat-expand" onclick="toggleDrawerExpand(${attr(m)})" aria-label="الفروع"><i class="fa-solid fa-chevron-down"></i></button></div>
            <div class="cat-subs">${subsHtml}</div></div>`;
    }).join('');
    const total = selActive() ? poolWithGames().filter(matchSel).length : allDeals.length;
    const btn = document.getElementById('catApplyBtn');
    if (btn) btn.textContent = selActive() ? `عرض ${total} منتج` : 'عرض كل المنتجات';
}
function toggleDrawerExpand(m) { catDrawerOpen[m] = !catDrawerOpen[m]; renderCatDrawer(); }
function toggleDrawerMain(m) {
    if (selMains.has(m)) selMains.delete(m);
    else { selMains.add(m); [...selSubs].forEach(k => { if (k.startsWith(m + '|')) selSubs.delete(k); }); }
    renderCatDrawer(); refreshCatSelection();
}
function toggleDrawerSub(m, s) {
    const k = m + '|' + s;
    if (selMains.has(m)) {          // كان التصنيف كاملاً: نحوله لفروعه ونشيل الفرع المضغوط
        selMains.delete(m);
        const { tree, counts } = catTree();
        [...(tree.get(m) || [])].forEach(x => { if (x !== s && counts.sub[m + '|' + x]) selSubs.add(m + '|' + x); });
    } else if (selSubs.has(k)) selSubs.delete(k);
    else selSubs.add(k);
    renderCatDrawer(); refreshCatSelection();
}
function clearCats() { selMains.clear(); selSubs.clear(); renderCatDrawer(); refreshCatSelection(); }
function renderActiveCatsBar() {
    const el = document.getElementById('activeCatsBar');
    if (!el) return;
    if (!selActive()) { el.innerHTML = ''; el.style.display = 'none'; return; }
    const chips = [...selMains].map(m => `<button type="button" class="active-cat" onclick="toggleHomeCategory(${attr(m)})">${esc(m)} <i class="fa-solid fa-xmark"></i></button>`)
        .concat([...selSubs].map(k => { const [m, s] = k.split('|'); return `<button type="button" class="active-cat" onclick="removeSubSel(${attr(k)})">${esc(m)} › ${esc(s)} <i class="fa-solid fa-xmark"></i></button>`; }));
    el.style.display = 'flex';
    el.innerHTML = chips.join('') + `<button type="button" class="active-cat clear" onclick="clearCats()">مسح الكل</button>`;
}
function removeSubSel(k) { selSubs.delete(k); renderCatDrawer(); refreshCatSelection(); }
