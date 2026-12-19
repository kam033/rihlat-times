// الإشعارات: جرس للمستقبلين (الطلبة والمعلمون والمدارس) وصفحة إرسال للمدير والمشرف والمدرسة.
import { el, esc, api, toast, modal, confirmDialog, fmtDateTime, safeStorage } from './ui.js';

export const KINDS = {
  info: { icon: '📢', name: 'إعلان' },
  reminder: { icon: '⏰', name: 'تذكير' },
  congrats: { icon: '🎉', name: 'تهنئة' },
  urgent: { icon: '⚠️', name: 'عاجل' },
};
const ROLE = { admin: 'مدير النظام', supervisor: 'المشرف', school: 'إدارة المدرسة' };
const store = safeStorage();
const SEEN = 'rihla-notice-toast';
const body2html = (t) => esc(t).replace(/\n/g, '<br>');
const rel = (ms) => {
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return 'الآن';
  if (m < 60) return `قبل ${m} دقيقة`;
  const h = Math.round(m / 60);
  if (h < 24) return `قبل ${h} ساعة`;
  return fmtDateTime(ms);
};

// ---------- الجرس ----------
let poll = null, bellEl = null, uid = 0, last = { items: [], unread: 0 };
export function canReceive(u) { return !!u && !u.guest && !u.preview && ['student', 'grader', 'school'].includes(u.role); }

export function bellButton() {
  return '<button class="bell" type="button" data-x="bell" aria-label="الإشعارات" title="الإشعارات"><span aria-hidden="true">🔔</span><span class="bell-n" hidden></span></button>';
}

function paint() {
  if (!bellEl || !bellEl.isConnected) return;
  const n = bellEl.querySelector('.bell-n');
  n.hidden = !last.unread;
  n.textContent = last.unread > 9 ? '9+' : String(last.unread);
  bellEl.classList.toggle('has', last.unread > 0);
  const en = document.body.classList.contains('lang-en');
  const lbl = en ? (last.unread ? `Notifications (${last.unread} unread)` : 'Notifications') : (last.unread ? `الإشعارات (${last.unread} غير مقروء)` : 'الإشعارات');
  bellEl.setAttribute('aria-label', lbl); bellEl.title = lbl;
}

async function refresh(first) {
  try { last = await api('/api/notices', { noAuthRedirect: true }); } catch { return; }
  paint();
  // بطاقة منبثقة لأحدث إشعار غير مقروء لم يُعرض من قبل
  const top = last.items.find((n) => !n.read);
  const key = SEEN + '-' + uid, seen = +((store && store.getItem(key)) || 0);
  if (top && top.id > seen) {
    if (store) try { store.setItem(key, String(top.id)); } catch { /* تجاهل */ }
    popCard(top, first);
  }
}

function popCard(n) {
  document.querySelectorAll('.npop').forEach((x) => x.remove());
  const k = KINDS[n.kind] || KINDS.info;
  const c = el(`<div class="npop k-${esc(n.kind)}" role="status" aria-live="polite">
    <div class="npop-ic" aria-hidden="true">${k.icon}</div>
    <div class="npop-tx"><small><span>${esc(k.name)}</span> · <span data-noi18n>${esc(n.senderName)}</span></small><b>${esc(n.title)}</b></div>
    <button class="btn sm primary" type="button" data-o>اقرأ</button><button class="npop-x" type="button" aria-label="إغلاق" data-c>×</button></div>`);
  document.body.appendChild(c);
  const close = () => { c.classList.add('out'); setTimeout(() => c.remove(), 300); };
  c.querySelector('[data-c]').onclick = close;
  c.querySelector('[data-o]').onclick = () => { close(); openPanel(n.id); };
  setTimeout(close, 12000);
}

async function markRead(ids) {
  if (!ids.length) return;
  try { await api('/api/notices/read', { method: 'POST', body: { ids } }); } catch { return; }
  last.items.forEach((n) => { if (ids.includes(n.id)) n.read = true; });
  last.unread = last.items.filter((n) => !n.read).length;
  paint();
}

export function openPanel(focusId) {
  document.querySelectorAll('.npop').forEach((x) => x.remove());
  const items = last.items;
  const m = modal(`<div class="npanel"><h3>🔔 الإشعارات</h3>
    ${items.length ? `<div class="nlist">${items.map((n) => {
      const k = KINDS[n.kind] || KINDS.info;
      return `<article class="nitem k-${esc(n.kind)}${n.read ? '' : ' unread'}" data-id="${n.id}">
        <div class="nitem-ic" aria-hidden="true">${k.icon}</div>
        <div class="nitem-b"><div class="nitem-h"><b>${esc(n.title)}</b>${n.read ? '' : '<span class="ndot">جديد</span>'}</div>
        <p>${body2html(n.body)}</p>
        <small><span>${esc(k.name)}</span> · <span data-noi18n>${esc(n.senderName)}</span> (<span>${esc(ROLE[n.senderRole] || '')}</span>) · <span>${esc(rel(n.createdAt))}</span></small></div></article>`;
    }).join('')}</div>` : '<div class="nempty"><div aria-hidden="true">📭</div><p>لا توجد إشعارات بعد.</p></div>'}
    <div class="actions"><button class="btn primary" data-close>إغلاق</button></div></div>`);
  const f = focusId && m.root.querySelector(`[data-id="${focusId}"]`);
  if (f) { f.scrollIntoView({ block: 'center' }); f.classList.add('focus'); }
  markRead(items.filter((n) => !n.read).map((n) => n.id));
}

/** يركّب الجرس في الشريط العلوي ويحدّثه كل دقيقة */
export function mountBell(tb, app) {
  bellEl = tb.querySelector('[data-x=bell]');
  if (!bellEl || !canReceive(app.user)) return;
  if (uid !== app.user.id) { stopBell(); uid = app.user.id; }
  bellEl.onclick = () => openPanel();
  paint();
  const first = !poll;
  refresh(first);
  if (!poll) poll = setInterval(() => { if (document.visibilityState === 'visible' && bellEl && bellEl.isConnected) refresh(false); }, 60000);
}
export function stopBell() { if (poll) clearInterval(poll); poll = null; last = { items: [], unread: 0 }; }

// ---------- صفحة الإرسال (المدير والمشرف والمدرسة) ----------
const TEMPLATES = [
  { kind: 'reminder', title: 'تذكير بموعد الاختبار', body: 'نذكّركم بأن اختبار المرحلة القادمة يبدأ قريبًا. راجعوا الدروس وتدرّبوا في صفحة التدريب قبل الموعد. بالتوفيق!' },
  { kind: 'info', title: 'تدريب الأسبوع', body: 'خصّصوا ١٥ دقيقة يوميًا هذا الأسبوع للتدريب على أسئلة TIMSS، وجرّبوا الاختبار المحاكي في نهاية الأسبوع.' },
  { kind: 'congrats', title: 'تهنئة بالإنجاز', body: 'أحسنتم! نفخر بجهودكم وتقدّمكم في رحلة TIMSS. استمروا على هذا المستوى المتميز.' },
  { kind: 'urgent', title: 'تنبيه مهم', body: '' },
];
const AUD = { students: 'الطلبة', teachers: 'المعلمون والمدارس', all: 'الجميع' };

export async function viewNoticesAdmin(body, app) {
  let d;
  try { d = await api('/api/admin/notices'); } catch (e) { body.innerHTML = `<div class="notice err">${esc(e.message)}</div>`; return; }
  const fixed = d.fixedSchool;
  const schools = [...new Set(d.targets.map((t) => t.school))];
  body.innerHTML = `<div class="nadm">
    <div class="nadm-head"><h2>🔔 الإشعارات</h2><p class="muted">أرسل إعلانًا أو تذكيرًا أو تهنئة إلى الطلبة والمعلمين، واعرف من قرأه.</p></div>
    <div class="nadm-grid">
      <form class="card ncompose" data-r="form" autocomplete="off">
        <h3>✍️ إشعار جديد</h3>
        <div class="ntpl"><span class="small muted">قوالب جاهزة:</span>${TEMPLATES.map((t, i) => `<button type="button" class="chipbtn" data-t="${i}">${KINDS[t.kind].icon} ${esc(t.title)}</button>`).join('')}</div>
        <label class="lbl">النوع</label>
        <div class="seg" data-r="kind">${Object.entries(KINDS).map(([k, v], i) => `<button type="button" data-k="${k}" class="${i === 0 ? 'on' : ''} k-${k}">${v.icon} ${v.name}</button>`).join('')}</div>
        <label class="lbl" for="n-title">العنوان</label>
        <input id="n-title" name="title" maxlength="120" required placeholder="مثال: تذكير باختبار القلعة يوم الأحد">
        <label class="lbl" for="n-body">النص <span class="small muted" data-r="cnt">0 / 2000</span></label>
        <textarea id="n-body" name="body" rows="5" maxlength="2000" required placeholder="اكتب رسالتك هنا…"></textarea>
        <fieldset class="ntarget"><legend>المستلمون</legend>
          <div class="seg" data-r="aud">${Object.entries(AUD).map(([k, v], i) => `<button type="button" data-a="${k}" class="${i === 0 ? 'on' : ''}">${v}</button>`).join('')}</div>
          <div class="nsel">
            <label>الصف<select name="grade"><option value="">كل الصفوف</option><option value="4">الصف الرابع</option><option value="8">الصف الثامن</option></select></label>
            <label>المدرسة<select name="school" ${fixed != null ? 'disabled' : ''}>${fixed != null ? `<option value="${esc(fixed)}">${esc(fixed || '—')}</option>` : `<option value="">كل المدارس</option>${schools.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join('')}`}</select></label>
            <label>الشعبة<select name="section"><option value="">كل الشعب</option></select></label>
          </div>
          <div class="ncount" data-r="count" aria-live="polite">…</div>
        </fieldset>
        <div class="npreview-wrap"><span class="small muted">معاينة كما سيراها المستلم:</span><div data-r="prev"></div></div>
        <div class="actions"><button class="btn primary lg" type="submit" data-r="send">📨 إرسال الإشعار</button></div>
      </form>
      <section class="card nsent"><h3>📬 الإشعارات المرسلة <span class="badge">${d.items.length}</span></h3><div data-r="list"></div></section>
    </div></div>`;
  const f = body.querySelector('[data-r=form]');
  let kind = 'info', aud = 'students', ct = 0;
  const val = () => ({ title: f.title.value, body: f.body.value, kind, audience: aud, grade: f.grade.value, school: fixed != null ? fixed : f.school.value, section: f.section.value });
  function sections() {
    const sc = fixed != null ? fixed : f.school.value, g = f.grade.value, cur = f.section.value;
    const list = [...new Set(d.targets.filter((t) => (!sc || t.school === sc) && (!g || String(t.grade) === g)).map((t) => String(t.section || '')).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar', { numeric: true }));
    f.section.innerHTML = '<option value="">كل الشعب</option>' + list.map((s) => `<option ${s === cur ? 'selected' : ''} value="${esc(s)}">${esc(s)}</option>`).join('');
    f.section.disabled = aud === 'teachers' || !list.length;
    f.grade.disabled = aud === 'teachers';
  }
  async function count() {
    const my = ++ct;
    const box = body.querySelector('[data-r=count]');
    try {
      const v = val(); if (aud === 'teachers') { v.grade = ''; v.section = ''; }
      const r = await api('/api/admin/notices/count', { method: 'POST', body: v });
      if (my !== ct) return;
      const parts = [];
      const en = document.body.classList.contains('lang-en');
      if (r.students) parts.push(en ? `<b>${r.students}</b> student${r.students === 1 ? '' : 's'}` : `<b>${r.students}</b> طالب`);
      if (r.staff) parts.push(en ? `<b>${r.staff}</b> teacher/school account${r.staff === 1 ? '' : 's'}` : `<b>${r.staff}</b> معلم/مدرسة`);
      box.className = 'ncount' + (r.total ? '' : ' none');
      box.innerHTML = r.total ? (en ? `👥 Will reach ${parts.join(' and ')}` : `👥 سيصل إلى ${parts.join(' و')}`) : '⚠️ لا يوجد مستلمون بهذا الاستهداف';
    } catch (e) { box.textContent = e.message; }
  }
  function preview() {
    const v = val(), k = KINDS[kind];
    body.querySelector('[data-r=prev]').innerHTML = `<article class="nitem unread k-${kind}"><div class="nitem-ic" aria-hidden="true">${k.icon}</div><div class="nitem-b"><div class="nitem-h"><b>${esc(v.title || 'عنوان الإشعار')}</b><span class="ndot">جديد</span></div><p>${v.body ? body2html(v.body) : '<span class="muted">نص الإشعار…</span>'}</p><small><span>${k.name}</span> · <span data-noi18n>${esc(app.user.name)}</span> · <span>الآن</span></small></div></article>`;
    body.querySelector('[data-r=cnt]').textContent = `${v.body.length} / 2000`;
  }
  const setKind = (k) => { kind = k; f.querySelectorAll('[data-k]').forEach((b) => b.classList.toggle('on', b.dataset.k === k)); preview(); };
  f.querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => setKind(b.dataset.k)));
  f.querySelectorAll('[data-a]').forEach((b) => (b.onclick = () => { aud = b.dataset.a; f.querySelectorAll('[data-a]').forEach((x) => x.classList.toggle('on', x === b)); sections(); count(); }));
  f.querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => { const t = TEMPLATES[+b.dataset.t]; f.title.value = t.title; f.body.value = t.body; setKind(t.kind); (t.body ? f.title : f.body).focus(); }));
  f.grade.onchange = () => { sections(); count(); };
  if (fixed == null) f.school.onchange = () => { sections(); count(); };
  f.section.onchange = count;
  f.title.oninput = preview; f.body.oninput = preview;
  f.onsubmit = async (e) => {
    e.preventDefault();
    const v = val(); if (aud === 'teachers') { v.grade = ''; v.section = ''; }
    if (!v.title.trim() || !v.body.trim()) { toast('اكتب العنوان والنص.', 'err'); return; }
    const cnt = body.querySelector('[data-r=count]').textContent.replace(/^👥\s*/, '');
    if (!(await confirmDialog(`إرسال «${v.title.trim()}»؟ ${cnt}.`, { ok: 'إرسال' }))) return;
    const btn = body.querySelector('[data-r=send]'); btn.disabled = true;
    try {
      const r = await api('/api/admin/notices', { method: 'POST', body: v });
      toast(`أُرسل الإشعار إلى ${r.recipients} مستلم ✓`, 'ok');
      viewNoticesAdmin(body, app);
    } catch (err) { toast(err.message, 'err'); btn.disabled = false; }
  };
  sections(); preview(); count();
  renderSent(body.querySelector('[data-r=list]'), d, app, () => viewNoticesAdmin(body, app));
}

function renderSent(box, d, app, reload) {
  if (!d.items.length) { box.innerHTML = '<div class="nempty"><div aria-hidden="true">📭</div><p>لم تُرسل إشعارات بعد.</p></div>'; return; }
  box.innerHTML = d.items.map((n) => {
    const k = KINDS[n.kind] || KINDS.info, pct = n.recipients ? Math.round((n.reads / n.recipients) * 100) : 0;
    const tg = [AUD[n.audience] || '', n.grade ? `الصف ${n.grade === '4' ? 'الرابع' : 'الثامن'}` : '', n.school, n.section ? `شعبة ${n.section}` : ''].filter(Boolean);
    return `<article class="nsitem k-${esc(n.kind)}">
      <div class="nsitem-top"><span class="nitem-ic" aria-hidden="true">${k.icon}</span><b>${esc(n.title)}</b><span class="spacer"></span>
      ${n.mine || app.user.role === 'admin' ? `<button class="btn sm danger" type="button" data-del="${n.id}" title="حذف">🗑</button>` : ''}</div>
      <p class="small">${body2html(n.body.length > 220 ? n.body.slice(0, 220) + '…' : n.body)}</p>
      <div class="ntags">${tg.map((t) => `<span class="badge">${esc(t)}</span>`).join('')}</div>
      <div class="nread"><div class="nbar"><i style="width:${pct}%"></i></div><span class="small"><b>${n.reads}</b> من ${n.recipients} قرؤوه (${pct}٪)</span></div>
      <small class="muted"><span data-noi18n>${esc(n.senderName)}</span> · <span>${fmtDateTime(n.createdAt)}</span></small></article>`;
  }).join('');
  box.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => {
    if (!(await confirmDialog('حذف هذا الإشعار؟ سيختفي من عند المستلمين.', { ok: 'حذف', danger: true }))) return;
    try { await api(`/api/admin/notices/${b.dataset.del}`, { method: 'DELETE' }); toast('حُذف الإشعار', 'ok'); reload(); } catch (e) { toast(e.message, 'err'); }
  }));
}
