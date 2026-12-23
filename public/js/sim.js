// أسئلة المحاكاة التفاعلية (نمط eTIMSS): ساعة، خط أعداد/تدريج، مستوى إحداثي، ترتيب، تصنيف، أعمدة، دائرة كهربائية، ميزان.
// كل واجهة تعمل باللمس والفأرة ولوحة المفاتيح. التصحيح على الخادم (shared.js)، والمفتاح p.a لا يصل إلا في وضع المراجعة.
import { S } from './ui.js';

const NS = 'http://www.w3.org/2000/svg';
const sv = (tag, at = {}, parent) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(at)) if (v !== undefined && v !== null) e.setAttribute(k, v); if (parent) parent.appendChild(e); return e; };
const svgPt = (svg, e) => { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); };
const fmt = (x) => S.fmt(Math.round(x * 1e6) / 1e6, 4);
const btn = (label, title, cls = '') => `<button type="button" class="btn sm ${cls}" title="${title}" aria-label="${title}">${label}</button>`;
const plain = (h) => String(h || '').replace(/<[^>]+>/g, '').trim();

/** سحب بمؤشر واحد على عنصر SVG */
function drag(el, svg, { start, move, end } = {}) {
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault(); el.setPointerCapture(e.pointerId);
    start && start(svgPt(svg, e), e);
    const mv = (ev) => move && move(svgPt(svg, ev), ev);
    const up = (ev) => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); end && end(svgPt(svg, ev), ev); };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  });
}

// ======================= ⏰ الساعة =======================
function clock(box, p, v, set, ro, o) {
  const step = +p.step || 5;
  const parse = (s) => { const c = S.parseClock(s); return c ? c.h * 60 + c.m : null; };
  let t = parse(v);
  const touched = () => t !== null;
  box.innerHTML = `<div class="sim sim-clock"><div class="clockwrap"></div>
    <div class="simctl" dir="ltr">${btn('−1 س', 'ساعة للخلف')}${btn(`−${step} د`, 'دقائق للخلف')}<output class="clockread" aria-live="polite"></output>${btn(`+${step} د`, 'دقائق للأمام')}${btn('+1 س', 'ساعة للأمام')}</div>
    <p class="simhint">اسحب عقرب الدقائق (الطويل) أو عقرب الساعات (القصير)، أو استخدم الأزرار.</p></div>`;
  const svg = sv('svg', { viewBox: '0 0 240 240', class: 'clocksvg', role: 'img', 'aria-label': 'ساعة' }, box.querySelector('.clockwrap'));
  sv('circle', { cx: 120, cy: 120, r: 112, class: 'cface' }, svg);
  for (let i = 0; i < 60; i++) { const a = i * 6 * Math.PI / 180, r1 = i % 5 ? 102 : 96; sv('line', { x1: 120 + Math.sin(a) * r1, y1: 120 - Math.cos(a) * r1, x2: 120 + Math.sin(a) * 108, y2: 120 - Math.cos(a) * 108, class: i % 5 ? 'ctick' : 'ctick major' }, svg); }
  for (let h = 1; h <= 12; h++) { const a = h * 30 * Math.PI / 180; const tx = sv('text', { x: 120 + Math.sin(a) * 80, y: 120 - Math.cos(a) * 80 + 7, class: 'cnum' }, svg); tx.textContent = h; }
  const ghost = sv('g', { class: 'cghost' }, svg);
  const hh = sv('line', { x1: 120, y1: 120, class: 'chour' }, svg), mh = sv('line', { x1: 120, y1: 120, class: 'cmin' }, svg);
  sv('circle', { cx: 120, cy: 120, r: 6, class: 'cpin' }, svg);
  const hands = (g, tt, a, b) => { const m = tt % 60, h = (tt / 60) % 12; const am = m * 6 * Math.PI / 180, ah = h * 30 * Math.PI / 180; a.setAttribute('x2', 120 + Math.sin(ah) * 52); a.setAttribute('y2', 120 - Math.cos(ah) * 52); b.setAttribute('x2', 120 + Math.sin(am) * 86); b.setAttribute('y2', 120 - Math.cos(am) * 86); };
  const out = box.querySelector('.clockread');
  const label = (tt) => { const h = Math.floor(tt / 60) % 12 || 12, m = tt % 60; return `${h}:${String(m).padStart(2, '0')}`; };
  const draw = () => { hands(null, t ?? 0, hh, mh); out.textContent = p.digital && touched() ? label(t) : ''; svg.setAttribute('aria-label', touched() ? `الساعة ${label(t)}` : 'ساعة'); };
  const commit = () => { t = ((t % 720) + 720) % 720; draw(); set(label(t)); };
  if (o.reveal && p.a) { const k = parse([].concat(p.a)[0]); if (k !== null) { const a = sv('line', { x1: 120, y1: 120, class: 'chour' }, ghost), b = sv('line', { x1: 120, y1: 120, class: 'cmin' }, ghost); hands(null, k, a, b); } }
  draw();
  if (ro) { box.querySelectorAll('button').forEach((b) => (b.disabled = true)); box.querySelector('.simhint').remove(); return; }
  const [bh1, bm1, bm2, bh2] = box.querySelectorAll('.simctl button');
  bh1.onclick = () => { t = (t ?? 0) - 60; commit(); }; bh2.onclick = () => { t = (t ?? 0) + 60; commit(); };
  bm1.onclick = () => { t = (t ?? 0) - step; commit(); }; bm2.onclick = () => { t = (t ?? 0) + step; commit(); };
  const ang = (pt) => (Math.atan2(pt.x - 120, -(pt.y - 120)) * 180 / Math.PI + 360) % 360;
  let lastM = null;
  drag(mh, svg, {
    start: () => { t = t ?? 0; lastM = t % 60; },
    move: (pt) => { let m = Math.round(ang(pt) / 6 / step) * step % 60; const d = m - lastM; let h = Math.floor(t / 60); if (d < -30) h++; else if (d > 30) h--; lastM = m; t = h * 60 + m; commit(); },
  });
  drag(hh, svg, { start: () => { t = t ?? 0; }, move: (pt) => { const h = Math.round(ang(pt) / 30) % 12; t = h * 60 + (t % 60); commit(); } });
  [mh, hh].forEach((x) => x.classList.add('grab'));
}

// ======================= 📏 خط الأعداد والتدريج (مسطرة، مخبار، ميزان حرارة) =======================
function numline(box, p, v, set, ro, o) {
  const vert = p.look === 'cylinder' || p.look === 'thermo';
  const L = 40, R = vert ? 300 : 560; // مدى الرسم
  let val = v === null || v === undefined || v === '' ? null : +v;
  const toPx = (x) => L + (x - p.min) / (p.max - p.min) * (R - L);
  const fromPx = (px) => { const x = p.min + (px - L) / (R - L) * (p.max - p.min); const s = Math.round((x - p.min) / p.snap) * p.snap + p.min; return Math.min(p.max, Math.max(p.min, Math.round(s * 1e9) / 1e9)); };
  box.innerHTML = `<div class="sim sim-numline ${vert ? 'vert' : ''} look-${p.look}"><div class="nlwrap" dir="ltr"></div>
    <div class="simctl" dir="ltr">${btn(vert ? '▼' : '◀', 'أنقص')}<output class="nlread" aria-live="polite"></output>${btn(vert ? '▲' : '▶', 'زِد')}</div>
    <p class="simhint">${vert ? 'اسحب المستوى أو اضغط على التدريج لتحديد القيمة.' : 'اضغط على الخط أو اسحب العلامة إلى الموضع الصحيح.'}</p></div>`;
  const W = vert ? 220 : 600, H = vert ? 340 : 120;
  const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'nlsvg', role: 'slider', tabindex: ro ? -1 : 0, 'aria-valuemin': p.min, 'aria-valuemax': p.max }, box.querySelector('.nlwrap'));
  // في الوضع العمودي: الإحداثي ص مقلوب (القيم الأكبر للأعلى)
  const P = (x) => (vert ? { x: 110, y: H - toPx(x) } : { x: toPx(x), y: 64 });
  const eps = p.snap / 1000;
  const labelAt = (x) => { const c = (p.labels || []).find((l) => Math.abs(l.v - x) < eps); return c ? c.l : p.hide ? '' : fmt(x); };
  if (p.look === 'cylinder') { sv('rect', { x: 70, y: H - R - 10, width: 80, height: R - L + 14, rx: 6, class: 'cyl' }, svg); }
  if (p.look === 'thermo') { sv('rect', { x: 98, y: H - R - 12, width: 24, height: R - L + 14, rx: 12, class: 'tube' }, svg); sv('circle', { cx: 110, cy: H - L + 18, r: 20, class: 'bulbT' }, svg); }
  const fill = vert ? sv('rect', { class: p.look === 'thermo' ? 'mercury' : 'liquid' }, svg) : null;
  if (!vert) sv('line', { x1: L - 14, y1: 64, x2: R + 14, y2: 64, class: p.look === 'ruler' ? 'rulerbody' : 'nlaxis' }, svg);
  if (p.look === 'ruler') sv('rect', { x: L - 18, y: 40, width: R - L + 36, height: 48, rx: 4, class: 'rulerbg' }, svg);
  const n = Math.round((p.max - p.min) / (p.minor || p.major));
  for (let i = 0; i <= n && i <= 400; i++) {
    const x = p.min + i * (p.minor || p.major), major = Math.abs(((x - p.min) / p.major) - Math.round((x - p.min) / p.major)) < 1e-6;
    const q = P(x);
    if (vert) sv('line', { x1: p.look === 'thermo' ? 124 : 150, y1: q.y, x2: (p.look === 'thermo' ? 124 : 150) + (major ? 16 : 8), y2: q.y, class: major ? 'tk major' : 'tk' }, svg);
    else sv('line', { x1: q.x, y1: 64 - (major ? 12 : 6), x2: q.x, y2: 64 + (major ? 12 : 6), class: major ? 'tk major' : 'tk' }, svg);
    if (major || (p.labels || []).some((l) => Math.abs(l.v - x) < eps)) {
      const lb = labelAt(x); if (!lb) continue;
      const tx = sv('text', vert ? { x: (p.look === 'thermo' ? 146 : 172), y: q.y + 5, class: 'tl' } : { x: q.x, y: 100, class: 'tl' }, svg); tx.textContent = lb;
    }
  }
  if (p.unit) { const u = sv('text', vert ? { x: 110, y: 22, class: 'tl unit' } : { x: R + 18, y: 30, class: 'tl unit' }, svg); u.textContent = plain(p.unit); }
  const mk = vert ? sv('polygon', { class: 'nlmark' }, svg) : sv('g', { class: 'nlmark' }, svg);
  if (!vert) { sv('polygon', { points: '0,-26 -11,-44 11,-44', class: 'tri' }, mk); sv('line', { x1: 0, y1: -26, x2: 0, y2: 0, class: 'stem' }, mk); }
  const ghost = o.reveal && p.a ? P([].concat(p.a)[0]) : null;
  if (ghost) { if (vert) sv('line', { x1: 50, x2: 170, y1: ghost.y, y2: ghost.y, class: 'nlghost' }, svg); else sv('circle', { cx: ghost.x, cy: 64, r: 9, class: 'nlghost' }, svg); }
  const out = box.querySelector('.nlread');
  const draw = () => {
    const has = val !== null;
    mk.style.display = has ? '' : 'none';
    if (vert) {
      const y = P(has ? val : p.min).y, base = H - L + (p.look === 'thermo' ? 6 : 4);
      if (p.look === 'thermo') { fill.setAttribute('x', 103); fill.setAttribute('width', 14); } else { fill.setAttribute('x', 74); fill.setAttribute('width', 72); }
      fill.setAttribute('y', has ? y : base); fill.setAttribute('height', has ? Math.max(0, base - y) : 0);
      mk.setAttribute('points', `${p.look === 'thermo' ? 92 : 64},${y} ${p.look === 'thermo' ? 80 : 52},${y - 9} ${p.look === 'thermo' ? 80 : 52},${y + 9}`);
    } else if (has) mk.setAttribute('transform', `translate(${P(val).x},64)`);
    out.textContent = has && p.readout ? `${fmt(val)}${p.unit ? ' ' + plain(p.unit) : ''}` : '';
    svg.setAttribute('aria-valuenow', has ? val : '');
  };
  draw();
  if (ro) { box.querySelectorAll('button').forEach((b) => (b.disabled = true)); box.querySelector('.simhint').remove(); return; }
  const place = (pt) => { val = fromPx(vert ? H - pt.y : pt.x); draw(); set(val); };
  drag(svg, svg, { start: place, move: place });
  const nudge = (d) => { val = Math.min(p.max, Math.max(p.min, Math.round(((val ?? p.min) + d * p.snap) * 1e9) / 1e9)); draw(); set(val); };
  const [bm, bp] = box.querySelectorAll('.simctl button'); bm.onclick = () => nudge(-1); bp.onclick = () => nudge(1);
  svg.addEventListener('keydown', (e) => { if (['ArrowRight', 'ArrowUp'].includes(e.key)) { e.preventDefault(); nudge(1); } if (['ArrowLeft', 'ArrowDown'].includes(e.key)) { e.preventDefault(); nudge(-1); } });
}

// ======================= 📈 المستوى الإحداثي =======================
function point(box, p, v, set, ro, o) {
  const n = +p.n || 1;
  let pts = Array.isArray(v) ? v.map((q) => [+q[0], +q[1]]) : [];
  const nx = p.xmax - p.xmin, ny = p.ymax - p.ymin, cell = Math.min(36, 420 / Math.max(nx, ny));
  const W = nx * cell + 70, H = ny * cell + 60, X = (x) => 40 + (x - p.xmin) * cell, Y = (y) => 20 + (p.ymax - y) * cell;
  box.innerHTML = `<div class="sim sim-point"><div class="ptwrap" dir="ltr"></div>
    <div class="simctl">${btn('↶ تراجع', 'تراجع')}${btn('🗑 مسح', 'مسح النقاط')}<output class="ptread" aria-live="polite"></output></div>
    <p class="simhint">اضغط على نقطة تقاطع في الشبكة لوضع ${n > 1 ? `${n} نقاط` : 'النقطة'}، واسحبها لتحريكها.</p></div>`;
  const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'ptsvg', role: 'img', 'aria-label': 'مستوى إحداثي' }, box.querySelector('.ptwrap'));
  for (let x = p.xmin; x <= p.xmax; x++) sv('line', { x1: X(x), y1: Y(p.ymin), x2: X(x), y2: Y(p.ymax), class: x === 0 ? 'ax' : 'gl' }, svg);
  for (let y = p.ymin; y <= p.ymax; y++) sv('line', { x1: X(p.xmin), y1: Y(y), x2: X(p.xmax), y2: Y(y), class: y === 0 ? 'ax' : 'gl' }, svg);
  const every = Math.max(1, Math.ceil(Math.max(nx, ny) / 12));
  for (let x = p.xmin; x <= p.xmax; x++) if (x % every === 0) { const t = sv('text', { x: X(x), y: Y(Math.max(p.ymin, Math.min(0, p.ymax))) + 16, class: 'al' }, svg); t.textContent = x; }
  for (let y = p.ymin; y <= p.ymax; y++) if (y % every === 0 && y !== 0) { const t = sv('text', { x: X(Math.max(p.xmin, Math.min(0, p.xmax))) - 8, y: Y(y) + 4, class: 'al end' }, svg); t.textContent = y; }
  if (p.xlabel) { const t = sv('text', { x: X(p.xmax), y: H - 6, class: 'al end' }, svg); t.textContent = plain(p.xlabel); }
  if (p.ylabel) { const t = sv('text', { x: X(p.xmin) + 4, y: 12, class: 'al' }, svg); t.textContent = plain(p.ylabel); }
  const lineEl = sv('line', { class: 'ptline' }, svg);
  const ghostG = sv('g', {}, svg), fixG = sv('g', {}, svg), ptG = sv('g', {}, svg);
  for (const f of p.fixed || []) { sv('circle', { cx: X(f.x), cy: Y(f.y), r: 6, class: 'ptfix' }, fixG); if (f.l) { const t = sv('text', { x: X(f.x) + 9, y: Y(f.y) - 8, class: 'ptl' }, fixG); t.textContent = f.l; } }
  if (o.reveal && p.a && p.a.pts) for (const q of p.a.pts) sv('circle', { cx: X(q[0]), cy: Y(q[1]), r: 11, class: 'ptghost' }, ghostG);
  const out = box.querySelector('.ptread');
  const snap = (pt) => [Math.min(p.xmax, Math.max(p.xmin, Math.round(p.xmin + (pt.x - 40) / cell))), Math.min(p.ymax, Math.max(p.ymin, Math.round(p.ymax - (pt.y - 20) / cell)))];
  const name = (i) => (p.names || [])[i] || '';
  const draw = () => {
    ptG.innerHTML = '';
    pts.forEach((q, i) => {
      const g = sv('g', { class: 'ptuser', 'data-i': i }, ptG);
      sv('circle', { cx: X(q[0]), cy: Y(q[1]), r: 14, class: 'pthit' }, g);
      sv('circle', { cx: X(q[0]), cy: Y(q[1]), r: 7, class: 'ptdot' }, g);
      const t = sv('text', { x: X(q[0]) + 10, y: Y(q[1]) - 10, class: 'ptl user' }, g); t.textContent = `${name(i)}(${q[0]}, ${q[1]})`;
      if (!ro) drag(g, svg, { move: (pt) => { pts[i] = snap(pt); draw(); }, end: () => commit() });
    });
    const a = (p.fixed || [])[0], ends = pts.length >= 2 ? [pts[0], pts[1]] : a && pts.length === 1 ? [[a.x, a.y], pts[0]] : null;
    if (p.line && ends && !(ends[0][0] === ends[1][0] && ends[0][1] === ends[1][1])) {
      const [[x1, y1], [x2, y2]] = ends, k = 60; lineEl.setAttribute('x1', X(x1 - (x2 - x1) * k)); lineEl.setAttribute('y1', Y(y1 - (y2 - y1) * k)); lineEl.setAttribute('x2', X(x2 + (x2 - x1) * k)); lineEl.setAttribute('y2', Y(y2 + (y2 - y1) * k)); lineEl.style.display = '';
    } else lineEl.style.display = 'none';
    out.textContent = pts.length ? pts.map((q, i) => `${name(i)}(${q[0]}, ${q[1]})`).join('  ') : '';
  };
  const commit = () => set(pts.map((q) => q.slice()));
  draw();
  if (ro) { box.querySelectorAll('button').forEach((b) => (b.disabled = true)); box.querySelector('.simhint').remove(); return; }
  svg.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.ptuser')) return;
    const q = snap(svgPt(svg, e));
    if (pts.length >= n) pts[pts.length - 1] = q; else pts.push(q);
    draw(); commit();
  });
  const [bu, bc] = box.querySelectorAll('.simctl button');
  bu.onclick = () => { pts.pop(); draw(); commit(); };
  bc.onclick = () => { pts = []; draw(); commit(); };
}

// ======================= 🔀 الترتيب بالسحب =======================
function order(box, p, v, set, ro, o) {
  let perm = Array.isArray(v) && v.length === p.items.length ? v.map(Number) : p.items.map((_, i) => i);
  const vert = p.dir === 'v';
  box.innerHTML = `<div class="sim sim-order ${vert ? 'vert' : ''}">${p.ends && p.ends[0] ? `<span class="oend">${p.ends[0]}</span>` : ''}<ol class="olist"></ol>${p.ends && p.ends[1] ? `<span class="oend">${p.ends[1]}</span>` : ''}</div>
    ${ro ? '' : '<p class="simhint">اسحب البطاقات لترتيبها، أو استخدم الأسهم.</p>'}
    ${o.reveal && p.a ? `<div class="okey"><b>الترتيب الصحيح:</b> <ol class="olist ok">${p.a.map((i) => `<li class="ocard">${p.items[i]}</li>`).join('')}</ol></div>` : ''}`;
  const ol = box.querySelector('.olist');
  const back = vert ? '▲' : '◀', fwd = vert ? '▼' : '▶';
  const draw = () => {
    ol.innerHTML = perm.map((i, k) => `<li class="ocard ${o.reveal && p.a ? (+p.a[k] === i ? 'ok' : 'bad') : ''}" data-i="${i}" tabindex="${ro ? -1 : 0}"><span class="onum">${k + 1}</span><span class="otx">${p.items[i]}</span>${ro ? '' : `<span class="oarrows"><button type="button" data-m="-1" aria-label="قدّم" ${k === 0 ? 'disabled' : ''}>${back}</button><button type="button" data-m="1" aria-label="أخّر" ${k === perm.length - 1 ? 'disabled' : ''}>${fwd}</button></span>`}</li>`).join('');
    if (ro) return;
    ol.querySelectorAll('.ocard').forEach((li, k) => {
      li.querySelectorAll('[data-m]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); move(k, k + +b.dataset.m); ol.querySelectorAll('.ocard')[Math.min(perm.length - 1, Math.max(0, k + +b.dataset.m))].focus(); }));
      li.addEventListener('keydown', (e) => { const d = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: vert ? 0 : 1, ArrowRight: vert ? 0 : -1 }[e.key]; if (d) { e.preventDefault(); const dd = document.documentElement.dir === 'ltr' && !vert ? -d : d; move(k, k + dd); ol.querySelectorAll('.ocard')[Math.min(perm.length - 1, Math.max(0, k + dd))].focus(); } });
      li.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button')) return;
        e.preventDefault(); li.setPointerCapture(e.pointerId); li.classList.add('dragging');
        const mv = (ev) => {
          const cards = [...ol.querySelectorAll('.ocard')], from = cards.indexOf(li);
          let to = from;
          cards.forEach((c, j) => { const r = c.getBoundingClientRect(); const inside = vert ? ev.clientY > r.top && ev.clientY < r.bottom : ev.clientX > r.left && ev.clientX < r.right && ev.clientY > r.top - 20 && ev.clientY < r.bottom + 20; if (inside) to = j; });
          if (to !== from) { const it = perm.splice(from, 1)[0]; perm.splice(to, 0, it); if (to > from) cards[to].after(li); else cards[to].before(li); ol.querySelectorAll('.onum').forEach((x, j) => (x.textContent = j + 1)); }
        };
        const up = () => { li.classList.remove('dragging'); li.removeEventListener('pointermove', mv); li.removeEventListener('pointerup', up); li.removeEventListener('pointercancel', up); draw(); set(perm.slice()); };
        li.addEventListener('pointermove', mv); li.addEventListener('pointerup', up); li.addEventListener('pointercancel', up);
      });
    });
  };
  const move = (a, b) => { if (b < 0 || b >= perm.length) return; const it = perm.splice(a, 1)[0]; perm.splice(b, 0, it); draw(); set(perm.slice()); };
  draw();
}

// ======================= 🗂️ التصنيف بالسحب والإفلات =======================
function classify(box, p, v, set, ro, o) {
  let where = p.items.map((_, i) => (Array.isArray(v) && v[i] !== null && v[i] !== undefined ? +v[i] : null));
  let sel = null;
  box.innerHTML = `<div class="sim sim-classify"><div class="ctray" data-b="-1" aria-label="العناصر"></div><div class="cbins">${p.bins.map((b, j) => `<div class="cbin" data-b="${j}" tabindex="${ro ? -1 : 0}" role="group"><div class="cbin-h">${b}</div><div class="cbin-b"></div></div>`).join('')}</div></div>
    ${ro ? '' : '<p class="simhint">اسحب كل بطاقة إلى مجموعتها، أو اضغط البطاقة ثم اضغط المجموعة.</p>'}`;
  const zone = (b) => (b < 0 ? box.querySelector('.ctray') : box.querySelector(`.cbin[data-b="${b}"] .cbin-b`));
  const draw = () => {
    box.querySelector('.ctray').innerHTML = ''; box.querySelectorAll('.cbin-b').forEach((z) => (z.innerHTML = ''));
    p.items.forEach((it, i) => {
      const b = where[i] ?? -1;
      const st = o.reveal && p.a ? (+p.a[i] === where[i] ? 'ok' : 'bad') : '';
      const c = document.createElement('button');
      c.type = 'button'; c.className = `ccard ${sel === i ? 'sel' : ''} ${st}`; c.dataset.i = i; c.innerHTML = it + (st === 'bad' ? `<small class="cfix">← ${p.bins[+p.a[i]]}</small>` : '');
      c.setAttribute('aria-pressed', String(sel === i)); if (ro) c.disabled = true;
      zone(b).appendChild(c);
    });
    box.querySelector('.ctray').classList.toggle('empty', where.every((x) => x !== null));
    if (ro) return;
    box.querySelectorAll('.ccard').forEach((c) => {
      const i = +c.dataset.i;
      c.onclick = () => { sel = sel === i ? null : i; draw(); };
      c.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        const sx = e.clientX, sy = e.clientY; let moved = false, ghost = null;
        const mv = (ev) => {
          if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 8) return;
          if (!moved) { moved = true; c.setPointerCapture(ev.pointerId); ghost = c.cloneNode(true); ghost.classList.add('cghost'); document.body.appendChild(ghost); c.classList.add('lifting'); }
          ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px';
          box.querySelectorAll('.cbin, .ctray').forEach((z) => { const r = z.getBoundingClientRect(); z.classList.toggle('over', ev.clientX > r.left && ev.clientX < r.right && ev.clientY > r.top && ev.clientY < r.bottom); });
        };
        const up = (ev) => {
          c.removeEventListener('pointermove', mv); c.removeEventListener('pointerup', up); c.removeEventListener('pointercancel', up);
          if (!moved) return;
          ghost && ghost.remove();
          const z = [...box.querySelectorAll('.cbin, .ctray')].find((x) => { const r = x.getBoundingClientRect(); return ev.clientX > r.left && ev.clientX < r.right && ev.clientY > r.top && ev.clientY < r.bottom; });
          box.querySelectorAll('.over').forEach((x) => x.classList.remove('over'));
          if (z) { const b = +z.dataset.b; where[i] = b < 0 ? null : b; sel = null; set(where.slice()); }
          setTimeout(draw, 0);
        };
        c.addEventListener('pointermove', mv); c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
      });
    });
  };
  if (!ro) box.querySelectorAll('.cbin, .ctray').forEach((z) => {
    const put = () => { if (sel === null) return; const b = +z.dataset.b; where[sel] = b < 0 ? null : b; sel = null; draw(); set(where.slice()); };
    z.addEventListener('click', (e) => { if (!e.target.closest('.ccard')) put(); });
    z.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === z) { e.preventDefault(); put(); } });
  });
  draw();
}

// ======================= 📊 بناء التمثيل بالأعمدة =======================
function bars(box, p, v, set, ro, o) {
  const ext = p.labelAt !== undefined || p.titleAcc !== undefined || (o.reveal && v && !Array.isArray(v));
  const ov = v && typeof v === 'object' && !Array.isArray(v) ? v : { v };
  const arr = Array.isArray(ov.v) ? ov.v : [];
  let vals = p.cats.map((_, i) => (p.given && p.given[i] !== null && p.given[i] !== undefined ? +p.given[i] : arr[i] !== null && arr[i] !== undefined ? +arr[i] : 0));
  let lab = ov.lab || '', title = ov.title || '';
  const W = 120 + p.cats.length * 90, H = 330, top = 20, base = 270, X0 = 70;
  const Y = (x) => base - (x / p.max) * (base - top);
  const hasT = p.titleAcc !== undefined || !!title, hasL = p.labelAt !== undefined;
  box.innerHTML = `<div class="sim sim-bars">${hasT ? `<div class="brtitle"><input type="text" maxlength="60" placeholder="✏️ اكتب عنوانًا للتمثيل" aria-label="عنوان التمثيل" value="${String(title).replace(/"/g, '&quot;')}" ${ro ? 'disabled' : ''}></div>` : ''}<div class="brwrap" dir="ltr"></div>${ro ? '' : `<p class="simhint">اسحب أعلى كل عمود إلى القيمة الصحيحة، أو اضغط داخل العمود. الأسهم تعمل أيضًا.${hasL ? ' واكتب اسم العمود الناقص في الخانة تحته.' : ''}${hasT ? ' ولا تنسَ عنوان التمثيل.' : ''}</p>`}</div>`;
  const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'brsvg', role: 'img', 'aria-label': plain(p.ylabel) || 'تمثيل بالأعمدة' }, box.querySelector('.brwrap'));
  const labStep = p.step * Math.max(1, Math.ceil((p.max / p.step) / 10));
  for (let y = 0; y <= p.max + 1e-9; y += p.step) {
    const major = Math.abs(y / labStep - Math.round(y / labStep)) < 1e-9;
    sv('line', { x1: X0, x2: W - 20, y1: Y(y), y2: Y(y), class: major ? 'bgl major' : 'bgl' }, svg);
    if (major) { const t = sv('text', { x: X0 - 8, y: Y(y) + 4, class: 'al end' }, svg); t.textContent = fmt(y); }
  }
  sv('line', { x1: X0, x2: X0, y1: top - 6, y2: base, class: 'ax' }, svg); sv('line', { x1: X0, x2: W - 20, y1: base, y2: base, class: 'ax' }, svg);
  if (p.ylabel) { const t = sv('text', { x: 14, y: (top + base) / 2, class: 'al', transform: `rotate(-90 14 ${(top + base) / 2})` }, svg); t.textContent = plain(p.ylabel); }
  const cols = p.cats.map((c, i) => {
    const x = X0 + 30 + i * 90, locked = p.given && p.given[i] !== null && p.given[i] !== undefined;
    const g = sv('g', { class: `bcol ${locked ? 'locked' : ''}`, tabindex: ro || locked ? -1 : 0, role: 'slider', 'aria-label': plain(c) }, svg);
    sv('rect', { x: x - 6, y: top - 10, width: 62, height: base - top + 10, class: 'bhit' }, g);
    if (o.reveal && p.a && !locked) sv('rect', { x, y: Y(p.a[i]), width: 50, height: base - Y(p.a[i]), class: 'bghost' }, g);
    const r = sv('rect', { x, width: 50, rx: 3, class: 'bbar' }, g);
    const hd = sv('rect', { x: x - 2, width: 54, height: 8, rx: 4, class: 'bhandle' }, g);
    const tv = sv('text', { x: x + 25, class: 'bval' }, g);
    if (hasL && i === +p.labelAt) {
      const fo = document.createElementNS(NS, 'foreignObject'); fo.setAttribute('x', x - 18); fo.setAttribute('y', base + 6); fo.setAttribute('width', 86); fo.setAttribute('height', 30); svg.appendChild(fo);
      fo.innerHTML = `<input xmlns="http://www.w3.org/1999/xhtml" class="brlab" type="text" maxlength="20" dir="auto" placeholder="الاسم؟" aria-label="اسم العمود" ${ro ? 'disabled' : ''}>`;
      fo.firstChild.value = lab;
    } else { const tl = sv('text', { x: x + 25, y: base + 20, class: 'al' }, svg); tl.textContent = plain(c); }
    return { g, r, hd, tv, locked };
  });
  const draw = () => cols.forEach((c, i) => { const y = Y(vals[i]); c.r.setAttribute('y', y); c.r.setAttribute('height', base - y); c.hd.setAttribute('y', y - 4); c.tv.setAttribute('y', y - 10); c.tv.textContent = vals[i] ? fmt(vals[i]) : ''; c.g.setAttribute('aria-valuenow', vals[i]); });
  draw();
  if (ro) return;
  const snap = (y) => Math.min(p.max, Math.max(0, Math.round(((base - y) / (base - top) * p.max) / p.step) * p.step));
  const commit = () => set(ext ? { v: vals.slice(), lab, title } : vals.slice());
  const li = box.querySelector('.brlab'), ti = box.querySelector('.brtitle input');
  if (li) li.oninput = () => { lab = li.value; commit(); };
  if (ti) ti.oninput = () => { title = ti.value; commit(); };
  cols.forEach((c, i) => {
    if (c.locked) return;
    drag(c.g, svg, { start: (pt) => { vals[i] = snap(pt.y); draw(); }, move: (pt) => { vals[i] = snap(pt.y); draw(); }, end: commit });
    c.g.addEventListener('keydown', (e) => { const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); vals[i] = Math.min(p.max, Math.max(0, Math.round((vals[i] + d * p.step) * 1e9) / 1e9)); draw(); commit(); } });
  });
}

// ======================= ⚡ مختبر الدوائر الكهربائية =======================
function circuit(box, p, v, set, ro, o) {
  const W = 640, H = 380;
  let st = { w: v && Array.isArray(v.w) ? v.w.map((x) => x.slice()) : [], s: { ...((v && v.s) || {}) } };
  let pick = null;
  const C = Object.fromEntries(p.comps.map((c) => [c.id, c]));
  const pos = (c) => ({ x: 50 + c.x / 100 * (W - 100), y: 40 + c.y / 100 * (H - 80) });
  // الطرف 0 للبطارية هو الموجب (+) ويقع جهة غطائها؛ ولباقي العناصر الطرف 0 على اليسار
  const term = (c, t) => { const q = pos(c), d = c.kind === 'battery' ? (t ? -40 : 40) : (t ? 40 : -40); return c.vert ? { x: q.x, y: q.y + d } : { x: q.x + d, y: q.y }; };
  const T = (k) => { const [id, t] = k.split(':'); return term(C[id], +t); };
  box.innerHTML = `<div class="sim sim-circuit"><div class="ccwrap" dir="ltr"></div>
    <div class="simctl">${ro ? '' : `${btn('↶ تراجع', 'تراجع')}${btn('🗑 مسح الأسلاك', 'مسح الأسلاك')}`}<output class="ccstatus" aria-live="polite"></output></div>
    ${ro ? '' : '<p class="simhint">اضغط طرفًا (دائرة صغيرة) ثم طرفًا آخر لتوصيل سلك. اضغط السلك لحذفه، واضغط المفتاح لفتحه أو إغلاقه.</p>'}</div>`;
  const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'ccsvg', role: 'img', 'aria-label': 'لوحة الدائرة الكهربائية' }, box.querySelector('.ccwrap'));
  sv('rect', { x: 4, y: 4, width: W - 8, height: H - 8, rx: 14, class: 'ccboard' }, svg);
  const wireG = sv('g', {}, svg), compG = sv('g', {}, svg), termG = sv('g', {}, svg);
  const status = box.querySelector('.ccstatus');
  const drawComp = (c, r) => {
    const q = pos(c), g = sv('g', { class: `cc cc-${c.kind}`, transform: `translate(${q.x},${q.y})${c.vert ? ' rotate(90)' : ''}` }, compG);
    sv('line', { x1: -40, y1: 0, x2: 40, y2: 0, class: 'cclead' }, g);
    if (c.kind === 'battery') {
      sv('rect', { x: -30, y: -16, width: 56, height: 32, rx: 6, class: 'bat' }, g); sv('rect', { x: 26, y: -7, width: 6, height: 14, rx: 2, class: 'batcap' }, g);
      const t1 = sv('text', { x: 16, y: 5, class: 'batsign' }, g); t1.textContent = '+'; const t2 = sv('text', { x: -20, y: 5, class: 'batsign' }, g); t2.textContent = '−';
      const tv = sv('text', { x: -2, y: 5, class: 'batv' }, g); tv.textContent = `${fmt(c.V)}V`;
      g.querySelector('.bat').classList.toggle('hot', !!r.short);
    } else if (c.kind === 'bulb') {
      const b = r.bright[c.id] || 0;
      sv('circle', { cx: 0, cy: -18, r: 30, class: 'glow', style: `opacity:${b ? 0.25 + 0.75 * b : 0}` }, g);
      sv('rect', { x: -9, y: -6, width: 18, height: 12, rx: 2, class: 'bulbbase' }, g);
      sv('circle', { cx: 0, cy: -20, r: 16, class: `glass ${r.lit[c.id] ? 'on' : ''}`, style: r.lit[c.id] ? `fill:rgba(255,${200 + Math.round(40 * b)},60,${0.35 + 0.65 * b})` : '' }, g);
      sv('path', { d: 'M-5,-6 L-5,-18 Q0,-26 5,-18 L5,-6', class: 'filament' }, g);
    } else if (c.kind === 'resistor') {
      sv('rect', { x: -24, y: -10, width: 48, height: 20, rx: 3, class: 'res' }, g);
      if (c.showR !== false) { const t = sv('text', { x: 0, y: 5, class: 'resv' }, g); t.textContent = `${fmt(c.R)}Ω`; }
    } else if (c.kind === 'switch') {
      const on = +st.s[c.id] === 1;
      sv('line', { x1: -40, y1: 0, x2: -22, y2: 0, class: 'cclead' }, g); sv('circle', { cx: -20, cy: 0, r: 4, class: 'swpin' }, g); sv('circle', { cx: 22, cy: 0, r: 4, class: 'swpin' }, g);
      sv('line', { x1: -20, y1: 0, x2: on ? 22 : 16, y2: on ? 0 : -24, class: `swarm ${on ? 'on' : ''}` }, g);
      g.querySelector('.cclead').setAttribute('x2', -24); sv('line', { x1: 24, y1: 0, x2: 40, y2: 0, class: 'cclead' }, g);
      sv('rect', { x: -34, y: -34, width: 68, height: 50, class: 'swhit' }, g);
      if (!ro) { g.classList.add('clickable'); g.setAttribute('tabindex', 0); g.setAttribute('role', 'switch'); g.setAttribute('aria-checked', String(on)); const tog = () => { st.s[c.id] = on ? 0 : 1; redraw(); commit(); }; g.addEventListener('click', tog); g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tog(); } }); }
    } else if (c.kind === 'ammeter') {
      sv('circle', { cx: 0, cy: 0, r: 22, class: 'amm' }, g);
      const t = sv('text', { x: 0, y: p.meters ? -3 : 6, class: 'ammA' }, g); t.textContent = 'A';
      if (p.meters) { const tr = sv('text', { x: 0, y: 13, class: 'ammR' }, g); tr.textContent = `${S.fmt(Math.abs(r.I[c.id] || 0), 2)}`; }
    }
    const lb = sv('text', { x: 0, y: c.kind === 'bulb' ? 26 : 34, class: 'cclabel', transform: c.vert ? 'rotate(-90 0 30)' : null }, g); lb.textContent = c.l || c.id;
  };
  const redraw = () => {
    const r = S.simulateCircuit(p.comps, st);
    wireG.innerHTML = ''; compG.innerHTML = ''; termG.innerHTML = '';
    st.w.forEach((w, k) => {
      const a = T(w[0]), b = T(w[1]), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 + Math.min(60, Math.hypot(b.x - a.x, b.y - a.y) / 5);
      const d = `M${a.x},${a.y} Q${mx},${my} ${b.x},${b.y}`;
      const g = sv('g', { class: 'wire' }, wireG);
      sv('path', { d, class: 'wirehit' }, g); sv('path', { d, class: 'wirepath' }, g);
      if (!ro) g.addEventListener('click', () => { st.w.splice(k, 1); redraw(); commit(); });
    });
    p.comps.forEach((c) => drawComp(c, r));
    p.comps.forEach((c) => [0, 1].forEach((t) => {
      const q = term(c, t), k = `${c.id}:${t}`;
      const g = sv('g', { class: `term ${pick === k ? 'pick' : ''}`, tabindex: ro ? -1 : 0, role: 'button', 'aria-label': `${c.l || c.id} ${c.kind === 'battery' ? (t ? '−' : '+') : t + 1}` }, termG);
      sv('circle', { cx: q.x, cy: q.y, r: 15, class: 'termhit' }, g); sv('circle', { cx: q.x, cy: q.y, r: 7, class: 'termdot' }, g);
      if (!ro) { const hit = () => tap(k); g.addEventListener('click', hit); g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); hit(); } }); }
    }));
    status.className = 'ccstatus' + (r.short ? ' warn' : '');
    const litN = Object.values(r.lit).filter(Boolean).length, nb = Object.keys(r.lit).length;
    status.textContent = r.short ? '⚠️ دائرة قصر! البطارية متصلة مباشرة بلا حِمل.' : nb ? `💡 ${litN} من ${nb} ${nb === 1 ? 'مصباح' : 'مصابيح'} مضاءة` : '';
  };
  const tap = (k) => {
    if (!pick) { pick = k; redraw(); return; }
    if (pick !== k && !st.w.some((w) => (w[0] === pick && w[1] === k) || (w[0] === k && w[1] === pick)) && st.w.length < 30) { st.w.push([pick, k]); commit(); }
    pick = null; redraw();
  };
  const commit = () => set({ w: st.w.map((w) => w.slice()), s: { ...st.s } });
  redraw();
  if (ro) return;
  const [bu, bc] = box.querySelectorAll('.simctl button');
  bu.onclick = () => { st.w.pop(); pick = null; redraw(); commit(); };
  bc.onclick = () => { st.w = []; pick = null; redraw(); commit(); };
}

// ======================= ⚖️ الميزان ذو الكفتين =======================
function balance(box, p, v, set, ro, o) {
  let cnt = p.weights.map((_, i) => (Array.isArray(v) ? +v[i] || 0 : 0));
  const unit = plain(p.unit) || 'غ';
  box.innerHTML = `<div class="sim sim-balance"><div class="blwrap" dir="ltr"></div>
    <div class="bltray">${p.weights.map((w, i) => `<button type="button" class="blw" data-i="${i}" ${ro ? 'disabled' : ''}><b>${fmt(w.m)} ${unit}</b><small>متبقٍّ: <span>${w.n}</span></small></button>`).join('')}</div>
    <div class="simctl"><output class="blread" aria-live="polite"></output>${ro ? '' : btn('🗑 أفرغ الكفة', 'أفرغ الكفة')}</div>
    ${ro ? '' : '<p class="simhint">اضغط ثقلًا لوضعه في الكفة اليمنى، واضغط الثقل في الكفة لإعادته.</p>'}
    ${o.reveal && p.a ? `<div class="okey"><b>الكتلة الصحيحة:</b> ${[].concat(p.a).map(fmt).join(' أو ')} ${unit}</div>` : ''}</div>`;
  const svg = sv('svg', { viewBox: '0 0 520 260', class: 'blsvg', role: 'img', 'aria-label': 'ميزان ذو كفتين' }, box.querySelector('.blwrap'));
  sv('rect', { x: 230, y: 230, width: 60, height: 14, rx: 4, class: 'blbase' }, svg); sv('rect', { x: 254, y: 70, width: 12, height: 162, class: 'blpost' }, svg);
  const beam = sv('g', {}, svg);
  sv('rect', { x: 70, y: 64, width: 380, height: 10, rx: 5, class: 'blbeam' }, beam); sv('circle', { cx: 260, cy: 69, r: 9, class: 'blpivot' }, svg);
  const panL = sv('g', {}, svg), panR = sv('g', {}, svg);
  const mkPan = (g) => { sv('line', { x1: -50, y1: 0, x2: 0, y2: -80, class: 'blstr' }, g); sv('line', { x1: 50, y1: 0, x2: 0, y2: -80, class: 'blstr' }, g); sv('path', { d: 'M-62,0 Q0,26 62,0 Z', class: 'blpan' }, g); };
  mkPan(panL); mkPan(panR);
  const objT = sv('text', { x: 0, y: -8, class: 'blobj' }, panL); objT.innerHTML = '';
  objT.textContent = plain(p.object) || '📦';
  if (p.showMass && p.objMass) { const t = sv('text', { x: 0, y: 22, class: 'blobjm' }, panL); t.textContent = `${fmt(p.objMass)} ${unit}`; }
  const wG = sv('g', {}, panR);
  const out = box.querySelector('.blread');
  const draw = () => {
    const sum = p.weights.reduce((s, w, i) => s + w.m * cnt[i], 0);
    const diff = p.tilt && p.objMass ? sum - p.objMass : 0;
    const ang = Math.max(-14, Math.min(14, diff === 0 ? 0 : Math.sign(diff) * (4 + Math.min(10, Math.abs(diff) / Math.max(p.objMass, 1) * 20))));
    beam.setAttribute('transform', `rotate(${ang} 260 69)`);
    const rad = ang * Math.PI / 180, lx = 260 - 180 * Math.cos(rad), ly = 69 - 180 * Math.sin(rad), rx = 260 + 180 * Math.cos(rad), ry = 69 + 180 * Math.sin(rad);
    panL.setAttribute('transform', `translate(${lx},${ly + 80})`); panR.setAttribute('transform', `translate(${rx},${ry + 80})`);
    wG.innerHTML = ''; let k = 0;
    p.weights.forEach((w, i) => { for (let j = 0; j < cnt[i]; j++) { const x = -44 + (k % 5) * 22, y = -14 - Math.floor(k / 5) * 22; const g = sv('g', { class: 'blwt', 'data-i': i }, wG); sv('rect', { x: x - 10, y: y - 8, width: 20, height: 18, rx: 4 }, g); const t = sv('text', { x, y: y + 5 }, g); t.textContent = fmt(w.m); k++; if (!ro) g.addEventListener('click', () => { cnt[i]--; draw(); commit(); }); } });
    box.querySelectorAll('.blw').forEach((b, i) => { b.querySelector('span').textContent = p.weights[i].n - cnt[i]; if (!ro) b.disabled = cnt[i] >= p.weights[i].n; });
    out.textContent = `مجموع الأثقال: ${fmt(sum)} ${unit}${p.tilt && p.objMass ? (diff === 0 && sum ? ' — ⚖️ متّزن' : '') : ''}`;
  };
  const commit = () => set(cnt.slice());
  draw();
  if (ro) return;
  box.querySelectorAll('.blw').forEach((b) => (b.onclick = () => { const i = +b.dataset.i; if (cnt[i] < p.weights[i].n) { cnt[i]++; draw(); commit(); } }));
  box.querySelector('.simctl button').onclick = () => { cnt = cnt.map(() => 0); draw(); commit(); };
}

// ======================= 👆 اضغط على جزء من الصورة =======================
function hotspot(box, p, v, set, ro, o) {
  let sel = Array.isArray(v) ? v.map(Number) : [];
  box.innerHTML = `<div class="sim sim-hot"><div class="hotwrap"></div>
    <div class="simctl"><output class="hotread" aria-live="polite"></output></div>
    ${ro ? '' : `<p class="simhint">${p.multi ? 'اضغط على كل الأجزاء المطلوبة في الصورة، واضغط مرة أخرى لإلغاء الاختيار.' : 'اضغط على الجزء المطلوب في الصورة.'}</p>`}</div>`;
  const svg = sv('svg', { viewBox: p.vb, class: 'hotsvg', role: 'group', 'aria-label': 'صورة تفاعلية' }, box.querySelector('.hotwrap'));
  const art = sv('g', { class: 'hotart', 'aria-hidden': 'true' }, svg); art.innerHTML = p.art || '';
  const key = new Set(o.reveal && Array.isArray(p.a) ? p.a.map(Number) : []);
  const els = p.spots.map((sp, i) => {
    const e = sv('path', { d: sp.d, class: 'hotspot', tabindex: ro ? -1 : 0, role: p.multi ? 'checkbox' : 'radio', 'aria-label': sp.l || `منطقة ${i + 1}` }, svg);
    if (key.has(i)) e.classList.add('key');
    return e;
  });
  const out = box.querySelector('.hotread');
  const draw = () => { els.forEach((e, i) => { e.classList.toggle('on', sel.includes(i)); e.setAttribute('aria-checked', sel.includes(i)); }); out.textContent = sel.length ? `✓ اخترت ${sel.length > 1 ? sel.length + ' أجزاء' : 'جزءًا'}` : ''; };
  draw();
  if (ro) return;
  const pick = (i) => { sel = p.multi ? (sel.includes(i) ? sel.filter((x) => x !== i) : [...sel, i]) : sel.includes(i) ? [] : [i]; draw(); set(sel.slice()); };
  els.forEach((e, i) => { e.addEventListener('click', () => pick(i)); e.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pick(i); } }); });
}

// ======================= 📐 اسحب رؤوس الشكل على الشبكة =======================
function shape(box, p, v, set, ro, o) {
  const C = p.gw, R = p.gh, cell = Math.min(40, 460 / C), pad = 24;
  const W = C * cell + pad * 2, H = R * cell + pad * 2, X = (x) => pad + x * cell, Y = (y) => pad + (R - y) * cell;
  const def = () => { const cx = Math.floor(C / 2), cy = Math.floor(R / 2); return Array.from({ length: p.n }, (_, i) => { const t = (i / p.n) * Math.PI * 2 - Math.PI / 2; return [Math.min(C, Math.max(0, cx + Math.round(Math.cos(t) * 2))), Math.min(R, Math.max(0, cy - Math.round(Math.sin(t) * 2)))]; }); };
  let pts = Array.isArray(v) && v.length === p.n ? v.map((q) => [+q[0], +q[1]]) : (p.start || def()).map((q) => q.slice());
  const names = 'ABCDEF';
  box.innerHTML = `<div class="sim sim-shape"><div class="shwrap" dir="ltr"></div>
    <div class="simctl">${btn('↺ إعادة الشكل', 'إعادة الرؤوس إلى أماكنها الأولى')}<output class="shread" aria-live="polite" dir="rtl"></output></div>
    ${ro ? '' : '<p class="simhint">اسحب النقاط الزرقاء (الرؤوس) إلى تقاطعات الشبكة لتكوّن الشكل المطلوب. كل مربع = 1 ' + (plain(p.unit) || 'سم') + '. يمكنك أيضًا اختيار رأس بالضغط عليه ثم تحريكه بالأسهم.</p>'}</div>`;
  const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'shsvg', role: 'img', 'aria-label': 'شبكة لرسم شكل' }, box.querySelector('.shwrap'));
  for (let x = 0; x <= C; x++) sv('line', { x1: X(x), y1: Y(0), x2: X(x), y2: Y(R), class: 'gl' }, svg);
  for (let y = 0; y <= R; y++) sv('line', { x1: X(0), y1: Y(y), x2: X(C), y2: Y(y), class: 'gl' }, svg);
  if (o.reveal && p.a) { /* لا يوجد شكل واحد صحيح: المفتاح شروط تُشرح في الملاحظة */ }
  const poly = sv('polygon', { class: 'shpoly' }, svg), lenG = sv('g', {}, svg), ptG = sv('g', {}, svg);
  const out = box.querySelector('.shread');
  let active = 0;
  // تُنشأ الرؤوس مرة واحدة وتُحدَّث مواضعها فقط، حتى لا ينقطع السحب
  const vs = pts.map((_, i) => {
    const g = sv('g', { class: 'shv', tabindex: ro ? -1 : 0, role: 'slider', 'aria-label': `الرأس ${names[i]}` }, ptG);
    const hit = sv('circle', { r: 16, class: 'pthit' }, g), dotE = sv('circle', { r: 8, class: 'ptdot' }, g), t = sv('text', { class: 'ptl user' }, g); t.textContent = names[i];
    if (!ro) {
      drag(g, svg, { start: () => { active = i; draw(); }, move: (pt) => { pts[i] = snap(pt); draw(); }, end: () => commit() });
      g.addEventListener('keydown', (e) => { const d = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]; if (d) { e.preventDefault(); active = i; pts[i] = [Math.min(C, Math.max(0, pts[i][0] + d[0])), Math.min(R, Math.max(0, pts[i][1] + d[1]))]; draw(); commit(); } });
    }
    return { g, hit, dotE, t };
  });
  const draw = () => {
    poly.setAttribute('points', pts.map((q) => `${X(q[0])},${Y(q[1])}`).join(' '));
    lenG.innerHTML = '';
    pts.forEach((q, i) => {
      const r = pts[(i + 1) % pts.length], L = Math.hypot(q[0] - r[0], q[1] - r[1]);
      if (Number.isInteger(Math.round(L * 1e6) / 1e6)) { const t = sv('text', { x: (X(q[0]) + X(r[0])) / 2, y: (Y(q[1]) + Y(r[1])) / 2 - 6, class: 'shlen' }, lenG); t.textContent = fmt(L); }
      const v0 = vs[i]; v0.g.classList.toggle('act', i === active && !ro);
      for (const c of [v0.hit, v0.dotE]) { c.setAttribute('cx', X(q[0])); c.setAttribute('cy', Y(q[1])); }
      v0.t.setAttribute('x', X(q[0]) + 10); v0.t.setAttribute('y', Y(q[1]) - 10);
    });
    const A = Math.abs(pts.reduce((s0, q, i) => { const r = pts[(i + 1) % pts.length]; return s0 + q[0] * r[1] - r[0] * q[1]; }, 0)) / 2;
    out.textContent = `المساحة: ${fmt(A)} ${plain(p.unit) || 'سم'}²`;
  };
  const snap = (pt) => [Math.min(C, Math.max(0, Math.round((pt.x - pad) / cell))), Math.min(R, Math.max(0, Math.round(R - (pt.y - pad) / cell)))];
  const commit = () => set(pts.map((q) => q.slice()));
  draw();
  const [rb] = box.querySelectorAll('.simctl button');
  if (ro) { rb.disabled = true; return; }
  rb.onclick = () => { pts = (p.start || def()).map((q) => q.slice()); draw(); commit(); };
}

// ======================= 🧱 غطِّ الشكل بالبلاطات =======================
function tiles(box, p, v, set, ro, o) {
  const C = p.gw, R = p.gh, cell = Math.min(44, 480 / C), pad = 14;
  const W = C * cell + pad * 2, H = R * cell + pad * 2, X = (x) => pad + x * cell, Y = (y) => pad + (R - y) * cell; // y للأعلى، الخلية (x,y) تمتد من Y(y+1) إلى Y(y)
  const COL = ['#60a5fa', '#f59e0b', '#34d399', '#f472b6'];
  let placed = Array.isArray(v) ? v.map((t) => ({ t: +t.t, x: +t.x, y: +t.y, r: +t.r ? 1 : 0 })) : [];
  let pick = 0, rot = 0, selI = -1;
  const target = new Set(p.target.map((c) => c[0] + ',' + c[1]));
  const left = (t) => p.tiles[t].n - placed.filter((x) => x.t === t).length;
  box.innerHTML = `<div class="sim sim-tiles"><div class="tlwrap" dir="ltr"></div>
    ${ro ? '' : `<div class="tltray" role="radiogroup" aria-label="البلاطات"></div>
    <div class="simctl">${btn('⟳ تدوير', 'تدوير البلاطة 90°')}${btn('🗑 حذف البلاطة', 'حذف البلاطة المحددة')}${btn('↺ مسح الكل', 'إزالة كل البلاطات')}<output class="tlread" aria-live="polite"></output></div>
    <p class="simhint">اختر بلاطة من الأسفل، ثم اضغط على مربع في الشبكة لوضعها (يصبح المربع زاويتها العليا اليسرى). اسحب البلاطة لتحريكها، و«⟳ تدوير» لتدويرها. غطِّ الشكل المظلل كله بلا فراغات ولا تداخل.</p>`}</div>`;
  const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'tlsvg', role: 'img', 'aria-label': 'شبكة لتغطية الشكل بالبلاطات' }, box.querySelector('.tlwrap'));
  for (const c of p.target) sv('rect', { x: X(c[0]), y: Y(c[1] + 1), width: cell, height: cell, class: 'tltarget' }, svg);
  for (let x = 0; x <= C; x++) sv('line', { x1: X(x), y1: Y(0), x2: X(x), y2: Y(R), class: 'gl' }, svg);
  for (let y = 0; y <= R; y++) sv('line', { x1: X(0), y1: Y(y), x2: X(C), y2: Y(y), class: 'gl' }, svg);
  // حدود الشكل: أضلاع الخلايا التي لا تجاورها خلية من الشكل
  const edge = sv('path', { class: 'tledge' }, svg); let d = '';
  for (const c of p.target) { const [x, y] = c, has = (a, b) => target.has(a + ',' + b);
    if (!has(x, y + 1)) d += `M${X(x)} ${Y(y + 1)} H${X(x + 1)} `; if (!has(x, y - 1)) d += `M${X(x)} ${Y(y)} H${X(x + 1)} `;
    if (!has(x - 1, y)) d += `M${X(x)} ${Y(y)} V${Y(y + 1)} `; if (!has(x + 1, y)) d += `M${X(x + 1)} ${Y(y)} V${Y(y + 1)} `; }
  edge.setAttribute('d', d);
  const tg = sv('g', {}, svg);
  const out = box.querySelector('.tlread');
  const dims = (it) => { const T = p.tiles[it.t]; return it.r ? [T.h, T.w] : [T.w, T.h]; };
  const draw = () => {
    tg.innerHTML = '';
    const cnt = {}; placed.forEach((it) => { const [w, h] = dims(it); for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) { const k = (it.x + i) + ',' + (it.y + j); cnt[k] = (cnt[k] || 0) + 1; } });
    placed.forEach((it, i) => {
      const [w, h] = dims(it), bad = [...Array(w * h)].some((_, k) => { const key = (it.x + (k % w)) + ',' + (it.y + Math.floor(k / w)); return !target.has(key) || cnt[key] > 1; });
      const g = sv('g', { class: 'tlpiece' + (i === selI ? ' sel' : '') + (bad ? ' bad' : ''), 'data-i': i }, tg);
      sv('rect', { x: X(it.x) + 2, y: Y(it.y + h) + 2, width: w * cell - 4, height: h * cell - 4, rx: 4, fill: p.tiles[it.t].c || COL[it.t % 4] }, g);
      if (!ro) drag(g, svg, {
        start: (pt) => { selI = i; g.__off = [Math.floor((pt.x - X(it.x)) / cell), Math.floor((Y(it.y) - pt.y) / cell)]; },
        move: (pt) => { const cx = Math.floor((pt.x - pad) / cell) - g.__off[0], cy = Math.floor(R - (pt.y - pad) / cell) - g.__off[1]; it.x = Math.min(C - w, Math.max(0, cx)); it.y = Math.min(R - h, Math.max(0, cy)); g.querySelector('rect').setAttribute('x', X(it.x) + 2); g.querySelector('rect').setAttribute('y', Y(it.y + h) + 2); },
        end: () => { draw(); commit(); },
      });
    });
    const covered = Object.keys(cnt).filter((k) => target.has(k)).length;
    if (out) out.textContent = `غطّيت ${covered} من ${target.size} مربعًا`;
    const tray = box.querySelector('.tltray');
    if (tray) {
      tray.innerHTML = p.tiles.map((T, t) => { const [w, h] = t === pick && rot ? [T.h, T.w] : [T.w, T.h], s0 = 14;
        return `<button type="button" role="radio" aria-checked="${t === pick}" class="tlpick ${t === pick ? 'on' : ''}" data-t="${t}" ${left(t) ? '' : 'disabled'}><svg width="${w * s0 + 4}" height="${h * s0 + 4}"><rect x="2" y="2" width="${w * s0}" height="${h * s0}" rx="3" fill="${T.c || COL[t % 4]}" stroke="#1f2937"/></svg><span>${T.w}×${T.h} · متبقٍّ ${left(t)}</span></button>`; }).join('');
      tray.querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => { pick = +b.dataset.t; selI = -1; draw(); }));
    }
  };
  const commit = () => set(placed.map((t) => ({ ...t })));
  draw();
  if (ro) return;
  svg.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.tlpiece')) return;
    if (!left(pick)) return;
    const pt = svgPt(svg, e), T = p.tiles[pick], [w, h] = rot ? [T.h, T.w] : [T.w, T.h];
    const cx = Math.floor((pt.x - pad) / cell), cyTop = Math.floor(R - (pt.y - pad) / cell);
    if (cx < 0 || cx >= C || cyTop < 0 || cyTop >= R) return;
    placed.push({ t: pick, x: Math.min(C - w, cx), y: Math.max(0, Math.min(R - h, cyTop - h + 1)), r: rot }); selI = placed.length - 1;
    draw(); commit();
  });
  const [br, bd, bc] = box.querySelectorAll('.simctl button');
  br.onclick = () => {
    if (selI >= 0 && placed[selI]) { const it = placed[selI]; it.r = it.r ? 0 : 1; const [w, h] = dims(it); it.x = Math.min(C - w, it.x); it.y = Math.min(R - h, it.y); draw(); commit(); }
    else { rot = rot ? 0 : 1; draw(); }
  };
  bd.onclick = () => { if (selI >= 0) { placed.splice(selI, 1); selI = -1; draw(); commit(); } };
  bc.onclick = () => { placed = []; selI = -1; draw(); commit(); };
}

// ======================= 🧪 تجربة افتراضية (مهام الاستقصاء) =======================
/** نماذج مبسطة للنتائج (للعرض فقط؛ التصحيح على تصميم التجربة) */
const MODEL = {
  plant: { // طول النبتة (سم) بعد days يومًا
    calc: (t, days) => {
      const w = +t.water, fw = isNaN(w) ? 1 : w <= 0 ? 0.04 : w <= 300 ? 0.15 + 0.85 * (w / 300) : Math.max(0.15, 1 - (w - 300) / 700);
      const f = +t.fert, ff = isNaN(f) ? 1 : 0.8 + Math.min(f, 25) * 0.02;
      const L = t.light, fl = L === undefined ? 1 : /ظلام|dark/i.test(String(L)) ? 0.12 : isNaN(+L) ? 1 : Math.min(1.2, +L / 10);
      return Math.round((2 + 0.95 * days * fw * ff * fl) * 10) / 10;
    },
    unit: 'سم', what: 'طول النبتة',
  },
  dissolve: { // زمن ذوبان السكر (ثانية)
    calc: (t) => {
      const T = +t.temp, ft = isNaN(T) ? 1 : 30 / (T + 20);
      const st = /نعم|yes/i.test(String(t.stir)) ? 0.5 : 1, fm = /مسحوق|powder/i.test(String(t.form)) ? 0.4 : 1, g = isNaN(+t.mass) ? 1 : +t.mass / 5;
      return Math.round(240 * ft * st * fm * g);
    },
    unit: 'ث', what: 'زمن الذوبان',
  },
  diffuse: { // زمن انتشار الصبغة حتى يتجانس لون الماء (ثانية) — لون الصبغة لا يؤثر
    calc: (t) => {
      const T = +t.temp, ft = isNaN(T) ? 1 : 30 / (T + 20), st = /نعم|yes/i.test(String(t.stir)) ? 0.35 : 1;
      return Math.round(180 * ft * st);
    },
    unit: 'ث', what: 'زمن انتشار اللون',
  },
  shadow: { // طول الظل على الشاشة (سم): الضوء يسير في خطوط مستقيمة، والشاشة على بعد ثابت من الجسم (طول الظل = طول الجسم × (13.6 + البعد) ÷ البعد)
    calc: (t) => { const d = +t.dist || 20, h = +t.size || 4; return Math.round(h * (13.6 + d) / d * 10) / 10; },
    unit: 'سم', what: 'طول الظل',
  },
  magnet: { // عدد المشابك التي يرفعها المغناطيس: الحديد فقط يُجذب، والمغناطيس الكبير أقوى، واللون لا يؤثر
    calc: (t) => (/حديد|iron/i.test(String(t.mat ?? 'حديد')) ? (/كبير|big/i.test(String(t.size ?? '')) ? 6 : 3) : 0),
    unit: 'مشابك', what: 'عدد المشابك المرفوعة',
  },
};
/** واجهة كل معمل: اسم البطاقة، ونص زر التشغيل، وهل النتيجة زمن */
const LABUI = {
  plant: ['الحوض', 'حوض', ''], dissolve: ['الكأس', 'كأس', 'حتى يذوب السكر', 1], diffuse: ['الكأس', 'كأس', 'حتى ينتشر اللون', 1],
  shadow: ['التجربة', 'تجربة', 'أضئ المصباح'], magnet: ['المغناطيس', 'مغناطيس', 'أنزل المغناطيس وارفعه'],
};
const OBJC = { 'أحمر': '#dc2626', 'أزرق': '#2563eb', 'أخضر': '#16a34a', 'أصفر': '#eab308' };
const DYE = { 'أزرق': '37,99,235', 'أحمر': '220,38,38', 'أخضر': '22,163,74', 'بنفسجي': '126,34,206' };
let exUid = 0;
function experiment(box, p, v, set, ro, o) {
  const M = MODEL[p.lab], L = 'أبجد', uid = 'ex' + ++exUid;
  let st = (v && Array.isArray(v.s) && v.s.length === p.n ? v.s : Array.from({ length: p.n }, () => Object.fromEntries(p.vars.map((V) => [V.k, V.def])))).map((t) => ({ ...t }));
  let ran = !!(v && v.ran);
  box.innerHTML = `<div class="sim sim-exp"><div class="exgrid">${st.map((_, i) => `<div class="excard" data-i="${i}"><h4>${(LABUI[p.lab] || LABUI.plant)[0]} ${L[i]}</h4><svg class="exart" viewBox="0 0 160 170" aria-hidden="true"></svg>
      <div class="exvars">${p.vars.map((V) => `<div class="exvar"><span class="exl">${V.l}</span><span class="seg sm" role="radiogroup" aria-label="${plain(V.l)} — ${L[i]}">${V.opts.map((x) => `<button type="button" data-k="${V.k}" data-v="${String(x).replace(/"/g, '&quot;')}" ${ro ? 'disabled' : ''}>${x}${V.u ? ' ' + V.u : ''}</button>`).join('')}</span></div>`).join('')}</div>
      <div class="exres" aria-live="polite"></div></div>`).join('')}</div>
    <div class="simctl">${ro ? '' : btn(`▶ شغّل التجربة (${p.lab === 'plant' ? p.days + ' يومًا' : (LABUI[p.lab] || [])[2]})`, 'شغّل التجربة', 'green')}<output class="exclock"></output></div>
    ${ro ? '' : '<p class="simhint">اختر قيم المتغيرات لكل ' + (LABUI[p.lab] || LABUI.plant)[1] + '، ثم شغّل التجربة وراقب النتائج. التجربة العادلة يتغيّر فيها متغيّر واحد فقط.</p>'}</div>`;
  const cards = [...box.querySelectorAll('.excard')], clock = box.querySelector('.exclock');
  const art = (i, frac) => { // frac: 0 بداية التجربة → 1 نهايتها
    const svg = cards[i].querySelector('.exart'), t = st[i];
    if (p.lab === 'plant') {
      const hcm = 2 + (M.calc(t, p.days) - 2) * frac, hp = Math.min(112, hcm * 112 / (2 + 0.95 * p.days * 1.45)), top = 128 - hp, leaves = Math.max(1, Math.floor(hp / 22));
      const dark = /ظلام|dark/i.test(String(t.light || ''));
      const w = +t.water, run = frac > 0 && frac < 1, lvl = isNaN(w) ? 0.7 : Math.max(0, 1 - frac * (w / 700) - 0.08), now = Date.now();
      const tank = `<rect x="6" y="34" width="30" height="58" rx="4" fill="#e0f2fe" stroke="#64748b" stroke-width="1.5"/>
        <rect x="8" y="${36 + 54 * (1 - lvl)}" width="26" height="${54 * lvl}" rx="2" fill="#38bdf8" opacity=".75"/>
        <path d="M36 84 H58 V112" fill="none" stroke="#64748b" stroke-width="3" stroke-linecap="round"/>
        ${isNaN(w) ? '' : `<text x="21" y="28" font-size="9" text-anchor="middle" fill="#0369a1" font-weight="700">${w} مل</text>`}
        ${run && w !== 0 ? [0, 1].map((k) => { const y = 114 + ((now / 7 + k * 7) % 12); return `<ellipse cx="58" cy="${y}" rx="2" ry="3" fill="#0ea5e9"/>`; }).join('') : ''}`;
      svg.innerHTML = `${dark ? '<rect width="160" height="170" fill="#1e293b" opacity=".18" rx="10"/>' : '<circle cx="138" cy="20" r="12" fill="#fbbf24"/>'}${tank}
        <path d="M40 128 H120 L110 164 H50 Z" fill="#c2410c"/><rect x="38" y="122" width="84" height="10" rx="3" fill="#7c2d12"/>
        <path d="M80 128 V${top}" stroke="#16a34a" stroke-width="4" stroke-linecap="round"/>
        ${[...Array(leaves)].map((_, k) => { const y = 124 - (k + 1) * (hp / (leaves + 0.5)); return `<ellipse cx="${k % 2 ? 92 : 68}" cy="${y}" rx="12" ry="5" fill="#22c55e" transform="rotate(${k % 2 ? -25 : 25} ${k % 2 ? 92 : 68} ${y})"/>`; }).join('')}
        <text x="156" y="${Math.max(48, top + 4)}" font-size="11" text-anchor="start" fill="#166534" font-weight="700">${hcm.toFixed(1)} سم</text>`;
    } else if (p.lab === 'diffuse') {
      const T = +t.temp, warm = isNaN(T) ? 0.3 : Math.min(1, T / 80), now = Date.now();
      const q0 = Math.min(1, frac * Math.max(...st.map((x) => M.calc(x))) / Math.max(1, M.calc(t))), rgb = DYE[t.color] || DYE['أزرق'];
      const amp = 0.6 + (isNaN(T) ? 2 : T / 12), stir = /نعم|yes/i.test(String(t.stir));
      const dots = [...Array(16)].map((_, k) => { const bx = 52 + (k * 13) % 56, by = 78 + Math.floor(k / 4) * 19, ph = now / (90 - warm * 60) + k * 1.7;
        return `<circle cx="${(bx + Math.sin(ph) * amp).toFixed(1)}" cy="${(by + Math.cos(ph * 1.3) * amp).toFixed(1)}" r="1.8" fill="#475569" opacity=".55"/>`; }).join('');
      const cy = 72 + q0 * 40, r = 6 + q0 * 70;
      svg.innerHTML = `<defs><clipPath id="${uid}c${i}"><path d="M37.5 62 L45 160 H115 L122.5 62 Z"/></clipPath>
          <radialGradient id="${uid}g${i}"><stop offset="0" stop-color="rgb(${rgb})" stop-opacity="${(0.85 - q0 * 0.45).toFixed(2)}"/><stop offset="1" stop-color="rgb(${rgb})" stop-opacity="0"/></radialGradient></defs>
        <path d="M35 30 L45 160 H115 L125 30" fill="none" stroke="#64748b" stroke-width="3"/>
        <path d="M37.5 62 L45 160 H115 L122.5 62 Z" fill="rgb(${Math.round(186 + 60 * warm)},${Math.round(224 - 40 * warm)},${Math.round(254 - 90 * warm)})" opacity=".5"/>
        <g clip-path="url(#${uid}c${i})"><rect x="30" y="60" width="100" height="105" fill="rgb(${rgb})" opacity="${(q0 * 0.42).toFixed(2)}"/>
          ${frac > 0 ? `<ellipse cx="80" cy="${cy}" rx="${r}" ry="${r * 0.8}" fill="url(#${uid}g${i})"/>` : ''}${dots}</g>
        ${frac === 0 ? `<path d="M76 8 h8 v22 l-4 8 l-4 -8 Z" fill="#e2e8f0" stroke="#64748b"/><circle cx="80" cy="46" r="4" fill="rgb(${rgb})"/>` : ''}
        ${stir ? `<path d="M${98 + (frac > 0 && frac < 1 ? Math.sin(now / 120) * 8 : 0)} 20 L84 140" stroke="#a16207" stroke-width="4" stroke-linecap="round"/>` : ''}
        ${!isNaN(T) && T >= 60 ? '<path d="M50 22 q4 -6 0 -12 M62 24 q4 -6 0 -12" stroke="#94a3b8" stroke-width="2" fill="none"/>' : !isNaN(T) && T <= 15 ? '<text x="52" y="24" font-size="14">❄</text>' : ''}
        ${q0 >= 1 ? '<text x="80" y="152" font-size="11" text-anchor="middle" fill="#0f766e" font-weight="700">تجانس اللون ✓</text>' : ''}
        <text x="118" y="22" font-size="11" text-anchor="middle" fill="#334155">${isNaN(T) ? '' : T + ' °س'}</text>`;
    } else if (p.lab === 'shadow') {
      // المصباح والجسم على حاملين، والشاشة على اليمين؛ الأشعة تمر بطرفي الجسم وتصنع الظل
      const d = +t.dist || 20, h = +t.size || 4, hp = h * 5, tx = 112 - d * 2.2, cy = 92, sx = 142, on = frac > 0;
      const k = (sx - tx) / (112 - tx), yt = cy - (hp / 2) * k, yb = cy + (hp / 2) * k, a = Math.min(1, frac * 1.6), reach = tx + (sx - tx) * Math.min(1, frac * 2);
      const rayY = (y0) => cy + (y0 - cy) * (reach - tx) / (112 - tx);
      svg.innerHTML = `<rect x="0" y="0" width="160" height="170" fill="${on ? '#0f172a' : '#f1f5f9'}" opacity="${on ? 0.12 * a : 1}" rx="8"/>
        <line x1="4" y1="162" x2="156" y2="162" stroke="#94a3b8" stroke-width="2"/>
        <rect x="${sx}" y="10" width="7" height="152" fill="#f8fafc" stroke="#94a3b8"/>
        ${on ? `<path d="M${tx + 6} ${cy - 4} L${reach} ${rayY(cy - hp / 2 - 18)} L${reach} ${rayY(cy + hp / 2 + 18)} L${tx + 6} ${cy + 4} Z" fill="#fde68a" opacity="${0.45 * a}"/>
          <line x1="${tx + 6}" y1="${cy}" x2="${reach}" y2="${rayY(cy - hp / 2)}" stroke="#f59e0b" stroke-width="1" stroke-dasharray="3 2"/>
          <line x1="${tx + 6}" y1="${cy}" x2="${reach}" y2="${rayY(cy + hp / 2)}" stroke="#f59e0b" stroke-width="1" stroke-dasharray="3 2"/>` : ''}
        ${frac >= 0.5 ? `<rect x="${sx}" y="${Math.max(10, yt)}" width="7" height="${Math.min(162, yb) - Math.max(10, yt)}" fill="#1e293b" opacity="${Math.min(0.85, (frac - 0.5) * 2)}"/>` : ''}
        <line x1="${tx}" y1="${cy + 6}" x2="${tx}" y2="162" stroke="#475569" stroke-width="2"/><rect x="${tx - 9}" y="${cy - 6}" width="15" height="12" rx="2" fill="#334155"/>
        <circle cx="${tx + 6}" cy="${cy}" r="4" fill="${on ? '#fde047' : '#94a3b8'}"/>
        <line x1="112" y1="${cy + hp / 2}" x2="112" y2="162" stroke="#475569" stroke-width="2"/><rect x="108" y="${cy - hp / 2}" width="8" height="${hp}" rx="1" fill="${OBJC[t.color] || '#dc2626'}"/>
        <text x="${(tx + 112) / 2}" y="${cy + 16}" font-size="9" text-anchor="middle" fill="#334155">↔ ${d} سم</text>
        ${frac >= 1 ? `<text x="${sx - 3}" y="${Math.max(20, yt - 3)}" font-size="10" text-anchor="start" fill="#0f172a" font-weight="700">${M.calc(t)} سم</text>` : ''}`;
    } else if (p.lab === 'magnet') {
      // المغناطيس ينزل إلى كومة المشابك ثم يرتفع، وما يجذبه يتعلق به سلسلة
      const mat = String(t.mat ?? 'حديد'), big = /كبير|big/i.test(String(t.size ?? '')), c = M.calc(t), w = big ? 62 : 42;
      const yM = frac <= 0.45 ? 22 + (frac / 0.45) * 92 : frac <= 0.55 ? 114 : 114 - ((frac - 0.55) / 0.45) * 84, up = frac > 0.55;
      const clipC = /حديد|iron/i.test(mat) ? '#64748b' : /ألمنيوم|alum/i.test(mat) ? '#cbd5e1' : '#f472b6';
      const clip = (x, y, rot = 0) => `<rect x="${x - 7}" y="${y - 3}" width="14" height="6" rx="3" fill="none" stroke="${clipC}" stroke-width="2" transform="rotate(${rot} ${x} ${y})"/>`;
      const pile = [...Array(10)].map((_, k) => [44 + (k * 23) % 72, 150 + (k % 3) * 5, (k * 37) % 50 - 25]).slice(up ? c : 0);
      const chain = up ? [...Array(c)].map((_, k) => clip(80 + (k % 2 ? 3 : -3), yM + 26 + k * 8, 90)).join('') : '';
      const L0 = 80 - w / 2, col = OBJC[t.color] || '#dc2626';
      svg.innerHTML = `<line x1="80" y1="0" x2="80" y2="${yM}" stroke="#94a3b8" stroke-width="1.5"/>
        <path d="M${L0} ${yM} h${w} v22 h-10 v-12 h-${w - 20} v12 h-10 Z" fill="${col}"/>
        <rect x="${L0}" y="${yM + 16}" width="10" height="6" fill="#e2e8f0"/><rect x="${L0 + w - 10}" y="${yM + 16}" width="10" height="6" fill="#e2e8f0"/>
        <text x="${L0 + 5}" y="${yM + 9}" font-size="7" text-anchor="middle" fill="#fff" font-weight="700">N</text><text x="${L0 + w - 5}" y="${yM + 9}" font-size="7" text-anchor="middle" fill="#fff" font-weight="700">S</text>
        ${chain}${pile.map(([x, y, r]) => clip(x, y, r)).join('')}
        <line x1="20" y1="164" x2="140" y2="164" stroke="#94a3b8" stroke-width="2"/>
        <text x="154" y="16" font-size="10" text-anchor="start" fill="#334155" font-weight="700">${mat}</text>`;
    } else {
      const T = +t.temp, warm = isNaN(T) ? 0.3 : Math.min(1, T / 80), left = Math.max(0, 1 - frac * Math.max(...st.map((x) => M.calc(x))) / Math.max(1, M.calc(t))), powder = /مسحوق|powder/i.test(String(t.form));
      const sz = 26 * Math.sqrt(left);
      svg.innerHTML = `<path d="M35 30 L45 160 H115 L125 30" fill="none" stroke="#64748b" stroke-width="3"/>
        <path d="M37.5 62 L45 160 H115 L122.5 62 Z" fill="rgb(${Math.round(147 + 100 * warm)},${Math.round(197 - 60 * warm)},${Math.round(253 - 120 * warm)})" opacity=".55"/>
        ${left > 0 ? (powder ? [...Array(Math.ceil(14 * left))].map((_, k) => `<circle cx="${62 + (k * 7) % 36}" cy="${154 - Math.floor(k / 5) * 4}" r="2.2" fill="#fff" stroke="#94a3b8" stroke-width=".6"/>`).join('') : `<rect x="${80 - sz / 2}" y="${158 - sz}" width="${sz}" height="${sz}" rx="2" fill="#fff" stroke="#94a3b8"/>`) : '<text x="80" y="150" font-size="12" text-anchor="middle" fill="#0f766e" font-weight="700">ذاب ✓</text>'}
        ${/نعم|yes/i.test(String(t.stir)) ? '<path d="M98 20 L84 140" stroke="#a16207" stroke-width="4" stroke-linecap="round"/>' : ''}
        <text x="80" y="22" font-size="11" text-anchor="middle" fill="#334155">${isNaN(T) ? '' : T + ' °س'}</text>`;
    }
  };
  const showRes = () => cards.forEach((c, i) => { c.querySelector('.exres').innerHTML = ran ? `${M.what}: <b>${M.calc(st[i], p.days)} ${M.unit}</b>` : ''; });
  const paint = () => {
    cards.forEach((c, i) => c.querySelectorAll('[data-k]').forEach((b) => { const on = String(st[i][b.dataset.k]) === b.dataset.v; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }));
    cards.forEach((_, i) => art(i, ran ? 1 : 0)); showRes();
  };
  const commit = () => set({ s: st.map((t) => ({ ...t })), ran });
  paint();
  if (ro) return;
  cards.forEach((c, i) => c.querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => {
    const V = p.vars.find((x) => x.k === b.dataset.k), val = V.opts.find((x) => String(x) === b.dataset.v);
    st[i][V.k] = val; ran = false; clock.textContent = ''; paint(); commit();
  })));
  const go = box.querySelector('.simctl button');
  go.onclick = () => {
    go.disabled = true; ran = false; showRes();
    const t0 = Date.now(), dur = 2600;
    const tick = () => {
      const f = Math.min(1, (Date.now() - t0) / dur);
      cards.forEach((_, i) => art(i, f));
      clock.textContent = p.lab === 'plant' ? `⏱ اليوم ${Math.round(f * p.days)} من ${p.days}` : (LABUI[p.lab] || [])[3] ? `⏱ ${Math.round(f * Math.max(...st.map((t) => M.calc(t))))} ث` : (f < 1 ? '⏳ …' : '✓');
      if (f >= 1) { clearInterval(iv); ran = true; go.disabled = false; showRes(); commit(); }
    };
    const iv = setInterval(tick, 40); tick();
  };
}

export const SIM_RENDER = { clock, numline, point, order, classify, bars, circuit, balance, hotspot, shape, tiles, experiment };

/** هل أجاب الطالب عن جزء المحاكاة؟ */
export function simAnswered(p, v) {
  switch (p.type) {
    case 'classify': return Array.isArray(v) && v.length === p.items.length && v.every((x) => x !== null && x !== undefined);
    case 'point': return Array.isArray(v) && v.length === (+p.n || 1);
    case 'circuit': return !!(v && Array.isArray(v.w) && v.w.length);
    case 'bars': if (v && !Array.isArray(v) && typeof v === 'object') return Array.isArray(v.v) && v.v.some((x) => +x > 0) && (p.labelAt === undefined || !!String(v.lab || '').trim()) && (p.titleAcc === undefined || !!String(v.title || '').trim()); return Array.isArray(v) && v.some((x) => +x > 0);
    case 'balance': return Array.isArray(v) && v.some((x) => +x > 0);
    case 'hotspot': return Array.isArray(v) && v.length > 0;
    case 'shape': return Array.isArray(v) && v.length === p.n;
    case 'tiles': return Array.isArray(v) && v.length > 0;
    case 'experiment': return !!(v && Array.isArray(v.s));
    default: return v !== undefined && v !== null && v !== '';
  }
}
/** نص المفتاح في وضع المراجعة */
export function simKeyNote(p) {
  const a = p.a; if (a === undefined) return '';
  switch (p.type) {
    case 'clock': return `الوقت الصحيح: <span class="ltr">${[].concat(a).join(' أو ')}</span>`;
    case 'numline': return `القيمة الصحيحة: <span class="ltr">${[].concat(a).map(fmt).join(' أو ')}</span>${p.unit ? ' ' + p.unit : ''} (العلامة الخضراء)`;
    case 'point': return a.pts ? `النقاط الصحيحة: <span class="ltr">${a.pts.map((q) => `(${q[0]}, ${q[1]})`).join('، ')}</span>` : a.slope !== undefined ? `أي نقطة تجعل الميل = <span class="ltr">${fmt(a.slope)}</span>` : `أي نقاط على المستقيم <span class="ltr">y = ${fmt(a.m)}x ${a.b < 0 ? '−' : '+'} ${fmt(Math.abs(a.b || 0))}</span>`;
    case 'bars': return 'الأطوال الصحيحة ظاهرة بإطار أخضر.' + (p.labelAcc ? ` اسم العمود: <b>${p.labelAcc.join(' أو ')}</b>.` : '') + (p.titleAcc ? ` العنوان يذكر: <b>${p.titleAcc.join(' أو ')}</b>.` : '');
    case 'hotspot': return 'الجزء الصحيح ظاهر بإطار أخضر.';
    case 'tiles': return 'المطلوب تغطية الشكل المظلل كله بالبلاطات المتاحة، بلا فراغات ولا تداخل ولا خروج عن حدوده.';
    case 'experiment': { const V = (p.vars || []).find((x) => x.k === a.vary); return 'التجربة العادلة: يتغيّر <b>' + (V ? plain(V.l) : a.vary) + '</b> فقط بين ' + (p.lab === 'plant' ? 'الأحواض' : 'الكؤوس') + '، وتبقى بقية المتغيرات متساوية.'; }
    case 'shape': { const K = { triangle: 'مثلث', isosceles: 'مثلث متساوي الساقين', right: 'مثلث قائم الزاوية', rect: 'مستطيل', square: 'مربع', quad: 'شكل رباعي', any: 'شكل' }; const u = plain(p.unit) || 'سم'; return `المطلوب: ${K[a.kind] || 'شكل'}${a.base !== undefined ? ` قاعدته ${fmt(a.base)} ${u}` : ''}${a.height !== undefined ? ` وارتفاعه ${fmt(a.height)} ${u}` : ''}${a.area !== undefined ? ` مساحته ${fmt(a.area)} ${u}²` : ''}${a.perim !== undefined ? ` محيطه ${fmt(a.perim)} ${u}` : ''}. أي شكل يحقق ذلك صحيح.`; }
    case 'circuit': return 'تُصحَّح الدائرة بمحاكاة التيار: يجب أن تحقق كل شروط المطلوب.';
    default: return '';
  }
}
