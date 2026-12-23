'use strict';
/*
 * اختبار المنصة كاملة على قاعدة بيانات مؤقتة:
 * محرك التصحيح لكل أنواع الأسئلة ← بنك TIMSS المستورد ← رحلة طالب الثامن في الرياضيات (هندسة)
 * ← تصحيح يدوي لجزء مفتوح ← الرخصة ← فتح السفينة في موعدها ← الاختبار النهائي والتسليم عند الإغلاق
 * ← التغذية الراجعة والوسام والترتيب ← عزل رحلات الصف الرابع والعلوم ← الصلاحيات.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rihla-test-'));
process.env.DATA_DIR = tmp;
const S = require('../public/js/shared.js');
const { sanitize } = require('../tools/sanitize.js');
const { server, db } = require('../server.js');

let base;
const results = [];
const step = async (name, fn) => {
  try { await fn(); results.push(true); console.log('  ✓', name); }
  catch (e) { results.push(false); console.log('  ✗', name, '\n    ', e.message); }
};
function client() {
  let cookie = '';
  const call = async (method, p, body) => {
    const res = await fetch(base + p, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const sc = res.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    const ct = res.headers.get('content-type') || '';
    return { status: res.status, data: ct.includes('json') ? await res.json() : await res.arrayBuffer() };
  };
  return { cookie: () => cookie, get: (p) => call('GET', p), post: (p, b) => call('POST', p, b || {}), put: (p, b) => call('PUT', p, b), del: (p) => call('DELETE', p), login: (u, pw) => call('POST', '/api/login', { username: u, password: pw }) };
}
const ok = (r, msg) => { assert.equal(r.status, 200, `${msg || ''} → ${r.status} ${JSON.stringify(r.data).slice(0, 240)}`); return r.data; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** يبني إجابة صحيحة تمامًا لأي جزء من مفتاحه (يستخدمه الاختبار مع النسخة الكاملة من المصحح) */
function correctAnswer(p) {
  switch (p.type) {
    case 'choice': return p.a;
    case 'multi': return p.a;
    case 'num': return String(p.a[0]);
    case 'nums': return p.rows.map((r) => String(r.a));
    case 'short': return p.acc.slice(0, p.n || 1).join(' و ');
    case 'match': return p.rows.map((r) => r.a);
    case 'grid': return p.a;
    case 'open': return 'إجابة مفتوحة مفصلة';
    case 'clock': case 'numline': return [].concat(p.a)[0];
    case 'order': case 'classify': return p.a.slice();
    case 'bars': return p.labelAt !== undefined || p.titleAcc ? { v: p.a.slice(), lab: (p.labelAcc || [''])[0], title: (p.titleAcc || [''])[0] } : p.a.slice();
    case 'hotspot': return p.a.slice();
    case 'experiment': return { s: Array.from({ length: p.n }, (_, k) => Object.fromEntries(p.vars.map((V) => [V.k, V.k === p.a.vary ? V.opts[k] : V.opts[0]]))), ran: true };
    case 'tiles': { // تغطية بالتراجع: أول خلية فارغة (الأدنى ثم الأيسر) تُملأ بأي بلاطة مناسبة
      const target = new Set(p.target.map((c) => c[0] + ',' + c[1])), used = new Set(), left = p.tiles.map((t) => t.n), out = [];
      const first = () => [...target].filter((k) => !used.has(k)).map((k) => k.split(',').map(Number)).sort((a, b) => a[1] - b[1] || a[0] - b[0])[0];
      const go = () => {
        const c = first(); if (!c) return true;
        for (let t = 0; t < p.tiles.length; t++) for (const r of [0, 1]) {
          if (!left[t]) continue; const it = { t, x: c[0], y: c[1], r }, cells = S.tileCells(p, it);
          if (!cells.every((k) => target.has(k) && !used.has(k))) continue;
          cells.forEach((k) => used.add(k)); left[t]--; out.push(it);
          if (go()) return true;
          cells.forEach((k) => used.delete(k)); left[t]++; out.pop();
        }
        return false;
      };
      return go() ? out : null;
    }
    case 'shape': { // يبحث عن شكل على الشبكة يحقق الشروط: مستطيلات، ومتوازيات أضلاع، ومثلثات قاعدتها أفقية
      const C = p.gw, R = p.gh, ok = (ps) => S.gradePart({ ...p, pts: 1 }, ps).points === 1;
      for (let b = 1; b <= C; b++) for (let h = 1; h <= R; h++) {
        if (p.n === 4) for (let sh = 0; b + sh <= C; sh++) { const ps = [[0, 0], [b, 0], [b + sh, h], [sh, h]]; if (ok(ps)) return ps; }
        if (p.n === 3) for (let x = 0; x <= C; x++) { const ps = [[0, 0], [b, 0], [x, h]]; if (ok(ps)) return ps; }
      }
      return null;
    }
    case 'point': { const a = p.a; if (a.pts) return a.pts; if (a.slope !== undefined) { const F = p.fixed[a.through || 0]; return [[F.x + 1, F.y + a.slope]]; } return p.n === 2 ? [[0, a.b], [1, a.m + a.b]] : [[0, a.b]]; }
    case 'balance': {
      const target = [].concat(p.a)[0], ws = p.weights;
      const rec = (i, left) => { if (Math.abs(left) < 1e-9) return ws.map(() => 0); if (i >= ws.length || left < 0) return null; for (let c = Math.min(ws[i].n, Math.floor(left / ws[i].m + 1e-9)); c >= 0; c--) { const r = rec(i + 1, left - c * ws[i].m); if (r) { r[i] = c; return r; } } return null; };
      return rec(0, target);
    }
    case 'circuit': return solveCircuit(p);
    case 'tf': return !!p.a;
    case 'cloze': return p.slots.map((x) => (x.t === 'sel' ? x.a : x.t === 'num' ? String(x.a) : x.acc[0]));
    default: return null;
  }
}
/** يجد توصيلًا يحقق هدف الدائرة: حلقة توالٍ، أو فروع توازٍ، أو مزيج مع المفتاح في فرع واحد */
// حلول مرجعية لدوائر البنك الإضافي (من ملف المحتوى؛ لا تُخزَّن في قاعدة البيانات)
const SIM3_SOLS = (() => { try { return require('../content/sim3.json').flatMap((q) => q.parts).filter((p) => p.type === 'circuit' && p.sol).map((p) => p.sol); } catch { return []; } })();
function solveCircuit(p) {
  for (const w of SIM3_SOLS) if (S.circuitGoalMet(p, { w, s: {} })) return { w, s: {} };
  const B = p.comps.find((c) => c.kind === 'battery').id, others = p.comps.filter((c) => c.kind !== 'battery').map((c) => c.id);
  const series = (ids) => { const w = []; let prev = B + ':0'; for (const id of ids) { w.push([prev, id + ':0']); prev = id + ':1'; } w.push([prev, B + ':1']); return w; };
  const subsets = (arr) => arr.reduce((acc, x) => acc.concat(acc.map((s) => [...s, x])), [[]]).filter((s) => s.length);
  const perms = (arr) => (arr.length <= 1 ? [arr] : arr.flatMap((x, i) => perms([...arr.slice(0, i), ...arr.slice(i + 1)]).map((r) => [x, ...r])));
  const cands = [];
  for (const s of subsets(others)) for (const pr of perms(s)) cands.push(series(pr));
  // فروع توازٍ: كل فرع سلسلة صغيرة من عنصر أو عنصرين
  const sw = others.filter((id) => p.comps.find((c) => c.id === id).kind === 'switch');
  const loads = others.filter((id) => !sw.includes(id));
  for (const s of subsets(loads)) {
    const base = s.flatMap((id) => [[B + ':0', id + ':0'], [id + ':1', B + ':1']]);
    cands.push(base);
    for (const k of sw) for (const id of s) cands.push([...s.filter((x) => x !== id).flatMap((x) => [[B + ':0', x + ':0'], [x + ':1', B + ':1']]), [B + ':0', k + ':0'], [k + ':1', id + ':0'], [id + ':1', B + ':1']]);
  }
  for (const w of cands) if (S.circuitGoalMet(p, { w, s: {} })) return { w, s: {} };
  return { w: [], s: {} };
}

(async () => {
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
  console.log('محرك التصحيح:');
  await step('اختيار، متعدد، عددي بصيغ عربية وكسور', () => {
    assert.equal(S.gradePart({ type: 'choice', a: 2, pts: 1 }, 2).points, 1);
    assert.equal(S.gradePart({ type: 'choice', a: 2, pts: 1 }, 1).points, 0);
    assert.equal(S.gradePart({ type: 'multi', a: [0, 2], pts: 2 }, [2, 0]).points, 2);
    assert.equal(S.gradePart({ type: 'multi', a: [0, 2], pts: 2 }, [0]).points, 0);
    assert.equal(S.gradePart({ type: 'num', a: [0.5], pts: 1 }, '١/٢').points, 1);
    assert.equal(S.gradePart({ type: 'num', a: [4.2, 4200], pts: 1 }, '4200').points, 1);
    assert.equal(S.gradePart({ type: 'num', a: [36.87], tol: 2, pts: 1 }, '٣٧').points, 1);
  });
  await step('توصيل وجدول وعدة أعداد بدرجات جزئية', () => {
    const m = { type: 'match', pts: 3, opts: ['a', 'b', 'c'], rows: [{ a: 0 }, { a: 1 }, { a: 2 }] };
    assert.equal(S.gradePart(m, [0, 1, 2]).points, 3);
    assert.equal(S.gradePart(m, [0, 2, 1]).points, 1);
    const g = { type: 'grid', pts: 3, a: [[1, 0, 0], [1, 1, 0], [0, 0, 1]] };
    assert.equal(S.gradePart(g, [[1, 0, 0], [1, 1, 0], [0, 0, 1]]).points, 3);
    assert.equal(S.gradePart(g, [[1, 0, 0], [0, 1, 0], [0, 0, 1]]).points, 2);
    assert.equal(S.gradePart({ type: 'nums', pts: 2, rows: [{ a: 5 }, { a: 8 }] }, ['5', '٨']).points, 2);
  });
  await step('الإجابة القصيرة: تطبيع عربي، وغير المطابق يُحال للمصحح', () => {
    const p = { type: 'short', pts: 1, acc: ['يقل', 'ينخفض'], n: 1 };
    assert.equal(S.gradePart(p, 'يَقِلُّ معدل التمثيل الضوئي').points, 1);
    assert.ok(S.gradePart(p, 'يتوقف تمامًا').pending);
    assert.equal(S.gradePart({ type: 'short', pts: 1, acc: ['عطارد', 'زهره', 'مريخ'], n: 2 }, 'الزُّهرة والمرّيخ').points, 1);
    assert.ok(S.gradePart({ type: 'open', pts: 2 }, 'نص').pending);
    assert.equal(S.gradePart({ type: 'open', pts: 2 }, '').points, 0);
  });
  await step('الانعكاس والتوقيت العُماني', () => {
    assert.deepEqual(S.reflectPoint({ x: 2, y: 3 }, 'y'), { x: -2, y: 3 });
    assert.equal(new Date(S.omanLocalToUtc('2026-11-15T08:00')).toISOString(), '2026-11-15T04:00:00.000Z');
  });
  await step('المعقِّم يحذف السكربتات والأحداث ويُبقي الكسور والصور المحلية', () => {
    const out = sanitize('<p onclick="x()">أ<script>alert(1)</script><span class="frac"><span>1</span><span>2</span></span><img src="/api/media/a.png"><img src="https://evil/x.png"><a href="javascript:x">r</a></p>');
    assert.ok(!/script|onclick|evil|javascript/.test(out));
    assert.ok(out.includes('class="frac"') && out.includes('/api/media/a.png'));
  });

  console.log('بنك أسئلة TIMSS:');
  const st = client(), st4 = client(), gr = client(), ad = client();
  ok(await st.login('talib8', '1234')); ok(await st4.login('talib4', '1234'));
  ok(await gr.login('musahih', 'grader123')); ok(await ad.login('admin', 'admin123'));
  await step('استيراد البنوك الأربعة: الأسئلة السليمة منشورة والمعلَّمة مسودات', async () => {
    const o = ok(await ad.get('/api/admin/overview'));
    const total = Object.values(o.counts).reduce((s, c) => s + c.total, 0);
    const pub = Object.values(o.counts).reduce((s, c) => s + c.published, 0);
    const inFiles = ['math4', 'sci4', 'math8', 'sci8', 'read4', 'pisa8', 'icils8', 'sim', 'sim2', 'sim3', 'sim4', 'sim5', 'sim6', 'sim7', 'essay'].reduce((s, j) => s + require('../content/' + j + '.json').length, 0);
    assert.equal(total, inFiles);
    assert.ok(pub >= 250, 'منشور: ' + pub);
    for (const j of ['math4', 'sci4', 'math8', 'sci8', 'read4', 'pisa8', 'icils8']) for (const d of Object.keys(S.JOURNEYS[j].tracks)) assert.ok((o.counts[j].domains[d] || {}).published >= 6, `${j}/${d}`);
  });
  await step('لا يمكن نشر سؤال عليه ملاحظات مراجعة', async () => {
    const list = ok(await ad.get('/api/admin/questions?journey=math4'));
    const flagged = list.find((x) => x.issues.length);
    assert.ok(flagged);
    assert.equal((await ad.put(`/api/admin/questions/${flagged.id}`, { published: true })).status, 409);
  });

  console.log('رحلة طالب الصف الثامن (الرياضيات):');
  let j, castleId, att;
  await step('الطالب يرى رحلتي صفه فقط (رياضيات وعلوم الثامن)', async () => {
    j = ok(await st.get('/api/me/journeys'));
    assert.deepEqual(Object.keys(j.journeys), ['math8', 'sci8']); // المنصة مخصّصة لـ TIMSS
    assert.equal(j.journeys.math8.stages.castle.reason, 'need_track');
    assert.equal(j.journeys.math8.stages.ship.reason, 'prereq');
    assert.equal(Object.keys(j.journeys.math8.tracks).length, 4);
    assert.equal((await st.post('/api/me/track', { journey: 'math4', track: 'numbers' })).status, 400);
  });
  await step('اختيار باب الهندسة وسحب ٦ أسئلة من مجال الهندسة، مع حجب المفاتيح', async () => {
    ok(await st.post('/api/me/track', { journey: 'math8', track: 'geometry' }));
    castleId = ok(await st.post('/api/attempts/start', { journey: 'math8', stage: 'castle' })).id;
    att = ok(await st.get(`/api/attempts/${castleId}`));
    assert.equal(att.questions.length, 6);
    assert.ok(att.questions.every((q) => q.domain === 'geometry'));
    for (const q of att.questions) {
      assert.equal(q.explanation, undefined);
      for (const p of q.parts) { assert.equal(p.a, undefined); assert.equal(p.acc, undefined); if (Array.isArray(p.rows)) assert.ok(p.rows.every((r) => r.a === undefined)); }
    }
    assert.equal(att.deadline - att.startedAt, 25 * 60000);
  });
  let full;
  await step('الإجابة عن كل الأجزاء مع رسم P(2،3) وصورتها P′(−2،3) على السبورة', async () => {
    full = ok(await gr.get(`/api/attempts/${castleId}`)); // نسخة المصحح فيها المفاتيح
    const P = { id: 'o1', t: 'pt', x: 2, y: 3, label: 'P' }, r = S.reflectPoint(P, 'y');
    const board = { objects: [P, { id: 'o2', t: 'pt', x: r.x, y: r.y, label: S.primeLabel('P'), img: true }], coord: { on: true, step: 1 } };
    const items = full.questions.map((q, n) => ({ qid: q.id, parts: Object.fromEntries(q.parts.map((p, i) => [i, correctAnswer(p)])), ...(n === 0 ? { board } : {}) }));
    ok(await st.put(`/api/attempts/${castleId}/answers`, { items }));
    const again = ok(await st.get(`/api/attempts/${castleId}`));
    assert.equal(again.deadline, att.deadline, 'المؤقت ثابت بعد التحديث');
    assert.equal(again.answers[full.questions[0].id].board.objects[1].x, -2);
  });
  await step('التسليم: تصحيح آلي، والأجزاء المفتوحة تنتظر المصحح', async () => {
    const v = ok(await st.post(`/api/attempts/${castleId}/submit`));
    const hasManual = full.questions.some((q) => q.parts.some((p) => p.type === 'open' || p.type === 'draw'));
    assert.equal(v.status, hasManual ? 'pending_grading' : 'graded');
    if (hasManual) {
      const qq = ok(await gr.get('/api/grading/queue'));
      assert.ok(qq.find((x) => x.id === castleId));
      const items = [];
      full.questions.forEach((q) => q.parts.forEach((p, i) => { if (p.type === 'open' || p.type === 'draw') items.push({ qid: q.id, part: i, points: p.pts, comment: 'أحسنت' }); }));
      const g = ok(await gr.post(`/api/grading/${castleId}`, { items }));
      assert.equal(g.status, 'graded');
    }
    const res = ok(await st.get(`/api/attempts/${castleId}`));
    assert.equal(res.result.percent, 100, JSON.stringify(res.result).slice(0, 300));
    const keyShown = (p) => p.a !== undefined || (Array.isArray(p.rows) && p.rows.every((r) => r.a !== undefined)) || p.acc !== undefined || (p.type === 'cloze' && p.slots.every((x) => x.a !== undefined || x.acc !== undefined)) || p.type === 'open' || p.type === 'draw' || p.type === 'tiles';
    assert.ok(res.questions.every((q) => q.parts.every(keyShown)), 'المفاتيح تظهر بعد النشر');
  });
  await step('رخصة الانتقال باسم الطالب ومدرسته ومساره، وفتح السفينة', async () => {
    j = ok(await st.get('/api/me/journeys'));
    const lic = j.journeys.math8.license;
    assert.equal(lic.name, 'سالم بن خالد الحارثي');
    assert.equal(lic.trackName, 'الهندسة');
    assert.equal(lic.school, 'مدرسة الإمام جابر بن زيد للتعليم الأساسي');
    assert.equal(lic.phrase, 'بعلمك وطموحك تُسهم في بناء مستقبل عُمان.');
    assert.ok(j.journeys.math8.stages.ship.canStart);
    assert.equal(j.journeys.sci8.stages.ship.state, 'locked', 'رحلة العلوم مستقلة');
  });
  await step('السفينة لا تُفتح قبل موعدها، وتُفتح عند حلوله، وأسئلتها جديدة وموزعة على المجالات', async () => {
    const o = ok(await ad.get('/api/admin/overview')), orig = o.stages.math8.ship.openAt;
    ok(await ad.put('/api/admin/stages/math8/ship', { openAt: Date.now() + 1500 }));
    assert.equal(ok(await st.get('/api/me/journeys')).journeys.math8.stages.ship.reason, 'not_open');
    assert.equal((await st.post('/api/attempts/start', { journey: 'math8', stage: 'ship' })).status, 403);
    await sleep(1700);
    const id = ok(await st.post('/api/attempts/start', { journey: 'math8', stage: 'ship' })).id;
    ok(await ad.put('/api/admin/stages/math8/ship', { openAt: orig }));
    const sv = ok(await gr.get(`/api/attempts/${id}`));
    assert.equal(sv.questions.length, 8);
    assert.equal(new Set(sv.questions.map((q) => q.domain)).size, 4, 'موزعة على المجالات الأربعة');
    const seen = new Set(full.questions.map((q) => q.id));
    assert.ok(sv.questions.every((q) => !seen.has(q.id)), 'لا تكرار لأسئلة القلعة');
    const items = sv.questions.map((q) => ({ qid: q.id, parts: Object.fromEntries(q.parts.map((p, i) => [i, correctAnswer(p)])) }));
    ok(await st.put(`/api/attempts/${id}/answers`, { items }));
    let v = ok(await st.post(`/api/attempts/${id}/submit`));
    if (v.status === 'pending_grading') {
      const its = []; sv.questions.forEach((q) => q.parts.forEach((p, i) => { if (['open', 'draw', 'short'].includes(p.type)) its.push({ qid: q.id, part: i, points: p.pts }); }));
      v = ok(await gr.post(`/api/grading/${id}`, { items: its }));
    }
    assert.equal(v.status, 'graded');
    assert.ok(ok(await st.get('/api/me/journeys')).journeys.math8.stages.khanjar.canStart);
  });
  let kid;
  await step('الاختبار النهائي: الإغلاق العام قبل نهاية المؤقت يسلّم الإجابات المحفوظة', async () => {
    ok(await ad.put('/api/admin/stages/math8/khanjar', { closeAt: Date.now() + 2500, feedbackMode: 'after_close' }));
    kid = ok(await st.post('/api/attempts/start', { journey: 'math8', stage: 'khanjar' })).id;
    const kv = ok(await gr.get(`/api/attempts/${kid}`));
    assert.equal(kv.questions.length, 12);
    assert.ok(kv.deadline <= Date.now() + 2600);
    const items = kv.questions.map((q) => ({ qid: q.id, parts: Object.fromEntries(q.parts.map((p, i) => [i, correctAnswer(p)])) }));
    ok(await st.put(`/api/attempts/${kid}/answers`, { items }));
    const before = ok(await st.get(`/api/attempts/${kid}`));
    assert.equal(before.released, false);
    await sleep(3000);
    const after = ok(await st.get(`/api/attempts/${kid}`));
    assert.notEqual(after.status, 'in_progress');
    assert.equal(after.submitReason, 'closed');
    assert.equal((await st.put(`/api/attempts/${kid}/answers`, { qid: kv.questions[0].id, parts: { 0: '1' } })).status, 409);
  });
  await step('التغذية الراجعة بعد الإغلاق، والوسام، والمركز بعد الاعتماد والنشر', async () => {
    const kv = ok(await gr.get(`/api/attempts/${kid}`));
    if (kv.status === 'pending_grading') {
      const its = []; kv.questions.forEach((q) => q.parts.forEach((p, i) => { const s = kv.result.scores[q.id].parts[i]; if (s.pending) its.push({ qid: q.id, part: i, points: p.pts }); }));
      ok(await gr.post(`/api/grading/${kid}`, { items: its }));
    }
    const v = ok(await st.get(`/api/attempts/${kid}`));
    assert.ok(v.released); assert.equal(v.result.percent, 100);
    assert.ok(v.questions.some((q) => q.cog), 'المجال المعرفي يظهر بعد النشر');
    j = ok(await st.get('/api/me/journeys'));
    assert.ok(j.journeys.math8.badge);
    assert.equal(j.journeys.math8.final.rank, null);
    ok(await ad.put('/api/admin/settings', { rankingApproved: true, leaderboardPublished: true }));
    assert.equal(ok(await st.get('/api/me/journeys')).journeys.math8.final.rank, 1);
    assert.ok(ok(await st.get('/api/leaderboard/math8')).rows[0].me);
  });
  await step('تحليل الإتقان حسب المجال والمجال المعرفي', async () => {
    const ins = ok(await ad.get('/api/admin/insights/math8'));
    assert.ok(ins.domain.geometry && ins.domain.geometry.max > 0);
    assert.ok(Object.keys(ins.cog).length >= 1);
  });

  console.log('الصف الرابع والعلوم والصلاحيات:');
  await step('طالب الرابع يرى رحلتي الرابع بثلاثة أبواب، ولا يصل لأسئلة الثامن', async () => {
    const d = ok(await st4.get('/api/me/journeys'));
    assert.deepEqual(Object.keys(d.journeys), ['math4', 'sci4']);
    assert.equal(Object.keys(d.journeys.sci4.tracks).length, 3);
    ok(await st4.post('/api/me/track', { journey: 'sci4', track: 'life' }));
    const id = ok(await st4.post('/api/attempts/start', { journey: 'sci4', stage: 'castle' })).id;
    const a = ok(await st4.get(`/api/attempts/${id}`));
    assert.ok(a.questions.length === 6 && a.questions.every((q) => q.domain === 'life'));
    assert.equal(a.grade, '4');
    assert.equal((await st4.get(`/api/attempts/${castleId}`)).status, 403);
    assert.equal((await st4.post('/api/attempts/start', { journey: 'math8', stage: 'castle' })).status, 403);
  });
  await step('الصلاحيات: الطالب والمصحح لا يصلان إلى الإدارة', async () => {
    assert.equal((await st.get('/api/admin/overview')).status, 403);
    assert.equal((await gr.get('/api/admin/questions?journey=math8')).status, 403);
    assert.equal((await st.get('/api/grading/queue')).status, 403);
    assert.equal((await client().get('/api/media/sci8-c_water.jpg')).status, 401);
    assert.equal((await st.get('/api/media/sci8-c_water.jpg')).status, 200);
  });
  await step('تعديل السؤال يعقّم HTML ويرفع رقم النسخة، والمحاولات القديمة تحتفظ بنسختها', async () => {
    const q = full.questions[0];
    const cur = ok(await ad.get('/api/admin/questions?journey=math8')).find((x) => x.id === q.id);
    const upd = ok(await ad.put(`/api/admin/questions/${q.id}`, { ...cur, stem: '<p>نص معدّل<script>x</script></p>' }));
    assert.equal(upd.version, cur.version + 1);
    assert.ok(!upd.stem.includes('script'));
    const old = ok(await gr.get(`/api/attempts/${castleId}`));
    assert.notEqual(old.questions.find((x) => x.id === q.id).stem, upd.stem);
  });
  await step('استيراد طلبة (اسم + مدرسة) مع توليد الحسابات، وتخطي المكرر، والدخول بالحساب المولَّد', async () => {
    const r = ok(await ad.post('/api/admin/users/import', { grade: '4', students: [
      { name: 'أحمد بن علي الهنائي', school: 'مدرسة الخابورة' },
      { name: 'فاطمة بنت سعيد', school: 'مدرسة الخابورة', grade: '٨' },
      { name: 'مريم بنت سالم البلوشية', school: 'مدرسة الإمام جابر بن زيد للتعليم الأساسي' }, // موجودة مسبقًا (talib4)
      { name: 'طالب بصف خاطئ', school: 'س', grade: '6' },
      { name: '', school: 'سطر فارغ' },
    ] }));
    assert.equal(r.created.length, 2);
    assert.equal(r.skipped.length, 1);
    assert.equal(r.errors.length, 1);
    const [a, f] = r.created;
    assert.match(a.username, /^4\d{5}$/); assert.match(f.username, /^8\d{5}$/);
    assert.match(a.password, /^\d{6}$/);
    assert.equal(f.grade, '8');
    const c = client();
    ok(await c.login(a.username, a.password));
    const jj = ok(await c.get('/api/me/journeys'));
    assert.deepEqual(Object.keys(jj.journeys), ['math4', 'sci4']);
    assert.equal(jj.user.school, 'مدرسة الخابورة');
    const re = ok(await ad.post('/api/admin/users/reset-passwords', { ids: [jj.user.id] }));
    assert.notEqual(re.users[0].password, a.password);
    assert.equal((await client().login(a.username, a.password)).status, 401, 'كلمة المرور القديمة توقفت');
    ok(await client().login(a.username, re.users[0].password));
    assert.equal((await st.post('/api/admin/users/import', { students: [{ name: 'x', school: 'y' }] })).status, 403);
  });
  await step('روابط الفيديو: يوتيوب وDrive مقبولة وغيرها مرفوض', () => {
    assert.equal(S.videoEmbed('https://www.youtube.com/watch?v=dQw4w9WgXcQ').provider, 'youtube');
    assert.equal(S.videoEmbed('https://youtu.be/dQw4w9WgXcQ?t=30').id, 'dQw4w9WgXcQ');
    assert.equal(S.videoEmbed('https://www.youtube.com/shorts/dQw4w9WgXcQ').embed, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0');
    assert.equal(S.videoEmbed('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view?usp=sharing').provider, 'drive');
    assert.equal(S.videoEmbed('https://evil.example.com/watch?v=dQw4w9WgXcQ'), null);
    assert.equal(S.videoEmbed('javascript:alert(1)'), null);
  });
  await step('فيديو شرح السؤال لا يظهر أثناء المحاولة ويظهر بعد نشر النتيجة', async () => {
    const vid = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
    const qs = ok(await ad.get('/api/admin/questions?journey=math4')).filter((x) => x.domain === 'data' && x.published);
    for (const x of qs) ok(await ad.put(`/api/admin/questions/${x.id}`, { ...x, video: vid }));
    assert.equal((await ad.put(`/api/admin/questions/${qs[0].id}`, { ...qs[0], video: 'https://bad.example/v' })).status, 400);
    const r = ok(await ad.post('/api/admin/users/import', { grade: '4', students: [{ name: 'طالب الفيديو', school: 'مدرسة التجربة' }] }));
    const c = client(); ok(await c.login(r.created[0].username, r.created[0].password));
    ok(await c.post('/api/me/track', { journey: 'math4', track: 'data' }));
    const id = ok(await c.post('/api/attempts/start', { journey: 'math4', stage: 'castle' })).id;
    const during = ok(await c.get(`/api/attempts/${id}`));
    assert.ok(during.questions.every((x) => x.video === undefined), 'محجوب أثناء المحاولة');
    ok(await c.post(`/api/attempts/${id}/submit`));
    const after = ok(await c.get(`/api/attempts/${id}`));
    assert.ok(after.released);
    assert.ok(after.questions.every((x) => x.video === vid), 'يظهر بعد النشر');
  });
  await step('فيديوهات المراجعة لكل مجال: الحفظ والتحقق وحصرها على صف الطالب', async () => {
    assert.equal((await ad.put('/api/admin/videos/math8', { geometry: [{ title: 'x', url: 'https://bad.example/v' }] })).status, 400);
    assert.equal((await ad.put('/api/admin/videos/math8', { unknown: [] })).status, 400);
    ok(await ad.put('/api/admin/videos/math8', { geometry: [{ title: 'الانعكاس في المستوى الإحداثي', url: 'https://youtu.be/dQw4w9WgXcQ' }, { title: '', url: '' }] }));
    const v = ok(await st.get('/api/videos/math8'));
    assert.equal(v.geometry.length, 1);
    assert.equal(v.geometry[0].title, 'الانعكاس في المستوى الإحداثي');
    assert.equal((await st4.get('/api/videos/math8')).status, 403);
    assert.equal((await st.put('/api/admin/videos/math8', {})).status, 403);
    const o = ok(await ad.get('/api/admin/overview'));
    assert.ok(!Object.keys(o.settings).some((k) => k.startsWith('videos:')), 'لا تختلط بإعدادات المسابقة');
  });
  await step('تعادل الدرجات يعني الاشتراك في المركز، والمعيار لا يتغير بعد البدء', async () => {
    const t = Date.now();
    const { lastInsertRowid: uid } = db.prepare("INSERT INTO users(username,pass,role,name,grade,school,tracks,created_at) VALUES('s2','x','student','مريم سالم','8','مدرسة أخرى','{\"math8\":\"numbers\"}',?)").run(t);
    db.prepare("INSERT INTO attempts(user_id,journey,stage,track,started_at,submitted_at,status,snapshot,total,max,percent,passed,graded_at) VALUES(?,'math8','khanjar',null,?,?,'graded','[]',10,10,100,1,?)").run(uid, t, t, t);
    assert.deepEqual(ok(await ad.get('/api/admin/leaderboard/math8')).rows.filter((r) => r.final != null).map((r) => r.finalRank), [1, 1]);
    assert.equal((await ad.put('/api/admin/settings', { tieBreak: 'earlier_submit' })).status, 409);
  });

  await step('معركة الرحلة: حفظ الاختيار وقواعده، ومجموعة الوحوش بعد النجاح المنشور فقط', async () => {
    const me = ok(await st.get('/api/me/journeys'));
    const t = Date.now();
    const { lastInsertRowid: aid } = db.prepare("INSERT INTO attempts(user_id,journey,stage,track,started_at,deadline,status,snapshot) VALUES(?,'math8','khanjar',null,?,?,'in_progress','[]')").run(me.user.id, t, t + 6e5);
    assert.equal((await st.post(`/api/attempts/${aid}/battle`, { hero: 'boy', monster: 'cobra' })).status, 400, 'الخنجر للزعيم الأخير فقط');
    assert.equal((await st.post(`/api/attempts/${aid}/battle`, { hero: 'x', monster: 'dragon' })).status, 400);
    assert.equal((await st4.post(`/api/attempts/${aid}/battle`, { hero: 'girl', monster: 'dragon' })).status, 403, 'لا يختار لغيره');
    ok(await st.post(`/api/attempts/${aid}/battle`, { hero: 'girl', monster: 'dragon' }));
    assert.deepEqual(ok(await st.get(`/api/attempts/${aid}`)).battle, { hero: 'girl', monster: 'dragon' });
    assert.ok(!(ok(await st.get('/api/me/journeys')).collection || []).some((c) => c.monster === 'dragon'), 'لا يُضاف قبل النجاح');
    db.prepare("UPDATE attempts SET status='graded', submitted_at=?, total=10, max=10, percent=100, passed=1, graded_at=? WHERE id=?").run(t, t, aid);
    const col = ok(await st.get('/api/me/journeys')).collection;
    assert.ok(col.some((c) => c.monster === 'dragon' && c.stage === 'khanjar'), 'أُضيف بعد النجاح المنشور');
    // بعد التسليم لا يتغير الوحش المهزوم
    ok(await st.post(`/api/attempts/${aid}/battle`, { hero: 'boy', monster: 'dragon' }));
    assert.equal(ok(await st.get(`/api/attempts/${aid}`)).battle.hero, 'girl');
  });

  console.log('التصحيح الإلكتروني والحسم المبكر:');
  await step('«فسّر»: درجة كاملة آليًا عند ذكر الأفكار الأساسية، وغير ذلك للمصحح (لا صفر آلي)', () => {
    const p = { type: 'open', pts: 1, model: 'كانت 20° الساعة 8 و26° الساعة 10، فدرجة الحرارة نحو 23°.', keys: ['20', '26'] };
    const g = S.gradePart(p, 'لأنها كانت ٢٠ درجة الساعة 8 ثم 26 الساعة 10');
    assert.equal(g.points, 1); assert.ok(g.auto && g.kw);
    assert.ok(S.gradePart(p, 'كانت 20 درجة').pending, 'فكرة واحدة من فكرتين لا تكفي');
    assert.ok(S.gradePart(p, 'توقيت 8 و 10 دقايق').pending, 'غير المطابق للمصحح');
    const q = { type: 'open', pts: 1, keys: ['ابرد', 'بارد', 'شكل', 'مسك', 'يطفو', 'ذوب'] };
    assert.equal(S.gradePart(q, 'الثلج له شكل ثابت ويطفو فوق الماء').points, 1);
    assert.ok(S.gradePart(q, 'الثلج له شكل ثابت').pending, 'فكرة واحدة من عدة أفكار لا تكفي');
    assert.ok(S.gradePart({ type: 'open', pts: 1, model: 'أي شيء' }, 'إجابة طويلة صحيحة ربما').pending, 'بلا كلمات مفتاحية: للمصحح');
    assert.equal(S.gradePart(p, '').points, 0, 'الفارغ صفر');
  });
  await step('الحسم المبكر: ناجح أو لم يبلغ الحد فورًا عندما تكون النتيجة محسومة، والسفينة تُفتح دون انتظار المصحح', async () => {
    const mk = async (name) => {
      const r = ok(await ad.post('/api/admin/users/import', { grade: '4', students: [{ name, school: 'مدرسة الحسم' }] }));
      const c = client(); ok(await c.login(r.created[0].username, r.created[0].password));
      ok(await c.post('/api/me/track', { journey: 'math4', track: 'data' }));
      return { c, uid: db.prepare('SELECT id FROM users WHERE username=?').get(r.created[0].username).id };
    };
    // ٣ أسئلة اختيار (درجة لكل منها) + جزء «فسّر» واحد بلا كلمات مفتاحية مطابقة → يبقى للمصحح
    const snap = [1, 2, 3].map((n) => ({ id: 900000 + n, domain: 'data', parts: [{ type: 'choice', pts: 1, a: 0, opts: ['أ', 'ب'] }] }))
      .concat([{ id: 900004, domain: 'data', parts: [{ type: 'open', pts: 1, model: 'x', keys: ['كلمةنادرة'] }] }]);
    const run = async (who, right) => {
      const t = Date.now();
      const id = Number(db.prepare("INSERT INTO attempts(user_id,journey,stage,track,started_at,deadline,status,snapshot) VALUES(?,'math4','castle','data',?,?,'in_progress',?)").run(who.uid, t, t + 6e5, JSON.stringify(snap)).lastInsertRowid);
      const items = snap.map((q, n) => ({ qid: q.id, parts: { 0: q.parts[0].type === 'open' ? 'شرح لا يطابق' : n < right ? 0 : 1 } }));
      ok(await who.c.put(`/api/attempts/${id}/answers`, { items }));
      return { id, v: ok(await who.c.post(`/api/attempts/${id}/submit`)) };
    };
    const A = await mk('طالب ناجح محسوم'), a = await run(A, 3);
    assert.equal(a.v.status, 'pending_grading');
    assert.ok(a.v.result.decided && a.v.result.passed, 'ناجح محسوم (75٪ قبل تصحيح الجزء المفتوح)');
    const ja = ok(await A.c.get('/api/me/journeys')).journeys.math4;
    assert.equal(ja.stages.castle.state, 'completed'); assert.ok(ja.stages.ship.canStart, 'السفينة مفتوحة فورًا'); assert.ok(ja.license, 'الرخصة');
    assert.ok(ok(await gr.get('/api/grading/queue')).find((x) => x.id === a.id), 'ما زالت في قائمة المصحح');
    const g = ok(await gr.post(`/api/grading/${a.id}`, { items: [{ qid: 900004, part: 0, points: 0 }] }));
    assert.equal(g.status, 'graded'); assert.equal(g.result.passed, true, 'التصحيح لا يقلب النتيجة المحسومة');
    const B = await mk('طالب لم يبلغ'), b = await run(B, 0);
    assert.ok(b.v.result.decided && b.v.result.passed === false, 'حتى الدرجة الكاملة للجزء المتبقي (25٪) لا تكفي');
    assert.equal(ok(await B.c.get('/api/me/journeys')).journeys.math4.stages.ship.reason, 'prereq');
    const C = await mk('طالب غير محسوم'), c = await run(C, 2);
    assert.ok(c.v.result.pending && !c.v.result.decided, '50٪ الآن و75٪ إن صح الجزء المفتوح: ينتظر المصحح');
    assert.equal(ok(await C.c.get('/api/me/journeys')).journeys.math4.stages.ship.reason, 'prereq');
  });
  console.log('ميزات المعلم والطالب الجديدة:');
  await step('TIMSS فقط: رحلات القراءة وPISA وICILS مخفية عن الطلبة ولا تبدأ فيها محاولات', async () => {
    const r = ok(await ad.post('/api/admin/users/import', { grade: '4', students: [{ name: 'قارئة صغيرة', school: 'مدرسة القراءة', section: '1' }] }));
    const c = client(); ok(await c.login(r.created[0].username, r.created[0].password));
    const j = ok(await c.get('/api/me/journeys'));
    assert.ok(!j.journeys.read4, 'رحلة القراءة مخفية');
    const x = await c.post('/api/attempts/start', { journey: 'read4', stage: 'castle' });
    assert.ok(x.status >= 400, 'لا تبدأ محاولة في رحلة مخفية');
  });
  await step('دخول الزائر: تدريب واختبار محاكٍ فقط، ولا يظهر في قوائم المستخدمين', async () => {
    const g = client(); const r = await g.post('/api/guest', { grade: '8' }); assert.equal(r.status, 200);
    assert.ok(ok(await g.get('/api/me')).user.guest, 'حساب زائر');
    assert.equal(ok(await g.post('/api/practice/start', { journey: 'math8', mock: 10 })).questions.length, 10);
    assert.equal((await g.post('/api/attempts/start', { journey: 'math8', stage: 'castle' })).status, 403, 'الزائر لا يبدأ المراحل الرسمية');
    assert.ok(!ok(await ad.get('/api/admin/users')).some((u) => u.guest), 'الزوار لا يظهرون');
  });
  await step('التدريب المتدرّج: خمسة أسئلة بلا مفاتيح، والتصحيح على الخادم، و70٪ تنقل إلى المستوى التالي', async () => {
    const s = ok(await st4.post('/api/practice/start', { journey: 'math4', level: 1 }));
    assert.ok(s.questions.every((x) => ['easy', 'medium', 'hard'].includes(x.diff)), 'مستوى الصعوبة يظهر في التدريب');
    assert.equal(s.questions.length, 5);
    assert.ok(s.questions.every((q) => q.parts.every((p) => p.a === undefined && !(p.rows || []).some((x) => x.a !== undefined))), 'لا مفاتيح في المتصفح');
    // إجابات صحيحة من البنك نفسه (يقرأها الاختبار من قاعدة البيانات)
    const answers = {};
    for (const q of s.questions) { const d = JSON.parse(db.prepare('SELECT data FROM questions WHERE id=?').get(q.id).data); answers[q.id] = { parts: Object.fromEntries(d.parts.map((p, i) => [i, correctAnswer(p)])) }; }
    const r = ok(await st4.post(`/api/practice/${s.id}/check`, { answers }));
    assert.equal(r.percent, 100); assert.ok(r.passed); assert.equal(r.next, 2);
    assert.equal((await st4.post(`/api/practice/${s.id}/check`, { answers })).status, 404, 'الجلسة تُستعمل مرة واحدة');
    assert.equal((await st.post('/api/practice/start', { journey: 'math4', level: 1 })).status, 403, 'رحلة ليست لصفه');
  });
  await step('التدريب: نقاط ومستويات، فلتر غير المحلولة، تلميح لا يكشف الإجابة، واختبار محاكٍ بطول يختاره الطالب', async () => {
    const p0 = ok(await st4.get('/api/me/points'));
    assert.equal(p0.points, 50, '5 إجابات صحيحة × 10'); assert.equal(p0.progress.math4.solved, 5); assert.ok(p0.progress.math4.total > 5); assert.ok(p0.level);
    const solvedIds = new Set(db.prepare('SELECT qid FROM practice_log WHERE correct=1').all().map((r) => r.qid));
    const s = ok(await st4.post('/api/practice/start', { journey: 'math4', level: 1, unsolved: true }));
    assert.ok(s.questions.every((q) => !solvedIds.has(q.id)), 'لا يعيد المحلولة');
    const answers = {};
    for (const q of s.questions) {
      const d = JSON.parse(db.prepare('SELECT data FROM questions WHERE id=?').get(q.id).data);
      answers[q.id] = { parts: Object.fromEntries(d.parts.map((p, i) => [i, correctAnswer(p)])) };
      const h = ok(await st4.post(`/api/practice/${s.id}/hint`, { qid: q.id }));
      assert.ok(h.text && h.text.length > 5, 'نص التلميح');
      for (const p of d.parts) if (p.type === 'num') for (const v of [].concat(p.a)) assert.ok(!new RegExp(`(^|[^\\d.])${String(v).replace('.', '\\.')}($|[^\\d])`).test(h.text.replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 0x660)), `التلميح لا يكشف ${v}: ${h.text}`);
    }
    assert.equal((await st4.post(`/api/practice/${s.id}/hint`, { qid: 999999 })).status, 404, 'تلميح لسؤال خارج الجلسة');
    const r = ok(await st4.post(`/api/practice/${s.id}/check`, { answers }));
    assert.ok(r.results.every((x) => x.earned === 5), 'التلميح ينصّف النقاط'); assert.equal(r.me.points, 75);
    const m = ok(await st4.post('/api/practice/start', { journey: 'math4', mock: 15 }));
    assert.equal(m.questions.length, 15); assert.equal(m.minutes, 23); assert.ok(m.mock);
    assert.ok(new Set(m.questions.map((q) => q.domain)).size >= 2, 'من أكثر من مجال');
    assert.ok(m.questions.every((q) => q.parts.every((p) => p.a === undefined)), 'لا مفاتيح');
    assert.equal((await st4.post(`/api/practice/${m.id}/hint`, { qid: m.questions[0].id })).status, 400, 'لا تلميح في المحاكي');
    const mr = ok(await st4.post(`/api/practice/${m.id}/check`, { answers: {} }));
    assert.ok(mr.mock && mr.percent === 0 && mr.earned === 0 && mr.results.every((x) => x.domain));
    assert.equal((await st4.post('/api/practice/start', { journey: 'math4', mock: 99 })).data.questions.length, 10, 'طول غير مسموح → 10');
  });
  await step('الدخول السريع: أسماء الطلبة لا تظهر إلا برمز المدرسة الصحيح، ثم يدخل الطالب برمزه', async () => {
    const r = ok(await ad.post('/api/admin/users/import', { grade: '4', students: [{ name: 'طالب الرمز', school: 'مدرسة الرمز', section: '3' }] }));
    assert.equal((await ad.put('/api/admin/school-codes', { codes: { 'مدرسة الرمز': 'ab' } })).status, 400, 'رمز قصير مرفوض');
    ok(await ad.put('/api/admin/school-codes', { codes: { 'مدرسة الرمز': 'rmz2026' } }));
    const c = client();
    assert.deepEqual(ok(await c.get('/api/quick/schools')).schools, ['مدرسة الرمز']);
    assert.equal((await c.post('/api/quick/school', { school: 'مدرسة الرمز', code: 'xxxx' })).status, 401);
    const g = ok(await c.post('/api/quick/school', { school: 'مدرسة الرمز', code: 'RMZ2026' }));
    const stu = g.sections.find((x) => x.section === '3').students.find((x) => x.name === 'طالب الرمز');
    assert.equal((await c.post('/api/quick/login', { school: 'مدرسة الرمز', code: 'RMZ2026', id: stu.id, pass: 'wrong' })).status, 401);
    const me = ok(await c.post('/api/quick/login', { school: 'مدرسة الرمز', code: 'RMZ2026', id: stu.id, pass: r.created[0].password }));
    assert.equal(me.user.name, 'طالب الرمز');
    ok(await ad.put('/api/admin/school-codes', { codes: {} }));
  });
  await step('تحليل المفردات: لكل سؤال الظهور والإتقان والتوزيع، مع التصفية بالمرحلة', async () => {
    const d = ok(await ad.get('/api/admin/insights/math8'));
    assert.ok(Array.isArray(d.items) && d.items.length, 'توجد مفردات');
    const it = d.items[0];
    for (const k of ['id', 'n', 'full', 'partial', 'wrong', 'omitted', 'pending', 'got', 'max']) assert.ok(k in it, k);
    const f = ok(await ad.get('/api/admin/insights/math8?stage=ship'));
    assert.ok(f.items.every((x) => x.stage === 'ship'));
    assert.equal((await st.get('/api/admin/insights/math8')).status, 403);
  });
  console.log('الأدوار الجديدة وملاحظات المشرفة:');
  await step('المديرية والمشرف: يراجع الأسئلة ويعتمدها ويرى التقارير، ولا يصل إلى المستخدمين والإعدادات والتصحيح', async () => {
    ok(await ad.post('/api/admin/users', { username: 'mushrif1', password: 'sup12345', name: 'مشرف المديرية', role: 'supervisor' }));
    const c = client(); ok(await c.login('mushrif1', 'sup12345'));
    const qs = ok(await c.get('/api/admin/questions?journey=math4'));
    const q0 = qs.find((x) => !x.published) || qs[0];
    ok(await c.put(`/api/admin/questions/${q0.id}`, { ...q0, issues: [], published: true }), 'اعتماد سؤال بعد معالجة ملاحظاته');
    ok(await c.get('/api/admin/insights/math8')); ok(await c.get('/api/admin/leaderboard/math8')); ok(await c.get('/api/admin/schools-ranking/math8')); ok(await c.get('/api/admin/dashboard'));
    for (const p of ['/api/admin/users', '/api/grading/queue']) assert.equal((await c.get(p)).status, 403, p);
    assert.equal((await c.put('/api/admin/settings', { schoolName: 'x' })).status, 403);
  });
  await step('حساب المدرسة: يرى طلبة مدرسته فقط في الترتيب والتحليل والمحاولات', async () => {
    assert.equal((await ad.post('/api/admin/users', { username: 'madrasa0', password: 'sch12345', name: 'مدرسة بلا اسم', role: 'school' })).data.errors.length, 1, 'يحتاج اسم المدرسة');
    const me = ok(await st.get('/api/me')).user;
    ok(await ad.post('/api/admin/users', { username: 'madrasa1', password: 'sch12345', name: 'إدارة مدرسة أخرى', role: 'school', school: 'مدرسة لا يدرس فيها أحد' }));
    const c = client(); ok(await c.login('madrasa1', 'sch12345'));
    const lb = ok(await c.get('/api/admin/leaderboard/math8'));
    assert.equal(lb.rows.length, 0, 'لا يرى طلبة المدارس الأخرى');
    const ins = ok(await c.get('/api/admin/insights/math8'));
    assert.equal(ins.items.length, 0, 'تحليل مدرسته فقط');
    const att = db.prepare("SELECT id FROM attempts WHERE user_id=? LIMIT 1").get(me.id);
    if (att) assert.equal((await c.get(`/api/attempts/${att.id}`)).status, 403, 'محاولة طالب من مدرسة أخرى');
    const sr = ok(await c.get('/api/admin/schools-ranking/math8'));
    assert.ok(Array.isArray(sr.schools));
    assert.equal((await c.get('/api/grading/queue')).status, 403);
  });
  await step('قياس الأثر: أول محاولة مصححة (قبلي) مقابل آخرها (بعدي) لكل طالب', async () => {
    const d = ok(await ad.get('/api/admin/insights/math8'));
    assert.ok(d.impact && 'students' in d.impact && 'pre' in d.impact && 'post' in d.impact);
  });
  await step('مستويات الشهادة: برونزية وفضية وذهبية وماسية حسب الدرجة', async () => {
    const tier = (v) => (v >= 90 ? 'diamond' : v >= 80 ? 'gold' : v >= 70 ? 'silver' : v >= 60 ? 'bronze' : null);
    const src = fs.readFileSync(path.join(__dirname, '../public/js/cert.js'), 'utf8');
    for (const k of ['diamond', 'gold', 'silver', 'bronze']) assert.ok(src.includes(`key: '${k}'`), k);
    assert.deepEqual([59, 60, 75, 85, 95].map(tier), [null, 'bronze', 'silver', 'gold', 'diamond']);
  });
  console.log('اختبارات المعلم:');
  await step('المعلم يبني اختبارًا لشعبة من البنك، والطالب يراه ويحلّه ويُصحَّح آليًا، والمعلم يرى النتائج', async () => {
    const r = ok(await ad.post('/api/admin/users/import', { grade: '8', students: [{ name: 'طالب اختبار المعلم', school: 'مدرسة المعلم', section: '7' }, { name: 'طالب شعبة أخرى', school: 'مدرسة المعلم', section: '8' }] }));
    const bank = ok(await gr.get('/api/teacher/questions?journey=math8')).filter((x) => x.types.every((ty) => ['choice', 'num'].includes(ty))).slice(0, 3);
    assert.equal(bank.length, 3);
    assert.equal((await gr.post('/api/teacher/tests', { title: '', journey: 'math8', qids: bank.map((x) => x.id) })).status, 400, 'العنوان مطلوب');
    const t = ok(await gr.post('/api/teacher/tests', { title: 'اختبار قصير', journey: 'math8', school: 'مدرسة المعلم', section: '7', durationMin: 10, passPercent: 60, maxAttempts: 1, qids: bank.map((x) => x.id) }));
    const a = client(); ok(await a.login(r.created[0].username, r.created[0].password));
    const b = client(); ok(await b.login(r.created[1].username, r.created[1].password));
    assert.equal(ok(await b.get('/api/me/tests')).length, 0, 'لا يظهر لشعبة أخرى');
    const mine = ok(await a.get('/api/me/tests')); assert.equal(mine.length, 1); assert.ok(mine[0].canStart);
    assert.equal((await a.post('/api/attempts/start', { journey: 'math8', stage: 'custom' })).status, 400, 'لا يبدأ إلا من صفحة الاختبار');
    const id = ok(await a.post(`/api/tests/${t.id}/start`)).id;
    const att = ok(await a.get(`/api/attempts/${id}`));
    assert.equal(att.stageName, 'اختبار قصير'); assert.equal(att.questions.length, 3);
    assert.ok(att.questions.every((q) => q.parts.every((p) => p.a === undefined)), 'المفاتيح محجوبة');
    const items = [];
    for (const q of att.questions) { const d = JSON.parse(db.prepare('SELECT data FROM questions WHERE id=?').get(q.id).data); items.push({ qid: q.id, parts: Object.fromEntries(d.parts.map((p, i) => [i, correctAnswer(p)])) }); }
    ok(await a.put(`/api/attempts/${id}/answers`, { items }));
    const v = ok(await a.post(`/api/attempts/${id}/submit`));
    assert.equal(v.status, 'graded'); assert.equal(v.result.percent, 100);
    assert.equal((await a.post(`/api/tests/${t.id}/start`)).status, 403, 'استنفد المحاولة الوحيدة');
    const res = ok(await gr.get(`/api/teacher/tests/${t.id}/results`));
    assert.equal(res.attempts.length, 1); assert.equal(res.attempts[0].percent, 100); assert.equal(res.items.length, 3);
    assert.equal((await st.get('/api/teacher/tests')).status, 403, 'الطالب لا يصل إلى أدوات المعلم');
    ok(await gr.del(`/api/teacher/tests/${t.id}`));
    assert.equal(ok(await a.get('/api/me/tests')).length, 0);
  });
  console.log('القلم فوق الشكل والإشعارات:');
  await step('القلم فوق الشكل: يُحفظ مع الإجابة بعد تنظيفه، ويُرفض الحبر غير الصالح', async () => {
    const r = ok(await ad.post('/api/admin/users/import', { grade: '8', students: [{ name: 'طالب القلم', school: 'مدرسة القلم', section: '1' }] }));
    const bank = ok(await gr.get('/api/teacher/questions?journey=math8')).slice(0, 1);
    const t = ok(await gr.post('/api/teacher/tests', { title: 'اختبار القلم', journey: 'math8', school: 'مدرسة القلم', section: '1', durationMin: 10, passPercent: 60, maxAttempts: 1, qids: bank.map((x) => x.id) }));
    const a = client(); ok(await a.login(r.created[0].username, r.created[0].password));
    const id = ok(await a.post(`/api/tests/${t.id}/start`)).id;
    const qid = ok(await a.get(`/api/attempts/${id}`)).questions[0].id;
    const good = { c: '#d7263d', w: 4, p: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6] };
    ok(await a.put(`/api/attempts/${id}/answers`, { items: [{ qid, parts: {}, ink: { 0: [good, { c: 'red;x', w: 4, p: [0.1, 0.1, 0.2, 0.2] }, { c: '#000000', w: 4, p: [0.1, 5] }, { c: '#000000', w: 99, p: [0.1, 0.1, 0.2] }], abc: [good] } }] }));
    let ans = ok(await a.get(`/api/attempts/${id}`)).answers[qid];
    assert.deepEqual(Object.keys(ans.ink), ['0'], 'مفاتيح الأشكال أرقام فقط');
    assert.equal(ans.ink[0].length, 1, 'يُحذف اللون الخاطئ والإحداثيات خارج 0..1 والعدد الفردي');
    assert.deepEqual(ans.ink[0][0], good);
    ok(await a.put(`/api/attempts/${id}/answers`, { items: [{ qid, parts: {}, ink: null }] }));
    ans = ok(await a.get(`/api/attempts/${id}`)).answers[qid];
    assert.equal(ans.ink, undefined, 'المسح الكامل يزيل الحبر');
    ok(await a.post(`/api/attempts/${id}/submit`));
    ok(await gr.del(`/api/teacher/tests/${t.id}`));
  });
  await step('الإشعارات: الاستهداف بالصف، عدّاد القراءة، الزائر لا يستقبل، والطالب لا يرسل', async () => {
    const r = ok(await ad.post('/api/admin/users/import', { grade: '8', students: [{ name: 'مستلم الإشعار', school: 'مدرسة الإشعار', section: '3' }] }));
    const r4 = ok(await ad.post('/api/admin/users/import', { grade: '4', students: [{ name: 'طالب رابع', school: 'مدرسة الإشعار', section: '1' }] }));
    const a = client(); ok(await a.login(r.created[0].username, r.created[0].password));
    const b = client(); ok(await b.login(r4.created[0].username, r4.created[0].password));
    assert.equal((await ad.post('/api/admin/notices', { title: '', body: 'x' })).status, 400, 'العنوان مطلوب');
    const c = ok(await ad.post('/api/admin/notices/count', { title: '', body: '', audience: 'students', grade: '8', school: 'مدرسة الإشعار' }));
    assert.equal(c.total, 1);
    const n = ok(await ad.post('/api/admin/notices', { title: 'تذكير', body: 'اختبار <b>غدًا</b>', kind: 'reminder', audience: 'students', grade: '8', school: 'مدرسة الإشعار' }));
    assert.equal(n.recipients, 1);
    let mine = ok(await a.get('/api/notices'));
    assert.equal(mine.unread, 1); assert.equal(mine.items[0].title, 'تذكير'); assert.equal(mine.items[0].body, 'اختبار <b>غدًا</b>', 'النص يُخزَّن كما هو ويُهرَّب عند العرض');
    assert.equal(ok(await b.get('/api/notices')).items.filter((x) => x.id === n.id).length, 0, 'لا يصل إلى الصف الرابع');
    ok(await b.post('/api/notices/read', { ids: [n.id] }));
    assert.equal(ok(await ad.get('/api/admin/notices')).items.find((x) => x.id === n.id).reads, 0, 'قراءة غير المستلم لا تُحتسب');
    ok(await a.post('/api/notices/read', { ids: [n.id] }));
    assert.equal(ok(await a.get('/api/notices')).unread, 0);
    const sent = ok(await ad.get('/api/admin/notices')).items.find((x) => x.id === n.id);
    assert.equal(sent.reads, 1); assert.equal(sent.recipients, 1);
    const g = client(); ok(await g.post('/api/guest', { grade: '8' }));
    assert.equal(ok(await g.get('/api/notices')).items.length, 0, 'الزائر لا يستقبل الإشعارات');
    assert.equal((await a.post('/api/admin/notices', { title: 'x', body: 'y' })).status, 403, 'الطالب لا يرسل');
    assert.equal((await gr.post('/api/admin/notices', { title: 'x', body: 'y' })).status, 403, 'المعلم لا يرسل');
    assert.equal((await a.del(`/api/admin/notices/${n.id}`)).status, 403);
    ok(await ad.del(`/api/admin/notices/${n.id}`));
    assert.equal(ok(await a.get('/api/notices')).items.length, 0, 'الحذف يزيله من عند المستلم');
  });
  console.log('أسئلة المحاكاة التفاعلية:');
  const SIM_BANK = 'محاكاة تفاعلية — رحلة تايمز';
  const CIRC = {
    15: [['B:0', 'L1:0'], ['L1:1', 'B:1']],
    16: [['B:0', 'S:0'], ['S:1', 'L1:0'], ['L1:1', 'B:1']],
    17: [['B:0', 'L1:0'], ['L1:1', 'L2:0'], ['L2:1', 'B:1']],
    45: [['B:0', 'L1:0'], ['L1:1', 'L2:0'], ['L2:1', 'B:1']],
    46: [['B:0', 'L1:0'], ['B:0', 'L2:0'], ['L1:1', 'B:1'], ['L2:1', 'B:1']],
    47: [['B:0', 'L1:0'], ['L1:1', 'B:1'], ['B:0', 'S:0'], ['S:1', 'L2:0'], ['L2:1', 'B:1']],
    48: [['B:0', 'A:0'], ['A:1', 'R1:0'], ['R1:1', 'B:1']],
  };
  const goodSim = (p, n) => {
    switch (p.type) {
      case 'clock': return [].concat(p.a)[0];
      case 'numline': return [].concat(p.a)[0];
      case 'point': { const a = p.a; if (a.pts) return a.pts; if (a.slope !== undefined) { const F = p.fixed[a.through || 0]; return [[F.x + 1, F.y + a.slope]]; } return p.n === 2 ? [[0, a.b], [1, a.m + a.b]] : [[0, a.b]]; }
      case 'order': case 'classify': case 'bars': return p.a.slice();
      case 'circuit': return { w: CIRC[n], s: {} };
      case 'balance': {
        const target = [].concat(p.a)[0], ws = p.weights;
        const rec = (i, left) => { if (Math.abs(left) < 1e-9) return ws.map(() => 0); if (i >= ws.length || left < 0) return null; for (let c = Math.min(ws[i].n, Math.floor(left / ws[i].m + 1e-9)); c >= 0; c--) { const r = rec(i + 1, left - c * ws[i].m); if (r) { r[i] = c; return r; } } return null; };
        return rec(0, target);
      }
      case 'num': return String(p.a[0]);
      case 'tf': return !!p.a;
      case 'cloze': return p.slots.map((x) => (x.t === 'sel' ? x.a : x.t === 'num' ? String(x.a) : x.acc[0]));
    }
    return null;
  };
  const badSim = (p) => {
    switch (p.type) {
      case 'clock': return [].concat(p.a)[0] === '1:00' ? '2:00' : '1:00';
      case 'numline': return [].concat(p.a)[0] === p.min ? p.max : p.min;
      case 'point': return Array.from({ length: p.n }, (_, i) => [p.xmin + i, p.ymin]);
      case 'order': return p.a.slice().reverse();
      case 'classify': return p.a.map((x) => (x + 1) % p.bins.length);
      case 'bars': return p.a.map(() => 0);
      case 'circuit': return { w: [], s: {} };
      case 'balance': return p.weights.map(() => 0);
      case 'num': return String(p.a[0] + 1);
      case 'tf': return !p.a;
      case 'cloze': return p.slots.map((x) => (x.t === 'sel' ? (x.a + 1) % x.opts.length : x.t === 'num' ? String(x.a + 1) : 'xyz'));
    }
    return null;
  };
  await step('بنك المحاكاة: 59 سؤالًا منشورًا؛ المفتاح الصحيح يأخذ الدرجة كاملة والإجابة الخاطئة صفرًا', async () => {
    const rows = db.prepare('SELECT id, journey, data, published FROM questions').all().map((r) => ({ ...r, d: JSON.parse(r.data) })).filter((r) => r.d.source && r.d.source.bank === SIM_BANK);
    assert.equal(rows.length, 83, 'عدد أسئلة المحاكاة (59 محاكاة + 24 صح/خطأ وإكمال فراغ)');
    assert.ok(rows.every((r) => r.published === 1), 'كلها منشورة');
    const types = new Set();
    for (const r of rows) r.d.parts.forEach((p, i) => {
      types.add(p.type);
      const g = S.gradePart(p, goodSim(p, r.d.source.n));
      assert.equal(g.points, g.max, `سؤال ${r.d.source.n} الجزء ${i + 1} (${p.type}): الإجابة الصحيحة`);
      assert.equal(S.gradePart(p, badSim(p)).points, 0, `سؤال ${r.d.source.n} الجزء ${i + 1} (${p.type}): الإجابة الخاطئة`);
    });
    for (const t of [...Object.keys(S.SIM_TYPES).filter((x) => !['hotspot', 'shape', 'tiles', 'experiment'].includes(x)), 'tf', 'cloze']) assert.ok(types.has(t), 'نوع ممثَّل في البنك: ' + t);
    // التوالي والتوازي يُميَّزان بالتيار
    const byN = Object.fromEntries(rows.map((r) => [r.d.source.n, r.d.parts[0]]));
    assert.equal(S.gradePart(byN[45], { w: CIRC[46] }).points, 0, 'التوازي لا يُقبل في سؤال التوالي');
    assert.equal(S.gradePart(byN[46], { w: CIRC[45] }).points, 0, 'التوالي لا يُقبل في سؤال التوازي');
    assert.equal(S.gradePart(byN[47], { w: CIRC[46].concat([['B:0', 'S:0']]) }).points, 0, 'مفتاح لا يتحكم في المصباح 2 وحده');
    assert.equal(S.gradePart(byN[15], { w: [['B:0', 'B:1'], ['B:0', 'L1:0'], ['L1:1', 'B:1']] }).points, 0, 'دائرة القصر لا تُقبل');
  });
  await step('المحاكاة من البداية للنهاية: المفتاح محجوب عن الطالب، والتصحيح على الخادم', async () => {
    const r = ok(await ad.post('/api/admin/users/import', { grade: '8', students: [{ name: 'طالب المحاكاة', school: 'مدرسة المحاكاة', section: '1' }] }));
    const sims = db.prepare('SELECT id, data FROM questions WHERE journey=?').all('sci8').map((x) => ({ id: x.id, d: JSON.parse(x.data) })).filter((x) => x.d.source && x.d.source.bank === SIM_BANK && [48, 56].includes(x.d.source.n));
    assert.equal(sims.length, 2);
    const t = ok(await gr.post('/api/teacher/tests', { title: 'اختبار المحاكاة', journey: 'sci8', school: 'مدرسة المحاكاة', section: '1', durationMin: 10, passPercent: 60, maxAttempts: 1, qids: sims.map((x) => x.id) }));
    const a = client(); ok(await a.login(r.created[0].username, r.created[0].password));
    const id = ok(await a.post(`/api/tests/${t.id}/start`)).id;
    ok(await a.post(`/api/attempts/${id}/battle`, { hero: 'girl', monster: 'scorpion' })); // اختبار المعلم مع شدّ الحبل
    const att = ok(await a.get(`/api/attempts/${id}`));
    assert.ok(att.questions.every((q) => q.parts.every((p) => p.a === undefined && p.tol === undefined)), 'لا مفاتيح عند الطالب');
    const circ = att.questions.find((q) => q.parts[0].type === 'circuit');
    assert.ok(circ && circ.parts[0].comps.length === 5, 'عناصر الدائرة تصل للطالب');
    const items = att.questions.map((q) => { const d = sims.find((x) => x.id === q.id).d; return { qid: q.id, parts: Object.fromEntries(d.parts.map((p, i) => [i, goodSim(p, d.source.n)])) }; });
    ok(await a.put(`/api/attempts/${id}/answers`, { items }));
    const v = ok(await a.post(`/api/attempts/${id}/submit`));
    assert.equal(v.status, 'graded'); assert.equal(v.result.percent, 100);
    // إصلاح: بعد الفوز في اختبار معلم مع شدّ الحبل كانت الصفحة الرئيسية للطالب تتعطل
    ok(await a.get('/api/me/journeys'), 'الرئيسية تعمل بعد الفوز في اختبار المعلم');
    ok(await a.get(`/api/attempts/${id}`), 'صفحة النتيجة تعمل');
    ok(await gr.del(`/api/teacher/tests/${t.id}`));
  });
  await step('الاختبار المحاكي المرن: مختلط، نوع الأسئلة، العدد، الوقت، والمتاح', async () => {
    const r = ok(await ad.post('/api/admin/users/import', { grade: '8', students: [{ name: 'طالب المحاكي المرن', school: 'مدرسة المرونة', section: '1' }] }));
    const a = client(); ok(await a.login(r.created[0].username, r.created[0].password));
    const av = ok(await a.post('/api/practice/available', { journey: 'math8', qtype: 'sim' }));
    assert.ok(av.total >= 15, 'أسئلة محاكاة الرياضيات متاحة للتدريب: ' + av.total);
    const sim = ok(await a.post('/api/practice/start', { journey: 'math8', mock: 'all', qtype: 'sim', minutes: 0 }));
    assert.equal(sim.minutes, 0, 'بلا مؤقت');
    assert.ok(sim.questions.length >= 15 && sim.questions.every((q) => q.parts.some((p) => S.QCATS.sim.includes(p.type))), 'كلها محاكاة');
    assert.ok(sim.questions.every((q) => q.parts.every((p) => p.a === undefined)), 'لا مفاتيح');
    const mix = ok(await a.post('/api/practice/start', { journey: 'math8', mock: 20, subject: 'mix', minutes: 30 }));
    assert.equal(mix.minutes, 30); assert.equal(mix.questions.length, 20);
    const js = new Set(mix.questions.map((q) => q.journey));
    assert.ok(js.has('math8') && js.has('sci8'), 'مختلط من المادتين');
    const cz = ok(await a.post('/api/practice/start', { journey: 'sci8', mock: 5, qtype: 'written' }));
    assert.ok(cz.questions.every((q) => q.parts.some((p) => S.QCATS.written.includes(p.type))));
    const anyCloze = cz.questions.flatMap((q) => q.parts).find((p) => p.type === 'cloze');
    if (anyCloze) assert.ok(anyCloze.slots.every((x) => x.a === undefined && x.acc === undefined), 'مفاتيح الفراغات محجوبة');
    // التصحيح والنقاط تُسجَّل في رحلة كل سؤال
    const answers = {};
    for (const q of mix.questions) { const d = JSON.parse(db.prepare('SELECT data FROM questions WHERE id=?').get(q.id).data); answers[q.id] = { parts: Object.fromEntries(d.parts.map((p, i) => [i, correctAnswer(p)])) }; }
    const res = ok(await a.post(`/api/practice/${mix.id}/check`, { answers }));
    assert.equal(res.percent, 100, 'كل الإجابات الصحيحة في المختلط');
    const logs = db.prepare('SELECT DISTINCT journey FROM practice_log WHERE user_id=(SELECT id FROM users WHERE username=?)').all(r.created[0].username).map((x) => x.journey).sort();
    assert.deepEqual(logs, ['math8', 'sci8']);
    assert.equal((await a.post('/api/practice/start', { journey: 'math4', mock: 10 })).status, 403, 'رحلة ليست لصفه');
  });
  await step('المجلة الإثرائية: الطاقم يرفع، والطالب يرى صفّه، والمشاهدات تُحسب، والصلاحيات محكمة', async () => {
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a0a5f3a40000000049454e44ae426082', 'hex');
    const up = await fetch(base + '/api/posters/upload', { method: 'POST', headers: { Cookie: gr.cookie(), 'Content-Type': 'image/png' }, body: png });
    const u = await up.json(); assert.equal(up.status, 200, JSON.stringify(u)); assert.match(u.url, /^\/api\/media\/poster-[a-f0-9]{16}\.png$/);
    assert.equal((await gr.post('/api/posters', { title: '', img: u.url })).status, 400, 'العنوان مطلوب');
    assert.equal((await gr.post('/api/posters', { title: 'صورة خارجية', img: 'https://evil.example/x.png' })).status, 400, 'لا روابط خارجية');
    const p8 = ok(await gr.post('/api/posters', { title: 'بوستر الثامن', caption: 'وصف', subject: 'sci', grade: '8', img: u.url }));
    const p4 = ok(await gr.post('/api/posters', { title: 'بوستر الرابع', subject: 'math', grade: '4', img: u.url }));
    const r = ok(await ad.post('/api/admin/users/import', { grade: '8', students: [{ name: 'قارئ المجلة', school: 'مدرسة المجلة', section: '1' }] }));
    const a = client(); ok(await a.login(r.created[0].username, r.created[0].password));
    const list = ok(await a.get('/api/posters'));
    assert.ok(list.items.some((x) => x.id === p8.id) && !list.items.some((x) => x.id === p4.id), 'الطالب يرى بوسترات صفه');
    assert.equal(list.canUpload, false);
    assert.equal((await a.post('/api/posters', { title: 'x', img: u.url })).status, 403, 'الطالب لا يرفع');
    ok(await a.post('/api/posters/view', { key: 'u' + p8.id })); ok(await a.post('/api/posters/view', { key: 'u' + p8.id }));
    ok(await a.post('/api/posters/view', { key: 'bslope' }));
    const g = client(); ok(await g.post('/api/guest', { grade: '8' })); ok(await g.post('/api/posters/view', { key: 'u' + p8.id }));
    assert.equal((await g.post('/api/posters', { title: 'x', img: u.url })).status, 403, 'الزائر لا يرفع');
    const after = ok(await ad.get('/api/posters'));
    assert.equal(after.items.find((x) => x.id === p8.id).views, 2, 'مشاهدة واحدة لكل مستخدم في الساعة');
    assert.equal(after.views.bslope, 1);
    assert.equal((await a.post('/api/posters/view', { key: '../x' })).status, 400);
    assert.equal((await a.del('/api/posters/' + p8.id)).status, 403);
    ok(await ad.del('/api/posters/' + p8.id)); ok(await gr.del('/api/posters/' + p4.id));
    assert.equal(ok(await a.get('/api/posters')).items.length, 0);
  });
  await step('تصفية الاختبار المحاكي بكل نوع وحده، مع عدد الأسئلة لكل نوع', async () => {
    const r = ok(await ad.post('/api/admin/users/import', { grade: '8', students: [{ name: 'طالب الأنواع', school: 'مدرسة الأنواع', section: '1' }] }));
    const a = client(); ok(await a.login(r.created[0].username, r.created[0].password));
    const av = ok(await a.post('/api/practice/available', { journey: 'sci8' }));
    for (const k of ['sim', 't:tf', 't:cloze-sel', 't:circuit', 't:classify', 't:hybrid']) assert.ok(av.types[k] > 0, 'نوع متاح: ' + k);
    assert.equal(av.all, av.total);
    const check = async (qtype, pred) => {
      const s = ok(await a.post('/api/practice/start', { journey: 'sci8', mock: 'all', qtype, minutes: 0 }));
      assert.equal(s.questions.length, Math.min(40, av.types[qtype]), 'العدد يطابق المعروض: ' + qtype);
      assert.ok(s.questions.every(pred), 'كل الأسئلة من النوع ' + qtype);
    };
    await check('t:tf', (q) => q.parts.some((p) => p.type === 'tf'));
    await check('t:circuit', (q) => q.parts.some((p) => p.type === 'circuit'));
    await check('t:cloze-sel', (q) => q.parts.some((p) => p.type === 'cloze' && p.slots.some((x) => x.t === 'sel')));
    await check('t:hybrid', (q) => q.parts.length > 1 && new Set(q.parts.map((p) => p.type)).size > 1);
    const bad = ok(await a.post('/api/practice/start', { journey: 'sci8', mock: 5, qtype: 't:../../x' }));
    assert.equal(bad.questions.length, 5, 'نوع غير صالح يُتجاهَل');
  });
  await step('البنك الإضافي: كل سؤال يُصحَّح صحيحًا، ولكل دائرة حل، وكل نوع 10 أسئلة على الأقل في كل رحلة', async () => {
    const BANK3 = 'أسئلة تفاعلية إضافية — رحلة تايمز';
    const all = db.prepare('SELECT journey, data, published FROM questions').all().map((r) => ({ ...r, d: JSON.parse(r.data) }));
    const bank = all.filter((r) => r.d.source && r.d.source.bank === BANK3);
    assert.equal(bank.length, require('../content/sim3.json').length, 'كل أسئلة البنك أُدخلت');
    assert.ok(bank.every((r) => r.published === 1), 'كلها منشورة');
    assert.ok(bank.every((r) => r.d.parts.every((p) => p.sol === undefined)), 'الحلول المرجعية لا تُخزَّن');
    for (const r of bank) r.d.parts.forEach((p, i) => { const g = S.gradePart(p, correctAnswer(p)); assert.equal(g.points, g.max, `${r.journey} #${r.d.source.n} الجزء ${i + 1} (${p.type})`); });
    const AUTO = ['choice', 'multi', 'num', 'nums', 'match', 'grid', 'tf', 'cloze', ...Object.keys(S.SIM_TYPES)];
    const pool = all.filter((r) => r.published === 1 && r.d.parts.length && r.d.parts.every((p) => AUTO.includes(p.type)));
    const core = ['choice', 'multi', 'tf', 'num', 'cloze-sel', 'cloze-write', 'match', 'grid', 'order', 'classify', 'hybrid'];
    const need = { math4: [...core, 'clock', 'numline', 'point', 'bars', 'balance'], sci4: [...core, 'numline', 'bars', 'circuit', 'balance'], math8: [...core, 'numline', 'point', 'bars', 'balance'], sci8: [...core, 'numline', 'point', 'bars', 'circuit', 'balance'] };
    for (const [j, types] of Object.entries(need)) for (const t of types) {
      const n = pool.filter((r) => r.journey === j && S.inCat(r.d, 't:' + t)).length;
      assert.ok(n >= 10, `${j} / ${t}: ${n} سؤالًا (المطلوب 10 على الأقل)`);
    }
  });
  await step('المرحلتان الأولى والثانية أسئلة موضوعية يصححها البرنامج، والثالثة: الموضوعي للبرنامج والمقالي للمعلم', async () => {
    const AUTO = ['choice', 'multi', 'num', 'nums', 'match', 'grid', 'tf', 'cloze', ...Object.keys(S.SIM_TYPES)];
    const objective = (qq) => qq.parts.length && qq.parts.every((p) => AUTO.includes(p.type));
    for (const [grade, j, track] of [['4', 'sci4', 'earth'], ['8', 'math8', 'data']]) {
      const r = ok(await ad.post('/api/admin/users/import', { grade, students: [{ name: 'طالب الموضوعي ' + j, school: 'مدرسة التصحيح' }] }));
      const c = client(); ok(await c.login(r.created[0].username, r.created[0].password));
      const uid = db.prepare('SELECT id FROM users WHERE username=?').get(r.created[0].username).id;
      ok(await c.post('/api/me/track', { journey: j, track }));
      const cas = ok(await c.post('/api/attempts/start', { journey: j, stage: 'castle' }));
      const ca = ok(await c.get('/api/attempts/' + cas.id));
      assert.ok(ca.questions.length > 0 && ca.questions.every(objective), j + ': القلعة موضوعية فقط');
      // نجاح القلعة يفتح السفينة
      db.prepare("UPDATE attempts SET status='graded', submitted_at=?, graded_at=?, total=1, max=1, percent=100, passed=1 WHERE id=?").run(Date.now(), Date.now(), cas.id);
      const sh = ok(await c.post('/api/attempts/start', { journey: j, stage: 'ship' }));
      const sa = ok(await c.get('/api/attempts/' + sh.id));
      assert.ok(sa.questions.length > 0 && sa.questions.every(objective), j + ': السفينة موضوعية فقط');
      if (j !== 'math8') continue;
      // الخنجر: «فسّر» يطابق الكلمات المفتاحية يبقى للمعلم، والاختيار يصححه البرنامج
      const snap = [{ id: 910001, domain: 'data', parts: [{ type: 'choice', pts: 1, a: 0, opts: ['أ', 'ب'] }] },
        { id: 910002, domain: 'data', parts: [{ type: 'open', pts: 1, model: 'x', keys: ['20', '26'] }] }];
      const mkAtt = (stage) => { const t = Date.now(); return Number(db.prepare("INSERT INTO attempts(user_id,journey,stage,track,started_at,deadline,status,snapshot) VALUES(?,?,?,?,?,?,'in_progress',?)").run(uid, j, stage, stage === 'castle' ? track : null, t, t + 6e5, JSON.stringify(snap)).lastInsertRowid); };
      const items = [{ qid: 910001, parts: { 0: 0 } }, { qid: 910002, parts: { 0: 'كانت 20 درجة ثم 26 درجة' } }];
      const kid = mkAtt('khanjar');
      ok(await c.put('/api/attempts/' + kid + '/answers', { items }));
      const kv = ok(await c.post('/api/attempts/' + kid + '/submit'));
      assert.equal(kv.status, 'pending_grading', 'المقالي في الخنجر ينتظر المعلم');
      const sc = JSON.parse(db.prepare('SELECT scores FROM attempts WHERE id=?').get(kid).scores);
      assert.equal(sc[910001].parts[0].points, 1, 'الاختيار صححه البرنامج');
      assert.ok(sc[910002].parts[0].pending, 'المقالي للمعلم');
      assert.ok(ok(await gr.get('/api/grading/queue')).find((x) => x.id === kid), 'في قائمة المعلم');
      const g = ok(await gr.post('/api/grading/' + kid, { items: [{ qid: 910002, part: 0, points: 1, comment: 'أحسنت' }] }));
      assert.equal(g.status, 'graded');
    }
  });
  await step('المرحلة الثالثة اختبار شامل: نحو ربعها مقالي، والباقي موضوعي متنوع من كل المجالات', async () => {
    const AUTO = ['choice', 'multi', 'num', 'nums', 'match', 'grid', 'tf', 'cloze', ...Object.keys(S.SIM_TYPES)];
    const objective = (qq) => qq.parts.length && qq.parts.every((p) => AUTO.includes(p.type));
    // البنك المقالي الجديد: كله منشور، وكل جزء مقالي له إجابة نموذجية وكلمات مفتاحية
    const bank = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'content', 'essay.json'), 'utf8'));
    const inDb = db.prepare("SELECT data FROM questions WHERE published=1").all().map((r) => JSON.parse(r.data)).filter((d) => d.source && d.source.bank === bank[0].source.bank);
    assert.equal(inDb.length, bank.length, 'كل الأسئلة المقالية أُدخلت ونُشرت');
    assert.ok(inDb.every((d) => d.parts.some((p) => p.type === 'open' && p.model && p.keys.length)), 'إجابة نموذجية وكلمات مفتاحية');
    for (const [grade, j] of [['8', 'math8'], ['8', 'sci8'], ['4', 'sci4']]) {
      ok(await ad.put('/api/admin/stages/' + j + '/khanjar', { openAt: null, closeAt: null, count: 30, maxAttempts: 1 }));
      const r = ok(await ad.post('/api/admin/users/import', { grade, students: [{ name: 'طالب الشامل ' + j, school: 'مدرسة الشامل' }] }));
      const c = client(); ok(await c.login(r.created[0].username, r.created[0].password));
      const uid = db.prepare('SELECT id FROM users WHERE username=?').get(r.created[0].username).id;
      const t = Date.now();
      for (const st of ['castle', 'ship']) db.prepare("INSERT INTO attempts(user_id,journey,stage,track,started_at,submitted_at,status,snapshot,total,max,percent,passed,graded_at) VALUES(?,?,?,?,?,?,'graded','[]',1,1,100,1,?)").run(uid, j, st, null, t, t, t);
      const k = ok(await c.post('/api/attempts/start', { journey: j, stage: 'khanjar' }));
      const qs = ok(await c.get('/api/attempts/' + k.id)).questions;
      assert.equal(qs.length, 30, j + ': 30 سؤالًا');
      const nE = qs.filter((x) => !objective(x)).length;
      assert.ok(nE >= 7 && nE <= 8, j + ': المقالي ' + nE + ' (نحو الربع)');
      const doms = new Set(qs.map((x) => x.domain)), all = new Set(db.prepare('SELECT DISTINCT domain FROM questions WHERE journey=? AND published=1').all(j).map((x) => x.domain));
      assert.equal(doms.size, all.size, j + ': كل المجالات');
      const kinds = new Set(qs.filter(objective).map((x) => (x.parts.length > 1 ? 'hybrid' : x.parts[0].type)));
      assert.ok(kinds.size >= 5, j + ': أنواع موضوعية متنوعة ' + [...kinds].join(','));
    }
  });
  await step('استيراد المعلمين حسب المدرسة: حساب بسيط لكل معلم، ويرى ويصحّح طلبة مدرسته فقط', async () => {
    const X = 'مدرسة النور للتعليم الأساسي', Y = 'مدرسة الفجر للتعليم الأساسي';
    const att = {};
    for (const sc of [X, Y]) {
      const r = ok(await ad.post('/api/admin/users/import', { grade: '8', students: [{ name: 'طالب ' + sc, school: sc, section: '2' }] }));
      const c = client(); ok(await c.login(r.created[0].username, r.created[0].password));
      const uid = db.prepare('SELECT id FROM users WHERE username=?').get(r.created[0].username).id, t = Date.now();
      for (const s0 of ['castle', 'ship']) db.prepare("INSERT INTO attempts(user_id,journey,stage,track,started_at,submitted_at,status,snapshot,total,max,percent,passed,graded_at) VALUES(?,?,?,?,?,?,'graded','[]',1,1,100,1,?)").run(uid, 'math8', s0, null, t, t, t);
      const k = ok(await c.post('/api/attempts/start', { journey: 'math8', stage: 'khanjar' }));
      const qs0 = ok(await c.get(`/api/attempts/${k.id}`)).questions;
      const items = qs0.flatMap((qq) => { const i = qq.parts.findIndex((p) => p.type === 'open'); return i >= 0 ? [{ qid: qq.id, parts: { [i]: 'إجابتي المفصلة عن السؤال' } }] : []; });
      ok(await c.put(`/api/attempts/${k.id}/answers`, { items }));
      ok(await c.post(`/api/attempts/${k.id}/submit`));
      const v = ok(await c.get(`/api/attempts/${k.id}`));
      assert.equal(v.status, 'pending_grading');
      att[sc] = v;
    }
    assert.equal((await gr.post('/api/admin/teachers/import', { teachers: [{ name: 'x', school: X }] })).status, 403, 'الاستيراد للمدير فقط');
    const r = ok(await ad.post('/api/admin/teachers/import', { teachers: [
      { name: 'أ. سالم بن خلفان', school: X, subject: 'الرياضيات' },
      { name: 'أ. ليلى بنت ناصر', school: '' },
      { name: '', school: X },
    ] }));
    assert.equal(r.created.length, 1); assert.equal(r.errors.length, 1, 'المدرسة مطلوبة');
    const tch = r.created[0];
    assert.match(tch.username, /^t\d{5}$/); assert.match(tch.password, /^\d{6}$/);
    assert.equal(ok(await ad.post('/api/admin/teachers/import', { teachers: [{ name: 'أ. سالم بن خلفان', school: X }] })).skipped.length, 1, 'المكرر يُتخطّى');
    const T = client(); ok(await T.login(tch.username, tch.password));
    const queue = ok(await T.get('/api/grading/queue'));
    assert.ok(queue.length && queue.every((x) => x.school === X), 'قائمة التصحيح لمدرسته فقط');
    assert.ok(queue.find((x) => x.id === att[X].id));
    const all = ok(await gr.get('/api/grading/queue'));
    assert.ok(all.find((x) => x.id === att[X].id) && all.find((x) => x.id === att[Y].id), 'المصحح العام يرى الجميع');
    assert.equal((await T.get(`/api/attempts/${att[Y].id}`)).status, 403, 'لا يفتح محاولة مدرسة أخرى');
    const openOf = (v) => { for (const qq of v.questions) { const i = qq.parts.findIndex((p) => p.type === 'open'); if (i >= 0) return { qid: qq.id, part: i }; } };
    assert.equal((await T.post(`/api/grading/${att[Y].id}`, { ...openOf(att[Y]), points: 1 })).status, 403, 'لا يصحّح لمدرسة أخرى');
    ok(await T.post(`/api/grading/${att[X].id}`, { ...openOf(att[X]), points: 1, comment: 'أحسنت' }), 'يصحّح لطلبة مدرسته');
    assert.deepEqual(Object.keys(ok(await T.get('/api/teacher/classes'))), [X], 'الشعب من مدرسته فقط');
    const bank = ok(await T.get('/api/teacher/questions?journey=math8')).slice(0, 2);
    const tt = ok(await T.post('/api/teacher/tests', { title: 'اختبار النور', journey: 'math8', school: Y, qids: bank.map((x) => x.id) }));
    assert.equal(tt.school, X, 'الاختبار يُحصر في مدرسة المعلم');
    const dash = ok(await T.get('/api/admin/dashboard'));
    assert.equal(dash.schoolName, X); assert.equal(dash.students, 1);
  });
  await step('أنواع eTIMSS الجديدة: اضغط على الصورة، واسحب رؤوس الشكل، والأعمدة مع تسمية وعنوان — تُصحَّح آليًا ولا يصل المفتاح للطالب', async () => {
    const src = require('../content/sim4.json');
    const rows = db.prepare('SELECT journey, data, published FROM questions').all().map((r) => ({ ...r, d: JSON.parse(r.data) })).filter((r) => r.d.source && r.d.source.bank === src[0].source.bank);
    assert.equal(rows.length, src.length, 'كل الأسئلة أُدخلت'); assert.ok(rows.every((r) => r.published === 1));
    for (const r of rows) {
      const it = src.find((x) => x.source.n === r.d.source.n);
      r.d.parts.forEach((p, i) => {
        const v = p.type === 'shape' ? it.parts[i].sol : p.type === 'hotspot' ? p.a : p.labelAt !== undefined || p.titleAcc ? { v: p.a, lab: (p.labelAcc || [''])[0], title: (p.titleAcc || [''])[0] } : p.a;
        const g = S.gradePart(p, v); assert.equal(g.points, g.max, `${r.journey} #${r.d.source.n} (${p.type})`);
        if (p.type === 'shape') assert.equal(S.gradePart(p, p.start).points, 0, 'نقطة البداية ليست حلًّا');
        if (p.type === 'hotspot') assert.equal(S.gradePart(p, [p.spots.findIndex((_, k) => !p.a.includes(k))]).points, 0, 'المنطقة الخطأ صفر');
        assert.ok(!('sol' in p), 'الحل المرجعي لا يُخزَّن');
      });
    }
    // الهندسة: شكل يتقاطع مع نفسه أو مثلث غير متساوي الساقين لا يُقبل
    assert.equal(S.gradePart({ type: 'shape', pts: 1, a: { kind: 'quad' } }, [[0, 0], [4, 3], [4, 0], [0, 3]]).points, 0);
    assert.equal(S.gradePart({ type: 'shape', pts: 1, a: { kind: 'isosceles', base: 6, height: 4 } }, [[0, 0], [6, 0], [1, 4]]).points, 0);
    const c = client(); ok(await c.post('/api/guest', { grade: '4' }));
    const pr = ok(await c.post('/api/practice/start', { journey: 'sci4', mock: 5, qtype: 't:hotspot' }));
    assert.ok(pr.questions.length >= 3 && pr.questions.every((qq) => qq.parts.some((p) => p.type === 'hotspot')), 'تصفية النوع تعمل');
    assert.ok(pr.questions.every((qq) => qq.parts.every((p) => p.a === undefined && p.labelAcc === undefined && p.titleAcc === undefined)), 'المفتاح لا يصل للطالب');
    const pm = ok(await c.post('/api/practice/start', { journey: 'math4', mock: 30, qtype: 't:bars' }));
    assert.ok(pm.questions.some((qq) => qq.parts.some((p) => p.labelAt !== undefined)), 'سؤال تسمية العمود متاح');
    assert.ok(pm.questions.every((qq) => qq.parts.every((p) => p.labelAcc === undefined && p.titleAcc === undefined)));
  });
  await step('البلاطات والتجارب الافتراضية: التغطية التامة والتجربة العادلة فقط تأخذان الدرجة', async () => {
    const src = require('../content/sim5.json');
    const rows = db.prepare('SELECT journey, data, published FROM questions').all().map((r) => ({ ...r, d: JSON.parse(r.data) })).filter((r) => r.d.source && r.d.source.bank === src[0].source.bank);
    assert.equal(rows.length, src.length); assert.ok(rows.every((r) => r.published === 1));
    for (const r of rows) r.d.parts.forEach((p, i) => {
      const g = S.gradePart(p, correctAnswer(p)); assert.equal(g.points, g.max, `${r.journey} #${r.d.source.n} (${p.type})`);
      if (p.type === 'experiment') {
        const unfair = correctAnswer(p); const other = p.vars.find((V) => V.k !== p.a.vary); unfair.s[1][other.k] = other.opts[1];
        assert.equal(S.gradePart(p, unfair).points, 0, 'تغيير متغيرين معًا ليس تجربة عادلة');
      }
      if (p.type === 'tiles') { const sol = correctAnswer(p); assert.equal(S.gradePart(p, sol.slice(1)).points, 0, 'تغطية ناقصة'); }
    });
    const c = client(); ok(await c.post('/api/guest', { grade: '8' }));
    const pr = ok(await c.post('/api/practice/start', { journey: 'sci8', mock: 10, qtype: 't:experiment' }));
    assert.ok(pr.questions.length >= 2 && pr.questions.every((qq) => qq.parts.every((p) => p.a === undefined)), 'المفتاح محجوب');
  });
  await step('المعامل المتحركة (الصبغة، الضوء والظل، المغناطيس): التجربة العادلة فقط تأخذ الدرجة', async () => {
    for (const [file, labs] of [['sim6', ['diffuse']], ['sim7', ['shadow', 'magnet']]]) {
    const src = require('../content/' + file + '.json');
    const rows = db.prepare('SELECT journey, data, published FROM questions').all().map((r) => ({ ...r, d: JSON.parse(r.data) })).filter((r) => r.d.source && r.d.source.bank === src[0].source.bank);
    assert.equal(rows.length, src.length); assert.ok(rows.every((r) => r.published === 1 && labs.includes(r.d.parts[0].lab)), file);
    for (const r of rows) r.d.parts.forEach((p, i) => {
      const g = S.gradePart(p, correctAnswer(p)); assert.equal(g.points, g.max, r.journey + ' #' + r.d.source.n + ' جزء ' + i);
      if (p.type === 'experiment') { const un = correctAnswer(p), other = p.vars.find((V) => V.k !== p.a.vary); un.s[1][other.k] = other.opts[1]; assert.equal(S.gradePart(p, un).points, 0, 'متغيران معًا'); }
    });
    }
    const c = client(); ok(await c.post('/api/guest', { grade: '4' }));
    const pr = ok(await c.post('/api/practice/start', { journey: 'sci4', mock: 10, qtype: 't:experiment' }));
    assert.ok(pr.questions.some((qq) => qq.parts[0].lab === 'diffuse'), 'نوع المعمل يصل للطالب');
  });
  await step('الاختبار التكيّفي وبيانات العملية: مرحلتان (أصعب/أيسر حسب الأولى) والزمن ومرات التعديل للمعلم', async () => {
    const lvl = (d) => ({ easy: 1, medium: 2, hard: 3 })[d] || 2;
    const run = async (good) => {
      const c = client(); ok(await c.post('/api/guest', { grade: '8' }));
      const s1 = ok(await c.post('/api/practice/start', { journey: 'math8', mock: 10, adaptive: true }));
      assert.ok(s1.adaptive && s1.stage === 1 && s1.total === 10 && s1.questions.length === 5, 'المرحلة الأولى نصف الاختبار');
      assert.ok(s1.questions.every((qq) => qq.parts.every((p) => p.a === undefined)), 'المفتاح محجوب');
      const full = Object.fromEntries(db.prepare('SELECT id, data FROM questions WHERE id IN (' + s1.questions.map((x) => +x.id).join(',') + ')').all().map((r) => [r.id, JSON.parse(r.data)]));
      const ans1 = good ? Object.fromEntries(s1.questions.map((qq) => [qq.id, { parts: Object.fromEntries(full[qq.id].parts.map((p, i) => [i, correctAnswer(p)])) }])) : {};
      const s2 = ok(await c.post(`/api/practice/${s1.id}/next`, { answers: ans1 }));
      assert.equal(s2.questions.length, 5);
      assert.ok(!s2.questions.some((x) => s1.questions.some((y) => y.id === x.id)), 'لا تكرار بين المرحلتين');
      assert.equal((await c.post(`/api/practice/${s1.id}/next`, { answers: ans1 })).status, 409, 'لا انتقال مرتين');
      const L = s2.questions.map((x) => lvl(x.diff)), hard = L.filter((x) => x === 3).length, easy = L.filter((x) => x === 1).length;
      if (good) assert.ok(hard >= easy, 'المسار الأصعب'); else assert.ok(easy >= hard, 'المسار الأيسر');
      // إجابات المرحلة الأولى المثبتة على الخادم هي المعتمدة، حتى لو أُرسلت غيرها لاحقًا
      const proc = Object.fromEntries(s1.questions.concat(s2.questions).map((x, k) => [x.id, { ms: 1000 * (k + 3), ch: k % 3, v: 1 }]));
      const r = ok(await c.post(`/api/practice/${s1.id}/check`, { answers: good ? {} : ans1, proc }));
      assert.equal(r.results.length, 10);
      assert.equal(r.adaptive.route, good ? 'hard' : 'easy');
      const st1 = r.results.filter((x) => x.stage === 1);
      assert.equal(st1.length, 5);
      assert.equal(st1.every((x) => x.correct), good, 'الأولى من الإجابات المثبتة');
      const me = db.prepare("SELECT user_id FROM practice_log WHERE mode='adaptive' ORDER BY id DESC LIMIT 1").get().user_id;
      const logged = db.prepare('SELECT ms, changes FROM practice_log WHERE user_id=? AND ms IS NOT NULL').all(me);
      assert.equal(logged.length, 10, 'الزمن محفوظ في سجل التدريب');
    };
    await run(true); await run(false);
    // بيانات العملية في المحاولة الرسمية: تُنظَّف وتُحفظ مع الإجابة، ولا تغيّر الإجابات
    const imp = ok(await ad.post('/api/admin/users/import', { grade: '4', students: [{ name: 'طالب بيانات العملية', school: 'مدرسة التجربة' }] }));
    const c = client(); ok(await c.login(imp.created[0].username, imp.created[0].password));
    ok(await c.post('/api/me/track', { journey: 'math4', track: 'data' }));
    const st = await c.post('/api/attempts/start', { journey: 'math4', stage: 'castle' });
    assert.equal(st.status, 200, 'بدء المحاولة');
    {
      const att = st.data, qid = att.questions ? att.questions[0].id : ok(await c.get(`/api/attempts/${att.id}`)).questions[0].id;
      ok(await c.put(`/api/attempts/${att.id}/answers`, { items: [{ qid, parts: { 0: 'x' }, proc: { ms: 42500.7, ch: 3, v: 2 } }] }));
      ok(await c.put(`/api/attempts/${att.id}/answers`, { items: [{ qid, proc: { ms: 9e12, ch: -4, v: 'z' } }] }));
      const v = ok(await c.get(`/api/attempts/${att.id}`));
      assert.deepEqual(v.answers[qid].proc, { ms: 6 * 3600e3, ch: 0, v: 0 }, 'القيم تُقصّ وتُنظَّف');
      assert.equal(v.answers[qid].parts[0], 'x', 'إرسال الزمن وحده لا يمسح الإجابة');
      ok(await c.put(`/api/attempts/${att.id}/answers`, { items: [{ qid, proc: { ms: 42500, ch: 3, v: 2 } }] }));
      ok(await c.post(`/api/attempts/${att.id}/submit`));
      const it = ok(await ad.get('/api/admin/insights/math4')).items.find((x) => x.id === qid);
      assert.ok(it && it.avgMs > 0 && it.changedPct > 0, 'تحليل المفردات يعرض الزمن ونسبة التعديل');
    }
  });
  await step('ملخصات صفحات الكتب: المدير يرفع، والطالب والزائر يرون صفّهم فقط', async () => {
    const up = async (c, bytes) => { const r = await fetch(base + '/api/admin/pages/upload', { method: 'POST', headers: { Cookie: c.cookie(), 'Content-Type': 'application/octet-stream' }, body: bytes }); return { status: r.status, data: await r.json() }; };
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8]);
    assert.equal((await up(gr, jpg)).status, 403, 'الرفع للمدير فقط');
    assert.equal((await up(ad, Buffer.from('not an image'))).status, 400, 'يرفض غير الصور');
    const img = ok(await up(ad, jpg)).url; assert.match(img, /^\/api\/media\/page-[a-f0-9]{16}\.jpg$/);
    const pg = { grade: '4', subject: 'math', book: 'student', term: 1, pdf: 12, printed: '10', topic: 'الأعداد حتى المليون', skill: 'القراءة', img, thumb: img };
    assert.equal((await gr.post('/api/admin/pages', pg)).status, 403);
    assert.equal((await ad.post('/api/admin/pages', { ...pg, img: '/api/media/x.jpg' })).status, 400, 'الصورة يجب أن تكون مرفوعة');
    ok(await ad.post('/api/admin/pages', pg)); ok(await ad.post('/api/admin/pages', { ...pg, topic: 'الأعداد حتى المليون (محدّث)' }));
    ok(await ad.post('/api/admin/pages', { ...pg, grade: '8', pdf: 5 }));
    ok(await ad.post('/api/admin/pages', { ...pg, grade: '8', book: 'lessons', pdf: 5, topic: 'درس مصوّر' }), 'رف الدروس المصوّرة مستقل عن صفحات الكتاب');
    assert.equal((await ad.post('/api/admin/pages', { ...pg, book: 'other' })).status, 400);
    assert.equal(ok(await ad.get('/api/pages?grade=4')).items.length, 1, 'التحديث لا يكرر الصفحة');
    assert.equal(ok(await ad.get('/api/pages?grade=4')).items[0].topic, 'الأعداد حتى المليون (محدّث)');
    const s4 = ok(await ad.post('/api/admin/users/import', { grade: '4', students: [{ name: 'طالب الملخصات', school: 'مدرسة', section: '1' }] })).created[0];
    const st = client(); ok(await st.login(s4.username, s4.password));
    const sv = ok(await st.get('/api/pages?grade=8'));
    assert.ok(sv.items.length === 1 && sv.items[0].grade === '4' && !sv.canManage, 'الطالب يرى صفّه فقط');
    const g = client(); ok(await g.post('/api/guest', { grade: '8' }));
    assert.ok(ok(await g.get('/api/pages')).items.every((x) => x.grade === '8'), 'الزائر يرى صفّه');
    assert.equal((await st.get(img)).status, 200, 'الطالب يفتح الصورة');
    assert.equal((await gr.del('/api/admin/pages?grade=4')).status, 403);
    assert.equal(ok(await ad.del('/api/admin/pages?grade=4')).deleted, 1);
    assert.equal(ok(await ad.get('/api/pages?grade=8')).items.length, 2, 'الحذف لصف واحد فقط');
  });
  server.close(); db.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  const failed = results.filter((x) => !x).length;
  console.log(`\n${results.length - failed}/${results.length} نجحت`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
