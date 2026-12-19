// الرسم بالقلم مباشرة فوق أشكال السؤال وصوره (مثل أداة القلم في eTIMSS).
// الخطوط تُحفظ بإحداثيات نسبية (0..1) فتبقى في مكانها مهما تغيّر حجم الشاشة،
// وتُخزَّن مع الإجابة في answers[qid].ink = { [رقم الشكل]: [ {c, w, p:[x,y,x,y,...]} ] }
// ويراها المصحح فوق الشكل نفسه.

export const INK_COLORS = ['#d7263d', '#1d4ed8', '#15803d', '#111827'];
const WIDTHS = [4, 9]; // سُمك الخط بأجزاء من الألف من عرض الشكل
const MAX_STROKES = 300, MAX_POINTS = 1500;

/** هل في الحبر رسم فعلي؟ */
export function inkHas(ink) {
  if (!ink || typeof ink !== 'object') return false;
  return Object.values(ink).some((a) => Array.isArray(a) && a.some((s) => s && Array.isArray(s.p) && s.p.length >= 2));
}

/** الأشكال القابلة للرسم في سؤال معروض — نفس الترتيب في شاشة الطالب وشاشة المصحح */
export function figureHosts(root) {
  const out = [];
  root.querySelectorAll('.qfig img, .qfig > svg, .qfig .fig svg, .qstem img, .markimg img').forEach((fig) => {
    if (fig.closest('.optimg') || fig.closest('.chip') || fig.closest('.opt')) return;
    const host = fig.closest('.markimg') || fig.closest('.fig') || fig;
    if (!out.some((o) => o.host === host)) out.push({ host, fig });
  });
  return out;
}

/** يلفّ الشكل بطبقة رسم. يعيد واجهة للتحكم بها. */
export function attachInk(host, { strokes = [], readOnly = false, onChange } = {}) {
  let wrap = host;
  if (host.tagName === 'IMG' || host.tagName === 'svg' || host.tagName === 'SVG') {
    wrap = document.createElement('span');
    wrap.className = 'inkwrap';
    host.replaceWith(wrap);
    wrap.appendChild(host);
  } else wrap.classList.add('inkhost');
  const cv = document.createElement('canvas');
  cv.className = 'inklayer';
  cv.setAttribute('aria-hidden', 'true');
  wrap.appendChild(cv);
  const ctx = cv.getContext('2d');
  let data = Array.isArray(strokes) ? strokes.filter((s) => s && Array.isArray(s.p)) : [];
  const undo = [];
  let on = false, color = INK_COLORS[0], width = WIDTHS[0], eraser = false, cur = null;

  function size() {
    const r = wrap.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    if (cv.width !== w * dpr || cv.height !== h * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h };
  }
  function drawStroke(s, w, h) {
    const p = s.p; if (p.length < 2) return;
    ctx.strokeStyle = s.c; ctx.lineWidth = Math.max(1.5, (s.w / 1000) * w); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(p[0] * w, p[1] * h);
    if (p.length === 2) ctx.lineTo(p[0] * w + 0.1, p[1] * h);
    for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i] * w, p[i + 1] * h);
    ctx.stroke();
  }
  function redraw() {
    const { w, h } = size();
    ctx.clearRect(0, 0, w, h);
    for (const s of data) drawStroke(s, w, h);
    if (cur) drawStroke(cur, w, h);
  }
  const ro = new ResizeObserver(redraw); ro.observe(wrap);
  // الصور قد تُحمَّل بعد الربط
  const img = wrap.querySelector('img'); if (img && !img.complete) img.addEventListener('load', redraw, { once: true });

  const pt = (e) => { const r = cv.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]; };
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const emit = () => onChange && onChange(data.slice());
  function eraseAt([x, y]) {
    const r = cv.getBoundingClientRect();
    for (let k = data.length - 1; k >= 0; k--) {
      const p = data[k].p;
      for (let i = 0; i < p.length; i += 2) {
        if (Math.hypot((p[i] - x) * r.width, (p[i + 1] - y) * r.height) < 14) {
          undo.push(data.slice()); data.splice(k, 1); redraw(); emit(); return;
        }
      }
    }
  }
  cv.addEventListener('pointerdown', (e) => {
    if (!on) return;
    e.preventDefault(); cv.setPointerCapture(e.pointerId);
    const p = pt(e);
    if (eraser) { eraseAt(p); cv._erasing = true; return; }
    cur = { c: color, w: width, p: [r3(p[0]), r3(p[1])] };
  });
  cv.addEventListener('pointermove', (e) => {
    if (!on) return;
    if (cv._erasing) { eraseAt(pt(e)); return; }
    if (!cur) return;
    e.preventDefault();
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of evs) {
      const [x, y] = pt(ev), n = cur.p.length;
      if (Math.abs(x - cur.p[n - 2]) + Math.abs(y - cur.p[n - 1]) < 0.002) continue;
      if (n / 2 >= MAX_POINTS) break;
      cur.p.push(r3(x), r3(y));
    }
    redraw();
  });
  const end = () => {
    cv._erasing = false;
    if (!cur) return;
    if (data.length < MAX_STROKES) { undo.push(data.slice()); data.push(cur); emit(); }
    cur = null; redraw();
  };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end); cv.addEventListener('lostpointercapture', end);

  redraw();
  return {
    wrap,
    get active() { return on; },
    setActive(v) { on = !!v && !readOnly; wrap.classList.toggle('inking', on); cv.style.touchAction = on ? 'none' : ''; },
    setColor(c) { color = c; eraser = false; },
    setWidth(i) { width = WIDTHS[i] || WIDTHS[0]; },
    setEraser(v) { eraser = !!v; },
    undo() { if (!undo.length) return; data = undo.pop(); redraw(); emit(); },
    clear() { if (!data.length) return; undo.push(data.slice()); data = []; redraw(); emit(); },
    count: () => data.length,
    destroy() { ro.disconnect(); cv.remove(); },
  };
}

/** شريط أدوات القلم، يظهر فوق الشكل أثناء الرسم */
export function inkToolbar(ink, { onDone } = {}) {
  const bar = document.createElement('div');
  bar.className = 'inkbar';
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', 'أدوات القلم');
  bar.innerHTML = `${INK_COLORS.map((c, i) => `<button type="button" class="inkc${i === 0 ? ' on' : ''}" data-c="${c}" style="--c:${c}" title="لون" aria-label="لون"></button>`).join('')}
    <span class="inksep"></span>
    <button type="button" class="inkt on" data-w="0" title="خط رفيع" aria-label="خط رفيع"><i style="height:3px"></i></button>
    <button type="button" class="inkt" data-w="1" title="خط عريض" aria-label="خط عريض"><i style="height:7px"></i></button>
    <button type="button" class="inkt" data-e title="ممحاة" aria-label="ممحاة">🧽</button>
    <span class="inksep"></span>
    <button type="button" class="inkt" data-u title="تراجع" aria-label="تراجع">↶</button>
    <button type="button" class="inkt" data-x title="مسح الكل" aria-label="مسح الكل">🗑</button>
    <button type="button" class="btn sm primary" data-d>✓ تم</button>`;
  const pick = (sel, b) => { bar.querySelectorAll(sel).forEach((x) => x.classList.toggle('on', x === b)); };
  bar.querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => { ink.setColor(b.dataset.c); pick('[data-c]', b); bar.querySelector('[data-e]').classList.remove('on'); }));
  bar.querySelectorAll('[data-w]').forEach((b) => (b.onclick = () => { ink.setWidth(+b.dataset.w); pick('[data-w]', b); }));
  bar.querySelector('[data-e]').onclick = (e) => { const v = !e.currentTarget.classList.contains('on'); e.currentTarget.classList.toggle('on', v); ink.setEraser(v); if (!v) { const c = bar.querySelector('[data-c].on'); if (c) ink.setColor(c.dataset.c); } };
  bar.querySelector('[data-u]').onclick = () => ink.undo();
  bar.querySelector('[data-x]').onclick = () => { if (ink.count() && confirm('مسح كل ما رسمته على هذا الشكل؟')) ink.clear(); };
  bar.querySelector('[data-d]').onclick = () => onDone && onDone();
  return bar;
}


/** عرض رسم الطالب فوق الأشكال للقراءة فقط (نتيجة الطالب وشاشة المصحح). يعيد الطبقات لإتلافها. */
export function showInk(root, ink) {
  const out = [];
  if (!inkHas(ink)) return out;
  figureHosts(root).forEach(({ host }, fi) => {
    const list = ink[fi];
    if (!Array.isArray(list) || !list.length) return;
    const k = attachInk(host, { strokes: list, readOnly: true });
    k.wrap.classList.add('inkseen');
    out.push(k);
  });
  return out;
}

/** قلم مسودة فوق الأشكال (الاختبار المحاكي): يرسم الطالب للتفكير ولا يُرسل شيء. */
export function scratchPens(root) {
  const inks = [];
  figureHosts(root).forEach(({ host }) => {
    const ink = attachInk(host, {});
    inks.push(ink);
    const pen = document.createElement('button');
    pen.type = 'button'; pen.className = 'btn sm pen'; pen.textContent = '🖊️ ارسم على الشكل';
    const row = document.createElement('div'); row.className = 'figsend'; row.appendChild(pen);
    ink.wrap.after(row);
    let bar = null;
    ink.stop = () => { ink.setActive(false); if (bar) { bar.remove(); bar = null; } pen.classList.remove('on'); };
    pen.onclick = () => {
      if (ink.active) return ink.stop();
      inks.forEach((k) => k !== ink && k.stop());
      ink.setActive(true); bar = inkToolbar(ink, { onDone: ink.stop }); ink.wrap.before(bar); pen.classList.add('on');
    };
  });
  return inks;
}
