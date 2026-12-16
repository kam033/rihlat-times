// السبورة الرياضية والهندسية: رسم حر، مسطرة، فرجار، مثلث رسم، منقلة، مستوى إحداثي، انعكاسات، خلفية مقتطعة من PDF
import { el, esc, toast, promptDialog } from './ui.js';

const S = window.Shared;
const C = { orig: '#0b4f8a', img: '#d9480f', sel: '#f59f00', ink: '#1f2937', grid: '#e6ecf1', grid2: '#cfd8e0', axis: '#334155', pend: '#0e5a7a' };
const INK_COLORS = ['#1f2937', '#0b4f8a', '#b5121b', '#0b6e3a', '#b8862b'];
const svg = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${extra}<path d="${d}"/></svg>`;
const IC = {
  select: svg('M5 3l14 8-6 2-2 6z'),
  pan: svg('M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3'),
  pen: svg('M4 20l4-1 11-11-3-3L5 16zM14 6l3 3'),
  eraser: svg('M3 17l8-8 6 6-5 5H6zM11 9l4-4 5 5-4 4M3 21h18'),
  point: svg('M12 8v8M8 12h8', '<circle cx="12" cy="12" r="3" fill="currentColor"/>'),
  seg: svg('M3 16L16 3l5 5L8 21zM7 12l2 2M10 9l2 2M13 6l2 2'),
  poly: svg('M5 18L4 8l8-5 8 6-3 9z'),
  compass: svg('M12 6L6 21M12 6l6 15M8.5 15h7', '<circle cx="12" cy="4" r="2"/>'),
  setsq: svg('M4 20V4l16 16zM8 16v-5l5 5z'),
  protr: svg('M3 18a9 9 0 0 1 18 0zM12 18l5-6M12 9v2M7 11l1 1.5M17 11l-1 1.5'),
  dist: svg('M4 12h16M4 8v8M20 8v8M7 9l-3 3 3 3M17 9l3 3-3 3'),
  label: svg('M6 20L12 4l6 16M8.5 14h7'),
  coord: svg('M5 20V3M5 20h16M5 3l-2 3M5 3l2 3M21 20l-3-2M21 20l-3 2M9 20v-1M13 20v-1M17 20v-1M5 16h1M5 12h1M5 8h1'),
  measure: svg('M3 8h18v8H3zM7 8v3M11 8v4M15 8v3M19 8v4'),
  undo: svg('M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3'),
  redo: svg('M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3'),
  del: svg('M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13'),
  zin: svg('M20 20l-5-5M10 7v6M7 10h6', '<circle cx="10" cy="10" r="6"/>'),
  zout: svg('M20 20l-5-5M7 10h6', '<circle cx="10" cy="10" r="6"/>'),
  fit: svg('M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'),
};
const TOOLS = [
  ['select', 'تحديد وتحريك'], ['pan', 'تحريك اللوحة'],
  ['pen', 'قلم'], ['eraser', 'ممحاة'],
  ['point', 'نقطة'], ['seg', 'مسطرة: قطعة مستقيمة وقياس طولها'], ['poly', 'مضلع'], ['compass', 'فرجار: دائرة أو قوس'],
  ['setsq', 'مثلث الرسم: عمودي أو موازٍ'], ['protr', 'منقلة: قياس الزوايا ورسمها'], ['dist', 'المسافة بين نقطتين'], ['label', 'تسمية نقطة'],
];
const HINTS = {
  select: 'انقر على عنصر لتحديده واسحبه لتحريكه. اسحب على مساحة فارغة لتحديد مجموعة. اسحب تسمية النقطة لتغيير موضعها.',
  pan: 'اسحب لتحريك اللوحة. استخدم عجلة الفأرة أو إصبعين للتكبير.',
  pen: 'ارسم بحرية.', eraser: 'مرّر الممحاة على أي عنصر لحذفه.',
  point: 'انقر لإنشاء نقطة، أو أدخل إحداثياتها.',
  seg: ['انقر نقطة البداية.', 'انقر نقطة النهاية لرسم القطعة.'],
  poly: ['انقر الرأس الأول.', 'تابع النقر على الرؤوس، ثم انقر الرأس الأول أو «إنهاء المضلع».'],
  compass: ['انقر مركز الدائرة.', 'انقر لتحديد نصف القطر.', 'انقر نهاية القوس (عكس اتجاه عقارب الساعة).'],
  setsq: ['انقر قطعة أو مستقيمًا مرجعيًا.', 'انقر النقطة التي يمر بها المستقيم الجديد.'],
  protr: ['انقر رأس الزاوية.', 'انقر نقطة على الضلع الأول.', 'انقر نقطة على الضلع الثاني.'],
  dist: ['انقر النقطة الأولى.', 'انقر النقطة الثانية لإظهار المسافة.'],
  calib: ['انقر طرف الطول المرجعي المعلوم.', 'انقر الطرف الآخر.'],
  label: 'انقر نقطة لتغيير اسمها.',
};

export class Board {
  constructor(root, { readOnly = false, onChange = null, initial = null, simple = false } = {}) {
    this.root = root; this.readOnly = readOnly; this.onChange = onChange; this.simple = simple;
    this.assets = {}; this.imgCache = new Map();
    this.state = Board.empty();
    this.view = { ox: 0, oy: 0, ppu: 40 };
    this.tool = readOnly ? 'pan' : 'select';
    this.sel = new Set(); this.pending = []; this.hover = null; this.drag = null; this.pointers = new Map(); this.pinch = null;
    this.undoStack = []; this.redoStack = [];
    this.opts = { color: INK_COLORS[0], width: 3, arc: false, radius: '', sqMode: 'perp', prMode: 'measure', prDeg: '', prDir: 1, multi: false };
    this.idx = new Map();
    this.buildDom();
    if (initial) this.setState(initial);
    this._sized = false;
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this.cv);
  }

  static empty() {
    return { v: 1, objects: [], bg: null, coord: { on: false, step: 1, snap: true }, calib: null, showMeasures: true, showAngles: false, seq: 0, labelN: 0 };
  }

  // ======================= الحالة =======================
  getState() {
    const s = JSON.parse(JSON.stringify(this.state));
    if (s.bg) s.bg.src = this.assets[s.bg.key];
    return s;
  }
  setState(s) {
    const st = JSON.parse(JSON.stringify(s || Board.empty()));
    const base = Board.empty();
    for (const k of Object.keys(base)) if (st[k] === undefined) st[k] = base[k];
    if (st.bg) {
      if (st.bg.src) { st.bg.key = st.bg.key || 'bg' + Date.now(); this.assets[st.bg.key] = st.bg.src; }
      delete st.bg.src;
      if (!this.assets[st.bg.key]) st.bg = null;
    }
    this.state = st; this.sel.clear(); this.pending = []; this.undoStack = []; this.redoStack = [];
    this.reindex(); this.renderSub(); this.syncToolbar(); this.render();
  }
  isEmpty() { return !this.state.objects.length && !this.state.bg; }
  reindex() { this.idx = new Map(this.state.objects.map((o) => [o.id, o])); }
  get(id) { return this.idx.get(id); }
  uid() { return 'o' + (++this.state.seq); }
  emit() { this.onChange && this.onChange(); }

  mutate(fn) {
    const pre = JSON.stringify(this.state);
    const r = fn();
    this.reindex();
    if (JSON.stringify(this.state) !== pre) {
      this.undoStack.push(pre); if (this.undoStack.length > 150) this.undoStack.shift();
      this.redoStack = [];
      this.emit();
    }
    this.render();
    return r;
  }
  undo() {
    if (!this.undoStack.length) return;
    this.redoStack.push(JSON.stringify(this.state));
    this.state = JSON.parse(this.undoStack.pop());
    this.after();
  }
  redo() {
    if (!this.redoStack.length) return;
    this.undoStack.push(JSON.stringify(this.state));
    this.state = JSON.parse(this.redoStack.pop());
    this.after();
  }
  after() { this.reindex(); this.sel = new Set([...this.sel].filter((id) => id === 'bg' ? this.state.bg : this.get(id))); this.pending = []; this.renderSub(); this.syncToolbar(); this.render(); this.emit(); }

  refs(o) {
    switch (o.t) {
      case 'pt': return [o.id];
      case 'seg': case 'dim': return [o.a, o.b];
      case 'poly': return o.pts.slice();
      case 'circ': return [o.c];
      case 'line': return [o.p];
      case 'ang': return [o.a, o.v, o.b];
      default: return [];
    }
  }
  nextLabel() {
    const used = new Set(this.state.objects.filter((o) => o.t === 'pt').map((o) => o.label));
    let l;
    do { l = S.labelForIndex(this.state.labelN++); } while (used.has(l));
    return l;
  }
  addPoint(x, y, label, img = false) {
    const p = { id: this.uid(), t: 'pt', x, y, label: label || this.nextLabel(), lx: 8, ly: -10 };
    if (img) p.img = true;
    this.state.objects.push(p); this.idx.set(p.id, p);
    return p;
  }
  removeIds(ids) {
    const rm = new Set(ids);
    let grew = true;
    while (grew) {
      grew = false;
      for (const o of this.state.objects) if (!rm.has(o.id) && this.refs(o).some((r) => r !== o.id && rm.has(r))) { rm.add(o.id); grew = true; }
    }
    this.state.objects = this.state.objects.filter((o) => !rm.has(o.id));
    for (const id of rm) this.sel.delete(id);
  }

  // ======================= الإحداثيات =======================
  toS(x, y) { return { x: this.view.ox + x * this.view.ppu, y: this.view.oy - y * this.view.ppu }; }
  toW(sx, sy) { return { x: (sx - this.view.ox) / this.view.ppu, y: (this.view.oy - sy) / this.view.ppu }; }
  snap(w) {
    const c = this.state.coord;
    if (c.on && c.snap) { const s = +c.step || 1; return { x: Math.round(w.x / s) * s, y: Math.round(w.y / s) * s }; }
    return w;
  }
  len(d) { const c = this.state.calib; return c ? `${S.fmt(d * c.factor)} ${c.unit}` : `${S.fmt(d)} وحدة`; }
  ptText(p) { return this.state.coord.on ? `${p.label}(${S.fmt(p.x)}, ${S.fmt(p.y)})` : p.label; }

  resize() {
    const r = this.cv.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const dpr = window.devicePixelRatio || 1;
    const first = !this._sized;
    if (first) { this.view.ox = r.width / 2; this.view.oy = r.height / 2; this._sized = true; }
    else { this.view.ox += (r.width - this.W) / 2; this.view.oy += (r.height - this.H) / 2; }
    this.W = r.width; this.H = r.height;
    this.canvas.width = Math.round(r.width * dpr); this.canvas.height = Math.round(r.height * dpr);
    this.dpr = dpr;
    if (first && this.readOnly) return this.fitContent();
    this.render();
  }
  /** يضبط العرض ليحيط بكل ما رسمه الطالب (للمصحح وصفحة التغذية الراجعة) */
  fitContent() {
    const xs = [], ys = [];
    const add = (x, y) => { xs.push(x); ys.push(y); };
    for (const o of this.state.objects) {
      if (o.t === 'pt') add(o.x, o.y);
      else if (o.t === 'ink') o.pts.forEach(([x, y]) => add(x, y));
      else if (o.t === 'circ') { const c = this.get(o.c); if (c) { add(c.x - o.r, c.y - o.r); add(c.x + o.r, c.y + o.r); } }
    }
    const b = this.state.bg;
    if (b) { add(b.x, b.y); add(b.x + b.w, b.y - b.h); }
    if (this.state.coord.on) add(0, 0);
    if (!xs.length) return this.fitView();
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const w = Math.max(x1 - x0, 2), h = Math.max(y1 - y0, 2);
    this.view.ppu = Math.max(4, Math.min(120, Math.min((this.W - 120) / w, (this.H - 70) / h)));
    this.view.ox = this.W / 2 - ((x0 + x1) / 2) * this.view.ppu;
    this.view.oy = this.H / 2 + ((y0 + y1) / 2) * this.view.ppu;
    this.render();
  }
  zoomAt(sx, sy, f) {
    const w = this.toW(sx, sy);
    this.view.ppu = Math.max(4, Math.min(600, this.view.ppu * f));
    this.view.ox = sx - w.x * this.view.ppu; this.view.oy = sy + w.y * this.view.ppu;
    this.render();
  }
  fitView() {
    if (!this.W) return;
    const b = this.state.bg;
    if (b) {
      const ppu = Math.min(this.W * 0.9 / b.w, this.H * 0.9 / b.h);
      this.view.ppu = Math.max(4, Math.min(600, ppu));
      this.view.ox = this.W / 2 - (b.x + b.w / 2) * this.view.ppu;
      this.view.oy = this.H / 2 + (b.y - b.h / 2) * this.view.ppu;
    } else {
      this.view = { ox: this.W / 2, oy: this.H / 2, ppu: 40 };
    }
    this.render();
  }

  // ======================= الواجهة =======================
  buildDom() {
    const T = (id, title) => `<button class="tool" data-tool="${id}" title="${title}" aria-label="${title}">${IC[id]}</button>`;
    const A = (act, title, icon, cls = '') => `<button class="tool ${cls}" data-act="${act}" title="${title}" aria-label="${title}">${icon}</button>`;
    const tb = this.readOnly
      ? `<div class="tb"><div class="grp">${A('zin', 'تكبير', IC.zin)}${A('zout', 'تصغير', IC.zout)}${A('fit', 'ملاءمة العرض', IC.fit)}</div><div class="grp"><span class="small muted" style="align-self:center">عرض فقط: الرسم كما تركه الطالب</span></div></div>`
      : `<div class="tb">
        <div class="grp">${T('select', TOOLS[0][1])}${T('pan', TOOLS[1][1])}</div>
        <div class="grp">${T('pen', TOOLS[2][1])}${T('eraser', TOOLS[3][1])}</div>
        <div class="grp">${TOOLS.slice(4).filter(([id]) => !this.simple || !['setsq', 'dist'].includes(id)).map(([id, t]) => T(id, t)).join('')}</div>
        <div class="grp">${A('coord', 'المستوى الإحداثي', IC.coord)}${A('measure', 'إظهار القياسات', IC.measure)}</div>
        ${this.simple ? '' : `<div class="grp">${A('refl-x', 'انعكاس حول محور السينات: (س، ص) ← (س، −ص)', 'عكس س', 'txt')}${A('refl-y', 'انعكاس حول محور الصادات: (س، ص) ← (−س، ص)', 'عكس ص', 'txt')}${A('refl-o', 'انعكاس حول نقطة الأصل: (س، ص) ← (−س، −ص)', 'عكس الأصل', 'txt')}</div>`}
        <div class="grp">${A('undo', 'تراجع', IC.undo)}${A('redo', 'إعادة', IC.redo)}${A('del', 'حذف المحدد', IC.del)}${A('zin', 'تكبير', IC.zin)}${A('zout', 'تصغير', IC.zout)}${A('fit', 'ملاءمة العرض', IC.fit)}${this.simple ? '' : A('calib', 'معايرة المقياس بطول مرجعي', 'معايرة', 'txt')}${A('clear', 'مسح السبورة', 'مسح', 'txt')}</div>
      </div>`;
    this.el = el(`<div class="board">${tb}<div class="sub ${this.readOnly ? 'hidden' : ''}"></div><div class="cv"><canvas></canvas></div><div class="status"><span class="hint"></span><span class="read"></span></div></div>`);
    this.root.innerHTML = '';
    this.root.appendChild(this.el);
    this.cv = this.el.querySelector('.cv');
    this.canvas = this.el.querySelector('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.subEl = this.el.querySelector('.sub');
    this.hintEl = this.el.querySelector('.hint');
    this.readEl = this.el.querySelector('.read');
    this.el.querySelectorAll('[data-tool]').forEach((b) => (b.onclick = () => this.setTool(b.dataset.tool)));
    this.el.querySelectorAll('[data-act]').forEach((b) => (b.onclick = () => this.action(b.dataset.act)));
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => this.onDown(e));
    c.addEventListener('pointermove', (e) => this.onMove(e));
    c.addEventListener('pointerup', (e) => this.onUp(e));
    c.addEventListener('pointercancel', (e) => this.onUp(e, true));
    c.addEventListener('pointerleave', () => { if (!this.drag) { this.hover = null; this.render(); } });
    c.addEventListener('wheel', (e) => { e.preventDefault(); const p = this.pos(e); this.zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
    c.addEventListener('dblclick', () => { if (this.tool === 'poly') this.finishPoly(); });
    c.tabIndex = 0;
    c.setAttribute('aria-label', 'السبورة');
    c.addEventListener('keydown', (e) => {
      if (this.readOnly) return;
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); this.action('del'); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); this.redo(); }
      else if (e.key === 'Escape') { this.pending = []; this.render(); this.updateHint(); }
      else if (e.key === 'Enter' && this.tool === 'poly') this.finishPoly();
    });
    this.syncToolbar(); this.renderSub(); this.updateHint();
  }

  syncToolbar() {
    this.el.querySelectorAll('[data-tool]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === this.tool)));
    const set = (a, v) => { const b = this.el.querySelector(`[data-act="${a}"]`); if (b) b.setAttribute('aria-pressed', String(v)); };
    set('coord', this.state.coord.on); set('measure', this.state.showMeasures); set('calib', this.tool === 'calib');
  }
  setTool(t) {
    this.tool = t; this.pending = []; this.drag = null;
    this.syncToolbar(); this.renderSub(); this.updateHint(); this.render();
    this.canvas.style.cursor = { pan: 'grab', select: 'default', pen: 'crosshair', eraser: 'cell' }[t] || 'crosshair';
  }
  updateHint() {
    const h = HINTS[this.tool];
    this.hintEl.textContent = this.readOnly ? 'اسحب لتحريك اللوحة، واستخدم العجلة أو إصبعين للتكبير.' : Array.isArray(h) ? h[Math.min(this.pending.length, h.length - 1)] : h || '';
  }
  setRead(t) { this.readEl.textContent = t || ''; }

  renderSub() {
    if (this.readOnly) return;
    const o = this.opts, st = this.state;
    let h = '';
    switch (this.tool) {
      case 'select':
        h = `<label class="check"><input type="checkbox" data-o="multi" ${o.multi ? 'checked' : ''}> تحديد متعدد</label>
             <button class="btn sm" data-x="del">حذف المحدد</button>`;
        if (st.bg) h += `<span class="muted">| الخلفية:</span><button class="btn sm" data-x="bg+">تكبير</button><button class="btn sm" data-x="bg-">تصغير</button>
             <button class="btn sm" data-x="bglock">${st.bg.locked ? 'فك التثبيت' : 'تثبيت'}</button><button class="btn sm danger" data-x="bgdel">إزالة الخلفية</button>`;
        break;
      case 'pen':
        h = INK_COLORS.map((c) => `<button class="swatch" style="background:${c}" data-color="${c}" aria-label="لون" aria-pressed="${o.color === c}"></button>`).join('') +
          `<label class="row small">السُمك <select data-o="width">${[2, 3, 5, 8].map((w) => `<option ${o.width === w ? 'selected' : ''}>${w}</option>`).join('')}</select></label>`;
        break;
      case 'point':
        h = `<span>إدخال إحداثيات:</span><label class="row small">س <input type="text" inputmode="decimal" data-f="px" class="ltr"></label>
             <label class="row small">ص <input type="text" inputmode="decimal" data-f="py" class="ltr"></label><button class="btn sm primary" data-x="addpt">أضف النقطة</button>`;
        break;
      case 'poly':
        h = `<button class="btn sm primary" data-x="finpoly">إنهاء المضلع</button><label class="check"><input type="checkbox" data-o="angles" ${st.showAngles ? 'checked' : ''}> إظهار زوايا المضلعات</label>`;
        break;
      case 'compass':
        h = `<label class="row small">نصف القطر <input type="text" inputmode="decimal" data-o="radius" value="${esc(o.radius)}" placeholder="بالسحب" class="ltr"></label>
             <label class="check"><input type="checkbox" data-o="arc" ${o.arc ? 'checked' : ''}> رسم قوس</label>`;
        break;
      case 'setsq':
        h = `<label class="check"><input type="radio" name="sq" value="perp" data-o="sqMode" ${o.sqMode === 'perp' ? 'checked' : ''}> مستقيم عمودي (زاوية قائمة)</label>
             <label class="check"><input type="radio" name="sq" value="para" data-o="sqMode" ${o.sqMode === 'para' ? 'checked' : ''}> مستقيم موازٍ</label>`;
        break;
      case 'protr':
        h = `<label class="check"><input type="radio" name="pr" value="measure" data-o="prMode" ${o.prMode === 'measure' ? 'checked' : ''}> قياس زاوية</label>
             <label class="check"><input type="radio" name="pr" value="draw" data-o="prMode" ${o.prMode === 'draw' ? 'checked' : ''}> رسم زاوية بقياس</label>
             ${o.prMode === 'draw' ? `<label class="row small">القياس° <input type="text" inputmode="decimal" data-o="prDeg" value="${esc(o.prDeg)}" class="ltr"></label>
             <select data-o="prDir"><option value="1" ${o.prDir === 1 ? 'selected' : ''}>عكس عقارب الساعة</option><option value="-1" ${o.prDir === -1 ? 'selected' : ''}>مع عقارب الساعة</option></select>` : ''}`;
        break;
      case 'calib':
        h = `<span>${st.calib ? `المقياس الحالي: ١ وحدة = ${S.fmt(st.calib.factor, 3)} ${esc(st.calib.unit)}` : 'لا توجد معايرة: الأطوال بوحدات السبورة.'}</span>
             ${st.bg && st.bg.ptW ? '<button class="btn sm" data-x="calprint">مقياس الطباعة الأصلي للملف</button>' : ''}
             ${st.calib ? '<button class="btn sm" data-x="calreset">إلغاء المعايرة</button>' : ''}`;
        break;
      default: h = '';
    }
    if (st.coord.on) h += `<span class="muted">| المستوى:</span><label class="row small">التدريج <input type="text" inputmode="decimal" data-c="step" value="${st.coord.step}" class="ltr" style="width:60px"></label>
      <label class="check"><input type="checkbox" data-c="snap" ${st.coord.snap ? 'checked' : ''}> التقاط الشبكة</label>`;
    this.subEl.innerHTML = h;
    this.subEl.classList.toggle('hidden', !h);
    const sub = this.subEl;
    sub.querySelectorAll('[data-color]').forEach((b) => (b.onclick = () => { o.color = b.dataset.color; this.renderSub(); }));
    sub.querySelectorAll('[data-o]').forEach((inp) => {
      inp.onchange = () => {
        const k = inp.dataset.o;
        if (k === 'multi') o.multi = inp.checked;
        else if (k === 'arc') o.arc = inp.checked;
        else if (k === 'width') o.width = +inp.value;
        else if (k === 'radius') o.radius = inp.value;
        else if (k === 'prDeg') o.prDeg = inp.value;
        else if (k === 'prDir') o.prDir = +inp.value;
        else if (k === 'sqMode' || k === 'prMode') { o[k] = inp.value; this.pending = []; this.renderSub(); this.updateHint(); }
        else if (k === 'angles') this.mutate(() => { this.state.showAngles = inp.checked; });
        this.render();
      };
    });
    sub.querySelectorAll('[data-c]').forEach((inp) => {
      inp.onchange = () => {
        if (inp.dataset.c === 'snap') this.mutate(() => { this.state.coord.snap = inp.checked; });
        else {
          const p = S.parseNumber(inp.value);
          if (!p || p.value <= 0) { toast('التدريج يجب أن يكون عددًا موجبًا', 'err'); inp.value = this.state.coord.step; return; }
          this.mutate(() => { this.state.coord.step = p.value; });
        }
      };
    });
    sub.querySelectorAll('[data-x]').forEach((b) => (b.onclick = () => this.subAction(b.dataset.x)));
    const py = sub.querySelector('[data-f=py]');
    if (py) py.onkeydown = (e) => { if (e.key === 'Enter') this.subAction('addpt'); };
  }

  subAction(x) {
    const st = this.state;
    if (x === 'del') return this.action('del');
    if (x === 'bg+' || x === 'bg-') return this.mutate(() => {
      const b = st.bg, f = x === 'bg+' ? 1.15 : 1 / 1.15, cx = b.x + b.w / 2, cy = b.y - b.h / 2;
      b.w *= f; b.h *= f; b.x = cx - b.w / 2; b.y = cy + b.h / 2;
    });
    if (x === 'bglock') { this.mutate(() => { st.bg.locked = !st.bg.locked; }); this.sel.delete('bg'); return this.renderSub(); }
    if (x === 'bgdel') { this.mutate(() => { st.bg = null; this.sel.delete('bg'); }); return this.renderSub(); }
    if (x === 'finpoly') return this.finishPoly();
    if (x === 'calreset') { this.mutate(() => { st.calib = null; }); return this.renderSub(); }
    if (x === 'calprint') {
      // عرض الجزء المقتطع بالنقاط (1/72 بوصة) ← سنتيمتر
      const cm = st.bg.ptW * 2.54 / 72;
      this.mutate(() => { st.calib = { factor: cm / st.bg.w, unit: 'سم' }; });
      toast('ضُبط المقياس وفق الحجم المطبوع للملف.', 'ok');
      return this.renderSub();
    }
    if (x === 'addpt') {
      const px = S.parseNumber(this.subEl.querySelector('[data-f=px]').value), py = S.parseNumber(this.subEl.querySelector('[data-f=py]').value);
      if (!px || !py) return toast('أدخل الإحداثيين السيني والصادي بأعداد صحيحة أو عشرية أو كسور.', 'err');
      if (!st.coord.on) this.mutate(() => { st.coord.on = true; });
      const p = this.mutate(() => this.addPoint(px.value, py.value));
      this.sel = new Set([p.id]);
      this.setRead(this.ptText(p));
      toast(`أُنشئت النقطة ${this.ptText(p)}`, 'ok');
      this.subEl.querySelector('[data-f=px]').value = ''; this.subEl.querySelector('[data-f=py]').value = '';
      this.render();
    }
  }

  action(a) {
    const st = this.state;
    switch (a) {
      case 'zin': return this.zoomAt(this.W / 2, this.H / 2, 1.25);
      case 'zout': return this.zoomAt(this.W / 2, this.H / 2, 1 / 1.25);
      case 'fit': return this.readOnly ? this.fitContent() : this.fitView();
      case 'undo': return this.undo();
      case 'redo': return this.redo();
      case 'coord':
        this.mutate(() => { st.coord.on = !st.coord.on; });
        if (st.coord.on) { this.view.ox = this.W / 2; this.view.oy = this.H / 2; }
        this.syncToolbar(); this.renderSub(); return this.render();
      case 'measure': this.mutate(() => { st.showMeasures = !st.showMeasures; }); return this.syncToolbar();
      case 'del': {
        if (!this.sel.size) return toast('لم تحدد شيئًا لحذفه.');
        this.mutate(() => { if (this.sel.has('bg')) st.bg = null; this.removeIds([...this.sel].filter((i) => i !== 'bg')); this.sel.clear(); });
        return this.renderSub();
      }
      case 'clear':
        if (!this.state.objects.length && !this.state.bg) return;
        if (!confirm('مسح كل ما في السبورة؟ يمكنك التراجع بعد ذلك.')) return;
        this.mutate(() => { st.objects = []; st.bg = null; this.sel.clear(); });
        return this.renderSub();
      case 'calib': return this.setTool(this.tool === 'calib' ? 'select' : 'calib');
      case 'refl-x': case 'refl-y': case 'refl-o': return this.reflect(a.slice(5));
    }
  }

  // ======================= الخلفية =======================
  /** يضع صورة مقتطعة خلفيةً قابلة للتحريك والتكبير والتثبيت. ptW: عرض الجزء بالنقاط في ملف PDF (اختياري) */
  setBackground(dataURL, pxW, pxH, ptW) {
    const key = 'bg' + Date.now();
    this.assets[key] = dataURL;
    const w = (this.W * 0.7) / this.view.ppu, h = w * pxH / pxW;
    const c = this.toW(this.W / 2, this.H / 2);
    this.mutate(() => { this.state.bg = { key, x: c.x - w / 2, y: c.y + h / 2, w, h, locked: false, ptW: ptW || null }; });
    this.sel = new Set(['bg']);
    this.setTool('select');
    this.render();
  }

  // ======================= الانعكاس =======================
  reflect(axis) {
    const name = { x: 'محور السينات', y: 'محور الصادات', o: 'نقطة الأصل' }[axis];
    const selObjs = [...this.sel].filter((i) => i !== 'bg').map((i) => this.get(i)).filter(Boolean);
    if (!selObjs.length) return toast('حدّد نقطة أو مجموعة نقاط أو مضلعًا أولًا باستخدام أداة التحديد.', 'err');
    let msg = '';
    this.mutate(() => {
      const ptIds = new Set();
      for (const o of selObjs) for (const pid of this.refs(o)) ptIds.add(pid);
      const map = new Map();
      for (const pid of ptIds) {
        const p = this.get(pid), r = S.reflectPoint(p, axis);
        const np = this.addPoint(r.x, r.y, S.primeLabel(p.label), true);
        map.set(pid, np.id);
        if (ptIds.size === 1) msg = `${this.ptText(p)} ← ${this.ptText(np)}`;
      }
      const toCopy = new Set(selObjs.filter((o) => o.t !== 'pt'));
      for (const o of this.state.objects.slice()) {
        if (o.t === 'pt' || o.t === 'ink' || toCopy.has(o)) continue;
        const r = this.refs(o);
        if (r.length > 1 && r.every((id) => ptIds.has(id))) toCopy.add(o);
      }
      const newSel = new Set(map.values());
      const rp = (x, y) => S.reflectPoint({ x, y }, axis);
      for (const o of toCopy) {
        const c = JSON.parse(JSON.stringify(o));
        c.id = this.uid(); c.img = true;
        if (c.t === 'seg' || c.t === 'dim') { c.a = map.get(o.a); c.b = map.get(o.b); }
        else if (c.t === 'poly') c.pts = o.pts.map((id) => map.get(id));
        else if (c.t === 'ang') { c.a = map.get(o.a); c.v = map.get(o.v); c.b = map.get(o.b); }
        else if (c.t === 'circ') {
          c.c = map.get(o.c);
          if (o.a0 != null) {
            if (axis === 'x') { c.a0 = -o.a1; c.a1 = -o.a0; }
            else if (axis === 'y') { c.a0 = Math.PI - o.a1; c.a1 = Math.PI - o.a0; }
            else { c.a0 = o.a0 + Math.PI; c.a1 = o.a1 + Math.PI; }
          }
        } else if (c.t === 'line') {
          c.p = map.get(o.p);
          const d = rp(o.dx, o.dy); c.dx = d.x; c.dy = d.y;
          if (o.ref) { const a = rp(o.ref[0], o.ref[1]), b = rp(o.ref[2], o.ref[3]); c.ref = [a.x, a.y, b.x, b.y]; }
        } else if (c.t === 'ink') { c.pts = o.pts.map(([x, y]) => { const r = rp(x, y); return [r.x, r.y]; }); c.color = C.img; }
        this.state.objects.push(c); this.idx.set(c.id, c);
        newSel.add(c.id);
      }
      this.sel = newSel;
    });
    toast(`انعكاس حول ${name}${msg ? ': ' + msg : ''}`, 'ok');
    if (msg) this.setRead(msg);
  }

  // ======================= اختبار الإصابة =======================
  tol(e) { return e && e.pointerType === 'touch' ? 18 : 10; }
  pos(e) { const r = this.canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  pts() { return this.state.objects.filter((o) => o.t === 'pt'); }
  hitPoint(p, tol = 10, exclude) {
    let best = null, bd = tol;
    for (const o of this.pts()) {
      if (exclude && exclude.has(o.id)) continue;
      const s = this.toS(o.x, o.y), d = Math.hypot(s.x - p.x, s.y - p.y);
      if (d <= bd) { bd = d; best = o; }
    }
    return best;
  }
  hitLabel(p) {
    this.ctx.font = 'bold 14px Tajawal, sans-serif';
    for (const o of this.pts().reverse()) {
      const s = this.toS(o.x, o.y), w = this.ctx.measureText(this.ptText(o)).width;
      const x = s.x + o.lx, y = s.y + o.ly;
      if (p.x >= x - 3 && p.x <= x + w + 3 && p.y >= y - 15 && p.y <= y + 5) return o;
    }
    return null;
  }
  segDist(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy;
    let t = L ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / L : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
  }
  sp(id) { const o = this.get(id); return o ? this.toS(o.x, o.y) : { x: NaN, y: NaN }; }
  hitObject(p, tol = 10) {
    const objs = this.state.objects;
    for (let i = objs.length - 1; i >= 0; i--) {
      const o = objs[i];
      if (o.t === 'pt') continue;
      if (this.hitsObj(o, p, tol)) return o;
    }
    return null;
  }
  hitsObj(o, p, tol) {
    switch (o.t) {
      case 'seg': case 'dim': return this.segDist(p, this.sp(o.a), this.sp(o.b)) <= tol;
      case 'poly': {
        const ps = o.pts.map((id) => this.sp(id));
        for (let i = 0; i < ps.length; i++) if (this.segDist(p, ps[i], ps[(i + 1) % ps.length]) <= tol) return true;
        let inside = false;
        for (let i = 0, j = ps.length - 1; i < ps.length; j = i++) {
          if ((ps[i].y > p.y) !== (ps[j].y > p.y) && p.x < (ps[j].x - ps[i].x) * (p.y - ps[i].y) / (ps[j].y - ps[i].y) + ps[i].x) inside = !inside;
        }
        return inside;
      }
      case 'circ': {
        const c = this.sp(o.c), d = Math.hypot(p.x - c.x, p.y - c.y);
        if (Math.abs(d - o.r * this.view.ppu) > tol) return false;
        if (o.a0 == null) return true;
        return this.angleIn(Math.atan2(c.y - p.y, p.x - c.x), o.a0, o.a1);
      }
      case 'line': {
        const a = this.sp(o.p), dx = o.dx, dy = -o.dy, L = Math.hypot(dx, dy) || 1;
        return Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / L <= tol;
      }
      case 'ang': { const v = this.sp(o.v), d = Math.hypot(p.x - v.x, p.y - v.y); return d >= 12 && d <= 40; }
      case 'ink': {
        for (let i = 1; i < o.pts.length; i++) {
          const a = this.toS(o.pts[i - 1][0], o.pts[i - 1][1]), b = this.toS(o.pts[i][0], o.pts[i][1]);
          if (this.segDist(p, a, b) <= tol + (o.w || 3) / 2) return true;
        }
        if (o.pts.length === 1) { const a = this.toS(o.pts[0][0], o.pts[0][1]); return Math.hypot(p.x - a.x, p.y - a.y) <= tol; }
        return false;
      }
    }
    return false;
  }
  angleIn(a, a0, a1) {
    const n = (x) => ((x % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    const span = n(a1 - a0), rel = n(a - a0);
    return rel <= span;
  }
  hitBg(p) {
    const b = this.state.bg;
    if (!b || b.locked) return false;
    const tl = this.toS(b.x, b.y);
    return p.x >= tl.x && p.x <= tl.x + b.w * this.view.ppu && p.y >= tl.y && p.y <= tl.y + b.h * this.view.ppu;
  }
  /** مرجع خطي: قطعة أو مستقيم أو ضلع مضلع — يعيد [x1,y1,x2,y2] بإحداثيات العالم */
  hitLineLike(p, tol) {
    const objs = this.state.objects;
    for (let i = objs.length - 1; i >= 0; i--) {
      const o = objs[i];
      if ((o.t === 'seg' || o.t === 'dim') && this.hitsObj(o, p, tol)) { const a = this.get(o.a), b = this.get(o.b); return [a.x, a.y, b.x, b.y]; }
      if (o.t === 'line' && this.hitsObj(o, p, tol)) { const a = this.get(o.p); return [a.x, a.y, a.x + o.dx, a.y + o.dy]; }
      if (o.t === 'poly') {
        for (let k = 0; k < o.pts.length; k++) {
          const a = this.get(o.pts[k]), b = this.get(o.pts[(k + 1) % o.pts.length]);
          if (this.segDist(p, this.toS(a.x, a.y), this.toS(b.x, b.y)) <= tol) return [a.x, a.y, b.x, b.y];
        }
      }
    }
    return null;
  }

  // ======================= المؤشر =======================
  onDown(e) {
    this.canvas.focus({ preventScroll: true });
    this.canvas.setPointerCapture(e.pointerId);
    const p = this.pos(e);
    this.pointers.set(e.pointerId, p);
    if (this.pointers.size === 2) {
      // تكبير بإصبعين: نلغي أي عملية جارية
      if (this.drag && this.drag.pre) { this.state = JSON.parse(this.drag.pre); this.reindex(); }
      this.drag = null;
      const [a, b] = [...this.pointers.values()];
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      this.pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, ppu0: this.view.ppu, w0: this.toW(mid.x, mid.y) };
      return;
    }
    if (this.pointers.size > 2) return;
    const w = this.toW(p.x, p.y), tol = this.tol(e);
    this.downAt = { p, t: Date.now() };
    if (this.tool === 'pan' || e.button === 1) { this.drag = { type: 'pan', p0: p, ox: this.view.ox, oy: this.view.oy }; this.canvas.style.cursor = 'grabbing'; return; }
    if (this.readOnly) return;
    switch (this.tool) {
      case 'select': {
        const multi = this.opts.multi || e.shiftKey || e.ctrlKey || e.metaKey;
        const lab = this.hitLabel(p);
        if (lab && !multi) { this.drag = { type: 'label', id: lab.id, p0: p, lx: lab.lx, ly: lab.ly, pre: JSON.stringify(this.state) }; this.sel = new Set([lab.id]); break; }
        const hit = this.hitPoint(p, tol) || this.hitObject(p, tol);
        if (hit) {
          if (multi) { this.sel.has(hit.id) ? this.sel.delete(hit.id) : this.sel.add(hit.id); }
          else if (!this.sel.has(hit.id)) this.sel = new Set([hit.id]);
          this.startMove(w);
        } else if (this.hitBg(p)) {
          if (!multi) this.sel = new Set(['bg']); else this.sel.add('bg');
          this.drag = { type: 'bg', w0: w, x: this.state.bg.x, y: this.state.bg.y, pre: JSON.stringify(this.state) };
        } else {
          if (!multi) this.sel.clear();
          this.drag = { type: 'marq', a: p, b: p };
        }
        this.renderSub();
        break;
      }
      case 'pen': {
        const pre = JSON.stringify(this.state);
        const o = { id: this.uid(), t: 'ink', pts: [[w.x, w.y]], color: this.opts.color, w: this.opts.width };
        this.state.objects.push(o); this.idx.set(o.id, o);
        this.drag = { type: 'ink', o, pre };
        break;
      }
      case 'eraser': this.drag = { type: 'erase', pre: JSON.stringify(this.state) }; this.eraseAt(p, tol); break;
      default: break; // أدوات الإنشاء تُنفّذ عند رفع المؤشر
    }
    this.render();
  }

  startMove(w) {
    const ids = [...this.sel].filter((i) => i !== 'bg');
    const ptIds = new Set(), inks = [];
    for (const id of ids) { const o = this.get(id); if (!o) continue; if (o.t === 'ink') inks.push(o); else this.refs(o).forEach((r) => ptIds.add(r)); }
    const orig = new Map([...ptIds].map((id) => { const o = this.get(id); return [id, { x: o.x, y: o.y }]; }));
    const inkOrig = new Map(inks.map((o) => [o.id, o.pts.map((q) => q.slice())]));
    this.drag = { type: 'move', w0: w, orig, inkOrig, pre: JSON.stringify(this.state), single: ptIds.size === 1 && !inks.length ? [...ptIds][0] : null };
  }

  onMove(e) {
    const p = this.pos(e);
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, p);
    if (this.pinch && this.pointers.size >= 2) {
      const [a, b] = [...this.pointers.values()];
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const f = Math.hypot(a.x - b.x, a.y - b.y) / this.pinch.d0;
      this.view.ppu = Math.max(4, Math.min(600, this.pinch.ppu0 * f));
      this.view.ox = mid.x - this.pinch.w0.x * this.view.ppu; this.view.oy = mid.y + this.pinch.w0.y * this.view.ppu;
      return this.render();
    }
    const w = this.toW(p.x, p.y);
    this.hover = p;
    const d = this.drag;
    if (d) {
      if (d.type === 'pan') { this.view.ox = d.ox + p.x - d.p0.x; this.view.oy = d.oy + p.y - d.p0.y; }
      else if (d.type === 'move') {
        let dx = w.x - d.w0.x, dy = w.y - d.w0.y;
        if (d.single) {
          const o0 = d.orig.get(d.single), t = this.snap({ x: o0.x + dx, y: o0.y + dy });
          dx = t.x - o0.x; dy = t.y - o0.y;
        }
        for (const [id, o0] of d.orig) { const o = this.get(id); o.x = o0.x + dx; o.y = o0.y + dy; }
        for (const [id, pts] of d.inkOrig) this.get(id).pts = pts.map(([x, y]) => [x + dx, y + dy]);
        if (d.single) this.setRead(this.ptText(this.get(d.single)));
        d.moved = true;
      } else if (d.type === 'label') {
        const o = this.get(d.id); o.lx = d.lx + p.x - d.p0.x; o.ly = d.ly + p.y - d.p0.y; d.moved = true;
      } else if (d.type === 'bg') {
        this.state.bg.x = d.x + w.x - d.w0.x; this.state.bg.y = d.y + w.y - d.w0.y; d.moved = true;
      } else if (d.type === 'marq') d.b = p;
      else if (d.type === 'ink') {
        const last = d.o.pts[d.o.pts.length - 1], ls = this.toS(last[0], last[1]);
        if (Math.hypot(ls.x - p.x, ls.y - p.y) > 1.5) d.o.pts.push([w.x, w.y]);
      } else if (d.type === 'erase') this.eraseAt(p, this.tol(e));
    } else {
      this.liveReadout(w);
    }
    this.render();
  }

  onUp(e, cancelled) {
    const p = this.pos(e);
    this.pointers.delete(e.pointerId);
    if (this.pinch) { if (this.pointers.size < 2) this.pinch = null; return; }
    const d = this.drag;
    this.drag = null;
    if (this.tool === 'pan') this.canvas.style.cursor = 'grab';
    if (d) {
      if (d.type === 'marq') {
        const x1 = Math.min(d.a.x, d.b.x), x2 = Math.max(d.a.x, d.b.x), y1 = Math.min(d.a.y, d.b.y), y2 = Math.max(d.a.y, d.b.y);
        if (x2 - x1 > 4 && y2 - y1 > 4) {
          const inR = (s) => s.x >= x1 && s.x <= x2 && s.y >= y1 && s.y <= y2;
          for (const o of this.state.objects) {
            if (o.t === 'ink') { if (o.pts.every(([x, y]) => inR(this.toS(x, y)))) this.sel.add(o.id); }
            else if (this.refs(o).every((id) => { const q = this.get(id); return q && inR(this.toS(q.x, q.y)); })) this.sel.add(o.id);
          }
        }
        this.renderSub();
      } else if (d.pre) {
        if (d.type === 'ink' && d.o.pts.length < 2) d.o.pts.push([d.o.pts[0][0] + 0.001, d.o.pts[0][1]]);
        if (JSON.stringify(this.state) !== d.pre) { this.undoStack.push(d.pre); this.redoStack = []; this.emit(); }
      }
      this.reindex();
      return this.render();
    }
    if (cancelled || this.readOnly) return;
    // نقرة (وليست سحبًا طويلًا) لأدوات الإنشاء
    if (!this.downAt || Math.hypot(p.x - this.downAt.p.x, p.y - this.downAt.p.y) > 25) return;
    this.construct(p, this.tol(e));
  }

  liveReadout(w) {
    const pend = this.pending;
    const sw = this.snap(w);
    const hp = this.hover && this.hitPoint(this.hover, 10);
    const cur = hp ? { x: hp.x, y: hp.y } : sw;
    const P = (t) => t.id ? this.get(t.id) : t;
    let r = '';
    if (pend.length && ['seg', 'dist', 'calib'].includes(this.tool)) r = 'الطول: ' + this.len(S.dist(P(pend[0]), cur));
    else if (this.tool === 'compass' && pend.length === 1) r = 'نصف القطر: ' + this.len(S.dist(P(pend[0]), cur));
    else if (this.tool === 'protr' && pend.length === 2 && this.opts.prMode === 'measure') r = 'الزاوية: ' + S.fmt(S.angleDeg(P(pend[1]), P(pend[0]), cur), 1) + '°';
    else if (this.state.coord.on) r = `(${S.fmt(cur.x)}, ${S.fmt(cur.y)})`;
    this.setRead(r);
  }

  eraseAt(p, tol) {
    const pt = this.hitPoint(p, tol);
    const o = pt || this.hitObject(p, tol);
    if (o) { this.removeIds([o.id]); this.reindex(); }
  }

  target(p, tol) {
    const hp = this.hitPoint(p, tol);
    if (hp) return { id: hp.id, x: hp.x, y: hp.y };
    const w = this.snap(this.toW(p.x, p.y));
    return { x: w.x, y: w.y };
  }
  mat(t) { if (t.id && this.get(t.id)) return t.id; const np = this.addPoint(t.x, t.y); t.id = np.id; return np.id; }
  hasSeg(a, b) { return this.state.objects.some((o) => o.t === 'seg' && ((o.a === a && o.b === b) || (o.a === b && o.b === a))); }

  construct(p, tol) {
    const pend = this.pending, t = this.target(p, tol);
    const P = (q) => (q.id ? this.get(q.id) : q);
    switch (this.tool) {
      case 'point': {
        const hp = this.hitPoint(p, tol);
        if (hp) { this.sel = new Set([hp.id]); this.setRead(this.ptText(hp)); break; }
        const np = this.mutate(() => this.addPoint(t.x, t.y));
        this.setRead(this.ptText(np));
        break;
      }
      case 'seg': case 'dist':
        if (pend.length && pend[0].id && pend[0].id === t.id) break;
        pend.push(t);
        if (pend.length === 2) {
          const kind = this.tool === 'seg' ? 'seg' : 'dim';
          this.mutate(() => {
            const a = this.mat(pend[0]), b = this.mat(pend[1]);
            if (a !== b && !(kind === 'seg' && this.hasSeg(a, b))) this.state.objects.push({ id: this.uid(), t: kind, a, b, ...(kind === 'dim' ? {} : {}) });
            this.setRead('الطول: ' + this.len(S.dist(this.get(a), this.get(b))));
          });
          this.pending = [];
        }
        break;
      case 'poly': {
        if (pend.length >= 3) {
          const f = P(pend[0]), fs = this.toS(f.x, f.y);
          if (Math.hypot(fs.x - p.x, fs.y - p.y) <= tol + 4) { this.finishPoly(); break; }
        }
        const last = pend[pend.length - 1];
        if (last && Math.abs(P(last).x - t.x) < 1e-9 && Math.abs(P(last).y - t.y) < 1e-9) break;
        pend.push(t);
        break;
      }
      case 'compass': {
        const rr = S.parseNumber(this.opts.radius);
        if (!pend.length && rr && rr.value > 0 && !this.opts.arc) {
          const r = this.state.calib ? rr.value / this.state.calib.factor : rr.value;
          this.mutate(() => { const c = this.mat(t); this.state.objects.push({ id: this.uid(), t: 'circ', c, r }); });
          break;
        }
        pend.push(t);
        if (pend.length === 2 && !this.opts.arc) {
          this.mutate(() => { const c = this.mat(pend[0]); const r = S.dist(P(pend[0]), P(pend[1])); if (r > 1e-6) this.state.objects.push({ id: this.uid(), t: 'circ', c, r }); });
          this.pending = [];
        } else if (pend.length === 3) {
          this.mutate(() => {
            const c0 = P(pend[0]), s = P(pend[1]), e = P(pend[2]);
            const r = rr && rr.value > 0 ? (this.state.calib ? rr.value / this.state.calib.factor : rr.value) : S.dist(c0, s);
            const c = this.mat(pend[0]);
            if (r > 1e-6) this.state.objects.push({ id: this.uid(), t: 'circ', c, r, a0: Math.atan2(s.y - c0.y, s.x - c0.x), a1: Math.atan2(e.y - c0.y, e.x - c0.x) });
          });
          this.pending = [];
        }
        break;
      }
      case 'setsq': {
        if (!pend.length) {
          const ref = this.hitLineLike(p, tol);
          if (!ref) { toast('انقر أولًا على قطعة مستقيمة أو مستقيم ليكون مرجعًا.', 'err'); break; }
          pend.push({ ref });
        } else {
          const [x1, y1, x2, y2] = pend[0].ref;
          let dx = x2 - x1, dy = y2 - y1;
          const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
          if (this.opts.sqMode === 'perp') [dx, dy] = [-dy, dx];
          this.mutate(() => { const pid = this.mat(t); this.state.objects.push({ id: this.uid(), t: 'line', p: pid, dx, dy, kind: this.opts.sqMode, ref: pend[0].ref }); });
          this.pending = [];
        }
        break;
      }
      case 'protr': {
        pend.push(t);
        if (this.opts.prMode === 'measure' && pend.length === 3) {
          this.mutate(() => {
            const v = this.mat(pend[0]), a = this.mat(pend[1]), b = this.mat(pend[2]);
            if (!this.hasSeg(v, a)) this.state.objects.push({ id: this.uid(), t: 'seg', a: v, b: a });
            if (!this.hasSeg(v, b)) this.state.objects.push({ id: this.uid(), t: 'seg', a: v, b });
            this.state.objects.push({ id: this.uid(), t: 'ang', a, v, b });
            this.setRead('الزاوية: ' + S.fmt(S.angleDeg(this.get(a), this.get(v), this.get(b)), 1) + '°');
          });
          this.pending = [];
        } else if (this.opts.prMode === 'draw' && pend.length === 2) {
          const doDraw = (deg) => {
            this.mutate(() => {
              const v0 = P(pend[0]), a0 = P(pend[1]);
              const th = (deg * Math.PI / 180) * this.opts.prDir, vx = a0.x - v0.x, vy = a0.y - v0.y;
              const bx = v0.x + vx * Math.cos(th) - vy * Math.sin(th), by = v0.y + vx * Math.sin(th) + vy * Math.cos(th);
              const v = this.mat(pend[0]), a = this.mat(pend[1]), b = this.addPoint(bx, by).id;
              if (!this.hasSeg(v, a)) this.state.objects.push({ id: this.uid(), t: 'seg', a: v, b: a });
              this.state.objects.push({ id: this.uid(), t: 'seg', a: v, b });
              this.state.objects.push({ id: this.uid(), t: 'ang', a, v, b });
            });
            this.pending = []; this.updateHint(); this.render();
          };
          const dv = S.parseNumber(this.opts.prDeg);
          if (dv && dv.value > 0 && dv.value < 360) doDraw(dv.value);
          else promptDialog('قياس الزاوية بالدرجات', [{ label: 'القياس°', inputmode: 'decimal' }], { ok: 'ارسم' }).then((v) => {
            const n = v && S.parseNumber(v[0]);
            if (n && n.value > 0 && n.value < 360) { this.opts.prDeg = String(n.value); this.renderSub(); doDraw(n.value); }
            else { this.pending = []; this.render(); }
          });
        }
        break;
      }
      case 'calib': {
        pend.push({ x: t.x, y: t.y });
        if (pend.length === 2) {
          const wd = S.dist(pend[0], pend[1]);
          this.pending = [];
          if (wd < 1e-6) break;
          promptDialog('معايرة المقياس', [{ label: 'الطول الحقيقي لهذه المسافة', inputmode: 'decimal' }, { label: 'الوحدة', value: 'سم' }], { ok: 'اعتمد المقياس' }).then((v) => {
            const n = v && S.parseNumber(v[0]);
            if (!n || n.value <= 0) return this.render();
            this.mutate(() => { this.state.calib = { factor: n.value / wd, unit: (v[1] || 'سم').trim().slice(0, 10) }; });
            toast(`ضُبط المقياس: ١ وحدة = ${S.fmt(n.value / wd, 3)} ${v[1] || 'سم'}`, 'ok');
            this.renderSub();
          });
        }
        break;
      }
      case 'label': {
        const hp = this.hitPoint(p, tol) || this.hitLabel(p);
        if (!hp) { toast('انقر على نقطة لتسميتها.'); break; }
        promptDialog('تسمية النقطة', [{ label: 'الاسم', value: hp.label }]).then((v) => {
          if (!v || !v[0].trim()) return;
          this.mutate(() => { this.get(hp.id).label = v[0].trim().slice(0, 12); });
        });
        break;
      }
    }
    this.updateHint();
    this.render();
  }

  finishPoly() {
    const pend = this.pending;
    if (this.tool !== 'poly' || pend.length < 3) { if (this.tool === 'poly') toast('المضلع يحتاج إلى ثلاثة رؤوس على الأقل.'); return; }
    this.mutate(() => { const ids = pend.map((t) => this.mat(t)); this.state.objects.push({ id: this.uid(), t: 'poly', pts: ids }); });
    this.pending = [];
    this.updateHint(); this.render();
  }

  // ======================= الرسم =======================
  render() {
    if (!this.W) return;
    const ctx = this.ctx, st = this.state;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.W, this.H);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, this.W, this.H);
    ctx.direction = 'ltr';
    this.drawBg();
    if (st.coord.on) this.drawAxes(); else this.drawDots();
    const col = (o) => (this.sel.has(o.id) ? C.sel : o.img ? C.img : C.orig);
    for (const o of st.objects) if (o.t === 'ink') this.drawInk(o);
    for (const o of st.objects) if (o.t === 'poly') this.drawPoly(o, col(o));
    for (const o of st.objects) if (o.t === 'circ') this.drawCirc(o, col(o));
    for (const o of st.objects) if (o.t === 'line') this.drawLine(o, col(o));
    for (const o of st.objects) if (o.t === 'seg' || o.t === 'dim') this.drawSeg(o, col(o));
    for (const o of st.objects) if (o.t === 'ang') this.drawAng(o, col(o));
    for (const o of st.objects) if (o.t === 'pt') this.drawPt(o, col(o));
    this.drawPreview();
    if (this.drag && this.drag.type === 'marq') {
      const d = this.drag;
      ctx.setLineDash([5, 4]); ctx.strokeStyle = C.pend; ctx.lineWidth = 1.5; ctx.fillStyle = 'rgba(14,90,122,.08)';
      ctx.fillRect(d.a.x, d.a.y, d.b.x - d.a.x, d.b.y - d.a.y); ctx.strokeRect(d.a.x, d.a.y, d.b.x - d.a.x, d.b.y - d.a.y); ctx.setLineDash([]);
    }
  }

  img(key) {
    if (!this.imgCache.has(key)) {
      const im = new Image();
      im.onload = () => this.render();
      im.src = this.assets[key];
      this.imgCache.set(key, im);
    }
    return this.imgCache.get(key);
  }
  drawBg() {
    const b = this.state.bg;
    if (!b) return;
    const im = this.img(b.key), tl = this.toS(b.x, b.y), w = b.w * this.view.ppu, h = b.h * this.view.ppu;
    if (im.complete && im.naturalWidth) this.ctx.drawImage(im, tl.x, tl.y, w, h);
    if (!b.locked || this.sel.has('bg')) {
      this.ctx.setLineDash([6, 4]); this.ctx.strokeStyle = this.sel.has('bg') ? C.sel : '#9fb3c2'; this.ctx.lineWidth = 1.5;
      this.ctx.strokeRect(tl.x, tl.y, w, h); this.ctx.setLineDash([]);
    }
  }
  visibleRange() { const a = this.toW(0, this.H), b = this.toW(this.W, 0); return { x0: a.x, y0: a.y, x1: b.x, y1: b.y }; }
  drawDots() {
    const ctx = this.ctx, r = this.visibleRange();
    let s = 1; while (s * this.view.ppu < 20) s *= 5;
    ctx.fillStyle = '#d5dde4';
    for (let x = Math.ceil(r.x0 / s) * s; x <= r.x1; x += s) for (let y = Math.ceil(r.y0 / s) * s; y <= r.y1; y += s) {
      const p = this.toS(x, y); ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
    }
  }
  drawAxes() {
    const ctx = this.ctx, r = this.visibleRange(), base = +this.state.coord.step || 1;
    let s = base, mul = 1;
    const seq = [2, 2.5, 2];
    let k = 0;
    while (s * this.view.ppu < 16) { s *= seq[k % 3]; mul *= seq[k % 3]; k++; }
    const every = Math.max(1, Math.ceil(30 / (s * this.view.ppu)));
    ctx.lineWidth = 1;
    let i0 = Math.ceil(r.x0 / s), i1 = Math.floor(r.x1 / s);
    for (let i = i0; i <= i1; i++) { const p = this.toS(i * s, 0); ctx.strokeStyle = i % 5 ? C.grid : C.grid2; ctx.beginPath(); ctx.moveTo(p.x, 0); ctx.lineTo(p.x, this.H); ctx.stroke(); }
    let j0 = Math.ceil(r.y0 / s), j1 = Math.floor(r.y1 / s);
    for (let j = j0; j <= j1; j++) { const p = this.toS(0, j * s); ctx.strokeStyle = j % 5 ? C.grid : C.grid2; ctx.beginPath(); ctx.moveTo(0, p.y); ctx.lineTo(this.W, p.y); ctx.stroke(); }
    const o = this.toS(0, 0);
    ctx.strokeStyle = C.axis; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(0, o.y); ctx.lineTo(this.W, o.y); ctx.moveTo(o.x, 0); ctx.lineTo(o.x, this.H); ctx.stroke();
    ctx.fillStyle = C.axis;
    ctx.beginPath(); ctx.moveTo(this.W - 2, o.y); ctx.lineTo(this.W - 12, o.y - 5); ctx.lineTo(this.W - 12, o.y + 5); ctx.fill();
    ctx.beginPath(); ctx.moveTo(o.x, 2); ctx.lineTo(o.x - 5, 12); ctx.lineTo(o.x + 5, 12); ctx.fill();
    ctx.font = '11px Tajawal, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    const ly = Math.min(Math.max(o.y + 4, 2), this.H - 14);
    for (let i = i0; i <= i1; i++) if (i && i % every === 0) { const p = this.toS(i * s, 0); ctx.fillText(S.fmt(i * s), p.x, ly); }
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    const lx = Math.min(Math.max(o.x - 5, 24), this.W - 2);
    for (let j = j0; j <= j1; j++) if (j && j % every === 0) { const p = this.toS(0, j * s); ctx.fillText(S.fmt(j * s), lx, p.y); }
    ctx.font = 'bold 15px Tajawal, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
    ctx.fillText('س', this.W - 6, o.y - 8);
    ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText('ص', o.x + 8, 4);
    ctx.font = 'bold 12px Tajawal, sans-serif'; ctx.textAlign = 'right'; ctx.fillText('O', o.x - 4, o.y + 3);
    ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
  }
  tag(text, x, y, color = '#0e5a7a') {
    const ctx = this.ctx;
    ctx.font = 'bold 12px Tajawal, sans-serif';
    const w = ctx.measureText(text).width + 10;
    ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.strokeStyle = color; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - w / 2, y - 10, w, 20, 6) : ctx.rect(x - w / 2, y - 10, w, 20); ctx.fill(); ctx.stroke();
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.direction = /[؀-ۿ]/.test(text) ? 'rtl' : 'ltr'; // ترتيب صحيح للنص العربي مع الأرقام
    ctx.fillText(text, x, y + 1);
    ctx.direction = 'ltr'; ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
  }
  drawInk(o) {
    const ctx = this.ctx;
    ctx.strokeStyle = this.sel.has(o.id) ? C.sel : o.color; ctx.lineWidth = o.w || 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    o.pts.forEach(([x, y], i) => { const p = this.toS(x, y); i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); });
    ctx.stroke();
  }
  drawSeg(o, color) {
    const a = this.get(o.a), b = this.get(o.b);
    if (!a || !b) return;
    const ctx = this.ctx, sa = this.toS(a.x, a.y), sb = this.toS(b.x, b.y);
    if (o.t === 'dim') {
      ctx.setLineDash([6, 4]); ctx.strokeStyle = color; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(sa.x, sa.y); ctx.lineTo(sb.x, sb.y); ctx.stroke(); ctx.setLineDash([]);
      this.tag(this.len(S.dist(a, b)), (sa.x + sb.x) / 2, (sa.y + sb.y) / 2 - 14, color);
      return;
    }
    ctx.strokeStyle = color; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(sa.x, sa.y); ctx.lineTo(sb.x, sb.y); ctx.stroke();
    if (this.state.showMeasures) this.tag(this.len(S.dist(a, b)), (sa.x + sb.x) / 2 + 0, (sa.y + sb.y) / 2 - 14, color);
  }
  drawPoly(o, color) {
    const ps = o.pts.map((id) => this.get(id)).filter(Boolean);
    if (ps.length < 3) return;
    const ctx = this.ctx, ss = ps.map((p) => this.toS(p.x, p.y));
    ctx.fillStyle = o.img ? 'rgba(217,72,15,.10)' : 'rgba(11,79,138,.10)';
    ctx.strokeStyle = color; ctx.lineWidth = 2.5;
    ctx.beginPath(); ss.forEach((s, i) => (i ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y))); ctx.closePath(); ctx.fill(); ctx.stroke();
    const cx = ss.reduce((a, s) => a + s.x, 0) / ss.length, cy = ss.reduce((a, s) => a + s.y, 0) / ss.length;
    if (this.state.showMeasures) for (let i = 0; i < ps.length; i++) {
      const a = ps[i], b = ps[(i + 1) % ps.length], sa = ss[i], sb = ss[(i + 1) % ss.length];
      if (this.hasSeg(a.id, b.id)) continue;
      const mx = (sa.x + sb.x) / 2, my = (sa.y + sb.y) / 2, dx = mx - cx, dy = my - cy, L = Math.hypot(dx, dy) || 1;
      this.tag(this.len(S.dist(a, b)), mx + dx / L * 16, my + dy / L * 16, color);
    }
    if (this.state.showAngles) for (let i = 0; i < ps.length; i++) {
      const prev = ps[(i - 1 + ps.length) % ps.length], v = ps[i], next = ps[(i + 1) % ps.length];
      this.drawAngleMark(prev, v, next, color, true);
    }
  }
  drawAngleMark(a, v, b, color, inner) {
    const ctx = this.ctx, sv = this.toS(v.x, v.y);
    const t1 = Math.atan2(a.y - v.y, a.x - v.x), t2 = Math.atan2(b.y - v.y, b.x - v.x);
    let d = t2 - t1; while (d <= -Math.PI) d += 2 * Math.PI; while (d > Math.PI) d -= 2 * Math.PI;
    const start = d >= 0 ? t1 : t2, span = Math.abs(d), deg = S.angleDeg(a, v, b);
    ctx.strokeStyle = color; ctx.lineWidth = 1.6;
    if (Math.abs(deg - 90) < 0.05) {
      const r = 12, u1 = { x: Math.cos(t1), y: -Math.sin(t1) }, u2 = { x: Math.cos(t2), y: -Math.sin(t2) };
      ctx.beginPath(); ctx.moveTo(sv.x + u1.x * r, sv.y + u1.y * r); ctx.lineTo(sv.x + (u1.x + u2.x) * r, sv.y + (u1.y + u2.y) * r); ctx.lineTo(sv.x + u2.x * r, sv.y + u2.y * r); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(sv.x, sv.y, 22, -start, -(start + span), true); ctx.stroke();
    }
    const mid = start + span / 2;
    this.tag(S.fmt(deg, 1) + '°', sv.x + Math.cos(mid) * 40, sv.y - Math.sin(mid) * 40, color);
  }
  drawAng(o, color) {
    const a = this.get(o.a), v = this.get(o.v), b = this.get(o.b);
    if (a && v && b) this.drawAngleMark(a, v, b, color);
  }
  drawCirc(o, color) {
    const c = this.get(o.c);
    if (!c) return;
    const ctx = this.ctx, s = this.toS(c.x, c.y), r = o.r * this.view.ppu;
    ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.beginPath();
    if (o.a0 == null) ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
    else ctx.arc(s.x, s.y, r, -o.a0, -o.a1, true);
    ctx.stroke();
    if (this.state.showMeasures) {
      const ang = o.a0 == null ? Math.PI / 4 : o.a0;
      ctx.setLineDash([4, 4]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x + Math.cos(ang) * r, s.y - Math.sin(ang) * r); ctx.stroke(); ctx.setLineDash([]);
      this.tag('نق = ' + this.len(o.r), s.x + Math.cos(ang) * r / 2, s.y - Math.sin(ang) * r / 2 - 12, color);
    }
  }
  drawLine(o, color) {
    const p = this.get(o.p);
    if (!p) return;
    const ctx = this.ctx, s = this.toS(p.x, p.y), L = 5000, dx = o.dx, dy = -o.dy, n = Math.hypot(dx, dy) || 1;
    ctx.strokeStyle = color; ctx.lineWidth = 1.8; ctx.setLineDash([10, 4]);
    ctx.beginPath(); ctx.moveTo(s.x - dx / n * L, s.y - dy / n * L); ctx.lineTo(s.x + dx / n * L, s.y + dy / n * L); ctx.stroke(); ctx.setLineDash([]);
    if (o.kind === 'perp' && o.ref) {
      const [x1, y1, x2, y2] = o.ref, rx = x2 - x1, ry = y2 - y1, rl = rx * rx + ry * ry || 1;
      const t = ((p.x - x1) * rx + (p.y - y1) * ry) / rl, fx = x1 + t * rx, fy = y1 + t * ry;
      const f = this.toS(fx, fy), u1 = { x: rx / Math.sqrt(rl), y: -ry / Math.sqrt(rl) }, u2 = { x: dx / n, y: dy / n };
      const sgn = ((s.x - f.x) * u2.x + (s.y - f.y) * u2.y) >= 0 ? 1 : -1, r = 12;
      ctx.lineWidth = 1.5; ctx.beginPath();
      ctx.moveTo(f.x + u1.x * r, f.y + u1.y * r); ctx.lineTo(f.x + u1.x * r + u2.x * r * sgn, f.y + u1.y * r + u2.y * r * sgn); ctx.lineTo(f.x + u2.x * r * sgn, f.y + u2.y * r * sgn); ctx.stroke();
    }
  }
  drawPt(o, color) {
    const ctx = this.ctx, s = this.toS(o.x, o.y);
    ctx.fillStyle = color; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(s.x, s.y, this.sel.has(o.id) ? 6.5 : 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.font = 'bold 14px Tajawal, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    const t = this.ptText(o), x = s.x + o.lx, y = s.y + o.ly;
    ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.strokeText(t, x, y);
    ctx.fillStyle = color; ctx.fillText(t, x, y);
  }

  drawPreview() {
    const ctx = this.ctx, pend = this.pending, h = this.hover;
    if (this.readOnly) return;
    const P = (q) => (q.id ? this.get(q.id) : q);
    for (const q of pend) {
      if (q.ref) {
        const [x1, y1, x2, y2] = q.ref, a = this.toS(x1, y1), b = this.toS(x2, y2);
        ctx.strokeStyle = C.sel; ctx.lineWidth = 5; ctx.globalAlpha = .5; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.globalAlpha = 1;
        continue;
      }
      const s = this.toS(P(q).x, P(q).y);
      ctx.strokeStyle = C.pend; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(s.x, s.y, 6, 0, Math.PI * 2); ctx.stroke();
    }
    if (!h) return;
    const hp = this.hitPoint(h, 10);
    const cw = hp ? { x: hp.x, y: hp.y } : this.snap(this.toW(h.x, h.y));
    const cs = this.toS(cw.x, cw.y);
    if (['point', 'seg', 'poly', 'compass', 'dist', 'calib', 'protr', 'setsq'].includes(this.tool) && !(this.tool === 'setsq' && !pend.length)) {
      ctx.strokeStyle = hp ? C.sel : C.pend; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(cs.x, cs.y, hp ? 8 : 4, 0, Math.PI * 2); ctx.stroke();
    }
    const t = this.tool;
    if ((t === 'seg' || t === 'dist' || t === 'calib') && pend.length === 1) {
      const a = P(pend[0]), sa = this.toS(a.x, a.y);
      if (t === 'seg') this.drawRuler(sa, cs, a, cw);
      ctx.strokeStyle = t === 'seg' ? C.orig : C.pend; ctx.lineWidth = t === 'seg' ? 2.5 : 1.5; if (t !== 'seg') ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.moveTo(sa.x, sa.y); ctx.lineTo(cs.x, cs.y); ctx.stroke(); ctx.setLineDash([]);
      this.tag(this.len(S.dist(a, cw)), (sa.x + cs.x) / 2, (sa.y + cs.y) / 2 - 16);
    }
    if (t === 'poly' && pend.length) {
      ctx.strokeStyle = C.orig; ctx.lineWidth = 2; ctx.beginPath();
      pend.forEach((q, i) => { const s = this.toS(P(q).x, P(q).y); i ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y); });
      ctx.lineTo(cs.x, cs.y); ctx.stroke();
    }
    if (t === 'compass' && pend.length >= 1) {
      const c = P(pend[0]), sc = this.toS(c.x, c.y);
      const rr = S.parseNumber(this.opts.radius);
      const rw = pend.length >= 2 ? S.dist(c, P(pend[1])) : rr && rr.value > 0 ? (this.state.calib ? rr.value / this.state.calib.factor : rr.value) : S.dist(c, cw);
      const r = rw * this.view.ppu;
      const ang = pend.length >= 2 ? Math.atan2(P(pend[1]).y - c.y, P(pend[1]).x - c.x) : Math.atan2(cw.y - c.y, cw.x - c.x);
      ctx.strokeStyle = C.pend; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]); ctx.beginPath();
      if (pend.length === 2) ctx.arc(sc.x, sc.y, r, -ang, -Math.atan2(cw.y - c.y, cw.x - c.x), true); else ctx.arc(sc.x, sc.y, r, 0, Math.PI * 2);
      ctx.stroke(); ctx.setLineDash([]);
      const tip = { x: sc.x + Math.cos(ang) * r, y: sc.y - Math.sin(ang) * r };
      this.drawCompass(sc, pend.length === 2 ? { x: sc.x + Math.cos(Math.atan2(cw.y - c.y, cw.x - c.x)) * r, y: sc.y - Math.sin(Math.atan2(cw.y - c.y, cw.x - c.x)) * r } : tip);
      this.tag('نق = ' + this.len(rw), (sc.x + tip.x) / 2, (sc.y + tip.y) / 2 - 14);
    }
    if (t === 'setsq' && pend.length === 1) {
      const [x1, y1, x2, y2] = pend[0].ref;
      let dx = x2 - x1, dy = y2 - y1; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
      const ref = { x: dx, y: -dy };
      let d = this.opts.sqMode === 'perp' ? { x: -dy, y: dx } : { x: dx, y: dy };
      const sd = { x: d.x, y: -d.y };
      ctx.strokeStyle = C.pend; ctx.lineWidth = 1.5; ctx.setLineDash([8, 4]);
      ctx.beginPath(); ctx.moveTo(cs.x - sd.x * 3000, cs.y - sd.y * 3000); ctx.lineTo(cs.x + sd.x * 3000, cs.y + sd.y * 3000); ctx.stroke(); ctx.setLineDash([]);
      // مثلث الرسم: زاوية قائمة عند المؤشر، ضلع على امتداد المرجع وضلع عمودي عليه
      const perp = { x: -ref.y, y: ref.x }, A = 110, B = 70;
      ctx.fillStyle = 'rgba(184,134,43,.22)'; ctx.strokeStyle = '#b8862b'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(cs.x, cs.y); ctx.lineTo(cs.x + ref.x * A, cs.y + ref.y * A); ctx.lineTo(cs.x + perp.x * B, cs.y + perp.y * B); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cs.x + ref.x * 12, cs.y + ref.y * 12); ctx.lineTo(cs.x + ref.x * 12 + perp.x * 12, cs.y + ref.y * 12 + perp.y * 12); ctx.lineTo(cs.x + perp.x * 12, cs.y + perp.y * 12); ctx.stroke();
    }
    if (t === 'protr' && pend.length >= 1) {
      const v = P(pend[0]), sv = this.toS(v.x, v.y);
      const base = pend.length >= 2 ? Math.atan2(P(pend[1]).y - v.y, P(pend[1]).x - v.x) : 0;
      this.drawProtractor(sv, base);
      if (pend.length >= 2) {
        const a = P(pend[1]), sa = this.toS(a.x, a.y);
        ctx.strokeStyle = C.orig; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sv.x, sv.y); ctx.lineTo(sa.x, sa.y);
        if (this.opts.prMode === 'measure') { ctx.moveTo(sv.x, sv.y); ctx.lineTo(cs.x, cs.y); }
        ctx.stroke();
        if (this.opts.prMode === 'measure') this.drawAngleMark(a, v, cw, C.pend);
      }
    }
  }
  drawRuler(sa, sb, a, b) {
    const ctx = this.ctx, dx = sb.x - sa.x, dy = sb.y - sa.y, L = Math.hypot(dx, dy);
    if (L < 4) return;
    const ux = dx / L, uy = dy / L, nx = -uy, ny = ux, W = 26;
    ctx.fillStyle = 'rgba(248, 226, 170, .55)'; ctx.strokeStyle = 'rgba(184,134,43,.8)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(sa.x - ux * 12, sa.y - uy * 12); ctx.lineTo(sb.x + ux * 12, sb.y + uy * 12); ctx.lineTo(sb.x + ux * 12 + nx * W, sb.y + uy * 12 + ny * W); ctx.lineTo(sa.x - ux * 12 + nx * W, sa.y - uy * 12 + ny * W); ctx.closePath(); ctx.fill(); ctx.stroke();
    const unitPx = this.state.calib ? this.view.ppu / this.state.calib.factor : this.view.ppu; // بكسل لكل وحدة قياس
    let step = 1; while (unitPx * step < 8) step *= 5;
    const small = unitPx * step / 10 >= 5;
    const n = Math.floor(L / (unitPx * (small ? step / 10 : step)));
    for (let i = 0; i <= n && i < 2000; i++) {
      const d = i * unitPx * (small ? step / 10 : step), big = small ? i % 10 === 0 : true, mid = small && i % 5 === 0;
      const tl = big ? 12 : mid ? 8 : 4;
      ctx.beginPath(); ctx.moveTo(sa.x + ux * d, sa.y + uy * d); ctx.lineTo(sa.x + ux * d + nx * tl, sa.y + uy * d + ny * tl); ctx.stroke();
    }
  }
  drawCompass(c, tip) {
    const ctx = this.ctx, mx = (c.x + tip.x) / 2, my = (c.y + tip.y) / 2, dx = tip.x - c.x, dy = tip.y - c.y, L = Math.hypot(dx, dy) || 1;
    let nx = -dy / L, ny = dx / L; if (ny > 0) { nx = -nx; ny = -ny; }
    const hinge = { x: mx + nx * (L * 0.45 + 24), y: my + ny * (L * 0.45 + 24) };
    ctx.strokeStyle = '#5b4636'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(hinge.x, hinge.y); ctx.lineTo(tip.x, tip.y); ctx.stroke();
    ctx.fillStyle = '#b8862b'; ctx.beginPath(); ctx.arc(hinge.x, hinge.y, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5b4636'; ctx.fillRect(hinge.x - 2, hinge.y - 16, 4, 10);
    ctx.lineCap = 'butt';
  }
  drawProtractor(sv, base) {
    const ctx = this.ctx, R = 110;
    ctx.save(); ctx.translate(sv.x, sv.y); ctx.rotate(-base);
    ctx.fillStyle = 'rgba(14, 90, 122, .10)'; ctx.strokeStyle = 'rgba(14,90,122,.7)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(0, 0, R, 0, -Math.PI, true); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, R * 0.55, 0, -Math.PI, true); ctx.stroke();
    ctx.font = '9px Tajawal, sans-serif'; ctx.fillStyle = '#0b4660'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let d = 0; d <= 180; d += 5) {
      const a = -d * Math.PI / 180, l = d % 10 ? 6 : 12;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * R, Math.sin(a) * R); ctx.lineTo(Math.cos(a) * (R - l), Math.sin(a) * (R - l)); ctx.stroke();
      if (d % 30 === 0) ctx.fillText(String(d), Math.cos(a) * (R - 22), Math.sin(a) * (R - 22));
    }
    ctx.restore();
    ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
  }

  destroy() { this.ro.disconnect(); }
}
