// دروس العلوم التفاعلية ثلاثية الأبعاد: الدارة الكهربائية (موصل/عازل)، والشمس والأرض والقمر (الليل والنهار، أطوار القمر، الفصول)
// تعمل كاملًا في المتصفح دون إنترنت ودون أي خدمة خارجية.
import * as THREE from 'three';
import { el, esc } from '../ui.js';
import { makeStage, textSprite, bindPointer } from './reflect3d.js';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
let _glow = null;
/** هالة ضوئية دائرية ناعمة */
function glowTex() {
  if (_glow) return _glow;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); _glow = new THREE.CanvasTexture(c); return _glow;
}

// ======================= ١) الدارة الكهربائية =======================
const ITEMS = [
  { k: 'nail', name: 'مسمار حديد', cond: true, why: 'الحديد فلز، والفلزات موصلة للكهرباء.' },
  { k: 'key', name: 'مفتاح نحاسي', cond: true, why: 'النحاس فلز موصل جيد للكهرباء، ولهذا تُصنع منه الأسلاك.' },
  { k: 'coin', name: 'قطعة نقود معدنية', cond: true, why: 'قطعة النقود من فلز، فتسمح بمرور الكهرباء.' },
  { k: 'foil', name: 'ورق ألمنيوم', cond: true, why: 'الألمنيوم فلز موصل للكهرباء.' },
  { k: 'eraser', name: 'ممحاة مطاطية', cond: false, why: 'المطاط عازل: لا يسمح بمرور الكهرباء، ولهذا تُغلَّف به الأسلاك.' },
  { k: 'wood', name: 'عود خشبي', cond: false, why: 'الخشب الجاف عازل للكهرباء.' },
  { k: 'ruler', name: 'مسطرة بلاستيكية', cond: false, why: 'البلاستيك عازل: يُستعمل لتغليف الأسلاك والمقابس.' },
  { k: 'paper', name: 'ورقة', cond: false, why: 'الورق الجاف عازل للكهرباء.' },
];
function itemMesh(k) {
  const g = new THREE.Group();
  const metal = (c) => std(c, { metalness: 0.35, roughness: 0.35 });
  if (k === 'nail') { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 10), metal(0x9aa3ad)); b.rotation.x = Math.PI / 2; g.add(b); const h = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 14), metal(0x9aa3ad)); h.rotation.x = Math.PI / 2; h.position.z = -0.65; g.add(h); }
  if (k === 'key') { const b = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 1.0), metal(0xc8893b)); g.add(b); const r = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.06, 8, 18), metal(0xc8893b)); r.rotation.x = Math.PI / 2; r.position.z = -0.65; g.add(r); }
  if (k === 'coin') { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.07, 28), metal(0xd8b45a)); g.add(c); }
  if (k === 'foil') { const f = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 1.15, 6, 1, 8), metal(0xdfe4ea)); const p = f.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + (Math.random() - 0.5) * 0.06); f.geometry.computeVertexNormals(); g.add(f); }
  if (k === 'eraser') g.add(new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 1.0), std(0xf28aa0)));
  if (k === 'wood') { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.25, 10), std(0xa0703c, { roughness: 0.9 })); w.rotation.x = Math.PI / 2; g.add(w); }
  if (k === 'ruler') g.add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 1.3), std(0x5aa9e6, { transparent: true, opacity: 0.8, roughness: 0.2 })));
  if (k === 'paper') g.add(new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.01, 1.15), std(0xfafafa)));
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

function circuitLesson(stage, ui) {
  const { scene, tween } = stage;
  const root = new THREE.Group(); scene.add(root);
  const L = -3.4, R = 3.4, T = -2, B = 1.9, H = 0.14;
  const board = new THREE.Mesh(new THREE.BoxGeometry(10, 0.3, 8.4), std(0xd9b27c, { roughness: 0.85 })); board.position.set(0, -0.15, 0.6); board.receiveShadow = true; root.add(board);
  // الأسلاك (نحاس داخل غلاف أحمر)
  const wireMat = std(0xc0392b, { roughness: 0.5 });
  const wire = (pts) => { const c = new THREE.CurvePath(); for (let i = 0; i < pts.length - 1; i++) c.add(new THREE.LineCurve3(pts[i], pts[i + 1])); const m = new THREE.Mesh(new THREE.TubeGeometry(c, pts.length * 12, 0.06, 8, false), wireMat); m.castShadow = true; root.add(m); return m; };
  const V = (x, z, y = H) => new THREE.Vector3(x, y, z);
  wire([V(L, -0.85), V(L, T), V(-0.4, T)]);
  wire([V(0.4, T), V(R, T), V(R, -0.62)]);
  const brk = wire([V(R, 0.62), V(R, B), V(0.62, B)]);
  wire([V(-0.62, B), V(L, B), V(L, 0.85)]);
  // البطارية
  const bat = new THREE.Group(); bat.position.set(L, 0.42, 0); root.add(bat);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.6, 24), std(0x222831)); body.rotation.x = Math.PI / 2; body.castShadow = true; bat.add(body);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.405, 0.405, 0.5, 24), std(0xf2a900)); band.rotation.x = Math.PI / 2; band.position.z = -0.55; bat.add(band);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 14), std(0xb0b6bc, { metalness: 0.8 })); cap.rotation.x = Math.PI / 2; cap.position.z = -0.86; bat.add(cap);
  const bl = textSprite('بطارية', { size: 0.38 }); bl.position.set(L - 0.1, 1.25, 0); root.add(bl);
  const plus = textSprite('+', { size: 0.4, bg: null, color: '#b5121b' }); plus.position.set(L + 0.55, 0.5, -0.7); root.add(plus);
  // المصباح
  const bulb = new THREE.Group(); bulb.position.set(0, 0, T); root.add(bulb);
  const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.45, 20), std(0x9aa3ad, { metalness: 0.7, roughness: 0.35 })); socket.position.y = 0.24; bulb.add(socket);
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xfffbe6, transparent: true, opacity: 0.45, roughness: 0.05, emissive: 0xffd54f, emissiveIntensity: 0 });
  const glass = new THREE.Mesh(new THREE.SphereGeometry(0.52, 28, 20), glassMat); glass.position.y = 0.95; bulb.add(glass);
  const filMat = new THREE.MeshBasicMaterial({ color: 0x6d4c41 });
  const fil = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.02, 6, 16, Math.PI), filMat); fil.position.y = 0.9; bulb.add(fil);
  const lamp = new THREE.PointLight(0xffd54f, 0, 9, 1.5); lamp.position.y = 1; bulb.add(lamp);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffe082, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); halo.scale.set(2.6, 2.6, 1); halo.position.y = 0.95; bulb.add(halo);
  const lbl = textSprite('مصباح', { size: 0.38 }); lbl.position.set(0, 1.85, T); root.add(lbl);
  // المفتاح (ذراع يرتفع ويهبط)
  const sw = new THREE.Group(); sw.position.set(0, 0, B); root.add(sw);
  const swBase = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.6), std(0x37474f)); swBase.position.y = 0.06; sw.add(swBase);
  for (const x of [-0.55, 0.55]) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.3), std(0xb87333, { metalness: 0.8, roughness: 0.3 })); c.position.set(x, 0.2, 0); sw.add(c); }
  const pivot = new THREE.Group(); pivot.position.set(0.55, 0.3, 0); sw.add(pivot);
  const lever = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.06, 0.12), std(0xb87333, { metalness: 0.8, roughness: 0.3 })); lever.position.x = -0.56; lever.castShadow = true; pivot.add(lever);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10), std(0x111111)); knob.position.x = -1.1; knob.position.y = 0.05; pivot.add(knob);
  const sl = textSprite('مفتاح كهربائي', { size: 0.36 }); sl.position.set(0, 1.0, B + 0.2); root.add(sl);
  // مكان الاختبار بين ماسكين
  for (const z of [-0.62, 0.62]) { const clip = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.2), std(0x2e7d32, { metalness: 0.4 })); clip.position.set(R, 0.16, z); root.add(clip); }
  const gl = textSprite('ضع المادة هنا', { size: 0.34, color: '#2e7d32' }); gl.position.set(R + 0.1, 0.95, 0); root.add(gl);
  // صينية المواد
  const meshes = {};
  ITEMS.forEach((it, i) => {
    const m = itemMesh(it.k); m.userData.item = it;
    m.home = new THREE.Vector3(-3.15 + (i % 4) * 2.1, 0.12, 3.15 + Math.floor(i / 4) * 1.35);
    m.position.copy(m.home); m.rotation.y = Math.PI / 2; root.add(m); meshes[it.k] = m;
    const t = textSprite(it.name, { size: 0.28, bold: false }); t.position.copy(m.home).add(new THREE.Vector3(0, 0.6, 0)); root.add(t);
  });
  // الإلكترونات تسري في الدارة المغلقة
  const loop = new THREE.CurvePath();
  const LP = [V(L, 0.85), V(L, -0.85), V(L, T), V(R, T), V(R, B), V(L, B), V(L, 0.85)];
  for (let i = 0; i < LP.length - 1; i++) loop.add(new THREE.LineCurve3(LP[i], LP[i + 1]));
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff176 }), 44);
  dots.visible = false; root.add(dots);
  const S = { closed: false, item: null, cut: false, flow: 0, tested: {} };
  const tmp = new THREE.Object3D();
  stage.onFrame.add((dt, time) => {
    const on = S.closed && !S.cut && S.item && S.item.cond;
    S.flow = THREE.MathUtils.clamp(S.flow + (on ? dt * 2.5 : -dt * 4), 0, 1);
    glassMat.emissiveIntensity = 2.2 * S.flow; lamp.intensity = 14 * S.flow; halo.material.opacity = 0.55 * S.flow;
    filMat.color.setHex(S.flow > 0.3 ? 0xfff59d : 0x6d4c41);
    dots.visible = S.flow > 0.05;
    if (dots.visible) for (let i = 0; i < dots.count; i++) { loop.getPointAt(((i / dots.count) + time * 0.12) % 1, tmp.position); tmp.position.y += 0.02; tmp.updateMatrix(); dots.setMatrixAt(i, tmp.matrix); }
    dots.instanceMatrix.needsUpdate = true;
  });
  function explain() {
    const it = S.item, tested = Object.values(S.tested);
    let msg;
    if (S.cut) msg = '✂️ أحد الأسلاك مقطوع: الدارة مفتوحة، فلا تسري الكهرباء ولا يضيء المصباح.';
    else if (!it) msg = 'ضع مادة في مكان الاختبار (بين الماسكين الأخضرين)، ثم أغلق المفتاح.';
    else if (!S.closed) msg = `وضعت «${it.name}». المفتاح مفتوح، فالدارة مفتوحة. أغلق المفتاح لتختبرها.`;
    else msg = it.cond ? `💡 أضاء المصباح! الدارة مغلقة، و«${it.name}» موصل للكهرباء. ${it.why}` : `⚫ لم يضئ المصباح. «${it.name}» عازل للكهرباء. ${it.why}`;
    ui.say(msg);
    ui.table.innerHTML = tested.length ? `<b>نتائجك:</b> ${tested.map((t) => `<span class="badge ${t.cond ? 'green' : 'red'}" style="margin:2px">${esc(t.name)}: ${t.cond ? 'موصل' : 'عازل'}</span>`).join('')}` : '<span class="muted">جرّب المواد واحدة واحدة لتصنّفها إلى موصلة وعازلة.</span>';
    ui.swBtn.textContent = S.closed ? '🔓 افتح المفتاح' : '🔒 أغلق المفتاح';
    ui.cutBtn.textContent = S.cut ? '🔧 أصلح السلك' : '✂️ اقطع سلكًا';
  }
  const record = () => { if (S.item && S.closed && !S.cut) S.tested[S.item.k] = S.item; };
  async function place(k) {
    const m = meshes[k], it = ITEMS.find((x) => x.k === k);
    if (S.item && S.item.k === k) return;
    if (S.item) { const old = meshes[S.item.k], from = old.position.clone(); tween(500, (e) => old.position.lerpVectors(from, old.home, e)); }
    S.item = null; explain();
    const from = m.position.clone(), to = new THREE.Vector3(R, 0.34, 0);
    await tween(700, (e) => { m.position.lerpVectors(from, to, e); m.position.y += Math.sin(e * Math.PI) * 0.9; m.rotation.y = Math.PI / 2 * (1 - e); });
    S.item = it; record(); explain();
  }
  async function toggleSwitch() {
    S.closed = !S.closed;
    const a0 = pivot.rotation.z, a1 = S.closed ? 0 : 0.85;
    await tween(350, (e) => { pivot.rotation.z = a0 + (a1 - a0) * e; });
    record(); explain();
  }
  pivot.rotation.z = 0.85;
  function toggleCut() { S.cut = !S.cut; brk.material = S.cut ? std(0x555555, { transparent: true, opacity: 0.25 }) : wireMat; record(); explain(); }
  bindPointer(stage, {
    onClick: (ray) => {
      const hits = ray.intersectObjects([...Object.values(meshes), sw], true);
      if (!hits.length) return;
      let o = hits[0].object; while (o && !o.userData.item && o !== sw) o = o.parent;
      if (o === sw) toggleSwitch(); else if (o && o.userData.item) place(o.userData.item.k);
    },
  });
  explain();
  return { place, toggleSwitch, toggleCut, destroy() { scene.remove(root); } };
}

// ======================= ٢) الشمس والأرض والقمر =======================
function earthTexture() {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#dfeffa'); g.addColorStop(0.08, '#2f78b7'); g.addColorStop(0.92, '#2f78b7'); g.addColorStop(1, '#e8f3fa');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  // يابسة تقريبية بخطوط الطول والعرض (lon: −180..180 ، lat: −90..90)
  const P = (lon, lat) => [((lon + 180) / 360) * W, ((90 - lat) / 180) * H];
  const land = (pts, col = '#5a9e4b') => { x.fillStyle = col; x.beginPath(); pts.forEach(([lo, la], i) => { const [px, py] = P(lo, la); i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.closePath(); x.fill(); };
  land([[-17, 21], [-6, 35], [10, 37], [32, 31], [43, 12], [51, 11], [40, -15], [35, -25], [20, -35], [12, -18], [9, 4], [-8, 5], [-17, 14]], '#b9a26b'); // أفريقيا
  land([[35, 30], [35, 34], [48, 30], [56, 25], [57, 23], [59.8, 22.5], [57, 18], [52, 16], [43, 13], [39, 20]], '#d9b26f'); // شبه الجزيرة العربية
  land([[-10, 36], [-9, 43], [0, 50], [10, 55], [28, 60], [30, 70], [60, 70], [100, 75], [140, 72], [175, 65], [140, 50], [122, 40], [120, 25], [105, 10], [100, 20], [90, 22], [78, 8], [72, 20], [60, 25], [50, 30], [40, 38], [28, 37], [10, 44], [-2, 36]]); // أوراسيا
  land([[-168, 66], [-140, 70], [-95, 72], [-60, 60], [-55, 50], [-70, 43], [-81, 25], [-97, 18], [-105, 22], [-118, 33], [-125, 48], [-150, 60]]); // أمريكا الشمالية
  land([[-80, 10], [-60, 10], [-35, -6], [-40, -22], [-58, -38], [-70, -55], [-75, -40], [-72, -15], [-80, -2]]); // أمريكا الجنوبية
  land([[113, -22], [122, -14], [136, -12], [146, -18], [153, -28], [147, -38], [135, -35], [115, -34]], '#c9a96b'); // أستراليا
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function moonTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#bdbdbd'; x.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 70; i++) { x.fillStyle = `rgba(90,90,90,${0.15 + Math.random() * 0.25})`; x.beginPath(); x.arc(Math.random() * 256, Math.random() * 128, 2 + Math.random() * 9, 0, Math.PI * 2); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const PHASES = [
  [1.0, 'محاق (القمر الجديد)', 'القمر بين الأرض والشمس، فوجهه المضيء بعيد عنا ولا نراه.'],
  [6.4, 'هلال متزايد', 'نرى جزءًا صغيرًا من وجه القمر المضيء، ويزداد كل ليلة.'],
  [8.9, 'تربيع أول', 'نرى نصف وجه القمر المضيء.'],
  [13.8, 'أحدب متزايد', 'نرى أكثر من النصف، ويقترب من البدر.'],
  [15.8, 'بدر', 'الأرض بين الشمس والقمر، فنرى وجهه المضيء كاملًا.'],
  [21.1, 'أحدب متناقص', 'يبدأ الجزء المضيء الذي نراه بالتناقص.'],
  [23.6, 'تربيع أخير', 'نرى النصف الآخر من وجه القمر المضيء.'],
  [28.5, 'هلال متناقص', 'يصغر الهلال حتى يختفي في المحاق.'],
  [29.6, 'محاق (القمر الجديد)', 'القمر بين الأرض والشمس، فوجهه المضيء بعيد عنا ولا نراه.'],
];
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
function seasonOf(m) { // نصف الكرة الشمالي (عُمان)
  if ([12, 1, 2].includes(m)) return ['الشتاء', 'نصف الأرض الشمالي (وفيه عُمان) مائل بعيدًا عن الشمس، فتصلنا أشعتها مائلة والنهار أقصر، فيكون الجو أبرد.'];
  if ([3, 4, 5].includes(m)) return ['الربيع', 'لا يميل أي من نصفي الأرض نحو الشمس كثيرًا، فيتقارب طول الليل والنهار ويعتدل الجو.'];
  if ([6, 7, 8].includes(m)) return ['الصيف', 'نصف الأرض الشمالي (وفيه عُمان) مائل نحو الشمس، فتصلنا أشعتها شبه عمودية والنهار أطول، فيكون الجو حارًّا.'];
  return ['الخريف', 'يعود ميل نصفي الأرض إلى التوازن، فيتقارب طول الليل والنهار ويبدأ الجو يبرد.'];
}
function skyLesson(stage, ui, mode) {
  const { scene } = stage;
  const root = new THREE.Group(); scene.add(root);
  scene.background = new THREE.Color(0x070b1a); scene.fog = null;
  stage.sun.intensity = 0; // الضوء من الشمس نفسها فقط
  const amb = new THREE.AmbientLight(0x8899bb, 0.12); root.add(amb);
  scene.children.filter((o) => o.isHemisphereLight).forEach((h) => { h.userData.was = h.intensity; h.intensity = 0.05; });
  // نجوم
  const sp = new Float32Array(900 * 3); for (let i = 0; i < 900; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(60 + Math.random() * 20); sp.set([v.x, v.y, v.z], i * 3); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  root.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.18 })));
  // الشمس
  const sun = new THREE.Mesh(new THREE.SphereGeometry(1.6, 40, 28), new THREE.MeshBasicMaterial({ color: 0xffc83d })); root.add(sun);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffb300, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false })); glow.scale.set(9, 9, 1); root.add(glow);
  const light = new THREE.PointLight(0xffffff, 4.2, 0, 0); root.add(light);
  const sunL = textSprite('الشمس', { size: 0.6 }); sunL.position.set(0, 2.5, 0); root.add(sunL);
  // الأرض: محور مائل ٢٣٫٥° ثابت الاتجاه في الفضاء
  const ER = 9;
  const earthOrbit = new THREE.Group(); root.add(earthOrbit);
  const tilt = new THREE.Group(); tilt.rotation.z = THREE.MathUtils.degToRad(23.5); earthOrbit.add(tilt);
  const spin = new THREE.Group(); tilt.add(spin);
  const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.MeshStandardMaterial({ map: earthTexture(), roughness: 0.85 })); spin.add(earth);
  const axis = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.9, 8), new THREE.MeshBasicMaterial({ color: 0xffffff })); tilt.add(axis);
  const npl = textSprite('الشمال', { size: 0.3 }); npl.position.set(0, 1.65, 0); tilt.add(npl);
  // دبوس عُمان (خط عرض ٢٣° شمالًا، خط طول ٥٨° شرقًا)
  const lat = THREE.MathUtils.degToRad(23), lon = THREE.MathUtils.degToRad(58);
  const omanN = new THREE.Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon));
  const pin = new THREE.Group(); pin.position.copy(omanN); pin.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), omanN); spin.add(pin);
  const pinStick = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.35, 6), new THREE.MeshBasicMaterial({ color: 0xffffff })); pinStick.position.y = 0.17; pin.add(pinStick);
  const pinHead = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), new THREE.MeshBasicMaterial({ color: 0xdb161b })); pinHead.position.y = 0.36; pin.add(pinHead);
  const omanL = textSprite('عُمان', { size: 0.26 }); scene.add(omanL);
  const earthL = textSprite('الأرض', { size: 0.42 }); scene.add(earthL);
  // القمر يدور حول الأرض
  const moonPivot = new THREE.Group(); earthOrbit.add(moonPivot);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(0.34, 32, 20), new THREE.MeshStandardMaterial({ map: moonTexture(), roughness: 1 })); moon.position.x = 2.6; moonPivot.add(moon);
  const moonL = textSprite('القمر', { size: 0.32 }); scene.add(moonL);
  const orbitLine = new THREE.Mesh(new THREE.RingGeometry(2.58, 2.62, 80), new THREE.MeshBasicMaterial({ color: 0x7aa2d6, transparent: true, opacity: 0.45, side: THREE.DoubleSide })); orbitLine.rotation.x = -Math.PI / 2; earthOrbit.add(orbitLine);
  const earthPath = new THREE.Mesh(new THREE.RingGeometry(ER - 0.03, ER + 0.03, 160), new THREE.MeshBasicMaterial({ color: 0x5b6b8a, transparent: true, opacity: 0.5, side: THREE.DoubleSide })); earthPath.rotation.x = -Math.PI / 2; root.add(earthPath);
  // نافذة «القمر كما نراه من الأرض»
  const eyeCam = new THREE.PerspectiveCamera(20, 1, 0.1, 100);
  const S = { mode, playing: true, speed: 1, hour: 9, day: 4, month: 6 };
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  function placeEarth() {
    // يونيو: الأرض في الجهة التي يميل فيها القطب الشمالي نحو الشمس
    const a = ((S.month - 6) / 12) * Math.PI * 2; // المحور يميل نحو −x، فالأرض في +x يونيو
    earthOrbit.position.set(Math.cos(a) * ER, 0, Math.sin(a) * ER);
    earthOrbit.rotation.y = 0;
    // الساعة: عُمان تواجه الشمس ظهرًا (١٢) وتعطيها ظهرها منتصف الليل (اتجاه الشمس محسوب في إطار المحور المائل)
    const toSun = tmp.copy(earthOrbit.position).negate().normalize();
    const local = toSun.clone().applyQuaternion(tilt.quaternion.clone().invert());
    spin.rotation.y = Math.atan2(-local.z, local.x) - lon + ((S.hour - 12) / 24) * Math.PI * 2;
    // القمر: يوم الشهر القمري ← زاويته من خط الأرض–الشمس (٠ = محاق: القمر بين الأرض والشمس)
    moonPivot.rotation.y = Math.atan2(-toSun.z, toSun.x) + (S.day / 29.53) * Math.PI * 2;
  }
  function phaseInfo() { const d = ((S.day % 29.53) + 29.53) % 29.53; return PHASES.find((p) => d <= p[0]) || PHASES[0]; }
  function isDay() { pinHead.getWorldPosition(tmp); earth.getWorldPosition(tmp2); const n = tmp.clone().sub(tmp2).normalize(); return n.dot(tmp2.clone().negate().normalize()) > 0; }
  let lastTxt = '';
  stage.onFrame.add((dt, time) => {
    glow.material.opacity = 0.4 + Math.sin(time * 2) * 0.05;
    if (S.playing) {
      if (S.mode === 'day') { S.hour = (S.hour + dt * 2.2 * S.speed) % 24; ui.slider.value = S.hour; }
      if (S.mode === 'moon') { S.day = (S.day + dt * 1.6 * S.speed) % 29.53; ui.slider.value = S.day; }
      if (S.mode === 'season') { S.month = ((S.month - 1 + dt * 0.45 * S.speed) % 12) + 1; ui.slider.value = S.month; }
    }
    if (S.mode === 'season') S.hour = (S.hour + dt * 8) % 24;
    placeEarth();
    earth.getWorldPosition(tmp); earthL.position.copy(tmp).add(new THREE.Vector3(0, 1.9 * earthOrbit.scale.x, 0)); earthL.visible = S.mode !== 'day';
    earthOrbit.scale.setScalar(S.mode === 'season' ? 1.8 : 1);
    pinHead.getWorldPosition(tmp2); omanL.position.copy(tmp2).add(tmp2.clone().sub(tmp).normalize().multiplyScalar(0.35)); omanL.visible = S.mode === 'day';
    moon.getWorldPosition(tmp2); moonL.position.copy(tmp2).add(new THREE.Vector3(0, 0.7, 0));
    moon.visible = moonL.visible = orbitLine.visible = S.mode !== 'season';
    if (S.mode !== 'sky') stage.view.target.copy(S.mode === 'season' ? new THREE.Vector3() : tmp);
    let txt;
    if (S.mode === 'day') {
      const dayNow = isDay(), h = Math.floor(S.hour), mm = Math.floor((S.hour % 1) * 60);
      txt = `${dayNow ? '☀️ نهار في عُمان' : '🌙 ليل في عُمان'} — الساعة ${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')} تقريبًا`;
      ui.info.textContent = txt;
      const now = dayNow ? 'نهار' : 'ليل';
      if (now !== lastTxt) { lastTxt = now; ui.say(dayNow ? 'الدبوس الأحمر (عُمان) في الجهة المواجهة للشمس، فهو نهار عندنا. الأرض تدور حول محورها مرة كل ٢٤ ساعة تقريبًا.' : 'دارت الأرض فصارت عُمان في الجهة البعيدة عن الشمس، فهو ليل عندنا. النهار الآن في الجهة الأخرى من الأرض.'); }
    } else if (S.mode === 'moon') {
      const p = phaseInfo();
      ui.info.textContent = `🌙 اليوم ${Math.floor(S.day) + 1} من الشهر القمري: ${p[1]}`;
      if (p[1] !== lastTxt) { lastTxt = p[1]; ui.say(`${p[1]}: ${p[2]} نصف القمر المواجه للشمس مضيء دائمًا، ويتغير ما نراه منه بحسب موضع القمر حول الأرض.`); }
    } else {
      const m = Math.min(12, Math.max(1, Math.round(S.month))), [season, why] = seasonOf(m);
      ui.info.textContent = `📅 ${MONTHS[m - 1]}: ${season} في عُمان`;
      if (season !== lastTxt) { lastTxt = season; ui.say(`${season} في عُمان: ${why} الفصول سببها ميل محور الأرض، لا قربها أو بعدها عن الشمس.`); }
    }
  });
  // نافذة الطور: كاميرا في مركز الأرض تنظر إلى القمر
  stage.post.add((r) => {
    if (S.mode !== 'moon') return;
    const W = r.domElement.clientWidth, H = r.domElement.clientHeight, s = Math.round(Math.min(W, H) * 0.32);
    earth.getWorldPosition(eyeCam.position); moon.getWorldPosition(tmp2); eyeCam.lookAt(tmp2); eyeCam.aspect = 1; eyeCam.updateProjectionMatrix();
    const vis = [earth.visible, axis.visible, pin.visible, earthL.visible, moonL.visible, orbitLine.visible];
    earth.visible = axis.visible = pin.visible = earthL.visible = moonL.visible = orbitLine.visible = false; npl.visible = false;
    r.setScissorTest(true); r.setViewport(12, 12, s, s); r.setScissor(12, 12, s, s); r.render(scene, eyeCam);
    r.setScissorTest(false); r.setViewport(0, 0, W, H);
    [earth.visible, axis.visible, pin.visible, earthL.visible, moonL.visible, orbitLine.visible] = vis; npl.visible = true;
  });
  const setMode = (m) => {
    S.mode = m; lastTxt = '';
    const V = { day: { yaw: 0.55, pitch: 0.3, dist: 6 }, moon: { yaw: 0.3, pitch: 1.2, dist: 9.5 }, season: { yaw: 0.25, pitch: 0.42, dist: 26 } }[m];
    Object.assign(stage.view, V); stage.view.def = { ...V };
  };
  setMode(mode);
  return {
    S, setMode,
    set(v) { if (S.mode === 'day') S.hour = v; else if (S.mode === 'moon') S.day = v; else S.month = v; },
    destroy() {
      scene.remove(root, omanL, earthL, moonL);
      scene.background = new THREE.Color(0xf4ecdc); stage.sun.intensity = 1.8;
      scene.children.filter((o) => o.isHemisphereLight).forEach((h) => { h.intensity = h.userData.was ?? 1.6; });
    },
  };
}

// ======================= الصفحة =======================
export async function viewScience(root, app, kind) {
  root.innerHTML = '';
  const isCircuit = kind === 'circuit';
  const qs = new URLSearchParams(location.hash.split('?')[1] || '');
  const page = el(`<div class="page lesson3d">
    <a href="javascript:history.back()" class="btn sm ghost">→ رجوع</a>
    <h1 style="margin-top:10px">🧊 درس تفاعلي: ${isCircuit ? 'الدارة الكهربائية: موصل أم عازل؟' : 'الشمس والأرض والقمر'}</h1>
    ${isCircuit ? '' : `<div class="row" role="tablist" style="gap:8px;margin:8px 0 12px">
      <button class="btn" data-mode="day">☀️ الليل والنهار</button><button class="btn" data-mode="moon">🌙 أطوار القمر</button><button class="btn" data-mode="season">🍂 الفصول الأربعة</button></div>`}
    <div class="card" style="padding:0;overflow:hidden;position:relative">
      <div data-r="cv" style="width:100%;line-height:0"></div>
      <div style="position:absolute;top:10px;left:10px;display:flex;gap:6px">
        <button class="btn sm" data-z="in" aria-label="تكبير">＋</button><button class="btn sm" data-z="out" aria-label="تصغير">－</button><button class="btn sm" data-z="reset" aria-label="إعادة الكاميرا">🎥</button>
      </div>
      <div data-r="info" style="position:absolute;top:10px;right:12px;background:rgba(255,255,255,.92);padding:6px 12px;border-radius:12px;font-weight:700" ${isCircuit ? 'hidden' : ''}></div>
      ${isCircuit ? '' : '<div data-r="eye" style="position:absolute;bottom:14px;left:14px;color:#fff;font-size:.85rem;background:rgba(0,0,0,.45);padding:2px 8px;border-radius:8px" hidden>القمر كما نراه من الأرض</div>'}
    </div>
    <p class="notice" data-r="say" aria-live="polite" style="margin-top:10px"></p>
    <div data-r="ctl" class="card" style="margin-top:10px"></div>
    ${isCircuit ? '' : '<p class="small muted">ملاحظة: أحجام الشمس والأرض والقمر والمسافات بينها ليست بمقياسها الحقيقي، حتى تظهر كلها في المشهد.</p>'}
  </div>`);
  root.appendChild(page);
  const $ = (s) => page.querySelector(s);
  const stage = makeStage($('[data-r=cv]'), isCircuit ? {} : { bg: 0x070b1a, fog: false });
  page.querySelectorAll('[data-z]').forEach((b) => (b.onclick = () => (b.dataset.z === 'reset' ? stage.reset() : stage.zoom(b.dataset.z === 'in' ? 0.85 : 1.18))));
  const say = (t) => { $('[data-r=say]').textContent = t; };
  let lesson;
  const ctl = $('[data-r=ctl]');
  if (isCircuit) {
    Object.assign(stage.view, { yaw: 0.35, pitch: 0.95, dist: 13.5 }); stage.view.target.set(0, 0, 0.9); stage.view.def = { yaw: 0.35, pitch: 0.95, dist: 13.5 };
    ctl.innerHTML = `<div class="row" style="gap:6px;flex-wrap:wrap"><b style="align-self:center">اختر مادة لتختبرها:</b>${ITEMS.map((it) => `<button class="btn sm" data-item="${it.k}">${esc(it.name)}</button>`).join('')}</div>
      <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:10px"><button class="btn primary" data-r="sw"></button><button class="btn" data-r="cut"></button></div>
      <div data-r="table" style="margin-top:10px"></div>
      <p class="small muted" style="margin:8px 0 0">💡 يمكنك أيضًا النقر على المواد وعلى المفتاح داخل المشهد، والسحب لتدوير الكاميرا.</p>`;
    const ui = { say, table: ctl.querySelector('[data-r=table]'), swBtn: ctl.querySelector('[data-r=sw]'), cutBtn: ctl.querySelector('[data-r=cut]') };
    lesson = circuitLesson(stage, ui);
    ctl.querySelectorAll('[data-item]').forEach((b) => (b.onclick = () => lesson.place(b.dataset.item)));
    ui.swBtn.onclick = () => lesson.toggleSwitch(); ui.cutBtn.onclick = () => lesson.toggleCut();
  } else {
    const m0 = ['day', 'moon', 'season'].includes(qs.get('mode')) ? qs.get('mode') : 'day';
    ctl.innerHTML = `<div class="row" style="gap:10px;flex-wrap:wrap;align-items:center">
      <button class="btn primary" data-r="play">⏸ إيقاف</button>
      <label><b data-r="slab"></b> <input type="range" data-r="slider" style="vertical-align:middle;width:220px"></label>
      <label>السرعة <input type="range" min="0.25" max="3" step="0.25" value="1" data-r="speed" style="vertical-align:middle;width:110px"></label></div>`;
    const ui = { say, info: $('[data-r=info]'), slider: ctl.querySelector('[data-r=slider]') };
    lesson = skyLesson(stage, ui, m0);
    const conf = { day: ['الساعة', 0, 23.99, 0.05], moon: ['يوم الشهر القمري', 0, 29.5, 0.05], season: ['الشهر', 1, 12.99, 0.01] };
    const setMode = (m) => {
      lesson.setMode(m);
      page.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('primary', b.dataset.mode === m));
      const [lab, mn, mx, st] = conf[m]; Object.assign(ui.slider, { min: mn, max: mx, step: st });
      ctl.querySelector('[data-r=slab]').textContent = lab;
      $('[data-r=eye]').hidden = m !== 'moon';
      stage.reset();
    };
    page.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => setMode(b.dataset.mode)));
    setMode(m0);
    const play = ctl.querySelector('[data-r=play]');
    play.onclick = () => { lesson.S.playing = !lesson.S.playing; play.textContent = lesson.S.playing ? '⏸ إيقاف' : '▶ تشغيل'; };
    ui.slider.oninput = () => { lesson.S.playing = false; play.textContent = '▶ تشغيل'; lesson.set(+ui.slider.value); };
    ctl.querySelector('[data-r=speed]').oninput = (e) => { lesson.S.speed = +e.target.value; };
    bindPointer(stage, {});
  }
  stage.reset();
  return () => { if (lesson) lesson.destroy(); stage.destroy(); };
}
