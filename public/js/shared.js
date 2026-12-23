/* وحدة مشتركة بين الخادم والمتصفح: تحليل الأعداد، التصحيح العددي، والتحويلات الهندسية */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Shared = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const AR = '٠١٢٣٤٥٦٧٨٩';
  const FA = '۰۱۲۳۴۵۶۷۸۹';

  function normalizeDigits(s) {
    return String(s == null ? '' : s)
      .replace(/[٠-٩]/g, (d) => String(AR.indexOf(d)))
      .replace(/[۰-۹]/g, (d) => String(FA.indexOf(d)));
  }

  function toArabicDigits(s) {
    return String(s).replace(/[0-9]/g, (d) => AR[+d]);
  }

  /**
   * يحلّل إجابة عددية مكتوبة بأي صيغة شائعة.
   * يعيد {value, form} حيث form: integer | decimal | fraction | mixed — أو null إن تعذّر التحليل.
   */
  function parseNumber(input) {
    let s = normalizeDigits(input)
      .replace(/[‎‏‪-‮⁦-⁩]/g, '')
      .replace(/[−–—‐]/g, '-')
      .replace(/٫/g, '.')
      .replace(/[⁄∕÷]/g, '/')
      .replace(/\s+/g, ' ')
      .trim();
    if (!s) return null;
    // الفاصلة العربية أو اللاتينية كفاصلة عشرية (لا نستخدم فواصل الآلاف في المسابقة)
    s = s.replace(/[،,]/g, '.');
    // إشارة سالبة مكتوبة بعد العدد بسبب الكتابة من اليمين إلى اليسار: "٢-"
    let neg = false;
    if (/^[^-]+-$/.test(s)) { neg = true; s = s.slice(0, -1).trim(); }
    if (s[0] === '-') { neg = !neg; s = s.slice(1).trim(); }
    else if (s[0] === '+') { s = s.slice(1).trim(); }
    let m, value, form;
    if ((m = s.match(/^(\d+) (\d+) ?\/ ?(\d+)$/))) {
      const den = +m[3];
      if (den === 0) return null;
      value = +m[1] + +m[2] / den; form = 'mixed';
    } else if ((m = s.match(/^(\d+(?:\.\d+)?) ?\/ ?(\d+(?:\.\d+)?)$/))) {
      const den = +m[2];
      if (den === 0) return null;
      value = +m[1] / den; form = 'fraction';
    } else if ((m = s.match(/^(\d*\.\d+|\d+\.?)$/))) {
      value = parseFloat(m[1]);
      form = /\./.test(m[1]) && !/\.$/.test(m[1]) ? 'decimal' : 'integer';
    } else {
      return null;
    }
    if (!isFinite(value)) return null;
    return { value: neg ? -value : value, form };
  }

  /**
   * يصحّح إجابة عددية. q: {correct, tolerance, forms: ['decimal','fraction']}
   * 'decimal' تشمل الأعداد الصحيحة والعشرية، و'fraction' تشمل الكسور والأعداد الكسرية.
   */
  function checkNumeric(input, q) {
    const p = parseNumber(input);
    if (!p) return { ok: false, reason: 'unparsed' };
    const forms = Array.isArray(q.forms) && q.forms.length ? q.forms : ['decimal', 'fraction'];
    const family = p.form === 'fraction' || p.form === 'mixed' ? 'fraction' : 'decimal';
    if (!forms.includes(family)) return { ok: false, reason: 'form', parsed: p };
    const tol = Math.max(Math.abs(+q.tolerance || 0), 1e-9);
    const ok = Math.abs(p.value - +q.correct) <= tol + 1e-12;
    return { ok, parsed: p };
  }

  // ---------- هندسة ----------
  function reflectPoint(p, axis) {
    if (axis === 'x') return { x: p.x, y: -p.y };
    if (axis === 'y') return { x: -p.x, y: p.y };
    return { x: -p.x, y: -p.y }; // 'o' نقطة الأصل
  }

  function dist(a, b) { return Math.hypot(b.x - a.x, b.y - a.y); }

  /** قياس الزاوية a-v-b بالدرجات في المدى [0, 180] */
  function angleDeg(a, v, b) {
    const a1 = Math.atan2(a.y - v.y, a.x - v.x);
    const a2 = Math.atan2(b.y - v.y, b.x - v.x);
    let d = Math.abs(a1 - a2) * 180 / Math.PI;
    if (d > 180) d = 360 - d;
    return d;
  }

  function primeLabel(label) {
    if (!label) return '′';
    if (label.endsWith('″')) return label + '′';
    if (label.endsWith('′')) return label.slice(0, -1) + '″';
    return label + '′';
  }

  function labelForIndex(i) {
    const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    return i < 26 ? L[i] : L[i % 26] + Math.floor(i / 26);
  }

  /** تنسيق رقم: تقريب إلى منزلتين وحذف الأصفار الزائدة، مع إشارة سالب رياضية */
  function fmt(n, d) {
    if (d == null) d = 2;
    const f = Math.pow(10, d);
    let r = Math.round(n * f) / f;
    if (Object.is(r, -0) || Math.abs(r) < 1 / f / 2) r = 0;
    const s = String(r);
    return s.startsWith('-') ? '−' + s.slice(1) : s;
  }

  const TRACKS = { numbers: 'الأعداد', algebra: 'الجبر', geometry: 'الهندسة' };
  const STAGES = {
    castle: { name: 'القلعة العُمانية', short: 'القلعة', order: 1 },
    ship: { name: 'السفينة العُمانية', short: 'السفينة', order: 2 },
    khanjar: { name: 'الخنجر العُماني', short: 'الخنجر', order: 3 },
    custom: { name: 'اختبار المعلم', short: 'اختبار المعلم', order: 9, custom: true },
  };
  const SLOTS = {
    castle_numbers: { stage: 'castle', track: 'numbers', label: 'القلعة – الأعداد' },
    castle_algebra: { stage: 'castle', track: 'algebra', label: 'القلعة – الجبر' },
    castle_geometry: { stage: 'castle', track: 'geometry', label: 'القلعة – الهندسة' },
    ship: { stage: 'ship', label: 'السفينة' },
    khanjar: { stage: 'khanjar', label: 'الخنجر' },
  };
  const QTYPES = { mcq: 'اختيار من متعدد', numeric: 'إجابة عددية', essay: 'إجابة مقالية', drawing: 'رسم من السبورة' };

  // توقيت سلطنة عُمان ثابت: UTC+4 بلا توقيت صيفي
  const OMAN_OFFSET_MS = 4 * 3600 * 1000;
  /** "2026-11-11T08:00" بتوقيت عُمان ← ميلي ثانية UTC */
  function omanLocalToUtc(str) {
    if (!str) return null;
    const m = String(str).match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
    if (!m) return null;
    return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) - OMAN_OFFSET_MS;
  }
  /** ميلي ثانية UTC ← "2026-11-11T08:00" بتوقيت عُمان (لحقول datetime-local) */
  function utcToOmanLocal(ms) {
    if (ms == null) return '';
    const d = new Date(ms + OMAN_OFFSET_MS);
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}T${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
  }

  // ======================= الرحلات (الصف × المادة) ومجالات TIMSS =======================
  const JOURNEYS = {
    math4: { grade: '4', subject: 'math', subjectName: 'الرياضيات', name: 'رحلة الرياضيات', tracks: { numbers: 'الأعداد', geometry: 'القياس والهندسة', data: 'البيانات' } },
    sci4: { grade: '4', subject: 'sci', subjectName: 'العلوم', name: 'رحلة العلوم', tracks: { life: 'علوم الحياة', physical: 'العلوم الفيزيائية', earth: 'علوم الأرض' } },
    math8: { grade: '8', subject: 'math', subjectName: 'الرياضيات', name: 'رحلة الرياضيات', tracks: { numbers: 'الأعداد', algebra: 'الجبر', geometry: 'الهندسة', data: 'البيانات والاحتمالات' } },
    sci8: { grade: '8', subject: 'sci', subjectName: 'العلوم', name: 'رحلة العلوم', tracks: { biology: 'الأحياء', physics: 'الفيزياء والكيمياء', earth: 'علوم الأرض' } },
    // رحلة القراءة (على نمط PIRLS) للصف الرابع: نصوص أدبية ونصوص معلوماتية
    read4: { grade: '4', subject: 'read', subjectName: 'القراءة', name: 'رحلة القراءة', tracks: { literary: 'نصوص أدبية', informational: 'نصوص معلوماتية' } },
    // تهيئة للاختبارات الدولية الأخرى للصف الثامن: PISA (توظيف المعرفة في مواقف الحياة) وICILS (الثقافة الحاسوبية والمعلوماتية)
    pisa8: { grade: '8', subject: 'pisa', subjectName: 'المعرفة في الحياة', name: 'رحلة PISA', tracks: { math: 'الرياضيات في الحياة', science: 'العلوم في الحياة', reading: 'القراءة في الحياة' } },
    icils8: { grade: '8', subject: 'icils', subjectName: 'الثقافة الرقمية', name: 'رحلة ICILS', tracks: { cil: 'الثقافة المعلوماتية', ct: 'التفكير الحاسوبي', safety: 'الأمان والتواصل الرقمي' } },
  };
  const GRADES = { 4: 'الصف الرابع', 8: 'الصف الثامن' };
  // المنصة مخصّصة لـ TIMSS (رياضيات وعلوم): رحلات القراءة وPISA وICILS مخفية ويمكن إعادتها بإفراغ هذه القائمة
  const HIDDEN_JOURNEYS = ['read4', 'pisa8', 'icils8'];
  const ACTIVE = Object.keys(JOURNEYS).filter((k) => !HIDDEN_JOURNEYS.includes(k));
  const journeysForGrade = (g) => ACTIVE.filter((k) => JOURNEYS[k].grade === String(g));
  const COG = { k: 'معرفة', a: 'تطبيق', r: 'استدلال' };
  const DIFF = { easy: 'سهل', medium: 'متوسط', hard: 'صعب' };
  const PTYPES = {
    choice: 'اختيار من متعدد', multi: 'اختيار أكثر من إجابة', num: 'إجابة عددية', nums: 'عدة إجابات عددية',
    short: 'إجابة قصيرة', open: 'إجابة مفتوحة', draw: 'رسم على السبورة', match: 'توصيل وتصنيف', grid: 'جدول اختيارات',
    clock: 'محاكاة: ساعة', numline: 'محاكاة: خط أعداد أو تدريج', point: 'محاكاة: المستوى الإحداثي', order: 'محاكاة: ترتيب بالسحب',
    classify: 'محاكاة: تصنيف بالسحب', bars: 'محاكاة: تمثيل بالأعمدة', circuit: 'محاكاة: دائرة كهربائية', balance: 'محاكاة: ميزان',
    hotspot: 'محاكاة: اضغط على جزء من الصورة', shape: 'محاكاة: اسحب رؤوس الشكل على الشبكة',
    tiles: 'محاكاة: غطِّ الشكل بالبلاطات', experiment: 'محاكاة: تجربة افتراضية (استقصاء)',
    tf: 'صح أو خطأ', cloze: 'إكمال الفراغ (قائمة منسدلة أو كتابة)',
  };
  // فئات أنواع الأسئلة لتصفية الاختبار المحاكي
  const QCATS = {
    sim: ['clock', 'numline', 'point', 'order', 'classify', 'bars', 'circuit', 'balance', 'hotspot', 'shape', 'tiles', 'experiment'],
    choice: ['choice', 'multi', 'tf'],
    written: ['num', 'nums', 'cloze'],
    drag: ['match', 'order', 'classify', 'grid'],
  };
  // أنواع محددة بالشكل t:<نوع> (مثل t:tf)، ومنها أنواع مركّبة: سؤال هجين، وقائمة منسدلة، وإكمال بالكتابة
  const QTYPE_KEYS = ['choice', 'multi', 'tf', 'num', 'cloze-sel', 'cloze-write', 'match', 'grid', 'order', 'classify', 'hybrid', 'clock', 'numline', 'point', 'bars', 'circuit', 'balance', 'hotspot', 'shape', 'tiles', 'experiment'];
  const partHas = (q, f) => (q.parts || []).some(f);
  function inCat(q, cat) {
    if (!cat) return true;
    if (QCATS[cat]) return partHas(q, (p) => QCATS[cat].includes(p.type));
    if (typeof cat !== 'string' || !cat.startsWith('t:')) return true;
    const t = cat.slice(2);
    if (t === 'hybrid') return (q.parts || []).length > 1 && new Set(q.parts.map((p) => p.type)).size > 1;
    if (t === 'cloze-sel') return partHas(q, (p) => p.type === 'cloze' && (p.slots || []).some((x) => x.t === 'sel'));
    if (t === 'cloze-write') return partHas(q, (p) => p.type === 'cloze' && (p.slots || []).some((x) => x.t !== 'sel'));
    if (t === 'num') return partHas(q, (p) => p.type === 'num' || p.type === 'nums');
    return partHas(q, (p) => p.type === t);
  }
  const validCat = (c) => !c || !!QCATS[c] || (typeof c === 'string' && c.startsWith('t:') && QTYPE_KEYS.includes(c.slice(2)));
  const MANUAL_TYPES = { open: 1, draw: 1 };

  /** تطبيع النص العربي لمقارنة الإجابات القصيرة: حذف التشكيل وتوحيد الهمزات والتاء المربوطة والياء */
  function normalizeArabic(s) {
    return normalizeDigits(s)
      .replace(/[ً-ْٰـ]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
      .toLowerCase().replace(/\s+/g, ' ').trim();
  }

  // ---------- اقتراح درجة الإجابة المكتوبة (للمعلم، وهو صاحب القرار) ----------
  const STOP = new Set('في من على الى إلى عن مع هذا هذه ذلك تلك التي الذي الذين ان أن إن او أو ثم لا لم لن ما ماذا لماذا كيف هل كل بعض عند قد كان كانت يكون تكون هو هي هم انه أنه لانه لأنه لان لأن اذا إذا حتى بين بعد قبل مثل غير ايضا أيضا فقط جدا اي أي وهو وهي وان'.split(' ').map((w) => normalizeArabic(w)));
  /** جذر تقريبي للكلمة: يحذف أدوات الربط وال التعريف ونهايات شائعة، فتتطابق «المسافة» و«مسافه» و«بالمسافات» */
  function stemAr(w) {
    let s = normalizeArabic(w).replace(/[^ء-ي0-9.]/g, '');
    s = s.replace(/^(وال|فال|بال|كال|لل|ال)/, '');
    if (s.length > 4) s = s.replace(/^[وفبل](?=..)/, '');
    if (s.length > 4) s = s.replace(/(ات|ون|ين|ها|هم|كم|نا|ان)$/, '');
    if (s.length > 3) s = s.replace(/[هي]$/, '');
    return s;
  }
  /** الكلمات المهمة في الإجابة النموذجية (عند عدم وجود كلمات مفتاحية) */
  function modelKeys(model) {
    const words = String(model || '').split(/[\s،,.؛:()«»"'\-–—!؟?]+/).map((w) => normalizeArabic(w)).filter((w) => w.length >= 4 && !STOP.has(w));
    return [...new Set(words)].sort((a, b) => b.length - a.length).slice(0, 6);
  }
  /**
   * يقترح درجة لجزء مكتوب (مفتوح أو قصير) بمقارنة كتابة الطالب بالكلمات المفتاحية أو بالإجابة النموذجية.
   * يعيد { points, max, hits, keys, need, source } — اقتراح فقط، والمعلم يعتمده أو يعدّله.
   */
  /** لبّ الكلمة للمقارنة: الجذر التقريبي دون حرف المضارعة (فتتطابق «ينقل» و«تنقل» و«نقل») */
  const coreAr = (w) => { const s = stemAr(String(w).replace(/[ءئؤ]/g, 'ا')); return s.length >= 4 ? s.replace(/^[يتنا]/, '') : s; };
  /** هل a حروفها موجودة بالترتيب داخل b بفارق حرف واحد؟ («قرب» و«قريب»، «بعد» و«بعيد») */
  const nearWord = (a, b) => { if (a.length < 3 || b.length - a.length !== 1) return false; let i = 0; for (const ch of b) if (ch === a[i]) i++; return i === a.length; };
  const sameIdea = (a, b) => a === b || (a.length >= 3 && b.length >= 3 && (a.startsWith(b) || b.startsWith(a) || nearWord(a, b) || nearWord(b, a)));
  // الأعداد المكتوبة بالحروف ← أرقام (حتى ٢٠)، لتطابق «تسعة» و«أربعة عشر» الرقمين 9 و14
  const NUMW = [['احد عشر', 11], ['اثنا عشر', 12], ['اثني عشر', 12], ['ثلاثه عشر', 13], ['اربعه عشر', 14], ['خمسه عشر', 15], ['سته عشر', 16], ['سبعه عشر', 17], ['ثمانيه عشر', 18], ['تسعه عشر', 19], ['عشرون', 20], ['عشرين', 20],
    ['واحد', 1], ['اثنان', 2], ['اثنين', 2], ['ثلاثه', 3], ['اربعه', 4], ['خمسه', 5], ['سته', 6], ['سبعه', 7], ['ثمانيه', 8], ['تسعه', 9], ['عشره', 10]];
  const wordsToDigits = (s) => NUMW.reduce((t, [w, n]) => t.replace(new RegExp(`(^|\\s)${w}(?=\\s|$)`, 'g'), `$1${n}`), s);
  const isPattern = (k) => /[\^$\\|()[\]]/.test(k);
  const digitsOf = (k) => (/\d/.test(k) ? normalizeDigits(k).replace(/\D/g, '') : '');
  /** تجميع الكلمات المترادفة: «ينصهر/انصهار» أو «4:15/4.15» مجموعة واحدة، فيكفي أن يذكر الطالب واحدة منها */
  function groupKeys(keys) {
    const groups = [];
    for (const k of keys) {
      const c = isPattern(k) ? '' : coreAr(k), d = digitsOf(k);
      const g = groups.find((gr) => gr.some((o) => {
        if (d && o.d) return d === o.d;
        if (!c || !o.c || d || o.d) return false;
        const a = c.length <= o.c.length ? c : o.c, b = a === c ? o.c : c;
        return a.length >= 3 && (b.includes(a) || b.slice(0, 3) === a.slice(0, 3) || sameIdea(a, b));
      }));
      const item = { k, c, d };
      if (g) g.push(item); else groups.push([item]);
    }
    return groups;
  }
  function suggestScore(p, v) {
    const max = +p.pts || 1;
    const fromKeys = Array.isArray(p.keys) && p.keys.length;
    const fromAcc = p.type === 'short' && Array.isArray(p.acc) && p.acc.length;
    const raw = [...new Set((fromKeys ? p.keys : fromAcc ? p.acc : modelKeys(p.model)).map((k) => String(k).trim()).filter(Boolean))];
    const keys = raw.map((k) => (isPattern(k) ? k : normalizeArabic(k)));
    const source = fromKeys ? 'keys' : fromAcc ? 'acc' : 'model';
    if (typeof v !== 'string' || !v.trim()) return { points: 0, max, hits: [], keys, need: 0, source, empty: true };
    const ans = wordsToDigits(normalizeArabic(String(v).replace(/[ءئؤ]/g, 'ا')));
    const tokens = ans.split(/[\s،,.؛:()«»"'\-–—!؟?]+/).filter(Boolean);
    const cores = tokens.map(coreAr).filter((s) => s.length >= 2);
    const hitOne = (k) => {
      if (isPattern(k)) { try { const re = new RegExp(k); return re.test(ans) || tokens.some((t) => re.test(t)) || re.test(normalizeDigits(v).trim()); } catch { return false; } }
      if (ans.includes(k.replace(/[ءئؤ]/g, 'ا'))) return true;
      const d = digitsOf(k); if (d) return tokens.some((t) => digitsOf(t) === d) || ans.replace(/\D/g, '').includes(d);
      const ks = k.split(' ').map(coreAr).filter(Boolean);
      return ks.length && ks.every((kk) => cores.some((s) => sameIdea(s, kk)));
    };
    const groups = groupKeys(keys);
    const hitGroups = groups.filter((g) => g.some((x) => hitOne(x.k)));
    const hits = hitGroups.map((g) => (g.find((x) => hitOne(x.k)) || g[0]).k);
    // المطلوب: في الإجابة القصيرة عددها المحدد؛ في الكلمات المفتاحية مجموعة واحدة إذا كانت مجموعتين أو أقل، وإلا مجموعتان؛ وفي الإجابة النموذجية نحو ٤٠٪ من كلماتها المهمة
    const need = !keys.length ? 1 : source === 'acc' ? Math.max(1, p.n || 1) : source === 'keys' ? (groups.length <= 2 ? 1 : 2) : Math.min(3, Math.max(1, Math.ceil(keys.length * 0.4)));
    const ratio = keys.length ? Math.min(1, hitGroups.length / need) : 0;
    let points = ratio >= 1 ? max : ratio > 0 ? Math.max(0.5, Math.round((max * ratio) * 2) / 2) : 0;
    if (points > max) points = max;
    return { points, max, hits, keys, need, source, groups: groups.length };
  }
  /** تصحيح آلي واثق لأجزاء «فسّر/اشرح»: درجة كاملة فقط إذا ذكر الطالب كل الأفكار الأساسية المعتمدة (الكلمات المفتاحية: كلها إن كانت فكرتين أو أقل، وإلا فكرتان على الأقل).
   *  غير ذلك يبقى للمصحح، فلا يُعطى صفر آليًا لإجابة قد تكون صحيحة بصياغة أخرى. الكلمات المفتاحية لا تصل إلى متصفح الطالب أثناء الاختبار. */
  function confidentOpen(p, v) {
    if (!Array.isArray(p.keys) || !p.keys.length || typeof v !== 'string' || v.trim().length < 3) return false;
    const s = suggestScore(p, v);
    return s.hits.length >= Math.min(s.groups, 2) && s.hits.length > 0;
  }

  const round2 = (x) => Math.round(x * 100) / 100;
  const hasVal = (v) => v !== undefined && v !== null && !(typeof v === 'string' && !v.trim()) && !(Array.isArray(v) && !v.length);

  /**
   * يصحّح جزءًا من سؤال. يعيد {points, max, auto:true} أو {pending:true} للتصحيح اليدوي.
   * إن لم تطابق الإجابة القصيرة أيًّا من الكلمات المقبولة تُحال إلى المصحح (review) بدل منحها صفرًا.
   */
  function gradePart(p, v, ctx) {
    const max = +p.pts || 1;
    const full = { points: max, max, auto: true }, zero = { points: 0, max, auto: true };
    switch (p.type) {
      case 'choice': return hasVal(v) && +v === +p.a ? full : zero;
      case 'multi': {
        if (!Array.isArray(v)) return zero;
        const a = new Set(p.a.map(Number)), s = new Set(v.map(Number));
        return a.size === s.size && [...a].every((x) => s.has(x)) ? full : zero;
      }
      case 'num': {
        if (!hasVal(v)) return zero;
        const ok = (Array.isArray(p.a) ? p.a : [p.a]).some((a) => checkNumeric(v, { correct: a, tolerance: p.tol || 0, forms: p.forms }).ok);
        return ok ? full : zero;
      }
      case 'nums': {
        const rows = p.rows || [];
        if (!Array.isArray(v) || !rows.length) return zero;
        const good = rows.filter((r, i) => hasVal(v[i]) && checkNumeric(v[i], { correct: r.a, tolerance: r.tol || 0 }).ok).length;
        return { points: round2(max * good / rows.length), max, auto: true };
      }
      case 'match': {
        const rows = p.rows || [];
        if (!Array.isArray(v) || !rows.length) return zero;
        const good = rows.filter((r, i) => hasVal(v[i]) && +v[i] === +r.a).length;
        return { points: round2(max * good / rows.length), max, auto: true };
      }
      case 'grid': {
        const a = p.a || [];
        if (!Array.isArray(v) || !a.length) return zero;
        const good = a.filter((row, i) => Array.isArray(v[i]) && row.every((c, j) => !!c === !!v[i][j])).length;
        return { points: round2(max * good / a.length), max, auto: true };
      }
      case 'short': {
        if (!hasVal(v)) return zero;
        const ans = normalizeArabic(v);
        const found = new Set((p.acc || []).map(normalizeArabic).filter((k) => k && ans.includes(k)));
        if (found.size >= (p.n || 1)) return full;
        return { pending: true, review: true, max };
      }
      case 'open': return !hasVal(v) ? zero : confidentOpen(p, v) ? { points: max, max, auto: true, kw: true } : { pending: true, max };
      case 'draw': return ctx && ctx.boardHasContent ? { pending: true, max } : zero;
      case 'tf': return v === true || v === false ? (v === !!p.a ? full : zero) : zero;
      case 'cloze': {
        const sl = p.slots || [];
        if (!Array.isArray(v) || !sl.length) return zero;
        const ok = (x, i) => {
          const s0 = sl[i], a = v[i];
          if (!hasVal(a)) return false;
          if (s0.t === 'sel') return +a === +s0.a;
          if (s0.t === 'num') return checkNumeric(a, { correct: s0.a, tolerance: s0.tol || 0 }).ok;
          // «ال» التعريف والمسافات الزائدة لا تُحسب خطأ
          const nz = (x) => normalizeArabic(String(x)).trim().toLowerCase().replace(/\s+/g, ' ').replace(/^ال/, '');
          const n = nz(a);
          return (s0.acc || []).some((k) => nz(k) === n);
        };
        const good = sl.filter(ok).length;
        return { points: round2(max * good / sl.length), max, auto: true };
      }
      default: return SIM_TYPES[p.type] ? gradeSim(p, v, max) : { pending: true, max };
    }
  }
  /** يتحقق من رابط فيديو (يوتيوب أو Google Drive) ويعيد رابط التضمين الآمن، أو null */
  function videoEmbed(url) {
    const s = String(url || '').trim();
    let m = s.match(/^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})(?:[?&#][^\s]*)?$/);
    if (m) return { provider: 'youtube', id: m[1], embed: `https://www.youtube-nocookie.com/embed/${m[1]}?rel=0`, thumb: `https://i.ytimg.com/vi/${m[1]}/hqdefault.jpg` };
    m = s.match(/^https:\/\/drive\.google\.com\/(?:file\/d\/([\w-]{10,})|open\?id=([\w-]{10,}))/);
    if (m) { const id = m[1] || m[2]; return { provider: 'drive', id, embed: `https://drive.google.com/file/d/${id}/preview`, thumb: null }; }
    return null;
  }
  // ======================= أسئلة المحاكاة التفاعلية (نمط eTIMSS) =======================
  // التصحيح هنا يعمل في الخادم والمتصفح معًا؛ المفتاح دائمًا في p.a ويُحذف قبل إرساله للطالب.
  const SIM_TYPES = { clock: 1, numline: 1, point: 1, order: 1, classify: 1, bars: 1, circuit: 1, balance: 1, hotspot: 1, shape: 1, tiles: 1, experiment: 1 };
  /** خلايا بلاطة موضوعة: {t: نوع البلاطة، x، y: الخلية اليسرى السفلى، r: تدوير 90°} */
  const tileCells = (p, it) => { const T = (p.tiles || [])[+it.t]; if (!T) return null; const w = +it.r ? T.h : T.w, h = +it.r ? T.w : T.h; const out = []; for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) out.push((+it.x + i) + ',' + (+it.y + j)); return out; };
  /** هل تغطي البلاطات الشكل تمامًا: بلا تداخل، وبلا خروج عنه، وضمن عدد البلاطات المتاح؟ */
  function tilesCover(p, v) {
    if (!Array.isArray(v) || !v.length) return false;
    const target = new Set((p.target || []).map((c) => c[0] + ',' + c[1])), used = new Set(), count = {};
    for (const it of v) {
      const cells = tileCells(p, it); if (!cells) return false;
      count[+it.t] = (count[+it.t] || 0) + 1; if (count[+it.t] > +((p.tiles[+it.t] || {}).n || 0)) return false;
      for (const c of cells) { if (!target.has(c) || used.has(c)) return false; used.add(c); }
    }
    return used.size === target.size;
  }
  /** تجربة عادلة: المتغيّر المستقل وحده يختلف بين الأحواض، وبقية المتغيرات ثابتة */
  function fairTest(p, v) {
    const a = p.a || {}, s0 = v && Array.isArray(v.s) ? v.s : null, n = +p.n || 2;
    if (!s0 || s0.length !== n) return false;
    for (const V of p.vars || []) {
      const vals = s0.map((t) => (t || {})[V.k]);
      if (vals.some((x) => !(V.opts || []).map(String).includes(String(x)))) return false;
      const distinct = new Set(vals.map(String)).size;
      if (V.k === a.vary ? distinct !== n : distinct !== 1) return false;
      if (a.fix && a.fix[V.k] !== undefined && String(vals[0]) !== String(a.fix[V.k]) && V.k !== a.vary) return false;
    }
    return !a.ran || !!v.ran;
  }
  // ---------- هندسة «اسحب رؤوس الشكل» (وحدة الشبكة = 1 سم) ----------
  const polyArea = (ps) => Math.abs(ps.reduce((s, p, i) => { const q = ps[(i + 1) % ps.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  const segLen = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const sides = (ps) => ps.map((p, i) => segLen(p, ps[(i + 1) % ps.length]));
  const dot = (a, b, c) => (a[0] - b[0]) * (c[0] - b[0]) + (a[1] - b[1]) * (c[1] - b[1]); // عند الرأس b
  const simple = (ps) => { // لا تتقاطع الأضلاع غير المتجاورة، ولا رأسان متطابقان
    const n = ps.length; if (polyArea(ps) < 1e-9) return false;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (near(ps[i][0], ps[j][0]) && near(ps[i][1], ps[j][1])) return false;
    const X = (p, q, r, t) => { const d = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); return d(p, q, r) * d(p, q, t) < 0 && d(r, t, p) * d(r, t, q) < 0; };
    for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (i === 0 && j === n - 1) continue; if (X(ps[i], ps[(i + 1) % n], ps[j], ps[(j + 1) % n])) return false; }
    return true;
  };
  const right = (ps, i) => { const n = ps.length; return near(dot(ps[(i + n - 1) % n], ps[i], ps[(i + 1) % n]), 0, 1e-6); };
  /** يتحقق من شروط الشكل: kind (triangle/isosceles/right/rect/square/quad)، area، perim، base وheight (ضلع بطول base وارتفاعه المقابل height) */
  function shapeOk(c, ps) {
    if (!Array.isArray(ps) || ps.length < 3 || !simple(ps)) return false;
    const n = ps.length, L = sides(ps);
    const k = c.kind;
    if (['triangle', 'isosceles', 'right'].includes(k) && n !== 3) return false;
    if (['rect', 'square', 'quad'].includes(k) && n !== 4) return false;
    if (k === 'isosceles' && !(near(L[0], L[1], 1e-6) || near(L[1], L[2], 1e-6) || near(L[0], L[2], 1e-6))) return false;
    if (k === 'right' && ![0, 1, 2].some((i) => right(ps, i))) return false;
    if ((k === 'rect' || k === 'square') && ![0, 1, 2, 3].every((i) => right(ps, i))) return false;
    if (k === 'square' && !L.every((x) => near(x, L[0], 1e-6))) return false;
    if (c.area !== undefined && !near(polyArea(ps), +c.area, 1e-6)) return false;
    if (c.perim !== undefined && !near(L.reduce((a, b) => a + b, 0), +c.perim, 1e-6)) return false;
    if (c.base !== undefined) {
      const A = polyArea(ps);
      const ok = L.some((len, i) => near(len, +c.base, 1e-6) && (c.height === undefined || (n === 3 ? near(2 * A / len, +c.height, 1e-6) : ps.every((p) => { const a = ps[i], b = ps[(i + 1) % n]; const d = Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / len; return d <= +c.height + 1e-6; }) && ps.some((p) => { const a = ps[i], b = ps[(i + 1) % n]; return near(Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / len, +c.height, 1e-6); }))));
      if (!ok) return false;
    }
    return true;
  }
  const near = (x, y, e) => Math.abs(+x - +y) <= (e || 1e-6);
  /** "7:35" → {h:7, m:35} */
  function parseClock(s) { const m = String(s || '').match(/^(\d{1,2}):(\d{2})$/); return m ? { h: +m[1] % 12, m: +m[2] % 60 } : null; }

  /**
   * محاكي الدوائر الكهربائية (تحليل العُقد): البطارية مصدر جهد بمقاومة داخلية صغيرة، والمصباح والمقاومة
   * مقاومات، والأميتر مقاومة شبه صفرية، والمفتاح المغلق سلك. يعيد التيار في كل عنصر وحالة المصابيح.
   * comps: [{id, kind:'battery'|'bulb'|'resistor'|'switch'|'ammeter', V, R}]
   * v: { w: [['B:0','L1:1'], ...], s: { S1: 1 } }  (الطرف 0 للبطارية هو الموجب)
   */
  function simulateCircuit(comps, v, swOverride) {
    const par = {};
    const find = (x) => { while (par[x] !== undefined && par[x] !== x) x = par[x] = par[par[x]] !== undefined ? par[par[x]] : par[x]; return x; };
    const uni = (a, b) => { if (par[a] === undefined) par[a] = a; if (par[b] === undefined) par[b] = b; const ra = find(a), rb = find(b); if (ra !== rb) par[ra] = rb; };
    const ids = new Set(comps.map((c) => c.id));
    for (const c of comps) { par[c.id + ':0'] = c.id + ':0'; par[c.id + ':1'] = c.id + ':1'; }
    const wires = (v && Array.isArray(v.w) ? v.w : []).slice(0, 60);
    for (const w of wires) {
      if (!Array.isArray(w) || w.length !== 2) continue;
      const [a, b] = w.map(String);
      if (!/^[\w-]+:[01]$/.test(a) || !/^[\w-]+:[01]$/.test(b) || !ids.has(a.split(':')[0]) || !ids.has(b.split(':')[0])) continue;
      uni(a, b);
    }
    const sw = { ...((v && v.s) || {}), ...(swOverride || {}) };
    for (const c of comps) if (c.kind === 'switch' && +sw[c.id] === 1) uni(c.id + ':0', c.id + ':1');
    const nodeOf = {}; let N = 0;
    for (const c of comps) for (const t of [0, 1]) { const r = find(c.id + ':' + t); if (nodeOf[r] === undefined) nodeOf[r] = N++; }
    const n = (c, t) => nodeOf[find(c.id + ':' + t)];
    const G = Array.from({ length: N }, () => new Array(N).fill(0)), I = new Array(N).fill(0);
    const R_INT = 0.01, R_AMM = 0.001;
    const stamp = (a, b, g) => { if (a === b) return; G[a][a] += g; G[b][b] += g; G[a][b] -= g; G[b][a] -= g; };
    for (let i = 0; i < N; i++) G[i][i] += 1e-9; // تسرّب صغير جدًا يمنع العقد المعزولة من تعطيل الحل
    for (const c of comps) {
      const a = n(c, 0), b = n(c, 1);
      if (c.kind === 'bulb' || c.kind === 'resistor') stamp(a, b, 1 / Math.max(+c.R || 1, 1e-3));
      else if (c.kind === 'ammeter') stamp(a, b, 1 / R_AMM);
      else if (c.kind === 'battery') { const g = 1 / R_INT; stamp(a, b, g); if (a !== b) { I[a] += (+c.V || 0) * g; I[b] -= (+c.V || 0) * g; } }
    }
    // حذف غاوس مع اختيار المحور
    const M = G.map((row, i) => [...row, I[i]]);
    for (let col = 0; col < N; col++) {
      let piv = col; for (let r = col + 1; r < N; r++) if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
      [M[col], M[piv]] = [M[piv], M[col]];
      const d = M[col][col] || 1e-18;
      for (let r = 0; r < N; r++) { if (r === col) continue; const f = M[r][col] / d; if (f) for (let k = col; k <= N; k++) M[r][k] -= f * M[col][k]; }
    }
    const Vn = M.map((row, i) => row[N] / (row[i] || 1e-18));
    const out = { I: {}, lit: {}, bright: {}, short: false };
    for (const c of comps) {
      const a = n(c, 0), b = n(c, 1), dv = Vn[a] - Vn[b];
      let cur = 0;
      if (c.kind === 'bulb' || c.kind === 'resistor') cur = a === b ? 0 : dv / Math.max(+c.R || 1, 1e-3);
      else if (c.kind === 'ammeter') cur = a === b ? 0 : dv / R_AMM;
      else if (c.kind === 'battery') { cur = a === b ? (+c.V || 0) / R_INT : ((+c.V || 0) - dv) / R_INT; if (Math.abs(cur) * R_INT > 0.5 * (+c.V || 0)) out.short = true; }
      out.I[c.id] = Math.round(cur * 1e4) / 1e4;
      if (c.kind === 'bulb') { const P = cur * cur * (+c.R || 1), Pn = Math.pow(+c.Vn || 3, 2) / (+c.R || 1); out.lit[c.id] = Math.abs(cur) >= 0.05; out.bright[c.id] = Math.max(0, Math.min(1, P / (Pn || 1))); }
    }
    if (out.short) for (const c of comps) if (c.kind === 'bulb') { out.lit[c.id] = false; out.bright[c.id] = 0; }
    return out;
  }
  /** يتحقق من شروط هدف الدائرة: كل شرط يمكن أن يفرض حالة مفتاح، ويطلب مصابيح مضاءة/مطفأة أو تيارًا محددًا */
  function circuitGoalMet(p, v) {
    const conds = (p.a && Array.isArray(p.a.conds)) ? p.a.conds : [];
    if (!conds.length || !v || !Array.isArray(v.w) || !v.w.length) return false;
    return conds.every((c) => {
      const r = simulateCircuit(p.comps || [], v, c.sw);
      if (r.short && !c.allowShort) return false;
      if ((c.lit || []).some((id) => !r.lit[id])) return false;
      if ((c.dark || []).some((id) => r.lit[id])) return false;
      if (c.i) for (const [id, [val, tol]] of Object.entries(c.i)) if (!near(Math.abs(r.I[id] || 0), val, tol || 0.05)) return false;
      return true;
    });
  }
  function gradeSim(p, v, max) {
    const full = { points: max, max, auto: true }, zero = { points: 0, max, auto: true };
    const a = p.a;
    switch (p.type) {
      case 'clock': { const x = parseClock(v); return x && (Array.isArray(a) ? a : [a]).some((k) => { const y = parseClock(k); return y && y.h === x.h && y.m === x.m; }) ? full : zero; }
      case 'numline': {
        if (v === null || v === undefined || v === '' || !isFinite(+v)) return zero;
        const e = Math.max(+p.tol || 0, (+p.snap || 0) * 0.01, 1e-9);
        return (Array.isArray(a) ? a : [a]).some((k) => near(v, k, e)) ? full : zero;
      }
      case 'point': {
        const n = Math.max(1, +p.n || 1);
        if (!Array.isArray(v) || v.length !== n || !v.every((q) => Array.isArray(q) && isFinite(+q[0]) && isFinite(+q[1]))) return zero;
        const ps = v.map((q) => [+q[0], +q[1]]);
        const distinct = ps.every((q, i) => ps.every((r, j) => i === j || !(near(q[0], r[0]) && near(q[1], r[1]))));
        if (!distinct || !a) return zero;
        if (a.pts) { const k = a.pts.map((q) => [+q[0], +q[1]]); return k.length === ps.length && k.every((q) => ps.some((r) => near(q[0], r[0]) && near(q[1], r[1]))) ? full : zero; }
        if (a.slope !== undefined) { const F = (p.fixed || [])[+a.through || 0]; if (!F) return zero; return ps.every((q) => !near(q[0], F.x) && near((q[1] - F.y) / (q[0] - F.x), a.slope, 1e-6)) ? full : zero; }
        if (a.m !== undefined) return ps.every((q) => near(q[1], a.m * q[0] + (+a.b || 0), 1e-6)) ? full : zero;
        return zero;
      }
      case 'order': return Array.isArray(v) && Array.isArray(a) && v.length === a.length && a.every((x, i) => +v[i] === +x) ? full : zero;
      case 'classify': {
        if (!Array.isArray(v) || !Array.isArray(a) || !a.length) return zero;
        const good = a.filter((x, i) => v[i] !== null && v[i] !== undefined && +v[i] === +x).length;
        return { points: round2(max * good / a.length), max, auto: true };
      }
      case 'bars': {
        if (p.labelAt !== undefined || p.titleAcc) { // تمثيل مع تسمية عمود وعنوان: كل مكوّن جزء من الدرجة
          const o = v && typeof v === 'object' && !Array.isArray(v) ? v : { v };
          const vals = Array.isArray(o.v) ? o.v : [];
          const idx = (a || []).map((x, i) => i).filter((i) => !(p.given && p.given[i] !== null && p.given[i] !== undefined));
          const parts = idx.map((i) => vals[i] !== null && vals[i] !== undefined && near(vals[i], a[i], Math.max(+p.tol || 0, 1e-9)));
          const has = (txt, acc) => { const t = normalizeArabic(String(txt || '')); return !!t && (acc || []).some((w) => t.includes(normalizeArabic(String(w)))); };
          if (p.labelAt !== undefined) parts.push(has(o.lab, p.labelAcc));
          if (p.titleAcc) parts.push(has(o.title, p.titleAcc));
          return { points: round2(max * parts.filter(Boolean).length / parts.length), max, auto: true };
        }
        if (!Array.isArray(v) || !Array.isArray(a)) return zero;
        const idx = a.map((x, i) => i).filter((i) => !(p.given && p.given[i] !== null && p.given[i] !== undefined));
        if (!idx.length) return zero;
        const good = idx.filter((i) => v[i] !== null && v[i] !== undefined && near(v[i], a[i], Math.max(+p.tol || 0, 1e-9))).length;
        return { points: round2(max * good / idx.length), max, auto: true };
      }
      case 'circuit': return circuitGoalMet(p, v) ? full : zero;
      case 'hotspot': {
        if (!Array.isArray(v) || !Array.isArray(a)) return zero;
        const got = [...new Set(v.map(Number))].sort(), key = [...new Set(a.map(Number))].sort();
        return got.length === key.length && got.every((x, i) => x === key[i]) ? full : zero;
      }
      case 'tiles': return tilesCover(p, v) ? full : zero;
      case 'experiment': return fairTest(p, v) ? full : zero;
      case 'shape': return a && Array.isArray(v) && v.every((q) => Array.isArray(q) && isFinite(+q[0]) && isFinite(+q[1])) && shapeOk(a, v.map((q) => [+q[0], +q[1]])) ? full : zero;
      case 'balance': {
        if (!Array.isArray(v)) return zero;
        const ws = p.weights || [];
        if (v.some((c, i) => !(+c >= 0) || +c > (+((ws[i] || {}).n) || 0))) return zero;
        const sum = ws.reduce((s, w, i) => s + (+w.m || 0) * (+v[i] || 0), 0);
        return sum > 0 && (Array.isArray(a) ? a : [a]).some((k) => near(sum, k, Math.max(+p.tol || 0, 1e-9))) ? full : zero;
      }
    }
    return zero;
  }

  const questionPoints = (q) => (q.parts || []).reduce((s, p) => s + (+p.pts || 1), 0);

  return {
    normalizeDigits, toArabicDigits, parseNumber, checkNumeric,
    reflectPoint, dist, angleDeg, primeLabel, labelForIndex, fmt,
    TRACKS, STAGES, SLOTS, QTYPES, OMAN_OFFSET_MS, omanLocalToUtc, utcToOmanLocal,
    JOURNEYS, GRADES, journeysForGrade, ACTIVE, HIDDEN_JOURNEYS, COG, DIFF, PTYPES, MANUAL_TYPES, normalizeArabic, gradePart, questionPoints, videoEmbed, suggestScore,
    SIM_TYPES, shapeOk, polyArea, tileCells, tilesCover, fairTest, simulateCircuit, circuitGoalMet, parseClock, QCATS, inCat, validCat, QTYPE_KEYS,
  };
});
