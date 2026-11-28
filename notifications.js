// =====================================================================
// تنبيهات التطبيق: ردود فريق خصوماتي ونتائج البلاغات
// تُخزَّن في Firebase تحت notifications/<معرّف الجهاز> ويكتبها الأدمن فقط
// =====================================================================
let notifData = {};
let notifFirstLoad = true;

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
        const prev = notifData;
        notifData = snap.exists() ? snap.val() : {};
        const unread = Object.values(notifData).filter(n => !n.read).length;
        const badge = document.getElementById('bellBadge');
        if (badge) { badge.textContent = unread > 9 ? '9+' : unread; badge.style.display = unread ? 'flex' : 'none'; }

        // تنبيه حي لو وصل شي جديد والتطبيق مفتوح
        if (!notifFirstLoad) {
            Object.entries(notifData).forEach(([id, n]) => { if (!prev[id] && !n.read) showNotifToast(n); });
        }
        notifFirstLoad = false;
        if (document.getElementById('notifModal').classList.contains('active')) renderNotifications();
    }, err => console.warn('notifications read failed', err));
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
    if (notifData[id] && !notifData[id].read) database.ref('notifications/' + userHash + '/' + id + '/read').set(true).catch(console.error);
};
window.markAllNotifRead = function() {
    Object.entries(notifData).forEach(([id, n]) => { if (!n.read) database.ref('notifications/' + userHash + '/' + id + '/read').set(true).catch(console.error); });
};
