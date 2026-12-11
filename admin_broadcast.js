// =====================================================================
// تبويب "تنبيه عام": رسالة تظهر لكل من يفتح التطبيق داخل 🔔 (ليست إشعار دفع والتطبيق مقفل).
// metadata/broadcasts/<id> = {title, body, ts, expires_at}  (القراءة عامة، الكتابة للأدمن حسب قواعد Firebase)
// =====================================================================
let bcData = {}, bcListening = false;

function startBroadcastListener() {
    if (bcListening) return;
    bcListening = true;
    database.ref('metadata/broadcasts').on('value', s => { bcData = s.exists() ? s.val() : {}; renderBroadcasts(); },
        e => { bcListening = false; console.warn('broadcasts', e); setErr('bcError', 'تعذر قراءة التنبيهات.'); });
}

function renderBroadcasts() {
    const body = document.getElementById('bcBody');
    if (!body) return;
    const rows = Object.entries(bcData).sort((a, b) => (b[1].ts || 0) - (a[1].ts || 0));
    body.innerHTML = rows.length ? rows.map(([id, n]) => {
        const over = Number(n.expires_at) <= Date.now();
        return `<tr style="${over ? 'opacity:.55;' : ''}">
            <td><b>${esc(n.title)}</b><span class="cell-sub" style="white-space:normal;">${esc(n.body)}</span></td>
            <td>${esc(new Date(n.ts).toLocaleString('ar-SA'))}</td>
            <td>${over ? 'انتهى' : 'ينتهي ' + esc(new Date(n.expires_at).toLocaleString('ar-SA'))}</td>
            <td><button class="action-btn delete-btn" onclick="deleteBroadcast(${attr(id)})" title="حذف"><i class="fa-solid fa-trash"></i></button></td>
        </tr>`;
    }).join('') : '<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:24px;">ما أرسلت تنبيهات.</td></tr>';
}

async function sendBroadcast() {
    const title = document.getElementById('bcTitle').value.trim(), text = document.getElementById('bcText').value.trim();
    const days = Number(document.getElementById('bcDays').value) || 7;
    if (!title || !text) return setErr('bcError', 'اكتب العنوان والرسالة.');
    if (!confirm(`إرسال التنبيه لكل المستخدمين؟\n\n${title}\n${text}`)) return;
    const btn = document.getElementById('bcSendBtn');
    btn.disabled = true;
    setErr('bcError', '');
    try {
        const now = Date.now();
        await database.ref('metadata/broadcasts').push({ title: title, body: text, ts: now, expires_at: now + days * 86400000 });
        document.getElementById('bcTitle').value = '';
        document.getElementById('bcText').value = '';
    } catch (e) { console.error(e); setErr('bcError', 'تعذر الإرسال: ' + (e.message || 'تأكد من تسجيل الدخول.')); }
    finally { btn.disabled = false; }
}

async function deleteBroadcast(id) {
    if (confirm('حذف التنبيه؟ يختفي من عند كل المستخدمين.')) await database.ref('metadata/broadcasts/' + id).remove();
}
