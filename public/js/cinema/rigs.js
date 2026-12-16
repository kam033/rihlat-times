// الشخصيات ثلاثية الأبعاد: نماذج مؤقتة بمفاصل حقيقية (وركان، ركبتان، كتفان، مرفقان، رأس) وحركات إجرائية،
// ومحوّل GLB: إذا وُجد ملف في /models/<id>.glb بحركات بالأسماء نفسها استُخدم تلقائيًا عبر AnimationMixer.
import * as THREE from 'three';

export const CLIPS = ['Idle', 'Run', 'LookAround', 'OpenDoor', 'DrawWeapon', 'Attack', 'Hit', 'Victory', 'Defeat'];
export const MONSTER_CLIPS = ['Idle', 'Reveal', 'Roar', 'Run', 'Attack', 'Hit', 'Victory', 'Defeat'];

const matCache = new Map();
export function mat(color, { emissive = null, ei = 1, rough = 0.8, metal = 0, flat = false } = {}) {
  const k = [color, emissive, ei, rough, metal, flat].join('|');
  if (!matCache.has(k)) {
    const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, flatShading: flat });
    if (emissive) { m.emissive = new THREE.Color(emissive); m.emissiveIntensity = ei; }
    matCache.set(k, m);
  }
  return matCache.get(k);
}
const geoCache = new Map();
function geo(kind, ...a) {
  const k = kind + a.join(',');
  if (!geoCache.has(k)) {
    const G = { box: THREE.BoxGeometry, cyl: THREE.CylinderGeometry, sph: THREE.SphereGeometry, cap: THREE.CapsuleGeometry, cone: THREE.ConeGeometry, tor: THREE.TorusGeometry, ico: THREE.IcosahedronGeometry, oct: THREE.OctahedronGeometry, dod: THREE.DodecahedronGeometry }[kind];
    geoCache.set(k, new G(...a));
  }
  return geoCache.get(k);
}
function mesh(parent, g, m, { p = [0, 0, 0], r = [0, 0, 0], s = null, shadow = true } = {}) {
  const o = new THREE.Mesh(g, m);
  o.position.set(...p); o.rotation.set(...r); if (s) o.scale.set(...s);
  o.castShadow = shadow; o.receiveShadow = false;
  parent.add(o);
  return o;
}
function pivot(parent, name, p = [0, 0, 0], pv) {
  const g = new THREE.Group(); g.name = name; g.position.set(...p); parent.add(g); pv[name] = g; return g;
}
const ease = (x) => x * x * (3 - 2 * x);
const clamp01 = (x) => Math.max(0, Math.min(1, x));

/** طبقة الحركة: تنتقل الوضعيات بسلاسة (lerp) بين المقاطع بدل القفز المفاجئ */
class Rig {
  constructor(root, pivots, clips, { baseY = 0 } = {}) {
    this.root = root; this.pv = pivots; this.clips = clips; this.clip = 'Idle'; this.t = 0; this.baseY = baseY;
    this.rest = {}; for (const [k, o] of Object.entries(pivots)) this.rest[k] = { r: o.rotation.clone(), p: o.position.clone(), s: o.scale.clone() };
    this.speed = 1; this.extra = {};
  }
  play(name, { speed = 1 } = {}) { if (this.clip !== name) this.t = 0; this.clip = name; this.speed = speed; return this; }
  restart(name) { this.clip = name; this.t = 0; return this; }
  get progress() { return this.t; }
  update(dt) {
    this.t += dt * this.speed;
    const pose = (this.clips[this.clip] || this.clips.Idle)(this.t, this) || {};
    const a = 1 - Math.exp(-dt * (pose._snap || 14));
    for (const [k, o] of Object.entries(this.pv)) {
      const rest = this.rest[k], tgt = pose[k] || {};
      const r = tgt.r || [0, 0, 0], p = tgt.p || [0, 0, 0], s = tgt.s || 1;
      o.rotation.x += (rest.r.x + r[0] - o.rotation.x) * a;
      o.rotation.y += (rest.r.y + r[1] - o.rotation.y) * a;
      o.rotation.z += (rest.r.z + r[2] - o.rotation.z) * a;
      o.position.x += (rest.p.x + p[0] - o.position.x) * a;
      o.position.y += (rest.p.y + p[1] - o.position.y) * a;
      o.position.z += (rest.p.z + p[2] - o.position.z) * a;
      const sv = typeof s === 'number' ? [s, s, s] : s;
      o.scale.x += (rest.s.x * sv[0] - o.scale.x) * a; o.scale.y += (rest.s.y * sv[1] - o.scale.y) * a; o.scale.z += (rest.s.z * sv[2] - o.scale.z) * a;
    }
    if (pose._glow != null && this.glowMat) this.glowMat.emissiveIntensity += (pose._glow - this.glowMat.emissiveIntensity) * a;
    if (this.onPose) this.onPose(pose);
  }
}

// ======================= الطالب / الطالبة =======================
const SKIN = 0xc8915f;
export function buildHero(gender = 'boy') {
  const root = new THREE.Group(); root.name = 'hero';
  const pv = {};
  const girl = gender === 'girl';
  const robe = girl ? mat(0x8e1b2c, { rough: 0.9 }) : mat(0xf4f1ea, { rough: 0.9 });
  const trim = mat(0xc9a54c, { metal: 0.6, rough: 0.4 });
  const skin = mat(SKIN, { rough: 0.7 });
  const boot = mat(0x6b4426, { rough: 0.8 });
  const hips = pivot(root, 'hips', [0, 0.92, 0], pv);
  // الساقان (مخفيتان جزئيًا تحت الثوب) بركبتين
  for (const side of [-1, 1]) {
    const n = side < 0 ? 'L' : 'R';
    const leg = pivot(hips, 'leg' + n, [0.11 * side, 0, 0], pv);
    mesh(leg, geo('cap', 0.075, 0.36, 4, 8), robe, { p: [0, -0.22, 0] });
    const knee = pivot(leg, 'knee' + n, [0, -0.44, 0], pv);
    mesh(knee, geo('cap', 0.065, 0.3, 4, 8), mat(girl ? 0x6e1420 : 0xe8e3d8), { p: [0, -0.2, 0] });
    mesh(knee, geo('box', 0.13, 0.1, 0.24), boot, { p: [0, -0.42, 0.05] });
  }
  // الثوب: يتأرجح مع الركض
  const dress = pivot(hips, 'dress', [0, 0, 0], pv);
  mesh(dress, geo('cyl', 0.2, girl ? 0.36 : 0.3, 0.72, 14, 1, true), robe, { p: [0, -0.34, 0] });
  mesh(dress, geo('cyl', girl ? 0.365 : 0.305, girl ? 0.365 : 0.305, 0.05, 14, 1, true), trim, { p: [0, -0.7, 0] });
  const spine = pivot(hips, 'spine', [0, 0.02, 0], pv);
  mesh(spine, geo('cyl', 0.2, 0.2, 0.5, 12), robe, { p: [0, 0.26, 0] });
  mesh(spine, geo('box', 0.42, 0.06, 0.24), mat(0x5a3a1e), { p: [0, 0.02, 0] }); // الحزام
  mesh(spine, geo('box', 0.08, 0.08, 0.02), trim, { p: [0, 0.02, 0.13] });
  if (!girl) mesh(spine, geo('box', 0.02, 0.22, 0.01), trim, { p: [0, 0.36, 0.2] }); // تطريز الدشداشة
  // الرأس
  const neck = pivot(spine, 'head', [0, 0.56, 0], pv);
  mesh(neck, geo('sph', 0.15, 18, 14), skin, { p: [0, 0.13, 0] });
  for (const x of [-0.05, 0.05]) mesh(neck, geo('sph', 0.018, 8, 6), mat(0x2a1a10), { p: [x, 0.15, 0.135], shadow: false });
  if (girl) {
    mesh(neck, geo('sph', 0.175, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), robe, { p: [0, 0.14, -0.015] }); // الحجاب
    mesh(neck, geo('cyl', 0.16, 0.24, 0.32, 14, 1, true), robe, { p: [0, -0.06, -0.01] });
  } else {
    mesh(neck, geo('cyl', 0.152, 0.155, 0.11, 18), mat(0xffffff, { rough: 0.6 }), { p: [0, 0.27, 0] }); // الكُمّة
    mesh(neck, geo('cyl', 0.156, 0.156, 0.035, 18, 1, true), mat(0x2f6fb0, { emissive: 0x1d4f8a, ei: 0.3 }), { p: [0, 0.25, 0] });
    mesh(neck, geo('sph', 0.152, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), mat(0x3a2414), { p: [0, 0.14, -0.02] }); // الشعر
  }
  // الذراعان بمرفقين
  for (const side of [-1, 1]) {
    const n = side < 0 ? 'L' : 'R';
    const sh = pivot(spine, 'arm' + n, [0.27 * side, 0.46, 0], pv);
    mesh(sh, geo('cap', 0.06, 0.2, 4, 8), robe, { p: [0, -0.14, 0] });
    const el = pivot(sh, 'elbow' + n, [0, -0.3, 0], pv);
    mesh(el, geo('cap', 0.052, 0.18, 4, 8), robe, { p: [0, -0.11, 0] });
    const hand = pivot(el, 'hand' + n, [0, -0.26, 0], pv);
    mesh(hand, geo('sph', 0.055, 10, 8), skin);
  }
  // السلاح: سيف تعليمي مضيء للطالب، وعصا علمية للطالبة؛ ودرع للاثنين
  const glow = girl ? mat(0xd6a8ff, { emissive: 0xa54dff, ei: 1.2, rough: 0.2 }) : mat(0xbff3ff, { emissive: 0x29b6f6, ei: 1.2, rough: 0.2 });
  const weapon = pivot(pv.handR, 'weapon', [0, -0.02, 0.02], pv);
  if (girl) {
    mesh(weapon, geo('cyl', 0.022, 0.022, 1.1, 8), mat(0x4a2e1c), { p: [0, 0.15, 0] });
    mesh(weapon, geo('ico', 0.09, 0), glow, { p: [0, 0.78, 0] });
    const ring = mesh(weapon, geo('tor', 0.15, 0.012, 6, 24), trim, { p: [0, 0.78, 0], r: [1.2, 0, 0] });
    const ring2 = mesh(weapon, geo('tor', 0.15, 0.012, 6, 24), trim, { p: [0, 0.78, 0], r: [0.3, 1.1, 0] });
    root.userData.spin = [ring, ring2];
  } else {
    mesh(weapon, geo('box', 0.07, 0.86, 0.025), glow, { p: [0, 0.55, 0] });
    mesh(weapon, geo('box', 0.24, 0.04, 0.06), trim, { p: [0, 0.1, 0] });
    mesh(weapon, geo('cyl', 0.022, 0.022, 0.16, 8), mat(0x4a2e1c), { p: [0, 0, 0] });
  }
  weapon.rotation.x = Math.PI / 2.4;
  const shield = pivot(pv.elbowL, 'shield', [-0.06, -0.12, 0.05], pv);
  mesh(shield, geo('cyl', 0.22, 0.22, 0.04, 20), mat(0x8e1b2c, { rough: 0.6 }), { r: [0, 0, Math.PI / 2] });
  mesh(shield, geo('tor', 0.22, 0.02, 6, 24), trim, { r: [0, Math.PI / 2, 0] });
  mesh(shield, geo('box', 0.01, 0.16, 0.05), trim, { p: [-0.03, 0, 0] });
  shield.rotation.y = -Math.PI / 2;
  // المفتاح (رخصة الانتقال) يظهر عند فتح البوابة
  const key = pivot(pv.handL, 'key', [0, -0.05, 0.05], pv);
  mesh(key, geo('tor', 0.05, 0.012, 6, 16), mat(0xffd34d, { emissive: 0xffb300, ei: 0.9, metal: 0.8, rough: 0.3 }), { p: [0, 0.07, 0] });
  mesh(key, geo('box', 0.016, 0.14, 0.016), mat(0xffd34d, { emissive: 0xffb300, ei: 0.9, metal: 0.8, rough: 0.3 }), { p: [0, -0.04, 0] });
  key.visible = false;
  root.traverse((o) => { o.frustumCulled = true; });

  const deg = Math.PI / 180;
  const clips = {
    Idle: (t) => ({ spine: { r: [Math.sin(t * 2) * 0.02, 0, 0], s: [1, 1 + Math.sin(t * 2) * 0.01, 1] }, armR: { r: [-0.15, 0, -0.1] }, armL: { r: [0.1, 0, 0.12] }, elbowR: { r: [-0.5, 0, 0] }, elbowL: { r: [-0.6, 0, 0] }, head: { r: [0, Math.sin(t * 0.7) * 0.08, 0] }, _glow: 0.9 }),
    Run: (t) => {
      const w = t * 11, s = Math.sin(w), c = Math.cos(w);
      return {
        hips: { p: [0, Math.abs(c) * 0.06, 0], r: [0.18, s * 0.06, 0] },
        legL: { r: [s * 0.85, 0, 0] }, legR: { r: [-s * 0.85, 0, 0] },
        kneeL: { r: [Math.max(0, -c) * 1.1 + 0.1, 0, 0] }, kneeR: { r: [Math.max(0, c) * 1.1 + 0.1, 0, 0] },
        dress: { r: [-0.12 + s * 0.04, 0, s * 0.05] },
        armL: { r: [-s * 0.7, 0, 0.15] }, armR: { r: [s * 0.5 - 0.3, 0, -0.15] }, elbowL: { r: [-1.0, 0, 0] }, elbowR: { r: [-1.1, 0, 0] },
        spine: { r: [0.08, -s * 0.12, 0] }, head: { r: [-0.1, s * 0.06, 0] }, _snap: 22, _glow: 1.2,
      };
    },
    LookAround: (t) => ({ head: { r: [0.05, Math.sin(t * 2.2) * 0.6, 0] }, spine: { r: [0, Math.sin(t * 2.2) * 0.2, 0] }, armR: { r: [-0.2, 0, -0.15] }, armL: { r: [0.2, 0, 0.15] }, elbowR: { r: [-0.6, 0, 0] }, elbowL: { r: [-0.6, 0, 0] } }),
    OpenDoor: (t, rig) => {
      const k = ease(clamp01(t / 0.8)), push = ease(clamp01((t - 1.3) / 0.6));
      rig.pv.key.visible = t < 1.4;
      return { armL: { r: [-1.6 * k + push * 0.2, 0, 0.1] }, elbowL: { r: [-0.4 * k, 0, 0] }, armR: { r: [-1.2 * push, 0, -0.1] }, elbowR: { r: [-0.3, 0, 0] }, spine: { r: [0.1 * push, 0, 0] }, head: { r: [-0.15 * k, 0, 0] } };
    },
    DrawWeapon: (t) => {
      const k = ease(clamp01(t / 0.7));
      return { armR: { r: [-0.2 - 1.4 * k, 0, -0.2 * k] }, elbowR: { r: [-0.4 - 0.3 * k, 0, 0] }, armL: { r: [-0.9 * k, 0, 0.3] }, elbowL: { r: [-1.2 * k, 0, 0] }, legL: { r: [-0.3 * k, 0, 0] }, legR: { r: [0.25 * k, 0, 0] }, kneeR: { r: [0.3 * k, 0, 0] }, hips: { p: [0, -0.05 * k, 0] }, _glow: 1 + 1.5 * k };
    },
    Attack: (t) => {
      // تحضير (رفع السيف للخلف) ← ضربة سريعة للأمام ← متابعة
      const up = ease(clamp01(t / 0.18)), down = ease(clamp01((t - 0.18) / 0.14)), rec = ease(clamp01((t - 0.5) / 0.3));
      const ax = -2.6 * up + 2.9 * down - 0.3 * rec;
      return { armR: { r: [ax, 0, -0.3 + 0.2 * down] }, elbowR: { r: [-0.4 + 0.3 * down, 0, 0] }, spine: { r: [0.3 * down - 0.1 * up, -0.4 * up + 0.6 * down - 0.2 * rec, 0] }, armL: { r: [-0.6, 0, 0.4] }, elbowL: { r: [-1.2, 0, 0] }, legL: { r: [-0.5 * down, 0, 0] }, legR: { r: [0.4 * down, 0, 0] }, kneeR: { r: [0.5 * down, 0, 0] }, hips: { p: [0, -0.07 * down, 0] }, _snap: 30, _glow: 2.5 };
    },
    Hit: (t) => {
      const k = Math.sin(clamp01(t / 0.5) * Math.PI);
      return { spine: { r: [-0.45 * k, 0, 0] }, head: { r: [-0.3 * k, 0, 0] }, armL: { r: [-1.4, 0, 0.6] }, elbowL: { r: [-1.3, 0, 0] }, armR: { r: [0.3 * k, 0, -0.4] }, hips: { p: [0, -0.04 * k, -0.1 * k] }, _snap: 26 };
    },
    Victory: (t) => {
      const j = Math.abs(Math.sin(t * 4)) * (t < 2.4 ? 1 : 0.2);
      return { hips: { p: [0, j * 0.18, 0] }, armR: { r: [-3.0, 0, -0.2] }, elbowR: { r: [0, 0, 0] }, armL: { r: [0.2, 0, 0.9] }, elbowL: { r: [-0.4, 0, 0] }, head: { r: [-0.25, 0, 0] }, legL: { r: [-0.2 * j, 0, 0] }, legR: { r: [-0.2 * j, 0, 0] }, kneeL: { r: [0.4 * j, 0, 0] }, kneeR: { r: [0.4 * j, 0, 0] }, _glow: 2.2 };
    },
    Defeat: (t) => {
      // يجثو ويخفض سلاحه، دون إصابة
      const k = ease(clamp01(t / 1.2));
      return { hips: { p: [0, -0.42 * k, 0] }, legL: { r: [-1.5 * k, 0, 0] }, kneeL: { r: [1.6 * k, 0, 0] }, legR: { r: [-0.1 * k, 0, 0] }, kneeR: { r: [1.9 * k, 0, 0] }, spine: { r: [0.35 * k, 0, 0] }, head: { r: [0.45 * k, 0, 0] }, armR: { r: [0.1, 0, -0.1] }, elbowR: { r: [-0.2, 0, 0] }, armL: { r: [0.3, 0, 0.1] }, _glow: 0.3 };
    },
    // شدّ الحبل: الذراعان ممدودتان إلى الحبل والقدمان مثبتتان والجسم مائل للخلف
    Pull: (t) => ({ armR: { r: [-1.25, 0, -0.12] }, armL: { r: [-1.25, 0, 0.12] }, elbowR: { r: [-0.25, 0, 0] }, elbowL: { r: [-0.25, 0, 0] }, legL: { r: [-0.45, 0, 0] }, kneeL: { r: [0.25, 0, 0] }, legR: { r: [0.35, 0, 0] }, kneeR: { r: [0.2, 0, 0] }, spine: { r: [-0.14 + Math.sin(t * 6) * 0.025, 0, 0] }, head: { r: [0.12, 0, 0] }, hips: { p: [0, -0.07, 0] }, dress: { r: [0.1, 0, 0] }, _snap: 10, _glow: 0.9 }),
    // سحبة قوية: يشدّ الحبل نحو صدره ويرجع بجسمه
    Heave: () => ({ armR: { r: [-0.75, 0, -0.18] }, armL: { r: [-0.75, 0, 0.18] }, elbowR: { r: [-1.3, 0, 0] }, elbowL: { r: [-1.3, 0, 0] }, legL: { r: [-0.65, 0, 0] }, kneeL: { r: [0.2, 0, 0] }, legR: { r: [0.55, 0, 0] }, kneeR: { r: [0.35, 0, 0] }, spine: { r: [-0.38, 0, 0] }, head: { r: [0.2, 0, 0] }, hips: { p: [0, -0.12, -0.12] }, _snap: 16, _glow: 1.6 }),
    // يُسحب للأمام: خطوة متعثرة
    Stumble: () => ({ armR: { r: [-1.55, 0, -0.1] }, armL: { r: [-1.55, 0, 0.1] }, elbowR: { r: [-0.1, 0, 0] }, elbowL: { r: [-0.1, 0, 0] }, legL: { r: [-0.7, 0, 0] }, kneeL: { r: [0.4, 0, 0] }, legR: { r: [0.2, 0, 0] }, spine: { r: [0.4, 0, 0] }, head: { r: [-0.15, 0, 0] }, hips: { p: [0, -0.05, 0.12] }, _snap: 18 }),
    // يقع على ركبتيه ويديه حين يشدّ الوحش بقوة
    Fall: (t) => { const k = ease(clamp01(t / 0.35)); return { hips: { p: [0, -0.5 * k, 0.22 * k] }, legL: { r: [-0.2 * k, 0, 0] }, kneeL: { r: [1.8 * k, 0, 0] }, legR: { r: [-0.1 * k, 0, 0] }, kneeR: { r: [1.9 * k, 0, 0] }, spine: { r: [0.85 * k, 0, 0] }, head: { r: [-0.5 * k, 0, 0] }, armL: { r: [-1.0 * k, 0, 0.2] }, armR: { r: [-1.0 * k, 0, -0.2] }, elbowL: { r: [-0.2, 0, 0] }, elbowR: { r: [-0.2, 0, 0] }, _snap: 18, _glow: 0.4 }; },
  };
  const rig = new Rig(root, pv, clips);
  rig.glowMat = glow;
  rig.height = 1.75;
  return rig;
}

// ======================= الوحوش =======================
/** نوع الوحش الثلاثي الأبعاد لكل وحش في المعركة */
export const MONSTER_KIND = { golem: 'golem', genie: 'genie', dragon: 'dragon', falcon: 'falcon', salamander: 'lava', scorpion: 'lava', palm: 'golem', wolf: 'falcon', serpent: 'serpent', cobra: 'serpent' };

export function buildMonster(kind = 'golem') {
  const root = new THREE.Group(); root.name = 'monster';
  const pv = {};
  const P = {
    golem: { body: 0xa8754a, dark: 0x6f4a2e, eye: 0xffb300, glow: 0x2ee6c9, h: 3.2 },
    genie: { body: 0xd9a75e, dark: 0x9a6a2e, eye: 0x2ee6c9, glow: 0x2ee6c9, h: 3.0 },
    dragon: { body: 0x9e2a3a, dark: 0x5c1622, eye: 0x2ee6c9, glow: 0xffb347, h: 3.4 },
    falcon: { body: 0x8a5a3a, dark: 0x8e1b2c, eye: 0x2ee6c9, glow: 0x2ee6c9, h: 2.8 },
    lava: { body: 0x5b3a33, dark: 0x3a2420, eye: 0xffa726, glow: 0xff6d00, h: 2.4 },
    serpent: { body: 0x1f7a9a, dark: 0xe8dcc4, eye: 0xffd54f, glow: 0x4dd0e1, h: 3.0 },
  }[kind] || {};
  const body = mat(P.body, { rough: 0.85, flat: true });
  const dark = mat(P.dark, { rough: 0.85, flat: true });
  const gold = mat(0xc9a54c, { metal: 0.7, rough: 0.35 });
  const eyeM = mat(0x111111, { emissive: P.eye, ei: 2.2 });
  const glow = mat(P.glow, { emissive: P.glow, ei: 1.4, rough: 0.3 });
  const core = pivot(root, 'body', [0, 0, 0], pv);
  const eyes = (head, z, y, gap, r = 0.07) => { for (const x of [-gap, gap]) mesh(head, geo('sph', r, 10, 8), eyeM, { p: [x, y, z], shadow: false }); };

  if (kind === 'golem') {
    mesh(core, geo('dod', 0.9, 0), body, { p: [0, 1.8, 0], s: [1.1, 1, 0.8] });
    mesh(core, geo('oct', 0.35, 0), glow, { p: [0, 1.9, 0.62] }); // جوهرة الصدر
    mesh(core, geo('box', 1.5, 0.22, 0.9), gold, { p: [0, 1.15, 0] });
    for (const s of [-1, 1]) {
      const leg = pivot(core, s < 0 ? 'legL' : 'legR', [0.42 * s, 1.1, 0], pv);
      mesh(leg, geo('dod', 0.38, 0), dark, { p: [0, -0.45, 0] });
      mesh(leg, geo('box', 0.6, 0.35, 0.75), body, { p: [0, -0.92, 0.08] });
      const arm = pivot(core, s < 0 ? 'armL' : 'armR', [1.05 * s, 2.3, 0], pv);
      mesh(arm, geo('dod', 0.42, 0), body, { p: [0, -0.1, 0] });
      mesh(arm, geo('dod', 0.36, 0), dark, { p: [0.05 * s, -0.75, 0.05] });
      mesh(arm, geo('dod', 0.48, 0), body, { p: [0.08 * s, -1.35, 0.1] });
    }
    const head = pivot(core, 'head', [0, 2.75, 0.1], pv);
    mesh(head, geo('box', 0.7, 0.6, 0.6), body, { flat: true });
    mesh(head, geo('cyl', 0.42, 0.42, 0.28, 8), dark, { p: [0, 0.4, 0] }); // تاج القلعة
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; mesh(head, geo('box', 0.12, 0.14, 0.12), dark, { p: [Math.cos(a) * 0.38, 0.6, Math.sin(a) * 0.38] }); }
    eyes(head, 0.31, 0.05, 0.15, 0.08);
  } else if (kind === 'genie') {
    const tail = pivot(core, 'tail', [0, 1.1, 0], pv);
    for (let i = 0; i < 5; i++) mesh(tail, geo('cone', 0.55 - i * 0.08, 0.6, 12, 1, true), body, { p: [Math.sin(i) * 0.12, -0.25 - i * 0.18, 0], r: [Math.PI, i * 0.6, 0] });
    mesh(core, geo('sph', 0.75, 16, 12), body, { p: [0, 1.8, 0], s: [1, 1.1, 0.75] });
    mesh(core, geo('tor', 0.62, 0.08, 6, 20), gold, { p: [0, 1.25, 0], r: [Math.PI / 2, 0, 0] });
    mesh(core, geo('oct', 0.16, 0), glow, { p: [0, 1.28, 0.6] });
    for (const s of [-1, 1]) {
      const arm = pivot(core, s < 0 ? 'armL' : 'armR', [0.8 * s, 2.25, 0], pv);
      mesh(arm, geo('cap', 0.17, 0.6, 4, 8), body, { p: [0.2 * s, -0.35, 0.1], r: [0, 0, 0.5 * s] });
      const orb = mesh(arm, geo('ico', 0.2, 1), glow, { p: [0.45 * s, -0.85, 0.3] });
      root.userData.orbs = (root.userData.orbs || []).concat(orb);
    }
    const head = pivot(core, 'head', [0, 2.75, 0], pv);
    mesh(head, geo('sph', 0.36, 14, 12), body);
    mesh(head, geo('sph', 0.42, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), mat(0xe8c48a, { rough: 0.9 }), { p: [0, 0.08, -0.02] }); // العمامة
    mesh(head, geo('oct', 0.1, 0), glow, { p: [0, 0.3, 0.33] });
    eyes(head, 0.32, 0.0, 0.12);
    core.position.y = 0.3;
  } else if (kind === 'dragon' || kind === 'falcon') {
    const isD = kind === 'dragon';
    mesh(core, geo('sph', 0.8, 16, 12), body, { p: [0, 1.7, 0], s: [0.9, 1, 1.25] });
    mesh(core, geo('sph', 0.62, 14, 10), mat(isD ? 0xe8c79a : 0xc9a54c, { rough: 0.8 }), { p: [0, 1.6, 0.35], s: [0.8, 1, 0.8] });
    mesh(core, geo('oct', 0.2, 0), glow, { p: [0, 1.85, 0.85] });
    for (const s of [-1, 1]) {
      const leg = pivot(core, s < 0 ? 'legL' : 'legR', [0.42 * s, 1.15, 0.1], pv);
      mesh(leg, geo('cap', 0.15, 0.5, 4, 8), dark, { p: [0, -0.4, 0] });
      for (let c = -1; c <= 1; c++) mesh(leg, geo('cone', 0.05, 0.22, 6), gold, { p: [c * 0.1, -0.85, 0.18], r: [Math.PI / 2, 0, 0] });
      const wing = pivot(core, s < 0 ? 'wingL' : 'wingR', [0.6 * s, 2.15, -0.2], pv);
      const wm = mat(isD ? 0x9e2a3a : 0x8e1b2c, { rough: 0.8 });
      for (let f = 0; f < 4; f++) mesh(wing, geo('box', 1.5 - f * 0.25, 0.04, 0.42), f % 2 ? gold : wm, { p: [(0.75 - f * 0.05) * s, -f * 0.2, -f * 0.12], r: [0, 0, -0.3 * s - f * 0.12 * s] });
    }
    const head = pivot(core, 'head', [0, 2.55, 0.65], pv);
    mesh(head, geo('sph', 0.36, 14, 12), body, { s: [0.9, 0.9, 1.2] });
    if (isD) {
      const jaw = pivot(head, 'jaw', [0, -0.1, 0.2], pv);
      mesh(jaw, geo('box', 0.36, 0.12, 0.55), dark, { p: [0, -0.04, 0.24] });
      mesh(head, geo('box', 0.4, 0.16, 0.55), body, { p: [0, 0.05, 0.38] });
      for (const s of [-1, 1]) mesh(head, geo('cone', 0.07, 0.5, 6), gold, { p: [0.18 * s, 0.35, -0.1], r: [-0.6, 0, 0.3 * s] });
      const tail = pivot(core, 'tail', [0, 1.4, -0.9], pv);
      for (let i = 0; i < 6; i++) mesh(tail, geo('sph', 0.3 - i * 0.04, 10, 8), i % 2 ? dark : body, { p: [0, -i * 0.05, -i * 0.38] });
    } else {
      mesh(head, geo('cone', 0.12, 0.38, 8), gold, { p: [0, -0.05, 0.42], r: [Math.PI / 2, 0, 0] }); // المنقار
      const tail = pivot(core, 'tail', [0, 1.5, -0.9], pv);
      for (let f = -2; f <= 2; f++) mesh(tail, geo('box', 0.18, 0.03, 0.9), f % 2 ? gold : mat(0x8e1b2c), { p: [f * 0.1, 0, -0.35], r: [0, f * 0.18, 0] });
    }
    eyes(head, 0.33, 0.08, 0.14);
  } else if (kind === 'lava') {
    // سمندل الحمم: جسم منخفض بأربع أرجل وشقوق متوهجة
    for (let i = 0; i < 4; i++) mesh(core, geo('dod', 0.55 - i * 0.03, 0), i % 2 ? dark : body, { p: [0, 0.8, 0.8 - i * 0.55] });
    for (let i = 0; i < 6; i++) mesh(core, geo('box', 0.7, 0.04, 0.05), glow, { p: [0, 0.82 + (i % 2) * 0.2, 1 - i * 0.4], r: [0, i, 0.3] });
    mesh(core, geo('cyl', 0.18, 0.22, 0.3, 8), gold, { p: [0, 1.4, 0.1] });
    mesh(core, geo('oct', 0.16, 0), glow, { p: [0, 1.7, 0.1] });
    for (const [n, x, z] of [['legL', -0.5, 0.6], ['legR', 0.5, 0.6], ['legL2', -0.5, -0.6], ['legR2', 0.5, -0.6]]) {
      const leg = pivot(core, n, [x, 0.75, z], pv);
      mesh(leg, geo('cap', 0.14, 0.4, 4, 8), body, { p: [0, -0.35, 0] });
    }
    const head = pivot(core, 'head', [0, 1.0, 1.45], pv);
    mesh(head, geo('box', 0.6, 0.38, 0.7), body);
    const jaw = pivot(head, 'jaw', [0, -0.15, 0.1], pv);
    mesh(jaw, geo('box', 0.5, 0.1, 0.6), dark, { p: [0, -0.04, 0.12] });
    mesh(head, geo('box', 0.5, 0.05, 0.05), glow, { p: [0, -0.06, 0.36] });
    eyes(head, 0.36, 0.12, 0.16, 0.08);
    const tail = pivot(core, 'tail', [0, 0.8, -1.2], pv);
    for (let i = 0; i < 5; i++) mesh(tail, geo('dod', 0.3 - i * 0.05, 0), i % 2 ? dark : body, { p: [0, 0.2 + i * 0.25, -i * 0.3] });
  } else {
    // أفعى البحر: جسم ملتف من حلقات، ورأس مرتفع
    for (let i = 0; i < 10; i++) { const a = i * 0.7; mesh(core, geo('sph', 0.42 - i * 0.015, 12, 10), i % 2 ? dark : body, { p: [Math.cos(a) * 0.9, 0.35, Math.sin(a) * 0.9 - 0.3] }); }
    const neck = pivot(core, 'tail', [0, 0.4, 0.5], pv);
    for (let i = 0; i < 6; i++) mesh(neck, geo('sph', 0.36 - i * 0.02, 12, 10), i % 2 ? dark : body, { p: [0, 0.3 + i * 0.36, Math.sin(i * 0.5) * 0.15] });
    const head = pivot(neck, 'head', [0, 2.5, 0.2], pv);
    mesh(head, geo('sph', 0.38, 14, 12), body, { s: [1, 0.85, 1.35] });
    const jaw = pivot(head, 'jaw', [0, -0.12, 0.2], pv);
    mesh(jaw, geo('box', 0.4, 0.1, 0.5), dark, { p: [0, -0.05, 0.2] });
    for (const s of [-1, 1]) { const fin = mesh(head, geo('cone', 0.12, 0.6, 4), mat(0xf2b84b, { emissive: 0xc9a54c, ei: 0.4 }), { p: [0.28 * s, 0.25, -0.2], r: [-0.8, 0, 0.6 * s] }); fin.scale.set(1, 1, 0.3); }
    mesh(head, geo('oct', 0.1, 0), glow, { p: [0, 0.32, 0.25] });
    eyes(head, 0.42, 0.1, 0.16, 0.07);
  }
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });

  const isFlyer = kind === 'falcon' || kind === 'dragon';
  const clips = {
    Idle: (t) => ({ body: { p: [0, Math.sin(t * 2) * (kind === 'genie' ? 0.15 : 0.04), 0], s: [1, 1 + Math.sin(t * 2) * 0.015, 1] }, head: { r: [Math.sin(t * 1.3) * 0.08, Math.sin(t * 0.8) * 0.15, 0] }, armL: { r: [0.1, 0, Math.sin(t * 2) * 0.05] }, armR: { r: [0.1, 0, -Math.sin(t * 2) * 0.05] }, wingL: { r: [0, 0, Math.sin(t * 3) * 0.15] }, wingR: { r: [0, 0, -Math.sin(t * 3) * 0.15] }, tail: { r: [0, Math.sin(t * 1.5) * 0.25, 0] }, jaw: { r: [0, 0, 0] } }),
    // الظهور: يرتفع من الأرض/الدخان ببطء
    Reveal: (t) => { const k = ease(clamp01(t / 2.2)); return { body: { p: [0, -2.2 * (1 - k), 0], s: [0.6 + 0.4 * k, 0.6 + 0.4 * k, 0.6 + 0.4 * k] }, head: { r: [0.3 * (1 - k), 0, 0] }, wingL: { r: [0, 0, -0.9 * (1 - k)] }, wingR: { r: [0, 0, 0.9 * (1 - k)] }, _snap: 8 }; },
    Roar: (t) => { const k = Math.sin(clamp01(t / 1.6) * Math.PI); return { body: { p: [0, 0.15 * k, 0], s: [1 + 0.08 * k, 1 + 0.08 * k, 1 + 0.08 * k] }, head: { r: [-0.55 * k, 0, 0] }, jaw: { r: [0.7 * k, 0, 0] }, armL: { r: [-1.6 * k, 0, 0.4 * k] }, armR: { r: [-1.6 * k, 0, -0.4 * k] }, wingL: { r: [0, 0, 0.9 * k] }, wingR: { r: [0, 0, -0.9 * k] }, tail: { r: [0.3 * k, 0, 0] } }; },
    Run: (t) => { const w = t * 8, s = Math.sin(w); return { body: { p: [0, Math.abs(Math.cos(w)) * (isFlyer ? 0.35 : 0.12), 0], r: [0.12, 0, s * 0.05] }, legL: { r: [s * 0.6, 0, 0] }, legR: { r: [-s * 0.6, 0, 0] }, legL2: { r: [-s * 0.6, 0, 0] }, legR2: { r: [s * 0.6, 0, 0] }, armL: { r: [-s * 0.5, 0, 0] }, armR: { r: [s * 0.5, 0, 0] }, wingL: { r: [0, 0, s * 0.8] }, wingR: { r: [0, 0, -s * 0.8] }, tail: { r: [0, s * 0.3, 0] }, _snap: 20 }; },
    Attack: (t) => {
      const up = ease(clamp01(t / 0.25)), hit = ease(clamp01((t - 0.25) / 0.15)), rec = ease(clamp01((t - 0.55) / 0.3));
      return { body: { r: [-0.25 * up + 0.45 * hit - 0.2 * rec, 0, 0], p: [0, 0.3 * up - 0.3 * hit, 0.4 * hit - 0.4 * rec] }, head: { r: [-0.4 * up + 0.6 * hit, 0, 0] }, jaw: { r: [0.8 * hit * (1 - rec), 0, 0] }, armR: { r: [-2.4 * up + 2.6 * hit, 0, -0.2] }, armL: { r: [-1.2 * up + 1.2 * hit, 0, 0.2] }, wingL: { r: [0, 0, 1.1 * up - 0.6 * hit] }, wingR: { r: [0, 0, -1.1 * up + 0.6 * hit] }, tail: { r: [0.4 * hit, 0, 0] }, _snap: 30 };
    },
    Hit: (t) => { const k = Math.sin(clamp01(t / 0.5) * Math.PI); return { body: { r: [-0.3 * k, 0, 0.1 * k], p: [0, 0, -0.35 * k] }, head: { r: [-0.4 * k, 0.2 * k, 0] }, _snap: 26 }; },
    Victory: (t) => ({ body: { p: [0, Math.abs(Math.sin(t * 3)) * 0.15, 0] }, head: { r: [-0.35, Math.sin(t * 2) * 0.3, 0] }, armL: { r: [-2.4, 0, 0.5] }, armR: { r: [-2.4, 0, -0.5] }, wingL: { r: [0, 0, 0.7 + Math.sin(t * 6) * 0.2] }, wingR: { r: [0, 0, -0.7 - Math.sin(t * 6) * 0.2] } }),
    Defeat: (t) => { const k = ease(clamp01(t / 1.4)); return { body: { r: [-0.7 * k, 0, 0.15 * k], p: [0, -0.4 * k, -0.6 * k], s: [1 - 0.15 * k, 1 - 0.15 * k, 1 - 0.15 * k] }, head: { r: [0.5 * k, 0, 0] }, armL: { r: [0.3 * k, 0, 0.6 * k] }, armR: { r: [0.3 * k, 0, -0.6 * k] }, wingL: { r: [0, 0, -1 * k] }, wingR: { r: [0, 0, 1 * k] }, _snap: 6 }; },
    // شدّ الحبل: يمسك الحبل بذراعيه ويميل للخلف، ويشدّ بقوة، ويتعثّر للأمام حين يُسحب
    Pull: (t) => ({ body: { r: [-0.18 + Math.sin(t * 5) * 0.02, 0, 0] }, armL: { r: [-1.2, 0, 0.25] }, armR: { r: [-1.2, 0, -0.25] }, head: { r: [0.12, 0, 0] }, legL: { r: [-0.3, 0, 0] }, legR: { r: [0.3, 0, 0] }, legL2: { r: [0.3, 0, 0] }, legR2: { r: [-0.3, 0, 0] }, tail: { r: [0.2, 0, 0] }, wingL: { r: [0, 0, 0.3] }, wingR: { r: [0, 0, -0.3] }, _snap: 10 }),
    Heave: () => ({ body: { r: [-0.42, 0, 0], p: [0, -0.05, -0.25] }, armL: { r: [-0.6, 0, 0.3] }, armR: { r: [-0.6, 0, -0.3] }, head: { r: [-0.2, 0, 0] }, jaw: { r: [0.5, 0, 0] }, legL: { r: [-0.5, 0, 0] }, legR: { r: [0.5, 0, 0] }, wingL: { r: [0, 0, 0.9] }, wingR: { r: [0, 0, -0.9] }, tail: { r: [0.5, 0, 0] }, _snap: 14 }),
    Stumble: () => ({ body: { r: [0.3, 0, 0], p: [0, 0, 0.3] }, armL: { r: [-1.6, 0, 0.2] }, armR: { r: [-1.6, 0, -0.2] }, head: { r: [0.3, 0, 0] }, jaw: { r: [0.3, 0, 0] }, _snap: 18 }),
  };
  const rig = new Rig(root, pv, clips);
  rig.glowMat = glow; rig.eyeMat = eyeM; rig.kind = kind; rig.height = P.h;
  rig.onPose = () => { (root.userData.orbs || []).forEach((o, i) => { o.rotation.y += 0.04; o.rotation.x += 0.03 * (i ? 1 : -1); }); };
  return rig;
}

// ======================= محوّل نماذج GLB (اختياري) =======================
/** يحاول تحميل /models/<id>.glb. إن وُجد ويحتوي حركات بالأسماء القياسية يعيد مُشغّلًا بنفس واجهة Rig. */
export async function tryLoadGLB(id, onProgress) {
  const url = `/models/${id}.glb`;
  try {
    const head = await fetch(url, { method: 'HEAD' });
    if (!head.ok) return null;
  } catch { return null; }
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const gltf = await new Promise((res, rej) => new GLTFLoader().load(url, res, (e) => onProgress && e.total && onProgress(e.loaded / e.total), rej));
  const root = gltf.scene;
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  const mixer = new THREE.AnimationMixer(root);
  const actions = Object.fromEntries(gltf.animations.map((c) => [c.name, mixer.clipAction(c)]));
  let cur = null, curName = '';
  return {
    root, pv: {}, isGLB: true, height: 1.75, runRate: (gltf.scene.userData && gltf.scene.userData.runRate) || 0, stepLen: (gltf.scene.userData && gltf.scene.userData.stepLen) || 0,
    get clip() { return curName; },
    play(name, { speed = 1 } = {}) {
      const a = actions[name] || actions.Idle; if (!a || name === curName) return this;
      a.reset().setEffectiveTimeScale(speed).play();
      // حركة لمرة واحدة فقط إن كانت موجودة فعلًا في الملف (إن غابت نستعمل Idle وتبقى متكررة)
      if (actions[name] && ['Defeat', 'Victory', 'OpenDoor', 'DrawWeapon', 'Attack', 'Hit', 'Reveal', 'Roar', 'Fall', 'Stumble'].includes(name)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } else { a.setLoop(THREE.LoopRepeat, Infinity); a.clampWhenFinished = false; }
      if (cur && cur !== a) cur.crossFadeTo(a, 0.25, false);
      cur = a; curName = name; this.t = 0; return this;
    },
    restart(name) { curName = ''; return this.play(name); },
    t: 0,
    update(dt) { this.t += dt; mixer.update(dt); },
  };
}
