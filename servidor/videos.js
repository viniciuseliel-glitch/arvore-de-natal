// Vídeo de Natal: um pedido por vez, montado em segundo plano pelo gerar-video.mjs.
// Cada árvore guarda um vídeo pronto (dados/<arvore>/video.mp4 + video.json); o novo só toma
// o lugar do antigo quando termina. Quem pediu recebe notificação (Web Push), mesmo com o app fechado.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { videoPhotos } from './video-cena.js';

const FMT = new Set(['tv', 'cel']), PACE = new Set(['calmo', 'normal', 'rapido']);
const SONG = new Set(['mix', 'jingle', 'noite', 'deck', 'wish', 'adeste', 'sinos']);
const ID_RE = /^[a-z0-9]{6,40}$/;
const LIMITE_MS = 45 * 60_000;
// só os serviços de notificação dos navegadores (o endereço vem do aparelho de quem pede)
const PUSH_OK = /^https:\/\/(fcm\.googleapis\.com|[a-z0-9.-]+\.push\.services\.mozilla\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com|[a-z0-9.-]*push\.apple\.com)\//;

export function limparInscricao(s) {
  if (!s || typeof s.endpoint !== 'string' || s.endpoint.length > 1000 || !PUSH_OK.test(s.endpoint)) return null;
  const { p256dh, auth } = s.keys || {};
  if (typeof p256dh !== 'string' || typeof auth !== 'string' || p256dh.length > 200 || auth.length > 100) return null;
  return { endpoint: s.endpoint, keys: { p256dh, auth } };
}

export class Videos {
  // gerador: caminho do script; push: { chave, enviar(inscricao, dados) } ou null
  constructor({ arvores, avisar, push = null, gerador, log = () => {} }) {
    Object.assign(this, { arvores, avisar, push, gerador, log });
    this.fila = [];
    this.atual = null;
  }

  arq(a, nome) { return path.join(a.dir, nome); }
  dados(a) {
    if (!a.video) {
      a.video = { pronto: null, pedido: null, erro: null };
      try { Object.assign(a.video, JSON.parse(fs.readFileSync(this.arq(a, 'video.json'), 'utf8'))); } catch {}
      if (a.video.pronto && !fs.existsSync(this.arq(a, 'video.mp4'))) a.video.pronto = null;
    }
    return a.video;
  }
  guardar(a) {
    const f = this.arq(a, 'video.json');
    fs.writeFileSync(f + '.tmp', JSON.stringify(a.video)); fs.renameSync(f + '.tmp', f);
  }

  estado(a) {
    const v = this.dados(a), p = v.pedido;
    return {
      t: 'video', pronto: v.pronto, erro: v.erro, chave: this.push?.chave || null,
      fazendo: p ? { pct: p.pct || 0, por: p.por, fila: this.atual?.a !== a, em: p.em } : null,
    };
  }

  pedir(a, m, quem) {
    const v = this.dados(a), insc = limparInscricao(m.push);
    if (v.pedido) {   // já está fazendo: só entra na lista de quem é avisado
      if (insc && v.pedido.push.length < 30 && !v.pedido.push.some((s) => s.endpoint === insc.endpoint)) { v.pedido.push.push(insc); this.guardar(a); }
      return 'ja';
    }
    if (!videoPhotos(Object.values(a.estado.itens)).length) return 'sem-fotos';
    if (this.fila.length >= 10) return 'cheio';
    v.pedido = {
      fmt: FMT.has(m.fmt) ? m.fmt : 'tv', pace: PACE.has(m.pace) ? m.pace : 'normal', song: SONG.has(m.song) ? m.song : 'mix',
      abertura: ID_RE.test(m.abertura) ? m.abertura : null, por: String(quem || '').slice(0, 24), em: Date.now(), push: insc ? [insc] : [], tentativas: 0, pct: 0,
    };
    v.erro = null;
    this.guardar(a);
    this.fila.push(a);
    this.log(`vídeo pedido por ${v.pedido.por} em "${a.id}"`);
    this.andar();
    if (v.pedido) this.avisar(a, this.estado(a));
    return 'ok';
  }

  // pedidos que ficaram pela metade quando o servidor reiniciou
  retomar(a) {
    const p = this.dados(a).pedido;
    if (!p || this.fila.includes(a) || this.atual?.a === a) return;
    this.fila.push(a); this.andar();
  }

  andar() {
    if (this.atual || !this.fila.length) return;
    const a = this.fila.shift(), p = this.dados(a).pedido;
    if (!p) return this.andar();
    if (++p.tentativas > 2) return this.terminar(a, { erro: 'Não consegui montar o vídeo.' });
    this.guardar(a);
    const fotos = videoPhotos(Object.values(a.estado.itens)).map((i) => ({ arq: this.arvores.arqFoto(a, i.photoId), caption: (i.caption || '').trim(), author: i.author || '' }));
    const job = this.arq(a, 'video-trabalho.json'), novo = this.arq(a, 'video-novo.mp4');
    fs.writeFileSync(job, JSON.stringify({ fmt: p.fmt, pace: p.pace, song: p.song, titulo: a.estado.meta.title || 'Nosso Natal', abertura: p.abertura && this.arvores.arqFoto(a, p.abertura), fotos, saida: novo }));
    // prioridade baixa: o minipc continua atendendo todo o resto
    const node = [process.execPath, this.gerador, job];
    const f = process.platform === 'win32' ? spawn(node[0], node.slice(1), { stdio: ['ignore', 'pipe', 'pipe'] }) : spawn('nice', ['-n', '15', ...node], { stdio: ['ignore', 'pipe', 'pipe'] });
    this.atual = { a, f };
    let res = {}, resto = '', err = '';
    f.stdout.on('data', (d) => {
      const l = (resto + d).split('\n'); resto = l.pop();
      for (const x of l) {
        let o; try { o = JSON.parse(x); } catch { continue; }
        if (o.pct != null) { const antes = p.pct; p.pct = o.pct; if (Math.floor(antes / 2) !== Math.floor(o.pct / 2)) this.avisar(a, this.estado(a)); } else res = { ...res, ...o };
      }
    });
    f.stderr.on('data', (d) => { err = (err + d).slice(-600); });
    const corta = setTimeout(() => f.kill('SIGTERM'), LIMITE_MS);
    let feito = false;
    const fim = (cod) => {
      if (feito) return; feito = true;
      clearTimeout(corta);
      this.atual = null;
      if (this.parando) return;
      fs.rmSync(job, { force: true });
      if (cod === 0 && res.pronto && fs.existsSync(novo)) {
        const bytes = fs.statSync(novo).size;
        fs.renameSync(novo, this.arq(a, 'video.mp4'));
        this.terminar(a, { pronto: { id: Date.now().toString(36), em: Date.now(), seg: res.seg, fotos: res.fotos, bytes, por: p.por, fmt: p.fmt } });
      } else {
        this.log(`vídeo de "${a.id}" falhou (${cod}):`, res.erro || err.trim());
        fs.rmSync(novo, { force: true });
        this.terminar(a, { erro: res.erro || 'Não consegui montar o vídeo.' });
      }
    };
    f.on('close', fim); f.on('error', () => fim(-1));
  }

  terminar(a, { pronto, erro }) {
    const v = this.dados(a), p = v.pedido;
    if (pronto) { v.pronto = pronto; this.log(`vídeo de "${a.id}" pronto: ${pronto.fotos} fotos, ${pronto.seg} s, ${Math.round(pronto.bytes / 1e6)} MB, levou ${Math.round((Date.now() - p.em) / 1000)} s`); }
    v.erro = erro || null; v.pedido = null;
    this.guardar(a);
    this.avisar(a, { ...this.estado(a), agora: pronto ? 'pronto' : 'erro' });
    const aviso = pronto
      ? { titulo: '🎬 O vídeo de Natal ficou pronto!', texto: `${pronto.fotos} fotos com música. Toque para baixar.`, arvore: a.id }
      : { titulo: '🎬 O vídeo de Natal não saiu', texto: `${erro} Toque para tentar de novo.`, arvore: a.id };
    for (const s of p?.push || []) this.push?.enviar(s, aviso);
    setImmediate(() => this.andar());
  }

  // reiniciar o serviço não conta como tentativa que falhou
  desligar() {
    this.parando = true;
    if (!this.atual) return;
    const p = this.dados(this.atual.a).pedido;
    if (p) { p.tentativas--; this.guardar(this.atual.a); }
    try { this.atual.f.kill('SIGTERM'); } catch {}
  }

  // manda o arquivo em pedaços binários, no ritmo da conexão; `de` permite continuar de onde parou
  baixar(a, cliente, m) {
    const v = this.dados(a).pronto;
    cliente.parar?.();
    if (!v || (m.id && m.id !== v.id)) return cliente.enviar({ t: 'video-falta' });
    const de = Number.isInteger(m.de) && m.de > 0 && m.de < v.bytes ? m.de : 0;
    let fd;
    try { fd = fs.openSync(this.arq(a, 'video.mp4'), 'r'); } catch { return cliente.enviar({ t: 'video-falta' }); }
    let pos = de, timer = null, aberto = true;
    const parar = () => { if (!aberto) return; aberto = false; clearTimeout(timer); fs.closeSync(fd); if (cliente.parar === parar) cliente.parar = null; };
    cliente.parar = parar;
    cliente.enviar({ t: 'video-ini', id: v.id, bytes: v.bytes, de });
    const buf = Buffer.alloc(16000);
    const passo = () => {
      if (!aberto) return;
      if (!cliente.aberto) return parar();
      for (let i = 0; i < 64 && cliente.pendente() < 1_000_000; i++) {
        const n = fs.readSync(fd, buf, 0, buf.length, pos);
        if (!n) { cliente.enviar({ t: 'video-fim', id: v.id }); return parar(); }
        if (!cliente.enviarBin(Buffer.from(buf.subarray(0, n)))) return parar();
        pos += n;
      }
      timer = setTimeout(passo, 8);
    };
    passo();
  }
}
