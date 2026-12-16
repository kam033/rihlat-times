// عالم المشهد: ساحة القلعة العُمانية (أسوار وأبراج وأبواب وراية)، ثم الممر بالمشاعل، ثم ساحة المعركة.
import * as THREE from 'three';
import { mat } from './rigs.js';

const SAND = 0xe3c08a, WALL = 0xd6ab70, WALL_D = 0xb98a52, WOOD = 0x7a4a26, GOLD = 0xc9a54c;

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function sandTexture() {
  const t = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#e3c08a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4000; i++) { const v = 180 + Math.random() * 60; g.fillStyle = `rgba(${v},${v * 0.78},${v * 0.5},.25)`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    g.strokeStyle = 'rgba(150,110,60,.12)'; g.lineWidth = 3;
    for (let y = 20; y < h; y += 40) { g.beginPath(); for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x / 20) * 6); g.stroke(); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(16, 16);
  return t;
}
/** لافتة نصية عربية (تُرسم في canvas فيتشكّل الخط العربي صحيحًا) */
export function textPlane(text, { w = 4, h = 1, color = '#fff4dc', bg = 'rgba(122,23,18,.92)', border = '#c9a54c', size = 64, dim = false } = {}) {
  const tex = canvasTex(1024, 256, (g, W, H) => {
    g.fillStyle = bg; g.strokeStyle = border; g.lineWidth = 14;
    const r = 40; g.beginPath(); g.moveTo(r, 8); g.arcTo(W - 8, 8, W - 8, H - 8, r); g.arcTo(W - 8, H - 8, 8, H - 8, r); g.arcTo(8, H - 8, 8, 8, r); g.arcTo(8, 8, W - 8, 8, r); g.closePath(); g.fill(); g.stroke();
    g.direction = 'rtl'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color;
    let fs = size * 2; g.font = `bold ${fs}px "Reem Kufi", Tajawal, Tahoma, sans-serif`;
    while (g.measureText(text).width > W - 80 && fs > 40) { fs -= 6; g.font = `bold ${fs}px "Reem Kufi", Tajawal, Tahoma, sans-serif`; }
    g.fillText(text, W / 2, H / 2 + 6);
  });
  const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: dim ? 0.55 : 1, depthWrite: false });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  p.renderOrder = 2;
  return p;
}
function omanFlagTexture() {
  return canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h / 3);
    g.fillStyle = '#c8102e'; g.fillRect(0, h / 3, w, h / 3);
    g.fillStyle = '#00843d'; g.fillRect(0, (2 * h) / 3, w, h / 3);
    g.fillStyle = '#c8102e'; g.fillRect(0, 0, w * 0.27, h); // الشريط العمودي عند السارية
    // الشعار الوطني مبسّطًا بالأبيض: خنجر وسيفان متقاطعان
    g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.lineCap = 'round';
    const cx = w * 0.135, cy = h * 0.2;
    g.beginPath(); g.moveTo(cx - 14, cy - 12); g.quadraticCurveTo(cx, cy + 2, cx + 14, cy + 14); g.moveTo(cx + 14, cy - 12); g.quadraticCurveTo(cx, cy + 2, cx - 14, cy + 14); g.stroke();
    g.lineWidth = 5; g.beginPath(); g.moveTo(cx, cy - 14); g.lineTo(cx, cy + 12); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.moveTo(cx - 7, cy - 6); g.lineTo(cx + 7, cy - 6); g.stroke();
  });
}
let _soft = null;
/** خامة جسيم دائري ناعم (تجعل الغبار والدخان دوائر لا مربعات) */
export function softDot() {
  if (!_soft) _soft = canvasTex(64, 64, (g, W, H) => { const r = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.4, 'rgba(255,255,255,.6)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, W, H); });
  return _soft;
}
function box(parent, size, pos, m, { shadow = true, receive = true } = {}) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(...size), m); o.position.set(...pos); o.castShadow = shadow; o.receiveShadow = receive; parent.add(o); return o;
}
/** شرفات القلعة: شبكة مكررة (InstancedMesh) لرسم مئات القطع دفعة واحدة */
function crenels(parent, points, size, m) {
  const g = new THREE.BoxGeometry(...size), im = new THREE.InstancedMesh(g, m, points.length), d = new THREE.Object3D();
  points.forEach((p, i) => { d.position.set(...p); d.updateMatrix(); im.setMatrixAt(i, d.matrix); });
  im.castShadow = true; im.receiveShadow = true; parent.add(im); return im;
}
function tower(parent, x, z, h, r, mW, mD) {
  const t = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r, h, 20), mW); t.position.set(x, h / 2, z); t.castShadow = t.receiveShadow = true; parent.add(t);
  const pts = []; for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; pts.push([x + Math.cos(a) * r * 0.95, h + 0.35, z + Math.sin(a) * r * 0.95]); }
  crenels(parent, pts, [0.55, 0.7, 0.55], mD);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.02, r * 0.95, 0.4, 20), mD); top.position.set(x, h - 0.1, z); parent.add(top);
  return t;
}

/**
 * يبني الساحة الرئيسية بالأبواب.
 * gates: [{ key, name, state: 'open'|'locked'|'done', reason, chosen }]
 */
export function buildCourtyard(scene, gatesSpec, { quality = 'high' } = {}) {
  const root = new THREE.Group(); root.name = 'courtyard'; scene.add(root);
  const mW = mat(WALL, { rough: 0.95 }), mD = mat(WALL_D, { rough: 0.95 }), mWood = mat(WOOD, { rough: 0.8 }), mGold = mat(GOLD, { metal: 0.7, rough: 0.35 });
  // الأرض الرملية
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.MeshStandardMaterial({ map: sandTexture(), roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; root.add(ground);
  const n = gatesSpec.length, spacing = n <= 3 ? 8 : 6.6, W = Math.max(16, (n * spacing) / 2 + 5);
  const WZ = -12, H = 6, T = 2;
  // السور الشمالي بفتحات للأبواب
  const gx = gatesSpec.map((_, i) => (i - (n - 1) / 2) * spacing);
  const holes = gx.map((x) => [x - 1.8, x + 1.8]);
  let cur = -W;
  for (const [a, b] of [...holes, [W, W]]) {
    if (a > cur) box(root, [a - cur, H, T], [(a + cur) / 2, H / 2, WZ], mW);
    cur = b;
  }
  for (const [a, b] of holes) box(root, [b - a, H - 4.6, T], [(a + b) / 2, H - (H - 4.6) / 2, WZ], mW); // فوق الأبواب
  const pts = []; for (let x = -W + 0.6; x < W; x += 1.3) pts.push([x, H + 0.35, WZ + 0.6]);
  // الأسوار الجانبية
  for (const s of [-1, 1]) {
    box(root, [T, H - 1, 26], [s * W, (H - 1) / 2, 1], mW);
    for (let z = -11.5; z < 14; z += 1.3) pts.push([s * W, H - 1 + 0.35, z]);
  }
  crenels(root, pts, [0.6, 0.7, 0.6], mD);
  tower(root, -W, WZ, H + 3.2, 2.4, mW, mD);
  const tR = tower(root, W, WZ, H + 3.2, 2.4, mW, mD);
  for (const s of [-1, 1]) tower(root, s * W, 14, H + 1.5, 2, mW, mD);
  // راية سلطنة عُمان فوق البرج
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4, 8), mat(0x5b4636)); pole.position.set(W, H + 3.2 + 2, WZ); root.add(pole);
  const flagGeo = new THREE.PlaneGeometry(2.4, 1.2, 16, 6); flagGeo.translate(1.2, 0, 0);
  const flag = new THREE.Mesh(flagGeo, new THREE.MeshStandardMaterial({ map: omanFlagTexture(), side: THREE.DoubleSide, roughness: 0.9 }));
  flag.position.set(W + 0.05, H + 3.2 + 3.3, WZ); flag.castShadow = true; root.add(flag);
  const flagBase = flagGeo.attributes.position.array.slice();
  // نخيل للزينة
  for (const [x, z] of [[-W + 3, 10], [W - 3, 10], [-W + 3, -6], [W - 3, -6]]) {
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 5, 8), mat(0x8a6a45)); tr.position.set(x, 2.5, z); tr.rotation.z = 0.06; tr.castShadow = true; root.add(tr);
    for (let k = 0; k < 7; k++) { const lf = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 0.6), mat(0x4f7d3a)); const a = (k / 7) * Math.PI * 2; lf.position.set(x + Math.cos(a) * 1.1, 5.1, z + Math.sin(a) * 1.1); lf.rotation.set(0, -a, -0.4); lf.castShadow = true; root.add(lf); }
  }

  // الأبواب
  const gates = gatesSpec.map((g, i) => {
    const x = gx[i], grp = new THREE.Group(); grp.position.set(x, 0, WZ); root.add(grp);
    box(grp, [0.7, 4.8, 2.3], [-1.85, 2.4, 0], mD); box(grp, [0.7, 4.8, 2.3], [1.85, 2.4, 0], mD);
    box(grp, [4.4, 0.7, 2.3], [0, 4.95, 0], mD); // العتبة العلوية
    const arch = new THREE.Mesh(new THREE.CircleGeometry(1.5, 24, 0, Math.PI), mD); arch.position.set(0, 4.4, 1.16); grp.add(arch); // قوس مسطح على الواجهة
    const archIn = new THREE.Mesh(new THREE.CircleGeometry(1.25, 24, 0, Math.PI), mat(0x3a2414)); archIn.position.set(0, 4.4, 1.17); grp.add(archIn);
    // المصراعان (يدوران حول مفصليهما ويُفتحان من المنتصف إلى الداخل)
    const leaf = (s) => {
      const p = new THREE.Group(); p.position.set(1.5 * s, 0, -0.2); grp.add(p);
      box(p, [1.5, 4.4, 0.22], [-0.75 * s, 2.2, 0], mWood);
      for (const y of [1, 2.2, 3.4]) box(p, [1.4, 0.1, 0.26], [-0.75 * s, y, 0], mGold, { shadow: false });
      for (let yy = 0.6; yy < 4.2; yy += 0.7) for (const xx of [-0.35, -1.15]) { const st = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), mGold); st.position.set(xx * s, yy, 0.14); p.add(st); }
      return p;
    };
    const leafL = leaf(-1), leafR = leaf(1);
    // رمز المجال فوق الباب (يضيء عند الفتح)
    const runeMat = new THREE.MeshStandardMaterial({ color: 0x2b1d14, emissive: g.state === 'locked' ? 0x551111 : 0x29b6f6, emissiveIntensity: g.state === 'locked' ? 0.3 : 0.5 });
    const rune = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.08, 8, 24), runeMat); rune.position.set(0, 5.1, 1.2); grp.add(rune);
    const runeCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), runeMat); runeCore.position.copy(rune.position); grp.add(runeCore);
    // اسم المجال فوق الباب
    const label = textPlane('باب ' + g.name, { w: Math.min(spacing - 0.6, 6), h: 1.5, dim: g.state === 'locked', bg: g.chosen ? 'rgba(11,110,58,.94)' : 'rgba(122,23,18,.92)' });
    label.position.set(0, H + 1.6, 1.3); grp.add(label);
    // الأقفال: سلاسل وقفل للأبواب المغلقة، وطاقة سحرية تسقط عند الفتح
    const lockGrp = new THREE.Group(); grp.add(lockGrp);
    const lockMat = new THREE.MeshStandardMaterial({ color: 0x555555, metalness: 0.9, roughness: 0.4, emissive: g.state === 'locked' ? 0xb71c1c : 0x29b6f6, emissiveIntensity: 0.6 });
    for (const s of [-1, 1]) { const ch = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 0.12), lockMat); ch.position.set(0, 2.2, 0.15); ch.rotation.z = 0.5 * s; lockGrp.add(ch); }
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, 0.25), lockMat); lock.position.set(0, 2.2, 0.25); lockGrp.add(lock);
    const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.05, 6, 12, Math.PI), lockMat); shackle.position.set(0, 2.5, 0.25); lockGrp.add(shackle);
    // ضوء ذهبي يخرج من الباب المفتوح
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(3, 4.4), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.position.set(0, 2.2, -0.6); grp.add(glow);
    // منطقة نقر كبيرة
    const hit = new THREE.Mesh(new THREE.BoxGeometry(3.6, 6.5, 2.5), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(0, 3.2, 0.5); hit.userData.gate = g.key; grp.add(hit);
    return { ...g, x, z: WZ, group: grp, leafL, leafR, rune, runeCore, runeMat, label, lockGrp, lockMat, glow, hit, front: new THREE.Vector3(x, 0, WZ + 2.4) };
  });

  // غبار يتطاير مع الريح
  const nDust = quality === 'low' ? 80 : 220;
  const dGeo = new THREE.BufferGeometry(), dp = new Float32Array(nDust * 3);
  for (let i = 0; i < nDust; i++) { dp[i * 3] = (Math.random() - 0.5) * 50; dp[i * 3 + 1] = Math.random() * 3; dp[i * 3 + 2] = (Math.random() - 0.5) * 30; }
  dGeo.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(dGeo, new THREE.PointsMaterial({ color: 0xf3dcb0, size: 0.14, map: softDot(), transparent: true, opacity: 0.7, depthWrite: false }));
  root.add(dust);

  function update(dt, t) {
    // تموّج الراية
    const a = flagGeo.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const x = flagBase[i * 3], y = flagBase[i * 3 + 1];
      a.array[i * 3 + 2] = Math.sin(x * 2.2 - t * 6) * 0.14 * (x / 2.4) + Math.sin(y * 3 + t * 4) * 0.03 * (x / 2.4);
    }
    a.needsUpdate = true;
    const p = dGeo.attributes.position.array;
    for (let i = 0; i < nDust; i++) {
      p[i * 3] += dt * (1.6 + (i % 5) * 0.3); p[i * 3 + 1] += Math.sin(t * 2 + i) * dt * 0.2;
      if (p[i * 3] > 25) { p[i * 3] = -25; p[i * 3 + 1] = Math.random() * 3; }
    }
    dGeo.attributes.position.needsUpdate = true;
    for (const g of gates) { g.rune.rotation.z += dt * (g.state === 'locked' ? 0.2 : 0.8); g.runeCore.rotation.y += dt; }
  }
  return { root, gates, update, wallZ: WZ, width: W, flag, towerR: tR };
}

/** مشعل: عصا ولهب متوهج (الضوء الفعلي تحمله مصابيح قليلة متنقلة للأداء) */
function torch(parent, x, y, z, flames) {
  const st = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.04, 0.6, 6), mat(0x4a2e1c)); st.position.set(x, y, z); parent.add(st);
  const f = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 8), new THREE.MeshBasicMaterial({ color: 0xffa040 })); f.position.set(x, y + 0.45, z); parent.add(f);
  const f2 = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.3, 8), new THREE.MeshBasicMaterial({ color: 0xfff2a8 })); f2.position.set(x, y + 0.42, z); parent.add(f2);
  flames.push(f, f2);
  return new THREE.Vector3(x, y + 0.5, z);
}

/** الممر وساحة المعركة خلف الباب المختار */
export function buildPassage(scene, gate, { quality = 'high' } = {}) {
  const root = new THREE.Group(); root.name = 'passage'; scene.add(root);
  const x0 = gate.x, z0 = gate.z - 1.2, L = 26;
  const mW = mat(0x9c7a52, { rough: 1 }), mD = mat(0x6e5236, { rough: 1 }), mFloor = mat(0x8a6a48, { rough: 1 });
  const flames = [], torchPos = [];
  // الممر
  box(root, [5, 0.2, L], [x0, -0.05, z0 - L / 2], mFloor);
  for (const s of [-1, 1]) box(root, [0.8, 5, L], [x0 + 2.8 * s, 2.5, z0 - L / 2], mW);
  for (let z = z0 - 2; z > z0 - L; z -= 4) { box(root, [6.4, 0.6, 0.8], [x0, 5.1, z], mD); }
  box(root, [6.4, 0.4, L], [x0, 5.4, z0 - L / 2], mD);
  for (let i = 0, z = z0 - 3; z > z0 - L; z -= 6, i++) torchPos.push(torch(root, x0 + (i % 2 ? 2.3 : -2.3), 2.6, z, flames));
  // بوابة خلف البطل تُغلق (حاجز معدني ينزل)
  const portcullis = new THREE.Group(); portcullis.position.set(x0, 5, z0 - 1.5); root.add(portcullis);
  for (let i = -2; i <= 2; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.12, 5, 0.12), mat(0x3a3a3a, { metal: 0.8, rough: 0.5 })); b.position.set(i * 0.9, 2.5, 0); portcullis.add(b); }
  for (const y of [0.8, 2.5, 4.2]) { const b = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.12, 0.12), mat(0x3a3a3a, { metal: 0.8, rough: 0.5 })); b.position.set(0, y, 0); portcullis.add(b); }
  // ساحة المعركة الدائرية
  const AZ = z0 - L - 13, R = 13;
  const arena = new THREE.Vector3(x0, 0, AZ);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(R, 48), new THREE.MeshStandardMaterial({ map: sandTexture(), roughness: 1, color: 0xd9b27a }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(x0, 0.01, AZ); floor.receiveShadow = true; root.add(floor);
  // جدار الساحة مع فتحة حيث يدخل الممر (حتى لا يحجب الجدار الكاميرا عندما تكون داخل الساحة)
  const gapA = 0.24;
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 7, 48, 1, true, gapA, Math.PI * 2 - gapA * 2), new THREE.MeshStandardMaterial({ color: 0xa47e52, roughness: 1, side: THREE.BackSide }));
  ring.position.set(x0, 3.5, AZ); ring.receiveShadow = true; root.add(ring);
  box(root, [6.6, 1.6, 1], [x0, 6.2, AZ + R - 0.2], mD); // عتبة فوق فتحة الممر
  const cp = []; for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2; cp.push([x0 + Math.cos(a) * (R - 0.3), 7.3, AZ + Math.sin(a) * (R - 0.3)]); }
  crenels(root, cp, [0.6, 0.7, 0.6], mD);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.2; torchPos.push(torch(root, x0 + Math.cos(a) * (R - 0.8), 3, AZ + Math.sin(a) * (R - 0.8), flames)); }
  // بوابة الوحش في الطرف البعيد: قوس مظلم يخرج منه الدخان
  const mgZ = AZ - R + 0.5;
  box(root, [6, 6.5, 1.2], [x0 - 4, 3.25, mgZ], mD); box(root, [6, 6.5, 1.2], [x0 + 4, 3.25, mgZ], mD); box(root, [2.2, 1.5, 1.2], [x0, 5.75, mgZ], mD);
  const dark = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 5), new THREE.MeshBasicMaterial({ color: 0x050302 })); dark.position.set(x0, 2.5, mgZ + 0.1); root.add(dark);
  // دخان الظهور
  const nS = quality === 'low' ? 40 : 90, sGeo = new THREE.BufferGeometry(), sp = new Float32Array(nS * 3);
  for (let i = 0; i < nS; i++) { sp[i * 3] = x0 + (Math.random() - 0.5) * 6; sp[i * 3 + 1] = Math.random() * 4; sp[i * 3 + 2] = mgZ + 1 + Math.random() * 4; }
  sGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const smoke = new THREE.Points(sGeo, new THREE.PointsMaterial({ color: 0x9a8a7a, size: 2.2, map: softDot(), transparent: true, opacity: 0, depthWrite: false, sizeAttenuation: true }));
  root.add(smoke);
  // عينان مضيئتان في الظلام قبل الظهور
  const eyes = new THREE.Group(); eyes.position.set(x0, 3.2, mgZ + 0.3); root.add(eyes);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffb300, transparent: true, opacity: 0 });
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), eyeMat); e.position.x = s * 0.45; e.scale.set(1.4, 0.6, 1); eyes.add(e); }

  function update(dt, t) {
    flames.forEach((f, i) => { const k = 1 + Math.sin(t * 18 + i * 1.7) * 0.12 + Math.sin(t * 7 + i) * 0.08; f.scale.set(k, k * 1.1, k); });
    const p = sGeo.attributes.position.array;
    for (let i = 0; i < nS; i++) { p[i * 3 + 1] += dt * (0.6 + (i % 3) * 0.3); p[i * 3 + 2] += dt * 0.5; if (p[i * 3 + 1] > 5) { p[i * 3 + 1] = 0; p[i * 3 + 2] = mgZ + 1 + Math.random() * 2; } }
    sGeo.attributes.position.needsUpdate = true;
  }
  const corridorEnd = new THREE.Vector3(x0, 0, z0 - L + 1);
  return { root, update, torchPos, portcullis, arena, arenaR: R, monsterGate: new THREE.Vector3(x0, 0, mgZ + 2.2), smoke, eyes, eyeMat, corridorStart: new THREE.Vector3(x0, 0, z0), corridorEnd, dispose() { scene.remove(root); } };
}
