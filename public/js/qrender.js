// عرض الأسئلة التفاعلية بأنواعها: اختيار، متعدد، عددي، عدة أعداد، قصيرة، مفتوحة، رسم، توصيل، جدول
// يُستخدم في الاختبار (تفاعلي)، والنتائج والتصحيح (عرض مع المفتاح)، ومعاينة المدير.
import { esc, S, openVideo, modal } from './ui.js';
import { inkHas } from './ink.js';
import { SIM_RENDER, simAnswered, simKeyNote } from './sim.js';

const LETTERS_AR = ['أ', 'ب', 'ج', 'د', 'هـ', 'و', 'ز', 'ح'], LETTERS_EN = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
let LETTERS = LETTERS_AR;
// اسم كل نوع وطريقة الإجابة عنه (يظهر فوق مكان الإجابة أثناء الحل). المحاكاة لها إرشاد خاص بها، فيكفي اسمها
const TYPE_INFO = {
  choice: ['اختيار من متعدد', 'اختر إجابة واحدة صحيحة.', 'Multiple choice', 'Choose one correct answer.'],
  multi: ['اختيارات متعددة', 'اختر كل الإجابات الصحيحة (قد تكون أكثر من إجابة).', 'Multiple answers', 'Choose all the correct answers (there may be more than one).'],
  tf: ['صح أو خطأ', 'قرّر: هل العبارة صحيحة أم خاطئة؟', 'True or false', 'Decide whether the statement is true or false.'],
  num: ['إجابة عددية', 'اكتب العدد في الخانة.', 'Numeric answer', 'Type the number in the box.'],
  nums: ['عدة إجابات عددية', 'اكتب عددًا في كل خانة.', 'Several numeric answers', 'Type a number in each box.'],
  short: ['إجابة قصيرة', 'اكتب كلمة أو عبارة قصيرة.', 'Short answer', 'Write a word or a short phrase.'],
  open: ['إجابة مكتوبة', 'اكتب إجابتك بجمل واضحة، واذكر السبب أو خطوات الحل.', 'Written answer', 'Write clear sentences and give the reason or the steps.'],
  draw: ['رسم', '', 'Drawing', ''],
  match: ['مزاوجة (توصيل)', 'لكل سطر اختر البطاقة المناسبة.', 'Matching', 'For each row, choose the matching card.'],
  grid: ['جدول اختيارات', 'ضع علامة في الخانة المناسبة في كل صف.', 'Choice grid', 'Tick the right box in each row.'],
  'cloze-sel': ['إكمال من قائمة', 'اختر من القائمة ما يكمل كل فراغ.', 'Dropdown completion', 'Pick from the list to complete each blank.'],
  'cloze-write': ['إكمال فراغ', 'اكتب في كل فراغ الكلمة أو العدد المناسب.', 'Fill in the blank', 'Type the right word or number in each blank.'],
  'cloze-mix': ['إكمال فراغ', 'أكمل كل فراغ بالاختيار من القائمة أو بالكتابة.', 'Fill in the blanks', 'Complete each blank by choosing or typing.'],
  clock: ['ساعة تفاعلية', '', 'Interactive clock', ''], numline: ['خط أعداد وتدريج', '', 'Number line and scale', ''],
  point: ['المستوى الإحداثي', '', 'Coordinate plane', ''], order: ['ترتيب', '', 'Ordering', ''],
  classify: ['سحب وإفلات (تصنيف)', '', 'Drag and drop (sorting)', ''], bars: ['تمثيل بالأعمدة', '', 'Bar graph', ''],
  circuit: ['دائرة كهربائية', '', 'Electric circuit', ''], balance: ['ميزان', '', 'Balance', ''],
  hotspot: ['اضغط على الصورة', '', 'Click on the picture', ''], shape: ['ارسم الشكل على الشبكة', '', 'Make the shape on the grid', ''],
  tiles: ['غطِّ الشكل بالبلاطات', '', 'Cover the shape with tiles', ''], experiment: ['تجربة افتراضية (استقصاء)', '', 'Virtual experiment (inquiry)', ''],
};
function typeKey(p) {
  if (p.type !== 'cloze') return p.type;
  const ts = new Set((p.slots || []).map((x) => (x.t === 'sel' ? 'sel' : 'write')));
  return ts.size > 1 ? 'cloze-mix' : ts.has('sel') ? 'cloze-sel' : 'cloze-write';
}
function typeTip(p, en) {
  const t = TYPE_INFO[typeKey(p)]; if (!t) return '';
  const [name, how] = en ? [t[2], t[3]] : [t[0], t[1]];
  return `<div class="qtype" data-noi18n><span class="qt-name">🧩 ${name}</span>${how ? `<span class="qt-how">${how}</span>` : ''}</div>`;
}
/** ترتيب ثابت (مبني على نص السؤال) لعرض بطاقات المزاوجة، حتى لا يطابق ترتيبها ترتيب الأسطر فيُخمَّن الحل.
 *  العرض فقط: قيمة الإجابة تبقى رقم البطاقة الأصلي، فلا يتغير التصحيح. */
function matchOrder(p) {
  const n = (p.opts || []).length, idx = [...Array(n).keys()];
  if (n < 2) return idx;
  let h = 2166136261; for (const ch of JSON.stringify([p.q || '', p.opts, (p.rows || []).map((r) => r.l)])) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  for (let i = n - 1; i > 0; i--) { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; const j = h % (i + 1); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  if (idx.every((v, i) => v === i)) idx.push(idx.shift()); // لا يبقى الترتيب الأصلي
  return idx;
}
const countWords = (s) => (String(s || '').trim().match(/[^\s]+/g) || []).length;
const hasVal = (v) => v !== undefined && v !== null && !(typeof v === 'string' && !v.trim()) && !(Array.isArray(v) && !v.length);

// الرسم يُحتسب سواء كان على السبورة أو بالقلم فوق الشكل نفسه
const drawn = (a) => (inkHas(a.ink) ? true : a.board);
/** هل أجاب الطالب عن هذا الجزء؟ */
export function partAnswered(p, v, board) {
  if (S.SIM_TYPES && S.SIM_TYPES[p.type]) return simAnswered(p, v);
  if (p.type === 'tf') return v === true || v === false;
  if (p.type === 'cloze') return Array.isArray(v) && (p.slots || []).every((_, i) => hasVal(v[i]));
  if (p.type === 'draw') return board === true || !!(board && ((board.objects || []).length || board.bg));
  if (p.type === 'match' || p.type === 'nums') return Array.isArray(v) && (p.rows || []).every((_, i) => hasVal(v[i]));
  if (p.type === 'grid') return Array.isArray(v) && v.some((r) => Array.isArray(r) && r.some(Boolean));
  return hasVal(v);
}
export function questionAnswered(q, ans) {
  const a = ans || {};
  return q.parts.every((p, i) => partAnswered(p, (a.parts || {})[i], drawn(a)));
}
export function questionStarted(q, ans) {
  const a = ans || {};
  return q.parts.some((p, i) => partAnswered(p, (a.parts || {})[i], drawn(a)));
}

function markedImage(p) {
  if (!p.img) return '';
  return `<div class="markimg"><img src="${esc(p.img)}" alt="الشكل">${(p.marks || []).map((m) => `<span class="mk" style="left:${+m.x}%;top:${+m.y}%">${esc(m.l)}</span>`).join('')}</div>`;
}

/**
 * يرسم سؤالًا في العنصر root.
 * opts: { answer:{parts,board}, onAnswer(i, value), readOnly, reveal (إظهار المفتاح), scores ({parts:{i:{points,max,comment}}}), onBoard() }
 */
export function renderQuestion(root, q, opts = {}) {
  const ans = opts.answer || {};
  const vals = { ...(ans.parts || {}) };
  const ro = !!(opts.readOnly || opts.reveal);
  const multi = q.parts.length > 1;
  LETTERS = q.lang === 'en' ? LETTERS_EN : LETTERS_AR;
  root.setAttribute('dir', q.lang === 'en' ? 'ltr' : 'rtl');
  root.classList.toggle('ar-keep', q.lang !== 'en'); root.classList.toggle('q-en', q.lang === 'en');
  const en = q.lang === 'en';
  root.innerHTML = `
    ${!ro && multi ? `<div class="qtype hybrid" data-noi18n><span class="qt-name">🧩 ${en ? `Hybrid question: ${q.parts.length} parts` : `سؤال هجين: ${q.parts.length} أجزاء`}</span><span class="qt-how">${en ? 'Answer every part.' : 'أجب عن كل جزء.'}</span></div>` : ''}
    <div class="qstem">${q.stem || ''}</div>
    ${q.fig ? `<div class="qfig">${q.fig}</div>${opts.noZoom ? '' : `<div class="figzoom-row"><button type="button" class="btn sm figzoom" data-zoom data-noi18n>🔍 ${en ? 'Enlarge' : 'تكبير الشكل'}</button></div>`}` : ''}
    ${q.parts.map((p, i) => `<div class="part" data-part="${i}">
      <div class="part-head">${multi ? `<b class="plabel">${LETTERS[i] || i + 1})</b>` : ''}<div class="pq">${p.q || ''}</div>
        ${partScoreBadge(p, opts.scores && opts.scores.parts && opts.scores.parts[i], opts.reveal)}</div>
      ${markedImage(p)}
      ${ro ? '' : typeTip(p, en)}
      <div class="pbody"></div>
      ${opts.reveal ? revealNote(p, opts.scores && opts.scores.parts && opts.scores.parts[i]) : ''}
    </div>`).join('')}
    ${opts.reveal && q.explanation ? `<div class="explain"><b>الشرح:</b> ${q.explanation}</div>` : ''}
    ${opts.reveal && q.video && S.videoEmbed(q.video) ? '<button type="button" class="btn sea vidbtn" data-video>▶ شاهد شرح السؤال بالفيديو</button>' : ''}
    ${!ro && opts.onClear ? `<div class="qclear-row"><button type="button" class="btn sm ghost qclear" data-clear data-noi18n>↺ ${en ? 'Clear my answer' : 'مسح إجابتي'}</button></div>` : ''}`;
  const zb = root.querySelector('[data-zoom]');
  if (zb) zb.onclick = () => modal(`<div class="figzoom-big" dir="${en ? 'ltr' : 'rtl'}">${q.fig}</div><div class="actions"><button class="btn" data-close>${en ? 'Close' : 'إغلاق'}</button></div>`, { wide: true });
  const cb = root.querySelector('[data-clear]');
  if (cb) cb.onclick = () => opts.onClear();
  const vb = root.querySelector('[data-video]');
  if (vb) vb.onclick = () => openVideo(q.video, 'شرح السؤال');
  q.parts.forEach((p, i) => {
    const box = root.querySelector(`[data-part="${i}"] .pbody`);
    const set = (v) => { vals[i] = v; opts.onAnswer && opts.onAnswer(i, v); };
    RENDER[p.type] ? RENDER[p.type](box, p, vals[i], set, ro, opts, ans) : (box.innerHTML = '<p class="muted">نوع غير مدعوم.</p>');
  });
}

function partScoreBadge(p, s, reveal) {
  const max = +p.pts || 1;
  if (!reveal) return `<span class="badge gold nowrap">${S.fmt(max)} ${max === 1 ? 'درجة' : 'درجات'}</span>`;
  if (!s || s.pending) return `<span class="badge sea nowrap">${s && s.review ? 'بانتظار المراجعة' : 'بانتظار التصحيح'}</span>`;
  const cls = s.points >= max ? 'green' : s.points > 0 ? 'gold' : 'red';
  return `<span class="badge ${cls} nowrap">${S.fmt(s.points)} / ${S.fmt(max)}${s.kw ? ' · صُحّح آليًا' : ''}</span>`;
}
function revealNote(p, s) {
  const bits = [];
  if (p.type === 'num' && p.a) bits.push(`الإجابة الصحيحة: <span class="ltr">${p.a.map((x) => S.fmt(x, 4)).join(' أو ')}</span>${p.unit ? ' ' + p.unit : ''}${p.tol ? ` (بهامش ±${S.fmt(p.tol, 4)})` : ''}`);
  if (p.type === 'short') bits.push(`الإجابة النموذجية: ${p.model || (p.acc || []).join('، ')}`);
  if ((p.type === 'open' || p.type === 'draw') && p.model) bits.push(`الإجابة النموذجية: ${p.model}`);
  if (S.SIM_TYPES && S.SIM_TYPES[p.type]) { const k = simKeyNote(p); if (k) bits.push(k); }
  if (p.type === 'tf' && p.a !== undefined) bits.push(`الإجابة الصحيحة: <b data-noi18n>${document.body.classList.contains('lang-en') ? (p.a ? '✓ True' : '✗ False') : (p.a ? '✓ صح' : '✗ خطأ')}</b>`);
  if (p.type === 'cloze' && p.slots && p.slots.some((x) => x.a !== undefined || x.acc)) bits.push(`الإجابات الصحيحة: ${p.slots.map((x, i) => `<b>(${i + 1})</b> ${esc(x.t === 'sel' ? x.opts[x.a] : x.t === 'num' ? S.fmt(x.a, 4) : (x.acc || [])[0] || '')}`).join(' · ')}`);
  if (s && s.comment) bits.push(`<b>ملاحظة المصحح:</b> ${esc(s.comment)}`);
  return bits.length ? `<div class="revealnote">${bits.join('<br>')}</div>` : '';
}

const RENDER = {
  choice(box, p, v, set, ro, o) {
    const name = 'c' + Math.random().toString(36).slice(2, 9);
    box.innerHTML = `<div class="options" role="radiogroup">${p.opts.map((op, k) => {
      const st = o.reveal ? (k === +p.a ? 'ok' : String(v) === String(k) ? 'bad' : '') : '';
      return `<label class="opt ${st}"><input type="radio" name="${name}" value="${k}" ${String(v) === String(k) ? 'checked' : ''} ${ro ? 'disabled' : ''}><span class="ol">${LETTERS[k] || k + 1}</span><span class="ot">${op}</span></label>`;
    }).join('')}</div>`;
    box.querySelectorAll('input').forEach((r) => (r.onchange = () => set(+r.value)));
  },
  multi(box, p, v, set, ro, o) {
    const cur = new Set((v || []).map(Number));
    box.innerHTML = `<div class="options">${p.opts.map((op, k) => {
      const st = o.reveal ? (p.a.includes(k) ? 'ok' : cur.has(k) ? 'bad' : '') : '';
      return `<label class="opt ${st}"><input type="checkbox" value="${k}" ${cur.has(k) ? 'checked' : ''} ${ro ? 'disabled' : ''}><span class="ot">${op}</span></label>`;
    }).join('')}</div>`;
    box.querySelectorAll('input').forEach((c) => (c.onchange = () => set([...box.querySelectorAll('input:checked')].map((x) => +x.value))));
  },
  num(box, p, v, set, ro) {
    box.innerHTML = `<div class="numrow">${p.pre ? `<span class="pre">${p.pre}</span>` : ''}${p.label ? `<span class="lbl">${p.label}</span>` : ''}
      <input type="text" inputmode="decimal" dir="ltr" autocomplete="off" value="${esc(v ?? '')}" ${ro ? 'disabled' : ''} aria-label="إجابتك">${p.unit ? `<span class="unit">${p.unit}</span>` : ''}</div>
      <p class="small muted" data-r="parsed"></p>`;
    const inp = box.querySelector('input'), pr = box.querySelector('[data-r=parsed]');
    const upd = () => { const x = S.parseNumber(inp.value); pr.textContent = inp.value.trim() ? (x ? `قُرئت إجابتك: ${S.fmt(x.value, 6)}` : 'لم نتمكّن من قراءة العدد. تحقّق من الكتابة.') : 'تُقبل الأرقام العربية والإنجليزية والكسور مثل ١/٢.'; };
    inp.oninput = () => { set(inp.value); upd(); };
    if (!ro) upd();
  },
  nums(box, p, v, set, ro, o) {
    const cur = Array.isArray(v) ? v.slice() : [];
    box.innerHTML = `<div class="numsgrid">${p.rows.map((r, k) => `<label class="numrow"><span class="lbl">${r.l}</span><input type="text" inputmode="decimal" dir="ltr" data-k="${k}" value="${esc(cur[k] ?? '')}" ${ro ? 'disabled' : ''}>
      ${o.reveal && r.a !== undefined ? `<span class="small ${S.checkNumeric(cur[k], { correct: r.a, tolerance: r.tol || 0 }).ok ? 'okc' : 'badc'}">(${S.fmt(r.a, 4)})</span>` : ''}</label>`).join('')}</div>`;
    box.querySelectorAll('input').forEach((inp) => (inp.oninput = () => { cur[+inp.dataset.k] = inp.value; set(cur.slice()); }));
  },
  short(box, p, v, set, ro) {
    box.innerHTML = `<input type="text" class="shortin" value="${esc(v ?? '')}" ${ro ? 'disabled' : ''} placeholder="اكتب إجابتك القصيرة" aria-label="إجابتك">`;
    box.querySelector('input').oninput = (e) => set(e.target.value);
  },
  open(box, p, v, set, ro) {
    const en = LETTERS === LETTERS_EN, wl = (n) => (en ? `Words: ${n}` : `عدد الكلمات: ${n}`);
    // لوحة رموز (مثل eTIMSS) لكتابة خطوات الحل: تُدرج الرمز مكان المؤشر
    const SYM = ['+', '−', '×', '÷', '=', '<', '>', '≤', '≥', '≠', '≈', '(', ')', '²', '³', '√', 'π', '°', '½', '¼', '¾', '⁄', '%'];
    box.innerHTML = `${ro ? '' : `<div class="sympad" role="toolbar" aria-label="${en ? 'Symbols' : 'لوحة الرموز'}" data-noi18n>${SYM.map((x) => `<button type="button" tabindex="-1" data-sym="${x}" title="${x}">${x}</button>`).join('')}</div>`}<textarea rows="4" ${ro ? 'disabled' : ''} placeholder="اكتب إجابتك وخطوات تفكيرك" aria-label="إجابتك">${esc(v ?? '')}</textarea>${ro ? '' : `<div class="wcount small muted" data-noi18n>${wl(countWords(v))}</div>`}`;
    const wc = box.querySelector('.wcount'), ta = box.querySelector('textarea');
    const upd = () => { set(ta.value); if (wc) wc.textContent = wl(countWords(ta.value)); };
    ta.oninput = upd;
    box.querySelectorAll('[data-sym]').forEach((b) => {
      b.onmousedown = (e) => e.preventDefault(); // يبقى المؤشر في مربع الكتابة
      b.onclick = () => { const a = ta.selectionStart ?? ta.value.length, z = ta.selectionEnd ?? a, t = b.dataset.sym; ta.value = ta.value.slice(0, a) + t + ta.value.slice(z); ta.focus(); ta.setSelectionRange(a + t.length, a + t.length); upd(); };
    });
  },
  draw(box, p, v, set, ro, o, ans) {
    const has = ans.board && ((ans.board.objects || []).length || ans.board.bg), inked = inkHas(ans.ink);
    const roTxt = has && inked ? 'رسم الطالب معروض في السبورة وفوق الشكل.' : has ? 'رسم الطالب معروض في السبورة.' : inked ? 'رسم الطالب معروض فوق الشكل.' : 'لم يُرسم شيء.';
    box.innerHTML = `<div class="notice">${ro ? roTxt : 'أجب بالرسم على السبورة أو بالقلم 🖊️ فوق الشكل؛ يُحفظ رسمك مع هذا السؤال.'} ${!ro && o.onBoard ? '<button class="btn sm sea" type="button">✎ افتح السبورة</button>' : ''}</div>`;
    const b = box.querySelector('button'); if (b) b.onclick = o.onBoard;
  },
  match(box, p, v, set, ro, o) {
    const cur = Array.isArray(v) ? v.slice() : [];
    const ord = matchOrder(p), en = LETTERS === LETTERS_EN;
    const status = () => { const n = p.rows.filter((_, k) => hasVal(cur[k])).length, all = n === p.rows.length; return `<div class="mstatus ${all ? 'done' : ''}" data-noi18n>${all ? (en ? '✓ Matching complete' : '✓ اكتملت المزاوجة') : (en ? `Matched ${n} of ${p.rows.length}` : `وصّلت ${n} من ${p.rows.length}`)}</div>`; };
    box.innerHTML = `<div class="matchrows">${p.rows.map((r, k) => `<div class="mrow ${hasVal(cur[k]) ? 'filled' : ''}" data-k="${k}"><div class="ml">${r.l}</div>
      <div class="chips" role="radiogroup" aria-label="اختيار">${ord.map((j) => { const op = p.opts[j];
        const st = o.reveal && r.a !== undefined ? (j === +r.a ? 'ok' : String(cur[k]) === String(j) ? 'bad' : '') : '';
        return `<button type="button" class="chip ${String(cur[k]) === String(j) ? 'on' : ''} ${st}" data-j="${j}" ${ro ? 'disabled' : ''} aria-pressed="${String(cur[k]) === String(j)}">${op}</button>`;
      }).join('')}</div></div>`).join('')}</div>${ro ? '' : status()}`;
    box.querySelectorAll('.mrow').forEach((row) => row.querySelectorAll('.chip').forEach((c) => (c.onclick = () => {
      const k = +row.dataset.k, j = +c.dataset.j;
      cur[k] = j;
      row.querySelectorAll('.chip').forEach((x) => { const on = x === c; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
      row.classList.add('filled');
      const st = box.querySelector('.mstatus'); if (st) st.outerHTML = status();
      set(cur.slice());
    })));
  },
  grid(box, p, v, set, ro, o) {
    const cur = p.rows.map((_, i) => p.cols.map((__, j) => !!(Array.isArray(v) && v[i] && v[i][j])));
    box.innerHTML = `<div class="table-wrap"><table class="gridq"><thead><tr><th></th>${p.cols.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>
      ${p.rows.map((r, i) => `<tr><th>${r}</th>${p.cols.map((_, j) => {
        const st = o.reveal && p.a ? (p.a[i][j] ? 'okcell' : cur[i][j] ? 'badcell' : '') : '';
        return `<td class="${st}"><input type="checkbox" data-i="${i}" data-j="${j}" ${cur[i][j] ? 'checked' : ''} ${ro ? 'disabled' : ''} aria-label="${esc(String(r).replace(/<[^>]+>/g, ''))}"></td>`;
      }).join('')}</tr>`).join('')}</tbody></table></div>`;
    box.querySelectorAll('input').forEach((c) => (c.onchange = () => { cur[+c.dataset.i][+c.dataset.j] = c.checked; set(cur.map((r) => r.map((x) => (x ? 1 : 0)))); }));
  },
  tf(box, p, v, set, ro, o) {
    const cur = v === true || v === false ? v : null;
    const st = (b) => (o.reveal && p.a !== undefined ? (b === !!p.a ? 'ok' : cur === b ? 'bad' : '') : '');
    box.innerHTML = `<div class="tfrow" role="radiogroup" aria-label="صح أو خطأ">
      <button type="button" class="tfbtn t ${cur === true ? 'on' : ''} ${st(true)}" data-v="1" role="radio" aria-checked="${cur === true}" ${ro ? 'disabled' : ''}><span aria-hidden="true">✓</span> <span data-noi18n>${document.body.classList.contains('lang-en') ? 'True' : 'صح'}</span></button>
      <button type="button" class="tfbtn f ${cur === false ? 'on' : ''} ${st(false)}" data-v="0" role="radio" aria-checked="${cur === false}" ${ro ? 'disabled' : ''}><span aria-hidden="true">✗</span> <span data-noi18n>${document.body.classList.contains('lang-en') ? 'False' : 'خطأ'}</span></button></div>`;
    box.querySelectorAll('.tfbtn').forEach((b) => (b.onclick = () => { const val = b.dataset.v === '1'; box.querySelectorAll('.tfbtn').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); }); set(val); }));
  },
  cloze(box, p, v, set, ro, o) {
    const cur = Array.isArray(v) ? v.slice() : (p.slots || []).map(() => '');
    const good = (x, i) => { if (!o.reveal || x.a === undefined && !x.acc) return ''; const g = S.gradePart({ type: 'cloze', slots: [x], pts: 1 }, [cur[i]]).points >= 1; return g ? 'ok' : 'bad'; };
    const html = String(p.text || '').replace(/\{\{(\d+)\}\}/g, (_, k) => {
      const i = +k, x = (p.slots || [])[i]; if (!x) return '';
      if (x.t === 'sel') return `<select class="clz ${good(x, i)}" data-i="${i}" ${ro ? 'disabled' : ''} aria-label="الفراغ ${i + 1}"><option value="">…اختر…</option>${x.opts.map((op, j) => `<option value="${j}" ${String(cur[i]) === String(j) ? 'selected' : ''}>${esc(op)}</option>`).join('')}</select>`;
      return `<input class="clz ${good(x, i)}" data-i="${i}" type="text" ${x.t === 'num' ? 'inputmode="decimal" dir="ltr"' : ''} autocomplete="off" size="${x.w || 6}" value="${esc(cur[i] ?? '')}" ${ro ? 'disabled' : ''} aria-label="الفراغ ${i + 1}">`;
    });
    box.innerHTML = `<div class="clozetext">${html}</div>`;
    box.querySelectorAll('.clz').forEach((c) => {
      const upd = () => { const i = +c.dataset.i; cur[i] = c.tagName === 'SELECT' ? (c.value === '' ? '' : +c.value) : c.value; set(cur.slice()); };
      c.addEventListener(c.tagName === 'SELECT' ? 'change' : 'input', upd);
    });
  },
  ...SIM_RENDER,
};

/** يحوّل صورة أو رسم SVG داخل السؤال إلى صورة للسبورة {dataURL,width,height} */
export async function figureToImage(elm) {
  let src, w, h;
  if (elm.tagName === 'IMG') { src = elm.src; w = elm.naturalWidth || elm.width; h = elm.naturalHeight || elm.height; }
  else {
    const clone = elm.cloneNode(true);
    const r = elm.getBoundingClientRect();
    w = Math.max(50, Math.round(r.width)); h = Math.max(50, Math.round(r.height));
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', w); clone.setAttribute('height', h);
    clone.style.color = '#1f2937';
    src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clone));
  }
  const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  const scale = Math.min(2, 1600 / Math.max(w, 1));
  const c = document.createElement('canvas');
  c.width = Math.round(w * scale); c.height = Math.round(h * scale);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(im, 0, 0, c.width, c.height);
  return { dataURL: c.toDataURL('image/jpeg', 0.9), width: c.width, height: c.height };
}

/** بيانات العملية (Process data) كما في eTIMSS: الزمن على كل سؤال (يتوقف إذا أُخفيت الصفحة)، ومرات تعديل الإجابة، والزيارات.
 *  للمعلم والطالب بعد التسليم فقط، ولا تؤثر في الدرجة. */
export function procTracker(init = {}) {
  const P = {}, dirty = new Set(), last = {};
  for (const [id, x] of Object.entries(init || {})) if (x) P[id] = { ms: +x.ms || 0, ch: +x.ch || 0, v: +x.v || 0 };
  let cur = null, at = 0;
  const get = (id) => (P[id] = P[id] || { ms: 0, ch: 0, v: 0 });
  const book = () => { const t = Date.now(); if (cur != null && at) { get(cur).ms += t - at; dirty.add(String(cur)); } at = document.hidden ? 0 : t; };
  document.addEventListener('visibilitychange', book);
  return {
    enter(id, visit = true) { const isNew = id !== cur; book(); cur = id; if (visit && isNew) { get(id).v++; dirty.add(String(id)); } },
    change(id) { const t = Date.now(); if (!last[id] || t - last[id] > 2000) { get(id).ch++; dirty.add(String(id)); } last[id] = t; },
    all() { book(); return JSON.parse(JSON.stringify(P)); },
    take() { book(); const ids = [...dirty]; dirty.clear(); return ids; },
    again(ids) { ids.forEach((id) => dirty.add(String(id))); },
    get: (id) => P[id],
    stop() { book(); cur = null; document.removeEventListener('visibilitychange', book); },
  };
}
/** 75000 → «1:15 د»، و42000 → «42 ث» */
export const fmtMs = (ms) => { const s = Math.round((+ms || 0) / 1000); return s < 60 ? `${s} ث` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} د`; };
/** شارة بيانات العملية لسؤال واحد */
export const procBadge = (p) => (p && p.ms ? `<span class="badge procb" title="بيانات العملية: الزمن على السؤال · مرات الزيارة · مرات تعديل الإجابة">⏱ ${fmtMs(p.ms)}${p.v > 1 ? ` · 👁 ${p.v}` : ''}${p.ch > 1 ? ` · ✏️ ${p.ch - 1}` : ''}</span>` : '');
