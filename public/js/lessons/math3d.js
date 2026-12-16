// دروس الرياضيات التفاعلية ثلاثية الأبعاد: الكسور، المكعبات والحجم، المساحة والمحيط، التمثيلات البيانية، الزوايا والأشكال، الميزان
import { THREE, std, qs, clamp, lessonPage, dispose, textSprite, slider, bindSlider, fracHtml, esc } from './kit.js';

const table = (w, d, color = 0xd9b27c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, d), std(color, { roughness: 0.85 })); m.position.y = -0.15; m.receiveShadow = true; return m; };
const gcd = (a, b) => (b ? gcd(b, a % b) : a);

// ======================= ١) الكسور =======================
function fractions(stage, ui, tab) {
  const { scene, tween } = stage, g = new THREE.Group(); scene.add(g); g.add(table(14, 10));
  const sub = new THREE.Group(); g.add(sub);
  const clear = () => { while (sub.children.length) { const c = sub.children[0]; dispose(sub, c); } };
  const ORANGE = 0xf39c12, PALE = 0xfbe8c8, CRUST = 0xc98a3d;
  // قطعة فطيرة (قطاع أسطواني)
  const slice = (r, i, n, color) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.35, Math.max(6, Math.ceil(48 / n)), 1, false, (i * 2 * Math.PI) / n, (2 * Math.PI) / n), std(color)); m.castShadow = true; m.userData.mid = ((i + 0.5) * 2 * Math.PI) / n; return m; };
  const pushOut = (m, d) => m.position.set(Math.sin(m.userData.mid) * d, m.position.y, Math.cos(m.userData.mid) * d);
  if (tab === 'part') {
    ui.view({ yaw: 0.3, pitch: 0.85, dist: 11 });
    const S = { n: 4, k: 1, shape: 'pie' };
    ui.ctl.innerHTML = `${slider('عدد الأجزاء المتساوية (المقام)', 1, 12, 1, S.n, 'data-r="n"')} ${slider('الأجزاء الملوّنة (البسط)', 0, 12, 1, S.k, 'data-r="k"')}
      <div class="row" style="gap:6px;margin-top:6px"><button class="btn sm" data-shape="pie">🥧 فطيرة</button><button class="btn sm" data-shape="bar">🍫 لوح شوكولاتة</button></div>`;
    const draw = () => {
      clear(); S.k = Math.min(S.k, S.n);
      for (let i = 0; i < S.n; i++) {
        const on = i < S.k;
        let m;
        if (S.shape === 'pie') { m = slice(2.4, i, S.n, on ? ORANGE : PALE); m.position.y = 0.18; pushOut(m, S.n > 1 ? 0.06 : 0); }
        else { const w = 6 / S.n; m = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, 0.35, 2.4), std(on ? 0x8d5524 : 0xe8d5c0)); m.position.set(-3 + w * (i + 0.5), 0.18, 0); m.castShadow = true; }
        sub.add(m);
        if (on) { const y0 = m.position.y; tween(400 + i * 60, (e) => { m.position.y = y0 + 0.35 * Math.sin(e * Math.PI); }); }
      }
      const r = gcd(S.k, S.n) || 1;
      ui.info(`الكسر: ${fracHtml(S.k, S.n)} ${r > 1 && S.k ? `= ${fracHtml(S.k / r, S.n / r)}` : ''}`);
      ui.say(S.k === 0 ? 'لم نلوّن أي جزء: الكسر يساوي صفرًا.' : S.k === S.n ? `لوّنّا كل الأجزاء: ${S.n} من ${S.n} = واحد صحيح (الكل).` : `قسمنا ${S.shape === 'pie' ? 'الفطيرة' : 'اللوح'} إلى ${S.n} أجزاء متساوية ولوّنّا ${S.k}، فالكسر ${S.k} من ${S.n}. المقام عدد الأجزاء المتساوية، والبسط عدد الأجزاء المأخوذة.`);
      ui.ctl.querySelectorAll('[data-shape]').forEach((b) => b.classList.toggle('primary', b.dataset.shape === S.shape));
    };
    const kIn = ui.ctl.querySelector('[data-r=k]');
    bindSlider(ui.ctl.querySelector('[data-r=n]'), (v) => { S.n = v; kIn.max = v; if (S.k > v) { S.k = v; kIn.value = v; kIn.oninput(); } draw(); });
    bindSlider(kIn, (v) => { S.k = v; draw(); });
    ui.ctl.querySelectorAll('[data-shape]').forEach((b) => (b.onclick = () => { S.shape = b.dataset.shape; draw(); }));
  }
  if (tab === 'compare') {
    ui.view({ yaw: 0.15, pitch: 0.75, dist: 12 });
    const S = { a: 1, b: 2, c: 2, d: 4 };
    ui.ctl.innerHTML = `<div><b>الكسر الأول:</b> ${slider('البسط', 0, 12, 1, S.a, 'data-r="a"')}${slider('المقام', 1, 12, 1, S.b, 'data-r="b"')}</div>
      <div><b>الكسر الثاني:</b> ${slider('البسط', 0, 12, 1, S.c, 'data-r="c"')}${slider('المقام', 1, 12, 1, S.d, 'data-r="d"')}</div>
      <div class="row" style="gap:6px;margin-top:6px"><b>أمثلة:</b><button class="btn sm" data-ex="1,2,2,4">½ و ²⁄₄</button><button class="btn sm" data-ex="2,3,3,4">⅔ و ¾</button><button class="btn sm" data-ex="3,8,1,2">⅜ و ½</button><button class="btn sm" data-ex="2,5,4,10">²⁄₅ و ⁴⁄₁₀</button></div>`;
    const bar = (num, den, z, col) => {
      const W = 8;
      for (let i = 0; i < den; i++) { const w = W / den, on = i < num; const m = new THREE.Mesh(new THREE.BoxGeometry(w - 0.05, 0.4, 1.4), std(on ? col : 0xf1e6d6)); m.position.set(-W / 2 + w * (i + 0.5), 0.2, z); m.castShadow = true; sub.add(m); }
      const mk = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.9, 1.6), new THREE.MeshBasicMaterial({ color: 0xd62828 })); mk.position.set(-W / 2 + (W * Math.min(num, den)) / den, 0.45, z); sub.add(mk);
    };
    const draw = () => {
      clear(); S.a = Math.min(S.a, S.b); S.c = Math.min(S.c, S.d);
      bar(S.a, S.b, -1.1, 0x2a9d8f); bar(S.c, S.d, 1.1, 0xe76f51);
      const L = S.a * S.d, R = S.c * S.b, sign = L === R ? '=' : L > R ? '>' : '<';
      ui.info(`${fracHtml(S.a, S.b)} <span style="font-size:1.4em;margin:0 8px">${sign}</span> ${fracHtml(S.c, S.d)}`);
      ui.say(L === R ? `الكسران متكافئان: الشريطان ملوّنان إلى الطول نفسه تمامًا (الخط الأحمر في الموضع نفسه). ${S.a}×${S.d} = ${S.c}×${S.b}` : `${L > R ? 'الكسر الأول (الأخضر) أكبر' : 'الكسر الثاني (البرتقالي) أكبر'}: الجزء الملوّن منه أطول. للتحقق: ${S.a}×${S.d} = ${L} و ${S.c}×${S.b} = ${R}.`);
    };
    const ins = ['a', 'b', 'c', 'd'].map((k) => ui.ctl.querySelector(`[data-r=${k}]`));
    ins.forEach((inp, i) => bindSlider(inp, (v) => { S['abcd'[i]] = v; draw(); }));
    ui.ctl.querySelectorAll('[data-ex]').forEach((b) => (b.onclick = () => { b.dataset.ex.split(',').forEach((v, i) => { ins[i].value = v; ins[i].oninput(); }); }));
  }
  if (tab === 'share') {
    ui.view({ yaw: 0, pitch: 0.95, dist: 15 });
    const S = { N: 3, M: 4, busy: false };
    ui.ctl.innerHTML = `${slider('عدد الفطائر', 1, 5, 1, S.N, 'data-r="N"')} ${slider('عدد الأطفال', 2, 6, 1, S.M, 'data-r="M"')} <button class="btn gold" data-r="go">🍽️ وزّع بالتساوي</button>`;
    let pieces = [], plates = [];
    const draw = () => {
      clear(); pieces = []; plates = [];
      for (let i = 0; i < S.N; i++) {
        const cx = (i - (S.N - 1) / 2) * 2.6;
        for (let j = 0; j < S.M; j++) { const m = slice(1.1, j, S.M, j % 2 ? 0xf5b041 : ORANGE); m.position.y = 0.2; pushOut(m, 0.05); m.position.x += cx; m.position.z += -2.2; m.userData.home = m.position.clone(); m.userData.kid = j; sub.add(m); pieces.push(m); }
      }
      for (let j = 0; j < S.M; j++) {
        const x = (j - (S.M - 1) / 2) * 2.3;
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.8, 0.1, 28), std(0xffffff)); p.position.set(x, 0.05, 2.6); sub.add(p); plates.push(p);
        const t = textSprite('طفل ' + (j + 1), { size: 0.36 }); t.position.set(x, 0.9, 3.7); sub.add(t);
      }
      const whole = Math.floor(S.N / S.M), rem = S.N % S.M, r = gcd(S.N, S.M);
      ui.info(`كل طفل يأخذ: ${fracHtml(S.N, S.M)} فطيرة${r > 1 ? ` = ${whole && !rem ? whole : fracHtml(S.N / r, S.M / r)}` : ''}`);
      ui.say(`عندنا ${S.N} ${S.N === 1 ? 'فطيرة' : 'فطائر'} و${S.M} أطفال. نقسم كل فطيرة إلى ${S.M} قطع متساوية، ثم نعطي كل طفل قطعة من كل فطيرة. اضغط «وزّع بالتساوي».`);
    };
    bindSlider(ui.ctl.querySelector('[data-r=N]'), (v) => { if (!S.busy) { S.N = v; draw(); } });
    bindSlider(ui.ctl.querySelector('[data-r=M]'), (v) => { if (!S.busy) { S.M = v; draw(); } });
    ui.ctl.querySelector('[data-r=go]').onclick = async () => {
      if (S.busy) return; S.busy = true;
      const count = new Array(S.M).fill(0);
      for (const m of pieces) {
        const j = m.userData.kid, p = plates[j], from = m.position.clone(), to = new THREE.Vector3(p.position.x, 0.25 + count[j] * 0.37, p.position.z); count[j]++;
        await tween(260, (e) => { m.position.lerpVectors(from, to, e); m.position.y += Math.sin(e * Math.PI) * 1.2; });
      }
      S.busy = false;
      ui.say(`أخذ كل طفل ${S.N} ${S.N === 1 ? 'قطعة' : 'قطع'}، وكل قطعة ${S.M === 2 ? 'نصف' : `جزء من ${S.M}`} فطيرة، فنصيبه ${S.N} من ${S.M} من الفطيرة. القسمة ${S.N} ÷ ${S.M} تساوي الكسر ${S.N}/${S.M}.`);
    };
  }
  return { destroy() { dispose(scene, g); } };
}

// ======================= ٢) المكعبات والمجسمات والحجم =======================
function cubes(stage, ui, tab) {
  const { scene, tween } = stage, g = new THREE.Group(); scene.add(g); g.add(table(12, 12));
  const sub = new THREE.Group(); g.add(sub);
  const COLORS = [0x4cc9f0, 0x4895ef, 0xf72585, 0xffb703, 0x52b788, 0x9b5de5];
  const cubeMesh = (color) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.98, 0.98), std(color, { roughness: 0.45 })); m.castShadow = true; m.receiveShadow = true; const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: 0x1b263b })); m.add(e); return m; };
  if (tab === 'build') {
    ui.view({ yaw: 0.7, pitch: 0.7, dist: 13 }, new THREE.Vector3(0, 1, 0));
    const N = 6, grid = new THREE.GridHelper(N, N, 0x8d6e4a, 0xb08a5a); grid.position.y = 0.01; g.add(grid);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(N, N), new THREE.MeshBasicMaterial({ visible: false })); floor.rotation.x = -Math.PI / 2; g.add(floor);
    const S = { map: new Map(), mode: 'add', split: false };
    const key = (x, y, z) => `${x},${y},${z}`;
    const place = (x, y, z) => { if (Math.abs(x) > 2.5 || Math.abs(z) > 2.5 || y < 0 || y > 5 || S.map.has(key(x, y, z))) return; const m = cubeMesh(COLORS[y % COLORS.length]); m.userData.c = [x, y, z]; sub.add(m); S.map.set(key(x, y, z), m); };
    const layout = () => {
      const layers = {};
      for (const m of S.map.values()) { const [x, y, z] = m.userData.c; layers[y] = (layers[y] || 0) + 1; m.position.set(x, y + 0.5 + (S.split ? y * 0.9 : 0), z); }
      const n = S.map.size, ys = Object.keys(layers).sort((a, b) => a - b);
      ui.info(`عدد المكعبات: <span style="font-size:1.3em">${n}</span>${ys.length > 1 ? '<br>' + ys.map((y) => `الطبقة ${+y + 1}: ${layers[y]}`).join(' + ') : ''}`);
    };
    const preset = (name) => {
      for (const m of S.map.values()) dispose(sub, m); S.map.clear();
      const P = {
        stairs: () => { for (let x = -1.5; x <= 1.5; x++) for (let z = -0.5; z <= 0.5; z++) for (let y = 0; y <= x + 1.5; y++) place(x, y, z); },
        tower: () => { for (let y = 0; y < 4; y++) for (let x = -0.5; x <= 0.5; x++) for (let z = -0.5; z <= 0.5; z++) place(x, y, z); },
        box: () => { for (let x = -1.5; x <= 1.5; x++) for (let z = -1.5; z <= 0.5; z++) for (let y = 0; y < 2; y++) place(x, y, z); },
        L: () => { for (let x = -1.5; x <= 1.5; x++) place(x, 0, -0.5); for (let y = 1; y < 3; y++) place(-1.5, y, -0.5); },
      };
      if (P[name]) P[name]();
      layout(); ui.say(name ? 'عُدّ المكعبات طبقة طبقة. اضغط «افصل الطبقات» لترى المكعبات المختفية خلف غيرها.' : 'انقر على الأرضية لتضع مكعبًا، وانقر على وجه مكعب لتضع فوقه أو بجانبه.');
    };
    ui.ctl.innerHTML = `<div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn sm primary" data-m="add">➕ إضافة مكعب</button><button class="btn sm" data-m="del">➖ إزالة مكعب</button><button class="btn sm gold" data-r="split">🧱 افصل الطبقات</button></div>
      <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:8px"><b>مجسمات جاهزة:</b><button class="btn sm" data-p="stairs">درج</button><button class="btn sm" data-p="tower">برج</button><button class="btn sm" data-p="box">صندوق</button><button class="btn sm" data-p="L">حرف L</button><button class="btn sm" data-p="">امسح الكل</button></div>`;
    ui.ctl.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => { S.mode = b.dataset.m; ui.ctl.querySelectorAll('[data-m]').forEach((x) => x.classList.toggle('primary', x === b)); }));
    ui.ctl.querySelector('[data-r=split]').onclick = (e) => { S.split = !S.split; e.target.textContent = S.split ? '🧱 اجمع الطبقات' : '🧱 افصل الطبقات'; layout(); };
    ui.ctl.querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => preset(b.dataset.p)));
    ui.pointer({
      onClick: (ray) => {
        const hits = ray.intersectObjects([...S.map.values(), floor], false);
        if (!hits.length) return;
        const h = hits[0];
        if (S.mode === 'del') { if (h.object !== floor) { const [x, y, z] = h.object.userData.c; dispose(sub, h.object); S.map.delete(key(x, y, z)); } }
        else if (h.object === floor) { place(Math.floor(h.point.x) + 0.5, 0, Math.floor(h.point.z) + 0.5); }
        else { const [x, y, z] = h.object.userData.c, n = h.face.normal; if (!S.split) place(x + Math.round(n.x), y + Math.round(n.y), z + Math.round(n.z)); }
        layout();
      },
    });
    preset('stairs');
  }
  if (tab === 'volume') {
    ui.view({ yaw: 0.65, pitch: 0.6, dist: 14 }, new THREE.Vector3(0, 1.5, 0));
    const S = { l: 4, w: 3, h: 2, busy: false };
    ui.ctl.innerHTML = `${slider('الطول', 1, 6, 1, S.l, 'data-r="l"')} ${slider('العرض', 1, 5, 1, S.w, 'data-r="w"')} ${slider('الارتفاع', 1, 5, 1, S.h, 'data-r="h"')} <button class="btn gold" data-r="fill">🧊 املأ بالمكعبات</button>`;
    const shell = () => {
      while (sub.children.length) dispose(sub, sub.children[0]);
      const b = new THREE.Mesh(new THREE.BoxGeometry(S.l, S.h, S.w), new THREE.MeshStandardMaterial({ color: 0x90caf9, transparent: true, opacity: 0.18, depthWrite: false })); b.position.y = S.h / 2; sub.add(b);
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(b.geometry), new THREE.LineBasicMaterial({ color: 0x0e5a7a })); e.position.copy(b.position); sub.add(e);
      const lab = (t, x, y, z) => { const s = textSprite(t, { size: 0.42 }); s.position.set(x, y, z); sub.add(s); };
      lab(`الطول ${S.l}`, 0, -0.1, S.w / 2 + 0.7); lab(`العرض ${S.w}`, S.l / 2 + 0.9, -0.1, 0); lab(`الارتفاع ${S.h}`, -S.l / 2 - 1, S.h / 2, S.w / 2);
      ui.info(`الحجم = ${S.l} × ${S.w} × ${S.h} = <span style="font-size:1.3em">${S.l * S.w * S.h}</span> وحدة مكعبة`);
      ui.say('الحجم عدد المكعبات التي تملأ الصندوق. اضغط «املأ بالمكعبات» وعُدّها طبقة طبقة.');
    };
    ['l', 'w', 'h'].forEach((k) => bindSlider(ui.ctl.querySelector(`[data-r=${k}]`), (v) => { if (!S.busy) { S[k] = v; shell(); } }));
    ui.ctl.querySelector('[data-r=fill]').onclick = async () => {
      if (S.busy) return; S.busy = true; shell();
      for (let y = 0; y < S.h; y++) {
        const layer = [];
        for (let x = 0; x < S.l; x++) for (let z = 0; z < S.w; z++) { const m = cubeMesh(COLORS[y % COLORS.length]); m.scale.setScalar(0.001); m.position.set(x - S.l / 2 + 0.5, y + 0.5, z - S.w / 2 + 0.5); sub.add(m); layer.push(m); }
        await tween(450, (e) => layer.forEach((m) => m.scale.setScalar(Math.max(0.001, e))));
        ui.say(`الطبقة ${y + 1}: ${S.l} × ${S.w} = ${S.l * S.w} مكعبًا. المجموع حتى الآن ${(y + 1) * S.l * S.w}.`);
        await tween(500, () => {});
      }
      ui.say(`امتلأ الصندوق: ${S.h} ${S.h === 1 ? 'طبقة' : 'طبقات'} في كل منها ${S.l * S.w} مكعبًا، فالحجم ${S.l} × ${S.w} × ${S.h} = ${S.l * S.w * S.h} وحدة مكعبة.`);
      S.busy = false;
    };
  }
  if (tab === 'net') {
    ui.view({ yaw: 0.6, pitch: 0.8, dist: 12 }, new THREE.Vector3(0, 0.5, -1));
    const face = (color, label) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.96, 1.96), std(color, { side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.castShadow = true; const t = textSprite(label, { size: 0.3, bg: null, color: '#1b263b' }); t.position.set(0, 0, 0.02); t.material.depthTest = true; m.add(t); return m; };
    const base = face(0xffb703, 'القاعدة'); base.position.y = 0.01; sub.add(base);
    const hinge = (pos, childOff, color, label) => { const p = new THREE.Group(); p.position.copy(pos); const f = face(color, label); f.position.copy(childOff); p.add(f); return p; };
    const front = hinge(new THREE.Vector3(0, 0.01, 1), new THREE.Vector3(0, 0, 1), 0x4cc9f0, 'أمام');
    const back = hinge(new THREE.Vector3(0, 0.01, -1), new THREE.Vector3(0, 0, -1), 0xf72585, 'خلف');
    const right = hinge(new THREE.Vector3(1, 0.01, 0), new THREE.Vector3(1, 0, 0), 0x52b788, 'يمين');
    const left = hinge(new THREE.Vector3(-1, 0.01, 0), new THREE.Vector3(-1, 0, 0), 0x9b5de5, 'يسار');
    const top = hinge(new THREE.Vector3(0, 0, -2), new THREE.Vector3(0, 0, -1), 0xff8fab, 'الغطاء'); back.add(top);
    sub.add(front, back, right, left);
    ui.ctl.innerHTML = `${slider('اطوِ الشبكة', 0, 100, 1, 0, 'data-r="f"')} <button class="btn gold" data-r="play">▶ اطوِ وافتح</button>`;
    const set = (t) => { const a = (Math.PI / 2) * t; back.rotation.x = a; front.rotation.x = -a; right.rotation.z = a; left.rotation.z = -a; top.rotation.x = a; };
    const inp = ui.ctl.querySelector('[data-r=f]');
    bindSlider(inp, (v) => { set(v / 100); ui.say(v === 0 ? 'هذه شبكة المكعب: ستة مربعات متطابقة متصلة. حرّك المنزلق لتطويها.' : v === 100 ? 'انطوت الشبكة فصارت مكعبًا: 6 أوجه مربعة، و12 حرفًا، و8 رؤوس.' : 'تنطوي الأوجه حول حوافها…'); });
    ui.ctl.querySelector('[data-r=play]').onclick = async () => { const s = +inp.value / 100, to = s > 0.5 ? 0 : 1; await tween(1600, (e) => { inp.value = Math.round((s + (to - s) * e) * 100); inp.oninput(); }); };
    ui.info('المكعب: <b>6</b> أوجه • <b>12</b> حرفًا • <b>8</b> رؤوس');
  }
  return { destroy() { dispose(scene, g); } };
}

// ======================= ٣) المساحة والمحيط =======================
function area(stage, ui) {
  const { scene, tween } = stage, g = new THREE.Group(); scene.add(g); g.add(table(15, 11));
  ui.view({ yaw: 0.2, pitch: 1.0, dist: 14 });
  const W = 12, H = 8, grid = new THREE.GridHelper(Math.max(W, H), Math.max(W, H), 0x9fb3c8, 0xc9d6e3); grid.scale.set(W / Math.max(W, H), 1, H / Math.max(W, H)); grid.position.y = 0.01; g.add(grid);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ visible: false })); floor.rotation.x = -Math.PI / 2; g.add(floor);
  const tiles = new Map(), edges = new THREE.Group(); g.add(edges);
  const key = (i, j) => `${i},${j}`;
  const cx = (i) => i - W / 2 + 0.5, cz = (j) => j - H / 2 + 0.5;
  const toggle = (i, j, on) => {
    const k = key(i, j);
    if (tiles.has(k) && on !== true) { dispose(g, tiles.get(k)); tiles.delete(k); }
    else if (!tiles.has(k) && on !== false) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.16, 0.96), std(0x2a9d8f)); m.position.set(cx(i), 0.08, cz(j)); m.castShadow = true; g.add(m); tiles.set(k, m); }
  };
  const boundary = () => {
    const list = [];
    for (const k of tiles.keys()) {
      const [i, j] = k.split(',').map(Number);
      if (!tiles.has(key(i, j - 1))) list.push([cx(i), cz(j) - 0.5, 'h']);
      if (!tiles.has(key(i, j + 1))) list.push([cx(i), cz(j) + 0.5, 'h']);
      if (!tiles.has(key(i - 1, j))) list.push([cx(i) - 0.5, cz(j), 'v']);
      if (!tiles.has(key(i + 1, j))) list.push([cx(i) + 0.5, cz(j), 'v']);
    }
    return list;
  };
  const update = () => {
    while (edges.children.length) dispose(edges, edges.children[0]);
    const b = boundary();
    for (const [x, z, o] of b) { const e = new THREE.Mesh(new THREE.BoxGeometry(o === 'h' ? 1 : 0.08, 0.22, o === 'h' ? 0.08 : 1), new THREE.MeshBasicMaterial({ color: 0xd62828 })); e.position.set(x, 0.12, z); edges.add(e); }
    ui.info(`المساحة = <span style="color:#2a9d8f;font-size:1.2em">${tiles.size}</span> وحدة مربعة<br>المحيط = <span style="color:#d62828;font-size:1.2em">${b.length}</span> وحدة`);
    return b;
  };
  const preset = (w, h, name) => {
    for (const m of tiles.values()) dispose(g, m); tiles.clear();
    if (name === 'L') { for (let i = 3; i < 8; i++) toggle(i, 5, true); for (let j = 2; j < 5; j++) toggle(3, j, true); toggle(4, 2, true); }
    else { const i0 = Math.floor((W - w) / 2), j0 = Math.floor((H - h) / 2); for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) toggle(i0 + i, j0 + j, true); }
    const b = update();
    if (w) ui.say(`مستطيل ${w} × ${h}: المساحة ${w * h} وحدة مربعة (عدد المربعات)، والمحيط ${b.length} وحدة (طول الحدود الحمراء). جرّب مستطيلًا آخر له المساحة نفسها وقارن المحيط!`);
  };
  ui.ctl.innerHTML = `<div class="row" style="gap:6px;flex-wrap:wrap"><b>أشكال جاهزة:</b><button class="btn sm" data-p="4,3">مستطيل 4×3</button><button class="btn sm" data-p="6,2">مستطيل 6×2</button><button class="btn sm" data-p="12,1">مستطيل 12×1</button><button class="btn sm" data-p="L">شكل L</button><button class="btn sm" data-p="0,0">امسح</button></div>
    <div class="row" style="gap:6px;margin-top:8px"><button class="btn gold" data-r="walk">🚶 عُدّ المحيط وحدة وحدة</button><button class="btn" data-r="count">🔢 عُدّ المربعات</button></div>`;
  ui.ctl.querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => { const v = b.dataset.p; if (v === 'L') { preset(0, 0, 'L'); ui.say('الشكل L: عُدّ المربعات لتعرف المساحة، وعُدّ الحدود الحمراء لتعرف المحيط.'); } else { const [w, h] = v.split(',').map(Number); preset(w, h); if (!w) ui.say('انقر على مربعات الشبكة لترسم شكلك.'); } }));
  let busy = false;
  ui.ctl.querySelector('[data-r=walk]').onclick = async () => {
    if (busy) return; busy = true;
    const ch = edges.children; ch.forEach((e) => e.material.color.setHex(0xffd6d6));
    for (let n = 0; n < ch.length; n++) { ch[n].material.color.setHex(0xd62828); ch[n].scale.y = 2.2; ui.say(`المحيط: ${n + 1}`); await tween(140, () => {}); ch[n].scale.y = 1; }
    ui.say(`طول الحدود الخارجية كلها ${ch.length} وحدة، وهذا هو المحيط.`); busy = false;
  };
  ui.ctl.querySelector('[data-r=count]').onclick = async () => {
    if (busy) return; busy = true; let n = 0;
    for (const m of tiles.values()) { n++; m.material.color.setHex(0xffb703); ui.say(`المساحة: ${n}`); await tween(110, () => {}); m.material.color.setHex(0x2a9d8f); }
    ui.say(`عدد المربعات ${tiles.size}، فالمساحة ${tiles.size} وحدة مربعة.`); busy = false;
  };
  ui.pointer({ onClick: (ray) => { const h = ray.intersectObject(floor)[0]; if (!h) return; const i = Math.floor(h.point.x + W / 2), j = Math.floor(h.point.z + H / 2); if (i >= 0 && i < W && j >= 0 && j < H) { toggle(i, j); update(); } } });
  preset(4, 3);
  return { destroy() { dispose(scene, g); } };
}

// ======================= ٤) التمثيلات البيانية والمتوسطات =======================
function graph(stage, ui) {
  const { scene, tween } = stage, g = new THREE.Group(); scene.add(g); g.add(table(13, 8));
  ui.view({ yaw: 0.35, pitch: 0.45, dist: 14 }, new THREE.Vector3(0, 2.2, 0));
  const names = ['أحمد', 'سارة', 'علي', 'منى', 'خالد'], vals = [6, 8, 5, 8, 9], U = 0.5, COL = [0x4cc9f0, 0xf72585, 0xffb703, 0x52b788, 0x9b5de5];
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(12, 5.6), std(0xfffdf7)); wall.position.set(0, 2.8, -2.2); g.add(wall);
  for (let v = 0; v <= 10; v++) { const l = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.015, 0.01), new THREE.MeshBasicMaterial({ color: v % 5 ? 0xdfe6ee : 0xb0bec5 })); l.position.set(0, v * U, -2.19); g.add(l); const t = textSprite(String(v), { size: 0.3, bg: null, color: '#546e7a', bold: false }); t.position.set(-6.2, v * U, -2.1); g.add(t); }
  const bars = vals.map((v, i) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1, 1.4), std(COL[i])); m.castShadow = true; g.add(m);
    const lab = textSprite(names[i], { size: 0.38 }); g.add(lab); const vl = textSprite(String(v), { size: 0.42, color: '#fff', bg: '#37474f' }); g.add(vl);
    return { m, lab, vl, i };
  });
  const meanPlane = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.04, 3.2), new THREE.MeshBasicMaterial({ color: 0xd62828, transparent: true, opacity: 0.35, depthWrite: false })); g.add(meanPlane);
  const meanLab = textSprite('', { size: 0.42, color: '#d62828' }); g.add(meanLab);
  const order = [0, 1, 2, 3, 4], slotX = (s) => (s - 2) * 2.2;
  const S = { sorted: false };
  const stats = () => {
    const a = [...vals].sort((x, y) => x - y), sum = vals.reduce((x, y) => x + y, 0), mean = sum / vals.length, med = a[2];
    const freq = {}; vals.forEach((v) => (freq[v] = (freq[v] || 0) + 1)); const mx = Math.max(...Object.values(freq)); const modes = mx > 1 ? Object.keys(freq).filter((k) => freq[k] === mx).map(Number) : [];
    return { a, sum, mean, med, modes, range: a[4] - a[0] };
  };
  const layout = (animate) => {
    const st = stats(), slots = S.sorted ? [...order].sort((p, q) => vals[p] - vals[q] || p - q) : order;
    bars.forEach((b) => {
      const s = slots.indexOf(b.i), x = slotX(s), h = Math.max(0.02, vals[b.i] * U), from = b.m.position.x;
      const set = (e) => { const xx = from + (x - from) * e; b.m.position.set(xx, h / 2, 0); b.m.scale.y = h; b.lab.position.set(xx, -0.05, 1.3); b.vl.position.set(xx, h + 0.45, 0); };
      if (animate) tween(700, set); else set(1);
      b.vl.setText(String(vals[b.i]));
      const isMed = S.sorted && s === 2, isMode = st.modes.includes(vals[b.i]);
      b.m.material.emissive.setHex(isMed ? 0x6b4a00 : isMode ? 0x0b4f2a : 0x000000);
    });
    meanPlane.position.set(0, st.mean * U, 0); meanLab.position.set(5.2, st.mean * U + 0.35, 1.2); meanLab.setText(`الوسط ${+st.mean.toFixed(2)}`);
    ui.info(`الوسط الحسابي = ${st.sum} ÷ 5 = <b>${+st.mean.toFixed(2)}</b><br>الوسيط = <b>${st.med}</b> • المنوال = <b>${st.modes.length ? st.modes.join(' و ') : 'لا يوجد'}</b> • المدى = ${st.a[4]} − ${st.a[0]} = <b>${st.range}</b>`);
    ui.ctl.querySelectorAll('[data-v]').forEach((o) => (o.textContent = vals[+o.dataset.v]));
  };
  ui.ctl.innerHTML = `<div class="row" style="gap:10px;flex-wrap:wrap">${names.map((n, i) => `<span style="display:inline-flex;gap:4px;align-items:center;border:1px solid #e3d6bf;border-radius:10px;padding:4px 8px"><b>${n}</b><button class="btn sm" data-d="${i},-1">−</button><b data-v="${i}" style="min-width:1.4em;text-align:center"></b><button class="btn sm" data-d="${i},1">+</button></span>`).join('')}</div>
    <div class="row" style="gap:6px;margin-top:8px"><button class="btn gold" data-r="sort">↕️ رتّب تصاعديًا لإيجاد الوسيط</button></div>`;
  ui.ctl.querySelectorAll('[data-d]').forEach((b) => (b.onclick = () => { const [i, d] = b.dataset.d.split(',').map(Number); vals[i] = clamp(vals[i] + d, 0, 10); layout(false); ui.say(`تغيّرت درجة ${names[i]} إلى ${vals[i]}. لاحظ كيف يتحرك مستوى الوسط الأحمر: الوسط يتأثر بكل القيم.`); }));
  ui.ctl.querySelector('[data-r=sort]').onclick = (e) => { S.sorted = !S.sorted; e.target.textContent = S.sorted ? '↩️ الترتيب الأصلي' : '↕️ رتّب تصاعديًا لإيجاد الوسيط'; layout(true); ui.say(S.sorted ? 'رتّبنا القيم من الأصغر إلى الأكبر: الوسيط هو القيمة التي في المنتصف (العمود المتوهج بالذهبي).' : 'عدنا إلى الترتيب الأصلي.'); };
  layout(false);
  ui.say('الأعمدة تمثل درجات خمسة طلاب. المستوى الأحمر هو الوسط الحسابي (مجموع القيم ÷ عددها). غيّر الدرجات بالأزرار وراقب الوسط والوسيط والمنوال.');
  return { destroy() { dispose(scene, g); } };
}

// ======================= ٥) الزوايا والأشكال الرباعية =======================
const QUADS = {
  square: { name: 'المربع', v: [[-1.8, -1.8], [1.8, -1.8], [1.8, 1.8], [-1.8, 1.8]] },
  rect: { name: 'المستطيل', v: [[-2.6, -1.5], [2.6, -1.5], [2.6, 1.5], [-2.6, 1.5]] },
  rhombus: { name: 'المعيّن', v: [[0, -2.3], [1.6, 0], [0, 2.3], [-1.6, 0]] },
  para: { name: 'متوازي الأضلاع', v: [[-2.6, -1.5], [1.4, -1.5], [2.6, 1.5], [-1.4, 1.5]] },
  trap: { name: 'شبه المنحرف', v: [[-2.6, -1.5], [2.6, -1.5], [1.3, 1.5], [-1.0, 1.5]] },
  kite: { name: 'الطائرة الورقية', v: [[0, -2.6], [1.5, 0.4], [0, 1.6], [-1.5, 0.4]] },
};
function angles(stage, ui, tab) {
  const { scene, tween } = stage, g = new THREE.Group(); scene.add(g); g.add(table(13, 10, 0xe9dcc3));
  const plane = new THREE.Group(); plane.rotation.x = -Math.PI / 2; plane.position.y = 0.02; g.add(plane); // نرسم في (x,y)
  if (tab === 'angle') {
    ui.view({ yaw: 0, pitch: 1.1, dist: 11 });
    const arm = (len, color) => { const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.12, 0.06), std(color)); m.geometry.translate(len / 2, 0, 0); m.position.z = 0.04; return m; };
    const a1 = arm(4, 0x0e5a7a), a2 = arm(4, 0xd62828); plane.add(a1, a2);
    const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 18), std(0x222222)); dot.rotation.x = Math.PI / 2; dot.position.z = 0.06; plane.add(dot);
    let arc = null; const lab = textSprite('', { size: 0.5 }); g.add(lab);
    const prot = new THREE.Group(); plane.add(prot); prot.visible = false;
    const half = new THREE.Mesh(new THREE.CircleGeometry(3.2, 64, 0, Math.PI), new THREE.MeshBasicMaterial({ color: 0x90caf9, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false })); half.position.z = 0.01; prot.add(half);
    for (let d = 0; d <= 180; d += 10) { const r = d % 30 ? 0.18 : 0.35, t = new THREE.Mesh(new THREE.BoxGeometry(r, 0.03, 0.02), new THREE.MeshBasicMaterial({ color: 0x0e5a7a })); const a = (d * Math.PI) / 180; t.position.set(Math.cos(a) * (3.2 - r / 2), Math.sin(a) * (3.2 - r / 2), 0.02); t.rotation.z = a; prot.add(t); if (d % 30 === 0) { const s = textSprite(String(d), { size: 0.25, bg: null, color: '#0e5a7a' }); s.position.set(Math.cos(a) * 2.7, Math.sin(a) * 2.7, 0.05); prot.add(s); } }
    const kind = (d) => (d === 0 ? ['صفرية', 'الضلعان منطبقان.'] : d < 90 ? ['حادة', 'أصغر من 90° (أصغر من الزاوية القائمة).'] : d === 90 ? ['قائمة', 'تساوي 90° تمامًا، مثل زاوية الكتاب أو الباب.'] : d < 180 ? ['منفرجة', 'أكبر من 90° وأصغر من 180°.'] : d === 180 ? ['مستقيمة', 'تساوي 180°: الضلعان على خط مستقيم.'] : d < 360 ? ['منعكسة', 'أكبر من 180° وأصغر من 360°.'] : ['كاملة', 'دورة كاملة 360°.']);
    const set = (d) => {
      const a = (d * Math.PI) / 180; a2.rotation.z = a;
      if (arc) dispose(plane, arc);
      const [k] = kind(d), col = { حادة: 0x52b788, قائمة: 0xffb703, منفرجة: 0xf72585, مستقيمة: 0x4895ef, منعكسة: 0x9b5de5 }[k] || 0x999999;
      arc = new THREE.Mesh(new THREE.CircleGeometry(1.1, 48, 0, Math.max(0.001, a)), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, side: THREE.DoubleSide })); arc.position.z = 0.03; plane.add(arc);
      if (d === 90) { const sq = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0.45, 0, 0.05), new THREE.Vector3(0.45, 0.45, 0.05), new THREE.Vector3(0, 0.45, 0.05)]), new THREE.LineBasicMaterial({ color: 0x000000 })); arc.add(sq); }
      const m = a / 2; lab.position.set(Math.cos(m) * 1.7, 0.4, -Math.sin(m) * 1.7); lab.setText(`${d}°`);
      const [kk, why] = kind(d); ui.info(`الزاوية ${d}°: <span style="font-size:1.2em">${kk}</span>`); ui.say(`زاوية ${kk}: ${why}`);
    };
    ui.ctl.innerHTML = `${slider('قياس الزاوية', 0, 360, 1, 45, 'data-r="a"')}
      <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:6px">${[30, 90, 135, 180, 270].map((d) => `<button class="btn sm" data-a="${d}">${d}°</button>`).join('')}<button class="btn sm gold" data-r="prot">📐 المنقلة</button></div>`;
    const inp = ui.ctl.querySelector('[data-r=a]'); bindSlider(inp, (v) => set(v));
    ui.ctl.querySelectorAll('[data-a]').forEach((b) => (b.onclick = async () => { const from = +inp.value, to = +b.dataset.a; await tween(700, (e) => { inp.value = Math.round(from + (to - from) * e); inp.oninput(); }); }));
    ui.ctl.querySelector('[data-r=prot]').onclick = () => { prot.visible = !prot.visible; };
  }
  if (tab === 'quad') {
    ui.view({ yaw: 0, pitch: 1.05, dist: 11 });
    const S = { v: QUADS.square.v.map((p) => [...p]), shape: 'square' };
    const deco = new THREE.Group(); plane.add(deco);
    const fill = new THREE.Mesh(new THREE.BufferGeometry(), std(0xbde0fe, { side: THREE.DoubleSide, transparent: true, opacity: 0.8 })); plane.add(fill);
    const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
    const draw = () => {
      while (deco.children.length) dispose(deco, deco.children[0]);
      const V = S.v, sh = new THREE.Shape(V.map(([x, y]) => new THREE.Vector2(x, y))); fill.geometry.dispose(); fill.geometry = new THREE.ShapeGeometry(sh);
      const sides = V.map((p, i) => [p, V[(i + 1) % 4]]), L = sides.map(([a, b]) => len(a, b));
      // تجميع الأضلاع المتساوية بالألوان
      const groups = []; L.forEach((l, i) => { const gI = groups.findIndex((gg) => Math.abs(L[gg[0]] - l) < 0.03); gI >= 0 ? groups[gI].push(i) : groups.push([i]); });
      const GC = [0xd62828, 0x0e5a7a, 0x2a9d8f, 0x9b5de5];
      sides.forEach(([a, b], i) => {
        const gi = groups.findIndex((gg) => gg.includes(i)), l = L[i], m = new THREE.Mesh(new THREE.BoxGeometry(l, 0.1, 0.08), std(GC[gi]));
        m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.05); m.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]); deco.add(m);
      });
      // الزوايا القائمة
      let rights = 0;
      V.forEach((p, i) => {
        const a = V[(i + 3) % 4], b = V[(i + 1) % 4], u = [a[0] - p[0], a[1] - p[1]], w = [b[0] - p[0], b[1] - p[1]];
        const cos = (u[0] * w[0] + u[1] * w[1]) / (Math.hypot(...u) * Math.hypot(...w));
        if (Math.abs(cos) < 0.02) { rights++; const k = 0.35, un = u.map((x) => (x / Math.hypot(...u)) * k), wn = w.map((x) => (x / Math.hypot(...w)) * k); const sq = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(p[0] + un[0], p[1] + un[1], 0.1), new THREE.Vector3(p[0] + un[0] + wn[0], p[1] + un[1] + wn[1], 0.1), new THREE.Vector3(p[0] + wn[0], p[1] + wn[1], 0.1)]), new THREE.LineBasicMaterial({ color: 0x000000 })); deco.add(sq); }
      });
      // الأضلاع المتوازية: أسهم صغيرة
      const dir = ([a, b]) => { const d = [b[0] - a[0], b[1] - a[1]], n = Math.hypot(...d); return [d[0] / n, d[1] / n]; };
      let pairs = 0;
      [[0, 2], [1, 3]].forEach(([i, j]) => {
        const d1 = dir(sides[i]), d2 = dir(sides[j]);
        if (Math.abs(d1[0] * d2[1] - d1[1] * d2[0]) < 0.02) { pairs++; [i, j].forEach((s) => { const [a, b] = sides[s], c = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.32, 10), new THREE.MeshBasicMaterial({ color: 0x111111 })); const d = dir(sides[s]); c.position.set((a[0] + b[0]) / 2 + d[0] * (pairs - 1.5) * 0.3, (a[1] + b[1]) / 2 + d[1] * (pairs - 1.5) * 0.3, 0.18); c.rotation.z = Math.atan2(d[1], d[0]) - Math.PI / 2; deco.add(c); }); }
      });
      const eq = groups.filter((gg) => gg.length > 1).map((gg) => gg.length);
      const props = [eq.includes(4) ? 'الأضلاع الأربعة متساوية' : eq.length === 2 ? 'كل ضلعين متقابلين (أو متجاورين) متساويان' : eq.length ? 'ضلعان متساويان' : 'لا أضلاع متساوية', rights ? `${rights} زوايا قائمة` : 'لا زوايا قائمة', pairs === 2 ? 'زوجان من الأضلاع المتوازية' : pairs === 1 ? 'زوج واحد من الأضلاع المتوازية' : 'لا أضلاع متوازية'];
      ui.info(`<b>${QUADS[S.shape].name}</b><br>${props.map((p) => '• ' + p).join('<br>')}`);
      ui.ctl.querySelectorAll('[data-q]').forEach((b) => b.classList.toggle('primary', b.dataset.q === S.shape));
    };
    ui.ctl.innerHTML = `<div class="row" style="gap:6px;flex-wrap:wrap">${Object.entries(QUADS).map(([k, q]) => `<button class="btn sm" data-q="${k}">${q.name}</button>`).join('')}</div>
      <p class="small muted" style="margin:8px 0 0">الألوان: الأضلاع المتساوية لها اللون نفسه • ⬛ مربع صغير = زاوية قائمة • ▲ أسهم = أضلاع متوازية</p>`;
    let busy = false;
    ui.ctl.querySelectorAll('[data-q]').forEach((b) => (b.onclick = async () => {
      if (busy) return; busy = true; const from = S.v.map((p) => [...p]), to = QUADS[b.dataset.q].v; S.shape = b.dataset.q;
      await tween(900, (e) => { S.v = from.map((p, i) => [p[0] + (to[i][0] - p[0]) * e, p[1] + (to[i][1] - p[1]) * e]); draw(); });
      busy = false;
      const tips = { square: 'المربع: أضلاعه الأربعة متساوية وزواياه الأربع قائمة، فهو مستطيل ومعيّن في الوقت نفسه.', rect: 'المستطيل: زواياه الأربع قائمة، وكل ضلعين متقابلين متساويان ومتوازيان.', rhombus: 'المعيّن: أضلاعه الأربعة متساوية، وكل ضلعين متقابلين متوازيان، وزواياه ليست قائمة بالضرورة.', para: 'متوازي الأضلاع: كل ضلعين متقابلين متوازيان ومتساويان.', trap: 'شبه المنحرف: فيه زوج واحد فقط من الأضلاع المتوازية.', kite: 'الطائرة الورقية: كل ضلعين متجاورين متساويان، وليس فيها أضلاع متوازية.' };
      ui.say(tips[S.shape]);
    }));
    draw(); ui.say('اختر شكلًا رباعيًا وراقب كيف يتحول المربع إلى غيره، وما الخصائص التي تبقى أو تتغير.');
  }
  return { destroy() { dispose(scene, g); } };
}

// ======================= ٦) الميزان ذو الكفتين =======================
const ITEMS = {
  apple: { name: 'تفاحة', m: 100, hidden: true, color: 0xd62828, geo: () => new THREE.SphereGeometry(0.32, 20, 14) },
  orange: { name: 'برتقالة', m: 150, color: 0xf77f00, geo: () => new THREE.SphereGeometry(0.36, 20, 14) },
  box: { name: 'صندوق', m: 250, hidden: true, color: 0x8d6e4a, geo: () => new THREE.BoxGeometry(0.6, 0.5, 0.6) },
  w50: { name: '50 غ', m: 50, color: 0x9aa3ad, geo: () => new THREE.CylinderGeometry(0.18, 0.2, 0.3, 16) },
  w100: { name: '100 غ', m: 100, color: 0x9aa3ad, geo: () => new THREE.CylinderGeometry(0.24, 0.26, 0.36, 16) },
  w500: { name: '500 غ', m: 500, color: 0x78909c, geo: () => new THREE.CylinderGeometry(0.34, 0.36, 0.5, 18) },
};
function balance(stage, ui) {
  const { scene, tween } = stage, g = new THREE.Group(); scene.add(g); g.add(table(12, 7));
  ui.view({ yaw: 0, pitch: 0.3, dist: 12 }, new THREE.Vector3(0, 2.2, 0));
  const metal = std(0xc9a227, { metalness: 0.5, roughness: 0.35 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 4, 16), metal); post.position.y = 2; g.add(post);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.2, 0.2, 24), metal); foot.position.y = 0.1; g.add(foot);
  const beam = new THREE.Group(); beam.position.y = 4; g.add(beam);
  beam.add(new THREE.Mesh(new THREE.BoxGeometry(7, 0.14, 0.18), metal));
  const needle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1, 0.05), std(0xd62828)); needle.position.y = 0.55; beam.add(needle);
  const mkPan = () => { const p = new THREE.Group(); const dish = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1, 0.14, 28), metal); dish.castShadow = true; p.add(dish); const topP = new THREE.Vector3(0, 2.1, 0); for (const a of [0, 2.1, 4.2]) { const b = new THREE.Vector3(Math.cos(a) * 1.1, 0.07, Math.sin(a) * 1.1), d = topP.clone().sub(b); const s = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, d.length()), std(0x555555)); s.position.copy(b).addScaledVector(d, 0.5); s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); p.add(s); } g.add(p); return p; };
  const pans = { L: mkPan(), R: mkPan() };
  const load = { L: [], R: [] };
  const S = { ang: 0, target: 0, reveal: false };
  const mass = (side) => load[side].reduce((s, o) => s + ITEMS[o.k].m, 0);
  const desc = (side) => { const c = {}; load[side].forEach((o) => (c[o.k] = (c[o.k] || 0) + 1)); return Object.entries(c).map(([k, n]) => `${n} × ${ITEMS[k].name}`).join(' + ') || 'فارغة'; };
  const sideText = (side) => { const hid = load[side].some((o) => ITEMS[o.k].hidden) && !S.reveal; return `${desc(side)} = ${hid ? '؟' : mass(side) + ' غ'}`; };
  const arrange = (side) => load[side].forEach((o, i) => { const r = i < 4 ? 0.5 : 0.2, a = i * 1.9; o.mesh.position.set(Math.cos(a) * r * (i ? 1 : 0), 0.3 + Math.floor(i / 6) * 0.55, Math.sin(a) * r * (i ? 1 : 0)); });
  const update = () => {
    const d = mass('R') - mass('L'); S.target = clamp(d / 600, -1, 1) * 0.32;
    const eqTxt = d === 0 ? '⚖️ الكفتان متزنتان' : d > 0 ? 'الكفة اليمنى أثقل' : 'الكفة اليسرى أثقل';
    ui.info(`اليسرى: ${sideText('L')}<br>اليمنى: ${sideText('R')}<br><b>${eqTxt}</b>`);
    if (d === 0 && load.L.length && load.R.length) {
      const solveFor = (a, b) => { const ks = [...new Set(load[a].map((o) => o.k))]; if (ks.length === 1 && ITEMS[ks[0]].hidden && !load[b].some((o) => ITEMS[o.k].hidden)) return `إذن ${load[a].length} × ${ITEMS[ks[0]].name} = ${mass(b)} غ، فكتلة ${ITEMS[ks[0]].name === 'تفاحة' ? 'التفاحة الواحدة' : 'الصندوق الواحد'} = ${mass(b)} ÷ ${load[a].length} = ${mass(b) / load[a].length} غ.`; return ''; };
      ui.say(`الميزان متزن: الكتلة في الكفتين متساوية. ${solveFor('L', 'R') || solveFor('R', 'L')}`);
    } else ui.say(d === 0 ? 'ضع أشياء في الكفتين.' : `الكفة ${d > 0 ? 'اليمنى' : 'اليسرى'} أثقل، فتنخفض. أضف أو أزل أشياء حتى يتزن الميزان.`);
  };
  const add = (side, k) => { if (load[side].length >= 12) return; const it = ITEMS[k], m = new THREE.Mesh(it.geo(), std(it.color, k.startsWith('w') ? { metalness: 0.6 } : {})); m.castShadow = true; pans[side].add(m); load[side].push({ k, mesh: m }); arrange(side); update(); };
  const pop = (side) => { const o = load[side].pop(); if (o) { dispose(pans[side], o.mesh); update(); } };
  stage.onFrame.add((dt) => {
    S.ang += (S.target - S.ang) * Math.min(1, dt * 4); beam.rotation.z = -S.ang;
    for (const [side, sx] of [['L', -3.3], ['R', 3.3]]) { const x = sx * Math.cos(S.ang), y = 4 - sx * Math.sin(S.ang); pans[side].position.set(x, y - 2.1, 0); }
  });
  ui.ctl.innerHTML = `<div class="row" style="gap:6px;flex-wrap:wrap;align-items:center"><b>أضف إلى الكفة اليسرى:</b>${Object.entries(ITEMS).map(([k, it]) => `<button class="btn sm" data-add="L,${k}">${it.name}</button>`).join('')}<button class="btn sm danger" data-pop="L">↩️ أزل</button></div>
    <div class="row" style="gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px"><b>أضف إلى الكفة اليمنى:</b>${Object.entries(ITEMS).map(([k, it]) => `<button class="btn sm" data-add="R,${k}">${it.name}</button>`).join('')}<button class="btn sm danger" data-pop="R">↩️ أزل</button></div>
    <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:8px"><b>مسائل:</b><button class="btn sm gold" data-ex="apples">3 تفاحات و برتقالتان</button><button class="btn sm gold" data-ex="boxes">صناديق وأوزان</button><button class="btn sm" data-r="reveal">👁️ اكشف الكتل المجهولة</button><button class="btn sm" data-ex="">امسح</button></div>`;
  ui.ctl.querySelectorAll('[data-add]').forEach((b) => (b.onclick = () => { const [s, k] = b.dataset.add.split(','); add(s, k); }));
  ui.ctl.querySelectorAll('[data-pop]').forEach((b) => (b.onclick = () => pop(b.dataset.pop)));
  ui.ctl.querySelector('[data-r=reveal]').onclick = () => { S.reveal = !S.reveal; update(); };
  ui.ctl.querySelectorAll('[data-ex]').forEach((b) => (b.onclick = () => {
    for (const s of ['L', 'R']) while (load[s].length) pop(s);
    S.reveal = false;
    if (b.dataset.ex === 'apples') { for (let i = 0; i < 3; i++) add('L', 'apple'); for (let i = 0; i < 2; i++) add('R', 'orange'); ui.say('الميزان متزن: 3 تفاحات متماثلة في كفة، وبرتقالتان (150 غ لكل منهما) في الأخرى. ما كتلة التفاحة الواحدة؟ ' + 'البرتقالتان = 300 غ، فالتفاحات الثلاث = 300 غ، والتفاحة = 300 ÷ 3 = 100 غ.'); }
    if (b.dataset.ex === 'boxes') { for (let i = 0; i < 2; i++) add('L', 'box'); add('R', 'w500'); ui.say('صندوقان متماثلان يتزنان مع ثقل 500 غ. ما كتلة الصندوق الواحد؟ 500 ÷ 2 = 250 غ.'); }
    update();
  }));
  update(); ui.say('الميزان يتزن عندما تتساوى الكتلة في الكفتين. أضف تفاحًا وأوزانًا، أو جرّب المسائل الجاهزة.');
  return { destroy() { dispose(scene, g); } };
}

// ======================= الصفحة =======================
const DEFS = {
  frac: { title: 'الكسور', tabs: [['part', '🥧 الكسر جزء من كل'], ['compare', '⚖️ مقارنة الكسور'], ['share', '🍽️ التوزيع بالتساوي']], mount: fractions },
  cubes: { title: 'المكعبات والمجسمات والحجم', tabs: [['build', '🧱 ابنِ وعُدّ المكعبات'], ['volume', '📦 الحجم'], ['net', '📄 شبكة المكعب']], mount: cubes },
  area: { title: 'المساحة والمحيط', mount: area },
  graph: { title: 'التمثيل بالأعمدة: الوسط والوسيط والمنوال', mount: graph },
  angles: { title: 'الزوايا والأشكال الرباعية', tabs: [['angle', '📐 أنواع الزوايا'], ['quad', '🔷 الأشكال الرباعية']], mount: angles },
  balance: { title: 'الميزان ذو الكفتين', mount: balance },
};
export async function viewMath(root, app, kind) {
  const d = DEFS[kind] || DEFS.frac, p = qs();
  return lessonPage(root, { title: d.title, tabs: d.tabs || null, tab0: p.get('tab'), mount: d.mount });
}
