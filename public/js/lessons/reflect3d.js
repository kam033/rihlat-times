// درس تفاعلي ثلاثي الأبعاد: الانعكاس في المستوى الإحداثي (مرآة زجاجية على المحور) وخطوط التماثل (طيّ الشكل)
// يعمل كاملًا في المتصفح دون إنترنت ودون أي خدمة خارجية.
import * as THREE from 'three';
import { el, esc } from '../ui.js';

const AR_COMMA = '،';
const fmtN = (n) => (n < 0 ? '−' + Math.abs(n) : String(n));
const pt = (name, x, y) => `${name}(${fmtN(x)}${AR_COMMA} ${fmtN(y)})`;
const ease = (x) => x * x * (3 - 2 * x);
export const units = (d) => (d === 1 ? 'وحدة واحدة' : d === 2 ? 'وحدتان' : d <= 10 ? d + ' وحدات' : d + ' وحدة');

/** يقرأ إعدادات الدرس من الرابط: #/lesson/reflect?mode=point&x=2&y=3&axis=y  أو  ?mode=sym&shape=rect */
function readParams() {
  const qs = new URLSearchParams((location.hash.split('?')[1] || ''));
  const clamp = (v, d) => { const n = Math.round(+v); return Number.isFinite(n) && Math.abs(n) <= 6 ? n : d; };
  return {
    mode: qs.get('mode') === 'sym' ? 'sym' : 'point',
    x: clamp(qs.get('x'), 2), y: clamp(qs.get('y'), 3),
    axis: qs.get('axis') === 'x' ? 'x' : 'y',
    shape: SHAPES[qs.get('shape')] ? qs.get('shape') : 'square',
  };
}

// ======================= الأشكال (رؤوس حول المركز) =======================
const reg = (n, r, rot = Math.PI / 2) => Array.from({ length: n }, (_, i) => [r * Math.cos(rot + (i * 2 * Math.PI) / n), r * Math.sin(rot + (i * 2 * Math.PI) / n)]);
const SHAPES = {
  square: { name: 'المربع', v: [[-1.6, -1.6], [1.6, -1.6], [1.6, 1.6], [-1.6, 1.6]] },
  rect: { name: 'المستطيل', v: [[-2.3, -1.3], [2.3, -1.3], [2.3, 1.3], [-2.3, 1.3]] },
  tri: { name: 'المثلث المتطابق الأضلاع', v: reg(3, 2.2) },
  rhombus: { name: 'المعيّن', v: [[0, -2.1], [1.4, 0], [0, 2.1], [-1.4, 0]] },
  trap: { name: 'شبه المنحرف المتطابق الساقين', v: [[-2.3, -1.3], [2.3, -1.3], [1.2, 1.3], [-1.2, 1.3]] },
  para: { name: 'متوازي الأضلاع', v: [[-2.4, -1.3], [1.4, -1.3], [2.4, 1.3], [-1.4, 1.3]] },
  hex: { name: 'السداسي المنتظم', v: reg(6, 2, 0) },
};

/** نصّ على لوحة (Sprite) يواجه الكاميرا دائمًا */
export function textSprite(text, { color = '#1b2a3a', bg = 'rgba(255,255,255,0.92)', size = 0.55, bold = true } = {}) {
  const c = document.createElement('canvas'), x = c.getContext('2d');
  const draw = (t) => {
    const font = `${bold ? '700 ' : ''}56px "Cairo","Tajawal",system-ui,sans-serif`;
    x.font = font; const w = Math.ceil(x.measureText(t).width) + 40;
    c.width = w; c.height = 84; x.font = font; x.direction = /[\u0621-\u064A]/.test(t) ? 'rtl' : 'ltr';
    if (bg) { x.fillStyle = bg; x.beginPath(); x.roundRect(2, 2, w - 4, 80, 22); x.fill(); }
    x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, w / 2, 44);
  };
  draw(text);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.renderOrder = 10;
  const fit = () => s.scale.set((size * c.width) / c.height, size, 1);
  fit();
  s.setText = (t) => { draw(t); tex.dispose(); s.material.map = new THREE.CanvasTexture(c); s.material.map.colorSpace = THREE.SRGBColorSpace; fit(); };
  return s;
}
function dashedLine(color) {
  const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(1, 0, 0)]);
  const l = new THREE.Line(g, new THREE.LineDashedMaterial({ color, dashSize: 0.22, gapSize: 0.14, depthTest: false }));
  l.renderOrder = 5;
  l.set = (a, b) => { g.setFromPoints([a, b]); l.computeLineDistances(); };
  return l;
}

// ======================= المشهد المشترك =======================
export function makeStage(canvasBox, { bg = 0xf4ecdc, fog = true } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  canvasBox.appendChild(renderer.domElement);
  renderer.domElement.style.touchAction = 'pan-y';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(bg);
  if (fog) scene.fog = new THREE.Fog(bg, 26, 46);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8c7a8, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8); sun.position.set(-6, 14, 8); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10 });
  scene.add(sun);
  // دوران الكاميرا حول الهدف بالسحب، والتكبير بالأزرار أو بالعجلة بعد أول سحب
  const view = { yaw: 0, pitch: 0.95, dist: 15, target: new THREE.Vector3(), def: null };
  view.def = { yaw: view.yaw, pitch: view.pitch, dist: view.dist };
  const cur = { yaw: view.yaw, pitch: view.pitch, dist: view.dist };
  const place = (k) => {
    cur.yaw += (view.yaw - cur.yaw) * k; cur.pitch += (view.pitch - cur.pitch) * k; cur.dist += (view.dist - cur.dist) * k;
    camera.position.set(Math.sin(cur.yaw) * Math.cos(cur.pitch), Math.sin(cur.pitch), Math.cos(cur.yaw) * Math.cos(cur.pitch)).multiplyScalar(cur.dist).add(view.target);
    camera.lookAt(view.target);
  };
  const resize = () => {
    const w = canvasBox.clientWidth || 600, h = Math.max(300, Math.min(window.innerHeight * 0.62, w * 0.62));
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize); ro.observe(canvasBox); resize();
  const tweens = new Set();
  const tween = (ms, fn) => new Promise((res) => { let t = 0; const tw = (dt) => { t += dt * 1000; const k = Math.min(1, t / ms); fn(ease(k), k); if (k >= 1) { tweens.delete(tw); res(); } }; tweens.add(tw); });
  let raf = 0, last = performance.now(), alive = true, time = 0;
  const onFrame = new Set(), post = new Set();
  const loop = (now) => {
    if (!alive) return; raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt;
    for (const tw of [...tweens]) tw(dt);
    for (const f of onFrame) f(dt, time);
    place(Math.min(1, dt * 8));
    renderer.render(scene, camera);
    for (const f of post) f(renderer);
  };
  raf = requestAnimationFrame(loop);
  place(1);
  return {
    renderer, scene, camera, view, tween, onFrame, post, sun, box: canvasBox,
    reset() { Object.assign(view, view.def); },
    zoom(f) { view.dist = THREE.MathUtils.clamp(view.dist * f, 6, 30); },
    destroy() { alive = false; cancelAnimationFrame(raf); ro.disconnect(); tweens.clear(); onFrame.clear(); post.clear(); scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); renderer.dispose(); },
  };
}

/** السحب: إن بدأ على عنصر قابل للسحب يُسحب، وإلا تدور الكاميرا */
export function bindPointer(stage, { pick, onDrag, onDrop, onClick }) {
  const dom = stage.renderer.domElement, ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  let mode = null, sx = 0, sy = 0, yaw0 = 0, pitch0 = 0, rotated = false;
  const toNdc = (e) => { const r = dom.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, stage.camera); };
  dom.addEventListener('pointerdown', (e) => {
    toNdc(e);
    const obj = pick && pick();
    if (obj && ray.intersectObject(obj, true).length) { mode = 'drag'; dom.style.cursor = 'grabbing'; }
    else { mode = 'orbit'; sx = e.clientX; sy = e.clientY; yaw0 = stage.view.yaw; pitch0 = stage.view.pitch; }
    dom._down = [e.clientX, e.clientY];
    dom.setPointerCapture(e.pointerId);
  });
  dom.addEventListener('pointermove', (e) => {
    if (!mode) { toNdc(e); const obj = pick && pick(); dom.style.cursor = obj && ray.intersectObject(obj, true).length ? 'grab' : 'default'; return; }
    if (mode === 'drag') { toNdc(e); if (ray.ray.intersectPlane(floor, hit)) onDrag(hit); return; }
    stage.view.yaw = yaw0 - (e.clientX - sx) * 0.008;
    stage.view.pitch = THREE.MathUtils.clamp(pitch0 + (e.clientY - sy) * 0.006, 0.25, 1.45);
    if (Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 6) rotated = true;
  });
  const up = (e) => {
    if (mode === 'drag' && onDrop) onDrop();
    else if (mode === 'orbit' && onClick && e && dom._down && Math.hypot(e.clientX - dom._down[0], e.clientY - dom._down[1]) < 6) { toNdc(e); onClick(ray); }
    mode = null; dom.style.cursor = 'default';
  };
  dom.addEventListener('pointerup', up); dom.addEventListener('pointercancel', up);
  dom.addEventListener('wheel', (e) => { if (!rotated) return; e.preventDefault(); stage.zoom(e.deltaY > 0 ? 1.1 : 0.9); }, { passive: false });
  dom.addEventListener('dblclick', () => stage.reset());
}

// ======================= ١) الانعكاس في المستوى الإحداثي =======================
// المستوى الإحداثي على الأرض: س ← محور x في المشهد، ص ← عكس محور z (بعيدًا عن الكاميرا)
const W = (x, y, h = 0) => new THREE.Vector3(x, h, -y);
function pointLesson(stage, ui, P) {
  const { scene, tween } = stage;
  const root = new THREE.Group(); scene.add(root);
  const N = 6;
  // اللوح والشبكة والمحاور والأرقام
  const board = new THREE.Mesh(new THREE.BoxGeometry(2 * N + 1.6, 0.2, 2 * N + 1.6), new THREE.MeshStandardMaterial({ color: 0xfffdf7, roughness: 0.9 }));
  board.position.y = -0.11; board.receiveShadow = true; root.add(board);
  const grid = new THREE.GridHelper(2 * N, 2 * N, 0xb9c6d3, 0xd9e1e8); grid.position.y = 0.002; root.add(grid);
  const axisMat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 });
  const xAxis = new THREE.Mesh(new THREE.BoxGeometry(2 * N + 0.8, 0.05, 0.07), axisMat(0x24323f)); xAxis.position.y = 0.03; root.add(xAxis);
  const yAxis = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 2 * N + 0.8), axisMat(0x24323f)); yAxis.position.y = 0.03; root.add(yAxis);
  const sx = textSprite('س', { size: 0.6, bg: null, color: '#0e5a7a' }); sx.position.copy(W(N + 0.75, 0, 0.3)); root.add(sx);
  const sy = textSprite('ص', { size: 0.6, bg: null, color: '#0e5a7a' }); sy.position.copy(W(0, N + 0.75, 0.3)); root.add(sy);
  for (let i = -N; i <= N; i++) {
    if (!i) continue;
    const a = textSprite(fmtN(i), { size: 0.36, bg: null, color: '#5b6b7a', bold: false }); a.position.copy(W(i, -0.38, 0.05)); root.add(a);
    const b = textSprite(fmtN(i), { size: 0.36, bg: null, color: '#5b6b7a', bold: false }); b.position.copy(W(-0.42, i, 0.05)); root.add(b);
  }
  // المرآة الزجاجية تقف على المحور المختار
  const mirror = new THREE.Group(); root.add(mirror);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.06, 3, 2 * N + 0.6), new THREE.MeshStandardMaterial({ color: 0x9fd8f0, transparent: true, opacity: 0.32, roughness: 0.05, metalness: 0.3, depthWrite: false }));
  glass.position.y = 1.5; mirror.add(glass);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 2 * N + 0.7), new THREE.MeshStandardMaterial({ color: 0x0e5a7a, metalness: 0.4, roughness: 0.4 }));
  frame.position.y = 3; mirror.add(frame);
  const mLabel = textSprite('المرآة: محور الصادات', { size: 0.42, color: '#0e5a7a' }); mLabel.position.set(0, 3.55, N - 0.8); mirror.add(mLabel);
  // النقطة وصورتها: كرة على عمود رفيع لتظهر في الأبعاد الثلاثة
  const marker = (color) => {
    const g = new THREE.Group();
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.3, 28, 20), new THREE.MeshStandardMaterial({ color, roughness: 0.3, emissive: color, emissiveIntensity: 0.15 }));
    ball.position.y = 0.6; ball.castShadow = true; g.add(ball);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.6, 8), new THREE.MeshStandardMaterial({ color: 0x56606a })); pole.position.y = 0.3; g.add(pole);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.3, 28), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01; g.add(ring);
    const lab = textSprite('', { size: 0.5, color: '#fff', bg: '#' + new THREE.Color(color).getHexString() }); lab.position.y = 1.35; g.add(lab);
    g.ball = ball; g.lab = lab; root.add(g); return g;
  };
  const mP = marker(0x1e6fd9), mQ = marker(0xe0761b);
  const d1 = dashedLine(0x1e6fd9), d2 = dashedLine(0xe0761b); root.add(d1, d2);
  const t1 = textSprite('', { size: 0.4, color: '#1e6fd9' }), t2 = textSprite('', { size: 0.4, color: '#e0761b' }); root.add(t1, t2);

  const S = { x: P.x, y: P.y, axis: P.axis, busy: false };
  const img = () => (S.axis === 'y' ? [-S.x, S.y] : [S.x, -S.y]);
  function layout() {
    mirror.rotation.y = S.axis === 'y' ? 0 : Math.PI / 2;
    mLabel.setText(S.axis === 'y' ? 'المرآة: محور الصادات' : 'المرآة: محور السينات');
    const [qx, qy] = img();
    mP.position.copy(W(S.x, S.y)); mQ.position.copy(W(qx, qy));
    mP.lab.setText(pt('P', S.x, S.y)); mQ.lab.setText(pt('P′', qx, qy));
    // المسافتان العموديتان إلى المرآة متساويتان
    const foot = S.axis === 'y' ? W(0, S.y, 0.6) : W(S.x, 0, 0.6);
    d1.set(W(S.x, S.y, 0.6), foot); d2.set(foot, W(qx, qy, 0.6));
    const dist = Math.abs(S.axis === 'y' ? S.x : S.y);
    const unit = units(dist);
    t1.setText(unit); t2.setText(unit);
    t1.position.copy(W(S.x, S.y, 0.6)).lerp(foot, 0.5).add(new THREE.Vector3(0, 0.45, 0));
    t2.position.copy(foot).lerp(W(qx, qy, 0.6), 0.5).add(new THREE.Vector3(0, 0.45, 0));
    const on = dist === 0;
    [d1, d2, t1, t2].forEach((o) => { o.visible = !on; });
    ui.coords.innerHTML = `<b style="color:#1e6fd9">${pt('P', S.x, S.y)}</b> <span aria-hidden="true">←</span> <b style="color:#e0761b">${pt('P′', qx, qy)}</b>`;
    ui.rule.innerHTML = S.axis === 'y'
      ? 'الانعكاس حول <b>محور الصادات</b>: يتغير <b>إشارة السين</b> فقط، ويبقى الصادي كما هو: (س، ص) ← (−س، ص)'
      : 'الانعكاس حول <b>محور السينات</b>: يتغير <b>إشارة الصاد</b> فقط، ويبقى السيني كما هو: (س، ص) ← (س، −ص)';
    if (on) ui.say(`النقطة على المرآة نفسها، فصورتها هي النقطة نفسها ${pt('P′', qx, qy)}.`);
    ui.x.value = S.x; ui.y.value = S.y;
    ui.axisBtns.forEach((b) => b.classList.toggle('primary', b.dataset.axis === S.axis));
  }
  layout();
  let pulse = 0;
  stage.onFrame.add((dt, t) => { mP.ball.position.y = 0.6 + Math.sin(t * 3) * 0.05; mQ.ball.position.y = 0.6 + Math.sin(t * 3 + 1) * 0.05; if (pulse > 0) { pulse -= dt; const s = 1 + Math.sin(pulse * 12) * 0.25; mQ.ball.scale.setScalar(s); } else mQ.ball.scale.setScalar(1); });

  bindPointer(stage, {
    pick: () => (S.busy ? null : mP),
    onDrag: (h) => { const nx = THREE.MathUtils.clamp(Math.round(h.x), -N, N), ny = THREE.MathUtils.clamp(Math.round(-h.z), -N, N); if (nx !== S.x || ny !== S.y) { S.x = nx; S.y = ny; layout(); } },
    onDrop: () => { pulse = 0.6; ui.say(`حرّكت النقطة إلى ${pt('P', S.x, S.y)}، فانتقلت صورتها في المرآة إلى ${pt('P′', ...img())}.`); },
  });
  const set = (k, v) => { S[k] = v; layout(); };

  /** شرح خطوة بخطوة: الصورة تخرج من النقطة وتعبر المرآة إلى البعد نفسه */
  async function explain() {
    if (S.busy) return; S.busy = true;
    try {
      const [qx, qy] = img(), dist = Math.abs(S.axis === 'y' ? S.x : S.y), axisName = S.axis === 'y' ? 'محور الصادات' : 'محور السينات';
      mQ.visible = false; d1.visible = d2.visible = t1.visible = t2.visible = false;
      ui.say(`١) هذه النقطة ${pt('P', S.x, S.y)}.`); pulse = 0; await tween(1400, () => {});
      ui.say(`٢) نضع مرآة على ${axisName}.`);
      await tween(900, (k) => { mirror.scale.y = Math.max(0.01, k); });
      if (dist) {
        ui.say(`٣) نقيس المسافة العمودية من P إلى المرآة: ${units(dist)}.`);
        d1.visible = t1.visible = true; await tween(1600, () => {});
        ui.say('٤) الصورة تكون خلف المرآة على البعد نفسه تمامًا.');
        mQ.visible = true; d2.visible = t2.visible = true;
        const from = W(S.x, S.y), to = W(qx, qy);
        await tween(1500, (k) => { mQ.position.lerpVectors(from, to, k); });
      } else { mQ.visible = true; }
      pulse = 0.8;
      ui.say(`٥) الصورة ${pt('P′', qx, qy)}. ${S.axis === 'y' ? 'تغيرت إشارة السين فقط.' : 'تغيرت إشارة الصاد فقط.'}`);
    } finally { mQ.visible = true; S.busy = false; layout(); }
  }
  return { set, explain, destroy() { scene.remove(root); } };
}

// ======================= ٢) خطوط التماثل: طيّ الشكل =======================
function symLesson(stage, ui, P) {
  const { scene, tween } = stage;
  const root = new THREE.Group(); root.rotation.x = -Math.PI / 2; scene.add(root); // نرسم في المستوى (x,y) ثم نضعه على الطاولة
  const table = new THREE.Mesh(new THREE.BoxGeometry(12, 9, 0.25), new THREE.MeshStandardMaterial({ color: 0xc9a46b, roughness: 0.8 }));
  table.position.z = -0.2; table.receiveShadow = true; root.add(table);
  const S = { shape: P.shape, ang: Math.PI / 2, busy: false, folded: false };
  let parts = [];
  const lineMesh = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.07, 0.05), new THREE.MeshBasicMaterial({ color: 0xd62828 }));
  lineMesh.position.z = 0.06; root.add(lineMesh);
  const found = new THREE.Group(); root.add(found);
  const verdict = textSprite('', { size: 0.55 }); verdict.visible = false; scene.add(verdict); verdict.position.set(0, 3.3, 0);

  const dir = () => new THREE.Vector2(Math.cos(S.ang), Math.sin(S.ang));
  const reflect = ([x, y], d) => { const k = 2 * (x * d.x + y * d.y); return [k * d.x - x, k * d.y - y]; };
  const isSym = (ang) => { const d = new THREE.Vector2(Math.cos(ang), Math.sin(ang)), V = SHAPES[S.shape].v; return V.every((v) => { const r = reflect(v, d); return V.some((w) => Math.hypot(w[0] - r[0], w[1] - r[1]) < 1e-3); }); };
  /** قصّ المضلع المحدّب بنصف المستوى (جانب الخط) */
  function clip(V, sign) {
    const d = dir(), n = [-d.y, d.x], side = (p) => sign * (p[0] * n[0] + p[1] * n[1]), out = [];
    for (let i = 0; i < V.length; i++) {
      const a = V[i], b = V[(i + 1) % V.length], sa = side(a), sb = side(b);
      if (sa >= -1e-9) out.push(a);
      if ((sa > 1e-9 && sb < -1e-9) || (sa < -1e-9 && sb > 1e-9)) { const t = sa / (sa - sb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    return out;
  }
  const polyMesh = (V, color, opacity = 1) => {
    const sh = new THREE.Shape(V.map(([x, y]) => new THREE.Vector2(x, y)));
    const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, transparent: opacity < 1, opacity, roughness: 0.6 }));
    m.castShadow = true; return m;
  };
  function build() {
    parts.forEach((p) => { root.remove(p); p.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); });
    parts = [];
    const V = SHAPES[S.shape].v;
    const stay = polyMesh(clip(V, 1), 0x2a9d8f); stay.position.z = 0.01;
    const pivot = new THREE.Group(); const fold = polyMesh(clip(V, -1), 0x2a9d8f); fold.position.z = -0.012; pivot.add(fold); pivot.position.z = 0.02;
    // حدود الشكل
    const edge = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(V.map(([x, y]) => new THREE.Vector3(x, y, 0.03))), new THREE.LineBasicMaterial({ color: 0x14532d }));
    root.add(stay, pivot, edge); parts = [stay, pivot, edge];
    S.pivot = pivot; S.fold = fold; S.folded = false; verdict.visible = false;
    lineMesh.rotation.z = S.ang;
    ui.angle.value = Math.round((S.ang * 180) / Math.PI);
    ui.shapeBtns.forEach((b) => b.classList.toggle('primary', b.dataset.shape === S.shape));
  }
  build();
  const pivotAxis = () => new THREE.Vector3(Math.cos(S.ang), Math.sin(S.ang), 0);
  async function doFold(show = true, ms = 1300) {
    if (S.busy) return; S.busy = true;
    try {
      const ax = pivotAxis(), ok = isSym(S.ang), shape = SHAPES[S.shape].name;
      ui.say(`نطوي ${shape} على الخط الأحمر…`);
      await tween(ms, (k) => { S.pivot.quaternion.setFromAxisAngle(ax, Math.PI * k); });
      S.folded = true;
      S.fold.material.transparent = true; S.fold.material.opacity = 0.78; S.fold.material.color.setHex(ok ? 0x52b788 : 0xf4a261);
      if (show) {
        verdict.setText(ok ? '✓ خط تماثل: النصفان متطابقان' : '✗ ليس خط تماثل: النصفان لا يتطابقان');
        verdict.material.map.needsUpdate = true; verdict.visible = true;
        ui.say(ok ? `✓ هذا خط تماثل في ${shape}: انطبق النصف المطوي على النصف الآخر تمامًا.` : `✗ هذا ليس خط تماثل في ${shape}: لاحظ الأجزاء البرتقالية التي لا تنطبق.`);
      }
      return ok;
    } finally { S.busy = false; }
  }
  async function unfold(ms = 700) { if (!S.folded) return; await tween(ms, (k) => { S.pivot.quaternion.setFromAxisAngle(pivotAxis(), Math.PI * (1 - k)); }); build(); }
  /** يجرّب كل الخطوط المرشحة (عبر الرؤوس ومنتصفات الأضلاع) ويرسم خطوط التماثل ويعدّها */
  async function findAll() {
    if (S.busy) return;
    found.clear(); verdict.visible = false;
    const V = SHAPES[S.shape].v, angs = [];
    const add = (p) => { const a = ((Math.atan2(p[1], p[0]) % Math.PI) + Math.PI) % Math.PI; if (!angs.some((b) => Math.abs(b - a) < 1e-3 || Math.abs(Math.abs(b - a) - Math.PI) < 1e-3)) angs.push(a); };
    V.forEach((v, i) => { const w = V[(i + 1) % V.length]; add(v); add([(v[0] + w[0]) / 2, (v[1] + w[1]) / 2]); });
    angs.sort((a, b) => a - b);
    const sym = angs.filter(isSym);
    S.busy = true;
    try {
      for (const a of angs) {
        await unfold(350); S.ang = a; build();
        S.busy = false; const ok = await doFold(false, 650); S.busy = true;
        if (ok) { const l = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.06, 0.04), new THREE.MeshBasicMaterial({ color: 0x0b6e3a })); l.rotation.z = a; l.position.z = 0.08; found.add(l); }
        await tween(250, () => {});
      }
      await unfold();
    } finally { S.busy = false; }
    const n = sym.length, shape = SHAPES[S.shape].name;
    const txt = n === 0 ? 'ليس له أي خط تماثل' : n === 1 ? 'له خط تماثل واحد' : n === 2 ? 'له خطّا تماثل' : `له ${n} خطوط تماثل`;
    verdict.setText(`${shape}: ${txt}`); verdict.visible = true;
    ui.say(`جرّبنا كل الخطوط الممكنة عبر الرؤوس ومنتصفات الأضلاع: ${shape} ${txt} (بالأخضر).`);
  }
  return {
    setShape: async (k) => { if (S.busy) { ui.say('انتظر حتى ينتهي الطيّ…'); return; } S.shape = k; S.ang = Math.PI / 2; found.clear(); build(); ui.say(`${SHAPES[k].name}: حرّك الخط الأحمر ثم اضغط «اطوِ» لتعرف هل هو خط تماثل.`); },
    setAngle: async (deg) => { if (S.busy) { ui.angle.value = Math.round((S.ang * 180) / Math.PI); return; } if (S.folded) await unfold(); S.ang = (deg * Math.PI) / 180; lineMesh.rotation.z = S.ang; build(); },
    fold: async () => { if (S.folded) await unfold(); await doFold(true); },
    findAll,
    destroy() { scene.remove(root); scene.remove(verdict); },
  };
}

// ======================= الصفحة =======================
export async function viewLesson(root) {
  const P = readParams();
  root.innerHTML = '';
  const page = el(`<div class="page lesson3d">
    <a href="javascript:history.back()" class="btn sm ghost">→ رجوع</a>
    <h1 style="margin-top:10px">🧊 درس تفاعلي: الانعكاس والتماثل</h1>
    <div class="row" role="tablist" style="gap:8px;margin:8px 0 12px">
      <button class="btn ${P.mode === 'point' ? 'primary' : ''}" data-mode="point" role="tab">الانعكاس في المستوى الإحداثي</button>
      <button class="btn ${P.mode === 'sym' ? 'primary' : ''}" data-mode="sym" role="tab">خطوط التماثل (الطيّ)</button>
    </div>
    <div class="card" style="padding:0;overflow:hidden;position:relative">
      <div data-r="cv" style="width:100%;line-height:0"></div>
      <div style="position:absolute;top:10px;left:10px;display:flex;gap:6px">
        <button class="btn sm" data-z="in" aria-label="تكبير">＋</button><button class="btn sm" data-z="out" aria-label="تصغير">－</button><button class="btn sm" data-z="reset" aria-label="إعادة الكاميرا">🎥</button>
      </div>
      <div data-r="coords" style="position:absolute;top:10px;right:12px;background:rgba(255,255,255,.92);padding:6px 12px;border-radius:12px;font-size:1.1rem"></div>
    </div>
    <p class="notice" data-r="say" aria-live="polite" style="margin-top:10px">اسحب في المشهد لتدوير الكاميرا ورؤيته من كل الجهات.</p>
    <div data-r="ctl" class="card" style="margin-top:10px"></div>
  </div>`);
  root.appendChild(page);
  const $ = (s) => page.querySelector(s);
  const stage = makeStage($('[data-r=cv]'));
  page.querySelectorAll('[data-z]').forEach((b) => (b.onclick = () => (b.dataset.z === 'reset' ? stage.reset() : stage.zoom(b.dataset.z === 'in' ? 0.85 : 1.18))));
  const say = (t) => { $('[data-r=say]').textContent = t; };
  let lesson = null;

  function mount(mode) {
    if (lesson) lesson.destroy();
    page.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('primary', b.dataset.mode === mode));
    const ctl = $('[data-r=ctl]');
    if (mode === 'point') {
      Object.assign(stage.view, { yaw: 0.55, pitch: 0.82, dist: 17 }); stage.view.def = { yaw: 0.55, pitch: 0.82, dist: 17 };
      $('[data-r=coords]').hidden = false;
      ctl.innerHTML = `<div class="row" style="gap:8px;flex-wrap:wrap;align-items:center">
        <b>المرآة على:</b><button class="btn sm" data-axis="y">محور الصادات</button><button class="btn sm" data-axis="x">محور السينات</button>
        <span style="margin-inline-start:12px"><b>النقطة P:</b> س <input type="number" min="-6" max="6" step="1" data-r="x" style="width:64px"> ص <input type="number" min="-6" max="6" step="1" data-r="y" style="width:64px"></span>
        <button class="btn gold" data-r="explain">▶ اشرح خطوة بخطوة</button></div>
        <p class="small" data-r="rule" style="margin:10px 0 0"></p>
        <p class="small muted" style="margin:6px 0 0">💡 اسحب الكرة الزرقاء على الشبكة، وراقب صورتها البرتقالية في المرآة.</p>`;
      const ui = { coords: $('[data-r=coords]'), rule: ctl.querySelector('[data-r=rule]'), x: ctl.querySelector('[data-r=x]'), y: ctl.querySelector('[data-r=y]'), axisBtns: [...ctl.querySelectorAll('[data-axis]')], say };
      lesson = pointLesson(stage, ui, P);
      ui.axisBtns.forEach((b) => (b.onclick = () => { lesson.set('axis', b.dataset.axis); say(b.dataset.axis === 'y' ? 'المرآة الآن على محور الصادات.' : 'المرآة الآن على محور السينات.'); }));
      const num = (inp, k) => (inp.onchange = () => { const v = THREE.MathUtils.clamp(Math.round(+inp.value || 0), -6, 6); lesson.set(k, v); });
      num(ui.x, 'x'); num(ui.y, 'y');
      ctl.querySelector('[data-r=explain]').onclick = () => lesson.explain();
      say(`حرّك النقطة P وشاهد صورتها في المرآة. ${pt('P', P.x, P.y)} صورتها ${pt('P′', P.axis === 'y' ? -P.x : P.x, P.axis === 'y' ? P.y : -P.y)}.`);
    } else {
      Object.assign(stage.view, { yaw: 0.5, pitch: 0.85, dist: 12 }); stage.view.def = { yaw: 0.5, pitch: 0.85, dist: 12 };
      $('[data-r=coords]').hidden = true;
      ctl.innerHTML = `<div class="row" style="gap:6px;flex-wrap:wrap">${Object.entries(SHAPES).map(([k, s]) => `<button class="btn sm" data-shape="${k}">${esc(s.name)}</button>`).join('')}</div>
        <div class="row" style="gap:10px;flex-wrap:wrap;align-items:center;margin-top:10px">
          <label><b>زاوية الخط الأحمر:</b> <input type="range" min="0" max="179" step="1" data-r="ang" style="vertical-align:middle;width:180px"></label>
          <button class="btn primary" data-r="fold">📄 اطوِ على الخط</button>
          <button class="btn gold" data-r="all">🔍 اعرض كل خطوط التماثل</button></div>
        <p class="small muted" style="margin:8px 0 0">💡 خط التماثل يقسم الشكل إلى نصفين، إذا طويناه عليه انطبق النصفان تمامًا.</p>`;
      const ui = { angle: ctl.querySelector('[data-r=ang]'), shapeBtns: [...ctl.querySelectorAll('[data-shape]')], say };
      lesson = symLesson(stage, ui, P);
      ui.shapeBtns.forEach((b) => (b.onclick = () => lesson.setShape(b.dataset.shape)));
      ui.angle.oninput = () => lesson.setAngle(+ui.angle.value);
      ctl.querySelector('[data-r=fold]').onclick = () => lesson.fold();
      ctl.querySelector('[data-r=all]').onclick = () => lesson.findAll();
      say(`${SHAPES[P.shape].name}: حرّك الخط الأحمر ثم اضغط «اطوِ على الخط» لتعرف هل هو خط تماثل.`);
    }
    stage.reset();
  }
  page.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => mount(b.dataset.mode)));
  mount(P.mode);
  return () => { if (lesson) lesson.destroy(); stage.destroy(); };
}
