// عارض PDF مبني على pdf.js مع تحديد مستطيل من الصفحة وقصّه صورةً
import { el, esc } from './ui.js';

const pdfjsLib = window.pdfjsLib;
if (pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

const docCache = new Map();
export function loadDoc(url) {
  if (!pdfjsLib) return Promise.reject(new Error('تعذّر تحميل مكتبة عرض PDF. تحقّق من الاتصال بالإنترنت.'));
  if (!docCache.has(url)) {
    const p = pdfjsLib.getDocument({ url, withCredentials: true }).promise.catch((e) => { docCache.delete(url); throw e; });
    docCache.set(url, p);
  }
  return docCache.get(url);
}
export function forgetDoc(url) { docCache.delete(url); }

/** يقصّ منطقة (إحداثيات نسبية 0..1 من أعلى يسار الصفحة) ويعيد {dataURL, width, height} */
export async function renderCrop(url, crop, maxW = 1400) {
  const doc = await loadDoc(url);
  const page = await doc.getPage(Math.min(Math.max(1, crop.page || 1), doc.numPages));
  const vp1 = page.getViewport({ scale: 1 });
  const scale = Math.max(1.5, Math.min(4, maxW / Math.max(1, crop.w * vp1.width)));
  const vp = page.getViewport({ scale });
  const full = document.createElement('canvas');
  full.width = Math.ceil(vp.width); full.height = Math.ceil(vp.height);
  await page.render({ canvasContext: full.getContext('2d'), viewport: vp }).promise;
  const sx = Math.round(crop.x * full.width), sy = Math.round(crop.y * full.height);
  const sw = Math.max(1, Math.round(crop.w * full.width)), sh = Math.max(1, Math.round(crop.h * full.height));
  const out = document.createElement('canvas');
  out.width = sw; out.height = sh;
  const ctx = out.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, sw, sh);
  ctx.drawImage(full, sx, sy, sw, sh, 0, 0, sw, sh);
  return { dataURL: out.toDataURL('image/jpeg', 0.88), width: sw, height: sh, pageWidthPt: vp1.width, cropWidthPt: crop.w * vp1.width };
}

const ICON = {
  prev: '<svg viewBox="0 0 24 24" width="20"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>',
  next: '<svg viewBox="0 0 24 24" width="20"><path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>',
};

export class PdfViewer {
  constructor(root, { extraButtons = '', onPage } = {}) {
    this.root = root;
    this.onPage = onPage;
    this.page = 1; this.doc = null; this.scale = null; this.fit = true; this.task = null;
    root.innerHTML = '';
    this.el = el(`<div class="pdfv">
      <div class="bar">
        <button class="btn sm" data-a="prev" title="الصفحة السابقة" aria-label="الصفحة السابقة">${ICON.prev}</button>
        <span class="small nowrap"><span data-r="page">–</span> / <span data-r="pages">–</span></span>
        <button class="btn sm" data-a="next" title="الصفحة التالية" aria-label="الصفحة التالية">${ICON.next}</button>
        <button class="btn sm" data-a="out" aria-label="تصغير">−</button>
        <button class="btn sm" data-a="in" aria-label="تكبير">+</button>
        <button class="btn sm" data-a="fit">ملاءمة</button>
        <span class="spacer"></span>${extraButtons}
      </div>
      <div class="hint hidden" data-r="hint"></div>
      <div class="scroll"><div class="pagewrap"><canvas></canvas></div><div class="empty hidden" data-r="empty"></div></div>
    </div>`);
    root.appendChild(this.el);
    this.canvas = this.el.querySelector('canvas');
    this.wrap = this.el.querySelector('.pagewrap');
    this.scroll = this.el.querySelector('.scroll');
    this.el.querySelector('[data-a=prev]').onclick = () => this.show(this.page - 1);
    this.el.querySelector('[data-a=next]').onclick = () => this.show(this.page + 1);
    this.el.querySelector('[data-a=in]').onclick = () => this.zoom(1.2);
    this.el.querySelector('[data-a=out]').onclick = () => this.zoom(1 / 1.2);
    this.el.querySelector('[data-a=fit]').onclick = () => { this.fit = true; this.show(this.page); };
    this.ro = new ResizeObserver(() => { if (this.fit && this.doc) { clearTimeout(this._rt); this._rt = setTimeout(() => this.show(this.page), 120); } });
    this.ro.observe(this.scroll);
  }

  bar() { return this.el.querySelector('.bar'); }

  async open(url, page = 1) {
    this.url = url;
    try {
      this.doc = await loadDoc(url);
      this.el.querySelector('[data-r=pages]').textContent = this.doc.numPages;
      this.wrap.classList.remove('hidden');
      this.el.querySelector('[data-r=empty]').classList.add('hidden');
      await this.show(page);
    } catch (e) {
      this.doc = null;
      this.wrap.classList.add('hidden');
      const em = this.el.querySelector('[data-r=empty]');
      em.classList.remove('hidden');
      em.textContent = /404|Missing/.test(String(e && (e.message || e.name))) ? 'لم يُرفع ملف PDF لهذه الخانة بعد.' : 'تعذّر فتح ملف PDF: ' + (e.message || e);
    }
  }

  zoom(f) {
    if (!this.doc) return;
    this.fit = false;
    this.scale = Math.max(0.4, Math.min(5, (this.scale || 1) * f));
    this.show(this.page);
  }

  async show(n) {
    if (!this.doc) return;
    n = Math.max(1, Math.min(this.doc.numPages, n | 0 || 1));
    this.page = n;
    this.el.querySelector('[data-r=page]').textContent = n;
    const page = await this.doc.getPage(n);
    const vp1 = page.getViewport({ scale: 1 });
    if (this.fit || !this.scale) this.scale = Math.max(0.3, (this.scroll.clientWidth - 26) / vp1.width);
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const vp = page.getViewport({ scale: this.scale * dpr });
    if (this.task) { try { this.task.cancel(); } catch { /* تجاهل */ } }
    const off = document.createElement('canvas');
    off.width = Math.ceil(vp.width); off.height = Math.ceil(vp.height);
    this.task = page.render({ canvasContext: off.getContext('2d'), viewport: vp });
    try { await this.task.promise; } catch (e) { if (e && e.name === 'RenderingCancelledException') return; throw e; }
    this.canvas.width = off.width; this.canvas.height = off.height;
    this.canvas.getContext('2d').drawImage(off, 0, 0);
    this.canvas.style.width = vp.width / dpr + 'px';
    this.canvas.style.height = vp.height / dpr + 'px';
    this.onPage && this.onPage(n);
  }

  /** يطلب من المستخدم سحب مستطيل؛ يعيد {page,x,y,w,h} نسبيًا أو null عند الإلغاء */
  select(hintText = 'اسحب على الصفحة لتحديد مستطيل.') {
    if (!this.doc) return Promise.resolve(null);
    this.cancelSelect && this.cancelSelect();
    return new Promise((resolve) => {
      const hint = this.el.querySelector('[data-r=hint]');
      hint.innerHTML = `${esc(hintText)} <button class="btn sm" style="margin-inline-start:8px">إلغاء</button>`;
      hint.classList.remove('hidden');
      const layer = el('<div class="sel-layer"></div>');
      const rect = el('<div class="sel-rect hidden"></div>');
      layer.appendChild(rect);
      this.wrap.appendChild(layer);
      let start = null;
      const finish = (val) => { layer.remove(); hint.classList.add('hidden'); this.cancelSelect = null; resolve(val); };
      this.cancelSelect = () => finish(null);
      hint.querySelector('button').onclick = () => finish(null);
      const pos = (e) => { const b = layer.getBoundingClientRect(); return { x: Math.min(Math.max(0, e.clientX - b.left), b.width), y: Math.min(Math.max(0, e.clientY - b.top), b.height), W: b.width, H: b.height }; };
      layer.addEventListener('pointerdown', (e) => { e.preventDefault(); layer.setPointerCapture(e.pointerId); start = pos(e); rect.classList.remove('hidden'); Object.assign(rect.style, { left: start.x + 'px', top: start.y + 'px', width: '0', height: '0' }); });
      layer.addEventListener('pointermove', (e) => {
        if (!start) return;
        const p = pos(e);
        Object.assign(rect.style, { left: Math.min(p.x, start.x) + 'px', top: Math.min(p.y, start.y) + 'px', width: Math.abs(p.x - start.x) + 'px', height: Math.abs(p.y - start.y) + 'px' });
      });
      layer.addEventListener('pointerup', (e) => {
        if (!start) return;
        const p = pos(e);
        const x = Math.min(p.x, start.x) / p.W, y = Math.min(p.y, start.y) / p.H, w = Math.abs(p.x - start.x) / p.W, h = Math.abs(p.y - start.y) / p.H;
        start = null;
        if (w < 0.01 || h < 0.01) { rect.classList.add('hidden'); return; }
        finish({ page: this.page, x, y, w, h });
      });
    });
  }

  destroy() { this.ro.disconnect(); if (this.task) try { this.task.cancel(); } catch { /* تجاهل */ } }
}
