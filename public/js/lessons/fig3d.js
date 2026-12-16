// عرض أشكال الأسئلة بالأبعاد الثلاثة (بارز): تُفصل ألوان الشكل إلى طبقات، وتُرفع كل طبقة إلى ارتفاع مختلف،
// فيدوّرها الطالب ويحرّك الإضاءة. يعمل كله في المتصفح دون إنترنت، ولا يضيف أي معلومة ليست في الشكل نفسه.
import * as THREE from 'three';
import { modal } from '../ui.js';
import { makeStage, bindPointer } from './reflect3d.js';

/** يحلل الصورة إلى خريطة ارتفاعات من طبقات الألوان */
export function heightMap(img, gw) {
  const gh = Math.max(8, Math.round((gw * img.height) / img.width));
  const c = document.createElement('canvas'); c.width = gw; c.height = gh;
  const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, gw, gh); x.drawImage(img, 0, 0, gw, gh);
  const px = x.getImageData(0, 0, gw, gh).data, N = gw * gh;
  const col = (i) => [px[i * 4], px[i * 4 + 1], px[i * 4 + 2]];
  const lum = ([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b;
  const sat = ([r, g, b]) => Math.max(r, g, b) - Math.min(r, g, b);
  // تجميع الألوان (k-means مبسّط على الألوان غير البيضاء وغير الداكنة جدًا)
  const K = 7, cent = [];
  for (let k = 0; k < K; k++) { const i = Math.floor(((k + 0.5) / K) * N); cent.push(col(i).slice()); }
  const kind = new Int8Array(N); // 0 خلفية بيضاء، 1 حبر (خطوط ونصوص)، 2 لون
  for (let i = 0; i < N; i++) { const p = col(i), L = lum(p), sa = sat(p); kind[i] = sa < 25 ? (L > 150 ? 0 : 1) : L < 70 && sa < 60 ? 1 : 2; }
  // النقاط الملوّنة المعزولة (حواف الكتابة والخطوط) ليست طبقات: تُعامل حبرًا
  { const k2 = kind.slice(); for (let y = 1; y < gh - 1; y++) for (let xx = 1; xx < gw - 1; xx++) { const i = y * gw + xx; if (kind[i] !== 2) continue; let n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (kind[i + dy * gw + dx] === 2) n++; if (n < 6) k2[i] = 1; } kind.set(k2); }
  // مكوّنات متصلة لنوع معيّن من البكسلات
  const comps = (want) => {
    const seen = new Int32Array(N).fill(-1), list = [];
    for (let s = 0; s < N; s++) {
      if (kind[s] !== want || seen[s] >= 0) continue;
      const id = list.length, q = [s], px2 = []; seen[s] = id;
      let border = false;
      while (q.length) { const i = q.pop(); px2.push(i); const y = (i / gw) | 0, xx = i - y * gw; if (!y || !xx || y === gh - 1 || xx === gw - 1) border = true;
        for (const j of [i - 1, i + 1, i - gw, i + gw]) { if (j < 0 || j >= N || seen[j] >= 0 || kind[j] !== want) continue; if ((j === i - 1 && xx === 0) || (j === i + 1 && xx === gw - 1)) continue; seen[j] = id; q.push(j); } }
      list.push({ px: px2, border });
    }
    return list;
  };
  // ١) الأشكال الداكنة المصمتة (مثل هرم أو مكعب مظلل) ليست خطوطًا: ترتفع
  for (const c0 of comps(1)) {
    if (c0.px.length < N * 0.004) continue;
    let inner = 0; for (const i of c0.px) if (kind[i - 1] === 1 && kind[i + 1] === 1 && kind[i - gw] === 1 && kind[i + gw] === 1) inner++;
    if (inner / c0.px.length > 0.35) for (const i of c0.px) kind[i] = 3;
  }
  // ٢) المساحات البيضاء المحاطة بخطوط (مربعات المخططات، كفتا الميزان، أشكال مرسومة) ترتفع فوق الخلفية
  let outside = 0;
  for (const c0 of comps(0)) {
    if (c0.border) { outside += c0.px.length; continue; }
    if (c0.px.length > N * 0.002) for (const i of c0.px) kind[i] = 4;
  }
  const photo = outside < N * 0.05; // صورة ملوّنة كاملة بلا خلفية بيضاء
  const lab = new Int8Array(N).fill(-1);
  for (let it = 0; it < 8; it++) {
    const sum = cent.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < N; i++) {
      if (kind[i] !== 2) continue; const p = col(i); let best = 0, bd = 1e9;
      for (let k = 0; k < K; k++) { const d = (p[0] - cent[k][0]) ** 2 + (p[1] - cent[k][1]) ** 2 + (p[2] - cent[k][2]) ** 2; if (d < bd) { bd = d; best = k; } }
      lab[i] = best; const s = sum[best]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++;
    }
    sum.forEach((s, k) => { if (s[3]) cent[k] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; });
  }
  // ارتفاع كل طبقة: الأكثر تشبعًا وغمقًا أعلى، لتبرز المناطق الملوّنة فوق الخلفية
  const order = cent.map((c0, k) => ({ k, score: sat(c0) * 0.6 + (255 - lum(c0)) * 0.4 })).sort((a, b) => a.score - b.score);
  const lvl = new Float32Array(K); order.forEach((o, r) => { lvl[o.k] = 0.25 + (0.75 * (r + 1)) / K; });
  let H = new Float32Array(N).fill(NaN);
  for (let i = 0; i < N; i++) H[i] = kind[i] === 0 ? 0 : kind[i] === 2 ? lvl[lab[i]] : kind[i] === 3 ? 0.7 : kind[i] === 4 ? 0.45 : NaN;
  // الحبر (الخطوط والكتابة) يأخذ ارتفاع ما حوله فيبقى مقروءًا
  for (let pass = 0; pass < 6; pass++) {
    const nH = H.slice();
    for (let y = 0; y < gh; y++) for (let xx = 0; xx < gw; xx++) {
      const i = y * gw + xx; if (!Number.isNaN(H[i])) continue; let s = 0, n = 0;
      let zero = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const X = xx + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= gw || Y >= gh) continue; const v = H[Y * gw + X]; if (!Number.isNaN(v)) { if (v === 0) zero++; s += v; n++; } }
      if (n) nH[i] = zero * 2 >= n ? 0 : s / n;
    }
    H = nH;
  }
  for (let i = 0; i < N; i++) if (Number.isNaN(H[i])) H[i] = 0;
  // تنعيم خفيف لحواف الطبقات
  for (let pass = 0; pass < (photo ? 6 : 2); pass++) {
    const nH = H.slice();
    for (let y = 1; y < gh - 1; y++) for (let xx = 1; xx < gw - 1; xx++) { const i = y * gw + xx; nH[i] = (H[i] * 4 + H[i - 1] + H[i + 1] + H[i - gw] + H[i + gw]) / 8; }
    H = nH;
  }
  return { H, gw, gh, layers: order.length };
}

/** يفصل الشكل إلى أجزائه (كل حيوان أو جسم في إطاره) ليُعرض كل جزء بطاقة منبثقة تتحرك */
export function segmentParts(img) {
  const sw = Math.min(240, img.width), sc = sw / img.width, sh = Math.max(4, Math.round(img.height * sc)), N = sw * sh;
  const c = document.createElement('canvas'); c.width = sw; c.height = sh;
  const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, sw, sh); x.drawImage(img, 0, 0, sw, sh);
  const px = x.getImageData(0, 0, sw, sh).data;
  // لون الخلفية يُقدَّر من حواف الصورة (قد تكون ورقًا رماديًا أو ملوّنًا فاتحًا وليست بيضاء دائمًا)
  const edge = [];
  for (let xx = 0; xx < sw; xx++) for (const y of [0, 1, sh - 2, sh - 1]) edge.push(y * sw + xx);
  for (let y = 0; y < sh; y++) for (const xx of [0, 1, sw - 2, sw - 1]) edge.push(y * sw + xx);
  const med = [0, 1, 2].map((k) => { const v = edge.map((i) => px[i * 4 + k]).sort((p, q) => p - q); return v[v.length >> 1]; });
  const bgL = 0.299 * med[0] + 0.587 * med[1] + 0.114 * med[2];
  const isBg = (r, g, b) => { const L = 0.299 * r + 0.587 * g + 0.114 * b; if (L > 232 && Math.max(r, g, b) - Math.min(r, g, b) < 22) return true; return bgL > 170 && Math.abs(r - med[0]) + Math.abs(g - med[1]) + Math.abs(b - med[2]) < 42; };
  let m = new Uint8Array(N); for (let i = 0; i < N; i++) m[i] = isBg(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]) ? 0 : 1;
  // توسيع بسيط حتى تتصل أجزاء الرسم الواحد (خطوط الحيوان المتقطعة)
  for (let pass = 0; pass < 2; pass++) {
    const d = m.slice();
    for (let y = 0; y < sh; y++) for (let xx = 0; xx < sw; xx++) {
      if (m[y * sw + xx]) continue;
      outer: for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = xx + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < sw && Y < sh && m[Y * sw + X]) { d[y * sw + xx] = 1; break outer; } }
    }
    m = d;
  }
  const findComps = (mask) => {
    const lab = new Int32Array(N).fill(-1), list = [];
    for (let s0 = 0; s0 < N; s0++) {
      if (!mask[s0] || lab[s0] >= 0) continue;
      const id = list.length, q = [s0]; lab[s0] = id; let n = 0, x0 = sw, y0 = sh, x1 = 0, y1 = 0;
      while (q.length) {
        const i = q.pop(); n++; const y = (i / sw) | 0, xx = i - y * sw;
        x0 = Math.min(x0, xx); x1 = Math.max(x1, xx); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        if (xx > 0 && mask[i - 1] && lab[i - 1] < 0) { lab[i - 1] = id; q.push(i - 1); }
        if (xx < sw - 1 && mask[i + 1] && lab[i + 1] < 0) { lab[i + 1] = id; q.push(i + 1); }
        if (y > 0 && mask[i - sw] && lab[i - sw] < 0) { lab[i - sw] = id; q.push(i - sw); }
        if (y < sh - 1 && mask[i + sw] && lab[i + sw] < 0) { lab[i + sw] = id; q.push(i + sw); }
      }
      list.push({ id, n, x0, y0, x1, y1 });
    }
    return { lab, list };
  };
  const good = (p) => p.n >= N * 0.012 && (p.x1 - p.x0 + 1) * (p.y1 - p.y0 + 1) <= N * 0.7 && p.x1 - p.x0 >= 6 && p.y1 - p.y0 >= 6;
  let { lab: label, list: parts } = findComps(m);
  let keep = parts.filter(good);
  // الأجزاء متصلة بأسهم أو خطوط رفيعة؟ نآكل القناع حتى تنفصل، ثم يعود كل جزء إلى حجمه الكامل
  if (keep.length < 2) {
    let er = m;
    for (let e = 1; e <= 4 && keep.length < 2; e++) {
      const n2 = er.slice();
      for (let y = 0; y < sh; y++) for (let xx = 0; xx < sw; xx++) { const i = y * sw + xx; if (!er[i]) continue; if (!xx || !y || xx === sw - 1 || y === sh - 1 || !er[i - 1] || !er[i + 1] || !er[i - sw] || !er[i + sw]) n2[i] = 0; }
      er = n2;
      const r = findComps(er), seeds = r.list.filter((p) => p.n >= N * 0.004);
      if (seeds.length < 2) continue;
      const lab2 = new Int32Array(N).fill(-1), q = [];
      for (let i = 0; i < N; i++) { const id = r.lab[i]; if (id >= 0 && seeds.some((p) => p.id === id)) { lab2[i] = id; q.push(i); } }
      for (let h = 0; h < q.length; h++) { const i = q[h], y = (i / sw) | 0, xx = i - y * sw; for (const j of [xx > 0 ? i - 1 : -1, xx < sw - 1 ? i + 1 : -1, i - sw, i + sw]) { if (j < 0 || j >= N || !m[j] || lab2[j] >= 0) continue; lab2[j] = lab2[i]; q.push(j); } }
      const list = seeds.map((p) => ({ id: p.id, n: 0, x0: sw, y0: sh, x1: 0, y1: 0 })), byId = new Map(list.map((p) => [p.id, p]));
      for (let i = 0; i < N; i++) { const p = byId.get(lab2[i]); if (!p) continue; const y = (i / sw) | 0, xx = i - y * sw; p.n++; p.x0 = Math.min(p.x0, xx); p.x1 = Math.max(p.x1, xx); p.y0 = Math.min(p.y0, y); p.y1 = Math.max(p.y1, y); }
      label = lab2; parts = list; keep = list.filter(good);
    }
  }
  if (keep.length < 2 || keep.length > 24) return null;
  // ملء الفراغات داخل كل جزء (داخل الإطار أو جسم الحيوان) حتى تصير البطاقة مصمتة
  const owner = new Int32Array(N).fill(-1);
  for (const p of keep) {
    const bx0 = Math.max(0, p.x0 - 1), by0 = Math.max(0, p.y0 - 1), bx1 = Math.min(sw - 1, p.x1 + 1), by1 = Math.min(sh - 1, p.y1 + 1), bw = bx1 - bx0 + 1, bh = by1 - by0 + 1;
    const out = new Uint8Array(bw * bh), q = [];
    for (let yy = 0; yy < bh; yy++) for (let xx = 0; xx < bw; xx++) {
      if (yy && xx && yy !== bh - 1 && xx !== bw - 1) continue;
      if (label[(by0 + yy) * sw + bx0 + xx] !== p.id) { out[yy * bw + xx] = 1; q.push(yy * bw + xx); }
    }
    while (q.length) {
      const k = q.pop(), yy = (k / bw) | 0, xx = k - yy * bw;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = xx + dx, Y = yy + dy; if (X < 0 || Y < 0 || X >= bw || Y >= bh) continue; const kk = Y * bw + X; if (out[kk] || label[(by0 + Y) * sw + bx0 + X] === p.id) continue; out[kk] = 1; q.push(kk); }
    }
    for (let yy = 0; yy < bh; yy++) for (let xx = 0; xx < bw; xx++) if (!out[yy * bw + xx]) owner[(by0 + yy) * sw + bx0 + xx] = p.id;
  }
  // بالدقة الكاملة: بطاقة لكل جزء، وخلفية يُمحى منها الجزء
  const W = img.width, H = img.height, fc = document.createElement('canvas'); fc.width = W; fc.height = H;
  const fx = fc.getContext('2d', { willReadFrequently: true }); fx.fillStyle = '#fff'; fx.fillRect(0, 0, W, H); fx.drawImage(img, 0, 0);
  const full = fx.getImageData(0, 0, W, H), fd = full.data;
  const res = keep.map((p) => {
    const X0 = Math.floor(p.x0 / sc), Y0 = Math.floor(p.y0 / sc), X1 = Math.min(W - 1, Math.ceil((p.x1 + 1) / sc)), Y1 = Math.min(H - 1, Math.ceil((p.y1 + 1) / sc));
    const cv = document.createElement('canvas'); cv.width = X1 - X0 + 1; cv.height = Y1 - Y0 + 1;
    return { ...p, X0, Y0, X1, Y1, cv, data: cv.getContext('2d').createImageData(cv.width, cv.height) };
  });
  const byId = new Map(res.map((r) => [r.id, r]));
  for (let Y = 0; Y < H; Y++) {
    const gy = Math.min(sh - 1, Math.floor(Y * sc));
    for (let X = 0; X < W; X++) {
      const o = owner[gy * sw + Math.min(sw - 1, Math.floor(X * sc))]; if (o < 0) continue;
      const r = byId.get(o), i = (Y * W + X) * 4;
      if (X < r.X0 || X > r.X1 || Y < r.Y0 || Y > r.Y1) continue;
      const j = ((Y - r.Y0) * r.cv.width + (X - r.X0)) * 4;
      r.data.data[j] = fd[i]; r.data.data[j + 1] = fd[i + 1]; r.data.data[j + 2] = fd[i + 2]; r.data.data[j + 3] = 255;
      fd[i] = fd[i + 1] = fd[i + 2] = 246;
    }
  }
  res.forEach((r) => r.cv.getContext('2d').putImageData(r.data, 0, 0)); fx.putImageData(full, 0, 0);
  // ترتيب القراءة من اليمين إلى اليسار
  return { parts: res.sort((a, b) => (b.X0 + b.X1) - (a.X0 + a.X1)), base: fc, W, H };
}

/** يفتح نافذة العرض ثلاثي الأبعاد لشكل {dataURL,width,height} */
export async function open3dFigure(fig) {
  let alive = true, stage = null, tex = null, cleanupParts = null;
  const cleanup = () => { if (!alive) return; alive = false; try { if (cleanupParts) cleanupParts(); if (tex) tex.dispose(); if (stage) stage.destroy(); } catch { /* أُغلقت النافذة قبل التحميل */ } };
  const m = modal(`<h3>🧊 الشكل بالأبعاد الثلاثة</h3>
    <div data-r="cv" style="width:100%;line-height:0;border-radius:12px;overflow:hidden;position:relative"></div>
    <div class="row" style="gap:10px;flex-wrap:wrap;align-items:center;margin-top:10px">
      <button class="btn sm sea" data-r="parts" hidden>🐾 حرّك الأجزاء</button>
      <label style="display:inline-flex;gap:8px;align-items:center" data-r="depthL"><b>ارتفاع الطبقات</b> <input type="range" min="0" max="100" value="0" data-r="depth" style="width:160px"></label>
      <label style="display:inline-flex;gap:8px;align-items:center"><b>اتجاه الضوء</b> <input type="range" min="0" max="360" value="135" data-r="light" style="width:140px"></label>
      <button class="btn sm gold" data-r="spin">🔄 دوران تلقائي</button>
      <button class="btn sm" data-r="reset">🎥 إعادة</button>
    </div>
    <p class="small muted" data-r="hint" style="margin:8px 0 0">اسحب الشكل لتدويره ورؤيته من كل الجهات. الألوان المختلفة في الشكل تظهر طبقات بارزة بارتفاعات مختلفة، والشكل نفسه لم يتغير.</p>
    <div class="actions"><button class="btn" data-close>إغلاق</button></div>`, { wide: true, onClose: cleanup });
  const $ = (s) => m.root.querySelector(s);
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = fig.dataURL; });
  if (!alive) return;
  stage = makeStage($('[data-r=cv]'), { bg: 0x1d2433, fog: false });
  const { scene, view } = stage;
  stage.sun.position.set(-6, 10, 8); stage.sun.intensity = 2.4;
  const aspect = img.height / img.width, W = 10, Hh = W * aspect;
  const gw = Math.min(220, Math.max(80, Math.round(img.width / 4)));
  const hm = heightMap(img, gw);
  tex = new THREE.Texture(img); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.needsUpdate = true;
  const geo = new THREE.PlaneGeometry(W, Hh, hm.gw - 1, hm.gh - 1);
  const pos = geo.attributes.position, base = Float32Array.from(pos.array);
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; mesh.receiveShadow = true;
  const holder = new THREE.Group(); holder.rotation.x = -Math.PI / 2; holder.add(mesh); scene.add(holder);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, 0.35, Hh + 0.3), new THREE.MeshStandardMaterial({ color: 0x3a3f4b, roughness: 0.9 })); slab.position.y = -0.2; slab.receiveShadow = true; scene.add(slab);
  Object.assign(view, { yaw: 0, pitch: 1.25, dist: Math.max(W, Hh) * 1.25 }); view.def = { yaw: 0.45, pitch: 0.75, dist: Math.max(W, Hh) * 1.2 };
  const S = { depth: 0, spin: false };
  const apply = () => {
    const amp = S.depth * W * 0.06;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, base[i * 3 + 2] + hm.H[i] * amp);
    pos.needsUpdate = true; geo.computeVertexNormals();
  };
  const depthIn = $('[data-r=depth]'), lightIn = $('[data-r=light]');
  depthIn.oninput = () => { S.depth = +depthIn.value / 100; apply(); };
  lightIn.oninput = () => { const a = (+lightIn.value * Math.PI) / 180; stage.sun.position.set(Math.cos(a) * 10, 9, Math.sin(a) * 10); };
  $('[data-r=spin]').onclick = () => { S.spin = !S.spin; };
  $('[data-r=reset]').onclick = () => stage.reset();
  stage.onFrame.add((dt) => { if (S.spin) view.yaw += dt * 0.4; });

  // ---------- الأجزاء المتحركة (كتاب منبثق) ----------
  const seg = segmentParts(img);
  let cards = [];
  const partsBtn = $('[data-r=parts]'), hint = $('[data-r=hint]');
  const label = () => `🐾 حرّك الأجزاء (${seg.parts.length})`;
  if (seg) { partsBtn.hidden = false; partsBtn.textContent = label(); }
  const toWorld = (X, Y) => new THREE.Vector3(-W / 2 + (X / img.width) * W, 0, -Hh / 2 + (Y / img.height) * Hh);
  async function partsOn() {
    const baseTex = new THREE.CanvasTexture(seg.base); baseTex.colorSpace = THREE.SRGBColorSpace; mat.map = baseTex; mat.needsUpdate = true;
    S.depth = 0; depthIn.value = 0; apply(); $('[data-r=depthL]').hidden = true;
    hint.textContent = 'انبثقت أجزاء الشكل من الصفحة وصارت تتحرك. انقر على أي جزء ليقفز ويدور، واسحب لتدوير المشهد.';
    cards = seg.parts.map((p, i) => {
      const t = new THREE.CanvasTexture(p.cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      const bw = ((p.X1 - p.X0 + 1) / img.width) * W, bh = ((p.Y1 - p.Y0 + 1) / img.height) * Hh;
      const card = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.7 }));
      card.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: t, alphaTest: 0.5 });
      card.castShadow = true; card.rotation.x = -Math.PI / 2; card.position.set(0, 0.02, -bh / 2);
      const pivot = new THREE.Group(); pivot.position.copy(toWorld((p.X0 + p.X1) / 2, p.Y1)).setY(0.01); pivot.add(card); scene.add(pivot);
      return { pivot, card, t, i, lift: 0, hop: 0, spin: 0 };
    });
    for (const c of cards) { stage.tween(700, (e) => { c.lift = e; }); await stage.tween(220, () => {}); }
  }
  function partsOff() {
    for (const c of cards) { scene.remove(c.pivot); c.card.geometry.dispose(); c.card.material.dispose(); c.card.customDepthMaterial.dispose(); c.t.dispose(); }
    cards = []; if (mat.map !== tex) mat.map.dispose(); mat.map = tex; mat.needsUpdate = true; $('[data-r=depthL]').hidden = false;
  }
  cleanupParts = () => { if (cards.length) partsOff(); };
  let turn = 0, nextHop = 1.2;
  stage.onFrame.add((dt, time) => {
    if (!cards.length) return;
    nextHop -= dt; if (nextHop <= 0) { nextHop = 1.3; cards[turn++ % cards.length].hop = 1; }
    for (const c of cards) {
      c.hop = Math.max(0, c.hop - dt * 1.6); c.spin = Math.max(0, c.spin - dt * 1.2);
      const h = Math.sin(c.hop * Math.PI) * 0.7;
      c.pivot.rotation.set(1.2 * c.lift, c.spin > 0 ? Math.PI * 2 * (1 - c.spin) : 0, Math.sin(time * 2.2 + c.i * 1.7) * 0.07 * c.lift);
      c.pivot.position.y = 0.01 + h + Math.abs(Math.sin(time * 3 + c.i)) * 0.06 * c.lift;
      c.card.scale.set(1 + h * 0.08, 1 - h * 0.05, 1);
    }
  });
  bindPointer(stage, { onClick: (ray) => { if (!cards.length) return; const hit = ray.intersectObjects(cards.map((c) => c.card))[0]; if (!hit) return; const c = cards.find((k) => k.card === hit.object); c.hop = 1; c.spin = 1; } });
  partsBtn.onclick = async () => {
    if (cards.length) { partsOff(); partsBtn.textContent = label(); hint.textContent = 'اسحب الشكل لتدويره ورؤيته من كل الجهات.'; }
    else { partsBtn.textContent = '📄 أعد الأجزاء إلى الصفحة'; await partsOn(); }
  };

  // حركة افتتاحية: تنبثق الأجزاء إن وُجدت، وإلا ترتفع الطبقات تدريجيًا
  stage.reset();
  if (seg) { partsBtn.textContent = '📄 أعد الأجزاء إلى الصفحة'; await stage.tween(600, () => {}); if (alive) await partsOn(); }
  else await stage.tween(1600, (e) => { depthIn.value = Math.round(e * 70); S.depth = e * 0.7; apply(); });
}
