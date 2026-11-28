// =====================================================================
// 👤 حسابي: إيميل اختياري (مع رمز تأكيد)، تفضيلات التنبيهات، ومفضلاتي
// الإيميل يُحفظ في accounts/<معرّف الجهاز> ولا يقرأه إلا الأدمن والخادم
// =====================================================================
// ⚙️ مفتاح تشغيل ميزة "حسابي" (الإيميل + التنبيهات والعروض على الإيميل).
// مخفية حالياً لحين ضبط إرسال الإيميل (SMTP). غيّرها إلى true لتظهر في التطبيق.
const FEATURE_ACCOUNT = false;
if (FEATURE_ACCOUNT) { const nb = document.getElementById('navAccount'); if (nb) nb.style.display = ''; }

const ACC_EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
let accState = { verified: false, status: '' };
let accEditing = false;

function accEmail() { try { return localStorage.getItem('acc_email') || ''; } catch (e) { return ''; } }
function accPrefs() { return lsGet('acc_prefs', { digest: true, priceAlerts: true }); }
function maskEmail(e) {
    const [u, d] = String(e).split('@');
    if (!d) return e;
    return (u.length <= 2 ? u[0] + '*' : u.slice(0, 2) + '***') + '@' + d;
}

function initAccount() {
    syncFavIndex();                 // فهرس المفضلة يبقى شغّال حتى تكون التنبيهات جاهزة لما نفعّل الميزة
    if (!FEATURE_ACCOUNT) return;
    // حالة التأكيد من الخادم (verified/status فقط مسموحة للقراءة)
    database.ref('accounts/' + userHash + '/verified').on('value', s => { accState.verified = s.val() === true; renderAccount(); });
    database.ref('accounts/' + userHash + '/status').on('value', s => { accState.status = s.val() || ''; renderAccount(); });
}

// فهرس عكسي: منتج -> الأجهزة اللي فضّلته (حتى نعرف مين ننبّه لما ينزل سعره)
function syncFavIndex() {
    if (lsGet('favidx_v1', false)) return;
    userFavorites.forEach(id => database.ref('favIndex/' + id + '/' + userHash).set(true).catch(() => {}));
    lsSet('favidx_v1', true);
}

function hideAccountView() {
    const v = document.getElementById('accountView');
    if (v) v.style.display = 'none';
}

window.showAccountView = function() {
    if (!FEATURE_ACCOUNT) return;
    fyLeaveBrowse();
    setActiveNav('navAccount');
    isShowingFavorites = false;
    if (window.closeProductModal) window.closeProductModal();
    document.getElementById('searchSuggestions').style.display = 'none';
    ['homeView', 'productsView', 'storeCategoriesView'].forEach(id => { document.getElementById(id).style.display = 'none'; });
    document.getElementById('accountView').style.display = 'block';
    renderAccount();
    window.scrollTo({ top: 0 });
};

function accMsg(text, bad) {
    const el = document.getElementById('accMsg');
    if (el) { el.textContent = text || ''; el.style.color = bad ? '#e74c3c' : 'var(--text-muted)'; }
}

function renderAccount() {
    const card = document.getElementById('accEmailCard');
    if (!card) return;
    const email = accEmail();
    const st = accState.status;
    let html = '';

    if (!email || accEditing) {
        html = `
            <div class="acc-title">أضف إيميلك <small>(اختياري)</small></div>
            <p class="acc-desc">وصلك على إيميلك: <b>تنبيه لما ينزل سعر منتج في مفضلتك</b>، و<b>ملخص عروض أسبوعي</b> يناسب اهتماماتك. ما نشاركه مع أحد.</p>
            <input id="accEmailInput" type="email" class="acc-input" dir="ltr" maxlength="120" placeholder="name@example.com" value="${esc(accEditing ? email : '')}" autocomplete="email">
            <button class="acc-btn" onclick="saveAccountEmail()">حفظ وإرسال رمز التأكيد</button>
            ${accEditing ? '<button class="acc-link" onclick="accEditing=false;renderAccount()">إلغاء</button>' : ''}`;
    } else if (!accState.verified) {
        const note = { sent: 'أرسلنا رمز مكوّن من 6 أرقام إلى ' + maskEmail(email) + '. (قد يتأخر دقيقة)', invalid_code: 'الرمز غير صحيح، حاول مرة ثانية.',
            locked: 'كثرت المحاولات. اضغط "إعادة إرسال الرمز" للحصول على رمز جديد.', expired: 'انتهت صلاحية الرمز. اضغط "إعادة إرسال الرمز".', error: 'تعذر إرسال الرمز، حاول لاحقاً.' }[st] || ('حفظنا إيميلك ' + maskEmail(email) + ' وننتظر إرسال الرمز. لو تأخر أكثر من دقيقتين، اضغط «إعادة إرسال الرمز» أو حاول لاحقاً (خدمة الإرسال قد تكون متوقفة مؤقتاً).');
        html = `
            <div class="acc-title">أكّد إيميلك</div>
            <p class="acc-desc">${esc(note)}</p>
            <input id="accCodeInput" class="acc-input acc-code" dir="ltr" inputmode="numeric" maxlength="6" placeholder="••••••" autocomplete="one-time-code">
            <button class="acc-btn" onclick="confirmAccountCode()">تأكيد</button>
            <div class="acc-row"><button class="acc-link" onclick="resendAccountCode()">إعادة إرسال الرمز</button><button class="acc-link" onclick="accEditing=true;renderAccount()">تغيير الإيميل</button></div>`;
    } else {
        const p = accPrefs();
        html = `
            <div class="acc-title">إيميلك مؤكد</div>
            <p class="acc-desc" dir="ltr" style="text-align:right;">${esc(maskEmail(email))}</p>
            <label class="acc-toggle"><input type="checkbox" ${p.priceAlerts !== false ? 'checked' : ''} onchange="setAccountPref('priceAlerts', this.checked)"><span>أبلغني بالإيميل لما ينزل سعر منتج في مفضلتي</span></label>
            <label class="acc-toggle"><input type="checkbox" ${p.digest !== false ? 'checked' : ''} onchange="setAccountPref('digest', this.checked)"><span>أرسل لي ملخص العروض الأسبوعي</span></label>
            <div class="acc-row"><button class="acc-link" onclick="accEditing=true;renderAccount()">تغيير الإيميل</button><button class="acc-link danger" onclick="removeAccountEmail()">إزالة الإيميل</button></div>`;
    }
    card.innerHTML = html + '<div id="accMsg" class="acc-msg"></div>';
    renderAccountFavs();
    const n = Object.values(typeof notifData !== 'undefined' ? notifData : {}).filter(x => !x.read).length;
    const nb = document.getElementById('accNotifCount');
    if (nb) nb.textContent = n ? n + ' جديد' : '';
}

window.saveAccountEmail = async function() {
    const v = (document.getElementById('accEmailInput').value || '').trim().toLowerCase();
    if (!ACC_EMAIL_RE.test(v) || v.length > 120) return accMsg('اكتب إيميل صحيح.', true);
    try {
        await database.ref('accounts/' + userHash).update({ email: v, reqAt: firebase.database.ServerValue.TIMESTAMP, prefs: accPrefs() });
        try { localStorage.setItem('acc_email', v); } catch (e) {}
        accEditing = false;
        accState = { verified: false, status: '' };
        renderAccount();
        accMsg('تم الحفظ. بنرسل لك رمز التأكيد.', false);
    } catch (e) { console.error(e); accMsg('تعذر الحفظ، حاول مرة أخرى.', true); }
};
window.confirmAccountCode = async function() {
    const c = (document.getElementById('accCodeInput').value || '').trim();
    if (!/^\d{6}$/.test(c)) return accMsg('الرمز 6 أرقام.', true);
    try { await database.ref('accounts/' + userHash + '/codeInput').set(c); accMsg('جاري التحقق...', false); }
    catch (e) { accMsg('تعذر الإرسال.', true); }
};
window.resendAccountCode = async function() {
    try { await database.ref('accounts/' + userHash + '/reqAt').set(firebase.database.ServerValue.TIMESTAMP); accMsg('طلبنا رمز جديد، انتظر دقيقة.', false); }
    catch (e) { accMsg('تعذر الإرسال.', true); }
};
window.setAccountPref = function(key, val) {
    const p = accPrefs(); p[key] = !!val; lsSet('acc_prefs', p);
    database.ref('accounts/' + userHash + '/prefs/' + key).set(!!val).catch(console.error);
};
window.removeAccountEmail = async function() {
    if (!confirm('إزالة الإيميل؟ بتوقف التنبيهات والملخص على الإيميل (تبقى التنبيهات داخل التطبيق).')) return;
    try {
        await database.ref('accounts/' + userHash).remove();
        try { localStorage.removeItem('acc_email'); localStorage.removeItem('acc_prefs'); } catch (e) {}
        accState = { verified: false, status: '' }; accEditing = false;
        renderAccount();
    } catch (e) { accMsg('تعذر الحذف.', true); }
};

// مفضلاتي داخل صفحة الحساب (مع شارة "انخفض السعر")
function renderAccountFavs() {
    const box = document.getElementById('accFavs');
    if (!box) return;
    const items = allDeals.filter(d => userFavorites.has(d.id)).sort((a, b) => (userFavTs[b.id] || 0) - (userFavTs[a.id] || 0));
    document.getElementById('accFavCount').textContent = items.length ? '(' + items.length + ')' : '';
    if (!items.length) { box.innerHTML = '<div class="acc-empty">ما أضفت منتجات للمفضلة بعد. اضغط على القلب في أي منتج.</div>'; return; }
    const num = v => parseFloat(String(v || '').replace(/[^0-9.]/g, '')) || 0;
    box.innerHTML = items.map(d => {
        const prev = num(d.prev_price), cur = num(d.price_now);
        const recent = d.price_changed_at && (Date.now() / 1000 - d.price_changed_at) < 14 * 86400;
        const drop = recent && prev > cur && cur > 0;
        return `<div class="fy-card">${drop ? `<div class="drop-tag"><i class="fa-solid fa-arrow-trend-down"></i> انخفض من ${esc(prev)} إلى ${esc(cur)}</div>` : ''}${createCardHTML(d)}</div>`;
    }).join('');
}
