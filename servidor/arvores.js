// Lógica das árvores (sem rede): estado, validação, fotos em disco, presença, backup.
// O server.js liga isto ao PeerJS; os testes usam direto.
import fs from 'node:fs';
import path from 'node:path';

const KINDS = new Set(['ornament', 'photo', 'gift', 'note', 'mural']);
const ID_RE = /^[a-z0-9]{6,40}$/;
const TREE_RE = /^[a-z0-9-]{1,32}$/;
const MAX_ITENS = 1500;
const MAX_ARVORES = 60;
const MAX_FOTO = 900_000; // caracteres do dataURL (~650 KB de JPEG)
const STR = { type: 24, color: 24, finish: 16, size: 2, msg: 400, caption: 40, to: 24, from: 24, paper: 16, ribbon: 16, author: 24, authorId: 40, photoId: 40, card: 16 };

const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : undefined);
const num = (v, lo, hi) => (Number.isFinite(v) && v >= lo && v <= hi ? Math.round(v * 10000) / 10000 : undefined);

// Aceita só os campos conhecidos, com tamanho e faixa limitados.
export function limparItem(it) {
  if (!it || typeof it !== 'object') return null;
  if (typeof it.id !== 'string' || !ID_RE.test(it.id)) return null;
  if (!KINDS.has(it.kind)) return null;
  if (!Array.isArray(it.p) || it.p.length !== 3) return null;
  const p = [num(it.p[0], -3, 3), num(it.p[1], -0.5, 3.5), num(it.p[2], -3, 3)];
  if (p.some((v) => v === undefined)) return null;
  const out = { id: it.id, kind: it.kind, p };
  const ry = num(it.ry, -20, 20);
  if (ry !== undefined) out.ry = ry;
  const aspect = num(it.aspect, 0.1, 10);
  if (aspect !== undefined) out.aspect = aspect;
  for (const [k, n] of Object.entries(STR)) {
    const v = str(it[k], n);
    if (v !== undefined && v !== '') out[k] = v;
  }
  if (out.photoId && !ID_RE.test(out.photoId)) delete out.photoId;
  if (out.kind === 'photo' && !out.photoId) return null;
  // no mural/telão da festa: foto, ou recado só de texto (com cartão de fundo)
  if (out.kind === 'mural' && !out.photoId && !out.msg) return null;
  out.at = num(it.at, 0, 4e12) ?? Date.now();
  return out;
}

export function limparMeta(m) {
  const out = {};
  const t = str(m?.title, 40);
  if (t && t.trim()) out.title = t.trim();
  const tp = str(m?.topper, 16);
  if (tp && ['dourada', 'prateada', 'vermelha', 'cometa'].includes(tp)) out.topper = tp;
  return out;
}

export class Arvores {
  constructor(pasta, { log = () => {} } = {}) {
    this.pasta = pasta;
    this.log = log;
    this.arvores = new Map();
    fs.mkdirSync(pasta, { recursive: true });
  }

  idValido(id) { return typeof id === 'string' && TREE_RE.test(id); }

  abrir(id) {
    if (!this.idValido(id)) return null;
    let a = this.arvores.get(id);
    if (a) return a;
    const dir = path.join(this.pasta, id);
    const arq = path.join(dir, 'estado.json');
    let estado = { meta: {}, itens: {} };
    if (fs.existsSync(arq)) {
      try { estado = JSON.parse(fs.readFileSync(arq, 'utf8')); } catch (e) { this.log(`estado de ${id} ilegível, começando vazio:`, e.message); }
    } else {
      const total = fs.readdirSync(this.pasta).length;
      if (total >= MAX_ARVORES) return null;
    }
    a = { id, dir, arq, estado, clientes: new Set(), salvarT: null };
    fs.mkdirSync(path.join(dir, 'fotos'), { recursive: true });
    this.arvores.set(id, a);
    return a;
  }

  salvar(a, agora = false) {
    clearTimeout(a.salvarT);
    const fazer = () => {
      const tmp = a.arq + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(a.estado));
      fs.renameSync(tmp, a.arq);
      // backup do dia (guarda 10 dias)
      const dia = new Date().toISOString().slice(0, 10);
      const bk = path.join(a.dir, `backup-${dia}.json`);
      if (!fs.existsSync(bk)) {
        fs.copyFileSync(a.arq, bk);
        const velhos = fs.readdirSync(a.dir).filter((f) => f.startsWith('backup-')).sort().slice(0, -10);
        for (const f of velhos) fs.rmSync(path.join(a.dir, f), { force: true });
      }
    };
    if (agora) return fazer();
    a.salvarT = setTimeout(() => { try { fazer(); } catch (e) { this.log('erro ao salvar', a.id, e.message); } }, 400);
  }

  salvarTudo() { for (const a of this.arvores.values()) { try { this.salvar(a, true); } catch {} } }

  snapshot(a) {
    return { t: 'estado', meta: a.estado.meta, itens: Object.values(a.estado.itens), presenca: this.presenca(a) };
  }

  presenca(a) {
    const vistos = new Map();
    for (const c of a.clientes) if (c.quem && !vistos.has(c.quem.id)) vistos.set(c.quem.id, c.quem);
    return [...vistos.values()];
  }

  // ---- operações; devolvem a mensagem a espalhar (ou null) ----
  add(a, item) {
    const it = limparItem(item);
    if (!it) return null;
    if (!a.estado.itens[it.id] && Object.keys(a.estado.itens).length >= MAX_ITENS) return null;
    a.estado.itens[it.id] = it;
    this.salvar(a);
    return { t: 'add', item: it };
  }

  upd(a, id, patch) {
    const it = a.estado.itens[id];
    if (!it || !patch || typeof patch !== 'object') return null;
    const novo = limparItem({ ...it, ...patch, id: it.id, kind: it.kind });
    if (!novo) return null;
    const mudou = {};
    for (const k of Object.keys(patch)) if (k in novo) mudou[k] = novo[k];
    a.estado.itens[id] = novo;
    this.salvar(a);
    return { t: 'upd', id, patch: mudou };
  }

  del(a, id) {
    if (typeof id !== 'string' || !a.estado.itens[id]) return null;
    delete a.estado.itens[id];
    this.salvar(a);
    return { t: 'del', id };
  }

  meta(a, patch) {
    const m = limparMeta(patch);
    if (!Object.keys(m).length) return null;
    a.estado.meta = { ...a.estado.meta, ...m };
    this.salvar(a);
    return { t: 'meta', meta: a.estado.meta };
  }

  // ---- fotos (JPEG em disco) ----
  arqFoto(a, id) { return path.join(a.dir, 'fotos', `${id}.jpg`); }

  gravarFoto(a, id, dataUrl) {
    if (!ID_RE.test(id) || typeof dataUrl !== 'string' || dataUrl.length > MAX_FOTO) return false;
    const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!m) return false;
    const buf = Buffer.from(m[1], 'base64');
    if (buf[0] !== 0xff || buf[1] !== 0xd8) return false; // não é JPEG
    fs.writeFileSync(this.arqFoto(a, id), buf);
    return true;
  }

  lerFoto(a, id) {
    if (!ID_RE.test(id)) return null;
    try { return 'data:image/jpeg;base64,' + fs.readFileSync(this.arqFoto(a, id)).toString('base64'); } catch { return null; }
  }

  // apaga fotos que não estão em nenhum item há mais de 1 dia (ex.: foto enviada e não pendurada)
  limparFotos(a, idadeMs = 86400000) {
    const usadas = new Set(Object.values(a.estado.itens).map((i) => i.photoId).filter(Boolean));
    const dir = path.join(a.dir, 'fotos');
    let n = 0;
    for (const f of fs.readdirSync(dir)) {
      const id = f.replace(/\.jpg$/, '');
      if (usadas.has(id)) continue;
      const st = fs.statSync(path.join(dir, f));
      if (Date.now() - st.mtimeMs > idadeMs) { fs.rmSync(path.join(dir, f), { force: true }); n++; }
    }
    return n;
  }
}
