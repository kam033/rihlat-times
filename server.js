'use strict';
/*
 * خادم «رحلة تايمز» — مسابقة TIMSS للرياضيات والعلوم (الصفان الرابع والثامن)
 * بلا اعتماديات خارجية: Node.js 22.13+ (node:sqlite المدمج).
 * كل التحقق من التأهل والتوقيت وسحب الأسئلة وحساب الدرجات يتم هنا في الخادم.
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { DatabaseSync } = require('node:sqlite');
const S = require('./public/js/shared.js');
const { sanitize } = require('./tools/sanitize.js');

const PORT = +process.env.PORT || 3000;
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const MEDIA_DIR = path.join(DATA_DIR, 'media');
const CONTENT_DIR = path.join(__dirname, 'content');
const PUBLIC_DIR = path.join(__dirname, 'public');
const SESSION_DAYS = 14;
const SAVE_GRACE_MS = 5000;
const JKEYS = Object.keys(S.JOURNEYS);
const STAGE_KEYS = ['castle', 'ship', 'khanjar'];

fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(MEDIA_DIR, { recursive: true });

// ======================= قاعدة البيانات =======================
const db = new DatabaseSync(path.join(DATA_DIR, 'rihla-timss.db'));
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL, pass TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('student','admin','grader','supervisor','school')),
  name TEXT NOT NULL, grade TEXT, section TEXT, school TEXT,
  tracks TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS stages(key TEXT PRIMARY KEY, cfg TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS files(slot TEXT PRIMARY KEY, filename TEXT NOT NULL, stored TEXT NOT NULL, size INTEGER, uploaded_at INTEGER);
CREATE TABLE IF NOT EXISTS questions(
  id INTEGER PRIMARY KEY AUTOINCREMENT, journey TEXT NOT NULL, domain TEXT NOT NULL,
  data TEXT NOT NULL, published INTEGER NOT NULL DEFAULT 0, version INTEGER NOT NULL DEFAULT 1, updated_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_q_j ON questions(journey, domain, published);
CREATE TABLE IF NOT EXISTS attempts(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  journey TEXT NOT NULL, stage TEXT NOT NULL, track TEXT,
  started_at INTEGER NOT NULL, deadline INTEGER, submitted_at INTEGER, status TEXT NOT NULL,
  snapshot TEXT NOT NULL, answers TEXT NOT NULL DEFAULT '{}', scores TEXT NOT NULL DEFAULT '{}',
  total REAL, max REAL, percent REAL, passed INTEGER, graded_at INTEGER, submit_reason TEXT
);
CREATE INDEX IF NOT EXISTS idx_att_user ON attempts(user_id, journey, stage);
CREATE INDEX IF NOT EXISTS idx_att_status ON attempts(status);
`);
// ترقية: اختيار المحارب والوحش لكل محاولة (معركة الرحلة)
if (!db.prepare('PRAGMA table_info(attempts)').all().some((c) => c.name === 'battle')) db.exec('ALTER TABLE attempts ADD COLUMN battle TEXT');
// ترقية: اختبارات المعلم (يبنيها من البنك لشعبه)، ومحاولاتها تُحفظ مع المحاولات بمرحلة «custom»
if (!db.prepare('PRAGMA table_info(attempts)').all().some((c) => c.name === 'test_id')) db.exec('ALTER TABLE attempts ADD COLUMN test_id INTEGER');
db.exec('CREATE TABLE IF NOT EXISTS tests(id INTEGER PRIMARY KEY AUTOINCREMENT, owner_id INTEGER NOT NULL, journey TEXT NOT NULL, title TEXT NOT NULL, cfg TEXT NOT NULL, created_at INTEGER NOT NULL)');
const BATTLE_HEROES = ['boy', 'girl'];
const BATTLE_MONSTERS = ['cobra', 'genie', 'golem', 'falcon', 'palm', 'salamander', 'scorpion', 'wolf', 'serpent', 'dragon'];
const parseBattle = (v) => { try { const b = JSON.parse(v || 'null'); return b && BATTLE_HEROES.includes(b.hero) && BATTLE_MONSTERS.includes(b.monster) ? b : null; } catch { return null; } };

const q = (sql) => db.prepare(sql);
const now = () => Date.now();

// ======================= الإعدادات والمراحل =======================
const DEFAULT_SETTINGS = {
  competitionName: 'رحلة تايمز',
  schoolName: 'وزارة التعليم — سلطنة عُمان',
  licensePhrase: 'بعلمك وطموحك تُسهم في بناء مستقبل عُمان.',
  leaderboardPublished: false, nameMode: 'full', tieBreak: 'shared', rankingApproved: false,
};
const DEFAULT_STAGE = {
  castle: { openAt: null, closeAt: null, durationMin: 25, passPercent: 60, maxAttempts: 2, count: 6, feedbackMode: 'immediate', feedbackAt: null },
  ship: { openAt: null, closeAt: null, durationMin: 30, passPercent: 60, maxAttempts: 2, count: 8, feedbackMode: 'immediate', feedbackAt: null },
  khanjar: { openAt: null, closeAt: null, durationMin: 45, passPercent: 70, maxAttempts: 1, count: 12, feedbackMode: 'after_close', feedbackAt: null },
};
function getSettings() {
  const out = { ...DEFAULT_SETTINGS };
  for (const r of q('SELECT key, value FROM settings').all()) if (r.key in DEFAULT_SETTINGS) out[r.key] = JSON.parse(r.value);
  return out;
}
const setSetting = (k, v) => q('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(k, JSON.stringify(v));
function getStage(j, st) {
  const r = q('SELECT cfg FROM stages WHERE key=?').get(`${j}:${st}`);
  return { ...DEFAULT_STAGE[st], ...(r ? JSON.parse(r.cfg) : {}) };
}
const setStage = (j, st, cfg) => q('INSERT INTO stages(key,cfg) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET cfg=excluded.cfg').run(`${j}:${st}`, JSON.stringify(cfg));

// ======================= المستخدمون والجلسات =======================
function hashPass(p) {
  const salt = crypto.randomBytes(16);
  return salt.toString('hex') + ':' + crypto.scryptSync(String(p), salt, 64).toString('hex');
}
function verifyPass(p, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const h = crypto.scryptSync(String(p), Buffer.from(salt, 'hex'), 64), ref = Buffer.from(hash, 'hex');
  return ref.length === h.length && crypto.timingSafeEqual(ref, h);
}
function createUser({ username, password, role, name, grade, section, school }) {
  const info = q('INSERT INTO users(username,pass,role,name,grade,section,school,created_at) VALUES(?,?,?,?,?,?,?,?)')
    .run(String(username).trim(), hashPass(password), role, String(name).trim(), grade || null, section || null, school || null, now());
  return Number(info.lastInsertRowid);
}
const getUser = (id) => q('SELECT * FROM users WHERE id=?').get(id);
const userTracks = (u) => { try { return JSON.parse(u.tracks || '{}'); } catch { return {}; } };
const isGuest = (u) => !!u && String(u.username || '').startsWith('guest_');
// شرط SQL يستبعد حسابات الزوار من القوائم والتقارير
const NOGUEST = "username NOT LIKE 'guest!_%' ESCAPE '!'";
const publicUser = (u) => u && ({ id: u.id, username: u.username, role: u.role, guest: isGuest(u), name: u.name, grade: u.grade, section: u.section, school: u.school, tracks: userTracks(u) });

// ======================= بنك الأسئلة =======================
const rowToQuestion = (r) => ({ ...JSON.parse(r.data), id: r.id, journey: r.journey, domain: r.domain, published: !!r.published, version: r.version });

/** يتحقق من بنية سؤال ويعقّم حقول HTML. يرمي خطأ برسالة عربية عند الخلل. */
function validateQuestion(d) {
  if (!S.JOURNEYS[d.journey]) fail(400, 'رحلة غير معروفة');
  if (!S.JOURNEYS[d.journey].tracks[d.domain]) fail(400, 'مجال المحتوى غير معروف لهذه الرحلة');
  const out = {
    journey: d.journey, domain: d.domain, cog: S.COG[d.cog] ? d.cog : '', diff: S.DIFF[d.diff] ? d.diff : '',
    topic: String(d.topic || '').slice(0, 200), stem: sanitize(d.stem || ''), fig: sanitize(d.fig || ''),
    explanation: sanitize(d.explanation || ''), source: d.source && typeof d.source === 'object' ? { bank: String(d.source.bank || '').slice(0, 300), n: d.source.n } : null,
    issues: Array.isArray(d.issues) ? d.issues.map(String).slice(0, 20) : [],
    page: d.page ? Math.max(1, Math.round(+d.page)) : undefined,
  };
  if (d.video && String(d.video).trim()) {
    if (!S.videoEmbed(d.video)) fail(400, 'رابط الفيديو غير صالح: يُقبل رابط يوتيوب أو Google Drive');
    out.video = String(d.video).trim().slice(0, 300);
  }
  // فيديو مولّد للصورة (يرفعه المعلم بعد مراجعته): يظهر بعد النتيجة، وأثناء الاختبار إن اختار المعلم ذلك
  if (d.figVideo && d.figVideo.url) {
    if (!/^\/api\/media\/vid-[a-f0-9]{16}\.(mp4|webm)$/.test(String(d.figVideo.url))) fail(400, 'ملف الفيديو المولّد غير صالح');
    out.figVideo = { url: String(d.figVideo.url), during: !!d.figVideo.during };
  }
  if (!Array.isArray(d.parts) || !d.parts.length) fail(400, 'أضف جزءًا واحدًا على الأقل للسؤال');
  out.parts = d.parts.map((p, i) => validatePart(p, i));
  return out;
}
function validatePart(p, i) {
  const bad = (m) => fail(400, `الجزء ${i + 1}: ${m}`);
  if (!S.PTYPES[p.type]) bad('نوع غير معروف');
  const pts = Number(p.pts ?? 1);
  if (!(pts > 0 && pts <= 100)) bad('الدرجة غير صالحة');
  const o = { type: p.type, q: sanitize(p.q || ''), pts };
  const opts = () => { if (!Array.isArray(p.opts) || p.opts.length < 2) bad('أضف خيارين على الأقل'); return p.opts.map((x) => sanitize(x)); };
  if (p.img) { if (!/^\/api\/media\/[\w.-]+$/.test(p.img)) bad('صورة غير صالحة'); o.img = p.img; }
  if (Array.isArray(p.marks)) o.marks = p.marks.map((m) => ({ x: +m.x, y: +m.y, l: String(m.l).slice(0, 20) }));
  switch (p.type) {
    case 'choice': o.opts = opts(); o.a = +p.a; if (!(o.a >= 0 && o.a < o.opts.length)) bad('حدّد الخيار الصحيح'); break;
    case 'multi': o.opts = opts(); o.a = (p.a || []).map(Number).filter((x) => x >= 0 && x < o.opts.length); if (!o.a.length) bad('حدّد الإجابات الصحيحة'); break;
    case 'num': {
      const a = (Array.isArray(p.a) ? p.a : [p.a]).map((x) => (typeof x === 'number' ? x : (S.parseNumber(x) || {}).value)).filter((x) => isFinite(x));
      if (!a.length) bad('الإجابة العددية غير صالحة');
      Object.assign(o, { a, tol: Math.abs(+p.tol || 0), label: sanitize(p.label || ''), unit: sanitize(p.unit || ''), pre: sanitize(p.pre || '') });
      if (Array.isArray(p.forms)) o.forms = p.forms.filter((f) => f === 'decimal' || f === 'fraction');
      break;
    }
    case 'nums':
      if (!Array.isArray(p.rows) || !p.rows.length) bad('أضف صفًا واحدًا على الأقل');
      o.rows = p.rows.map((r) => { const a = typeof r.a === 'number' ? r.a : (S.parseNumber(r.a) || {}).value; if (!isFinite(a)) bad('قيمة عددية غير صالحة'); return { l: sanitize(r.l || ''), a, tol: Math.abs(+r.tol || 0) }; });
      break;
    case 'short':
      o.acc = (p.acc || []).map((x) => String(x).trim()).filter(Boolean).slice(0, 60);
      if (!o.acc.length) bad('أضف الكلمات المقبولة');
      o.n = Math.max(1, Math.round(+p.n || 1)); o.model = sanitize(p.model || '');
      break;
    case 'open': case 'draw': o.model = sanitize(p.model || ''); if (Array.isArray(p.keys)) o.keys = p.keys.map(String).slice(0, 30); break;
    case 'match':
      o.opts = opts();
      if (!Array.isArray(p.rows) || !p.rows.length) bad('أضف صفوف التوصيل');
      o.rows = p.rows.map((r) => { const a = +r.a; if (!(a >= 0 && a < o.opts.length)) bad('مفتاح توصيل غير صالح'); return { l: sanitize(r.l || ''), a }; });
      break;
    case 'grid':
      if (!Array.isArray(p.cols) || !Array.isArray(p.rows) || !Array.isArray(p.a)) bad('بنية الجدول غير صالحة');
      o.cols = p.cols.map((x) => sanitize(x)); o.rows = p.rows.map((x) => sanitize(x));
      o.a = p.a.map((r) => o.cols.map((_, j) => (r[j] ? 1 : 0)));
      if (o.a.length !== o.rows.length) bad('عدد صفوف المفتاح لا يطابق الجدول');
      break;
    case 'tf': o.a = p.a === true || p.a === 'true' || p.a === 1 ? true : p.a === false || p.a === 'false' || p.a === 0 ? false : bad('حدّد: صح أم خطأ'); break;
    case 'cloze': {
      o.text = sanitize(p.text || '');
      if (!Array.isArray(p.slots) || !p.slots.length || p.slots.length > 10) bad('أضف من 1 إلى 10 فراغات');
      const refs = [...o.text.matchAll(/\{\{(\d+)\}\}/g)].map((m) => +m[1]);
      if (p.slots.some((_, i) => !refs.includes(i))) bad('كل فراغ يجب أن يظهر في النص بالشكل {{0}} و{{1}}…');
      o.slots = p.slots.map((x) => {
        if (x.t === 'sel') { if (!Array.isArray(x.opts) || x.opts.length < 2) bad('القائمة المنسدلة تحتاج خيارين على الأقل'); const a = +x.a; if (!(a >= 0 && a < x.opts.length)) bad('حدّد الخيار الصحيح في القائمة'); return { t: 'sel', opts: x.opts.map((y) => String(y).slice(0, 80)), a }; }
        if (x.t === 'num') { const a = typeof x.a === 'number' ? x.a : (S.parseNumber(x.a) || {}).value; if (!isFinite(a)) bad('قيمة عددية غير صالحة في الفراغ'); return { t: 'num', a, tol: Math.abs(+x.tol || 0), w: Math.min(8, Math.max(2, +x.w || 4)) }; }
        const acc = (x.acc || []).map((y) => String(y).trim()).filter(Boolean).slice(0, 20); if (!acc.length) bad('أضف الكلمات المقبولة للفراغ'); return { t: 'txt', acc, w: Math.min(14, Math.max(3, +x.w || 8)) };
      });
      break;
    }
    // ---------- أسئلة المحاكاة ----------
    case 'clock': {
      const keys = (Array.isArray(p.a) ? p.a : [p.a]).map(String).filter((x) => S.parseClock(x));
      if (!keys.length) bad('اكتب الوقت الصحيح بالشكل 7:35');
      o.a = keys; o.step = [1, 5, 15, 30].includes(+p.step) ? +p.step : 5; o.digital = !!p.digital;
      break;
    }
    case 'numline': {
      const num = (x, m) => { const n = +x; if (!isFinite(n)) bad(m); return n; };
      o.min = num(p.min, 'أدنى قيمة غير صالحة'); o.max = num(p.max, 'أعلى قيمة غير صالحة');
      if (!(o.max > o.min)) bad('أعلى قيمة يجب أن تكون أكبر من الأدنى');
      o.major = num(p.major || (o.max - o.min) / 10, 'تدريج رئيسي غير صالح'); o.snap = num(p.snap || o.major, 'خطوة غير صالحة');
      if (!(o.major > 0 && o.snap > 0) || (o.max - o.min) / o.snap > 2000) bad('خطوات التدريج غير صالحة');
      o.minor = p.minor ? num(p.minor, 'تدريج فرعي غير صالح') : 0;
      o.look = ['line', 'cylinder', 'thermo', 'ruler'].includes(p.look) ? p.look : 'line';
      o.unit = sanitize(p.unit || ''); o.readout = !!p.readout;
      if (Array.isArray(p.labels)) o.labels = p.labels.slice(0, 60).map((x) => ({ v: num(x.v, 'تسمية غير صالحة'), l: String(x.l || '').slice(0, 20) }));
      if (p.hide) o.hide = true; // إخفاء أرقام التدريج (مثل «ضع الكسر» على خط بلا أرقام)
      o.a = (Array.isArray(p.a) ? p.a : [p.a]).map(Number).filter((x) => isFinite(x) && x >= o.min && x <= o.max);
      if (!o.a.length) bad('الإجابة خارج مدى التدريج');
      o.tol = Math.abs(+p.tol || 0);
      break;
    }
    case 'point': {
      const r = ['xmin', 'xmax', 'ymin', 'ymax'].map((k) => +p[k]);
      if (r.some((x) => !isFinite(x)) || !(r[1] > r[0] && r[3] > r[2]) || r[1] - r[0] > 40 || r[3] - r[2] > 40) bad('حدود المستوى غير صالحة');
      [o.xmin, o.xmax, o.ymin, o.ymax] = r;
      o.n = Math.min(4, Math.max(1, Math.round(+p.n || 1)));
      o.fixed = (Array.isArray(p.fixed) ? p.fixed : []).slice(0, 6).map((f) => ({ x: +f.x, y: +f.y, l: String(f.l || '').slice(0, 6) }));
      o.names = (Array.isArray(p.names) ? p.names : []).slice(0, 4).map((x) => String(x).slice(0, 6));
      o.line = !!p.line; o.xlabel = sanitize(p.xlabel || ''); o.ylabel = sanitize(p.ylabel || '');
      const a = p.a || {};
      if (Array.isArray(a.pts) && a.pts.length === o.n) o.a = { pts: a.pts.map((q) => [+q[0], +q[1]]) };
      else if (isFinite(+a.slope) && a.slope !== null && a.slope !== '' && o.fixed[+a.through || 0]) o.a = { slope: +a.slope, through: +a.through || 0 };
      else if (isFinite(+a.m) && a.m !== null && a.m !== '') o.a = { m: +a.m, b: +a.b || 0 };
      else bad('حدّد مفتاح النقاط: pts أو slope أو m وb');
      break;
    }
    case 'order': {
      if (!Array.isArray(p.items) || p.items.length < 2 || p.items.length > 10) bad('أضف من 2 إلى 10 عناصر للترتيب');
      o.items = p.items.map((x) => sanitize(x)); o.dir = p.dir === 'v' ? 'v' : 'h';
      o.ends = Array.isArray(p.ends) ? p.ends.slice(0, 2).map((x) => sanitize(x)) : [];
      const a = (p.a || []).map(Number);
      if (a.length !== o.items.length || new Set(a).size !== a.length || a.some((x) => !(x >= 0 && x < o.items.length))) bad('مفتاح الترتيب غير صالح');
      if (a.every((x, i) => x === i)) bad('رتّب العناصر عشوائيًا في العرض (المفتاح يطابق الترتيب الظاهر)');
      o.a = a;
      break;
    }
    case 'classify': {
      if (!Array.isArray(p.items) || p.items.length < 2 || p.items.length > 16) bad('أضف من 2 إلى 16 عنصرًا للتصنيف');
      if (!Array.isArray(p.bins) || p.bins.length < 2 || p.bins.length > 5) bad('أضف من 2 إلى 5 مجموعات');
      o.items = p.items.map((x) => sanitize(x)); o.bins = p.bins.map((x) => sanitize(x));
      o.a = (p.a || []).map(Number);
      if (o.a.length !== o.items.length || o.a.some((x) => !(x >= 0 && x < o.bins.length))) bad('مفتاح التصنيف غير صالح');
      break;
    }
    case 'bars': {
      if (!Array.isArray(p.cats) || p.cats.length < 2 || p.cats.length > 8) bad('أضف من 2 إلى 8 أعمدة');
      o.cats = p.cats.map((x) => sanitize(x)); o.max = +p.max; o.step = +p.step || 1;
      if (!(o.max > 0 && o.step > 0 && o.max / o.step <= 100)) bad('مدى المحور غير صالح');
      o.ylabel = sanitize(p.ylabel || ''); o.xlabel = sanitize(p.xlabel || '');
      o.given = o.cats.map((_, i) => (Array.isArray(p.given) && p.given[i] !== null && p.given[i] !== undefined && isFinite(+p.given[i]) ? +p.given[i] : null));
      o.a = o.cats.map((_, i) => +((p.a || [])[i]));
      if (o.a.some((x) => !(x >= 0 && x <= o.max))) bad('قيم الأعمدة خارج المدى');
      o.tol = Math.abs(+p.tol || 0);
      // اختياري (نمط eTIMSS): يكتب الطالب اسم عمود ناقص وعنوانًا للتمثيل
      if (p.labelAt !== undefined && p.labelAt !== null) {
        o.labelAt = Math.round(+p.labelAt); if (!(o.labelAt >= 0 && o.labelAt < o.cats.length)) bad('رقم العمود الذي يُسمّى غير صالح');
        o.labelAcc = (p.labelAcc || []).map((x) => String(x).trim()).filter(Boolean).slice(0, 10); if (!o.labelAcc.length) bad('أضف الأسماء المقبولة للعمود');
        o.cats[o.labelAt] = '';
      }
      if (Array.isArray(p.titleAcc) && p.titleAcc.length) o.titleAcc = p.titleAcc.map((x) => String(x).trim()).filter(Boolean).slice(0, 10);
      break;
    }
    case 'hotspot': {
      const vb = String(p.vb || '').trim(); if (!/^0 0 \d{2,4} \d{2,4}$/.test(vb)) bad('أبعاد الصورة غير صالحة (vb مثل 0 0 400 300)');
      o.vb = vb; o.art = sanitize(p.art || '');
      if (!Array.isArray(p.spots) || p.spots.length < 2 || p.spots.length > 12) bad('أضف من 2 إلى 12 منطقة قابلة للضغط');
      o.spots = p.spots.map((x) => { const d = String(x.d || ''); if (!/^[MmLlHhVvCcSsQqTtAaZz0-9 ,.-]{3,2000}$/.test(d)) bad('مسار منطقة غير صالح'); return { d, l: String(x.l || '').slice(0, 40) }; });
      o.multi = !!p.multi;
      o.a = (Array.isArray(p.a) ? p.a : [p.a]).map(Number).filter((x) => x >= 0 && x < o.spots.length);
      if (!o.a.length || (!o.multi && o.a.length > 1)) bad('حدّد المنطقة الصحيحة');
      break;
    }
    case 'tiles': {
      o.gw = Math.round(+p.gw || 10); o.gh = Math.round(+p.gh || 8);
      if (!(o.gw >= 3 && o.gw <= 16 && o.gh >= 3 && o.gh <= 12)) bad('حجم الشبكة غير صالح');
      if (!Array.isArray(p.target) || p.target.length < 2 || p.target.length > 120) bad('حدّد خلايا الشكل المطلوب تغطيته');
      const seen = new Set();
      o.target = p.target.map((c) => { const x = Math.round(+c[0]), y = Math.round(+c[1]); if (!(x >= 0 && x < o.gw && y >= 0 && y < o.gh) || seen.has(x + ',' + y)) bad('خلية خارج الشبكة أو مكررة'); seen.add(x + ',' + y); return [x, y]; });
      if (!Array.isArray(p.tiles) || !p.tiles.length || p.tiles.length > 4) bad('أضف من 1 إلى 4 أنواع من البلاطات');
      o.tiles = p.tiles.map((t) => { const w = Math.round(+t.w), h = Math.round(+t.h), n = Math.round(+t.n); if (!(w >= 1 && w <= 4 && h >= 1 && h <= 4 && n >= 1 && n <= 40)) bad('بلاطة غير صالحة'); return { w, h, n, c: /^#[0-9a-f]{6}$/i.test(t.c || '') ? t.c : '' }; });
      o.unit = sanitize(p.unit || 'سم');
      if (!S.tilesCover(o, (p.sol || []))) bad('أضف حلًّا مرجعيًا (sol) يثبت أن التغطية ممكنة');
      break;
    }
    case 'experiment': {
      const MODELS = ['plant', 'dissolve', 'diffuse', 'shadow', 'magnet'];
      if (!MODELS.includes(p.lab)) bad('نوع التجربة غير معروف (lab)'); o.lab = p.lab;
      o.n = Math.round(+p.n || 2); if (!(o.n >= 2 && o.n <= 3)) bad('عدد الأحواض 2 أو 3');
      if (!Array.isArray(p.vars) || !p.vars.length || p.vars.length > 3) bad('أضف من 1 إلى 3 متغيرات');
      o.vars = p.vars.map((V) => { if (!/^[a-z]{2,10}$/.test(String(V.k || ''))) bad('اسم متغير غير صالح'); if (!Array.isArray(V.opts) || V.opts.length < 2 || V.opts.length > 5) bad('كل متغير يحتاج 2 إلى 5 قيم'); return { k: V.k, l: sanitize(V.l || V.k), u: sanitize(V.u || ''), opts: V.opts.map((x) => (typeof x === 'number' ? x : String(x).slice(0, 20))), def: V.def !== undefined ? V.def : V.opts[0] }; });
      const a = p.a || {}; if (!o.vars.some((V) => V.k === a.vary)) bad('حدّد المتغير المستقل (vary)');
      o.a = { vary: a.vary, ...(a.fix ? { fix: a.fix } : {}), ...(a.ran ? { ran: true } : {}) };
      o.days = Math.min(30, Math.max(3, Math.round(+p.days || 14)));
      break;
    }
    case 'shape': {
      o.gw = Math.round(+p.gw || 10); o.gh = Math.round(+p.gh || 8);
      if (!(o.gw >= 4 && o.gw <= 20 && o.gh >= 4 && o.gh <= 16)) bad('حجم الشبكة غير صالح');
      o.n = Math.round(+p.n || 3); if (!(o.n >= 3 && o.n <= 6)) bad('عدد الرؤوس من 3 إلى 6');
      const inGrid = (q) => Array.isArray(q) && q[0] >= 0 && q[0] <= o.gw && q[1] >= 0 && q[1] <= o.gh;
      o.start = Array.isArray(p.start) && p.start.length === o.n && p.start.every(inGrid) ? p.start.map((q) => [Math.round(+q[0]), Math.round(+q[1])]) : null;
      o.unit = sanitize(p.unit || 'سم');
      const c = p.a || {}, KIND = ['triangle', 'isosceles', 'right', 'rect', 'square', 'quad', 'any'];
      if (!KIND.includes(c.kind || 'any')) bad('نوع الشكل المطلوب غير معروف');
      o.a = { kind: c.kind || 'any' };
      for (const k of ['area', 'perim', 'base', 'height']) if (c[k] !== undefined && c[k] !== null && c[k] !== '') { o.a[k] = +c[k]; if (!(o.a[k] > 0)) bad('قيمة شرط الشكل غير صالحة'); }
      if (o.a.height !== undefined && o.a.base === undefined) bad('الارتفاع يحتاج طول القاعدة');
      break;
    }
    case 'circuit': {
      const KINDS = ['battery', 'bulb', 'resistor', 'switch', 'ammeter'];
      if (!Array.isArray(p.comps) || p.comps.length < 2 || p.comps.length > 10) bad('أضف من 2 إلى 10 عناصر للدائرة');
      const seen = new Set();
      o.comps = p.comps.map((c) => {
        if (!KINDS.includes(c.kind)) bad('نوع عنصر غير معروف');
        const id = String(c.id || ''); if (!/^[A-Za-z][\w-]{0,7}$/.test(id) || seen.has(id)) bad('معرّف عنصر غير صالح أو مكرر'); seen.add(id);
        const x = Math.min(100, Math.max(0, +c.x || 0)), y = Math.min(100, Math.max(0, +c.y || 0));
        const out = { id, kind: c.kind, x, y, l: String(c.l || id).slice(0, 12) };
        if (c.kind === 'battery') { out.V = +c.V; if (!(out.V > 0 && out.V <= 24)) bad('جهد البطارية غير صالح'); }
        if (c.kind === 'bulb' || c.kind === 'resistor') { out.R = +c.R; if (!(out.R > 0 && out.R <= 1000)) bad('مقاومة غير صالحة'); if (c.showR) out.showR = true; }
        if (c.kind === 'bulb' && c.Vn) out.Vn = +c.Vn;
        if (c.vert) out.vert = true;
        return out;
      });
      const conds = p.a && Array.isArray(p.a.conds) ? p.a.conds : [];
      if (!conds.length) bad('أضف شرطًا واحدًا على الأقل لهدف الدائرة');
      o.a = { conds: conds.slice(0, 6).map((c) => ({
        ...(c.sw ? { sw: Object.fromEntries(Object.entries(c.sw).filter(([k]) => seen.has(k)).map(([k, v]) => [k, +v ? 1 : 0])) } : {}),
        ...(Array.isArray(c.lit) ? { lit: c.lit.filter((k) => seen.has(k)) } : {}),
        ...(Array.isArray(c.dark) ? { dark: c.dark.filter((k) => seen.has(k)) } : {}),
        ...(c.i ? { i: Object.fromEntries(Object.entries(c.i).filter(([k, v]) => seen.has(k) && Array.isArray(v)).map(([k, v]) => [k, [+v[0], +v[1] || 0.05]])) } : {}),
        ...(c.allowShort ? { allowShort: true } : {}),
      })) };
      o.meters = !!p.meters; // إظهار قراءة الأميتر للطالب
      break;
    }
    case 'balance': {
      if (!Array.isArray(p.weights) || !p.weights.length || p.weights.length > 6) bad('أضف من 1 إلى 6 أنواع من الأثقال');
      o.weights = p.weights.map((w) => { const m = +w.m, n = Math.round(+w.n); if (!(m > 0 && n >= 1 && n <= 10)) bad('ثقل غير صالح'); return { m, n }; });
      o.unit = sanitize(p.unit || 'غ'); o.object = sanitize(p.object || '📦'); o.tilt = p.tilt !== false;
      o.showMass = !!p.showMass; o.objMass = +p.objMass || null;
      o.a = (Array.isArray(p.a) ? p.a : [p.a]).map(Number).filter((x) => x > 0);
      if (!o.a.length) bad('حدّد الكتلة المطلوبة');
      if (o.tilt && !(o.objMass > 0)) o.objMass = o.a[0];
      o.tol = Math.abs(+p.tol || 0);
      break;
    }
  }
  return o;
}
function insertQuestion(d, published) {
  const data = { ...d };
  delete data.journey; delete data.domain;
  const info = q('INSERT INTO questions(journey,domain,data,published,version,updated_at) VALUES(?,?,?,?,1,?)')
    .run(d.journey, d.domain, JSON.stringify(data), published ? 1 : 0, now());
  return Number(info.lastInsertRowid);
}

// ======================= المحاولات =======================
const loadAttempt = (r) => r && ({ ...r, snapshot: JSON.parse(r.snapshot), answers: JSON.parse(r.answers), scores: JSON.parse(r.scores) });
const getAttempt = (id) => loadAttempt(q('SELECT * FROM attempts WHERE id=?').get(id));
const userAttempts = (uid, j, st) => q('SELECT * FROM attempts WHERE user_id=? AND journey=? AND stage=? ORDER BY started_at').all(uid, j, st).map(loadAttempt);
function saveAttempt(a) {
  q('UPDATE attempts SET deadline=?, submitted_at=?, status=?, answers=?, scores=?, total=?, max=?, percent=?, passed=?, graded_at=?, submit_reason=? WHERE id=?')
    .run(a.deadline, a.submitted_at, a.status, JSON.stringify(a.answers), JSON.stringify(a.scores), a.total, a.max, a.percent,
      a.passed == null ? null : a.passed ? 1 : 0, a.graded_at, a.submit_reason || null, a.id);
}
const boardHasContent = (b) => !!(b && ((Array.isArray(b.objects) && b.objects.length) || b.bg));
// الرسم بالقلم فوق أشكال السؤال: { [رقم الشكل]: [{c, w, p:[x,y,...]}] } بإحداثيات نسبية 0..1
const inkHas = (ink) => !!(ink && typeof ink === 'object' && Object.values(ink).some((a) => Array.isArray(a) && a.some((x) => x && Array.isArray(x.p) && x.p.length >= 2)));
function cleanInk(ink) {
  if (!ink || typeof ink !== 'object' || Array.isArray(ink)) return null;
  const out = {};
  for (const [k, arr] of Object.entries(ink).slice(0, 20)) {
    if (!/^\d{1,2}$/.test(k) || !Array.isArray(arr)) continue;
    const list = [];
    for (const x of arr.slice(0, 300)) {
      if (!x || !Array.isArray(x.p) || typeof x.c !== 'string' || !/^#[0-9a-f]{6}$/i.test(x.c)) continue;
      const p = x.p.slice(0, 3000).map(Number);
      if (p.length < 2 || p.length % 2 || p.some((v) => !(v >= 0 && v <= 1))) continue;
      list.push({ c: x.c, w: Math.min(20, Math.max(1, +x.w || 4)), p });
    }
    if (list.length) out[k] = list;
  }
  return Object.keys(out).length ? out : null;
}
const hasDrawing = (ans) => boardHasContent(ans.board) || inkHas(ans.ink);

/** تصحيح آلي لكل الأجزاء؛ الأجزاء اليدوية (أو الإجابات القصيرة غير المطابقة) تبقى بانتظار المصحح */
function autoGrade(a) {
  const teacherEssay = a.stage === 'khanjar';
  for (const qq of a.snapshot) {
    const ans = a.answers[qq.id] || {};
    const sc = a.scores[qq.id] || { parts: {} };
    qq.parts.forEach((p, i) => {
      if (sc.parts[i] && sc.parts[i].auto === false) return; // درجة يدوية معتمدة
      if (teacherEssay && sc.parts[i] && sc.parts[i].kw) return; // درجة سابقة لا تُمس
      let r = S.gradePart(p, (ans.parts || {})[i], { boardHasContent: hasDrawing(ans) });
      // المرحلة الثالثة: الأسئلة الموضوعية يصححها البرنامج، والمقالية (فسّر/اشرح) يصححها المعلم دائمًا (يرى الدرجة المقترحة فقط)
      if (teacherEssay && r.kw) r = { pending: true, max: r.max };
      if (r.pending) sc.parts[i] = { pending: true, review: !!r.review, max: r.max };
      else sc.parts[i] = { points: r.points, max: r.max, auto: true, ...(r.kw ? { kw: true } : {}) };
    });
    a.scores[qq.id] = sc;
  }
}
/** إعدادات المحاولة: من المرحلة الرسمية، أو من اختبار المعلم إن كانت منه */
function cfgFor(a) {
  if (a.stage !== 'custom') return getStage(a.journey, a.stage);
  const t = a.test_id ? q('SELECT * FROM tests WHERE id=?').get(a.test_id) : null, c = t ? JSON.parse(t.cfg) : {};
  return { openAt: c.openAt || null, closeAt: c.closeAt || null, durationMin: +c.durationMin || 0, passPercent: c.passPercent ?? 60, maxAttempts: c.maxAttempts || 1, count: (c.qids || []).length, feedbackMode: c.feedbackMode || 'immediate', feedbackAt: null, title: t ? t.title : 'اختبار المعلم' };
}
function recompute(a) {
  const cfg = cfgFor(a);
  let total = 0, max = 0, pending = false, pendMax = 0;
  for (const qq of a.snapshot) {
    const sc = a.scores[qq.id] || { parts: {} };
    let qt = 0;
    qq.parts.forEach((p, i) => {
      max += +p.pts || 1;
      const s = sc.parts[i];
      if (!s || s.pending) { pending = true; pendMax += +p.pts || 1; } else { total += +s.points || 0; qt += +s.points || 0; }
    });
    sc.points = Math.round(qt * 100) / 100;
    a.scores[qq.id] = sc;
  }
  a.total = Math.round(total * 100) / 100; a.max = max;
  a.percent = max > 0 ? Math.round((total / max) * 10000) / 100 : 0;
  if (pending) {
    // حسم مبكر: إذا كانت النتيجة محسومة رياضيًا قبل تصحيح الأجزاء المتبقية تُعرف فورًا (لا يتغير حد النجاح ولا طريقة الحساب)
    // ناجح: الدرجة الحالية وحدها تبلغ الحد. لم يبلغ: حتى الدرجة الكاملة للأجزاء المتبقية لا تكفي.
    const best = max > 0 ? Math.round(((total + pendMax) / max) * 10000) / 100 : 0;
    a.status = 'pending_grading';
    a.passed = a.percent >= +cfg.passPercent ? true : best < +cfg.passPercent ? false : null;
    a.graded_at = a.passed === true ? a.graded_at || now() : null;
  }
  else { a.status = 'graded'; a.passed = a.percent >= +cfg.passPercent; a.graded_at = a.graded_at || now(); }
}
function finalize(a, at, reason) {
  if (a.status !== 'in_progress') return a;
  a.submitted_at = a.deadline != null ? Math.min(at, a.deadline) : at;
  a.submit_reason = reason;
  autoGrade(a); recompute(a); saveAttempt(a);
  return a;
}
function sweepExpired() {
  const t = now();
  for (const r of q("SELECT * FROM attempts WHERE status='in_progress' AND deadline IS NOT NULL AND deadline < ?").all(t)) {
    const a = loadAttempt(r), cfg = cfgFor(a);
    finalize(a, t, cfg.closeAt && a.deadline >= cfg.closeAt ? 'closed' : 'timeout');
  }
}
setInterval(() => { try { sweepExpired(); } catch (e) { console.error(e); } }, 15000).unref();
/** عند التشغيل: المحاولات المنتظرة للمصحح تُعاد بالقواعد الحالية (تصحيح «فسّر» الواثق بالكلمات المفتاحية، والحسم المبكر).
 *  الدرجات اليدوية المعتمدة لا تُمس، وحد النجاح كما هو. */
function regradePending() {
  let n = 0;
  for (const r of q("SELECT * FROM attempts WHERE status='pending_grading'").all()) {
    const sig = (x) => JSON.stringify([x.status, x.passed == null ? null : !!x.passed, x.total]), a = loadAttempt(r), before = sig(a);
    autoGrade(a); recompute(a);
    if (sig(a) !== before) { saveAttempt(a); n++; }
  }
  if (n) console.log('أُعيد تقييم المحاولات المنتظرة للتصحيح:', n);
}
try { regradePending(); } catch (e) { console.error(e); }

function isReleased(a, cfg) {
  if (!a || a.status === 'in_progress') return false;
  if (cfg.feedbackMode === 'immediate') return true;
  if (cfg.feedbackMode === 'at_time') return cfg.feedbackAt != null && now() >= cfg.feedbackAt;
  return cfg.closeAt != null && now() >= cfg.closeAt;
}
const releaseTime = (cfg) => (cfg.feedbackMode === 'immediate' ? null : cfg.feedbackMode === 'at_time' ? cfg.feedbackAt : cfg.closeAt);

// ======================= سحب الأسئلة =======================
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
/** يسحب أسئلة المرحلة مع تفضيل ما لم يره الطالب:
 *  - القلعة (من مجال المسار) والسفينة (كل المجالات): أسئلة موضوعية فقط يصححها البرنامج.
 *  - الخنجر: اختبار شامل — نحو ربع الأسئلة مقالية (يصححها المعلم) والباقي موضوعي بأنواع متنوعة، موزّعة على المجالات.
 *  إن لم يكفِ نوع في بنك صغير يُكمَل العدد من النوع الآخر حتى لا ينقص الاختبار. */
const ESSAY_SHARE = 0.25;
const isObjective = (d) => (d.parts || []).length > 0 && d.parts.every((p) => AUTO_TYPES.includes(p.type));
const KIND = { choice: 'pick', tf: 'pick', multi: 'multi', num: 'write', nums: 'write', cloze: 'write', match: 'match', grid: 'match', order: 'drag', classify: 'drag' };
const kindOf = (d) => (d.parts.length > 1 ? 'hybrid' : KIND[d.parts[0].type] || 'sim');
/** يرتّب القائمة بالتناوب بين مجموعاتها (يحفظ الترتيب داخل كل مجموعة) */
function interleave(list, keyFn) {
  const g = {};
  for (const x of list) (g[keyFn(x)] = g[keyFn(x)] || []).push(x);
  const ks = shuffle(Object.keys(g)), out = [];
  while (out.length < list.length) for (const k of ks) if (g[k].length) out.push(g[k].shift());
  return out;
}
/** يختار n سؤالًا موزّعة على المجالات بالتناوب؛ الجديد على الطالب أولًا، وتنويع أنواع الأسئلة داخل كل مجال */
function spread(list, n) {
  const byDom = {};
  for (const x of list) (byDom[x.d.domain] = byDom[x.d.domain] || []).push(x);
  for (const k of Object.keys(byDom)) {
    const kf = (x) => (isObjective(x.d) ? kindOf(x.d) : 'essay');
    byDom[k] = interleave(shuffle(byDom[k].filter((x) => !x.seen)), kf).concat(interleave(shuffle(byDom[k].filter((x) => x.seen)), kf));
  }
  const doms = shuffle(Object.keys(byDom)), out = [];
  while (out.length < n && doms.some((d) => byDom[d].length)) for (const d of doms) if (byDom[d].length && out.length < n) out.push(byDom[d].shift());
  return out;
}
function drawQuestions(u, j, stage, track, count) {
  const rows = stage === 'castle'
    ? q('SELECT * FROM questions WHERE journey=? AND domain=? AND published=1').all(j, track)
    : q('SELECT * FROM questions WHERE journey=? AND published=1').all(j);
  const seen = new Set();
  for (const r of q('SELECT snapshot FROM attempts WHERE user_id=? AND journey=?').all(u.id, j)) for (const x of JSON.parse(r.snapshot)) seen.add(x.id);
  const all = rows.map((r) => ({ d: rowToQuestion(r), seen: seen.has(r.id) }));
  const obj = all.filter((x) => isObjective(x.d)), essay = all.filter((x) => !isObjective(x.d));
  let picked;
  if (stage === 'khanjar') {
    const nE = Math.min(essay.length, Math.max(count - obj.length, Math.round(count * ESSAY_SHARE)));
    picked = spread(essay, nE).concat(spread(obj, count - nE));
  } else {
    picked = spread(obj, count);
    if (picked.length < count) picked = picked.concat(spread(essay, count - picked.length));
  }
  return shuffle(picked).map((x) => ({ ...x.d, issues: undefined, published: undefined }));
}

// ======================= حالة الرحلة =======================
const PREREQ = { castle: null, ship: 'castle', khanjar: 'ship' };
/** ناجح: محاولة مصححة ناجحة، أو محاولة نجاحها محسوم وإن بقيت فيها أجزاء بانتظار المصحح */
const isPass = (a) => (a.status === 'graded' || a.status === 'pending_grading') && !!a.passed;
const passedAttempt = (uid, j, st) => userAttempts(uid, j, st).filter(isPass).sort((x, y) => x.graded_at - y.graded_at)[0] || null;
const bestGraded = (atts) => atts.filter((a) => a.status === 'graded').sort((x, y) => y.percent - x.percent || x.submitted_at - y.submitted_at)[0] || null;

function attemptSummary(a, cfg) {
  const rel = isReleased(a, cfg), shown = rel && a.status === 'graded';
  return { id: a.id, status: a.status, track: a.track, startedAt: a.started_at, submittedAt: a.submitted_at, deadline: a.deadline, released: rel, releaseAt: releaseTime(cfg), percent: shown ? a.percent : null, total: shown ? a.total : null, max: a.max, passed: shown ? !!a.passed : null, decided: rel && a.status === 'pending_grading' && a.passed != null ? !!a.passed : null };
}

function stageStatus(u, j, key) {
  const cfg = getStage(j, key), t = now();
  const atts = userAttempts(u.id, j, key);
  const inProgress = atts.find((a) => a.status === 'in_progress');
  const passed = atts.filter(isPass).sort((x, y) => x.graded_at - y.graded_at)[0];
  const pending = atts.some((a) => a.status === 'pending_grading');
  const prereqOk = !PREREQ[key] || !!passedAttempt(u.id, j, PREREQ[key]);
  const out = {
    key, name: S.STAGES[key].name, openAt: cfg.openAt, closeAt: cfg.closeAt, durationMin: cfg.durationMin, passPercent: cfg.passPercent,
    maxAttempts: cfg.maxAttempts, count: cfg.count, used: atts.length, inProgressId: inProgress ? inProgress.id : null,
    canStart: false, state: 'locked', reason: null, attempts: atts.map((a) => attemptSummary(a, cfg)),
  };
  if (passed) { out.state = isReleased(passed, cfg) ? 'completed' : 'awaiting_release'; out.releaseAt = releaseTime(cfg); return out; }
  if (!prereqOk) { out.reason = 'prereq'; return out; }
  if (inProgress) { out.state = 'current'; return out; }
  if (cfg.openAt && t < cfg.openAt) { out.reason = 'not_open'; return out; }
  if (cfg.closeAt && t >= cfg.closeAt) { out.state = atts.length ? 'failed' : 'locked'; out.reason = 'closed'; return out; }
  // محاولة سابقة بانتظار التصحيح لا تمنع محاولة جديدة: يفوز الطالب في البوابة فيأخذ المفتاح ويبدأ (ما دامت له محاولات)
  out.pendingGrading = pending;
  if (atts.length >= cfg.maxAttempts) { out.state = 'failed'; out.reason = 'no_attempts'; return out; }
  if (key === 'castle' && !userTracks(u)[j]) { out.state = 'current'; out.reason = 'need_track'; return out; }
  out.state = 'current'; out.canStart = true;
  return out;
}

function journeyState(u, j) {
  const settings = getSettings();
  const st = { castle: stageStatus(u, j, 'castle'), ship: stageStatus(u, j, 'ship'), khanjar: stageStatus(u, j, 'khanjar') };
  const track = userTracks(u)[j] || null;
  const out = { key: j, ...S.JOURNEYS[j], track, trackName: track ? S.JOURNEYS[j].tracks[track] : null, stages: st, license: null, badge: null, final: null };
  const cp = passedAttempt(u.id, j, 'castle');
  if (cp && st.castle.state === 'completed') out.license = { name: u.name, journey: j, journeyName: S.JOURNEYS[j].name, subjectName: S.JOURNEYS[j].subjectName, track: cp.track, trackName: S.JOURNEYS[j].tracks[cp.track], grade: u.grade, school: u.school || settings.schoolName, percent: cp.percent, date: cp.graded_at, phrase: settings.licensePhrase };
  const kBest = bestGraded(userAttempts(u.id, j, 'khanjar'));
  if (kBest && isReleased(kBest, getStage(j, 'khanjar'))) {
    out.final = { percent: kBest.percent, total: kBest.total, max: kBest.max, passed: !!kBest.passed, rank: null, rankPublished: false };
    if (kBest.passed) out.badge = { name: u.name, journey: j, journeyName: S.JOURNEYS[j].name, subjectName: S.JOURNEYS[j].subjectName, grade: u.grade, school: u.school || settings.schoolName, date: kBest.graded_at, percent: kBest.percent };
    if (settings.leaderboardPublished && settings.rankingApproved) {
      const lb = leaderboard(j);
      const me = lb.rows.find((r) => r.id === u.id);
      out.final.rank = me ? me.finalRank : null; out.final.rankPublished = true;
    }
  }
  return out;
}

function journeysFor(user) {
  sweepExpired();
  const u = getUser(user.id);
  const keys = S.journeysForGrade(u.grade);
  return { user: publicUser(u), serverNow: now(), journeys: Object.fromEntries(keys.map((j) => [j, journeyState(u, j)])), collection: battleCollection(u) };
}
// الوحوش التي هزمها الطالب: محاولة مصحّحة ناجحة نُشرت نتيجتها (لا تُكشف النتيجة قبل موعد نشرها)
function battleCollection(u) {
  const out = {};
  for (const r of q("SELECT id, journey, stage, test_id, battle, graded_at, status, submitted_at FROM attempts WHERE user_id=? AND status='graded' AND passed=1 AND battle IS NOT NULL ORDER BY graded_at").all(u.id)) {
    const b = parseBattle(r.battle);
    if (!b || out[b.monster] || !isReleased(r, cfgFor(r))) continue;
    out[b.monster] = { monster: b.monster, hero: b.hero, journey: r.journey, journeyName: S.JOURNEYS[r.journey].name, stage: r.stage, stageName: (S.STAGES[r.stage] || {}).name || 'اختبار المعلم', at: r.graded_at, attempt: r.id };
  }
  return Object.values(out);
}

// ======================= الترتيب =======================
function rankRows(rows, key, tieKey) {
  const sorted = rows.filter((r) => r[key] != null).sort((a, b) => b[key] - a[key] || (tieKey ? (a[tieKey] ?? Infinity) - (b[tieKey] ?? Infinity) : 0));
  let rank = 0, prev = null;
  sorted.forEach((r, i) => { const same = prev && prev[key] === r[key] && (!tieKey || prev[tieKey] === r[tieKey]); rank = same ? rank : i + 1; r._rank = rank; prev = r; });
  return sorted;
}
function leaderboard(j) {
  sweepExpired();
  const settings = getSettings(), J = S.JOURNEYS[j];
  const students = q(`SELECT * FROM users WHERE role='student' AND ${NOGUEST} AND grade=? ORDER BY name`).all(J.grade);
  const rows = students.map((u) => {
    const tr = userTracks(u)[j];
    const r = { id: u.id, name: u.name, grade: u.grade, section: u.section, school: u.school || '', track: tr || null, trackName: tr ? J.tracks[tr] : '—' };
    for (const st of STAGE_KEYS) {
      const atts = userAttempts(u.id, j, st), best = bestGraded(atts);
      r[st] = best ? best.percent : null;
      r[st + 'Pending'] = atts.some((a) => a.status === 'pending_grading');
      r[st + 'InProgress'] = atts.some((a) => a.status === 'in_progress');
      if (st === 'khanjar' && best) { r.finalSubmittedAt = best.submitted_at; r.finalDuration = best.submitted_at - best.started_at; }
    }
    r.final = r.khanjar;
    return r;
  });
  const tieKey = settings.tieBreak === 'earlier_submit' ? 'finalSubmittedAt' : settings.tieBreak === 'shorter_time' ? 'finalDuration' : null;
  rankRows(rows, 'final', tieKey).forEach((r) => { r.finalRank = r._rank; delete r._rank; });
  for (const tr of Object.keys(J.tracks)) rankRows(rows.filter((r) => r.track === tr), 'castle', null).forEach((r) => { r.castleRank = r._rank; delete r._rank; });
  const pendingFinal = rows.some((r) => r.khanjarPending);
  return { journey: j, rows, pendingFinal, approved: settings.rankingApproved && !pendingFinal, settings };
}
function shortName(name) {
  const parts = String(name).trim().split(/\s+/);
  return parts.length < 2 ? parts[0] || '' : parts[0] + ' ' + parts[parts.length - 1][0] + '.';
}

// ======================= عرض المحاولة =======================
/** يحذف مفاتيح الإجابة من الجزء قبل إرساله للطالب */
function stripPart(p) {
  const o = { ...p };
  delete o.a; delete o.acc; delete o.model; delete o.keys; delete o.tol; delete o.labelAcc; delete o.titleAcc;
  if (o.rows && (p.type === 'match' || p.type === 'nums')) o.rows = p.rows.map((r) => ({ l: r.l }));
  if (p.type === 'cloze' && Array.isArray(p.slots)) o.slots = p.slots.map((x) => (x.t === 'sel' ? { t: 'sel', opts: x.opts } : { t: x.t, w: x.w }));
  return o;
}
// ======================= الأسئلة بالإنجليزية =======================
// ترجمات محفوظة في content/en/<رحلة>.json ومفتاحها بصمة السؤال العربي؛ تُعرض عند طلب الواجهة الإنجليزية.
// المفاتيح والتصحيح لا يتغيران. السؤال الذي يعدّله المدير تتغير بصمته فيعود عربيًا حتى تُترجم نسخته الجديدة.
const { AsyncLocalStorage } = require('node:async_hooks');
const REQ = new AsyncLocalStorage();
const qfp = (d) => crypto.createHash('sha1').update(JSON.stringify([d.stem || '', (d.parts || []).map((p) => (p.type === 'cloze' ? [p.type, p.q || '', p.text || ''] : [p.type, p.q || '', p.opts || [], (p.rows || []).map((r) => (typeof r === 'string' ? r : r.l))]))])).digest('hex').slice(0, 14);
const EN = new Map();
function loadEn() {
  EN.clear();
  const dir = path.join(CONTENT_DIR, 'en');
  if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.json')) { try { for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')))) EN.set(k, v); } catch (e) { console.error('ترجمة تالفة', f, e.message); } }
}
loadEn();
function trQ(d) {
  const st = REQ.getStore();
  if (!st || st.lang !== 'en' || !d) return d;
  const t = EN.get(qfp(d));
  if (!t) return d;
  const o = { ...d, lang: 'en' };
  for (const k of ['stem', 'fig', 'explanation', 'topic']) if (t[k] != null) o[k] = t[k];
  o.parts = (d.parts || []).map((p, i) => {
    const tp = (t.parts || {})[i]; if (!tp) return p;
    const n = { ...p };
    for (const k of ['q', 'label', 'unit', 'model', 'xlabel', 'ylabel', 'object', 'text']) if (tp[k] != null) n[k] = tp[k];
    if (tp.slots && p.slots) n.slots = p.slots.map((x, j) => (tp.slots[j] && tp.slots[j].opts && x.opts ? { ...x, opts: x.opts.map((y, k) => (tp.slots[j].opts[k] != null ? tp.slots[j].opts[k] : y)) } : x));
    for (const k of ['items', 'bins', 'cats', 'ends']) if (tp[k] && p[k]) n[k] = p[k].map((x, j) => (tp[k][j] != null ? tp[k][j] : x));
    if (tp.comps && p.comps) n.comps = p.comps.map((c, j) => (tp.comps[j] != null ? { ...c, l: tp.comps[j] } : c));
    if (tp.opts && p.opts) n.opts = p.opts.map((x, j) => (tp.opts[j] != null ? tp.opts[j] : x));
    if (tp.cols && p.cols) n.cols = p.cols.map((x, j) => (tp.cols[j] != null ? tp.cols[j] : x));
    if (tp.rows && p.rows) n.rows = p.rows.map((r, j) => (tp.rows[j] == null ? r : typeof r === 'string' ? tp.rows[j] : { ...r, l: tp.rows[j] }));
    if (tp.marks && p.marks) n.marks = p.marks.map((m, j) => (tp.marks[j] == null ? m : { ...m, l: tp.marks[j] }));
    return n;
  });
  return o;
}

function viewQuestion(qq, reveal) {
  qq = trQ(qq);
  const base = { id: qq.id, ...(qq.lang ? { lang: qq.lang } : {}), stem: qq.stem, fig: qq.fig, domain: qq.domain, cog: qq.cog, page: qq.page, points: S.questionPoints(qq), ...(qq.figVideo && (reveal || qq.figVideo.during) ? { figVideo: qq.figVideo.url } : {}) };
  if (!reveal) return { ...base, parts: qq.parts.map(stripPart) };
  return { ...base, parts: qq.parts, explanation: qq.explanation, cog: qq.cog, diff: qq.diff, topic: qq.topic, video: qq.video };
}

// ======================= فيديوهات المراجعة لكل مجال =======================
function getVideos(j) {
  const r = q('SELECT value FROM settings WHERE key=?').get('videos:' + j);
  return r ? JSON.parse(r.value) : {};
}
function attemptView(a, viewer) {
  const cfg = cfgFor(a), staff = viewer.role !== 'student', released = isReleased(a, cfg), reveal = staff || released;
  const owner = getUser(a.user_id), J = S.JOURNEYS[a.journey];
  const file = q('SELECT 1 FROM files WHERE slot=?').get(a.journey);
  const out = {
    id: a.id, journey: a.journey, journeyName: J.name, grade: J.grade, subject: J.subject, stage: a.stage, stageName: a.stage === 'custom' ? cfgFor(a).title : S.STAGES[a.stage].name,
    track: a.track, trackName: a.track ? J.tracks[a.track] : null, status: a.status, startedAt: a.started_at, deadline: a.deadline,
    submittedAt: a.submitted_at, submitReason: a.submit_reason, serverNow: now(), released, releaseAt: releaseTime(cfg), passPercent: cfg.passPercent,
    fileUrl: file ? '/api/files/' + a.journey : null,
    student: { id: owner.id, name: owner.name, grade: owner.grade, section: owner.section, school: owner.school },
    questions: a.snapshot.map((qq) => viewQuestion(qq, reveal)), answers: a.answers, result: null, battle: parseBattle(a.battle),
  };
  if (a.status === 'pending_grading') out.result = { pending: true, ...(reveal ? { scores: a.scores } : {}), ...(reveal && a.passed != null ? { decided: true, passed: !!a.passed, total: a.total, max: a.max, percent: a.percent } : {}) };
  if (reveal && a.status === 'graded') out.result = { total: a.total, max: a.max, percent: a.percent, passed: !!a.passed, scores: a.scores };
  return out;
}

// ======================= HTTP =======================
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
function fail(status, msg) { throw new HttpError(status, msg); }
function send(res, status, body, headers = {}) {
  const isObj = typeof body === 'object' && !Buffer.isBuffer(body);
  res.writeHead(status, { 'Content-Type': isObj ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(isObj ? JSON.stringify(body) : body);
}
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new HttpError(413, 'حجم الطلب أكبر من المسموح')); req.destroy(); return; } chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
async function readJson(req, limit = 8 * 1024 * 1024) {
  const buf = await readBody(req, limit);
  if (!buf.length) return {};
  try { return JSON.parse(buf.toString('utf8')); } catch { fail(400, 'صيغة البيانات غير صحيحة'); }
}
function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) { const i = part.indexOf('='); if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); }
  return out;
}
function currentUser(req) {
  const token = parseCookies(req).sid;
  if (!token) return null;
  const s = q('SELECT * FROM sessions WHERE token=?').get(token);
  return s && s.expires >= now() ? getUser(s.user_id) || null : null;
}
const loginFails = new Map();
function rateLimited(ip) {
  const e = loginFails.get(ip);
  if (!e) return false;
  if (now() - e.first > 10 * 60 * 1000) { loginFails.delete(ip); return false; }
  return e.count >= 10;
}

const routes = [];
const route = (method, pattern, roles, handler) => {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
  routes.push({ method, re, keys, roles, handler });
};
const STAFF = ['admin', 'grader', 'supervisor', 'school'], ALL = ['student', 'admin', 'grader', 'supervisor', 'school'];
const REPORTERS = ['admin', 'supervisor', 'school']; // من يرى التقارير والترتيب (المدرسة: طلبتها فقط)
const needJourney = (j) => { if (!S.JOURNEYS[j]) fail(404, 'رحلة غير معروفة'); return j; };

// أرقام صفحة الدخول (تُحسب مرة كل 10 دقائق)
let pubStats = null, pubStatsAt = 0;
function publicStats() {
  if (pubStats && now() - pubStatsAt < 600e3) return pubStats;
  const act = S.ACTIVE;
  pubStats = { questions: q(`SELECT COUNT(*) n FROM questions WHERE published=1 AND journey IN (${act.map(() => '?').join(',')})`).get(...act).n, lessons: 15 };
  pubStatsAt = now(); return pubStats;
}
route('GET', '/api/public/info', null, () => {
  const s = getSettings();
  return { competitionName: s.competitionName, schoolName: s.schoolName, licensePhrase: s.licensePhrase, godot: fs.existsSync(path.join(PUBLIC_DIR, 'godot', 'index.html')), serverNow: now(), journeys: S.JOURNEYS, stats: publicStats() };
});

route('POST', '/api/login', null, async (req, res) => {
  const ip = req.socket.remoteAddress;
  if (rateLimited(ip)) fail(429, 'محاولات كثيرة. انتظر عشر دقائق ثم حاول مجددًا.');
  const { username, password } = await readJson(req);
  const u = q('SELECT * FROM users WHERE username=?').get(String(username || '').trim());
  if (!u || !verifyPass(password || '', u.pass)) {
    const e = loginFails.get(ip) || { count: 0, first: now() }; e.count++; loginFails.set(ip, e);
    fail(401, 'اسم المستخدم أو كلمة المرور غير صحيحة');
  }
  loginFails.delete(ip);
  return startSession(req, res, u);
});
function startSession(req, res, u) {
  const token = crypto.randomBytes(32).toString('hex');
  q('INSERT INTO sessions(token,user_id,expires) VALUES(?,?,?)').run(token, u.id, now() + SESSION_DAYS * 864e5);
  q('DELETE FROM sessions WHERE expires < ?').run(now());
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `sid=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}${secure}`);
  return { user: publicUser(u) };
}
// ---------- الدخول السريع: رمز المدرسة ثم الشعبة ثم اسم الطالب ثم رمزه ----------
// أسماء الطلبة لا تظهر إلا لمن يعرف رمز المدرسة، ومحاولات الرموز الخاطئة محدودة كما في الدخول العادي.
const schoolCodes = () => { const r = q('SELECT value FROM settings WHERE key=?').get('schoolCodes'); return r ? JSON.parse(r.value) : {}; };
function quickCheck(req, school, code) {
  const ip = req.socket.remoteAddress;
  if (rateLimited(ip)) fail(429, 'محاولات كثيرة. انتظر عشر دقائق ثم حاول مجددًا.');
  const c = schoolCodes()[String(school || '')];
  if (!c || String(code || '').trim().toUpperCase() !== c) { const e = loginFails.get(ip) || { count: 0, first: now() }; e.count++; loginFails.set(ip, e); fail(401, 'رمز المدرسة غير صحيح'); }
}
route('GET', '/api/quick/schools', null, () => ({ schools: Object.keys(schoolCodes()).sort((a, b) => a.localeCompare(b, 'ar')) }));
route('POST', '/api/quick/school', null, async (req) => {
  const { school, code } = await readJson(req);
  quickCheck(req, school, code);
  const groups = {};
  for (const u of q("SELECT id, name, section FROM users WHERE role='student' AND school=? ORDER BY section, name").all(school)) (groups[u.section || 'بدون شعبة'] = groups[u.section || 'بدون شعبة'] || []).push({ id: u.id, name: u.name });
  return { sections: Object.entries(groups).map(([section, students]) => ({ section, students })) };
});
route('POST', '/api/quick/login', null, async (req, res) => {
  const { school, code, id, pass } = await readJson(req);
  quickCheck(req, school, code);
  const ip = req.socket.remoteAddress, u = q("SELECT * FROM users WHERE id=? AND role='student' AND school=?").get(+id, String(school));
  if (!u || !verifyPass(String(pass || ''), u.pass)) { const e = loginFails.get(ip) || { count: 0, first: now() }; e.count++; loginFails.set(ip, e); fail(401, 'رمز الطالب غير صحيح'); }
  loginFails.delete(ip);
  return startSession(req, res, u);
});
route('GET', '/api/admin/school-codes', ['admin'], () => ({ schools: q("SELECT school, COUNT(*) n FROM users WHERE role='student' AND school IS NOT NULL AND school != '' GROUP BY school ORDER BY school").all().map((r) => ({ school: r.school, n: r.n })), codes: schoolCodes() }));
route('PUT', '/api/admin/school-codes', ['admin'], async (req) => {
  const { codes } = await readJson(req), out = {};
  for (const [k, v] of Object.entries(codes || {})) { const c = String(v || '').trim().toUpperCase(); if (!c) continue; if (!/^[A-Z0-9]{4,12}$/.test(c)) fail(400, `رمز «${k}» يجب أن يكون من 4 إلى 12 حرفًا لاتينيًا أو رقمًا`); out[String(k).slice(0, 200)] = c; }
  setSetting('schoolCodes', out);
  return { codes: out };
});
// ---------- دخول الزائر: حساب مؤقت للتدريب والاختبار المحاكي فقط، يُحذف بعد 24 ساعة ولا يظهر في التقارير ----------
const guestHits = new Map();
route('POST', '/api/guest', null, async (req, res) => {
  const ip = req.socket.remoteAddress, t = now(), e = guestHits.get(ip);
  if (e && t - e.first < 3600e3) { if (++e.count > 30) fail(429, 'محاولات كثيرة. حاول بعد قليل.'); } else guestHits.set(ip, { count: 1, first: t });
  const { grade } = await readJson(req);
  if (!['4', '8'].includes(String(grade))) fail(400, 'اختر الصف');
  const id = createUser({ username: 'guest_' + crypto.randomBytes(6).toString('hex'), password: crypto.randomBytes(16).toString('hex'), role: 'student', name: 'زائر', grade: String(grade) });
  return startSession(req, res, getUser(id));
});
// المعاينة كطالب: يحتفظ الخادم بجلسة الطاقم في كعكة منفصلة، ويفتح جلسة زائر للصف المختار، ثم يعيدها عند إنهاء المعاينة
route('POST', '/api/preview/start', ['admin', 'grader', 'supervisor', 'school'], async (req, res, ctx) => {
  const { grade } = await readJson(req);
  if (!['4', '8'].includes(String(grade))) fail(400, 'اختر الصف');
  const staffSid = parseCookies(req).sid;
  const id = createUser({ username: 'guest_' + crypto.randomBytes(6).toString('hex'), password: crypto.randomBytes(16).toString('hex'), role: 'student', name: 'معاينة: ' + ctx.user.name, grade: String(grade) });
  const out = startSession(req, res, getUser(id));
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  res.setHeader('Set-Cookie', [res.getHeader('Set-Cookie'), `sid_staff=${staffSid}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}${secure}`]);
  return { ...out, user: { ...out.user, preview: true } };
});
route('POST', '/api/preview/end', null, (req, res) => {
  const c = parseCookies(req), staff = c.sid_staff && q('SELECT * FROM sessions WHERE token=?').get(c.sid_staff);
  if (c.sid) { const s0 = q('SELECT user_id FROM sessions WHERE token=?').get(c.sid); const u0 = s0 && getUser(s0.user_id); if (u0 && isGuest(u0)) { q('DELETE FROM sessions WHERE token=?').run(c.sid); q('DELETE FROM practice_log WHERE user_id=?').run(u0.id); q('DELETE FROM users WHERE id=?').run(u0.id); } }
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  if (!staff || staff.expires < now()) { res.setHeader('Set-Cookie', [`sid=; Path=/; Max-Age=0`, `sid_staff=; Path=/; Max-Age=0`]); fail(401, 'انتهت جلسة الطاقم، سجّل الدخول من جديد.'); }
  res.setHeader('Set-Cookie', [`sid=${c.sid_staff}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}${secure}`, `sid_staff=; Path=/; Max-Age=0`]);
  return { user: publicUser(getUser(staff.user_id)) };
});
function purgeGuests() {
  const old = q(`SELECT id FROM users WHERE username LIKE 'guest!_%' ESCAPE '!' AND created_at < ?`).all(now() - 864e5);
  for (const { id } of old) { q('DELETE FROM practice_log WHERE user_id=?').run(id); q('DELETE FROM users WHERE id=?').run(id); }
}
setInterval(() => { try { purgeGuests(); } catch (e) { console.error('purgeGuests', e.message); } }, 3600e3).unref();
setTimeout(() => { try { purgeGuests(); } catch { /* ignore */ } }, 5000).unref();
route('POST', '/api/logout', null, (req, res) => {
  const token = parseCookies(req).sid;
  if (token) q('DELETE FROM sessions WHERE token=?').run(token);
  res.setHeader('Set-Cookie', 'sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
  return { ok: true };
});
route('GET', '/api/me', ALL, (req, res, ctx) => ({ user: { ...publicUser(ctx.user), preview: isGuest(ctx.user) && !!parseCookies(req).sid_staff } }));

// ---------- الطالب ----------
route('GET', '/api/me/journeys', ['student'], (req, res, ctx) => journeysFor(ctx.user));
// الطالب يحدد صفه (الرابع أو الثامن). لا يُحذف شيء: لكل صف رحلاته ومحاولاته. يُمنع التغيير أثناء اختبار جارٍ
route('POST', '/api/me/grade', ['student'], async (req, res, ctx) => {
  const { grade } = await readJson(req);
  if (!['4', '8'].includes(String(grade))) fail(400, 'اختر الصف الرابع أو الصف الثامن');
  if (q("SELECT 1 FROM attempts WHERE user_id=? AND status='in_progress'").get(ctx.user.id)) fail(409, 'أكمل الاختبار الجاري أولًا ثم غيّر الصف');
  q('UPDATE users SET grade=? WHERE id=?').run(String(grade), ctx.user.id);
  return journeysFor(ctx.user);
});
route('POST', '/api/me/track', ['student'], async (req, res, ctx) => {
  const { journey, track } = await readJson(req);
  const u = getUser(ctx.user.id);
  if (!S.journeysForGrade(u.grade).includes(journey)) fail(400, 'هذه الرحلة ليست لصفك');
  if (!S.JOURNEYS[journey].tracks[track]) fail(400, 'مسار غير معروف');
  // الطالب يختار أي باب (مسار) على راحته؛ يُمنع التغيير فقط أثناء اختبار جارٍ في القلعة
  if (userAttempts(u.id, journey, 'castle').some((x) => x.status === 'in_progress')) fail(409, 'أكمل اختبارك الجاري في القلعة أولًا ثم ادخل من باب آخر');
  const tr = userTracks(u); tr[journey] = track;
  q('UPDATE users SET tracks=? WHERE id=?').run(JSON.stringify(tr), u.id);
  return journeysFor(ctx.user);
});

route('POST', '/api/attempts/start', ['student'], async (req, res, ctx) => {
  const { journey, stage } = await readJson(req);
  if (!S.STAGES[stage] || S.STAGES[stage].custom) fail(400, 'مرحلة غير معروفة');
  sweepExpired();
  const u = getUser(ctx.user.id);
  if (!S.journeysForGrade(u.grade).includes(journey)) fail(403, 'هذه الرحلة ليست لصفك');
  const st = stageStatus(u, journey, stage);
  if (st.inProgressId) return { id: st.inProgressId, resumed: true };
  if (!st.canStart) {
    if (st.state === 'completed' || st.state === 'awaiting_release') fail(409, 'لقد اجتزت هذه المرحلة بالفعل.');
    fail(403, { prereq: 'هذه المحطة مقفلة حتى تجتاز المرحلة السابقة.', not_open: 'لم يحن موعد فتح هذه المرحلة بعد.', closed: 'أُغلقت هذه المرحلة.', pending: 'محاولتك السابقة بانتظار التصحيح.', no_attempts: 'استنفدت عدد المحاولات المسموحة.', need_track: 'اختر مسارك في القلعة أولًا.' }[st.reason] || 'لا يمكن بدء المحاولة الآن.');
  }
  const cfg = getStage(journey, stage), track = stage === 'castle' ? userTracks(u)[journey] : null;
  const snapshot = drawQuestions(u, journey, stage, track, cfg.count);
  if (!snapshot.length) fail(409, 'لا توجد أسئلة منشورة لهذه المرحلة بعد. راجع إدارة المسابقة.');
  const t = now();
  let deadline = cfg.durationMin > 0 ? t + cfg.durationMin * 60000 : null;
  if (cfg.closeAt) deadline = deadline == null ? cfg.closeAt : Math.min(deadline, cfg.closeAt);
  const info = q("INSERT INTO attempts(user_id,journey,stage,track,started_at,deadline,status,snapshot) VALUES(?,?,?,?,?,?,'in_progress',?)")
    .run(u.id, journey, stage, track, t, deadline, JSON.stringify(snapshot));
  return { id: Number(info.lastInsertRowid), resumed: false };
});

/** المعلم المرتبط بمدرسة يرى طلبة مدرسته فقط؛ المعلم بلا مدرسة (مثل المصحح العام) يرى الجميع */
const teacherSchool = (u) => (u && u.role === 'grader' && String(u.school || '').trim()) || null;
/** المدرسة التي تُحصر فيها بيانات المستخدم: حساب المدرسة أو معلم مدرسة */
const scopeSchool = (u) => (u && u.role === 'school' ? u.school : teacherSchool(u)) || null;
function ownAttempt(ctx, id) {
  sweepExpired();
  const a = getAttempt(+id);
  if (!a) fail(404, 'المحاولة غير موجودة');
  if (ctx.user.role === 'student' && a.user_id !== ctx.user.id) fail(403, 'غير مسموح');
  // حساب المدرسة يرى محاولات طلبة مدرسته فقط
  const sc = scopeSchool(ctx.user);
  if (sc && (getUser(a.user_id) || {}).school !== sc) fail(403, 'غير مسموح');
  return a;
}
route('GET', '/api/attempts/:id', ALL, (req, res, ctx) => attemptView(ownAttempt(ctx, ctx.params.id), ctx.user));
const cleanProc = (p) => { const n = (x, m) => Math.max(0, Math.min(m, Math.round(+x || 0))); return { ms: n(p && p.ms, 6 * 3600e3), ch: n(p && p.ch, 9999), v: n(p && p.v, 9999) }; };
route('PUT', '/api/attempts/:id/answers', ['student'], async (req, res, ctx) => {
  const a = ownAttempt(ctx, ctx.params.id);
  const body = await readJson(req, 12 * 1024 * 1024);
  if (a.status !== 'in_progress') fail(409, 'سُلِّمت هذه المحاولة ولا يمكن تعديلها.');
  const t = now();
  if (a.deadline != null && t > a.deadline + SAVE_GRACE_MS) { finalize(a, t, 'timeout'); fail(409, 'انتهى الوقت وسُلِّمت إجاباتك المحفوظة.'); }
  const byId = new Map(a.snapshot.map((x) => [x.id, x]));
  for (const it of Array.isArray(body.items) ? body.items : [body]) {
    const qq = byId.get(+it.qid);
    if (!qq) fail(400, 'سؤال غير موجود في هذه المحاولة');
    const entry = { ...(a.answers[qq.id] || {}), savedAt: t };
    if (it.parts && typeof it.parts === 'object') {
      entry.parts = { ...(entry.parts || {}) };
      for (const [k, v] of Object.entries(it.parts)) {
        if (!(+k >= 0 && +k < qq.parts.length)) fail(400, 'جزء غير موجود');
        const s = JSON.stringify(v);
        if (s && s.length > 20000) fail(413, 'الإجابة طويلة جدًا');
        entry.parts[k] = v;
      }
    }
    if ('board' in it) entry.board = it.board;
    // بيانات العملية (eTIMSS): الزمن على السؤال، ومرات تعديل الإجابة، والزيارات — للمعلم فقط ولا تؤثر في الدرجة
    if (it.proc && typeof it.proc === 'object') entry.proc = cleanProc(it.proc);
    if ('ink' in it) { const ink = cleanInk(it.ink); if (ink) entry.ink = ink; else delete entry.ink; }
    a.answers[qq.id] = entry;
  }
  saveAttempt(a);
  return { savedAt: t, serverNow: t };
});
route('POST', '/api/attempts/:id/battle', ['student'], async (req, res, ctx) => {
  const a = ownAttempt(ctx, ctx.params.id);
  const { hero, monster } = await readJson(req);
  if (!BATTLE_HEROES.includes(hero) || !BATTLE_MONSTERS.includes(monster)) fail(400, 'اختيار غير صالح');
  if (a.stage === 'khanjar' && monster !== 'dragon') fail(400, 'خصم مرحلة الخنجر هو الزعيم الأخير');
  // يثبت الاختيار بعد التسليم حتى لا يُغيَّر الوحش المهزوم لاحقًا
  if (a.status !== 'in_progress' && parseBattle(a.battle)) return { battle: parseBattle(a.battle) };
  q('UPDATE attempts SET battle=? WHERE id=?').run(JSON.stringify({ hero, monster }), a.id);
  return { battle: { hero, monster } };
});

route('POST', '/api/attempts/:id/submit', ['student'], (req, res, ctx) => {
  const a = ownAttempt(ctx, ctx.params.id);
  if (a.status === 'in_progress') finalize(a, now(), 'student');
  return attemptView(getAttempt(a.id), ctx.user);
});

// ======================= التدريب المتدرّج =======================
// أسئلة آلية التصحيح من البنك، بثلاثة مستويات. التصحيح على الخادم فقط، والطالب يرى «صحيح/خطأ» دون المفتاح،
// حتى لا تتسرب إجابات البنك الذي تُسحب منه الاختبارات الرسمية. لا يؤثر في الدرجات أو المراحل.
const PRACTICE = new Map(), PRACTICE_SEEN = new Map();
const AUTO_TYPES = ['choice', 'multi', 'num', 'nums', 'match', 'grid', 'tf', 'cloze', ...Object.keys(S.SIM_TYPES)];
const levelName = (d) => ['', 'easy', 'medium', 'hard'][levelOf(d)];
const levelOf = (d) => (d.diff === 'easy' ? 1 : d.diff === 'medium' ? 2 : d.diff === 'hard' ? 3 : d.cog === 'k' ? 1 : d.cog === 'r' ? 3 : 2);
setInterval(() => { const t = now(); for (const [k, v] of PRACTICE) if (t - v.at > 3 * 3600e3) PRACTICE.delete(k); }, 600e3).unref();
// سجل التدريب: يحفظ ما حلّه الطالب ونقاطه (التدريب فقط؛ لا يمس الدرجات الرسمية)
db.exec('CREATE TABLE IF NOT EXISTS practice_log(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, journey TEXT NOT NULL, qid INTEGER NOT NULL, domain TEXT, cog TEXT, correct INTEGER NOT NULL, points INTEGER NOT NULL, hint INTEGER NOT NULL DEFAULT 0, mode TEXT, at INTEGER NOT NULL)');
db.exec('CREATE INDEX IF NOT EXISTS practice_log_user ON practice_log(user_id, journey)');
if (!db.prepare('PRAGMA table_info(practice_log)').all().some((c) => c.name === 'ms')) db.exec('ALTER TABLE practice_log ADD COLUMN ms INTEGER; ALTER TABLE practice_log ADD COLUMN changes INTEGER;');
// مستويات الطالب حسب نقاط التدريب
const PLEVELS = [[0, 'مبتدئ طموح', '🌱'], [100, 'مستكشف', '🧭'], [300, 'متمكّن', '⭐'], [600, 'خبير', '🏅'], [1000, 'بطل تايمز', '🏆']];
function pointsInfo(uid) {
  const points = q('SELECT COALESCE(SUM(points),0) s FROM practice_log WHERE user_id=?').get(uid).s;
  let i = 0; while (i + 1 < PLEVELS.length && points >= PLEVELS[i + 1][0]) i++;
  const nxt = PLEVELS[i + 1];
  return { points, level: PLEVELS[i][1], icon: PLEVELS[i][2], rank: i + 1, next: nxt ? { at: nxt[0], name: nxt[1], icon: nxt[2] } : null, from: PLEVELS[i][0] };
}
const solvedSet = (uid, journey) => new Set(q('SELECT DISTINCT qid FROM practice_log WHERE user_id=? AND journey=? AND correct=1').all(uid, journey).map((r) => r.qid));
const autoPool = (journey) => q('SELECT * FROM questions WHERE journey=? AND published=1').all(journey).map(rowToQuestion)
  .filter((d) => (d.parts || []).length && d.parts.every((p) => AUTO_TYPES.includes(p.type)));

// تلميح لا يكشف الإجابة: أول جملة من الشرح إن خلت من الإجابة، وإلا استراتيجية عامة حسب نوع السؤال والمادة
const TYPE_HINT = {
  choice: 'استبعد الخيارات البعيدة عن المعقول أولًا، ثم تحقّق من الخيار المتبقي بالتعويض أو بالرجوع إلى المعطيات.',
  multi: 'قد يكون أكثر من خيار صحيحًا؛ افحص كل خيار وحده، واسأل: هل ينطبق على المعطيات دائمًا؟',
  num: 'اكتب المعطيات وحدّد العملية المطلوبة، وقدّر الناتج تقريبيًا قبل الحساب لتتأكد من معقوليته.',
  nums: 'حلّ كل جزء على حدة، وتأكد أن كل قيمة تتفق مع الشكل أو الجدول.',
  match: 'ابدأ بالأزواج التي أنت متأكد منها، ثم أكمل الباقي بالاستبعاد.',
  grid: 'افحص كل صف وحده وقرّر له، ثم راجع الصفوف التي ترددت فيها.',
};
const SUBJ_HINT = {
  math: 'ارسم أو استخدم المسودة لتنظيم الخطوات.',
  sci: 'فكّر في المفهوم العلمي وراء السؤال: ما السبب وما النتيجة؟',
  read: 'ارجع إلى النص وابحث عن الكلمات المفتاحية الموجودة في السؤال.',
  pisa: 'حوّل الموقف الحياتي إلى معطيات واضحة، ثم اختر الطريقة المناسبة.',
  icils: 'فكّر في الهدف من المهمة، وما الخطوة الآمنة أو الأدق لتحقيقه.',
};
const COG_HINT = {
  k: 'تذكّر التعريف أو القاعدة المرتبطة بهذا الموضوع، ثم طبّقها مباشرة.',
  a: 'حدّد القاعدة أو الطريقة المناسبة، ثم طبّقها خطوة خطوة.',
  r: 'حلّل المعطيات وابحث عن العلاقة بينها، ثم تحقّق من استنتاجك بمثال.',
};
// التلميح لا يأخذ شيئًا من الشرح (لأنه يكشف الإجابة)؛ يذكر موضوع السؤال واستراتيجية تناسب مستواه المعرفي ونوعه
// نسخة إنجليزية من التلميحات (عند X-Lang: en)
const HINT_EN = {
  type: { choice: 'First rule out the options that are clearly unreasonable, then check the remaining option by substituting or going back to the given information.', multi: 'More than one option may be correct; check each option on its own and ask: does it always fit the given information?', num: 'Write down the given information and decide which operation is needed, and estimate the answer before calculating to check it makes sense.', nums: 'Solve each part separately, and make sure each value agrees with the figure or table.', match: 'Start with the pairs you are sure of, then complete the rest by elimination.', grid: 'Check each row on its own and decide for it, then review the rows you were unsure about.' },
  subj: { math: 'Draw, or use the scratchpad, to organise your steps.', sci: 'Think about the science idea behind the question: what is the cause and what is the effect?', read: 'Go back to the text and look for the key words that appear in the question.', pisa: 'Turn the real-life situation into clear information, then choose a suitable method.', icils: 'Think about the goal of the task, and the safest or most accurate step to reach it.' },
  cog: { k: 'Recall the definition or rule linked to this topic, then apply it directly.', a: 'Decide on the right rule or method, then apply it step by step.', r: 'Analyse the given information and look for the relationship between the pieces, then check your conclusion with an example.' },
  cogN: { k: 'Knowing', a: 'Applying', r: 'Reasoning' },
};
function hintFor(d) {
  const st = REQ.getStore();
  if (st && st.lang === 'en') {
    const t = trQ(d), types = [...new Set((d.parts || []).map((p) => p.type))], subj = (S.JOURNEYS[d.journey] || {}).subject;
    const where = t.lang === 'en' && t.topic ? String(t.topic).replace(/<[^>]+>/g, '') : '';
    const topic = where ? `This is a question on “${where}”${HINT_EN.cogN[d.cog] ? ` at the “${HINT_EN.cogN[d.cog]}” level` : ''}. ` : '';
    return { text: topic + [HINT_EN.cog[d.cog] || '', HINT_EN.type[types[0]] || '', HINT_EN.subj[subj] || ''].filter(Boolean).join(' '), kind: 'strategy' };
  }
  return hintForAr(d);
}
function hintForAr(d) {
  const subj = (S.JOURNEYS[d.journey] || {}).subject;
  const types = [...new Set((d.parts || []).map((p) => p.type))];
  const J = S.JOURNEYS[d.journey] || {}, dom = (J.tracks || {})[d.domain], cogN = S.COGNITIVE ? (S.COGNITIVE[d.cog] || {}).name : ({ k: 'معرفة', a: 'تطبيق', r: 'استدلال' })[d.cog];
  const where = d.topic ? String(d.topic).replace(/<[^>]+>/g, '') : dom;
  const topic = where ? `هذا سؤال في «${where}»${cogN ? ` من مستوى «${cogN}»` : ''}. ` : '';
  return { text: topic + [COG_HINT[d.cog] || '', TYPE_HINT[types[0]] || '', SUBJ_HINT[subj] || ''].filter(Boolean).join(' '), kind: 'strategy' };
}

/** مجموعة أسئلة التدريب حسب إعدادات الطالب: المادة (أو مختلط)، والمجال، ونوع الأسئلة، وغير المحلولة */
function practicePool(u, { journey, subject, domain, qtype, unsolved, mock }) {
  if (!S.journeysForGrade(u.grade).includes(journey)) fail(403, 'هذه الرحلة ليست لصفك');
  const js = mock && subject === 'mix' ? S.journeysForGrade(u.grade) : [journey];
  const cat = S.validCat(qtype) ? (qtype || '') : '';
  const dom = js.length > 1 ? '' : domain;
  const busy = new Set();
  for (const r of q("SELECT snapshot FROM attempts WHERE user_id=? AND status='in_progress'").all(u.id)) for (const x of JSON.parse(r.snapshot)) busy.add(x.id);
  const solved = new Set(); if (unsolved) for (const j of js) for (const x of solvedSet(u.id, j)) solved.add(x);
  const all = js.flatMap((j) => autoPool(j)).filter((d) => !busy.has(d.id) && (!dom || d.domain === dom) && S.inCat(d, cat));
  return { js, cat, all, solved };
}
route('POST', '/api/practice/available', ['student'], async (req, res, ctx) => {
  const b = await readJson(req);
  const u = getUser(ctx.user.id);
  const { all, solved } = practicePool(u, { ...b, mock: true });
  // عدد الأسئلة لكل نوع (بالمادة والمجال الحاليين) لعرضه بجانب كل خيار
  const base = practicePool(u, { ...b, qtype: '', mock: true }).all, types = {};
  for (const k of [...Object.keys(S.QCATS), ...S.QTYPE_KEYS.map((x) => 't:' + x)]) types[k] = base.filter((d) => S.inCat(d, k)).length;
  return { total: all.length, unsolved: all.filter((d) => !solved.has(d.id)).length, all: base.length, types };
});
route('POST', '/api/practice/start', ['student'], async (req, res, ctx) => {
  const { journey, level, domain, unsolved, mock, subject, qtype, minutes: wantMin, adaptive: wantAd } = await readJson(req);
  const u = getUser(ctx.user.id);
  const { js, cat, all, solved } = practicePool(u, { journey, subject, domain, qtype, unsolved, mock });
  const seen = PRACTICE_SEEN.get(u.id) || new Set();
  let pick, lv = 0, count = 5, minutes = 0, adaptive = null;
  if (mock) {
    // اختبار محاكٍ: 10 أو 15 أو 20 سؤالًا من كل المستويات، بزمن دقيقة ونصف لكل سؤال
    // العدد: 5 إلى 30، أو «الكل» (حتى 40). الوقت: تلقائي (دقيقة ونصف للسؤال)، أو مدة يختارها الطالب، أو 0 بلا مؤقت
    count = mock === 'all' ? 40 : [5, 10, 15, 20, 30].includes(+mock) ? +mock : 10;
    let pool = all.filter((d) => !solved.has(d.id));
    if (pool.length < count) pool = pool.concat(all.filter((d) => solved.has(d.id)));
    if (pool.length < (cat ? 1 : 3)) fail(409, cat ? 'لا توجد أسئلة كافية من هذا النوع بعد. اختر نوعًا آخر.' : 'لا توجد أسئلة كافية للاختبار المحاكي في هذه الرحلة بعد.');
    count = Math.min(count, pool.length);
    minutes = wantMin === 0 || wantMin === '0' ? 0 : [10, 15, 20, 30, 45, 60].includes(+wantMin) ? +wantMin : Math.max(5, Math.round(count * 1.5));
    // توزيع متوازن على المجالات
    const balanced = (list, k0, rank) => {
      const by = {}; shuffle(list).sort((x, y) => (rank ? rank(x) - rank(y) : 0)).forEach((d) => (by[d.domain] = by[d.domain] || []).push(d));
      const out = [], keys = Object.keys(by);
      while (out.length < k0 && keys.some((k) => by[k].length)) for (const k of keys) if (by[k].length && out.length < k0) out.push(by[k].shift());
      return out;
    };
    if (wantAd && count >= 6) {
      // تكيّف جماعي (كما في eTIMSS 2023): المرحلة الأولى أسئلة متوسطة، ثم مرحلة ثانية أسهل أو أصعب حسب الأداء
      const n1 = Math.ceil(count / 2);
      pick = balanced(pool, n1, (d) => Math.abs(levelOf(d) - 2));
      adaptive = { n2: count - n1, rest: pool.filter((d) => !pick.includes(d)), stage: 1 };
    } else pick = balanced(pool, count);
    // الاختبار المختلط: أسئلة كل مادة متتالية (الرياضيات ثم العلوم) بلا تداخل
    if (js.length > 1) pick.sort((x, y) => js.indexOf(x.journey) - js.indexOf(y.journey));
  } else {
    lv = Math.min(3, Math.max(1, Math.round(+level || 1)));
    let pool = all.filter((d) => levelOf(d) === lv && !solved.has(d.id));
    if (pool.length < 5) pool = pool.concat(all.filter((d) => !pool.some((x) => x.id === d.id) && !solved.has(d.id) && Math.abs(levelOf(d) - lv) === 1));
    if (!pool.length && unsolved) fail(409, 'أحسنت! حللت كل أسئلة هذا المستوى. اختر «كل الأسئلة» لتراجعها.');
    if (!pool.length) fail(409, 'لا توجد أسئلة تدريب كافية لهذا المستوى بعد.');
    const fresh = shuffle(pool.filter((d) => !seen.has(d.id))), old = shuffle(pool.filter((d) => seen.has(d.id)));
    pick = fresh.concat(old).slice(0, 5);
  }
  pick.forEach((d) => seen.add(d.id)); PRACTICE_SEEN.set(u.id, seen);
  const id = crypto.randomBytes(12).toString('hex');
  PRACTICE.set(id, { uid: u.id, journey, journeys: js, level: lv, mock: !!mock, qs: pick, hints: new Set(), at: now(), adaptive });
  return { id, level: lv, mock: !!mock, minutes, journeys: js, ...(adaptive ? { adaptive: true, stage: 1, total: count } : {}), questions: pick.map(pubQ) };
});
const pubQ = (d0) => { const d = trQ(d0); return { id: d.id, journey: d.journey, ...(d.lang ? { lang: d.lang } : {}), stem: d.stem, fig: d.fig, domain: d.domain, cog: d.cog, diff: d.diff || levelName(d), points: S.questionPoints(d), parts: d.parts.map(stripPart) }; };
const gradeQ = (d, a) => { let g = 0, m = 0; d.parts.forEach((p, i) => { const r = S.gradePart(p, ((a || {}).parts || {})[i], {}); m += r.max; g += r.points || 0; }); return { g, m }; };
/** الاختبار التكيّفي: تسليم المرحلة الأولى (تُصحَّح سرًّا وتُثبَّت إجاباتها)، ثم اختيار المرحلة الثانية: أصعب إذا بلغ 60٪ وإلا أسهل */
route('POST', '/api/practice/:id/next', ['student'], async (req, res, ctx) => {
  const ses = PRACTICE.get(ctx.params.id);
  if (!ses || ses.uid !== ctx.user.id) fail(404, 'انتهت جلسة الاختبار، ابدأ من جديد.');
  const ad = ses.adaptive;
  if (!ad || ad.stage !== 1) fail(409, 'انتقلت إلى المرحلة الثانية مسبقًا.');
  const { answers } = await readJson(req);
  let got = 0, max = 0; ad.a1 = {};
  for (const d of ses.qs) { const a = (answers || {})[d.id] || {}; ad.a1[d.id] = a; const r = gradeQ(d, a); got += r.g; max += r.m; }
  ad.p1 = max ? Math.round((got / max) * 100) : 0;
  ad.route = ad.p1 >= 60 ? 'hard' : 'easy';
  const want = ad.route === 'hard' ? [3, 2, 1] : [1, 2, 3], rank = (d) => want.indexOf(levelOf(d));
  const by = {}; shuffle(ad.rest).sort((x, y) => rank(x) - rank(y)).forEach((d) => (by[d.domain] = by[d.domain] || []).push(d));
  const p2 = [], keys = Object.keys(by);
  // الأولوية للمستوى المطلوب، مع التنويع بين المجالات قدر الإمكان
  for (const lvl of want) for (let more = true; more && p2.length < ad.n2;) { more = false; for (const k of keys) { const i = by[k].findIndex((d) => levelOf(d) === lvl); if (i >= 0 && p2.length < ad.n2) { p2.push(by[k].splice(i, 1)[0]); more = true; } } }
  if (ses.journeys.length > 1) p2.sort((x, y) => ses.journeys.indexOf(x.journey) - ses.journeys.indexOf(y.journey));
  ad.stage = 2; ad.ids1 = new Set(ses.qs.map((d) => d.id)); ses.qs = ses.qs.concat(p2); ses.at = now();
  return { stage: 2, questions: p2.map(pubQ) };
});
route('POST', '/api/practice/:id/hint', ['student'], async (req, res, ctx) => {
  const ses = PRACTICE.get(ctx.params.id);
  if (!ses || ses.uid !== ctx.user.id) fail(404, 'انتهت جلسة التدريب، ابدأ من جديد.');
  if (ses.mock) fail(400, 'لا تلميحات في الاختبار المحاكي.');
  const { qid } = await readJson(req);
  const d = ses.qs.find((x) => x.id === +qid);
  if (!d) fail(404, 'السؤال ليس في هذه الجلسة');
  ses.hints.add(d.id);
  return hintFor(d);
});
route('POST', '/api/practice/:id/check', ['student'], async (req, res, ctx) => {
  const ses = PRACTICE.get(ctx.params.id);
  if (!ses || ses.uid !== ctx.user.id) fail(404, 'انتهت جلسة التدريب، ابدأ من جديد.');
  const { answers, proc } = await readJson(req);
  let got = 0, max = 0, earned = 0;
  const t = now(), ad = ses.adaptive;
  const ins = q('INSERT INTO practice_log(user_id,journey,qid,domain,cog,correct,points,hint,mode,at,ms,changes) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)');
  const befores = {}, before = { has: (id, j) => (befores[j] || (befores[j] = solvedSet(ses.uid, j))).has(id) };
  const results = ses.qs.map((d) => {
    // في الاختبار التكيّفي: إجابات المرحلة الأولى هي ما سُلِّم عند الانتقال، لا يمكن تغييرها بعده
    const a = (ad && ad.ids1 && ad.ids1.has(d.id) ? ad.a1[d.id] : (answers || {})[d.id]) || {};
    const { g, m } = gradeQ(d, a), pr = proc && proc[d.id] ? cleanProc(proc[d.id]) : null;
    got += g; max += m;
    const correct = g >= m, partial = g > 0 && g < m, hint = ses.hints.has(d.id);
    // النقاط: 10 للصحيح (5 مع التلميح)، 4 للجزئي، ونصفها إذا سبق حلّ السؤال
    let pts = correct ? (hint ? 5 : 10) : partial ? 4 : 0;
    if (before.has(d.id, d.journey || ses.journey)) pts = Math.floor(pts / 2);
    earned += pts;
    ins.run(ses.uid, d.journey || ses.journey, d.id, d.domain || null, d.cog || null, correct ? 1 : 0, pts, hint ? 1 : 0, ses.mock ? (ad ? 'adaptive' : 'mock') : 'train', t, pr ? pr.ms : null, pr ? pr.ch : null);
    return { id: d.id, correct, partial, points: Math.round(g * 100) / 100, max: m, domain: d.domain, cog: d.cog, earned: pts, diff: levelName(d), ...(ad && ad.ids1 ? { stage: ad.ids1.has(d.id) ? 1 : 2 } : {}) };
  });
  PRACTICE.delete(ctx.params.id);
  const percent = max ? Math.round((got / max) * 100) : 0;
  const base = { results, percent, earned, me: pointsInfo(ses.uid) };
  if (ses.mock) return { ...base, mock: true, ...(ad && ad.route ? { adaptive: { route: ad.route, p1: ad.p1 } } : {}) };
  return { ...base, passed: percent >= 70, level: ses.level, next: percent >= 70 ? Math.min(3, ses.level + 1) : ses.level, done: percent >= 70 && ses.level === 3 };
});
route('GET', '/api/me/points', ['student'], (req, res, ctx) => {
  const u = getUser(ctx.user.id);
  const progress = {};
  for (const j of S.journeysForGrade(u.grade)) progress[j] = { solved: solvedSet(u.id, j).size, total: autoPool(j).length };
  return { ...pointsInfo(u.id), progress };
});

route('GET', '/api/files/:journey', ALL, (req, res, ctx) => {
  const j = needJourney(ctx.params.journey);
  if (ctx.user.role === 'student' && !S.journeysForGrade(getUser(ctx.user.id).grade).includes(j)) fail(403, 'هذا الملف غير متاح لك');
  const f = q('SELECT * FROM files WHERE slot=?').get(j);
  if (!f) fail(404, 'لم يُرفع ملف مرجعي لهذه الرحلة');
  const p = path.join(UPLOAD_DIR, f.stored), stat = fs.statSync(p);
  res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Length': stat.size, 'Cache-Control': 'private, max-age=300' });
  fs.createReadStream(p).pipe(res);
  return undefined;
});
route('GET', '/api/media/:file', ALL, (req, res, ctx) => {
  const name = ctx.params.file;
  if (!/^[\w.-]+\.(png|jpg|jpeg|svg|webp|gif|mp4|webm)$/i.test(name)) fail(404, 'غير موجود');
  const p = [path.join(MEDIA_DIR, name), path.join(CONTENT_DIR, 'media', name)].find((x) => fs.existsSync(x));
  if (!p) fail(404, 'غير موجود');
  const ext = path.extname(name).slice(1).toLowerCase();
  const type = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', svg: 'image/svg+xml', webp: 'image/webp', gif: 'image/gif', mp4: 'video/mp4', webm: 'video/webm' }[ext];
  const head = { 'Content-Type': type, 'Cache-Control': 'private, max-age=86400', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'", 'Accept-Ranges': 'bytes' };
  // الفيديو يحتاج طلبات المدى (Range) حتى يعمل التقديم والتأخير
  const size = fs.statSync(p).size, m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (m && (m[1] || m[2])) {
    let a = m[1] ? +m[1] : size - +m[2], b = m[1] && m[2] ? +m[2] : size - 1; a = Math.max(0, a); b = Math.min(size - 1, b);
    if (a > b) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); res.end(); return undefined; }
    res.writeHead(206, { ...head, 'Content-Range': `bytes ${a}-${b}/${size}`, 'Content-Length': b - a + 1 });
    fs.createReadStream(p, { start: a, end: b }).pipe(res); return undefined;
  }
  res.writeHead(200, { ...head, 'Content-Length': size });
  fs.createReadStream(p).pipe(res);
  return undefined;
});

// فيديوهات المراجعة متاحة للطالب في أي وقت (عامة لكل مجال ولا تكشف إجابات الاختبار)
route('GET', '/api/videos/:journey', ALL, (req, res, ctx) => {
  const j = needJourney(ctx.params.journey);
  if (ctx.user.role === 'student' && !S.journeysForGrade(getUser(ctx.user.id).grade).includes(j)) fail(403, 'هذه الرحلة ليست لصفك');
  return getVideos(j);
});
route('PUT', '/api/admin/videos/:journey', ['admin'], async (req, res, ctx) => {
  const j = needJourney(ctx.params.journey);
  const b = await readJson(req), out = {};
  for (const [d, list] of Object.entries(b || {})) {
    if (!S.JOURNEYS[j].tracks[d]) fail(400, 'مجال غير معروف');
    if (!Array.isArray(list)) fail(400, 'صيغة غير صحيحة');
    out[d] = list.filter((v) => v && String(v.url || '').trim()).slice(0, 30).map((v, i) => {
      if (!S.videoEmbed(v.url)) fail(400, `رابط غير صالح في «${S.JOURNEYS[j].tracks[d]}» (الفيديو ${i + 1}): يُقبل يوتيوب أو Google Drive`);
      return { title: String(v.title || '').trim().slice(0, 150) || `شرح ${S.JOURNEYS[j].tracks[d]}`, url: String(v.url).trim().slice(0, 300) };
    });
  }
  setSetting('videos:' + j, out);
  return out;
});

route('GET', '/api/leaderboard/:journey', ['student'], (req, res, ctx) => {
  const j = needJourney(ctx.params.journey);
  const lb = leaderboard(j), s = lb.settings;
  if (!s.leaderboardPublished || !lb.approved) fail(403, 'لم تُنشر لوحة المراكز بعد');
  return {
    rows: lb.rows.filter((r) => r.final != null).sort((a, b) => a.finalRank - b.finalRank).map((r) => ({
      name: s.nameMode === 'short' ? shortName(r.name) : r.name, school: r.school, trackName: r.trackName, final: r.final, rank: r.finalRank, me: r.id === ctx.user.id,
    })),
  };
});

// ---------- الإدارة ----------
route('GET', '/api/admin/overview', ['admin', 'supervisor'], () => {
  const stages = {};
  for (const j of JKEYS) { stages[j] = {}; for (const st of STAGE_KEYS) stages[j][st] = getStage(j, st); }
  const counts = {};
  for (const j of JKEYS) {
    const rows = q('SELECT domain, published, data FROM questions WHERE journey=?').all(j);
    const c = { total: rows.length, published: 0, flagged: 0, domains: {} };
    for (const r of rows) {
      const d = c.domains[r.domain] = c.domains[r.domain] || { total: 0, published: 0 };
      d.total++;
      if (r.published) { c.published++; d.published++; }
      if ((JSON.parse(r.data).issues || []).length) c.flagged++;
    }
    counts[j] = c;
  }
  return { settings: getSettings(), stages, counts, files: q('SELECT slot, filename, size, uploaded_at FROM files').all(), serverNow: now() };
});
route('PUT', '/api/admin/settings', ['admin'], async (req) => {
  const body = await readJson(req), cur = getSettings();
  if ('tieBreak' in body && body.tieBreak !== cur.tieBreak) {
    const started = JKEYS.some((j) => { const c = getStage(j, 'castle'); return c.openAt && now() >= c.openAt; });
    if (started) fail(409, 'لا يمكن تغيير معيار فصل التعادل بعد بدء المسابقة. يجب إعلانه قبل موعد فتح القلعة.');
    if (!['shared', 'earlier_submit', 'shorter_time'].includes(body.tieBreak)) fail(400, 'معيار غير معروف');
  }
  if ('nameMode' in body && !['full', 'short'].includes(body.nameMode)) fail(400, 'خيار غير معروف');
  for (const k of Object.keys(DEFAULT_SETTINGS)) if (k in body) {
    let v = body[k];
    v = typeof DEFAULT_SETTINGS[k] === 'boolean' ? !!v : String(v).slice(0, 300);
    if (k === 'competitionName' && !v.trim()) fail(400, 'اسم المسابقة مطلوب');
    setSetting(k, v);
  }
  return getSettings();
});
route('PUT', '/api/admin/stages/:journey/:stage', ['admin'], async (req, res, ctx) => {
  const j = needJourney(ctx.params.journey), key = ctx.params.stage;
  if (!S.STAGES[key] || S.STAGES[key].custom) fail(404, 'مرحلة غير معروفة');
  const b = await readJson(req), cfg = getStage(j, key);
  const num = (v, lo, hi) => { const n = Number(v); if (!isFinite(n) || n < lo || n > hi) fail(400, 'قيمة غير صالحة'); return n; };
  for (const k of ['openAt', 'closeAt', 'feedbackAt']) if (k in b) cfg[k] = b[k] == null || b[k] === '' ? null : num(b[k], 0, 1e14);
  if ('durationMin' in b) cfg.durationMin = num(b.durationMin, 0, 1440);
  if ('passPercent' in b) cfg.passPercent = num(b.passPercent, 0, 100);
  if ('maxAttempts' in b) cfg.maxAttempts = Math.round(num(b.maxAttempts, 1, 50));
  if ('count' in b) cfg.count = Math.round(num(b.count, 1, 100));
  if ('feedbackMode' in b) { if (!['immediate', 'after_close', 'at_time'].includes(b.feedbackMode)) fail(400, 'خيار نشر غير معروف'); cfg.feedbackMode = b.feedbackMode; }
  if (cfg.openAt && cfg.closeAt && cfg.closeAt <= cfg.openAt) fail(400, 'موعد الإغلاق يجب أن يكون بعد موعد الفتح');
  setStage(j, key, cfg);
  for (const r of q("SELECT * FROM attempts WHERE journey=? AND stage=? AND status='graded'").all(j, key)) { const a = loadAttempt(r); recompute(a); saveAttempt(a); }
  return cfg;
});
route('POST', '/api/admin/stages/:journey/:stage/release-now', ['admin'], (req, res, ctx) => {
  const j = needJourney(ctx.params.journey), key = ctx.params.stage;
  if (!S.STAGES[key] || S.STAGES[key].custom) fail(404, 'مرحلة غير معروفة');
  const cfg = getStage(j, key); cfg.feedbackMode = 'at_time'; cfg.feedbackAt = now(); setStage(j, key, cfg);
  return cfg;
});
// نسخ إعدادات المواعيد لرحلة إلى كل الرحلات
route('POST', '/api/admin/stages/:journey/copy-all', ['admin'], (req, res, ctx) => {
  const j = needJourney(ctx.params.journey);
  for (const other of JKEYS) if (other !== j) for (const st of STAGE_KEYS) setStage(other, st, getStage(j, st));
  return { ok: true };
});

route('POST', '/api/admin/files/:journey', ['admin'], async (req, res, ctx) => {
  const j = needJourney(ctx.params.journey);
  const buf = await readBody(req, 80 * 1024 * 1024);
  if (buf.slice(0, 5).toString('latin1') !== '%PDF-') fail(400, 'الملف ليس بصيغة PDF');
  const filename = decodeURIComponent(String(req.headers['x-filename'] || j + '.pdf')).replace(/[\\/:*?"<>|]/g, '_').slice(0, 150);
  const stored = j + '-' + Date.now() + '.pdf';
  fs.writeFileSync(path.join(UPLOAD_DIR, stored), buf);
  const old = q('SELECT stored FROM files WHERE slot=?').get(j);
  q('INSERT INTO files(slot,filename,stored,size,uploaded_at) VALUES(?,?,?,?,?) ON CONFLICT(slot) DO UPDATE SET filename=excluded.filename, stored=excluded.stored, size=excluded.size, uploaded_at=excluded.uploaded_at').run(j, filename, stored, buf.length, now());
  if (old && old.stored !== stored) fs.rmSync(path.join(UPLOAD_DIR, old.stored), { force: true });
  return { journey: j, filename, size: buf.length };
});
route('DELETE', '/api/admin/files/:journey', ['admin'], (req, res, ctx) => {
  const j = needJourney(ctx.params.journey), old = q('SELECT stored FROM files WHERE slot=?').get(j);
  if (old) { fs.rmSync(path.join(UPLOAD_DIR, old.stored), { force: true }); q('DELETE FROM files WHERE slot=?').run(j); }
  return { ok: true };
});
route('POST', '/api/admin/media', ['admin'], async (req) => {
  const buf = await readBody(req, 8 * 1024 * 1024);
  const sig = buf.slice(0, 12);
  const ext = sig[0] === 0x89 && sig[1] === 0x50 ? 'png' : sig[0] === 0xff && sig[1] === 0xd8 ? 'jpg' : sig.slice(0, 4).toString() === 'RIFF' && sig.slice(8, 12).toString() === 'WEBP' ? 'webp' : sig.slice(0, 3).toString() === 'GIF' ? 'gif' : null;
  if (!ext) fail(400, 'الصورة يجب أن تكون PNG أو JPG أو WEBP أو GIF');
  const name = 'up-' + crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16) + '.' + ext;
  fs.writeFileSync(path.join(MEDIA_DIR, name), buf);
  return { url: '/api/media/' + name };
});

route('POST', '/api/admin/media-video', ['admin'], async (req) => {
  const buf = await readBody(req, 60 * 1024 * 1024);
  const ext = buf.slice(4, 8).toString() === 'ftyp' ? 'mp4' : buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3 ? 'webm' : null;
  if (!ext) fail(400, 'الفيديو يجب أن يكون MP4 أو WEBM');
  const name = 'vid-' + crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16) + '.' + ext;
  fs.writeFileSync(path.join(MEDIA_DIR, name), buf);
  return { url: '/api/media/' + name };
});

route('GET', '/api/admin/questions', ['admin', 'supervisor'], (req, res, ctx) => {
  const j = needJourney(ctx.query.get('journey'));
  // في الوضع الإنجليزي: عنوان مترجم للعرض في القائمة فقط، والتحرير يبقى على النص العربي الأصلي
  return q('SELECT * FROM questions WHERE journey=? ORDER BY domain, id').all(j).map(rowToQuestion).map((x) => { const t = trQ(x); return t && t.lang === 'en' ? { ...x, enStem: t.stem, enTopic: t.topic } : x; });
});
route('POST', '/api/admin/questions', ['admin'], async (req) => {
  const b = await readJson(req);
  const d = validateQuestion(b);
  if (b.published && d.issues.length) fail(409, 'عالج الملاحظات قبل النشر');
  return { id: insertQuestion(d, b.published) };
});
route('PUT', '/api/admin/questions/:id', ['admin', 'supervisor'], async (req, res, ctx) => {
  const r = q('SELECT * FROM questions WHERE id=?').get(+ctx.params.id);
  if (!r) fail(404, 'السؤال غير موجود');
  const b = await readJson(req);
  const onlyPublish = Object.keys(b).every((k) => k === 'published');
  let data = JSON.parse(r.data), domain = r.domain, version = r.version;
  if (!onlyPublish) {
    const d = validateQuestion({ ...b, journey: r.journey });
    domain = d.domain; delete d.journey; delete d.domain; data = d; version++;
  }
  const published = 'published' in b ? !!b.published : !!r.published;
  if (published && (data.issues || []).length) fail(409, 'لا يمكن نشر سؤال عليه ملاحظات مراجعة. عالجها ثم اختر «تمت المراجعة».');
  q('UPDATE questions SET data=?, domain=?, published=?, version=?, updated_at=? WHERE id=?').run(JSON.stringify(data), domain, published ? 1 : 0, version, now(), r.id);
  return rowToQuestion(q('SELECT * FROM questions WHERE id=?').get(r.id));
});
route('DELETE', '/api/admin/questions/:id', ['admin'], (req, res, ctx) => { q('DELETE FROM questions WHERE id=?').run(+ctx.params.id); return { ok: true }; });
route('POST', '/api/admin/questions/publish-ready', ['admin', 'supervisor'], async (req) => {
  const { journey } = await readJson(req);
  needJourney(journey);
  let n = 0;
  for (const r of q('SELECT * FROM questions WHERE journey=? AND published=0').all(journey)) {
    if ((JSON.parse(r.data).issues || []).length) continue;
    q('UPDATE questions SET published=1, updated_at=? WHERE id=?').run(now(), r.id); n++;
  }
  return { published: n };
});

route('GET', '/api/admin/users', ['admin'], () => q(`SELECT * FROM users WHERE ${NOGUEST} ORDER BY role, grade, school, section, name`).all().map(publicUser));
route('POST', '/api/admin/users', ['admin'], async (req) => {
  const b = await readJson(req);
  const list = Array.isArray(b.users) ? b.users : [b];
  const created = [], errors = [];
  for (const [i, u] of list.entries()) {
    try {
      if (!u.username || !u.password || !u.name) throw new Error('الاسم واسم المستخدم وكلمة المرور مطلوبة');
      if (String(u.password).length < 4) throw new Error('كلمة المرور قصيرة (4 أحرف على الأقل)');
      const role = u.role || 'student';
      if (!['student', 'admin', 'grader', 'supervisor', 'school'].includes(role)) throw new Error('دور غير معروف');
      if (role === 'school' && !String(u.school || '').trim()) throw new Error('حساب المدرسة يحتاج اسم المدرسة');
      if (role === 'student' && !S.GRADES[u.grade]) throw new Error('الصف يجب أن يكون 4 أو 8');
      created.push(createUser({ ...u, role }));
    } catch (e) { errors.push({ line: i + 1, username: u.username, error: /UNIQUE/.test(e.message) ? 'اسم المستخدم مستخدم من قبل' : e.message }); }
  }
  return { created: created.length, errors };
});
/**
 * استيراد طلبة من Excel مع توليد الحسابات: اسم مستخدم رقمي يبدأ برقم الصف، وكلمة مرور من 6 أرقام.
 * تُعاد كلمات المرور مرة واحدة فقط (تُخزَّن مشفّرة)، ويُتخطّى الطالب المكرر (نفس الاسم والمدرسة والصف).
 */
route('POST', '/api/admin/users/import', ['admin'], async (req) => {
  const b = await readJson(req);
  const list = Array.isArray(b.students) ? b.students : [];
  if (!list.length) fail(400, 'الملف لا يحتوي على طلبة');
  if (list.length > 3000) fail(400, 'الحد الأقصى 3000 طالب في الملف الواحد');
  const created = [], skipped = [], errors = [];
  const taken = new Set(q('SELECT username FROM users').all().map((r) => r.username));
  const newUsername = (grade) => {
    for (let i = 0; i < 1000; i++) {
      const u = String(grade) + String(crypto.randomInt(10000, 100000)); // مثل 4 + خمسة أرقام
      if (!taken.has(u)) { taken.add(u); return u; }
    }
    fail(500, 'تعذّر توليد اسم مستخدم فريد');
  };
  const exists = q("SELECT 1 FROM users WHERE role='student' AND name=? AND IFNULL(school,'')=? AND grade=?");
  db.exec('BEGIN');
  try {
    list.forEach((s, i) => {
      const name = String(s.name || '').replace(/\s+/g, ' ').trim();
      const school = String(s.school || '').replace(/\s+/g, ' ').trim().slice(0, 150);
      const graw = S.normalizeDigits(String(s.grade || b.grade || ''));
      const grade = /رابع/.test(graw) ? '4' : /ثامن/.test(graw) ? '8' : graw.replace(/[^\d]/g, '');
      const section = S.normalizeDigits(String(s.section || '')).trim().slice(0, 30);
      if (!name) return; // سطر فارغ
      if (name.length > 120) { errors.push({ line: i + 1, name, error: 'الاسم طويل جدًا' }); return; }
      if (!S.GRADES[grade]) { errors.push({ line: i + 1, name, error: 'الصف يجب أن يكون 4 أو 8' }); return; }
      if (exists.get(name, school, grade)) { skipped.push({ line: i + 1, name, school }); return; }
      const username = newUsername(grade);
      const password = String(crypto.randomInt(100000, 1000000));
      createUser({ username, password, role: 'student', name, grade, section, school });
      created.push({ name, school, grade, section, username, password });
    });
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  return { created, skipped, errors };
});

/**
 * استيراد معلمين من Excel: لكل معلم اسم ومدرسة. يُولَّد اسم مستخدم بسيط (t + خمسة أرقام) وكلمة مرور من 6 أرقام،
 * ويُنشأ بدور «معلم/مصحح» مربوطًا بمدرسته فلا يرى ولا يصحّح إلا طلبتها. يُتخطّى المكرر (نفس الاسم والمدرسة).
 */
route('POST', '/api/admin/teachers/import', ['admin'], async (req) => {
  const b = await readJson(req);
  const list = Array.isArray(b.teachers) ? b.teachers : [];
  if (!list.length) fail(400, 'الملف لا يحتوي على معلمين');
  if (list.length > 500) fail(400, 'الحد الأقصى 500 معلم في الملف الواحد');
  const created = [], skipped = [], errors = [];
  const taken = new Set(q('SELECT username FROM users').all().map((r) => r.username));
  const exists = q("SELECT 1 FROM users WHERE role='grader' AND name=? AND IFNULL(school,'')=?");
  db.exec('BEGIN');
  try {
    list.forEach((t, i) => {
      const name = String(t.name || '').replace(/\s+/g, ' ').trim();
      const school = String(t.school || b.school || '').replace(/\s+/g, ' ').trim().slice(0, 150);
      const subject = String(t.subject || '').replace(/\s+/g, ' ').trim().slice(0, 60);
      if (!name) return;
      if (name.length > 120) { errors.push({ line: i + 1, name, error: 'الاسم طويل جدًا' }); return; }
      if (!school) { errors.push({ line: i + 1, name, error: 'اسم المدرسة مطلوب' }); return; }
      if (exists.get(name, school)) { skipped.push({ line: i + 1, name, school }); return; }
      let username = '';
      for (let k = 0; k < 1000 && !username; k++) { const u = 't' + crypto.randomInt(10000, 100000); if (!taken.has(u)) { taken.add(u); username = u; } }
      if (!username) fail(500, 'تعذّر توليد اسم مستخدم فريد');
      const password = String(crypto.randomInt(100000, 1000000));
      createUser({ username, password, role: 'grader', name, school });
      created.push({ name, school, subject, username, password });
    });
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  return { created, skipped, errors };
});

/** إعادة توليد كلمات مرور لمجموعة طلبة (مثلًا لطباعة بطاقات جديدة لمدرسة) */
route('POST', '/api/admin/users/reset-passwords', ['admin'], async (req) => {
  const { ids } = await readJson(req);
  if (!Array.isArray(ids) || !ids.length) fail(400, 'لم تحدد طلبة');
  const out = [];
  for (const id of ids.slice(0, 3000)) {
    const u = getUser(+id);
    if (!u || u.role !== 'student') continue;
    const password = String(crypto.randomInt(100000, 1000000));
    q('UPDATE users SET pass=? WHERE id=?').run(hashPass(password), u.id);
    q('DELETE FROM sessions WHERE user_id=?').run(u.id);
    out.push({ name: u.name, school: u.school || '', grade: u.grade, section: u.section || '', username: u.username, password });
  }
  return { users: out };
});

route('PUT', '/api/admin/users/:id', ['admin'], async (req, res, ctx) => {
  const b = await readJson(req), u = getUser(+ctx.params.id);
  if (!u) fail(404, 'المستخدم غير موجود');
  if (b.password) {
    if (String(b.password).length < 4) fail(400, 'كلمة المرور قصيرة');
    q('UPDATE users SET pass=? WHERE id=?').run(hashPass(b.password), u.id);
    q('DELETE FROM sessions WHERE user_id=?').run(u.id);
  }
  for (const k of ['name', 'section', 'school']) if (k in b) q(`UPDATE users SET ${k}=? WHERE id=?`).run(String(b[k]), u.id);
  if ('grade' in b && u.role === 'student') {
    if (!S.GRADES[b.grade]) fail(400, 'الصف يجب أن يكون 4 أو 8');
    if (q('SELECT 1 FROM attempts WHERE user_id=? LIMIT 1').get(u.id) && b.grade !== u.grade) fail(409, 'للطالب محاولات؛ احذفها أولًا لتغيير الصف.');
    q('UPDATE users SET grade=? WHERE id=?').run(String(b.grade), u.id);
  }
  if ('tracks' in b) {
    const tr = userTracks(u);
    for (const [j, t] of Object.entries(b.tracks || {})) {
      needJourney(j);
      if (t && !S.JOURNEYS[j].tracks[t]) fail(400, 'مسار غير معروف');
      if (userAttempts(u.id, j, 'castle').length) fail(409, 'للطالب محاولات في القلعة. احذفها أولًا لتغيير المسار.');
      if (t) tr[j] = t; else delete tr[j];
    }
    q('UPDATE users SET tracks=? WHERE id=?').run(JSON.stringify(tr), u.id);
  }
  return publicUser(getUser(u.id));
});
route('DELETE', '/api/admin/users/:id', ['admin'], (req, res, ctx) => {
  if (+ctx.params.id === ctx.user.id) fail(400, 'لا يمكنك حذف حسابك');
  q('DELETE FROM users WHERE id=?').run(+ctx.params.id);
  return { ok: true };
});
route('GET', '/api/admin/attempts', ['admin'], (req, res, ctx) => {
  sweepExpired();
  const uid = ctx.query.get('user');
  const rows = uid ? q('SELECT a.*, u.name FROM attempts a JOIN users u ON u.id=a.user_id WHERE a.user_id=? ORDER BY a.started_at DESC').all(+uid)
    : q('SELECT a.*, u.name FROM attempts a JOIN users u ON u.id=a.user_id ORDER BY a.started_at DESC LIMIT 500').all();
  return rows.map((r) => ({ id: r.id, name: r.name, userId: r.user_id, journey: r.journey, stage: r.stage, track: r.track, status: r.status, startedAt: r.started_at, submittedAt: r.submitted_at, percent: r.percent, passed: r.passed == null ? null : !!r.passed, reason: r.submit_reason }));
});
route('DELETE', '/api/admin/attempts/:id', ['admin'], (req, res, ctx) => { q('DELETE FROM attempts WHERE id=?').run(+ctx.params.id); return { ok: true }; });
route('GET', '/api/admin/leaderboard/:journey', REPORTERS, (req, res, ctx) => {
  const d = leaderboard(needJourney(ctx.params.journey));
  if (ctx.user.role === 'school') d.rows = d.rows.filter((r) => r.school === ctx.user.school);
  return d;
});
/** مسابقة المدارس: متوسط أفضل نتيجة نهائية لطلبة كل مدرسة، مع نسبة من أنهوا الرحلة */
route('GET', '/api/admin/schools-ranking/:journey', REPORTERS, (req, res, ctx) => {
  const { rows } = leaderboard(needJourney(ctx.params.journey)), by = {};
  for (const r of rows) {
    const s0 = by[r.school || '—'] = by[r.school || '—'] || { school: r.school || '—', students: 0, finals: [], castles: [] };
    s0.students++; if (r.final != null) s0.finals.push(r.final); if (r.castle != null) s0.castles.push(r.castle);
  }
  const avg = (a) => (a.length ? Math.round((a.reduce((x, y) => x + y, 0) / a.length) * 10) / 10 : null);
  const list = Object.values(by).map((s0) => ({ school: s0.school, students: s0.students, finished: s0.finals.length, finalAvg: avg(s0.finals), castleAvg: avg(s0.castles), mine: ctx.user.role === 'school' && s0.school === ctx.user.school }))
    .sort((a, b) => (b.finalAvg ?? -1) - (a.finalAvg ?? -1) || (b.castleAvg ?? -1) - (a.castleAvg ?? -1));
  let rank = 0, prev = null; list.forEach((x, i) => { const key = `${x.finalAvg}|${x.castleAvg}`; if (key !== prev) rank = i + 1; prev = key; x.rank = x.finalAvg == null && x.castleAvg == null ? null : rank; });
  return { journey: ctx.params.journey, schools: list };
});
/** تحليل المهارات: نسبة الإتقان لكل مجال محتوى ومجال معرفي في الرحلة (من المحاولات المصححة) */
route('GET', '/api/admin/insights/:journey', REPORTERS, (req, res, ctx) => {
  const j = needJourney(ctx.params.journey), stage = ctx.query.get('stage'), school = ctx.user.role === 'school' ? ctx.user.school : ctx.query.get('school'), section = ctx.query.get('section');
  const agg = { domain: {}, cog: {} }, items = {};
  const filled = (v) => v !== undefined && v !== null && !(typeof v === 'string' && !v.trim()) && !(Array.isArray(v) && !v.filter((x) => x !== null && x !== '').length) && !(typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length);
  const rows = q("SELECT a.stage, a.snapshot, a.scores, a.answers, u.school, u.section FROM attempts a JOIN users u ON u.id=a.user_id WHERE a.journey=? AND a.status IN ('graded','pending_grading')").all(j);
  for (const r of rows) {
    if (stage && r.stage !== stage) continue;
    if (school && (r.school || '') !== school) continue;
    if (section && (r.section || '') !== section) continue;
    const snap = JSON.parse(r.snapshot), sc = JSON.parse(r.scores), ans = JSON.parse(r.answers || '{}');
    for (const qq of snap) {
      const s0 = sc[qq.id] || { parts: {} };
      let got = 0, max = 0, done = true;
      qq.parts.forEach((p, i) => { const x = s0.parts && s0.parts[i]; max += +p.pts || 1; if (!x || x.pending) done = false; else got += +x.points || 0; });
      const a = ans[qq.id] || {}, answered = qq.parts.some((p, i) => filled((a.parts || {})[i])) || !!(a.board && (a.board.objects || []).length) || inkHas(a.ink);
      // تحليل المفردة: صحيح كامل، جزئي، خطأ، متروك، بانتظار التصحيح
      const it = items[qq.id] = items[qq.id] || { id: qq.id, stage: r.stage, domain: qq.domain, cog: qq.cog || '', topic: qq.topic || '', stem: String(trQ(qq).stem || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140), n: 0, full: 0, partial: 0, wrong: 0, omitted: 0, pending: 0, got: 0, max: 0, pn: 0, ms: 0, chg: 0 };
      it.n++;
      if (a.proc && a.proc.ms > 0) { it.pn++; it.ms += a.proc.ms; if (a.proc.ch > 1) it.chg++; }
      if (!answered) it.omitted++;
      if (!done) { it.pending++; continue; }
      it.got += got; it.max += max;
      if (answered) { if (got >= max) it.full++; else if (got > 0) it.partial++; else it.wrong++; }
      for (const [k, v] of [['domain', qq.domain], ['cog', qq.cog || '—']]) { const e = agg[k][v] = agg[k][v] || { got: 0, max: 0, n: 0 }; e.got += got; e.max += max; e.n++; }
    }
  }
  const schools = [...new Set(rows.map((r) => r.school || '').filter(Boolean))].sort(), sections = [...new Set(rows.filter((r) => !school || r.school === school).map((r) => r.section || '').filter(Boolean))].sort();
  const impact = { pre: {}, post: {}, students: 0 }, byUser = {};
  for (const r of q("SELECT a.user_id, a.submitted_at, a.percent, a.snapshot, a.scores, u.school, u.section FROM attempts a JOIN users u ON u.id=a.user_id WHERE a.journey=? AND a.status='graded' ORDER BY a.submitted_at").all(j)) {
    if (school && (r.school || '') !== school) continue; if (section && (r.section || '') !== section) continue;
    (byUser[r.user_id] = byUser[r.user_id] || []).push(r);
  }
  const addCog = (bucket, r) => { const snap = JSON.parse(r.snapshot), sc = JSON.parse(r.scores); bucket.all = bucket.all || { got: 0, max: 0 }; for (const qq of snap) { const s0 = sc[qq.id]; if (!s0) continue; let got = 0, max = 0; qq.parts.forEach((p, i) => { const x = s0.parts && s0.parts[i]; max += +p.pts || 1; got += x && !x.pending ? +x.points || 0 : 0; }); for (const k of [qq.cog || '—', 'all']) { const e = bucket[k] = bucket[k] || { got: 0, max: 0 }; e.got += got; e.max += max; } } };
  for (const list of Object.values(byUser)) { if (list.length < 2) continue; impact.students++; addCog(impact.pre, list[0]); addCog(impact.post, list[list.length - 1]); }
  const pc = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.max ? Math.round((v.got / v.max) * 100) : null]));
  // ملخص الأداء: متوسط الدرجات ونسبة النجاح وتوزيع التقديرات، ومقارنة بين المدارس (أو الشعب عند اختيار مدرسة)
  const BANDS = [40, 55, 70, 85];
  const band = (p) => BANDS.filter((b) => p >= b).length;
  const mk = () => ({ n: 0, sum: 0, pass: 0, users: new Set(), bands: [0, 0, 0, 0, 0] });
  const tot = mk(), groups = {};
  for (const r of q("SELECT a.user_id, a.stage, a.percent, u.school, u.section FROM attempts a JOIN users u ON u.id=a.user_id WHERE a.journey=? AND a.status='graded' AND a.percent IS NOT NULL").all(j)) {
    if (stage && r.stage !== stage) continue;
    if (school && (r.school || '') !== school) continue;
    if (section && (r.section || '') !== section) continue;
    const pp = STAGE_KEYS.includes(r.stage) ? +getStage(j, r.stage).passPercent : 60, gk = school ? (r.section || 'بدون شعبة') : (r.school || 'بدون مدرسة');
    for (const o of [tot, groups[gk] = groups[gk] || mk()]) { o.n++; o.sum += r.percent; o.users.add(r.user_id); if (r.percent >= pp) o.pass++; o.bands[band(r.percent)]++; }
  }
  const fin = (o) => ({ n: o.n, students: o.users.size, avg: o.n ? Math.round(o.sum / o.n) : null, passRate: o.n ? Math.round((o.pass / o.n) * 100) : null, bands: o.bands });
  const summary = { ...fin(tot), by: school ? 'section' : 'school', groups: Object.entries(groups).map(([name, o]) => ({ name, ...fin(o) })).sort((x, y) => (y.avg ?? -1) - (x.avg ?? -1)) };
  return { ...agg, summary, impact: { students: impact.students, pre: pc(impact.pre), post: pc(impact.post) }, items: Object.values(items).map(({ pn, ms, chg, ...it }) => ({ ...it, avgMs: pn ? Math.round(ms / pn) : null, changedPct: pn ? Math.round((chg / pn) * 100) : null })).sort((x, y) => (x.max ? x.got / x.max : 1) - (y.max ? y.got / y.max : 1)), schools, sections };
});

// ======================= اختبارات المعلم =======================
const TEACHERS = ['admin', 'grader'];
const loadTest = (id) => { const t = q('SELECT * FROM tests WHERE id=?').get(+id); return t && { ...t, cfg: JSON.parse(t.cfg) }; };
const ownTest = (ctx, id) => { const t = loadTest(id); if (!t) fail(404, 'الاختبار غير موجود'); if (ctx.user.role !== 'admin' && t.owner_id !== ctx.user.id) fail(403, 'هذا الاختبار ليس لك'); return t; };
const plainStem = (h) => String(h || '').replace(/<div class="passage">[\s\S]*?<\/div>/, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
function validTest(b, u) {
  if (!S.JOURNEYS[b.journey]) fail(400, 'اختر الرحلة');
  const title = String(b.title || '').trim().slice(0, 120); if (!title) fail(400, 'اكتب عنوان الاختبار');
  const qids = [...new Set((b.qids || []).map(Number).filter((x) => x > 0))].slice(0, 60);
  if (!qids.length) fail(400, 'اختر سؤالًا واحدًا على الأقل');
  const found = q(`SELECT id FROM questions WHERE journey=? AND published=1 AND id IN (${qids.map(() => '?').join(',')})`).all(b.journey, ...qids).map((r) => r.id);
  if (found.length !== qids.length) fail(400, 'بعض الأسئلة غير منشورة أو ليست من هذه الرحلة');
  const num = (v, lo, hi, d) => { const n = Math.round(+v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  const cfg = {
    qids, durationMin: num(b.durationMin, 0, 240, 20), passPercent: num(b.passPercent, 0, 100, 60), maxAttempts: num(b.maxAttempts, 1, 10, 1),
    openAt: b.openAt ? +b.openAt : null, closeAt: b.closeAt ? +b.closeAt : null,
    school: String(b.school || '').trim().slice(0, 200), section: String(b.section || '').trim().slice(0, 40), shuffle: !!b.shuffle,
  };
  if (teacherSchool(u)) cfg.school = teacherSchool(u); // معلم المدرسة يختبر طلبة مدرسته فقط
  if (cfg.openAt && cfg.closeAt && cfg.closeAt <= cfg.openAt) fail(400, 'موعد الإغلاق يجب أن يكون بعد موعد الفتح');
  return { journey: b.journey, title, cfg };
}
const testState = (c, at = now()) => (c.closeAt && at >= c.closeAt ? 'closed' : c.openAt && at < c.openAt ? 'scheduled' : 'open');
function testSummary(t) {
  const st = q("SELECT COUNT(*) n, AVG(CASE WHEN status='graded' THEN percent END) avg, SUM(status='pending_grading') pend FROM attempts WHERE test_id=?").get(t.id);
  return { id: t.id, title: t.title, journey: t.journey, journeyName: S.JOURNEYS[t.journey].name, grade: S.JOURNEYS[t.journey].grade, count: t.cfg.qids.length, ...t.cfg, state: testState(t.cfg), attempts: st.n, avg: st.avg == null ? null : Math.round(st.avg * 10) / 10, pending: st.pend || 0, owner: (getUser(t.owner_id) || {}).name || '' };
}
route('GET', '/api/teacher/questions', TEACHERS, (req, res, ctx) => {
  const j = needJourney(ctx.query.get('journey'));
  return q('SELECT * FROM questions WHERE journey=? AND published=1 ORDER BY domain, id').all(j).map(rowToQuestion).map((d0) => { const t = trQ(d0); return { d: d0, t }; }).map(({ d, t }) => ({
    id: d.id, domain: d.domain, cog: d.cog || '', diff: d.diff || '', topic: t.topic || d.topic || '', points: S.questionPoints(d),
    types: [...new Set(d.parts.map((p) => p.type))], stem: plainStem(t.stem).slice(0, 160), fig: /<img|<svg/.test(String(d.fig || '') + String(d.stem || '')),
  }));
});
route('GET', '/api/teacher/classes', TEACHERS, (req, res, ctx) => {
  const out = {}, mine = teacherSchool(ctx.user);
  for (const r of q(`SELECT school, section, grade, COUNT(*) n FROM users WHERE role='student' AND ${NOGUEST} AND (? IS NULL OR school = ?) GROUP BY school, section, grade ORDER BY school, section`).all(mine, mine)) (out[r.school || ''] = out[r.school || ''] || []).push({ section: r.section || '', grade: r.grade, n: r.n });
  return out;
});
route('GET', '/api/teacher/tests', TEACHERS, (req, res, ctx) => q('SELECT * FROM tests WHERE ? OR owner_id=? ORDER BY id DESC').all(ctx.user.role === 'admin' ? 1 : 0, ctx.user.id).map((t) => testSummary({ ...t, cfg: JSON.parse(t.cfg) })));
route('POST', '/api/teacher/tests', TEACHERS, async (req, res, ctx) => {
  const d = validTest(await readJson(req), ctx.user);
  const info = q('INSERT INTO tests(owner_id, journey, title, cfg, created_at) VALUES(?,?,?,?,?)').run(ctx.user.id, d.journey, d.title, JSON.stringify(d.cfg), now());
  return testSummary(loadTest(Number(info.lastInsertRowid)));
});
route('PUT', '/api/teacher/tests/:id', TEACHERS, async (req, res, ctx) => {
  const t = ownTest(ctx, ctx.params.id), d = validTest(await readJson(req), ctx.user);
  if (d.journey !== t.journey && q('SELECT 1 FROM attempts WHERE test_id=?').get(t.id)) fail(409, 'لا يمكن تغيير الرحلة بعد أن بدأ الطلبة الاختبار');
  q('UPDATE tests SET journey=?, title=?, cfg=? WHERE id=?').run(d.journey, d.title, JSON.stringify(d.cfg), t.id);
  return testSummary(loadTest(t.id));
});
route('DELETE', '/api/teacher/tests/:id', TEACHERS, (req, res, ctx) => {
  const t = ownTest(ctx, ctx.params.id);
  if (q("SELECT 1 FROM attempts WHERE test_id=? AND status='in_progress'").get(t.id)) fail(409, 'يوجد طلبة يحلّون الاختبار الآن');
  q('DELETE FROM attempts WHERE test_id=?').run(t.id); q('DELETE FROM tests WHERE id=?').run(t.id);
  return { ok: true };
});
route('GET', '/api/teacher/tests/:id/results', TEACHERS, (req, res, ctx) => {
  const t = ownTest(ctx, ctx.params.id);
  const rows = q('SELECT a.id, a.status, a.percent, a.passed, a.submitted_at, u.name, u.section, u.school FROM attempts a JOIN users u ON u.id=a.user_id WHERE a.test_id=? ORDER BY u.name, a.id').all(t.id);
  const per = {};
  for (const r of q("SELECT snapshot, scores FROM attempts WHERE test_id=? AND status IN ('graded','pending_grading')").all(t.id)) {
    const snap = JSON.parse(r.snapshot), sc = JSON.parse(r.scores);
    for (const qq of snap) {
      const s0 = sc[qq.id] || { parts: {} }; let got = 0, max = 0, done = true;
      qq.parts.forEach((p, i) => { const x = s0.parts && s0.parts[i]; max += +p.pts || 1; if (!x || x.pending) done = false; else got += +x.points || 0; });
      if (!done) continue;
      const e = per[qq.id] = per[qq.id] || { id: qq.id, domain: qq.domain, cog: qq.cog || '', stem: plainStem(trQ(qq).stem).slice(0, 120), got: 0, max: 0, n: 0 };
      e.got += got; e.max += max; e.n++;
    }
  }
  return {
    test: testSummary(t),
    attempts: rows.map((r) => ({ id: r.id, name: r.name, section: r.section, school: r.school, status: r.status, percent: r.percent, passed: r.passed == null ? null : !!r.passed, submittedAt: r.submitted_at })),
    items: Object.values(per).sort((a, b) => a.got / (a.max || 1) - b.got / (b.max || 1)),
  };
});
// ---------- اختبارات المعلم كما يراها الطالب ----------
function testsFor(u) {
  const js = S.journeysForGrade(u.grade);
  return q('SELECT * FROM tests ORDER BY id DESC').all().map((t) => ({ ...t, cfg: JSON.parse(t.cfg) }))
    .filter((t) => js.includes(t.journey) && (!t.cfg.school || t.cfg.school === (u.school || '')) && (!t.cfg.section || t.cfg.section === (u.section || '')))
    .map((t) => {
      const atts = q('SELECT id, status, percent FROM attempts WHERE test_id=? AND user_id=? ORDER BY id').all(t.id, u.id);
      const inProg = atts.find((a) => a.status === 'in_progress'), state = testState(t.cfg);
      const best = atts.filter((a) => a.status === 'graded').sort((a, b) => b.percent - a.percent)[0];
      return {
        id: t.id, title: t.title, journey: t.journey, journeyName: S.JOURNEYS[t.journey].name, count: t.cfg.qids.length, durationMin: t.cfg.durationMin,
        passPercent: t.cfg.passPercent, maxAttempts: t.cfg.maxAttempts, openAt: t.cfg.openAt, closeAt: t.cfg.closeAt, state, used: atts.length,
        inProgressId: inProg ? inProg.id : null, lastId: atts.length ? atts[atts.length - 1].id : null, best: best ? best.percent : null,
        canStart: state === 'open' && !inProg && atts.length < t.cfg.maxAttempts, teacher: (getUser(t.owner_id) || {}).name || '',
      };
    });
}
route('GET', '/api/me/tests', ['student'], (req, res, ctx) => testsFor(getUser(ctx.user.id)));
route('POST', '/api/tests/:id/start', ['student'], (req, res, ctx) => {
  sweepExpired();
  const u = getUser(ctx.user.id), t = testsFor(u).find((x) => x.id === +ctx.params.id);
  if (!t) fail(404, 'هذا الاختبار غير متاح لك');
  if (t.inProgressId) return { id: t.inProgressId, resumed: true };
  if (q("SELECT 1 FROM attempts WHERE user_id=? AND status='in_progress'").get(u.id)) fail(409, 'أكمل الاختبار الجاري أولًا.');
  if (!t.canStart) fail(403, t.state === 'scheduled' ? 'لم يحن موعد الاختبار بعد.' : t.state === 'closed' ? 'أُغلق هذا الاختبار.' : 'استنفدت عدد المحاولات المسموحة.');
  const full = loadTest(t.id);
  let snap = full.cfg.qids.map((id) => { const r = q('SELECT * FROM questions WHERE id=? AND published=1').get(id); return r && { ...rowToQuestion(r), issues: undefined, published: undefined }; }).filter(Boolean);
  if (full.cfg.shuffle) snap = shuffle(snap);
  if (!snap.length) fail(409, 'أسئلة الاختبار لم تعد منشورة. راجع معلمك.');
  const at = now();
  let deadline = full.cfg.durationMin > 0 ? at + full.cfg.durationMin * 60000 : null;
  if (full.cfg.closeAt) deadline = deadline == null ? full.cfg.closeAt : Math.min(deadline, full.cfg.closeAt);
  const info = q("INSERT INTO attempts(user_id,journey,stage,track,started_at,deadline,status,snapshot,test_id) VALUES(?,?,'custom',NULL,?,?,'in_progress',?,?)").run(u.id, full.journey, at, deadline, JSON.stringify(snap), full.id);
  return { id: Number(info.lastInsertRowid), resumed: false };
});

// ---------- لوحة المدير والمعلم الرئيسية ----------
// ---------- المجلة الإثرائية: بوسترات أصلية مدمجة + بوسترات يرفعها المدير والمعلمون ----------
db.exec(`CREATE TABLE IF NOT EXISTS posters(id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, caption TEXT NOT NULL DEFAULT '', subject TEXT NOT NULL DEFAULT 'all', grade TEXT NOT NULL DEFAULT '', img TEXT NOT NULL,
  created_by INTEGER, creator TEXT, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS poster_views(key TEXT PRIMARY KEY, n INTEGER NOT NULL DEFAULT 0);`);
const POSTER_ROLES = ['admin', 'supervisor', 'grader', 'school'];
const posterView = (r, views) => ({ id: r.id, key: 'u' + r.id, title: r.title, caption: r.caption, subject: r.subject, grade: r.grade, img: r.img, creator: r.creator, createdAt: r.created_at, views: views['u' + r.id] || 0, mine: false });
route('GET', '/api/posters', ALL, (req, res, ctx) => {
  const u = getUser(ctx.user.id);
  const views = Object.fromEntries(q('SELECT key, n FROM poster_views').all().map((r) => [r.key, r.n]));
  const rows = q('SELECT * FROM posters ORDER BY created_at DESC LIMIT 300').all()
    .filter((r) => u.role !== 'student' || !r.grade || r.grade === String(u.grade))
    .map((r) => ({ ...posterView(r, views), mine: r.created_by === u.id }));
  return { items: rows, views, canUpload: POSTER_ROLES.includes(u.role) && !isGuest(u) };
});
const viewHits = new Map();
route('POST', '/api/posters/view', ALL, async (req, res, ctx) => {
  const { key } = await readJson(req);
  if (!/^(b[\w-]{1,40}|u\d{1,9})$/.test(String(key || ''))) fail(400, 'بوستر غير معروف');
  // مشاهدة واحدة لكل مستخدم لكل بوستر خلال ساعة
  const hk = ctx.user.id + ':' + key, t = now();
  if ((viewHits.get(hk) || 0) > t - 3600e3) return { ok: true };
  viewHits.set(hk, t);
  q('INSERT INTO poster_views(key, n) VALUES(?, 1) ON CONFLICT(key) DO UPDATE SET n = n + 1').run(String(key));
  return { ok: true };
});
route('POST', '/api/posters/upload', POSTER_ROLES, async (req) => {
  const buf = await readBody(req, 8 * 1024 * 1024);
  const sig = buf.slice(0, 12);
  const ext = sig[0] === 0x89 && sig[1] === 0x50 ? 'png' : sig[0] === 0xff && sig[1] === 0xd8 ? 'jpg' : sig.slice(0, 4).toString() === 'RIFF' && sig.slice(8, 12).toString() === 'WEBP' ? 'webp' : null;
  if (!ext) fail(400, 'البوستر يجب أن يكون صورة PNG أو JPG أو WEBP');
  const name = 'poster-' + crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16) + '.' + ext;
  fs.writeFileSync(path.join(MEDIA_DIR, name), buf);
  return { url: '/api/media/' + name };
});
route('POST', '/api/posters', POSTER_ROLES, async (req, res, ctx) => {
  const me = getUser(ctx.user.id), b = await readJson(req);
  const title = String(b.title || '').trim().slice(0, 120), caption = String(b.caption || '').trim().slice(0, 600);
  if (!title) fail(400, 'اكتب عنوان البوستر');
  if (!/^\/api\/media\/poster-[a-f0-9]{16}\.(png|jpg|webp)$/.test(String(b.img || ''))) fail(400, 'ارفع صورة البوستر أولًا');
  const subject = ['math', 'sci', 'all'].includes(b.subject) ? b.subject : 'all', grade = ['4', '8'].includes(String(b.grade)) ? String(b.grade) : '';
  const r = q('INSERT INTO posters(title, caption, subject, grade, img, created_by, creator, created_at) VALUES (?,?,?,?,?,?,?,?)').run(title, caption, subject, grade, b.img, me.id, me.name, now());
  return { id: Number(r.lastInsertRowid) };
});
// ---------- ملخصات صفحات الكتب المدرسية (صورة لكل صفحة) ----------
db.exec(`CREATE TABLE IF NOT EXISTS book_pages(id INTEGER PRIMARY KEY AUTOINCREMENT, grade TEXT NOT NULL, subject TEXT NOT NULL, book TEXT NOT NULL, term INTEGER NOT NULL,
  pdf INTEGER NOT NULL, printed TEXT NOT NULL DEFAULT '', topic TEXT NOT NULL, skill TEXT NOT NULL DEFAULT '', img TEXT NOT NULL, thumb TEXT NOT NULL, created_at INTEGER NOT NULL,
  UNIQUE(grade, subject, book, term, pdf));`);
const PAGE_BOOKS = ['student', 'activity', 'lessons'];
route('GET', '/api/pages', ALL, (req, res, ctx) => {
  const u = getUser(ctx.user.id);
  const g = u.role === 'student' ? String(u.grade) : ['4', '8'].includes(ctx.query.get('grade')) ? ctx.query.get('grade') : '';
  const rows = q('SELECT id, grade, subject, book, term, pdf, printed, topic, skill, img, thumb FROM book_pages WHERE (? = \'\' OR grade = ?) ORDER BY grade, subject, book, term, pdf').all(g, g);
  return { items: rows, canManage: u.role === 'admin' };
});
/** رفع صورة صفحة أو مصغّرتها (يحوّلها المتصفح إلى WEBP قبل الرفع) */
route('POST', '/api/admin/pages/upload', ['admin'], async (req) => {
  const buf = await readBody(req, 6 * 1024 * 1024), sig = buf.slice(0, 12);
  const ext = sig[0] === 0xff && sig[1] === 0xd8 ? 'jpg' : sig.slice(0, 4).toString() === 'RIFF' && sig.slice(8, 12).toString() === 'WEBP' ? 'webp' : sig[0] === 0x89 && sig[1] === 0x50 ? 'png' : null;
  if (!ext) fail(400, 'الصورة يجب أن تكون JPG أو WEBP أو PNG');
  const name = 'page-' + crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16) + '.' + ext;
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
  const p = path.join(MEDIA_DIR, name); if (!fs.existsSync(p)) fs.writeFileSync(p, buf);
  return { url: '/api/media/' + name };
});
route('POST', '/api/admin/pages', ['admin'], async (req) => {
  const b = await readJson(req);
  const grade = String(b.grade), subject = String(b.subject), book = String(b.book), term = +b.term, pdf = Math.round(+b.pdf);
  if (!['4', '8'].includes(grade) || !['math', 'sci'].includes(subject) || !PAGE_BOOKS.includes(book) || ![1, 2].includes(term) || !(pdf > 0 && pdf < 5000)) fail(400, 'بيانات الصفحة غير مكتملة');
  const topic = String(b.topic || '').trim().slice(0, 160); if (!topic) fail(400, 'موضوع الصفحة مطلوب');
  const okImg = (x) => /^\/api\/media\/page-[a-f0-9]{16}\.(jpg|webp|png)$/.test(String(x || ''));
  if (!okImg(b.img) || !okImg(b.thumb)) fail(400, 'ارفع صورة الصفحة أولًا');
  q(`INSERT INTO book_pages(grade, subject, book, term, pdf, printed, topic, skill, img, thumb, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)
     ON CONFLICT(grade, subject, book, term, pdf) DO UPDATE SET printed=excluded.printed, topic=excluded.topic, skill=excluded.skill, img=excluded.img, thumb=excluded.thumb`)
    .run(grade, subject, book, term, pdf, String(b.printed || '').trim().slice(0, 20), topic, String(b.skill || '').trim().slice(0, 200), b.img, b.thumb, now());
  return { ok: true };
});
route('DELETE', '/api/admin/pages', ['admin'], (req, res, ctx) => {
  const g = ctx.query.get('grade'), sub = ctx.query.get('subject');
  if (!['4', '8'].includes(g)) fail(400, 'اختر الصف');
  const n = q("DELETE FROM book_pages WHERE grade=? AND (? = '' OR subject=?)").run(g, sub || '', sub || '').changes;
  return { deleted: n };
});
route('DELETE', '/api/posters/:id', POSTER_ROLES, (req, res, ctx) => {
  const me = getUser(ctx.user.id), r = q('SELECT * FROM posters WHERE id=?').get(+ctx.params.id);
  if (!r) fail(404, 'البوستر غير موجود');
  if (r.created_by !== me.id && me.role !== 'admin') fail(403, 'يحذف البوستر من رفعه أو مدير النظام فقط');
  q('DELETE FROM posters WHERE id=?').run(r.id); q('DELETE FROM poster_views WHERE key=?').run('u' + r.id);
  return { ok: true };
});

// ---------- الإشعارات: يرسلها المدير/المشرف/المدرسة إلى الطلبة أو المعلمين ----------
db.exec(`CREATE TABLE IF NOT EXISTS notices(id INTEGER PRIMARY KEY AUTOINCREMENT, sender_id INTEGER, sender_name TEXT NOT NULL, sender_role TEXT NOT NULL,
  title TEXT NOT NULL, body TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'info', audience TEXT NOT NULL DEFAULT 'students', grade TEXT, school TEXT, section TEXT, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS notice_reads(notice_id INTEGER NOT NULL REFERENCES notices(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, read_at INTEGER NOT NULL, PRIMARY KEY(notice_id, user_id));`);
const NOTICE_SENDERS = ['admin', 'supervisor', 'school'];
const NOTICE_KINDS = ['info', 'reminder', 'congrats', 'urgent'];
const RECEIVER_ROLES = { students: ['student'], teachers: ['grader', 'school'], all: ['student', 'grader', 'school'] };
/** هل يستقبل المستخدم هذا الإشعار؟ الزائر لا يستقبل شيئًا */
function noticeFor(n, u) {
  if (!u || isGuest(u) || !(RECEIVER_ROLES[n.audience] || []).includes(u.role)) return false;
  if (n.school && (u.school || '') !== n.school) return false;
  if (u.role === 'student') {
    if (n.grade && String(u.grade || '') !== n.grade) return false;
    if (n.section && String(u.section || '') !== n.section) return false;
  }
  return true;
}
const noticeRecipients = (n) => q(`SELECT id, role, grade, section, school, username FROM users WHERE role IN ('student','grader','school') AND ${NOGUEST}`).all().filter((u) => noticeFor(n, u));
const noticeView = (n, read) => ({ id: n.id, title: n.title, body: n.body, kind: n.kind, senderName: n.sender_name, senderRole: n.sender_role, createdAt: n.created_at, read: !!read });
route('GET', '/api/notices', ALL, (req, res, ctx) => {
  const u = getUser(ctx.user.id);
  if (isGuest(u) || NOTICE_SENDERS.includes(u.role) && u.role !== 'school') return { items: [], unread: 0 };
  const reads = new Set(q('SELECT notice_id FROM notice_reads WHERE user_id=?').all(u.id).map((r) => r.notice_id));
  const items = q('SELECT * FROM notices ORDER BY created_at DESC LIMIT 200').all().filter((n) => n.sender_id !== u.id && noticeFor(n, u)).slice(0, 50).map((n) => noticeView(n, reads.has(n.id)));
  return { items, unread: items.filter((n) => !n.read).length };
});
route('POST', '/api/notices/read', ALL, async (req, res, ctx) => {
  const u = getUser(ctx.user.id);
  const { ids } = await readJson(req);
  const list = Array.isArray(ids) ? ids.slice(0, 100).map(Number).filter((x) => x > 0) : [];
  const t = now(), ins = q('INSERT OR IGNORE INTO notice_reads(notice_id, user_id, read_at) VALUES (?,?,?)');
  for (const id of list) { const n = q('SELECT * FROM notices WHERE id=?').get(id); if (n && noticeFor(n, u)) ins.run(id, u.id, t); }
  return { ok: true };
});
/** خيارات الاستهداف: المدارس والشعب الموجودة فعلًا (المدرسة ترى مدرستها فقط) */
route('GET', '/api/admin/notices', NOTICE_SENDERS, (req, res, ctx) => {
  const me = getUser(ctx.user.id);
  const rows = me.role === 'admin' || me.role === 'supervisor'
    ? q('SELECT * FROM notices ORDER BY created_at DESC LIMIT 100').all()
    : q('SELECT * FROM notices WHERE sender_id=? ORDER BY created_at DESC LIMIT 100').all(me.id);
  const items = rows.map((n) => {
    const rec = noticeRecipients(n), ids = new Set(rec.map((r) => r.id));
    const reads = q('SELECT user_id FROM notice_reads WHERE notice_id=?').all(n.id).filter((r) => ids.has(r.user_id)).length;
    return { ...noticeView(n, true), audience: n.audience, grade: n.grade || '', school: n.school || '', section: n.section || '', recipients: rec.length, reads, mine: n.sender_id === me.id };
  });
  const st = q(`SELECT DISTINCT school, grade, section FROM users WHERE role='student' AND ${NOGUEST} AND school IS NOT NULL AND school<>''${me.role === 'school' ? ' AND school=?' : ''} ORDER BY school, grade, section`).all(...(me.role === 'school' ? [me.school || ''] : []));
  return { items, targets: st, fixedSchool: me.role === 'school' ? (me.school || '') : null, kinds: NOTICE_KINDS };
});
function readNoticeBody(me, b) {
  const title = String(b.title || '').trim().slice(0, 120), body = String(b.body || '').trim().slice(0, 2000);
  if (!title) fail(400, 'اكتب عنوان الإشعار');
  if (!body) fail(400, 'اكتب نص الإشعار');
  const audience = RECEIVER_ROLES[b.audience] ? b.audience : 'students';
  const kind = NOTICE_KINDS.includes(b.kind) ? b.kind : 'info';
  const grade = ['4', '8'].includes(String(b.grade || '')) ? String(b.grade) : null;
  let school = String(b.school || '').trim().slice(0, 200) || null;
  if (me.role === 'school') { if (!me.school) fail(403, 'حساب المدرسة غير مرتبط بمدرسة'); school = me.school; }
  const section = String(b.section || '').trim().slice(0, 40) || null;
  return { title, body, audience, kind, grade, school, section };
}
route('POST', '/api/admin/notices/count', NOTICE_SENDERS, async (req, res, ctx) => {
  const me = getUser(ctx.user.id), b = await readJson(req);
  const n = readNoticeBody(me, { ...b, title: 'x', body: 'x' });
  const rec = noticeRecipients(n);
  return { total: rec.length, students: rec.filter((r) => r.role === 'student').length, staff: rec.filter((r) => r.role !== 'student').length };
});
const noticeHits = new Map();
route('POST', '/api/admin/notices', NOTICE_SENDERS, async (req, res, ctx) => {
  const me = getUser(ctx.user.id), t = now();
  const e = noticeHits.get(me.id);
  if (e && t - e.first < 3600e3) { if (++e.count > 40) fail(429, 'أرسلت إشعارات كثيرة خلال ساعة. حاول لاحقًا.'); } else noticeHits.set(me.id, { count: 1, first: t });
  const n = readNoticeBody(me, await readJson(req));
  const rec = noticeRecipients(n);
  if (!rec.length) fail(400, 'لا يوجد مستلمون يطابقون هذا الاستهداف');
  const r = q('INSERT INTO notices(sender_id, sender_name, sender_role, title, body, kind, audience, grade, school, section, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    .run(me.id, me.name, me.role, n.title, n.body, n.kind, n.audience, n.grade, n.school, n.section, t);
  return { id: Number(r.lastInsertRowid), recipients: rec.length };
});
route('DELETE', '/api/admin/notices/:id', NOTICE_SENDERS, (req, res, ctx) => {
  const me = getUser(ctx.user.id), n = q('SELECT * FROM notices WHERE id=?').get(+ctx.params.id);
  if (!n) fail(404, 'الإشعار غير موجود');
  if (n.sender_id !== me.id && me.role !== 'admin') fail(403, 'يحذف الإشعار مُرسله أو مدير النظام فقط');
  q('DELETE FROM notice_reads WHERE notice_id=?').run(n.id);
  q('DELETE FROM notices WHERE id=?').run(n.id);
  return { ok: true };
});

route('GET', '/api/admin/dashboard', STAFF, (req, res, ctx) => {
  const t = now(), DAY = 864e5, settings = getSettings(), mine = scopeSchool(ctx.user);
  const students = mine ? q(`SELECT COUNT(*) n FROM users WHERE role='student' AND ${NOGUEST} AND school=?`).get(mine).n : q(`SELECT COUNT(*) n FROM users WHERE role='student' AND ${NOGUEST}`).get().n;
  const active = q("SELECT COUNT(DISTINCT a.user_id) n FROM attempts a JOIN users u ON u.id=a.user_id WHERE u.role='student' AND a.started_at > ? AND (? IS NULL OR u.school = ?)").get(t - 30 * DAY, mine, mine).n;
  const graded = q("SELECT a.journey, a.percent, a.submitted_at, a.snapshot, a.scores FROM attempts a JOIN users u ON u.id=a.user_id WHERE a.status='graded' AND a.submitted_at IS NOT NULL AND (? IS NULL OR u.school = ?)").all(mine, mine);
  const avg = (rows) => (rows.length ? Math.round((rows.reduce((s0, r) => s0 + (+r.percent || 0), 0) / rows.length) * 10) / 10 : null);
  const last30 = graded.filter((r) => r.submitted_at > t - 30 * DAY), prev30 = graded.filter((r) => r.submitted_at <= t - 30 * DAY && r.submitted_at > t - 60 * DAY);
  // متوسط الأداء لكل أسبوع من الأسابيع الستة الأخيرة (الأقدم أولًا)
  const weeks = [];
  for (let w = 5; w >= 0; w--) { const to = t - w * 7 * DAY, from = to - 7 * DAY, rows = graded.filter((r) => r.submitted_at > from && r.submitted_at <= to); weeks.push({ from, to, avg: avg(rows), n: rows.length }); }
  // الإتقان حسب المجال المعرفي في كل المحاولات المصححة
  const cog = {};
  for (const r of graded) {
    const snap = JSON.parse(r.snapshot), sc = JSON.parse(r.scores);
    for (const qq of snap) { const s0 = sc[qq.id]; if (!s0 || !qq.cog) continue; let got = 0, max = 0; qq.parts.forEach((p, i) => { const x = s0.parts && s0.parts[i]; max += +p.pts || 1; got += x && !x.pending ? +x.points || 0 : 0; }); const e = cog[qq.cog] = cog[qq.cog] || { got: 0, max: 0 }; e.got += got; e.max += max; }
  }
  const stages = [];
  for (const j of JKEYS) for (const st of STAGE_KEYS) {
    const c = getStage(j, st); if (!c.openAt && !c.closeAt) continue;
    const status = c.closeAt && t >= c.closeAt ? 'closed' : c.openAt && t < c.openAt ? 'scheduled' : 'open';
    stages.push({ journey: j, journeyName: S.JOURNEYS[j].name, subjectName: S.JOURNEYS[j].subjectName, grade: S.JOURNEYS[j].grade, stage: st, stageName: S.STAGES[st].name, openAt: c.openAt, closeAt: c.closeAt, status });
  }
  stages.sort((x, y) => (x.status === 'closed') - (y.status === 'closed') || (x.closeAt || x.openAt || 0) - (y.closeAt || y.openAt || 0));
  const roles = Object.fromEntries(q(`SELECT role, COUNT(*) n FROM users WHERE ${NOGUEST} GROUP BY role`).all().map((r) => [r.role, r.n]));
  return {
    schoolName: mine || settings.schoolName, competitionName: settings.competitionName, students, active,
    published: q('SELECT COUNT(*) n FROM questions WHERE published=1').get().n, lessons: 15,
    avg30: avg(last30), avgPrev: avg(prev30), avgAll: avg(graded), gradedCount: graded.length,
    weeks, cog: Object.fromEntries(Object.entries(cog).map(([k, v]) => [k, v.max ? Math.round((v.got / v.max) * 100) : null])),
    stages, upcoming: stages.filter((x) => x.status !== 'closed').length, pending: q("SELECT COUNT(*) n FROM attempts a JOIN users u ON u.id=a.user_id WHERE a.status='pending_grading' AND (? IS NULL OR u.school = ?)").get(mine, mine).n,
    inProgress: q("SELECT COUNT(*) n FROM attempts a JOIN users u ON u.id=a.user_id WHERE a.status='in_progress' AND (? IS NULL OR u.school = ?)").get(mine, mine).n, roles,
    demo: q("SELECT username, role, grade FROM users WHERE username IN ('talib4','talib8','musahih') ORDER BY username").all(),
  };
});

// ---------- التصحيح ----------
route('GET', '/api/grading/queue', ['admin', 'grader'], (req, res, ctx) => {
  sweepExpired();
  const mine = teacherSchool(ctx.user);
  return q("SELECT a.*, u.name, u.grade, u.section, u.school FROM attempts a JOIN users u ON u.id=a.user_id WHERE a.status='pending_grading' AND (? IS NULL OR u.school = ?) ORDER BY a.submitted_at").all(mine, mine).map((r) => {
    const a = loadAttempt(r);
    let n = 0;
    for (const qq of a.snapshot) qq.parts.forEach((p, i) => { const s = (a.scores[qq.id] || { parts: {} }).parts[i]; if (!s || s.pending) n++; });
    return { id: a.id, name: r.name, grade: r.grade, section: r.section, school: r.school, journey: a.journey, journeyName: S.JOURNEYS[a.journey].name, stage: a.stage, stageName: a.stage === 'custom' ? cfgFor(a).title : S.STAGES[a.stage].name, submittedAt: a.submitted_at, pendingCount: n };
  });
});
route('POST', '/api/grading/:id', ['admin', 'grader'], async (req, res, ctx) => {
  const a = ownAttempt(ctx, ctx.params.id);
  if (a.status === 'in_progress') fail(409, 'المحاولة لم تُسلَّم بعد');
  const b = await readJson(req);
  for (const it of Array.isArray(b.items) ? b.items : [b]) {
    const qq = a.snapshot.find((x) => x.id === +it.qid);
    if (!qq) fail(400, 'سؤال غير موجود');
    const p = qq.parts[+it.part];
    if (!p) fail(400, 'جزء غير موجود');
    const pts = Number(it.points), max = +p.pts || 1;
    if (!isFinite(pts) || pts < 0 || pts > max) fail(400, `الدرجة يجب أن تكون بين 0 و${max}`);
    const sc = a.scores[qq.id] || { parts: {} };
    sc.parts[+it.part] = { points: pts, max, auto: false, comment: String(it.comment || '').slice(0, 3000), by: ctx.user.name, at: now() };
    a.scores[qq.id] = sc;
  }
  a.graded_at = null;
  recompute(a); saveAttempt(a);
  return attemptView(a, ctx.user);
});

// ======================= الملفات الثابتة =======================
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.json': 'application/json', '.pdf': 'application/pdf', '.wasm': 'application/wasm', '.pck': 'application/octet-stream', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) return send(res, 403, 'ممنوع');
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return path.extname(rel) ? send(res, 404, 'غير موجود') : serveStatic(req, res, '/index.html');
    const ext = path.extname(file).toLowerCase();
    // بصمة الملف (ETag): يحتفظ المتصفح بالملفات ويتحقق فقط هل تغيّرت (٣٠٤ دون إعادة تنزيل).
    // هذا يجعل محرك الرحلة ثلاثية الأبعاد (wasm) يُحمَّل ويُترجم مرة واحدة، ويظهر أي تحديث فورًا دون Ctrl+F5
    const etag = `W/"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`;
    const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache', ETag: etag, Vary: 'Accept-Encoding' };
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); return res.end(); }
    // ضغط gzip للملفات النصية وملفات Godot الكبيرة (wasm يصغر إلى نحو ربع حجمه)، مع ذاكرة مؤقتة
    if (COMPRESSIBLE.has(ext) && st.size > 1024 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
      const key = file + ':' + st.mtimeMs;
      let gz = gzCache.get(key);
      if (!gz) { gz = zlib.gzipSync(fs.readFileSync(file), { level: 6 }); gzCache.set(key, gz); }
      res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip', 'Content-Length': gz.length });
      return res.end(req.method === 'HEAD' ? undefined : gz);
    }
    res.writeHead(200, { ...headers, 'Content-Length': st.size });
    fs.createReadStream(file).pipe(res);
  });
}
const COMPRESSIBLE = new Set(['.html', '.js', '.css', '.svg', '.json', '.wasm', '.pck', '.txt']);
const gzCache = new Map();
const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  const url = new URL(req.url, 'http://localhost');
  if (!url.pathname.startsWith('/api/')) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'غير مسموح');
    return serveStatic(req, res, url.pathname);
  }
  try {
    for (const r of routes) {
      if (r.method !== req.method) continue;
      const m = url.pathname.match(r.re);
      if (!m) continue;
      const ctx = { params: {}, query: url.searchParams, user: null };
      r.keys.forEach((k, i) => (ctx.params[k] = decodeURIComponent(m[i + 1])));
      if (r.roles) {
        ctx.user = currentUser(req);
        if (!ctx.user) fail(401, 'سجّل الدخول أولًا');
        if (!r.roles.includes(ctx.user.role)) fail(403, 'ليست لديك صلاحية لهذا الإجراء');
        if (isGuest(ctx.user) && req.method !== 'GET' && !/^\/api\/(practice|logout|preview|posters\/view)\b/.test(url.pathname)) fail(403, 'الزائر يستطيع التدريب والاختبار المحاكي فقط. سجّل الدخول لبقية المنصة.');
        if (req.method !== 'GET') { const origin = req.headers.origin; if (origin && new URL(origin).host !== req.headers.host) fail(403, 'مصدر الطلب غير موثوق'); }
      }
      const out = await REQ.run({ lang: req.headers['x-lang'] === 'en' ? 'en' : 'ar' }, () => r.handler(req, res, ctx));
      if (out !== undefined && !res.headersSent) send(res, 200, out);
      return;
    }
    send(res, 404, { error: 'غير موجود' });
  } catch (e) {
    if (e instanceof HttpError) return send(res, e.status, { error: e.message });
    console.error(e);
    if (!res.headersSent) send(res, 500, { error: 'خطأ في الخادم' });
  }
});

// تحديث لمرة واحدة: إضافة دوري «المشرف» و«المدرسة» إلى قيد جدول المستخدمين.
// SQLite لا يعدّل القيود، فنعيد بناء الجدول بالبيانات نفسها مع إيقاف المفاتيح الأجنبية حتى لا تُحذف الجلسات والمحاولات.
{
  const sql = (q("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'").get() || {}).sql || '';
  if (sql && !sql.includes('supervisor')) {
    db.exec('PRAGMA foreign_keys = OFF');
    try {
      db.exec('BEGIN');
      db.exec(sql.replace('CREATE TABLE users', 'CREATE TABLE users_new').replace("CHECK(role IN ('student','admin','grader'))", "CHECK(role IN ('student','admin','grader','supervisor','school'))"));
      db.exec('INSERT INTO users_new SELECT * FROM users');
      const n0 = q('SELECT COUNT(*) n FROM users').get().n, n1 = q('SELECT COUNT(*) n FROM users_new').get().n;
      if (n0 !== n1) throw new Error('عدد المستخدمين لا يطابق بعد النسخ');
      db.exec('DROP TABLE users'); db.exec('ALTER TABLE users_new RENAME TO users');
      db.exec('COMMIT'); console.log('حُدّث جدول المستخدمين: أُضيف دورا المشرف والمدرسة.');
    } catch (e) { try { db.exec('ROLLBACK'); } catch { /* تجاهل */ } console.error('تعذّر تحديث جدول المستخدمين:', e.message); }
    db.exec('PRAGMA foreign_keys = ON');
  }
}

// ======================= البيانات الأولية =======================
if (!q('SELECT 1 FROM users LIMIT 1').get()) {
  require('./seed.js')({ db, createUser, setStage, getStage, insertQuestion, validateQuestion, CONTENT_DIR, PUBLIC_DIR, JKEYS, now });
}
// تحديث لمرة واحدة: تكييف صياغة الأسئلة المستوردة (السحب ← الاختيار) في قواعد البيانات القديمة دون مسح أي بيانات
if (!q("SELECT 1 FROM settings WHERE key='migr:wording1'").get()) {
  const { fixQuestion } = require('./tools/wording.js');
  let n = 0;
  for (const r of q('SELECT id, data FROM questions').all()) {
    const d = JSON.parse(r.data);
    if (!d.source) continue; // لا نمس الأسئلة التي كتبها المدير
    const { q: fixed, changed } = fixQuestion(d);
    if (changed) { q('UPDATE questions SET data=?, updated_at=? WHERE id=?').run(JSON.stringify(fixed), now(), r.id); n++; }
  }
  q("INSERT INTO settings(key,value) VALUES('migr:wording1','true')").run();
  if (n) console.log(`حُدّثت صياغة ${n} سؤالًا مستوردًا.`);
}

// تحديث لمرة واحدة: استعادة الصور المضمّنة التي فُقدت في نسخة الاستيراد الأولى (مثل سؤال المجسمات في رياضيات الرابع)
if (!q("SELECT 1 FROM settings WHERE key='migr:inlineimg1'").get()) {
  const noSrc = /<img(?![^>]*\ssrc=)[^>]*>/;
  const bySource = new Map();
  for (const j of JKEYS) {
    const f = path.join(CONTENT_DIR, j + '.json');
    if (fs.existsSync(f)) for (const it of JSON.parse(fs.readFileSync(f, 'utf8'))) if (it.source) bySource.set(it.source.bank + '#' + it.source.n, it);
  }
  let n = 0;
  for (const r of q('SELECT id, data FROM questions').all()) {
    const d = JSON.parse(r.data);
    if (!d.source || !noSrc.test(String(d.fig || '') + String(d.stem || ''))) continue;
    const it = bySource.get(d.source.bank + '#' + d.source.n);
    if (!it || noSrc.test(String(it.fig || '') + String(it.stem || ''))) continue;
    d.fig = it.fig; d.stem = it.stem;
    q('UPDATE questions SET data=?, updated_at=? WHERE id=?').run(JSON.stringify(d), now(), r.id); n++;
  }
  q("INSERT INTO settings(key,value) VALUES('migr:inlineimg1','true')").run();
  if (n) console.log(`استُعيدت صور ${n} سؤالًا.`);
}

// تحديث لمرة واحدة: إضافة أنشطة «المادة الإثرائية» للصف الرابع (محوّلة إلى أسئلة بالضغط) إلى قواعد البيانات القائمة
if (!q("SELECT 1 FROM settings WHERE key='migr:lessons1'").get()) {
  const have = new Set(q('SELECT data FROM questions').all().map((r) => { const s = JSON.parse(r.data).source; return s ? s.bank + '#' + s.n : ''; }));
  let n = 0;
  for (const j of JKEYS) {
    const f = path.join(CONTENT_DIR, j + '.json');
    if (!fs.existsSync(f)) continue;
    for (const it of JSON.parse(fs.readFileSync(f, 'utf8'))) {
      if (!it.source || !String(it.source.bank).startsWith('المادة الإثرائية') || have.has(it.source.bank + '#' + it.source.n)) continue;
      try { const d = validateQuestion(it); insertQuestion(d, !d.issues.length); n++; } catch (e) { console.warn('تعذّر إدخال نشاط إثرائي:', e.message); }
    }
  }
  q("INSERT INTO settings(key,value) VALUES('migr:lessons1','true')").run();
  if (n) console.log(`أُضيف ${n} نشاطًا إثرائيًا إلى بنك الأسئلة.`);
}

// تحديث لمرة واحدة: إضافة «بوابة تيمز» و«أفكّر كعالم» (إعداد أ. ملاك الغيلاني) إلى قواعد البيانات القائمة
if (!q("SELECT 1 FROM settings WHERE key='migr:gate3'").get()) {
  const have = new Set(q('SELECT data FROM questions').all().map((r) => { const s = JSON.parse(r.data).source; return s ? s.bank + '#' + s.n : ''; }));
  const isGate = (b) => /^(بوابة تيمز|أفكّر كعالم|كتيب تيمز)/.test(String(b || ''));
  let n = 0;
  for (const j of JKEYS) {
    const f = path.join(CONTENT_DIR, j + '.json');
    if (!fs.existsSync(f)) continue;
    for (const it of JSON.parse(fs.readFileSync(f, 'utf8'))) {
      if (!it.source || !isGate(it.source.bank) || have.has(it.source.bank + '#' + it.source.n)) continue;
      try { const d = validateQuestion(it); insertQuestion(d, !d.issues.length); n++; } catch (e) { console.warn('تعذّر إدخال سؤال من البوابة:', e.message); }
    }
  }
  q("INSERT INTO settings(key,value) VALUES('migr:gate3','true')").run();
  if (n) console.log(`أُضيف ${n} سؤالًا من «بوابة تيمز» و«أفكّر كعالم».`);
}

// تحديث لمرة واحدة: بنك «رحلة القراءة» للصف الرابع (نصوص أصلية على نمط PIRLS) لقواعد البيانات القائمة
if (!q("SELECT 1 FROM settings WHERE key='migr:read1'").get()) {
  const f = path.join(CONTENT_DIR, 'read4.json');
  const have = new Set(q('SELECT data FROM questions').all().map((r) => { const s0 = JSON.parse(r.data).source; return s0 ? s0.bank + '#' + s0.n : ''; }));
  let n = 0;
  if (fs.existsSync(f)) for (const it of JSON.parse(fs.readFileSync(f, 'utf8'))) {
    if (!it.source || have.has(it.source.bank + '#' + it.source.n)) continue;
    try { const d = validateQuestion(it); insertQuestion(d, !d.issues.length); n++; } catch (e) { console.warn('تعذّر إدخال سؤال قراءة:', e.message); }
  }
  q("INSERT INTO settings(key,value) VALUES('migr:read1','true')").run();
  if (n) console.log(`أُضيف ${n} سؤالًا إلى رحلة القراءة.`);
}

// تحديث لمرة واحدة: بنكا «رحلة PISA» و«رحلة ICILS» للصف الثامن لقواعد البيانات القائمة
if (!q("SELECT 1 FROM settings WHERE key='migr:intl1'").get()) {
  const have = new Set(q('SELECT data FROM questions').all().map((r) => { const s0 = JSON.parse(r.data).source; return s0 ? s0.bank + '#' + s0.n : ''; }));
  let n = 0;
  for (const j of ['pisa8', 'icils8']) {
    const f = path.join(CONTENT_DIR, j + '.json'); if (!fs.existsSync(f)) continue;
    for (const it of JSON.parse(fs.readFileSync(f, 'utf8'))) {
      if (!it.source || have.has(it.source.bank + '#' + it.source.n)) continue;
      try { const d = validateQuestion(it); insertQuestion(d, !d.issues.length); n++; } catch (e) { console.warn('تعذّر إدخال سؤال دولي:', e.message); }
    }
  }
  q("INSERT INTO settings(key,value) VALUES('migr:intl1','true')").run();
  if (n) console.log(`أُضيف ${n} سؤالًا إلى رحلتي PISA وICILS.`);
}

// تحديث لمرة واحدة: إجابات نموذجية وكلمات مفتاحية للأسئلة المكتوبة التي كانت بلا إجابة نموذجية (للتصحيح المقترح)
if (!q("SELECT 1 FROM settings WHERE key='migr:models1'").get()) {
  const f = path.join(CONTENT_DIR, 'patches', 'models1.json');
  let n = 0;
  if (fs.existsSync(f)) {
    const P = JSON.parse(fs.readFileSync(f, 'utf8'));
    for (const r of q('SELECT id, data FROM questions').all()) {
      const d = JSON.parse(r.data);
      if (!d.source || d.source.bank !== P.bank) continue;
      const it = P.items.find((x) => x.n === d.source.n), p = it && d.parts && d.parts[it.part];
      if (!p || p.type !== 'open') continue;
      let ch = false;
      if (!String(p.model || '').trim()) { p.model = it.model; ch = true; }
      if (it.keys && !(p.keys || []).length) { p.keys = it.keys; ch = true; }
      if (ch) { q('UPDATE questions SET data=?, updated_at=? WHERE id=?').run(JSON.stringify(d), now(), r.id); n++; }
    }
  }
  q("INSERT INTO settings(key,value) VALUES('migr:models1','true')").run();
  if (n) console.log(`أُضيفت إجابات نموذجية إلى ${n} سؤالًا مكتوبًا.`);
}

// تحديث لمرة واحدة: بنك أسئلة المحاكاة التفاعلية (نمط eTIMSS) — منشورة مباشرة، ولا تتكرر
if (!q("SELECT 1 FROM settings WHERE key='migr:sim1'").get()) {
  const f = path.join(CONTENT_DIR, 'sim.json');
  let n = 0;
  if (fs.existsSync(f)) {
    const have = new Set(q('SELECT data FROM questions').all().map((r) => { const s0 = JSON.parse(r.data).source; return s0 ? s0.bank + '#' + s0.n : ''; }));
    for (const it of JSON.parse(fs.readFileSync(f, 'utf8'))) {
      if (!it.source || have.has(it.source.bank + '#' + it.source.n)) continue;
      try { const d = validateQuestion(it); insertQuestion(d, true); n++; } catch (e) { console.warn('تعذّر إدخال سؤال محاكاة:', e.message); }
    }
  }
  q("INSERT INTO settings(key,value) VALUES('migr:sim1','true')").run();
  if (n) console.log(`أُضيف ${n} سؤال محاكاة تفاعلية.`);
}

// تحديث لمرة واحدة: أسئلة «صح أو خطأ» و«إكمال الفراغ» التفاعلية — منشورة مباشرة، ولا تتكرر
if (!q("SELECT 1 FROM settings WHERE key='migr:sim2'").get()) {
  const f = path.join(CONTENT_DIR, 'sim2.json');
  let n = 0;
  if (fs.existsSync(f)) {
    const have = new Set(q('SELECT data FROM questions').all().map((r) => { const s0 = JSON.parse(r.data).source; return s0 ? s0.bank + '#' + s0.n : ''; }));
    for (const it of JSON.parse(fs.readFileSync(f, 'utf8'))) {
      if (!it.source || have.has(it.source.bank + '#' + it.source.n)) continue;
      try { const d = validateQuestion(it); insertQuestion(d, true); n++; } catch (e) { console.warn('تعذّر إدخال سؤال تفاعلي:', e.message); }
    }
  }
  q("INSERT INTO settings(key,value) VALUES('migr:sim2','true')").run();
  if (n) console.log(`أُضيف ${n} سؤالًا من «صح أو خطأ» و«إكمال الفراغ».`);
}

// تحديث لمرة واحدة: بنك الأسئلة التفاعلية الإضافي (كل نوع 10 أسئلة على الأقل لكل رحلة) — منشور، ولا يتكرر
if (!q("SELECT 1 FROM settings WHERE key='migr:sim3'").get()) {
  const f = path.join(CONTENT_DIR, 'sim3.json');
  let n = 0;
  if (fs.existsSync(f)) {
    const have = new Set(q('SELECT data FROM questions').all().map((r) => { const s0 = JSON.parse(r.data).source; return s0 ? s0.bank + '#' + s0.n : ''; }));
    for (const it of JSON.parse(fs.readFileSync(f, 'utf8'))) {
      if (!it.source || have.has(it.source.bank + '#' + it.source.n)) continue;
      try { const d = validateQuestion(it); insertQuestion(d, true); n++; } catch (e) { console.warn('تعذّر إدخال سؤال تفاعلي إضافي:', e.message); }
    }
  }
  q("INSERT INTO settings(key,value) VALUES('migr:sim3','true')").run();
  if (n) console.log(`أُضيف ${n} سؤالًا تفاعليًا إضافيًا.`);
}

// تحديث لمرة واحدة: أسئلة مقالية أصلية للصف الثامن (المرحلة الثالثة اختبار شامل) — منشورة، ولا تتكرر
if (!q("SELECT 1 FROM settings WHERE key='migr:essay1'").get()) {
  const f = path.join(CONTENT_DIR, 'essay.json');
  let n = 0;
  if (fs.existsSync(f)) {
    const have = new Set(q('SELECT data FROM questions').all().map((r) => { const s0 = JSON.parse(r.data).source; return s0 ? s0.bank + '#' + s0.n : ''; }));
    for (const it of JSON.parse(fs.readFileSync(f, 'utf8'))) {
      if (!it.source || have.has(it.source.bank + '#' + it.source.n)) continue;
      try { const d = validateQuestion(it); insertQuestion(d, true); n++; } catch (e) { console.warn('تعذّر إدخال سؤال مقالي:', e.message); }
    }
  }
  q("INSERT INTO settings(key,value) VALUES('migr:essay1','true')").run();
  if (n) console.log(`أُضيف ${n} سؤالًا مقاليًا للمرحلة الثالثة.`);
}

// تحديث لمرة واحدة: أسئلة بأنواع eTIMSS الجديدة (اضغط على الصورة، اسحب رؤوس الشكل، تمثيل بالأعمدة مع تسمية وعنوان) — منشورة، ولا تتكرر
if (!q("SELECT 1 FROM settings WHERE key='migr:sim4'").get()) {
  const f = path.join(CONTENT_DIR, 'sim4.json');
  let n = 0;
  if (fs.existsSync(f)) {
    const have = new Set(q('SELECT data FROM questions').all().map((r) => { const s0 = JSON.parse(r.data).source; return s0 ? s0.bank + '#' + s0.n : ''; }));
    for (const it of JSON.parse(fs.readFileSync(f, 'utf8'))) {
      if (!it.source || have.has(it.source.bank + '#' + it.source.n)) continue;
      try { const d = validateQuestion(it); insertQuestion(d, true); n++; } catch (e) { console.warn('تعذّر إدخال سؤال eTIMSS:', e.message); }
    }
  }
  q("INSERT INTO settings(key,value) VALUES('migr:sim4','true')").run();
  if (n) console.log(`أُضيف ${n} سؤالًا بأنواع eTIMSS الجديدة.`);
}

// تحديث لمرة واحدة: أسئلة البلاطات والتجارب الافتراضية (مهام الاستقصاء) — منشورة، ولا تتكرر
if (!q("SELECT 1 FROM settings WHERE key='migr:sim5'").get()) {
  const f = path.join(CONTENT_DIR, 'sim5.json');
  let n = 0;
  if (fs.existsSync(f)) {
    const have = new Set(q('SELECT data FROM questions').all().map((r) => { const s0 = JSON.parse(r.data).source; return s0 ? s0.bank + '#' + s0.n : ''; }));
    for (const it of JSON.parse(fs.readFileSync(f, 'utf8'))) {
      if (!it.source || have.has(it.source.bank + '#' + it.source.n)) continue;
      try { const d = validateQuestion(it); insertQuestion(d, true); n++; } catch (e) { console.warn('تعذّر إدخال سؤال بلاطات/تجربة:', e.message); }
    }
  }
  q("INSERT INTO settings(key,value) VALUES('migr:sim5','true')").run();
  if (n) console.log(`أُضيف ${n} سؤالًا للبلاطات والتجارب الافتراضية.`);
}
// تجربة انتشار الصبغة في الماء الساخن والبارد (معمل افتراضي متحرك)
if (!q("SELECT 1 FROM settings WHERE key='migr:sim6'").get()) {
  const f = path.join(CONTENT_DIR, 'sim6.json');
  let n = 0;
  if (fs.existsSync(f)) {
    const have = new Set(q('SELECT data FROM questions').all().map((r) => { const s0 = JSON.parse(r.data).source; return s0 ? s0.bank + '#' + s0.n : ''; }));
    for (const it of JSON.parse(fs.readFileSync(f, 'utf8'))) {
      if (!it.source || have.has(it.source.bank + '#' + it.source.n)) continue;
      try { const d = validateQuestion(it); insertQuestion(d, true); n++; } catch (e) { console.warn('تعذّر إدخال سؤال المعمل:', e.message); }
    }
  }
  q("INSERT INTO settings(key,value) VALUES('migr:sim6','true')").run();
  if (n) console.log(`أُضيف ${n} سؤالًا لمعمل انتشار الصبغة.`);
}
// معملا الضوء والظل، والمغناطيس
if (!q("SELECT 1 FROM settings WHERE key='migr:sim7'").get()) {
  const f = path.join(CONTENT_DIR, 'sim7.json');
  let n = 0;
  if (fs.existsSync(f)) {
    const have = new Set(q('SELECT data FROM questions').all().map((r) => { const s0 = JSON.parse(r.data).source; return s0 ? s0.bank + '#' + s0.n : ''; }));
    for (const it of JSON.parse(fs.readFileSync(f, 'utf8'))) {
      if (!it.source || have.has(it.source.bank + '#' + it.source.n)) continue;
      try { const d = validateQuestion(it); insertQuestion(d, true); n++; } catch (e) { console.warn('تعذّر إدخال سؤال المعمل:', e.message); }
    }
  }
  q("INSERT INTO settings(key,value) VALUES('migr:sim7','true')").run();
  if (n) console.log(`أُضيف ${n} سؤالًا لمعملي الضوء والظل والمغناطيس.`);
}

if (require.main === module) server.listen(PORT, () => console.log(`رحلة تايمز تعمل على: http://localhost:${PORT}`));

module.exports = { server, db, getStage, setStage, getSettings };
