// شاشة المحاولة: السؤال التفاعلي + السبورة (+ الملف المرجعي إن وُجد)، مع مؤقت مبني على وقت البدء المحفوظ وحفظ تلقائي
import { el, esc, api, toast, modal, confirmDialog, reviewDialog, fmtDuration, safeStorage, S, LOC } from './ui.js';
import { PdfViewer, renderCrop } from './pdfview.js';
import { Board } from './board.js';
import { renderQuestion, questionAnswered, questionStarted, figureToImage, procTracker } from './qrender.js';
import { attachInk, inkToolbar, figureHosts } from './ink.js';
import { arena, getChoice, hpFor, sfx } from './battle.js';
import { puzzleBar, levelForStage } from './rope.js';
import { geoDock } from './geotools.js';

export function renderQuiz(root, att, { practice = false, onDone } = {}) {
  const store = safeStorage();
  const lsKey = `rihla-att-${att.id}`;
  // علامات «للمراجعة» والأسئلة التي زارها الطالب (على نمط eTIMSS)، محفوظة على الجهاز
  const flagKey = `rihla-flag-${att.id}`;
  let flagged = new Set(); try { flagged = new Set(JSON.parse(store.getItem(flagKey) || '[]')); } catch { /* تجاهل */ }
  const visited = new Set();
  const saveFlags = () => { try { store.setItem(flagKey, JSON.stringify([...flagged])); } catch { /* تجاهل */ } };
  const offset = att.serverNow - Date.now();
  const qs = att.questions;
  const answers = JSON.parse(JSON.stringify(att.answers || {}));
  const dirty = new Set();
  if (store && !practice) {
    try {
      const local = JSON.parse(store.getItem(lsKey) || 'null');
      if (local) for (const [qid, a] of Object.entries(local)) if (!answers[qid] || (a.localAt || 0) > (answers[qid].savedAt || 0)) { answers[qid] = { ...answers[qid], ...a }; dirty.add(qid); }
    } catch { /* تجاهل */ }
  }
  const simple = att.grade === '4';
  const hasPdf = !!att.fileUrl;
  let cur = 0, saving = false, saveTimer = null, finished = false, timerInt = null;
  // بيانات العملية: الزمن على كل سؤال، ومرات تعديل الإجابة، والزيارات — تُحفظ مع الإجابات ويراها المعلم
  const proc = procTracker(Object.fromEntries(Object.entries(answers).map(([k, a]) => [k, a && a.proc])));
  const warned = {};

  root.innerHTML = '';
  const ui = el(`<div class="quiz" data-mtab="q">
    <div class="quizbar">
      <div class="title">${esc(att.stageName)} <span class="small" style="opacity:.85">— ${esc(att.journeyName)}${att.trackName ? ' · ' + esc(att.trackName) : ''}${practice ? ' (تمرين)' : ''}</span></div>
      <span class="spacer"></span>
      <span class="savestate" data-r="save" role="status"><span class="dot"></span><span data-r="savetxt">${practice ? 'وضع التمرين' : 'محفوظ'}</span></span>
      <span class="remain" data-r="remain" role="status"></span>
      <span class="timer" data-r="timer" aria-label="الوقت المتبقي">--:--</span>
      <button class="btn sm gold" data-a="submit">تسليم</button>
      <button class="btn sm" data-a="exit" style="background:rgba(255,255,255,.12);color:#fff;border-color:rgba(255,255,255,.3)">${practice ? 'إنهاء التمرين' : 'الخريطة'}</button>
    </div>
    <div class="battlebar" data-r="battle"></div>
    <div class="mtabs" role="tablist">
      <button role="tab" data-m="q" aria-selected="true">السؤال</button>
      <button role="tab" data-m="board" aria-selected="false">السبورة</button>
      ${hasPdf ? '<button role="tab" data-m="pdf" aria-selected="false">الملف</button>' : ''}
    </div>
    <div class="quizbody wide-q">
      <aside class="qpanel" data-r="qpanel"></aside>
      <section class="workspace">
        <div class="ws-tabs">
          ${hasPdf ? `<span class="split-toggle view-switch" role="group" aria-label="طريقة العرض"><button data-v="board" aria-pressed="true">السبورة</button><button data-v="pdf" aria-pressed="false">الملف المرجعي</button><button data-v="split" aria-pressed="false">جنبًا إلى جنب</button></span>` : ''}
          <span class="small muted" data-r="wsinfo"></span>
        </div>
        <div class="ws-body ${hasPdf ? 'only-board' : 'only-board'}" data-r="wsbody"><div class="ws-pdf" data-r="pdf"></div><div class="ws-board" data-r="board"></div></div>
      </section>
    </div>
  </div>`);
  root.appendChild(ui);
  const R = (n) => ui.querySelector(`[data-r="${n}"]`);
  // الأدوات الهندسية العائمة؛ الحاسبة للصف الثامن فقط كما في TIMSS
  const geo = geoDock({ calculator: att.grade === '8' });

  const setM = (m) => { ui.dataset.mtab = m; ui.querySelectorAll('[data-m]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.m === m))); };
  ui.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => setM(b.dataset.m)));
  const setV = (v) => {
    R('wsbody').className = 'ws-body' + (v === 'pdf' ? ' only-pdf' : v === 'board' ? ' only-board' : '');
    ui.querySelectorAll('[data-v]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
  };
  ui.querySelectorAll('[data-v]').forEach((b) => (b.onclick = () => setV(b.dataset.v)));
  const showBoard = () => { if (window.innerWidth <= 860) setM('board'); else if (R('wsbody').classList.contains('only-pdf')) setV('split'); };

  // ---------- الملف المرجعي (اختياري) ----------
  let viewer = null;
  if (hasPdf) {
    viewer = new PdfViewer(R('pdf'), { extraButtons: '<button class="btn sm sea" data-a="crop">✂ إرسال جزء إلى السبورة</button>' });
    viewer.open(att.fileUrl, 1);
    viewer.bar().querySelector('[data-a=crop]').onclick = async () => {
      if (window.innerWidth <= 860) setM('pdf');
      const rect = await viewer.select('اسحب مستطيلًا حول الجزء الذي تريد إرساله إلى السبورة.');
      if (!rect) return;
      try { sendPreview(await renderCrop(att.fileUrl, rect)); } catch (e) { toast('تعذّر قص الجزء: ' + e.message, 'err'); }
    };
  }
  function sendPreview(img) {
    const m = modal(`<h3>إرسال إلى السبورة</h3><div class="qcrop"><img src="${img.dataURL}" alt="الجزء المحدد"></div>
      <p class="small muted">سيظهر خلفيةً في السبورة يمكنك تحريكها وتكبيرها وتثبيتها، والرسم والقياس فوقها دون تغيير الأصل.</p>
      <div class="actions"><button class="btn" data-close>إلغاء</button><button class="btn primary" data-x="send">إرسال إلى السبورة</button></div>`);
    m.root.querySelector('[data-x=send]').onclick = () => {
      m.close();
      if (board.state.bg && !confirm('في السبورة خلفية سابقة. هل تريد استبدالها؟')) return;
      board.setBackground(img.dataURL, img.width, img.height, img.cropWidthPt);
      showBoard();
      toast('أُرسل إلى السبورة. اضغط «تثبيت» بعد ضبط موضعه.', 'ok');
    };
  }

  const inks = []; // طبقات القلم فوق أشكال السؤال الحالي
  // ---------- السبورة ----------
  const board = new Board(R('board'), {
    simple,
    onChange: () => { const q = qs[cur]; if (!q || finished) return; answers[q.id] = { ...answers[q.id], board: board.getState(), localAt: Date.now() }; markDirty(q.id); },
  });

  // ---------- الحفظ ----------
  const setSave = (state, txt) => { R('save').className = 'savestate ' + state; R('savetxt').textContent = txt; };
  function markDirty(qid) {
    renderNav(); battleTick();
    if (practice) return;
    dirty.add(String(qid));
    if (store) try { store.setItem(lsKey, JSON.stringify(Object.fromEntries([...dirty].map((id) => [id, answers[id]])))); } catch { /* السعة ممتلئة */ }
    setSave('saving', 'جارٍ الحفظ…');
    clearTimeout(saveTimer); saveTimer = setTimeout(flush, 1200);
  }
  async function flush() {
    if (practice) return true;
    if (saving) { if (dirty.size) { clearTimeout(saveTimer); saveTimer = setTimeout(flush, 600); return false; } return true; }
    const pids = proc.take();
    if (!dirty.size && !pids.length) return true;
    saving = true;
    const ids = [...dirty]; dirty.clear();
    const only = pids.filter((id) => !ids.includes(id));
    try {
      const items = ids.map((qid) => ({ qid: +qid, parts: (answers[qid] && answers[qid].parts) || {}, board: (answers[qid] && answers[qid].board) || null, ink: (answers[qid] && answers[qid].ink) || null, proc: proc.get(qid) }))
        .concat(only.map((qid) => ({ qid: +qid, proc: proc.get(qid) })));
      const r = await api(`/api/attempts/${att.id}/answers`, { method: 'PUT', body: { items } });
      for (const id of ids) if (answers[id]) answers[id].savedAt = r.savedAt;
      if (!dirty.size && store) try { store.removeItem(lsKey); } catch { /* تجاهل */ }
      setSave('', `حُفظت إجابتك ✓ ${new Date(r.savedAt).toLocaleTimeString(LOC(), { timeZone: 'Asia/Muscat', hour: '2-digit', minute: '2-digit', second: '2-digit' })}`);
      return true;
    } catch (e) {
      ids.forEach((id) => dirty.add(id)); proc.again(only);
      if (e.status === 409) { finished = true; toast(e.message, 'err'); goResult(); return false; }
      setSave('error', e.network ? 'غير متصل — سنعيد المحاولة' : 'تعذّر الحفظ — سنعيد المحاولة');
      clearTimeout(saveTimer); saveTimer = setTimeout(flush, 5000);
      return false;
    } finally { saving = false; }
  }
  const onUnload = (e) => { if (dirty.size && !practice && !finished) { flush(); e.preventDefault(); e.returnValue = ''; } };
  window.addEventListener('beforeunload', onUnload);

  // ---------- شدّ الحبل ----------
  // الاختبار الرسمي: كل سؤال مُجاب يشحن سحبة دون كشف صحته. التمرين: لعبة حية بالتصحيح المحلي.
  // في التمرين: الإجابة الصحيحة تكسب سحبة، فتظهر مسألة فوق الحبل (يظهر الناتج ويضع الطالب العددين).
  // حلّها صحيحًا يشدّ الحبل، والخطأ يجعل الوحش يشدّ فيقع الطالب ثم ينهض. الإجابة الخاطئة عن السؤال: الوحش يشدّ.
  const choice = getChoice(att);
  const maxPts = qs.reduce((t, q) => t + q.parts.reduce((u, p) => u + (+p.pts || 1), 0), 0);
  // التمرين أسهل: قوة الطالب كبيرة (لا يُسحب بسرعة) ويكفي نصف الدرجة لسحب الوحش إلى الطين. الاختبار الرسمي يبقى مطابقًا لحد النجاح
  const hp = practice ? { mon: Math.max(0.001, maxPts * 0.5), hero: maxPts * 1.2 + 0.001 } : hpFor(maxPts, att.passPercent || 60);
  // الاختبار الرسمي: لا صور ولا مشهد فوق الأسئلة، فيأخذ السؤال ومكان الإجابة الشاشة كلها. المشهد في التمرين فقط
  if (!practice) R('battle').remove();
  const battle = practice ? arena(R('battle'), { hero: choice.hero, monster: choice.monster, heroHp: hp.hero, monHp: hp.mon, compact: true }) : null;
  const judged = new Set();
  let fightQ = Promise.resolve();
  const pulls = []; // سحبات مكسوبة بإجابات صحيحة تنتظر حلّ مسألة الحبل
  let over = false, PZ = null;
  if (practice) {
    PZ = puzzleBar({ level: levelForStage(att.stage), compact: true, selectable: true, onAnswer: onPuzzle });
    battle.pzHost.appendChild(PZ.node);
    battle.caption('🪢 أجب إجابة صحيحة لتكسب سحبة، ثم حلّ المسألة فوق الحبل', 'gold');
    // الخروج من خانة الكتابة يعني أن الطالب أنهى إجابته فتُصحَّح
    R('qpanel').addEventListener('focusout', (e) => { if (typing(e.target)) setTimeout(battleTick, 0); });
  }
  /** تظهر المسألة فوق الحبل ما دام عند الطالب سحبات */
  function offerPull() {
    if (!PZ) return;
    if (over || !pulls.length) { PZ.hide(); return; }
    const n = pulls.length;
    if (!PZ.open) PZ.show({ focus: false, text: n > 1 ? `لديك ${n} سحبات — حلّ المسألة لتشدّ الحبل` : 'إجابة صحيحة! حلّ المسألة لتشدّ الحبل' });
    else PZ.msg(n > 1 ? `لديك ${n} سحبات` : 'حلّ المسألة لتشدّ الحبل');
    battle.caption('حلّ المسألة فوق الحبل لتشدّ! 💪', 'blue');
  }
  async function onPuzzle(ok) {
    if (over || !pulls.length) return;
    if (ok) {
      sfx.ok();
      const s = pulls.shift();
      PZ.hide();
      fightQ = fightQ.then(async () => {
        if (over) return;
        battle.caption('شدّ قوي! 💪', 'blue');
        await battle.pull('hero', s.got, 'سحبة! −' + S.fmt(s.got));
        await checkEnd(); if (over) return;
        if (s.lost > 0) { battle.caption('صحيحة جزئيًا — الوحش يشدّ أيضًا!', 'red'); await battle.pull('mon', s.lost); await checkEnd(); }
      }).catch(() => {});
      await fightQ;
      offerPull();
    } else {
      sfx.bad();
      battle.caption('الوحش شدّ الحبل بقوة! 💥', 'red');
      fightQ = fightQ.then(() => (over ? null : battle.yank())).catch(() => {});
      await fightQ;
      if (!over) { battle.caption('وقعت ثم نهضت! حاول مسألة أخرى 💪', 'gold'); PZ.show(); }
    }
  }
  // نهاية التمرين: من تنفد قوته يُسحب إلى بركة الطين
  async function checkEnd() {
    if (over) return;
    const st = battle.state;
    if (st.mon > 0.0005 && st.hero > 0.0005) return;
    over = true; pulls.length = 0; if (PZ) PZ.hide();
    const won = st.mon <= 0.0005;
    battle.caption(won ? '🏆 فزت! سحبت الوحش إلى الطين' : '💥 الوحش فاز في شدّ الحبل هذه المرة', won ? 'gold' : 'red');
    (won ? sfx.win : sfx.lose)();
    await battle.finale(won);
  }
  /** نوع حقل الكتابة: 'multi' (نص طويل) أو 'line' (خانة سطر واحد) أو null */
  function typing(t) {
    if (!t || !t.closest) return null;
    if (t.isContentEditable || t.closest('textarea, [contenteditable=""], [contenteditable="true"]')) return 'multi';
    if (t.tagName === 'SELECT' || (t.tagName === 'INPUT' && !['radio', 'checkbox', 'button', 'submit', 'range'].includes(t.type))) return 'line';
    return null;
  }
  function battleTick() {
    if (!practice) return;
    // ما زال الطالب يكتب في خانة: لا نصحّح من أول حرف. التصحيح عند Enter أو الخروج من الخانة
    const ae = document.activeElement;
    if (typing(ae) && ae.tagName !== 'SELECT' && R('qpanel').contains(ae)) return;
    for (const q of qs) {
      if (judged.has(q.id) || !questionAnswered(q, answers[q.id])) continue;
      judged.add(q.id);
      const a = answers[q.id] || {};
      let got = 0, lost = 0;
      q.parts.forEach((p, k) => { const r = S.gradePart(p, (a.parts || {})[k], { boardHasContent: !!(a.board && (a.board.objects || []).length) }); if (!r.pending) { got += r.points; lost += r.max - r.points; } });
      if (over) continue;
      if (got > 0) { pulls.push({ got, lost }); offerPull(); }
      else if (lost > 0) fightQ = fightQ.then(async () => { if (over) return; battle.caption('إجابة غير صحيحة — الوحش يشدّ الحبل!', 'red'); await battle.pull('mon', lost); await checkEnd(); }).catch(() => {});
      else battle.caption('✏ سؤال الرسم يصحّحه المعلم، فلا سحبات فيه', 'gold');
    }
  }
  // Enter في خانة سطر واحد ينهي الإجابة فتُصحَّح فورًا
  if (practice) R('qpanel').addEventListener('keydown', (e) => { if (e.key === 'Enter' && typing(e.target) === 'line') { e.target.blur(); battleTick(); } });

  // ---------- السؤال ----------
  function renderNav() {
    const nav = R('qpanel').querySelector('.qnav');
    if (!nav) return;
    nav.querySelectorAll('button').forEach((b, i) => {
      const a = answers[qs[i].id];
      b.classList.toggle('answered', questionAnswered(qs[i], a));
      b.classList.toggle('partial', !questionAnswered(qs[i], a) && questionStarted(qs[i], a));
      b.classList.toggle('active', i === cur);
      b.classList.toggle('flagged', flagged.has(qs[i].id));
      b.classList.toggle('visited', visited.has(i));
    });
    const fb = R('qpanel').querySelector('[data-a=flag]');
    if (fb) { const on = flagged.has(qs[cur].id); fb.classList.toggle('on', on); fb.textContent = on ? '🚩 معلَّم للمراجعة' : '🏳️ علّم للمراجعة'; }
    const done = qs.filter((q) => questionAnswered(q, answers[q.id])).length;
    const pr = R('qpanel').querySelector('[data-r=progress]');
    // «فاتك»: أسئلة زارها الطالب وتركها بلا إجابة
    const sk = skippedList(), sb = R('qpanel').querySelector('[data-a=skipped]');
    if (sb) { sb.hidden = !sk.length; sb.textContent = `⏳ فاتك ${sk.length}`; sb.title = 'انتقل إلى أول سؤال تركته بلا إجابة'; }
    const rm = R('remain'), left = qs.length - done;
    if (rm) { rm.classList.toggle('done', !left); rm.textContent = left ? `📝 متبقٍ ${left} من ${qs.length}` : '✓ أجبت عن كل الأسئلة'; }
    if (pr) pr.innerHTML = `<div class="meter"><span style="width:${(done / qs.length) * 100}%"></span></div><span class="small muted">أجبت عن ${done} من ${qs.length}</span>`;
  }
  const skippedList = () => qs.map((q, k) => (k !== cur && visited.has(k) && !questionAnswered(q, answers[q.id]) ? k : -1)).filter((k) => k >= 0);
  function showQ(i) {
    const dir = i >= cur ? 'fwd' : 'back';
    cur = Math.max(0, Math.min(qs.length - 1, i));
    visited.add(cur);
    proc.enter(qs[cur].id);
    if (!practice && !finished && !dirty.size) { clearTimeout(saveTimer); saveTimer = setTimeout(flush, 4000); }
    geo.clearPen();
    const q = qs[cur];
    const p = R('qpanel');
    p.innerHTML = `
      <div class="qnav" role="navigation" aria-label="الأسئلة">${qs.map((_, k) => `<button data-q="${k}" aria-label="السؤال ${k + 1}">${k + 1}</button>`).join('')}</div>
      <div class="qlegend small"><span><i class="lg cur"></i>الحالي</span><span><i class="lg ans"></i>أُجيب</span><span><i class="lg par"></i>جزئي</span><span><i class="lg vis"></i>زاره ولم يُجب</span><span><i class="lg non"></i>لم يُزر</span><span>🚩 للمراجعة</span><button type="button" class="skipbtn" data-a="skipped" hidden></button></div>
      <div data-r="progress" style="margin-bottom:10px"></div>
      <div class="qhead"><span class="qnum"><i>${cur + 1}</i>السؤال ${cur + 1} من ${qs.length}</span><span class="badge sea">${esc(S.JOURNEYS[att.journey].tracks[q.domain] || '')}</span>${q.cog && S.COG[q.cog] ? `<span class="badge cog-${q.cog}">مجال ${S.COG[q.cog]}</span>` : ''}<span class="badge gold">${S.fmt(q.points)} ${q.points === 1 ? 'درجة' : 'درجات'}</span></div>
      <div class="qcard" data-r="q"></div>
      <div class="row qactions">
        <button class="btn sea" data-a="board">✎ السبورة</button>
        <button class="btn flagbtn" type="button" data-a="flag">🏳️ علّم للمراجعة</button>
        <span class="spacer"></span>
        <button class="btn" data-a="prev" ${cur === 0 ? 'disabled' : ''}>السابق</button>
        ${cur === qs.length - 1 ? `<button class="btn gold lg" data-a="finish">✓ ${practice ? 'إنهاء التمرين' : 'تسليم الإجابات'}</button>` : '<button class="btn primary" data-a="next">التالي</button>'}
      </div>`;
    renderQuestion(p.querySelector('[data-r=q]'), q, {
      answer: answers[q.id],
      onBoard: showBoard,
      onClear: async () => {
        if (!questionStarted(q, answers[q.id])) return;
        if (!(await confirmDialog('مسح إجابتك عن هذا السؤال؟ (الرسم على السبورة يبقى كما هو)', { ok: 'مسح', danger: true }))) return;
        const a = answers[q.id] = { ...(answers[q.id] || {}), localAt: Date.now() };
        a.parts = Object.fromEntries(q.parts.map((_, k) => [k, null]));
        proc.change(q.id); judged.delete(q.id); markDirty(q.id); showQ(cur);
      },
      onAnswer: (k, v) => {
        const a = answers[q.id] = { ...(answers[q.id] || {}), localAt: Date.now() };
        a.parts = { ...(a.parts || {}), [k]: v };
        proc.change(q.id); markDirty(q.id);
      },
    });
    // أدوات الأشكال: القلم فوقها مباشرة، والإرسال إلى السبورة، والعرض ثلاثي الأبعاد والمشهد الحي
    let vidDone = false;
    inks.forEach((k) => k.destroy()); inks.length = 0;
    figureHosts(p).forEach(({ host, fig }, fi) => {
      const ink = attachInk(host, {
        strokes: ((answers[q.id] || {}).ink || {})[fi] || [],
        readOnly: finished,
        onChange: (list) => {
          if (finished) return;
          const a = answers[q.id] = { ...(answers[q.id] || {}), localAt: Date.now() };
          const all = { ...(a.ink || {}) };
          if (list.length) all[fi] = list; else delete all[fi];
          a.ink = all;
          markDirty(q.id);
        },
      });
      inks.push(ink);
      const wrap = el('<div class="figsend"><button class="btn sm pen" type="button" data-f="pen" aria-pressed="false">🖊️ ارسم على الشكل</button> <button class="btn sm sea" type="button" data-f="board">✎ أرسل الشكل إلى السبورة</button> <button class="btn sm gold" type="button" data-f="3d">🧊 اعرضه ثلاثي الأبعاد</button> <button class="btn sm" type="button" data-f="live">🎬 مشهد حي</button></div>');
      ink.wrap.after(wrap);
      const pen = wrap.querySelector('[data-f=pen]');
      let bar = null;
      const stop = () => { ink.setActive(false); if (bar) { bar.remove(); bar = null; } pen.classList.remove('on'); pen.setAttribute('aria-pressed', 'false'); };
      ink.stop = stop;
      if (finished) pen.remove();
      else pen.onclick = () => {
        if (ink.active) return stop();
        inks.forEach((k) => k !== ink && k.stop && k.stop());
        ink.setActive(true);
        bar = inkToolbar(ink, { onDone: stop });
        ink.wrap.before(bar);
        pen.classList.add('on'); pen.setAttribute('aria-pressed', 'true');
      };
      wrap.querySelector('[data-f=board]').onclick = async () => {
        try { sendPreview(await figureToImage(fig)); } catch { toast('تعذّر تحويل الشكل.', 'err'); }
      };
      if (q.figVideo && !vidDone) { vidDone = true; const vb = el('<button class="btn sm sea" type="button">🎥 فيديو مولّد</button>'); wrap.appendChild(document.createTextNode(' ')); wrap.appendChild(vb); vb.onclick = async () => (await import('./lessons/figvideo.js')).openFigVideo(q.figVideo); }
      wrap.querySelector('[data-f=live]').onclick = async () => {
        try { (await import('./lessons/live2d.js')).openLiveScene(await figureToImage(fig)); } catch (e) { console.error(e); toast('تعذّر فتح المشهد الحي.', 'err'); }
      };
      wrap.querySelector('[data-f="3d"]').onclick = async () => {
        try { (await import('./lessons/fig3d.js')).open3dFigure(await figureToImage(fig)); } catch (e) { console.error(e); toast('تعذّر عرض الشكل ثلاثي الأبعاد.', 'err'); }
      };
    });
    p.querySelectorAll('[data-q]').forEach((b) => (b.onclick = () => showQ(+b.dataset.q)));
    p.querySelector('[data-a=prev]').onclick = () => showQ(cur - 1);
    // في السؤال الأخير يحلّ زر «تسليم الإجابات» محل «التالي» (يعمل مثل زر التسليم في الأعلى)
    const nx = p.querySelector('[data-a=next]'); if (nx) nx.onclick = () => showQ(cur + 1);
    const fin = p.querySelector('[data-a=finish]'); if (fin) fin.onclick = () => ui.querySelector('[data-a=submit]').click();
    p.querySelector('[data-a=board]').onclick = showBoard;
    p.querySelector('[data-a=flag]').onclick = () => { const id = qs[cur].id; flagged.has(id) ? flagged.delete(id) : flagged.add(id); saveFlags(); renderNav(); };
    board.setState((answers[q.id] && answers[q.id].board) || null);
    R('wsinfo').textContent = `سبورة السؤال ${cur + 1}`;
    p.scrollTop = 0;
    const qc = p.querySelector('.qcard'); if (qc) qc.classList.add('q-in', 'q-' + dir);
    const skb = p.querySelector('[data-a=skipped]');
    if (skb) skb.onclick = () => { const sk = skippedList(); if (sk.length) showQ(sk.find((k) => k > cur) ?? sk[0]); };
    renderNav();
  }

  // ---------- المؤقت ----------
  function tick() {
    const t = R('timer');
    if (att.deadline == null) { t.textContent = 'بلا حد زمني'; return; }
    const left = att.deadline - (Date.now() + offset);
    t.textContent = fmtDuration(left);
    t.classList.toggle('warn', left <= 5 * 60000 && left > 60000);
    t.classList.toggle('danger', left <= 60000);
    if (left <= 5 * 60000 && left > 60000 && !warned[5]) { warned[5] = 1; toast('بقيت خمس دقائق.'); }
    if (left <= 60000 && !warned[1]) { warned[1] = 1; toast('بقيت دقيقة واحدة! إجاباتك تُحفظ تلقائيًا.', 'err'); }
    if (left <= 0 && !finished) { finished = true; clearInterval(timerInt); autoSubmit(); }
  }
  async function autoSubmit() {
    await flush();
    if (practice) { toast('انتهى وقت التمرين.'); return practiceDone(); }
    try { await api(`/api/attempts/${att.id}/submit`, { method: 'POST' }); } catch { /* الخادم يسلّم تلقائيًا */ }
    modal('<h3>انتهى الوقت</h3><p>سُلِّمت إجاباتك المحفوظة تلقائيًا.</p><div class="actions"><button class="btn primary" data-close>عرض النتيجة</button></div>', { onClose: goResult });
  }
  timerInt = setInterval(tick, 250); tick();
  // التنقل بالأسهم: في العربية السهم الأيسر للتالي، وفي الإنجليزية الأيمن
  const onNavKey = (e) => {
    if (finished || e.altKey || e.ctrlKey || e.metaKey || document.querySelector('.modal-back, .geo-inst.sel')) return;
    const t = e.target; if (t && t.closest && t.closest('input, textarea, select, [contenteditable], .ws-board, .geo-pen')) return;
    const en = document.body.classList.contains('lang-en');
    if (e.key === (en ? 'ArrowRight' : 'ArrowLeft')) { e.preventDefault(); showQ(cur + 1); } else if (e.key === (en ? 'ArrowLeft' : 'ArrowRight')) { e.preventDefault(); showQ(cur - 1); }
  };
  document.addEventListener('keydown', onNavKey);

  // ---------- التسليم والخروج ----------
  ui.querySelector('[data-a=submit]').onclick = async () => {
    const un = qs.map((q, k) => (questionAnswered(q, answers[q.id]) ? -1 : k)).filter((k) => k >= 0), fl = qs.map((q, k) => (flagged.has(q.id) ? k : -1)).filter((k) => k >= 0);
    const choice = await reviewDialog({ total: qs.length, unanswered: un, flagged: fl });
    if (typeof choice === 'number') return showQ(choice);
    const ok = choice === 'submit';
    if (!ok) return;
    if (practice) return practiceDone();
    const saved = await flush();
    if (!saved && dirty.size) return toast('تعذّر حفظ آخر التعديلات. تحقّق من الاتصال ثم أعد المحاولة.', 'err');
    try { finished = true; await api(`/api/attempts/${att.id}/submit`, { method: 'POST' }); goResult(); } catch (e) { finished = false; toast(e.message, 'err'); }
  };
  ui.querySelector('[data-a=exit]').onclick = async () => {
    if (practice) return practiceDone();
    await flush(); cleanup(); location.hash = '#/home';
  };
  function practiceDone() {
    cleanup();
    let got = 0, max = 0;
    const lines = qs.map((q, i) => {
      const a = answers[q.id] || {};
      const res = q.parts.map((p, k) => {
        const r = S.gradePart(p, (a.parts || {})[k], { boardHasContent: !!(a.board && (a.board.objects || []).length) });
        max += r.max;
        if (r.pending) return p.type === 'draw' ? 'رسمك يُصحَّح يدويًا في المحاولة الرسمية' : 'يُصحَّح يدويًا';
        got += r.points;
        return r.points >= r.max ? '✓ صحيحة' : r.points > 0 ? 'صحيحة جزئيًا' : '✗ غير صحيحة';
      }).join('، ');
      return `<li>السؤال ${i + 1}: ${esc(res)}</li>`;
    }).join('');
    modal(`<h3>انتهى التمرين</h3><p>درجتك التقريبية: <b>${S.fmt(got)} من ${S.fmt(max)}</b></p><ul>${lines}</ul>
      <p class="small muted">تعرّفت إلى المؤقت والسبورة وإرسال الأشكال إليها. المحاولة الرسمية تعمل بالطريقة نفسها، وتُحفظ إجاباتها تلقائيًا.</p>
      <div class="actions"><button class="btn primary" data-close>العودة</button></div>`, { onClose: () => (onDone ? onDone() : (location.hash = '#/home')) });
  }
  function goResult() { cleanup(); location.hash = `#/result/${att.id}`; }
  function cleanup() {
    finished = true; proc.stop();
    clearInterval(timerInt); clearTimeout(saveTimer);
    window.removeEventListener('beforeunload', onUnload);
    document.removeEventListener('keydown', onNavKey);
    if (viewer) viewer.destroy();
    geo.destroy();
    board.destroy();
  }

  if (!qs.length) { R('qpanel').innerHTML = '<div class="notice warn">لا توجد أسئلة في هذه المحاولة.</div>'; return cleanup; }
  showQ(0);
  battleTick();
  if (dirty.size) markDirty([...dirty][0]);
  return cleanup;
}
