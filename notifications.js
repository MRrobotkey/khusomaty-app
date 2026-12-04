// =====================================================================
// تنبيهات التطبيق: ردود فريق خصوماتي ونتائج البلاغات
// تُخزَّن في Firebase تحت notifications/<معرّف الجهاز> ويكتبها الأدمن فقط
// =====================================================================
let notifData = {};            // تنبيهات هذا الجهاز + التنبيهات العامة (مدمجة)
let ownNotif = {}, broadcastNotif = {};
let notifFirstLoad = true, bcFirstLoad = true;

// التنبيهات العامة (metadata/broadcasts) يشوفها الكل؛ حالة القراءة تُحفظ بالمتصفح لأن المستخدم ما يكتب فيها
function bcReadSet() {
    try { return new Set(JSON.parse(localStorage.getItem('bcRead') || '[]')); } catch (e) { return new Set(); }
}
function bcMarkRead(ids) {
    const set = bcReadSet();
    ids.forEach(id => set.add(id));
    localStorage.setItem('bcRead', JSON.stringify([...set].slice(-100)));
}
function mergeNotifications(toastNew) {
    const prev = notifData, read = bcReadSet(), now = Date.now();
    const bc = {};
    Object.entries(broadcastNotif).forEach(([id, n]) => {
        if (n && Number(n.expires_at) > now) bc['bc_' + id] = { type: 'info', title: n.title, body: n.body, ts: n.ts, read: read.has('bc_' + id), broadcast: true };
    });
    notifData = Object.assign({}, ownNotif, bc);
    const unread = Object.values(notifData).filter(n => !n.read).length;
    const badge = document.getElementById('bellBadge');
    if (badge) { badge.textContent = unread > 9 ? '9+' : unread; badge.style.display = unread ? 'flex' : 'none'; }
    if (toastNew) Object.entries(notifData).forEach(([id, n]) => { if (!prev[id] && !n.read) showNotifToast(n); });
    if (document.getElementById('notifModal').classList.contains('active')) renderNotifications();
}

function notifAgo(ts) {
    if (!ts) return '';
    const d = Math.max(0, Date.now() - Number(ts));
    if (d < 60000) return 'قبل لحظات';
    if (d < 3600000) return 'قبل ' + Math.floor(d / 60000) + ' دقيقة';
    if (d < 86400000) return 'قبل ' + Math.floor(d / 3600000) + ' ساعة';
    return 'قبل ' + Math.floor(d / 86400000) + ' يوم';
}
const NOTIF_ICONS = { reply: 'fa-comment-dots', report: 'fa-flag', info: 'fa-bullhorn', price: 'fa-arrow-trend-down' };

function startNotifications() {
    database.ref('notifications/' + userHash).on('value', snap => {
        ownNotif = snap.exists() ? snap.val() : {};
        mergeNotifications(!notifFirstLoad);      // تنبيه حي لو وصل شي جديد والتطبيق مفتوح
        notifFirstLoad = false;
    }, err => console.warn('notifications read failed', err));
    database.ref('metadata/broadcasts').on('value', snap => {
        broadcastNotif = snap.exists() ? snap.val() : {};
        mergeNotifications(!bcFirstLoad);
        bcFirstLoad = false;
    }, err => console.warn('broadcasts read failed', err));
}

function showNotifToast(n) {
    try {
        if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
            new Notification(n.title || 'تنبيه جديد', { body: String(n.body || '').slice(0, 120) });
        }
    } catch (e) {}
    const t = document.createElement('div');
    t.className = 'notif-toast';
    t.innerHTML = `<b>${esc(n.title || 'تنبيه جديد')}</b><span>${esc(String(n.body || '').slice(0, 90))}</span>`;
    t.onclick = () => { t.remove(); openNotifications(); };
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 6000);
}

function renderNotifications() {
    const list = document.getElementById('notifList');
    const items = Object.entries(notifData).map(([id, n]) => Object.assign({ id: id }, n)).sort((a, b) => (Number(b.ts) || 0) - (Number(a.ts) || 0));
    if (!items.length) {
        list.innerHTML = '<div class="notif-empty"><i class="fa-regular fa-bell"></i><b>ما عندك تنبيهات</b><small>لما نرد على رسالتك أو نراجع بلاغك، يوصلك التنبيه هنا.</small></div>';
        return;
    }
    list.innerHTML = items.map(n => `
        <div class="notif-item ${n.read ? '' : 'unread'}" onclick="markNotifRead(${attr(n.id)}); ${n.productId ? `closeNotifications(); openProductById(${attr(n.productId)})` : ''}">
            <div class="notif-ic"><i class="fa-solid ${NOTIF_ICONS[n.type] || 'fa-bell'}"></i></div>
            <div class="notif-main">
                <div class="notif-title">${esc(n.title)}${n.read ? '' : '<i class="notif-dot"></i>'}</div>
                <div class="notif-body">${esc(n.body)}</div>
                ${n.context ? `<div class="notif-ctx">بخصوص: ${esc(n.context)}</div>` : ''}
                <div class="notif-time">${esc(notifAgo(n.ts))}</div>
            </div>
        </div>`).join('');
}

window.openNotifications = function() {
    if (window.closeProductModal) window.closeProductModal();
    renderNotifications();
    document.getElementById('notifModal').classList.add('active');
};
window.closeNotifications = function() {
    document.getElementById('notifModal').classList.remove('active');
};
window.markNotifRead = function(id) {
    const n = notifData[id];
    if (!n || n.read) return;
    if (n.broadcast) { bcMarkRead([id]); mergeNotifications(false); }
    else database.ref('notifications/' + userHash + '/' + id + '/read').set(true).catch(console.error);
};
window.markAllNotifRead = function() {
    const bcIds = [];
    Object.entries(notifData).forEach(([id, n]) => {
        if (n.read) return;
        if (n.broadcast) bcIds.push(id);
        else database.ref('notifications/' + userHash + '/' + id + '/read').set(true).catch(console.error);
    });
    if (bcIds.length) { bcMarkRead(bcIds); mergeNotifications(false); }
};
