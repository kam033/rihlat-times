// لوحة الإدارة والتصحيح — رحلات TIMSS (الصفان الرابع والثامن، الرياضيات والعلوم)
import { el, esc, api, toast, modal, confirmDialog, promptDialog, fmtDateTime, fmtPct, loadScript, LIBS, safeStorage, S, LOC } from './ui.js';
import { Board } from './board.js';
import { showInk } from './ink.js';
import { viewNoticesAdmin } from './notices.js';
import { viewMagazine } from './posters.js';
import { renderQuestion, procBadge, fmtMs } from './qrender.js';
import { officialCard } from './resources.js';

const TABS = [
  ['home', 'الرئيسية', ['admin', 'grader', 'supervisor', 'school']],
  ['content', 'بنك الأسئلة', ['admin', 'supervisor']], ['stages', 'الرحلات والمواعيد', ['admin']], ['users', 'المستخدمون', ['admin']],
  ['grading', 'التصحيح', ['admin', 'grader']], ['tests', 'اختباراتي', ['admin', 'grader']], ['ranking', 'الترتيب والنتائج', ['admin', 'supervisor', 'school']], ['insights', 'تحليل الإتقان', ['admin', 'supervisor', 'school']],
  ['notices', 'الإشعارات', ['admin', 'supervisor', 'school']],
  ['posters', 'المجلة الإثرائية', ['admin', 'supervisor', 'grader', 'school']],
  ['pages', 'ملخصات الكتب', ['admin', 'supervisor', 'grader', 'school']],
  ['settings', 'الإعدادات', ['admin']],
];
const store = safeStorage();
const ROLE_TITLE = { admin: 'مدير النظام', grader: 'المعلم', supervisor: 'المديرية والمشرف', school: 'المدرسة' };
const JK = S.ACTIVE; // الرحلات المفعّلة فقط (TIMSS)
const jLabel = (j) => `${S.JOURNEYS[j].name} — ${S.GRADES[S.JOURNEYS[j].grade]}`;
let curJ = (store && store.getItem('rihla-admin-j')) || 'math8';
if (!S.JOURNEYS[curJ]) curJ = 'math8';
const setJ = (j) => { curJ = j; if (store) try { store.setItem('rihla-admin-j', j); } catch { /* تجاهل */ } };
const jPicker = (counts) => `<div class="journey-tabs">${JK.map((j) => `<a href="#" data-j="${j}" class="${j === curJ ? 'active' : ''}">${{ math: '📐', sci: '🔬', read: '📖', pisa: '🌍', icils: '💻' }[S.JOURNEYS[j].subject] || '📘'} ${esc(jLabel(j))}${counts ? ` <span class="badge">${counts[j].published}/${counts[j].total}</span>` : ''}</a>`).join('')}</div>`;
const bindPicker = (root, cb) => root.querySelectorAll('[data-j]').forEach((a) => (a.onclick = (e) => { e.preventDefault(); setJ(a.dataset.j); cb(); }));

export async function viewAdmin(root, app, tab) {
  const allowed = TABS.filter((t) => t[2].includes(app.user.role));
  if (!allowed.find((t) => t[0] === tab)) tab = allowed[0][0];
  root.innerHTML = '';
  const ICON = { tests: '📝', home: '🏠', content: '📚', stages: '🗓️', users: '👥', grading: '✍️', ranking: '🏆', insights: '📊', notices: '🔔', posters: '📰', pages: '📚', settings: '⚙️' };
  const page = el(`<div class="adm-shell"><aside class="adm-side" aria-label="قائمة الإدارة"><div class="adm-brand">📖 <b>لوحة ${ROLE_TITLE[app.user.role] || 'الإدارة'}</b></div><nav>${allowed.map(([k, n]) => `<a href="#/admin/${k}" class="${k === tab ? 'active' : ''}"><span aria-hidden="true">${ICON[k] || '•'}</span>${n}</a>`).join('')}</nav></aside><div class="adm-main" data-r="body"><p class="muted">جارٍ التحميل…</p></div></div>`);
  root.appendChild(page);
  const body = page.querySelector('[data-r=body]');
  return ({ tests: vTests, home: vHome, settings: vSettings, stages: vStages, content: vContent, users: vUsers, grading: vGrading, ranking: vRanking, insights: vInsights, notices: viewNoticesAdmin, pages: async (b, a) => (await import('./pages.js')).adminPages(b, a), posters: viewMagazine })[tab](body, app);
}

// ======================= الإعدادات =======================
async function vSettings(body, app) {
  const o = await api('/api/admin/overview');
  const s = o.settings;
  const started = JK.some((j) => o.stages[j].castle.openAt && o.serverNow >= o.stages[j].castle.openAt);
  body.innerHTML = `<div class="grid2">
    <form class="card stack"><h2>بيانات المسابقة</h2>
      <label class="field"><span>اسم المسابقة</span><input type="text" name="competitionName" value="${esc(s.competitionName)}" required></label>
      <label class="field"><span>الجهة (تظهر في الشهادات عند عدم تحديد مدرسة الطالب)</span><input type="text" name="schoolName" value="${esc(s.schoolName)}"></label>
      <label class="field"><span>عبارة الرخصة والشهادة</span><input type="text" name="licensePhrase" value="${esc(s.licensePhrase)}"></label>
      <div><button class="btn primary">حفظ</button></div></form>
    <form class="card stack"><h2>لوحة المراكز</h2>
      <label class="check"><input type="checkbox" name="rankingApproved" ${s.rankingApproved ? 'checked' : ''}> اعتماد الترتيب النهائي (بعد اكتمال التصحيح)</label>
      <label class="check"><input type="checkbox" name="leaderboardPublished" ${s.leaderboardPublished ? 'checked' : ''}> نشر لوحة المراكز للطلبة</label>
      <label class="field"><span>عرض الأسماء للطلبة</span><select name="nameMode"><option value="full" ${s.nameMode === 'full' ? 'selected' : ''}>الاسم كاملًا</option><option value="short" ${s.nameMode === 'short' ? 'selected' : ''}>الاسم المختصر</option></select></label>
      <label class="field"><span>معيار فصل التعادل (يُعلَن قبل بدء المسابقة)</span><select name="tieBreak" ${started ? 'disabled' : ''}>
        <option value="shared" ${s.tieBreak === 'shared' ? 'selected' : ''}>الاشتراك في المركز (افتراضي)</option>
        <option value="earlier_submit" ${s.tieBreak === 'earlier_submit' ? 'selected' : ''}>الأسبق في تسليم الاختبار النهائي</option>
        <option value="shorter_time" ${s.tieBreak === 'shorter_time' ? 'selected' : ''}>الأقصر في مدة حل الاختبار النهائي</option></select></label>
      ${started ? '<p class="small muted">بدأت المسابقة؛ لا يمكن تغيير معيار فصل التعادل الآن.</p>' : ''}
      <div><button class="btn primary">حفظ</button></div></form></div>`;
  body.querySelectorAll('form').forEach((f) => (f.onsubmit = async (e) => {
    e.preventDefault();
    const d = {};
    f.querySelectorAll('[name]').forEach((i) => { if (!i.disabled) d[i.name] = i.type === 'checkbox' ? i.checked : i.value; });
    try { await api('/api/admin/settings', { method: 'PUT', body: d }); toast('حُفظت الإعدادات', 'ok'); app.refreshInfo(); } catch (err) { toast(err.message, 'err'); }
  }));
}

// ======================= الرحلات والمواعيد =======================
async function vStages(body) {
  const o = await api('/api/admin/overview');
  const c = o.counts[curJ];
  const stageForm = (k, cfg) => {
    const pool = k === 'castle' ? Object.entries(S.JOURNEYS[curJ].tracks).map(([d, n]) => `${n}: ${(c.domains[d] || {}).published || 0}`).join(' · ') : `كل المجالات: ${c.published}`;
    const warn = k === 'castle' ? Object.keys(S.JOURNEYS[curJ].tracks).some((d) => ((c.domains[d] || {}).published || 0) < cfg.count) : c.published < cfg.count;
    return `<form class="card stack" data-k="${k}"><h2>${S.STAGES[k].order}. ${S.STAGES[k].name}</h2>
      <p class="small muted">${k === 'castle' ? 'تُسحب الأسئلة من مجال المسار الذي اختاره الطالب.' : 'تُسحب الأسئلة موزّعة بالتساوي على كل المجالات، مع تجنّب ما رآه الطالب.'}<br>الأسئلة المنشورة — ${esc(pool)}</p>
      ${warn ? '<div class="notice warn small">بعض المجالات فيها أسئلة أقل من العدد المطلوب؛ سيُسحب المتاح فقط.</div>' : ''}
      <label class="field"><span>موعد الفتح</span><input type="datetime-local" name="openAt" value="${S.utcToOmanLocal(cfg.openAt)}"></label>
      <label class="field"><span>موعد الإغلاق</span><input type="datetime-local" name="closeAt" value="${S.utcToOmanLocal(cfg.closeAt)}"></label>
      <div class="grid2" style="grid-template-columns:1fr 1fr;gap:8px">
        <label class="field"><span>عدد الأسئلة</span><input type="number" name="count" min="1" value="${cfg.count}"></label>
        <label class="field"><span>المدة (دقيقة)</span><input type="number" name="durationMin" min="0" value="${cfg.durationMin}"></label>
        <label class="field"><span>حد النجاح ٪</span><input type="number" name="passPercent" min="0" max="100" step="0.5" value="${cfg.passPercent}"></label>
        <label class="field"><span>المحاولات</span><input type="number" name="maxAttempts" min="1" value="${cfg.maxAttempts}"></label>
      </div>
      <label class="field"><span>نشر النتيجة والتغذية الراجعة</span><select name="feedbackMode">
        <option value="immediate" ${cfg.feedbackMode === 'immediate' ? 'selected' : ''}>فور انتهاء الطالب</option>
        <option value="after_close" ${cfg.feedbackMode === 'after_close' ? 'selected' : ''}>بعد إغلاق الاختبار لجميع الطلبة</option>
        <option value="at_time" ${cfg.feedbackMode === 'at_time' ? 'selected' : ''}>في موعد محدد</option></select></label>
      <label class="field" data-at><span>موعد النشر</span><input type="datetime-local" name="feedbackAt" value="${S.utcToOmanLocal(cfg.feedbackAt)}"></label>
      <div class="row"><button class="btn primary">حفظ</button><button type="button" class="btn" data-rel>انشر النتائج الآن</button></div></form>`;
  };
  body.innerHTML = `${jPicker(o.counts)}
    <p class="muted">المواعيد بتوقيت سلطنة عُمان. يُحسب المؤقت من وقت بدء المحاولة، وإذا حلّ موعد الإغلاق قبل انتهاء مؤقت الطالب سُلِّمت إجاباته المحفوظة عند الإغلاق.</p>
    <div class="grid3">${['castle', 'ship', 'khanjar'].map((k) => stageForm(k, o.stages[curJ][k])).join('')}</div>
    <div class="row" style="margin-top:12px"><button class="btn" data-x="copy">تطبيق إعدادات ${esc(jLabel(curJ))} على كل الرحلات</button></div>`;
  bindPicker(body, () => vStages(body));
  body.querySelectorAll('form').forEach((f) => {
    const k = f.dataset.k;
    const sync = () => f.querySelector('[data-at]').classList.toggle('hidden', f.feedbackMode.value !== 'at_time');
    f.feedbackMode.onchange = sync; sync();
    f.onsubmit = async (e) => {
      e.preventDefault();
      const d = { openAt: S.omanLocalToUtc(f.openAt.value), closeAt: S.omanLocalToUtc(f.closeAt.value), feedbackAt: S.omanLocalToUtc(f.feedbackAt.value), count: +f.count.value, durationMin: +f.durationMin.value, passPercent: +f.passPercent.value, maxAttempts: +f.maxAttempts.value, feedbackMode: f.feedbackMode.value };
      try { await api(`/api/admin/stages/${curJ}/${k}`, { method: 'PUT', body: d }); toast(`حُفظت إعدادات ${S.STAGES[k].name}`, 'ok'); } catch (err) { toast(err.message, 'err'); }
    };
    f.querySelector('[data-rel]').onclick = async () => {
      if (!(await confirmDialog(`نشر نتائج ${S.STAGES[k].name} (${jLabel(curJ)}) الآن؟`, { ok: 'انشر الآن' }))) return;
      try { await api(`/api/admin/stages/${curJ}/${k}/release-now`, { method: 'POST' }); toast('نُشرت النتائج', 'ok'); vStages(body); } catch (err) { toast(err.message, 'err'); }
    };
  });
  body.querySelector('[data-x=copy]').onclick = async () => {
    if (!(await confirmDialog('نسخ مواعيد وإعدادات هذه الرحلة إلى الرحلات الأربع؟', { ok: 'نسخ' }))) return;
    await api(`/api/admin/stages/${curJ}/copy-all`, { method: 'POST' }); toast('طُبّقت الإعدادات على كل الرحلات', 'ok');
  };
}

// ======================= بنك الأسئلة =======================
const PART_TEMPLATES = {
  choice: { type: 'choice', q: '', opts: ['', '', '', ''], a: 0, pts: 1 },
  multi: { type: 'multi', q: '', opts: ['', '', '', ''], a: [0, 1], pts: 1 },
  num: { type: 'num', q: '', label: 'الناتج =', unit: '', a: [0], tol: 0, pts: 1 },
  nums: { type: 'nums', q: '', rows: [{ l: 'القيمة الأولى', a: 0, tol: 0 }], pts: 1 },
  short: { type: 'short', q: '', acc: ['كلمة1', 'كلمة2'], n: 1, model: '', pts: 1 },
  open: { type: 'open', q: '', model: '', pts: 2 },
  draw: { type: 'draw', q: '', model: '', pts: 2 },
  match: { type: 'match', q: '', opts: ['الخيار 1', 'الخيار 2'], rows: [{ l: 'العنصر 1', a: 0 }, { l: 'العنصر 2', a: 1 }], pts: 2 },
  grid: { type: 'grid', q: '', cols: ['العمود 1', 'العمود 2'], rows: ['الصف 1', 'الصف 2'], a: [[1, 0], [0, 1]], pts: 2 },
  tf: { type: 'tf', q: '', a: true, pts: 1 },
  cloze: { type: 'cloze', q: '', text: 'الماء يغلي عند {{0}} درجة سيليزية، ويتجمّد عند {{1}}، ويُسمّى تحوّله إلى بخار {{2}}.', slots: [{ t: 'sel', opts: ['50', '100', '200'], a: 1 }, { t: 'num', a: 0 }, { t: 'txt', acc: ['التبخر', 'تبخر', 'evaporation'] }], pts: 3 },
  // ---- محاكاة تفاعلية (نمط eTIMSS) ----
  clock: { type: 'clock', q: '', step: 5, a: '7:35', pts: 1 },
  numline: { type: 'numline', q: '', min: 0, max: 1, major: 0.25, snap: 0.25, look: 'line', unit: '', hide: false, a: 0.75, pts: 1 },
  point: { type: 'point', q: '', xmin: -5, xmax: 5, ymin: -5, ymax: 5, n: 1, names: ['B'], fixed: [{ x: 1, y: 1, l: 'A' }], line: false, a: { pts: [[2, 3]] }, pts: 1 },
  order: { type: 'order', q: '', items: ['الثاني', 'الأول', 'الثالث'], ends: ['الأصغر', 'الأكبر'], dir: 'h', a: [1, 0, 2], pts: 1 },
  classify: { type: 'classify', q: '', items: ['عنصر 1', 'عنصر 2', 'عنصر 3', 'عنصر 4'], bins: ['المجموعة أ', 'المجموعة ب'], a: [0, 1, 0, 1], pts: 2 },
  bars: { type: 'bars', q: '', cats: ['أ', 'ب', 'ج'], max: 10, step: 1, ylabel: 'العدد', given: [5, null, null], a: [5, 3, 8], pts: 2 },
  circuit: { type: 'circuit', q: '', comps: [{ id: 'B', kind: 'battery', V: 3, x: 15, y: 50, l: 'بطارية' }, { id: 'S', kind: 'switch', x: 50, y: 20, l: 'مفتاح' }, { id: 'L1', kind: 'bulb', R: 6, x: 80, y: 50, l: 'مصباح' }], meters: false, a: { conds: [{ sw: { S: 1 }, lit: ['L1'] }, { sw: { S: 0 }, dark: ['L1'] }] }, pts: 1 },
  hotspot: { type: 'hotspot', q: 'اضغط على الدائرة الحمراء.', vb: '0 0 400 200', art: '<circle cx="100" cy="100" r="50" fill="#ef4444"/><circle cx="300" cy="100" r="50" fill="#3b82f6"/>', spots: [{ d: 'M50 100 A50 50 0 1 0 150 100 A50 50 0 1 0 50 100 Z', l: 'الأحمر' }, { d: 'M250 100 A50 50 0 1 0 350 100 A50 50 0 1 0 250 100 Z', l: 'الأزرق' }], multi: false, a: [0], pts: 1 },
  shape: { type: 'shape', q: 'كوّن مستطيلًا مساحته 12 سم².', gw: 10, gh: 8, n: 4, unit: 'سم', start: [[2, 2], [4, 2], [4, 4], [2, 4]], a: { kind: 'rect', area: 12 }, pts: 1 },
  tiles: { type: 'tiles', q: 'غطِّ الشكل بالبلاطات.', gw: 8, gh: 6, target: [[0, 0], [1, 0], [2, 0], [3, 0], [0, 1], [1, 1], [2, 1], [3, 1]], tiles: [{ w: 2, h: 1, n: 4 }], sol: [{ t: 0, x: 0, y: 0 }, { t: 0, x: 2, y: 0 }, { t: 0, x: 0, y: 1 }, { t: 0, x: 2, y: 1 }], pts: 1 },
  experiment: { type: 'experiment', q: 'صمّم تجربة عادلة لمعرفة أثر كمية الماء في نمو النبتة.', lab: 'plant', n: 2, days: 14, vars: [{ k: 'water', l: 'الماء يوميًا', u: 'مل', opts: [0, 100, 300, 600], def: 100 }, { k: 'fert', l: 'السماد', u: 'مل', opts: [10, 20], def: 10 }], a: { vary: 'water' }, pts: 1 },
  balance: { type: 'balance', q: '', object: '🍎', objMass: 150, showMass: false, tilt: true, weights: [{ m: 100, n: 1 }, { m: 50, n: 2 }, { m: 10, n: 5 }], unit: 'غ', a: 150, pts: 1 },
};
let bankFilter = { domain: '', cog: '', status: '', text: '' };

async function vContent(body) {
  const o = await api('/api/admin/overview');
  const list = await api(`/api/admin/questions?journey=${curJ}`);
  const c = o.counts[curJ], file = o.files.find((f) => f.slot === curJ);
  const J = S.JOURNEYS[curJ];
  body.innerHTML = `${jPicker(o.counts)}
    <div class="grid3">
      <div class="card tight"><b>${esc(jLabel(curJ))}</b><div class="small muted" style="margin:4px 0">${c.total} سؤال · ${c.published} منشور · <span style="color:var(--warn)">${c.flagged} تحتاج مراجعة</span></div>
        <div class="small">${Object.entries(J.tracks).map(([d, n]) => `${esc(n)}: <b>${(c.domains[d] || {}).published || 0}</b>/${(c.domains[d] || {}).total || 0}`).join(' · ')}</div>
        <div class="row" style="margin-top:8px"><button class="btn sm green" data-x="pubready">نشر كل الأسئلة الجاهزة</button><button class="btn sm primary" data-x="new">+ سؤال جديد</button></div></div>
      <div class="card tight"><b>الملف المرجعي (اختياري)</b><div class="small muted" style="margin:4px 0">${file ? `📄 ${esc(file.filename)} · ${(file.size / 1048576).toFixed(1)} م.ب` : 'يظهر للطالب في تبويب «الملف» أثناء الاختبار، مع إمكانية القص إلى السبورة (مثل المادة الإثرائية).'}</div>
        <div class="row"><label class="btn sm">${file ? 'استبدال' : 'رفع PDF'}<input type="file" accept="application/pdf" hidden data-x="pdf"></label>${file ? '<button class="btn sm danger" data-x="pdfdel">إزالة</button>' : ''}</div></div>
      <div class="card tight"><b>📺 فيديوهات المراجعة لكل مجال</b><div class="small muted" style="margin:4px 0">تظهر للطالب في صفحة «فيديوهات المراجعة»، وتُقترح عليه تلقائيًا في نتيجته عند المجالات التي يحتاج فيها إلى مراجعة.</div>
        <div class="row"><button class="btn sm sea" data-x="videos">إدارة الفيديوهات</button></div></div>
    </div>
    <p class="small muted" style="margin-top:8px">المصدر: المفردات الاختبارية التفاعلية (TIMSS) — وزارة التعليم. الأسئلة المعلَّمة «تحتاج مراجعة» كانت تعتمد على رسوم أو تفاعلات خاصة في الصفحة الأصلية؛ أكمل شكلها برفع صورة ثم انشرها.</p>
    <div class="row" style="margin:14px 0 8px">
      <select data-f="domain"><option value="">كل المجالات</option>${Object.entries(J.tracks).map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join('')}</select>
      <select data-f="cog"><option value="">كل المجالات المعرفية</option>${Object.entries(S.COG).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select>
      <select data-f="status"><option value="">كل الحالات</option><option value="pub">منشور</option><option value="draft">مسودة</option><option value="flag">تحتاج مراجعة</option></select>
      <input type="text" data-f="text" placeholder="بحث في نص السؤال…" style="max-width:260px">
      <span class="small muted" data-r="count"></span>
    </div>
    <div class="stack" data-r="list"></div>`;
  bindPicker(body, () => vContent(body));
  const F = (n) => body.querySelector(`[data-f="${n}"]`);
  Object.entries(bankFilter).forEach(([k, v]) => { if (F(k)) F(k).value = v; });
  const strip = (h) => String(h || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const draw = () => {
    bankFilter = { domain: F('domain').value, cog: F('cog').value, status: F('status').value, text: F('text').value.trim() };
    const rows = list.filter((x) => (!bankFilter.domain || x.domain === bankFilter.domain) && (!bankFilter.cog || x.cog === bankFilter.cog)
      && (!bankFilter.status || (bankFilter.status === 'pub' ? x.published : bankFilter.status === 'draft' ? !x.published : (x.issues || []).length))
      && (!bankFilter.text || strip(x.stem).includes(bankFilter.text) || strip(x.enStem).toLowerCase().includes(bankFilter.text.toLowerCase())));
    body.querySelector('[data-r=count]').textContent = `${rows.length} سؤال`;
    body.querySelector('[data-r=list]').innerHTML = rows.slice(0, 300).map((x) => `<div class="qbank-item ${(x.issues || []).length ? 'flag' : ''}" data-id="${x.id}">
      <span class="badge ${x.published ? 'green' : ''}">${x.published ? 'منشور' : 'مسودة'}</span>
      <span class="t">${esc(strip(x.enStem || x.stem).slice(0, 160) || '(بلا نص)')}</span>
      <span class="row" style="gap:4px"><span class="badge sea">${esc(J.tracks[x.domain] || x.domain)}</span>${x.cog ? `<span class="badge">${S.COG[x.cog]}</span>` : ''}<span class="badge">${x.parts.map((p) => S.PTYPES[p.type]).filter((v, i, a) => a.indexOf(v) === i).join('، ')}</span>${(x.issues || []).length ? '<span class="badge gold">تحتاج مراجعة</span>' : ''}</span></div>`).join('') || '<p class="muted">لا نتائج.</p>';
    body.querySelectorAll('[data-id]').forEach((it) => (it.onclick = () => editQuestion(list.find((x) => x.id === +it.dataset.id), () => vContent(body))));
  };
  ['domain', 'cog', 'status'].forEach((n) => (F(n).onchange = draw));
  F('text').oninput = draw;
  draw();
  body.querySelector('[data-x=new]').onclick = () => editQuestion({ journey: curJ, domain: Object.keys(J.tracks)[0], cog: 'k', diff: '', topic: '', stem: '', fig: '', explanation: '', parts: [PART_TEMPLATES.choice], issues: [], published: false }, () => vContent(body));
  body.querySelector('[data-x=videos]').onclick = () => editVideos(curJ);
  body.querySelector('[data-x=pubready]').onclick = async () => {
    if (!(await confirmDialog('نشر كل أسئلة هذه الرحلة التي لا تحمل ملاحظات مراجعة؟', { ok: 'انشر' }))) return;
    const r = await api('/api/admin/questions/publish-ready', { method: 'POST', body: { journey: curJ } });
    toast(`نُشر ${r.published} سؤالًا`, 'ok'); vContent(body);
  };
  body.querySelector('[data-x=pdf]').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { toast('جارٍ رفع الملف…'); await api(`/api/admin/files/${curJ}`, { method: 'POST', raw: true, body: f, headers: { 'Content-Type': 'application/pdf', 'X-Filename': encodeURIComponent(f.name) } }); toast('رُفع الملف', 'ok'); vContent(body); } catch (err) { toast(err.message, 'err'); }
  };
  const pd = body.querySelector('[data-x=pdfdel]');
  if (pd) pd.onclick = async () => { await api(`/api/admin/files/${curJ}`, { method: 'DELETE' }); vContent(body); };
}

async function editVideos(j) {
  const J = S.JOURNEYS[j];
  const cur = await api('/api/videos/' + j);
  const row = (v = {}) => `<div class="vrow"><input type="text" data-k="title" placeholder="عنوان الفيديو (مثل: جمع الكسور)" value="${esc(v.title || '')}"><input type="text" data-k="url" dir="ltr" placeholder="https://www.youtube.com/watch?v=..." value="${esc(v.url || '')}"><button type="button" class="btn sm danger" data-del>حذف</button></div>`;
  const m = modal(`<h3>📺 فيديوهات المراجعة — ${esc(jLabel(j))}</h3>
    <p class="small muted">أضف لكل مجال روابط يوتيوب أو Google Drive (اجعل ملف Drive «متاحًا لكل من لديه الرابط»). تظهر للطالب في أي وقت، وتُقترح عليه في نتيجته عند ضعف أدائه في المجال.</p>
    <div class="stack">${Object.entries(J.tracks).map(([k, n]) => `<div class="card tight" data-dom="${k}"><div class="row"><b>${esc(n)}</b><span class="spacer"></span><button type="button" class="btn sm" data-add>+ فيديو</button></div>
      <div data-list style="margin-top:8px">${(cur[k] || []).map(row).join('')}</div></div>`).join('')}</div>
    <div class="actions"><button class="btn" data-close>إلغاء</button><button class="btn primary" data-save>حفظ</button></div>`, { wide: true });
  const bindDel = () => m.root.querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => b.closest('.vrow').remove()));
  m.root.querySelectorAll('[data-add]').forEach((b) => (b.onclick = () => { b.closest('[data-dom]').querySelector('[data-list]').insertAdjacentHTML('beforeend', row()); bindDel(); }));
  bindDel();
  m.root.querySelector('[data-save]').onclick = async () => {
    const out = {};
    for (const box of m.root.querySelectorAll('[data-dom]')) {
      out[box.dataset.dom] = [...box.querySelectorAll('.vrow')].map((r) => ({ title: r.querySelector('[data-k=title]').value, url: r.querySelector('[data-k=url]').value.trim() })).filter((v) => v.url);
      for (const v of out[box.dataset.dom]) if (!S.videoEmbed(v.url)) return toast(`رابط غير صالح: ${v.url}. يُقبل يوتيوب أو Google Drive.`, 'err');
    }
    try { await api('/api/admin/videos/' + j, { method: 'PUT', body: out }); toast('حُفظت الفيديوهات', 'ok'); m.close(); } catch (e) { toast(e.message, 'err'); }
  };
}

function editQuestion(q, onSaved) {
  const J = S.JOURNEYS[q.journey];
  const m = modal(`<div class="row"><h3 style="margin:0">${q.id ? `تعديل السؤال #${q.id} (النسخة ${q.version})` : 'سؤال جديد'}</h3><span class="spacer"></span><span class="badge">${esc(jLabel(q.journey))}</span></div>
    ${q.source ? `<p class="small muted">المصدر: ${esc(q.source.bank)} — السؤال ${q.source.n}</p>` : ''}
    ${(q.issues || []).length ? `<div class="notice warn"><b>ملاحظات المراجعة:</b><ul>${q.issues.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><label class="check"><input type="checkbox" data-f="resolved"> تمت المراجعة وأكملت السؤال (إزالة الملاحظات)</label></div>` : ''}
    <div class="grid2" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:start">
      <form class="stack" data-r="form">
        <div class="grid2" style="grid-template-columns:repeat(3,1fr);gap:8px">
          <label class="field"><span>مجال المحتوى</span><select name="domain">${Object.entries(J.tracks).map(([k, n]) => `<option value="${k}" ${q.domain === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
          <label class="field"><span>المجال المعرفي</span><select name="cog"><option value=""></option>${Object.entries(S.COG).map(([k, n]) => `<option value="${k}" ${q.cog === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
          <label class="field"><span>الصعوبة</span><select name="diff"><option value=""></option>${Object.entries(S.DIFF).map(([k, n]) => `<option value="${k}" ${q.diff === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        </div>
        <label class="field"><span>الموضوع</span><input type="text" name="topic" value="${esc(q.topic || '')}"></label>
        <label class="field"><span>نص السؤال (HTML)</span><textarea name="stem" rows="4">${esc(q.stem || '')}</textarea></label>
        <label class="field"><span>الشكل (HTML) <label class="btn sm" style="margin-inline-start:8px">رفع صورة للشكل<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden data-x="img"></label></span><textarea name="fig" rows="3">${esc(q.fig || '')}</textarea></label>
        <label class="field"><span>الشرح (يظهر بعد النشر)</span><textarea name="explanation" rows="2">${esc(q.explanation || '')}</textarea></label>
        <label class="field"><span>رابط فيديو شرح السؤال (يوتيوب أو Google Drive) — يظهر للطالب بعد نشر النتيجة فقط</span><input type="text" name="video" dir="ltr" placeholder="https://www.youtube.com/watch?v=..." value="${esc(q.video || '')}"></label>
        <div class="field"><span>🎥 فيديو مولّد للصورة (MP4 أو WEBM من أداة توليد فيديو بالذكاء الاصطناعي) <label class="btn sm" style="margin-inline-start:8px">رفع فيديو<input type="file" accept="video/mp4,video/webm" hidden data-x="fvid"></label></span>
          <div data-r="fvidbox" class="small muted">لا يوجد فيديو.</div>
          <label class="check small"><input type="checkbox" name="figVideoDuring" ${q.figVideo && q.figVideo.during ? 'checked' : ''}> يظهر أثناء الاختبار أيضًا (وإلا فبعد النتيجة فقط). راجع الفيديو أولًا: ألا يكشف الإجابة، وألا يشوّه الكتابة أو المحتوى العلمي.</label></div>
        <label class="field"><span>الأجزاء (JSON) <select data-x="tpl" style="width:auto;margin-inline-start:8px"><option value="">+ إضافة جزء…</option>${Object.entries(S.PTYPES).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></span>
          <textarea name="parts" class="jsonedit" spellcheck="false">${esc(JSON.stringify(q.parts || [], null, 2))}</textarea></label>
        <p class="small muted">في الاختيار: <code>a</code> رقم الخيار الصحيح بدءًا من 0. في التوصيل: لكل صف <code>a</code> رقم الخيار المطابق. في العددي: <code>a</code> قائمة بالقيم المقبولة و<code>tol</code> هامش التقريب. في القصيرة: <code>acc</code> كلمات مقبولة (تُحال غير المطابقة إلى المصحح).</p>
        <label class="check"><input type="checkbox" name="published" ${q.published ? 'checked' : ''}> منشور (يدخل في سحب الأسئلة)</label>
      </form>
      <div class="stack"><div class="row"><b>معاينة</b><label class="check small"><input type="checkbox" data-x="reveal"> إظهار المفتاح</label><button type="button" class="btn sm" data-x="refresh">تحديث</button></div><div class="preview-pane" data-r="preview"></div></div>
    </div>
    <div class="actions">${q.id ? '<button class="btn danger" data-x="del">حذف</button><button class="btn" data-x="dup">نسخ كسؤال جديد</button>' : ''}<span class="spacer"></span><button class="btn" data-close>إغلاق</button><button class="btn primary" data-x="save">حفظ</button></div>`, { wide: true });
  const f = m.root.querySelector('[data-r=form]');
  // الفيديو المولّد للصورة
  let figVideo = q.figVideo && q.figVideo.url ? q.figVideo.url : null;
  const fvBox = m.root.querySelector('[data-r=fvidbox]');
  const drawFv = () => {
    if (!figVideo) { fvBox.innerHTML = 'لا يوجد فيديو.'; return; }
    fvBox.innerHTML = `<video src="${esc(figVideo)}" controls muted loop playsinline style="width:100%;max-height:220px;border-radius:8px;background:#000"></video><button type="button" class="btn sm danger" data-x="fvdel">إزالة الفيديو</button>`;
    fvBox.querySelector('[data-x=fvdel]').onclick = () => { figVideo = null; drawFv(); };
  };
  drawFv();
  m.root.querySelector('[data-x=fvid]').onchange = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    if (file.size > 60 * 1024 * 1024) return toast('الفيديو أكبر من 60 ميغابايت', 'err');
    try { toast('جارٍ رفع الفيديو…', 'ok'); const r = await api('/api/admin/media-video', { method: 'POST', raw: true, body: file, headers: { 'Content-Type': file.type } }); figVideo = r.url; drawFv(); toast('رُفع الفيديو. احفظ السؤال لربطه.', 'ok'); }
    catch (err) { toast(err.message, 'err'); }
  };
  const collect = () => {
    let parts;
    try { parts = JSON.parse(f.parts.value); } catch (e) { throw new Error('صيغة JSON للأجزاء غير صحيحة: ' + e.message); }
    const resolved = m.root.querySelector('[data-f=resolved]');
    return { journey: q.journey, domain: f.domain.value, cog: f.cog.value, diff: f.diff.value, topic: f.topic.value, stem: f.stem.value, fig: f.fig.value, explanation: f.explanation.value, video: f.video.value.trim(), figVideo: figVideo ? { url: figVideo, during: f.figVideoDuring.checked } : null, parts, source: q.source, issues: resolved && resolved.checked ? [] : q.issues || [], published: f.published.checked };
  };
  const preview = () => {
    const box = m.root.querySelector('[data-r=preview]');
    try { const d = collect(); renderQuestion(box, { ...d, id: 0 }, { reveal: m.root.querySelector('[data-x=reveal]').checked, answer: {} }); }
    catch (e) { box.innerHTML = `<div class="notice err">${esc(e.message)}</div>`; }
  };
  m.root.querySelector('[data-x=refresh]').onclick = preview;
  m.root.querySelector('[data-x=reveal]').onchange = preview;
  let pt; f.addEventListener('input', () => { clearTimeout(pt); pt = setTimeout(preview, 500); });
  preview();
  m.root.querySelector('[data-x=tpl]').onchange = (e) => {
    const t = e.target.value; e.target.value = ''; if (!t) return;
    try { const parts = JSON.parse(f.parts.value || '[]'); parts.push(PART_TEMPLATES[t]); f.parts.value = JSON.stringify(parts, null, 2); preview(); } catch { toast('صحّح JSON الأجزاء أولًا', 'err'); }
  };
  m.root.querySelector('[data-x=img]').onchange = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const r = await api('/api/admin/media', { method: 'POST', raw: true, body: file, headers: { 'Content-Type': file.type } });
      f.fig.value += `${f.fig.value ? '\n' : ''}<div class="fig"><img src="${r.url}" alt="الشكل"></div>`;
      preview(); toast('أُضيفت الصورة إلى الشكل', 'ok');
    } catch (err) { toast(err.message, 'err'); }
  };
  m.root.querySelector('[data-x=save]').onclick = async () => {
    let d; try { d = collect(); } catch (e) { return toast(e.message, 'err'); }
    try {
      if (q.id) await api(`/api/admin/questions/${q.id}`, { method: 'PUT', body: d });
      else await api('/api/admin/questions', { method: 'POST', body: d });
      toast('حُفظ السؤال', 'ok'); m.close(); onSaved();
    } catch (err) { toast(err.message, 'err'); }
  };
  const del = m.root.querySelector('[data-x=del]');
  if (del) del.onclick = async () => {
    if (!(await confirmDialog('حذف هذا السؤال؟ المحاولات السابقة تحتفظ بنسختها.', { ok: 'حذف', danger: true }))) return;
    await api(`/api/admin/questions/${q.id}`, { method: 'DELETE' }); m.close(); onSaved();
  };
  const dup = m.root.querySelector('[data-x=dup]');
  if (dup) dup.onclick = () => { let d; try { d = collect(); } catch (e) { return toast(e.message, 'err'); } m.close(); editQuestion({ ...d, id: null, source: null, published: false }, onSaved); };
}

// ======================= استيراد الطلبة وبطاقات الدخول =======================
/** يقرأ ملف Excel/CSV: العمود الأول الاسم، الثاني المدرسة، الثالث الصف (اختياري)، الرابع الشعبة (اختياري) */
async function readStudentsFile(file) {
  await loadScript(LIBS.xlsx);
  const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const rows = window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: false });
  const clean = rows.map((r) => r.map((c) => String(c ?? '').trim())).filter((r) => r.some(Boolean));
  // تخطي صف العناوين إن وُجد
  if (clean.length && /اسم|الاسم|name|طالب/i.test(clean[0][0])) clean.shift();
  // التعرّف التلقائي على الأعمدة: الاسم أولًا، ثم أي خلية تشبه الصف (4، ٨، الرابع، الصف الثامن...)، وأول نص آخر هو المدرسة ثم الشعبة
  return clean.map((r) => {
    const rest = r.slice(1);
    const gi = rest.findIndex((c) => parseGrade(c));
    const others = rest.filter((c, i) => i !== gi && c);
    return { name: r[0], grade: gi >= 0 ? parseGrade(rest[gi]) : '', school: others[0] || '', section: others[1] || '' };
  }).filter((s) => s.name);
}
/** ملف المعلمين: العمود الأول اسم المعلم، الثاني المدرسة، الثالث المادة (اختياري) */
async function readTeachersFile(file) {
  await loadScript(LIBS.xlsx);
  const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const rows = window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: false });
  const clean = rows.map((r) => r.map((c) => String(c ?? '').trim())).filter((r) => r.some(Boolean));
  if (clean.length && /اسم|الاسم|name|معلم|مدرس/i.test(clean[0][0])) clean.shift();
  return clean.map((r) => ({ name: r[0], school: r[1] || '', subject: r[2] || '' })).filter((t) => t.name);
}
function parseGrade(v) {
  const s = S.normalizeDigits(String(v || '')).trim();
  if (/^(الصف\s*)?(4|الرابع|رابع)$/.test(s) || /^4\s*$/.test(s)) return '4';
  if (/^(الصف\s*)?(8|الثامن|ثامن)$/.test(s) || /^8\s*$/.test(s)) return '8';
  return '';
}

/** نموذج Excel فارغ بأمثلة توضيحية لملف الطلبة أو المعلمين */
async function downloadTemplate(kind) {
  await loadScript(LIBS.xlsx);
  const rows = kind === 'teachers'
    ? [['اسم المعلم', 'اسم المدرسة', 'المادة'], ['سالم بن خلفان الحارثي', 'مدرسة النور للتعليم الأساسي', 'رياضيات'], ['ليلى بنت ناصر البلوشية', 'مدرسة النور للتعليم الأساسي', 'علوم'], ['أحمد بن سعيد الكندي', 'مدرسة الفجر للتعليم الأساسي', 'رياضيات']]
    : [['اسم الطالب', 'الصف', 'اسم المدرسة', 'الشعبة'], ['محمد بن علي الهنائي', '4', 'مدرسة النور للتعليم الأساسي', '1'], ['مريم بنت خالد الرواحية', '4', 'مدرسة النور للتعليم الأساسي', '2'], ['يوسف بن حمد العبري', '8', 'مدرسة الفجر للتعليم الأساسي', '1']];
  const ws = window.XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = rows[0].map((h, i) => ({ wch: i === 0 ? 28 : /المدرسة/.test(h) ? 32 : 12 }));
  const wb = window.XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] };
  window.XLSX.utils.book_append_sheet(wb, ws, kind === 'teachers' ? 'المعلمون' : 'الطلبة');
  window.XLSX.writeFile(wb, kind === 'teachers' ? 'نموذج-استيراد-المعلمين.xlsx' : 'نموذج-استيراد-الطلبة.xlsx');
}
async function downloadAccounts(list, title, teachers = false) {
  await loadScript(LIBS.xlsx);
  const ws = teachers
    ? window.XLSX.utils.json_to_sheet(list.map((u) => ({ 'الاسم': u.name, 'المدرسة': u.school, 'المادة': u.subject || '', 'الدور': 'معلم / مصحح', 'اسم المستخدم': u.username, 'كلمة المرور': u.password })))
    : window.XLSX.utils.json_to_sheet(list.map((u) => ({ 'الاسم': u.name, 'المدرسة': u.school, 'الصف': u.grade, 'الشعبة': u.section, 'اسم المستخدم': u.username, 'كلمة المرور': u.password })));
  ws['!cols'] = teachers ? [{ wch: 30 }, { wch: 34 }, { wch: 14 }, { wch: 12 }, { wch: 14 }, { wch: 12 }] : [{ wch: 34 }, { wch: 34 }, { wch: 6 }, { wch: 8 }, { wch: 14 }, { wch: 12 }];
  const wb = window.XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  window.XLSX.utils.book_append_sheet(wb, ws, 'الحسابات');
  window.XLSX.writeFile(wb, `حسابات-${title}-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

/** يفتح صفحة بطاقات دخول جاهزة للطباعة (8 بطاقات في صفحة A4) */
function printCards(list, competitionName) {
  const w = window.open('', '_blank');
  if (!w) return toast('اسمح للمتصفح بفتح النوافذ المنبثقة لطباعة البطاقات.', 'err');
  const site = location.origin;
  w.document.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>بطاقات الدخول</title>
    <link href="https://fonts.googleapis.com/css2?family=Reem+Kufi:wght@700&family=Tajawal:wght@400;700;800&display=swap" rel="stylesheet">
    <style>
      @page { size: A4; margin: 10mm; }
      body { font-family: Tajawal, Tahoma, sans-serif; margin: 0; color: #2b1d14; }
      .bar { padding: 10px; text-align: center; } .bar button { font: inherit; padding: 8px 18px; }
      .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6mm; }
      .card { border: 2px solid #7a1712; border-radius: 10px; padding: 5mm 6mm; height: 58mm; box-sizing: border-box; break-inside: avoid; position: relative; overflow: hidden; }
      .card::after { content: ''; position: absolute; inset-inline: 0; bottom: 0; height: 4px; background: linear-gradient(90deg, #b5121b 0 33%, #fff 33% 66%, #0b6e3a 66%); }
      h3 { font-family: 'Reem Kufi', Tajawal, sans-serif; color: #7a1712; margin: 0 0 2mm; font-size: 15pt; }
      .name { font-weight: 800; font-size: 13pt; } .meta { font-size: 10pt; color: #5b4636; margin-bottom: 3mm; }
      .cred { display: grid; grid-template-columns: auto 1fr; gap: 1mm 4mm; font-size: 11pt; }
      .cred b { font-family: Consolas, monospace; font-size: 15pt; letter-spacing: 1px; direction: ltr; text-align: right; }
      .site { font-size: 9pt; color: #5b4636; margin-top: 2mm; direction: ltr; text-align: right; }
      @media print { .bar { display: none; } }
    </style></head><body>
    <div class="bar"><button onclick="print()">طباعة البطاقات (${list.length})</button></div>
    <div class="grid">${list.map((u) => `<div class="card"><h3>${esc(competitionName)}</h3>
      <div class="name">${esc(u.name)}</div><div class="meta">${esc(u.school || '')}${u.teacher ? ' · معلم / مصحح' + (u.subject ? ' · ' + esc(u.subject) : '') : ''}${u.grade ? ' · ' + esc(S.GRADES[u.grade] || 'الصف ' + u.grade) : ''}${u.section ? ' · الشعبة ' + esc(u.section) : ''}</div>
      <div class="cred"><span>اسم المستخدم:</span><b>${esc(u.username)}</b><span>كلمة المرور:</span><b>${esc(u.password)}</b></div>
      <div class="site">${esc(site)}</div></div>`).join('')}</div></body></html>`);
  w.document.close();
}

function showAccounts(res, app, title, teachers = false) {
  const list = (res.created || res.users || []).map((u) => (teachers ? { ...u, teacher: true } : u));
  const m = modal(`<h3>الحسابات الجديدة (${list.length})</h3>
    <div class="notice warn">احفظ هذه الحسابات الآن: كلمات المرور لا تُعرض مرة أخرى لأنها تُخزَّن مشفّرة. يمكنك لاحقًا توليد كلمات مرور جديدة إن فُقدت.</div>
    ${res.skipped && res.skipped.length ? `<p class="small">تُخطّي ${res.skipped.length} ${teachers ? 'معلمًا' : 'طالبًا'} موجودًا مسبقًا: ${res.skipped.slice(0, 8).map((s) => esc(s.name)).join('، ')}${res.skipped.length > 8 ? '…' : ''}</p>` : ''}
    ${res.errors && res.errors.length ? `<div class="notice err"><ul>${res.errors.map((e) => `<li>السطر ${e.line} (${esc(e.name)}): ${esc(e.error)}</li>`).join('')}</ul></div>` : ''}
    <div class="row" style="margin:10px 0"><button class="btn green" data-x="xlsx">⬇ تنزيل الحسابات (Excel)</button><button class="btn primary" data-x="print">🖨 طباعة بطاقات الدخول</button></div>
    <div class="table-wrap" style="max-height:50vh"><table><thead><tr><th>الاسم</th><th>المدرسة</th><th>${teachers ? 'المادة' : 'الصف'}</th><th>اسم المستخدم</th><th>كلمة المرور</th></tr></thead><tbody>
      ${list.map((u) => `<tr><td>${esc(u.name)}</td><td>${esc(u.school)}</td><td>${esc(teachers ? u.subject || '' : u.grade)}</td><td dir="ltr"><b>${esc(u.username)}</b></td><td dir="ltr"><b>${esc(u.password)}</b></td></tr>`).join('')}
    </tbody></table></div><div class="actions"><button class="btn" data-close>إغلاق</button></div>`, { wide: true });
  m.root.querySelector('[data-x=xlsx]').onclick = () => downloadAccounts(list, title, teachers).catch((e) => toast(e.message, 'err'));
  m.root.querySelector('[data-x=print]').onclick = () => printCards(list, app.info.competitionName);
}

// ======================= المستخدمون =======================
async function vUsers(body, app) {
  const users = await api('/api/admin/users');
  const roleName = { student: 'طالب', admin: 'مدير', grader: 'معلم/مصحح', supervisor: 'مشرف/مديرية', school: 'حساب مدرسة' };
  const schools = [...new Set(users.filter((u) => u.role === 'student' && u.school).map((u) => u.school))].sort();
  body.innerHTML = `<div class="card stack" style="margin-bottom:14px;border-color:var(--gold)">
      <h2 style="margin:0">📥 استيراد الطلبة من Excel مع توليد الحسابات تلقائيًا</h2>
      <p class="small muted" style="margin:0">العمود الأول: <b>اسم الطالب</b>، ثم <b>الصف</b> و<b>اسم المدرسة</b> بأي ترتيب (يتعرّف النظام على الصف تلقائيًا: 4 أو ٨ أو «الرابع» أو «الصف الثامن»)، والشعبة اختيارية. إن لم يوجد عمود للصف يُستخدم الصف المختار هنا. صف العناوين يُتخطّى تلقائيًا، ويُولّد النظام اسم مستخدم من أرقام وكلمة مرور لكل طالب.</p>
      <div class="row">
        <label class="btn primary">اختر ملف Excel أو CSV<input type="file" accept=".xlsx,.xls,.csv" hidden data-x="file"></label>
        <label class="row small">الصف (إن لم يكن في الملف) <select data-x="grade" style="width:auto"><option value="4">الرابع</option><option value="8">الثامن</option></select></label>
        <button class="btn sm" data-x="tpl-students">⬇ نموذج Excel للطلبة</button>
        <span class="small muted" data-r="fname"></span>
      </div>
      <div data-r="preview"></div>
    </div>
    <div class="card stack" style="margin-bottom:14px;border-color:var(--gold)" data-r="tcard">
      <h2 style="margin:0">👩‍🏫 استيراد المعلمين من Excel حسب المدرسة</h2>
      <p class="small muted" style="margin:0">العمود الأول: <b>اسم المعلم</b>، الثاني: <b>اسم المدرسة</b>، الثالث: <b>المادة</b> (اختياري). يولّد النظام لكل معلم اسم مستخدم بسيطًا (مثل t12345) وكلمة مرور من 6 أرقام. المعلم يرى طلبة مدرسته فقط: يصحّح أسئلتهم المقالية، ويبني لهم اختبارات، ويتابع نتائجهم. اكتب اسم المدرسة كما هو في ملف الطلبة تمامًا.</p>
      <div class="row">
        <label class="btn primary">اختر ملف المعلمين<input type="file" accept=".xlsx,.xls,.csv" hidden data-x="tfile"></label>
        <label class="row small">المدرسة (إن لم تكن في الملف) <input type="text" data-x="tschool" list="tschools" style="width:220px"><datalist id="tschools">${schools.map((s) => `<option value="${esc(s)}">`).join('')}</datalist></label>
        <button class="btn sm" data-x="tpl-teachers">⬇ نموذج Excel للمعلمين</button>
        <span class="small muted" data-r="tfname"></span>
      </div>
      <div data-r="tpreview"></div>
    </div>
    <div class="card stack" style="margin-bottom:14px" data-r="codes"><h2 style="margin:0">🔑 رموز الدخول السريع للمدارس</h2><p class="small muted" style="margin:0">إذا كان للمدرسة رمز، يستطيع طلبتها الدخول من «🔑 دخول سريع»: المدرسة ورمزها، ثم الشعبة والاسم، ثم كلمة مرور الطالب. أعطِ الرمز للمعلمين فقط، واتركه فارغًا لإيقاف الدخول السريع للمدرسة.</p><div data-r="codelist" class="small muted">جارٍ التحميل…</div></div>
    <div class="grid2">
    <form class="card stack" data-f="one"><h2>إضافة مستخدم</h2>
      <div class="grid2" style="grid-template-columns:1fr 1fr;gap:8px">
        <label class="field"><span>الاسم الكامل</span><input type="text" name="name" required></label>
        <label class="field"><span>الدور</span><select name="role"><option value="student">طالب</option><option value="grader">معلم / مصحح</option><option value="school">حساب مدرسة (يرى طلبة مدرسته)</option><option value="supervisor">المديرية والمشرف (يعتمد الأسئلة ويتابع التقارير)</option><option value="admin">مدير النظام</option></select></label>
        <label class="field"><span>اسم المستخدم</span><input type="text" name="username" dir="ltr" required></label>
        <label class="field"><span>كلمة المرور</span><input type="text" name="password" dir="ltr" required minlength="4"></label>
        <label class="field"><span>الصف</span><select name="grade"><option value="4">الرابع</option><option value="8">الثامن</option></select></label>
        <label class="field"><span>الشعبة</span><input type="text" name="section"></label>
      </div>
      <label class="field"><span>المدرسة</span><input type="text" name="school"></label>
      <div><button class="btn primary">إضافة</button></div></form>
    <div class="card stack"><h2>بطاقات دخول جديدة لمدرسة</h2>
      <p class="small muted">إذا ضاعت البطاقات: يولّد النظام كلمات مرور جديدة لكل طلبة المدرسة المختارة ويجهّز بطاقاتهم للطباعة. كلمات المرور القديمة تتوقف.</p>
      <select data-x="school"><option value="">اختر المدرسة…</option>${schools.map((s) => `<option>${esc(s)}</option>`).join('')}</select>
      <div><button class="btn" data-x="regen">توليد كلمات مرور جديدة وطباعة البطاقات</button></div></div></div>
  <div class="row" style="margin:16px 0 8px"><h2 style="margin:0">المستخدمون (${users.length})</h2><span class="spacer"></span><input type="text" placeholder="بحث بالاسم أو المدرسة…" data-r="q" style="max-width:280px"></div>
  <div class="table-wrap"><table><thead><tr><th>الاسم</th><th>اسم المستخدم</th><th>الدور</th><th>الصف</th><th>الشعبة</th><th>المدرسة</th><th>المسارات</th><th></th></tr></thead><tbody data-r="rows"></tbody></table></div>`;
  (async () => {
    const box = body.querySelector('[data-r=codelist]'); if (!box) return;
    try {
      const d = await api('/api/admin/school-codes');
      if (!d.schools.length) { box.textContent = 'لا توجد مدارس للطلبة بعد. استورد الطلبة أولًا.'; return; }
      const gen = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
      box.innerHTML = `<div class="table-wrap"><table><thead><tr><th>المدرسة</th><th>الطلبة</th><th>الرمز</th><th></th></tr></thead><tbody>${d.schools.map((s0, i) => `<tr><td>${esc(s0.school)}</td><td>${s0.n}</td><td><input type="text" dir="ltr" data-code="${i}" value="${esc(d.codes[s0.school] || '')}" style="width:130px;text-transform:uppercase"></td><td><button class="btn sm" data-gen="${i}">🎲 توليد</button></td></tr>`).join('')}</tbody></table></div><button class="btn primary" data-x="savecodes">حفظ الرموز</button>`;
      box.classList.remove('muted');
      box.querySelectorAll('[data-gen]').forEach((b) => (b.onclick = () => { box.querySelector(`[data-code="${b.dataset.gen}"]`).value = gen(); }));
      box.querySelector('[data-x=savecodes]').onclick = async () => {
        const codes = {}; d.schools.forEach((s0, i) => { codes[s0.school] = box.querySelector(`[data-code="${i}"]`).value; });
        try { await api('/api/admin/school-codes', { method: 'PUT', body: { codes } }); toast('حُفظت رموز المدارس', 'ok'); } catch (e) { toast(e.message, 'err'); }
      };
    } catch (e) { box.textContent = e.message; }
  })();
  // ---------- الاستيراد ----------
  let pending = null;
  body.querySelector('[data-x=file]').onchange = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    body.querySelector('[data-r=fname]').textContent = file.name;
    try { pending = await readStudentsFile(file); } catch (err) { return toast('تعذّرت قراءة الملف: ' + err.message, 'err'); }
    e.target.value = '';
    const defGrade = () => body.querySelector('[data-x=grade]').value;
    const pv = body.querySelector('[data-r=preview]');
    if (!pending.length) { pv.innerHTML = '<div class="notice err">لم نجد أسماء في الملف. تأكد أن الأسماء في العمود الأول.</div>'; return; }
    const bySchool = {};
    pending.forEach((s) => (bySchool[s.school || '(بلا مدرسة)'] = (bySchool[s.school || '(بلا مدرسة)'] || 0) + 1));
    pv.innerHTML = `<div class="notice ok">وجدنا <b>${pending.length}</b> طالبًا في ${Object.keys(bySchool).length} مدرسة: ${Object.entries(bySchool).map(([k, v]) => `${esc(k)} (${v})`).join('، ')}</div>
      <div class="table-wrap" style="max-height:220px"><table><thead><tr><th>#</th><th>الاسم</th><th>المدرسة</th><th>الصف</th><th>الشعبة</th></tr></thead><tbody>
      ${pending.slice(0, 50).map((s, i) => `<tr><td>${i + 1}</td><td>${esc(s.name)}</td><td>${esc(s.school)}</td><td>${esc(s.grade || '(' + defGrade() + ')')}</td><td>${esc(s.section)}</td></tr>`).join('')}
      </tbody></table></div>${pending.length > 50 ? `<p class="small muted">… و${pending.length - 50} آخرون</p>` : ''}
      <div class="row"><button class="btn green lg" data-x="create">إنشاء ${pending.length} حسابًا</button><button class="btn" data-x="cancel">إلغاء</button></div>`;
    pv.querySelector('[data-x=cancel]').onclick = () => { pending = null; pv.innerHTML = ''; body.querySelector('[data-r=fname]').textContent = ''; };
    pv.querySelector('[data-x=create]').onclick = async (ev) => {
      ev.target.disabled = true;
      try {
        const r = await api('/api/admin/users/import', { method: 'POST', body: { students: pending, grade: defGrade() } });
        pending = null;
        await vUsers(body, app);
        showAccounts(r, app, 'الطلبة');
      } catch (err) { ev.target.disabled = false; toast(err.message, 'err'); }
    };
  };
  // ---------- استيراد المعلمين ----------
  for (const k of ['students', 'teachers']) body.querySelector(`[data-x=tpl-${k}]`).onclick = () => downloadTemplate(k).catch((e) => toast(e.message, 'err'));
  body.querySelector('[data-x=tfile]').onchange = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    body.querySelector('[data-r=tfname]').textContent = file.name;
    let list;
    try { list = await readTeachersFile(file); } catch (err) { return toast('تعذّرت قراءة الملف: ' + err.message, 'err'); }
    e.target.value = '';
    const pv = body.querySelector('[data-r=tpreview]');
    const defSchool = () => body.querySelector('[data-x=tschool]').value.trim();
    if (!list.length) { pv.innerHTML = '<div class="notice err">لم نجد أسماء في الملف. تأكد أن أسماء المعلمين في العمود الأول.</div>'; return; }
    const known = new Set(schools);
    const unknown = [...new Set(list.map((t) => t.school || defSchool()).filter((x) => x && !known.has(x)))];
    pv.innerHTML = `<div class="notice ok">عدد المعلمين في الملف: <b>${list.length}</b></div>
      ${unknown.length ? `<div class="notice warn">لا يوجد طلبة بعد في: ${unknown.map(esc).join('، ')}. تأكد أن اسم المدرسة مكتوب كما في ملف الطلبة، وإلا فلن يرى المعلم طلبته.</div>` : ''}
      <div class="table-wrap" style="max-height:220px"><table><thead><tr><th>#</th><th>الاسم</th><th>المدرسة</th><th>المادة</th></tr></thead><tbody>
      ${list.slice(0, 50).map((t, i) => `<tr><td>${i + 1}</td><td>${esc(t.name)}</td><td>${esc(t.school || defSchool() || '—')}</td><td>${esc(t.subject)}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="row"><button class="btn green lg" data-x="tcreate">إنشاء ${list.length} حساب معلم</button><button class="btn" data-x="tcancel">إلغاء</button></div>`;
    pv.querySelector('[data-x=tcancel]').onclick = () => { pv.innerHTML = ''; body.querySelector('[data-r=tfname]').textContent = ''; };
    pv.querySelector('[data-x=tcreate]').onclick = async (ev) => {
      ev.target.disabled = true;
      try {
        const r = await api('/api/admin/teachers/import', { method: 'POST', body: { teachers: list, school: defSchool() } });
        await vUsers(body, app);
        showAccounts(r, app, 'المعلمين', true);
      } catch (err) { ev.target.disabled = false; toast(err.message, 'err'); }
    };
  };
  body.querySelector('[data-x=regen]').onclick = async () => {
    const school = body.querySelector('[data-x=school]').value;
    if (!school) return toast('اختر المدرسة أولًا', 'err');
    const ids = users.filter((u) => u.role === 'student' && u.school === school).map((u) => u.id);
    if (!(await confirmDialog(`توليد كلمات مرور جديدة لـ ${ids.length} طالبًا في «${school}»؟ ستتوقف كلمات المرور القديمة.`, { ok: 'توليد', danger: true }))) return;
    try { showAccounts(await api('/api/admin/users/reset-passwords', { method: 'POST', body: { ids } }), app, school); } catch (e) { toast(e.message, 'err'); }
  };
  // الإضافة اليدوية بالنسخ واللصق (مع أسماء مستخدمين محددة) تبقى متاحة تحت قائمة قابلة للطي
  body.querySelector(':scope > .grid2').after(el(`<details class="card" style="margin-top:14px"><summary><b>إضافة مجموعة بالنسخ واللصق (مع تحديد اسم المستخدم وكلمة المرور يدويًا)</b></summary>
    <form class="stack" data-f="bulk" style="margin-top:10px">
      <p class="small muted">سطر لكل طالب: الاسم، الصف (4 أو 8)، الشعبة، المدرسة، اسم المستخدم، كلمة المرور.</p>
      <textarea name="lines" rows="6"></textarea><div><button class="btn primary">إضافة الكل</button></div></form></details>`));
  const rows = body.querySelector('[data-r=rows]');
  const draw = (flt = '') => {
    rows.innerHTML = users.filter((u) => !flt || [u.name, u.username, u.school || ''].some((s) => s.includes(flt))).map((u) => `<tr>
      <td>${esc(u.name)}</td><td dir="ltr">${esc(u.username)}</td><td>${roleName[u.role]}</td><td>${esc(u.grade || '')}</td><td>${esc(u.section || '')}</td><td>${esc(u.school || '')}</td>
      <td class="small">${u.role === 'student' ? Object.entries(u.tracks || {}).map(([j, t]) => `${S.JOURNEYS[j] ? S.JOURNEYS[j].subjectName : j}: ${S.JOURNEYS[j] ? esc(S.JOURNEYS[j].tracks[t] || t) : t}`).join('<br>') || '—' : ''}</td>
      <td class="nowrap">${u.role === 'student' ? `<button class="btn sm" data-att="${u.id}">المحاولات</button><button class="btn sm" data-edit="${u.id}">تعديل</button>` : ''}<button class="btn sm" data-pw="${u.id}">كلمة المرور</button><button class="btn sm danger" data-del="${u.id}">حذف</button></td></tr>`).join('');
    rows.querySelectorAll('[data-pw]').forEach((b) => (b.onclick = async () => {
      const v = await promptDialog('كلمة مرور جديدة', [{ label: 'كلمة المرور' }]); if (!v) return;
      try { await api(`/api/admin/users/${b.dataset.pw}`, { method: 'PUT', body: { password: v[0] } }); toast('غُيّرت كلمة المرور', 'ok'); } catch (e) { toast(e.message, 'err'); }
    }));
    rows.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => {
      const u = users.find((x) => x.id === +b.dataset.edit);
      const js = S.journeysForGrade(u.grade);
      const mm = modal(`<h3>تعديل بيانات ${esc(u.name)}</h3><form class="stack">
        <label class="field"><span>الاسم</span><input type="text" name="name" value="${esc(u.name)}"></label>
        <div class="grid2" style="grid-template-columns:1fr 1fr;gap:8px"><label class="field"><span>الصف</span><select name="grade"><option value="4" ${u.grade === '4' ? 'selected' : ''}>الرابع</option><option value="8" ${u.grade === '8' ? 'selected' : ''}>الثامن</option></select></label>
        <label class="field"><span>الشعبة</span><input type="text" name="section" value="${esc(u.section || '')}"></label></div>
        <label class="field"><span>المدرسة</span><input type="text" name="school" value="${esc(u.school || '')}"></label>
        ${js.map((j) => `<label class="field"><span>مسار ${esc(S.JOURNEYS[j].subjectName)}</span><select name="tr_${j}"><option value="">يختار الطالب</option>${Object.entries(S.JOURNEYS[j].tracks).map(([k, n]) => `<option value="${k}" ${(u.tracks || {})[j] === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`).join('')}
        <div class="actions"><button type="button" class="btn" data-close>إلغاء</button><button class="btn primary">حفظ</button></div></form>`);
      mm.root.querySelector('form').onsubmit = async (e) => {
        e.preventDefault();
        const fm = e.target, tracks = {};
        js.forEach((j) => { if (fm['tr_' + j].value !== ((u.tracks || {})[j] || '')) tracks[j] = fm['tr_' + j].value; });
        try { await api(`/api/admin/users/${u.id}`, { method: 'PUT', body: { name: fm.name.value, grade: fm.grade.value, section: fm.section.value, school: fm.school.value, ...(Object.keys(tracks).length ? { tracks } : {}) } }); mm.close(); vUsers(body, app); } catch (err) { toast(err.message, 'err'); }
      };
    }));
    rows.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => {
      if (!(await confirmDialog('حذف المستخدم وكل محاولاته نهائيًا؟', { ok: 'حذف', danger: true }))) return;
      try { await api(`/api/admin/users/${b.dataset.del}`, { method: 'DELETE' }); vUsers(body, app); } catch (e) { toast(e.message, 'err'); }
    }));
    rows.querySelectorAll('[data-att]').forEach((b) => (b.onclick = () => userAttempts(+b.dataset.att, () => vUsers(body, app))));
  };
  draw();
  body.querySelector('[data-r=q]').oninput = (e) => draw(e.target.value.trim());
  body.querySelector('[data-f=one]').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target, d = Object.fromEntries(['name', 'role', 'username', 'password', 'grade', 'section', 'school'].map((k) => [k, f[k].value]));
    try { const r = await api('/api/admin/users', { method: 'POST', body: d }); if (r.errors.length) toast(r.errors[0].error, 'err'); else { toast('أُضيف المستخدم', 'ok'); vUsers(body, app); } } catch (err) { toast(err.message, 'err'); }
  };
  body.querySelector('[data-f=bulk]').onsubmit = async (e) => {
    e.preventDefault();
    const list = e.target.lines.value.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
      const [name, grade, section, school, username, password] = l.split(/\t|،|,/).map((x) => (x || '').trim());
      return { name, grade: S.normalizeDigits(grade), section: S.normalizeDigits(section), school, username, password: S.normalizeDigits(password), role: 'student' };
    });
    if (!list.length) return;
    try {
      const r = await api('/api/admin/users', { method: 'POST', body: { users: list } });
      modal(`<h3>نتيجة الإضافة</h3><p>أُضيف ${r.created} طالب.</p>${r.errors.length ? `<div class="notice err"><ul>${r.errors.map((x) => `<li>السطر ${x.line} (${esc(x.username || '')}): ${esc(x.error)}</li>`).join('')}</ul></div>` : ''}<div class="actions"><button class="btn primary" data-close>حسنًا</button></div>`, { onClose: () => vUsers(body, app) });
    } catch (err) { toast(err.message, 'err'); }
  };
}
async function userAttempts(uid, onChange) {
  const list = await api(`/api/admin/attempts?user=${uid}`);
  const st = { in_progress: 'جارية', pending_grading: 'بانتظار التصحيح', graded: 'مصححة' };
  const m = modal(`<h3>محاولات الطالب</h3>${list.length ? `<div class="table-wrap"><table><thead><tr><th>الرحلة</th><th>المرحلة</th><th>البدء</th><th>الحالة</th><th>الدرجة</th><th></th></tr></thead><tbody>
    ${list.map((a) => `<tr><td>${esc(jLabel(a.journey))}</td><td>${esc(S.STAGES[a.stage].name)}</td><td class="small">${fmtDateTime(a.startedAt)}</td><td>${st[a.status]}${a.reason === 'timeout' ? ' (انتهى الوقت)' : a.reason === 'closed' ? ' (عند الإغلاق)' : ''}</td><td>${fmtPct(a.percent)}</td>
    <td class="nowrap"><button class="btn sm" data-view="${a.id}">عرض</button><button class="btn sm danger" data-del="${a.id}">حذف</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">لا محاولات.</p>'}
    <p class="small muted">حذف محاولة يعيد للطالب فرصتها (للحالات الاستثنائية فقط).</p><div class="actions"><button class="btn primary" data-close>إغلاق</button></div>`, { wide: true });
  m.root.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => {
    if (!(await confirmDialog('حذف هذه المحاولة نهائيًا؟', { ok: 'حذف', danger: true }))) return;
    await api(`/api/admin/attempts/${b.dataset.del}`, { method: 'DELETE' }); m.close(); onChange && onChange();
  }));
  m.root.querySelectorAll('[data-view]').forEach((b) => (b.onclick = () => { m.close(); gradeAttempt(+b.dataset.view); }));
}

// ======================= التصحيح =======================
async function vGrading(body) {
  const qq = await api('/api/grading/queue');
  body.innerHTML = `<h2>بانتظار التصحيح (${qq.length})</h2>
    ${qq.length ? `<div class="table-wrap"><table><thead><tr><th>الطالب</th><th>المدرسة / الصف</th><th>الرحلة</th><th>المرحلة</th><th>التسليم</th><th>أجزاء تحتاج تصحيحًا</th><th></th></tr></thead><tbody>
    ${qq.map((a) => `<tr><td>${esc(a.name)}</td><td class="small">${esc(a.school || '')} · ${esc(a.grade || '')}/${esc(a.section || '')}</td><td>${esc(jLabel(a.journey))}</td><td>${esc(a.stageName)}</td><td class="small">${fmtDateTime(a.submittedAt)}</td><td>${a.pendingCount}</td><td><button class="btn sm primary" data-g="${a.id}">صحّح</button></td></tr>`).join('')}
    </tbody></table></div>` : '<div class="notice ok">لا توجد إجابات بانتظار التصحيح. 👏</div>'}`;
  body.querySelectorAll('[data-g]').forEach((b) => (b.onclick = () => gradeAttempt(+b.dataset.g, () => vGrading(body))));
}
/** ملخص بيانات العملية للمحاولة: الزمن الكلي، والسؤال الأطول، والأسئلة التي عدّل الطالب إجابتها */
function procSummary(att) {
  const L = att.questions.map((q, i) => ({ i, p: (att.answers[q.id] || {}).proc })).filter((x) => x.p && x.p.ms);
  if (!L.length) return '';
  const tot = L.reduce((a, x) => a + x.p.ms, 0), slow = L.slice().sort((a, b) => b.p.ms - a.p.ms).slice(0, 3), ch = L.filter((x) => x.p.ch > 1);
  return `<div class="notice procsum">⏱️ <b>بيانات العملية:</b> الزمن على الأسئلة ${fmtMs(tot)} (متوسط ${fmtMs(tot / L.length)} للسؤال) · الأطول: ${slow.map((x) => `س${x.i + 1} (${fmtMs(x.p.ms)})`).join('، ')}${ch.length ? ` · عدّل إجابته في: ${ch.map((x) => 'س' + (x.i + 1)).join('، ')}` : ''}
    <div class="small muted">الزمن الطويل جدًا قد يعني صعوبة أو ترددًا، والقصير جدًا مع خطأ قد يعني تخمينًا.</div></div>`;
}
async function gradeAttempt(id, onDone) {
  const att = await api(`/api/attempts/${id}`);
  const scores = (att.result && att.result.scores) || {};
  const boards = [];
  const m = modal(`<h3>${esc(att.student.name)} — ${esc(att.journeyName)} · ${esc(att.stageName)}</h3>
    <p class="small muted">التسليم: ${fmtDateTime(att.submittedAt)} · ${att.status === 'graded' ? `مصححة (${fmtPct(att.result.percent)})` : att.status === 'pending_grading' ? 'بانتظار التصحيح' : 'جارية'}</p>
    ${procSummary(att)}
    <div class="stack">${att.questions.map((q, i) => `<div class="card tight" data-q="${i}"><div class="row"><b>السؤال ${i + 1}</b><span class="badge sea">${esc(S.JOURNEYS[att.journey].tracks[q.domain] || '')}</span></div>
      <div data-r="q"></div><div class="boardview hidden" data-board="${q.id}" style="margin-top:8px"></div><div data-r="grade"></div></div>`).join('')}</div>
    <div class="actions"><button class="btn" data-close>إغلاق</button>${att.status !== 'in_progress' ? '<button class="btn primary" data-save>اعتماد الدرجات</button>' : ''}</div>`, { wide: true, onClose: () => boards.forEach((b) => b.destroy()) });
  att.questions.forEach((q, i) => {
    const card = m.root.querySelector(`[data-q="${i}"]`), sc = scores[q.id] || { parts: {} }, a = att.answers[q.id] || {};
    renderQuestion(card.querySelector('[data-r=q]'), q, { answer: a, reveal: true, scores: sc });
    // رسم الطالب بالقلم فوق الشكل نفسه
    const inked = showInk(card.querySelector('[data-r=q]'), a.ink);
    if (inked.length) { boards.push(...inked); card.querySelector('.row').insertAdjacentHTML('beforeend', '<span class="badge gold">🖊️ رسم الطالب على الشكل</span>'); }
    card.querySelector('.row').insertAdjacentHTML('beforeend', procBadge(a.proc));
    if (a.board && ((a.board.objects || []).length || a.board.bg)) { const bx = card.querySelector('[data-board]'); bx.classList.remove('hidden'); boards.push(new Board(bx, { readOnly: true, initial: a.board })); }
    const g = card.querySelector('[data-r=grade]');
    g.innerHTML = q.parts.map((p, k) => {
      const s = sc.parts && sc.parts[k];
      const manual = S.MANUAL_TYPES[p.type] || p.type === 'short' || (s && (s.pending || s.auto === false));
      if (!manual) return '';
      // اقتراح تلقائي للإجابات المكتوبة: يُملأ في خانة الدرجة إذا لم تُصحَّح بعد، والمعلم يعتمده أو يعدّله
      const written = p.type === 'open' || p.type === 'short';
      const sug = written ? S.suggestScore(p, (a.parts || {})[k]) : null;
      const graded = s && !s.pending;
      const val = graded ? s.points : sug ? sug.points : '';
      const sugHtml = sug ? `<div class="small" style="flex-basis:100%;color:#0b4f8a">🤖 <b>درجة مقترحة: ${S.fmt(sug.points)} / ${S.fmt(sug.max)}</b> — ${sug.empty ? 'لا توجد إجابة' : sug.keys.length ? `طابقت ${sug.hits.length} من ${sug.keys.length} ${sug.source === 'model' ? 'كلمات مهمة من الإجابة النموذجية' : 'كلمات مفتاحية'} (المطلوب ${sug.need})${sug.hits.length ? `: ${esc(sug.hits.join('، '))}` : ''}` : 'لا توجد كلمات للمقارنة'}. راجع الإجابة قبل الاعتماد.</div>` : '';
      return `<div class="row" style="margin-top:8px;padding:8px;background:${graded ? 'var(--sand)' : 'var(--gold-soft)'};border-radius:8px;flex-wrap:wrap">
        <b>الجزء ${k + 1} (${esc(S.PTYPES[p.type])})</b>${p.keys ? `<span class="small muted">كلمات مفتاحية: ${esc(p.keys.join('، '))}</span>` : ''}
        <label class="row small">الدرجة <input type="number" min="0" max="${p.pts || 1}" step="0.5" data-pts="${q.id}:${k}" value="${val}" style="width:90px${!graded && sug ? ';background:#e8f1fb' : ''}" title="${!graded && sug ? 'درجة مقترحة تلقائيًا — عدّلها إن لزم' : ''}"> / ${S.fmt(p.pts || 1)}</label>${sugHtml}
        <input type="text" data-cmt="${q.id}:${k}" placeholder="ملاحظة للطالب (اختياري)" value="${esc((s && s.comment) || '')}" style="flex:1;min-width:200px"></div>`;
    }).join('');
  });
  const save = m.root.querySelector('[data-save]');
  if (save) save.onclick = async () => {
    const items = [];
    for (const inp of m.root.querySelectorAll('[data-pts]')) {
      if (inp.value === '') continue;
      const [qid, part] = inp.dataset.pts.split(':');
      items.push({ qid: +qid, part: +part, points: +inp.value, comment: m.root.querySelector(`[data-cmt="${inp.dataset.pts}"]`).value });
    }
    if (!items.length) return toast('أدخل درجة واحدة على الأقل.', 'err');
    try {
      const r = await api(`/api/grading/${id}`, { method: 'POST', body: { items } });
      toast(r.status === 'graded' ? `اعتُمدت النتيجة: ${fmtPct(r.result.percent)}` : 'حُفظت الدرجات؛ ما زالت أجزاء أخرى بانتظار التصحيح.', 'ok');
      m.close(); onDone && onDone();
    } catch (e) { toast(e.message, 'err'); }
  };
}

// ======================= الترتيب =======================
async function vRanking(body) {
  const lb = await api(`/api/admin/leaderboard/${curJ}`);
  const rows = lb.rows, J = S.JOURNEYS[curJ];
  const schools = [...new Set(rows.map((r) => r.school).filter(Boolean))].sort();
  setTimeout(() => schoolsRanking(body.querySelector('[data-r=schools]')), 0);
  body.innerHTML = `${jPicker()}
    <div data-r="schools"></div>
    <div class="row" style="margin-bottom:10px"><h2 style="margin:0">لوحة الترتيب — ${esc(jLabel(curJ))}</h2>
      <span class="badge ${lb.approved ? 'green' : 'gold'}">${lb.approved ? 'الترتيب معتمد' : lb.pendingFinal ? 'غير معتمد: يوجد تصحيح معلّق' : 'غير معتمد بعد'}</span>
      <span class="badge ${lb.settings.leaderboardPublished ? 'green' : ''}">${lb.settings.leaderboardPublished ? 'منشور للطلبة' : 'غير منشور للطلبة'}</span>
      <span class="spacer"></span><a class="btn sm" href="#/admin/settings">إعدادات النشر</a><button class="btn green" data-x="xlsx">تصدير إلى Excel</button></div>
    <div class="row" style="margin-bottom:10px">
      <label class="row small">المدرسة <select data-f="school"><option value="">الكل</option>${schools.map((s) => `<option>${esc(s)}</option>`).join('')}</select></label>
      <label class="row small">الشعبة <select data-f="section"><option value="">الكل</option>${[...new Set(rows.map((r) => r.section).filter(Boolean))].sort().map((s) => `<option>${esc(s)}</option>`).join('')}</select></label>
      <label class="row small">المسار <select data-f="track"><option value="">الكل</option>${Object.entries(J.tracks).map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join('')}</select></label>
      <label class="row small">المرحلة <select data-f="stage"><option value="final">الترتيب العام (الاختبار النهائي)</option><option value="castle">القلعة (داخل كل مسار)</option><option value="ship">السفينة</option></select></label>
    </div><div data-r="t"></div>
    <p class="small muted">الترتيب العام مبني على درجة الاختبار النهائي. نتائج القلعة مرتّبة داخل كل مسار. معيار التعادل: ${{ shared: 'الاشتراك في المركز', earlier_submit: 'الأسبق في التسليم', shorter_time: 'الأقصر في مدة الحل' }[lb.settings.tieBreak]}.</p>`;
  bindPicker(body, () => vRanking(body));
  const F = (n) => body.querySelector(`[data-f="${n}"]`);
  const filtered = () => {
    const sc = F('school').value, se = F('section').value, t = F('track').value, st = F('stage').value;
    let r = rows.filter((x) => (!sc || x.school === sc) && (!se || x.section === se) && (!t || x.track === t));
    if (st === 'final') r = r.slice().sort((a, b) => (a.finalRank ?? 1e9) - (b.finalRank ?? 1e9) || a.name.localeCompare(b.name, 'ar'));
    else if (st === 'castle') r = r.slice().sort((a, b) => (a.track || '').localeCompare(b.track || '') || (a.castleRank ?? 1e9) - (b.castleRank ?? 1e9));
    else r = r.slice().sort((a, b) => (b.ship ?? -1) - (a.ship ?? -1));
    return { r, st };
  };
  const cell = (v, pend, ip) => (pend ? '<span class="badge sea">بانتظار التصحيح</span>' : ip && v == null ? '<span class="badge gold">جارية</span>' : fmtPct(v));
  const draw = () => {
    const { r, st } = filtered();
    body.querySelector('[data-r=t]').innerHTML = `<div class="table-wrap"><table><thead><tr><th>${st === 'castle' ? 'مركز القلعة في المسار' : st === 'final' ? 'المركز' : '#'}</th><th>الاسم</th><th>المدرسة</th><th>الشعبة</th><th>المسار</th><th>القلعة</th><th>السفينة</th><th>النهائي</th></tr></thead><tbody>
      ${r.map((x, i) => `<tr><td><b>${st === 'castle' ? x.castleRank ?? '—' : st === 'final' ? x.finalRank ?? '—' : i + 1}</b></td><td>${esc(x.name)}</td><td class="small">${esc(x.school)}</td><td>${esc(x.section || '')}</td><td>${esc(x.trackName)}</td>
        <td>${cell(x.castle, x.castlePending, x.castleInProgress)}</td><td>${cell(x.ship, x.shipPending, x.shipInProgress)}</td><td>${cell(x.final, x.khanjarPending, x.khanjarInProgress)}</td></tr>`).join('') || '<tr><td colspan="8" class="muted">لا نتائج.</td></tr>'}</tbody></table></div>`;
  };
  ['school', 'section', 'track', 'stage'].forEach((n) => (F(n).onchange = draw));
  draw();
  body.querySelector('[data-x=xlsx]').onclick = async () => {
    try {
      await loadScript(LIBS.xlsx);
      const data = filtered().r.map((x) => ({ 'المركز العام': x.finalRank ?? '', 'الاسم': x.name, 'المدرسة': x.school, 'الشعبة': x.section || '', 'المسار': x.trackName, 'القلعة ٪': x.castle ?? '', 'مركز القلعة في المسار': x.castleRank ?? '', 'السفينة ٪': x.ship ?? '', 'الاختبار النهائي ٪': x.final ?? '' }));
      const ws = window.XLSX.utils.json_to_sheet(data), wb = window.XLSX.utils.book_new();
      wb.Workbook = { Views: [{ RTL: true }] };
      window.XLSX.utils.book_append_sheet(wb, ws, 'الترتيب');
      window.XLSX.writeFile(wb, `ترتيب-${S.JOURNEYS[curJ].subjectName}-الصف${J.grade}-${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch (e) { toast(e.message, 'err'); }
  };
}

// ======================= ملخص الأداء والمقارنة =======================
const BAND_NAMES = ['أقل من 40٪', '40–54٪', '55–69٪', '70–84٪', '85٪ فأكثر'];
function summaryCard(sm, J) {
  if (!sm || !sm.n) return '<div class="card dash-card"><h3 style="margin-top:0">📈 ملخص الأداء</h3><p class="muted">لا توجد محاولات مصححة بعد ضمن هذا التصفية.</p></div>';
  const mx = Math.max(1, ...sm.bands);
  const kpi = (v, l) => `<div class="kpi"><b>${v}</b><span>${l}</span></div>`;
  const hist = sm.bands.map((c, i) => `<div class="hcol" title="${BAND_NAMES[i]}: ${c}"><span class="hv">${c}</span><i style="height:${Math.max(2, Math.round((c / mx) * 100))}%"></i><span class="hl">${BAND_NAMES[i]}</span></div>`).join('');
  const meter = (p) => `<div class="meter sm"><span style="width:${p ?? 0}%"></span></div>`;
  const grp = sm.groups.map((g, i) => `<tr><td>${i + 1}</td><td>${esc(g.name)}</td><td>${g.students}</td><td>${g.n}</td><td><div class="cmp">${meter(g.avg)}<b>${g.avg ?? '—'}٪</b></div></td><td><div class="cmp">${meter(g.passRate)}<b>${g.passRate ?? '—'}٪</b></div></td></tr>`).join('');
  return `<div class="card dash-card" data-r="dash"><div class="row"><h3 style="margin:0">📈 ملخص الأداء — ${esc(jLabel(curJ))}</h3><span class="spacer"></span><button class="btn sm sea" data-x="pdf">🖨️ تصدير التقرير PDF</button></div>
    <div class="kpis">${kpi(sm.students, 'طالبًا')}${kpi(sm.n, 'محاولة مصححة')}${kpi(sm.avg + '٪', 'متوسط الدرجات')}${kpi(sm.passRate + '٪', 'نسبة النجاح')}</div>
    <div class="grid2"><div><h4>توزيع التقديرات (عدد المحاولات)</h4><div class="hist">${hist}</div></div>
    <div><h4>🆚 مقارنة ${sm.by === 'section' ? 'الشعب' : 'المدارس'}</h4><div class="table-wrap"><table class="cmp-t"><thead><tr><th>#</th><th>${sm.by === 'section' ? 'الشعبة' : 'المدرسة'}</th><th>الطلبة</th><th>المحاولات</th><th>المتوسط</th><th>نسبة النجاح</th></tr></thead><tbody>${grp}</tbody></table></div>
    <p class="small muted">${sm.by === 'section' ? 'المقارنة بين شعب المدرسة المختارة.' : 'اختر مدرسة من القائمة أعلاه للمقارنة بين شعبها.'} النجاح حسب نسبة النجاح المحددة لكل مرحلة.</p></div></div></div>`;
}

// ======================= تحليل الإتقان =======================
const insF = { stage: '', school: '', section: '' };
async function vInsights(body) {
  const qs = new URLSearchParams(Object.entries(insF).filter(([, v]) => v));
  const d = await api(`/api/admin/insights/${curJ}?${qs}`);
  const J = S.JOURNEYS[curJ];
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const rows = (o, names) => {
    const ent = Object.entries(o);
    if (!ent.length) return '<p class="muted">لا توجد محاولات مصححة بعد.</p>';
    return ent.map(([k, v]) => { const p = pct(v.got, v.max); return `<div class="insight-row"><b>${esc(names[k] || k)}</b><div class="meter"><span style="width:${p}%;background:${p >= 70 ? 'var(--green)' : p >= 40 ? 'var(--gold)' : 'var(--danger)'}"></span></div><span>${p}٪ <span class="small muted" dir="ltr">(${v.n})</span></span></div>`; }).join('');
  };
  const opt = (v, l, cur) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`;
  const bar = (it) => { const g = it.n - it.pending || 1, w = (x) => Math.round((x / g) * 100); return `<div style="display:flex;height:12px;border-radius:6px;overflow:hidden;min-width:120px;background:#eee" title="صحيح ${it.full} • جزئي ${it.partial} • خطأ ${it.wrong} • متروك ${it.omitted}"><span style="width:${w(it.full)}%;background:var(--green)"></span><span style="width:${w(it.partial)}%;background:var(--gold)"></span><span style="width:${w(it.wrong)}%;background:var(--danger)"></span><span style="width:${w(it.omitted)}%;background:#9e9e9e"></span></div>`; };
  const items = d.items || [];
  body.innerHTML = `${jPicker()}<p class="muted">نسب الإتقان من كل الأسئلة المصححة في ${esc(jLabel(curJ))}. استخدمها لتوجيه خطط العلاج والإثراء قبل اختبار TIMSS.</p>
    <div class="row" style="gap:8px;flex-wrap:wrap;margin-bottom:10px">
      <label class="small">المرحلة <select data-f="stage">${opt('', 'كل المراحل', insF.stage)}${Object.entries(S.STAGES).map(([k, v]) => opt(k, v.name, insF.stage)).join('')}</select></label>
      <label class="small">المدرسة <select data-f="school">${opt('', 'كل المدارس', insF.school)}${(d.schools || []).map((x) => opt(x, x, insF.school)).join('')}</select></label>
      <label class="small">الشعبة <select data-f="section">${opt('', 'كل الشعب', insF.section)}${(d.sections || []).map((x) => opt(x, x, insF.section)).join('')}</select></label>
    </div>
    ${summaryCard(d.summary, J)}
    <div class="grid2"><div class="card"><h3>حسب مجال المحتوى</h3>${rows(d.domain, J.tracks)}</div><div class="card"><h3>حسب المجال المعرفي</h3>${rows(d.cog, S.COG)}</div></div>
    ${impactCard(d.impact)}
    <div class="card" style="margin-top:12px"><div class="row"><h3 style="margin:0">📊 تحليل المفردات (${items.length} سؤالًا، الأصعب أولًا)</h3><span class="spacer"></span><button class="btn sm" data-x="xlsx" ${items.length ? '' : 'disabled'}>⬇️ تصدير Excel</button></div>
      <p class="small muted">لكل سؤال: عدد مرات ظهوره، ونسبة الإتقان، وتوزيع الإجابات: <span style="color:var(--green)">■ صحيح</span> <span style="color:var(--gold)">■ جزئي</span> <span style="color:var(--danger)">■ خطأ</span> <span style="color:#9e9e9e">■ متروك</span>. الأسئلة التي يتركها الطلبة كثيرًا أو يخطئون فيها تحتاج إلى علاج.</p>
      ${items.length ? `<div class="table-wrap"><table><thead><tr><th>#</th><th>المجال</th><th>المرحلة</th><th>السؤال</th><th>ظهر</th><th>الإتقان</th><th>التوزيع</th><th>متروك</th><th title="متوسط زمن الطلبة على السؤال (بيانات العملية)">⏱ الزمن</th><th title="نسبة الطلبة الذين عدّلوا إجابتهم">✏️ عدّلوا</th><th>بانتظار التصحيح</th></tr></thead><tbody>${items.map((it) => { const p = pct(it.got, it.max); return `<tr><td>${it.id}</td><td>${esc(J.tracks[it.domain] || it.domain)}</td><td>${esc((S.STAGES[it.stage] || {}).name || '')}</td><td class="small" style="max-width:340px">${esc(it.stem)}</td><td>${it.n}</td><td><b style="color:${p >= 70 ? 'var(--green)' : p >= 40 ? 'var(--warn)' : 'var(--danger)'}">${it.max ? p + '٪' : '—'}</b></td><td>${bar(it)}</td><td>${it.omitted}</td><td>${it.avgMs != null ? fmtMs(it.avgMs) : '—'}</td><td>${it.changedPct != null ? it.changedPct + '٪' : '—'}</td><td>${it.pending || ''}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="muted">لا توجد بيانات بعد.</p>'}</div>`;
  bindPicker(body, () => vInsights(body));
  const pb = body.querySelector('[data-x=pdf]'); if (pb) pb.onclick = () => { document.body.classList.add('printing-dash'); const off = () => { document.body.classList.remove('printing-dash'); window.removeEventListener('afterprint', off); }; window.addEventListener('afterprint', off); window.print(); };
  body.querySelectorAll('[data-f]').forEach((sel) => (sel.onchange = () => { insF[sel.dataset.f] = sel.value; if (sel.dataset.f === 'school') insF.section = ''; vInsights(body); }));
  const xb = body.querySelector('[data-x=xlsx]');
  if (xb) xb.onclick = async () => {
    try {
      await loadScript(LIBS.xlsx);
      const data = items.map((it) => ({ 'رقم السؤال': it.id, 'المجال': J.tracks[it.domain] || it.domain, 'المجال المعرفي': S.COG[it.cog] || '', 'المرحلة': (S.STAGES[it.stage] || {}).name || '', 'السؤال': it.stem, 'عدد مرات الظهور': it.n, 'نسبة الإتقان ٪': it.max ? pct(it.got, it.max) : '', 'صحيح': it.full, 'جزئي': it.partial, 'خطأ': it.wrong, 'متروك': it.omitted, 'متوسط الزمن (ث)': it.avgMs != null ? Math.round(it.avgMs / 1000) : '', 'عدّلوا إجابتهم ٪': it.changedPct ?? '', 'بانتظار التصحيح': it.pending }));
      const ws = window.XLSX.utils.json_to_sheet(data), wb = window.XLSX.utils.book_new();
      wb.Workbook = { Views: [{ RTL: true }] };
      window.XLSX.utils.book_append_sheet(wb, ws, 'تحليل المفردات');
      window.XLSX.writeFile(wb, `تحليل-المفردات-${J.subjectName}-الصف${J.grade}-${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch (e) { toast(e.message, 'err'); }
  };
}

// ======================= الرئيسية: لوحة المدير والمعلم =======================
async function vHome(body, app) {
  let tries = 0; const addPreview = () => { const host = body.querySelector('.dash-hero h1'); if (!host) { if (++tries < 40) setTimeout(addPreview, 150); return; } if (body.querySelector('[data-x=preview]')) return; const b = el('<div class="row" style="gap:6px;margin:6px 0 12px"><span class="small muted">👁️ عرض المنصة كما يراها الطالب:</span><button class="btn sm sea" data-x="preview" data-g="4">معاينة الصف الرابع</button><button class="btn sm sea" data-x="preview" data-g="8">معاينة الصف الثامن</button></div>'); host.after(b); b.querySelectorAll('[data-x=preview]').forEach((x) => (x.onclick = async () => { try { const r = await api('/api/preview/start', { method: 'POST', body: { grade: x.dataset.g } }); app.user = r.user; location.hash = '#/train/math' + x.dataset.g; } catch (e) { toast(e.message, 'err'); } })); }; setTimeout(addPreview, 0);
  const d = await api('/api/admin/dashboard');
  const role = app.user.role, isAdmin = role === 'admin';
  const pct = (v) => (v == null ? '—' : `${S.fmt(v)}٪`);
  const delta = d.avg30 != null && d.avgPrev != null ? Math.round((d.avg30 - d.avgPrev) * 10) / 10 : null;
  const STATUS = { open: ['مفتوحة', 'green', '🟢'], scheduled: ['مجدولة', 'gold', '🗓️'], closed: ['مغلقة', 'red', '🔒'] };
  const dt = (ms) => (ms ? new Date(ms).toLocaleDateString(LOC(), { timeZone: 'Asia/Muscat', year: 'numeric', month: '2-digit', day: '2-digit' }) : '—');
  // ---- خط تقدم الطلبة (سلسلة واحدة: متوسط الدرجات أسبوعيًا) ----
  const W = 560, H = 230, pl = 44, pr = 16, pt = 18, pb = 34;
  const pts = d.weeks.map((w, i) => ({ ...w, x: pl + (i * (W - pl - pr)) / (d.weeks.length - 1), y: w.avg == null ? null : pt + (1 - w.avg / 100) * (H - pt - pb) }));
  const have = pts.filter((p) => p.y != null);
  const line = have.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const area = have.length > 1 ? `${line} L${have[have.length - 1].x},${H - pb} L${have[0].x},${H - pb} Z` : '';
  const chart = `<svg viewBox="0 0 ${W} ${H}" class="dash-line" role="img" aria-label="متوسط الدرجات في الأسابيع الستة الأخيرة">
    <defs><linearGradient id="dl-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e6fd9" stop-opacity=".22"/><stop offset="1" stop-color="#1e6fd9" stop-opacity="0"/></linearGradient></defs>
    ${[0, 25, 50, 75, 100].map((v) => { const y = pt + (1 - v / 100) * (H - pt - pb); return `<line x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}" class="grid"/><text x="${pl - 8}" y="${y + 4}" class="ax" text-anchor="end">${v}٪</text>`; }).join('')}
    ${pts.map((p, i) => `<text x="${p.x}" y="${H - 8}" class="ax" text-anchor="${i === pts.length - 1 ? 'start' : i === 0 ? 'end' : 'middle'}">${i === pts.length - 1 ? 'هذا الأسبوع' : `الأسبوع ${i + 1}`}</text>`).join('')}
    ${area ? `<path d="${area}" fill="url(#dl-g)"/>` : ''}${line ? `<path d="${line}" class="ln"/>` : ''}
    ${have.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="5" class="pt"/><circle cx="${p.x}" cy="${p.y}" r="16" class="hit" data-tip="${esc(`${dt(p.from + 864e5)} – ${dt(p.to)}: ${S.fmt(p.avg)}٪ (${p.n} محاولة)`)}"/>`).join('')}
    ${have.length ? `<text x="${have[have.length - 1].x}" y="${have[have.length - 1].y - 12}" class="lbl" text-anchor="middle">${S.fmt(have[have.length - 1].avg)}٪</text>` : ''}
  </svg>`;
  // ---- تحليل الأداء حسب المجال المعرفي ----
  const cogRows = Object.entries(S.COG).map(([k, n]) => { const v = d.cog[k]; return `<div class="dash-bar"><span class="nm">${n}</span><span class="tr"><i style="width:${v || 0}%"></i></span><b>${pct(v)}</b></div>`; }).join('');
  const gq = ['#/admin/grading', '✍️', `التصحيح${d.pending ? ` (${d.pending} بالانتظار)` : ''}`];
  const quick = ({ admin: [['#/admin/stages', '🗓️', 'تحديد مواعيد المراحل'], ['#/admin/content', '📚', 'بنك الأسئلة والفيديوهات'], gq, ['#/admin/insights', '📊', 'تحليل النتائج وقياس الأثر']], grader: [gq], supervisor: [['#/admin/content', '✅', 'مراجعة الأسئلة واعتمادها'], ['#/admin/ranking', '🏆', 'ترتيب الطلبة والمدارس'], ['#/admin/insights', '📊', 'التقارير وقياس الأثر'], ['#/admin/notices', '🔔', 'إرسال إشعار للطلبة والمعلمين']], school: [['#/admin/ranking', '🏆', 'نتائج طلبة المدرسة'], ['#/admin/insights', '📊', 'تحليل الإتقان وقياس الأثر'], ['#/admin/notices', '🔔', 'إشعار لطلبة المدرسة']] }[role] || [])
    .map(([h, i, t]) => `<a class="dash-quick" href="${h}"><span aria-hidden="true">${i}</span>${esc(t)}<span class="chev" aria-hidden="true">‹</span></a>`).join('');
  const roleCards = [['admin', '👑', 'مدير النظام', 'إدارة المنصة والصلاحيات والاختبارات'], ['supervisor', '🏛️', 'المديرية والمشرف', 'متابعة المدارس واعتماد الأسئلة والتقارير'], ['school', '🏫', 'المدرسة', 'متابعة الطلبة والإنجاز في المدرسة'], ['grader', '🧑‍🏫', 'المعلم', 'التصحيح ومتابعة التحسن'], ['student', '🎓', 'الطالب', 'التدريب والإجابة ومتابعة النتائج']]
    .map(([k, i, n, t]) => `<div class="dash-role r-${k}"><span class="ic" aria-hidden="true">${i}</span><div><b>${n}</b> <span class="badge">${d.roles[k] || 0}</span><div class="small muted">${t}</div></div></div>`).join('');
  body.innerHTML = `
    <section class="dash-hero"><div><h1>مرحبًا بكم في لوحة ${ROLE_TITLE[role] || 'الإدارة'}</h1>
      <span class="dash-school">🏫 ${esc(d.schoolName || '')}</span>
      <p>${({ admin: 'أدِر الرحلات والمواعيد وتابع تقدم الطلبة في اختبارات TIMSS.', grader: 'صحّح الإجابات المفتوحة وتابع تقدم الطلبة.', supervisor: 'تابع المدارس، واعتمد الأسئلة، واطّلع على التقارير وقياس الأثر.', school: 'تابع طلبة مدرستك ونتائجهم وتقدمهم.' })[role] || ''}</p></div>
      <div class="dash-art" aria-hidden="true">🏰</div></section>
    <div class="dash-kpis">
      <div class="dash-kpi k1"><span class="ic">👥</span><div><span class="kt">الطلبة النشطون</span><b>${d.active}</b><span class="ks">من إجمالي ${d.students} طالبًا (آخر 30 يومًا)</span></div></div>
      <div class="dash-kpi k2"><span class="ic">📚</span><div><span class="kt">الأسئلة المنشورة</span><b>${d.published}</b><span class="ks">و${d.lessons} درسًا تفاعليًا ثلاثي الأبعاد</span></div></div>
      <div class="dash-kpi k3"><span class="ic">📈</span><div><span class="kt">متوسط الأداء</span><b>${pct(d.avg30 != null ? d.avg30 : d.avgAll)}</b><span class="ks">${delta == null ? (d.avg30 != null ? 'آخر 30 يومًا' : 'كل المحاولات المصححة') : `<span style="color:${delta >= 0 ? 'var(--green)' : 'var(--danger)'}">${delta >= 0 ? '▲' : '▼'} ${S.fmt(Math.abs(delta))}٪</span> مقارنة بالشهر السابق`}</span></div></div>
      <div class="dash-kpi k4"><span class="ic">🗓️</span><div><span class="kt">المراحل المفتوحة والقادمة</span><b>${d.upcoming}</b><span class="ks">${d.inProgress} محاولة جارية الآن</span></div></div>
    </div>
    <div class="dash-row">
      <section class="card dash-card"><h3>📈 تقدم الطلبة</h3><p class="small muted">متوسط درجات المحاولات المصححة في كل أسبوع</p>${have.length ? chart : '<p class="muted">لا توجد محاولات مصححة في الأسابيع الستة الأخيرة.</p>'}<div class="dash-tip" hidden></div></section>
      <section class="card dash-card"><h3>📊 تحليل الأداء</h3><div class="dash-big"><b>${pct(d.avgAll)}</b><span>متوسط الأداء العام (${d.gradedCount} محاولة)</span></div>${cogRows}<p class="small muted">الإتقان حسب المجال المعرفي في كل الرحلات</p></section>
      <section class="card dash-card dash-actions"><h3 class="dash-dark">📋 إدارة الاختبارات</h3>${quick}</section>
    </div>
    <div class="dash-row b">
      <section class="card dash-card"><h3>🗓️ المراحل المجدولة</h3>${d.stages.length ? `<div class="table-wrap"><table><thead><tr><th>#</th><th>المرحلة</th><th>الصف</th><th>المادة</th><th>تُفتح</th><th>تُغلق</th><th>الحالة</th></tr></thead><tbody>${d.stages.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.stageName)}</td><td>${esc(S.GRADES[x.grade])}</td><td>${esc(x.subjectName)}</td><td>${dt(x.openAt)}</td><td>${dt(x.closeAt)}</td><td><span class="badge ${STATUS[x.status][1]}">${STATUS[x.status][2]} ${STATUS[x.status][0]}</span></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">لم تُحدَّد مواعيد للمراحل بعد.</p>'}</section>
      <section class="card dash-card"><h3>🛡️ الأدوار والصلاحيات</h3><div class="dash-roles">${roleCards}</div></section>
      <section class="card dash-card"><h3>🧪 حسابات تجريبية</h3><p class="small muted">للتجربة والمحاكاة دون بيانات شخصية حقيقية.</p>${d.demo.map((u) => `<div class="dash-acc"><span>${u.role === 'grader' ? '🧑‍🏫' : '🎓'}</span><code dir="ltr">${esc(u.username)}</code><span class="small muted">${u.role === 'grader' ? 'معلم/مصحح' : S.GRADES[u.grade] || ''}</span><button class="btn sm" data-copy="${esc(u.username)}" aria-label="نسخ ${esc(u.username)}">📋</button></div>`).join('') || '<p class="muted">لا توجد.</p>'}</section>
    </div>
    ${officialCard()}`;
  // تلميح عند المرور على نقاط الخط
  const tip = body.querySelector('.dash-tip');
  body.querySelectorAll('.dash-line .hit').forEach((c) => {
    c.addEventListener('pointerenter', () => { tip.textContent = c.dataset.tip; tip.hidden = false; });
    c.addEventListener('pointerleave', () => { tip.hidden = true; });
  });
  body.querySelectorAll('[data-copy]').forEach((b) => (b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.copy); toast('نُسخ اسم المستخدم', 'ok'); } catch { toast(b.dataset.copy); } }));
}

// ======================= قياس الأثر (قبلي/بعدي) =======================
/** أول محاولة مصححة لكل طالب (قبلي) مقابل آخر محاولة (بعدي)، للطلبة الذين لهم محاولتان فأكثر */
function impactCard(im) {
  if (!im || !im.students) return '<div class="card" style="margin-top:12px"><h3>📐 قياس الأثر (قبلي / بعدي)</h3><p class="muted">يظهر عندما يكون لطلبة محاولتان مصححتان على الأقل: الأولى قبلية والأخيرة بعدية.</p></div>';
  const keys = Object.keys(S.COG).filter((k) => im.pre[k] != null || im.post[k] != null);
  const bar = (v, cls) => `<div class="imp-bar ${cls}"><i style="width:${v || 0}%"></i><b>${v == null ? '—' : v + '٪'}</b></div>`;
  const diff = im.pre.all != null && im.post.all != null ? im.post.all - im.pre.all : null;
  return `<div class="card" style="margin-top:12px"><div class="row"><h3 style="margin:0">📐 قياس الأثر (قبلي / بعدي)</h3><span class="spacer"></span><span class="small muted">${im.students} طالبًا لهم محاولتان فأكثر</span></div>
    <p>التقييم القبلي <b>${im.pre.all ?? '—'}٪</b>، والبعدي <b>${im.post.all ?? '—'}٪</b>${diff != null ? `، و<b style="color:${diff >= 0 ? 'var(--green)' : 'var(--danger)'}">${diff >= 0 ? 'التحسن' : 'التراجع'} ${Math.abs(diff)} نقطة مئوية</b>` : ''}.</p>
    <div class="table-wrap"><table><thead><tr><th>المجال</th><th>قبلي</th><th>بعدي</th><th>الفرق</th></tr></thead><tbody>${keys.map((k) => { const a = im.pre[k], b = im.post[k], dd = a != null && b != null ? b - a : null; return `<tr><td><b>${S.COG[k]}</b></td><td>${bar(a, 'pre')}</td><td>${bar(b, 'post')}</td><td>${dd == null ? '—' : `<b style="color:${dd >= 0 ? 'var(--green)' : 'var(--danger)'}">${dd >= 0 ? '+' : ''}${dd}`}</b></td></tr>`; }).join('')}</tbody></table></div>
    <p class="small muted">القبلي: أول محاولة مصححة للطالب في الرحلة. البعدي: آخر محاولة مصححة له.</p></div>`;
}

// ======================= مسابقة المدارس =======================
async function schoolsRanking(box) {
  if (!box) return;
  try {
    const d = await api(`/api/admin/schools-ranking/${curJ}`);
    if (!d.schools.length) { box.innerHTML = ''; return; }
    box.innerHTML = `<div class="card" style="margin-bottom:12px"><h3 style="margin-top:0">🏫 ترتيب المدارس (مسابقة بين المدارس)</h3>
      <div class="table-wrap"><table><thead><tr><th>المركز</th><th>المدرسة</th><th>الطلبة</th><th>أنهوا الرحلة</th><th>متوسط الاختبار النهائي</th><th>متوسط القلعة</th></tr></thead><tbody>
      ${d.schools.map((x) => `<tr class="${x.mine ? 'me' : ''}"><td><b>${x.rank ?? '—'}</b>${x.rank === 1 ? ' 🏆' : ''}</td><td>${esc(x.school)}${x.mine ? ' (مدرستك)' : ''}</td><td>${x.students}</td><td>${x.finished}</td><td>${x.finalAvg == null ? '—' : x.finalAvg + '٪'}</td><td>${x.castleAvg == null ? '—' : x.castleAvg + '٪'}</td></tr>`).join('')}
      </tbody></table></div><p class="small muted">الترتيب بمتوسط أفضل نتيجة نهائية لطلبة كل مدرسة، ثم بمتوسط القلعة عند التساوي.</p></div>`;
  } catch (e) { box.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
}

// ======================= اختبارات المعلم =======================
const TSTATE = { open: ['مفتوح', 'green'], scheduled: ['مجدول', 'gold'], closed: ['مغلق', 'red'] };
async function vTests(body) {
  const list = await api('/api/teacher/tests');
  body.innerHTML = `<div class="row" style="margin-bottom:12px"><h2 style="margin:0">📝 اختباراتي</h2><span class="spacer"></span><button class="btn primary" data-x="new">➕ اختبار جديد</button></div>
    <p class="muted">ابنِ اختبارًا من بنك الأسئلة المعتمد لشعبة أو مدرسة، وحدّد زمنه وموعده. يظهر لطلبتك في صفحتهم الرئيسية، ويُصحَّح آليًا، والإجابات المفتوحة تصلك في «التصحيح».</p>
    ${list.length ? `<div class="stack">${list.map((t) => `<div class="card tight"><div class="row" style="gap:8px;flex-wrap:wrap"><b style="font-size:1.1rem">${esc(t.title)}</b><span class="badge ${TSTATE[t.state][1]}">${TSTATE[t.state][0]}</span><span class="badge sea">${esc(t.journeyName)} — ${esc(S.GRADES[t.grade])}</span><span class="spacer"></span>
      <button class="btn sm" data-res="${t.id}">📊 النتائج (${t.attempts})</button><button class="btn sm" data-edit="${t.id}">تعديل</button><button class="btn sm danger" data-del="${t.id}">حذف</button></div>
      <div class="small muted" style="margin-top:6px">${t.count} سؤالًا • ${t.durationMin ? t.durationMin + ' دقيقة' : 'بلا مؤقت'} • النجاح ${t.passPercent}٪ • ${t.maxAttempts} ${t.maxAttempts === 1 ? 'محاولة' : 'محاولات'} • ${esc(t.school || 'كل المدارس')}${t.section ? ' — الشعبة ' + esc(t.section) : ''}${t.openAt ? ' • يُفتح ' + fmtDateTime(t.openAt) : ''}${t.closeAt ? ' • يُغلق ' + fmtDateTime(t.closeAt) : ''}${t.avg != null ? ` • المتوسط <b>${S.fmt(t.avg)}٪</b>` : ''}${t.pending ? ` • <a href="#/admin/grading">${t.pending} بانتظار التصحيح</a>` : ''}${t.owner ? ' • المعلم: ' + esc(t.owner) : ''}</div></div>`).join('')}</div>` : '<div class="card"><p class="muted">لم تنشئ أي اختبار بعد. اضغط «➕ اختبار جديد».</p></div>'}`;
  body.querySelector('[data-x=new]').onclick = () => editTest(null, () => vTests(body));
  body.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => editTest(list.find((t) => t.id === +b.dataset.edit), () => vTests(body))));
  body.querySelectorAll('[data-res]').forEach((b) => (b.onclick = () => testResults(+b.dataset.res)));
  body.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => {
    const t = list.find((x) => x.id === +b.dataset.del);
    if (!(await confirmDialog(`حذف اختبار «${t.title}» ومحاولاته (${t.attempts})؟ لا يمكن التراجع.`, { ok: 'احذف' }))) return;
    try { await api(`/api/teacher/tests/${t.id}`, { method: 'DELETE' }); toast('حُذف الاختبار', 'ok'); vTests(body); } catch (e) { toast(e.message, 'err'); }
  }));
}
async function editTest(t, done) {
  const classes = await api('/api/teacher/classes');
  const st = { journey: t ? t.journey : JK[0], sel: t ? [...t.qids] : [], bank: [], f: { domain: '', cog: '', diff: '', q: '' } };
  const schools = Object.keys(classes).filter(Boolean);
  const m = modal(`<h3>${t ? 'تعديل الاختبار' : '📝 اختبار جديد'}</h3>
    <form class="stack" data-r="f">
      <div class="grid2" style="grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">
        <label class="field"><span>عنوان الاختبار</span><input type="text" name="title" maxlength="120" value="${esc(t ? t.title : '')}" placeholder="مثال: اختبار قصير — الكسور"></label>
        <label class="field"><span>الرحلة</span><select name="journey">${JK.map((j) => `<option value="${j}" ${j === st.journey ? 'selected' : ''}>${esc(jLabel(j))}</option>`).join('')}</select></label>
        <label class="field"><span>المدرسة</span><select name="school"><option value="">كل المدارس</option>${schools.map((x) => `<option ${t && t.school === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
        <label class="field"><span>الشعبة</span><select name="section"></select></label>
        <label class="field"><span>المدة بالدقائق (0 = بلا مؤقت)</span><input type="number" name="durationMin" min="0" max="240" value="${t ? t.durationMin : 20}"></label>
        <label class="field"><span>حد النجاح ٪</span><input type="number" name="passPercent" min="0" max="100" value="${t ? t.passPercent : 60}"></label>
        <label class="field"><span>عدد المحاولات</span><input type="number" name="maxAttempts" min="1" max="10" value="${t ? t.maxAttempts : 1}"></label>
        <label class="check" style="align-self:end"><input type="checkbox" name="shuffle" ${t && t.shuffle ? 'checked' : ''}> ترتيب عشوائي للأسئلة لكل طالب</label>
        <label class="field"><span>موعد الفتح (اختياري)</span><input type="datetime-local" name="openAt" value="${t ? S.utcToOmanLocal(t.openAt) : ''}"></label>
        <label class="field"><span>موعد الإغلاق (اختياري)</span><input type="datetime-local" name="closeAt" value="${t ? S.utcToOmanLocal(t.closeAt) : ''}"></label>
      </div>
      <div class="card tight"><div class="row" style="gap:6px;flex-wrap:wrap;align-items:center"><b>الأسئلة المختارة: <span data-r="cnt">0</span></b><span class="spacer"></span>
        <label class="small">🎲 اختر عشوائيًا <input type="number" data-r="rn" min="1" max="60" value="10" style="width:64px"></label><button type="button" class="btn sm" data-x="rand">من الأسئلة الظاهرة</button><button type="button" class="btn sm danger" data-x="clear">إلغاء الكل</button></div>
        <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:8px">
          <select data-f="domain"></select>
          <select data-f="cog"><option value="">كل المجالات المعرفية</option>${Object.entries(S.COG).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select>
          <select data-f="diff"><option value="">كل الصعوبات</option>${Object.entries(S.DIFF).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select>
          <input type="search" data-f="q" placeholder="بحث في نص السؤال" style="flex:1;min-width:160px"></div>
        <div data-r="bank" style="max-height:44vh;overflow:auto;margin-top:8px"></div></div>
    </form>
    <div class="actions"><button class="btn" data-close>إلغاء</button><button class="btn primary" data-x="save">حفظ الاختبار</button></div>`, { wide: true });
  const f = m.root.querySelector('[data-r=f]'), $m = (x) => m.root.querySelector(x);
  const fillSections = () => { const list = (classes[f.school.value] || Object.values(classes).flat()).filter((c) => S.JOURNEYS[f.journey.value].grade === c.grade); f.section.innerHTML = '<option value="">كل الشعب</option>' + [...new Set(list.map((c) => c.section).filter(Boolean))].sort().map((x) => `<option ${t && t.section === x ? 'selected' : ''}>${esc(x)}</option>`).join(''); };
  const fillDomains = () => { $m('[data-f=domain]').innerHTML = '<option value="">كل مجالات المحتوى</option>' + Object.entries(S.JOURNEYS[st.journey].tracks).map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join(''); };
  const visible = () => st.bank.filter((x) => (!st.f.domain || x.domain === st.f.domain) && (!st.f.cog || x.cog === st.f.cog) && (!st.f.diff || x.diff === st.f.diff) && (!st.f.q || x.stem.includes(st.f.q)));
  const draw = () => {
    $m('[data-r=cnt]').textContent = st.sel.length;
    const v = visible();
    $m('[data-r=bank]').innerHTML = v.length ? v.slice(0, 300).map((x) => `<label class="tq-row ${st.sel.includes(x.id) ? 'on' : ''}"><input type="checkbox" data-q="${x.id}" ${st.sel.includes(x.id) ? 'checked' : ''}><span class="small muted">#${x.id}</span><span class="badge sea">${esc(S.JOURNEYS[st.journey].tracks[x.domain] || '')}</span>${x.cog ? `<span class="badge">${S.COG[x.cog]}</span>` : ''}${x.diff ? `<span class="badge">${S.DIFF[x.diff]}</span>` : ''}${x.fig ? '<span title="فيه صورة">🖼️</span>' : ''}<span class="tq-stem">${esc(x.stem)}</span></label>`).join('') + (v.length > 300 ? '<p class="small muted">يظهر أول 300 سؤال؛ استخدم التصفية.</p>' : '') : '<p class="muted">لا توجد أسئلة بهذه التصفية.</p>';
    $m('[data-r=bank]').querySelectorAll('[data-q]').forEach((c) => (c.onchange = () => { const id = +c.dataset.q; st.sel = c.checked ? st.sel.concat(id) : st.sel.filter((x) => x !== id); c.closest('.tq-row').classList.toggle('on', c.checked); $m('[data-r=cnt]').textContent = st.sel.length; }));
  };
  const loadBank = async () => { st.bank = await api(`/api/teacher/questions?journey=${st.journey}`); draw(); };
  f.journey.onchange = () => { if (st.sel.length && !confirm('تغيير الرحلة يلغي الأسئلة المختارة. متابعة؟')) { f.journey.value = st.journey; return; } st.journey = f.journey.value; st.sel = []; fillDomains(); fillSections(); loadBank(); };
  f.school.onchange = fillSections;
  m.root.querySelectorAll('[data-f]').forEach((x) => (x.oninput = () => { st.f[x.dataset.f] = x.value.trim(); draw(); }));
  $m('[data-x=rand]').onclick = () => { const n = Math.max(1, +$m('[data-r=rn]').value || 10), pool = visible().filter((x) => !st.sel.includes(x.id)); for (let i = pool.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [pool[i], pool[k]] = [pool[k], pool[i]]; } st.sel = st.sel.concat(pool.slice(0, n).map((x) => x.id)).slice(0, 60); draw(); };
  $m('[data-x=clear]').onclick = () => { st.sel = []; draw(); };
  $m('[data-x=save]').onclick = async () => {
    const d = { title: f.title.value, journey: st.journey, school: f.school.value, section: f.section.value, durationMin: +f.durationMin.value, passPercent: +f.passPercent.value, maxAttempts: +f.maxAttempts.value, shuffle: f.shuffle.checked, openAt: S.omanLocalToUtc(f.openAt.value), closeAt: S.omanLocalToUtc(f.closeAt.value), qids: st.sel };
    try { await api(t ? `/api/teacher/tests/${t.id}` : '/api/teacher/tests', { method: t ? 'PUT' : 'POST', body: d }); toast('حُفظ الاختبار، ويظهر الآن لطلبة الشعبة', 'ok'); m.close(); done(); } catch (e) { toast(e.message, 'err'); }
  };
  fillDomains(); fillSections(); loadBank();
}
async function testResults(id) {
  const d = await api(`/api/teacher/tests/${id}/results`);
  const STAT = { in_progress: ['يحلّ الآن', 'gold'], pending_grading: ['بانتظار التصحيح', 'sea'], graded: ['مصحح', 'green'] };
  const J = S.JOURNEYS[d.test.journey];
  modal(`<h3>📊 نتائج «${esc(d.test.title)}»</h3>
    <p class="muted small">${d.attempts.length} محاولة${d.test.avg != null ? ` • المتوسط ${S.fmt(d.test.avg)}٪` : ''}${d.test.pending ? ` • <a href="#/admin/grading" data-close>${d.test.pending} بانتظار التصحيح</a>` : ''}</p>
    ${d.attempts.length ? `<div class="table-wrap"><table><thead><tr><th>الطالب</th><th>الشعبة</th><th>الحالة</th><th>الدرجة</th><th>التسليم</th></tr></thead><tbody>${d.attempts.map((a) => `<tr><td>${esc(a.name)}</td><td>${esc(a.section || '')}</td><td><span class="badge ${STAT[a.status][1]}">${STAT[a.status][0]}</span></td><td>${a.percent == null ? '—' : `<b style="color:${a.passed ? 'var(--green)' : 'var(--danger)'}">${S.fmt(a.percent)}٪</b>`}</td><td class="small">${a.submittedAt ? fmtDateTime(a.submittedAt) : '—'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">لم يبدأ أي طالب بعد.</p>'}
    ${d.items.length ? `<h3 style="margin-top:14px">إتقان كل سؤال (الأصعب أولًا)</h3>${d.items.map((x) => { const p = x.max ? Math.round((x.got / x.max) * 100) : 0; return `<div class="insight-row"><b class="small" style="max-width:55%">#${x.id} ${esc(x.stem)}</b><div class="meter"><span style="width:${p}%;background:${p >= 70 ? 'var(--green)' : p >= 40 ? 'var(--gold)' : 'var(--danger)'}"></span></div><span>${p}٪ <span class="small muted" dir="ltr">(${x.n})</span></span></div>`; }).join('')}` : ''}
    <div class="actions"><button class="btn" data-close>إغلاق</button></div>`, { wide: true });
  void J;
}
