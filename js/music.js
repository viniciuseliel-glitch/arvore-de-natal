// Músicas de Natal de domínio público, arranjadas aqui e tocadas ao vivo com Web Audio:
// caixinha de música, sinos (FM), cordas, baixo, harpa e guizos, com reverb gerado.
// Nenhuma gravação é baixada.

// ---------- notação ----------
// melodia: "G4:1.5 A4:.5 R:1 ..." (duração em unidades da música); "|" só para leitura.
// acordes: um por compasso; "C,G7" divide o compasso ao meio; "Gm/F" = baixo em F.
const NOTE_I = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function midi(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) return null;
  return 12 * (+m[3] + 1) + NOTE_I[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
function parseMelody(str) {
  const out = [];
  let t = 0;
  for (const tok of str.split(/\s+/)) {
    if (!tok || tok === '|') continue;
    const [n, d] = tok.split(':');
    const dur = parseFloat(d);
    if (n !== 'R') out.push({ t, dur, midi: midi(n) });
    t += dur;
  }
  return { notes: out, length: t };
}
const QUAL = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], dim: [0, 3, 6], sus4: [0, 5, 7] };
function parseChord(name) {
  const [main, slash] = name.split('/');
  const m = /^([A-G])([#b]?)(.*)$/.exec(main);
  const root = NOTE_I[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  const iv = QUAL[m[3]] || QUAL[''];
  let bass = root;
  if (slash) { const s = /^([A-G])([#b]?)$/.exec(slash); bass = NOTE_I[s[1]] + (s[2] === '#' ? 1 : s[2] === 'b' ? -1 : 0); }
  return { root, iv, bass: (bass + 12) % 12 };
}

// ---------- repertório ----------
export const SONGS = [
  {
    id: 'noite', title: 'Noite Feliz', sub: 'Franz Gruber, 1818', icon: '🌙', bpm: 150, bar: 6, style: 'ninar', lead: 'caixinha',
    passes: 2,
    melody: `G4:1.5 A4:.5 G4:1 E4:3 | G4:1.5 A4:.5 G4:1 E4:3 | D5:2 D5:1 B4:3 | C5:2 C5:1 G4:3 |
             A4:2 A4:1 C5:1.5 B4:.5 A4:1 | G4:1.5 A4:.5 G4:1 E4:3 | A4:2 A4:1 C5:1.5 B4:.5 A4:1 | G4:1.5 A4:.5 G4:1 E4:3 |
             D5:2 D5:1 F5:1.5 D5:.5 B4:1 | C5:3 E5:3 | C5:1.5 G4:.5 E4:1 G4:1.5 F4:.5 D4:1 | C4:6`,
    chords: 'C C G7 C F C F C G7 C C,G7 C',
  },
  {
    id: 'jingle', title: 'Jingle Bells', sub: 'Bate o sino · J. Pierpont, 1857', icon: '🔔', bpm: 176, bar: 4, style: 'alegre', lead: 'celesta',
    passes: 1,
    melody: `E5:1 E5:1 E5:2 | E5:1 E5:1 E5:2 | E5:1 G5:1 C5:1.5 D5:.5 | E5:4 | F5:1 F5:1 F5:1 F5:1 | F5:1 E5:1 E5:1 E5:.5 E5:.5 | E5:1 D5:1 D5:1 E5:1 | D5:2 G5:2 |
             E5:1 E5:1 E5:2 | E5:1 E5:1 E5:2 | E5:1 G5:1 C5:1.5 D5:.5 | E5:4 | F5:1 F5:1 F5:1 F5:1 | F5:1 E5:1 E5:1 E5:.5 E5:.5 | G5:1 G5:1 F5:1 D5:1 | C5:4 |
             G4:1 E5:1 D5:1 C5:1 | G4:3 G4:.5 G4:.5 | G4:1 E5:1 D5:1 C5:1 | A4:4 | A4:1 F5:1 E5:1 D5:1 | B4:4 | G5:1 G5:1 F5:1 D5:1 | E5:4 |
             G4:1 E5:1 D5:1 C5:1 | G4:4 | G4:1 E5:1 D5:1 C5:1 | A4:3 A4:1 | A4:1 F5:1 E5:1 D5:1 | G5:1 G5:1 G5:1 G5:1 | A5:1 G5:1 F5:1 D5:1 | C5:2 G5:2 |
             E5:1 E5:1 E5:2 | E5:1 E5:1 E5:2 | E5:1 G5:1 C5:1.5 D5:.5 | E5:4 | F5:1 F5:1 F5:1 F5:1 | F5:1 E5:1 E5:1 E5:.5 E5:.5 | E5:1 D5:1 D5:1 E5:1 | D5:2 G5:2 |
             E5:1 E5:1 E5:2 | E5:1 E5:1 E5:2 | E5:1 G5:1 C5:1.5 D5:.5 | E5:4 | F5:1 F5:1 F5:1 F5:1 | F5:1 E5:1 E5:1 E5:.5 E5:.5 | G5:1 G5:1 F5:1 D5:1 | C5:4`,
    chords: `C C C C F C D7 G7  C C C C F C G7 C
             C C C F F G G7 C  C C C F F G G7 C,G7
             C C C C F C D7 G7  C C C C F C G7 C`,
  },
  {
    id: 'deck', title: 'Deck the Halls', sub: 'Tradicional galês', icon: '🎄', bpm: 138, bar: 4, style: 'alegre', lead: 'caixinha',
    passes: 2,
    melody: `D5:1.5 C5:.5 B4:1 A4:1 | G4:1 A4:1 B4:1 G4:1 | A4:.5 B4:.5 C5:.5 A4:.5 B4:1.5 A4:.5 | G4:1 F#4:1 G4:2 |
             D5:1.5 C5:.5 B4:1 A4:1 | G4:1 A4:1 B4:1 G4:1 | A4:.5 B4:.5 C5:.5 A4:.5 B4:1.5 A4:.5 | G4:1 F#4:1 G4:2 |
             A4:1.5 B4:.5 C5:1 A4:1 | B4:1.5 C5:.5 D5:1 A4:1 | B4:.5 C#5:.5 D5:1 E5:.5 F#5:.5 G5:1 | F#5:1 E5:1 D5:2 |
             D5:1.5 C5:.5 B4:1 A4:1 | G4:1 A4:1 B4:1 G4:1 | E5:.5 E5:.5 E5:.5 E5:.5 D5:1.5 C5:.5 | B4:1 A4:1 G4:2`,
    chords: 'G G C,G D7,G G G C,G D7,G D G,D A7 D G G C,G D7,G',
  },
  {
    id: 'wish', title: 'We Wish You a Merry Christmas', sub: 'Tradicional inglês', icon: '🎅', bpm: 156, bar: 3, pickup: 1, style: 'valsa', lead: 'celesta',
    passes: 2,
    melody: `D4:1 | G4:1 G4:.5 A4:.5 G4:.5 F#4:.5 | E4:1 E4:1 E4:1 | A4:1 A4:.5 B4:.5 A4:.5 G4:.5 | F#4:1 D4:1 D4:1 |
             B4:1 B4:.5 C5:.5 B4:.5 A4:.5 | G4:1 E4:1 D4:.5 D4:.5 | E4:1 A4:1 F#4:1 | G4:2`,
    chords: 'G C A7 D B7 Em C,D7 G',
  },
  {
    id: 'sinos', title: 'Carol of the Bells', sub: 'M. Leontovych, 1914', icon: '✨', bpm: 168, bar: 3, style: 'sinos', lead: 'sino',
    passes: 1,
    melody: Array(32).fill('Bb4:1 A4:.5 Bb4:.5 G4:1').join(' '),
    extra: [
      { inst: 'sino2', start: 8, notes: Array(16).fill('D5:1 C5:.5 D5:.5 Bb4:1').join(' '), vel: 0.55 },
      { inst: 'cordas', start: 16, notes: 'G5:3 F5:3 Eb5:3 D5:3 G5:3 F5:3 Eb5:3 D5:3 Bb5:3 A5:3 G5:3 F#5:3', vel: 0.32 },
      { inst: 'caixinha', start: 24, notes: 'G5:1 A5:.5 Bb5:.5 C6:1 | D6:1.5 C6:.5 Bb5:1 | A5:1 Bb5:.5 A5:.5 G5:1 | F#5:3 | G5:1 A5:.5 Bb5:.5 C6:1 | D6:1.5 C6:.5 Bb5:1 | A5:1 G5:1 F#5:1 | G5:3', vel: 0.45 },
    ],
    chords: 'Gm Gm Gm Gm Gm Gm/F Eb D Gm Gm/F Eb D Gm Gm/F Eb D Gm Gm/F Eb D Gm Gm/F Eb D Gm Gm/F Eb D Gm Gm Gm Gm',
    noPadUntil: 4,
  },
  {
    id: 'adeste', title: 'Vinde, Fiéis', sub: 'Adeste Fideles · J. F. Wade, séc. XVIII', icon: '⭐', bpm: 100, bar: 4, pickup: 1, style: 'hino', lead: 'caixinha',
    passes: 2,
    melody: `G4:1 | G4:2 D4:1 G4:1 | A4:2 D4:2 | B4:1 A4:1 B4:1 C5:1 | B4:2 A4:1 G4:1 | G4:2 F#4:1 E4:1 | F#4:1 G4:1 A4:1 B4:1 | F#4:2 E4:1.5 D4:.5 | D4:3`,
    chords: 'G D G,C G,D Em D,G D,A7 D',
  },
];

// ---------- áudio ----------
let ctx = null;
const bus = {};
export function audioCtx() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  ctx = new AC({ latencyHint: 'playback' });
  bus.master = ctx.createDynamicsCompressor();
  bus.master.threshold.value = -16; bus.master.ratio.value = 3; bus.master.attack.value = 0.01; bus.master.release.value = 0.25;
  bus.out = ctx.createGain();
  bus.master.connect(bus.out).connect(ctx.destination);
  bus.music = ctx.createGain();
  bus.sfx = ctx.createGain();
  bus.reverb = ctx.createConvolver();
  bus.reverb.buffer = impulse(3.2, 2.6);
  bus.wet = ctx.createGain(); bus.wet.gain.value = 0.32;
  bus.dry = ctx.createGain(); bus.dry.gain.value = 0.85;
  bus.music.connect(bus.dry).connect(bus.master);
  bus.music.connect(bus.reverb);
  bus.sfx.connect(bus.master);
  bus.sfxRev = ctx.createGain(); bus.sfxRev.gain.value = 0.5;
  bus.sfx.connect(bus.sfxRev).connect(bus.reverb);
  bus.reverb.connect(bus.wet).connect(bus.master);
  bus.noise = noiseBuffer(2);
  return ctx;
}
export function audioBus() { audioCtx(); return bus; }

function impulse(sec, decay) {
  const len = Math.floor(ctx.sampleRate * sec);
  const b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (i < 400 ? i / 400 : 1);
    }
  }
  return b;
}
function noiseBuffer(sec) {
  const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

function env(g, t, a, peak, decay, end) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + decay);
  return end ?? t + a + decay + 0.05;
}

// instrumentos: (t, midi, dur(s), vel, dest)
export const INST = {
  // caixinha de música: lâmina metálica (parciais inarmônicas 1 · 2.76 · 5.40)
  caixinha(t, m, dur, vel, dest) {
    const f = hz(m);
    const len = 2.6 * Math.pow(0.82, (m - 60) / 6);
    [[1, 1, len], [2.756, 0.32, len * 0.45], [5.404, 0.1, len * 0.22], [1.003, 0.35, len * 0.9]].forEach(([r, a, d]) => {
      if (f * r > 16000) return;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f * r;
      const end = env(g, t, 0.002, a * vel * 0.32, d);
      o.connect(g).connect(dest); o.start(t); o.stop(end);
    });
  },
  celesta(t, m, dur, vel, dest) {
    const f = hz(m);
    const len = 1.5 * Math.pow(0.85, (m - 60) / 6);
    [[1, 1], [2, 0.42], [3, 0.12], [4.01, 0.06]].forEach(([r, a], i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f * r;
      const end = env(g, t, 0.003, a * vel * 0.3, len / (1 + i * 0.7));
      o.connect(g).connect(dest); o.start(t); o.stop(end);
    });
  },
  // sino em FM
  sino(t, m, dur, vel, dest) {
    const f = hz(m);
    const car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
    car.frequency.value = f; mod.frequency.value = f * 3.5;
    mg.gain.setValueAtTime(f * 3.2, t);
    mg.gain.exponentialRampToValueAtTime(f * 0.05, t + 1.4);
    mod.connect(mg).connect(car.frequency);
    const end = env(g, t, 0.002, vel * 0.22, 2.4);
    car.connect(g).connect(dest);
    car.start(t); mod.start(t); car.stop(end); mod.stop(end);
    INST.caixinha(t, m + 12, dur, vel * 0.25, dest);
  },
  sino2(t, m, dur, vel, dest) { INST.sino(t, m, dur, vel * 0.8, dest); },
  harpa(t, m, dur, vel, dest) {
    const f = hz(m);
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    o.type = 'triangle'; o.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 2;
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(f * 8, t); lp.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.8);
    const end = env(g, t, 0.004, vel * 0.16, 1.6);
    o.connect(lp); o2.connect(lp); lp.connect(g).connect(dest);
    o.start(t); o2.start(t); o.stop(end); o2.stop(end);
  },
  cordas(t, m, dur, vel, dest) {
    const f = hz(m);
    const g = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = Math.min(1800, f * 4); lp.Q.value = 0.4;
    const att = Math.min(0.45, dur * 0.4), rel = 0.9;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vel * 0.05, t + att);
    g.gain.setValueAtTime(vel * 0.05, t + Math.max(att, dur - 0.05));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + rel);
    lp.connect(g).connect(dest);
    for (const det of [-8, 0, 7]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
      const vib = ctx.createOscillator(), vg = ctx.createGain();
      vib.frequency.value = 4.8 + Math.random(); vg.gain.value = 3;
      vib.connect(vg).connect(o.detune);
      o.connect(lp); o.start(t); vib.start(t); o.stop(t + dur + rel + 0.1); vib.stop(t + dur + rel + 0.1);
    }
  },
  baixo(t, m, dur, vel, dest) {
    const f = hz(m);
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    o.type = 'sine'; o.frequency.value = f; o2.type = 'triangle'; o2.frequency.value = f;
    lp.type = 'lowpass'; lp.frequency.value = 500;
    const end = env(g, t, 0.01, vel * 0.32, Math.min(1.6, dur + 0.4));
    o.connect(lp); o2.connect(lp); lp.connect(g).connect(dest);
    o.start(t); o2.start(t); o.stop(end); o2.stop(end);
  },
  guizo(t, m, dur, vel, dest) {
    for (let k = 0; k < 3; k++) {
      const tt = t + k * 0.018 + Math.random() * 0.01;
      const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), hp = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = bus.noise;
      bp.type = 'bandpass'; bp.frequency.value = 6500 + Math.random() * 2500; bp.Q.value = 3;
      hp.type = 'highpass'; hp.frequency.value = 4000;
      const end = env(g, tt, 0.002, vel * 0.11 * (1 - k * 0.25), 0.16);
      src.connect(bp).connect(hp).connect(g).connect(dest);
      src.start(tt, Math.random()); src.stop(end);
    }
  },
};

// ---------- arranjo ----------
function compile(song, pass) {
  const ev = [];
  const unit = 60 / song.bpm;
  const mel = parseMelody(song.melody.replace(/\s+/g, ' '));
  const pickup = song.pickup || 0;
  const leadVel = pass === 0 ? 0.9 : 0.85;
  for (const n of mel.notes) {
    ev.push({ t: n.t * unit, inst: song.lead, m: n.midi, d: n.dur * unit, v: leadVel });
    if (pass > 0 && song.style !== 'sinos') ev.push({ t: n.t * unit, inst: 'sino', m: n.midi + 12, d: n.dur * unit, v: 0.22 });
  }
  for (const x of song.extra || []) {
    const p = parseMelody(x.notes);
    for (const n of p.notes) ev.push({ t: (x.start * song.bar + pickup + n.t) * unit, inst: x.inst, m: n.midi, d: n.dur * unit, v: x.vel });
  }
  // acompanhamento a partir dos acordes
  const bars = song.chords.trim().split(/\s+/);
  bars.forEach((bar, bi) => {
    const parts = bar.split(',');
    parts.forEach((cn, pi) => {
      const ch = parseChord(cn);
      const len = song.bar / parts.length;
      const t0 = pickup + bi * song.bar + pi * len;
      const T = t0 * unit, D = len * unit;
      // cordas (voicing em volta de C4)
      if (!(song.noPadUntil && bi < song.noPadUntil)) {
        const pv = song.style === 'ninar' ? 0.75 : song.style === 'sinos' ? 0.55 : 0.6;
        for (const iv of ch.iv.slice(0, 4)) {
          let n = 48 + ((ch.root + iv) % 12);
          if (n < 52) n += 12;
          ev.push({ t: T, inst: 'cordas', m: n, d: D * 0.98, v: pv * (pass ? 1 : 0.8) });
        }
      }
      // baixo
      const root = 36 + ch.bass;
      const fifth = 36 + ((ch.root + 7) % 12);
      if (song.style === 'valsa') {
        ev.push({ t: T, inst: 'baixo', m: root, d: unit, v: 0.9 });
        for (let k = 1; k < len; k++) for (const iv of ch.iv.slice(0, 3)) ev.push({ t: T + k * unit, inst: 'harpa', m: 60 + ((ch.root + iv) % 12), d: unit, v: 0.45 });
      } else if (song.style === 'alegre') {
        for (let k = 0; k < len; k += 2) ev.push({ t: T + k * unit, inst: 'baixo', m: k % 4 ? fifth : root, d: unit * 1.6, v: 0.85 });
        for (let k = 0; k < len; k++) ev.push({ t: T + k * unit, inst: 'guizo', m: 0, d: 0.1, v: k % 2 ? 0.5 : 1 });
        for (let k = 0; k < len; k += 0.5) if (pass && (k * 2) % 2) ev.push({ t: T + k * unit, inst: 'guizo', m: 0, d: 0.1, v: 0.3 });
      } else if (song.style === 'ninar') {
        ev.push({ t: T, inst: 'baixo', m: root, d: D, v: 0.7 });
        const arp = [0, 1, 2, 1, 2, 1].map((i) => ch.iv[i % ch.iv.length]);
        for (let k = 0; k < len; k++) {
          const iv = arp[k % arp.length] + (k === 3 ? 12 : 0);
          ev.push({ t: T + k * unit, inst: 'harpa', m: 55 + ((ch.root + iv) % 12) + (k > 2 ? 12 : 0), d: unit, v: 0.5 });
        }
      } else if (song.style === 'sinos') {
        if (bi >= 4) ev.push({ t: T, inst: 'baixo', m: root, d: D, v: 0.8 });
      } else { // hino
        for (let k = 0; k < len; k += 2) ev.push({ t: T + k * unit, inst: 'baixo', m: k ? fifth : root, d: unit * 2, v: 0.75 });
      }
    });
  });
  // a anacruse da próxima passada encaixa no fim do último compasso
  const total = Math.max(mel.length, bars.length * song.bar) * unit;
  ev.sort((a, b) => a.t - b.t);
  return { ev, total };
}

// ---------- trilha para o vídeo ----------
// Gera a música sem tocar e entrega em pedaços: onChunk(L, R, amostraInicial).
// Cada nota diferente é sintetizada uma vez só e reaproveitada (bem mais rápido que tocar tudo);
// o reverb entra depois, pedaço a pedaço. song = id de uma faixa ou 'mix' (todas).
// Usado para gerar os arquivos de servidor/musicas/ (fade: false, um por música).
export const songSeconds = (id) => { const s = SONGS.find((x) => x.id === id); let t = 1.6; for (let p = 0; p < (s.passes || 1); p++) t += compile(s, p).total; return t; };
export async function renderSoundtrack({ song = 'mix', seconds, sampleRate = 44100, fade: sumir = true }, onChunk) {
  const order = song === 'mix' ? ['jingle', 'noite', 'deck', 'wish', 'adeste', 'sinos'] : [song];
  const evs = [];
  for (let t = 0.4, i = 0; t < seconds; i++) {
    const s = SONGS.find((x) => x.id === order[i % order.length]) || SONGS[0];
    for (let p = 0; p < (s.passes || 1) && t < seconds; p++) {
      const { ev, total } = compile(s, p);
      for (const e of ev) if (t + e.t < seconds) evs.push({ ...e, t: t + e.t });
      t += total;
    }
    t += 1.2;
  }
  evs.sort((a, b) => a.t - b.t);
  // 1) banco de notas (volume 1, mono)
  const bank = new Map();
  for (const e of evs) { e.key = `${e.inst}|${e.m}|${e.d.toFixed(2)}`; if (!bank.has(e.key)) bank.set(e.key, e); }
  const todo = [...bank.entries()];
  let rev = null, noise = null;
  const note = async ([key, e]) => {
    const off = new OfflineAudioContext(1, Math.ceil((e.d + 3.4) * sampleRate), sampleRate);
    // os instrumentos usam o contexto global: troca só enquanto agenda (tudo síncrono) e devolve
    const live = ctx, liveNoise = bus.noise;
    try {
      ctx = off;
      rev = rev || impulse(3.2, 2.6); noise = noise || noiseBuffer(2);
      bus.noise = noise;
      INST[e.inst]?.(0, e.m, e.d, 1, off.destination);
    } finally { ctx = live; bus.noise = liveNoise; }
    const d = (await off.startRendering()).getChannelData(0);
    let n = d.length; while (n > 1 && Math.abs(d[n - 1]) < 1e-4) n--;   // corta o silêncio do fim
    bank.set(key, d.slice(0, n));
  };
  await Promise.all(Array.from({ length: 4 }, async () => { while (todo.length) await note(todo.pop()); }));

  // 2) mistura e reverb
  const CH = 15, TAIL = 4, len = CH * sampleRate, all = Math.ceil(seconds * sampleRate);
  let tail = [new Float32Array(0), new Float32Array(0)];
  const piece = async (c) => {
    const from = c * len, n = Math.min(len, all - from), mix = new Float32Array(n);
    for (const e of evs) {
      const at = Math.round(e.t * sampleRate) - from, b = bank.get(e.key);
      if (at >= n) break;
      for (let i = Math.max(0, at), j = i - at, end = Math.min(n, at + b.length); i < end; i++, j++) mix[i] += b[j] * e.v;
    }
    const off = new OfflineAudioContext(2, n + TAIL * sampleRate, sampleRate);
    const buf = off.createBuffer(1, n, sampleRate), src = off.createBufferSource(), conv = off.createConvolver();
    buf.getChannelData(0).set(mix); src.buffer = buf; conv.buffer = rev;
    src.connect(conv).connect(off.destination); src.start();
    return { from, n, mix, wet: await off.startRendering() };
  };
  const count = Math.ceil(all / len), ahead = [];
  for (let c = 0; c < count; c++) {
    while (ahead.length < 3 && c + ahead.length < count) ahead.push(piece(c + ahead.length));   // 3 pedaços em paralelo
    const { from, n, mix, wet } = await ahead.shift(), out = [];
    for (let ch = 0; ch < 2; ch++) {
      const w = wet.getChannelData(ch), prev = tail[ch], o = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const fade = sumir ? Math.min(1, (seconds - (from + i) / sampleRate) / 4) : 1;
        o[i] = Math.tanh((mix[i] * 0.85 + (w[i] + (prev[i] || 0)) * 0.32) * 1.1) * 0.94 * Math.max(0, fade);
      }
      tail[ch] = w.slice(n);
      out.push(o);
    }
    await onChunk(out[0], out[1], from);
  }
}

// ---------- tocador ----------
export class MusicPlayer extends EventTarget {
  constructor() {
    super();
    this.index = Math.max(0, SONGS.findIndex((s) => s.id === localStorage.getItem('arvore:faixa')));
    this.volume = +(localStorage.getItem('arvore:volume') ?? 0.6);
    this.playing = false;
    this.custom = null;
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      if (document.hidden) ctx.suspend();
      else if (this.playing) ctx.resume();
    });
  }

  emit() { this.dispatchEvent(new Event('change')); }
  get song() { return this.custom ? { title: this.custom.name, sub: 'Do seu aparelho', icon: '🎧' } : SONGS[this.index]; }

  play() {
    audioCtx();
    ctx.resume();
    bus.music.gain.setTargetAtTime(this.volume * 0.9, ctx.currentTime, 0.05);
    this.playing = true;
    localStorage.setItem('arvore:musica', '1');
    if (this.custom) { this.custom.el.play(); this.emit(); return; }
    if (!this.timer) this.startSong();
    this.emit();
  }

  pause() {
    this.playing = false;
    localStorage.setItem('arvore:musica', '0');
    if (this.custom) this.custom.el.pause();
    this.stopSong(true);
    this.emit();
  }

  toggle() { this.playing ? this.pause() : this.play(); }

  setVolume(v) {
    this.volume = v;
    localStorage.setItem('arvore:volume', v);
    if (ctx) bus.music.gain.setTargetAtTime(v * 0.9, ctx.currentTime, 0.05);
  }

  select(i) {
    this.clearCustom();
    this.index = (i + SONGS.length) % SONGS.length;
    localStorage.setItem('arvore:faixa', SONGS[this.index].id);
    this.stopSong(false);
    if (this.playing) this.startSong();
    this.emit();
  }
  next() { this.select(this.index + 1); }
  prev() { this.select(this.index - 1); }

  startSong() {
    const song = SONGS[this.index];
    this.pass = 0;
    this.queuePass(song, ctx.currentTime + 0.25);
    this.timer = setInterval(() => this.tick(), 50);
  }

  queuePass(song, at) {
    const { ev, total } = compile(song, this.pass);
    this.ev = ev; this.evI = 0; this.t0 = at; this.total = total; this.curSong = song;
  }

  tick() {
    const now = ctx.currentTime;
    const horizon = now + 0.18;
    while (this.evI < this.ev.length && this.t0 + this.ev[this.evI].t < horizon) {
      const e = this.ev[this.evI++];
      const t = Math.max(now, this.t0 + e.t);
      INST[e.inst]?.(t, e.m, e.d, e.v, bus.music);
    }
    if (this.evI >= this.ev.length && now > this.t0 + this.total - 0.05) {
      this.pass++;
      if (this.pass < (this.curSong.passes || 1)) {
        this.queuePass(this.curSong, this.t0 + this.total);
      } else {
        // pausa de respiro e passa para a próxima faixa
        const gap = this.t0 + this.total + 1.6;
        clearInterval(this.timer); this.timer = null;
        this.nextT = setTimeout(() => {
          if (!this.playing || this.custom) return;
          this.index = (this.index + 1) % SONGS.length;
          localStorage.setItem('arvore:faixa', SONGS[this.index].id);
          this.emit();
          this.startSong();
        }, Math.max(0, (gap - ctx.currentTime) * 1000));
      }
    }
  }

  stopSong(fade) {
    clearInterval(this.timer); this.timer = null;
    clearTimeout(this.nextT);
    if (ctx && fade) {
      // corta o som já agendado com um fade curto
      const g = bus.music.gain;
      g.cancelScheduledValues(ctx.currentTime);
      g.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
    } else if (ctx) {
      // troca de faixa: refaz o canal para cortar notas já agendadas
      const old = bus.music;
      old.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.04);
      setTimeout(() => old.disconnect(), 400);
      bus.music = ctx.createGain();
      bus.music.gain.value = this.volume * 0.9;
      bus.music.connect(bus.dry);
      bus.music.connect(bus.reverb);
    }
  }

  useFile(file) {
    audioCtx();
    this.stopSong(false);
    this.clearCustom();
    const el = new Audio(URL.createObjectURL(file));
    el.loop = true;
    const src = ctx.createMediaElementSource(el);
    src.connect(bus.music);
    this.custom = { el, name: file.name.replace(/\.[^.]+$/, '') };
    this.play();
  }

  clearCustom() {
    if (!this.custom) return;
    this.custom.el.pause();
    URL.revokeObjectURL(this.custom.el.src);
    this.custom = null;
  }
}
