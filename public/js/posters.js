// المجلة الإثرائية: بوسترات أصلية مدمجة (عربي/إنجليزي، تفاعلية وقابلة للطباعة) + بوسترات يرفعها المدير والمعلمون.
import { el, esc, api, toast, modal, confirmDialog, S } from './ui.js';
import { BUILTIN2 } from './posters2.js';
import { BUILTIN3 } from './posters3.js';
import { BUILTIN4 } from './posters4.js';

const EN = () => document.body.classList.contains('lang-en');
const L = (ar, en) => (EN() ? en : ar);

// ---------- رسوم البوسترات (SVG بلا نصوص لغوية) ----------
const ART = {
  place: `<svg viewBox="0 0 240 120"><g font-weight="800" text-anchor="middle">${[['#0e7490', '4', '1000'], ['#7c3aed', '7', '100'], ['#ea580c', '3', '10'], ['#16a34a', '5', '1']].map(([c, d, v], i) => `<rect x="${12 + i * 56}" y="14" width="48" height="62" rx="10" fill="${c}"/><text x="${36 + i * 56}" y="60" font-size="38" fill="#fff">${d}</text><text x="${36 + i * 56}" y="100" font-size="15" fill="${c}">${v}</text>`).join('')}</g></svg>`,
  frac: `<svg viewBox="0 0 240 130">${[[2, 1], [4, 2], [8, 4]].map(([n, k], r) => Array.from({ length: n }, (_, i) => `<rect x="${20 + i * (200 / n)}" y="${12 + r * 40}" width="${200 / n - 3}" height="30" rx="4" fill="${i < k ? ['#f59e0b', '#0ea5e9', '#22c55e'][r] : '#fff'}" stroke="#334155" stroke-width="2"/>`).join('')).join('')}</svg>`,
  clock: `<svg viewBox="0 0 160 160"><circle cx="80" cy="80" r="70" fill="#fff" stroke="#7a1712" stroke-width="7"/>${Array.from({ length: 12 }, (_, i) => { const a = (i + 1) * Math.PI / 6; return `<text x="${80 + Math.sin(a) * 52}" y="${86 - Math.cos(a) * 52}" font-size="15" font-weight="800" text-anchor="middle" fill="#1f2937">${i + 1}</text>`; }).join('')}<line x1="80" y1="80" x2="${80 + Math.sin(112.5 * Math.PI / 180) * 34}" y2="${80 - Math.cos(112.5 * Math.PI / 180) * 34}" stroke="#1f2937" stroke-width="7" stroke-linecap="round"/><line x1="80" y1="80" x2="22" y2="80" stroke="#b5121b" stroke-width="4" stroke-linecap="round"/><circle cx="80" cy="80" r="5" fill="#1f2937"/></svg>`,
  angles: `<svg viewBox="0 0 270 110" fill="none" stroke-width="5" stroke-linecap="round"><g stroke="#0e7490"><path d="M15 95 H85 M15 95 L70 45"/><path d="M42 95 A27 27 0 0 0 36 77" stroke-width="3"/></g><g stroke="#16a34a"><path d="M110 95 H175 M110 95 V30"/><rect x="110" y="79" width="16" height="16" stroke-width="3"/></g><g stroke="#ea580c"><path d="M205 95 H265 M205 95 L178 48"/><path d="M230 95 A25 25 0 0 0 192.5 73.3" stroke-width="3"/></g></svg>`,
  area: `<svg viewBox="0 0 220 140">${Array.from({ length: 15 }, (_, i) => `<rect x="${20 + (i % 5) * 34}" y="${15 + Math.floor(i / 5) * 34}" width="34" height="34" fill="${i % 2 ? '#fde68a' : '#fef3c7'}" stroke="#b45309" stroke-width="1.5"/>`).join('')}<rect x="20" y="15" width="170" height="102" fill="none" stroke="#7a1712" stroke-width="5"/><text x="105" y="135" text-anchor="middle" font-size="15" font-weight="800" fill="#7a1712">5</text><text x="203" y="70" font-size="15" font-weight="800" fill="#7a1712">3</text></svg>`,
  ints: `<svg viewBox="0 0 280 90"><line x1="10" y1="45" x2="270" y2="45" stroke="#1f2937" stroke-width="3"/>${Array.from({ length: 11 }, (_, i) => `<line x1="${20 + i * 24}" y1="37" x2="${20 + i * 24}" y2="53" stroke="#1f2937" stroke-width="2"/><text x="${20 + i * 24}" y="74" font-size="13" font-weight="700" text-anchor="middle" fill="${i < 5 ? '#b91c1c' : i > 5 ? '#15803d' : '#1f2937'}">${i - 5}</text>`).join('')}<path d="M140 28 Q104 2 68 28" fill="none" stroke="#b91c1c" stroke-width="3"/><polygon points="68,28 76,18 80,30" fill="#b91c1c"/></svg>`,
  slope: `<svg viewBox="0 0 200 170">${Array.from({ length: 7 }, (_, i) => `<line x1="${20 + i * 25}" y1="10" x2="${20 + i * 25}" y2="160" stroke="#e5dcc7"/><line x1="20" y1="${10 + i * 25}" x2="170" y2="${10 + i * 25}" stroke="#e5dcc7"/>`).join('')}<line x1="45" y1="10" x2="45" y2="160" stroke="#334155" stroke-width="2"/><line x1="20" y1="135" x2="170" y2="135" stroke="#334155" stroke-width="2"/><line x1="32.5" y1="135" x2="102.5" y2="-5" stroke="#0e5a7a" stroke-width="4"/><path d="M45 110 H95 V10" fill="none" stroke="#ea580c" stroke-width="3" stroke-dasharray="6 4"/><circle cx="45" cy="110" r="6" fill="#b5121b"/><circle cx="95" cy="10" r="6" fill="#b5121b"/></svg>`,
  stats: `<svg viewBox="0 0 240 120"><line x1="20" y1="90" x2="220" y2="90" stroke="#1f2937" stroke-width="3"/>${[2, 3, 4, 5, 6, 7].map((v, i) => `<text x="${30 + i * 36}" y="112" font-size="14" font-weight="700" text-anchor="middle">${v}</text>`).join('')}${[[2, 1], [3, 2], [5, 1], [7, 1]].map(([v, n]) => Array.from({ length: n }, (_, k) => `<circle cx="${30 + (v - 2) * 36}" cy="${76 - k * 22}" r="9" fill="${v === 3 ? '#7c3aed' : '#0ea5e9'}"/>`).join('')).join('')}<line x1="102" y1="20" x2="102" y2="90" stroke="#ea580c" stroke-width="3" stroke-dasharray="5 4"/></svg>`,
  pyth: `<svg viewBox="0 -25 225 235"><rect x="70" y="120" width="80" height="80" fill="#bae6fd" stroke="#0e7490" stroke-width="3"/><rect x="10" y="60" width="60" height="60" fill="#bbf7d0" stroke="#15803d" stroke-width="3"/><polygon points="70,60 150,120 210,40 130,-20" fill="#fde68a" stroke="#b45309" stroke-width="3"/><polygon points="70,120 150,120 70,60" fill="#fff7ed" stroke="#7a1712" stroke-width="4"/><rect x="70" y="108" width="12" height="12" fill="none" stroke="#7a1712" stroke-width="2"/><text x="110" y="166" font-size="22" font-weight="800" text-anchor="middle" fill="#0e7490">16</text><text x="40" y="97" font-size="22" font-weight="800" text-anchor="middle" fill="#15803d">9</text><text x="140" y="55" font-size="22" font-weight="800" text-anchor="middle" fill="#b45309">25</text></svg>`,
  states: `<svg viewBox="0 0 270 100">${[0, 1, 2].map((b) => `<rect x="${8 + b * 88}" y="10" width="80" height="80" rx="10" fill="#f8fafc" stroke="#64748b" stroke-width="3"/>`).join('')}${Array.from({ length: 16 }, (_, i) => `<circle cx="${22 + (i % 4) * 17}" cy="${25 + Math.floor(i / 4) * 17}" r="7" fill="#0e7490"/>`).join('')}${[[110, 70], [128, 78], [146, 66], [162, 78], [118, 52], [137, 50], [156, 47], [124, 34], [148, 30]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7" fill="#0ea5e9"/>`).join('')}${[[195, 28], [240, 22], [212, 60], [250, 70], [228, 44], [200, 80]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7" fill="#93c5fd"/>`).join('')}</svg>`,
  water: `<svg viewBox="0 0 260 150"><circle cx="35" cy="30" r="18" fill="#fbbf24"/><path d="M150 40 a18 18 0 0 1 30-14 a22 22 0 0 1 40 6 a16 16 0 0 1 2 30 h-70 a14 14 0 0 1 -2-22z" fill="#e2e8f0" stroke="#64748b" stroke-width="2"/>${[175, 190, 205].map((x) => `<line x1="${x}" y1="70" x2="${x - 6}" y2="92" stroke="#0ea5e9" stroke-width="3" stroke-linecap="round"/>`).join('')}<path d="M0 120 Q40 108 80 120 T160 120 T260 120 V150 H0z" fill="#38bdf8"/><path d="M70 105 C 80 60, 110 40, 145 42" fill="none" stroke="#ef4444" stroke-width="3" stroke-dasharray="6 5"/><polygon points="145,42 134,36 136,48" fill="#ef4444"/><path d="M225 95 C 240 110, 235 118, 215 120" fill="none" stroke="#0e7490" stroke-width="3"/></svg>`,
  plant: `<svg viewBox="0 0 160 190"><path d="M80 170 V70" stroke="#15803d" stroke-width="7"/><path d="M80 120 Q45 95 40 70 Q70 80 80 110" fill="#22c55e"/><path d="M80 100 Q115 75 125 50 Q95 60 80 92" fill="#16a34a"/>${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="${80 + Math.cos(a * Math.PI / 180) * 14}" cy="${52 + Math.sin(a * Math.PI / 180) * 14}" rx="11" ry="7" transform="rotate(${a} ${80 + Math.cos(a * Math.PI / 180) * 14} ${52 + Math.sin(a * Math.PI / 180) * 14})" fill="#f472b6"/>`).join('')}<circle cx="80" cy="52" r="8" fill="#facc15"/><rect x="0" y="168" width="160" height="22" fill="#a16207"/><path d="M80 170 L60 188 M80 170 L100 188 M80 175 L80 190 M70 178 L58 186" stroke="#fef3c7" stroke-width="3" fill="none"/></svg>`,
  circuit: `<svg viewBox="0 0 240 150" fill="none" stroke-linecap="round"><path d="M40 40 H200 V110 H130 M100 110 H40 V40" stroke="#c2410c" stroke-width="5"/><rect x="18" y="58" width="44" height="34" rx="6" fill="#1f2937"/><text x="40" y="81" font-size="14" font-weight="800" fill="#fde68a" text-anchor="middle">+ −</text><circle cx="120" cy="40" r="20" fill="#fef08a" stroke="#64748b" stroke-width="3"/><circle cx="120" cy="40" r="32" fill="#fde047" opacity=".35"/><circle cx="100" cy="110" r="4" fill="#1f2937"/><line x1="100" y1="110" x2="130" y2="110" stroke="#15803d" stroke-width="5"/><circle cx="130" cy="110" r="4" fill="#1f2937"/></svg>`,
  chain: `<svg viewBox="0 0 280 110"><circle cx="22" cy="30" r="14" fill="#fbbf24"/>${[['🌱', 60], ['🦗', 120], ['🐸', 180], ['🦅', 240]].map(([e, x]) => `<text x="${x}" y="45" font-size="30" text-anchor="middle">${e}</text>`).join('')}${[90, 150, 210].map((x) => `<path d="M${x - 8} 35 H${x + 8}" stroke="#7a1712" stroke-width="3"/><polygon points="${x + 10},35 ${x + 2},30 ${x + 2},40" fill="#7a1712"/>`).join('')}${[[60, 50], [120, 34], [180, 20], [240, 10]].map(([x, h]) => `<rect x="${x - 16}" y="${100 - h}" width="32" height="${h}" rx="4" fill="#22c55e"/>`).join('')}</svg>`,
  cells: `<svg viewBox="0 0 260 130"><rect x="12" y="15" width="110" height="100" rx="8" fill="#dcfce7" stroke="#15803d" stroke-width="6"/><rect x="20" y="23" width="94" height="84" rx="5" fill="none" stroke="#86efac" stroke-width="2"/><ellipse cx="62" cy="62" rx="30" ry="22" fill="#bfdbfe" opacity=".8"/><circle cx="95" cy="40" r="11" fill="#7c3aed"/>${[[30, 35], [35, 95], [100, 90], [90, 70]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="8" ry="5" fill="#16a34a"/>`).join('')}<ellipse cx="195" cy="65" rx="58" ry="48" fill="#fee2e2" stroke="#e11d48" stroke-width="3"/><circle cx="195" cy="62" r="13" fill="#7c3aed"/>${[[165, 45], [225, 85], [220, 45]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="7" ry="4" fill="#fb923c"/>`).join('')}</svg>`,
  layers: `<svg viewBox="0 0 160 160"><circle cx="80" cy="80" r="72" fill="#92400e"/><circle cx="80" cy="80" r="66" fill="#ea580c"/><circle cx="80" cy="80" r="38" fill="#f59e0b"/><circle cx="80" cy="80" r="18" fill="#fde047"/><path d="M80 80 L80 6 A74 74 0 0 1 152 80 Z" fill="#f8fafc" opacity=".25"/></svg>`,
  changes: `<svg viewBox="0 0 250 120"><rect x="20" y="40" width="44" height="44" rx="6" fill="#bae6fd" stroke="#0284c7" stroke-width="3"/><path d="M80 62 H110" stroke="#1f2937" stroke-width="3"/><polygon points="114,62 104,56 104,68" fill="#1f2937"/><path d="M120 85 Q145 70 170 85 Q145 95 120 85z" fill="#7dd3fc"/><line x1="195" y1="100" x2="230" y2="40" stroke="#92400e" stroke-width="6" stroke-linecap="round"/><path d="M230 40 q-8 -22 6 -34 q-2 14 10 18 q6 -10 2 -20 q16 18 -2 38z" fill="#f97316"/><path d="M234 36 q-2 -10 4 -16 q4 8 0 16z" fill="#fde047"/></svg>`,
  ohm: `<svg viewBox="0 0 220 150"><polygon points="110,10 205,140 15,140" fill="#fef3c7" stroke="#7a1712" stroke-width="4"/><line x1="55" y1="88" x2="165" y2="88" stroke="#7a1712" stroke-width="3"/><line x1="110" y1="88" x2="110" y2="140" stroke="#7a1712" stroke-width="3"/><text x="110" y="72" font-size="34" font-weight="800" text-anchor="middle" fill="#b5121b">V</text><text x="80" y="128" font-size="30" font-weight="800" text-anchor="middle" fill="#0e7490">I</text><text x="140" y="128" font-size="30" font-weight="800" text-anchor="middle" fill="#15803d">R</text></svg>`,
};

// ---------- البوسترات الأصلية ----------
// كل بوستر: فكرة أساسية في نقاط قصيرة + مثال + سؤال «جرّب» تظهر إجابته عند الضغط
export const BUILTIN = [
  { id: 'place-value', subj: 'math', grades: ['4'], hue: '#0e7490', art: 'place',
    ar: { t: 'القيمة المنزلية', s: 'قيمة الرقم تتغيّر حسب منزلته', p: [['🔢', 'كل منزلة قيمتها 10 أضعاف المنزلة التي على يمينها.'], ['🧱', 'العدد 4735 = 4000 + 700 + 30 + 5'], ['0️⃣', 'الصفر يحفظ المنزلة: العدد 405 يختلف عن 45.']], ex: 'قيمة الرقم 7 في العدد 4735 هي 700.', q: 'ما قيمة الرقم 3 في العدد 6382؟', a: '300 (منزلة المئات).' },
    en: { t: 'Place value', s: 'A digit\'s value depends on its place', p: [['🔢', 'Each place is worth 10 times the place to its right.'], ['🧱', '4735 = 4000 + 700 + 30 + 5'], ['0️⃣', 'Zero holds a place: 405 is different from 45.']], ex: 'The value of the digit 7 in 4735 is 700.', q: 'What is the value of the digit 3 in 6382?', a: '300 (the hundreds place).' } },
  { id: 'equivalent-fractions', subj: 'math', grades: ['4'], hue: '#d97706', art: 'frac',
    ar: { t: 'الكسور المتكافئة', s: 'أسماء مختلفة للجزء نفسه', p: [['🍰', 'الكسور المتكافئة تمثل الجزء نفسه من الكل.'], ['✖️', 'اضرب البسط والمقام في العدد نفسه: ½ = 2/4 = 4/8'], ['➗', 'أو اقسمهما على العدد نفسه: 6/9 = 2/3']], ex: 'الأشرطة الثلاثة مظلّلة بالطول نفسه: ½ و2/4 و4/8.', q: 'أكمل: ¾ = ؟/8', a: '6، لأن 3 × 2 = 6 و4 × 2 = 8.' },
    en: { t: 'Equivalent fractions', s: 'Different names for the same part', p: [['🍰', 'Equivalent fractions show the same part of a whole.'], ['✖️', 'Multiply the numerator and denominator by the same number: ½ = 2/4 = 4/8'], ['➗', 'Or divide both by the same number: 6/9 = 2/3']], ex: 'All three bars are shaded to the same length: ½, 2/4 and 4/8.', q: 'Complete: ¾ = ?/8', a: '6, because 3 × 2 = 6 and 4 × 2 = 8.' } },
  { id: 'telling-time', subj: 'math', grades: ['4'], hue: '#7a1712', art: 'clock',
    ar: { t: 'قراءة الساعة', s: 'العقربان يخبرانك بالوقت', p: [['⏱️', 'العقرب القصير للساعات، والطويل للدقائق.'], ['5️⃣', 'بين كل رقمين 5 دقائق: الرقم 9 يعني 45 دقيقة.'], ['🕒', 'نصف الساعة = 30 دقيقة، وربع الساعة = 15 دقيقة.']], ex: 'الساعة في الرسم تشير إلى 3:45 (الرابعة إلا ربعًا).', q: 'كم دقيقة في ساعتين وربع؟', a: '135 دقيقة = 60 + 60 + 15.' },
    en: { t: 'Telling the time', s: 'The two hands tell you the time', p: [['⏱️', 'The short hand shows hours, the long hand shows minutes.'], ['5️⃣', 'There are 5 minutes between numbers: 9 means 45 minutes.'], ['🕒', 'Half an hour = 30 minutes; a quarter of an hour = 15 minutes.']], ex: 'The clock in the picture shows 3:45 (quarter to four).', q: 'How many minutes are in two and a quarter hours?', a: '135 minutes = 60 + 60 + 15.' } },
  { id: 'angles', subj: 'math', grades: ['4', '8'], hue: '#0f766e', art: 'angles',
    ar: { t: 'أنواع الزوايا', s: 'نقيس الزاوية بالدرجات', p: [['🔹', 'الحادة: أقل من 90°'], ['📐', 'القائمة: 90° تمامًا (نرسم مربعًا صغيرًا عندها)'], ['🔸', 'المنفرجة: بين 90° و180°'], ['➖', 'المستقيمة: 180°']], ex: 'زاوية ركن الكتاب قائمة، وفتحة المقص الصغيرة حادة.', q: 'زاوية قياسها 120°، ما نوعها؟', a: 'منفرجة، لأنها أكبر من 90° وأصغر من 180°.' },
    en: { t: 'Types of angles', s: 'We measure angles in degrees', p: [['🔹', 'Acute: less than 90°'], ['📐', 'Right: exactly 90° (marked with a small square)'], ['🔸', 'Obtuse: between 90° and 180°'], ['➖', 'Straight: 180°']], ex: 'The corner of a book is a right angle; a small scissor opening is acute.', q: 'An angle measures 120°. What type is it?', a: 'Obtuse, because it is more than 90° and less than 180°.' } },
  { id: 'perimeter-area', subj: 'math', grades: ['4'], hue: '#b45309', art: 'area',
    ar: { t: 'المحيط والمساحة', s: 'حول الشكل وداخله', p: [['📏', 'المحيط = مجموع أطوال الأضلاع: 5 + 3 + 5 + 3 = 16 سم'], ['🟨', 'المساحة = عدد المربعات داخل الشكل: 5 × 3 = 15 سم²'], ['📐', 'المحيط بوحدة طول (سم)، والمساحة بوحدة مربعة (سم²).']], ex: 'المستطيل في الرسم طوله 5 سم وعرضه 3 سم.', q: 'مربع طول ضلعه 4 سم، ما مساحته؟', a: '16 سم² = 4 × 4.' },
    en: { t: 'Perimeter and area', s: 'Around a shape and inside it', p: [['📏', 'Perimeter = sum of the side lengths: 5 + 3 + 5 + 3 = 16 cm'], ['🟨', 'Area = number of squares inside the shape: 5 × 3 = 15 cm²'], ['📐', 'Perimeter uses a length unit (cm); area uses a square unit (cm²).']], ex: 'The rectangle in the picture is 5 cm long and 3 cm wide.', q: 'A square has sides of 4 cm. What is its area?', a: '16 cm² = 4 × 4.' } },
  { id: 'integers', subj: 'math', grades: ['8'], hue: '#b91c1c', art: 'ints',
    ar: { t: 'الأعداد الصحيحة', s: 'السالب والموجب على خط الأعداد', p: [['⬅️', 'كلما اتجهنا يسارًا صغر العدد: −7 < −2'], ['➕', 'جمع عدد سالب يعني الطرح: 3 + (−5) = −2'], ['✖️', 'سالب × سالب = موجب: (−3) × (−4) = 12'], ['➗', 'سالب ÷ موجب = سالب: (−12) ÷ 3 = −4']], ex: 'في الرسم: من 0 نتحرك 3 خطوات يسارًا فنصل إلى −3.', q: 'ما ناتج −8 + 3؟', a: '−5' },
    en: { t: 'Integers', s: 'Negatives and positives on the number line', p: [['⬅️', 'Moving left makes numbers smaller: −7 < −2'], ['➕', 'Adding a negative means subtracting: 3 + (−5) = −2'], ['✖️', 'Negative × negative = positive: (−3) × (−4) = 12'], ['➗', 'Negative ÷ positive = negative: (−12) ÷ 3 = −4']], ex: 'In the picture: from 0 we move 3 steps left and reach −3.', q: 'What is −8 + 3?', a: '−5' } },
  { id: 'slope', subj: 'math', grades: ['8'], hue: '#0e5a7a', art: 'slope',
    ar: { t: 'ميل المستقيم', s: 'مدى انحدار المستقيم', p: [['📈', 'الميل = التغيّر في y ÷ التغيّر في x'], ['↗️', 'الميل الموجب: يصعد المستقيم من اليسار إلى اليمين، والسالب: ينزل.'], ['🧮', 'في المعادلة y = mx + b: العدد m هو الميل، وb هو المقطع الصادي.']], ex: 'من (0, 1) إلى (2, 5): الميل = (5 − 1) ÷ (2 − 0) = 2', q: 'ما ميل المستقيم y = −3x + 4؟', a: '−3' },
    en: { t: 'Slope of a line', s: 'How steep a line is', p: [['📈', 'Slope = change in y ÷ change in x'], ['↗️', 'Positive slope: the line rises from left to right; negative: it falls.'], ['🧮', 'In y = mx + b: m is the slope and b is the y-intercept.']], ex: 'From (0, 1) to (2, 5): slope = (5 − 1) ÷ (2 − 0) = 2', q: 'What is the slope of y = −3x + 4?', a: '−3' } },
  { id: 'central-tendency', subj: 'math', grades: ['8'], hue: '#7c3aed', art: 'stats',
    ar: { t: 'الوسط والوسيط والمنوال', s: 'ملخّص البيانات في رقم واحد', p: [['➗', 'الوسط الحسابي = مجموع القيم ÷ عددها'], ['🎯', 'الوسيط = القيمة في المنتصف بعد الترتيب'], ['🔁', 'المنوال = القيمة الأكثر تكرارًا'], ['↔️', 'المدى = أكبر قيمة − أصغر قيمة']], ex: 'البيانات 2، 3، 3، 5، 7: الوسط 4، والوسيط 3، والمنوال 3، والمدى 5.', q: 'ما وسيط القيم: 9، 2، 6، 4، 8؟', a: '6 (بعد الترتيب: 2، 4، 6، 8، 9).' },
    en: { t: 'Mean, median and mode', s: 'Summarising data in one number', p: [['➗', 'Mean = sum of the values ÷ number of values'], ['🎯', 'Median = the middle value after ordering'], ['🔁', 'Mode = the most frequent value'], ['↔️', 'Range = largest value − smallest value']], ex: 'Data 2, 3, 3, 5, 7: mean 4, median 3, mode 3, range 5.', q: 'What is the median of 9, 2, 6, 4, 8?', a: '6 (in order: 2, 4, 6, 8, 9).' } },
  { id: 'pythagoras', subj: 'math', grades: ['8'], hue: '#15803d', art: 'pyth',
    ar: { t: 'نظرية فيثاغورس', s: 'سرّ المثلث القائم الزاوية', p: [['📐', 'في المثلث القائم: a² + b² = c²'], ['📏', 'c هو الوتر: أطول ضلع، ويقابل الزاوية القائمة.'], ['✅', 'مثال: 3² + 4² = 9 + 16 = 25 = 5²']], ex: 'مساحتا المربعين على ضلعي القائمة مجموعهما مساحة المربع على الوتر.', q: 'ضلعا القائمة 6 سم و8 سم، ما طول الوتر؟', a: '10 سم، لأن 36 + 64 = 100.' },
    en: { t: 'Pythagoras\' theorem', s: 'The secret of the right triangle', p: [['📐', 'In a right triangle: a² + b² = c²'], ['📏', 'c is the hypotenuse: the longest side, opposite the right angle.'], ['✅', 'Example: 3² + 4² = 9 + 16 = 25 = 5²']], ex: 'The areas of the squares on the two shorter sides add up to the square on the hypotenuse.', q: 'The two shorter sides are 6 cm and 8 cm. How long is the hypotenuse?', a: '10 cm, because 36 + 64 = 100.' } },
  { id: 'states-of-matter', subj: 'sci', grades: ['4', '8'], hue: '#0369a1', art: 'states',
    ar: { t: 'حالات المادة', s: 'صلب وسائل وغاز', p: [['🧊', 'الصلب: شكله وحجمه ثابتان، وجزيئاته متراصّة.'], ['💧', 'السائل: حجمه ثابت، ويأخذ شكل الإناء.'], ['💨', 'الغاز: لا شكل ولا حجم ثابت، ويملأ الإناء.'], ['🔥', 'بالتسخين: انصهار ثم تبخّر. بالتبريد: تكاثف ثم تجمّد.']], ex: 'الماء: ثلج (صلب) ← ماء (سائل) ← بخار (غاز).', q: 'ماذا يحدث لمكعب ثلج يُترك في الشمس؟', a: 'ينصهر، فيتحوّل من صلب إلى سائل.' },
    en: { t: 'States of matter', s: 'Solid, liquid and gas', p: [['🧊', 'Solid: fixed shape and volume; particles packed closely.'], ['💧', 'Liquid: fixed volume; takes the shape of its container.'], ['💨', 'Gas: no fixed shape or volume; fills its container.'], ['🔥', 'Heating: melting, then evaporation. Cooling: condensation, then freezing.']], ex: 'Water: ice (solid) → water (liquid) → steam (gas).', q: 'What happens to an ice cube left in the sun?', a: 'It melts, changing from a solid to a liquid.' } },
  { id: 'water-cycle', subj: 'sci', grades: ['4'], hue: '#0284c7', art: 'water',
    ar: { t: 'دورة الماء في الطبيعة', s: 'رحلة لا تنتهي', p: [['☀️', 'التبخّر: الشمس تسخّن الماء فيتحوّل إلى بخار.'], ['☁️', 'التكاثف: يبرد البخار في الأعلى فتتكوّن الغيوم.'], ['🌧️', 'الهطول: يسقط الماء مطرًا أو بَرَدًا.'], ['🏞️', 'التجمّع: يعود الماء إلى البحار والأودية والمياه الجوفية.']], ex: 'مياه بحر عُمان تتبخّر، وتصبح غيومًا، ثم تمطر على جبال الحجر.', q: 'ما اسم تحوّل بخار الماء إلى قطرات في الغيوم؟', a: 'التكاثف.' },
    en: { t: 'The water cycle', s: 'A journey that never ends', p: [['☀️', 'Evaporation: the sun heats water and it turns into vapour.'], ['☁️', 'Condensation: the vapour cools higher up and forms clouds.'], ['🌧️', 'Precipitation: water falls as rain or hail.'], ['🏞️', 'Collection: water returns to seas, wadis and groundwater.']], ex: 'Water from the Sea of Oman evaporates, forms clouds, then rains on the Hajar Mountains.', q: 'What is it called when water vapour turns into droplets in clouds?', a: 'Condensation.' } },
  { id: 'plant-parts', subj: 'sci', grades: ['4'], hue: '#15803d', art: 'plant',
    ar: { t: 'أجزاء النبات ووظائفها', s: 'كل جزء له مهمة', p: [['🌱', 'الجذور: تثبّت النبات وتمتص الماء والأملاح.'], ['🌿', 'الساق: تنقل الماء والغذاء وتحمل الأوراق.'], ['🍃', 'الأوراق: تصنع الغذاء بعملية البناء الضوئي.'], ['🌸', 'الزهرة: تكوّن البذور للتكاثر.']], ex: 'النخلة جذورها عميقة لتصل إلى الماء في الأرض الجافة.', q: 'أي جزء من النبات يصنع غذاءه؟', a: 'الأوراق.' },
    en: { t: 'Parts of a plant', s: 'Every part has a job', p: [['🌱', 'Roots: hold the plant and absorb water and minerals.'], ['🌿', 'Stem: carries water and food and holds up the leaves.'], ['🍃', 'Leaves: make food by photosynthesis.'], ['🌸', 'Flower: makes seeds for reproduction.']], ex: 'Date palms have deep roots to reach water in dry land.', q: 'Which part of a plant makes its food?', a: 'The leaves.' } },
  { id: 'simple-circuit', subj: 'sci', grades: ['4'], hue: '#c2410c', art: 'circuit',
    ar: { t: 'الدائرة الكهربائية البسيطة', s: 'متى يضيء المصباح؟', p: [['🔁', 'الدائرة المغلقة: يسري التيار فيضيء المصباح.'], ['✂️', 'الدائرة المفتوحة: انقطاع في المسار فلا يسري التيار.'], ['🔘', 'المفتاح يفتح الدائرة ويغلقها.'], ['🪙', 'الفلزات موصلة للكهرباء، والبلاستيك والخشب عازلة.']], ex: 'جرّب بنفسك في «مختبر الدوائر» ضمن أسئلة المحاكاة.', q: 'لماذا تُغطّى الأسلاك بالبلاستيك؟', a: 'لأن البلاستيك عازل يحمينا من الصعق الكهربائي.' },
    en: { t: 'A simple circuit', s: 'When does the bulb light?', p: [['🔁', 'Closed circuit: current flows and the bulb lights.'], ['✂️', 'Open circuit: there is a gap, so no current flows.'], ['🔘', 'A switch opens and closes the circuit.'], ['🪙', 'Metals conduct electricity; plastic and wood insulate.']], ex: 'Try it yourself in the circuit lab simulation questions.', q: 'Why are wires covered in plastic?', a: 'Plastic is an insulator that protects us from electric shock.' } },
  { id: 'food-chain', subj: 'sci', grades: ['8'], hue: '#4d7c0f', art: 'chain',
    ar: { t: 'السلسلة الغذائية وانتقال الطاقة', s: 'من الشمس إلى المفترس الأعلى', p: [['🌞', 'المنتجات (النباتات) تصنع غذاءها من ضوء الشمس.'], ['➡️', 'السهم يشير إلى اتجاه انتقال الطاقة: من المأكول إلى الآكل.'], ['📉', 'تقريبًا 10٪ فقط من الطاقة تنتقل إلى المستوى التالي.'], ['🍄', 'المحلّلات تعيد المواد الغذائية إلى التربة.']], ex: 'عشب ← جندب ← ضفدع ← صقر (الأعمدة تبيّن تناقص الطاقة).', q: 'إذا قلّ عدد الضفادع، ماذا يحدث لعدد الجنادب؟', a: 'يزداد، لقلّة من يفترسها.' },
    en: { t: 'Food chains and energy', s: 'From the sun to the top predator', p: [['🌞', 'Producers (plants) make their food from sunlight.'], ['➡️', 'Arrows show the direction energy flows: from the eaten to the eater.'], ['📉', 'Only about 10% of the energy passes to the next level.'], ['🍄', 'Decomposers return nutrients to the soil.']], ex: 'Grass → grasshopper → frog → hawk (the bars show energy decreasing).', q: 'If the number of frogs falls, what happens to the grasshoppers?', a: 'They increase, because fewer predators eat them.' } },
  { id: 'cells', subj: 'sci', grades: ['8'], hue: '#16a34a', art: 'cells',
    ar: { t: 'الخلية النباتية والحيوانية', s: 'وحدة بناء الكائن الحي', p: [['🟣', 'في كلتيهما: غشاء خلوي ونواة وسيتوبلازم.'], ['🟩', 'النباتية فقط: جدار خلوي وبلاستيدات خضراء وفجوة كبيرة.'], ['🧠', 'النواة تتحكم في أنشطة الخلية.']], ex: 'في الرسم: الخلية النباتية (يسارًا) مستطيلة بجدار سميك، والحيوانية مستديرة.', q: 'في أي تركيب تحدث عملية البناء الضوئي؟', a: 'في البلاستيدات الخضراء.' },
    en: { t: 'Plant and animal cells', s: 'The building blocks of life', p: [['🟣', 'Both have a cell membrane, a nucleus and cytoplasm.'], ['🟩', 'Plant cells only: a cell wall, chloroplasts and a large vacuole.'], ['🧠', 'The nucleus controls the cell\'s activities.']], ex: 'In the picture: the plant cell (left) is box-shaped with a thick wall; the animal cell is rounded.', q: 'Where does photosynthesis take place?', a: 'In the chloroplasts.' } },
  { id: 'earth-layers', subj: 'sci', grades: ['8'], hue: '#9a3412', art: 'layers',
    ar: { t: 'طبقات الأرض', s: 'رحلة من السطح إلى المركز', p: [['🟫', 'القشرة: الطبقة الخارجية الرقيقة التي نعيش عليها.'], ['🟧', 'الوشاح: أسمك الطبقات، صخوره ساخنة تتحرك ببطء شديد.'], ['🟠', 'اللب الخارجي: سائل من الحديد والنيكل.'], ['🟡', 'اللب الداخلي: صلب رغم حرارته الشديدة بسبب الضغط الهائل.']], ex: 'جبال عُمان فيها صخور من الوشاح ظهرت على السطح (الأفيوليت).', q: 'أي طبقة من طبقات الأرض هي الأسمك؟', a: 'الوشاح.' },
    en: { t: 'Layers of the Earth', s: 'A journey from the surface to the centre', p: [['🟫', 'Crust: the thin outer layer we live on.'], ['🟧', 'Mantle: the thickest layer; hot rock that moves very slowly.'], ['🟠', 'Outer core: liquid iron and nickel.'], ['🟡', 'Inner core: solid despite the heat, because of enormous pressure.']], ex: 'Oman\'s mountains contain mantle rocks that reached the surface (ophiolite).', q: 'Which layer of the Earth is the thickest?', a: 'The mantle.' } },
  { id: 'physical-chemical', subj: 'sci', grades: ['8'], hue: '#ea580c', art: 'changes',
    ar: { t: 'التغيّر الفيزيائي والكيميائي', s: 'هل تكوّنت مادة جديدة؟', p: [['🧊', 'الفيزيائي: يتغيّر الشكل أو الحالة، ولا تتكوّن مادة جديدة.'], ['🔥', 'الكيميائي: تتكوّن مادة جديدة بخصائص جديدة.'], ['🔍', 'علامات التغيّر الكيميائي: تغيّر اللون، أو انطلاق غاز، أو ضوء وحرارة، أو رائحة جديدة.']], ex: 'انصهار الشمع تغيّر فيزيائي، واحتراقه تغيّر كيميائي.', q: 'هل صدأ الحديد تغيّر فيزيائي أم كيميائي؟', a: 'كيميائي، لأنه تتكوّن مادة جديدة هي أكسيد الحديد.' },
    en: { t: 'Physical and chemical changes', s: 'Was a new substance made?', p: [['🧊', 'Physical: shape or state changes, but no new substance forms.'], ['🔥', 'Chemical: a new substance with new properties forms.'], ['🔍', 'Signs of a chemical change: colour change, gas given off, light and heat, or a new smell.']], ex: 'Melting wax is a physical change; burning wax is a chemical change.', q: 'Is rusting iron a physical or a chemical change?', a: 'Chemical, because a new substance (iron oxide) forms.' } },
  { id: 'ohms-law', subj: 'sci', grades: ['8'], hue: '#b5121b', art: 'ohm',
    ar: { t: 'قانون أوم', s: 'الجهد والتيار والمقاومة', p: [['⚡', 'الجهد (V) = التيار (I) × المقاومة (R)'], ['🔺', 'غطِّ الكمية المطلوبة في المثلث: I = V ÷ R ، R = V ÷ I'], ['🔋', 'زيادة المقاومة مع ثبات الجهد تقلّل التيار.']], ex: 'بطارية 3V ومقاومة 2Ω: التيار = 3 ÷ 2 = 1.5A (جرّبه في مختبر الدوائر).', q: 'بطارية 6V ومقاومة 3Ω، كم التيار؟', a: '2A = 6 ÷ 3.' },
    en: { t: 'Ohm\'s law', s: 'Voltage, current and resistance', p: [['⚡', 'Voltage (V) = current (I) × resistance (R)'], ['🔺', 'Cover the quantity you want in the triangle: I = V ÷ R, R = V ÷ I'], ['🔋', 'With the same voltage, more resistance means less current.']], ex: 'A 3V battery and a 2Ω resistor: current = 3 ÷ 2 = 1.5A (try it in the circuit lab).', q: 'A 6V battery and a 3Ω resistor: what is the current?', a: '2A = 6 ÷ 3.' } },
];

const SUBJ = { math: ['📐', 'رياضيات', 'Maths'], sci: ['🔬', 'علوم', 'Science'], all: ['📚', 'عام', 'General'] };

/** يرسم بوسترًا أصليًا كاملًا */
function posterHtml(b) {
  const c = EN() ? b.en : b.ar;
  return `<article class="poster" style="--ph:${b.hue}" data-noi18n dir="${EN() ? 'ltr' : 'rtl'}">
    <header class="ps-head"><span class="ps-brand">📰 ${L('المجلة الإثرائية — رحلة تايمز', 'Enrichment magazine — TIMSS Journey')}</span><span class="ps-chip">${SUBJ[b.subj][0]} ${L(SUBJ[b.subj][1], SUBJ[b.subj][2])} · ${b.grades.map((g) => L(g === '4' ? 'الرابع' : 'الثامن', 'Grade ' + g)).join(' / ')}</span></header>
    <div class="ps-hero"><div class="ps-art">${b.svg || ART[b.art] || ''}</div><div class="ps-titles"><h2>${esc(c.t)}</h2><p>${esc(c.s)}</p></div></div>
    <ul class="ps-points">${c.p.map(([i, t]) => `<li><span class="ps-ic" aria-hidden="true">${i}</span><span>${esc(t)}</span></li>`).join('')}</ul>
    <div class="ps-ex"><b>💡 ${L('مثال', 'Example')}</b><span>${esc(c.ex)}</span></div>
    <div class="ps-try"><b>🧠 ${L('جرّب', 'Try it')}:</b> <span>${esc(c.q)}</span>
      <button type="button" class="ps-reveal" aria-expanded="false">${L('اضغط لرؤية الإجابة', 'Tap to see the answer')}</button><span class="ps-ans" hidden>✅ ${esc(c.a)}</span></div>
    <footer class="ps-foot"><span>TIMSS 2027</span><svg class="ps-flag" viewBox="0 0 30 20" role="img" aria-label="Oman"><rect width="30" height="20" fill="#fff"/><rect y="6.67" width="30" height="6.67" fill="#c8102e"/><rect y="13.33" width="30" height="6.67" fill="#009639"/><rect width="8" height="20" fill="#c8102e"/></svg></footer>
  </article>`;
}
function bindPoster(root) {
  root.querySelectorAll('.ps-reveal').forEach((b) => (b.onclick = () => { const a = b.nextElementSibling; a.hidden = !a.hidden; b.setAttribute('aria-expanded', String(!a.hidden)); b.textContent = a.hidden ? L('اضغط لرؤية الإجابة', 'Tap to see the answer') : L('إخفاء الإجابة', 'Hide the answer'); }));
}

/** صفحة المجلة: للطلبة والزوار، وللطاقم مع الرفع والحذف */
export async function viewMagazine(root, app) {
  let d;
  try { d = await api('/api/posters'); } catch (e) { root.innerHTML = `<div class="notice err">${esc(e.message)}</div>`; return; }
  const u = app.user, student = u.role === 'student';
  const items = [
    ...d.items.map((x) => ({ key: x.key, kind: 'up', subj: x.subject, grades: x.grade ? [x.grade] : ['4', '8'], title: x.title, sub: x.caption, img: x.img, creator: x.creator, mine: x.mine, id: x.id, views: x.views, at: x.createdAt })),
    ...[...BUILTIN, ...BUILTIN2, ...BUILTIN3, ...BUILTIN4].map((b) => ({ key: 'b' + b.id, kind: 'b', b, subj: b.subj, grades: b.grades, title: (EN() ? b.en : b.ar).t, sub: (EN() ? b.en : b.ar).s, views: d.views['b' + b.id] || 0 })),
  ].filter((x) => !student || x.grades.includes(String(u.grade)));
  let fSubj = '', fGrade = '', fText = '', list = items;
  root.innerHTML = `<div class="mag">
    <div class="mag-head"><div><h1>📰 المجلة الإثرائية <span class="badge" data-r="cnt"></span></h1><p class="muted">بوسترات قصيرة تلخّص أهم أفكار TIMSS، مع سؤال «جرّب» في كل بوستر. اضغط أي بوستر لعرضه كاملًا وطباعته.</p></div>
      ${d.canUpload ? '<button class="btn primary" data-r="up">➕ رفع بوستر</button>' : ''}</div>
    <div class="mag-filters">
      <span class="seg" role="group" aria-label="المادة"><button type="button" class="on" data-s="">الكل</button><button type="button" data-s="math">📐 رياضيات</button><button type="button" data-s="sci">🔬 علوم</button></span>
      ${student ? '' : '<span class="seg" role="group" aria-label="الصف"><button type="button" class="on" data-g="">كل الصفوف</button><button type="button" data-g="4">الرابع</button><button type="button" data-g="8">الثامن</button></span>'}
      <input type="search" data-r="q" placeholder="ابحث في المجلة…" aria-label="بحث">
    </div>
    <div class="mag-secs" data-r="grid"></div></div>`;
  const grid = root.querySelector('[data-r=grid]');
  const draw = () => {
    list = items.filter((x) => (!fSubj || x.subj === fSubj || x.subj === 'all') && (!fGrade || x.grades.includes(fGrade)) && (!fText || (x.title + ' ' + (x.sub || '')).toLowerCase().includes(fText.toLowerCase())));
    const SO = { math: 0, sci: 1, all: 2 }, gk = (x) => (x.grades.length > 1 ? 1 : x.grades[0] === '4' ? 0 : 2);
    list = list.map((x, i) => [x, i]).sort((p, q) => (SO[p[0].subj] - SO[q[0].subj]) || (gk(p[0]) - gk(q[0])) || (p[1] - q[1])).map((p) => p[0]);
    root.querySelector('[data-r=cnt]').textContent = list.length;
    const card = (x, i) => `<button type="button" class="mag-card" data-i="${i}" style="--ph:${x.kind === 'b' ? x.b.hue : x.subj === 'sci' ? '#15803d' : x.subj === 'math' ? '#0e7490' : '#7a1712'}">
      <span class="mag-thumb">${x.kind === 'b' ? `<span class="mag-art">${x.b.svg || ART[x.b.art] || ''}</span>` : `<img src="${esc(x.img)}" alt="" loading="lazy">`}<span class="mag-tag">${x.kind === 'b' ? '✨ أصلي' : '🖼️ صورة'}</span></span>
      <span class="mag-meta"><b>${esc(x.title)}</b><small>${esc(x.sub || '')}</small>
      <span class="mag-foot"><span>${SUBJ[x.subj] ? SUBJ[x.subj][0] : '📚'} ${x.grades.map((g) => (g === '4' ? 'الرابع' : 'الثامن')).join(' / ')}</span><span>👁 ${x.views}</span></span></span>
      ${x.kind === 'up' && (x.mine || u.role === 'admin') ? `<span class="mag-del" role="button" tabindex="0" data-del="${x.id}" title="حذف" aria-label="حذف">🗑</span>` : ''}</button>`;
    const SEC = [['math', '📐 الرياضيات'], ['sci', '🔬 العلوم'], ['all', '📚 عام']];
    grid.innerHTML = list.length ? SEC.map(([k, name]) => {
      const idx = list.map((x, i) => [x, i]).filter(([x]) => x.subj === k);
      if (!idx.length) return '';
      return `<section class="mag-sec mag-${k}"><h2 class="mag-sec-h">${name} <span class="badge">${idx.length}</span></h2><div class="mag-grid">${idx.map(([x, i]) => card(x, i)).join('')}</div></section>`;
    }).join('')
      : '<div class="nempty"><div aria-hidden="true">📭</div><p>لا توجد بوسترات بهذا البحث.</p></div>';
    grid.querySelectorAll('.mag-card').forEach((c) => (c.onclick = (e) => { if (e.target.closest('[data-del]')) return; open(+c.dataset.i); }));
    grid.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async (e) => {
      e.stopPropagation();
      if (!(await confirmDialog('حذف هذا البوستر من المجلة؟', { ok: 'حذف', danger: true }))) return;
      try { await api(`/api/posters/${b.dataset.del}`, { method: 'DELETE' }); toast('حُذف البوستر', 'ok'); viewMagazine(root, app); } catch (er) { toast(er.message, 'err'); }
    }));
  };
  function open(i) {
    const seq = list.filter((y) => y.subj === list[i].subj); // لا اختلاط بين المواد
    let k = seq.indexOf(list[i]);
    const m = modal('<div class="mag-view" data-r="v"></div>', { wide: true });
    m.root.classList.add('mag-modal');
    const show = () => {
      const x = seq[k];
      api('/api/posters/view', { method: 'POST', body: { key: x.key } }).catch(() => {});
      const box = m.root.querySelector('[data-r=v]');
      box.innerHTML = `<div class="mag-nav no-print"><button type="button" class="btn sm" data-p="-1" ${k === 0 ? 'disabled' : ''} aria-label="السابق">→ السابق</button><span class="small muted">${k + 1} / ${seq.length}</span><button type="button" class="btn sm" data-p="1" ${k === seq.length - 1 ? 'disabled' : ''} aria-label="التالي">التالي ←</button><span class="spacer"></span>${student && x.kind === 'b' && x.subj !== 'all' ? `<a class="btn sm primary" href="#/train/${x.subj}${u.grade}" data-train>🎯 تدرّب على هذا الموضوع</a>` : ''}<button type="button" class="btn sm" data-r="print">🖨️ طباعة</button><button type="button" class="btn sm" data-close>✕</button></div>
        <div class="mag-poster">${x.kind === 'b' ? posterHtml(x.b) : `<figure class="poster up" style="--ph:#7a1712"><img src="${esc(x.img)}" alt="${esc(x.title)}"><figcaption><b>${esc(x.title)}</b>${x.sub ? `<span>${esc(x.sub)}</span>` : ''}<small>${esc(x.creator || '')}</small></figcaption></figure>`}</div>`;
      bindPoster(box);
      box.querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => { k = Math.min(seq.length - 1, Math.max(0, k + +b.dataset.p)); show(); }));
      box.querySelector('[data-r=print]').onclick = () => { document.body.classList.add('printing-poster'); window.print(); setTimeout(() => document.body.classList.remove('printing-poster'), 500); };
      box.querySelector('[data-close]').onclick = () => m.close();
      const tr = box.querySelector('[data-train]'); if (tr) tr.onclick = () => m.close();
    };
    const key = (e) => { if (!document.body.contains(m.root)) { document.removeEventListener('keydown', key); return; } const rtl = !EN(); if (e.key === 'ArrowLeft') { k = Math.min(seq.length - 1, Math.max(0, k + (rtl ? 1 : -1))); show(); } if (e.key === 'ArrowRight') { k = Math.min(seq.length - 1, Math.max(0, k + (rtl ? -1 : 1))); show(); } };
    document.addEventListener('keydown', key);
    show();
  }
  root.querySelectorAll('[data-s]').forEach((b) => (b.onclick = () => { fSubj = b.dataset.s; root.querySelectorAll('[data-s]').forEach((x) => x.classList.toggle('on', x === b)); draw(); }));
  root.querySelectorAll('[data-g]').forEach((b) => (b.onclick = () => { fGrade = b.dataset.g; root.querySelectorAll('[data-g]').forEach((x) => x.classList.toggle('on', x === b)); draw(); }));
  root.querySelector('[data-r=q]').oninput = (e) => { fText = e.target.value.trim(); draw(); };
  const up = root.querySelector('[data-r=up]');
  if (up) up.onclick = () => uploadDialog(() => viewMagazine(root, app));
  draw();
}

function uploadDialog(done) {
  let url = '';
  const m = modal(`<h3>➕ رفع بوستر إلى المجلة</h3>
    <form class="stack" data-r="f">
      <label class="field"><span>صورة البوستر (PNG أو JPG أو WEBP، حتى 8 ميغابايت)</span><input type="file" accept="image/png,image/jpeg,image/webp" data-r="file" required></label>
      <div class="mag-prev" data-r="prev" hidden></div>
      <label class="field"><span>العنوان</span><input name="title" maxlength="120" required placeholder="مثال: أنواع الصخور"></label>
      <label class="field"><span>وصف قصير (اختياري)</span><input name="caption" maxlength="600"></label>
      <div class="row" style="gap:10px;flex-wrap:wrap"><label class="field" style="flex:1"><span>المادة</span><select name="subject"><option value="math">رياضيات</option><option value="sci">علوم</option><option value="all">عام</option></select></label>
      <label class="field" style="flex:1"><span>الصف</span><select name="grade"><option value="">الرابع والثامن</option><option value="4">الرابع</option><option value="8">الثامن</option></select></label></div>
      <p class="small muted">ارفع بوسترات من إعدادكم أو مسموحًا لكم بنشرها فقط.</p>
      <div class="actions"><button type="button" class="btn" data-close>إلغاء</button><button class="btn primary" data-r="go">نشر في المجلة</button></div></form>`);
  const f = m.root.querySelector('[data-r=f]'), prev = m.root.querySelector('[data-r=prev]');
  m.root.querySelector('[data-r=file]').onchange = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    if (file.size > 8 * 1024 * 1024) { toast('الصورة أكبر من 8 ميغابايت', 'err'); return; }
    prev.hidden = false; prev.innerHTML = '<p class="muted small">جارٍ الرفع…</p>';
    try { const r = await api('/api/posters/upload', { method: 'POST', raw: true, body: file, headers: { 'Content-Type': file.type } }); url = r.url; prev.innerHTML = `<img src="${esc(url)}" alt="">`; } catch (er) { prev.innerHTML = ''; prev.hidden = true; toast(er.message, 'err'); }
  };
  f.onsubmit = async (e) => {
    e.preventDefault();
    if (!url) { toast('ارفع صورة البوستر أولًا', 'err'); return; }
    try { await api('/api/posters', { method: 'POST', body: { title: f.title.value, caption: f.caption.value, subject: f.subject.value, grade: f.grade.value, img: url } }); toast('نُشر البوستر في المجلة ✓', 'ok'); m.close(); done(); } catch (er) { toast(er.message, 'err'); }
  };
}
