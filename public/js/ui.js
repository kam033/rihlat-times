// أدوات واجهة مشتركة
export const S = window.Shared;

export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** يبني عنصرًا من نص HTML */
export function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export async function api(path, opts = {}) {
  const init = { method: opts.method || 'GET', headers: {}, credentials: 'same-origin' };
  try { if (localStorage.getItem('rihla-lang') === 'en') init.headers['X-Lang'] = 'en'; } catch { /* تجاهل */ }
  if (opts.body !== undefined) {
    if (opts.raw) { init.body = opts.body; Object.assign(init.headers, opts.headers || {}); }
    else { init.body = JSON.stringify(opts.body); init.headers['Content-Type'] = 'application/json'; }
  }
  let res;
  try { res = await fetch(path, init); }
  catch { const e = new Error('تعذّر الاتصال بالخادم. تحقّق من الإنترنت.'); e.network = true; throw e; }
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('json') ? await res.json() : await res.text();
  if (!res.ok) {
    const e = new Error((data && data.error) || 'حدث خطأ غير متوقع');
    e.status = res.status;
    if (res.status === 401 && !opts.noAuthRedirect) location.hash = '#/login';
    throw e;
  }
  return data;
}

export function toast(msg, kind = '') {
  const t = el(`<div class="toast ${kind}" role="status">${esc(msg)}</div>`);
  document.getElementById('toasts').appendChild(t);
  setTimeout(() => t.remove(), kind === 'err' ? 6000 : 3500);
}

export function modal(html, { wide = false, onClose } = {}) {
  const back = el(`<div class="modal-back"><div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div></div>`);
  const close = () => { back.remove(); document.removeEventListener('keydown', onKey); onClose && onClose(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  back.addEventListener('click', (e) => { if (e.target === back) close(); });
  back.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(back);
  const first = back.querySelector('input, select, textarea, button');
  if (first) setTimeout(() => first.focus(), 30);
  return { root: back.firstElementChild, close };
}

export function confirmDialog(msg, { ok = 'تأكيد', cancel = 'إلغاء', danger = false } = {}) {
  return new Promise((resolve) => {
    let done = false;
    const m = modal(`<p style="font-size:1.05rem">${esc(msg)}</p><div class="actions"><button class="btn" data-close>${esc(cancel)}</button><button class="btn ${danger ? 'danger' : 'primary'}" data-ok>${esc(ok)}</button></div>`,
      { onClose: () => { if (!done) resolve(false); } });
    m.root.querySelector('[data-ok]').onclick = () => { done = true; m.close(); resolve(true); };
  });
}

export function promptDialog(title, fields, { ok = 'حفظ' } = {}) {
  return new Promise((resolve) => {
    let done = false;
    const inputs = fields.map((f, i) => `<label class="field"><span>${esc(f.label)}</span><input data-i="${i}" type="${f.type || 'text'}" value="${esc(f.value ?? '')}" ${f.step ? `step="${f.step}"` : ''} inputmode="${f.inputmode || ''}"></label>`).join('');
    const m = modal(`<h3>${esc(title)}</h3><form class="stack">${inputs}<div class="actions"><button type="button" class="btn" data-close>إلغاء</button><button class="btn primary">${esc(ok)}</button></div></form>`,
      { onClose: () => { if (!done) resolve(null); } });
    m.root.querySelector('form').onsubmit = (e) => {
      e.preventDefault(); done = true;
      const vals = fields.map((_, i) => m.root.querySelector(`[data-i="${i}"]`).value);
      m.close(); resolve(vals);
    };
  });
}

// ---------- التواريخ بتوقيت عُمان ----------
// اللغة تُقرأ عند كل تنسيق: في الوضع الإنجليزي تُكتب التواريخ بالإنجليزية
const isEn = () => { try { return localStorage.getItem('rihla-lang') === 'en'; } catch { return false; } };
export const LOC = () => (isEn() ? 'en-GB' : 'ar-OM');
const fmts = {};
const fmtr = (k, o) => { const key = LOC() + k; return fmts[key] || (fmts[key] = new Intl.DateTimeFormat(LOC(), { timeZone: 'Asia/Muscat', ...o })); };
export const fmtDateTime = (ms) => (ms == null ? '—' : fmtr('dt', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(ms)) + (isEn() ? ' (Oman time)' : ' (بتوقيت عُمان)'));
export const fmtDate = (ms) => (ms == null ? '—' : fmtr('d', { dateStyle: 'long' }).format(new Date(ms)));
export const fmtPct = (n) => (n == null ? '—' : S.fmt(n, 1) + '٪');

export function fmtDuration(ms) {
  if (ms < 0) ms = 0;
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const p = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(r)}` : `${p(m)}:${p(r)}`;
}

export function relTime(ms, serverOffset = 0) {
  const diff = ms - (Date.now() + serverOffset);
  if (diff <= 0) return 'الآن';
  const mins = Math.round(diff / 60000);
  if (mins < 60) return `بعد ${mins} دقيقة`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `بعد ${hours} ساعة`;
  return `بعد ${Math.round(hours / 24)} يوم`;
}

export function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const s = document.createElement('script');
    s.src = src; s.onload = resolve; s.onerror = () => reject(new Error('تعذّر تحميل مكتبة خارجية'));
    document.head.appendChild(s);
  });
}

export const LIBS = {
  jspdf: 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  xlsx: 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',
};

export function safeStorage() {
  try { const k = '__t'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return localStorage; } catch { return null; }
}

/** يعرض فيديو (يوتيوب أو Google Drive) في نافذة منبثقة */
export function openVideo(url, title = 'فيديو الشرح') {
  const v = S.videoEmbed(url);
  if (!v) { toast('رابط الفيديو غير صالح', 'err'); return; }
  modal(`<h3>${esc(title)}</h3><div class="videobox"><iframe src="${esc(v.embed)}" title="${esc(title)}" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>
    <div class="actions"><button class="btn" data-close>إغلاق</button></div>`, { wide: true });
}

// ======================= اتجاه العبارات الرياضية =======================
// العبارة التي فيها حروف عربية (مثل 3س − 4ص) تُكتب من اليمين إلى اليسار كما في الكتب العُمانية،
// والعبارة العددية أو اللاتينية فقط (مثل 7 × 0.01 = 0.07 أو P(2، 3)) تبقى من اليسار إلى اليمين.
const AR_LETTER = /[ء-ي]/;
function fixMathDir(root) {
  if (!root || !root.querySelectorAll) return;
  const list = root.matches && root.matches('.m') ? [root] : [];
  root.querySelectorAll('.m').forEach((m) => list.push(m));
  for (const m of list) if (!m.classList.contains('ar') && AR_LETTER.test(m.textContent)) m.classList.add('ar');
}
if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined') {
  const start = () => { fixMathDir(document.body); new MutationObserver((ms) => { for (const r of ms) r.addedNodes.forEach((n) => { if (n.nodeType === 1) fixMathDir(n); }); }).observe(document.body, { childList: true, subtree: true }); };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
}

/** مراجعة قبل التسليم: تعرض الأسئلة غير المُجابة والمعلَّمة للمراجعة، وتُرجع 'submit' أو رقم سؤال للانتقال إليه أو null */
export function reviewDialog({ total, unanswered = [], flagged = [] }) {
  return new Promise((resolve) => {
    let done = false;
    const chips = (arr, cls) => arr.map((i) => `<button type="button" class="rv-chip ${cls}" data-go="${i}">${i + 1}</button>`).join('');
    const m = modal(`<h3 style="margin-top:0">📋 مراجعة قبل التسليم</h3>
      <p>الأسئلة المُجاب عنها: <b dir="ltr">${total - unanswered.length} / ${total}</b></p>
      ${unanswered.length ? `<div class="rv-group"><b>⭕ أسئلة لم تُجب عنها:</b><div class="rv-chips">${chips(unanswered, 'un')}</div></div>` : '<div class="notice ok">✓ أجبت عن جميع الأسئلة.</div>'}
      ${flagged.length ? `<div class="rv-group"><b>🚩 أسئلة علّمتها للمراجعة:</b><div class="rv-chips">${chips(flagged, 'fl')}</div></div>` : ''}
      <p class="small muted">اضغط رقم أي سؤال للعودة إليه. لا يمكن تعديل الإجابات بعد التسليم.</p>
      <div class="actions"><button class="btn" data-close>العودة إلى الأسئلة</button><button class="btn primary" data-ok>تسليم الآن</button></div>`,
      { onClose: () => { if (!done) resolve(null); } });
    m.root.querySelector('[data-ok]').onclick = () => { done = true; m.close(); resolve('submit'); };
    m.root.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => { done = true; m.close(); resolve(+b.dataset.go); }));
  });
}

/** مشاركة نتيجة نصيًا: واتساب، تيليجرام، البريد، أو النسخ (لا يُرسل شيء تلقائيًا؛ يختار الطالب التطبيق) */
export function shareDialog(text) {
  const t = encodeURIComponent(text), url = encodeURIComponent(location.origin);
  const m = modal(`<h3 style="margin-top:0">📤 مشاركة النتيجة</h3><p class="share-text">${esc(text)}</p>
    <div class="share-grid">
      <a class="btn green" target="_blank" rel="noopener" href="https://wa.me/?text=${t}">📱 واتساب</a>
      <a class="btn sea" target="_blank" rel="noopener" href="https://t.me/share/url?url=${url}&text=${t}">✈️ تيليجرام</a>
      <a class="btn" href="mailto:?subject=${encodeURIComponent('نتيجتي')}&body=${t}">📧 البريد</a>
      <button class="btn" type="button" data-copy>📋 نسخ النص</button>
      ${navigator.share ? '<button class="btn gold" type="button" data-native>📲 مشاركة من الجهاز</button>' : ''}
    </div><div class="actions"><button class="btn" data-close>إغلاق</button></div>`);
  m.root.querySelector('[data-copy]').onclick = async () => { try { await navigator.clipboard.writeText(text); toast('نُسخ النص ✓'); } catch { toast('تعذّر النسخ، انسخه يدويًا.', 'err'); } };
  const nb = m.root.querySelector('[data-native]'); if (nb) nb.onclick = () => navigator.share({ text }).catch(() => {});
}
