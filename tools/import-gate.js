// يبني أسئلة «بوابة تيمز» و«أفكّر كعالم» ويضيفها إلى content/math4.json و content/sci4.json
// الاستخدام: node tools/import-gate.js   (يستبدل أي نسخة سابقة من هذه البنوك)
const fs = require('fs');
const path = require('path');
const { build } = require('./gate/lib');
const reason = require('./gate/reason');
const sets = [require('./gate/math4-t1'), require('./gate/math4-t2'), reason.math, require('./gate/sci4-t1'), require('./gate/sci4-t2'), require('./gate/sci4-earth'), reason.sci];
const isGate = (b) => /^(بوابة تيمز|أفكّر كعالم|كتيب تيمز)/.test(String(b || ''));
const DOMAINS = { math4: ['numbers', 'geometry', 'data'], sci4: ['life', 'physical', 'earth'] };
const media = path.join(__dirname, '..', 'content', 'media');

const byJourney = {};
for (const s of sets) {
  const items = build(s.journey, s.bank, s.items);
  for (const it of items) {
    if (!DOMAINS[s.journey].includes(it.domain)) throw new Error(`مجال غير معروف: ${it.domain} في ${s.bank} #${it.source.n}`);
    for (const m of (it.fig + it.stem).matchAll(/\/api\/media\/([\w.-]+)/g)) if (!fs.existsSync(path.join(media, m[1]))) throw new Error(`صورة مفقودة: ${m[1]} (${s.bank} #${it.source.n})`);
  }
  (byJourney[s.journey] ||= []).push(...items);
  console.log(`${s.bank}: ${items.length}`);
}
for (const [j, items] of Object.entries(byJourney)) {
  const f = path.join(__dirname, '..', 'content', j + '.json');
  const old = JSON.parse(fs.readFileSync(f, 'utf8')).filter((it) => !isGate(it.source && it.source.bank));
  fs.writeFileSync(f, JSON.stringify([...old, ...items], null, 2));
  const c = {}; for (const it of items) c[it.domain] = (c[it.domain] || 0) + 1;
  console.log(`${j}: +${items.length}`, c, `المجموع ${old.length + items.length}`);
}
