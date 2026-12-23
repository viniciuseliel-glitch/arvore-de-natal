// Monta o Vídeo de Natal no minipc: desenha cada quadro e entrega ao FFmpeg (H.264 + AAC).
// Roda como processo separado e com prioridade baixa, chamado pelo videos.js:
//   node gerar-video.mjs trabalho.json      (progresso em linhas JSON na saída)
// Divide o vídeo em 3 partes, cada uma num processo (o minipc tem 4 núcleos), e junta no fim.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { usarCanvas, planScenes, Painter, FORMATS, FPS } from './video-cena.js';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const PARTES = 3;
const MAX_MB = 90;                     // cabe no WhatsApp (limite de 100 MB)
const ORDEM = ['jingle', 'noite', 'deck', 'wish', 'adeste', 'sinos'];
const t = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const diz = (o) => process.stdout.write(JSON.stringify(o) + '\n');

const fonte = (arq, nome) => { try { return !!GlobalFonts.registerFromPath(path.join(AQUI, 'node_modules', arq), nome); } catch { return false; } };
fonte('@fontsource/kalam/files/kalam-latin-400-normal.woff2', 'Kalam');
fonte('@fontsource/kalam/files/kalam-latin-ext-400-normal.woff2', 'KalamExt');
fonte('@fontsource/gelasio/files/gelasio-latin-400-italic.woff2', 'Gelasio');
fonte('@fontsource/gelasio/files/gelasio-latin-ext-400-italic.woff2', 'GelasioExt');
fonte('@fontsource/noto-color-emoji/files/noto-color-emoji-emoji-400-normal.woff2', 'Emoji');
usarCanvas(createCanvas, { mao: 'Kalam, KalamExt, Emoji, "DejaVu Sans"', serifa: 'Gelasio, GelasioExt, Emoji, "DejaVu Serif"' });

const filhos = new Set();
function matar() { for (const c of filhos) c.kill('SIGKILL'); }
process.on('SIGTERM', () => { matar(); process.exit(143); });

const { w: W, h: H } = FORMATS[t.fmt];
const base = process.argv[2];
const cor = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'];
// desenhar uma imagem pronta é bem mais rápido que desenhar outra tela
const imagem = async (c, tipo = 'image/png') => loadImage(tipo === 'image/png' ? c.toBuffer(tipo) : c.toBuffer(tipo, 95));
const ffmpeg = (args, stdin = 'ignore') => {
  const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: [stdin, 'ignore', 'inherit'] });
  p.fim = new Promise((r) => { p.on('close', r); p.on('error', () => r(-1)); });
  return p;
};

if (process.argv[3] !== undefined) await parte(+process.argv[3], +process.argv[4], process.argv[5]);
else await tudo();
process.exit(0);

// ---------- um pedaço do vídeo (quadros de..ate), sem som ----------
async function parte(de, ate, saida) {
  const { scenes, total } = planScenes(t.fotos, t.fmt, t.pace);
  const arvore = t.abertura && de === 0 ? await loadImage(t.abertura).catch(() => null) : null;
  const p = new Painter({ fmt: t.fmt, title: t.titulo, tree: arvore });
  p.g.imageSmoothingQuality = 'medium';
  for (const k of ['dot', 'gold']) p[k] = await imagem(p[k]);
  p.bulbs = await Promise.all(p.bulbs.map((b) => imagem(b)));
  if (ate / FPS > scenes.at(-1).t0) {   // o mosaico do fim precisa das miniaturas de todas
    for (const f of t.fotos) {
      const th = createCanvas(160, 160);
      p.cover(th.getContext('2d'), await loadImage(f.arq), 0, 0, 160, 160);
      p.thumbs.push(await imagem(th, 'image/jpeg'));
    }
  }
  const taxa = Math.round(Math.min(3000, (MAX_MB * 8000) / total - 170));
  const ff = ffmpeg(['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(FPS), '-i', 'pipe:0',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', ...cor,
    '-c:v', 'libx264', '-preset', 'veryfast', '-threads', '2', '-profile:v', 'high', '-crf', '22', '-maxrate', `${taxa}k`, '-bufsize', `${taxa * 2}k`, '-g', String(FPS * 3),
    '-video_track_timescale', '30000', '-f', 'mp4', saida], 'pipe');
  ff.stdin.on('error', () => {});
  let morreu = false; ff.fim.then(() => (morreu = true));
  for (let f = de; f < ate && !morreu; f++) {
    const s0 = f / FPS;
    for (const s of scenes) {
      const acaba = s.t0 + s.dur;
      if (!s.ready && s0 >= s.t0 - 0.05 && s0 <= acaba) {
        s.ready = true;
        for (const x of s.photos || []) x.bmp = await loadImage(x.arq);
        p.prepare(s);
        if (s.type !== 'intro' || !arvore) s.bg = await imagem(s.bg, 'image/jpeg');
        for (const c of s.cards || []) c.paper = await imagem(c.paper);
      } else if (s.ready && !s.gone && s0 > acaba) { s.gone = true; p.release(s); }
    }
    p.frame(scenes, s0, total);
    if (!ff.stdin.write(p.cv.data())) await Promise.race([once(ff.stdin, 'drain'), ff.fim]);
    if ((f - de) % 15 === 14) diz({ n: 15 });
  }
  ff.stdin.end();
  if (await ff.fim !== 0) process.exit(3);
}

// ---------- o trabalho todo ----------
async function tudo() {
  const fotos = [];
  for (const f of t.fotos) {
    try { const i = await loadImage(f.arq); if (i.width && i.height) fotos.push({ ...f, aspect: i.width / i.height }); } catch { /* foto estragada ou apagada: fica de fora */ }
  }
  if (!fotos.length) { diz({ erro: 'Nenhuma foto pôde ser aberta.' }); process.exit(2); }
  t.fotos = fotos;
  fs.writeFileSync(base, JSON.stringify(t));
  const { total } = planScenes(fotos, t.fmt, t.pace), quadros = Math.round(total * FPS);
  const arqs = [], temp = [base + '.txt', base + '.som.txt'];
  let feitos = 0, pct = -1;
  try {
    const cods = await Promise.all(Array.from({ length: PARTES }, (_, i) => {
      const de = Math.round((quadros * i) / PARTES), ate = Math.round((quadros * (i + 1)) / PARTES), arq = `${base}.${i}.mp4`;
      arqs.push(arq); temp.push(arq);
      const c = spawn(process.execPath, [fileURLToPath(import.meta.url), base, String(de), String(ate), arq], { stdio: ['ignore', 'pipe', 'inherit'] });
      filhos.add(c);
      c.stdout.on('data', (d) => {
        feitos += (String(d).match(/"n":15/g) || []).length * 15;
        const k = Math.min(98, Math.floor((feitos / quadros) * 99));
        if (k > pct) diz({ pct: (pct = k) });
      });
      return new Promise((r) => { c.on('close', (cod) => { filhos.delete(c); if (cod) matar(); r(cod); }); });
    }));
    if (cods.some((c) => c !== 0)) { diz({ erro: 'Não consegui desenhar o vídeo.' }); process.exitCode = 3; return; }
    // trilha: arquivos prontos em musicas/, em sequência até cobrir o vídeo
    const seg = JSON.parse(fs.readFileSync(path.join(AQUI, 'musicas', 'duracoes.json'), 'utf8'));
    const ordem = ORDEM.includes(t.song) ? [t.song] : ORDEM, lista = [];
    for (let s = 0, i = 0; s < total; i++) { const id = ordem[i % ordem.length]; lista.push(path.join(AQUI, 'musicas', id + '.m4a')); s += seg[id]; }
    const escreve = (arq, l) => fs.writeFileSync(arq, l.map((x) => `file '${x}'`).join('\n'));
    escreve(temp[0], arqs); escreve(temp[1], lista);
    const cod = await ffmpeg(['-f', 'concat', '-safe', '0', '-i', temp[0], '-f', 'concat', '-safe', '0', '-i', temp[1], '-map', '0:v', '-map', '1:a',
      '-c:v', 'copy', '-t', total.toFixed(3), '-af', `afade=t=out:st=${Math.max(0, total - 4).toFixed(2)}:d=4`, '-c:a', 'aac', '-b:a', '160k', '-ar', '44100', '-movflags', '+faststart', '-f', 'mp4', t.saida]).fim;
    if (cod !== 0) { diz({ erro: 'O FFmpeg não conseguiu juntar o vídeo.' }); process.exitCode = 3; return; }
    diz({ pronto: true, seg: Math.round(total), fotos: fotos.length });
  } finally { for (const f of temp) fs.rmSync(f, { force: true }); if (process.exitCode) process.exit(process.exitCode); }
}
