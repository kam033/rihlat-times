// أصوات المشهد السينمائي: تُولَّد في المتصفح (Web Audio) دون ملفات. تشارك زر الكتم مع المعركة (battle-sound).
let ac = null, master = null, musicGain = null, ambGain = null, music = null, wind = null;
const store = (() => { try { return window.localStorage; } catch { return null; } })();
export const soundOn = () => { try { return !store || store.getItem('battle-sound') !== '0'; } catch { return true; } };
export function setSound(on) {
  try { store && store.setItem('battle-sound', on ? '1' : '0'); } catch { /* تجاهل */ }
  if (master) master.gain.value = on ? 1 : 0;
  if (on) ctx();
}
function ctx() {
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain(); master.connect(ac.destination);
      musicGain = ac.createGain(); musicGain.gain.value = 0.16; musicGain.connect(master);
      ambGain = ac.createGain(); ambGain.gain.value = 0.25; ambGain.connect(master);
    }
    master.gain.value = soundOn() ? 1 : 0;
    if (ac.state === 'suspended') ac.resume();
    return ac;
  } catch { return null; }
}
function tone({ f = 440, f2 = null, type = 'sine', t = 0, d = 0.2, v = 0.2, out = null }) {
  const c = ctx(); if (!c) return;
  const o = c.createOscillator(), g = c.createGain(), t0 = c.currentTime + t;
  o.type = type; o.frequency.setValueAtTime(f, t0); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + d);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  o.connect(g).connect(out || master); o.start(t0); o.stop(t0 + d + 0.03);
}
function noiseBuf(c, secs) {
  const n = Math.floor(c.sampleRate * secs), b = c.createBuffer(1, n, c.sampleRate), ch = b.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = Math.random() * 2 - 1;
  return b;
}
function noise({ t = 0, d = 0.2, v = 0.2, type = 'bandpass', f = 800, q = 1, f2 = null }) {
  const c = ctx(); if (!c) return;
  const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(), t0 = c.currentTime + t;
  s.buffer = noiseBuf(c, d + 0.05); fl.type = type; fl.frequency.setValueAtTime(f, t0); fl.Q.value = q; if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t0 + d);
  g.gain.setValueAtTime(v, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  s.connect(fl).connect(g).connect(master); s.start(t0); s.stop(t0 + d + 0.05);
}

// أصوات الحركة
export const fx = {
  step() { noise({ d: 0.07, v: 0.18, type: 'lowpass', f: 500 }); tone({ f: 85, f2: 50, d: 0.07, v: 0.1 }); },
  lock() { tone({ f: 1200, f2: 900, type: 'square', d: 0.05, v: 0.06 }); tone({ f: 600, type: 'square', t: 0.09, d: 0.06, v: 0.07 }); noise({ t: 0.1, d: 0.12, v: 0.15, f: 3000, q: 4 }); },
  magic() { [880, 1320, 1760, 2640].forEach((f, i) => tone({ f, t: i * 0.07, d: 0.35, v: 0.06 })); },
  gate() { noise({ d: 2.4, v: 0.35, type: 'lowpass', f: 180, f2: 90 }); tone({ f: 55, f2: 42, type: 'sawtooth', d: 2.2, v: 0.08 }); noise({ t: 2.2, d: 0.4, v: 0.3, type: 'lowpass', f: 120 }); },
  growlFar() { tone({ f: 70, f2: 48, type: 'sawtooth', d: 1.6, v: 0.07 }); noise({ d: 1.5, v: 0.1, type: 'lowpass', f: 220 }); },
  rumble() { noise({ d: 1.2, v: 0.4, type: 'lowpass', f: 90 }); },
  roar(kind = 'golem') {
    const base = { golem: 60, genie: 140, dragon: 90, falcon: 600, lava: 75, serpent: 180 }[kind] || 90;
    if (kind === 'falcon') { tone({ f: 1800, f2: 900, type: 'sawtooth', d: 0.7, v: 0.07 }); tone({ f: 1400, f2: 700, type: 'square', t: 0.05, d: 0.6, v: 0.04 }); return; }
    if (kind === 'serpent' || kind === 'genie') { noise({ d: 1.2, v: 0.25, f: kind === 'genie' ? 900 : 4000, q: 0.7, f2: kind === 'genie' ? 300 : 2500 }); tone({ f: base, f2: base * 0.6, type: 'triangle', d: 1, v: 0.08 }); return; }
    tone({ f: base * 2, f2: base, type: 'sawtooth', d: 1.3, v: 0.12 }); tone({ f: base * 1.5, f2: base * 0.7, type: 'square', d: 1.2, v: 0.05 }); noise({ d: 1.2, v: 0.2, type: 'lowpass', f: 400 });
  },
  draw() { noise({ d: 0.35, v: 0.2, f: 5000, q: 2, f2: 2000 }); tone({ f: 1500, f2: 2600, d: 0.3, v: 0.05 }); },
  slash() { noise({ d: 0.16, v: 0.3, type: 'highpass', f: 2500 }); tone({ f: 1100, f2: 320, type: 'triangle', d: 0.16, v: 0.1 }); },
  cast() { tone({ f: 300, f2: 1500, d: 0.45, v: 0.12 }); tone({ f: 450, f2: 1900, type: 'triangle', t: 0.05, d: 0.4, v: 0.06 }); },
  hit() { tone({ f: 150, f2: 45, d: 0.28, v: 0.45 }); noise({ d: 0.12, v: 0.25, type: 'lowpass', f: 600 }); },
  shield() { tone({ f: 900, f2: 700, type: 'triangle', d: 0.4, v: 0.12 }); tone({ f: 1350, type: 'sine', d: 0.5, v: 0.06 }); noise({ d: 0.08, v: 0.2, type: 'highpass', f: 3000 }); },
  sparkle() { [1568, 2093, 2637, 3136].forEach((f, i) => tone({ f, t: i * 0.05, d: 0.3, v: 0.05 })); },
};

/** الريح: ضجيج مُرشَّح يتنفّس ببطء */
export function startWind() {
  const c = ctx(); if (!c || wind) return;
  const s = c.createBufferSource(), fl = c.createBiquadFilter(), lfo = c.createOscillator(), lg = c.createGain();
  s.buffer = noiseBuf(c, 4); s.loop = true; fl.type = 'bandpass'; fl.frequency.value = 500; fl.Q.value = 0.6;
  lfo.frequency.value = 0.15; lg.gain.value = 250; lfo.connect(lg).connect(fl.frequency);
  s.connect(fl).connect(ambGain); s.start(); lfo.start();
  wind = { stop() { try { s.stop(); lfo.stop(); } catch { /* تجاهل */ } } };
}
export function stopWind() { if (wind) { wind.stop(); wind = null; } }

/** موسيقى بسيطة متكررة: تشويق / معركة / انتصار / خسارة */
const SONGS = {
  tension: { bpm: 70, notes: [45, 0, 48, 0, 44, 0, 47, 0], type: 'triangle', pad: 33 },
  battle: { bpm: 140, notes: [57, 57, 60, 57, 62, 60, 57, 55], type: 'square', pad: 45, drum: true },
  victory: { bpm: 120, notes: [60, 64, 67, 72, 67, 72, 76, 79], type: 'triangle', once: true },
  defeat: { bpm: 70, notes: [57, 55, 53, 52], type: 'triangle', once: true },
};
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
export function playMusic(name) {
  stopMusic();
  const c = ctx(); const song = SONGS[name]; if (!c || !song) return;
  const beat = 60 / song.bpm / 2; let i = 0, alive = true;
  const tick = () => {
    if (!alive) return;
    const m = song.notes[i % song.notes.length];
    if (m) tone({ f: hz(m), type: song.type, d: beat * 0.9, v: 0.5, out: musicGain });
    if (song.pad && i % 8 === 0) tone({ f: hz(song.pad), type: 'sine', d: beat * 8, v: 0.4, out: musicGain });
    if (song.drum && i % 2 === 0) { noise({ d: 0.08, v: i % 4 === 0 ? 0.25 : 0.12, type: 'lowpass', f: i % 4 === 0 ? 150 : 2500 }); }
    i++;
    if (song.once && i >= song.notes.length) { alive = false; return; }
    music.t = setTimeout(tick, beat * 1000);
  };
  music = { t: null, stop() { alive = false; clearTimeout(this.t); } };
  tick();
}
export function stopMusic() { if (music) { music.stop(); music = null; } }
export function stopAll() { stopMusic(); stopWind(); }
export function unlock() { ctx(); }
