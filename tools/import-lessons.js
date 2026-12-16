#!/usr/bin/env node
/* تحويل دروس «المادة الإثرائية» التفاعلية (ملفات HTML ذاتية) إلى أسئلة في بنك الصف الرابع.
   كل أنشطة السحب والتوصيل بالخطوط تصبح أسئلة «بالضغط» فقط: يضغط الطالب على الخيار المناسب لكل بطاقة.
   الاستخدام: node tools/import-lessons.js <journey> <domain> <ملف.html> [...]
   مثال:     node tools/import-lessons.js sci4 earth "درس علوم الأرض.html"
   لا يُنفَّذ أي كود من الملف: نقرأ كائني IMG و D بصيغة JSON فقط. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const MEDIA = path.join(ROOT, 'content', 'media');
const [journey, domain, ...files] = process.argv.slice(2);
if (!journey || !domain || !files.length) { console.error('الاستخدام: node tools/import-lessons.js <journey> <domain> <file.html>...'); process.exit(1); }

const BANK = 'المادة الإثرائية (تيمز ٢٠٢٧) — إعداد أ. فاطمة ممدوح';
const ORD = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس'];
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// خلط ثابت (نفس الناتج في كل تشغيل) حتى لا تكون الإجابة الصحيحة دائمًا في الموضع نفسه
function shuffle(arr, seed) {
  const a = arr.slice();
  let h = crypto.createHash('sha1').update(seed).digest();
  for (let i = a.length - 1; i > 0; i--) {
    if (!h.length) h = crypto.createHash('sha1').update(seed + i).digest();
    const j = h[0] % (i + 1); h = h.subarray(1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  // تجنب أن يبقى الترتيب كما هو تمامًا
  if (a.length > 1 && a.every((x, i) => x === arr[i])) a.push(a.shift());
  return a;
}

// استخراج كائن JSON يبدأ بعد «var NAME=» بموازنة الأقواس (مع احترام النصوص)
function grabJson(src, name) {
  const at = src.indexOf(`var ${name}=`);
  if (at < 0) return null;
  let i = src.indexOf('{', at), depth = 0, inStr = false, q = '';
  const start = i;
  for (; i < src.length; i++) {
    const c = src[i];
    if (inStr) { if (c === '\\') i++; else if (c === q) inStr = false; continue; }
    if (c === '"' || c === "'") { inStr = true; q = c; continue; }
    if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return JSON.parse(src.slice(start, i + 1));
  }
  throw new Error('تعذّرت قراءة ' + name);
}

function saveImage(IMG, key, prefix) {
  const uri = IMG && IMG[key];
  const m = uri && /^data:image\/(webp|png|jpe?g|gif);base64,(.+)$/.exec(uri);
  if (!m) return null;
  const name = `${prefix}-${key.replace(/[^a-z0-9.-]/gi, '_')}`;
  fs.mkdirSync(MEDIA, { recursive: true });
  fs.writeFileSync(path.join(MEDIA, name), Buffer.from(m[2], 'base64'));
  return name;
}

const out = [];
for (const file of files) {
  const src = fs.readFileSync(file, 'utf8');
  const IMG = grabJson(src, 'IMG') || {};
  const D = grabJson(src, 'D');
  const prefix = `${journey}-x-${D.id || 'lesson'}`;
  const img = (key, alt, w = 600) => {
    const f = saveImage(IMG, key, prefix);
    return f ? `<img src="/api/media/${f}" width="${w}" alt="${esc(alt || '')}">` : '';
  };
  D.items.forEach((it, i) => {
    const seed = `${D.id}#${i}`;
    const label = (s) => (String(s).startsWith('@') ? img(String(s).slice(1), 'شكل', 140) : esc(s));
    const base = {
      journey, domain, cog: it.type === 'mc' ? 'k' : 'a', diff: 'easy', topic: D.title,
      stem: esc(it.q), fig: it.img ? img(it.img, D.title) : '', explanation: esc(it.ex || ''),
      source: { bank: `${BANK} — ${D.title} ${D.pages || ''}`.trim(), n: i + 1, lesson: D.id, ref: it.src || '' }, issues: [],
    };
    let part;
    if (it.type === 'mc' || it.type === 'multi') {
      const order = shuffle(it.o.map((_, k) => k), seed);
      const opts = order.map((k) => esc(it.o[k]));
      part = it.type === 'mc'
        ? { type: 'choice', q: '', opts, a: order.indexOf(it.a), pts: 1 }
        : { type: 'multi', q: '', opts, a: it.a.map((k) => order.indexOf(k)), pts: 1 };
    } else if (it.type === 'classify') {
      part = { type: 'match', q: 'اضغط المجموعة المناسبة لكل بطاقة:', opts: it.cats.map(esc), rows: shuffle(it.items, seed).map(([l, c]) => ({ l: esc(l), a: c })), pts: 2 };
      base.explanation ||= 'الصحيح: ' + it.items.map(([l, c]) => `${esc(l)} ← ${esc(it.cats[c])}`).join('، ') + '.';
    } else if (it.type === 'match' || it.type === 'connect') {
      const order = shuffle(it.pairs.map((_, k) => k), seed);
      part = { type: 'match', q: 'اضغط ما يناسب كل بطاقة:', opts: order.map((k) => esc(it.pairs[k][1])), rows: shuffle(it.pairs.map((p, k) => ({ l: label(p[0]), a: order.indexOf(k) })), seed + 'r'), pts: 2 };
      if (!base.explanation && it.pairs.every((p) => !String(p[0]).startsWith('@'))) base.explanation = 'الصحيح: ' + it.pairs.map((p) => `${esc(p[0])} ← ${esc(p[1])}`).join('، ') + '.';
    } else if (it.type === 'order') {
      part = { type: 'match', q: 'اضغط رتبة كل بطاقة:', opts: ORD.slice(0, it.items.length), rows: shuffle(it.items.map((t, k) => ({ l: esc(t), a: k })), seed), pts: 2 };
      base.explanation ||= 'الترتيب الصحيح: ' + it.items.map(esc).join(' ← ') + '.';
    } else { console.warn('نوع غير مدعوم:', it.type); return; }
    out.push({ ...base, parts: [part] });
  });
  console.log(`✓ ${D.title}: ${D.items.length} نشاطًا`);
}

// إضافة إلى ملف البنك بعد حذف أي نسخة سابقة من الدروس نفسها (إعادة التشغيل آمنة)
const bankFile = path.join(ROOT, 'content', journey + '.json');
const lessons = new Set(out.map((q) => q.source.lesson));
const bank = fs.existsSync(bankFile) ? JSON.parse(fs.readFileSync(bankFile, 'utf8')) : [];
const kept = bank.filter((q) => !(q.source && lessons.has(q.source.lesson)));
fs.writeFileSync(bankFile, JSON.stringify([...kept, ...out], null, 2));
console.log(`أُضيف ${out.length} سؤالًا إلى ${path.relative(ROOT, bankFile)} (المجموع ${kept.length + out.length}).`);
