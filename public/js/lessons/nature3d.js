// دروس العلوم التفاعلية (الدفعة الثانية): النبات وما يحتاجه، المغناطيس، الضوء والظل، الدورة المائية، حالات المادة
import { THREE, std, qs, clamp, lessonPage, dispose, textSprite, slider, bindSlider } from './kit.js';

const ground = (w, d, color = 0xd9b27c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, d), std(color, { roughness: 0.9 })); m.position.y = -0.15; m.receiveShadow = true; return m; };
const lerpC = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), clamp(t, 0, 1));
let _dot = null;
function dotTex() { if (_dot) return _dot; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); _dot = new THREE.CanvasTexture(c); return _dot; }
/** نظام جسيمات بسيط: مواضع وسرعات تُحدَّث في كل إطار */
function particles(n, color, size) {
  const pos = new Float32Array(n * 3), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size, map: dotTex(), transparent: true, depthWrite: false }));
  pts.frustumCulled = false; pts.userData.v = Array.from({ length: n }, () => new THREE.Vector3()); pts.userData.life = new Float32Array(n).fill(-1);
  return pts;
}

// ======================= ١) النبات وما يحتاجه للنمو =======================
function plant(stage, ui) {
  const { scene } = stage, g = new THREE.Group(); scene.add(g); g.add(ground(13, 6, 0xcbb38a));
  ui.view({ yaw: 0, pitch: 0.35, dist: 12 }, new THREE.Vector3(0, 1.6, 0));
  const pots = [{ name: 'أ', light: true, water: true }, { name: 'ب', light: false, water: true }, { name: 'ج', light: true, water: false }];
  const S = { day: 0, playing: false };
  pots.forEach((p, i) => {
    const x = (i - 1) * 4; p.g = new THREE.Group(); p.g.position.x = x; g.add(p.g);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.55, 1, 24), std(0xb5651d)); pot.position.y = 0.5; pot.castShadow = true; p.g.add(pot);
    const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.06, 24), std(0x4e342e)); soil.position.y = 0.98; p.g.add(soil); p.soil = soil;
    p.stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1, 10), std(0x2e7d32)); p.stem.geometry.translate(0, 0.5, 0); p.stem.position.y = 1; p.g.add(p.stem);
    p.leaves = [];
    for (let k = 0; k < 6; k++) { const lf = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 8), std(0x43a047)); lf.scale.set(1, 0.18, 0.5); lf.geometry.translate(0.28, 0, 0); const holder = new THREE.Group(); holder.add(lf); holder.rotation.y = k * 2.4; p.g.add(holder); p.leaves.push({ holder, lf }); }
    p.cover = new THREE.Mesh(new THREE.BoxGeometry(2.2, 4.4, 2.2), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, transparent: true, opacity: 0.55, depthWrite: false })); p.cover.position.y = 2.2; p.g.add(p.cover);
    p.lamp = new THREE.Group(); const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe066 })); p.lamp.add(bulb); const cone = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.6, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false })); cone.position.y = -1.3; p.lamp.add(cone); p.lamp.position.y = 4.6; p.g.add(p.lamp);
    p.drop = textSprite('💧 يُسقى', { size: 0.34, color: '#0e5a7a' }); p.drop.position.set(0, -0.2, 1.1); p.g.add(p.drop);
    p.lab = textSprite('النبتة ' + p.name, { size: 0.42 }); p.lab.position.set(0, 5.3, 0); p.g.add(p.lab);
  });
  const grow = (p, d) => {
    const t = d / 14, lt = p.light, wt = p.water;
    let h, thin = 1, col, droop = 0, leafS;
    if (wt && lt) { h = 0.25 + 2.3 * t; col = 0x2e9d3a; leafS = 0.35 + 0.65 * t; }
    else if (wt && !lt) { h = 0.25 + 3.2 * t; thin = 0.55; col = lerpC(0x7cb342, 0xf0e68c, (d - 2) / 6).getHex(); leafS = 0.3 + 0.25 * t; }
    else { const g3 = Math.min(d, 3) / 3; h = 0.25 + 0.55 * g3; droop = clamp((d - 3) / 5, 0, 1); col = lerpC(lt ? 0x43a047 : 0x9ccc65, 0x8d6e4a, (d - 4) / 6).getHex(); leafS = 0.35 + 0.15 * g3; }
    p.stem.scale.set(thin, h, thin); p.stem.rotation.z = droop * 0.9; p.stem.material.color.setHex(col);
    const top = new THREE.Vector3(0, h, 0).applyEuler(p.stem.rotation);
    p.leaves.forEach(({ holder, lf }, k) => {
      const f = (k + 1) / 7, vis = d >= k * 1.6 || k < 2; holder.visible = vis;
      holder.position.set(top.x * f, 1 + top.y * f, 0); lf.scale.set(leafS, 0.18 * leafS, 0.5 * leafS); lf.rotation.z = -0.3 - droop * 1.2; lf.material.color.setHex(col);
    });
    p.cover.visible = !lt; p.lamp.visible = lt; p.drop.visible = wt; p.soil.material.color.setHex(wt ? 0x4e342e : 0xa1887f);
    return { h, col, droop };
  };
  const update = () => {
    const r = pots.map((p) => ({ p, ...grow(p, S.day) }));
    const state = (x) => (x.p.water ? (x.p.light ? 'خضراء قوية' : 'صفراء شاحبة ضعيفة') : x.droop > 0.3 ? 'ذابلة' : 'بدأت تذبل');
    ui.info(`اليوم ${Math.round(S.day)}<br>${r.map((x) => `النبتة ${x.p.name}: ${Math.round(x.h * 10)} سم • ${state(x)}`).join('<br>')}`);
    ui.ctl.querySelectorAll('[data-t]').forEach((b) => { const [i, k] = b.dataset.t.split(','); const on = pots[+i][k]; b.textContent = k === 'light' ? (on ? '☀️ ضوء' : '🌑 ظلام') : on ? '💧 ماء' : '🚫 بلا ماء'; b.classList.toggle('primary', on); });
    if (S.day >= 13.9) ui.say('بعد أسبوعين: النبتة التي حصلت على الضوء والماء خضراء قوية. النبتة في الظلام أطول لكنها صفراء وضعيفة لأنها تبحث عن الضوء، فالأطول ليس الأفضل. والنبتة بلا ماء ذبلت. النبات يحتاج الضوء والماء والهواء لينمو جيدًا.');
  };
  ui.ctl.innerHTML = `<div class="row" style="gap:14px;flex-wrap:wrap">${pots.map((p, i) => `<span style="border:1px solid #e3d6bf;border-radius:10px;padding:4px 8px"><b>النبتة ${p.name}:</b> <button class="btn sm" data-t="${i},light"></button> <button class="btn sm" data-t="${i},water"></button></span>`).join('')}</div>
    <div style="margin-top:8px">${slider('الأيام', 0, 14, 0.1, 0, 'data-r="d"')} <button class="btn gold" data-r="play">▶ مرّت الأيام</button></div>
    <p class="small muted" style="margin:6px 0 0">🔬 تجربة عادلة: نغيّر شيئًا واحدًا فقط بين النبتة (أ) وكل نبتة أخرى، ونُبقي الباقي كما هو (نوع النبات، التربة، الأصيص).</p>`;
  const dIn = ui.ctl.querySelector('[data-r=d]');
  bindSlider(dIn, (v) => { S.day = v; update(); });
  ui.ctl.querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => { const [i, k] = b.dataset.t.split(','); pots[+i][k] = !pots[+i][k]; update(); }));
  ui.ctl.querySelector('[data-r=play]').onclick = () => { S.playing = !S.playing; if (S.playing && S.day >= 14) S.day = 0; };
  stage.onFrame.add((dt) => { if (!S.playing) return; S.day = Math.min(14, S.day + dt * 1.6); dIn.value = S.day.toFixed(1); dIn.parentElement.querySelector('output').textContent = Math.round(S.day); update(); if (S.day >= 14) S.playing = false; });
  update(); ui.say('ثلاث نبتات فول متماثلة: (أ) ضوء وماء، (ب) في الظلام مع الماء، (ج) في الضوء بلا ماء. اضغط «مرّت الأيام» وراقب، أو غيّر الظروف بنفسك.');
  return { destroy() { dispose(scene, g); } };
}

// ======================= ٢) المغناطيس =======================
const MAG_ITEMS = [
  { name: 'مشبك ورق', mag: true, why: 'مصنوع من الحديد' }, { name: 'مسمار حديد', mag: true, why: 'الحديد ينجذب للمغناطيس' }, { name: 'برغي فولاذ', mag: true, why: 'الفولاذ فيه حديد' },
  { name: 'ملعقة ألمنيوم', mag: false, why: 'الألمنيوم فلز لكنه لا ينجذب' }, { name: 'قطعة نحاس', mag: false, why: 'النحاس فلز لا ينجذب' }, { name: 'ممحاة', mag: false, why: 'المطاط لا ينجذب' }, { name: 'عود خشبي', mag: false, why: 'الخشب لا ينجذب' }, { name: 'كرة زجاجية', mag: false, why: 'الزجاج لا ينجذب' },
];
function magnetMesh() {
  const m = new THREE.Group();
  const n = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 0.6), std(0xd62828)); n.position.x = 0.6; n.castShadow = true; m.add(n);
  const s = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 0.6), std(0x1e6fd9)); s.position.x = -0.6; s.castShadow = true; m.add(s);
  const tn = textSprite('ش', { size: 0.4, bg: null, color: '#fff' }); tn.position.set(0.6, 0.45, 0); m.add(tn);
  const ts = textSprite('ج', { size: 0.4, bg: null, color: '#fff' }); ts.position.set(-0.6, 0.45, 0); m.add(ts);
  m.position.y = 0.25; return m;
}
function magnet(stage, ui, tab) {
  const { scene, tween } = stage, g = new THREE.Group(); scene.add(g); g.add(ground(14, 8, 0xe9dcc3));
  if (tab === 'attract') {
    ui.view({ yaw: 0, pitch: 0.8, dist: 12 });
    const mg = magnetMesh(); mg.position.set(-5, 0.25, -0.6); g.add(mg);
    const shapes = [() => new THREE.TorusGeometry(0.18, 0.04, 6, 14), () => new THREE.CylinderGeometry(0.04, 0.04, 0.8, 8), () => new THREE.CylinderGeometry(0.07, 0.07, 0.5, 8), () => new THREE.BoxGeometry(0.15, 0.05, 0.8), () => new THREE.CylinderGeometry(0.25, 0.25, 0.06, 18), () => new THREE.BoxGeometry(0.4, 0.2, 0.25), () => new THREE.CylinderGeometry(0.05, 0.05, 0.9, 8), () => new THREE.SphereGeometry(0.22, 16, 12)];
    const cols = [0xb0bec5, 0x78909c, 0x90a4ae, 0xe0e0e0, 0xc87533, 0xf28aa0, 0xa0703c, 0x9fd8f0];
    const items = MAG_ITEMS.map((it, i) => {
      const m = new THREE.Mesh(shapes[i](), std(cols[i], i < 5 ? { metalness: 0.4, roughness: 0.35 } : i === 7 ? { transparent: true, opacity: 0.6 } : {}));
      if (i === 1 || i === 2 || i === 6) m.rotation.z = Math.PI / 2; if (i === 0) m.rotation.x = Math.PI / 2;
      m.castShadow = true; m.userData.home = new THREE.Vector3(-4.9 + i * 1.4, 0.2, 1.6); m.position.copy(m.userData.home); g.add(m);
      const t = textSprite(it.name, { size: 0.26, bold: false }); t.position.set(m.userData.home.x, 0.75, 2.5); g.add(t);
      return { ...it, m, stuck: null };
    });
    let slot = 0;
    const S = { x: -5 };
    const refresh = () => {
      const got = items.filter((i) => i.stuck), not = items.filter((i) => !i.mag);
      ui.info(`انجذب: ${got.map((i) => i.name).join('، ') || '—'}<br><span style="color:#888">لا ينجذب: ${not.map((i) => i.name).join('، ')}</span>`);
    };
    stage.onFrame.add(() => {
      mg.position.x = S.x;
      for (const it of items) {
        if (it.stuck) { it.m.position.copy(mg.position).add(it.stuck); continue; }
        if (it.mag && !it.busy && Math.abs(it.m.position.x - mg.position.x) < 1.6) {
          it.busy = true; const k = slot++, off = new THREE.Vector3((k % 2 ? -1 : 1) * (1.25 + Math.floor(k / 2) * 0.25), 0.05, 0.15 * (k % 3));
          const from = it.m.position.clone();
          tween(350, (e) => { it.m.position.lerpVectors(from, mg.position.clone().add(off), e); }).then(() => { it.stuck = off; refresh(); ui.say(`طار «${it.name}» والتصق بالمغناطيس: ${it.why}.`); });
        }
      }
    });
    ui.ctl.innerHTML = `${slider('حرّك المغناطيس', -5, 5.5, 0.05, -5, 'data-r="x"')} <button class="btn gold" data-r="sweep">🧲 مرّر المغناطيس فوق الأشياء</button> <button class="btn" data-r="reset">↩️ أعد الأشياء</button>`;
    const inp = ui.ctl.querySelector('[data-r=x]'); bindSlider(inp, (v) => { S.x = v; });
    ui.ctl.querySelector('[data-r=sweep]').onclick = async () => { const from = S.x; await tween(3500, (e) => { S.x = from + (5.5 - from) * e; inp.value = S.x; }); ui.say('انجذبت الأشياء المصنوعة من الحديد أو الفولاذ فقط. ليس كل فلز ينجذب: الألمنيوم والنحاس لا ينجذبان.'); };
    ui.ctl.querySelector('[data-r=reset]').onclick = () => { slot = 0; S.x = -5; inp.value = -5; items.forEach((it) => { it.stuck = null; it.busy = false; it.m.position.copy(it.m.userData.home); }); refresh(); ui.say('أعدنا الأشياء إلى أماكنها.'); };
    refresh(); ui.say('مرّر المغناطيس فوق الأشياء: أيها ينجذب وأيها لا ينجذب؟');
  }
  if (tab === 'poles') {
    ui.view({ yaw: 0, pitch: 0.7, dist: 10 });
    const A = magnetMesh(); A.position.set(-1.6, 0.25, 0); g.add(A);
    const B = magnetMesh(); g.add(B);
    const S = { x: 2.4, flip: false, v: 0 };
    ui.ctl.innerHTML = `${slider('المسافة بين المغناطيسين', 0, 3.5, 0.02, 2.4, 'data-r="x"')} <button class="btn gold" data-r="flip">🔄 اقلب المغناطيس الثاني</button>`;
    const inp = ui.ctl.querySelector('[data-r=x]'); bindSlider(inp, (v) => { S.x = v; S.v = 0; });
    const facing = () => (S.flip ? 'ش' : 'ج'); // القطب الأيسر للمغناطيس الثاني يواجه القطب الشمالي للأول
    const describe = () => { const same = facing() === 'ش'; ui.info(`القطبان المتقابلان: ش و ${facing()}<br><b>${same ? 'متشابهان ← يتنافران ↔️' : 'مختلفان ← يتجاذبان 🤝'}</b>`); ui.say(same ? 'الأقطاب المتشابهة تتنافر: قرّب المغناطيسين فيدفع أحدهما الآخر بعيدًا.' : 'الأقطاب المختلفة تتجاذب: قرّب المغناطيسين فيلتصقان.'); };
    ui.ctl.querySelector('[data-r=flip]').onclick = () => { S.flip = !S.flip; tween(400, (e) => { B.rotation.y = (S.flip ? e : 1 - e) * Math.PI; }); describe(); };
    stage.onFrame.add((dt) => {
      const same = facing() === 'ش';
      if (S.x < 1.3) { const f = (1.3 - S.x) * 5 * dt + dt * 0.4; S.x = same ? Math.min(3.5, S.x + f) : Math.max(0, S.x - f * 1.4); inp.value = S.x; }
      B.position.set(A.position.x + 2.4 + S.x, 0.25, 0);
    });
    describe();
  }
  if (tab === 'field') {
    ui.view({ yaw: 0, pitch: 1.2, dist: 11 });
    const mg = magnetMesh(); mg.position.set(0, 0.25, 0); g.add(mg);
    const N = new THREE.Vector2(1.1, 0), Sp = new THREE.Vector2(-1.1, 0);
    const field = (p) => { const a = p.clone().sub(N), b = p.clone().sub(Sp); const fa = a.multiplyScalar(1 / Math.pow(a.length(), 3)), fb = b.multiplyScalar(1 / Math.pow(b.length(), 3)); return fa.sub(fb); };
    const lines = new THREE.Group(); g.add(lines);
    for (let k = 0; k < 14; k++) {
      const ang = -Math.PI * 0.85 + (k / 13) * Math.PI * 1.7, p = N.clone().add(new THREE.Vector2(Math.cos(ang), Math.sin(ang)).multiplyScalar(0.25)), pts = [];
      for (let s = 0; s < 900; s++) { pts.push(new THREE.Vector3(p.x, 0.06, p.y)); const f = field(p).normalize().multiplyScalar(0.05); p.add(f); if (p.distanceTo(Sp) < 0.2 || Math.abs(p.x) > 6.5 || Math.abs(p.y) > 3.8) break; }
      lines.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x5c6bc0 })));
    }
    // بوصلات صغيرة تشير في اتجاه المجال
    const arrows = [];
    for (let x = -5.5; x <= 5.5; x += 1.4) for (let z = -3; z <= 3; z += 1.5) { if (Math.abs(z) < 0.8 && Math.abs(x) < 1.9) continue; const c = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.4, 8), std(0xd62828)); c.position.set(x, 0.15, z); g.add(c); arrows.push(c); const f = field(new THREE.Vector2(x, z)); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(f.x, 0, f.y).normalize()); }
    ui.info('خطوط المجال المغناطيسي تخرج من القطب الشمالي (ش) وتدخل في القطب الجنوبي (ج)');
    ui.say('برادة الحديد أو البوصلات الصغيرة حول المغناطيس تصطف على هذه الخطوط. المجال أقوى قرب القطبين حيث تتقارب الخطوط.');
  }
  return { destroy() { dispose(scene, g); } };
}

// ======================= ٣) الضوء والظل =======================
function shadow(stage, ui, tab) {
  const { scene, tween } = stage, g = new THREE.Group(); scene.add(g);
  const sun = stage.sun, sunPos0 = sun.position.clone(), sunI0 = sun.intensity;
  if (tab === 'sun') {
    ui.view({ yaw: 0.5, pitch: 0.75, dist: 14 });
    g.add(ground(16, 16, 0xe6d3a8));
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2, 12), std(0x6d4c41)); stick.position.y = 1; stick.castShadow = true; g.add(stick);
    const dirs = [['شرق', 7, 0], ['غرب', -7, 0], ['شمال', 0, -7], ['جنوب', 0, 7]];
    dirs.forEach(([t, x, z]) => { const s = textSprite(t, { size: 0.5 }); s.position.set(x, 0.4, z); g.add(s); });
    const sunBall = new THREE.Mesh(new THREE.SphereGeometry(0.45, 20, 14), new THREE.MeshBasicMaterial({ color: 0xffc83d })); g.add(sunBall);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: 0xd62828 })); g.add(tip);
    const lenLab = textSprite('', { size: 0.4, color: '#d62828' }); g.add(lenLab);
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.14), new THREE.MeshBasicMaterial({ color: 0x3b2a1a, transparent: true, opacity: 0.55, depthWrite: false })); shade.rotation.x = -Math.PI / 2; shade.geometry.translate(0.5, 0, 0); shade.position.y = 0.012; g.add(shade);
    const S = { h: 8, month: 'winter' };
    const set = () => {
      const t = (S.h - 6) / 12, maxAlt = S.month === 'winter' ? 43 : 88, alt = Math.max(2, Math.sin(Math.PI * t) * maxAlt) * Math.PI / 180;
      const az = Math.PI * t; // من الشرق (٦ صباحًا) عبر الجنوب إلى الغرب (٦ مساءً)
      const dir = new THREE.Vector3(Math.cos(az) * Math.cos(alt), Math.sin(alt), Math.sin(az) * Math.cos(alt) * (S.month === 'winter' ? 1 : 0.15));
      sun.position.copy(dir).multiplyScalar(20); sun.target.position.set(0, 0, 0); sun.intensity = 2.4; sunBall.position.copy(dir).multiplyScalar(6.5);
      const L = 2 / Math.tan(alt), sd = new THREE.Vector3(-dir.x, 0, -dir.z).normalize();
      tip.position.copy(sd).multiplyScalar(L).setY(0.05); shade.scale.x = L; shade.rotation.z = Math.atan2(-sd.z, sd.x); lenLab.position.copy(sd).multiplyScalar(L / 2).setY(0.6); lenLab.setText(`${(L * 50).toFixed(0)} سم`);
      const side = Math.abs(sd.x) > Math.abs(sd.z) ? (sd.x > 0 ? 'الشرق' : 'الغرب') : sd.z > 0 ? 'الجنوب' : 'الشمال';
      const hh = Math.floor(S.h), mm = Math.round((S.h % 1) * 60);
      ui.info(`الساعة ${hh}:${String(mm).padStart(2, '0')} • ارتفاع الشمس ${Math.round(alt * 180 / Math.PI)}°<br>طول الظل ≈ ${(L * 50).toFixed(0)} سم (العصا 100 سم) • يتجه نحو ${side}`);
      ui.say(S.h < 10 ? 'في الصباح الشمس منخفضة في الشرق، فيكون الظل طويلًا ويتجه نحو الغرب.' : S.h <= 14 ? 'قرب الظهر تكون الشمس في أعلى موضع لها، فيكون الظل في أقصر طول له.' : 'في المساء تنخفض الشمس في الغرب، فيطول الظل ويتجه نحو الشرق.');
    };
    ui.ctl.innerHTML = `${slider('الساعة', 6.5, 17.5, 0.05, S.h, 'data-r="h"')} <button class="btn gold" data-r="day">▶ يوم كامل</button>
      <span style="margin-inline-start:10px"><button class="btn sm primary" data-m="winter">❄️ يناير</button><button class="btn sm" data-m="summer">☀️ يونيو</button></span>`;
    const inp = ui.ctl.querySelector('[data-r=h]'); bindSlider(inp, (v) => { S.h = v; set(); });
    ui.ctl.querySelector('[data-r=day]').onclick = () => tween(7000, (e) => { inp.value = 6.5 + 11 * e; inp.oninput(); });
    ui.ctl.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => { S.month = b.dataset.m; ui.ctl.querySelectorAll('[data-m]').forEach((x) => x.classList.toggle('primary', x === b)); set(); }));
  }
  if (tab === 'torch') {
    ui.view({ yaw: 0.85, pitch: 0.35, dist: 12 }, new THREE.Vector3(0, 1.5, 0));
    scene.background = new THREE.Color(0x2a2a35); sun.intensity = 0.15;
    g.add(ground(14, 8, 0x8d8a83));
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 5, 8), std(0xf5f5f5)); wall.position.set(-4, 2.5, 0); wall.receiveShadow = true; g.add(wall);
    const objs = {
      book: new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.6, 1.1), std(0x1e6fd9)),
      glass: new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.6, 1.1), new THREE.MeshStandardMaterial({ color: 0xbfe9ff, transparent: true, opacity: 0.25, roughness: 0.05 })),
      paper: new THREE.Mesh(new THREE.BoxGeometry(0.02, 1.6, 1.1), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 })),
    };
    Object.values(objs).forEach((o) => { o.position.set(-1, 1.1, 0); g.add(o); });
    const torch = new THREE.Group(); const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 0.9, 16), std(0x333333)); body.rotation.z = Math.PI / 2; torch.add(body); g.add(torch);
    const spot = new THREE.SpotLight(0xfff4d6, 60, 20, 0.55, 0.3, 1.2); spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); torch.add(spot); spot.position.set(-0.5, 0, 0); const tgt = new THREE.Object3D(); g.add(tgt); spot.target = tgt;
    const S = { d: 3, obj: 'book' };
    const set = () => {
      torch.position.set(-1 + S.d, 1.1, 0); tgt.position.set(-4, 1.1, 0);
      Object.entries(objs).forEach(([k, o]) => { o.visible = k === S.obj; o.castShadow = k === 'book' || k === 'paper'; });
      objs.paper.material.opacity = 0.7;
      const size = (1.6 * (S.d + 3)) / S.d;
      ui.info(S.obj === 'glass' ? 'الزجاج الشفاف: يمر الضوء خلاله فلا يتكوّن ظل واضح' : `بُعد المصباح عن الجسم ${S.d.toFixed(1)} م • ارتفاع الظل على الجدار ≈ ${size.toFixed(1)} م`);
      ui.say(S.obj === 'book' ? 'الكتاب معتم: يحجب الضوء فيتكوّن خلفه ظل. قرّب المصباح من الجسم فيكبر الظل، وأبعده فيصغر.' : S.obj === 'paper' ? 'الورق شبه شفاف: يمر بعض الضوء خلاله فيتكوّن ظل باهت.' : 'الزجاج شفاف: يمر الضوء خلاله تقريبًا كله.');
    };
    ui.ctl.innerHTML = `${slider('بُعد المصباح عن الجسم', 0.8, 5, 0.05, S.d, 'data-r="d"')}
      <div class="row" style="gap:6px;margin-top:6px"><b>الجسم:</b><button class="btn sm primary" data-o="book">📘 كتاب (معتم)</button><button class="btn sm" data-o="paper">📄 ورقة (شبه شفافة)</button><button class="btn sm" data-o="glass">🪟 زجاج (شفاف)</button></div>`;
    bindSlider(ui.ctl.querySelector('[data-r=d]'), (v) => { S.d = v; set(); });
    ui.ctl.querySelectorAll('[data-o]').forEach((b) => (b.onclick = () => { S.obj = b.dataset.o; ui.ctl.querySelectorAll('[data-o]').forEach((x) => x.classList.toggle('primary', x === b)); set(); }));
    // الظل الباهت للورقة: ضوء إضافي ضعيف يمر خلفها
    const leak = new THREE.PointLight(0xfff4d6, 0, 6); leak.position.set(-2, 1.1, 0); g.add(leak);
    stage.onFrame.add(() => { leak.intensity = S.obj === 'paper' ? 3 : 0; });
  }
  return { destroy() { dispose(scene, g); sun.position.copy(sunPos0); sun.intensity = sunI0; scene.background = new THREE.Color(0xf4ecdc); } };
}

// ======================= ٤) الدورة المائية =======================
function waterCycle(stage, ui) {
  const { scene } = stage, g = new THREE.Group(); scene.add(g);
  ui.view({ yaw: 0.1, pitch: 0.3, dist: 17 }, new THREE.Vector3(0, 2.5, 0));
  scene.background = new THREE.Color(0xbfe3f7);
  const sea = new THREE.Mesh(new THREE.BoxGeometry(8, 0.4, 8), new THREE.MeshStandardMaterial({ color: 0x1e88e5, roughness: 0.2, metalness: 0.1 })); sea.position.set(-4, -0.2, 0); g.add(sea);
  const land = new THREE.Mesh(new THREE.BoxGeometry(8, 0.6, 8), std(0x7cb342)); land.position.set(4, -0.1, 0); g.add(land);
  const mount = new THREE.Mesh(new THREE.ConeGeometry(2.4, 4, 7), std(0x8d6e63)); mount.position.set(5, 2, -1.5); mount.castShadow = true; g.add(mount);
  const snow = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.4, 7), std(0xffffff)); snow.position.set(5, 3.4, -1.5); g.add(snow);
  const sunB = new THREE.Mesh(new THREE.SphereGeometry(0.8, 20, 14), new THREE.MeshBasicMaterial({ color: 0xffc83d })); sunB.position.set(-6, 7, -3); g.add(sunB);
  // النهر من الجبل إلى البحر
  const riverCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(4.6, 0.25, -0.5), new THREE.Vector3(3.2, 0.22, 0.8), new THREE.Vector3(1.5, 0.22, 0.4), new THREE.Vector3(0, 0.15, 1)]);
  const river = new THREE.Mesh(new THREE.TubeGeometry(riverCurve, 40, 0.18, 6), new THREE.MeshStandardMaterial({ color: 0x42a5f5 })); g.add(river);
  const cloud = new THREE.Group(); [[0, 0, 0, 0.9], [0.9, 0.1, 0, 0.7], [-0.9, 0.05, 0.1, 0.75], [0.3, 0.5, 0, 0.7], [-0.4, 0.45, 0.1, 0.6]].forEach(([x, y, z, r]) => { const s = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), std(0xffffff)); s.position.set(x, y, z); cloud.add(s); }); cloud.position.set(-2, 5.4, 0); g.add(cloud);
  const vapor = particles(120, 0xffffff, 0.28), rain = particles(160, 0x1565c0, 0.16), flow = particles(40, 0xe3f2fd, 0.2); g.add(vapor, rain, flow);
  const labels = { evap: textSprite('التبخر', { size: 0.5 }), cond: textSprite('التكاثف', { size: 0.5 }), rain: textSprite('الهطول', { size: 0.5 }), coll: textSprite('الجريان والتجمع', { size: 0.5 }) };
  labels.evap.position.set(-4, 2.6, 1.5); labels.cond.position.set(-0.5, 7, 0); labels.rain.position.set(4.6, 4.6, 1.2); labels.coll.position.set(1.8, 1.2, 2); Object.values(labels).forEach((l) => g.add(l));
  const S = { heat: 0.7, step: 'all', cloud: 0.4, t: 0 };
  const TXT = {
    evap: 'التبخر: تُسخّن الشمس ماء البحر فيتحول إلى بخار ماء غير مرئي يصعد في الهواء.',
    cond: 'التكاثف: يبرد بخار الماء في الأعلى فيتحول إلى قطرات صغيرة جدًا تتجمع فتكوّن السحب.',
    rain: 'الهطول: تكبر القطرات وتثقل فتسقط مطرًا (أو ثلجًا في الأماكن الباردة).',
    coll: 'الجريان والتجمع: يجري ماء المطر في الأودية والأنهار ويعود إلى البحر، وبعضه يتسرب إلى باطن الأرض.',
    all: 'الدورة المائية: يتبخر الماء ثم يتكاثف سحبًا ثم يهطل مطرًا ثم يجري عائدًا إلى البحر، وتتكرر الدورة باستمرار بفعل حرارة الشمس.',
  };
  const on = (k) => S.step === 'all' || S.step === k;
  stage.onFrame.add((dt, time) => {
    S.t += dt;
    const vp = vapor.geometry.attributes.position.array, vl = vapor.userData.life;
    for (let i = 0; i < vl.length; i++) {
      if (vl[i] < 0) { if ((on('evap') || S.step === 'cond') && Math.random() < S.heat * dt * 3) { vl[i] = 0; vp.set([-7 + Math.random() * 6, 0.1, -3 + Math.random() * 6], i * 3); } else { vp[i * 3 + 1] = -50; continue; } }
      vl[i] += dt; vp[i * 3 + 1] += dt * (0.9 + S.heat); vp[i * 3] += dt * 0.25 * (cloud.position.x - vp[i * 3]);
      if (vp[i * 3 + 1] > 5) { vl[i] = -1; vp[i * 3 + 1] = -50; S.cloud = Math.min(1.6, S.cloud + 0.01); }
    }
    vapor.geometry.attributes.position.needsUpdate = true; vapor.material.opacity = 0.75;
    // السحابة تتحرك نحو الجبل وتكبر
    const goal = on('rain') && S.cloud > 0.9 ? 4.6 : -1.5; cloud.position.x += (goal - cloud.position.x) * dt * 0.4; cloud.scale.setScalar(0.6 + S.cloud * 0.5);
    const raining = on('rain') && S.cloud > 0.8 && cloud.position.x > 3;
    const rp = rain.geometry.attributes.position.array, rl = rain.userData.life;
    for (let i = 0; i < rl.length; i++) {
      if (rl[i] < 0) { if (raining && Math.random() < dt * 6) { rl[i] = 0; rp.set([cloud.position.x - 1.2 + Math.random() * 2.4, cloud.position.y - 0.5, -1.2 + Math.random() * 2.4], i * 3); } else { rp[i * 3 + 1] = -50; continue; } }
      rp[i * 3 + 1] -= dt * 7; if (rp[i * 3 + 1] < 0.3) { rl[i] = -1; rp[i * 3 + 1] = -50; S.cloud = Math.max(0.3, S.cloud - 0.004); }
    }
    rain.geometry.attributes.position.needsUpdate = true;
    const fp = flow.geometry.attributes.position.array;
    for (let i = 0; i < 40; i++) { const u = ((((i / 40) + S.t * 0.15) % 1) + 1) % 1; if (!Number.isFinite(u)) continue; const p = riverCurve.getPoint(u); fp.set([p.x, on('coll') || S.step === 'rain' ? p.y + 0.2 : -50, p.z], i * 3); }
    flow.geometry.attributes.position.needsUpdate = true;
    Object.entries(labels).forEach(([k, l]) => { l.material.opacity = on(k) ? 1 : 0.25; });
  });
  ui.ctl.innerHTML = `<div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn sm primary" data-s="all">🔁 الدورة كاملة</button><button class="btn sm" data-s="evap">١) التبخر</button><button class="btn sm" data-s="cond">٢) التكاثف</button><button class="btn sm" data-s="rain">٣) الهطول</button><button class="btn sm" data-s="coll">٤) الجريان والتجمع</button></div>
    <div style="margin-top:6px">${slider('حرارة الشمس', 0.1, 1.5, 0.05, S.heat, 'data-r="heat"')}</div>`;
  ui.ctl.querySelectorAll('[data-s]').forEach((b) => (b.onclick = () => { S.step = b.dataset.s; if (S.step === 'rain') S.cloud = Math.max(S.cloud, 1.2); ui.ctl.querySelectorAll('[data-s]').forEach((x) => x.classList.toggle('primary', x === b)); ui.say(TXT[S.step]); ui.info(`<b>${{ all: 'الدورة المائية', evap: 'التبخر', cond: 'التكاثف', rain: 'الهطول', coll: 'الجريان والتجمع' }[S.step]}</b>`); }));
  bindSlider(ui.ctl.querySelector('[data-r=heat]'), (v) => { S.heat = v; if (S.step === 'all' || S.step === 'evap') ui.say(v > 1 ? 'الشمس حارة جدًا: يزداد التبخر فتتكوّن السحب أسرع.' : v < 0.4 ? 'حرارة قليلة: يقل التبخر.' : TXT[S.step]); });
  ui.say(TXT.all); ui.info('<b>الدورة المائية</b>');
  return { destroy() { dispose(scene, g); scene.background = new THREE.Color(0xf4ecdc); } };
}

// ======================= ٥) حالات المادة =======================
function matter(stage, ui) {
  const { scene } = stage, g = new THREE.Group(); scene.add(g); g.add(ground(14, 7, 0xe9dcc3));
  ui.view({ yaw: 0, pitch: 0.3, dist: 12 }, new THREE.Vector3(0, 1.8, 0));
  // الكأس
  const beaker = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 2.8, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false })); beaker.position.set(-3, 1.4, 0); g.add(beaker);
  const water = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 1, 32), new THREE.MeshStandardMaterial({ color: 0x4fc3f7, transparent: true, opacity: 0.7 })); water.geometry.translate(0, 0.5, 0); water.position.set(-3, 0.02, 0); g.add(water);
  const ice = new THREE.Group(); [[-0.4, 0.35, 0.2], [0.45, 0.35, -0.2], [0, 0.95, 0]].forEach(([x, y, z]) => { const c = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), new THREE.MeshStandardMaterial({ color: 0xe1f5fe, transparent: true, opacity: 0.85, roughness: 0.1 })); c.position.set(x, y, z); ice.add(c); }); ice.position.set(-3, 0, 0); g.add(ice);
  const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1, 0.3, 24), std(0x37474f)); burner.position.set(-3, -0.05, 0); g.add(burner);
  const bubbles = particles(60, 0xffffff, 0.16), steam = particles(80, 0xffffff, 0.45); g.add(bubbles, steam);
  // الترمومتر
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.6, 12), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 })); tube.position.set(-0.6, 1.9, 0); g.add(tube);
  const merc = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1, 10), std(0xd62828)); merc.geometry.translate(0, 0.5, 0); merc.position.set(-0.6, 0.1, 0); g.add(merc);
  const tLab = textSprite('', { size: 0.42, color: '#d62828' }); tLab.position.set(-0.6, 4.1, 0); g.add(tLab);
  // صندوق الجزيئات
  const boxS = 3, box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(boxS, boxS, boxS)), new THREE.LineBasicMaterial({ color: 0x37474f })); box.position.set(3, boxS / 2, 0); g.add(box);
  const boxLab = textSprite('الجزيئات (مكبّرة)', { size: 0.36 }); boxLab.position.set(3, boxS + 0.5, 0); g.add(boxLab);
  const mols = []; const molGeo = new THREE.SphereGeometry(0.17, 14, 10), molMat = std(0x1e88e5, { roughness: 0.3 });
  for (let i = 0; i < 27; i++) { const m = new THREE.Mesh(molGeo, molMat); const lx = (i % 3) - 1, ly = Math.floor(i / 9), lz = (Math.floor(i / 3) % 3) - 1; m.userData.lat = new THREE.Vector3(lx * 0.42, 0.25 + ly * 0.42, lz * 0.42); m.userData.v = new THREE.Vector3().randomDirection(); m.position.copy(m.userData.lat); box.add(m); mols.push(m); }
  const S = { T: -10, prev: -10, melt: 0, last: '' };
  const state = () => (S.T < 0 ? 'صلبة' : S.T < 100 ? 'سائلة' : 'غازية');
  stage.onFrame.add((dt) => {
    const st = state(); S.melt += ((S.T >= 0 ? 1 : 0) - S.melt) * Math.min(1, dt * 1.2);
    ice.scale.setScalar(Math.max(0.001, 1 - S.melt)); ice.visible = S.melt < 0.98; water.scale.y = 0.15 + S.melt * 1.05; water.visible = S.melt > 0.02;
    const half = boxS / 2 - 0.18;
    for (const m of mols) {
      const p = m.position, v = m.userData.v;
      if (st === 'صلبة') { const amp = 0.02 + (S.T + 20) * 0.002; p.lerp(m.userData.lat.clone().add(new THREE.Vector3((Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp)).sub(new THREE.Vector3(0, half - 0.25, 0)), 0.3); }
      else {
        const speed = st === 'سائلة' ? 0.6 + S.T * 0.006 : 2.5 + (S.T - 100) * 0.03;
        if (st === 'سائلة') v.y -= dt * 2.5;
        p.addScaledVector(v, dt * speed);
        for (const k of ['x', 'y', 'z']) { const lim = k === 'y' && st === 'سائلة' ? [-half, -half + 1.25] : [-half, half]; if (p[k] < lim[0]) { p[k] = lim[0]; v[k] = Math.abs(v[k]); } if (p[k] > lim[1]) { p[k] = lim[1]; v[k] = -Math.abs(v[k]); } }
        if (Math.random() < dt * 2) v.add(new THREE.Vector3().randomDirection().multiplyScalar(0.5)).normalize();
      }
    }
    const boiling = S.T >= 100, bp = bubbles.geometry.attributes.position.array, bl = bubbles.userData.life;
    for (let i = 0; i < bl.length; i++) { if (bl[i] < 0) { if (S.T > 80 && Math.random() < dt * (S.T - 80) * 0.3) { bl[i] = 0; bp.set([-3 + (Math.random() - 0.5) * 1.8, 0.1, (Math.random() - 0.5) * 1.8], i * 3); } else { bp[i * 3 + 1] = -50; continue; } } bp[i * 3 + 1] += dt * 1.5; if (bp[i * 3 + 1] > water.scale.y) { bl[i] = -1; bp[i * 3 + 1] = -50; } }
    bubbles.geometry.attributes.position.needsUpdate = true;
    const sp = steam.geometry.attributes.position.array, sl = steam.userData.life;
    for (let i = 0; i < sl.length; i++) { if (sl[i] < 0) { if (boiling && Math.random() < dt * 4) { sl[i] = 0; sp.set([-3 + (Math.random() - 0.5) * 1.6, 1.4, (Math.random() - 0.5) * 1.6], i * 3); } else { sp[i * 3 + 1] = -50; continue; } } sl[i] += dt; sp[i * 3 + 1] += dt * 1.2; sp[i * 3] += Math.sin(sl[i] * 3 + i) * dt * 0.3; if (sl[i] > 3) { sl[i] = -1; sp[i * 3 + 1] = -50; } }
    steam.geometry.attributes.position.needsUpdate = true; steam.material.opacity = 0.55;
    merc.scale.y = clamp((S.T + 20) / 140, 0.02, 1) * 3.4;
  });
  const update = () => {
    const st = state(); tLab.setText(`${Math.round(S.T)}°س`);
    molMat.color.setHex(st === 'صلبة' ? 0x90caf9 : st === 'سائلة' ? 0x1e88e5 : 0xb39ddb);
    ui.info(`درجة الحرارة: ${Math.round(S.T)}°س<br>حالة الماء: <span style="font-size:1.2em">${st}</span>`);
    let msg = '';
    const up = S.T > S.prev;
    if ((S.prev < 100) !== (S.T < 100)) msg = up ? 'الغليان عند 100°س: يتحول الماء إلى بخار (غاز) بسرعة، وتظهر الفقاعات.' : 'التكاثف: يبرد بخار الماء فيعود ماءً سائلًا.';
    else if ((S.prev < 0) !== (S.T < 0)) msg = up ? 'الانصهار عند 0°س: يتحول الجليد (صلب) إلى ماء (سائل) عند تسخينه.' : 'التجمد عند 0°س: يتحول الماء (سائل) إلى جليد (صلب) عند تبريده.';
    else if ((S.prev < 100) !== (S.T < 100)) msg = up ? 'الغليان عند 100°س: يتحول الماء إلى بخار (غاز) بسرعة، وتظهر الفقاعات.' : 'التكاثف: يبرد بخار الماء فيعود ماءً سائلًا.';
    else msg = st === 'صلبة' ? 'في الحالة الصلبة: الجزيئات متراصة في أماكنها وتهتز فقط، فللجليد شكل ثابت.' : st === 'سائلة' ? 'في الحالة السائلة: الجزيئات متقاربة لكنها تنزلق فوق بعضها، فيأخذ الماء شكل الإناء.' : 'في الحالة الغازية: الجزيئات متباعدة وسريعة جدًا وتملأ الحيز كله.';
    if (msg !== S.last) { ui.say(msg); S.last = msg; }
    S.prev = S.T;
  };
  ui.ctl.innerHTML = `${slider('درجة الحرارة (°س)', -20, 120, 1, S.T, 'data-r="t"')}
    <div class="row" style="gap:6px;margin-top:6px"><button class="btn sm" data-t="-10">❄️ جليد −10°</button><button class="btn sm" data-t="25">💧 ماء 25°</button><button class="btn sm" data-t="110">♨️ بخار 110°</button></div>`;
  const inp = ui.ctl.querySelector('[data-r=t]'); bindSlider(inp, (v) => { S.T = v; update(); });
  ui.ctl.querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => { inp.value = b.dataset.t; inp.oninput(); }));
  return { destroy() { dispose(scene, g); } };
}

// ======================= ٦) طبقات الأرض ومصائد النفط والغاز =======================
function rocks(stage, ui, tab) {
  const { scene, tween } = stage, g = new THREE.Group(); scene.add(g);
  const D = 6, X0 = -6, X1 = 6;
  /** كتلة طبقة بين منحنيين (من مقطع جانبي ممدود في العمق) */
  const slab = (top, bot, color, o = {}) => {
    const pts = [];
    for (let x = X0; x <= X1 + 1e-6; x += 0.2) { const t = top(x), b = bot(x); if (t > b + 0.005) pts.push([x, t, b]); }
    if (pts.length < 2) return null;
    const sh = new THREE.Shape(); pts.forEach(([x, t], i) => (i ? sh.lineTo(x, t) : sh.moveTo(x, t))); for (let i = pts.length - 1; i >= 0; i--) sh.lineTo(pts[i][0], pts[i][2]);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: D, bevelEnabled: false, curveSegments: 1 }); geo.translate(0, 0, -D / 2);
    const m = new THREE.Mesh(geo, std(color, { roughness: 0.9, ...o })); m.castShadow = true; m.receiveShadow = true; return m;
  };
  const sub = new THREE.Group(); g.add(sub);
  const clear = () => { while (sub.children.length) dispose(sub, sub.children[0]); };
  const label = (t, x, y, z = D / 2 + 0.3, color = '#1b263b') => { const s = textSprite(t, { size: 0.34, color }); s.position.set(x, y, z); sub.add(s); return s; };
  if (tab === 'trap') {
    ui.view({ yaw: 0.55, pitch: 0.38, dist: 17 }, new THREE.Vector3(0, 2.2, 0));
    const f = (x) => 1.6 * Math.exp(-((x / 3.2) ** 2)), TOP = 5.4;
    const LAY = [
      { t: 0.8, c: 0x3e2f27, n: 'الصخر المصدر: تتكوّن فيه المواد العضوية' },
      { t: 1.2, c: 0xe9d6a0, n: 'الصخر الخازن (رملي): مسامي يخزّن السوائل', res: true },
      { t: 0.9, c: 0x6d6875, n: 'صخر الغطاء (طفل): لا يسمح بمرور السوائل' },
      { t: 0.9, c: 0xc9c3b5, n: 'جيري' }, { t: 0.9, c: 0xd4a373, n: 'رملي' },
    ];
    let y = 0; LAY.forEach((L) => { L.b = y; y += L.t; });
    const bot = (L) => (x) => Math.min(TOP, L.b + f(x)), top = (L) => (L === LAY[LAY.length - 1] ? () => TOP : (x) => Math.min(TOP, L.b + L.t + f(x)));
    const R = LAY[1], rTop = top(R), rBot = bot(R);
    const S = { fill: 0, drill: 0, busy: false };
    const GAS = 3.12, OIL = 2.55; // حدود السوائل في القمة عند الامتلاء الكامل
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1, 10), std(0x37474f, { metalness: 0.6 })); pipe.geometry.translate(0, -0.5, 0); g.add(pipe);
    const rig = new THREE.Group(); [[-0.5, -0.5], [0.5, -0.5], [0, 0.5]].forEach(([x, z]) => { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.6, 6), std(0x9e2a2b)); l.position.set(x / 2, 1.3, z / 2); l.lookAt(0, 2.6, 0); l.rotateX(Math.PI / 2); rig.add(l); }); rig.position.set(0, TOP + 0.25, D / 2 + 0.12); g.add(rig);
    const drillLab = textSprite('', { size: 0.4, color: '#9e2a2b' }); drillLab.position.set(0, TOP + 3.2, D / 2); g.add(drillLab);
    const drops = particles(90, 0x1b5e20, 0.18); g.add(drops); const gasB = particles(50, 0xfff59d, 0.2); g.add(gasB);
    // الطبقات الثابتة تُبنى مرة واحدة، والسوائل فقط تُعاد عند تغيّر الامتلاء
    const fluids = new THREE.Group(); g.add(fluids);
    LAY.forEach((L) => { if (!L.res) { const m = slab(top(L), bot(L), L.c); if (m) sub.add(m); } });
    { const soil = slab(() => TOP + 0.25, () => TOP, 0x7cb342); if (soil) sub.add(soil); }
    label('صخر الغطاء: لا ينفذ', X1 + 1.6, top(LAY[2])(X1) - 0.3, 0);
    label('الصخر الخازن: مسامي', X1 + 1.6, rTop(X1) - 0.5, 0);
    label('الصخر المصدر', X1 + 1.4, 0.4, 0);
    let lastStep = -1;
    const build = () => {
      const step = Math.round(S.fill * 40); if (step === lastStep) return; lastStep = step;
      while (fluids.children.length) dispose(fluids, fluids.children[0]);
      const fill = step / 40, crest = rTop(0), gasLvl = crest - (crest - GAS) * fill, oilLvl = crest - (crest - OIL) * fill;
      const band = (lo, hi) => [(x) => Math.min(rTop(x), hi), (x) => Math.max(rBot(x), lo)];
      [[gasLvl, 99, 0xf9d342], [oilLvl, gasLvl, 0x2e8b3a], [-99, oilLvl, 0x8fd3f4]].forEach(([lo, hi, c]) => { const [t, b] = band(lo, hi); const m = slab(t, b, c); if (m) fluids.add(m); });
      const lab = (tx, x, y, col) => { const s0 = textSprite(tx, { size: 0.34, color: col }); s0.position.set(x, y, D / 2 + 0.25); fluids.add(s0); };
      if (fill > 0.3) { lab('غاز طبيعي', 0, (gasLvl + crest) / 2 + 0.05, '#7a5c00'); lab('نفط', -1.3, (oilLvl + gasLvl) / 2, '#1b5e20'); }
      lab('ماء', -4.2, rBot(-4.2) + 0.55, '#0e5a7a');
      ui.info(fill < 0.05 ? 'الصخر الخازن مملوء بالماء' : `امتلاء المصيدة ${Math.round(fill * 100)}%<br>🟡 غاز فوق 🟢 نفط فوق 🔵 ماء`);
    };
    const migrate = (dt) => {
      const on = S.busy && S.fill < 1;
      const dp = drops.geometry.attributes.position.array, dl = drops.userData.life;
      for (let i = 0; i < dl.length; i++) {
        if (dl[i] < 0) { if (on && Math.random() < dt * 8) { dl[i] = 0; const x = (Math.random() - 0.5) * 9; dp.set([x, 0.4 + f(x) * 0.5, (Math.random() - 0.5) * (D - 0.4)], i * 3); } else { dp[i * 3 + 1] = -50; continue; } }
        dl[i] += dt; const x = dp[i * 3]; dp[i * 3] -= Math.sign(x) * dt * 0.9; dp[i * 3 + 1] = Math.min(rTop(dp[i * 3]) - 0.15, dp[i * 3 + 1] + dt * 1.4);
        if (dl[i] > 3.2 || Math.abs(dp[i * 3]) < 0.3) { dl[i] = -1; dp[i * 3 + 1] = -50; }
      }
      drops.geometry.attributes.position.needsUpdate = true;
      const gp = gasB.geometry.attributes.position.array, gl = gasB.userData.life, gasOut = S.drill > 0.98 && S.fill > 0.5;
      for (let i = 0; i < gl.length; i++) {
        if (gl[i] < 0) { if (gasOut && Math.random() < dt * 10) { gl[i] = 0; gp.set([(Math.random() - 0.5) * 0.2, TOP + 0.4, D / 2 + 0.12 + (Math.random() - 0.5) * 0.2], i * 3); } else { gp[i * 3 + 1] = -50; continue; } }
        gl[i] += dt; gp[i * 3 + 1] += dt * 2.5; gp[i * 3] += (Math.random() - 0.5) * dt; if (gl[i] > 1.6) { gl[i] = -1; gp[i * 3 + 1] = -50; }
      }
      gasB.geometry.attributes.position.needsUpdate = true;
    };
    stage.onFrame.add(migrate);
    const setDrill = (k) => { S.drill = k; const depth = (TOP + 0.25 - (rTop(0) - 0.25)) * k; pipe.position.set(0, TOP + 0.25, D / 2 + 0.12); pipe.scale.y = Math.max(0.01, depth); pipe.visible = k > 0; drillLab.setText(k > 0.98 ? (S.fill > 0.5 ? 'وصل المثقاب إلى الغاز أولًا ثم النفط' : 'لا نفط هنا بعد: الصخر الخازن فيه ماء') : ''); };
    ui.ctl.innerHTML = `${slider('ملايين السنين (هجرة النفط والغاز)', 0, 100, 1, 0, 'data-r="fill"')} <button class="btn gold" data-r="play">▶ شاهد تكوّن المصيدة</button> <button class="btn" data-r="drill">🛢️ احفر بئرًا</button>`;
    const fin = ui.ctl.querySelector('[data-r=fill]');
    bindSlider(fin, (v) => { S.fill = v / 100; build(); });
    ui.ctl.querySelector('[data-r=play]').onclick = async () => {
      if (S.busy) return; S.busy = true; ui.say('يتحول ما في الصخر المصدر من بقايا الكائنات إلى نفط وغاز، فيصعدان ببطء لأنهما أخف من الماء، عبر مسام الصخر الرملي.');
      await tween(9000, (e) => { fin.value = Math.round(e * 100); fin.oninput(); });
      S.busy = false; ui.say('توقف النفط والغاز تحت صخر الغطاء الذي لا ينفذ، فتجمّعا في قمة الطبقة المقوّسة: الغاز (الأخف) في الأعلى، ثم النفط، ثم الماء (الأثقل) في الأسفل. هذه هي «المصيدة».');
    };
    ui.ctl.querySelector('[data-r=drill]').onclick = async () => { const from = S.drill, to = from > 0.5 ? 0 : 1; await tween(1800, (e) => setDrill(from + (to - from) * e)); };
    setDrill(0); build();
    ui.say('مقطع في الأرض: طبقات صخرية مقوّسة إلى الأعلى. اضغط «شاهد تكوّن المصيدة» لترى كيف يتجمع النفط والغاز، ثم «احفر بئرًا».');
  }
  if (tab === 'layers') {
    ui.view({ yaw: 0.5, pitch: 0.35, dist: 16 }, new THREE.Vector3(0, 2.4, 0));
    const water = new THREE.Mesh(new THREE.BoxGeometry(12.2, 6, D + 0.2), new THREE.MeshStandardMaterial({ color: 0x64b5f6, transparent: true, opacity: 0.18, depthWrite: false })); water.position.y = 3; g.add(water);
    const LAY = [[0x8d6e63, 'رمل وحصى'], [0xbcaaa4, 'طين'], [0xd7ccc8, 'رمل ناعم'], [0xa1887f, 'طين وأصداف'], [0xffe0b2, 'رمل'], [0x795548, 'طين']];
    const S = { n: 0, busy: false };
    const fossil = (x, y, z, kind) => {
      const gr = new THREE.Group();
      if (kind === 0) { const s = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.07, 8, 16, Math.PI * 1.6), std(0xf5f5f5)); gr.add(s); }
      else { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.04, 0.04), std(0xf5f5f5)); gr.add(sp); for (let k = -2; k <= 2; k++) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.03), std(0xf5f5f5)); r.position.x = k * 0.12; gr.add(r); } const h = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.2, 6), std(0xf5f5f5)); h.rotation.z = -Math.PI / 2; h.position.x = 0.42; gr.add(h); }
      gr.position.set(x, y, z); return gr;
    };
    const build = () => {
      clear();
      for (let i = 0; i < S.n; i++) {
        const [c, nm] = LAY[i], y0 = i * 0.8, m = slab((x) => y0 + 0.8 + 0.05 * Math.sin(x * 1.3 + i), () => y0, c); if (m) sub.add(m);
        sub.add(fossil(-3 + ((i * 2.3) % 6), y0 + 0.4, D / 2 + 0.01, i % 2));
        label(`${i + 1}) ${nm}`, X1 + 1.4, y0 + 0.4, 0);
      }
      if (S.n) { label('⬆️ الأحدث', X0 - 1.4, S.n * 0.8 - 0.3, 0, '#2e7d32'); label('⬇️ الأقدم', X0 - 1.4, 0.3, 0, '#b71c1c'); }
      ui.info(`عدد الطبقات: ${S.n}`);
    };
    ui.ctl.innerHTML = `<button class="btn gold" data-r="add">⬇️ رسّب طبقة جديدة</button> <button class="btn" data-r="all">▶ ملايين السنين</button> <button class="btn" data-r="reset">↩️ من البداية</button>`;
    const add = async () => {
      if (S.busy || S.n >= LAY.length) return; S.busy = true;
      const i = S.n, [c] = LAY[i], y0 = i * 0.8, m = slab((x) => y0 + 0.8, () => y0, c); m.position.y = 5; sub.add(m);
      await tween(1100, (e) => { m.position.y = 5 * (1 - e); }); S.n++; build(); S.busy = false;
      ui.say(S.n === 1 ? 'تترسب الرمال والطين في قاع البحر طبقة فوق طبقة، وتُدفن فيها بقايا الكائنات فتصير أحافير.' : `ترسبت الطبقة ${S.n} فوق الطبقة ${S.n - 1}: الطبقة العليا أحدث من الطبقة التي تحتها، والسفلى هي الأقدم.`);
    };
    ui.ctl.querySelector('[data-r=add]').onclick = add;
    ui.ctl.querySelector('[data-r=all]').onclick = async () => { while (S.n < LAY.length) { await add(); await tween(300, () => {}); } ui.say('ست طبقات: كلما نزلنا إلى الأسفل رجعنا إلى زمن أقدم، والأحافير في الطبقات السفلى أقدم من الأحافير في العليا.'); };
    ui.ctl.querySelector('[data-r=reset]').onclick = () => { if (S.busy) return; S.n = 0; build(); ui.say('قاع بحر قديم. اضغط «رسّب طبقة جديدة».'); };
    build(); ui.say('قاع بحر قديم. اضغط «رسّب طبقة جديدة» لترى كيف تتكوّن الصخور الرسوبية والأحافير.');
  }
  return { destroy() { dispose(scene, g); } };
}

// ======================= الصفحة =======================
const DEFS = {
  plant: { title: 'النبات وما يحتاجه للنمو', mount: plant },
  magnet: { title: 'المغناطيس', tabs: [['attract', '🧲 ما الذي ينجذب؟'], ['poles', '↔️ الأقطاب'], ['field', '🌀 المجال المغناطيسي']], mount: magnet },
  shadow: { title: 'الضوء والظل', tabs: [['sun', '☀️ ظل العصا خلال اليوم'], ['torch', '🔦 المصباح والظل']], mount: shadow },
  water: { title: 'الدورة المائية', mount: waterCycle },
  matter: { title: 'حالات المادة: جليد ← ماء ← بخار', mount: matter },
  rocks: { title: 'طبقات الأرض ومصائد النفط والغاز', tabs: [['trap', '🛢️ مصيدة النفط والغاز'], ['layers', '🪨 الطبقات الرسوبية والأحافير']], mount: rocks },
};
export async function viewNature(root, app, kind) {
  const d = DEFS[kind] || DEFS.plant, p = qs();
  return lessonPage(root, { title: d.title, tabs: d.tabs || null, tab0: p.get('tab'), mount: d.mount });
}
