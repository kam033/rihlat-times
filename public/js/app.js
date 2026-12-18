// نقطة الدخول: الموجّه، تسجيل الدخول، والشريط العلوي
import { el, esc, api, toast } from './ui.js';
import { castleSVG } from './art.js';
import * as St from './student.js';
import { viewAdmin } from './admin.js';
import { initI18n } from './i18n.js';

const root = document.getElementById('app');
const app = {
  user: null, info: { competitionName: 'رحلة تايمز', schoolName: '', godot: false },
  settingsLite() { return { competitionName: this.info.competitionName, schoolName: this.info.schoolName, licensePhrase: this.info.licensePhrase || 'بعلمك وطموحك تُسهم في بناء مستقبل عُمان.' }; },
  async refreshInfo() { try { this.info = await api('/api/public/info'); document.title = this.info.competitionName; } catch { /* تجاهل */ } },
};
let cleanup = null;

function topbar() {
  const u = app.user;
  const links = u.preview ? '<span class="badge gold">👁️ معاينة الطالب</span><button class="btn sm gold" data-x="endprev">🔙 إنهاء المعاينة</button>'
    : u.guest ? '<span class="badge gold">👤 وضع الزائر — تدريب فقط</span>'
    : u.role === 'student'
    ? '<a class="btn sm" href="#/home">الخريطة</a><a class="btn sm" href="#/passport">جواز الرحلة</a>'
    : '';
  return el(`<header><div class="topbar">
      <a class="brand" href="#/"><img src="/img/icon.svg" alt=""><b>${esc(app.info.competitionName)}</b></a>
      <span class="spacer"></span>
      <nav>${links}</nav>
      <span class="who">${esc(u.name)}${u.role !== 'student' ? ` · ${({ admin: 'مدير النظام', grader: 'معلم', supervisor: 'المديرية والمشرف', school: 'حساب مدرسة' })[u.role] || ''}` : ''}</span>
      <button class="btn sm" data-x="logout">${u.guest ? 'تسجيل الدخول' : 'خروج'}</button>
    </div><div class="omani-band"></div></header>`);
}

function viewLogin() {
  root.innerHTML = '';
  const v = el(`<div class="login-wrap"><form class="card login-card stack">
      <div class="hero">${castleSVG(160)}</div>
      <h1 style="text-align:center;margin:0">${esc(app.info.competitionName)}</h1>
      <p class="muted" style="text-align:center">${esc(app.info.schoolName)}</p>
      <label class="field"><span>اسم المستخدم</span><input type="text" name="u" dir="ltr" autocomplete="username" required></label>
      <label class="field"><span>كلمة المرور</span><input type="password" name="p" dir="ltr" autocomplete="current-password" required></label>
      <div class="notice err hidden" data-r="err"></div>
      <button class="btn primary lg">دخول</button>
      <button type="button" class="btn" data-r="quick">🔑 دخول سريع برمز المدرسة</button>
      <div class="guest-row"><button type="button" class="btn sea" data-guest="4">🎓 زائر — الصف الرابع</button><button type="button" class="btn sea" data-guest="8">🎓 زائر — الصف الثامن</button></div>
      <p class="small muted" style="text-align:center;margin:0">بدون حساب: تدريب واختبار محاكٍ في الرياضيات والعلوم، تختار فيه المادة وعدد الأسئلة.</p>
      <p class="small muted" style="text-align:center">«بعلمك وطموحك تُسهم في بناء مستقبل عُمان.»</p>
    </form></div>`);
  root.appendChild(v);
  const f = v.querySelector('form');
  f.onsubmit = async (e) => {
    e.preventDefault();
    const err = v.querySelector('[data-r=err]');
    err.classList.add('hidden');
    try {
      const r = await api('/api/login', { method: 'POST', body: { username: f.u.value, password: f.p.value }, noAuthRedirect: true });
      app.user = r.user;
      const target = r.user.role === 'student' ? '#/home' : '#/admin/home';
      if (location.hash === target) route(); else location.hash = target;
    } catch (ex) { err.textContent = ex.message; err.classList.remove('hidden'); }
  };
  v.querySelector('[data-r=quick]').onclick = () => viewQuickLogin();
  v.querySelectorAll('[data-guest]').forEach((b) => (b.onclick = async () => {
    const err = v.querySelector('[data-r=err]'); err.classList.add('hidden');
    try { const r = await api('/api/guest', { method: 'POST', body: { grade: b.dataset.guest }, noAuthRedirect: true }); app.user = r.user; location.hash = '#/train/math' + r.user.grade; }
    catch (ex) { err.textContent = ex.message; err.classList.remove('hidden'); }
  }));
}

/** الدخول السريع للطالب: المدرسة ورمزها، ثم الشعبة واسمه، ثم رمزه الخاص */
async function viewQuickLogin() {
  root.innerHTML = '';
  const v = el(`<div class="login-wrap"><form class="card login-card stack" autocomplete="off">
      <h1 style="text-align:center;margin:0">🔑 دخول سريع</h1>
      <p class="muted small" style="text-align:center">اختر مدرستك واكتب رمزها، ثم اختر شعبتك واسمك، واكتب رمزك.</p>
      <label class="field"><span>المدرسة</span><select name="school"><option value="">جارٍ التحميل…</option></select></label>
      <label class="field"><span>رمز المدرسة</span><input type="text" name="code" dir="ltr" autocapitalize="characters"></label>
      <button type="button" class="btn" data-r="check">تحقق</button>
      <div data-r="step2" class="stack hidden">
        <label class="field"><span>الشعبة</span><select name="section"></select></label>
        <label class="field"><span>اسمك</span><select name="stu"></select></label>
        <label class="field"><span>رمزك (كلمة مرورك)</span><input type="password" name="pass" dir="ltr" inputmode="text"></label>
        <button class="btn primary lg">دخول</button>
      </div>
      <div class="notice err hidden" data-r="err"></div>
      <button type="button" class="btn sm ghost" data-r="back">→ الدخول باسم المستخدم</button>
    </form></div>`);
  root.appendChild(v);
  const f = v.querySelector('form'), err = v.querySelector('[data-r=err]');
  const showErr = (m) => { err.textContent = m; err.classList.toggle('hidden', !m); };
  v.querySelector('[data-r=back]').onclick = () => viewLogin();
  try {
    const r = await api('/api/quick/schools', { noAuthRedirect: true });
    f.school.innerHTML = r.schools.length ? '<option value="">اختر المدرسة</option>' + r.schools.map((x) => `<option>${esc(x)}</option>`).join('') : '<option value="">لم تُفعَّل رموز المدارس بعد</option>';
  } catch (e) { showErr(e.message); }
  let groups = [];
  const fillNames = () => { const g = groups.find((x) => x.section === f.section.value) || { students: [] }; f.stu.innerHTML = g.students.map((s0) => `<option value="${s0.id}">${esc(s0.name)}</option>`).join(''); };
  v.querySelector('[data-r=check]').onclick = async () => {
    showErr('');
    try {
      const r = await api('/api/quick/school', { method: 'POST', body: { school: f.school.value, code: f.code.value }, noAuthRedirect: true });
      groups = r.sections; f.section.innerHTML = groups.map((g) => `<option>${esc(g.section)}</option>`).join(''); fillNames();
      v.querySelector('[data-r=step2]').classList.remove('hidden'); f.school.disabled = true; f.code.disabled = true;
    } catch (e) { showErr(e.message); }
  };
  f.section.onchange = fillNames;
  f.onsubmit = async (e) => {
    e.preventDefault(); showErr('');
    try {
      const r = await api('/api/quick/login', { method: 'POST', body: { school: f.school.value, code: f.code.value, id: f.stu.value, pass: f.pass.value }, noAuthRedirect: true });
      app.user = r.user; if (location.hash === '#/home') route(); else location.hash = '#/home';
    } catch (ex) { showErr(ex.message); }
  };
}

async function route() {
  if (cleanup) { try { cleanup(); } catch { /* تجاهل */ } cleanup = null; }
  const hash = location.hash.replace(/^#\/?/, '');
  const [name, arg] = hash.split('/');
  if (name === 'login' || !app.user) {
    if (!app.user) {
      try { app.user = (await api('/api/me', { noAuthRedirect: true })).user; } catch { app.user = null; }
    }
    if (!app.user) return viewLogin();
    if (name === 'login') { location.hash = '#/'; return; }
  }
  const u = app.user;
  const isStaff = u.role !== 'student';
  const full = name === 'attempt' || name === 'practice'; // شاشة الاختبار بملء الشاشة
  root.innerHTML = '';
  if (!full) {
    const tb = topbar();
    const ep = tb.querySelector('[data-x=endprev]'); if (ep) ep.onclick = async () => { try { const r = await api('/api/preview/end', { method: 'POST' }); app.user = r.user; location.hash = '#/admin/home'; } catch (e) { app.user = null; location.hash = '#/login'; } };
    tb.querySelector('[data-x=logout]').onclick = async () => { try { await api('/api/logout', { method: 'POST' }); } catch { /* تجاهل */ } app.user = null; location.hash = '#/login'; };
    root.appendChild(tb);
  }
  const main = document.createElement('main');
  root.appendChild(main);
  try {
    if (isStaff) {
      if (name === 'admin') cleanup = await viewAdmin(main, app, arg);
      else { location.hash = '#/admin/home'; }
      return;
    }
    document.body.classList.toggle('g4', u.grade === '4');
    if (u.guest && !['train', 'lesson', 'videos'].includes(name)) { location.hash = '#/train/math' + u.grade; return; }
    switch (name) {
      case 'castle': cleanup = await St.viewCastle(main, app, arg); break;
      case 'attempt': cleanup = await St.viewAttempt(main, app, arg); break;
      case 'result': cleanup = await St.viewResult(main, app, arg); break;
      case 'passport': cleanup = await St.viewPassport(main, app); break;
      case 'practice': cleanup = await St.viewPractice(main, app); break;
      case 'train': cleanup = await St.viewTrain(main, app, (arg || '').split('?')[0]); break;
      case 'ranking': cleanup = await St.viewRanking(main, app, arg); break;
      case 'videos': cleanup = await St.viewVideos(main, app, arg); break;
      case 'lesson': {
        const kind = (arg || '').split('?')[0];
        if (kind === 'live') cleanup = await (await import('./lessons/live2d.js')).viewLive(main, app);
        else if (kind === 'circuit' || kind === 'sky') cleanup = await (await import('./lessons/science3d.js')).viewScience(main, app, kind);
        else if (['frac', 'cubes', 'area', 'graph', 'angles', 'balance'].includes(kind)) cleanup = await (await import('./lessons/math3d.js')).viewMath(main, app, kind);
        else if (['plant', 'magnet', 'shadow', 'water', 'matter', 'rocks'].includes(kind)) cleanup = await (await import('./lessons/nature3d.js')).viewNature(main, app, kind);
        else cleanup = await (await import('./lessons/reflect3d.js')).viewLesson(main, app);
        break;
      }
      case 'j': case 'home': cleanup = await St.viewHome(main, app, arg); break;
      default: location.hash = '#/home';
    }
  } catch (e) {
    if (e.status === 401) return;
    main.innerHTML = `<div class="page"><div class="notice err">${esc(e.message)}</div><p><a class="btn" href="#/">العودة</a></p></div>`;
    console.error(e);
  }
}

window.addEventListener('hashchange', route);
window.addEventListener('unhandledrejection', (e) => { if (e.reason && e.reason.message) toast(e.reason.message, 'err'); });
initI18n();
(async () => { await app.refreshInfo(); if (document.documentElement.lang === 'en') document.title = 'TIMSS Journey'; route(); })();
