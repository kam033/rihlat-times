// عرض الأسئلة التفاعلية بأنواعها: اختيار، متعدد، عددي، عدة أعداد، قصيرة، مفتوحة، رسم، توصيل، جدول
// يُستخدم في الاختبار (تفاعلي)، والنتائج والتصحيح (عرض مع المفتاح)، ومعاينة المدير.
import { esc, S, openVideo } from './ui.js';
import { inkHas } from './ink.js';
import { SIM_RENDER, simAnswered, simKeyNote } from './sim.js';

const LETTERS_AR = ['أ', 'ب', 'ج', 'د', 'هـ', 'و', 'ز', 'ح'], LETTERS_EN = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
let LETTERS = LETTERS_AR;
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
  root.innerHTML = `
    <div class="qstem">${q.stem || ''}</div>
    ${q.fig ? `<div class="qfig">${q.fig}</div>` : ''}
    ${q.parts.map((p, i) => `<div class="part" data-part="${i}">
      <div class="part-head">${multi ? `<b class="plabel">${LETTERS[i] || i + 1})</b>` : ''}<div class="pq">${p.q || ''}</div>
        ${partScoreBadge(p, opts.scores && opts.scores.parts && opts.scores.parts[i], opts.reveal)}</div>
      ${markedImage(p)}
      <div class="pbody"></div>
      ${opts.reveal ? revealNote(p, opts.scores && opts.scores.parts && opts.scores.parts[i]) : ''}
    </div>`).join('')}
    ${opts.reveal && q.explanation ? `<div class="explain"><b>الشرح:</b> ${q.explanation}</div>` : ''}
    ${opts.reveal && q.video && S.videoEmbed(q.video) ? '<button type="button" class="btn sea vidbtn" data-video>▶ شاهد شرح السؤال بالفيديو</button>' : ''}`;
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
    box.innerHTML = `<p class="small muted">اختر كل الإجابات الصحيحة.</p><div class="options">${p.opts.map((op, k) => {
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
    box.innerHTML = `<textarea rows="4" ${ro ? 'disabled' : ''} placeholder="اكتب إجابتك وخطوات تفكيرك" aria-label="إجابتك">${esc(v ?? '')}</textarea>`;
    box.querySelector('textarea').oninput = (e) => set(e.target.value);
  },
  draw(box, p, v, set, ro, o, ans) {
    const has = ans.board && ((ans.board.objects || []).length || ans.board.bg), inked = inkHas(ans.ink);
    const roTxt = has && inked ? 'رسم الطالب معروض في السبورة وفوق الشكل.' : has ? 'رسم الطالب معروض في السبورة.' : inked ? 'رسم الطالب معروض فوق الشكل.' : 'لم يُرسم شيء.';
    box.innerHTML = `<div class="notice">${ro ? roTxt : 'أجب بالرسم على السبورة أو بالقلم 🖊️ فوق الشكل؛ يُحفظ رسمك مع هذا السؤال.'} ${!ro && o.onBoard ? '<button class="btn sm sea" type="button">✎ افتح السبورة</button>' : ''}</div>`;
    const b = box.querySelector('button'); if (b) b.onclick = o.onBoard;
  },
  match(box, p, v, set, ro, o) {
    const cur = Array.isArray(v) ? v.slice() : [];
    box.innerHTML = `<div class="matchrows">${p.rows.map((r, k) => `<div class="mrow" data-k="${k}"><div class="ml">${r.l}</div>
      <div class="chips" role="radiogroup" aria-label="اختيار">${p.opts.map((op, j) => {
        const st = o.reveal && r.a !== undefined ? (j === +r.a ? 'ok' : String(cur[k]) === String(j) ? 'bad' : '') : '';
        return `<button type="button" class="chip ${String(cur[k]) === String(j) ? 'on' : ''} ${st}" data-j="${j}" ${ro ? 'disabled' : ''} aria-pressed="${String(cur[k]) === String(j)}">${op}</button>`;
      }).join('')}</div></div>`).join('')}</div>`;
    box.querySelectorAll('.mrow').forEach((row) => row.querySelectorAll('.chip').forEach((c) => (c.onclick = () => {
      const k = +row.dataset.k, j = +c.dataset.j;
      cur[k] = j;
      row.querySelectorAll('.chip').forEach((x) => { const on = x === c; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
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
