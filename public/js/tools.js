// أدوات الطالب في التدريب: آلة حاسبة ومسودة للرسم، في لوحة عائمة تُسحب وتُغلق.
// الآلة الحاسبة تحلل التعبير بنفسها (دون eval).

/** يحسب تعبيرًا حسابيًا: + − × ÷ ^ والأقواس والجذر √ والنسبة ٪ */
export function calc(src) {
  const s = String(src).replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/,/g, '.').replace(/\s+/g, '');
  let i = 0;
  const peek = () => s[i];
  function num() {
    const m = /^\d*\.?\d+(e[+-]?\d+)?/i.exec(s.slice(i));
    if (!m) throw new Error('تعبير غير صحيح');
    i += m[0].length; return parseFloat(m[0]);
  }
  function atom() {
    if (peek() === '(') { i++; const v = expr(); if (peek() !== ')') throw new Error('قوس ناقص'); i++; return v; }
    if (peek() === '√') { i++; const v = unary(); if (v < 0) throw new Error('لا جذر لعدد سالب'); return Math.sqrt(v); }
    return num();
  }
  function post() { let v = atom(); while (peek() === '%' || peek() === '٪') { i++; v /= 100; } return v; }
  function unary() { if (peek() === '-') { i++; return -unary(); } if (peek() === '+') { i++; return unary(); } return post(); }
  function power() { const b = unary(); if (peek() === '^') { i++; return Math.pow(b, power()); } return b; }
  function term() {
    let v = power();
    for (;;) {
      if (peek() === '*') { i++; v *= power(); } else if (peek() === '/') { i++; const d = power(); if (d === 0) throw new Error('لا قسمة على صفر'); v /= d; } else if (peek() === '(' || peek() === '√') { v *= power(); } else return v;
    }
  }
  function expr() { let v = term(); for (;;) { if (peek() === '+') { i++; v += term(); } else if (peek() === '-') { i++; v -= term(); } else return v; } }
  if (!s) return 0;
  const v = expr();
  if (i < s.length) throw new Error('تعبير غير صحيح');
  if (!isFinite(v)) throw new Error('الناتج غير معرّف');
  return Math.round(v * 1e10) / 1e10;
}

let panel = null;
export function closeTools() { if (panel) { panel.remove(); panel = null; } }

/** زر يفتح لوحة الأدوات */
export function toolsButton(opts = {}) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'btn sea'; b.textContent = opts.calculator === false ? '📝 المسودة' : '🧮 الحاسبة والمسودة';
  b.onclick = () => openTools(opts);
  return b;
}

export function openTools({ calculator = true } = {}) {
  if (panel) { panel.classList.add('flash'); setTimeout(() => panel && panel.classList.remove('flash'), 400); return; }
  panel = document.createElement('div');
  panel.className = 'tools-panel';
  panel.innerHTML = `<div class="tp-head" data-drag><b>🧮 الأدوات</b><span class="spacer"></span>
      ${calculator ? '<button type="button" class="btn sm" data-tab="calc">الحاسبة</button>' : ''}<button type="button" class="btn sm" data-tab="pad">المسودة</button>
      <button type="button" class="btn sm ghost" data-x aria-label="إغلاق">✕</button></div>
    <div class="tp-body">
      ${calculator ? `<div data-p="calc"><input class="tp-screen" dir="ltr" data-r="scr" placeholder="0" inputmode="decimal" aria-label="التعبير"><div class="tp-res" dir="ltr" data-r="res">&nbsp;</div>
        <div class="tp-keys" dir="ltr">${['C', '(', ')', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '0', '.', '√', '^', '⌫', '%', 'Ans', '='].map((k) => `<button type="button" data-k="${k}" class="${k === '=' ? 'eq' : /[÷×−+^]/.test(k) ? 'op' : ''}">${k}</button>`).join('')}</div>
        <div class="tp-hist small muted" data-r="hist"></div></div>` : ''}
      <div data-p="pad" ${calculator ? 'hidden' : ''}><div class="row" style="gap:6px;margin-bottom:6px"><button type="button" class="btn sm" data-pen="#1f2a44">✏️ قلم</button><button type="button" class="btn sm" data-pen="#c0392b">🔴</button><button type="button" class="btn sm" data-pen="erase">🧽 ممحاة</button><span class="spacer"></span><button type="button" class="btn sm" data-clear>مسح الكل</button></div>
        <canvas data-r="cv" width="560" height="380"></canvas></div>
    </div>`;
  document.body.appendChild(panel);
  const $ = (s) => panel.querySelector(s);
  $('[data-x]').onclick = closeTools;
  const tabs = (t) => panel.querySelectorAll('[data-p]').forEach((p) => (p.hidden = p.dataset.p !== t));
  panel.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => tabs(b.dataset.tab)));
  // السحب
  const head = $('[data-drag]');
  head.onpointerdown = (e) => {
    if (e.target.closest('button')) return;
    const r = panel.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    const mv = (ev) => { panel.style.left = Math.max(0, Math.min(innerWidth - 80, ev.clientX - dx)) + 'px'; panel.style.top = Math.max(0, Math.min(innerHeight - 40, ev.clientY - dy)) + 'px'; panel.style.right = 'auto'; panel.style.bottom = 'auto'; };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); };
    addEventListener('pointermove', mv); addEventListener('pointerup', up);
  };
  // الحاسبة
  if (calculator) {
    const scr = $('[data-r=scr]'), res = $('[data-r=res]'), hist = $('[data-r=hist]');
    let ans = 0; const H = [];
    const run = () => {
      try { const v = calc(scr.value.replace(/Ans/g, `(${ans})`)); H.unshift(`${scr.value} = ${v}`); H.length = Math.min(H.length, 4); ans = v; res.textContent = '= ' + v; hist.innerHTML = H.map((h) => `<div dir="ltr">${h.replace(/[<>&]/g, '')}</div>`).join(''); scr.value = String(v); } catch (e) { res.textContent = e.message; }
    };
    const preview = () => { try { const t = scr.value.trim(); res.textContent = t ? '= ' + calc(t.replace(/Ans/g, `(${ans})`)) : ' '; } catch { res.textContent = ' '; } };
    scr.oninput = preview;
    scr.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); run(); } };
    panel.querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => {
      const k = b.dataset.k;
      if (k === '=') run(); else if (k === 'C') { scr.value = ''; res.innerHTML = '&nbsp;'; } else if (k === '⌫') { scr.value = scr.value.replace(/Ans$|.$/, ''); preview(); } else { scr.value += k; preview(); }
      scr.focus();
    }));
  }
  // المسودة
  const cv = $('[data-r=cv]'), g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
  g.strokeStyle = '#eef1f6'; for (let x = 0; x < cv.width; x += 20) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, cv.height); g.stroke(); } for (let y = 0; y < cv.height; y += 20) { g.beginPath(); g.moveTo(0, y); g.lineTo(cv.width, y); g.stroke(); }
  let pen = '#1f2a44', draw = false, last = null;
  panel.querySelectorAll('[data-pen]').forEach((b) => (b.onclick = () => { pen = b.dataset.pen; }));
  $('[data-clear]').onclick = () => { g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); };
  const pt = (e) => { const r = cv.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * cv.width, y: ((e.clientY - r.top) / r.height) * cv.height }; };
  cv.onpointerdown = (e) => { draw = true; last = pt(e); cv.setPointerCapture(e.pointerId); };
  cv.onpointermove = (e) => {
    if (!draw) return; const p = pt(e);
    g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = pen === 'erase' ? 22 : 3; g.strokeStyle = pen === 'erase' ? '#fff' : pen;
    g.beginPath(); g.moveTo(last.x, last.y); g.lineTo(p.x, p.y); g.stroke(); last = p;
  };
  cv.onpointerup = cv.onpointercancel = () => { draw = false; };
}
