// --- ⚙️ إعدادات الفايربيس ---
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
const NO_PRICE_TEXT = 'شاهد السعر في أمازون';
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
// الخصم: البوتات تخزنه في discount_percentage والمنتجات اليدوية في disc_percent
function getDisc(item) {
    return parseInt(item.discount_percentage ?? item.disc_percent) || 0;
}

// المتغيرات العالمية
let allDeals = [];
let userFavorites = new Set();
let userInterests = {};
let isShowingFavorites = false;
let currentStore = 'all';
let currentMainCategory = 'all';
let activeSubCategories = new Set();

let appCategories = [
    { name: 'الإلكترونيات', subsList: ['الكل', 'باور بانك', 'تلفزيونات', 'جوالات وملحقاته', 'راوترات ومقويات شبكة', 'كاميرات وعدسات', 'لابتوبات', 'لابتوبات قيمنق', 'ملحقات إلكترونية'] },
    { name: 'قيمنق', subsList: ['الكل', 'أجهزة الكونسول', 'ألعاب فيديو', 'كراسي وطاولات', 'ملحقات قيمنق'] },
    { name: 'قسم الرجال', subsList: ['الكل', 'عطور رجالية', 'ملابس وإكسسوارات'] },
    { name: 'قسم النساء', subsList: ['الكل', 'مجوهرات وساعات', 'ملابس وحقائب'] },
    { name: 'العناية والجمال', subsList: ['الكل', 'عطور نسائية'] },
    { name: 'قسم المكاتب', subsList: ['الكل', 'أثاث مكتببي', 'قرطاسية وأدوات'] },
    { name: 'قسم الأطفال', subsList: ['الكل', 'ألعاب أطفال'] }
];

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
    
    // جلب بيانات المستخدم والعروض بالتوازي (بدل الانتظار واحد بعد الثاني)
    await Promise.all([fetchUserData(), loadUserProfile(), fetchAllData()]);
    
    // بناء المتاجر وعرض المنتجات
    renderHomeStores();
    selectHomeStore('all');
    renderHomeBrands();
    renderHomeDeals();
    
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
        if (snapshot.val()) {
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

function backToHome() {
    if (window.hideAccountView) hideAccountView();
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
    if (window.hideAccountView) hideAccountView();
    fyLeaveBrowse();
    document.getElementById('storeCategoriesTitle').innerText = 'أقسام متجر ' + storeName;
    document.getElementById('homeView').style.display = 'none';
    document.getElementById('productsView').style.display = 'none';
    document.getElementById('storeCategoriesView').style.display = 'block';
}

function backToStoreCategories() {
    if (window.hideAccountView) hideAccountView();
    fyLeaveBrowse();
    if (isShowingFavorites || currentMainCategory === 'all' || currentMainCategory === 'search') {
        backToHome();
        return;
    }
    backToHome();   // التصنيفات صارت في الرئيسية تحت شريط المتاجر
}

function showProductsView(title) {
    if (window.hideAccountView) hideAccountView();
    fyLeaveBrowse();
    document.getElementById('productsTitle').innerText = title;
    document.getElementById('homeView').style.display = 'none';
    document.getElementById('storeCategoriesView').style.display = 'none';
    document.getElementById('productsView').style.display = 'block';
}

function toggleFavoritesView() {
    setActiveNav('navFav');
    isShowingFavorites = true;
    document.getElementById('searchSuggestions').style.display = 'none';
    
    if (window.closeProductModal) window.closeProductModal();
    let favItems = allDeals.filter(d => userFavorites.has(d.id));
    showProductsView('مفضلتي');
    renderGrid(favItems);
    document.querySelector('.filter-btn').style.display = 'none';
    const inlineCats = document.getElementById('inlineSubCategories');
    if(inlineCats) inlineCats.style.display = 'none';
}

// --- 📦 جلب البيانات من Firebase ---
async function fetchUserData() {
    const favSnap = await database.ref('users/' + userHash + '/favorites').once('value');
    if (favSnap.exists()) {
        Object.entries(favSnap.val()).forEach(([id, ts]) => { userFavorites.add(id); userFavTs[id] = ts === true ? 0 : (Number(ts) || 0); });
    }
    
    const intSnap = await database.ref('users/' + userHash + '/interests').once('value');
    if (intSnap.exists()) {
        userInterests = intSnap.val();
    }
}

async function fetchAllData() {
    try {
        // Default metadata fallback
        window.appStoresMeta = {
            'noon': { label: 'noon', cssClass: 'noon-badge-logo' },
            'amazon': { label: 'AMAZON', cssClass: 'amazon-badge-logo' }
        };
        let storesList = ['noon', 'amazon'];
        
        // Fetch dynamic stores from metadata
        const metaSnap = await database.ref('metadata/stores').once('value');
        if (metaSnap.exists()) {
            const fetchedStores = metaSnap.val();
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
        const brandsSnap = await database.ref('metadata/brands').once('value');
        if (brandsSnap.exists()) {
            window.appBrandsMeta = brandsSnap.val();
        }

        // Fetch deals
        window.appDealsMeta = {};
        const dealsSnap = await database.ref('metadata/deals').once('value');
        if (dealsSnap.exists()) {
            window.appDealsMeta = dealsSnap.val();
        }
        
        allDeals = [];

        // تحميل المتاجر بالتوازي، ومن غير فرع "All" المكرر
        const storeResults = await Promise.all(storesList.map(async s => { try { return [s, await loadStoreData(s)]; } catch (e) { console.warn('تعذر تحميل متجر', s, e); return [s, null]; } }));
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
                                    if (item && item.name && (item.price_now || item.no_price) && !item.isHidden) {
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
        
    } catch (e) {
        console.error(e);
    }
}

// يجلب أقسام المتجر كل قسم لوحده بالتوازي ويتجاوز "All" (نسخة مكررة تضاعف حجم التحميل)
// مسار بيانات المتجر: نون وأمازون كما هما، والمتاجر الجديدة تحت shops/<id>
const storeRoot = st => (st === 'noon' || st === 'amazon') ? st : 'shops/' + st;

async function loadStoreData(store) {
    try {
        const url = firebaseConfig.databaseURL + '/' + storeRoot(store).split('/').map(encodeURIComponent).join('/') + '.json?shallow=true';
        const res = await fetch(url);
        if (!res.ok) throw new Error('shallow failed ' + res.status);
        const keys = Object.keys(await res.json() || {}).filter(k => k !== 'All' && k !== 'last_update');
        const parts = await Promise.all(keys.map(k => database.ref(storeRoot(store) + '/' + k).once('value')));
        const out = {};
        keys.forEach((k, i) => { out[k] = parts[i].val(); });
        return out;
    } catch (e) {
        console.warn('fallback to full read for', store, e);
        const snap = await database.ref(storeRoot(store)).once('value');
        return snap.val();
    }
}

// --- 🖼️ بناء الكروت (Cards) ---
function createCardHTML(item) {
    const displayPriceNow = item.price_now ? item.price_now.toString().replace('ر.س', '⃁') : NO_PRICE_TEXT;
    const displayPriceBefore = item.price_before ? item.price_before.toString().replace('ر.س', '⃁') : '';
    const isFav = userFavorites.has(item.id);
    const favClass = isFav ? 'active' : '';
    const favIcon = isFav ? '<i class="fa-solid fa-heart"></i>' : '<i class="fa-regular fa-heart"></i>';
    const imgUrl = safeUrl(item.image_url) || NO_IMG;
    
    let storeBadge = '';
    if (window.appStoresMeta && window.appStoresMeta[item.store]) {
        let meta = window.appStoresMeta[item.store];
        storeBadge = `<div class="${esc(meta.cssClass || 'noon-badge-logo')}">${esc(meta.label || item.store)}</div>`;
    } else {
        storeBadge = item.store === 'amazon' 
            ? '<div class="amazon-badge-logo">AMAZON</div>' 
            : '<div class="noon-badge-logo">noon</div>';
    }
        
    return `
        <div class="card classic-card" tabindex="0" role="button" onclick="openProductById(${attr(item.id)})" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openProductById(${attr(item.id)})}">
            <button class="fav-btn ${favClass}" onclick="toggleFavorite(event, ${attr(item.id)})" id="fav-btn-${esc(item.id)}">
                ${favIcon}
            </button>
            <div class="store-badge">${storeBadge}</div>
            
            <div class="card-image-container">
                <img src="${esc(imgUrl)}" alt="صورة المنتج" loading="lazy">
            </div>
            
            <div class="product-info">
                ${item.brand && item.brand !== 'ماركة عامة' ? `<div class="card-brand">${esc(item.brand)}</div>` : ''}
                <div class="product-title">${esc(item.name)}</div>
                <div class="price-container">
                    <span class="price-now">${esc(displayPriceNow)}</span>
                    ${displayPriceBefore && displayPriceBefore !== "0" && displayPriceBefore !== "0.0" ? `
                        <div style="display:flex; align-items:center; gap:5px;">
                            <span class="price-old">${esc(displayPriceBefore)}</span>
                            <span class="discount-badge" style="margin:0; padding:1px 4px; font-size:9px;">${getDisc(item)}%</span>
                        </div>
                    ` : ''}
                </div>
            </div>
        </div>
    `;
}

// الرئيسية: شريط المتاجر بالأعلى، وتحته تصنيفات المتجر المختار (التي فيها منتجات فعلاً)
async function selectHomeStore(storeId) {
    currentStore = storeId;
    renderHomeStores();
    let cats = [...defaultGlobalCategories];
    try {
        const g = await database.ref('metadata/stores/all/categories').once('value');
        if (g.exists() && g.val().length > 0) cats = snapMergeUnique(cats, g.val());
        if (storeId !== 'all') {
            const s = await database.ref('metadata/stores/' + storeId + '/categories').once('value');
            if (s.exists() && s.val().length > 0) cats = snapMergeUnique(cats, s.val());
        }
    } catch (e) { console.warn('تعذر جلب التصنيفات', e); }
    if (currentStore !== storeId) return;   // المستخدم اختار متجراً آخر أثناء التحميل
    appCategories = cats;
    const shown = cats.filter(c => allDeals.some(d => (storeId === 'all' || d.store === storeId) && d.main_category === c.name));
    const meta = (window.appStoresMeta || {})[storeId] || {};
    const title = document.getElementById('homeCatsTitle');
    if (title) title.innerText = storeId === 'all' ? 'التصنيفات' : 'تصنيفات ' + (meta.label || storeId);
    const grid = document.getElementById('homeCategoriesGrid');
    if (shown.length === 0 && grid) { grid.innerHTML = '<div class="empty-cats">لا توجد منتجات في هذا المتجر حالياً.</div>'; return; }
    renderStoreCategories(shown, 'homeCategoriesGrid');
}

function renderHomeStores() {
    const grid = document.getElementById('homeStoresGrid');
    if (!grid) return;
    
    let html = `
        <div class="box-card-small classic-card store-chip${currentStore === 'all' ? ' active' : ''}" onclick="selectHomeStore('all')">
            <div class="box-icon" style="color: #666;"><i class="fa-solid fa-globe"></i></div>
            <h3 class="box-name">الكل</h3>
        </div>
    `;
    
    Object.keys(window.appStoresMeta).forEach(storeId => {
        if (storeId === 'all') return; // Skip 'all' since it's hardcoded and only holds metadata
        
        const meta = window.appStoresMeta[storeId];
        if (meta.isHidden) return;
        
        let iconHtml = '';
        let color = '#FF9900'; // Default color
        const safeLabel = meta.label || storeId;
        
        if (storeId === 'amazon') {
            iconHtml = '<i class="fa-brands fa-amazon" style="font-size: 32px; color: #FF9900;"></i>';
            color = '#FF9900';
        } else if (storeId === 'noon') {
            iconHtml = '<div style="background:#FEE000; border-radius:50%; width:40px; height:40px; display:flex; align-items:center; justify-content:center; color:#000; font-weight:900; font-size:14px;">noon</div>';
            color = '#FEE000';
        } else {
            // Generic icon for custom stores
            color = '#007bff';
            iconHtml = `<div style="background:var(--card-bg); border: 2px solid ${color}; border-radius:50%; width:40px; height:40px; display:flex; align-items:center; justify-content:center; color:var(--text-color); font-weight:bold; font-size:18px;">${esc(safeLabel.charAt(0))}</div>`;
        }
        
        html += `
            <div class="box-card-small classic-card store-chip${currentStore === storeId ? ' active' : ''}" onclick="selectHomeStore(${attr(storeId)})" style="--cat-color: ${color};">
                <div class="box-icon">${iconHtml}</div>
                <h3 class="box-name" style="${storeId==='amazon' ? 'margin-top:10px;' : ''}">${esc(safeLabel)}</h3>
            </div>
        `;
    });
    
    grid.innerHTML = html;
}

function renderHomeBrands() {
    const grid = document.getElementById('homeBrandsGrid');
    const section = document.getElementById('brandsSection');
    if (!grid || !section) return;
    section.style.display = 'none';   // أزرار الماركات أُزيلت من الرئيسية (الماركة تظهر على الكرت)
    return;
    const brandKeys = Object.keys(window.appBrandsMeta || {});
    if(brandKeys.length === 0) {
        section.style.display = 'none';
        return;
    }
    
    section.style.display = 'block';
    let html = '';
    
    brandKeys.forEach(brandId => {
        const meta = window.appBrandsMeta[brandId];
        html += `
            <div class="box-card-small classic-card" onclick="filterByBrand(${attr(brandId)})">
                <div class="box-icon" style="height: 56px; display: flex; align-items: center; justify-content: center; margin-bottom: 10px;">
                    ${safeUrl(meta.icon)
                        ? `<img src="${esc(safeUrl(meta.icon))}" style="width: 56px; height: 56px; object-fit: contain;" alt="${esc(meta.label)}">`
                        : `<div style="font-weight:900; font-size:22px; color:var(--text-color);">${esc(String(meta.label || brandId).charAt(0))}</div>`}
                </div>
                <h3 class="box-name">${esc(meta.label)}</h3>
            </div>
        `;
    });
    
    grid.innerHTML = html;
}

function renderHomeDeals() {
    const grid = document.getElementById('homeDealsGrid');
    const section = document.getElementById('dealsSection');
    if (!grid || !section) return;
    
    const dealKeys = Object.keys(window.appDealsMeta || {});
    if(dealKeys.length === 0) {
        section.style.display = 'none';
        return;
    }
    
    section.style.display = 'block';
    let html = '';
    const colors = ['#F44336', '#FFC107', '#4CAF50', '#2196F3', '#9C27B0'];
    
    dealKeys.forEach((dealId, index) => {
        const meta = window.appDealsMeta[dealId];
        if (meta.isHidden) return; // Skip hidden deals
        
        const color = colors[index % colors.length];
        html += `
            <div class="box-card-small classic-card"  onclick="filterByDealType(${attr(dealId)})" style="--cat-color: ${color};">
                <div class="box-icon" style="color: ${color};"><i class="fa-solid fa-gift"></i></div>
                <h3 class="box-name">${esc(meta.label || dealId)}</h3>
            </div>
        `;
    });
    
    grid.innerHTML = html;
}

function renderGrid(items) {
    const container = document.getElementById('cardsContainer');
    
    if (items.length === 0) {
        container.innerHTML = `<div style="grid-column: 1/-1; text-align: center; padding: 50px;">لا يوجد نتائج لعرضها حالياً.</div>`;
        return;
    }
    
    container.innerHTML = items.map(item => createCardHTML(item)).join('');
}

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
    const globalSnap = await database.ref('metadata/stores/all/categories').once('value');
    if (globalSnap.exists() && globalSnap.val().length > 0) {
        globalCats = snapMergeUnique(globalCats, globalSnap.val());
    }

    if (storeId === 'all') {
        appCategories = globalCats;
    } else {
        const snap = await database.ref('metadata/stores/' + storeId + '/categories').once('value');
        if (snap.exists() && snap.val().length > 0) {
            appCategories = snapMergeUnique(globalCats, snap.val());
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
    
    let filtered = allDeals.filter(d => d.main_category === category || (d.name && d.name.includes(category)));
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
    let filtered = allDeals.filter(d => d.main_category === currentMainCategory || (d.name && d.name.includes(currentMainCategory)));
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
    { name: 'الإلكترونيات', subsList: ['الكل', 'باور بانك', 'تلفزيونات', 'جوالات وملحقاته', 'راوترات ومقويات شبكة', 'كاميرات وعدسات', 'لابتوبات', 'لابتوبات قيمنق', 'ملحقات إلكترونية'] },
    { name: 'قيمنق', subsList: ['الكل', 'أجهزة الكونسول', 'ألعاب فيديو', 'كراسي وطاولات', 'ملحقات قيمنق'] },
    { name: 'قسم الرجال', subsList: ['الكل', 'عطور رجالية', 'ملابس وإكسسوارات'] },
    { name: 'قسم النساء', subsList: ['الكل', 'مجوهرات وساعات', 'ملابس وحقائب'] },
    { name: 'العناية والجمال', subsList: ['الكل', 'عطور نسائية'] },
    { name: 'قسم المكاتب', subsList: ['الكل', 'أثاث مكتببي', 'قرطاسية وأدوات'] },
    { name: 'قسم الأطفال', subsList: ['الكل', 'ألعاب أطفال'] }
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
        'قسم الأطفال': { color: '#03A9F4', icon: 'fa-child-reaching' }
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
        filtered = allDeals.filter(d => getDisc(d) >= 50);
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
}



// --- 🧠 تتبع الاهتمامات والإشعارات الذكية ---
function trackInterest(category) {
    if(!category) return;
    userInterests[category] = (userInterests[category] || 0) + 1;
    database.ref('users/' + userHash + '/interests').set(userInterests);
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

    const matches = allDeals.filter(d => (d.name && d.name.toLowerCase().includes(input)));
    
    if (matches.length > 0) {
        suggestionsBox.innerHTML = matches.slice(0, 5).map(m => {
            let imgUrl = safeUrl(m.image_url);
            if(!imgUrl || imgUrl === 'null' || imgUrl === 'undefined') imgUrl = NO_IMG;
            
            return `
                <div class="suggestion-box" onclick="executeSearch(${attr(m.id)})">
                    <img src="${esc(imgUrl)}" alt="صورة المنتج" class="sug-img">
                    <div class="sug-info">
                        <div class="sug-title">${esc(m.name)}</div>
                        <div class="sug-price">${m.price_now ? esc(m.price_now) + ' ريال' : esc(NO_PRICE_TEXT)}</div>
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
    
    const matches = allDeals.filter(d => (d.name && d.name.toLowerCase().includes(input)));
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
    const item = allDeals.find(d => d.id === id);
    if (item) openProductModal(item);
}

function executeSearch(productId) {
    document.getElementById('searchInput').value = '';
    document.getElementById('searchSuggestions').style.display = 'none';
    
    const item = allDeals.find(d => d.id === productId);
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
    let priceStr = (item.price_now || item.price || (item.no_price ? NO_PRICE_TEXT : "0")).toString();
    let oldPriceStr = (item.price_before || item.old_price || "0").toString();
    
    let displayPriceNow = priceStr.replace('ر.س', '⃁');
    let displayPriceBefore = oldPriceStr.replace('ر.س', '⃁');
    
    let descRaw = item.description || item.desc || 'لا يوجد وصف متاح لهذا المنتج حالياً.';
    if (item.affiliate && item.price_now) descRaw += ' (السعر كما في أمازون وقت الإضافة وقد يتغير، والمعتمد السعر في صفحة أمازون عند الشراء.)';
    
    document.getElementById('modalImg').src = safeUrl(img) || NO_IMG;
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

    updateModalFavBtn();
    modal.classList.add('active');
};

window.closeProductModal = function() {
    document.getElementById('productModal').classList.remove('active');
    if (currentModalProduct && modalOpenedAt) fyDwellProduct(currentModalProduct, (Date.now() - modalOpenedAt) / 1000);
    modalOpenedAt = 0;
    currentModalProduct = null;
};

window.openModalUrl = function() {
    if (currentModalProduct) {
        let url = currentModalProduct.link || currentModalProduct.url || currentModalProduct.product_url;
        url = safeUrl(url);
        trackInteraction(currentModalProduct, 5);
        if (url) window.open(url, '_blank', 'noopener,noreferrer');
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
    document.getElementById('reportStore').textContent = (window.appStoresMeta && window.appStoresMeta[reportItem.store] && window.appStoresMeta[reportItem.store].label) || reportItem.store || '';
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
        await database.ref('reports').push(payload);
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
