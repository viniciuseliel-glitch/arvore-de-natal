// Efeitos sonoros sintetizados: vidro ao pendurar, presente caindo, tirar enfeite, aviso de que
// alguém da família pendurou algo, foto, abrir presente e vento de fundo.
import { audioCtx, audioBus, INST } from './music.js';

export class Sfx {
  constructor() {
    this.on = localStorage.getItem('arvore:efeitos') !== '0';
  }
  set(on) {
    this.on = on;
    localStorage.setItem('arvore:efeitos', on ? '1' : '0');
    this.wind(on ? this.windLevel ?? 0.3 : 0);
  }
  ready() { if (!this.on) return null; const c = audioCtx(); if (c.state !== 'running') c.resume(); return c; }

  tink() {
    const c = this.ready(); if (!c) return;
    const b = audioBus(), t = c.currentTime;
    const f = 2400 + Math.random() * 900;
    [[1, 0.25, 0.9], [2.32, 0.12, 0.45], [4.1, 0.06, 0.25]].forEach(([r, a, d]) => {
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.value = f * r;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(a, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(b.sfx); o.start(t); o.stop(t + d + 0.05);
    });
    // galho mexendo
    this.noise(t, 0.18, 1800, 0.05, 'bandpass');
  }

  thud() {
    const c = this.ready(); if (!c) return;
    const b = audioBus(), t = c.currentTime + 0.62;
    const o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.18);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g).connect(b.sfx); o.start(t); o.stop(t + 0.35);
    this.noise(t, 0.35, 900, 0.12, 'lowpass'); // neve fofa
    this.noise(c.currentTime, 0.25, 3000, 0.04, 'bandpass'); // papel
  }

  whoosh() {
    const c = this.ready(); if (!c) return;
    const b = audioBus(), t = c.currentTime;
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = b.noise;
    f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(3500, t + 0.3);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.18, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    src.connect(f).connect(g).connect(b.sfx); src.start(t); src.stop(t + 0.4);
  }

  chime() {
    const c = this.ready(); if (!c) return;
    const b = audioBus(), t = c.currentTime;
    [76, 79, 84].forEach((m, i) => INST.celesta(t + i * 0.09, m, 0.4, 0.55, b.sfx));
  }

  fanfare() {
    const c = this.ready(); if (!c) return;
    const b = audioBus(), t = c.currentTime;
    [72, 76, 79, 84, 88].forEach((m, i) => INST.caixinha(t + i * 0.07, m, 0.5, 0.8, b.sfx));
    for (let i = 0; i < 6; i++) INST.guizo(t + i * 0.06, 0, 0.1, 0.8, b.sfx);
  }

  shutter() {
    const c = this.ready(); if (!c) return;
    const t = c.currentTime;
    this.noise(t, 0.04, 2500, 0.25, 'bandpass');
    this.noise(t + 0.09, 0.05, 1800, 0.2, 'bandpass');
  }

  noise(t, dur, freq, amp, type) {
    const c = audioCtx(), b = audioBus();
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = b.noise;
    f.type = type; f.frequency.value = freq; f.Q.value = 0.8;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(amp, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(b.sfx); src.start(t, Math.random()); src.stop(t + dur + 0.05);
  }

  // vento de fundo contínuo (mais forte na nevasca)
  wind(level) {
    this.windLevel = level;
    if (!this.on) level = 0;
    const c = audioCtx(), b = audioBus();
    if (!this.windNode) {
      if (!level) return;
      const src = c.createBufferSource();
      src.buffer = b.noise; src.loop = true;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.7; f.frequency.value = 500;
      const lfo = c.createOscillator(), lg = c.createGain();
      lfo.frequency.value = 0.09; lg.gain.value = 260;
      lfo.connect(lg).connect(f.frequency);
      const g = c.createGain(); g.gain.value = 0;
      src.connect(f).connect(g).connect(b.sfx);
      src.start(); lfo.start();
      this.windNode = g;
    }
    this.windNode.gain.setTargetAtTime(level * 0.07, c.currentTime, 1.2);
  }
}
