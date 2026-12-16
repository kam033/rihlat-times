// «شدّ الحبل»: مسائل الشريط فوق الحبل. يظهر الناتج ويضع الطالب العددين الناقصين (كل عدد من ٢ إلى ٣٠).
// تزداد الصعوبة من مرحلة إلى أخرى: الضرب ← الضرب والجمع ← القسمة والطرح ← العمليات الأربع.
// المسائل للعب فقط: لا تغيّر أي درجة أو نتيجة أو مرحلة.

export const MIN = 2, MAX = 30;
/** أصغر عدد مقبول: ١ في الجمع والطرح، و٢ في الضرب والقسمة (حتى لا تُحلّ كل مسألة بـ «١ × الناتج») */
export const minFor = (op) => (op === '×' || op === '÷' ? 2 : 1);
export const LEVELS = {
  1: { name: 'الضرب', ops: ['×'], mul: 10 },
  2: { name: 'الضرب والجمع', ops: ['×', '+'], mul: 12 },
  3: { name: 'القسمة والطرح', ops: ['÷', '−'], mul: 12 },
  4: { name: 'العمليات الأربع', ops: ['×', '+', '−', '÷'], mul: 15 },
};
export const TOP = 4;
const STAGE_LEVEL = { castle: 1, ship: 2, khanjar: 3 };
/** مستوى البداية لكل مرحلة من مراحل الرحلة */
export const levelForStage = (stage) => STAGE_LEVEL[stage] || 1;

const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const AR = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);

/** مسألة جديدة: { op, n, ex: [مثال صحيح] } — يضع الطالب العددين x وy بحيث x op y = n */
export function makePuzzle(level = 1, last = null) {
  const L = LEVELS[level] || LEVELS[1];
  for (let tries = 0; tries < 20; tries++) {
    const op = L.ops[rnd(0, L.ops.length - 1)];
    let x, y;
    if (op === '×') { x = rnd(2, L.mul); y = rnd(2, L.mul); }
    else if (op === '+') { x = rnd(2, 25); y = rnd(2, 25); }
    else if (op === '−') { x = rnd(6, MAX); y = rnd(2, x - 1); }
    else { const n = rnd(2, 10); y = rnd(2, Math.floor(MAX / n)); x = n * y; }
    const n = calc(op, x, y);
    if (last && last.op === op && last.n === n) continue; // لا نكرر المسألة السابقة نفسها
    return { op, n, ex: [x, y] };
  }
  return { op: '×', n: 12, ex: [3, 4] };
}
export function calc(op, x, y) {
  if (op === '×') return x * y;
  if (op === '+') return x + y;
  if (op === '−') return x - y;
  return y ? x / y : NaN;
}
/** يقرأ عددًا صحيحًا بالأرقام العربية أو الإنجليزية */
export function readInt(v) {
  const s = String(v ?? '').trim().replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  return /^\d+$/.test(s) ? +s : null;
}
/** هل العددان حلّ صحيح؟ تُقبل أي إجابة صحيحة (مثل ٤ × ٦ أو ٣ × ٨ للناتج ٢٤) */
export function check(p, a, b) {
  const x = readInt(a), y = readInt(b);
  if (x == null || y == null) return { ok: false, empty: x == null || y == null };
  const lo = minFor(p.op);
  if (x < lo || x > MAX || y < lo || y > MAX) return { ok: false, range: true, lo };
  return { ok: calc(p.op, x, y) === p.n };
}

/**
 * الشريط فوق الحبل: خانتان للعددين ثم الناتج، وزر «اسحب!».
 * onAnswer(ok, puzzle) يُستدعى عند الإرسال. يزيد المستوى بعد ٣ إجابات صحيحة متتالية.
 */
export function puzzleBar({ level = 1, onAnswer, compact = false, selectable = false } = {}) {
  const node = document.createElement('div');
  node.className = 'rope-pz' + (compact ? ' compact' : '');
  node.hidden = true;
  node.innerHTML = `<div class="rp-top">${selectable ? `<select class="rp-lvsel" data-r="sel" aria-label="مستوى المسائل">${Object.entries(LEVELS).map(([k, L]) => `<option value="${k}">المستوى ${AR(k)}: ${L.name}</option>`).join('')}</select>` : '<span class="rp-lv" data-r="lv"></span>'}<span class="rp-msg" data-r="msg" role="status" aria-live="polite"></span></div>
    <div class="rp-row"><div class="rp-eq" dir="ltr">
      <input class="rp-in" data-r="a" inputmode="numeric" autocomplete="off" maxlength="2" aria-label="العدد الأول">
      <b class="rp-op" data-r="op">×</b>
      <input class="rp-in" data-r="b" inputmode="numeric" autocomplete="off" maxlength="2" aria-label="العدد الثاني">
      <b class="rp-eqs">=</b><b class="rp-n" data-r="n"></b></div>
      <button type="button" class="rp-go" data-r="go">اسحب! 💪</button></div>`;
  const $ = (k) => node.querySelector(`[data-r=${k}]`);
  const inA = $('a'), inB = $('b');
  let p = null, streak = 0, busy = false, lv = level;
  const paintLv = () => { if (selectable) $('sel').value = String(lv); else $('lv').textContent = `المستوى ${AR(lv)}: ${LEVELS[lv].name}`; };
  function next() {
    p = makePuzzle(lv, p);
    $('op').textContent = p.op; $('n').textContent = AR(p.n);
    inA.value = ''; inB.value = ''; node.classList.remove('ok', 'bad');
    paintLv();
  }
  function msg(t, kind = '') { const m = $('msg'); m.textContent = t; m.className = 'rp-msg ' + kind; }
  function submit() {
    if (busy || node.hidden || !p) return;
    const r = check(p, inA.value, inB.value);
    if (r.empty) { msg('اكتب العددين أولًا ✏', 'warn'); (readInt(inA.value) == null ? inA : inB).focus(); return; }
    if (r.range) { msg(r.lo === 2 ? `في الضرب والقسمة: كل عدد من ${AR(2)} إلى ${AR(MAX)} (لا تستخدم ١)` : `كل عدد من ${AR(1)} إلى ${AR(MAX)}`, 'warn'); return; }
    busy = true;
    const solved = p;
    if (r.ok) {
      streak++; node.classList.add('ok');
      msg('✓ صحيح! اسحب الحبل', 'ok');
      if (streak % 3 === 0 && lv < TOP) { lv++; setTimeout(() => msg(`⬆ صعدت إلى المستوى ${AR(lv)}: ${LEVELS[lv].name}`, 'ok'), 900); }
    } else {
      streak = 0; node.classList.add('bad');
      msg(`✗ ليست صحيحة. كان الحل مثلًا: ${AR(solved.ex[0])} ${solved.op} ${AR(solved.ex[1])} = ${AR(solved.n)}`, 'bad');
    }
    Promise.resolve(onAnswer && onAnswer(r.ok, solved)).finally(() => { busy = false; });
  }
  $('go').addEventListener('click', (e) => { e.stopPropagation(); submit(); });
  const onKey = (e) => {
    if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (e.target === inA && readInt(inB.value) == null) inB.focus(); else submit(); }
  };
  inA.addEventListener('keydown', onKey); inB.addEventListener('keydown', onKey);
  // الانتقال إلى الخانة الثانية تلقائيًا بعد رقمين
  inA.addEventListener('input', () => { if (inA.value.length >= 2) inB.focus(); });
  node.addEventListener('pointerdown', (e) => e.stopPropagation());
  if (selectable) $('sel').addEventListener('change', (e) => { lv = +e.target.value; streak = 0; next(); msg(''); inA.focus(); });
  next();
  return {
    node,
    /** يُظهر مسألة جديدة (keep=true يُبقي المسألة الحالية) */
    show({ keep = false, focus = true, text = null } = {}) {
      if (!keep || !p) next(); else node.classList.remove('ok', 'bad');
      node.hidden = false; if (text !== null) msg(text); // دون نص: تبقى الرسالة السابقة (مثل المثال الصحيح بعد الخطأ)
      if (focus) setTimeout(() => { try { inA.focus({ preventScroll: true }); } catch { inA.focus(); } }, 30);
    },
    hide() { node.hidden = true; },
    get open() { return !node.hidden; },
    get level() { return lv; },
    set level(v) { lv = Math.max(1, Math.min(TOP, v | 0)); paintLv(); },
    msg,
  };
}
