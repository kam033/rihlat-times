// أدوات مختصرة لكتابة أسئلة «بوابة تيمز» و«أفكّر كعالم» (إعداد أ. ملاك الغيلاني)
const ch = (opts, a, q = '') => ({ type: 'choice', q, opts, a, pts: 1 });
const ABCD = ['أ', 'ب', 'ج', 'د'];
const fig4 = (a, q = '') => ch(ABCD, a, q); // اختيار يشير إلى أشكال (أ)(ب)(ج)(د) في الرسم
const yn = (a, q = '(أ) اختر الإجابة:') => ch(['نعم', 'لا'], a, q); // a: 0 نعم، 1 لا
const op = (q, model, keys = []) => ({ type: 'open', q, model, keys, pts: 1 });
const nu = (a, q = '', label = 'الإجابة:', unit = '', extra = {}) => ({ type: 'num', q, label, unit, pre: '', a: [a], tol: 0, pts: 1, ...extra });
const sh = (acc, q = '', model = '') => ({ type: 'short', q, acc, n: 1, model, pts: 1 });
const dr = (q, model) => ({ type: 'draw', q, model, pts: 1 });
const mu = (opts, a, q = '') => ({ type: 'multi', q, opts, a, pts: 1 });
const mt = (q, opts, rows) => ({ type: 'match', q, opts, rows: rows.map(([l, a]) => ({ l, a })), pts: 1 });
const nums = (q, rows) => ({ type: 'nums', q, rows: rows.map(([l, a]) => ({ l, a, tol: 0 })), pts: 1 });
const img =(...names) => `<div class="fig">${names.map((n) => `<img src="/api/media/gate-${n}.webp" alt="">`).join('')}</div>`;
const tbl = (head, rows) => `<div class="tbl"><table><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const DIFF = { k: 'easy', a: 'medium', r: 'hard' };

/** يبني بنكًا: كل عنصر [مجال، مستوى، موضوع، نص، أجزاء، {fig, ex}] */
function build(journey, bank, items) {
  return items.map(([domain, cog, topic, stem, parts, more = {}], i) => ({
    journey, domain, cog, diff: DIFF[cog] || '', topic, stem, fig: more.fig || '',
    parts: Array.isArray(parts) ? parts : [parts], explanation: more.ex || '',
    source: { bank, n: i + 1 }, issues: [],
  }));
}
module.exports = { ch, fig4, yn, op, nu, sh, dr, mu, mt, nums, img, tbl, build, ABCD };
