// «شدّ الحبل»: البطل العُماني (طالب أو طالبة) يشدّ الحبل مع وحش في كل مرحلة. لا عراك ولا ضربات.
// قاعدة العدالة: أثناء الاختبار الرسمي لا تُكشف صحة أي إجابة؛ كل سؤال مُجاب «يشحن سحبة» فقط.
// بعد نشر النتيجة تُلعب الجولة سؤالًا بسؤال: الإجابة الصحيحة سحبة للطالب، والخاطئة سحبة للوحش.
// قوة الوحش = حد النجاح من مجموع الدرجات، فيسقط الوحش في الطين إذا (وفقط إذا) بلغ الطالب حد النجاح.
// مسائل الحبل (rope.js) للعب فقط: لا تغيّر أي درجة.
import { esc, el, modal, safeStorage, api } from './ui.js';
import { puzzleBar, levelForStage } from './rope.js';

const IMG = (id) => `/img/battle/${id}.webp`;

export const HEROES = {
  boy: { id: 'boy', name: 'البطل العُماني', weapon: 'قبضة الرياضيات' },
  girl: { id: 'girl', name: 'البطلة العُمانية', weapon: 'قبضة العلوم' },
};

export const MONSTERS = {
  cobra: { name: 'كوبرا الأعداد', tag: 'سيدة الجمع والطرح والضرب والقسمة', tracks: ['numbers'] },
  genie: { name: 'مارد الرمال', tag: 'يلقي المعادلات والرموز', tracks: ['algebra'] },
  golem: { name: 'عملاق القلعة', tag: 'حارس الأشكال والهندسة', tracks: ['geometry'] },
  falcon: { name: 'الصقر الآلي', tag: 'يرصد البيانات من السماء', tracks: ['data'] },
  palm: { name: 'حارس النخيل', tag: 'روح الكائنات الحية', tracks: ['life', 'biology'] },
  salamander: { name: 'سمندل المختبر', tag: 'سيد التفاعلات والمواد', tracks: ['physical', 'chemistry'] },
  scorpion: { name: 'عقرب البلّورات', tag: 'يلسع بطاقة الذرّة', tracks: ['physics', 'physical'] },
  wolf: { name: 'ذئب الجليد', tag: 'عاصفة الطقس والمناخ', tracks: ['earth'] },
  serpent: { name: 'تنين البحر', tag: 'سيد أمواج بحر عُمان', tracks: ['earth', 'ship'] },
  dragon: { name: 'تنين القلاع', tag: 'الزعيم الأخير — حارس الخنجر', tracks: ['khanjar'], boss: true },
};

const store = safeStorage();

// ---------- الأصوات: تُولَّد في المتصفح (Web Audio) دون ملفات ----------
let actx = null;
export const sfxOn = () => { try { return store.getItem('battle-sound') !== '0'; } catch { return true; } };
const setSfx = (on) => { try { store.setItem('battle-sound', on ? '1' : '0'); } catch { /* تجاهل */ } };
function ctx() {
  if (!sfxOn()) return null;
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); return actx; } catch { return null; }
}
function tone(c, { f = 440, f2 = null, type = 'sine', t = 0, d = 0.2, v = 0.2 }) {
  const o = c.createOscillator(), g = c.createGain(), t0 = c.currentTime + t;
  o.type = type; o.frequency.setValueAtTime(f, t0); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + d);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  o.connect(g).connect(c.destination); o.start(t0); o.stop(t0 + d + 0.02);
}
function noise(c, { t = 0, d = 0.15, v = 0.25, hp = 800 }) {
  const n = Math.floor(c.sampleRate * d), buf = c.createBuffer(1, n, c.sampleRate), ch = buf.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t0 = c.currentTime + t;
  src.buffer = buf; f.type = 'highpass'; f.frequency.value = hp; g.gain.value = v;
  src.connect(f).connect(g).connect(c.destination); src.start(t0);
}
export const sfx = {
  slash() { const c = ctx(); if (!c) return; noise(c, { d: 0.12, v: 0.3, hp: 2500 }); tone(c, { f: 900, f2: 300, type: 'triangle', d: 0.14, v: 0.12 }); },
  hit() { const c = ctx(); if (!c) return; tone(c, { f: 160, f2: 50, type: 'sine', d: 0.25, v: 0.45 }); noise(c, { d: 0.1, v: 0.2, hp: 400 }); },
  roar() { const c = ctx(); if (!c) return; tone(c, { f: 220, f2: 70, type: 'sawtooth', d: 0.45, v: 0.12 }); tone(c, { f: 150, f2: 55, type: 'square', d: 0.4, v: 0.05 }); },
  charge() { const c = ctx(); if (!c) return; [660, 880, 1320].forEach((f, i) => tone(c, { f, type: 'sine', t: i * 0.06, d: 0.18, v: 0.08 })); },
  win() { const c = ctx(); if (!c) return; [523, 659, 784, 1047].forEach((f, i) => tone(c, { f, type: 'triangle', t: i * 0.13, d: i === 3 ? 0.6 : 0.2, v: 0.18 })); },
  step() { const c = ctx(); if (!c) return; tone(c, { f: 90, f2: 55, type: 'sine', d: 0.08, v: 0.12 }); noise(c, { d: 0.05, v: 0.05, hp: 1500 }); },
  cast() { const c = ctx(); if (!c) return; tone(c, { f: 300, f2: 1400, type: 'sine', d: 0.4, v: 0.12 }); tone(c, { f: 450, f2: 1800, type: 'triangle', t: 0.05, d: 0.35, v: 0.06 }); },
  shield() { const c = ctx(); if (!c) return; tone(c, { f: 900, f2: 700, type: 'triangle', d: 0.35, v: 0.14 }); tone(c, { f: 1350, type: 'sine', d: 0.45, v: 0.07 }); noise(c, { d: 0.08, v: 0.2, hp: 3000 }); },
  lose() { const c = ctx(); if (!c) return; [392, 330, 262].forEach((f, i) => tone(c, { f, type: 'triangle', t: i * 0.22, d: 0.35, v: 0.14 })); },
  pull() { const c = ctx(); if (!c) return; tone(c, { f: 140, f2: 70, type: 'sawtooth', d: 0.35, v: 0.07 }); noise(c, { d: 0.25, v: 0.12, hp: 600 }); tone(c, { f: 420, f2: 260, type: 'triangle', t: 0.05, d: 0.2, v: 0.05 }); },
  fall() { const c = ctx(); if (!c) return; tone(c, { f: 110, f2: 40, type: 'sine', d: 0.35, v: 0.4 }); noise(c, { t: 0.05, d: 0.18, v: 0.18, hp: 300 }); },
  splash() { const c = ctx(); if (!c) return; noise(c, { d: 0.5, v: 0.3, hp: 250 }); tone(c, { f: 180, f2: 60, type: 'sine', d: 0.5, v: 0.3 }); },
  ok() { const c = ctx(); if (!c) return; [660, 990].forEach((f, i) => tone(c, { f, type: 'triangle', t: i * 0.09, d: 0.16, v: 0.12 })); },
  bad() { const c = ctx(); if (!c) return; tone(c, { f: 200, f2: 150, type: 'square', d: 0.28, v: 0.06 }); },
};
function soundBtn() {
  const b = el(`<button type="button" class="snd" aria-label="الصوت" title="الصوت"></button>`);
  const paint = () => { b.textContent = sfxOn() ? '🔊' : '🔇'; b.setAttribute('aria-pressed', String(sfxOn())); };
  b.onclick = () => { setSfx(!sfxOn()); paint(); if (sfxOn()) sfx.charge(); };
  paint();
  return b;
}
const key = (attId) => `battle:${attId}`;

/** الوحش المقترح لمسار الطالب ومرحلته */
export function suggested(att) {
  if (att.stage === 'khanjar') return 'dragon';
  if (att.stage === 'ship') return 'serpent'; // السفينة تبحر، فخصمها المقترح تنين البحر
  const t = att.track || '';
  const hit = Object.entries(MONSTERS).find(([, m]) => !m.boss && m.tracks.includes(t));
  return hit ? hit[0] : 'golem';
}

/** اختيار الطالب لهذه المحاولة (محفوظ على الجهاز)، أو الافتراضي */
export function getChoice(att) {
  if (att.battle && HEROES[att.battle.hero] && MONSTERS[att.battle.monster]) return { ...att.battle };
  try { const c = JSON.parse(store.getItem(key(att.id)) || 'null'); if (c && HEROES[c.hero] && MONSTERS[c.monster]) return c; } catch { /* تجاهل */ }
  let hero = 'boy'; try { hero = store.getItem('battle-hero') || 'boy'; } catch { /* تجاهل */ }
  return { hero: HEROES[hero] ? hero : 'boy', monster: suggested(att) };
}
function saveChoice(att, c) {
  try { store.setItem(key(att.id), JSON.stringify(c)); store.setItem('battle-hero', c.hero); } catch { /* تجاهل */ }
  att.battle = { ...c };
  // الحفظ في الخادم يجعل الاختيار يظهر على أي جهاز، ويُحتسب في مجموعة الوحوش
  if (att.id !== 'practice') api(`/api/attempts/${att.id}/battle`, { method: 'POST', body: c }).catch(() => {});
}
export const hasChoice = (att) => { if (att.battle) return true; try { return !!store.getItem(key(att.id)); } catch { return false; } };

/** شاشة اختيار المحارب والوحش قبل بدء المعركة */
export function pickDialog(att) {
  return new Promise((resolve) => {
    const c = getChoice(att);
    const boss = att.stage === 'khanjar';
    const order = boss ? ['dragon'] : [suggested(att), ...Object.keys(MONSTERS).filter((k) => k !== 'dragon' && k !== suggested(att))];
    const m = modal(`<div class="bpick">
      <h3>🪢 استعد لشدّ الحبل!</h3>
      <p class="muted small">${boss ? 'وصلت إلى الزعيم الأخير. الفوز عليه يمنحك وسام الخنجر العُماني.' : 'اختر بطلك واختر الوحش الذي ستشدّ معه الحبل في هذه المرحلة.'} كل إجابة صحيحة سحبة لك، ومن يُسحب إلى بركة الطين يخسر. تظهر النتيجة عند نشر نتيجتك.</p>
      <div class="bp-label">بطلك</div>
      <div class="bp-heroes">${Object.values(HEROES).map((h) => `<button type="button" class="bp-card hero ${c.hero === h.id ? 'on' : ''}" data-hero="${h.id}" aria-pressed="${c.hero === h.id}"><img src="${IMG(h.id)}" alt=""><b>${h.name}</b><span>${h.weapon}</span></button>`).join('')}</div>
      <div class="bp-label">${boss ? 'خصمك' : 'اختر الوحش'}</div>
      <div class="bp-monsters">${order.map((k, i) => `<button type="button" class="bp-card mon ${c.monster === k ? 'on' : ''}" data-mon="${k}" aria-pressed="${c.monster === k}"><img src="${IMG(k)}" alt="" loading="lazy"><b>${MONSTERS[k].name}</b><span>${MONSTERS[k].tag}</span>${i === 0 && !boss ? '<em>مقترح لمسارك</em>' : ''}</button>`).join('')}</div>
      <div class="actions"><button class="btn primary lg" data-go>ابدأ شدّ الحبل 🪢</button></div></div>`, { wide: true, onClose: () => { saveChoice(att, c); resolve(c); } });
    const r = m.root;
    r.querySelectorAll('[data-hero]').forEach((b) => (b.onclick = () => { c.hero = b.dataset.hero; r.querySelectorAll('[data-hero]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }); }));
    r.querySelectorAll('[data-mon]').forEach((b) => (b.onclick = () => { c.monster = b.dataset.mon; r.querySelectorAll('[data-mon]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }); }));
    r.querySelector('[data-go]').onclick = () => m.close();
  });
}

/** ساحة شدّ الحبل */
const RM = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const AR_NUM = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);

/** ساحة «شدّ الحبل»: الوحش يمسك طرف الحبل ويعطي الطالب الطرف الآخر، والراية في منتصف الحبل تبيّن من يتقدّم.
 *  من يُسحب إلى بركة الطين في المنتصف يسقط فيها. لا سيوف ولا ضربات. */
export function arena(host, { hero, monster, heroHp, monHp, compact = false, charge = null }) {
  const H = HEROES[hero], M = MONSTERS[monster];
  const st = { heroMax: heroHp, monMax: monHp, hero: heroHp, mon: monHp };
  const hpBox = (s, name) => `<div class="hpwrap" data-hp="${s}"><div class="hpname">${esc(name)}</div><div class="hp"><i class="ghost"></i><span></span></div><div class="hpnum"></div></div>`;
  const node = el(`<div class="arena tug ${compact ? 'compact' : ''}">
    <div class="hud">${hpBox('hero', 'قوة ' + H.name)}<div class="mid">${charge ? '<div class="charge" data-r="charge"></div>' : ''}<span class="vs">🪢</span></div>${hpBox('mon', 'قوة ' + M.name)}</div>
    <div class="tug-stage">
      <div class="tug-ground"></div>
      <div class="tug-mud" data-r="mud"><i></i><i></i><i></i></div>
      <div class="tug-line"></div>
      <div class="tug-rig" data-r="rig" dir="ltr">
        <div class="tug-f mon" data-f="mon"><div class="tug-shadow"></div><img src="${IMG(monster)}" alt="${esc(M.name)}"></div>
        <div class="tug-rope" data-r="rope"><i class="flag"></i></div>
        <div class="tug-f hero" data-f="hero"><div class="tug-shadow"></div><img src="${IMG(hero)}" alt="${esc(H.name)}"></div>
      </div>
      <div class="tug-pzhost" data-r="pz"></div>
    </div>
    <div class="caption" data-r="cap" aria-hidden="true"></div>
  </div>`);
  node.appendChild(soundBtn());
  host.appendChild(node);
  // في الساحة الصغيرة (أعلى الاختبار) يظهر شريط المسألة تحت المشهد حتى لا يغطي البطلين
  if (compact) node.querySelector('.tug-stage').after(node.querySelector('[data-r=pz]'));
  const fx = { hero: node.querySelector('[data-f=hero]'), mon: node.querySelector('[data-f=mon]') };
  const hpEl = { hero: node.querySelector('[data-hp=hero]'), mon: node.querySelector('[data-hp=mon]') };
  const rig = node.querySelector('[data-r=rig]'), rope = node.querySelector('[data-r=rope]');
  // سحبات المسائل تُنقص قوة الوحش مؤقتًا (bonus) دون ١٥٪، ويستعيدها قبل النهاية إن لم ينجح الطالب
  st.bonus = 0;
  const shown = (s) => (s === 'mon' ? Math.max(Math.min(Math.max(0, st.mon), st.monMax * 0.15), st.mon - st.bonus) : st[s]);
  const frac = (s) => Math.max(0, shown(s)) / ((s === 'hero' ? st.heroMax : st.monMax) || 1);
  /** موضع الراية: موجب = نحو الطالب، سالب = نحو الوحش */
  const shift = () => Math.max(-1, Math.min(1, frac('hero') - frac('mon')));
  const setShift = (s) => node.style.setProperty('--s', String(s));

  function paint(instant) {
    for (const s of ['hero', 'mon']) {
      const pct = frac(s) * 100;
      const bar = hpEl[s].querySelector('.hp span'), ghost = hpEl[s].querySelector('.hp .ghost');
      if (instant) { bar.style.transition = ghost.style.transition = 'none'; void bar.offsetWidth; }
      bar.style.width = pct + '%'; ghost.style.width = pct + '%';
      if (instant) setTimeout(() => { bar.style.transition = ghost.style.transition = ''; }, 30);
      bar.className = pct > 50 ? '' : pct > 20 ? 'mid' : 'low';
      hpEl[s].querySelector('.hpnum').textContent = `${AR_NUM(Math.round(pct))}٪`;
    }
    if (instant) { rig.style.transition = 'none'; setShift(shift()); void rig.offsetWidth; rig.style.transition = ''; } else setShift(shift());
  }
  function pop(side, text, cls) {
    const p = el(`<div class="dmg ${cls}">${text}</div>`);
    fx[side].appendChild(p);
    setTimeout(() => p.remove(), 1200);
  }
  function caption(text, kind) {
    const c = node.querySelector('[data-r=cap]');
    c.className = 'caption ' + (kind || '');
    c.textContent = text;
    void c.offsetWidth; c.classList.add('show');
  }
  function dust(side) {
    if (RM()) return;
    const d = el('<div class="tug-dust"><i></i><i></i><i></i></div>');
    fx[side].appendChild(d);
    setTimeout(() => d.remove(), 700);
  }
  /** وضعية مؤقتة: يُضاف صنف ثم يُزال */
  async function pose(side, cls, ms) { fx[side].classList.add(cls); await wait(RM() ? Math.min(ms, 200) : ms); fx[side].classList.remove(cls); }
  function tense() { rope.classList.remove('tense'); void rope.offsetWidth; rope.classList.add('tense'); }

  /** سحبة: side يشدّ الحبل نحوه، فيفقد الطرف الآخر من قوته d ويتقدّم الحبل */
  async function pull(side, d, label) {
    const other = side === 'hero' ? 'mon' : 'hero';
    sfx.pull(); tense();
    fx[side].classList.add('heave'); fx[other].classList.add('stumble');
    await wait(RM() ? 80 : 260);
    st[other] -= d;
    paint();
    dust(other);
    pop(other, label || '−' + fmt(d), side === 'hero' ? 'blue' : 'red');
    await wait(RM() ? 120 : 520);
    fx[side].classList.remove('heave'); fx[other].classList.remove('stumble');
    await wait(RM() ? 50 : 180);
  }
  /** المسألة الخاطئة: الوحش يشدّ بقوة فيسقط الطالب ثم ينهض (لا تتغير القوة) */
  /** سحبة مسألة صحيحة: تنقص قوة الوحش مؤقتًا */
  async function boost(d) {
    const before = shown('mon');
    sfx.pull(); tense();
    fx.hero.classList.add('heave'); fx.mon.classList.add('stumble');
    await wait(RM() ? 80 : 260);
    st.bonus += d; paint(); dust('mon');
    const dd = before - shown('mon');
    pop('mon', dd > 0 ? '−' + AR_NUM(Math.round(dd / (st.monMax || 1) * 100)) + '٪ 💪' : '💪 صامد', 'blue');
    await wait(RM() ? 120 : 520);
    fx.hero.classList.remove('heave'); fx.mon.classList.remove('stumble');
    await wait(RM() ? 50 : 180);
    return dd > 0;
  }
  /** الوحش يستعيد قوته المؤقتة */
  function recover() { const had = st.bonus > 0; st.bonus = 0; paint(); return had; }
  async function yank() {
    sfx.pull(); tense();
    fx.mon.classList.add('heave');
    node.style.setProperty('--y', '-.45');
    await wait(RM() ? 80 : 220);
    sfx.fall(); dust('hero'); pop('hero', '💥 وقعت!', 'red');
    await pose('hero', 'fall', 950);
    fx.mon.classList.remove('heave');
    node.style.setProperty('--y', '0');
    await wait(RM() ? 50 : 250);
  }
  const fmt = (v) => AR_NUM(Math.max(0, Math.round(v * 10) / 10));
  paint(true);
  return {
    node, caption, state: st, paint, pull, yank, boost, recover,
    /** مكان شريط المسألة فوق الحبل */
    pzHost: node.querySelector('[data-r=pz]'),
    /** النهاية: يُسحب الخاسر إلى بركة الطين ويسقط فيها، ويرفع الفائز يديه */
    async finale(heroWon) {
      const loser = heroWon ? 'mon' : 'hero', winner = heroWon ? 'hero' : 'mon';
      sfx.pull(); tense();
      fx[winner].classList.add('heave');
      // يُجرّ الخاسر وحده إلى البركة ويقصر الحبل معه، ويبقى الفائز ظاهرًا في مكانه
      rig.classList.add('final');
      setShift(0);
      node.classList.add(heroWon ? 'drag-mon' : 'drag-hero');
      fx[loser].classList.add('dragged');
      await wait(RM() ? 300 : 1100);
      sfx.splash();
      node.querySelector('[data-r=mud]').classList.add('splash');
      fx[loser].classList.add('sunk');
      fx[winner].classList.remove('heave');
      await wait(RM() ? 200 : 700);
      fx[winner].classList.add('cheer');
    },
    /** شحن أثناء الاختبار الرسمي (دون كشف الصحة): كل سؤال مُجاب يزيد قبضة الطالب على الحبل */
    setCharge(done, total) {
      const c = node.querySelector('[data-r=charge]');
      if (!c) return;
      const prev = +c.dataset.done || 0;
      c.dataset.done = done;
      c.textContent = `💪 ${AR_NUM(done)}/${AR_NUM(total)}`;
      c.title = 'سحبات مشحونة: تُطلق عند نشر النتيجة';
      if (done > prev) { sfx.charge(); fx.hero.classList.remove('grip'); void fx.hero.offsetWidth; fx.hero.classList.add('grip'); pop('hero', '💪', 'gold'); }
    },
  };
}

/** حساب قوة الطرفين من حد النجاح: يسقط الوحش في الطين إذا (وفقط إذا) بلغ الطالب حد النجاح */
export function hpFor(maxPoints, passPercent) {
  const p = Math.min(100, Math.max(0, +passPercent || 0)) / 100;
  return { mon: Math.max(0.001, p * maxPoints), hero: (1 - p) * maxPoints + 0.001 };
}

/** شدّ الحبل بعد نشر النتيجة: سؤالًا بسؤال. في دور الطالب تظهر مسألة فوق الحبل (للعب فقط، لا تغيّر النتيجة) */
export function replay(host, att, { onEnd } = {}) {
  const r = att.result;
  const c = getChoice(att);
  const max = r.max || att.questions.reduce((s, q) => s + (+q.points || 0), 0);
  const hp = hpFor(max, att.passPercent);
  const wrap = el(`<section class="battle-result card"><div class="row"><h2 style="margin:0">🪢 شدّ الحبل — ${esc(att.stageName)}</h2><span class="spacer"></span>
      <label class="small rp-toggle"><input type="checkbox" data-a="pz" checked> مسائل الحبل</label>
      <button class="btn sm" data-a="again" hidden>↻ أعد اللعب</button><button class="btn sm gold" data-a="skip">تخطَّ ⏭</button></div>
    <div data-r="arena"></div><div class="blog" data-r="log" role="status" aria-live="polite"></div></section>`);
  host.appendChild(wrap);
  const log = wrap.querySelector('[data-r=log]');
  const steps = att.questions.map((q, k) => {
    const s = (r.scores || {})[q.id] || {};
    const got = +s.points || 0, qmax = +q.points || q.parts.reduce((t, p) => t + (+p.pts || 1), 0);
    return { k, got, lost: Math.max(0, qmax - got) };
  });
  let A, PZ = null, run = 0, ended = false, wake = null;
  const pzh = {};
  const won = !!r.passed, mName = MONSTERS[c.monster].name;
  const level = levelForStage(att.stage);
  const usePz = () => wrap.querySelector('[data-a=pz]').checked;
  /** ينتظر حلّ المسألة (أو ١٢ ثانية) قبل سحبة الطالب. الخطأ يُسقط الطالب ثم تظهر مسألة جديدة */
  function solve(me) {
    if (!usePz()) return Promise.resolve(false);
    return new Promise((res) => {
      const t = setTimeout(() => done(), 12000);
      function done(ok = false) { clearTimeout(t); wake = null; PZ.hide(); res(ok); }
      wake = done;
      PZ.show({ text: 'حلّ المسألة لتشدّ الحبل!' });
      pzh.onAnswer = async (ok) => {
        if (me !== run) return done();
        if (ok) { sfx.ok(); await wait(450); done(true); }
        else { sfx.bad(); await A.yank(); if (me === run && wake) PZ.show(); }
      };
    });
  }
  async function start() {
    const me = ++run;
    ended = false;
    if (wake) wake();
    wrap.querySelector('[data-r=arena]').innerHTML = '';
    A = arena(wrap.querySelector('[data-r=arena]'), { hero: c.hero, monster: c.monster, heroHp: hp.hero, monHp: hp.mon });
    PZ = puzzleBar({ level, onAnswer: (ok, p) => pzh.onAnswer && pzh.onAnswer(ok, p) });
    A.pzHost.appendChild(PZ.node);
    wrap.querySelector('[data-a=again]').hidden = true;
    wrap.querySelector('[data-a=skip]').hidden = false;
    A.caption('🪢 الوحش يمسك الحبل ويعطيك طرفه… استعد!', 'gold');
    log.textContent = 'يبدأ شدّ الحبل…';
    await wait(RM() ? 300 : 1500);
    for (const s of steps) {
      if (me !== run) return;
      const n = AR_NUM(s.k + 1);
      // في كل جولة تظهر مسألة فوق الحبل. القوة نفسها تتغير فقط بالدرجات المنشورة
      const t0 = s.got > 0 ? (s.lost === 0 ? `السؤال ${n}: إجابة صحيحة — حلّ المسألة لتشدّ الحبل!` : `السؤال ${n}: صحيحة جزئيًا — حلّ المسألة لتشدّ الحبل!`) : `السؤال ${n}: حلّ المسألة لتصمد أمام الوحش!`;
      A.caption(t0, 'blue'); log.textContent = t0;
      const ok = await solve(me); if (me !== run) return;
      if (s.got > 0) { await A.pull('hero', s.got); await wait(RM() ? 100 : 300); if (me !== run) return; }
      else if (ok) { await A.boost(hp.mon * 0.12); await wait(RM() ? 80 : 200); if (me !== run) return; }
      if (s.lost > 0) {
        const t = `السؤال ${n}: الوحش يشدّ الحبل!`;
        A.caption(t, 'red'); log.textContent = t;
        await wait(RM() ? 150 : 650); if (me !== run) return;
        await A.pull('mon', s.lost);
        await wait(RM() ? 100 : 400); if (me !== run) return;
      }
    }
    if (me === run) await finish(false);
  }
  async function finish(skip) {
    if (ended) return;
    ended = true;
    if (wake) wake();
    if (skip) { run++; A.state.mon = hp.mon - r.total; A.state.hero = hp.hero - (max - r.total); A.paint(true); }
    if (A.state.bonus > 0) {
      // الوحش يستعيد ما خسره من سحبات المسائل، فتبقى النتيجة مطابقة للاختبار
      A.recover();
      if (!won && !skip) { A.caption('💚 الوحش استعاد قوته! لا يُهزم إلا بالإجابات الصحيحة في الاختبار', 'gold'); await wait(RM() ? 300 : 1900); }
    }
    if (PZ) PZ.hide();
    wrap.querySelector('[data-a=skip]').hidden = true;
    A.caption(won ? `🏆 فزت! سقط ${mName} في الطين` : `💥 ${mName} شدّك إلى الطين هذه المرة`, won ? 'gold' : 'red');
    (won ? sfx.win : sfx.lose)();
    await A.finale(won);
    A.node.classList.add(won ? 'won' : 'lost');
    A.node.appendChild(el(`<div class="verdict ${won ? 'win' : 'lose'}"><b>${won ? '🏆 فزت!' : 'حاول مرة أخرى 💪'}</b><span>${won ? `سحبت ${esc(mName)} إلى الطين` : 'راجع التغذية الراجعة واستعد للجولة القادمة'}</span></div>`));
    log.innerHTML = won ? `<b class="win">فزت! سحبت ${esc(mName)} إلى بركة الطين.</b>` : `<b class="lose">${esc(mName)} فاز في شدّ الحبل هذه المرة. راجع التغذية الراجعة واستعد للجولة القادمة.</b>`;
    if (won && att.battle) log.insertAdjacentHTML('beforeend', ' <a href="#/passport" class="btn sm gold">أُضيف إلى مجموعتك في جواز الرحلة 🏅</a>');
    wrap.querySelector('[data-a=again]').hidden = false;
    if (onEnd) { const f = onEnd; onEnd = null; f(); } // تظهر النتيجة بعد اللعبة (مرة واحدة)
  }
  wrap.querySelector('[data-a=skip]').onclick = () => finish(true);
  wrap.querySelector('[data-a=again]').onclick = () => start();
  wrap.querySelector('[data-a=pz]').onchange = () => { if (!usePz() && wake) wake(); };
  start();
  return () => { run++; if (wake) wake(); };
}

/** مجموعة الوحوش في جواز الرحلة: المهزومة ملوّنة، والباقية ظلال تنتظر */
export function collectionHtml(list) {
  const won = Object.fromEntries(list.map((x) => [x.monster, x]));
  const n = Object.keys(won).length, total = Object.keys(MONSTERS).length;
  return `<section class="collection card" style="margin-top:16px">
    <div class="row"><h2 style="margin:0">🏅 مجموعة الوحوش</h2><span class="spacer"></span><span class="badge gold">${n} من ${total}</span></div>
    <p class="muted small" style="margin:6px 0 10px">كل وحش تهزمه في مرحلة ناجحة يُضاف إلى مجموعتك بعد نشر النتيجة. هل تستطيع جمعها كلها؟</p>
    <div class="meter" style="margin-bottom:12px"><span style="width:${(n / total) * 100}%"></span></div>
    <div class="col-grid">${Object.entries(MONSTERS).map(([k, m]) => {
      const w = won[k];
      return `<div class="col-card ${w ? 'won' : 'locked'}" title="${esc(m.name)}"><img src="${IMG(k)}" alt="" loading="lazy"><b>${w ? esc(m.name) : '؟؟؟'}</b>
        <span>${w ? `هُزم في ${esc(w.stageName)} · ${esc(w.journeyName)}` : m.boss ? 'الزعيم الأخير — ينتظرك في الخنجر' : 'لم يُهزم بعد'}</span></div>`;
    }).join('')}</div></section>`;
}

/**
 * بوابة الأسئلة (الخريطة العادية): قبل الاختبار الرسمي يلعب الطالب شدّ الحبل بالمسائل.
 * ٤ حلول صحيحة (كل واحد ٢٥٪) تسحب الوحش إلى الطين وتُظهر المفتاح، والخطأ يُسقط الطالب ثم تظهر مسألة جديدة.
 * يُعيد { hero, monster } إذا فاز الطالب (فيدخل إلى الأسئلة)، وnull إذا أغلق النافذة. الخسارة تسمح بإعادة المحاولة.
 */
export function gateGame({ stage = 'castle', track = '' } = {}) {
  return new Promise((resolve) => {
    let hero = 'boy'; try { hero = store.getItem('battle-hero') || 'boy'; } catch { /* تجاهل */ }
    if (!HEROES[hero]) hero = 'boy';
    const monster = suggested({ stage, track });
    let result = null;
    const m = modal(`<h3>🪢 بوابة الأسئلة: شدّ الحبل</h3><p class="muted small">حلّ ٤ مسائل لتسحب ${esc(MONSTERS[monster].name)} إلى بركة الطين وتحصل على 🔑 مفتاح الأسئلة. لا يبدأ مؤقت الاختبار قبل أن تفوز.</p>
      <div data-r="arena"></div><div class="actions" data-r="acts"></div>`, { wide: true, onClose: () => resolve(result) });
    const host = m.root.querySelector('[data-r=arena]'), acts = m.root.querySelector('[data-r=acts]');
    let run = 0;
    function play() {
      const me = ++run;
      host.innerHTML = ''; acts.innerHTML = '';
      const A = arena(host, { hero, monster, heroHp: 100, monHp: 100 });
      let busy = false;
      const PZ = puzzleBar({ level: levelForStage(stage), onAnswer: async (ok) => {
        if (busy || me !== run) return;
        busy = true;
        try {
          if (ok) { sfx.ok(); PZ.hide(); await A.pull('hero', Math.min(25, A.state.mon), 'سحبة! 💪'); } // ٤ مسائل صحيحة تكفي
          else { sfx.bad(); await A.yank(); } // الخطأ يُسقط الطالب ثم تظهر مسألة جديدة (بلا حد للمحاولات)
          if (me !== run) return;
          if (A.state.mon <= 0.0005 || A.state.hero <= 0.0005) return end(A, A.state.mon <= 0.0005);
          PZ.show({ text: ok ? 'أحسنت! مسألة أخرى' : null });
        } finally { busy = false; }
      } });
      A.pzHost.appendChild(PZ.node);
      A.caption('حلّ ٤ مسائل لتحصل على مفتاح الأسئلة! 🔑', 'gold');
      setTimeout(() => { if (me === run) PZ.show({ text: 'حلّ المسألة لتشدّ الحبل' }); }, 600);
    }
    async function end(A, won) {
      (won ? sfx.win : sfx.lose)();
      A.caption(won ? '🏆 فزت! سحبت الوحش إلى الطين' : '💥 الوحش فاز هذه المرة', won ? 'gold' : 'red');
      await A.finale(won);
      if (won) {
        A.node.appendChild(el('<div class="gate-key" aria-hidden="true">🔑</div>'));
        A.caption('🔑 حصلت على مفتاح باب الأسئلة!', 'gold');
        acts.innerHTML = '<span class="small" style="font-weight:800;color:var(--green)">فزت! معك الآن مفتاح باب الأسئلة.</span><button class="btn primary lg gate-key-btn" data-x="enter">🔑 افتح باب الأسئلة</button>';
        acts.querySelector('[data-x=enter]').onclick = () => { result = { hero, monster }; m.close(); };
      } else {
        acts.innerHTML = '<span class="small muted">حلّ المسائل لتسحبه إلى الطين، وانتبه للمثال الصحيح بعد كل خطأ.</span><button class="btn gold" data-x="retry">↻ أعد شدّ الحبل</button>';
        acts.querySelector('[data-x=retry]').onclick = play;
      }
    }
    play();
  });
}
