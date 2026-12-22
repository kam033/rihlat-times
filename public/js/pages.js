// مكتبة «ملخصات الكتاب»: صورة ملخّصة لكل صفحة من كتب الرياضيات والعلوم، مرتبة حسب المادة والفصل والكتاب والدرس،
// مع عارض يقلّب الصفحات. والمدير يستوردها دفعة واحدة باختيار المجلد (تُصغَّر الصور في المتصفح قبل الرفع).
import { el, esc, api, toast, confirmDialog } from './ui.js';

const EN = () => document.body.classList.contains('lang-en');
const T = (ar, en) => (EN() ? en : ar);
const SUBJ = { math: ['📐', 'الرياضيات', 'Mathematics'], sci: ['🔬', 'العلوم', 'Science'] };
const BOOK = { lessons: ['🖼️ الدروس المصوّرة', '🖼️ Illustrated lessons'], student: ['كتاب التلميذ', "Student's book"], activity: ['كتاب النشاط', 'Activity book'] };
const TERM = { 1: ['الفصل الأول', 'Term 1'], 2: ['الفصل الثاني', 'Term 2'] };
const nArab = (s) => String(s || '').replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660);

/** يجمع الصفحات المتتالية ذات الموضوع نفسه في «درس» واحد */
function lessons(pages) {
  const out = [];
  for (const p of pages) {
    const last = out[out.length - 1];
    if (last && last.topic === p.topic) last.pages.push(p); else out.push({ topic: p.topic, pages: [p] });
  }
  return out;
}
const pageLabel = (p) => (/^\d+$/.test(nArab(p.printed)) ? T(`ص ${p.printed}`, `p. ${nArab(p.printed)}`) : p.printed ? esc(p.printed) : `PDF ${p.pdf}`);

/** نطاق صفحات الدرس: «ص 23–29» مع إبقاء الأرقام بترتيبها الصحيح داخل النص العربي */
function rangeLabel(a, z) {
  const x = nArab(a.printed), y = nArab(z.printed);
  if (a === z || !/^\d+$/.test(x) || !/^\d+$/.test(y)) return a === z || pageLabel(a) === pageLabel(z) ? pageLabel(a) : `${pageLabel(a)} – ${pageLabel(z)}`;
  return `${T('ص', 'pp.')} <bdi dir="ltr">${x}–${y}</bdi>`;
}
// ---------- العارض ----------
function openViewer(list, start) {
  let i = start;
  const v = el(`<div class="pv-back" role="dialog" aria-modal="true" aria-label="${T('عارض الصفحات', 'Page viewer')}">
    <div class="pv-top"><div class="pv-t"><b data-r="topic"></b><span data-r="meta"></span></div>
      <button type="button" class="pv-btn" data-a="full" title="${T('فتح الصورة بالحجم الكامل', 'Open full size')}">⤢</button>
      <button type="button" class="pv-btn pv-x" data-a="x" title="${T('إغلاق', 'Close')}">✕</button></div>
    <div class="pv-stage"><button type="button" class="pv-nav prev" data-a="prev" aria-label="${T('الصفحة السابقة', 'Previous page')}">${EN() ? '‹' : '›'}</button>
      <img data-r="img" alt=""><div class="pv-load" data-r="load"></div>
      <button type="button" class="pv-nav next" data-a="next" aria-label="${T('الصفحة التالية', 'Next page')}">${EN() ? '›' : '‹'}</button></div>
    <div class="pv-strip" data-r="strip"></div></div>`);
  document.body.appendChild(v);
  const $ = (s) => v.querySelector(s), img = $('[data-r=img]');
  $('[data-r=strip]').innerHTML = list.map((p, k) => `<button type="button" data-k="${k}" title="${esc(p.topic)}"><img loading="lazy" src="${esc(p.thumb)}" alt=""></button>`).join('');
  const show = (k) => {
    i = Math.max(0, Math.min(list.length - 1, k));
    const p = list[i];
    v.classList.add('loading'); img.onload = () => v.classList.remove('loading'); img.src = p.img;
    img.alt = p.topic;
    $('[data-r=topic]').textContent = p.topic;
    $('[data-r=meta]').innerHTML = `${SUBJ[p.subject][0]} ${T(SUBJ[p.subject][1], SUBJ[p.subject][2])} · ${T(BOOK[p.book][0], BOOK[p.book][1])} · ${T(TERM[p.term][0], TERM[p.term][1])} · <b>${pageLabel(p)}</b> · ${T(`${i + 1} من ${list.length}`, `${i + 1} of ${list.length}`)}`;
    $('[data-a=prev]').disabled = i === 0; $('[data-a=next]').disabled = i === list.length - 1;
    v.querySelectorAll('.pv-strip button').forEach((b) => b.classList.toggle('on', +b.dataset.k === i));
    const cb = v.querySelector(`.pv-strip [data-k="${i}"]`); if (cb) cb.scrollIntoView({ block: 'nearest', inline: 'center' });
    if (list[i + 1]) new Image().src = list[i + 1].img; // تحميل مسبق للصفحة التالية
  };
  const close = () => { v.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => {
    if (e.key === 'Escape') close();
    else if (e.key === (EN() ? 'ArrowRight' : 'ArrowLeft')) show(i + 1);
    else if (e.key === (EN() ? 'ArrowLeft' : 'ArrowRight')) show(i - 1);
  };
  document.addEventListener('keydown', onKey);
  $('[data-a=x]').onclick = close;
  $('[data-a=prev]').onclick = () => show(i - 1);
  $('[data-a=next]').onclick = () => show(i + 1);
  $('[data-a=full]').onclick = () => window.open(list[i].img, '_blank');
  v.querySelectorAll('.pv-strip button').forEach((b) => (b.onclick = () => show(+b.dataset.k)));
  v.onclick = (e) => { if (e.target === v || e.target.classList.contains('pv-stage')) close(); };
  // السحب باللمس: يسارًا للتالي في العربية
  let sx = null;
  img.addEventListener('pointerdown', (e) => { sx = e.clientX; });
  img.addEventListener('pointerup', (e) => { if (sx == null) return; const dx = e.clientX - sx; sx = null; if (Math.abs(dx) > 50) show(i + ((dx < 0) === !EN() ? 1 : -1)); });
  show(start);
}

// ---------- المكتبة ----------
async function library(box, { grade = '', staff = false } = {}) {
  const st = { grade: grade || '4', subject: 'math', term: 1, book: '', q: '' };
  let all = [];
  const load = async () => { all = (await api('/api/pages' + (staff ? `?grade=${st.grade}` : ''))).items; draw(); };
  box.innerHTML = `<div class="pg-controls">
      ${staff ? `<span class="seg" role="group" aria-label="${T('الصف', 'Grade')}" data-noi18n>${['4', '8'].map((g) => `<button type="button" data-g="${g}">${T(g === '4' ? 'الرابع' : 'الثامن', 'Grade ' + g)}</button>`).join('')}</span>` : ''}
      <span class="seg pg-subj" role="group" data-noi18n>${Object.entries(SUBJ).map(([k, v]) => `<button type="button" data-s="${k}">${v[0]} ${T(v[1], v[2])}</button>`).join('')}</span>
      <span class="seg" role="group" data-noi18n>${[1, 2].map((t) => `<button type="button" data-t="${t}">${T(TERM[t][0], TERM[t][1])}</button>`).join('')}</span>
      <span class="seg" role="group" data-r="books" data-noi18n></span>
      <input type="search" data-r="q" placeholder="${T('ابحث عن درس…', 'Search a lesson…')}" aria-label="${T('بحث', 'Search')}">
    </div><div data-r="list"></div>`;
  const $ = (s) => box.querySelector(s);
  function draw() {
    const seg = (sel, attr, val) => box.querySelectorAll(sel).forEach((b) => b.classList.toggle('on', b.dataset[attr] === String(val)));
    seg('[data-g]', 'g', st.grade); seg('[data-s]', 's', st.subject); seg('[data-t]', 't', st.term);
    const books = PAGES_BOOKS(all, st);
    if (!books.includes(st.book) && books.length) st.book = books[0];
    $('[data-r=books]').innerHTML = books.length > 1 ? books.map((b) => `<button type="button" data-b="${b}" class="${b === st.book ? 'on' : ''}">${T(BOOK[b][0], BOOK[b][1])}</button>`).join('') : '';
    $('[data-r=books]').hidden = books.length < 2;
    box.querySelectorAll('[data-b]').forEach((b) => (b.onclick = () => { st.book = b.dataset.b; draw(); }));
    const pages = all.filter((p) => p.subject === st.subject && p.term === st.term && p.book === st.book);
    const q = st.q.trim();
    const ls = lessons(pages).filter((l) => !q || l.topic.includes(q) || l.pages.some((p) => (p.skill || '').includes(q)));
    const list = $('[data-r=list]');
    if (!all.length) { list.innerHTML = `<div class="notice">${T('لم تُضف ملخصات الكتاب بعد.', 'No book summaries have been added yet.')}</div>`; return; }
    if (!ls.length) { list.innerHTML = `<div class="notice">${q ? T('لا يوجد درس بهذا الاسم.', 'No lesson matches.') : T('لا توجد صفحات لهذا الاختيار.', 'No pages for this choice.')}</div>`; return; }
    const isL = st.book === 'lessons';
    list.innerHTML = `<p class="small muted pg-count">${isL ? T(`${ls.length} درسًا`, `${ls.length} lessons`) : T(`${ls.length} درسًا · ${pages.length} صفحة`, `${ls.length} lessons · ${pages.length} pages`)}</p>
      <div class="pg-grid">${ls.map((l, k) => { const a = l.pages[0], z = l.pages[l.pages.length - 1];
        return `<button type="button" class="pg-card" data-l="${k}"><span class="pg-thumb"><img loading="lazy" src="${esc(a.thumb)}" alt=""><span class="pg-n">${isL ? (a.pdf >= 900 ? T('مراجعة', 'Review') : T(`الدرس ${a.pdf}`, `Lesson ${a.pdf}`)) : l.pages.length > 1 ? T(`${l.pages.length} صفحات`, `${l.pages.length} pages`) : T('صفحة', '1 page')}</span></span>
          <span class="pg-body"><b>${esc(l.topic)}</b><small>${rangeLabel(a, z)}</small></span></button>`; }).join('')}</div>`;
    list.querySelectorAll('[data-l]').forEach((b) => (b.onclick = () => { const l = ls[+b.dataset.l]; openViewer(pages, pages.indexOf(l.pages[0])); }));
  }
  box.querySelectorAll('[data-g]').forEach((b) => (b.onclick = () => { st.grade = b.dataset.g; load(); }));
  box.querySelectorAll('[data-s]').forEach((b) => (b.onclick = () => { st.subject = b.dataset.s; draw(); }));
  box.querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => { st.term = +b.dataset.t; draw(); }));
  $('[data-r=q]').oninput = (e) => { st.q = e.target.value; draw(); };
  await load();
  return { reload: load, state: st };
}
const PAGES_BOOKS = (all, st) => Object.keys(BOOK).filter((b) => all.some((p) => p.subject === st.subject && p.term === st.term && p.book === b));

/** صفحة الطالب */
export async function viewPages(root, app) {
  const page = el(`<div class="page pg-page"><div class="pg-hero"><div><h1>📚 ${T('ملخصات الكتاب المدرسي', 'Textbook summaries')}</h1>
    <p class="muted">${T('دروس مصوّرة وملخص لكل صفحة من كتابَي الرياضيات والعلوم. اختر المادة والفصل، ثم افتح الدرس وقلّب صفحاته.', 'Illustrated lessons and a summary of every page of your maths and science books. Pick a subject and term, then open a lesson and flip through it.')}</p></div></div>
    <div data-r="lib"></div></div>`);
  root.appendChild(page);
  await library(page.querySelector('[data-r=lib]'), { grade: app.user.grade });
}

// ---------- الاستيراد (المدير) ----------
function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
    if (c === '"') q = true; else if (c === ',') { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
/** يقرأ ملفات المجلد: المادة/الكتاب/الفصل/رقم_الموضوع.jpg، ويكمل الرقم المطبوع والمهارة من الفهرس إن وُجد */
/** آخر n أجزاء من المسار — تطابق مسار الفهرس أيًّا كان المجلد الذي اختاره المستخدم */
const tail = (p, n = 4) => String(p).normalize('NFC').replace(/\\/g, '/').split('/').slice(-n).join('/');
const relPath = (f) => f._rel || f.webkitRelativePath || f.name;
/** يجمع ملفات مجلد مسحوب ومُفلت (مع مساراتها) — بديل عن نافذة اختيار المجلد */
async function dropFiles(dt) {
  const out = [];
  const walk = async (en, pre) => {
    if (en.isFile) { const file = await new Promise((ok, no) => en.file(ok, no)); Object.defineProperty(file, '_rel', { value: pre + en.name }); out.push(file); return; }
    const rd = en.createReader();
    for (;;) { const batch = await new Promise((ok, no) => rd.readEntries(ok, no)); if (!batch.length) break; for (const c of batch) await walk(c, pre + en.name + '/'); }
  };
  const roots = [...dt.items].map((it) => it.webkitGetAsEntry && it.webkitGetAsEntry()).filter(Boolean);
  for (const en of roots) await walk(en, '');
  return out;
}
export async function readPagesFolder(files) {
  const list = [...files];
  const idx = {}; let lessonsSet = false;
  const csv = list.find((f) => /فهرس.*\.csv$/i.test(f.name) || /index.*\.csv$/i.test(f.name));
  if (csv) {
    const rows = parseCsv((await csv.text()).replace(/^\uFEFF/, ''));
    const h = rows.shift() || [], ci = (re) => h.findIndex((x) => re.test(x));
    const cImg = ci(/الصورة|image/i), cPr = ci(/مطبوعة|صفحة كتاب|صفحة الكتاب|printed/i), cTop = ci(/الموضوع|عنوان الدرس|topic|title/i), cSk = ci(/مهارة|skill/i);
    if (h.some((x) => /عنوان الدرس/.test(x))) lessonsSet = true;
    for (const r of rows) if (r[cImg]) { const v = { printed: r[cPr] || '', topic: r[cTop] || '', skill: r[cSk] || '' }; for (const n of [4, 3, 2]) { const k = tail(r[cImg], n); if (!(k in idx)) idx[k] = v; } }
  }
  const out = [], bad = [], loose = []; // loose: صور مرقّمة لا نعرف مادتها أو فصلها من المسار (اختير مجلد داخلي)
  // مجموعة «الدروس المصوّرة»: صورة واحدة لكل درس مرقّمة بترتيب الدرس (لا برقم الصفحة)، فتُحفظ رفًّا مستقلًّا كي لا تختلط بصفحات الكتاب
  if (list.some((f) => /illustrated|lessons|مصو/i.test(String(relPath(f)).normalize('NFC').split('/')[0]))) lessonsSet = true;
  for (const f of list) {
    if (!/\.(jpe?g|png|webp)$/i.test(f.name)) continue;
    const parts = (relPath(f)).normalize('NFC').split('/');
    const rel = parts.slice(1).join('/'), segs = parts.slice(0, -1).join('/');
    const review = lessonsSet && /مراجعة|review/i.test(segs), where = review ? segs + '/' + f.name.normalize('NFC') : segs;
    const subject = /رياضيات|math/i.test(where) ? 'math' : /علوم|scien/i.test(where) ? 'sci' : null;
    const book = lessonsSet ? 'lessons' : /نشاط|activit/i.test(segs) ? 'activity' : 'student';
    const term = review ? 2 : /الثاني|term.?2|s2/i.test(segs) ? 2 : /ال[أا]ول|term.?1|s1/i.test(segs) ? 1 : null;
    const m = /^(\d+)[_\s-]*(.*)\.\w+$/.exec(f.name.normalize('NFC'));
    if (!m) { bad.push(rel || f.name); continue; }
    const fp = relPath(f), meta = idx[tail(fp, 4)] || idx[tail(fp, 3)] || idx[tail(fp, 2)] || {};
    (subject && term ? out : loose).push({ file: f, subject, book, term, pdf: review ? 900 + +m[1] : +m[1], topic: (meta.topic || m[2] || '').trim() || `صفحة ${+m[1]}`, printed: meta.printed || '', skill: meta.skill || '' });
  }
  out.sort((a, b) => a.subject.localeCompare(b.subject) || a.book.localeCompare(b.book) || a.term - b.term || a.pdf - b.pdf);
  return { pages: out, bad, loose, indexed: !!csv };
}
async function shrink(file, maxW, quality) {
  const bmp = await createImageBitmap(file);
  const w = Math.min(maxW, bmp.width), h = Math.round((bmp.height * w) / bmp.width);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').drawImage(bmp, 0, 0, w, h); bmp.close && bmp.close();
  let blob = await new Promise((r) => c.toBlob(r, 'image/webp', quality));
  if (!blob || blob.type !== 'image/webp') blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', quality));
  return blob;
}
const upload = (blob) => api('/api/admin/pages/upload', { method: 'POST', raw: true, body: blob, headers: { 'Content-Type': blob.type } }).then((r) => r.url);

export async function adminPages(body, app) {
  if (app.user.role !== 'admin') { body.innerHTML = '<div class="card"><div data-r="lib"></div></div>'; await library(body.querySelector('[data-r=lib]'), { staff: true }); return; }
  body.innerHTML = `<div class="card stack pg-import" style="border-color:var(--gold)">
      <h2 style="margin:0">📥 ${T('استيراد ملخصات صفحات الكتب', 'Import textbook page summaries')}</h2>
      <p class="small muted" style="margin:0">${T('اختر المجلد كاملًا (مثل Grade4_405_Page_Summaries… أو Grade4_90_Illustrated_Lessons…). يتعرّف النظام على المادة والكتاب والفصل من أسماء المجلدات، وعلى رقم الصفحة والموضوع من اسم الصورة، ويقرأ الفهرس (CSV) إن وُجد. تُصغَّر الصور في متصفحك قبل الرفع فيبقى الموقع سريعًا، ولا تُرفع الصفحة الموجودة مرتين.', 'Pick the whole folder. Subject, book and term come from the folder names; page number and topic from the image name; the CSV index is used if present. Images are shrunk in your browser before upload, and existing pages are skipped.')}</p>
      <div class="row" style="gap:10px;flex-wrap:wrap;align-items:center">
        <label class="btn primary">📂 ${T('اختر مجلد الملخصات', 'Choose the summaries folder')}<input type="file" webkitdirectory directory multiple hidden data-x="dir"></label>
        <span class="small muted">${T('أو اسحب المجلد من مستكشف الملفات وأفلته هنا', 'or drag the folder here from File Explorer')}</span>
        <label class="row small">${T('الصف', 'Grade')} <select data-x="grade" style="width:auto"><option value="4">${T('الرابع', '4')}</option><option value="8">${T('الثامن', '8')}</option></select></label>
        <label class="check small"><input type="checkbox" data-x="replace"> ${T('استبدال الصفحات الموجودة', 'Replace existing pages')}</label>
        <span class="spacer"></span><button type="button" class="btn sm danger" data-x="wipe">🗑️ ${T('حذف ملخصات هذا الصف', 'Delete this grade’s summaries')}</button>
      </div><div data-r="pv"></div></div>
    <div class="card" style="margin-top:14px"><h2 style="margin-top:0">📚 ${T('المكتبة كما يراها الطالب', 'The library as students see it')}</h2><div data-r="lib"></div></div>`;
  const $ = (s) => body.querySelector(s);
  const lib = await library($('[data-r=lib]'), { staff: true });
  let job = null;
  $('[data-x=grade]').onchange = () => { lib.state.grade = $('[data-x=grade]').value; lib.reload(); };
  $('[data-x=wipe]').onclick = async () => {
    const g = $('[data-x=grade]').value;
    if (!(await confirmDialog(T(`حذف كل ملخصات الصف ${g === '4' ? 'الرابع' : 'الثامن'} من المكتبة؟`, `Delete all grade ${g} summaries?`), { ok: T('حذف', 'Delete'), danger: true }))) return;
    try { const r = await api(`/api/admin/pages?grade=${g}`, { method: 'DELETE' }); toast(T(`حُذفت ${r.deleted} صفحة`, `Deleted ${r.deleted} pages`), 'ok'); lib.reload(); } catch (e) { toast(e.message, 'err'); }
  };
  const card = $('.pg-import');
  card.ondragover = (e) => { e.preventDefault(); card.classList.add('pg-drop'); };
  card.ondragleave = (e) => { if (!card.contains(e.relatedTarget)) card.classList.remove('pg-drop'); };
  card.ondrop = async (e) => {
    e.preventDefault(); card.classList.remove('pg-drop');
    let files; try { files = await dropFiles(e.dataTransfer); } catch (err) { toast(err.message, 'err'); return; }
    $('[data-x=dir]').onchange({ target: { files, value: '' } });
  };
  $('[data-x=dir]').onchange = async (e) => {
    const pv = $('[data-r=pv]');
    let r; try { r = await readPagesFolder(e.target.files); } catch (err) { toast(err.message, 'err'); return; }
    e.target.value = '';
    if (!r.pages.length && r.loose.length) return askWhere(r);
    if (!r.pages.length) { pv.innerHTML = `<div class="notice err">${T('لم نجد صورًا مرتبة في مجلدات (المادة/الكتاب/الفصل). اختر المجلد الرئيسي نفسه (Grade4_405_Page_Summaries…) الذي بداخله مجلدا «الرياضيات» و«العلوم»، لا مجلدًا بداخله.', 'No images found in subject/book/term folders. Choose the main folder that contains the subject folders.')}${r.bad.length ? `<div class="small" dir="ltr" style="margin-top:6px">${esc(r.bad.slice(0, 3).join(' · '))}</div>` : ''}</div>`; return; }
    await showPreview(r);
  };
  /** اختار المستخدم مجلدًا داخليًا (مثل «الفصل_الأول»): نسأله عن المادة والكتاب والفصل بدل رفض الصور */
  const askWhere = (r) => {
    const pv = $('[data-r=pv]'), d = r.loose[0];
    // صور مرقّمة برقمين (01_…) = درس مصوّر لكل صورة؛ وبثلاثة أرقام (015_…) = صفحات الكتاب
    const lessonsLike = r.loose.every((p) => /^\d{1,2}[_\s-]/.test(p.file.name));
    const known = (p) => /نشاط|activit|تلميذ|student/i.test(String(relPath(p.file)).split('/').slice(0, -1).join('/'));
    const book0 = lessonsLike ? 'lessons' : known(d) ? d.book : '';
    // ما يبيّنه المسار لكل صورة يبقى كما هو؛ نسأل فقط عن الناقص
    const needS = r.loose.some((p) => !p.subject), needB = !lessonsLike && r.loose.some((p) => !known(p)), needT = r.loose.some((p) => !p.term);
    const opt = (o, v) => Object.entries(o).map(([k, x]) => `<option value="${k}" ${String(k) === String(v) ? 'selected' : ''}>${T(x[x.length === 3 ? 1 : 0], x[x.length === 3 ? 2 : 1])}</option>`).join('');
    pv.innerHTML = `<div class="notice">${T(`وجدنا <b>${r.loose.length}</b> صورة، لكن المجلد لا يبيّن المادة أو الفصل. اختر لها:`, `Found <b>${r.loose.length}</b> images, but the folder doesn't say the subject or term. Choose:`)}</div>
      <div class="row" style="gap:10px;flex-wrap:wrap;align-items:center;margin-top:8px">
        <label class="row small" ${needS ? '' : 'hidden'}>${T('المادة', 'Subject')} <select data-x="ws" style="width:auto">${d.subject ? '' : `<option value="">${T('— اختر —', '— choose —')}</option>`}${opt(SUBJ, d.subject)}</select></label>
        <label class="row small" ${needB || lessonsLike ? '' : 'hidden'}>${T('الكتاب', 'Book')} <select data-x="wb" style="width:auto">${book0 ? '' : `<option value="">${T('— اختر —', '— choose —')}</option>`}${opt(BOOK, book0)}</select></label>
        <label class="row small" ${needT ? '' : 'hidden'}>${T('الفصل', 'Term')} <select data-x="wt" style="width:auto">${d.term ? '' : `<option value="">${T('— اختر —', '— choose —')}</option>`}${opt(TERM, d.term)}</select></label>
        <button type="button" class="btn primary" data-x="wok">${T('متابعة', 'Continue')}</button>
      </div>
      <p class="small muted" style="margin:8px 0 0">${T('نصيحة: اختيار المجلد الرئيسي يرفع كل المواد والفصول مرة واحدة مع أرقام الصفحات من الفهرس.', 'Tip: choosing the main folder imports every subject and term at once, with page numbers from the index.')}</p>`;
    pv.querySelector('[data-x=wok]').onclick = () => {
      const subject = pv.querySelector('[data-x=ws]').value, book = pv.querySelector('[data-x=wb]').value, term = +pv.querySelector('[data-x=wt]').value;
      if ((needS && !subject) || (needB && !book) || (needT && !term)) return toast(T('اختر المادة والكتاب والفصل أولًا', 'Choose the subject, book and term first'), 'err');
      showPreview({ ...r, pages: r.loose.map((p) => ({ ...p, subject: p.subject || subject, book: lessonsLike || needB ? book : p.book, term: p.term || term })), loose: [] });
    };
  };
  const showPreview = async (r) => {
    const pv = $('[data-r=pv]');
    const g = $('[data-x=grade]').value;
    const have = new Set((await api(`/api/pages?grade=${g}`)).items.map((p) => [p.subject, p.book, p.term, p.pdf].join('|')));
    const groups = {};
    r.pages.forEach((p) => { const k = `${SUBJ[p.subject][0]} ${T(SUBJ[p.subject][1], SUBJ[p.subject][2])} · ${T(BOOK[p.book][0], BOOK[p.book][1])} · ${T(TERM[p.term][0], TERM[p.term][1])}`; groups[k] = (groups[k] || 0) + 1; });
    const exist = r.pages.filter((p) => have.has([p.subject, p.book, p.term, p.pdf].join('|'))).length;
    const todo = () => r.pages.filter((p) => $('[data-x=replace]').checked || !have.has([p.subject, p.book, p.term, p.pdf].join('|')));
    const paint = () => {
      const n = todo().length;
      pv.innerHTML = `<div class="notice ok">${T(`وجدنا <b>${r.pages.length}</b> صفحة`, `Found <b>${r.pages.length}</b> pages`)}${r.indexed ? T(' مع الفهرس', ' with the index') : ''}${exist ? T(` · موجود مسبقًا: ${exist}`, ` · already there: ${exist}`) : ''}${r.bad.length ? T(` · تُخطّي ${r.bad.length} ملفًا خارج الترتيب`, ` · skipped ${r.bad.length} files`) : ''}</div>
        <div class="table-wrap"><table><thead><tr><th>${T('المادة · الكتاب · الفصل', 'Subject · book · term')}</th><th>${T('الصفحات', 'Pages')}</th></tr></thead><tbody>${Object.entries(groups).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${v}</td></tr>`).join('')}</tbody></table></div>
        <div class="row" style="gap:10px;align-items:center;margin-top:8px"><button type="button" class="btn green lg" data-x="go" ${n ? '' : 'disabled'}>⬆ ${T(`رفع ${n} صفحة إلى الصف ${g === '4' ? 'الرابع' : 'الثامن'}`, `Upload ${n} pages to grade ${g}`)}</button><button type="button" class="btn" data-x="cancel">${T('إلغاء', 'Cancel')}</button></div>
        <div class="pg-prog" data-r="prog" hidden><div class="meter"><span data-r="bar" style="width:0%"></span></div><span class="small" data-r="ptxt"></span></div>`;
      pv.querySelector('[data-x=cancel]').onclick = () => { if (job) job.stop = true; pv.innerHTML = ''; };
      pv.querySelector('[data-x=go]').onclick = (ev) => run(ev.target, todo(), g);
    };
    $('[data-x=replace]').onchange = () => { if (!job) paint(); };
    paint();
  };
  async function run(btn, list, g) {
    btn.disabled = true; $('[data-x=dir]').disabled = true;
    const prog = $('[data-r=prog]'), bar = $('[data-r=bar]'), txt = $('[data-r=ptxt]');
    prog.hidden = false; job = { stop: false };
    let done = 0, failed = 0, k = 0;
    const one = async (p) => {
      for (let tries = 0; tries < 3; tries++) {
        try {
          const [big, small] = await Promise.all([shrink(p.file, 1600, 0.82), shrink(p.file, 480, 0.72)]);
          const [img, thumb] = await Promise.all([upload(big), upload(small)]);
          await api('/api/admin/pages', { method: 'POST', body: { grade: g, subject: p.subject, book: p.book, term: p.term, pdf: p.pdf, printed: p.printed, topic: p.topic, skill: p.skill, img, thumb } });
          return true;
        } catch (e) { if (tries === 2) { console.warn(p.file.name, e); return false; } await new Promise((r) => setTimeout(r, 1500)); }
      }
      return false;
    };
    const worker = async () => { while (!job.stop && k < list.length) { const p = list[k++]; (await one(p)) ? done++ : failed++; bar.style.width = `${((done + failed) / list.length) * 100}%`; txt.textContent = T(`رُفع ${done} من ${list.length}${failed ? ` · تعذّر ${failed}` : ''}`, `Uploaded ${done} of ${list.length}${failed ? ` · failed ${failed}` : ''}`); } };
    await Promise.all([worker(), worker(), worker()]);
    $('[data-x=dir]').disabled = false;
    const stopped = job.stop; job = null;
    toast(stopped ? T('أُوقف الرفع.', 'Upload stopped.') : failed ? T(`اكتمل مع ${failed} صفحة لم تُرفع. أعد اختيار المجلد لرفع الباقي.`, `Done; ${failed} pages failed. Pick the folder again to retry.`) : T(`✓ رُفعت ${done} صفحة`, `✓ Uploaded ${done} pages`), failed ? 'err' : 'ok');
    lib.state.grade = g; lib.reload();
  }
}
