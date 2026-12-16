// وحوش مرسومة (2.5D): صورة الوحش المرسومة على لوح يواجه الكاميرا دائمًا داخل المشهد ثلاثي الأبعاد،
// مع حركات إجرائية (تنفّس، ظهور، زئير، اندفاع، ارتطام، هزيمة) وهالة متوهجة وظل على الأرض.
// الواجهة مثل الشخصيات الأخرى: root, pv, height, kind, play(), restart(), update(dt).
import * as THREE from 'three';
import { softDot } from './world.js';

// h: الطول في المشهد (البطل 1.75)، face: اتجاه الرسم الأصلي (1 يمين، 0 أمامي)، aura: لون الهالة
const SPEC = {
  golem: { h: 3.4, face: 0, aura: 0x2ee6c9 },
  palm: { h: 3.4, face: 0, aura: 0x7cff6b },
  genie: { h: 3.3, face: 0, aura: 0xffc94d },
  falcon: { h: 3.0, face: 0, aura: 0x2ee6c9 },
  cobra: { h: 3.0, face: 0, aura: 0xd65cff, slither: true },
  dragon: { h: 3.0, face: 1, aura: 0xffb347 },
  serpent: { h: 2.9, face: 1, aura: 0x4dd0e1, slither: true },
  salamander: { h: 2.2, face: 1, aura: 0xff6d00 },
  scorpion: { h: 2.3, face: 0, aura: 0xff9a3c },
  wolf: { h: 2.4, face: 1, aura: 0x9fe6ff },
  // الطالب والطالبة (الصورة تشمل السيف/العصا فوق الرأس، لذلك الارتفاع أكبر قليلًا من 1.75)
  // legs: قصّ الساقين من الصورة (بكسلات الصورة 336×560): cut = نهاية الثوب، y0 = أعلى قطعة الساق (تحت الثوب)، [x0,x1] لكل ساق
  boy: { h: 2.05, face: 0, aura: 0xfff1c9, hero: true, legs: { cut: 472, y0: 448, l: [60, 162], r: [236, 322] } },
  girl: { h: 2.05, face: 0, aura: 0xfff1c9, hero: true, legs: { cut: 486, y0: 462, l: [28, 92], r: [180, 270] } },
};
const ONCE = new Set(['Reveal', 'Roar', 'Attack', 'Hit', 'Stumble', 'Defeat', 'OpenDoor', 'Fall']);
const DUR = { Reveal: 1.1, Roar: 1.4, Attack: 0.7, Hit: 0.45, Stumble: 0.8, Defeat: 1.2, OpenDoor: 1.0, Fall: 0.9 };
const loader = new THREE.TextureLoader();

export async function buildSpriteMonster(id, camera) { return buildSpriteRig(id, camera); }
export async function buildSpriteRig(id, camera) {
  const S = SPEC[id];
  if (!S) return null;
  let tex;
  try { tex = await loader.loadAsync('/img/battle/' + id + '.webp'); } catch { return null; }
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const aspect = tex.image.width / tex.image.height;
  const H = S.h, W = H * aspect;

  const root = new THREE.Group(); root.name = (S.hero ? 'hero' : 'monster') + '-sprite';
  const bill = new THREE.Group(); root.add(bill); // يواجه الكاميرا
  const body = new THREE.Group(); bill.add(body); // تُطبَّق عليه الحركات
  const iw = tex.image.width, ih = tex.image.height;
  // مستطيل من الصورة (بالبكسل) كلوح مستقل؛ ax/ay نقطة الارتكاز داخل اللوح (0..1)
  const part = (x0, y0, x1, y1, ax, ay) => {
    const w = W * (x1 - x0) / iw, h = H * (y1 - y0) / ih, g = new THREE.PlaneGeometry(w, h);
    g.translate(w * (0.5 - ax), h * (0.5 - ay), 0);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) { uv.setXY(i, (uv.getX(i) ? x1 : x0) / iw, 1 - (uv.getY(i) ? y0 : y1) / ih); }
    return g;
  };
  const L = S.legs;
  const geo = L ? part(0, 0, iw, L.cut, 0.5, 0) : new THREE.PlaneGeometry(W, H);
  if (L) geo.translate(0, H * (1 - L.cut / ih), 0); else geo.translate(0, H / 2, 0);
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.3, color: 0xeee6da });
  const art = new THREE.Mesh(geo, mat); art.renderOrder = 2; art.position.z = 0.004; body.add(art);
  // الساقان: قطعتان منفصلتان تتحركان بالتناوب (مثل ألعاب الرسوم ثنائية الأبعاد)، مخفيّتان أعلاهما تحت الثوب
  const legs = [];
  if (L) for (const [x0, x1] of [L.l, L.r]) {
    const piv = new THREE.Group(); piv.position.set(W * ((x0 + x1) / 2 / iw - 0.5), H * (1 - L.y0 / ih), 0); piv.userData.y0 = piv.position.y; body.add(piv);
    const m = new THREE.Mesh(part(x0, L.y0, x1, ih, 0.5, 1), mat); m.renderOrder = 1.5; piv.add(m); legs.push(piv);
  }
  // هالة متوهجة ووميض الإصابة: نسخة مضافة (additive) من الصورة نفسها
  const G0 = S.hero ? 0 : 0.18;
  const glowM = new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: S.aura, opacity: G0 });
  const glow = new THREE.Mesh(geo, glowM); glow.scale.setScalar(1.05); glow.position.z = -0.02; glow.renderOrder = 1; body.add(glow);
  const flashM = new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: 0xffffff, opacity: 0 });
  const flash = new THREE.Mesh(geo, flashM); flash.position.z = 0.01; flash.renderOrder = 3; body.add(flash);
  // ظل ناعم على الأرض
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: softDot(), color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.03; shadow.scale.set(Math.min(W, H * 1.4) * 0.85, Math.min(W, H) * 0.4, 1);
  root.add(shadow);

  let clip = 'Idle', t = 0, time = Math.random() * 10;
  const play = (name) => { if (name !== clip) { clip = name; t = 0; } };
  const restart = (name) => { clip = name; t = 0; };

  const _q = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _e = new THREE.Euler(), _cp = new THREE.Vector3(), _wp = new THREE.Vector3(), _r = new THREE.Vector3();
  function update(dt) {
    t += dt; time += dt;
    if (ONCE.has(clip) && t >= DUR[clip] && clip !== 'Defeat' && clip !== 'Fall') { clip = 'Idle'; t = 0; }
    // 1) توجيه اللوح نحو الكاميرا (دوران أفقي فقط) مع تحويل ميل الشخصية إلى ميل على الشاشة
    root.updateMatrixWorld();
    root.getWorldPosition(_wp); camera.getWorldPosition(_cp);
    const yaw = Math.atan2(_cp.x - _wp.x, _cp.z - _wp.z);
    _r.set(Math.cos(yaw), 0, -Math.sin(yaw)); // يمين الشاشة
    const fx = Math.sin(root.rotation.y), fz = Math.cos(root.rotation.y);
    const side = fx * _r.x + fz * _r.z; // >0: الوحش يتجه لليمين على الشاشة
    const lean = root.rotation.x;
    _q.setFromEuler(_e.set(0, yaw, -lean * Math.sign(side || 1) * 0.9, 'YXZ'));
    _qi.copy(root.quaternion).invert();
    bill.quaternion.copy(_qi.multiply(_q));
    // عكس الرسم ليواجه البطل
    const dir = side >= 0 ? 1 : -1;
    const flip = S.face ? (dir === S.face ? 1 : -1) : 1;

    // 2) الحركات الإجرائية
    let stride = null, x = 0, y = 0, sx = 1, sy = 1, rot = 0, fl = 0, gl = G0 + Math.sin(time * 2.2) * G0 * 0.3, op = 1;
    const breathe = Math.sin(time * 2.1);
    switch (clip) {
      case 'Reveal': { const k = Math.min(1, t / DUR.Reveal); const e = 1 - Math.pow(1 - k, 3); const b = Math.sin(k * Math.PI) * 0.12; sx = sy = 0.3 + 0.7 * e + b; y = -0.4 * (1 - e); gl = 0.6 * (1 - k) + 0.2; break; }
      case 'Roar': { const k = t / DUR.Roar; const p = Math.sin(Math.min(1, k * 2.5) * Math.PI / 2) * (1 - Math.max(0, k - 0.7) / 0.3); sy = 1 + 0.08 * p; sx = 1 + 0.05 * p; x = (Math.random() - 0.5) * 0.08 * p; y = (Math.random() - 0.5) * 0.05 * p; rot = -0.06 * p * dir; gl = 0.2 + 0.55 * p; break; }
      case 'Attack': { const k = t / DUR.Attack; const p = Math.sin(k * Math.PI); x = 0.7 * p * dir; rot = -0.12 * p * dir; sx = 1 + 0.06 * p; gl = 0.2 + 0.3 * p; break; }
      case 'Stumble': { const k = t / DUR.Stumble; const p = Math.sin(k * Math.PI); x = 0.5 * p * dir; y = -0.08 * p; rot = -0.18 * p * dir; break; }
      case 'Hit': { const k = t / DUR.Hit; fl = 0.85 * (1 - k); x = -0.18 * Math.sin(k * Math.PI) * dir; break; }
      case 'Run': {
        if (S.slither) { const w = Math.sin(time * 5); x = w * 0.12; rot = w * 0.07; sx = 1 + Math.sin(time * 10) * 0.03; sy = 1 - Math.sin(time * 10) * 0.025; break; }
        // خطوة كل 0.285 ث (مثل صوت الخطوات). الطالب: ساقان تتناوبان (ترتفع قدم وتتقدّم ثم تنزل)، والجسم يتمايل بهدوء
        const ph = time * Math.PI / 0.285;
        if (legs.length) { y = Math.abs(Math.cos(ph)) * 0.035; rot = Math.sin(ph) * 0.03; x = Math.sin(ph) * 0.015; stride = ph; break; }
        y = (1 - Math.cos(ph * 2)) * 0.5 * 0.025; rot = Math.sin(ph) * 0.025; x = Math.sin(ph) * 0.02; break;
      }
      case 'LookAround': rot = Math.sin(time * 1.6) * 0.05; x = Math.sin(time * 1.6) * 0.05; sy = 1 + breathe * 0.015; break;
      case 'OpenDoor': { const k = t / DUR.OpenDoor; const p = Math.sin(k * Math.PI); x = 0.25 * p * dir; rot = -0.1 * p * dir; break; }
      case 'Fall': { const k = Math.min(1, t / DUR.Fall); rot = 1.2 * k * k * -dir; y = -0.15 * k; sy = 1 - 0.1 * k; break; }
      case 'Pull': x = Math.sin(time * 23) * 0.015; sy = 1 + Math.sin(time * 5) * 0.015; break;
      case 'Heave': x = Math.sin(time * 31) * 0.04; sy = 0.96 + Math.sin(time * 6) * 0.02; sx = 1.03; gl = 0.35; break;
      case 'Victory': y = Math.abs(Math.sin(time * 4.5)) * 0.35; sy = 1 + Math.abs(Math.sin(time * 4.5)) * 0.04; gl = 0.45; break;
      case 'Defeat': { const k = Math.min(1, t / DUR.Defeat); rot = 0.5 * k * dir; op = S.hero ? 1 - 0.3 * k : 1 - 0.75 * k; gl = 0.18 * (1 - k); y = -0.2 * k; fl = 0.5 * (1 - Math.min(1, k * 4)); break; }
      default: sy = 1 + breathe * 0.02; sx = 1 - breathe * 0.008; rot = Math.sin(time * 0.9) * 0.015; // Idle وغيرها
    }
    body.position.set(x, y, 0); body.rotation.z = rot; body.scale.set(sx * flip, sy, 1);
    legs.forEach((lg, i) => {
      if (stride === null) { lg.position.y += (lg.userData.y0 - lg.position.y) * Math.min(1, dt * 12); lg.rotation.z *= 1 - Math.min(1, dt * 12); lg.scale.y += (1 - lg.scale.y) * Math.min(1, dt * 12); return; }
      const s = Math.sin(stride + (i ? Math.PI : 0)), lift = Math.max(0, s); // القدم المرفوعة
      lg.position.y = lg.userData.y0 + lift * 0.11 - Math.max(0, -s) * 0.01;
      lg.rotation.z = (i ? -1 : 1) * lift * 0.12 + Math.cos(stride + (i ? Math.PI : 0)) * 0.04;
      lg.scale.y = 1 - lift * 0.12; // القدم تتقدّم نحو الكاميرا فتقصر قليلًا
    });
    mat.opacity = op; glowM.opacity = Math.max(0, gl) * op; flashM.opacity = fl;
    shadow.material.opacity = 0.5 * op * (1 - Math.min(0.6, y > 0 ? y : 0));
  }

  return { root, pv: { art, glow }, height: S.hero ? 1.75 : H, kind: null, sprite: true, play, restart, update };
}
