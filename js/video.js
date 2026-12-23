// Vídeo de Natal: junta todas as fotos da árvore e do mural num MP4 com abertura, animações,
// neve, pisca-pisca e as músicas do app. Tudo é feito no próprio aparelho (WebCodecs), quadro a
// quadro, sem gravar a tela: sai fluido mesmo num celular lento e nada é enviado para fora.
import { SONGS, renderSoundtrack } from './music.js';

const MUXER_URL = 'https://cdn.jsdelivr.net/npm/mp4-muxer@5.2.2/build/mp4-muxer.min.mjs';
const FPS = 30, SR = 44100, OVER = 0.8;     // OVER = segundos em que uma cena entra por cima da outra
const INTRO = 5.5, FINALE = 9;
const MAX_MB = 90;                          // cabe no WhatsApp (limite de 100 MB)
const FORMATS = { tv: { w: 1280, h: 720, label: '📺 Deitado', sub: 'TV e computador' }, cel: { w: 720, h: 1280, label: '📱 Em pé', sub: 'Status e Stories' } };
const PACES = { calmo: { k: 1.35, label: '🌙 Calmo' }, normal: { k: 1, label: '🎄 Normal' }, rapido: { k: 0.68, label: '⚡ Rápido' } };
const HAND = '"Segoe Print", "Bradley Hand", "Comic Sans MS", "Chalkboard SE", cursive';
const SERIF = 'Georgia, Cambria, "Times New Roman", serif';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const outCubic = (k) => 1 - Math.pow(1 - clamp(k), 3);
const inCubic = (k) => Math.pow(clamp(k), 3);
const outBack = (k) => { k = clamp(k); const c = 1.4; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
const breathe = (() => { const ch = new MessageChannel(); const q = []; ch.port1.onmessage = () => q.shift()?.(); return () => new Promise((r) => { q.push(r); ch.port2.postMessage(0); }); })();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// fotos na ordem em que chegaram, sem repetir a mesma
export function videoPhotos(store) {
  const seen = new Set();
  return [...store.items.values()]
    .filter((i) => (i.kind === 'photo' || i.kind === 'mural') && i.photoId)
    .sort((a, b) => (a.at || 0) - (b.at || 0))
    .filter((i) => !seen.has(i.photoId) && seen.add(i.photoId));
}

export async function videoSupport() {
  if (!window.VideoEncoder || !window.AudioEncoder || !window.VideoFrame || !window.AudioData) return false;
  return !!(await pickVideo(1280, 720, 2.5e6)) && !!(await pickAudio());
}
async function pickVideo(width, height, bitrate) {
  for (const codec of ['avc1.64001f', 'avc1.4d001f', 'avc1.42e01f', 'avc1.42001f']) {
    const cfg = { codec, width, height, bitrate, framerate: FPS, avc: { format: 'avc' } };
    try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return cfg; } catch {}
  }
  return null;
}
async function pickAudio() {
  const cfg = { codec: 'mp4a.40.2', sampleRate: SR, numberOfChannels: 2, bitrate: 128000 };
  try { if ((await AudioEncoder.isConfigSupported(cfg)).supported) return cfg; } catch {}
  return null;
}

// ---------- roteiro ----------
// junta fotos que sobram espaço na tela (em pé no vídeo deitado, deitadas no vídeo em pé)
export function planScenes(photos, fmt, pace) {
  const { w, h } = FORMATS[fmt], wide = w > h, k = PACES[pace].k;
  const small = (a) => (wide ? a < 1.05 : a > 0.95);
  const scenes = [{ type: 'intro', dur: INTRO }];
  let fullTurn = 0;
  for (let i = 0; i < photos.length;) {
    const group = [photos[i++]];
    // empilhadas (vídeo em pé), só até onde ainda ficam grandes
    const room = (p) => wide || [...group, p].reduce((a, x) => a + 1 / x.aspect, 0) < 1.95;
    if (small(group[0].aspect)) while (group.length < 3 && i < photos.length && small(photos[i].aspect) && room(photos[i])) group.push(photos[i++]);
    const p = group[0];
    const fits = group.length === 1 && (wide ? p.aspect > 1.45 && p.aspect < 2.1 : p.aspect < 0.72 && p.aspect > 0.45);
    const full = fits && fullTurn++ % 2 === 0;
    scenes.push({ type: full ? 'full' : 'cards', photos: group, dur: (3.4 + (group.length - 1) * 0.9) * k + OVER });
  }
  scenes.push({ type: 'finale', dur: FINALE });
  let t = 0;
  scenes.forEach((s, i) => { s.i = i; s.t0 = t; t += s.dur - OVER; });
  return { scenes, total: t + OVER };
}

// ---------- desenho ----------
class Painter {
  constructor({ fmt, title, tree }) {
    const { w, h } = FORMATS[fmt];
    Object.assign(this, { W: w, H: h, U: Math.min(w, h) / 720, wide: w > h, title, tree, thumbs: [] });
    this.cv = canvas(w, h);
    this.g = this.cv.getContext('2d', { alpha: false });
    this.g.imageSmoothingQuality = 'high';
    const r = rng(2026);
    this.dot = this.glow('255,255,255', 0.25);
    this.gold = this.glow('255,205,110', 0.05);
    this.bulbs = ['255,77,94', '255,211,77', '77,255,136', '77,184,255', '255,138,240'].map((c) => this.glow(c, 0.22));
    this.flakes = Array.from({ length: 70 }, () => ({ x: r(), y: r(), z: 0.35 + r() * 0.65, s: r() * 6.28 }));
    this.bokeh = Array.from({ length: 16 }, () => ({ x: r(), y: r(), z: 0.4 + r() * 0.6, s: r() * 6.28 }));
    // vinheta escura nas bordas
    this.vig = canvas(w, h);
    const v = this.vig.getContext('2d'), gr = v.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.68);
    gr.addColorStop(0, 'rgba(4,8,18,0)'); gr.addColorStop(1, 'rgba(4,8,18,.72)');
    v.fillStyle = gr; v.fillRect(0, 0, w, h);
  }
  glow(rgb, core) {
    const c = canvas(64, 64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(core, `rgba(${rgb},.85)`); gr.addColorStop(Math.min(0.9, core + 0.25), `rgba(${rgb},.22)`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return c;
  }
  // desenha a imagem cobrindo o retângulo, com zoom e deslocamento (Ken Burns) sem precisar de clip
  cover(g, img, x, y, w, h, zoom = 1, px = 0, py = 0) {
    const iw = img.width, ih = img.height, s = Math.max(w / iw, h / ih) * zoom, sw = w / s, sh = h / s;
    const sx = clamp((iw - sw) * (0.5 + px), 0, iw - sw), sy = clamp((ih - sh) * (0.5 + py), 0, ih - sh);
    g.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  }
  // fundo: a própria foto bem desfocada e escurecida (encolher e esticar é bem mais leve que blur)
  backdrop(img) {
    const { W, H } = this, a = canvas(W / 45, H / 45), b = canvas(W / 9, H / 9), c = canvas(W, H);
    const step = (dst, src) => { const g = dst.getContext('2d'); g.imageSmoothingQuality = 'high'; if (src === img) this.cover(g, src, 0, 0, dst.width, dst.height, 1.2); else g.drawImage(src, 0, 0, dst.width, dst.height); return g; };
    step(a, img); step(b, a);
    const g = step(c, b);
    g.fillStyle = 'rgba(9,16,36,.58)'; g.fillRect(0, 0, W, H);
    g.drawImage(this.vig, 0, 0);
    return c;
  }
  text(g, str, x, y, size, { font = HAND, color = '#fff', max = 1e9, style = '', align = 'center', shadow = 0 } = {}) {
    g.save();
    g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = color;
    let s = size;
    do { g.font = `${style} ${s}px ${font}`; if (g.measureText(str).width <= max) break; s *= 0.93; } while (s > size * 0.55);
    let out = str;
    while (g.measureText(out).width > max && out.length > 2) out = [...out.replace(/…$/, '')].slice(0, -1).join('') + '…';
    if (shadow) { g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = shadow; g.shadowOffsetY = shadow * 0.2; }
    g.fillText(out, x, y);
    g.restore();
  }

  // prepara uma cena (decodificar fotos, desenhar os papéis) pouco antes de ela aparecer
  prepare(s) {
    if (s.type === 'intro') { s.bg = this.tree || this.night(); return; }
    if (s.type === 'finale') { s.bg = this.night(); this.layoutMosaic(s); return; }
    s.bg = this.backdrop(s.photos[0].bmp);
    if (s.type === 'full') return;
    const { W, H, U, wide } = this, r = rng(s.i * 7919 + 13), n = s.photos.length;
    const pad = 13 * U, cap = 62 * U, gap = 30 * U;
    const as = s.photos.map((p) => clamp(p.aspect, 0.5, 2.2));
    let sizes;
    if (wide) {
      const hh = Math.min(H * (n > 1 ? 0.68 : 0.74), (W * 0.9 - gap * (n - 1) - pad * 2 * n) / as.reduce((a, b) => a + b, 0));
      sizes = as.map((a) => [hh * a, hh]);
    } else {
      const ww = Math.min(W * 0.84, (H * 0.86 - gap * (n - 1) - (pad + cap) * n) / as.reduce((a, b) => a + 1 / b, 0));
      sizes = as.map((a) => [ww, ww / a]);
    }
    const tot = sizes.reduce((a, [pw, ph]) => a + (wide ? pw + pad * 2 : ph + pad + cap), 0) + gap * (n - 1);
    let at = (wide ? W : H) / 2 - tot / 2 + (wide ? 0 : 14 * U);
    s.cards = s.photos.map((p, i) => {
      const [pw, ph] = sizes[i], cw = pw + pad * 2, ch = ph + pad + cap, m = 34 * U;
      const paper = canvas(cw + m * 2, ch + m * 2), g = paper.getContext('2d');
      g.save(); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 24 * U; g.shadowOffsetY = 11 * U; g.fillStyle = '#fbf8f1'; g.fillRect(m, m, cw, ch); g.restore();
      const label = p.caption || (p.author ? `por ${p.author}` : '');
      if (label) this.text(g, label, m + cw / 2, m + pad + ph + cap * 0.48, (p.caption ? 28 : 19) * U, { color: p.caption ? '#2b2b2b' : '#8a8174', max: cw - pad * 2 });
      const card = { bmp: p.bmp, paper, m, cw, ch, pw, ph, pad, r: (r() - 0.5) * (n > 1 ? 0.085 : 0.055), px: (r() - 0.5) * 0.7, py: (r() - 0.5) * 0.5, zin: r() > 0.5 };
      if (wide) { card.x = at + cw / 2; card.y = H * 0.53 + (n > 1 ? (i % 2 ? 1 : -1) * 10 * U : 0); at += cw + gap; } else { card.x = W / 2 + (n > 1 ? (i % 2 ? 1 : -1) * 9 * U : 0); card.y = at + ch / 2; at += ch + gap; }
      return card;
    });
  }
  release(s) { for (const p of s.photos || []) { p.bmp?.close?.(); p.bmp = null; } s.cards = s.bg = s.tiles = null; }
  night() {
    const { W, H } = this, c = canvas(W, H), g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#0b1a38'); gr.addColorStop(0.6, '#15264a'); gr.addColorStop(1, '#3a1a2c');
    g.fillStyle = gr; g.fillRect(0, 0, W, H); g.drawImage(this.vig, 0, 0);
    return c;
  }

  frame(scenes, t, total) {
    const { g, W, H } = this;
    const on = scenes.filter((s) => s.bg && t >= s.t0 && t < s.t0 + s.dur);
    g.globalAlpha = 1; g.fillStyle = '#070d1a'; g.fillRect(0, 0, W, H);
    on.forEach((s, i) => {
      g.globalAlpha = i ? clamp((t - s.t0) / OVER) : 1;
      const u = (t - s.t0) / s.dur;
      this.cover(g, s.bg, 0, 0, W, H, s.type === 'intro' ? 1 + 0.12 * u : 1.03 + 0.05 * u);
    });
    g.globalAlpha = 1;
    this.drawBokeh(t);
    for (const s of on) this[s.type](s, t - s.t0);
    this.drawSnow(t);
    this.drawGarland(t);
    const dark = Math.max(1 - t / 0.7, (t - (total - 1.1)) / 1);
    if (dark > 0) { g.globalAlpha = clamp(dark); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
  }
  drawBokeh(t) {
    const { g, W, H, U } = this;
    g.globalCompositeOperation = 'lighter';
    for (const b of this.bokeh) {
      const r = 70 * U * b.z, x = ((b.x + t * 0.006 * b.z + Math.sin(t * 0.3 + b.s) * 0.01) % 1.1) * W, y = (b.y + Math.sin(t * 0.22 + b.s) * 0.03) * H;
      g.globalAlpha = 0.1 + 0.09 * Math.sin(t * 0.9 + b.s);
      g.drawImage(this.gold, x - r, y - r, r * 2, r * 2);
    }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }
  drawSnow(t) {
    const { g, W, H, U } = this;
    for (const f of this.flakes) {
      const r = 7.5 * U * f.z * f.z + 1.5 * U;
      const y = ((f.y + t * 0.075 * f.z) % 1.05) * H - r, x = ((f.x + Math.sin(t * 0.7 + f.s) * 0.018 + t * 0.008) % 1.02) * W;
      g.globalAlpha = 0.3 + 0.45 * f.z;
      g.drawImage(this.dot, x - r, y - r, r * 2, r * 2);
    }
    g.globalAlpha = 1;
  }
  drawGarland(t) {
    const { g, W, U } = this, n = this.wide ? 26 : 15, sag = 15 * U, spans = this.wide ? 4 : 2;
    const at = (k) => 9 * U + Math.abs(Math.sin(k * Math.PI * spans)) * sag;
    g.strokeStyle = 'rgba(22,52,32,.95)'; g.lineWidth = 3 * U; g.beginPath();
    for (let i = 0; i <= 80; i++) g[i ? 'lineTo' : 'moveTo']((i / 80) * W, at(i / 80));
    g.stroke();
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n, r = 17 * U;
      g.globalAlpha = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.6 + (i % 2) * Math.PI + (i % 5)));
      g.drawImage(this.bulbs[i % this.bulbs.length], k * W - r, at(k) + 7 * U - r, r * 2, r * 2);
    }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }
  // chuvinha de brilhos quando a foto pousa
  burst(x, y, spread, u, seed) {
    if (u <= 0 || u >= 1) return;
    const { g, U } = this, r = rng(seed);
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 22; i++) {
      const a = r() * 6.283, d = spread * (0.75 + r() * 0.6) * outCubic(u), s = (5 + r() * 10) * U * (1 - u);
      g.globalAlpha = (1 - u) * 0.9;
      g.drawImage(this.gold, x + Math.cos(a) * d - s, y + Math.sin(a) * d * 0.75 + u * u * 40 * U - s, s * 2, s * 2);
    }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }

  // ---------- cenas ----------
  cards(s, t) {
    const { g, W, H, U } = this, style = s.i % 5, exit = s.i % 4;
    const out = inCubic((t - (s.dur - OVER - 0.3)) / OVER);   // sai um pouco antes de a próxima chegar
    s.cards.forEach((c, i) => {
      const d = t - 0.15 - i * 0.24;
      if (d < 0) return;
      const k = clamp(d / 0.85), e = outBack(k), o = outCubic(k), side = (i + s.i) % 2 ? 1 : -1;
      let x = c.x, y = c.y, rot = c.r, sx = 1, sy = 1, al = clamp(d / 0.25);
      if (style === 0) { y += (1 - e) * H * 0.9; rot += (1 - o) * 0.5 * side; }                                   // sobe de baixo girando
      else if (style === 1) { y -= (1 - o) * H * 1.1; rot += Math.exp(-2.6 * d) * Math.cos(6.5 * d) * 0.2 * side; }   // cai do alto e balança
      else if (style === 2) { sx = sy = lerp(1.9, 1, o); rot += (1 - o) * 0.35 * side; }                           // jogada na mesa
      else if (style === 3) { sx = Math.max(0.02, Math.sin(o * Math.PI / 2)); sy = lerp(0.8, 1, e); }              // vira como carta
      else { x += (1 - e) * W * 0.9 * side; rot += (1 - o) * 0.3 * side; }                                         // entra pelos lados
      rot += Math.sin(t * 0.9 + i * 2) * 0.006;
      const live = 1 + 0.022 * (t / s.dur); sx *= live; sy *= live;
      if (out > 0) {
        if (exit === 0) y -= out * H * 1.05;
        else if (exit === 1) { x -= out * W * 1.05; rot -= out * 0.35; }
        else if (exit === 2) { sx *= 1 - out * 0.7; sy *= 1 - out * 0.7; al *= 1 - out; }
        else { y += out * H * 1.1; rot += out * 0.3 * side; }
      }
      g.save();
      g.globalAlpha = al;
      g.translate(x, y); g.rotate(rot); g.scale(sx, sy);
      g.drawImage(c.paper, -c.cw / 2 - c.m, -c.ch / 2 - c.m);
      const z = c.zin ? 1 + 0.1 * (t / s.dur) : 1.1 - 0.1 * (t / s.dur);
      this.cover(g, c.bmp, -c.pw / 2, -c.ch / 2 + c.pad, c.pw, c.ph, z, c.px * (t / s.dur - 0.5), c.py * (t / s.dur - 0.5));
      g.restore();
      this.burst(c.x, c.y, Math.max(c.cw, c.ch) * 0.55, (d - 0.45) / 0.9, s.i * 31 + i);
    });
    g.globalAlpha = 1;
  }
  // foto na tela toda, abrindo em círculo, com zoom lento
  full(s, t) {
    const { g, W, H, U } = this, p = s.photos[0], u = t / s.dur, k = outCubic(t / 1), out = clamp((t - (s.dur - OVER)) / OVER);
    g.save();
    if (k < 1) { g.beginPath(); g.arc(W / 2, H / 2, k * Math.hypot(W, H) * 0.52, 0, 7); g.clip(); }
    g.globalAlpha = 1 - out;
    const z = s.i % 4 < 2 ? 1 + 0.12 * u : 1.12 - 0.12 * u;
    this.cover(g, p.bmp, 0, 0, W, H, z, (u - 0.5) * 0.5 * (s.i % 2 ? 1 : -1), 0);
    g.restore();
    if (p.caption) {
      const e = outCubic((t - 0.8) / 0.7);
      g.globalAlpha = e * (1 - out);
      const gr = g.createLinearGradient(0, H * 0.74, 0, H); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.65)');
      g.fillStyle = gr; g.fillRect(0, H * 0.74, W, H * 0.26);
      this.text(g, p.caption, W / 2, H * 0.915 + (1 - e) * 24 * U, 40 * U, { max: W * 0.86, shadow: 10 * U });
      g.globalAlpha = 1;
    }
    this.burst(W / 2, H / 2, Math.max(W, H) * 0.5, (t - 0.25) / 1, s.i);
  }
  headline(big, small, t, y) {
    const { g, W, U } = this, size = (this.wide ? 108 : 84) * U;
    // letra por letra, em dourado
    g.save();
    g.font = `italic ${size}px ${SERIF}`;
    let s = size; while (g.measureText(big).width > W * 0.88 && s > 24) { s *= 0.94; g.font = `italic ${s}px ${SERIF}`; }
    const chars = [...big], full = g.measureText(big).width;
    g.textBaseline = 'middle'; g.textAlign = 'left';
    const gr = g.createLinearGradient(0, y - s / 2, 0, y + s / 2); gr.addColorStop(0, '#fff3cf'); gr.addColorStop(0.55, '#f3cf7c'); gr.addColorStop(1, '#c9973c');
    g.fillStyle = gr; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 20 * U; g.shadowOffsetY = 4 * U;
    let pre = '';
    chars.forEach((ch, i) => {
      const e = outCubic((t - i * 0.07) / 0.6);
      if (e > 0) { g.globalAlpha = e; g.fillText(ch, W / 2 - full / 2 + g.measureText(pre).width, y + (1 - e) * 38 * U); }
      pre += ch;
    });
    g.restore();
    const e = outCubic((t - chars.length * 0.07 - 0.35) / 0.7);
    if (e > 0) { g.globalAlpha = e; this.text(g, small, W / 2, y + s * 0.92, 34 * U, { color: '#fff4dc', max: W * 0.88, shadow: 12 * U }); g.globalAlpha = 1; }
    this.burst(W / 2, y, W * 0.36, (t - 0.5) / 1.5, 77);
  }
  intro(s, t) {
    const { g, W, H } = this, out = clamp((t - (s.dur - OVER)) / OVER);
    const y = this.wide ? H * 0.72 : H * 0.76;
    const gr = g.createLinearGradient(0, H * 0.4, 0, H); gr.addColorStop(0, 'rgba(5,9,20,0)'); gr.addColorStop(1, 'rgba(5,9,20,.85)');
    g.globalAlpha = 1 - out; g.fillStyle = gr; g.fillRect(0, H * 0.4, W, H * 0.6); g.globalAlpha = 1;
    if (out < 0.5) { g.save(); this.headline(this.title, 'as nossas fotos e lembranças', t - 0.7, y - out * 60); g.restore(); }
  }
  layoutMosaic(s) {
    const { W, H, thumbs } = this, n = Math.max(1, thumbs.length);
    let cols = 1; while (Math.ceil(n / cols) * (W / cols) > H * 1.02 && cols < 40) cols++;
    const cell = W / cols, rows = Math.ceil(H / cell), r = rng(5);
    s.tiles = [];
    for (let i = 0; i < cols * rows; i++) {
      const cx = i % cols, cy = Math.floor(i / cols);
      s.tiles.push({ img: thumbs[i % n], x: (cx + 0.5) * cell, y: (cy + 0.5) * cell + (H - rows * cell) / 2, s: cell * 0.93, at: 0.3 + Math.hypot(cx / cols - 0.5, cy / rows - 0.5) * 2.1 + r() * 0.35, r: (r() - 0.5) * 0.1 });
    }
  }
  finale(s, t) {
    const { g, W, H } = this, zoom = lerp(1.22, 1, outCubic(t / 5));
    g.save();
    g.translate(W / 2, H / 2); g.scale(zoom, zoom); g.translate(-W / 2, -H / 2);
    for (const c of s.tiles) {
      const e = outBack((t - c.at) / 0.6);
      if (t < c.at || !c.img) continue;
      const z = c.s * Math.max(0.01, e);
      g.save(); g.translate(c.x, c.y); g.rotate(c.r);
      g.fillStyle = '#fbf8f1'; g.fillRect(-z / 2, -z / 2, z, z);
      g.drawImage(c.img, -z * 0.46, -z * 0.46, z * 0.92, z * 0.92);
      g.restore();
    }
    g.restore();
    const d = clamp((t - 3.3) / 1);
    if (d > 0) { g.globalAlpha = d * 0.7; g.fillStyle = '#070d1a'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; this.headline('Feliz Natal!', 'e um Ano Novo cheio de alegria', t - 3.8, H * 0.46); }
  }
}

// ---------- montagem ----------
const toBitmap = async (src) => createImageBitmap(await (await fetch(src)).blob());

export async function createVideo({ store, fmt = 'tv', pace = 'normal', song = 'mix', tree = null, onProgress = () => {}, onCanvas = () => {}, signal = { aborted: false } }) {
  const stop = () => { if (signal.aborted) throw new DOMException('cancelado', 'AbortError'); };
  const list = videoPhotos(store);
  if (!list.length) throw new Error('Ainda não tem fotos para o vídeo.');
  const { w: W, h: H } = FORMATS[fmt];
  const painter = new Painter({ fmt, title: store.meta.title || 'Nosso Natal', tree });
  onCanvas(painter.cv);

  // 1) fotos: baixa o que falta (4 por vez), mede e faz as miniaturas do mosaico final
  const got = new Array(list.length);
  let next = 0, done = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < list.length) {
      stop();
      const i = next++, it = list[i];
      const src = await Promise.race([store.getPhoto(it.photoId), wait(40000)]);
      try {
        if (src) {
          const bmp = await toBitmap(src), th = canvas(160, 160);
          painter.cover(th.getContext('2d'), bmp, 0, 0, 160, 160);
          got[i] = { src, aspect: bmp.width / bmp.height, caption: (it.caption || '').trim(), author: it.author || '', th };
          bmp.close();
        }
      } catch {}
      onProgress('fotos', ++done / list.length, `${done} de ${list.length}`);
    }
  }));
  stop();
  const photos = got.filter(Boolean);
  if (!photos.length) throw new Error('Não consegui baixar as fotos. Confira a internet e tente de novo.');
  painter.thumbs = photos.map((p) => p.th);
  const { scenes, total } = planScenes(photos, fmt, pace);

  // 2) codificadores e arquivo MP4
  const { Muxer, ArrayBufferTarget } = await import(MUXER_URL);
  const bitrate = Math.round(Math.min(3.2e6, (MAX_MB * 8e6) / total - 128000));
  const vCfg = await pickVideo(W, H, bitrate), aCfg = await pickAudio();
  if (!vCfg || !aCfg) throw new Error('Este navegador não consegue criar vídeos. Use o Chrome.');
  const muxer = new Muxer({
    target: new ArrayBufferTarget(), fastStart: 'in-memory', firstTimestampBehavior: 'offset',
    video: { codec: 'avc', width: W, height: H, frameRate: FPS }, audio: { codec: 'aac', sampleRate: SR, numberOfChannels: 2 },
  });
  let fail = null;
  const error = (e) => { fail = fail || e; };
  const venc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error });
  const aenc = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error });
  const check = () => { stop(); if (fail) throw fail; };
  const room = async (enc, max) => { while (enc.encodeQueueSize > max) { check(); await wait(4); } };
  try {
    venc.configure(vCfg); aenc.configure(aCfg);

    // 3) trilha sonora, em pedaços (pouca memória)
    await renderSoundtrack({ song, seconds: total, sampleRate: SR }, async (L, R, at) => {
      for (let i = 0; i < L.length; i += 4096) {
        const n = Math.min(4096, L.length - i), data = new Float32Array(n * 2);
        data.set(L.subarray(i, i + n), 0); data.set(R.subarray(i, i + n), n);
        const a = new AudioData({ format: 'f32-planar', sampleRate: SR, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(((at + i) / SR) * 1e6), data });
        aenc.encode(a); a.close();
      }
      await room(aenc, 40); check();
      onProgress('musica', Math.min(1, (at + L.length) / SR / total), '');
    });
    await aenc.flush();

    // 4) quadros
    const frames = Math.round(total * FPS), t0 = performance.now();
    for (let f = 0; f < frames; f++) {
      const t = f / FPS;
      for (const s of scenes) {
        if (!s.ready && t >= s.t0 - 0.05) {
          s.ready = true;
          for (const p of s.photos || []) p.bmp = await toBitmap(p.src);
          painter.prepare(s);
        } else if (s.ready && !s.gone && t > s.t0 + s.dur) { s.gone = true; painter.release(s); }
      }
      painter.frame(scenes, t, total);
      const vf = new VideoFrame(painter.cv, { timestamp: Math.round(t * 1e6), duration: Math.round(1e6 / FPS) });
      venc.encode(vf, { keyFrame: f % (FPS * 3) === 0 });
      vf.close();
      await room(venc, 5);
      if (f % 4 === 0) { await breathe(); check(); }
      if (f % 15 === 0) {
        const el = (performance.now() - t0) / 1000, left = f > 90 ? (el / f) * (frames - f) : null;
        onProgress('video', f / frames, left == null ? '' : left > 75 ? `faltam uns ${Math.round(left / 60) || 1} min` : `faltam uns ${Math.max(5, Math.ceil(left / 5) * 5)} s`);
      }
    }
    await venc.flush(); check();
    muxer.finalize();
    return { blob: new Blob([muxer.target.buffer], { type: 'video/mp4' }), seconds: total, photos: photos.length, missing: list.length - photos.length };
  } finally {
    for (const e of [venc, aenc]) if (e.state !== 'closed') e.close();
    for (const s of scenes) painter.release(s);
  }
}

// ---------- tela ----------
export function initVideoUI({ store, music, stage, toast, $, esc }) {
  const el = document.createElement('div');
  el.id = 'video'; el.className = 'screen hidden';
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Criar vídeo de Natal');
  document.body.append(el);
  const opt = { fmt: innerWidth < innerHeight ? 'cel' : 'tv', pace: 'normal', song: 'mix' };
  let signal = null, url = null, wasPlaying = false, lock = null;

  const chips = (group, list) => `<div class="vid-chips" role="radiogroup">${list.map(([v, l, s]) => `<button type="button" role="radio" data-g="${group}" data-v="${v}" aria-checked="${opt[group] === v}">${l}${s ? `<small>${s}</small>` : ''}</button>`).join('')}</div>`;
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
  const shell = (title, body) => { el.innerHTML = `<div class="vid-box glass"><header><h2>${title}</h2><button class="round" data-act="close" aria-label="Fechar">✕</button></header>${body}</div>`; };

  function setup() {
    const n = videoPhotos(store);
    shell('🎬 Vídeo de Natal', `
      <p class="muted">Junta <b>${n.length} foto${n.length === 1 ? '' : 's'}</b> num vídeo com animações, neve e música de Natal.</p>
      <h3>Formato</h3>${chips('fmt', Object.entries(FORMATS).map(([k, f]) => [k, f.label, f.sub]))}
      <h3>Ritmo</h3>${chips('pace', Object.entries(PACES).map(([k, p]) => [k, p.label]))}
      <h3>Música</h3>${chips('song', [['mix', '🎶 Todas'], ...SONGS.map((s) => [s.id, `${s.icon} ${esc(s.title)}`])])}
      <p class="muted" id="vid-est"></p>
      <button class="btn btn-gold btn-big btn-wide" data-act="go" ${n.length ? '' : 'disabled'}>🎬 Criar vídeo</button>
      <p class="muted small">O vídeo é montado neste aparelho. Deixe esta tela aberta até terminar.</p>`);
    estimate();
  }
  function estimate() {
    const list = videoPhotos(store).map((p) => ({ aspect: p.aspect || 1 }));
    if (list.length) $('#vid-est').innerHTML = `Duração: cerca de <b>${mmss(planScenes(list, opt.fmt, opt.pace).total)}</b>`;
  }

  // retrato da árvore 3D no formato do vídeo, para a abertura
  function treeShot() {
    const { w, h } = FORMATS[opt.fmt], c = canvas(w, h), r = stage.renderer, cam = stage.camera, pos = cam.position.clone(), quat = cam.quaternion.clone();
    try {
      cam.aspect = w / h; cam.fov = w < h ? 50 : 40; cam.updateProjectionMatrix();
      cam.position.set(0.9, 1.5, w < h ? 5.6 : 6); cam.lookAt(0, w < h ? 0.95 : 0.98, 0); cam.updateMatrixWorld();
      r.setPixelRatio(1); r.setSize(w, h, false); stage.composer.setPixelRatio(1); stage.composer.setSize(w, h);
      stage.composer.render(0);
      c.getContext('2d').drawImage(r.domElement, 0, 0, w, h);
      return c;
    } catch { return null; } finally { cam.position.copy(pos); cam.quaternion.copy(quat); stage.resize(); }
  }

  async function go() {
    signal = { aborted: false };
    const mine = signal;
    shell('🎬 Criando o vídeo…', `<div class="vid-prev" id="vid-prev"></div><p id="vid-step" aria-live="polite">Preparando…</p><div class="vid-bar"><i id="vid-bar"></i></div>
      <p class="muted small">Não feche nem troque de tela até terminar.</p><button class="btn btn-ghost btn-wide" data-act="cancel">Cancelar</button>`);
    wasPlaying = wasPlaying || music.playing;
    if (music.playing) music.pause();
    await wait(60);
    try { lock = await navigator.wakeLock?.request('screen'); } catch {}
    const tree = treeShot();
    stage.renderer.setAnimationLoop(null);   // para a cena 3D: sobra o aparelho todo para o vídeo
    const part = { fotos: [0, 0.12, '📷 Juntando as fotos'], musica: [0.12, 0.1, '🎵 Preparando a música'], video: [0.22, 0.78, '✨ Montando o vídeo'] };
    try {
      if (!(await videoSupport())) throw new Error('Este navegador não consegue criar vídeos. No celular Android ou no PC, abra a árvore no Chrome atualizado.');
      const res = await createVideo({
        store, ...opt, tree, signal,
        onCanvas: (c) => $('#vid-prev')?.append(c),
        onProgress: (step, k, info) => {
          const [a, b, label] = part[step];
          if (!$('#vid-bar')) return;
          $('#vid-bar').style.width = `${((a + b * k) * 100).toFixed(1)}%`;
          $('#vid-step').textContent = `${label}${info ? ` · ${info}` : '…'}`;
        },
      });
      if (mine === signal) result(res);
    } catch (e) {
      if (mine !== signal) return;
      signal = null;
      if (e?.name !== 'AbortError') console.warn(e);
      setup();
      if (e?.name !== 'AbortError') toast(e?.message || 'Não consegui criar o vídeo.', { ms: 6000 });
    } finally {
      lock?.release?.().catch(() => {}); lock = null;
      stage.start();
    }
  }

  function result({ blob, seconds, photos, missing }) {
    signal = null;
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(blob);
    const name = `${(store.meta.title || 'Natal').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'Natal'} - video.mp4`;
    const file = new File([blob], name, { type: 'video/mp4' });
    const share = !!navigator.canShare?.({ files: [file] });
    shell('🎬 Seu vídeo está pronto!', `<div class="vid-prev"><video src="${url}" controls playsinline></video></div>
      <p class="muted">${photos} fotos · ${mmss(seconds)} · ${Math.max(1, Math.round(blob.size / 1e6))} MB${missing ? `<br>${missing} foto(s) não baixaram e ficaram de fora.` : ''}</p>
      <div class="vid-row"><a class="btn btn-gold" href="${url}" download="${esc(name)}">💾 Salvar</a>${share ? '<button class="btn btn-green" data-act="share">📤 Compartilhar</button>' : ''}<button class="btn btn-ghost" data-act="again">↻ Fazer outro</button></div>`);
    el.shareFile = file;
  }

  function open() { el.classList.remove('hidden'); setup(); }
  function close() {
    if (signal && !confirm('O vídeo ainda está sendo criado. Quer parar?')) return;
    if (signal) { signal.aborted = true; signal = null; }
    el.classList.add('hidden'); el.innerHTML = ''; el.shareFile = null;
    if (url) { URL.revokeObjectURL(url); url = null; }
    if (wasPlaying) { wasPlaying = false; music.play(); }
  }
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.g) { opt[b.dataset.g] = b.dataset.v; for (const x of el.querySelectorAll(`[data-g="${b.dataset.g}"]`)) x.setAttribute('aria-checked', x === b); estimate(); return; }
    const act = b.dataset.act;
    if (act === 'close') close();
    else if (act === 'go') go();
    else if (act === 'cancel') { if (signal) signal.aborted = true; }
    else if (act === 'again') setup();
    else if (act === 'share') navigator.share({ files: [el.shareFile], title: store.meta.title }).catch((err) => { if (err?.name !== 'AbortError') toast('Não consegui compartilhar. Use Salvar e mande o arquivo.'); });
  });
  addEventListener('beforeunload', (e) => { if (signal) e.preventDefault(); });
  return { open, close };
}
