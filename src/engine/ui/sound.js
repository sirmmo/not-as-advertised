// Every sound is synthesized with Web Audio: no recordings. play(name) for an effect; jingle(true)
// starts the over-excited ad jingle (a loop of square-wave arpeggios and a tambourine of noise),
// jingle(false) stops it. Both obey the sound and music switches. Nothing plays before the first
// tap (browsers ask for a gesture), and a missing AudioContext is silently skipped.

let ctx = null; let master = null; let music = null; let musicTimer = null;
const on = { sound: true, music: true };

function ac() {
  if (ctx) return ctx;
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C(); master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
  } catch { ctx = null; }
  return ctx;
}
export function unlockAudio() { const c = ac(); if (c && c.state === 'suspended') c.resume().catch(() => {}); }
export function setSound(s, m) { on.sound = !!s; on.music = !!m; if (!on.music) jingle(false); }

function tone(freq, t0, dur, type = 'square', vol = 0.15, slide = 0, dest = master) {
  const c = ctx; const o = c.createOscillator(); const g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(dest); o.start(t0); o.stop(t0 + dur + 0.02);
}
function noise(t0, dur, vol = 0.1, hp = 2000, dest = master) {
  const c = ctx; const n = Math.max(1, Math.floor(c.sampleRate * dur)); const b = c.createBuffer(1, n, c.sampleRate); const d = b.getChannelData(0);
  let s = 12345; for (let i = 0; i < n; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; d[i] = (s / 0x7fffffff) * 2 - 1; }
  const src = c.createBufferSource(); src.buffer = b; const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp;
  const g = c.createGain(); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f); f.connect(g); g.connect(dest); src.start(t0);
}

const FX = {
  click: (t) => tone(660, t, 0.06, 'square', 0.08),
  pull: (t) => { tone(300, t, 0.18, 'sawtooth', 0.1, 500); noise(t, 0.12, 0.05, 3000); },
  pop: (t) => tone(520, t, 0.08, 'sine', 0.2, 300),
  splash: (t) => noise(t, 0.35, 0.12, 800),
  sizzle: (t) => noise(t, 0.5, 0.08, 5000),
  coin: (t) => { tone(988, t, 0.08, 'square', 0.1); tone(1319, t + 0.08, 0.2, 'square', 0.1); },
  burn: (t) => { noise(t, 0.6, 0.15, 400); tone(200, t, 0.5, 'sawtooth', 0.08, -150); },
  fail: (t) => { [392, 370, 349, 330].forEach((f, i) => tone(f, t + i * 0.28, i === 3 ? 0.7 : 0.26, 'sawtooth', 0.12, i === 3 ? -40 : 0)); },
  win: (t) => { [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.09, 0.22, 'square', 0.11)); },
  wrong: (t) => tone(150, t, 0.25, 'square', 0.12, -40),
  door: (t) => { tone(110, t, 0.3, 'triangle', 0.2, 60); noise(t, 0.2, 0.04, 1500); },
  merge: (t) => { tone(440, t, 0.1, 'sine', 0.18, 440); tone(880, t + 0.1, 0.15, 'sine', 0.12); },
  cash: (t) => { tone(1568, t, 0.05, 'square', 0.1); tone(2093, t + 0.06, 0.3, 'square', 0.1); noise(t, 0.1, 0.05, 6000); },
  whoosh: (t) => noise(t, 0.3, 0.08, 1200),
  ding: (t) => tone(1760, t, 0.4, 'sine', 0.15),
  trap: (t) => { tone(600, t, 0.12, 'square', 0.1); tone(450, t + 0.12, 0.25, 'square', 0.1); },
  escape: (t) => { [659, 880, 1175].forEach((f, i) => tone(f, t + i * 0.07, 0.18, 'triangle', 0.14)); },
};

export function play(name) {
  if (!on.sound || !ac() || !FX[name]) return;
  try { FX[name](ctx.currentTime + 0.01); } catch { /* never mind */ }
}

// The jingle: four bars of I–V–vi–IV arpeggios at 150 bpm, a bass, and a tambourine on the off-beats.
const CHORDS = [[523, 659, 784], [392, 494, 587], [440, 523, 659], [349, 440, 523]];
export function jingle(start) {
  if (!start) { if (musicTimer) clearInterval(musicTimer); musicTimer = null; if (music) { try { music.gain.setTargetAtTime(0, ctx.currentTime, 0.1); } catch { /* */ } music = null; } return; }
  if (musicTimer || !on.music || !ac()) return;
  music = ctx.createGain(); music.gain.value = 0.35; music.connect(master);
  const beat = 60 / 150; let bar = 0;
  const g = music;
  const playBar = () => {
    if (!on.music || g !== music) return;
    const t = ctx.currentTime + 0.05; const ch = CHORDS[bar % 4];
    for (let i = 0; i < 8; i++) tone(ch[i % 3] * (i >= 4 ? 2 : 1), t + i * beat / 2, beat / 2 * 0.9, 'square', 0.05, 0, g);
    tone(ch[0] / 4, t, beat * 1.8, 'triangle', 0.12, 0, g); tone(ch[0] / 4, t + beat * 2, beat * 1.8, 'triangle', 0.12, 0, g);
    for (let i = 0; i < 4; i++) noise(t + i * beat + beat / 2, 0.06, 0.04, 7000, g);
    bar++;
  };
  playBar(); musicTimer = setInterval(playBar, beat * 4 * 1000);
}
