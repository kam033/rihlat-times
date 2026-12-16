'use strict';
/*
 * يحوّل بنوك «المفردات الاختبارية التفاعلية (TIMSS)» للصفين الرابع والثامن إلى الصيغة الموحّدة للمنصة.
 * الاستخدام: node tools/import-banks.js <مجلد يحتوي math4.json sci4.json math8.json sci8.json>
 * المدخلات ناتجة عن تحليل ثابت (tools/literal.js) لصفحات الأسئلة؛ لا يُنفَّذ أي كود منها.
 * القوالب البسيطة (الكسور، الصيغ، الجداول، الصور) تُقيَّم بمقيِّم مستقل محدود هنا، وما عداها يُعلَّم «يحتاج مراجعة».
 */
const fs = require('fs');
const path = require('path');
const { parseLiteral } = require('./literal.js');
const { sanitize } = require('./sanitize.js');

const IN = process.argv[2];
const OUT = path.join(__dirname, '..', 'content');
const MEDIA = path.join(OUT, 'media');
if (!IN) { console.error('حدّد مجلد البنوك'); process.exit(1); }
fs.mkdirSync(MEDIA, { recursive: true });

const SOURCES = {
  math4: 'المفردات الاختبارية التفاعلية (TIMSS) للصف الرابع — الرياضيات. إعداد: حارث بن حميد التوبي، شذى بنت ناصر الرواحي، سمية الحسني، محمد الحراصي',
  sci4: 'المفردات الاختبارية التفاعلية (TIMSS) للصف الرابع — العلوم',
  math8: 'المفردات الاختبارية التفاعلية (TIMSS) للصف الثامن — الرياضيات',
  sci8: 'المفردات الاختبارية التفاعلية (TIMSS) للصف الثامن — العلوم',
};
const DOMAIN = {
  math4: { n: 'numbers', g: 'geometry', d: 'data' },
  math8: { num: 'numbers', alg: 'algebra', geo: 'geometry', dat: 'data' },
  sci4: { l: 'life', p: 'physical', e: 'earth' },
  sci8: { bio: 'biology', phys: 'physics', earth: 'earth' },
};
const COG_AR = { 'معرفة': 'k', 'تطبيق': 'a', 'استدلال': 'r' };
const DIFF_AR = { 'سهل': 'easy', 'منخفض': 'easy', 'متوسط': 'medium', 'صعب': 'hard', 'مرتفع': 'hard' };
const first = (s) => String(s || '').split('/')[0].trim();
const AR_NUM = (n) => String(n).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);

// ======================= مقيِّم القوالب المحدود =======================
class Unsupported extends Error {}
function makeEnv(bank, IMG, extraVars) {
  const media = {};
  const imgUrl = (k) => {
    const data = IMG[k];
    if (typeof data !== 'string' || !data.startsWith('data:image/')) throw new Unsupported('صورة مفقودة: ' + k);
    if (!media[k]) {
      const m = /^data:image\/([a-z+]+);base64,(.*)$/s.exec(data);
      const ext = { jpeg: 'jpg', jpg: 'jpg', png: 'png', 'svg+xml': 'svg', webp: 'webp', gif: 'gif' }[m[1]] || 'bin';
      const file = `${bank}-${String(k).replace(/[^\w-]/g, '_')}.${ext}`;
      fs.writeFileSync(path.join(MEDIA, file), Buffer.from(m[2], 'base64'));
      media[k] = '/api/media/' + file;
    }
    return media[k];
  };
  const fr = (a, b) => `<span class="frac"><span>${a}</span><span>${b}</span></span>`;
  const fns = {
    fr,
    m: (s) => `<span class="m">${s}</span>`,
    fmt: (s) => String(s).replace(/(\d+)\/(\d+)/g, (x, a, b) => fr(a, b)),
    tbl: (head, rows) => `<div class="tbl"><table class="t">${head ? '<tr>' + head.map((h) => `<th>${h}</th>`).join('') + '</tr>' : ''}${rows.map((r) => '<tr>' + r.map((c, i) => (i === 0 && !head ? `<th>${c}</th>` : `<td>${c}</td>`)).join('') + '</tr>').join('')}</table></div>`,
    img: (k, w, alt) => `<div class="fig"><img src="${imgUrl(k)}" ${typeof w === 'number' ? `width="${w}"` : ''} alt="${typeof (alt ?? w) === 'string' ? alt ?? w : ''}"></div>`,
  };
  // رسّامات مكتوبة لهذه المنصة (لا تستخدم كود الصفحات الأصلية): ترسم من البيانات نفسها
  fns.dial = (angle, size = 64) => {
    const r = size / 2 - 4, c = size / 2, a = angle * Math.PI / 180;
    return `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true"><circle cx="${c}" cy="${c}" r="${r}" fill="#fff" stroke="currentColor" stroke-width="2"/><line x1="${c}" y1="${c}" x2="${(c + Math.cos(a) * r).toFixed(2)}" y2="${(c + Math.sin(a) * r).toFixed(2)}" stroke="currentColor" stroke-width="2.5"/><circle cx="${c}" cy="${c}" r="3.5" fill="currentColor"/></svg>`;
  };
  fns.clock = (h, m) => {
    const c = 110, r = 96;
    let s = `<svg viewBox="0 0 220 220" width="200" role="img" aria-label="ساعة تشير إلى ${h}:${String(m).padStart(2, '0')}"><circle cx="${c}" cy="${c}" r="${r}" fill="#fff" stroke="currentColor" stroke-width="3"/>`;
    for (let k = 0; k < 60; k++) {
      const a = k * Math.PI / 30, l = k % 5 ? 5 : 11;
      s += `<line x1="${(c + Math.sin(a) * r).toFixed(1)}" y1="${(c - Math.cos(a) * r).toFixed(1)}" x2="${(c + Math.sin(a) * (r - l)).toFixed(1)}" y2="${(c - Math.cos(a) * (r - l)).toFixed(1)}" stroke="currentColor" stroke-width="${k % 5 ? 1 : 2.5}"/>`;
    }
    for (let k = 1; k <= 12; k++) { const a = k * Math.PI / 6; s += `<text x="${(c + Math.sin(a) * (r - 24)).toFixed(1)}" y="${(c - Math.cos(a) * (r - 24) + 6).toFixed(1)}" text-anchor="middle" font-size="17" font-weight="700" fill="currentColor">${k}</text>`; }
    const ha = ((h % 12) + m / 60) * Math.PI / 6, ma = m * Math.PI / 30;
    s += `<line x1="${c}" y1="${c}" x2="${(c + Math.sin(ha) * 50).toFixed(1)}" y2="${(c - Math.cos(ha) * 50).toFixed(1)}" stroke="currentColor" stroke-width="6" stroke-linecap="round"/>`;
    s += `<line x1="${c}" y1="${c}" x2="${(c + Math.sin(ma) * 76).toFixed(1)}" y2="${(c - Math.cos(ma) * 76).toFixed(1)}" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/><circle cx="${c}" cy="${c}" r="6" fill="currentColor"/></svg>`;
    return s;
  };
  fns.bars = ({ cats, vals, max, step, w = 560, h = 260, title = '' }) => {
    if (!Array.isArray(vals) || !Array.isArray(cats)) throw new Unsupported('بيانات رسم غير ثابتة');
    const L = 54, R = 16, T = title ? 34 : 14, B = 44, cw = w - L - R, ch = h - T - B, n = vals.length, bw = cw / n;
    const y = (v) => T + ch - (v / max) * ch;
    let s = `<svg viewBox="0 0 ${w} ${h}" width="${w}" role="img" aria-label="${title}" style="max-width:100%;height:auto">`;
    if (title) s += `<text x="${w / 2}" y="20" text-anchor="middle" font-size="15" font-weight="700" fill="currentColor">${title}</text>`;
    for (let v = 0; v <= max + 1e-9; v += step) s += `<line x1="${L}" y1="${y(v).toFixed(1)}" x2="${w - R}" y2="${y(v).toFixed(1)}" stroke="#d6dde3" stroke-width="1"/><text x="${L - 8}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end" font-size="12" fill="currentColor">${v}</text>`;
    vals.forEach((v, k) => {
      const x = L + k * bw + bw * 0.2;
      s += `<rect x="${x.toFixed(1)}" y="${y(v).toFixed(1)}" width="${(bw * 0.6).toFixed(1)}" height="${(T + ch - y(v)).toFixed(1)}" fill="#0e5a7a"/>`;
      s += `<text x="${(x + bw * 0.3).toFixed(1)}" y="${h - B + 20}" text-anchor="middle" font-size="12.5" fill="currentColor">${cats[k] || ''}</text>`;
    });
    s += `<line x1="${L}" y1="${T}" x2="${L}" y2="${T + ch}" stroke="currentColor" stroke-width="1.5"/><line x1="${L}" y1="${T + ch}" x2="${w - R}" y2="${T + ch}" stroke="currentColor" stroke-width="1.5"/></svg>`;
    return s;
  };
  const vars = { YN: ['نعم', 'لا'], LET: ['أ', 'ب', 'ج', 'د', 'هـ', 'و'], ...extraVars };
  return { fns, vars, imgUrl };
}

/** يقيّم تعبيرًا محدودًا: نصوص، أعداد، مصفوفات، + - * /، أقواس، واستدعاء دوال القائمة البيضاء */
function evalExpr(src, env) {
  let i = 0;
  const ws = () => { while (/\s/.test(src[i] || '')) i++; };
  function primary() {
    ws();
    const c = src[i];
    if (c === '(') { i++; const v = expr(); ws(); if (src[i] !== ')') throw new Unsupported('قوس'); i++; return v; }
    if (c === '-') { i++; return -primary(); }
    if (c === '"' || c === "'" || c === '`' || c === '[') {
      if (c === '`') return tplAt();
      if (c === '[') {
        i++; const a = [];
        for (;;) { ws(); if (src[i] === ']') { i++; return a; } a.push(expr()); ws(); if (src[i] === ',') i++; }
      }
      const r = parseLiteral(src, i); i = r.end; return r.value;
    }
    const num = /^\d+(\.\d+)?/.exec(src.slice(i));
    if (num) { i += num[0].length; return parseFloat(num[0]); }
    const id = /^[A-Za-z_$][\w$]*/.exec(src.slice(i));
    if (!id) throw new Unsupported('رمز غير معروف: ' + src.slice(i, i + 20));
    i += id[0].length; ws();
    if (src[i] === '(') {
      const fn = env.fns[id[0]];
      if (!fn) throw new Unsupported('دالة رسم غير مدعومة: ' + id[0]);
      i++; const args = [];
      for (;;) {
        ws(); if (src[i] === ')') { i++; break; }
        if (src[i] === '{') { const r = parseLiteral(src, i); i = r.end; args.push(resolve(r.value, env)); }
        else args.push(expr());
        ws(); if (src[i] === ',') i++;
      }
      let out = fn(...args);
      ws();
      // دعم .replace('نص','نص') فقط على النتائج النصية
      while (src.startsWith('.replace(', i) && typeof out === 'string') {
        i += 9; ws(); const a = parseLiteral(src, i); i = a.end; ws(); if (src[i] !== ',') throw new Unsupported('replace'); i++; ws();
        const b = parseLiteral(src, i); i = b.end; ws(); if (src[i] !== ')' || typeof a.value !== 'string' || typeof b.value !== 'string') throw new Unsupported('replace'); i++;
        out = out.replace(a.value, b.value); ws();
      }
      if (src[i] === '.') throw new Unsupported('عملية غير مدعومة');
      return out;
    }
    if (id[0] === 'IMG' && src[i] === '.') {
      const k = /^\.([A-Za-z_$][\w$]*)/.exec(src.slice(i));
      if (k) { i += k[0].length; return env.imgUrl(k[1]); }
    }
    if (id[0] === 'null') return '';
    if (src[i] === '.' || src[i] === '[') throw new Unsupported('وصول إلى خاصية: ' + id[0]);
    if (!(id[0] in env.vars)) throw new Unsupported('متغير غير معروف: ' + id[0]);
    return env.vars[id[0]];
  }
  function term() {
    let v = primary();
    for (;;) { ws(); const op = src[i]; if (op !== '*' && op !== '/') return v; i++; const r = primary(); v = op === '*' ? v * r : v / r; }
  }
  function expr() {
    let v = term();
    for (;;) {
      ws(); const op = src[i];
      if (op !== '+' && op !== '-') return v;
      i++; const r = term();
      v = op === '+' ? (typeof v === 'string' || typeof r === 'string' ? String(v) + String(r) : v + r) : v - r;
    }
  }
  function tplAt() {
    i++; let out = '';
    while (i < src.length && src[i] !== '`') {
      if (src[i] === '\\') { out += src[i + 1]; i += 2; continue; }
      if (src[i] === '$' && src[i + 1] === '{') { i += 2; const v = expr(); ws(); if (src[i] !== '}') throw new Unsupported('قالب'); i++; out += Array.isArray(v) ? v.join('') : v; continue; }
      out += src[i++];
    }
    i++; return out;
  }
  const v = expr(); ws();
  if (i < src.length) throw new Unsupported('بقية غير مفهومة: ' + src.slice(i, i + 20));
  return v;
}

/** يحوّل أي قيمة مستخرجة (نص، قالب، تعبير) إلى قيمتها النهائية أو يرمي Unsupported */
function resolve(v, env) {
  if (v == null) return v;
  if (typeof v !== 'object') return v;
  if (v.__tpl) return evalExpr(v.__tpl, env);
  if (v.__expr) {
    const e = v.__expr.trim();
    if (e.startsWith('{')) { const pv = parseLiteral(e, 0).value; if (pv && pv.__expr) throw new Unsupported('كائن غير قابل للتحليل'); return resolve(pv, env); }
    if (e.startsWith('(') && /=>/.test(e)) throw new Unsupported('رسم مولَّد بدالة');
    return evalExpr(e, env);
  }
  if (v.__ref) throw new Unsupported('مرجع غير معروف');
  if (Array.isArray(v)) return v.map((x) => resolve(x, env));
  const o = {};
  for (const [k, x] of Object.entries(v)) o[k] = resolve(x, env);
  return o;
}

// ======================= تحويل الأجزاء =======================
// الصور المضمّنة مباشرة في HTML (data:image) تُحفظ ملفات في content/media وتُستبدل برابط محلي آمن
let CURRENT_BANK = '';
function extractInlineImages(html) {
  return html.replace(/src=(["'])(data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=\s]+)\1/g, (all, q, data, ext) => {
    const buf = Buffer.from(data.slice(data.indexOf(',') + 1), 'base64');
    const name = `${CURRENT_BANK}-inline-${require('crypto').createHash('sha1').update(buf).digest('hex').slice(0, 12)}.${ext === 'jpeg' ? 'jpg' : ext}`;
    fs.writeFileSync(path.join(MEDIA, name), buf);
    return `src="/api/media/${name}"`;
  });
}
const H = (s) => sanitize(s == null ? '' : extractInlineImages(String(s)));
const imgTag = (env, k, alt = '') => `<div class="fig"><img src="${env.imgUrl(k)}" alt="${alt}"></div>`;
const marksFromZones = (zones) => zones.map((z, i) => ({ x: z.x + z.w / 2, y: z.y + z.h / 2, l: AR_NUM(i + 1) }));

function convPart(bank, p, env, q) {
  p = resolve(p, env);
  const t = p.type || p.t;
  const pts = +p.pts || 1;
  const prompt = H([p.q, p.lab, p.label].find((x) => typeof x === 'string') || '');
  switch (t) {
    case 'mc': return [{ type: 'choice', q: prompt, opts: p.opts.map(H), a: p.ans, pts }];
    case 'single': {
      const out = [{ type: 'choice', q: prompt, opts: p.o.map(H), a: p.a, pts }];
      if (p.explain) out.push({ type: 'open', q: 'فسّر إجابتك.', model: '', pts: 1 });
      return out;
    }
    case 'mcq': return [{ type: 'choice', q: prompt, opts: (p.opts || p.o).map(H), a: p.a, pts }];
    case 'multi': return [{ type: 'multi', q: prompt, opts: (p.opts || p.o).map(H), a: p.a, pts }];
    case 'num': {
      const a = (Array.isArray(p.a ?? p.ans) ? (p.a ?? p.ans) : [p.a ?? p.ans]).map(Number);
      if (a.some((x) => !isFinite(x))) throw new Unsupported('إجابة عددية غير صالحة');
      return [{ type: 'num', q: prompt === H(p.label || '') ? '' : prompt, label: H(p.l ?? p.label ?? ''), unit: H(p.u || p.unit || ''), pre: H(p.pre || ''), a, tol: +p.tol || 0, pts }];
    }
    case 'text':
      if (p.acc) return [{ type: 'short', q: prompt, acc: p.acc, n: 1, model: H(p.model || ''), pts }];
      return [{ type: 'open', q: prompt, model: '', pts }];
    case 'open': return [{ type: 'open', q: prompt, model: H(p.model || ''), keys: p.keys || undefined, pts }];
    case 'words': return [{ type: 'short', q: prompt, acc: p.acc, n: p.n || 1, model: `يكفي ذكر ${p.n || 1} من: ${p.acc.join('، ')}`, pts }];
    case 'match':
      if (p.ch) return [{ type: 'match', q: prompt, opts: p.ch.map(H), rows: p.rows.map(([l, a]) => ({ l: H(l), a })), pts }];
      return [{ type: 'match', q: prompt, opts: p.opts.map(H), rows: p.rows.map((r) => ({ l: H(r.l), a: p.opts.indexOf(r.a) })), pts }];
    case 'cls': return [{ type: 'match', q: prompt, opts: p.cats.map(H), rows: p.items.map((r) => ({ l: H(r.l), a: p.cats.indexOf(r.a) })), pts }];
    case 'sel': return [{ type: 'match', q: prompt, opts: p.o.map(H), rows: p.r.map((r) => ({ l: H(r.l), a: r.a })), pts }];
    case 'slots': {
      const bankOpt = (b) => (typeof b === 'object' ? (b.img ? H(`<span class="optimg"><img src="${env.imgUrl(b.img)}" alt="">${b.l}</span>`) : H(b.l)) : H(env.fns.fmt(b)));
      const bankKey = (b) => (typeof b === 'object' ? b.l : b);
      if (p.lab) return [{ type: 'match', q: prompt || 'رتّب: اختر لكل موضع العنصر المناسب.', opts: p.bank.map(bankOpt), rows: p.lab.map((l, i) => ({ l: H(l), a: p.bank.map(bankKey).indexOf(p.a[i]) })), pts }];
      if (p.slots && typeof p.bank[0] === 'object') return [{ type: 'match', q: prompt, opts: p.bank.map(bankOpt), rows: p.slots.map((s) => ({ l: H(s.l), a: p.bank.map(bankKey).indexOf(s.a) })), pts }];
      if (p.sl) return [{ type: 'match', q: prompt || 'اختر الإجابة المناسبة لكل فراغ.', opts: p.bank.map((b) => H(env.fns.fmt(b))), rows: p.sl.map((s) => ({ l: H(s.pre), a: p.bank.indexOf(s.a) })), pts: p.pts || p.sl.length }];
      return [{ type: 'match', q: prompt, opts: p.bank.map(H), rows: p.slots.map((s) => ({ l: H(s.l), a: p.bank.indexOf(s.a) })), pts }];
    }
    case 'order': {
      if (p.items) return [{ type: 'match', q: prompt || 'رتّب العناصر: اختر لكل موضع العنصر المناسب.', opts: p.items.map(H), rows: p.a.map((x, i) => ({ l: `الموضع ${AR_NUM(i + 1)}`, a: p.items.indexOf(x) })), pts }];
      const opts = p.bank.map((b) => (typeof b !== 'object' ? H(b) : b.img ? H(`<span class="optimg"><img src="${env.imgUrl(b.img)}" alt="">${b.l}</span>`) : H(b.l)));
      const labels = p.bank.map((b) => (typeof b === 'object' ? b.l : b));
      return [{ type: 'match', q: prompt || 'رتّب العناصر بالترتيب الصحيح.', opts, rows: p.slots.map((s) => ({ l: `الموضع ${AR_NUM(s.l)}`, a: labels.indexOf(s.a) })), pts }];
    }
    case 'zones': return [{ type: 'match', q: prompt || 'اختر لكل موضع مرقّم في الشكل العبارة المناسبة.', img: env.imgUrl(p.img), marks: marksFromZones(p.zones), opts: p.bank.map(H), rows: p.zones.map((z, i) => ({ l: `الموضع ${AR_NUM(i + 1)}`, a: p.bank.indexOf(z.a) })), pts }];
    case 'hot': return [{ type: 'choice', q: prompt, img: env.imgUrl(p.img), marks: p.spots.map((s) => ({ x: s.x, y: s.y, l: s.l })), opts: p.spots.map((s) => H(s.l)), a: p.a, pts }];
    case 'grid': return [{ type: 'grid', q: prompt, cols: p.cols.map(H), rows: p.rows.map(H), a: p.a.map((r) => r.map((c) => (c ? 1 : 0))), pts }];
    case 'bars': return [{ type: 'nums', q: prompt, rows: p.labels.map((l, i) => ({ l: H(`طول عمود ${l}`), a: p.a[i], tol: 0 })), pts }];
    case 'nline': return [{ type: 'nums', q: prompt || `اكتب العدد الذي يمثله كل حرف على خط الأعداد (من ${p.min} إلى ${p.max}).`, rows: p.pts.map((r) => ({ l: H(r.l), a: r.a, tol: p.step || 0 })), pts: p.pts.length }];
    case 'point': return [{ type: 'nums', q: prompt || 'اكتب إحداثيي الموقع الجديد.', rows: [{ l: 'الإحداثي السيني (س)', a: p.a[0], tol: 0 }, { l: 'الإحداثي الصادي (ص)', a: p.a[1], tol: 0 }], pts: 2 }];
    case 'dice': {
      const cols = [1, 2, 3, 4, 5, 6].map(String);
      return [{ type: 'grid', q: 'ضع علامة في كل خلية من جدول فضاء العينة يكون فيها مجموع العددين 7 (الصفوف: حجر النرد الأول، الأعمدة: الثاني).', cols, rows: cols.map((c) => `الأول = ${c}`), a: cols.map((_, i) => cols.map((__, j) => (i + j + 2 === 7 ? 1 : 0))), pts: 2 }];
    }
    default: throw new Unsupported('نوع سؤال غير مدعوم: ' + t);
  }
}

// ======================= تحويل الأسئلة لكل بنك =======================
function convert(bank, raw) {
  CURRENT_BANK = bank;
  const { Q, IMG } = raw;
  const extra = {};
  if (raw.VENN) extra.VENN = raw.VENN;
  const env = makeEnv(bank, IMG, extra);
  const out = [];
  Q.forEach((q, n) => {
    const issues = [];
    const tryR = (v, label) => { try { return resolve(v, env); } catch (e) { if (e instanceof Unsupported) { issues.push(`${label}: ${e.message}`); return null; } throw e; } };
    let stem = '', fig = '', parts = [], domain, cog, diff = '', topic = '', expl = '';
    if (bank === 'math4') {
      stem = tryR(q.t, 'نص السؤال') || '';
      if (q.fig !== undefined) fig = tryR(q.fig, 'الشكل') || '';
      domain = DOMAIN.math4[q.d]; cog = q.c; expl = tryR(q.ex, 'الشرح') || '';
      if (!Array.isArray(q.parts)) issues.push('تفاعل خاص في الصفحة الأصلية (' + (q.custom || 'غير معروف') + ')');
    } else if (bank === 'math8') {
      stem = tryR(q.s, 'نص السؤال') || '';
      domain = DOMAIN.math8[q.d]; cog = COG_AR[first(q.lv)]; expl = tryR(q.sol, 'الشرح') || '';
    } else if (bank === 'sci4') {
      stem = q.stem || '';
      if (q.facts) stem += '<ul>' + q.facts.map((f) => `<li>${f}</li>`).join('') + '</ul>';
      if (q.table) stem += env.fns.tbl(q.table[0], q.table.slice(1));
      if (q.img) { try { fig += imgTag(env, q.img); } catch (e) { issues.push('صورة: ' + e.message); } }
      if (q.chart) issues.push('رسم بياني مولَّد في الصفحة الأصلية');
      if (q.legend) fig += `<p class="small">${q.legend}</p>`;
      if (q.after) fig += `<p>${q.after}</p>`;
      domain = DOMAIN.sci4[q.d]; cog = COG_AR[first(q.lvl)]; diff = DIFF_AR[first(q.df)] || ''; topic = q.topic || ''; expl = q.why || '';
    } else {
      stem = q.stem || '';
      for (const k of q.figs || []) { try { fig += imgTag(env, k); } catch (e) { issues.push('صورة: ' + e.message); } }
      if (q.html) fig += tryR(q.html, 'الشكل') || '';
      domain = DOMAIN.sci8[q.s]; cog = COG_AR[first(q.dom)]; diff = DIFF_AR[first(q.diff)] || ''; topic = q.topic || '';
    }
    const srcParts = Array.isArray(q.parts) ? q.parts : Array.isArray(q.p) ? q.p : [];
    for (const [k, p] of srcParts.entries()) {
      try { parts.push(...convPart(bank, p, env, q)); }
      catch (e) {
        if (e instanceof Unsupported) issues.push(`الجزء ${k + 1}: ${e.message}`);
        else if (e instanceof TypeError) issues.push(`الجزء ${k + 1}: بنية غير متوقعة (${(p && (p.t || p.type)) || '?'})`);
        else throw e;
      }
    }
    for (const p of parts) {
      if ((p.type === 'match') && p.rows.some((r) => !(r.a >= 0))) issues.push('مفتاح توصيل غير مطابق');
      if (p.type === 'open' && !p.model) p.model = '';
    }
    if (!parts.length && !issues.length) issues.push('لا توجد أجزاء قابلة للإجابة');
    const item = {
      journey: bank, domain: domain || '', cog: cog || '', diff, topic,
      stem: H(stem), fig: H(fig), parts, explanation: H(expl),
      source: { bank: SOURCES[bank], n: n + 1 },
      issues,
    };
    // حماية: صورة بلا مصدر بعد التعقيم تعني شكلًا مفقودًا، فيبقى السؤال مسودة
    if (/<img(?![^>]*\ssrc=)[^>]*>/.test(JSON.stringify(item))) issues.push('صورة مفقودة بعد التحويل');
    out.push(item);
  });
  return out;
}

// ======================= التنفيذ =======================
const { extractVar } = require('./literal.js');
let total = 0, flagged = 0;
for (const bank of ['math4', 'sci4', 'math8', 'sci8']) {
  const raw = JSON.parse(fs.readFileSync(path.join(IN, bank + '.json'), 'utf8'));
  // شكل «فن» الثابت في علوم الثامن (نص SVG حرفي بلا كود) إن وُجد في المصدر المرافق
  const vennFile = path.join(IN, bank + '.venn.svg');
  if (fs.existsSync(vennFile)) raw.VENN = fs.readFileSync(vennFile, 'utf8');
  const { fixQuestion } = require('./wording.js');
  const items = convert(bank, raw).map((x) => fixQuestion(x).q);
  fs.writeFileSync(path.join(OUT, bank + '.json'), JSON.stringify(items, null, 1));
  const bad = items.filter((x) => x.issues.length);
  total += items.length; flagged += bad.length;
  const types = {}; items.forEach((x) => x.parts.forEach((p) => (types[p.type] = (types[p.type] || 0) + 1)));
  console.log(`${bank}: ${items.length} سؤال، ${bad.length} تحتاج مراجعة | الأجزاء: ${JSON.stringify(types)}`);
  bad.slice(0, 40).forEach((x) => console.log(`   #${x.source.n}: ${x.issues.join(' · ')}`));
}
console.log(`المجموع: ${total} سؤال، منها ${flagged} تحتاج مراجعة قبل النشر.`);
module.exports = { extractVar };
