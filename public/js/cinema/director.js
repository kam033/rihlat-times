// مخرج المشهد السينمائي: الخريطة ← الركض نحو البوابة ← فتحها ← الممر ← ظهور الوحش ← يرمي الحبل ← شدّ الحبل ← النهاية.
// في وضع الخريطة: بعد رمي الحبل يلعب الطالب شدّ الحبل بالمسائل، ومن يسحب الوحش إلى الطين يدخل إلى الأسئلة (يبدأ الاختبار بعدها، ولا تُكشف أي إجابة).
// وفي وضع الإعادة تُلعب الجولة من نتيجة منشورة رسميًا فقط، ولا يغيّر المشهد (ولا مسائل الحبل) أي درجة أو مرحلة أو مكافأة.
import * as THREE from 'three';
import { buildHero, buildMonster, tryLoadGLB, MONSTER_KIND } from './rigs.js';
import { buildSpriteMonster, buildSpriteRig } from './sprite.js';
import { buildCourtyard, buildPassage, softDot } from './world.js';
import * as A from './audio.js';
import { puzzleBar } from '../rope.js';

/** الوحش المرتبط بكل باب (مجال) */
export const DOOR_MONSTER = { numbers: 'golem', algebra: 'genie', geometry: 'dragon', data: 'falcon', life: 'serpent', biology: 'serpent', earth: 'serpent', physical: 'salamander', physics: 'salamander', chemistry: 'salamander' };

export function webglOK() {
  try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); } catch { return false; }
}
/** جودة تلقائية: الأجهزة الضعيفة والهواتف بلا ظلال وبدقة أقل و٣٠ إطارًا */
export function detectQuality() {
  const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (window.matchMedia && matchMedia('(pointer: coarse)').matches);
  const cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 4;
  try { const q = localStorage.getItem('cine-quality'); if (q === 'low' || q === 'high') return q; } catch { /* تجاهل */ }
  return mobile || cores <= 4 || mem <= 4 ? 'low' : 'high';
}
const RM = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const AR = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
class Skip extends Error {}

export async function mountCinema(host, opts) {
  const quality = opts.quality || detectQuality();
  const low = quality === 'low';
  host.innerHTML = '';
  const wrap = document.createElement('div');
  wrap.className = 'cine' + (opts.fullscreen ? ' full' : '');
  wrap.innerHTML = `
    <div class="cine-stage"></div>
    <div class="cine-hud" aria-live="polite">
      <div class="c-hp" hidden>
        <div class="c-bar hero"><b><span data-n="hero"></span><u data-p="hero">١٠٠٪</u></b><div class="t"><i class="g"></i><span></span></div></div>
        <div class="c-q" data-r="q"></div>
        <div class="c-bar mon"><b><span data-n="mon"></span><u data-p="mon">١٠٠٪</u></b><div class="t"><i class="g"></i><span></span></div></div>
      </div>
      <div class="c-cap" data-r="cap"></div>
      <div class="c-big" data-r="big"></div>
      <div class="c-card" data-r="card" hidden></div>
      <div class="c-msg" data-r="msg" hidden></div>
      <div class="c-final" data-r="final" hidden></div>
      <div class="c-gates" data-r="gates" hidden></div>
      <div class="c-pz" data-r="pz" hidden></div>
      <div class="c-tools">
        <button type="button" class="c-btn" data-a="skip" hidden>تخطَّ المشهد ⏭</button>
        <button type="button" class="c-btn" data-a="replay" hidden>↻ أعد المشهد</button>
        <button type="button" class="c-btn icon" data-a="snd" aria-label="الصوت"></button>
        <button type="button" class="c-btn" data-a="view" hidden title="أعد الكاميرا لوضعها الطبيعي">🎥 الكاميرا</button>
        ${opts.fullscreen ? '' : '<button type="button" class="c-btn icon" data-a="full" aria-label="ملء الشاشة" title="ملء الشاشة">⛶</button>'}
        ${opts.onClose ? '<button type="button" class="c-btn icon" data-a="close" aria-label="إغلاق">✕</button>' : ''}
      </div>
      <div class="c-load" data-r="load"><div class="in"><div class="lg">🪢</div><b>استعد لشدّ الحبل بالعلم والمعرفة</b><div class="pb"><span></span></div><small data-r="pct">٠٪</small></div></div>
    </div>`;
  host.appendChild(wrap);
  const $ = (s) => wrap.querySelector(s);
  const ui = { cap: $('[data-r=cap]'), big: $('[data-r=big]'), card: $('[data-r=card]'), msg: $('[data-r=msg]'), final: $('[data-r=final]'), gates: $('[data-r=gates]'), hp: $('.c-hp'), q: $('[data-r=q]'), load: $('[data-r=load]'), pz: $('[data-r=pz]') };
  const setPct = (p) => { $('.c-load .pb span').style.width = Math.round(p * 100) + '%'; $('[data-r=pct]').textContent = AR(Math.round(p * 100)) + '٪'; };

  // ---------- المحرك ----------
  const stage = $('.cine-stage');
  const renderer = new THREE.WebGLRenderer({ antialias: !low, powerPreference: low ? 'low-power' : 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, low ? 1 : 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = !low; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  stage.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const SKY = new THREE.Color(0x9fcbe0), DARK = new THREE.Color(0x120c08);
  scene.background = SKY.clone(); scene.fog = new THREE.Fog(0xf0dcb2, 35, 140);
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 400);
  const hemi = new THREE.HemisphereLight(0xcfe8ff, 0xc9a26b, 0.9); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d0, 2.4); sun.position.set(18, 30, 14); sun.castShadow = !low;
  sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 90 }); sun.shadow.bias = -0.0006;
  scene.add(sun); scene.add(sun.target);
  const torchLights = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xff9a40, 0, 16, 1.6); scene.add(l); return l; });
  const arenaLight = new THREE.PointLight(0xffd7a0, 0, 40, 1.2); scene.add(arenaLight);

  function resize() {
    const w = stage.clientWidth || 800, h = stage.clientHeight || 450;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize); ro.observe(stage);

  // ---------- الكاميرا (حركة تدريجية بين اللقطات بدل القطع المفاجئ) ----------
  const cam = { pos: new THREE.Vector3(0, 7, 18), look: new THREE.Vector3(0, 3, -10), tPos: new THREE.Vector3(0, 9, 24), tLook: new THREE.Vector3(0, 3, -10), k: 2.5, follow: null, orbit: null, shake: 0 };
  camera.position.copy(cam.pos);
  /** لقطة ثابتة تنتقل إليها الكاميرا بسلاسة */
  function shot(pos, look, k = 2.5) { cam.follow = null; cam.orbit = null; cam.tPos.copy(pos); cam.tLook.copy(look); cam.k = k; }
  /** كاميرا تتبع الطالب من الخلف (أسلوب ألعاب المغامرات) */
  function followCam(target, { back = 5.2, up = 2.5, ahead = 4, k = 3.5, side = 0, look = 1.3 } = {}) { cam.orbit = null; cam.follow = { target, back, up, ahead, side, look }; cam.k = k; }
  // الشخصيات المرسومة لها وجه أمامي فقط: الكاميرا تسبقها وتنظر إليها بدل أن تلحقها من الخلف
  const lead = (rig, normal, front) => (rig.sprite ? front : normal);
  /** دوران حول نقطة (لقطة الانتصار وتوتر الساحة) */
  function orbitCam(center, { r = 7, h = 3, speed = 0.35, look = 1.4, k = 2, a = null } = {}) { cam.follow = null; cam.orbit = { center, r, h, speed, look, a: a ?? Math.atan2(cam.pos.x - center.x, cam.pos.z - center.z) }; cam.k = k; }
  function shake(s = 0.35) { if (!RM()) cam.shake = Math.max(cam.shake, s); }
  const _v = new THREE.Vector3(), _f = new THREE.Vector3(), _sph = new THREE.Spherical();
  const userView = { yaw: 0, pitch: 0, zoom: 1, tYaw: 0, tPitch: 0, tZoom: 1 };
  const camRay = new THREE.Raycaster();
  function updateCam(dt) {
    if (cam.follow) {
      const o = cam.follow.target.root; _f.set(Math.sin(o.rotation.y), 0, Math.cos(o.rotation.y));
      cam.tPos.copy(o.position).addScaledVector(_f, -cam.follow.back).add(_v.set(0, cam.follow.up, 0));
      if (cam.follow.side) cam.tPos.add(_v.set(_f.z, 0, -_f.x).multiplyScalar(cam.follow.side));
      cam.tLook.copy(o.position).addScaledVector(_f, cam.follow.ahead).add(_v.set(0, cam.follow.look, 0));
    } else if (cam.orbit) {
      const ob = cam.orbit; ob.a += dt * ob.speed;
      cam.tPos.set(ob.center.x + Math.sin(ob.a) * ob.r, ob.center.y + ob.h, ob.center.z + Math.cos(ob.a) * ob.r);
      cam.tLook.copy(ob.center).add(_v.set(0, ob.look, 0));
    }
    const a = 1 - Math.exp(-dt * cam.k);
    cam.pos.lerp(cam.tPos, a); cam.look.lerp(cam.tLook, a);
    camera.position.copy(cam.pos);
    // دوران الكاميرا 360° بالسحب (فأرة أو إصبع) وتقريب/إبعاد بعجلة الفأرة
    const u = userView; u.yaw += (u.tYaw - u.yaw) * Math.min(1, dt * 10); u.pitch += (u.tPitch - u.pitch) * Math.min(1, dt * 10); u.zoom += (u.tZoom - u.zoom) * Math.min(1, dt * 10);
    if (Math.abs(u.yaw) > 1e-4 || Math.abs(u.pitch) > 1e-4 || Math.abs(u.zoom - 1) > 1e-4) {
      _sph.setFromVector3(_v.copy(cam.pos).sub(cam.look));
      _sph.theta += u.yaw; _sph.phi = THREE.MathUtils.clamp(_sph.phi - u.pitch, 0.25, 1.52); _sph.radius *= u.zoom;
      camera.position.copy(cam.look).add(_v.setFromSpherical(_sph));
      if (camera.position.y < 0.4) camera.position.y = 0.4;
      // تصادم الكاميرا: إن وقع جدار أو باب بين الشخصية والكاميرا تقترب الكاميرا أمامه (لا تدخل في الجدران)
      const want = _v.copy(camera.position).sub(cam.look), dist = want.length();
      camRay.set(cam.look, want.normalize()); camRay.far = dist;
      const blockers = [court.root]; if (passage) blockers.push(passage.root);
      const hit = camRay.intersectObjects(blockers, true).find((h) => h.object.isMesh && h.object.visible && h.object.material && h.object.material.visible !== false && !h.object.material.transparent);
      // إن كانت نقطة النظر ملاصقة لجدار (مثل لقطة الباب) فلا مكان صالح للكاميرا خلفها: نعود للقطة الفيلم الأصلية
      if (hit) { if (hit.distance < 1.2) camera.position.copy(cam.pos); else camera.position.copy(cam.look).addScaledVector(want, hit.distance - 0.35); }
    }
    if (cam.shake > 0.001) { camera.position.x += (Math.random() - 0.5) * cam.shake; camera.position.y += (Math.random() - 0.5) * cam.shake; cam.shake *= Math.exp(-dt * 6); }
    camera.lookAt(cam.look);
    sun.target.position.copy(cam.look); sun.position.copy(cam.look).add(_v.set(18, 30, 14));
  }

  // ---------- التحميل (لا يبدأ المشهد قبل اكتمال الطالب والوحش والبوابة) ----------
  setPct(0.05);
  try { await Promise.race([document.fonts && document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]); } catch { /* تجاهل */ }
  setPct(0.15);
  const gatesSpec = opts.gates && opts.gates.length ? opts.gates : [{ key: (opts.replay && opts.replay.gateKey) || 'x', name: opts.replay ? opts.replay.stageName : '', state: 'open' }];
  const court = buildCourtyard(scene, gatesSpec, { quality });
  setPct(0.35);
  const heroId = opts.hero === 'girl' ? 'girl' : 'boy';
  const hero = (await tryLoadGLB('hero-' + heroId, (p) => setPct(0.35 + p * 0.25))) || (await buildSpriteRig(heroId, camera)) || buildHero(heroId);
  hero.root.visible = false; scene.add(hero.root);
  if (hero.pv.weapon) hero.pv.weapon.visible = false; // شدّ حبل: لا سيف ولا عصا ولا درع
  if (hero.pv.shield) hero.pv.shield.visible = false;
  setPct(0.6);
  let monster = null, monsterId = null, passage = null;
  // في إعادة المعركة: الوحش المحفوظ مع المحاولة؛ وفي الخريطة: وحش الباب
  const monsterIdFor = (key) => (opts.mode === 'replay' && opts.replay ? opts.replay.monster : opts.monsterFor ? opts.monsterFor(key) : 'golem');
  async function loadMonster(id) {
    monsterId = id;
    const kind = MONSTER_KIND[id] || 'golem';
    const m = (await tryLoadGLB('monster-' + id, (p) => setPct(0.6 + p * 0.3))) || (await buildSpriteMonster(id, camera)) || buildMonster(kind);
    m.kind = m.kind || kind; m.root.visible = false; scene.add(m.root);
    return m;
  }
  if (opts.mode === 'replay') monster = await loadMonster(opts.replay.monster);
  setPct(0.95);
  resize();
  renderer.compile(scene, camera); // ترجمة المؤثرات مسبقًا لتجنب التقطّع
  setPct(1);
  await new Promise((r) => setTimeout(r, 250));
  ui.load.classList.add('done');
  setTimeout(() => { ui.load.hidden = true; }, 500);

  // ---------- الحلقة ----------
  const tweens = new Set(), effects = new Set();
  let last = performance.now(), alive = true, time = 0, hidden = false, raf = 0;
  const minFrame = low ? 1000 / 30 : 0;
  function loop(now) {
    if (!alive) return;
    raf = requestAnimationFrame(loop);
    if (hidden || now - last < minFrame) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt;
    for (const tw of [...tweens]) tw(dt);
    for (const e of [...effects]) e(dt);
    hero.update(dt); if (monster) monster.update(dt);
    (hero.root.userData.spin || []).forEach((r, i) => { r.rotation.z += dt * (i ? 2 : -2.6); });
    court.update(dt, time); if (passage) passage.update(dt, time);
    placeTorchLights();
    updateCam(dt);
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(loop);
  const onVis = () => { hidden = document.hidden; last = performance.now(); };
  document.addEventListener('visibilitychange', onVis);

  function placeTorchLights() {
    if (!passage || !passage.lit) { torchLights.forEach((l) => { l.intensity = 0; }); return; }
    const ref = hero.root.position;
    const near = passage.torchPos.map((p) => [p, p.distanceToSquared(ref)]).sort((a, b) => a[1] - b[1]).slice(0, 3);
    near.forEach(([p], i) => { const l = torchLights[i]; l.position.copy(p); l.intensity = (low ? 10 : 14) * (1 + Math.sin(time * 17 + i * 2) * 0.12); });
  }

  // ---------- أدوات الزمن والحركة ----------
  let token = 0;
  const wait = (ms, tk) => new Promise((res, rej) => { const id = setTimeout(() => (tk === token ? res() : rej(new Skip())), ms); if (tk !== token) { clearTimeout(id); rej(new Skip()); } });
  const guard = (tk) => { if (tk !== token) throw new Skip(); };
  function faceTo(rig, target) { const d = _v.copy(target).sub(rig.root.position); rig.root.rotation.y = Math.atan2(d.x, d.z); }
  function turnTo(rig, target, ms = 350) {
    const from = rig.root.rotation.y, d = _v.copy(target).sub(rig.root.position), to0 = Math.atan2(d.x, d.z);
    let to = to0; while (to - from > Math.PI) to -= Math.PI * 2; while (to - from < -Math.PI) to += Math.PI * 2;
    return new Promise((res) => { let t = 0; const tw = (dt) => { t += dt * 1000; const k = Math.min(1, t / ms); rig.root.rotation.y = from + (to - from) * k; if (k >= 1) { tweens.delete(tw); res(); } }; tweens.add(tw); });
  }
  /** الركض الحقيقي: الشخصية تتقدم بسرعة تطابق إيقاع الخطوات (لا انزلاق)، مع غبار وصوت خطوات */
  function runTo(rig, target, { speed = 4.6, clip = 'Run', stop = 0, steps = true } = {}) {
    return new Promise((res) => {
      if (rig.runRate && clip === 'Run') speed = Math.min(speed, rig.runRate * 1.1); // مجسّم بحركات حقيقية: إيقاع الخطوات الطبيعي (لا تُسرَّع الحركة أكثر من 10٪)
      faceTo(rig, target); rig.play(clip, { speed: clip === 'Run' ? (rig.runRate ? speed / rig.runRate : speed / 4.6) : 1 });
      let stepT = 0;
      const tw = (dt) => {
        const p = rig.root.position, d = _v.copy(target).sub(p); d.y = 0;
        const dist = d.length() - stop;
        if (dist <= 0.05) { tweens.delete(tw); rig.play('Idle'); res(); return; }
        const mv = Math.min(dist, speed * dt); d.normalize(); p.addScaledVector(d, mv);
        rig.root.rotation.y = Math.atan2(d.x, d.z);
        stepT += dt * (rig.stepLen && clip === 'Run' ? speed / rig.stepLen * 0.285 : speed / 4.6); // صوت الخطوة مع ملامسة القدم
        if (steps && stepT > 0.285) { stepT = 0; A.fx.step(); puff(p, 0xe8d0a0, low ? 3 : 6, 0.5); }
      };
      tweens.add(tw);
    });
  }
  function tween(ms, fn) { return new Promise((res) => { let t = 0; const tw = (dt) => { t += dt * 1000; const k = Math.min(1, t / ms); fn(k); if (k >= 1) { tweens.delete(tw); res(); } }; tweens.add(tw); }); }
  const ease = (x) => x * x * (3 - 2 * x);

  // ---------- المؤثرات ----------
  function puff(at, color, n, size = 0.6) {
    const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), v = [];
    for (let i = 0; i < n; i++) { p[i * 3] = at.x + (Math.random() - 0.5) * 0.4; p[i * 3 + 1] = at.y + 0.1; p[i * 3 + 2] = at.z + (Math.random() - 0.5) * 0.4; v.push([(Math.random() - 0.5) * 1.5, Math.random() * 1.2 + 0.3, (Math.random() - 0.5) * 1.5]); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const m = new THREE.PointsMaterial({ color, size, map: softDot(), transparent: true, opacity: 0.8, depthWrite: false });
    const pts = new THREE.Points(g, m); scene.add(pts);
    let life = 0;
    const e = (dt) => { life += dt; const a = g.attributes.position.array; for (let i = 0; i < n; i++) { a[i * 3] += v[i][0] * dt; a[i * 3 + 1] += v[i][1] * dt; a[i * 3 + 2] += v[i][2] * dt; v[i][1] -= dt * 1.2; } g.attributes.position.needsUpdate = true; m.opacity = 0.8 * (1 - life / 0.8); if (life > 0.8) { effects.delete(e); scene.remove(pts); g.dispose(); m.dispose(); } };
    effects.add(e);
  }
  function sparks(at, color, n = 40, spread = 2.5, life0 = 1.2, up = 1.5) {
    const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), v = [];
    for (let i = 0; i < n; i++) { p.set([at.x, at.y, at.z], i * 3); v.push(new THREE.Vector3((Math.random() - 0.5) * spread, Math.random() * up + 0.3, (Math.random() - 0.5) * spread)); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const m = new THREE.PointsMaterial({ color, size: 0.22, map: softDot(), transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(g, m); scene.add(pts);
    let life = 0;
    const e = (dt) => { life += dt; const a = g.attributes.position.array; for (let i = 0; i < n; i++) { a[i * 3] += v[i].x * dt; a[i * 3 + 1] += v[i].y * dt; a[i * 3 + 2] += v[i].z * dt; } g.attributes.position.needsUpdate = true; m.opacity = 1 - life / life0; if (life > life0) { effects.delete(e); scene.remove(pts); g.dispose(); m.dispose(); } };
    effects.add(e);
  }
  /** أثر السيف: قوس ضوئي أزرق */
  function slashArc(at, faceY, color = 0x7fdcff) {
    const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    const arc = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.07, 6, 32, Math.PI * 0.9), m);
    arc.position.copy(at).add(new THREE.Vector3(0, 1.6, 0)); arc.rotation.set(0, faceY + Math.PI / 2, -0.9); scene.add(arc);
    let t = 0; const e = (dt) => { t += dt; arc.rotation.z += dt * 9; arc.scale.setScalar(1 + t * 1.2); m.opacity = 0.95 * (1 - t / 0.35); if (t > 0.35) { effects.delete(e); scene.remove(arc); arc.geometry.dispose(); m.dispose(); } };
    effects.add(e);
  }
  /** درع الطالب: فقاعة ضوئية تظهر لحظة ضربة الوحش (ذهبية وأطول عند الصدّ) */
  function shieldBubble(rig, color = 0x4fc3f7, dur = 0.5) {
    const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
    const s = new THREE.Mesh(new THREE.SphereGeometry(1.15, 20, 14), m); s.position.copy(rig.root.position).add(new THREE.Vector3(0, 1, 0)); scene.add(s);
    let t = 0; const e = (dt) => { t += dt; s.position.copy(rig.root.position).add(new THREE.Vector3(0, 1, 0)); s.scale.setScalar(0.8 + (t / dur) * 0.4); m.opacity = 0.6 * (1 - t / dur); if (t > dur) { effects.delete(e); scene.remove(s); s.geometry.dispose(); m.dispose(); } };
    effects.add(e);
  }
  function orbShot(from, to) {
    const m = new THREE.MeshBasicMaterial({ color: 0xe1bee7, blending: THREE.AdditiveBlending, transparent: true });
    const o = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 1), m); scene.add(o);
    const a = from.clone().add(new THREE.Vector3(0, 1.9, 0)), b = to.clone().add(new THREE.Vector3(0, 1.4, 0));
    return tween(480, (k) => { o.position.lerpVectors(a, b, k); o.position.y += Math.sin(k * Math.PI) * 1.2; o.rotation.y += 0.3; if (Math.random() < 0.6) sparks(o.position, 0xce93d8, 3, 0.4, 0.4, 0.3); }).then(() => { scene.remove(o); o.geometry.dispose(); m.dispose(); });
  }
  function flashRig(rig) {
    const mats = new Set(); rig.root.traverse((o) => { if (o.isMesh && o.material && o.material.emissive) mats.add(o.material); });
    const saved = [...mats].map((m) => [m, m.emissive.getHex(), m.emissiveIntensity]);
    saved.forEach(([m]) => { m.emissive.setHex(0xff2020); m.emissiveIntensity = 1.2; });
    setTimeout(() => saved.forEach(([m, h, i]) => { m.emissive.setHex(h); m.emissiveIntensity = i; }), 180);
  }

  // ---------- الواجهة ----------
  function caption(t, kind = '') { ui.cap.className = 'c-cap ' + kind; ui.cap.textContent = t; void ui.cap.offsetWidth; ui.cap.classList.add('show'); }
  function big(t, kind = '') { ui.big.className = 'c-big ' + kind; ui.big.textContent = t; void ui.big.offsetWidth; ui.big.classList.add('show'); }
  function message(html, ms = 3500) { ui.msg.innerHTML = html; ui.msg.hidden = false; clearTimeout(ui.msg._t); ui.msg._t = setTimeout(() => { ui.msg.hidden = true; }, ms); }
  const hpState = { hero: 1, mon: 1, heroMax: 1, monMax: 1 };
  // المسألة الصحيحة تُنقص قوة الوحش مؤقتًا (bonus) ولا تُنزلها تحت ١٥٪، ويستعيدها الوحش قبل النهاية إن لم ينجح الطالب رسميًا
  let bonus = 0;
  const monFloor = () => Math.min(Math.max(0, hpState.mon), (hpState.monMax || 1) * 0.15);
  const shownHp = (s) => (s === 'mon' ? Math.max(monFloor(), hpState.mon - bonus) : hpState[s]);
  function paintHp(instant) {
    for (const s of ['hero', 'mon']) {
      const pct = Math.max(0, shownHp(s)) / (hpState[s + 'Max'] || 1) * 100;
      const bar = wrap.querySelector(`.c-bar.${s} .t span`), g = wrap.querySelector(`.c-bar.${s} .t .g`);
      if (instant) { bar.style.transition = g.style.transition = 'none'; void bar.offsetWidth; }
      bar.style.width = pct + '%'; g.style.width = pct + '%';
      bar.className = pct > 50 ? '' : pct > 20 ? 'mid' : 'low';
      wrap.querySelector(`[data-p=${s}]`).textContent = AR(Math.round(pct)) + '٪';
      if (instant) setTimeout(() => { bar.style.transition = g.style.transition = ''; }, 30);
    }
  }
  const sndBtn = $('[data-a=snd]');
  const paintSnd = () => { sndBtn.textContent = A.soundOn() ? '🔊' : '🔇'; sndBtn.setAttribute('aria-pressed', String(A.soundOn())); };
  sndBtn.onclick = () => { A.setSound(!A.soundOn()); paintSnd(); };
  paintSnd();
  const skipBtn = $('[data-a=skip]'), replayBtn = $('[data-a=replay]');
  if (opts.onClose) $('[data-a=close]').onclick = () => opts.onClose();

  // ---------- مواضع المعركة ----------
  let P = null; // نقاط الساحة بعد بنائها
  function battlePoints() {
    const c = passage.arena;
    return { center: c, hero: c.clone().add(new THREE.Vector3(4, 0, 0)), mon: c.clone().add(new THREE.Vector3(-4.2, 0, 0)), heroEntry: c.clone().add(new THREE.Vector3(0, 0, 6)), cam: c.clone().add(new THREE.Vector3(0, 2.9, 8.6)), look: c.clone().add(new THREE.Vector3(0, 1.5, 0)) };
  }
  function darken(k) {
    // ٠ = ضوء الشمس في الساحة، ١ = ظلام الممر
    scene.background.copy(SKY).lerp(DARK, k);
    scene.fog.color.set(0xf0dcb2).lerp(new THREE.Color(0x1a120c), k);
    scene.fog.near = 35 - 28 * k; scene.fog.far = 140 - 100 * k;
    hemi.intensity = 0.9 - 0.72 * k; sun.intensity = 2.4 * (1 - k);
  }

  // ======================= التسلسل =======================
  let busy = false, gateObj = null, battleReady = false;
  /** المشهد من اختيار الباب حتى «ابدأ المعركة!» (٢٥–٢٨ ثانية تقريبًا) */
  async function journey(gate, tk) {
    gateObj = gate;
    skipBtn.hidden = false; replayBtn.hidden = true;
    ui.gates.hidden = true;
    A.unlock(); A.startWind();
    if (!passage) passage = buildPassage(scene, gate, { quality });
    P = battlePoints();
    // ٠–٢ ث: ظهور الطالب وانتقال الكاميرا إليه
    hero.root.position.set(gate.x * 0.25, 0, 8.5); hero.root.visible = true; faceTo(hero, gate.front); hero.play('Idle');
    sparks(hero.root.position.clone().add(new THREE.Vector3(0, 1, 0)), 0xffe082, low ? 20 : 40, 2, 0.8, 1);
    A.fx.sparkle();
    shot(hero.root.position.clone().add(new THREE.Vector3(2.5, 2.2, 4.5)), hero.root.position.clone().add(new THREE.Vector3(0, 1.3, 0)), 2.2);
    caption('انطلق نحو ' + gate.name.replace(/^/, 'باب '), 'gold');
    await wait(1700, tk);
    // ٢–٦ ث: الركض نحو البوابة والكاميرا خلف الطالب
    followCam(hero, lead(hero, { back: 5, up: 2.3, ahead: 5, k: 3 }, { back: -1.5, side: 4.5, up: 2.1, ahead: 1.2, k: 3 }));
    await runTo(hero, gate.front, { speed: 4.8 }); guard(tk);
    // ٦–٩ ث: المفتاح وفتح البوابة
    shot(gate.front.clone().add(new THREE.Vector3(3.2, 2.4, 3.6)), new THREE.Vector3(gate.x, 2.6, gate.z), 2.4);
    faceTo(hero, new THREE.Vector3(gate.x, 0, gate.z - 5));
    hero.restart('OpenDoor');
    await wait(700, tk); A.fx.lock();
    gate.runeMat.emissive.setHex(0xffd34d); await tween(500, (k) => { gate.runeMat.emissiveIntensity = 0.5 + 2.5 * k; }); A.fx.magic(); guard(tk);
    sparks(new THREE.Vector3(gate.x, 2.2, gate.z + 0.4), 0x7fdcff, low ? 25 : 60, 2, 1.1, 0.4); // الطاقة السحرية تسقط عن الأقفال
    await tween(600, (k) => { gate.lockGrp.position.y = -2.4 * k * k; gate.lockGrp.rotation.z = 0.4 * k; }); gate.lockGrp.visible = false; guard(tk);
    A.fx.gate(); shake(0.12);
    await tween(2200, (k) => { const e = ease(k); gate.leafL.rotation.y = -1.45 * e; gate.leafR.rotation.y = 1.45 * e; gate.glow.material.opacity = 0.85 * e; }); guard(tk);
    hero.play('LookAround'); caption('البوابة مفتوحة… ماذا ينتظرك في الداخل؟', 'blue');
    await wait(1100, tk);
    // ٩–١٣ ث: دخول الممر، تُغلق البوابة خلفه، صوت بعيد للوحش وهزة
    passage.lit = true; A.playMusic('tension');
    followCam(hero, lead(hero, { back: 4.2, up: 2, ahead: 6, k: 3 }, { back: -4.2, up: 1.9, ahead: 0, k: 3 }));
    if (hero.sprite) updateCam(10); // قطع مباشر للقطة (بدل أن تمرّ الكاميرا عبر الشخصية)
    const mid = passage.corridorStart.clone().add(new THREE.Vector3(0, 0, -10));
    const goIn = runTo(hero, mid, { speed: 4.2 });
    await tween(1600, (k) => darken(ease(k)));
    await goIn; guard(tk);
    A.fx.gate();
    tween(1400, (k) => { passage.portcullis.position.y = 5 - 5 * ease(k); gate.leafL.rotation.y = -1.45 * (1 - k); gate.leafR.rotation.y = 1.45 * (1 - k); gate.glow.material.opacity = 0.85 * (1 - k); });
    await wait(500, tk); A.fx.growlFar(); shake(0.25); hero.play('LookAround'); caption('ما هذا الصوت؟!', 'red');
    await wait(1500, tk);
    // ١٣–١٨ ث: الوصول إلى ساحة المعركة الفارغة
    followCam(hero, lead(hero, { back: 4.5, up: 2.2, ahead: 6, k: 3 }, { back: -4.5, up: 2, ahead: 0, k: 3 }));
    await runTo(hero, P.heroEntry, { speed: 4.2 }); guard(tk);
    faceTo(hero, passage.monsterGate);
    arenaLight.position.copy(P.center).add(new THREE.Vector3(0, 10, 2)); tween(1200, (k) => { arenaLight.intensity = 90 * k; });
    orbitCam(hero.root.position.clone(), { r: 6.5, h: 2.6, speed: 0.45, look: 1.3, k: 1.6, a: hero.sprite ? -Math.PI / 2 : null });
    hero.play('LookAround'); caption('الساحة فارغة… لكن الأرض تهتز', 'red');
    await wait(2200, tk);
    await reveal(tk);
  }

  /** ١٨–٢٨ ث: ظهور الوحش مثل الأفلام */
  async function reveal(tk) {
    A.fx.rumble(); shake(0.4);
    sparks(new THREE.Vector3(P.center.x, 7, P.center.z), 0xc8b090, low ? 20 : 50, 14, 2, -1.5); // ذرات غبار تسقط
    await wait(900, tk);
    // عينان مضيئتان في الظلام
    shot(passage.monsterGate.clone().add(new THREE.Vector3(0, 2.6, 9)), passage.monsterGate.clone().add(new THREE.Vector3(0, 3, -1)), 1.4);
    await tween(900, (k) => { passage.eyeMat.opacity = k; }); A.fx.growlFar();
    await wait(800, tk);
    // يخرج الوحش ببطء من الدخان
    monster = monster || await loadMonster(monsterIdFor(gateObj.key)); guard(tk);
    monster.root.position.copy(passage.monsterGate); monster.root.visible = true; faceTo(monster, P.heroEntry);
    monster.restart('Reveal');
    tween(800, (k) => { passage.smoke.material.opacity = 0.45 * k; passage.eyeMat.opacity = 1 - k; });
    A.fx.roar(monster.kind);
    shot(passage.monsterGate.clone().add(new THREE.Vector3(2.5, 2, 7)), passage.monsterGate.clone().add(new THREE.Vector3(0, monster.height * 0.6, 0)), 1.2);
    await wait(2200, tk);
    // يتقدم إلى الساحة
    const mGo = runTo(monster, P.mon, { speed: 2.2, steps: false });
    if (monster.sprite) followCam(monster, { back: -7, side: 1.5, up: 2.2, ahead: 0, look: monster.height * 0.5, k: 1.8 }); // الكاميرا ترافق الوحش فلا يخرج من الصورة
    let st = 0; const stomp = (dt) => { st += dt; if (st > 0.55) { st = 0; A.fx.step(); shake(0.08); } }; effects.add(stomp);
    await mGo; effects.delete(stomp); guard(tk);
    tween(1200, (k) => { passage.smoke.material.opacity = 0.45 * (1 - k); darken(1 - 0.45 * k); arenaLight.intensity = 90 + 110 * k; });
    // لقطة قريبة لوجه الوحش وزئير
    faceTo(monster, P.hero);
    const face = monster.root.position.clone().add(new THREE.Vector3(0, monster.height * 0.85, 0));
    shot(face.clone().add(new THREE.Vector3(3.2, 0.2, 2.6)), face, 2.2);
    await wait(700, tk);
    monster.restart('Roar'); A.fx.roar(monster.kind); shake(0.5);
    await wait(900, tk);
    // اسم الوحش وقدرته ومجاله
    const info = opts.monsterInfo ? opts.monsterInfo(monsterId) : { name: '' };
    ui.card.innerHTML = `${info.img ? `<img src="${esc(info.img)}" alt="">` : ''}<div><small>الخصم</small><b>${esc(info.name)}</b><span>${esc(info.tag || '')}</span>${info.domain ? `<em>المجال: ${esc(info.domain)}</em>` : ''}</div>`;
    ui.card.hidden = false; void ui.card.offsetWidth; ui.card.classList.add('show');
    await wait(1800, tk);
    // لقطة واسعة للطرفين واستعداد الطالب
    monster.play('Idle');
    await placeForBattle(tk, true);
    ui.card.classList.remove('show'); setTimeout(() => { ui.card.hidden = true; }, 400);
    await throwRope(tk);
    big('ابدأ شدّ الحبل!', 'gold'); A.fx.magic();
    await wait(1200, tk);
  }

  /** الوضع الجاهز للمعركة (يُستخدم أيضًا عند تخطّي المشهد) */
  async function placeForBattle(tk, animated) {
    if (!passage) passage = buildPassage(scene, gateObj || court.gates[0], { quality });
    P = battlePoints(); passage.lit = true;
    if (!monster) monster = await loadMonster(monsterIdFor((gateObj || court.gates[0]).key));
    hero.root.visible = true; monster.root.visible = true;
    if (animated) {
      shot(P.cam.clone().add(new THREE.Vector3(0, 1.2, 3)), P.look, 1.6);
      await runTo(hero, P.hero, { speed: 3.5 }); guard(tk);
    } else {
      hero.root.position.copy(P.hero); monster.root.position.copy(P.mon);
      darken(0.55); arenaLight.position.copy(P.center).add(new THREE.Vector3(0, 10, 2)); arenaLight.intensity = 200; passage.eyeMat.opacity = 0; passage.smoke.material.opacity = 0; passage.portcullis.position.y = 0;
      cam.pos.copy(P.cam); cam.look.copy(P.look);
    }
    monster.root.position.copy(P.mon);
    faceTo(hero, P.mon); faceTo(monster, P.hero);
    shot(P.cam, P.look, 2);
    battleReady = true;
  }

  // ======================= شدّ الحبل =======================
  // الوحش يمسك طرف الحبل ويرمي الطرف الآخر إلى الطالب. الراية في منتصف الحبل، وبركة الطين في منتصف الساحة.
  // في دور الطالب تظهر مسألة فوق الحبل: الحل الصحيح يشدّ الحبل، والخطأ يجعل الوحش يشدّ فيقع الطالب ثم ينهض.
  // النتيجة نفسها لا تتغير: السحبات والقوة محسوبة من الدرجات المنشورة، والمسائل للعب فقط.
  const tug = { on: false, s: 0, target: 0, k: 3, throwK: 1, rope: null, flag: null };
  const lean = new Map(); // ميل كل شخصية للخلف (سالب) أو للأمام (موجب)
  const _ha = new THREE.Vector3(), _hb = new THREE.Vector3(), _hm = new THREE.Vector3(), _hd = new THREE.Vector3(), _hf = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
  /** موضع يدي الشخصية على الحبل */
  function handPos(rig, out) {
    const r = rig.root; _hf.set(Math.sin(r.rotation.y), 0, Math.cos(r.rotation.y));
    const h = rig === hero ? 1.05 : Math.max(0.9, Math.min(1.6, (rig.height || 2.5) * 0.42));
    const fwd = rig === hero ? 0.45 : 0.6 + (rig.height || 2.5) * 0.1;
    return out.copy(r.position).addScaledVector(_hf, fwd).setY(r.position.y + h);
  }
  function setLean(rig, v) { if (!lean.has(rig)) lean.set(rig, { cur: 0, target: 0 }); lean.get(rig).target = v; }
  function ensureTug() {
    if (tug.rope) return;
    tug.rope = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1, 8), new THREE.MeshStandardMaterial({ color: 0xc9a063, roughness: 0.95 }));
    tug.rope.castShadow = !low; tug.rope.visible = false; scene.add(tug.rope);
    // راية حمراء معلقة في منتصف الحبل
    const fg = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.5, 0.03), new THREE.MeshStandardMaterial({ color: 0x7a1712 })); pole.position.y = -0.25; fg.add(pole);
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.24), new THREE.MeshStandardMaterial({ color: 0xe53935, emissive: 0x5a0000, emissiveIntensity: 0.5, side: THREE.DoubleSide }));
    cloth.position.set(0.18, -0.16, 0); fg.add(cloth);
    fg.visible = false; tug.flag = fg; scene.add(fg);
    // بركة الطين وخط المنتصف
    const mud = new THREE.Mesh(new THREE.CircleGeometry(1.35, 32), new THREE.MeshStandardMaterial({ color: 0x5a3a1e, roughness: 0.3, metalness: 0.05 }));
    mud.rotation.x = -Math.PI / 2; mud.position.copy(P.center).setY(0.035); mud.receiveShadow = true; scene.add(mud);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.09, 6, 32), new THREE.MeshStandardMaterial({ color: 0x7a5230, roughness: 1 }));
    rim.rotation.x = -Math.PI / 2; rim.position.copy(P.center).setY(0.045); scene.add(rim);
    for (const z of [-1, 1]) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 2.2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 }));
      line.position.copy(P.center).add(new THREE.Vector3(0, 0.04, z * 2.6)); scene.add(line);
    }
    effects.add(tugFrame);
  }
  function tugFrame(dt) {
    if (tug.on) {
      tug.s += (tug.target - tug.s) * (1 - Math.exp(-dt * tug.k));
      hero.root.position.x = P.hero.x + tug.s; monster.root.position.x = P.mon.x + tug.s;
    }
    for (const [rig, l] of lean) { l.cur += (l.target - l.cur) * (1 - Math.exp(-dt * 8)); rig.root.rotation.x = l.cur; }
    if (tug.rope && tug.rope.visible && monster) {
      handPos(monster, _ha); handPos(hero, _hb);
      if (tug.throwK < 1) { _hb.lerpVectors(_ha, _hb, tug.throwK); _hb.y += Math.sin(tug.throwK * Math.PI) * 1.3; }
      _hd.subVectors(_hb, _ha); const len = Math.max(0.01, _hd.length());
      _hm.addVectors(_ha, _hb).multiplyScalar(0.5);
      tug.rope.position.copy(_hm); tug.rope.scale.set(1, len, 1);
      tug.rope.quaternion.setFromUnitVectors(_up, _hd.divideScalar(len));
      tug.flag.position.copy(_hm);
    }
  }
  /** قوة الطرفين ← موضع الراية (موجب = نحو الطالب) */
  const tugTarget = () => 2.3 * Math.max(-1, Math.min(1, hpState.hero / (hpState.heroMax || 1) - shownHp('mon') / (hpState.monMax || 1)));
  function rest() { hero.play('Pull'); setLean(hero, -0.12); monster.play('Pull'); setLean(monster, -0.1); }
  /** يبدأ شدّ الحبل: الطرفان في مكانيهما والحبل مشدود بينهما */
  function tugStart() {
    ensureTug(); clearFlag();
    tug.on = true; tug.k = 3; tug.throwK = 1;
    for (const r of [hero, monster]) { r.root.rotation.order = 'YXZ'; r.root.position.y = 0; }
    hero.root.position.copy(P.hero).setX(P.hero.x + tug.s); monster.root.position.copy(P.mon).setX(P.mon.x + tug.s);
    faceTo(hero, P.mon); faceTo(monster, P.hero);
    tug.rope.visible = tug.flag.visible = true;
    rest();
  }
  /** الوحش يمسك الحبل ويرمي طرفه إلى الطالب */
  async function throwRope(tk) {
    ensureTug();
    faceTo(hero, monster.root.position); faceTo(monster, hero.root.position);
    caption('الوحش يمسك الحبل ويرمي إليك طرفه!', 'gold');
    monster.restart('Attack'); A.fx.draw();
    tug.throwK = 0; tug.rope.visible = true; tug.flag.visible = false;
    await tween(850, (k) => { tug.throwK = ease(k); }); guard(tk);
    tug.throwK = 1; tug.flag.visible = true;
    tugStart(); A.fx.sparkle();
    await wait(700, tk);
  }
  function dmgPop(side, d) {
    const barEl = wrap.querySelector(`.c-bar.${side}`), pop = document.createElement('div');
    pop.className = 'c-dmg ' + side; pop.textContent = '−' + AR(+d.toFixed(2)) + ' 🪢';
    barEl.appendChild(pop); setTimeout(() => pop.remove(), 1400);
    barEl.classList.remove('shake'); void barEl.offsetWidth; barEl.classList.add('shake');
  }
  const feet = (rig) => rig.root.position.clone().setY(0.1);

  // ---------- مسائل الحبل (دور الطالب) ----------
  let PZ = null, pzWait = null, pzHandler = null, solved = 0, falls = 0;
  function ensurePz() {
    if (PZ) return PZ;
    PZ = puzzleBar({ level: (opts.replay && opts.replay.level) || 1, onAnswer: (ok) => pzHandler && pzHandler(ok) });
    ui.pz.appendChild(PZ.node);
    return PZ;
  }
  /** ينتظر حلّ المسألة قبل سحبة الطالب (أو ١٥ ثانية فيشدّ وحده) */
  function heroTurn(tk) {
    ensurePz(); ui.pz.hidden = false;
    return new Promise((res) => {
      const t = setTimeout(() => done(), 15000);
      function done(ok = false) { clearTimeout(t); pzWait = null; pzHandler = null; PZ.hide(); ui.pz.hidden = true; res(ok); }
      pzWait = done;
      PZ.show({ text: 'دورك! حلّ المسألة لتشدّ الحبل' });
      caption('دورك! حلّ المسألة فوق الحبل 💪', 'blue');
      pzHandler = async (ok) => {
        if (tk !== token) return done();
        if (ok) { solved++; A.fx.sparkle(); setTimeout(() => done(true), 350); return; }
        falls++;
        try { await heroFall(tk); } catch { return done(); }
        if (pzWait) PZ.show();
      };
    }).then((ok) => { guard(tk); return ok; });
  }
  /** سحبة المسألة الصحيحة في جولة لا درجة فيها: يتقدّم الحبل لحظةً ثم يعود (لا تتغير القوة) */
  async function puzzlePull(tk) {
    caption('شدّ قوي! 💪', 'blue');
    hero.restart('Heave'); setLean(hero, -0.34); monster.restart('Stumble'); setLean(monster, 0.2);
    A.fx.draw(); A.fx.step();
    const before = shownHp('mon');
    bonus += (hpState.monMax || 1) * 0.12;
    const dd = before - shownHp('mon');
    paintHp(); tug.target = tugTarget();
    if (dd > 0) dmgPop('mon', dd); else caption('💪 الوحش صامد! لا يسقط إلا بالإجابات الصحيحة في الاختبار', 'gold');
    puff(feet(monster), 0xe8d0a0, low ? 5 : 10, 0.7);
    await wait(750, tk);
    rest();
    await wait(250, tk);
  }
  async function heroPull(d, tk) {
    caption('شدّ قوي! 💪', 'blue');
    hero.restart('Heave'); setLean(hero, -0.34); monster.restart('Stumble'); setLean(monster, 0.2);
    A.fx.draw(); A.fx.step();
    hpState.mon -= d; tug.target = tugTarget(); paintHp(); dmgPop('mon', d);
    puff(feet(monster), 0xe8d0a0, low ? 5 : 10, 0.7);
    await wait(750, tk);
    rest();
    await wait(250, tk);
  }
  async function monsterPull(d, tk) {
    caption('الوحش يشدّ الحبل!', 'red');
    monster.restart('Roar'); A.fx.roar(monster.kind);
    await wait(650, tk);
    monster.restart('Heave'); setLean(monster, -0.32); hero.restart('Stumble'); setLean(hero, 0.22);
    A.fx.draw(); shake(0.2);
    hpState.hero -= d; tug.target = tugTarget(); paintHp(); dmgPop('hero', d);
    puff(feet(hero), 0xe8d0a0, low ? 5 : 10, 0.6);
    await wait(800, tk);
    rest();
    await wait(250, tk);
  }
  /** المسألة الخاطئة: الوحش يشدّ بقوة فيقع الطالب ثم ينهض (لا تتغير القوة) */
  async function heroFall(tk) {
    caption('الوحش شدّ بقوة… وقعت! 💥', 'red');
    const keep = tug.target;
    monster.restart('Heave'); setLean(monster, -0.36); A.fx.draw();
    tug.target = keep - 0.7;
    await wait(220, tk);
    hero.restart('Fall'); setLean(hero, 0.28); A.fx.hit(); shake(0.3); puff(feet(hero), 0xe8d0a0, low ? 6 : 14, 0.8);
    await wait(1050, tk);
    tug.target = keep; rest();
    caption('نهضت! حاول مسألة أخرى 💪', 'gold');
    await wait(450, tk);
  }
  /** السحبة الأخيرة: يُجرّ الخاسر حتى بركة الطين (حركة مرتبطة بالإطارات فتصل دائمًا) */
  function dragTo(goal, ms) {
    const from = tug.s; tug.target = goal;
    return tween(ms, (k) => { tug.s = from + (goal - from) * ease(k); });
  }
  /** سقوط في بركة الطين: رذاذ بنيّ */
  function splash(at) {
    A.fx.hit(); shake(0.45);
    for (let i = 0; i < 3; i++) setTimeout(() => puff(at.clone().setY(0.3), 0x5a3a1e, low ? 10 : 24, 0.9), i * 90);
  }

  // ======================= بوابة الأسئلة: شدّ الحبل قبل الاختبار =======================
  // قبل الاختبار الرسمي: يحلّ الطالب مسائل الحبل. كل حل صحيح يُنقص قوة الوحش ٢٠٪، وكل خطأ يُسقط الطالب ويُنقص قوته ٢٥٪.
  // إذا سُحب الوحش إلى الطين يدخل الطالب إلى الأسئلة (ولا يبدأ مؤقت الاختبار قبل ذلك). وإذا خسر يعيد المحاولة.
  // ٤ مسائل صحيحة (كل واحدة ٢٥٪) تسحب الوحش إلى الطين ويظهر المفتاح. الخطأ يُسقط الطالب ثم تظهر مسألة جديدة (بلا حد، فلا يخسر أحد البوابة)
  const GATE_HIT = 25, GATE_FALL = 0;
  let gateNote = '';
  let gateWins = 0;
  /** مسألة واحدة: تعيد true للحل الصحيح وfalse للخطأ (لا مهلة) */
  function gateTurn(tk) {
    ensurePz(); ui.pz.hidden = false;
    return new Promise((res) => {
      function done(ok) { pzWait = null; pzHandler = null; PZ.hide(); ui.pz.hidden = true; res(ok); }
      pzWait = () => done(false);
      PZ.show({ text: 'حلّ المسألة لتشدّ الحبل' });
      pzHandler = (ok) => { if (tk !== token) return done(false); if (ok) { solved++; A.fx.sparkle(); } else falls++; setTimeout(() => done(ok), ok ? 300 : 150); };
    }).then((ok) => { guard(tk); return ok; });
  }
  function gateReset() {
    for (const r of [hero, monster]) { r.root.position.y = 0; r.root.visible = true; r.root.scale.setScalar(1); }
    hpState.heroMax = hpState.monMax = 100; hpState.hero = hpState.mon = 100; bonus = 0;
    tug.s = tug.target = 0; tug.k = 3; tug.on = false;
    tugStart(); paintHp(true);
  }
  async function gateBattle(tk) {
    skipBtn.hidden = true;
    $('[data-n=hero]').textContent = 'قوة ' + (heroId === 'girl' ? 'البطلة العُمانية' : 'البطل العُماني');
    $('[data-n=mon]').textContent = 'قوة ' + (opts.monsterInfo ? opts.monsterInfo(monsterId).name : '');
    ui.hp.hidden = false; ui.final.hidden = true;
    gateReset();
    A.playMusic('battle');
    ui.q.textContent = 'حلّ ٤ مسائل لتحصل على المفتاح 🔑';
    caption('حلّ ٤ مسائل لتسحب الوحش إلى الطين وتحصل على مفتاح الأسئلة! 🔑', 'gold');
    await wait(1600, tk);
    while (hpState.mon > 0 && hpState.hero > 0) {
      const ok = await gateTurn(tk);
      if (ok) await heroPull(Math.min(GATE_HIT, hpState.mon), tk);
      else {
        await heroFall(tk);
        if (GATE_FALL) { hpState.hero = Math.max(0, hpState.hero - GATE_FALL); paintHp(); dmgPop('hero', GATE_FALL); tug.target = tugTarget(); }
        await wait(300, tk);
      }
    }
    await gateEnd(tk, hpState.mon <= 0);
  }
  async function gateEnd(tk, won) {
    ui.pz.hidden = true;
    const name = esc(opts.monsterInfo ? opts.monsterInfo(monsterId).name : '');
    if (won) {
      gateWins++;
      caption('اشدد بكل قوتك! 💪', 'gold');
      hero.restart('Heave'); setLean(hero, -0.36); monster.restart('Stumble'); setLean(monster, 0.32);
      await dragTo(P.center.x - P.mon.x, 1500); guard(tk);
      tug.on = false; tug.rope.visible = tug.flag.visible = false;
      monster.restart('Defeat'); A.fx.roar(monster.kind); splash(P.center);
      setLean(monster, 0.7);
      await tween(900, (k) => { monster.root.position.y = -1.1 * k; }); guard(tk);
      await plantFlag(tk);
      hero.restart('Victory'); setLean(hero, 0); A.playMusic('victory');
      orbitCam(P.center.clone().lerp(hero.root.position, 0.3).setY(0), { r: 8.5, h: 3.3, speed: 0.35, look: 2.5, k: 1.8 });
      if (gateNote) big('أحسنت! هزمت الوحش 🏆', 'gold');
      else { big('أحسنت! حصلت على مفتاح الأسئلة 🔑', 'gold'); rewardKey(); A.fx.magic(); }
      ui.final.innerHTML = `<b>🏆 فزت في شدّ الحبل!</b><span>سحبت ${name} إلى بركة الطين${gateNote ? '.' : ' وحصلت على 🔑 مفتاح باب الأسئلة.'}</span><span>🧮 حللت ${AR(solved)} ${solved === 1 ? 'مسألة' : 'مسائل'} صحيحة</span>
        <div class="row">${gateNote ? '<button type="button" class="c-btn gold" data-f="retry">↻ العب مرة أخرى</button>' : '<button type="button" class="c-btn gold c-key" data-f="enter">🔑 افتح باب الأسئلة</button>'}</div>`;
      if (gateNote) ui.final.querySelector('.row').insertAdjacentHTML('beforebegin', `<span class="c-note">🔒 ${esc(gateNote)}</span>`);
    } else {
      caption('الوحش يشدّ بكل قوته!', 'red');
      monster.restart('Heave'); setLean(monster, -0.36); hero.restart('Stumble'); setLean(hero, 0.32);
      await dragTo(P.center.x - P.hero.x, 1500); guard(tk);
      tug.on = false; tug.rope.visible = tug.flag.visible = false;
      hero.restart('Fall'); setLean(hero, 0.25); splash(P.center);
      await tween(700, (k) => { hero.root.position.y = -0.35 * k; }); guard(tk);
      monster.restart('Victory'); setLean(monster, 0); A.playMusic('defeat');
      shot(P.center.clone().add(new THREE.Vector3(-4, 3.4, 11)), P.center.clone().add(new THREE.Vector3(-3.8, 1.4, 0)), 1.6);
      big('حاول مرة أخرى 💪', 'red');
      ui.final.innerHTML = `<b>الوحش فاز هذه المرة 💪</b><span>حلّ المسائل فوق الحبل لتسحبه إلى الطين، ثم تدخل إلى الأسئلة. انتبه للمثال الصحيح الذي يظهر بعد كل خطأ.</span>
        <div class="row"><button type="button" class="c-btn gold" data-f="retry">↻ أعد شدّ الحبل</button></div>`;
    }
    if (won) await new Promise((r) => setTimeout(r, 2200)); // لحظة لرؤية العلم يرفرف قبل لوحة الفوز
    if (tk !== token) return;
    ui.final.hidden = false;
    ui.final.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => {
      ui.final.hidden = true;
      if (b.dataset.f === 'enter') { if (opts.onBegin) opts.onBegin(gateObj.key, monsterId); }
      else {
        const t2 = ++token; solved = 0; falls = 0;
        shot(P.cam, P.look, 2);
        gateBattle(t2).catch((e) => { if (!(e instanceof Skip)) throw e; });
      }
    }));
  }

  // ======================= الجولة =======================
  async function battle(tk) {
    const R = opts.replay;
    skipBtn.hidden = false; skipBtn.textContent = 'تخطَّ ⏭';
    hpState.heroMax = R.hp.hero; hpState.monMax = R.hp.mon; hpState.hero = R.hp.hero; hpState.mon = R.hp.mon;
    $('[data-n=hero]').textContent = 'قوة ' + (heroId === 'girl' ? 'البطلة العُمانية' : 'البطل العُماني');
    $('[data-n=mon]').textContent = 'قوة ' + (opts.monsterInfo ? opts.monsterInfo(monsterId).name : '');
    ui.hp.hidden = false; paintHp(true);
    A.playMusic('battle');
    solved = 0; falls = 0; bonus = 0;
    tug.s = tug.target = 0;
    if (!tug.on) tugStart();
    for (const s of R.steps) {
      guard(tk);
      ui.q.textContent = `السؤال ${AR(s.k + 1)} من ${AR(R.steps.length)}`;
      // في كل جولة تظهر مسألة فوق الحبل. القوة نفسها تتغير فقط بالدرجات المنشورة
      const ok = await heroTurn(tk);
      if (s.got > 0) { await heroPull(s.got, tk); await wait(200, tk); }
      else if (ok) { await puzzlePull(tk); await wait(150, tk); }
      if (s.lost > 0) { await monsterPull(s.lost, tk); await wait(200, tk); }
    }
    await finale(tk);
  }

  // ======================= النهاية =======================
  async function finale(tk, instant) {
    const R = opts.replay;
    skipBtn.hidden = true;
    if (pzWait) pzWait();
    ui.pz.hidden = true;
    if (!tug.on) tugStart();
    if (bonus > 0) {
      bonus = 0;
      if (!R.won && !instant && monster) {
        // الوحش يستعيد ما خسره من سحبات المسائل، فتبقى النتيجة مطابقة للاختبار
        caption('💚 الوحش استعاد قوته! لا يُهزم إلا بالإجابات الصحيحة في الاختبار', 'gold');
        puff(feet(monster).setY(1.2), 0x69f0ae, low ? 12 : 26, 0.8);
        paintHp(); tug.target = tugTarget();
        await wait(1900, tk);
      } else { paintHp(); tug.target = tugTarget(); }
    }
    if (instant) { hpState.mon = R.hp.mon - R.total; hpState.hero = R.hp.hero - (R.max - R.total); paintHp(true); tug.s = tug.target = tugTarget(); }
    ui.q.textContent = '';
    const name = esc(opts.monsterInfo ? opts.monsterInfo(monsterId).name : '');
    const stat = solved || falls ? `<span>🧮 حللت ${AR(solved)} ${solved === 1 ? 'مسألة' : 'مسائل'} صحيحة فوق الحبل</span>` : '';
    tug.k = 1.4;
    if (R.won) {
      // الطالب يشدّ بكل قوته، فيُسحب الوحش إلى بركة الطين ويسقط فيها
      caption('اشدد بكل قوتك! 💪', 'gold');
      hero.restart('Heave'); setLean(hero, -0.36); monster.restart('Stumble'); setLean(monster, 0.32);
      await dragTo(P.center.x - P.mon.x, instant ? 700 : 1800); guard(tk);
      tug.on = false; tug.rope.visible = tug.flag.visible = false;
      monster.restart('Defeat'); A.fx.roar(monster.kind); splash(P.center);
      setLean(monster, 0.7);
      await tween(1000, (k) => { monster.root.position.y = -1.1 * k; });
      await plantFlag(tk, instant);
      hero.restart('Victory'); setLean(hero, 0); A.playMusic('victory');
      orbitCam(P.center.clone().lerp(hero.root.position, 0.3).setY(0), { r: 8.5, h: 3.3, speed: 0.35, look: 2.5, k: 1.8 });
      big('أحسنت! سحبت الوحش إلى الطين', 'gold');
      rewardKey();
      ui.final.innerHTML = `<b>🏆 فزت!</b><span>سحبت ${name} إلى بركة الطين وحصلت على مفتاح المرحلة 🔑</span>${stat}
        <div class="row">${opts.onExit ? '<button type="button" class="c-btn gold" data-f="exit">العودة إلى الخريطة عبر البوابة</button>' : ''}<button type="button" class="c-btn" data-f="again">↻ أعد المشهد</button></div>`;
    } else {
      // الوحش يشدّ بقوة، فيُسحب الطالب إلى الطين ويقع فيه (دون أذى)
      caption('الوحش يشدّ بكل قوته!', 'red');
      monster.restart('Heave'); setLean(monster, -0.36); hero.restart('Stumble'); setLean(hero, 0.32);
      await dragTo(P.center.x - P.hero.x, instant ? 700 : 1800); guard(tk);
      tug.on = false; tug.rope.visible = tug.flag.visible = false;
      hero.restart('Fall'); setLean(hero, 0.25); splash(P.center);
      await tween(700, (k) => { hero.root.position.y = -0.35 * k; });
      monster.restart('Victory'); setLean(monster, 0); A.playMusic('defeat');
      shot(P.center.clone().add(new THREE.Vector3(-4, 3.4, 11)), P.center.clone().add(new THREE.Vector3(-3.8, 1.4, 0)), 1.6); // الطالب في الطين والوحش يحتفل
      big('اقتربت من الفوز، تدرّب ثم حاول مجددًا', 'red');
      ui.final.innerHTML = `<b>حاول مرة أخرى 💪</b><span>راجع المجالات التي تحتاج إلى تدريب، ثم شدّ الحبل من جديد.</span>${stat}
        <div class="row">${opts.onPractice ? '<button type="button" class="c-btn gold" data-f="practice">التدريب على نقاط الضعف</button>' : ''}${opts.onExit ? '<button type="button" class="c-btn" data-f="exit">العودة إلى الخريطة</button>' : ''}<button type="button" class="c-btn" data-f="again">↻ أعد المشهد</button></div>`;
    }
    await new Promise((r) => setTimeout(r, instant ? 300 : 1800));
    ui.final.hidden = false;
    ui.final.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => { const f = b.dataset.f; if (f === 'again') restart(); else if (f === 'exit') opts.onExit && opts.onExit(); else if (f === 'practice') opts.onPractice && opts.onPractice(); }));
    replayBtn.hidden = false;
    if (opts.replay.onDone) opts.replay.onDone();
  }
  /** مكافأة الانتصار: مفتاح ذهبي يدور (للعرض فقط؛ المرحلة التالية يفتحها الخادم من النتيجة الرسمية) */
  function rewardKey() {
    const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 0xffd34d, emissive: 0xffb300, emissiveIntensity: 1.1, metalness: 0.8, roughness: 0.3 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.07, 8, 20), m); ring.position.y = 0.45; g.add(ring);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.8, 0.09), m); g.add(shaft);
    for (const y of [-0.3, -0.15]) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.09), m); t.position.set(0.12, y, 0); g.add(t); }
    g.position.copy(hero.root.position).add(new THREE.Vector3(0, 3, 0)); scene.add(g);
    const e = (dt) => { g.rotation.y += dt * 2.2; g.position.y = hero.root.position.y + 3 + Math.sin(time * 2) * 0.12; };
    effects.add(e); sparks(g.position, 0xffe082, 40, 2, 1.2, 1);
  }

  // ======================= علم سلطنة عُمان: يغرسه الطالب وسط الساحة بعد الفوز =======================
  let omanFlag = null;
  /** نسيج العلم: الشريط الأحمر الرأسي (وفيه الشعار الوطني بالأبيض) والأشرطة الأفقية الأبيض والأحمر والأخضر */
  function omanFlagTexture() {
    const W = 512, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d'), RED = '#db161b', GRN = '#008000';
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, W, H / 3);
    x.fillStyle = RED; x.fillRect(0, H / 3, W, H / 3);
    x.fillStyle = GRN; x.fillRect(0, (2 * H) / 3, W, H / 3);
    const band = W / 4; x.fillStyle = RED; x.fillRect(0, 0, band, H);
    // الشعار الوطني (مبسّط): سيفان متقاطعان، وفوقهما الخنجر في غمده، وحزام
    x.save(); x.translate(band / 2, H * 0.2); x.fillStyle = x.strokeStyle = '#ffffff'; x.lineCap = 'round';
    for (const s of [-1, 1]) { // السيفان
      x.save(); x.rotate(s * 0.62); x.lineWidth = 5.5;
      x.beginPath(); x.moveTo(0, -36); x.quadraticCurveTo(s * 7, 0, 0, 34); x.stroke();
      x.lineWidth = 4; x.beginPath(); x.moveTo(-8, -28); x.lineTo(8, -28); x.stroke();
      x.beginPath(); x.arc(0, -36, 3.6, 0, Math.PI * 2); x.fill(); x.restore();
    }
    x.lineWidth = 4.5; x.beginPath(); x.moveTo(-24, -8); x.quadraticCurveTo(0, -1, 24, -8); x.stroke(); // الحزام
    x.beginPath(); x.ellipse(0, -18, 6, 8, 0, 0, Math.PI * 2); x.fill(); // مقبض الخنجر
    x.fillRect(-7, -12, 14, 5);
    x.beginPath(); x.moveTo(-6, -7); x.lineTo(6, -7); x.quadraticCurveTo(7, 12, 18, 26); x.quadraticCurveTo(8, 30, 2, 18); x.quadraticCurveTo(-5, 8, -6, -7); x.fill(); // الغمد المعقوف
    x.restore();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }
  function buildOmanFlag() {
    const g = new THREE.Group(), POLE = 4.4, FW = 1.9, FH = 0.95;
    const metal = new THREE.MeshStandardMaterial({ color: 0xd9d9d9, metalness: 0.85, roughness: 0.3 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, POLE, 12), metal); pole.position.y = POLE / 2; pole.castShadow = !low; g.add(pole);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), new THREE.MeshStandardMaterial({ color: 0xffd34d, metalness: 0.9, roughness: 0.25, emissive: 0x6b4a00, emissiveIntensity: 0.4 }));
    tip.position.y = POLE + 0.08; g.add(tip);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.16, 16), new THREE.MeshStandardMaterial({ color: 0x8d6e4a, roughness: 0.9 })); base.position.y = 0.08; g.add(base);
    const geo = new THREE.PlaneGeometry(FW, FH, low ? 16 : 30, low ? 6 : 10); geo.translate(FW / 2, 0, 0); // طرف السارية عند x=0
    const rest = Float32Array.from(geo.attributes.position.array);
    const cloth = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: omanFlagTexture(), side: THREE.DoubleSide, roughness: 0.75 }));
    cloth.position.set(0.05, POLE - FH / 2 - 0.08, 0); cloth.castShadow = !low; g.add(cloth);
    let ph = 0;
    const wave = (dt) => { // رفرفة: موجة تزداد نحو الطرف الحر، مع هبّات ريح
      ph += dt;
      const a = geo.attributes.position.array, gust = 0.75 + 0.25 * Math.sin(ph * 0.7);
      for (let i = 0; i < a.length; i += 3) {
        const u = rest[i] / FW, y = rest[i + 1];
        a[i + 2] = Math.sin(rest[i] * 3.2 - ph * 6.5 + y * 0.8) * 0.27 * u * gust + Math.sin(rest[i] * 7 - ph * 11) * 0.045 * u;
        a[i] = rest[i] * (1 - 0.04 * u * gust); a[i + 1] = y - 0.06 * u * u * (1.1 - gust);
      }
      geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
    };
    effects.add(wave);
    return { g, cloth, wave, POLE };
  }
  function clearFlag() {
    if (!omanFlag) return;
    effects.delete(omanFlag.wave); scene.remove(omanFlag.g);
    omanFlag.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
    omanFlag = null;
  }
  /** بعد سقوط الوحش في الطين: يركض الطالب إلى وسط الساحة ويغرس علم عُمان فيرفرف، ثم يحتفل */
  async function plantFlag(tk, instant) {
    clearFlag();
    const spot = P.center.clone().setY(0);
    // الوحش يغوص كليًا في الطين حتى يُغرس العلم مكانه
    const my = monster.root.position.y;
    tween(instant ? 200 : 900, (k) => { monster.root.position.y = my - 3.5 * k; }).then(() => { monster.root.visible = false; });
    const f = buildOmanFlag(); omanFlag = f; f.g.position.copy(spot); scene.add(f.g);
    const dir = hero.root.position.clone().sub(spot).setY(0).normalize();
    const stand = spot.clone().addScaledVector(dir, 0.75);
    if (instant) { hero.root.position.copy(stand); faceTo(hero, spot); return; }
    f.g.visible = false;
    caption('اغرس علم عُمان في وسط الساحة! 🇴🇲', 'gold');
    orbitCam(spot.clone(), { r: 9, h: 3.4, speed: 0.22, look: 2.3, k: 2 });
    await runTo(hero, stand, { speed: 3.6 }); guard(tk);
    faceTo(hero, spot); hero.restart('OpenDoor');
    await wait(350, tk);
    // السارية تُغرس من الأعلى في الأرض، فيتطاير الغبار
    f.g.visible = true; f.cloth.scale.set(0.05, 1, 1);
    await tween(380, (k) => { f.g.position.y = 2.2 * (1 - k * k); }); guard(tk);
    A.fx.hit(); shake(0.2); puff(spot.clone().setY(0.1), 0xe8d0a0, low ? 10 : 22, 0.9); puff(spot.clone().setY(0.1), 0x5a3a1e, low ? 6 : 12, 0.7);
    // العلم ينفتح على السارية، وتتلألأ حوله الشرارات
    await tween(700, (k) => { f.cloth.scale.x = 0.05 + 0.95 * ease(k); }); guard(tk);
    A.fx.magic(); sparks(spot.clone().setY(f.POLE), 0xffe082, low ? 20 : 45, 2.2, 1.4, 1.2);
    await wait(300, tk);
  }

  // ======================= الخريطة: اختيار الباب =======================
  function mapIdle() {
    busy = false;
    const zoom = Math.max(court.width, 16);
    shot(new THREE.Vector3(0, 6.2, zoom * 0.95), new THREE.Vector3(0, 3.6, -11), 1.2);
    // مرور بطيء للكاميرا يُظهر القلعة
    let a = 0; const drift = (dt) => { if (busy) { effects.delete(drift); return; } a += dt * 0.12; cam.tPos.set(Math.sin(a) * 3.5, 6.2, zoom * 0.95 + Math.cos(a * 0.7) * 1); };
    effects.add(drift);
    A.startWind();
    // أزرار الأبواب أسفل الشاشة (للوحة المفاتيح والشاشات اللمسية وقارئات الشاشة)
    ui.gates.innerHTML = `<span>اختر بابًا:</span>${court.gates.map((g) => `<button type="button" class="c-gate ${g.state}" data-gate="${esc(g.key)}">${g.state === 'locked' ? '🔒 ' : g.chosen ? '⭐ ' : ''}باب ${esc(g.name)}</button>`).join('')}`;
    ui.gates.hidden = false;
    ui.gates.querySelectorAll('[data-gate]').forEach((b) => (b.onclick = () => chooseGate(b.dataset.gate)));
  }
  async function chooseGate(key) {
    if (busy) return; // لا يمكن اختيار باب آخر أثناء تشغيل المشهد
    const gate = court.gates.find((g) => g.key === key); if (!gate) return;
    A.unlock();
    if (gate.state === 'locked') {
      // الباب المقفل: لا يركض الطالب، ينظر إلى القفل وتظهر شروط الفتح
      busy = true;
      hero.root.visible = true; hero.root.position.set(gate.x * 0.6, 0, -6.5); faceTo(hero, gate.front); hero.play('LookAround');
      shot(new THREE.Vector3(gate.x + 3, 2.6, -3), new THREE.Vector3(gate.x, 2, gate.z), 2.4);
      A.fx.lock();
      tween(500, (k) => { gate.lockGrp.rotation.z = Math.sin(k * Math.PI * 4) * 0.08; });
      message(`🔒 <b>باب ${esc(gate.name)} مقفل</b><br>${esc(gate.reason || 'يُفتح عند استيفاء شروطه.')}`, 4200);
      await new Promise((r) => setTimeout(r, 3800));
      hero.root.visible = false; mapIdle();
      return;
    }
    busy = true;
    let r = { proceed: true };
    if (opts.onGate) { try { r = (await opts.onGate(key)) || { proceed: false }; } catch (e) { r = { proceed: false, message: e.message }; } }
    if (!r.proceed) { if (r.message) message(esc(r.message)); busy = false; return; }
    if (r.mode === 'replay' && r.replay) { opts.replay = r.replay; opts.mode = 'replay'; }
    gateNote = r.noEntry || ''; // فوز دون دخول: لا محاولات متبقية
    const tk = ++token;
    try { await journey(gate, tk); afterIntro(tk); } catch (e) { if (!(e instanceof Skip)) throw e; }
  }
  function afterIntro(tk) {
    if (tk !== token) return;
    if (opts.mode === 'replay') return battle(tk).catch((e) => { if (!(e instanceof Skip)) throw e; });
    // قبل الاختبار: لعبة شدّ الحبل، ومن يفوز يدخل إلى الأسئلة
    return gateBattle(tk).catch((e) => { if (!(e instanceof Skip)) throw e; });
  }

  // ---------- التخطي وإعادة المشهد ----------
  skipBtn.onclick = async () => {
    if (!gateObj) return; // لم يُختر باب بعد
    const tk = ++token; // يلغي التسلسل الجاري
    tweens.clear();
    ui.card.hidden = true; ui.cap.classList.remove('show');
    if (!battleReady) {
      await placeForBattle(tk, false);
      if (opts.mode === 'replay') { big('ابدأ شدّ الحبل!', 'gold'); battle(tk).catch((e) => { if (!(e instanceof Skip)) throw e; }); }
      else { big('ابدأ شدّ الحبل!', 'gold'); gateBattle(tk).catch((e) => { if (!(e instanceof Skip)) throw e; }); }
    } else if (opts.mode === 'replay') {
      if (pzWait) pzWait();
      finale(tk, true).catch((e) => { if (!(e instanceof Skip)) throw e; });
    }
  };
  function restart() { destroy(); mountCinema(host, { ...opts, autoGate: gateObj ? gateObj.key : opts.autoGate }); }
  replayBtn.onclick = restart;

  // ---------- النقر على الأبواب في المشهد ----------
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  const hits = court.gates.map((g) => g.hit);
  function pick(e) {
    const r = renderer.domElement.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    const h = ray.intersectObjects(hits, false)[0];
    return h ? h.object.userData.gate : null;
  }
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (busy || opts.mode === 'replay') return;
    const k = pick(e); renderer.domElement.style.cursor = k ? 'pointer' : '';
    court.gates.forEach((g) => { const on = g.key === k; g.label.scale.setScalar(on ? 1.12 : 1); });
  });
  renderer.domElement.addEventListener('click', (e) => { if (dragged) return; if (busy || opts.mode === 'replay') return; const k = pick(e); if (k) chooseGate(k); });
  // ---------- تدوير الكاميرا 360° ----------
  const cv = renderer.domElement; cv.style.touchAction = 'pan-y'; // السحب الأفقي يدير الكاميرا، والعمودي يمرّر الصفحة في الجوال
  const viewBtn = $('[data-a=view]');
  // ملء الشاشة: يكبر المشهد فتظهر الشخصيات والوحش وبطاقة المسألة معًا بوضوح
  const fullBtn = $('[data-a=full]');
  if (fullBtn) {
    const isFull = () => document.fullscreenElement === wrap || wrap.classList.contains('full');
    const sync = () => { fullBtn.textContent = isFull() ? '✕' : '⛶'; fullBtn.setAttribute('aria-label', isFull() ? 'الخروج من ملء الشاشة' : 'ملء الشاشة'); };
    fullBtn.onclick = async () => {
      if (isFull()) { if (document.fullscreenElement) await document.exitFullscreen().catch(() => {}); wrap.classList.remove('full'); }
      else if (wrap.requestFullscreen) { try { await wrap.requestFullscreen(); } catch { wrap.classList.add('full'); } }
      else wrap.classList.add('full');
      sync();
    };
    document.addEventListener('fullscreenchange', sync);
  }
  let drag = null, dragged = false;
  const showView = () => { viewBtn.hidden = Math.abs(userView.tYaw) < 0.02 && Math.abs(userView.tPitch) < 0.02 && Math.abs(userView.tZoom - 1) < 0.02; };
  cv.addEventListener('pointerdown', (e) => { if (e.button > 0) return; drag = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: 0 }; dragged = false; });
  cv.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
    if (drag.moved > 6) { dragged = true; cv.style.cursor = 'grabbing'; try { cv.setPointerCapture(e.pointerId); } catch { /* تجاهل */ } }
    if (!dragged) return;
    const w = cv.clientWidth || 800;
    userView.tYaw -= (dx / w) * Math.PI * 2; // سحب عرض المشهد كاملًا = دورة كاملة 360°
    if (e.pointerType === 'mouse') userView.tPitch = THREE.MathUtils.clamp(userView.tPitch + (dy / w) * 2.5, -0.9, 0.9);
    showView();
  });
  const endDrag = (e) => { if (drag && e.pointerId === drag.id) { drag = null; cv.style.cursor = ''; setTimeout(() => { dragged = false; }, 0); } };
  cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);
  cv.addEventListener('wheel', (e) => { if (viewBtn.hidden && !e.ctrlKey) return; /* قبل أن يدير الطالب الكاميرا: العجلة تمرّر الصفحة كالمعتاد */ e.preventDefault(); userView.tZoom = THREE.MathUtils.clamp(userView.tZoom * (e.deltaY > 0 ? 1.1 : 0.9), 0.45, 2.2); showView(); }, { passive: false });
  cv.addEventListener('dblclick', () => { userView.tYaw = 0; userView.tPitch = 0; userView.tZoom = 1; showView(); });
  viewBtn.addEventListener('click', () => { userView.tYaw = 0; userView.tPitch = 0; userView.tZoom = 1; showView(); });

  // ---------- البدء ----------
  if (opts.mode === 'replay') {
    // إعادة معركة منشورة: من البوابة مباشرة إلى المعركة
    const g = court.gates[0]; busy = true;
    const tk = ++token;
    (async () => { try { await journey(g, tk); afterIntro(tk); } catch (e) { if (!(e instanceof Skip)) throw e; } })();
  } else if (opts.autoGate) {
    mapIdle(); setTimeout(() => chooseGate(opts.autoGate), 400);
  } else mapIdle();

  function destroy() {
    alive = false; token++; cancelAnimationFrame(raf);
    document.removeEventListener('visibilitychange', onVis);
    if (pzWait) pzWait();
    ro.disconnect(); A.stopAll();
    tweens.clear(); effects.clear();
    renderer.dispose();
    scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    host.innerHTML = '';
  }
  return { destroy, chooseGate, skip: () => skipBtn.click() };
}
