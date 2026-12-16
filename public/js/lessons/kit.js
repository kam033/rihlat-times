// قالب مشترك لصفحات الدروس التفاعلية ثلاثية الأبعاد
import * as THREE from 'three';
import { el, esc } from '../ui.js';
import { makeStage, textSprite, bindPointer } from './reflect3d.js';

export { THREE, el, esc, makeStage, textSprite, bindPointer };
export const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
export const qs = () => new URLSearchParams(location.hash.split('?')[1] || '');
export const clamp = THREE.MathUtils.clamp;
const AR = '٠١٢٣٤٥٦٧٨٩';
export const ar = (n) => String(n); // الأرقام كما في بقية الموقع

/** كسر عمودي بخط HTML */
export const fracHtml = (a, b) => `<span class="frac"><span>${a}</span><span>${b}</span></span>`;

/**
 * يبني صفحة الدرس: عنوان، تبويبات اختيارية، المشهد، سطر الشرح، ولوحة التحكم.
 * mount(stage, ui, tab) يعيد كائنًا فيه destroy()، ويُستدعى من جديد عند تغيير التبويب.
 */
export async function lessonPage(root, { title, tabs = null, tab0 = null, stageOpts = {}, mount }) {
  root.innerHTML = '';
  const page = el(`<div class="page lesson3d">
    <a href="javascript:history.back()" class="btn sm ghost">→ رجوع</a>
    <h1 style="margin-top:10px">🧊 درس تفاعلي: ${esc(title)}</h1>
    ${tabs ? `<div class="row" role="tablist" style="gap:8px;margin:8px 0 12px;flex-wrap:wrap">${tabs.map(([k, l]) => `<button class="btn" data-tab="${k}" role="tab">${esc(l)}</button>`).join('')}</div>` : ''}
    <div class="card" style="padding:0;overflow:hidden;position:relative">
      <div data-r="cv" style="width:100%;line-height:0"></div>
      <div style="position:absolute;top:10px;left:10px;display:flex;gap:6px">
        <button class="btn sm" data-z="in" aria-label="تكبير">＋</button><button class="btn sm" data-z="out" aria-label="تصغير">－</button><button class="btn sm" data-z="reset" aria-label="إعادة الكاميرا">🎥</button>
      </div>
      <div data-r="info" style="position:absolute;top:10px;right:12px;max-width:60%;background:rgba(255,255,255,.93);padding:6px 12px;border-radius:12px;font-weight:700;line-height:1.7" hidden></div>
    </div>
    <p class="notice" data-r="say" aria-live="polite" style="margin-top:10px"></p>
    <div data-r="ctl" class="card" style="margin-top:10px"></div>
    <p class="small muted" style="margin-top:6px">💡 اسحب داخل المشهد لتدوير الكاميرا، وانقر مرتين لإعادتها.</p>
  </div>`);
  root.appendChild(page);
  const $ = (s) => page.querySelector(s);
  const stage = makeStage($('[data-r=cv]'), stageOpts);
  page.querySelectorAll('[data-z]').forEach((b) => (b.onclick = () => (b.dataset.z === 'reset' ? stage.reset() : stage.zoom(b.dataset.z === 'in' ? 0.85 : 1.18))));
  const infoEl = $('[data-r=info]');
  const ui = {
    say: (t) => { $('[data-r=say]').textContent = t; },
    info: (h) => { infoEl.hidden = !h; infoEl.innerHTML = h || ''; },
    ctl: $('[data-r=ctl]'),
    view(v, target) { Object.assign(stage.view, v); stage.view.def = { ...v }; if (target) stage.view.target.copy(target); stage.reset(); },
  };
  let cur = null, pointerBound = false;
  // مستمع مؤشر واحد للصفحة، والدرس الحالي يحدد ما يُسحب أو يُنقر
  const handlers = { pick: null, onDrag: null, onDrop: null, onClick: null };
  ui.pointer = (h) => { Object.assign(handlers, { pick: null, onDrag: null, onDrop: null, onClick: null }, h); };
  if (!pointerBound) { pointerBound = true; bindPointer(stage, { pick: () => handlers.pick && handlers.pick(), onDrag: (p) => handlers.onDrag && handlers.onDrag(p), onDrop: () => handlers.onDrop && handlers.onDrop(), onClick: (r) => handlers.onClick && handlers.onClick(r) }); }
  const go = (k) => {
    if (cur && cur.destroy) cur.destroy();
    ui.pointer({}); ui.info(''); ui.ctl.innerHTML = ''; stage.onFrame.clear(); stage.post.clear();
    stage.view.target.set(0, 0, 0);
    page.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('primary', b.dataset.tab === k));
    cur = mount(stage, ui, k);
  };
  page.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => go(b.dataset.tab)));
  go(tab0 || (tabs ? tabs[0][0] : null));
  return () => { if (cur && cur.destroy) cur.destroy(); stage.destroy(); };
}

/** يزيل مجموعة من المشهد ويحرر مواردها */
export function dispose(scene, g) {
  scene.remove(g);
  g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); }); });
}
/** منزلق بعنوان يعيد عنصر الإدخال */
export const slider = (label, min, max, step, val, extra = '') => `<label style="display:inline-flex;gap:8px;align-items:center;margin:4px 10px 4px 0"><b>${label}</b> <input type="range" min="${min}" max="${max}" step="${step}" value="${val}" ${extra} style="width:160px"> <output style="min-width:2.5em;font-weight:700"></output></label>`;
export function bindSlider(input, fn) { const out = input.parentElement.querySelector('output'); const f = () => { if (out) out.textContent = input.value; fn(+input.value); }; input.oninput = f; f(); return f; }
