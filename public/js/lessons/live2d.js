// «المشهد الحي»: يحوّل أي صورة (صورة سؤال أو صورة يرفعها المستخدم) إلى مشهد متحرك.
// يفصل عناصر الصورة تلقائيًا (أو يدويًا بأداة القص)، ويملأ مكانها من الخلفية، ويحرّك كل عنصر بحركة يختارها المستخدم.
// كل شيء يجري في المتصفح: لا تُرسل الصورة إلى أي خادم أو خدمة خارجية.
import { el, esc, modal, toast } from '../ui.js';
import { segmentParts } from './fig3d.js';

const ANIMS = [
  ['none', '⏹️ ثابت'], ['sway', '🌿 تمايل'], ['hop', '🐸 قفز'], ['walk', '🚶 مشي'], ['fly', '🦅 طيران'],
  ['swim', '🐟 سباحة'], ['crawl', '🐍 زحف (تموّج)'], ['spin', '🔄 دوران'], ['breathe', '💓 تنفّس'],
];

/** ملء الفراغ خلف العناصر من الألوان المحيطة (طريقة دفع وسحب متعددة المستويات) */
function inpaint(img, hole) {
  const { width: w, height: h, data } = img;
  const levels = [];
  let cw = w, ch = h, R = new Float32Array(w * h), G = new Float32Array(w * h), B = new Float32Array(w * h), A = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) { const a = hole[i] ? 0 : 1; A[i] = a; R[i] = data[i * 4] * a; G[i] = data[i * 4 + 1] * a; B[i] = data[i * 4 + 2] * a; }
  levels.push({ w: cw, h: ch, R, G, B, A });
  while (cw > 2 || ch > 2) {
    const nw = Math.max(1, cw >> 1), nh = Math.max(1, ch >> 1), p = levels[levels.length - 1];
    const r = new Float32Array(nw * nh), g = new Float32Array(nw * nh), b = new Float32Array(nw * nh), a = new Float32Array(nw * nh);
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
      let sr = 0, sg = 0, sb = 0, sa = 0;
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) { const X = Math.min(cw - 1, x * 2 + dx), Y = Math.min(ch - 1, y * 2 + dy), j = Y * cw + X; sr += p.R[j]; sg += p.G[j]; sb += p.B[j]; sa += p.A[j]; }
      const i = y * nw + x; r[i] = sr / 4; g[i] = sg / 4; b[i] = sb / 4; a[i] = sa / 4;
    }
    cw = nw; ch = nh; levels.push({ w: cw, h: ch, R: r, G: g, B: b, A: a });
  }
  for (let l = levels.length - 2; l >= 0; l--) {
    const f = levels[l], c = levels[l + 1];
    for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
      const i = y * f.w + x, a = Math.min(1, f.A[i]); if (a >= 1) continue;
      // استيفاء ثنائي الخط من المستوى الأخشن، فيأتي الملء ناعمًا بلا مربعات
      const fx = Math.min(c.w - 1, Math.max(0, (x + 0.5) / 2 - 0.5)), fy = Math.min(c.h - 1, Math.max(0, (y + 0.5) / 2 - 0.5));
      const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(c.w - 1, x0 + 1), y1 = Math.min(c.h - 1, y0 + 1), ax = fx - x0, ay = fy - y0, k = 1 - a;
      let r = 0, gg = 0, b = 0;
      for (const [X, Y, wgt] of [[x0, y0, (1 - ax) * (1 - ay)], [x1, y0, ax * (1 - ay)], [x0, y1, (1 - ax) * ay], [x1, y1, ax * ay]]) { const j = Y * c.w + X, ca = c.A[j] || 1e-6; r += wgt * c.R[j] / ca; gg += wgt * c.G[j] / ca; b += wgt * c.B[j] / ca; }
      f.R[i] += k * r; f.G[i] += k * gg; f.B[i] += k * b; f.A[i] = 1;
    }
  }
  const L0 = levels[0];
  for (let i = 0; i < w * h; i++) if (hole[i]) { data[i * 4] = L0.R[i]; data[i * 4 + 1] = L0.G[i]; data[i * 4 + 2] = L0.B[i]; data[i * 4 + 3] = 255; }
  return img;
}

/** يقترح حركة طبيعية من شكل العنصر وموضعه في الصورة */
function suggest(p, W, H) {
  const w = p.X1 - p.X0, h = p.Y1 - p.Y0, cy = (p.Y0 + p.Y1) / 2 / H, ar = w / Math.max(1, h);
  if (ar > 2.2) return { anim: 'crawl', amp: 1 };
  if (cy < 0.33 && ar > 0.9) return { anim: 'fly', amp: 1 };
  if (h > w * 1.25 && p.Y1 > H * 0.6) return { anim: 'sway', amp: 1 };
  if (ar > 1.4) return { anim: 'walk', amp: 1 };
  return { anim: 'hop', amp: 1 };
}

/**
 * يبني المشهد الحي داخل عنصر host من صورة (عنصر Image).
 * يعيد دالة للتنظيف.
 */
export function mountLiveScene(host, img, { onReplace } = {}) {
  host.innerHTML = '';
  const root = el(`<div class="live2d">
    <div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:8px">
      <button class="btn sm primary" data-a="play">⏸ إيقاف</button>
      <button class="btn sm" data-a="reset">↺ إعادة ضبط</button>
      <button class="btn sm gold" data-a="auto">✨ حركة تلقائية لكل العناصر</button>
      <button class="btn sm" data-a="lasso">✂️ قص عنصر يدويًا</button>
      ${onReplace ? '<label class="btn sm" style="cursor:pointer">📷 ارفع صورة أخرى<input type="file" accept="image/*" data-a="file" hidden></label>' : ''}
      <button class="btn sm" data-a="png">💾 احفظ لقطة</button>
      <button class="btn sm sea" data-a="film">🎞️ حوّله إلى فيلم</button>
      <label style="display:inline-flex;gap:6px;align-items:center;margin-inline-start:8px"><b>السرعة العامة</b><input type="range" min="0" max="3" step="0.05" value="1" data-a="gspeed" style="width:110px"></label>
    </div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-start">
      <div style="flex:1 1 520px;min-width:280px;position:relative;line-height:0">
        <canvas data-r="cv" style="width:100%;border-radius:12px;background:#fff;touch-action:none;cursor:default;box-shadow:0 2px 10px rgba(0,0,0,.12)"></canvas>
        <div data-r="tip" style="position:absolute;bottom:8px;right:8px;background:rgba(0,0,0,.6);color:#fff;padding:3px 10px;border-radius:8px;font-size:.85rem;line-height:1.6"></div>
      </div>
      <div data-r="panel" class="card tight" style="flex:0 1 300px;min-width:240px;line-height:1.6"></div>
    </div>
  </div>`);
  host.appendChild(root);
  const $ = (s) => root.querySelector(s);
  const cv = $('[data-r=cv]'), ctx = cv.getContext('2d'), tip = $('[data-r=tip]'), panel = $('[data-r=panel]');
  const W = img.width, H = img.height;
  cv.width = W; cv.height = H;
  // نسخة العمل من الخلفية
  const bg = document.createElement('canvas'); bg.width = W; bg.height = H;
  const bgx = bg.getContext('2d', { willReadFrequently: true }); bgx.fillStyle = '#fff'; bgx.fillRect(0, 0, W, H); bgx.drawImage(img, 0, 0);
  const original = bgx.getImageData(0, 0, W, H);
  let els = [], sel = null, playing = true, gspeed = 1, t = 0, raf = 0, alive = true, last = performance.now(), lasso = null;
  const film = { on: false };

  const addElement = (canvas, X0, Y0, name) => {
    const p = { X0, Y0, X1: X0 + canvas.width, Y1: Y0 + canvas.height };
    const s = suggest(p, W, H);
    const e = { id: els.length + 1, name: name || `العنصر ${els.length + 1}`, cv: canvas, w: canvas.width, h: canvas.height,
      home: { x: X0 + canvas.width / 2, y: Y0 + canvas.height, rot: 0, scale: 1, flip: false },
      x: 0, y: 0, rot: 0, scale: 1, flip: false, anim: s.anim, speed: 1, dir: -1, amp: s.amp, phase: Math.random() * 6.28, travel: 0 };
    Object.assign(e, { x: e.home.x, y: e.home.y });
    els.push(e); return e;
  };
  const rebuildBackground = () => {
    // كل البكسلات المغطاة بالعناصر (في مواضعها الأصلية) تُملأ من الخلفية
    const hole = new Uint8Array(W * H);
    for (const e of els) {
      const d = e.cv.getContext('2d').getImageData(0, 0, e.w, e.h).data, X0 = Math.round(e.home.x - e.w / 2), Y0 = Math.round(e.home.y - e.h);
      for (let y = 0; y < e.h; y++) for (let x = 0; x < e.w; x++) if (d[(y * e.w + x) * 4 + 3] > 20) {
        // نوسّع الفراغ قليلًا حتى لا تبقى حافة العنصر في الخلفية
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const X = X0 + x + dx, Y = Y0 + y + dy; if (X >= 0 && Y >= 0 && X < W && Y < H) hole[Y * W + X] = 1; }
      }
    }
    const im = new ImageData(new Uint8ClampedArray(original.data), W, H);
    bgx.putImageData(inpaint(im, hole), 0, 0);
  };

  // ---------- الفصل التلقائي ----------
  const seg = segmentParts(img);
  if (seg) seg.parts.slice().sort((a, b) => (b.X0 + b.X1) - (a.X0 + a.X1)).forEach((p) => addElement(p.cv, p.X0, p.Y0));
  rebuildBackground();

  // ---------- الرسم ----------
  const animState = (e) => {
    const k = t * e.speed * gspeed, A = e.amp, P = e.phase;
    const o = { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1, wave: 0, flip: false };
    switch (e.anim) {
      case 'sway': o.rot = Math.sin(k * 2 + P) * 0.12 * A; break;
      case 'hop': { const s = Math.abs(Math.sin(k * 2.4 + P)); o.dy = -s * e.h * 0.25 * A; o.sy = 1 - (1 - s) * 0.12 * A; o.sx = 1 + (1 - s) * 0.08 * A; break; }
      case 'walk': o.dx = e.dir * ((k * 60 * A) % (W + e.w)); o.dy = -Math.abs(Math.sin(k * 6 + P)) * e.h * 0.05; o.rot = Math.sin(k * 6 + P) * 0.04; o.flip = e.dir > 0; break;
      case 'fly': o.dx = e.dir * ((k * 80 * A) % (W + e.w)); o.dy = Math.sin(k * 2.5 + P) * e.h * 0.35 * A; o.rot = Math.cos(k * 2.5 + P) * 0.12; o.sy = 1 + Math.sin(k * 14) * 0.06; o.flip = e.dir > 0; break;
      case 'swim': o.dx = e.dir * ((k * 45 * A) % (W + e.w)); o.dy = Math.sin(k * 1.8 + P) * e.h * 0.15; o.wave = 0.06 * A; o.flip = e.dir > 0; break;
      case 'crawl': o.dx = e.dir * ((k * 30 * A) % (W + e.w)); o.wave = 0.12 * A; o.flip = e.dir > 0; break;
      case 'spin': o.rot = k * 1.5 * e.dir * A; break;
      case 'breathe': { const s = 1 + Math.sin(k * 2 + P) * 0.06 * A; o.sx = s; o.sy = s; break; }
      default: break;
    }
    return o;
  };
  /** يحوّل موضع العنصر إلى داخل المشهد (المشي والطيران يلتفّان من الطرف الآخر) */
  const wrapX = (x, e) => { const span = W + e.w * e.scale; let v = x; while (v < -e.w * e.scale / 2) v += span; while (v > W + e.w * e.scale / 2) v -= span; return v; };
  const drawEl = (e, o) => {
    const x = wrapX(e.x + o.dx, e), y = e.y + o.dy, flip = e.flip !== o.flip;
    const fs = e._fs || 1;
    ctx.save(); ctx.translate(x, y); ctx.rotate(e.rot + o.rot); ctx.scale((flip ? -1 : 1) * e.scale * o.sx * fs, e.scale * o.sy * fs);
    // ظل ناعم تحت العنصر
    ctx.save(); ctx.globalAlpha = 0.18; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(0, -o.dy / Math.max(0.2, e.scale), e.w * 0.38, Math.max(3, e.h * 0.05), 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    if (o.wave) {
      // تموّج الجسم: شرائح رأسية تتحرك موجيًا (للثعبان والسمكة)
      const strips = Math.min(60, Math.max(12, Math.round(e.w / 8))), sw = e.w / strips;
      for (let i = 0; i < strips; i++) { const off = Math.sin(t * e.speed * gspeed * 6 + i * 0.5 + e.phase) * e.h * o.wave; ctx.drawImage(e.cv, i * sw, 0, sw + 1, e.h, -e.w / 2 + i * sw, -e.h + off, sw + 1, e.h); }
    } else ctx.drawImage(e.cv, -e.w / 2, -e.h);
    ctx.restore();
    e._box = { x, y, rot: e.rot + o.rot, sw: e.w * e.scale * o.sx, sh: e.h * e.scale * o.sy };
  };
  const handles = (e) => {
    const b = e._box; if (!b) return null;
    const c = Math.cos(b.rot), s = Math.sin(b.rot), P = (lx, ly) => ({ x: b.x + lx * c - ly * s, y: b.y + lx * s + ly * c });
    return { rot: P(0, -b.sh - 30), scale: P(b.sw / 2, 0), corners: [P(-b.sw / 2, 0), P(b.sw / 2, 0), P(b.sw / 2, -b.sh), P(-b.sw / 2, -b.sh)], top: P(0, -b.sh) };
  };
  const frame = (now) => {
    if (!alive) return; raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now; if (playing) t += dt;
    const cam = film.on ? film.step(playing ? dt : 0) : null;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H);
    if (cam) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.translate(W / 2, H / 2); ctx.scale(cam.z, cam.z); ctx.translate(-cam.x, -cam.y); }
    ctx.drawImage(bg, 0, 0);
    for (const e of els) {
      if (e.hidden) continue;
      const a = film.on ? e._fa || 0 : 1; if (a <= 0) continue;
      ctx.globalAlpha = a; drawEl(e, animState(e)); ctx.globalAlpha = 1;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (film.on) { film.overlay(); return; }
    const lw = Math.max(2, W / 400);
    if (sel && !sel.hidden) {
      const hd = handles(sel);
      if (hd) {
        ctx.save(); ctx.strokeStyle = '#0e5a7a'; ctx.lineWidth = lw; ctx.setLineDash([lw * 4, lw * 3]); ctx.beginPath(); hd.corners.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
        ctx.beginPath(); ctx.moveTo(hd.top.x, hd.top.y); ctx.lineTo(hd.rot.x, hd.rot.y); ctx.stroke();
        for (const [p, col] of [[hd.rot, '#ffb703'], [hd.scale, '#2a9d8f']]) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(p.x, p.y, lw * 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
        ctx.restore();
      }
    }
    if (lasso && lasso.pts.length) { ctx.save(); ctx.strokeStyle = '#d62828'; ctx.lineWidth = lw; ctx.setLineDash([lw * 3, lw * 2]); ctx.beginPath(); lasso.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke(); ctx.restore(); }
  };
  raf = requestAnimationFrame(frame);

  // ---------- لوحة العنصر المحدد ----------
  const drawPanel = () => {
    if (!els.length && !sel) { panel.innerHTML = '<b>لم يُعثر على عناصر منفصلة تلقائيًا.</b><p class="small muted">استخدم «✂️ قص عنصر يدويًا»: ارسم حول العنصر بالسحب، فيصير عنصرًا مستقلًا يمكن تحريكه.</p>'; return; }
    if (!sel) { panel.innerHTML = `<b>العناصر (${els.length})</b><p class="small muted" style="margin:4px 0">انقر على أي عنصر في الصورة لتحديده والتحكم به.</p><div class="row" style="gap:4px;flex-wrap:wrap">${els.map((e) => `<button class="btn sm" data-pick="${e.id}">${esc(e.name)}</button>`).join('')}</div>`; panel.querySelectorAll('[data-pick]').forEach((b) => (b.onclick = () => { sel = els.find((e) => e.id === +b.dataset.pick); drawPanel(); })); return; }
    const e = sel;
    panel.innerHTML = `<div class="row" style="justify-content:space-between"><b>${esc(e.name)}</b><button class="btn sm" data-p="close">✕</button></div>
      <label class="small" style="display:block;margin-top:6px"><b>الحركة</b><select data-p="anim" style="width:100%">${ANIMS.map(([k, l]) => `<option value="${k}" ${k === e.anim ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="small" style="display:block;margin-top:6px"><b>السرعة</b> <span data-o="speed"></span><input type="range" min="0" max="3" step="0.05" value="${e.speed}" data-p="speed" style="width:100%"></label>
      <label class="small" style="display:block"><b>مدى الحركة</b> <span data-o="amp"></span><input type="range" min="0" max="2.5" step="0.05" value="${e.amp}" data-p="amp" style="width:100%"></label>
      <div class="row small" style="gap:4px;margin:4px 0"><b>الاتجاه</b><button class="btn sm ${e.dir > 0 ? 'primary' : ''}" data-dir="1">→</button><button class="btn sm ${e.dir < 0 ? 'primary' : ''}" data-dir="-1">←</button></div>
      <label class="small" style="display:block"><b>التدوير</b> <span data-o="rot"></span><input type="range" min="-180" max="180" step="1" value="${Math.round((e.rot * 180) / Math.PI)}" data-p="rot" style="width:100%"></label>
      <label class="small" style="display:block"><b>الحجم</b> <span data-o="scale"></span><input type="range" min="0.2" max="3" step="0.05" value="${e.scale}" data-p="scale" style="width:100%"></label>
      <div class="row" style="gap:4px;flex-wrap:wrap;margin-top:6px"><button class="btn sm" data-p="flip">⇋ اقلب</button><button class="btn sm" data-p="front">⬆️ للأمام</button><button class="btn sm" data-p="back">⬇️ للخلف</button><button class="btn sm" data-p="home">↺ مكانه الأصلي</button><button class="btn sm danger" data-p="hide">${e.hidden ? '👁️ أظهر' : '🙈 أخفِ'}</button></div>
      <p class="small muted" style="margin:6px 0 0">اسحب العنصر لتحريكه، والمقبض الأصفر لتدويره، والأخضر لتكبيره. عجلة الفأرة تكبّر وتصغّر.</p>`;
    const out = (k, v) => { const o = panel.querySelector(`[data-o=${k}]`); if (o) o.textContent = v; };
    const bindR = (k, f, fmt) => { const inp = panel.querySelector(`[data-p=${k}]`); const u = () => { f(+inp.value); out(k, fmt(+inp.value)); }; inp.oninput = u; u(); };
    bindR('speed', (v) => { e.speed = v; }, (v) => `×${v}`); bindR('amp', (v) => { e.amp = v; }, (v) => `×${v}`);
    bindR('rot', (v) => { e.rot = (v * Math.PI) / 180; }, (v) => `${v}°`); bindR('scale', (v) => { e.scale = v; }, (v) => `×${v}`);
    panel.querySelector('[data-p=anim]').onchange = (ev) => { e.anim = ev.target.value; };
    panel.querySelectorAll('[data-dir]').forEach((b) => (b.onclick = () => { e.dir = +b.dataset.dir; drawPanel(); }));
    panel.querySelector('[data-p=flip]').onclick = () => { e.flip = !e.flip; };
    panel.querySelector('[data-p=front]').onclick = () => { els = els.filter((x) => x !== e).concat(e); };
    panel.querySelector('[data-p=back]').onclick = () => { els = [e].concat(els.filter((x) => x !== e)); };
    panel.querySelector('[data-p=home]').onclick = () => { Object.assign(e, { x: e.home.x, y: e.home.y, rot: 0, scale: 1, flip: false }); drawPanel(); };
    panel.querySelector('[data-p=hide]').onclick = () => { e.hidden = !e.hidden; drawPanel(); };
    panel.querySelector('[data-p=close]').onclick = () => { sel = null; drawPanel(); };
  };
  drawPanel();
  const cnt = (n) => (n === 1 ? 'عنصر واحد' : n === 2 ? 'عنصران' : n <= 10 ? n + ' عناصر' : n + ' عنصرًا');
  tip.textContent = els.length ? `فُصل ${cnt(els.length)} تلقائيًا. انقر على أي عنصر للتحكم به.` : 'لم تُفصل عناصر تلقائيًا: استخدم «قص عنصر يدويًا».';

  // ---------- المؤشر: تحديد وسحب وتدوير وتكبير وقص يدوي ----------
  const toImg = (ev) => { const r = cv.getBoundingClientRect(); return { x: ((ev.clientX - r.left) / r.width) * W, y: ((ev.clientY - r.top) / r.height) * H }; };
  const inside = (e, p) => { const b = e._box; if (!b || e.hidden) return false; const c = Math.cos(-b.rot), s = Math.sin(-b.rot), dx = p.x - b.x, dy = p.y - b.y, lx = dx * c - dy * s, ly = dx * s + dy * c; return Math.abs(lx) <= b.sw / 2 && ly <= 0 && ly >= -b.sh; };
  let drag = null;
  cv.addEventListener('pointerdown', (ev) => {
    const p = toImg(ev); cv.setPointerCapture(ev.pointerId);
    if (lasso) { lasso.pts = [p]; lasso.down = true; return; }
    const hr = Math.max(14, W / 60);
    if (sel) { const hd = handles(sel); if (hd) {
      if (Math.hypot(p.x - hd.rot.x, p.y - hd.rot.y) < hr) { drag = { mode: 'rot', e: sel }; return; }
      if (Math.hypot(p.x - hd.scale.x, p.y - hd.scale.y) < hr) { drag = { mode: 'scale', e: sel, d0: Math.hypot(p.x - sel._box.x, p.y - sel._box.y), s0: sel.scale }; return; }
    } }
    const hit = [...els].reverse().find((e) => inside(e, p));
    sel = hit || null; drawPanel();
    if (hit) drag = { mode: 'move', e: hit, ox: p.x - hit.x, oy: p.y - hit.y };
  });
  cv.addEventListener('pointermove', (ev) => {
    const p = toImg(ev);
    if (lasso && lasso.down) { const l = lasso.pts[lasso.pts.length - 1]; if (Math.hypot(p.x - l.x, p.y - l.y) > W / 200) lasso.pts.push(p); return; }
    if (!drag) { cv.style.cursor = lasso ? 'crosshair' : [...els].some((e) => inside(e, p)) ? 'grab' : 'default'; return; }
    const e = drag.e;
    if (drag.mode === 'move') { e.x = p.x - drag.ox; e.y = p.y - drag.oy; }
    if (drag.mode === 'rot') { const b = e._box; e.rot = Math.atan2(p.y - (b.y - b.sh / 2), p.x - b.x) + Math.PI / 2; }
    if (drag.mode === 'scale') { e.scale = Math.max(0.2, Math.min(3, (drag.s0 * Math.hypot(p.x - e._box.x, p.y - e._box.y)) / Math.max(1, drag.d0))); }
  });
  const up = () => {
    if (lasso && lasso.down) { lasso.down = false; if (lasso.pts.length > 4) cutLasso(lasso.pts); lasso = null; $('[data-a=lasso]').classList.remove('primary'); cv.style.cursor = 'default'; return; }
    if (drag) { drag = null; drawPanel(); }
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (ev) => { if (!sel) return; ev.preventDefault(); sel.scale = Math.max(0.2, Math.min(3, sel.scale * (ev.deltaY > 0 ? 0.93 : 1.07))); const s = panel.querySelector('[data-p=scale]'); if (s) { s.value = sel.scale; s.oninput(); } }, { passive: false });

  /** القص اليدوي: المنطقة داخل المسار تصير عنصرًا مستقلًا، ويُملأ مكانها من الخلفية */
  function cutLasso(pts) {
    let x0 = W, y0 = H, x1 = 0, y1 = 0; pts.forEach((p) => { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); });
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(W - 1, Math.ceil(x1)); y1 = Math.min(H - 1, Math.ceil(y1));
    if (x1 - x0 < 6 || y1 - y0 < 6) return;
    const c = document.createElement('canvas'); c.width = x1 - x0 + 1; c.height = y1 - y0 + 1;
    const cx = c.getContext('2d'); cx.beginPath(); pts.forEach((p, i) => (i ? cx.lineTo(p.x - x0, p.y - y0) : cx.moveTo(p.x - x0, p.y - y0))); cx.closePath(); cx.clip();
    // القص من الصورة الأصلية (بتفاصيلها كاملة)
    const o = document.createElement('canvas'); o.width = W; o.height = H; o.getContext('2d').putImageData(original, 0, 0);
    cx.drawImage(o, -x0, -y0);
    const e = addElement(c, x0, y0, `العنصر ${els.length + 1} (قص يدوي)`);
    rebuildBackground(); sel = e; drawPanel(); tip.textContent = 'قُص العنصر وصار مستقلًا. اختر له حركة من اللوحة.';
  }

  // ---------- الأزرار العامة ----------
  const playBtn = $('[data-a=play]');
  playBtn.onclick = () => { playing = !playing; playBtn.textContent = playing ? '⏸ إيقاف' : '▶ تشغيل'; playBtn.classList.toggle('primary', playing); };
  $('[data-a=reset]').onclick = () => { t = 0; els.forEach((e) => { Object.assign(e, { x: e.home.x, y: e.home.y, rot: 0, scale: 1, flip: false, speed: 1, hidden: false }); const s = suggest({ X0: e.home.x - e.w / 2, X1: e.home.x + e.w / 2, Y0: e.home.y - e.h, Y1: e.home.y }, W, H); e.anim = s.anim; e.amp = s.amp; }); gspeed = 1; $('[data-a=gspeed]').value = 1; drawPanel(); tip.textContent = 'أُعيد كل عنصر إلى مكانه وحركته المقترحة.'; };
  $('[data-a=auto]').onclick = () => { els.forEach((e) => { const s = suggest({ X0: e.home.x - e.w / 2, X1: e.home.x + e.w / 2, Y0: e.home.y - e.h, Y1: e.home.y }, W, H); e.anim = s.anim; e.amp = s.amp; e.speed = 0.8 + Math.random() * 0.5; }); if (!playing) playBtn.click(); drawPanel(); tip.textContent = 'اختيرت لكل عنصر حركة تناسب شكله وموضعه، ويمكنك تغييرها.'; };
  $('[data-a=lasso]').onclick = (ev) => { lasso = lasso ? null : { pts: [] }; ev.target.classList.toggle('primary', !!lasso); sel = null; drawPanel(); tip.textContent = lasso ? 'ارسم بالسحب حول العنصر الذي تريد فصله، ثم اترك الزر.' : ''; };
  $('[data-a=gspeed]').oninput = (ev) => { gspeed = +ev.target.value; };
  $('[data-a=png]').onclick = () => { const a = document.createElement('a'); a.download = 'مشهد-حي.png'; a.href = cv.toDataURL('image/png'); a.click(); };
  // ---------- وضع الفيلم: كاميرا تتنقل بين العناصر، أشرطة سينمائية، عناوين، موسيقى، وتسجيل فيديو ----------
  const ease = (x) => x * x * (3 - 2 * x);
  const buildShots = () => {
    const list = els.filter((e) => !e.hidden), shots = [{ dur: 3.2, cam: { x: W / 2, y: H / 2, z: 1.12 }, cap: film.title, title: true }];
    list.forEach((e, i) => {
      const z = Math.max(1, Math.min(2.4, Math.min(W / (e.w * e.scale * 2.3), H / (e.h * e.scale * 2.3))));
      shots.push({ dur: 2.9, cam: { x: e.x, y: e.y - (e.h * e.scale) / 2, z }, el: e, cap: `${i + 1} / ${list.length}` });
    });
    shots.push({ dur: 4.5, cam: { x: W / 2, y: H / 2, z: 1 }, cap: '', end: true });
    let acc = 0; shots.forEach((s) => { s.t0 = acc; acc += s.dur; }); film.total = acc; film.shots = shots;
  };
  film.step = (dt) => {
    film.time = Math.min(film.total, film.time + dt);
    const S = film.shots, i = Math.max(0, S.findIndex((s) => film.time < s.t0 + s.dur)), k = i < 0 ? S.length - 1 : i, s = S[k], prev = S[Math.max(0, k - 1)], local = film.time - s.t0;
    const m = ease(Math.min(1, local / 1.3)), drift = 1 + 0.035 * (local / s.dur);
    const cam = { x: prev.cam.x + (s.cam.x - prev.cam.x) * m, y: prev.cam.y + (s.cam.y - prev.cam.y) * m, z: (prev.cam.z + (s.cam.z - prev.cam.z) * m) * drift };
    // العناصر تظهر واحدًا بعد الآخر بقفزة صغيرة
    for (const e of els) {
      const sh = S.find((x) => x.el === e); if (!sh) { e._fa = 0; continue; }
      const a = Math.max(0, Math.min(1, (film.time - sh.t0 - 0.35) / 0.5)); e._fa = a; e._fs = a < 1 ? 0.6 + 0.4 * ease(a) + Math.sin(a * Math.PI) * 0.12 : 1;
      if (a > 0 && !e._whoosh) { e._whoosh = true; if (film.audio) film.audio.whoosh(); }
    }
    film.cur = s; film.local = local;
    if (film.time >= film.total && !film.done) { film.done = true; if (film.rec) film.stopRec(); }
    // نُبقي الكاميرا داخل الصورة
    const hw = W / (2 * cam.z), hh = H / (2 * cam.z); cam.x = Math.max(hw, Math.min(W - hw, cam.x)); cam.y = Math.max(hh, Math.min(H - hh, cam.y));
    return cam;
  };
  film.overlay = () => {
    const bar = H * 0.1, s = film.cur || {}, T = film.time;
    // تدرّج لوني دافئ وإطار معتم خفيف (فينييت)
    ctx.save(); ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = 'rgba(255,170,90,0.35)'; ctx.fillRect(0, 0, W, H); ctx.restore();
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar);
    ctx.textAlign = 'center'; ctx.direction = 'rtl'; ctx.textBaseline = 'middle';
    if (s.title) {
      const a = Math.min(1, film.local / 0.8) * Math.min(1, (s.dur - film.local) / 0.6);
      ctx.globalAlpha = Math.max(0, a); ctx.fillStyle = '#ffd166'; ctx.font = `900 ${Math.round(H * 0.09)}px "Cairo","Tajawal",system-ui,sans-serif`;
      ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = H * 0.02; ctx.fillText(s.cap, W / 2, H / 2); ctx.shadowBlur = 0; ctx.globalAlpha = 1;
    } else if (s.cap) { ctx.fillStyle = '#fff'; ctx.font = `700 ${Math.round(bar * 0.45)}px "Cairo","Tajawal",system-ui,sans-serif`; ctx.fillText(s.cap, W / 2, H - bar / 2); }
    if (s.end && film.local > s.dur - 2.2) { ctx.fillStyle = '#ffd166'; ctx.font = `900 ${Math.round(bar * 0.55)}px "Cairo","Tajawal",system-ui,sans-serif`; ctx.fillText('النهاية', W / 2, H - bar / 2); }
    // دخول من السواد وخروج إليه
    const fadeIn = Math.max(0, 1 - T / 1.0), fadeOut = Math.max(0, 1 - (film.total - T) / 1.3), f = Math.max(fadeIn, fadeOut);
    if (f > 0) { ctx.fillStyle = `rgba(0,0,0,${f})`; ctx.fillRect(0, 0, W, H); }
  };
  /** موسيقى هادئة مولّدة في المتصفح ومؤثر صوتي عند ظهور كل عنصر */
  const makeAudio = () => {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    const ac = new AC(), master = ac.createGain(); master.gain.value = 0.16; master.connect(ac.destination);
    const dest = ac.createMediaStreamDestination ? ac.createMediaStreamDestination() : null; if (dest) master.connect(dest);
    const chords = [[220, 277.18, 329.63], [196, 246.94, 293.66], [174.61, 220, 261.63], [196, 246.94, 329.63]]; let n = 0;
    const pad = () => { const t0 = ac.currentTime; chords[n++ % 4].forEach((fq) => { const o = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter(); o.type = 'triangle'; o.frequency.value = fq; lp.type = 'lowpass'; lp.frequency.value = 900; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.22, t0 + 1.2); g.gain.linearRampToValueAtTime(0, t0 + 4.3); o.connect(lp).connect(g).connect(master); o.start(t0); o.stop(t0 + 4.4); }); };
    pad(); const iv = setInterval(pad, 4000);
    return {
      dest, mute(m) { master.gain.value = m ? 0 : 0.16; },
      whoosh() { const len = ac.sampleRate * 0.6, b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2); const src = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain(); src.buffer = b; bp.type = 'bandpass'; bp.frequency.setValueAtTime(400, ac.currentTime); bp.frequency.exponentialRampToValueAtTime(2400, ac.currentTime + 0.5); g.gain.value = 0.5; src.connect(bp).connect(g).connect(master); src.start(); },
      stop() { clearInterval(iv); try { ac.close(); } catch { /* تجاهل */ } },
    };
  };
  let filmBox = null, canvasHome = null, muted = false;
  const filmStart = () => { film.time = 0; film.done = false; els.forEach((e) => { e._whoosh = false; e._fa = 0; }); buildShots(); if (!playing) playBtn.click(); };
  const filmOpen = () => {
    if (!els.filter((e) => !e.hidden).length) { toast('لا توجد عناصر لصنع الفيلم. قص عنصرًا يدويًا أولًا.', 'err'); return; }
    film.title = film.title || '🎬 مشهد من رحلة تايمز';
    sel = null; lasso = null; drawPanel();
    filmBox = el(`<div class="filmbox" style="position:fixed;inset:0;z-index:400;background:#000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px">
      <div data-r="slot" style="width:min(100vw, calc((100vh - 70px) * ${W / H}));line-height:0"></div>
      <div class="row" style="gap:6px;flex-wrap:wrap;justify-content:center">
        <button class="btn sm primary" data-f="play">⏸ إيقاف</button><button class="btn sm" data-f="again">⏮ من البداية</button>
        <button class="btn sm" data-f="mute">🔊 الصوت</button><button class="btn sm gold" data-f="rec">⏺ سجّل الفيلم فيديو</button>
        <label style="display:inline-flex;gap:6px;align-items:center;color:#fff"><b>عنوان الفيلم</b><input type="text" data-f="title" value="${esc(film.title)}" style="width:200px"></label>
        <button class="btn sm" data-f="exit">✕ خروج</button></div></div>`);
    document.body.appendChild(filmBox);
    canvasHome = cv.parentElement; filmBox.querySelector('[data-r=slot]').appendChild(cv); cv.style.borderRadius = '0';
    film.audio = muted ? null : makeAudio(); film.on = true; filmStart();
    const box = filmBox, fb = (k) => box.querySelector(`[data-f=${k}]`);
    fb('play').onclick = () => { playBtn.click(); fb('play').textContent = playing ? '⏸ إيقاف' : '▶ تشغيل'; };
    fb('again').onclick = () => filmStart();
    fb('mute').onclick = () => { muted = !muted; if (film.audio) film.audio.mute(muted); else if (!muted) film.audio = makeAudio(); fb('mute').textContent = muted ? '🔇 بلا صوت' : '🔊 الصوت'; };
    fb('title').oninput = (ev) => { film.title = ev.target.value || ' '; if (film.shots) film.shots[0].cap = film.title; };
    fb('exit').onclick = filmClose;
    fb('rec').onclick = () => {
      if (film.rec) { film.stopRec(); return; }
      if (!cv.captureStream || !window.MediaRecorder) { toast('متصفحك لا يدعم تسجيل الفيديو.', 'err'); return; }
      const stream = cv.captureStream(30);
      if (film.audio && film.audio.dest) film.audio.dest.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
      const type = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find((x) => MediaRecorder.isTypeSupported(x)) || '';
      const rec = new MediaRecorder(stream, type ? { mimeType: type } : {}), chunks = [];
      rec.ondataavailable = (ev) => ev.data.size && chunks.push(ev.data);
      rec.onstop = () => { const blob = new Blob(chunks, { type: 'video/webm' }), a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${(film.title || 'فيلم').replace(/[\\/:*?"<>|🎬]/g, '').trim() || 'فيلم'}.webm`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); if (filmBox) fb('rec').textContent = '⏺ سجّل الفيلم فيديو'; toast('حُفظ الفيلم في مجلد التنزيلات.'); };
      film.rec = rec; film.stopRec = () => { if (film.rec && film.rec.state !== 'inactive') film.rec.stop(); film.rec = null; };
      filmStart(); rec.start(500); fb('rec').textContent = '⏹ أوقف التسجيل';
    };
  };
  function filmClose() {
    if (film.rec) film.stopRec();
    film.on = false; if (film.audio) { film.audio.stop(); film.audio = null; }
    els.forEach((e) => { e._fa = 1; e._fs = 1; });
    if (canvasHome) { canvasHome.insertBefore(cv, canvasHome.firstChild); cv.style.borderRadius = '12px'; }
    if (filmBox) { filmBox.remove(); filmBox = null; }
  }
  $('[data-a=film]').onclick = filmOpen;
  const file = $('[data-a=file]');
  if (file) file.onchange = () => { const f = file.files && file.files[0]; if (f && onReplace) onReplace(f); };
  return () => { alive = false; cancelAnimationFrame(raf); if (film.on) filmClose(); };
}

const loadImage = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
/** يقرأ ملف صورة من جهاز المستخدم ويصغّره إن كان كبيرًا جدًا (يبقى في المتصفح فقط) */
async function fileToImage(f) {
  if (!/^image\//.test(f.type)) throw new Error('الملف ليس صورة');
  const url = URL.createObjectURL(f);
  try {
    const im = await loadImage(url), k = Math.min(1, 1600 / Math.max(im.width, im.height));
    const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
    return loadImage(c.toDataURL('image/png'));
  } finally { URL.revokeObjectURL(url); }
}

/** نافذة المشهد الحي لصورة سؤال {dataURL} */
export async function openLiveScene(fig) {
  let stop = null;
  const m = modal(`<h3>🎬 المشهد الحي</h3><div data-r="host"><p class="muted">جارٍ فصل عناصر الصورة…</p></div><div class="actions"><button class="btn" data-close>إغلاق</button></div>`, { wide: true, onClose: () => stop && stop() });
  const host = m.root.querySelector('[data-r=host]');
  const run = async (img) => { if (stop) stop(); await new Promise((r) => setTimeout(r, 30)); stop = mountLiveScene(host, img, { onReplace: async (f) => { try { run(await fileToImage(f)); } catch (e) { toast(e.message, 'err'); } } }); };
  run(await loadImage(fig.dataURL));
}

/** صفحة مستقلة: يرفع المستخدم أي صورة ويحوّلها إلى مشهد حي */
export async function viewLive(root) {
  root.innerHTML = '';
  const page = el(`<div class="page">
    <a href="javascript:history.back()" class="btn sm ghost">→ رجوع</a>
    <h1 style="margin-top:10px">🎬 حوّل صورة إلى مشهد حي</h1>
    <p class="muted">ارفع أي صورة (رسم، مخطط، صورة حيوانات…) فتُفصل عناصرها وتتحرك. الصورة تبقى على جهازك ولا تُرفع إلى أي خادم.</p>
    <label class="btn primary" style="cursor:pointer">📷 اختر صورة<input type="file" accept="image/*" data-r="file" hidden></label>
    <div data-r="host" class="card" style="margin-top:12px"><p class="muted">لم تُختر صورة بعد.</p></div>
  </div>`);
  root.appendChild(page);
  const host = page.querySelector('[data-r=host]');
  let stop = null;
  const run = (img) => { if (stop) stop(); stop = mountLiveScene(host, img, { onReplace: async (f) => { try { run(await fileToImage(f)); } catch (e) { toast(e.message, 'err'); } } }); };
  page.querySelector('[data-r=file]').onchange = async (e) => { const f = e.target.files && e.target.files[0]; if (!f) return; host.innerHTML = '<p class="muted">جارٍ فصل العناصر…</p>'; try { run(await fileToImage(f)); } catch (err) { host.innerHTML = `<p class="notice err">${esc(err.message)}</p>`; } };
  return () => stop && stop();
}
