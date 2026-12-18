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
  };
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
      default: return { pending: true, max };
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
  const questionPoints = (q) => (q.parts || []).reduce((s, p) => s + (+p.pts || 1), 0);

  return {
    normalizeDigits, toArabicDigits, parseNumber, checkNumeric,
    reflectPoint, dist, angleDeg, primeLabel, labelForIndex, fmt,
    TRACKS, STAGES, SLOTS, QTYPES, OMAN_OFFSET_MS, omanLocalToUtc, utcToOmanLocal,
    JOURNEYS, GRADES, journeysForGrade, ACTIVE, HIDDEN_JOURNEYS, COG, DIFF, PTYPES, MANUAL_TYPES, normalizeArabic, gradePart, questionPoints, videoEmbed, suggestScore,
  };
});
