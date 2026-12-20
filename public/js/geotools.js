// الأدوات الهندسية العائمة فوق صفحة السؤال (على نمط eTIMSS): مسطرة، منقلة، مثلث قائم، قلم على الشاشة، وحاسبة.
// كل أداة تُسحب باليد، وتُدار من مقبضها ⟳ أو من شريط التحكم، والقراءة بأرقام واضحة (لا خلط بين الأرقام العربية والهندية).
import { openTools, closeTools } from './tools.js';

const CM = 96 / 2.54; // سنتيمتر CSS على الشاشة
const EN = () => document.body.classList.contains('lang-en');
const T = (ar, en) => (EN() ? en : ar);
const NS = 'http://www.w3.org/2000/svg';
const r1 = (x) => Math.round(x * 10) / 10;

// ---------- رسم الأدوات (SVG) ----------
function rulerSvg() {
  const pad = 16, L = 15 * CM, W = Math.round(L + pad * 2), H = 72;
  let s = `<rect class="g-body" x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="7"/>`;
  for (let i = 0; i <= 150; i++) {
    const x = r1(pad + (i * CM) / 10), len = i % 10 === 0 ? 22 : i % 5 === 0 ? 15 : 9;
    s += `<line class="g-tick" x1="${x}" y1="1" x2="${x}" y2="${len}"/>`;
    if (i % 10 === 0) s += `<text class="g-num" x="${x}" y="37" text-anchor="middle">${i / 10}</text>`;
  }
  s += `<text class="g-unit" x="${pad + 4}" y="60">cm</text>`;
  s += `<g class="g-rot" data-rot><circle cx="${W - 20}" cy="${H - 19}" r="13"/><text x="${W - 20}" y="${H - 14}" text-anchor="middle">⟳</text></g>`;
  return { W, H, px: pad, py: 0, svg: s };
}

function protractorSvg() {
  const R = 165, ox = R + 16, oy = R + 14, W = 2 * R + 32, H = oy + 28;
  const P = (d, r) => [r1(ox + r * Math.cos((d * Math.PI) / 180)), r1(oy - r * Math.sin((d * Math.PI) / 180))];
  let s = `<path class="g-body" d="M ${ox - R - 12} ${oy} A ${R + 12} ${R + 12} 0 0 1 ${ox + R + 12} ${oy} L ${ox + R + 12} ${oy + 24} L ${ox - R - 12} ${oy + 24} Z"/>`;
  s += `<path class="g-hole" d="M ${ox - R * 0.4} ${oy} A ${R * 0.4} ${R * 0.4} 0 0 1 ${ox + R * 0.4} ${oy} Z"/>`;
  for (let d = 0; d <= 180; d++) {
    const len = d % 10 === 0 ? 18 : d % 5 === 0 ? 12 : 7;
    const [x1, y1] = P(d, R + 12), [x2, y2] = P(d, R + 12 - len);
    s += `<line class="g-tick" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
    if (d % 10 === 0) {
      const [tx, ty] = P(d, R - 16), [ix, iy] = P(d, R - 36);
      s += `<text class="g-num" x="${tx}" y="${ty}" text-anchor="middle" dominant-baseline="middle" transform="rotate(${90 - d} ${tx} ${ty})">${d}</text>`;
      s += `<text class="g-num2" x="${ix}" y="${iy}" text-anchor="middle" dominant-baseline="middle" transform="rotate(${90 - d} ${ix} ${iy})">${180 - d}</text>`;
    }
  }
  s += `<line class="g-base" x1="${ox - R - 12}" y1="${oy}" x2="${ox + R + 12}" y2="${oy}"/>`;
  s += `<g class="g-arm"><line data-arm-line x1="${ox}" y1="${oy}" x2="${ox}" y2="${oy}"/><circle data-arm cx="${ox}" cy="${oy}" r="11"/></g>`;
  s += `<circle class="g-center" cx="${ox}" cy="${oy}" r="4"/><line class="g-cross" x1="${ox}" y1="${oy - 12}" x2="${ox}" y2="${oy + 12}"/>`;
  s += `<text class="g-read" data-read x="${ox}" y="${oy - R * 0.17}" text-anchor="middle"></text>`;
  s += `<g class="g-rot" data-rot><circle cx="${ox + R - 6}" cy="${oy + 12}" r="12"/><text x="${ox + R - 6}" y="${oy + 17}" text-anchor="middle">⟳</text></g>`;
  return { W, H, px: ox, py: oy, R, svg: s };
}

function setSquareSvg() {
  const pad = 12, L = 8 * CM, W = Math.round(L + pad * 2), H = W, ax = pad, ay = H - pad;
  let s = `<path class="g-body" d="M ${ax} ${ay} L ${r1(ax + L)} ${ay} L ${ax} ${r1(ay - L)} Z"/>`;
  const k = 0.42, cx = ax + 34, cy = ay - 34;
  s += `<path class="g-hole" d="M ${cx} ${cy} L ${r1(cx + L * k)} ${cy} L ${cx} ${r1(cy - L * k)} Z"/>`;
  for (let i = 0; i <= 80; i++) {
    const d = r1((i * CM) / 10), len = i % 10 === 0 ? 16 : i % 5 === 0 ? 11 : 6;
    s += `<line class="g-tick" x1="${r1(ax + d)}" y1="${ay}" x2="${r1(ax + d)}" y2="${ay - len}"/>`;
    s += `<line class="g-tick" x1="${ax}" y1="${r1(ay - d)}" x2="${ax + len}" y2="${r1(ay - d)}"/>`;
    if (i % 10 === 0 && i) {
      s += `<text class="g-num" x="${r1(ax + d)}" y="${ay - 22}" text-anchor="middle">${i / 10}</text>`;
      s += `<text class="g-num" x="${ax + 24}" y="${r1(ay - d + 4)}" text-anchor="middle">${i / 10}</text>`;
    }
  }
  s += `<path class="g-right" d="M ${ax} ${ay - 14} L ${ax + 14} ${ay - 14} L ${ax + 14} ${ay}"/>`;
  s += `<g class="g-rot" data-rot><circle cx="${ax + 16}" cy="${r1(ay - L + 44)}" r="12"/><text x="${ax + 16}" y="${r1(ay - L + 49)}" text-anchor="middle">⟳</text></g>`;
  return { W, H, px: ax, py: ay, svg: s };
}

const KINDS = {
  ruler: { make: rulerSvg, icon: '📏', ar: 'المسطرة', en: 'Ruler' },
  protractor: { make: protractorSvg, icon: '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M2 18a10 10 0 0 1 20 0z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 18 18 10" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="18" r="1.6" fill="currentColor"/></svg>', ar: 'المنقلة', en: 'Protractor' },
  square: { make: setSquareSvg, icon: '📐', ar: 'المثلث القائم', en: 'Set square' },
};

/**
 * يضيف شريط الأدوات العائم. opts: { calculator } — الحاسبة للصف الثامن فقط (كما في TIMSS).
 * يعيد { clearPen, destroy }.
 */
export function geoDock({ calculator = false } = {}) {
  const items = {}; let sel = null, pen = null;
  const layer = document.createElement('div'); layer.className = 'geo-layer'; layer.setAttribute('data-noi18n', '');
  const dock = document.createElement('div'); dock.className = 'geo-dock'; dock.setAttribute('data-noi18n', '');
  dock.setAttribute('role', 'toolbar'); dock.setAttribute('aria-label', T('الأدوات الهندسية', 'Geometry tools'));
  const btn = (k, icon, label, cls) => `<button type="button" class="geo-btn ${cls}" data-g="${k}" title="${label}" aria-label="${label}" aria-pressed="false"><span class="gi">${icon}</span><span class="gl">${label}</span></button>`;
  dock.innerHTML = btn('ruler', KINDS.ruler.icon, T(KINDS.ruler.ar, KINDS.ruler.en), 'c1')
    + btn('protractor', KINDS.protractor.icon, T(KINDS.protractor.ar, KINDS.protractor.en), 'c2')
    + btn('square', KINDS.square.icon, T(KINDS.square.ar, KINDS.square.en), 'c3')
    + btn('pen', '✏️', T('القلم', 'Pen'), 'c4')
    + (calculator ? btn('calc', '🧮', T('الحاسبة', 'Calculator'), 'c5') : '')
    + `<button type="button" class="geo-fold" data-fold title="${T('إخفاء الأدوات', 'Hide tools')}" aria-label="${T('إخفاء الأدوات', 'Hide tools')}">⇤</button>`;
  const hud = document.createElement('div'); hud.className = 'geo-hud'; hud.hidden = true; hud.setAttribute('data-noi18n', '');
  document.body.append(layer, dock, hud);
  const mark = (k, on) => { const b = dock.querySelector(`[data-g="${k}"]`); if (b) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); } };

  // ---------- أداة واحدة ----------
  function add(kind) {
    const g = KINDS[kind].make();
    const el = document.createElement('div'); el.className = `geo-inst geo-${kind}`;
    el.style.width = g.W + 'px'; el.style.height = g.H + 'px';
    el.innerHTML = `<svg xmlns="${NS}" width="${g.W}" height="${g.H}" viewBox="0 0 ${g.W} ${g.H}" dir="ltr">${g.svg}</svg>`;
    layer.appendChild(el);
    const it = { kind, el, g, x: innerWidth / 2 - g.W / 2 + g.px, y: Math.min(innerHeight - 140, innerHeight / 2 + g.H / 2 - 40) + (g.py ? 0 : -g.H / 2), a: 0, t: 45 };
    if (kind === 'square') it.y = Math.min(innerHeight - 120, innerHeight / 2 + g.H / 2);
    el.style.transformOrigin = `${g.px}px ${g.py}px`;
    items[kind] = it;
    apply(it); bind(it); select(it);
    return it;
  }
  function apply(it) {
    it.a = ((it.a % 360) + 360) % 360;
    it.el.style.transform = `translate(${it.x - it.g.px}px, ${it.y - it.g.py}px) rotate(${-it.a}deg)`;
    if (it.kind === 'protractor') {
      const { px: ox, py: oy, R } = it.g, rad = (it.t * Math.PI) / 180, ex = ox + (R + 26) * Math.cos(rad), ey = oy - (R + 26) * Math.sin(rad);
      const ln = it.el.querySelector('[data-arm-line]'), kn = it.el.querySelector('[data-arm]');
      ln.setAttribute('x2', r1(ex)); ln.setAttribute('y2', r1(ey)); kn.setAttribute('cx', r1(ex)); kn.setAttribute('cy', r1(ey));
      it.el.querySelector('[data-read]').textContent = `${it.t}°`;
    }
    if (sel === it) hudInfo();
  }
  // نقطة الشاشة → إحداثيات الأداة المحلية (حول نقطة الارتكاز)
  const local = (it, cx, cy) => { const dx = cx - it.x, dy = cy - it.y, r = (it.a * Math.PI) / 180; return { lx: dx * Math.cos(r) - dy * Math.sin(r), ly: dx * Math.sin(r) + dy * Math.cos(r) }; };
  function bind(it) {
    it.el.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      e.preventDefault(); e.stopPropagation(); select(it);
      const rot = e.target.closest('[data-rot]'), arm = e.target.closest('[data-arm]');
      const sx = e.clientX, sy = e.clientY, x0 = it.x, y0 = it.y, a0 = it.a, ang = (cx, cy) => (Math.atan2(-(cy - it.y), cx - it.x) * 180) / Math.PI, s0 = ang(sx, sy);
      it.el.setPointerCapture(e.pointerId); it.el.classList.add('moving');
      const mv = (ev) => {
        if (arm) {
          const { lx, ly } = local(it, ev.clientX, ev.clientY);
          let t = (Math.atan2(-ly, lx) * 180) / Math.PI;
          if (t < 0) t = lx >= 0 ? 0 : 180;
          it.t = Math.round(Math.max(0, Math.min(180, t)));
        } else if (rot) {
          let a = a0 + (ang(ev.clientX, ev.clientY) - s0);
          a = ev.shiftKey ? Math.round(a / 15) * 15 : Math.round(a);
          it.a = a;
        } else {
          it.x = Math.max(-it.g.W + 60, Math.min(innerWidth - 40, x0 + ev.clientX - sx));
          it.y = Math.max(20, Math.min(innerHeight - 20, y0 + ev.clientY - sy));
        }
        apply(it);
      };
      const up = () => { it.el.removeEventListener('pointermove', mv); it.el.removeEventListener('pointerup', up); it.el.removeEventListener('pointercancel', up); it.el.classList.remove('moving'); };
      it.el.addEventListener('pointermove', mv); it.el.addEventListener('pointerup', up); it.el.addEventListener('pointercancel', up);
    });
  }
  function remove(kind) {
    const it = items[kind]; if (!it) return;
    it.el.remove(); delete items[kind]; mark(kind, false);
    if (sel === it) { sel = null; const rest = Object.values(items); rest.length ? select(rest[rest.length - 1]) : (hud.hidden = true); }
  }
  function select(it) {
    sel = it;
    Object.values(items).forEach((o) => o.el.classList.toggle('sel', o === it));
    layer.appendChild(it.el); // الأداة المختارة فوق غيرها
    hud.hidden = false;
    const K = KINDS[it.kind];
    hud.innerHTML = `<div class="gh-title"><span class="gi">${K.icon}</span><b>${T(K.ar, K.en)}</b></div>
      <div class="gh-read" data-r="read"></div>
      <div class="gh-ctl">
        <button type="button" data-d="-15" title="${T('تدوير 15° عكس عقارب الساعة', 'Rotate 15° counter-clockwise')}">↺ 15°</button>
        <button type="button" data-d="-1">↺ 1°</button>
        <button type="button" data-d="1">↻ 1°</button>
        <button type="button" data-d="15">↻ 15°</button>
        <button type="button" data-z>${T('⟲ تصفير', '⟲ Reset')}</button>
        <button type="button" class="gh-x" data-x title="${T('إزالة الأداة', 'Remove tool')}">✕</button>
      </div>
      <div class="gh-tip">${T('اسحب الأداة لتحريكها، واسحب المقبض ⟳ لتدويرها' + (it.kind === 'protractor' ? '، واسحب الذراع الزرقاء لقراءة الزاوية.' : '.'), 'Drag the tool to move it and drag ⟳ to rotate it' + (it.kind === 'protractor' ? '; drag the blue arm to read an angle.' : '.'))}</div>`;
    // ↺ عكس عقارب الساعة يزيد الزاوية، و↻ مع عقارب الساعة ينقصها
    hud.querySelectorAll('[data-d]').forEach((b) => (b.onclick = () => { it.a -= +b.dataset.d; apply(it); }));
    hud.querySelector('[data-z]').onclick = () => { it.a = 0; if (it.kind === 'protractor') it.t = 45; apply(it); };
    hud.querySelector('[data-x]').onclick = () => remove(it.kind);
    hudInfo();
  }
  function hudInfo() {
    const box = hud.querySelector('[data-r=read]'); if (!box || !sel) return;
    const rot = `${T('الدوران', 'Rotation')}: <b dir="ltr">${sel.a > 180 ? sel.a - 360 : sel.a}°</b>`;
    box.innerHTML = sel.kind === 'protractor'
      ? `${T('الزاوية', 'Angle')}: <b class="big" dir="ltr">${sel.t}°</b> <span class="muted">(${T('المقياس الداخلي', 'inner scale')} <b dir="ltr">${180 - sel.t}°</b>)</span> · ${rot}`
      : rot;
  }

  // ---------- القلم على الشاشة (مسودة لا تُحفظ) ----------
  function openPen() {
    if (pen) return;
    const cv = document.createElement('canvas'); cv.className = 'geo-pen';
    const bar = document.createElement('div'); bar.className = 'geo-penbar'; bar.setAttribute('data-noi18n', '');
    const cols = [['#1d4ed8', T('أزرق', 'Blue')], ['#dc2626', T('أحمر', 'Red')], ['#15803d', T('أخضر', 'Green')]];
    bar.innerHTML = `${cols.map(([c, n], i) => `<button type="button" class="sw ${i ? '' : 'on'}" data-c="${c}" style="--c:${c}" title="${n}" aria-label="${n}"></button>`).join('')}
      <button type="button" data-c="hl" title="${T('قلم تظليل', 'Highlighter')}">🖍️</button>
      <button type="button" data-c="er" title="${T('ممحاة', 'Eraser')}">🧽</button>
      <button type="button" data-undo title="${T('تراجع', 'Undo')}">↶</button>
      <button type="button" data-clr title="${T('مسح الكل', 'Clear all')}">🗑️</button>
      <span class="pb-note">${T('مسودة على الشاشة — لا تُحفظ', 'Screen scratch — not saved')}</span>
      <button type="button" class="gh-x" data-done title="${T('إغلاق القلم', 'Close pen')}">✕</button>`;
    document.body.append(cv, bar);
    const g = cv.getContext('2d'), strokes = []; let mode = '#1d4ed8', cur = null;
    const size = () => { const d = devicePixelRatio || 1; cv.width = innerWidth * d; cv.height = innerHeight * d; g.setTransform(d, 0, 0, d, 0, 0); redraw(); };
    function redraw() {
      g.clearRect(0, 0, cv.width, cv.height);
      for (const s of strokes) {
        g.globalCompositeOperation = s.m === 'er' ? 'destination-out' : 'source-over';
        g.strokeStyle = s.m === 'hl' ? 'rgba(250,204,21,.38)' : s.m === 'er' ? '#000' : s.m;
        g.lineWidth = s.m === 'hl' ? 18 : s.m === 'er' ? 26 : 3; g.lineCap = 'round'; g.lineJoin = 'round';
        g.beginPath(); s.p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (s.p.length === 1) g.lineTo(s.p[0][0] + 0.1, s.p[0][1]); g.stroke();
      }
      g.globalCompositeOperation = 'source-over';
    }
    cv.onpointerdown = (e) => { cur = { m: mode, p: [[e.clientX, e.clientY]] }; strokes.push(cur); cv.setPointerCapture(e.pointerId); redraw(); };
    cv.onpointermove = (e) => { if (!cur) return; cur.p.push([e.clientX, e.clientY]); redraw(); };
    cv.onpointerup = cv.onpointercancel = () => { cur = null; };
    bar.querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => { mode = b.dataset.c; bar.querySelectorAll('[data-c]').forEach((x) => x.classList.toggle('on', x === b)); }));
    bar.querySelector('[data-undo]').onclick = () => { strokes.pop(); redraw(); };
    bar.querySelector('[data-clr]').onclick = () => { strokes.length = 0; redraw(); };
    bar.querySelector('[data-done]').onclick = closePen;
    addEventListener('resize', size); size();
    pen = { cv, bar, size, clear: () => { strokes.length = 0; redraw(); } };
    mark('pen', true);
  }
  function closePen() { if (!pen) return; removeEventListener('resize', pen.size); pen.cv.remove(); pen.bar.remove(); pen = null; mark('pen', false); }

  // ---------- الأزرار ----------
  let calcOpen = false;
  dock.querySelectorAll('[data-g]').forEach((b) => (b.onclick = () => {
    const k = b.dataset.g;
    if (k === 'pen') return pen ? closePen() : openPen();
    if (k === 'calc') { if (calcOpen && document.querySelector('.tools-panel')) { closeTools(); calcOpen = false; mark('calc', false); } else { openTools({ calculator: true }); calcOpen = true; mark('calc', true); document.querySelector('.tools-panel')?.classList.add('docked'); const x = document.querySelector('.tools-panel [data-x]'); if (x) x.addEventListener('click', () => { calcOpen = false; mark('calc', false); }); } return; }
    if (items[k]) remove(k); else { add(k); mark(k, true); }
  }));
  dock.querySelector('[data-fold]').onclick = () => { dock.classList.toggle('folded'); };
  const onKey = (e) => {
    if (!sel || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) return;
    const step = e.shiftKey ? 10 : 2;
    if (e.key === 'ArrowLeft') sel.x -= step; else if (e.key === 'ArrowRight') sel.x += step; else if (e.key === 'ArrowUp') sel.y -= step; else if (e.key === 'ArrowDown') sel.y += step; else return;
    e.preventDefault(); apply(sel);
  };
  addEventListener('keydown', onKey);

  return {
    clearPen() { if (pen) pen.clear(); },
    destroy() { closePen(); if (calcOpen) closeTools(); removeEventListener('keydown', onKey); layer.remove(); dock.remove(); hud.remove(); },
  };
}
