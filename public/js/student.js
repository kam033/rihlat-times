// واجهات الطالب: رحلتا الرياضيات والعلوم، القلعة وأبوابها، النتيجة والتغذية الراجعة، جواز الرحلة، التمرين، المراكز
import { el, esc, api, toast, modal, confirmDialog, reviewDialog, shareDialog, fmtDateTime, fmtDate, fmtPct, relTime, safeStorage, S, openVideo } from './ui.js';
import { mapSVG, STAGE_ART, doorSVG, castleSVG, shipSVG, khanjarSVG, lockSVG, checkSVG } from './art.js';
import { drawCertificate, downloadPdf, badgeSVG, certTier } from './cert.js';
import { Board } from './board.js';
import { renderQuiz } from './quiz.js';
import { pickDialog, hasChoice, replay, collectionHtml, MONSTERS, hpFor, gateGame, suggested } from './battle.js';
import { renderQuestion, questionAnswered, procTracker, procBadge, fmtMs } from './qrender.js';
import { showInk, scratchPens } from './ink.js';
import { officialCard } from './resources.js';
import { levelForStage } from './rope.js';
import { toolsButton, closeTools } from './tools.js';
import { geoDock } from './geotools.js';

const STATE_LABEL = {
  completed: ['مكتملة', 'green'], current: ['متاحة الآن', 'gold'], locked: ['مقفلة', ''], failed: ['لم تُجتز', 'red'],
  pending: ['بانتظار التصحيح', 'sea'], awaiting_release: ['بانتظار نشر النتيجة', 'sea'],
};
const GLYPH = { numbers: '١٢٣', algebra: 'س+ص', geometry: '△', data: '▥', life: '🌿', physical: '⚡', earth: '🌍', biology: '🧬', physics: '⚗' };
const SUBJ_ICON = { math: '📐', sci: '🔬', read: '📖', pisa: '🌍', icils: '💻' };

function reasonText(st, offset) {
  if (st.state === 'awaiting_release') return `سُلِّمت محاولتك. تُنشر النتيجة ${st.releaseAt ? fmtDateTime(st.releaseAt) : 'عند إغلاق الاختبار لجميع الطلبة'}.`;
  switch (st.reason) {
    case 'prereq': return st.key === 'ship' ? 'تُفتح بعد اجتياز مرحلة القلعة والحصول على رخصة الانتقال.' : 'تُفتح بعد اجتياز مرحلة السفينة.';
    case 'not_open': return `تُفتح ${fmtDateTime(st.openAt)} — ${relTime(st.openAt, offset)}`;
    case 'closed': return `أُغلقت هذه المرحلة ${fmtDateTime(st.closeAt)}.`;
    case 'pending': return 'محاولتك بانتظار تصحيح الإجابات المفتوحة. ستظهر النتيجة بعد اعتمادها.';
    case 'no_attempts': return `استنفدت المحاولات المسموحة (${st.maxAttempts}).`;
    case 'need_track': return 'اختر بابك في القلعة لتبدأ.';
    default: return '';
  }
}
/** من يصحح المرحلة: الأولى والثانية أسئلة موضوعية يصححها البرنامج، والثالثة مقاليها للمعلم */
const gradeNote = (k) => (k === 'khanjar' ? '📝 اختبار شامل: أسئلة موضوعية يصححها البرنامج، وأسئلة مقالية يصححها المعلم' : '✅ أسئلة موضوعية يصححها البرنامج آليًا');
function stageInfo(st) {
  const parts = [`${st.count} أسئلة`];
  if (st.durationMin) parts.push(`${st.durationMin} دقيقة`);
  parts.push(`حد النجاح ${S.fmt(st.passPercent)}٪`, `المحاولات ${st.used}/${st.maxAttempts}`);
  if (st.closeAt) parts.push(`يُغلق ${fmtDateTime(st.closeAt)}`);
  return parts.join(' · ');
}

const ENTRY = safeStorage();
/** يسأل الطالب: الدخول عبر اللعبة (الحصول على المفتاح) أو مباشرة. يتذكّر آخر اختيار ويبرزه. يعيد 'game' أو 'direct' أو null. */
function entryDialog() {
  let last = 'game'; try { last = ENTRY.getItem('entry-way') || 'game'; } catch { /* تجاهل */ }
  return new Promise((resolve) => {
    let pick = null;
    const m = modal(`<h3>🚪 كيف تريد الدخول إلى الأسئلة؟</h3>
      <p class="muted small">اختر ما يناسبك. طريقة الدخول لا تغيّر الأسئلة ولا الدرجة ولا عدد المحاولات.</p>
      <div class="entry-ways">
        <button class="entry-way ${last === 'game' ? 'last' : ''}" data-w="game"><span class="ew-ico">🪢🔑</span><b>الدخول عبر اللعبة</b><span class="small muted">حلّ ٤ مسائل في شدّ الحبل لتحصل على مفتاح باب الأسئلة.</span></button>
        <button class="entry-way ${last === 'direct' ? 'last' : ''}" data-w="direct"><span class="ew-ico">➜🚪</span><b>دخول مباشر</b><span class="small muted">ادخل إلى الأسئلة فورًا بلا لعبة.</span></button>
      </div><div class="actions"><button class="btn" data-close>إلغاء</button></div>`, { onClose: () => resolve(pick) });
    m.root.querySelectorAll('[data-w]').forEach((b) => { b.onclick = () => { pick = b.dataset.w; try { ENTRY.setItem('entry-way', pick); } catch { /* تجاهل */ } m.close(); }; });
    m.root.querySelector(`[data-w="${last}"]`)?.focus();
  });
}

export async function startStage(journey, stage, st) {
  if (!st.inProgressId) {
    // طريقة الدخول اختيارية: عبر بوابة شدّ الحبل (المفتاح) أو دخول مباشر. البوابة لا تؤثر في الدرجة ولا في المحاولات.
    const way = await entryDialog();
    if (!way) return;
    var won;
    if (way === 'game') { won = await gateGame({ stage, track: st.track || '' }); if (!won) return; } // المؤقت لا يبدأ قبل الفوز
    else { let hero = 'boy'; try { hero = ENTRY.getItem('battle-hero') || 'boy'; } catch { /* تجاهل */ } won = { hero, monster: suggested({ stage, track: st.track || '' }) }; }
    const ok = await confirmDialog(`ستبدأ محاولة رسمية في ${S.STAGES[stage].name}: ${st.count} أسئلة${st.durationMin ? ` خلال ${st.durationMin} دقيقة. يبدأ المؤقت فورًا ويستمر حتى لو أغلقت الصفحة` : ''}. المحاولات المتبقية: ${st.maxAttempts - st.used}. هل أنت مستعد؟`, { ok: 'ابدأ' });
    if (!ok) return;
  }
  try {
    const r = await api('/api/attempts/start', { method: 'POST', body: { journey, stage } });
    // البطل والوحش من بوابة شدّ الحبل يُحفظان مع المحاولة، فلا تظهر نافذة الاختيار مرة أخرى
    if (won && !r.resumed) await api(`/api/attempts/${r.id}/battle`, { method: 'POST', body: won }).catch(() => {});
    location.hash = `#/attempt/${r.id}`;
  }
  catch (e) { toast(e.message, 'err'); }
}

export function showLicense(lic, settings) {
  const m = modal(`<h3>رخصة الانتقال إلى المرحلة الثانية — ${esc(lic.journeyName || '')}</h3><div class="certview" data-r="c"><p class="muted">جارٍ إعداد الرخصة…</p></div>
    <div class="actions"><button class="btn" data-close>إغلاق</button><button class="btn primary" data-r="dl" disabled>تنزيل PDF</button></div>`, { wide: true });
  drawCertificate('license', lic, settings).then((cv) => {
    const box = m.root.querySelector('[data-r=c]'); box.innerHTML = ''; box.appendChild(cv);
    cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', `رخصة الانتقال باسم ${lic.name}`);
    const b = m.root.querySelector('[data-r=dl]'); b.disabled = false;
    b.onclick = () => downloadPdf(cv, `رخصة-الانتقال-${lic.subjectName || ''}-${lic.name}.pdf`).catch((e) => toast(e.message, 'err'));
  });
}
export function showCertificate(badge, settings) {
  const tier = certTier(badge.percent);
  const m = modal(`<h3>${tier ? `${tier.icon} الشهادة ${tier.name} — ` : ''}وسام الخنجر العُماني — ${esc(badge.journeyName || '')}</h3>${tier ? `<p class="small muted" style="text-align:center;margin:0">مستويات الشهادة: 🥉 البرونزية 60–69٪ • 🥈 الفضية 70–79٪ • 🥇 الذهبية 80–89٪ • 💎 الماسية 90–100٪</p>` : ''}<div style="text-align:center">${badgeSVG(badge.name)}</div><div class="certview" data-r="c"><p class="muted">جارٍ إعداد الشهادة…</p></div>
    <div class="actions"><button class="btn" data-close>إغلاق</button><button class="btn primary" data-r="dl" disabled>تنزيل شهادة الإنجاز PDF</button></div>`, { wide: true });
  drawCertificate('badge', badge, settings).then((cv) => {
    const box = m.root.querySelector('[data-r=c]'); box.innerHTML = ''; box.appendChild(cv);
    const b = m.root.querySelector('[data-r=dl]'); b.disabled = false;
    b.onclick = () => downloadPdf(cv, `شهادة-الإنجاز-${badge.subjectName || ''}-${badge.name}.pdf`).catch((e) => toast(e.message, 'err'));
  });
}

// ---------- أدوات المشهد السينمائي ----------
function can3d() { try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); } catch { return false; } }
function lowEnd() { return /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (navigator.hardwareConcurrency || 4) <= 4 || (navigator.deviceMemory || 4) <= 4; }
const CINE_DOOR_MONSTER = { numbers: 'golem', algebra: 'genie', geometry: 'dragon', data: 'falcon', life: 'serpent', biology: 'serpent', earth: 'serpent', physical: 'salamander', physics: 'salamander', chemistry: 'salamander' };
// وحش كل باب في المشهد ثلاثي الأبعاد هو نفسه وحش المسار في الخريطة العادية (التنين للخنجر فقط)
const cineMonster = (track) => suggested({ stage: 'castle', track }) || CINE_DOOR_MONSTER[track] || 'golem';
function cineMonsterInfo(id, j) {
  const m = MONSTERS[id] || {};
  return { name: m.name || '', tag: m.tag || '', img: `/img/battle/${id}.webp`, domain: j && j.trackName ? j.trackName : '' };
}
/** بيانات إعادة المعركة من نتيجة منشورة (لا تغيّر أي درجة) */
function cineReplay(att) {
  const r = att.result;
  const max = r.max || att.questions.reduce((s, q) => s + (+q.points || 0), 0);
  const steps = att.questions.map((q, k) => { const sc = (r.scores || {})[q.id] || {}; const got = +sc.points || 0, qm = +q.points || q.parts.reduce((t, p) => t + (+p.pts || 1), 0); return { k, got, lost: Math.max(0, qm - got) }; });
  const monster = (att.battle && att.battle.monster) || (att.stage === 'castle' ? cineMonster(att.track) : att.stage === 'khanjar' ? 'dragon' : 'serpent');
  return { gateKey: att.track || att.stage, stageName: att.trackName || att.stageName, monster, steps, hp: hpFor(max, att.passPercent), total: r.total, max, won: !!r.passed, domain: att.trackName || '', level: levelForStage(att.stage) };
}

function journeyTabs(data, active, base = '#/j/') {
  return `<nav class="journey-tabs" aria-label="الرحلات">${Object.values(data.journeys).map((J) =>
    `<a href="${base}${J.key}" class="${J.key === active ? 'active' : ''}">${SUBJ_ICON[J.subject]} ${esc(J.name)}</a>`).join('')}</nav>`;
}

// ======================= الرئيسية: خريطة الرحلة =======================
export async function viewHome(root, app, jkey) {
  const store = safeStorage();
  let data = await api('/api/me/journeys');
  const keys = Object.keys(data.journeys);
  if (!keys.length) { root.innerHTML = '<div class="page"><div class="notice warn">لم يُحدَّد صفك بعد. راجع إدارة المسابقة.</div></div>'; return; }
  if (!data.journeys[jkey]) jkey = (store && keys.includes(store.getItem('rihla-j')) && store.getItem('rihla-j')) || keys[0];
  if (store) try { store.setItem('rihla-j', jkey); } catch { /* تجاهل */ }
  let offset = data.serverNow - Date.now();
  // الخريطة ثنائية الأبعاد هي الافتراضية (خفيفة وفورية)؛ المشهد ثلاثي الأبعاد يُحمَّل فقط عند اختياره
  const has3d = can3d();
  let mode = (store && store.getItem('rihla-view')) || (has3d && !lowEnd() ? '3d' : '2d');
  if (!has3d) mode = '2d';
  root.innerHTML = '';
  const page = el(`<div class="page">
    <div class="row" style="margin-bottom:10px">
      <div><h1>${esc(app.info.competitionName)}</h1><div class="muted">مرحبًا ${esc(data.user.name)}${data.user.school ? ' · ' + esc(data.user.school) : ''}</div>
        <div class="grade-pick" role="group" aria-label="صفك"><span>صفك:</span>${['4', '8'].map((g) => `<button type="button" class="btn sm ${data.user.grade === g ? 'primary' : ''}" data-grade="${g}" aria-pressed="${data.user.grade === g}">${esc(S.GRADES[g] || (g === '4' ? 'الصف الرابع' : 'الصف الثامن'))}</button>`).join('')}</div><div data-r="pts" style="margin-top:8px"></div></div>
      <span class="spacer"></span><a class="btn" data-r="vids" href="#/videos/">📺 فيديوهات المراجعة</a><a class="btn" href="#/pages">📚 ملخصات الكتاب</a><a class="btn" href="#/practice">وضع التمرين</a><a class="btn" href="#/train/${jkey}">🪜 التدريب المتدرّج</a><a class="btn gold" href="#/passport">جواز الرحلة</a>
    </div>
    <div data-r="tabs"></div><div data-r="final"></div>
    <div class="journey">
      <div>
        <div class="row" style="margin-bottom:8px">
          ${has3d ? '<div class="view-switch" role="group" aria-label="طريقة العرض"><button data-mode="3d">الرحلة ثلاثية الأبعاد</button><button data-mode="2d">الخريطة</button></div>' : ''}
          <span class="small muted">انقر على المحطة المتاحة للدخول إليها مباشرة.</span>
        </div>
        <div data-r="visual"></div>
      </div>
      <div class="stations" data-r="cards"></div>
      <div data-r="mytests"></div>
    </div></div>`);
  root.appendChild(page);
  const R = (n) => page.querySelector(`[data-r="${n}"]`);
  const J = () => data.journeys[jkey];

  const enter = (k) => {
    const st = J().stages[k];
    if (k === 'castle') { location.hash = `#/castle/${jkey}`; return; }
    if (st.inProgressId || st.canStart) return startStage(jkey, k, st);
    toast(st.state === 'completed' ? 'أكملت هذه المحطة.' : reasonText(st, offset) || 'هذه المحطة غير متاحة الآن.');
  };
  function actionFor(st) {
    const k = st.key;
    if (st.inProgressId) return `<button class="btn primary" data-go="${k}">تابع المحاولة</button>`;
    if (k === 'castle') {
      if (st.state === 'completed') return `<a class="btn green" href="#/castle/${jkey}">${checkSVG} القلعة</a>${J().license ? '<button class="btn gold" data-lic>عرض الرخصة</button>' : ''}`;
      return `<a class="btn ${st.state === 'current' ? 'primary' : ''}" href="#/castle/${jkey}">${st.state === 'current' ? 'ادخل القلعة' : 'تفاصيل القلعة'}</a>`;
    }
    return st.canStart ? `<button class="btn primary" data-go="${k}">${k === 'ship' ? 'اصعد إلى السفينة' : 'ادخل قاعة الاختبار النهائي'}</button>` : '';
  }
  function renderAll() {
    R('tabs').innerHTML = journeyTabs(data, jkey);
    R('vids').setAttribute('href', '#/videos/' + jkey);
    const j = J();
    R('cards').innerHTML = ['castle', 'ship', 'khanjar'].map((k) => {
      const st = j.stages[k], [lab, cls] = STATE_LABEL[st.state] || ['', ''];
      const last = st.attempts[st.attempts.length - 1];
      const score = last && last.percent != null ? `<span class="badge ${last.passed ? 'green' : 'red'}">آخر درجة: ${fmtPct(last.percent)}</span>` : '';
      return `<div class="card tight st-card ${st.state}"><div class="ico">${STAGE_ART[k](60)}</div><div>
        <div class="row"><h3>${S.STAGES[k].order}. ${esc(st.name)}</h3><span class="badge ${cls}">${st.state === 'locked' ? lockSVG : ''} ${lab}</span>${score}</div>
        <div class="meta">${esc(reasonText(st, offset) || stageInfo(st))}</div>
        <div class="meta grade-note">${esc(gradeNote(k))}</div>
        ${k === 'castle' && j.track ? `<div class="meta">المسار: <b>${esc(j.trackName)}</b></div>` : ''}
        <div class="row" style="margin-top:8px">${actionFor(st)}</div></div></div>`;
    }).join('');
    R('cards').querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => enter(b.dataset.go)));
    const lb = R('cards').querySelector('[data-lic]'); if (lb) lb.onclick = () => showLicense(j.license, app.settingsLite());
    const f = j.final;
    R('final').innerHTML = f ? `<div class="notice ${f.passed ? 'ok' : ''}" style="margin-bottom:14px">نتيجة الاختبار النهائي في ${esc(j.subjectName)}: <b>${fmtPct(f.percent)}</b>${f.passed ? ' — نلت وسام الخنجر العُماني 🎖' : ''}${f.rankPublished && f.rank ? ` — مركزك: <b>${f.rank}</b>` : ''} · <a href="#/passport">جواز الرحلة</a></div>` : '';
    page.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
    mode === '2d' ? render2d() : render3d();
  }
  function bindMap(box) {
    box.querySelectorAll('[data-station]').forEach((g) => {
      const go = () => enter(g.dataset.station);
      g.addEventListener('click', go);
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
  }
  function render2d() {
    destroy3d();
    R('visual').innerHTML = `<div class="mapbox">${mapSVG(J().stages)}</div>`;
    bindMap(R('visual'));
  }
  // ---------- المشهد السينمائي ثلاثي الأبعاد (Three.js) ----------
  // يُحمَّل كسولًا عند اختياره فقط. الأبواب = مسارات القلعة. في الاختبار الجديد ينتهي المشهد عند «ابدأ المعركة!»
  // ثم يبدأ الاختبار (لا تُكشف الإجابات)؛ وبعد نشر النتيجة يُعيد الباب المعركة الحقيقية من النتيجة الرسمية.
  let cine = null, cineLoading = false;
  const heroPref = () => { try { return (store && store.getItem('battle-hero')) || 'boy'; } catch { return 'boy'; } };
  const lastReleased = (st) => [...(st.attempts || [])].reverse().find((a) => a.status === 'graded' && a.released);
  function gateSpecs() {
    const j = J(), st = j.stages.castle;
    return Object.entries(j.tracks).map(([k, n]) => {
      // كل الأبواب مفتوحة في الرياضيات والعلوم: باب مسار آخر يُلعب فيه شدّ الحبل، وتظهر للطالب رسالة بباب أسئلته
      const state = 'open', reason = '';
      return { key: k, name: n, state, reason, chosen: j.track === k };
    });
  }
  async function onGate(key) {
    let j = J();
    // الطالب يختار أي باب على راحته: دخول باب مسار آخر يجعله مسارَه، فتكون أسئلته من هذا الباب
    if (j.track && j.track !== key) {
      if (j.stages.castle.inProgressId) return { proceed: true, noEntry: `لديك اختبار جارٍ في مسار «${j.trackName}». أكمله من باب ${j.trackName} ثم ادخل من أي باب تريد.` };
      try { await api('/api/me/track', { method: 'POST', body: { journey: jkey, track: key } }); data = await api('/api/me/journeys'); j = J(); }
      catch (e) { return { proceed: false, message: e.message }; }
    }
    const st = j.stages.castle;
    if (J().stages.castle.inProgressId) return { proceed: true }; // متابعة محاولة جارية
    if (!st.canStart && st.reason !== 'need_track') {
      // الباب مفتوح دائمًا: يلعب الطالب شدّ الحبل، لكن الفوز لا يبدأ اختبارًا الآن، وتظهر رسالة السبب
      const why = st.reason === 'pending' ? 'محاولتك السابقة بانتظار تصحيح المعلم. يُفتح باب الأسئلة من جديد بعد اعتماد نتيجتها.'
        : st.reason === 'no_attempts' ? 'استنفدت المحاولات المسموحة. لتفتح باب الأسئلة من جديد اطلب من معلمك محاولة إضافية.'
        : (reasonText(st, offset) || 'باب الأسئلة غير متاح الآن.');
      return { proceed: true, noEntry: why + (lastReleased(st) ? ' ونتيجة اختبارك السابق في «تفاصيل القلعة».' : '') };
    }
    if (!j.track) {
      if (!(await confirmDialog(`اخترت باب «${j.tracks[key]}». ستكون أسئلتك من هذا المسار، وتستطيع لاحقًا الدخول من أي باب آخر. هل تريد المتابعة؟`, { ok: 'ادخل' }))) return { proceed: false };
      await api('/api/me/track', { method: 'POST', body: { journey: jkey, track: key } });
      data = await api('/api/me/journeys');
    }
    const s2 = J().stages.castle;
    if (!s2.canStart) return { proceed: false, message: reasonText(s2, offset) || 'هذا الباب غير متاح الآن.' };
    // يبدأ المؤقت بعد المشهد، لكن نؤكد قبل البدء
    const ok = await confirmDialog(`بعد المشهد تبدأ محاولة رسمية في القلعة: ${s2.count} أسئلة${s2.durationMin ? ` خلال ${s2.durationMin} دقيقة` : ''}. المحاولات المتبقية: ${s2.maxAttempts - s2.used}. هل أنت مستعد؟`, { ok: 'انطلق 🪢' });
    return { proceed: ok };
  }
  async function onBegin(gateKey, monsterId) {
    try {
      const st = J().stages.castle;
      let id = st.inProgressId;
      if (!id) id = (await api('/api/attempts/start', { method: 'POST', body: { journey: jkey, stage: 'castle' } })).id;
      await api(`/api/attempts/${id}/battle`, { method: 'POST', body: { hero: heroPref(), monster: monsterId } }).catch(() => {});
      location.hash = `#/attempt/${id}`;
    } catch (e) { toast(e.message, 'err'); }
  }
  async function render3d() {
    if (cine || cineLoading) return;
    cineLoading = true;
    R('visual').innerHTML = '<div data-r="cinehost"></div><div class="row" style="margin-top:8px"><button class="btn sm" data-x="2d">الخريطة ثنائية الأبعاد</button><span class="small muted">انقر على باب أو اختره من الأزرار أسفل المشهد.</span></div>';
    R('visual').querySelector('[data-x="2d"]').onclick = () => setMode('2d');
    try {
      const { mountCinema } = await import('./cinema/director.js');
      if (mode !== '3d') return;
      cine = await mountCinema(R('visual').querySelector('[data-r=cinehost]'), { mode: 'map', gates: gateSpecs(), hero: heroPref(), monsterFor: (k) => cineMonster(k), monsterInfo: (id) => cineMonsterInfo(id, J()), onGate, onBegin,
        onExit: () => { destroy3d(); render3d(); },
        onPractice: () => { location.hash = '#/videos/' + jkey; } });
    } catch (e) { console.error(e); toast('تعذّر تشغيل المشهد ثلاثي الأبعاد على هذا الجهاز، فعُرضت الخريطة.', 'err'); setMode('2d'); }
    finally { cineLoading = false; }
  }
  function destroy3d() { if (cine) { cine.destroy(); cine = null; } }
  function setMode(m) { mode = m; if (store) try { store.setItem('rihla-view', m); } catch { /* تجاهل */ } renderAll(); }
  page.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => setMode(b.dataset.mode)));
  // الطالب يحدد صفه: الرابع أو الثامن (لكل صف رحلاته ومحاولاته)
  page.querySelectorAll('[data-grade]').forEach((b) => (b.onclick = async () => {
    const g = b.dataset.grade;
    if (g === data.user.grade) return;
    if (!(await confirmDialog(`هل أنت في ${S.GRADES[g] || g}؟ ستظهر لك رحلات هذا الصف. لا يُحذف شيء من محاولاتك.`, { ok: 'نعم، هذا صفي' }))) return;
    try { await api('/api/me/grade', { method: 'POST', body: { grade: g } }); if (store) try { store.removeItem('rihla-j'); } catch { /* تجاهل */ } location.hash = '#/home'; location.reload(); }
    catch (e) { toast(e.message, 'err'); }
  }));
  renderAll();
  loadMyTests(R('mytests'));
  api('/api/me/points').then((p) => { const b = R('pts'); if (b) b.innerHTML = `<a href="#/train/${jkey}" style="text-decoration:none">${pointsChip(p)}</a>`; }).catch(() => {});
  const poll = setInterval(async () => {
    try {
      const nd = await api('/api/me/journeys');
      offset = nd.serverNow - Date.now();
      const sig = (x) => JSON.stringify(Object.values(x.journeys).map((j) => [j.stages, j.license, j.final]));
      const changed = sig(nd) !== sig(data);
      data = nd;
      if (changed) renderAll();
    } catch { /* تجاهل */ }
  }, 30000);
  return () => { clearInterval(poll); destroy3d(); };
}

// ======================= القلعة =======================
export async function viewCastle(root, app, jkey) {
  const data = await api('/api/me/journeys');
  if (!data.journeys[jkey]) { location.hash = '#/home'; return; }
  const j = data.journeys[jkey], st = j.stages.castle, offset = data.serverNow - Date.now();
  const nTracks = Object.keys(j.tracks).length;
  root.innerHTML = '';
  if (!j.track) {
    const page = el(`<div class="page">
      <a href="#/j/${jkey}" class="btn sm ghost">→ الخريطة</a>
      <div class="card" style="margin-top:10px;text-align:center">
        <div style="max-width:220px;margin:0 auto">${castleSVG(220)}</div>
        <h1>ساحة القلعة العُمانية — ${esc(j.name)}</h1>
        <p>أمامك ${nTracks === 4 ? 'أربعة أبواب' : 'ثلاثة أبواب'}، لكل باب مجال من مجالات اختبار TIMSS. اختر بابًا لتبدأ منه رحلتك.</p>
        ${st.reason === 'not_open' ? `<div class="notice warn">${esc(reasonText(st, offset))}</div>` : ''}
        <div class="doors ${nTracks === 4 ? 'd4' : ''}" style="margin-top:16px">
          ${Object.entries(j.tracks).map(([k, n]) => `<button class="door" data-track="${k}">${doorSVG(n, GLYPH[k] || '•')}<b>${esc(n)}</b><span class="small muted">باب ${esc(n)}</span></button>`).join('')}
        </div>
      </div></div>`);
    root.appendChild(page);
    page.querySelectorAll('[data-track]').forEach((b) => (b.onclick = async () => {
      const t = b.dataset.track;
      if (!(await confirmDialog(`اخترت باب «${j.tracks[t]}». لا يمكن تغيير المسار بعد بدء المحاولة. هل تريد المتابعة؟`, { ok: 'ادخل من هذا الباب' }))) return;
      try { await api('/api/me/track', { method: 'POST', body: { journey: jkey, track: t } }); viewCastle(root, app, jkey); } catch (e) { toast(e.message, 'err'); }
    }));
    return;
  }
  const [lab, cls] = STATE_LABEL[st.state] || ['', ''];
  const page = el(`<div class="page">
    <a href="#/j/${jkey}" class="btn sm ghost">→ الخريطة</a>
    <div class="grid2" style="margin-top:10px">
      <div class="card">
        <div class="row"><div style="width:90px">${castleSVG(90)}</div><div><h1 style="margin:0">القلعة العُمانية</h1><div>${esc(j.name)} · مسار <b>${esc(j.trackName)}</b> <span class="badge ${cls}">${lab}</span></div></div></div>
        <p class="muted" style="margin-top:10px">${esc(stageInfo(st))}</p>
        <p class="meta grade-note">${esc(gradeNote('castle'))}</p>
        ${reasonText(st, offset) ? `<div class="notice ${st.state === 'failed' ? 'err' : st.state === 'completed' ? 'ok' : 'warn'}">${esc(reasonText(st, offset))}</div>` : ''}
        <div class="row" style="margin-top:12px" data-r="act"></div>
      </div>
      <div class="card"><h3>محاولاتك</h3>
        ${st.attempts.length ? `<div class="table-wrap"><table><thead><tr><th>#</th><th>البدء</th><th>الحالة</th><th>الدرجة</th><th></th></tr></thead><tbody>
          ${st.attempts.map((a, i) => `<tr><td>${i + 1}</td><td class="small">${fmtDateTime(a.startedAt)}</td><td>${attStatus(a)}</td><td>${a.percent != null ? fmtPct(a.percent) : '—'}</td>
          <td>${a.status === 'in_progress' ? `<a href="#/attempt/${a.id}">متابعة</a>` : (a.status === 'graded' && a.released ? `<a href="#/result/${a.id}">🪢 شاهد شدّ الحبل</a>` : `<a href="#/result/${a.id}">التفاصيل</a>`)}</td></tr>`).join('')}
        </tbody></table></div>` : '<p class="muted">لم تبدأ أي محاولة بعد. جرّب <a href="#/practice">وضع التمرين</a> أولًا.</p>'}
      </div>
    </div>
    ${j.license ? `<div class="card" style="margin-top:14px;text-align:center"><div style="max-width:160px;margin:0 auto">${shipSVG(160)}</div><h2>بوابة القلعة مفتوحة! 🎉</h2><p>نلت <b>رخصة الانتقال إلى المرحلة الثانية</b> بدرجة ${fmtPct(j.license.percent)}.</p><p style="color:var(--green);font-weight:700">«${esc(j.license.phrase)}»</p><button class="btn gold lg" data-lic>عرض الرخصة وتنزيلها</button></div>` : ''}
  </div>`);
  root.appendChild(page);
  const act = page.querySelector('[data-r=act]');
  if (st.inProgressId) act.innerHTML = '<button class="btn primary lg" data-go>تابع المحاولة</button>';
  else if (st.canStart) act.innerHTML = `<button class="btn primary lg" data-go>${st.used ? 'ابدأ محاولة جديدة' : 'ابدأ المحاولة'}</button><a class="btn" href="#/practice">تمرين أولًا</a>`;
  const go = act.querySelector('[data-go]'); if (go) go.onclick = () => startStage(jkey, 'castle', st);
  const lb = page.querySelector('[data-lic]'); if (lb) lb.onclick = () => showLicense(j.license, app.settingsLite());
}
function attStatus(a) {
  if (a.status === 'in_progress') return '<span class="badge gold">جارية</span>';
  if (a.status === 'pending_grading') return a.decided === true ? '<span class="badge green">ناجحة (يكتمل التصحيح لاحقًا)</span>' : a.decided === false ? '<span class="badge red">لم تبلغ حد النجاح</span>' : '<span class="badge sea">بانتظار التصحيح</span>';
  if (!a.released) return '<span class="badge sea">بانتظار نشر النتيجة</span>';
  return a.passed ? '<span class="badge green">ناجحة</span>' : '<span class="badge red">لم تبلغ حد النجاح</span>';
}

// ======================= المحاولة والنتيجة =======================
export async function viewAttempt(root, app, id) {
  const att = await api(`/api/attempts/${id}`);
  if (att.status !== 'in_progress') { location.hash = `#/result/${id}`; return; }
  document.body.classList.toggle('g4', att.grade === '4');
  // اختيار المحارب والوحش مرة واحدة لكل محاولة
  if (!hasChoice(att)) await pickDialog(att);
  return renderQuiz(root, att);
}

/** التغذية الراجعة لكل سؤال + ملخص الإتقان حسب مجال المحتوى والمجال المعرفي */
// ======================= الدروس التفاعلية ثلاثية الأبعاد =======================
/** دروس لكل مجال (تظهر في صفحة فيديوهات المراجعة) */
const L = (href, title) => ({ href, title });
const LS = {
  frac: L('#/lesson/frac', 'الكسور: جزء من كل، المقارنة، التوزيع'), balance: L('#/lesson/balance', 'الميزان ذو الكفتين'), cubes: L('#/lesson/cubes', 'المكعبات والمجسمات والحجم'),
  area: L('#/lesson/area', 'المساحة والمحيط'), angles: L('#/lesson/angles', 'الزوايا والأشكال الرباعية'), graph: L('#/lesson/graph', 'التمثيل بالأعمدة والمتوسطات'),
  sym: L('#/lesson/reflect?mode=sym&shape=square', 'خطوط التماثل: اطوِ الشكل وتحقق بنفسك'), reflect: L('#/lesson/reflect?mode=point&x=2&y=3&axis=y', 'الانعكاس في المستوى الإحداثي: مرآة على المحور'),
  circuit: L('#/lesson/circuit', 'الدارة الكهربائية: موصل أم عازل؟'), magnet: L('#/lesson/magnet', 'المغناطيس'), shadow: L('#/lesson/shadow', 'الضوء والظل'), matter: L('#/lesson/matter', 'حالات المادة'),
  plant: L('#/lesson/plant', 'النبات وما يحتاجه للنمو'), water: L('#/lesson/water', 'الدورة المائية'),
  rocks: L('#/lesson/rocks', 'طبقات الأرض ومصائد النفط والغاز'),
  day: L('#/lesson/sky?mode=day', 'الليل والنهار'), moon: L('#/lesson/sky?mode=moon', 'أطوار القمر'), season: L('#/lesson/sky?mode=season', 'الفصول الأربعة'),
};
/** دروس لكل مجال (تظهر في صفحة فيديوهات المراجعة) */
const LESSONS = {
  math4: { numbers: [LS.frac, LS.balance], geometry: [LS.sym, LS.cubes, LS.area, LS.angles], data: [LS.graph] },
  math8: { numbers: [LS.frac], algebra: [LS.balance], geometry: [LS.reflect, LS.sym, LS.angles, LS.cubes, LS.area], data: [LS.graph] },
  sci4: { life: [LS.plant], physical: [LS.circuit, LS.magnet, LS.shadow, LS.matter], earth: [LS.day, LS.moon, LS.season, LS.water, LS.rocks] },
  sci8: { biology: [LS.plant], physics: [LS.circuit, LS.magnet, LS.matter, LS.shadow], earth: [LS.moon, LS.season, LS.water, LS.rocks] },
};
const lessonCard = (l) => `<a class="btn sea" href="${l.href}" style="margin:4px">🧊 درس تفاعلي ثلاثي الأبعاد: ${esc(l.title)}</a>`;
/** يربط سؤال الرياضيات بالدرس المناسب بأرقامه هو (بعد نشر النتيجة فقط) */
function lessonFor(att, q) {
  const t = [q.stem, ...(q.parts || []).map((p) => p.q)].join(' ').replace(/<[^>]+>/g, ' ');
  if (/^sci/.test(att.journey)) {
    if (/دارة|دائرة كهربائية|بطارية|مفتاح كهربائي/.test(t) || (/موصل|عازل/.test(t) && /كهرب/.test(t))) return '#/lesson/circuit';
    if (/القمر|هلال|البدر/.test(t)) return '#/lesson/sky?mode=moon';
    if ((/الفصول|ميل محور|فصل الصيف|فصل الشتاء/.test(t)) && !/الرياح الموسمية/.test(t)) return '#/lesson/sky?mode=season';
    if (/الليل والنهار|حول محورها|دوران الأرض|تدور الأرض|بلدة على الأرض/.test(t)) return '#/lesson/sky?mode=day';
    if (/نفط|غاز طبيعي|بترول|الوقود الأحفوري/.test(t) && /صخر|طبق|باطن|تجمّع|تجمع|تكوّن|تكون/.test(t)) return '#/lesson/rocks';
    if (/طبقات|طبقة صخرية|الصخور الرسوبية|رسوبي|أحفور|أحافير|متحجر/.test(t)) return '#/lesson/rocks?tab=layers';
    if (/مغناطيس|مغانط|ينجذب|تنجذب/.test(t)) return '#/lesson/magnet';
    if (/ينصهر|انصهار|انصهر|تجمد|يتجمد|الجليد|مكعبات الثلج|حالات المادة|يغلي|الغليان|الحالة الصلبة|الحالة السائلة|الحالة الغازية/.test(t)) return '#/lesson/matter';
    if (/الدورة المائية|دورة الماء|السحب|تكاثف|تبخر|تبخّر|بخار الماء/.test(t)) return '#/lesson/water';
    if (/نبات|نبتة|نبتات|بذور|بذرة|أصيص|أصص/.test(t) && !/سلسلة|شبكة غذائية/.test(t)) return '#/lesson/plant';
    if (/الظل(?!ام)|ظلها|ظله|ظلال|معتم|شفاف/.test(t)) return /مصباح|كشاف/.test(t) ? '#/lesson/shadow?tab=torch' : '#/lesson/shadow';
    return null;
  }
  if (!/^math/.test(att.journey)) return null;
  if (/انعكاس|انعكس|صورة النقطة/.test(t)) {
    const m = t.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).match(/\(\s*([−-]?\d+)\s*[،,]\s*([−-]?\d+)\s*\)/);
    const n = (s) => +String(s).replace('−', '-');
    const axis = /السينات/.test(t) ? 'x' : 'y';
    return `#/lesson/reflect?mode=point&axis=${axis}` + (m && Math.abs(n(m[1])) <= 6 && Math.abs(n(m[2])) <= 6 ? `&x=${n(m[1])}&y=${n(m[2])}` : '');
  }
  if (/تماثل/.test(t) && !/متماثل/.test(t)) {
    const shape = /المستطيل/.test(t) ? 'rect' : /المعين|المعيّن/.test(t) ? 'rhombus' : /المثلث/.test(t) ? 'tri' : /شبه المنحرف/.test(t) ? 'trap' : /متوازي/.test(t) ? 'para' : 'square';
    return `#/lesson/reflect?mode=sym&shape=${shape}`;
  }
  const raw = String(q.stem || '');
  if (/ميزان|الكفت/.test(t)) return '#/lesson/balance';
  if (/مكعب|مجسم|منشور|حجم|سعة/.test(t)) return /حجم|سعة/.test(t) ? '#/lesson/cubes?tab=volume' : /شبكة/.test(t) ? '#/lesson/cubes?tab=net' : '#/lesson/cubes';
  if (/مساحة|محيط/.test(t)) return '#/lesson/area';
  if (/تمثيل|بالأعمدة|بالنقاط|الوسط الحسابي|الوسيط|المنوال|المدى/.test(t)) return '#/lesson/graph';
  if (!/ربع دورة|نصف دورة/.test(t) && (/class=\"frac\"/.test(raw) || /كسر|الكسور|فطيرة|فطائر|(^|\s)(نصف|ثلث|ربع|خمس)(\s|$)/.test(t))) return /فطيرة|فطائر|بالتساوي على/.test(t) ? '#/lesson/frac?tab=share' : /أكبر|أصغر|قارن|يساوي/.test(t) ? '#/lesson/frac?tab=compare' : '#/lesson/frac';
  if (/زاوية|زوايا/.test(t)) return '#/lesson/angles';
  if (/رباعي|متوازي الأضلاع|شبه منحرف|معين|معيّن|الطائرة الورقية/.test(t)) return '#/lesson/angles?tab=quad';
  return null;
}
export function feedbackHtml(att) {
  return `<div class="stack">${att.questions.map((q, i) => `<div class="card tight" data-fb="${i}"><div class="row" style="margin-bottom:6px"><b>السؤال ${i + 1}</b>
    <span class="badge sea">${esc(S.JOURNEYS[att.journey].tracks[q.domain] || '')}</span>${q.cog ? `<span class="badge">${esc(S.COG[q.cog])}</span>` : ''}${q.topic ? `<span class="badge">${esc(q.topic)}</span>` : ''}</div>
    <div data-r="q"></div><div class="boardview hidden" data-board="${q.id}" style="margin-top:8px"></div></div>`).join('')}</div>`;
}
export function mountFeedback(root, att) {
  const boards = [];
  const scores = (att.result && att.result.scores) || {};
  att.questions.forEach((q, i) => {
    const card = root.querySelector(`[data-fb="${i}"]`);
    if (!card) return;
    renderQuestion(card.querySelector('[data-r=q]'), q, { answer: att.answers[q.id], reveal: true, scores: scores[q.id] });
    showInk(card.querySelector('[data-r=q]'), (att.answers[q.id] || {}).ink);
    const lh = lessonFor(att, q);
    card.querySelectorAll('.qfig img, .qfig > svg, .qfig .fig svg, .qstem img').forEach((fig) => {
      if (fig.closest('.opt') || fig.closest('.chip') || fig.closest('.optimg')) return;
      const host = fig.closest('.fig') || fig; if (host.nextElementSibling && host.nextElementSibling.classList.contains('fig3dbtn')) return;
      const b = el('<div class="fig3dbtn" style="margin:6px 0"><button class="btn sm gold" type="button" data-f="3d">🧊 اعرض الشكل ثلاثي الأبعاد</button> <button class="btn sm" type="button" data-f="live">🎬 مشهد حي</button></div>');
      host.after(b);
      b.querySelector('[data-f="3d"]').onclick = async () => { try { const { figureToImage } = await import('./qrender.js'); (await import('./lessons/fig3d.js')).open3dFigure(await figureToImage(fig)); } catch (e) { console.error(e); toast('تعذّر عرض الشكل ثلاثي الأبعاد.', 'err'); } };
      if (q.figVideo && !card.querySelector('[data-f=fvid]')) { const vb = el('<button class="btn sm sea" type="button" data-f="fvid">🎥 فيديو مولّد</button>'); b.appendChild(document.createTextNode(' ')); b.appendChild(vb); vb.onclick = async () => (await import('./lessons/figvideo.js')).openFigVideo(q.figVideo); }
      b.querySelector('[data-f=live]').onclick = async () => { try { const { figureToImage } = await import('./qrender.js'); (await import('./lessons/live2d.js')).openLiveScene(await figureToImage(fig)); } catch (e) { console.error(e); toast('تعذّر فتح المشهد الحي.', 'err'); } };
    });
    if (lh) card.querySelector('[data-r=q]').insertAdjacentHTML('afterend', `<a class="btn sm sea" href="${lh}" style="margin-top:8px">🧊 شاهده ثلاثي الأبعاد وجرّبه بيدك</a>`);
    const a = att.answers[q.id];
    if (a && a.board && ((a.board.objects || []).length || a.board.bg)) {
      const bx = card.querySelector('[data-board]'); bx.classList.remove('hidden');
      boards.push(new Board(bx, { readOnly: true, initial: a.board }));
    }
  });
  return () => boards.forEach((b) => b.destroy());
}
function masterySummary(att, videos = {}) {
  const scores = (att.result && att.result.scores) || {};
  const agg = { domain: {}, cog: {} };
  for (const q of att.questions) {
    const s = scores[q.id];
    if (!s) continue;
    let got = 0, max = 0, done = true;
    q.parts.forEach((p, i) => { const x = s.parts && s.parts[i]; max += +p.pts || 1; if (!x || x.pending) done = false; else got += +x.points || 0; });
    if (!done) continue;
    for (const [k, v] of [['domain', S.JOURNEYS[att.journey].tracks[q.domain] || q.domain], ['cog', S.COG[q.cog] || '—']]) { const e = agg[k][v] = agg[k][v] || { got: 0, max: 0 }; e.got += got; e.max += max; }
  }
  const rows = (o) => Object.entries(o).map(([k, v]) => { const pct = v.max ? Math.round((v.got / v.max) * 100) : 0; return `<div class="insight-row"><b>${esc(k)}</b><div class="meter"><span style="width:${pct}%;background:${pct >= 70 ? 'var(--green)' : pct >= 40 ? 'var(--gold)' : 'var(--danger)'}"></span></div><span>${pct}٪</span></div>`; }).join('');
  const weak = Object.entries(agg.domain).filter(([, v]) => v.max && v.got / v.max < 0.6).map(([k]) => k);
  const nameToKey = Object.fromEntries(Object.entries(S.JOURNEYS[att.journey].tracks).map(([k, n]) => [n, k]));
  const weakVids = weak.flatMap((n) => (videos[nameToKey[n]] || []).map((v) => ({ ...v, domain: n })));
  if (!Object.keys(agg.domain).length) return '';
  return `<div class="grid2" style="margin-top:14px">
    <div class="card tight"><h3>الإتقان حسب مجال المحتوى</h3>${rows(agg.domain)}</div>
    <div class="card tight"><h3>الإتقان حسب المجال المعرفي في TIMSS</h3>${rows(agg.cog)}</div></div>
    <div class="notice ${weak.length ? 'warn' : 'ok'}" style="margin-top:10px">${weak.length ? `مجالات تحتاج إلى مراجعة: <b>${weak.map(esc).join('، ')}</b>` : 'أحسنت! أداؤك جيد في كل المجالات.'}</div>
    ${weakVids.length ? `<div class="card" style="margin-top:10px"><h3>📺 فيديوهات مقترحة لمراجعة هذه المجالات</h3><div class="vgrid">${weakVids.map(vcard).join('')}</div></div>` : ''}`;
}

export async function viewResult(root, app, id) {
  const att = await api(`/api/attempts/${id}`);
  if (att.status === 'in_progress') { location.hash = `#/attempt/${id}`; return; }
  const data = await api('/api/me/journeys');
  const j = data.journeys[att.journey] || {};
  const videos = await api('/api/videos/' + att.journey).catch(() => ({}));
  const r = att.result;
  let head;
  if (att.status === 'pending_grading' && r && r.decided) head = `<div class="notice">بعض الإجابات المفتوحة <b>بانتظار التصحيح</b>، لكن نتيجتك <b>محسومة</b>: ${r.passed ? 'درجاتك المصححة وحدها تبلغ حد النجاح، وقد ترتفع درجتك بعد التصحيح.' : 'حتى الدرجة الكاملة في الأجزاء المتبقية لا تبلغ حد النجاح.'}</div>` + resultCards();
  else if (att.status === 'pending_grading') head = '<div class="notice">سُلِّمت إجاباتك ✓ بعض الإجابات المفتوحة <b>بانتظار التصحيح</b>. ستظهر الدرجة وحالة التأهل بعد اعتمادها.</div>';
  else if (!att.released) head = `<div class="notice">سُلِّمت إجاباتك ✓ ${att.submitReason === 'timeout' || att.submitReason === 'closed' ? '(تسليم تلقائي عند انتهاء الوقت) ' : ''}تُنشر النتيجة والتغذية الراجعة ${att.releaseAt ? fmtDateTime(att.releaseAt) : 'بعد إغلاق الاختبار لجميع الطلبة'}.</div>`;
  else head = resultCards();
  function resultCards() { return `<div class="result-cards">
      <div class="card"><div class="muted">الدرجة</div><div class="big">${fmtPct(r.percent)}</div><div class="small">${S.fmt(r.total)} من ${S.fmt(r.max)}${r.pending ? ' حتى الآن' : ''}</div></div>
      <div class="card"><div class="muted">حالة التأهل</div><div class="big" style="color:${r.passed ? 'var(--green)' : 'var(--danger)'}">${r.passed ? 'ناجح ✓' : 'لم يبلغ الحد'}</div><div class="small">حد النجاح ${S.fmt(att.passPercent)}٪</div></div>
      <div class="card"><div class="muted">${att.stage === 'khanjar' ? 'الوسام' : 'الخطوة التالية'}</div><div data-r="next" style="margin-top:6px"></div></div></div>`; }
  root.innerHTML = '';
  const page = el(`<div class="page">
    <div class="row" style="gap:8px"><a href="#/j/${att.journey}" class="btn sm ghost">→ الخريطة</a>${att.released && r && (att.status === 'graded' || r.decided) ? '<button class="btn sm gold" data-r="report">📄 تقرير النتيجة PDF</button>' : ''}${att.released && r && !r.pending ? '<button class="btn sm sea" data-r="share">📤 مشاركة النتيجة</button>' : ''}</div>
    <h1 style="margin-top:10px">نتيجة ${esc(att.stageName)} <span class="small muted">— ${esc(att.journeyName)}${att.trackName ? ' · ' + esc(att.trackName) : ''}</span></h1>
    <p class="muted small">التسليم: ${fmtDateTime(att.submittedAt)}</p>
    <div data-r="battle"></div>
    <div data-r="after">
    ${head}
    ${att.released && r && !r.pending ? masterySummary(att, videos) : ''}
    ${att.released ? `<h2 style="margin-top:20px">التغذية الراجعة لكل سؤال</h2>${feedbackHtml(att)}` : ''}
    </div>
  </div>`);
  root.appendChild(page);
  const shb = page.querySelector('[data-r=share]'); if (shb) shb.onclick = () => shareDialog(document.body.classList.contains('lang-en') ? `🎉 I scored ${Math.round(r.percent)}% on the TIMSS Journey platform (${S.JOURNEYS[att.journey].subject === 'math' ? 'Mathematics' : 'Science'} — Grade ${S.JOURNEYS[att.journey].grade}). #TIMSS_Oman` : `🎉 حصلت على ${fmtPct(r.percent)} في ${att.stageName} — ${att.journeyName} على منصة ${app.info.competitionName || 'رحلة تايمز'}. #تيمز_عمان`);
  const rb = page.querySelector('[data-r=report]');
  if (rb) rb.onclick = async () => { rb.disabled = true; try { await (await import('./report.js')).downloadReport(att); } catch (e) { toast(e.message, 'err'); } rb.disabled = false; };
  const nx = page.querySelector('[data-r=next]');
  // زر الانتقال المباشر إلى المرحلة التالية (يمر ببوابة شدّ الحبل كالمعتاد)
  const goNext = (key, label) => {
    const st = (j.stages || {})[key];
    if (!st) return;
    if (st.inProgressId || st.canStart) {
      const b = el(`<button class="btn primary" style="margin-top:6px">${st.inProgressId ? 'تابع المحاولة في ' + esc(st.name) : label}</button>`);
      b.onclick = () => startStage(att.journey, key, st);
      nx.appendChild(b);
    } else {
      const why = reasonText(st, data.serverNow - Date.now());
      if (why) nx.appendChild(el(`<div class="small muted" style="margin-top:6px">${esc(why)}</div>`));
    }
  };
  if (nx) {
    if (att.stage === 'castle' && r.passed && j.license) { nx.innerHTML = '<button class="btn gold">عرض رخصة الانتقال</button>'; nx.querySelector('button').onclick = () => showLicense(j.license, app.settingsLite()); goNext('ship', 'اصعد إلى السفينة الآن ⛵'); }
    else if (att.stage === 'ship' && r.passed) { nx.innerHTML = '<div style="font-weight:700;color:var(--green)">أبحرت السفينة نحو محطة الخنجر ⛵</div>'; goNext('khanjar', 'ادخل محطة الخنجر 🗡️'); if (!nx.querySelector('button')) nx.appendChild(el(`<a class="btn" style="margin-top:6px" href="#/j/${att.journey}">العودة إلى الخريطة</a>`)); }
    else if (att.stage === 'khanjar' && r.passed && j.badge) { { const tr = certTier(j.badge.percent); nx.innerHTML = `<button class="btn gold">${tr ? tr.icon + ' الشهادة ' + tr.name : 'وسام الخنجر العُماني 🎖'}</button>`; } nx.querySelector('button').onclick = () => showCertificate(j.badge, app.settingsLite()); }
    else nx.innerHTML = `<a class="btn" href="#/j/${att.journey}">العودة إلى الخريطة</a>`;
  }
  bindVideos(page);
  // معركة المرحلة: تُعرض فقط بعد نشر النتيجة واكتمال التصحيح، فتطابق النتيجة الرسمية تمامًا
  // المعركة أولًا، ثم تظهر الدرجة والتغذية الراجعة عند انتهائها أو تخطيها
  const hasBattle = att.released && r && att.status === 'graded';
  const after = page.querySelector('[data-r=after]');
  if (hasBattle) after.classList.add('reveal-wait');
  const stopBattle = hasBattle ? replay(page.querySelector('[data-r=battle]'), att, { onEnd: () => { after.classList.remove('reveal-wait'); after.classList.add('reveal-in'); } }) : null;
  // المشهد السينمائي ثلاثي الأبعاد للمعركة نفسها (ملء الشاشة)، يُفتح تلقائيًا أول مرة على الأجهزة القادرة
  let cineOverlay = null;
  async function openCinema() {
    if (cineOverlay) return;
    const holder = document.createElement('div'); document.body.appendChild(holder);
    const close = () => { if (cineOverlay) { cineOverlay.destroy(); cineOverlay = null; } holder.remove(); };
    try {
      const { mountCinema } = await import('./cinema/director.js');
      const rp = cineReplay(att);
      cineOverlay = await mountCinema(holder, {
        mode: 'replay', fullscreen: true, replay: rp,
        hero: (att.battle && att.battle.hero) || (safeStorage() && safeStorage().getItem('battle-hero')) || 'boy',
        monsterInfo: (id) => ({ ...cineMonsterInfo(id, null), domain: rp.domain }),
        onClose: close,
        onExit: () => { close(); location.hash = '#/j/' + att.journey; },
        onPractice: () => { close(); location.hash = '#/videos/' + att.journey; },
      });
    } catch (e) { console.error(e); close(); toast('تعذّر تشغيل المشهد ثلاثي الأبعاد على هذا الجهاز.', 'err'); }
  }
  if (hasBattle && can3d()) {
    const bar = el('<div class="row" style="margin:6px 0 -4px"><button class="btn gold" type="button">🎬 شاهد شدّ الحبل كمشهد سينمائي ثلاثي الأبعاد</button></div>');
    bar.querySelector('button').onclick = openCinema;
    page.querySelector('[data-r=battle]').prepend(bar);
    const seenKey = 'cine-seen-' + att.id, st = safeStorage();
    let seen = false; try { seen = !!(st && st.getItem(seenKey)); } catch { /* تجاهل */ }
    if (!seen && !lowEnd()) {
      try { st && st.setItem(seenKey, '1'); } catch { /* تجاهل */ }
      // المعركة المختصرة تقفز إلى نهايتها فتظهر النتيجة خلف المشهد
      const sk = page.querySelector('.battle-result [data-a=skip]'); if (sk) sk.click();
      openCinema();
    }
  }
  const fbClean = att.released ? mountFeedback(page, att) : undefined;
  return () => { if (stopBattle) stopBattle(); if (cineOverlay) { cineOverlay.destroy(); cineOverlay = null; document.querySelectorAll('body > div:empty').forEach((d) => d.remove()); } if (typeof fbClean === 'function') fbClean(); };
}

// ======================= جواز الرحلة =======================
export async function viewPassport(root, app) {
  const data = await api('/api/me/journeys');
  root.innerHTML = '';
  const page = el(`<div class="page"><a href="#/home" class="btn sm ghost">→ الخريطة</a><div data-r="list"></div></div>`);
  root.appendChild(page);
  const list = page.querySelector('[data-r=list]');
  for (const j of Object.values(data.journeys)) {
    const castleDone = j.stages.castle.state === 'completed', f = j.final;
    const sec = el(`<section style="margin-top:16px">
      <div class="passport">
        <div class="row"><h2 style="margin:0">جواز ${esc(j.name)}</h2><span class="spacer"></span><span>${esc(data.user.name)} · ${esc(S.GRADES[data.user.grade] || '')}${j.track ? ` · ${esc(j.trackName)}` : ''}</span></div>
        <div class="stamps">
          <div class="stamp ${castleDone ? 'earned' : ''}">${castleSVG(92)}<div><b>ختم القلعة</b></div><div class="small">${castleDone ? `اجتزت القلعة ${fmtDate(j.license && j.license.date)}` : 'لم يُمنح بعد'}</div></div>
          <div class="stamp ${j.license ? 'earned' : ''}">${shipSVG(92)}<div><b>رخصة الإبحار</b></div><div class="small">${j.license ? 'رخصة الانتقال إلى المرحلة الثانية' : 'تُمنح عند اجتياز القلعة'}</div>${j.license ? '<button class="btn sm gold" data-x="lic">عرض وتنزيل</button>' : ''}</div>
          <div class="stamp ${j.badge ? 'earned' : ''}">${khanjarSVG(92)}<div><b>وسام الخنجر العُماني</b></div><div class="small">${j.badge ? `مُنح ${fmtDate(j.badge.date)}` : 'يُمنح عند بلوغ حد النجاح النهائي'}</div>${j.badge ? '<button class="btn sm gold" data-x="badge">الوسام والشهادة</button>' : ''}</div>
        </div>
      </div>
      <div class="result-cards" style="margin-top:12px">
        <div class="card"><div class="muted">الدرجة النهائية</div><div class="big">${f ? fmtPct(f.percent) : '—'}</div><div class="small">${f ? `${S.fmt(f.total)} من ${S.fmt(f.max)}` : 'لم تُنشر بعد'}</div></div>
        <div class="card"><div class="muted">الوسام</div><div class="big">${j.badge ? '🎖' : '—'}</div><div class="small">${j.badge ? 'وسام الخنجر العُماني' : f ? 'لم يبلغ حد النجاح النهائي' : 'لم يُمنح بعد'}</div></div>
        <div class="card"><div class="muted">المركز</div><div class="big">${f && f.rankPublished && f.rank ? f.rank : '—'}</div><div class="small">${f && f.rankPublished ? `<a href="#/ranking/${j.key}">لوحة المراكز</a>` : 'يظهر بعد اعتماد الترتيب ونشره'}</div></div>
      </div></section>`);
    list.appendChild(sec);
    const l = sec.querySelector('[data-x=lic]'); if (l) l.onclick = () => showLicense(j.license, app.settingsLite());
    const b = sec.querySelector('[data-x=badge]'); if (b) b.onclick = () => showCertificate(j.badge, app.settingsLite());
  }
  // مجموعة الوحوش التي هزمها الطالب في كل رحلاته
  list.appendChild(el(collectionHtml(data.collection || [])));
}

// ======================= وضع التمرين =======================
export function viewPractice(root, app) {
  const g4 = app.user.grade === '4';
  document.body.classList.toggle('g4', g4);
  const now = Date.now();
  const questions = g4 ? [
    { id: 1, domain: 'numbers', points: 1, stem: '<p>في صندوق 36 قلمًا، وُزّعت بالتساوي على 4 طلاب. كم قلمًا أخذ كل طالب؟</p>', parts: [{ type: 'choice', pts: 1, opts: ['8', '9', '32', '40'], a: 1 }] },
    { id: 2, domain: 'geometry', points: 2, stem: '<p>صِل كل شكل بعدد أضلاعه.</p>', parts: [{ type: 'match', pts: 2, opts: ['3', '4', '6'], rows: [{ l: 'المثلث', a: 0 }, { l: 'المربع', a: 1 }, { l: 'السداسي', a: 2 }], q: '' }] },
    { id: 3, domain: 'geometry', points: 1, stem: '<p>جرّب السبورة: ارسم مربعًا طول ضلعه 3 وحدات باستخدام أداة المضلع أو المسطرة.</p>', parts: [{ type: 'draw', pts: 1, model: '' }] },
  ] : [
    { id: 1, domain: 'numbers', points: 1, stem: '<p>احسب: <span class="m">3/4 + 1/8</span></p>', parts: [{ type: 'num', pts: 1, label: 'الناتج =', a: [0.875], tol: 0.001 }] },
    { id: 2, domain: 'geometry', points: 2, stem: '<p>صِل كل تحويل بصورة النقطة (2، 3).</p>', parts: [{ type: 'match', pts: 2, opts: ['(2، −3)', '(−2، 3)', '(−2، −3)'], rows: [{ l: 'انعكاس حول محور السينات', a: 0 }, { l: 'انعكاس حول محور الصادات', a: 1 }, { l: 'انعكاس حول نقطة الأصل', a: 2 }] }] },
    { id: 3, domain: 'geometry', points: 1, stem: '<p>جرّب السبورة: فعّل المستوى الإحداثي، وأنشئ النقطة (2، 3) بإدخال إحداثياتها، ثم حدّدها واضغط «عكس ص».</p>', parts: [{ type: 'draw', pts: 1, model: '(−2، 3)' }] },
  ];
  const att = {
    id: 'practice', stage: 'castle', track: 'geometry', passPercent: 60, grade: app.user.grade, journey: g4 ? 'math4' : 'math8', journeyName: 'وضع التمرين', stageName: 'تمرين', trackName: '',
    serverNow: now, deadline: now + 5 * 60000, answers: {}, fileUrl: null, questions,
  };
  return pickDialog(att).then(() => renderQuiz(root, att, { practice: true }));
}

// ======================= لوحة المراكز للطلبة =======================
export async function viewRanking(root, app, jkey) {
  root.innerHTML = `<div class="page"><a href="#/passport" class="btn sm ghost">→ جواز الرحلة</a><h1 style="margin-top:10px">لوحة المراكز — ${esc((S.JOURNEYS[jkey] || {}).name || '')}</h1><div data-r="t"></div></div>`;
  const box = root.querySelector('[data-r=t]');
  try {
    const d = await api(`/api/leaderboard/${jkey}`);
    box.innerHTML = `<div class="table-wrap"><table><thead><tr><th>المركز</th><th>الاسم</th><th>المدرسة</th><th>المسار</th><th>الدرجة النهائية</th></tr></thead><tbody>
      ${d.rows.map((r) => `<tr class="${r.me ? 'me' : ''}"><td><b>${r.rank}</b></td><td>${esc(r.name)}${r.me ? ' (أنت)' : ''}</td><td>${esc(r.school || '')}</td><td>${esc(r.trackName)}</td><td>${fmtPct(r.final)}</td></tr>`).join('')}
    </tbody></table></div><p class="small muted">عند تساوي الدرجات يشترك الطلبة في المركز ما لم يُعلَن معيار فصل قبل بدء المسابقة.</p>`;
  } catch (e) { box.innerHTML = `<div class="notice">${esc(e.message)}</div>`; }
}

// ======================= فيديوهات المراجعة =======================
function vcard(v) {
  const e = S.videoEmbed(v.url);
  if (!e) return '';
  const bg = e.thumb ? `background-image:url('${e.thumb}')` : '';
  return `<button type="button" class="vcard" data-vurl="${esc(v.url)}" data-vtitle="${esc(v.title)}"><div class="th" style="${bg}"><span>▶</span></div><div class="tt">${esc(v.title)}${v.domain ? `<div class="small muted">${esc(v.domain)}</div>` : ''}</div></button>`;
}
function bindVideos(root) {
  root.querySelectorAll('[data-vurl]').forEach((b) => (b.onclick = () => openVideo(b.dataset.vurl, b.dataset.vtitle)));
}

export async function viewVideos(root, app, jkey) {
  const data = await api('/api/me/journeys');
  if (!data.journeys[jkey]) jkey = Object.keys(data.journeys)[0];
  const J = data.journeys[jkey];
  const videos = await api('/api/videos/' + jkey);
  root.innerHTML = '';
  const page = el(`<div class="page">
    <a href="#/j/${jkey}" class="btn sm ghost">→ الخريطة</a>
    <h1 style="margin-top:10px">📺 فيديوهات المراجعة</h1>
    <p class="muted">شروح مختارة لكل مجال من مجالات اختبار TIMSS. شاهدها قبل المحاولة أو بعدها لتقوية المجالات التي تحتاج إلى مراجعة.</p>
    <p><a class="btn gold" href="#/lesson/live">🎬 حوّل أي صورة إلى مشهد حي</a></p>
    ${journeyTabs(data, jkey, '#/videos/')}
    ${Object.entries(J.tracks).map(([k, n]) => `<section class="card" style="margin-top:12px"><h2>${esc(n)}</h2>
      ${((LESSONS[jkey] || {})[k] || []).length ? `<div style="margin:6px 0 10px">${LESSONS[jkey][k].map(lessonCard).join('')}</div>` : ''}
      ${(videos[k] || []).length ? `<div class="vgrid">${videos[k].map(vcard).join('')}</div>` : '<p class="muted">لم تُضف فيديوهات لهذا المجال بعد.</p>'}</section>`).join('')}
    ${officialCard()}
  </div>`);
  root.appendChild(page);
  bindVideos(page);
}

// ======================= التدريب المتدرّج =======================
// خمسة أسئلة لكل مستوى؛ 70٪ فأكثر تنقل الطالب إلى المستوى التالي. التصحيح على الخادم ولا يُعرض المفتاح.
// ومعه: تلميح لكل سؤال، فلتر «غير المحلولة»، اختبار محاكٍ بطول يختاره الطالب، ونقاط ومستويات.
const LEVELS = [null, ['🟢', 'المستوى 1: سهل'], ['🟡', 'المستوى 2: متوسط'], ['🔴', 'المستوى 3: صعب']];
const COGN = { k: 'معرفة', a: 'تطبيق', r: 'استدلال' };
const EN = () => document.body.classList.contains('lang-en');
const DIFFN = { easy: ['green', '🟢 سهل'], medium: ['gold', '🟡 متوسط'], hard: ['red', '🔴 صعب'] };
export function pointsChip(p) {
  if (!p) return '';
  const pct = p.next ? Math.round(((p.points - p.from) / (p.next.at - p.from)) * 100) : 100;
  return `<div class="pts-chip" title="${p.next ? `باقي ${p.next.at - p.points} نقطة للوصول إلى «${p.next.name}»` : 'أعلى مستوى!'}"><span class="pi">${p.icon}</span><div><b>${esc(p.level)}</b> · <span>${p.points} نقطة</span><div class="pbar"><i style="width:${Math.max(4, Math.min(100, pct))}%"></i></div></div></div>`;
}
export async function viewTrain(root, app, jkey) {
  const data = await api('/api/me/journeys');
  if (!data.journeys[jkey]) jkey = Object.keys(data.journeys)[0];
  const J = data.journeys[jkey];
  const store = safeStorage();
  const key = 'rihla-train-' + jkey;
  let best = 1; try { best = Math.min(3, Math.max(1, +(store && store.getItem(key)) || 1)); } catch { /* تجاهل */ }
  let domain = '', unsolved = false, mockN = 10, timer = null;
  // إعدادات الاختبار المحاكي: المادة (رحلة من رحلات الصف أو مختلط)، ونوع الأسئلة، والعدد، والوقت
  let mJourney = jkey, mMix = false, mType = '', mMin = 'auto', mAd = false;
  const TR = Object.assign({}, ...Object.values(data.journeys).map((x) => x.tracks || {}));
  root.innerHTML = '';
  const page = el(`<div class="page">
    <div class="row" style="gap:8px;flex-wrap:wrap;align-items:center">${app.user.guest ? '' : `<a href="#/j/${jkey}" class="btn sm ghost">→ الخريطة</a>`}<span class="spacer"></span><span data-r="tools"></span></div>
    <div class="row" style="gap:12px;flex-wrap:wrap;align-items:center;margin-top:10px"><h1 style="margin:0">🪜 التدريب المتدرّج</h1><span class="spacer"></span><span data-r="pts"></span></div>
    <p class="muted">خمسة أسئلة في كل مستوى. إذا أجبت عن 70٪ فأكثر صعدت إلى المستوى التالي، وإلا تدرّبت بأسئلة جديدة من المستوى نفسه. التدريب لا يؤثر في درجاتك أو مراحلك، لكنه يمنحك نقاطًا: 10 للإجابة الصحيحة، و5 إذا استعنت بالتلميح.</p>
    ${journeyTabs(data, jkey, '#/train/')}
    <div class="card" style="margin-top:12px"><div class="row" style="gap:8px;flex-wrap:wrap;align-items:center" data-r="ladder"></div>
      <div class="row" style="gap:14px;flex-wrap:wrap;margin-top:10px;align-items:center">
        <label class="small">المجال <select data-r="dom"><option value="">كل المجالات</option>${Object.entries(J.tracks).map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join('')}</select></label>
        <span class="seg small" role="group" aria-label="الأسئلة"><button type="button" class="on" data-u="0">كل الأسئلة</button><button type="button" data-u="1">غير المحلولة فقط</button></span>
        <span class="small muted" data-r="prog"></span>
      </div></div>
    <div class="card mock-card mockx" style="margin-top:12px">
      <div class="row" style="gap:10px;flex-wrap:wrap;align-items:center"><h3 style="margin:0">⏱️ اختبار محاكٍ — صمّم اختبارك</h3><span class="small muted">بمؤقت وتقرير تشخيصي في النهاية.</span></div>
      <div class="mx-grid">
        <div class="mx-f"><span class="mx-l">📚 المادة</span><span class="seg" role="group" aria-label="المادة">${Object.keys(data.journeys).map((k) => `<button type="button" data-mj="${k}" class="${k === jkey ? 'on' : ''}">${{ math: '📐', sci: '🔬' }[S.JOURNEYS[k].subject] || '📘'} ${esc(S.JOURNEYS[k].subjectName || S.JOURNEYS[k].name)}</button>`).join('')}${Object.keys(data.journeys).length > 1 ? '<button type="button" data-mj="mix">🎲 مختلط</button>' : ''}</span></div>
        <div class="mx-f"><span class="mx-l">🧩 نوع الأسئلة</span><select data-r="mtype" aria-label="نوع الأسئلة" data-noi18n></select></div>
        <div class="mx-f"><span class="mx-l">🔢 عدد الأسئلة</span><span class="seg" role="group" aria-label="عدد الأسئلة">${[5, 10, 15, 20, 30].map((n) => `<button type="button" data-n="${n}" class="${n === 10 ? 'on' : ''}">${n}</button>`).join('')}<button type="button" data-n="all">الكل</button></span></div>
        <div class="mx-f"><span class="mx-l">🎯 النمط</span><span class="seg" role="group" aria-label="نمط الاختبار"><button type="button" data-ad="0" class="on">عادي</button><button type="button" data-ad="1" title="مرحلتان مثل eTIMSS: الثانية أسهل أو أصعب حسب أدائك في الأولى">🎯 تكيّفي (مرحلتان)</button></span></div>
        <div class="mx-f"><span class="mx-l">⏰ الوقت</span><select data-r="mmin" aria-label="الوقت"><option value="auto">تلقائي (دقيقة ونصف لكل سؤال)</option>${[10, 15, 20, 30, 45, 60].map((m) => `<option value="${m}">${m} دقيقة</option>`).join('')}<option value="0">بلا مؤقت</option></select></div>
      </div>
      <div class="row" style="gap:10px;flex-wrap:wrap;align-items:center;margin-top:10px"><span class="mx-avail" data-r="avail" aria-live="polite"></span><span class="spacer"></span><button class="btn primary lg" data-r="mock">🚀 ابدأ الاختبار المحاكي</button></div>
    </div>
    <div data-r="body" style="margin-top:12px"></div>
  </div>`);
  root.appendChild(page);
  const body = page.querySelector('[data-r=body]');
  page.querySelector('[data-r=tools]').appendChild(toolsButton({ calculator: true }) /* التدريب: الحاسبة متاحة لكل المواد والصفوف */);
  const geo = geoDock({ calculator: S.JOURNEYS[jkey].grade === '8' });
  page.querySelector('[data-r=dom]').onchange = (e) => { domain = e.target.value; };
  page.querySelectorAll('[data-u]').forEach((b) => (b.onclick = () => { unsolved = b.dataset.u === '1'; page.querySelectorAll('[data-u]').forEach((x) => x.classList.toggle('on', x === b)); }));
  // قائمة أنواع الأسئلة: مجموعات + كل نوع وحده + كل محاكاة وحدها، مع عدد الأسئلة المتاحة لكل خيار
  const QT = [
    ['', '🧩 كل الأنواع', '🧩 All types'],
    ['g', 'مجموعات', 'Groups'],
    ['sim', '🧪 كل المحاكاة التفاعلية', '🧪 All interactive simulations'], ['choice', '✅ اختيار وصح/خطأ', '✅ Choice and true/false'],
    ['written', '✍️ عددية وإكمال فراغ', '✍️ Numeric and fill-in'], ['drag', '🔗 سحب وتوصيل وترتيب', '🔗 Drag, match and order'],
    ['g', 'نوع محدد', 'Specific type'],
    ['t:choice', '📝 اختيار من متعدد', '📝 Multiple choice'], ['t:multi', '☑️ اختيارات متعددة', '☑️ Multiple answers'], ['t:tf', '✔️ صح/خطأ', '✔️ True/false'],
    ['t:num', '🔢 إجابة عددية', '🔢 Numeric answer'], ['t:cloze-sel', '📜 قائمة منسدلة', '📜 Dropdown'], ['t:cloze-write', '✏️ إكمال فراغ بالكتابة', '✏️ Fill in the blank'],
    ['t:match', '🔗 مزاوجة (توصيل)', '🔗 Matching'], ['t:grid', '▦ جدول اختيارات', '▦ Choice grid'], ['t:order', '🔃 فرز ترتيبي', '🔃 Ordering'],
    ['t:classify', '🖱️ سحب وإفلات (تصنيف)', '🖱️ Drag and drop (sorting)'], ['t:hybrid', '🧩 سؤال هجين (متعدد الأجزاء)', '🧩 Hybrid (multi-part)'],
    ['g', 'محاكاة تفاعلية', 'Interactive simulations'],
    ['t:clock', '⏰ ساعة', '⏰ Clock'], ['t:numline', '📏 خط أعداد وتدريج', '📏 Number line and scales'], ['t:point', '📈 المستوى الإحداثي', '📈 Coordinate plane'],
    ['t:bars', '📊 تمثيل بالأعمدة', '📊 Bar graph'], ['t:circuit', '⚡ دائرة كهربائية', '⚡ Electric circuit'], ['t:balance', '⚖️ ميزان', '⚖️ Balance'],
    ['t:hotspot', '👆 اضغط على الصورة', '👆 Click on the picture'], ['t:shape', '📐 ارسم الشكل على الشبكة', '📐 Make the shape on the grid'],
    ['t:tiles', '🧱 غطِّ الشكل بالبلاطات', '🧱 Cover with tiles'], ['t:experiment', '🧪 تجربة افتراضية', '🧪 Virtual experiment'],
  ];
  const fillTypes = (r) => {
    const en = document.body.classList.contains('lang-en'), sel = page.querySelector('[data-r=mtype]');
    let html = '', open = false;
    for (const [v, ar, enL] of QT) {
      if (v === 'g') { html += `${open ? '</optgroup>' : ''}<optgroup label="${en ? enL : ar}">`; open = true; continue; }
      const n = v === '' ? r.all : (r.types || {})[v] || 0;
      html += `<option value="${v}" ${v === mType ? 'selected' : ''} ${n || v === mType ? '' : 'disabled'}>${en ? enL : ar} (${n})</option>`;
    }
    sel.innerHTML = html + (open ? '</optgroup>' : '');
  };
  let availSeq = 0;
  const avail = async () => {
    const my = ++availSeq, box = page.querySelector('[data-r=avail]');
    try {
      const r = await api('/api/practice/available', { method: 'POST', body: { journey: mJourney, subject: mMix ? 'mix' : '', qtype: mType, domain: mMix || mJourney !== jkey ? '' : domain, unsolved } });
      if (my !== availSeq) return;
      fillTypes(r);
      box.className = 'mx-avail' + (r.total ? '' : ' none');
      box.innerHTML = r.total ? `📚 متاح: <b>${r.total}</b> سؤالًا (منها <b>${r.unsolved}</b> لم تحلّها بعد)` : '⚠️ لا توجد أسئلة بهذه الإعدادات. غيّر النوع أو المادة.';
    } catch { box.textContent = ''; }
  };
  page.querySelectorAll('[data-n]').forEach((b) => (b.onclick = () => { mockN = b.dataset.n === 'all' ? 'all' : +b.dataset.n; page.querySelectorAll('[data-n]').forEach((x) => x.classList.toggle('on', x === b)); }));
  page.querySelectorAll('[data-mj]').forEach((b) => (b.onclick = () => { mMix = b.dataset.mj === 'mix'; mJourney = mMix ? jkey : b.dataset.mj; page.querySelectorAll('[data-mj]').forEach((x) => x.classList.toggle('on', x === b)); avail(); }));
  page.querySelector('[data-r=mtype]').onchange = (e) => { mType = e.target.value; avail(); };
  page.querySelector('[data-r=mmin]').onchange = (e) => { mMin = e.target.value; };
  page.querySelectorAll('[data-ad]').forEach((b) => (b.onclick = () => {
    mAd = b.dataset.ad === '1'; page.querySelectorAll('[data-ad]').forEach((x) => x.classList.toggle('on', x === b));
    // التكيّفي يحتاج 10 أسئلة فأكثر (مرحلتان)
    if (mAd && mockN === 5) page.querySelector('[data-n="10"]').click();
    page.querySelector('[data-n="5"]').disabled = mAd;
  }));
  page.querySelector('[data-r=mock]').onclick = () => start(0, mockN);
  page.querySelector('[data-r=dom]').addEventListener('change', avail);
  page.querySelectorAll('[data-u]').forEach((b) => b.addEventListener('click', avail));
  avail();
  const showPts = (p) => {
    page.querySelector('[data-r=pts]').innerHTML = pointsChip(p);
    const g = p.progress && p.progress[jkey];
    if (g) page.querySelector('[data-r=prog]').innerHTML = `إنجازك: <b>${g.solved}</b> من ${g.total} سؤال تدريب`;
  };
  const loadPts = async () => { try { showPts(await api('/api/me/points')); } catch { /* تجاهل */ } };
  loadPts();
  const ladder = () => {
    page.querySelector('[data-r=ladder]').innerHTML = [1, 2, 3].map((l) => `<button class="btn ${l <= best ? 'primary' : ''}" data-l="${l}" ${l > best ? 'disabled title="أكمل المستوى السابق أولًا"' : ''}>${LEVELS[l][0]} ${LEVELS[l][1]}${l < best ? ' ✓' : ''}</button>`).join('<span aria-hidden="true">←</span>');
    page.querySelectorAll('[data-l]').forEach((b) => (b.onclick = () => start(+b.dataset.l)));
  };
  ladder();
  async function start(level, mock = 0, pre = null) {
    if (timer) { clearInterval(timer); timer = null; }
    let s;
    if (pre) s = pre.s;
    else {
      body.innerHTML = '<p class="muted">جارٍ اختيار الأسئلة…</p>';
      try { s = await api('/api/practice/start', { method: 'POST', body: mock ? { journey: mJourney, mock, subject: mMix ? 'mix' : '', qtype: mType, minutes: mMin === 'auto' ? undefined : +mMin, domain: mMix || mJourney !== jkey ? '' : domain, unsolved, adaptive: mAd || undefined } : { journey: jkey, level, domain, unsolved } }); } catch (e) { body.innerHTML = `<div class="notice err">${esc(e.message)}</div>`; return; }
    }
    if (!pre && mock && mAd && !s.adaptive) toast('لا توجد أسئلة كافية لاختبار تكيّفي بهذه الإعدادات (يلزم 6 فأكثر)، فبدأ اختبار عادي.');
    const answers = {};
    // الاختبار التكيّفي: المرحلة الثانية تُعرض وحدها، وأسئلة المرحلة الأولى وإجاباتها محفوظة هنا وعلى الخادم
    const prevQs = pre ? pre.prevQs : [], prevAns = pre ? pre.prevAns : {}, prevProc = pre ? pre.prevProc : {}, off = prevQs.length;
    const proc = procTracker();
    const n = s.questions.length;
    // الاختبار المختلط: عنوان لكل مادة، ولا تتداخل أسئلة المادتين
    const mixed = (s.journeys || []).length > 1, SUBJ_H = { math: '📐 الرياضيات', sci: '🔬 العلوم' };
    const subjOf = (q) => (S.JOURNEYS[q.journey || jkey] || {}).subject;
    const mixHead = (q, i) => (mixed && (i === 0 || s.questions[i - 1].journey !== q.journey) ? `<h3 class="mx-subj mx-${subjOf(q)}">${SUBJ_H[subjOf(q)] || ''}</h3>` : '');
    body.innerHTML = `<div class="notice row" style="gap:10px;align-items:center">${s.mock ? `${s.adaptive ? `🎯 <b>${EN() ? `Adaptive test — stage ${s.stage} of 2` : `اختبار تكيّفي — المرحلة ${s.stage} من 2`}</b> <span class="small">(${n} ${EN() ? 'questions' : 'أسئلة'})</span>` : `⏱️ <b>اختبار محاكٍ: ${n} أسئلة</b>`}<span class="spacer"></span><span class="seg" role="group" aria-label="طريقة العرض" data-noi18n><button type="button" class="on" data-view="one">${EN() ? "📄 One at a time" : "📄 سؤال واحد"}</button><button type="button" data-view="all">${EN() ? "📜 All questions" : "📜 كل الأسئلة"}</button></span>${s.minutes ? '<b class="mock-timer" data-r="timer" dir="ltr"></b>' : '<span class="badge">⏳ بلا مؤقت</span>'}</div><div class="mocknav"><div class="qnav" data-r="mnav">${s.questions.map((q, k) => `<button type="button" data-go="${q.id}">${k + 1 + off}</button>`).join('')}</div><div class="qlegend small"><span><i class="lg cur"></i>الحالي</span><span><i class="lg ans"></i>أُجيب</span><span><i class="lg vis"></i>زاره ولم يُجب</span><span><i class="lg non"></i>لم يُزر</span><span>🚩 للمراجعة</span></div><button type="button" class="skipbtn" data-skip hidden></button></div>` : `${LEVELS[s.level][0]} <b>${LEVELS[s.level][1]}</b> — أجب عن الأسئلة الخمسة ثم اضغط «تحقق». يمكنك طلب 💡 تلميح لأي سؤال.`}</div>
      ${s.adaptive && s.stage === 1 ? '<p class="small muted adnote">🎯 اختبار على مرحلتين مثل eTIMSS: أسئلة المرحلة الثانية تتكيّف مع أدائك في الأولى. لا يمكن الرجوع إلى المرحلة الأولى بعد إنهائها.</p>' : ''}
      <div class="stack">${s.questions.map((q, i) => `${mixHead(q, i)}<div class="card tight mockx-q" data-tq="${q.id}"><div class="qhead"><span class="qnum"><i>${i + 1 + off}</i>${EN() ? 'Question' : 'السؤال'} ${i + 1 + off}</span><span class="badge sea">${esc(TR[q.domain] || '')}</span>${q.cog && COGN[q.cog] ? `<span class="badge cog-${q.cog}">${COGN[q.cog]}</span>` : ''}${DIFFN[q.diff] ? `<span class="badge ${DIFFN[q.diff][0]}">${DIFFN[q.diff][1]}</span>` : ''}<span class="spacer"></span>${s.mock ? '<button type="button" class="btn sm flagbtn" data-flag>🏳️ علّم للمراجعة</button>' : '<button type="button" class="btn sm gold" data-hint>💡 تلميح</button>'}<span data-r="mark"></span></div><div data-r="hintbox"></div><div data-r="q"></div><div data-r="hint"></div></div>`).join('')}</div>
      ${s.mock ? `<div class="row mock-pager" data-r="pager" data-noi18n><button type="button" class="btn" data-mp="-1">${EN() ? "← Previous" : "→ السابق"}</button><span class="spacer"></span><span class="mp-pos" data-r="mpos"></span><span class="spacer"></span><button type="button" class="btn primary" data-mp="1">${EN() ? "Next →" : "التالي ←"}</button></div>` : ''}<div class="row" style="margin-top:12px;gap:8px"><button class="btn primary lg" data-r="check">${s.mock ? (s.adaptive && s.stage === 1 ? 'إنهاء المرحلة الأولى ←' : 'تسليم الاختبار') : '✓ تحقق'}</button></div><div data-r="sum" style="margin-top:12px"></div>`;
    // شريط تنقّل الاختبار المحاكي (على نمط eTIMSS): أُجيب / زاره / لم يُزر + علامة المراجعة
    const flagged = new Set(), visited = new Set();
    // عرض «سؤال واحد» (الافتراضي في الاختبار المحاكي) أو كل الأسئلة متتابعة
    let one = !!s.mock, curI = 0, lastI = 0;
    const skippedM = () => s.questions.map((q, k) => (k !== curI && visited.has(q.id) && !questionAnswered(q, answers[q.id]) ? k : -1)).filter((k) => k >= 0);
    const updNav = () => {
      body.querySelectorAll('[data-r=mnav] [data-go]').forEach((b) => {
        const id = +b.dataset.go, q = s.questions.find((y) => y.id === id);
        b.classList.toggle('answered', questionAnswered(q, answers[id])); b.classList.toggle('flagged', flagged.has(id)); b.classList.toggle('visited', visited.has(id));
        b.classList.toggle('active', one && s.questions[curI].id === id);
      });
      const sk = skippedM(), sb = body.querySelector('[data-skip]');
      if (sb) { sb.hidden = !one || !sk.length; sb.textContent = EN() ? `⏳ Skipped ${sk.length}` : `⏳ فاتك ${sk.length}`; }
      const pos = body.querySelector('[data-r=mpos]');
      if (pos) { const left = s.questions.filter((q) => !questionAnswered(q, answers[q.id])).length; pos.innerHTML = EN() ? `Question <b>${curI + 1}</b> of ${n} · ${left ? `<b>${left}</b> left unanswered` : '✓ All answered'}` : `السؤال <b>${curI + 1}</b> من ${n} · ${left ? `متبقٍ <b>${left}</b> بلا إجابة` : '✓ أجبت عن الكل'}`; }
    };
    const showOne = (i) => {
      lastI = curI; curI = Math.max(0, Math.min(n - 1, i));
      const id = s.questions[curI].id;
      const cc = body.querySelector(`[data-tq="${id}"]`);
      if (one && cc && lastI !== curI) { cc.classList.remove('q-in', 'q-fwd', 'q-back'); void cc.offsetWidth; cc.classList.add('q-in', curI > lastI ? 'q-fwd' : 'q-back'); }
      body.classList.toggle('mock-one', one);
      body.querySelectorAll('[data-tq]').forEach((c) => c.classList.toggle('mq-cur', +c.dataset.tq === id));
      body.querySelectorAll('.mx-subj').forEach((h) => h.classList.toggle('mq-cur', h.nextElementSibling && +h.nextElementSibling.dataset.tq === id));
      const pg = body.querySelector('[data-r=pager]');
      if (pg) { pg.hidden = !one; pg.querySelector('[data-mp="-1"]').disabled = curI === 0; pg.querySelector('[data-mp="1"]').disabled = curI === n - 1; }
      if (one) { visited.add(id); proc.enter(id); }
      updNav();
    };
    const goCard = (id) => {
      if (one) { showOne(s.questions.findIndex((q) => q.id === id)); body.querySelector('[data-r=pager]').scrollIntoView({ block: 'nearest' }); const c = body.querySelector(`[data-tq="${id}"]`); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
      const c = body.querySelector(`[data-tq="${id}"]`); if (c) { c.scrollIntoView({ behavior: 'smooth', block: 'start' }); c.classList.add('pulse-q'); setTimeout(() => c.classList.remove('pulse-q'), 1200); }
    };
    body.querySelectorAll('[data-mp]').forEach((b) => (b.onclick = () => goCard(s.questions[Math.max(0, Math.min(n - 1, curI + +b.dataset.mp))].id)));
    const setView = (v) => { one = v === 'one'; body.querySelectorAll('[data-view]').forEach((x) => x.classList.toggle('on', x.dataset.view === v)); showOne(curI); };
    body.querySelectorAll('[data-view]').forEach((b) => (b.onclick = () => setView(b.dataset.view)));
    const skb = body.querySelector('[data-skip]');
    if (skb) skb.onclick = () => { const sk = skippedM(); if (sk.length) goCard(s.questions[sk.find((k) => k > curI) ?? sk[0]].id); };
    const onKeyM = (e) => {
      if (!one || sent || !body.isConnected || e.altKey || e.ctrlKey || e.metaKey || document.querySelector('.modal-back, .geo-inst.sel')) return;
      const t = e.target; if (t && t.closest && t.closest('input, textarea, select, [contenteditable], .geo-pen, canvas')) return;
      const en = EN();
      if (e.key === (en ? 'ArrowRight' : 'ArrowLeft')) { e.preventDefault(); goCard(s.questions[Math.min(n - 1, curI + 1)].id); } else if (e.key === (en ? 'ArrowLeft' : 'ArrowRight')) { e.preventDefault(); goCard(s.questions[Math.max(0, curI - 1)].id); }
    };
    document.addEventListener('keydown', onKeyM);
    const offKey = () => { if (!body.isConnected) document.removeEventListener('keydown', onKeyM); };
    setTimeout(function chk() { offKey(); if (body.isConnected) setTimeout(chk, 3000); }, 3000);
    body.querySelectorAll('[data-r=mnav] [data-go]').forEach((b) => (b.onclick = () => goCard(+b.dataset.go)));
    body.querySelectorAll('[data-flag]').forEach((b) => (b.onclick = () => { const id = +b.closest('[data-tq]').dataset.tq; flagged.has(id) ? flagged.delete(id) : flagged.add(id); b.classList.toggle('on', flagged.has(id)); b.textContent = flagged.has(id) ? '🚩 معلَّم للمراجعة' : '🏳️ علّم للمراجعة'; updNav(); }));
    if (s.mock && 'IntersectionObserver' in window) { const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { visited.add(+e.target.dataset.tq); if (!one) proc.enter(+e.target.dataset.tq, false); updNav(); } }), { threshold: 0.4 }); body.querySelectorAll('[data-tq]').forEach((c) => io.observe(c)); }
    const drawQ = (q) => {
      const host = body.querySelector(`[data-tq="${q.id}"] [data-r=q]`);
      renderQuestion(host, q, {
        answer: answers[q.id] || {},
        onAnswer: (k, v) => { const a = answers[q.id] = answers[q.id] || { parts: {} }; a.parts[k] = v; proc.change(q.id); updNav(); },
        onClear: () => { if (sent) return; delete answers[q.id]; proc.change(q.id); drawQ(q); updNav(); },
      });
      scratchPens(host);
    };
    s.questions.forEach(drawQ);
    showOne(0);
    body.querySelectorAll('[data-hint]').forEach((b) => (b.onclick = async () => {
      const card = b.closest('[data-tq]');
      b.disabled = true;
      try {
        const h = await api(`/api/practice/${s.id}/hint`, { method: 'POST', body: { qid: +card.dataset.tq } });
        card.querySelector('[data-r=hintbox]').innerHTML = `<div class="hint-box">💡 <b>${h.kind === 'step' ? 'ابدأ هكذا:' : 'تلميح:'}</b> ${esc(h.text)}<div class="small muted">نقاط هذا السؤال تصبح 5 بدل 10.</div></div>`;
      } catch (e) { toast(e.message, 'err'); b.disabled = false; }
    }));
    const checkBtn = body.querySelector('[data-r=check]');
    let sent = false;
    const submit = async (auto) => {
      if (sent) return;
      if (!auto && s.mock) {
        const idx = (pred) => s.questions.map((q, k) => (pred(q) ? k : -1)).filter((k) => k >= 0);
        const choice = await reviewDialog({ total: n, unanswered: idx((q) => !questionAnswered(q, answers[q.id])), flagged: idx((q) => flagged.has(q.id)) });
        if (typeof choice === 'number') return goCard(s.questions[choice].id);
        if (choice !== 'submit') return;
      }
      if (s.adaptive && s.stage === 1) {
        // نهاية المرحلة الأولى: تُرسل الإجابات وتُثبَّت، والخادم يختار المرحلة الثانية (أسهل أو أصعب)
        sent = true; checkBtn.disabled = true;
        if (timer) { clearInterval(timer); timer = null; }
        let r2; try { r2 = await api(`/api/practice/${s.id}/next`, { method: 'POST', body: { answers } }); } catch (e) { toast(e.message, 'err'); checkBtn.disabled = false; sent = false; return; }
        const p1 = proc.all(); proc.stop(); document.removeEventListener('keydown', onKeyM);
        toast(auto ? 'انتهى وقت المرحلة الأولى — إلى المرحلة الثانية' : 'أنهيت المرحلة الأولى ✓ — إلى المرحلة الثانية', 'ok');
        await start(0, mock, { s: { ...s, stage: 2, questions: r2.questions }, prevQs: s.questions, prevAns: answers, prevProc: p1 });
        body.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      sent = true; checkBtn.disabled = true;
      if (s.mock) setView('all'); // بعد التسليم تظهر كل الأسئلة بنتائجها
      if (timer) { clearInterval(timer); timer = null; }
      const allP = { ...prevProc, ...proc.all() };
      let r; try { r = await api(`/api/practice/${s.id}/check`, { method: 'POST', body: { answers: { ...prevAns, ...answers }, proc: allP } }); } catch (e) { toast(e.message, 'err'); checkBtn.disabled = false; sent = false; return; }
      proc.stop();
      for (const x of r.results) {
        const card = body.querySelector(`[data-tq="${x.id}"]`); if (!card) continue;
        card.querySelector('[data-r=mark]').innerHTML = (x.correct ? '<span class="badge green">صحيح ✓</span>' : x.partial ? '<span class="badge gold">صحيح جزئيًا</span>' : '<span class="badge red">خطأ ✗</span>') + (x.earned ? ` <span class="badge">+${x.earned}</span>` : '') + (s.mock ? procBadge(allP[x.id]) : '');
        card.querySelectorAll('input,select,textarea,button').forEach((nd) => { nd.disabled = true; });
        if (!x.correct) { const q = s.questions.find((y) => y.id === x.id), lh = lessonFor({ journey: q.journey || jkey }, q); card.querySelector('[data-r=hint]').innerHTML = `<p class="small muted" style="margin:6px 0 0">راجع هذا الموضوع${lh ? '' : ' في فيديوهات المراجعة'} ثم جرّب أسئلة جديدة.</p>${lh ? `<a class="btn sm sea" href="${lh}">🧊 تعلّمه بالدرس ثلاثي الأبعاد</a>` : ''}`; }
      }
      showPts({ ...r.me, progress: null }); loadPts();
      const lvlMsg = `<div class="small" style="margin-top:6px">كسبت <b>+${r.earned}</b> نقطة — مستواك: ${r.me.icon} <b>${esc(r.me.level)}</b>${r.me.next ? ` (باقي ${r.me.next.at - r.me.points} نقطة لـ«${esc(r.me.next.name)}»)` : ''}</div>`;
      if (r.mock) {
        // تقرير تشخيصي حسب المجال والمستوى المعرفي
        const agg = (k, names) => { const m = {}; r.results.forEach((x) => { const id = x[k]; if (!id) return; const o = m[id] = m[id] || { g: 0, n: 0 }; o.n++; o.g += x.correct ? 1 : x.partial ? 0.5 : 0; }); return Object.entries(m).map(([id, o]) => ({ name: names[id] || id, pct: Math.round((o.g / o.n) * 100), n: o.n })); };
        const bars = (rows) => rows.map((x) => `<div class="mbar"><span>${esc(x.name)} <small class="muted" dir="ltr">(${x.n})</small></span><div><i style="width:${Math.max(3, x.pct)}%" class="${x.pct >= 70 ? 'ok' : x.pct >= 50 ? 'mid' : 'low'}"></i></div><b>${x.pct}٪</b></div>`).join('');
        const doms = agg('domain', TR), cogs = agg('cog', COGN);
        // في المختلط: نتيجة كل مادة وحدها، ومجالات كل مادة في قسمها
        const allQs = prevQs.concat(s.questions), qj = Object.fromEntries(allQs.map((q) => [q.id, q.journey]));
        // بيانات العملية: كيف استخدم الطالب وقته، وهل أفاده تعديل الإجابة
        const tl = r.results.map((x, k) => ({ k, ms: (allP[x.id] || {}).ms || 0, ch: (allP[x.id] || {}).ch || 0, ok: x.correct }));
        const totMs = tl.reduce((a, x) => a + x.ms, 0), slow = tl.slice().sort((a, b) => b.ms - a.ms)[0], chg = tl.filter((x) => x.ch > 1), fastWrong = tl.filter((x) => x.ms && x.ms < 15000 && x.ch > 0 && !x.ok);
        const timeHtml = totMs ? `<div class="notice procsum" style="margin-bottom:10px">⏱️ <b>كيف استخدمت وقتك:</b> المجموع ${fmtMs(totMs)} · المتوسط ${fmtMs(totMs / tl.length)} للسؤال · الأطول: السؤال ${slow.k + 1} (${fmtMs(slow.ms)})${chg.length ? ` · عدّلت إجابتك في ${chg.length} ${chg.length > 2 && chg.length < 11 ? 'أسئلة' : 'سؤالًا'} (${chg.filter((x) => x.ok).length} منها صحيحة في النهاية)` : ''}${fastWrong.length ? `<div class="small">⚡ أجبت بسرعة كبيرة (أقل من 15 ثانية) وأخطأت في: ${fastWrong.map((x) => 'السؤال ' + (x.k + 1)).join('، ')} — اقرأ السؤال بتأنٍّ.</div>` : ''}</div>` : '';
        const adHtml = r.adaptive ? `<div class="notice ${r.adaptive.route === 'hard' ? 'ok' : ''}" style="margin-bottom:10px">🎯 <b>اختبار تكيّفي:</b> حققت ${r.adaptive.p1}٪ في المرحلة الأولى، ${r.adaptive.route === 'hard' ? 'فانتقلت إلى <b>المسار الأصعب</b> 💪 أحسنت!' : 'فانتقلت إلى <b>المسار الأيسر</b> لتثبيت الأساسيات. تدرّب ثم أعد المحاولة لتصل إلى المسار الأصعب (60٪ فأكثر في المرحلة الأولى).'}</div>` : '';
        const part = (j) => r.results.filter((x) => qj[x.id] === j);
        const subjRows = mixed ? s.journeys.map((j) => { const rs = part(j), g = rs.reduce((a, x) => a + (x.points || 0), 0), m = rs.reduce((a, x) => a + (x.max || 0), 0); return { name: SUBJ_H[S.JOURNEYS[j].subject], pct: m ? Math.round((g / m) * 100) : 0, n: rs.length }; }) : [];
        const domHtml = mixed ? s.journeys.map((j) => { const keep = r.results; r.results = part(j); const d = agg('domain', TR); r.results = keep; return `<h4 class="mx-subj mx-${S.JOURNEYS[j].subject}">${SUBJ_H[S.JOURNEYS[j].subject]}</h4>${bars(d)}`; }).join('') : bars(doms);
        const weak = doms.filter((x) => x.pct < 60).map((x) => x.name);
        body.querySelector('[data-r=sum]').innerHTML = `<div class="card"><h2 style="margin-top:0">📊 تقرير الاختبار المحاكي — ${r.percent}٪${auto ? ' <small class="muted">(سُلّم تلقائيًا عند انتهاء الوقت)</small>' : ''}</h2>
          ${adHtml}${timeHtml}${mixed ? `<div style="margin-bottom:10px"><h3>حسب المادة</h3>${bars(subjRows)}</div>` : ''}<div class="grid2"><div><h3>حسب المجال</h3>${domHtml}</div><div><h3>حسب المستوى المعرفي</h3>${bars(cogs)}</div></div>
          <div class="notice ${weak.length ? '' : 'ok'}" style="margin-top:10px">${weak.length ? `ركّز في تدريبك القادم على: <b>${weak.map(esc).join('، ')}</b>. اختر المجال من القائمة أعلاه وتدرّب على المستوى المناسب.` : 'أداء متوازن في كل المجالات. أحسنت!'}${lvlMsg}</div>
          <div class="row" style="gap:8px;margin-top:8px"><button class="btn primary" data-r="again">اختبار محاكٍ جديد</button><button class="btn sea" data-r="share">📤 مشاركة النتيجة</button></div></div>`;
        body.querySelector('[data-r=again]').onclick = () => start(0, s.total || n);
        body.querySelector('[data-r=share]').onclick = () => shareDialog(document.body.classList.contains('lang-en') ? `🎉 I scored ${r.percent}% on a TIMSS mock test (${(s.journeys || [jkey]).length > 1 ? 'Mathematics & Science' : S.JOURNEYS[s.journeys ? s.journeys[0] : jkey].subject === 'math' ? 'Mathematics' : 'Science'} — Grade ${S.JOURNEYS[jkey].grade}) on the TIMSS Journey platform. #TIMSS_Oman` : `🎉 حصلت على ${r.percent}٪ في اختبار محاكٍ لـ TIMSS (${(s.journeys || [jkey]).length > 1 ? 'الرياضيات والعلوم' : S.JOURNEYS[s.journeys ? s.journeys[0] : jkey].subjectName} — ${S.GRADES[S.JOURNEYS[jkey].grade]}) على منصة ${app.info.competitionName || 'رحلة تايمز'}. #تيمز_عمان`);
      } else {
        if (r.passed && r.next > best) { best = r.next; try { store && store.setItem(key, String(best)); } catch { /* تجاهل */ } }
        if (r.done) { best = 3; try { store && store.setItem(key, '3'); } catch { /* تجاهل */ } }
        ladder();
        body.querySelector('[data-r=sum]').innerHTML = `<div class="notice ${r.passed ? 'ok' : ''}"><b>${r.percent}٪</b> — ${r.done ? '🏆 أتممت المستوى الصعب! أنت مستعد للاختبار.' : r.passed ? `🎉 أحسنت! صعدت إلى ${LEVELS[r.next][1]}.` : 'أقل من 70٪: تدرّب مرة أخرى بأسئلة جديدة من المستوى نفسه.'}${lvlMsg}</div>
          <div class="row" style="gap:8px;margin-top:8px">${r.done ? '' : `<button class="btn primary" data-r="again">${r.passed ? `ابدأ ${LEVELS[r.next][1]}` : 'أسئلة جديدة من المستوى نفسه'}</button>`}</div>`;
        const again = body.querySelector('[data-r=again]'); if (again) again.onclick = () => start(r.next);
      }
      body.querySelector('[data-r=sum]').scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    checkBtn.onclick = () => submit(false);
    if (s.mock && s.minutes) {
      // في التكيّفي: نصف الوقت لكل مرحلة
      const end = Date.now() + (s.adaptive ? Math.ceil(s.minutes / 2) : s.minutes) * 60000, tEl = body.querySelector('[data-r=timer]');
      const tick = () => {
        if (!tEl.isConnected) { clearInterval(timer); timer = null; return; }
        const left = Math.max(0, end - Date.now()), m = Math.floor(left / 60000), sec = Math.floor((left % 60000) / 1000);
        tEl.textContent = `${m}:${String(sec).padStart(2, '0')}`; tEl.classList.toggle('low', left < 60000);
        if (!left) submit(true);
      };
      tick(); timer = setInterval(tick, 1000);
    }
  }
  return () => { if (timer) clearInterval(timer); closeTools(); geo.destroy(); };
}

// ======================= اختبارات معلمي =======================
async function loadMyTests(box) {
  if (!box) return;
  let list; try { list = await api('/api/me/tests'); } catch { return; }
  if (!list.length) { box.innerHTML = ''; return; }
  const ST = { open: ['مفتوح', 'green'], scheduled: ['مجدول', 'gold'], closed: ['مغلق', 'red'] };
  box.innerHTML = `<section class="card" style="margin-top:14px"><h2 style="margin-top:0">📝 اختبارات معلمي</h2><div class="stack">${list.map((t) => `<div class="card tight"><div class="row" style="gap:8px;flex-wrap:wrap"><b>${esc(t.title)}</b><span class="badge ${ST[t.state][1]}">${ST[t.state][0]}</span><span class="badge sea">${esc(t.journeyName)}</span><span class="spacer"></span>
      ${t.inProgressId ? `<a class="btn sm primary" href="#/attempt/${t.inProgressId}">تابع الاختبار</a>` : t.canStart ? `<button class="btn sm primary" data-start="${t.id}">ابدأ الاختبار</button>` : ''}${t.lastId && !t.inProgressId ? `<a class="btn sm" href="#/result/${t.lastId}">نتيجتي</a>` : ''}</div>
      <div class="small muted" style="margin-top:4px">المعلم: ${esc(t.teacher)} • ${t.count} أسئلة • ${t.durationMin ? t.durationMin + ' دقيقة' : 'بلا مؤقت'} • المحاولات ${t.used} من ${t.maxAttempts}${t.openAt && t.state === 'scheduled' ? ' • يُفتح ' + fmtDateTime(t.openAt) : ''}${t.closeAt && t.state !== 'closed' ? ' • يُغلق ' + fmtDateTime(t.closeAt) : ''}${t.best != null ? ' • أفضل درجة ' + fmtPct(t.best) : ''}</div></div>`).join('')}</div></section>`;
  box.querySelectorAll('[data-start]').forEach((b) => (b.onclick = async () => {
    const t = list.find((x) => x.id === +b.dataset.start);
    if (!(await confirmDialog(`ستبدأ «${t.title}»: ${t.count} أسئلة${t.durationMin ? ` خلال ${t.durationMin} دقيقة، ويبدأ المؤقت فورًا` : ''}. هل أنت مستعد؟`, { ok: 'ابدأ' }))) return;
    try { const r = await api(`/api/tests/${t.id}/start`, { method: 'POST' }); location.hash = `#/attempt/${r.id}`; } catch (e) { toast(e.message, 'err'); }
  }));
}
