// Estado da árvore. A interface só fala com o store; o store fala com o backend
// (servidor no minipc via PeerJS, ou modo local) e emite eventos:
//   reset, item-added, item-removed, item-updated, meta, presence, status, video, video-bin
import { idbGet, idbSet } from './idb.js';

export const DEFAULT_META = { title: 'Nossa Árvore de Natal', topper: 'dourada' };
const KINDS = new Set(['ornament', 'photo', 'gift', 'note', 'mural']);

export function newId() {
  const a = new Uint8Array(9);
  crypto.getRandomValues(a);
  return Date.now().toString(36) + Array.from(a, (b) => (b % 36).toString(36)).join('');
}

const round = (v) => Math.round(v * 10000) / 10000;

export class Store extends EventTarget {
  constructor({ backend, treeId, me }) {
    super();
    this.backend = backend;
    this.treeId = treeId;
    this.me = me;
    this.items = new Map();
    this.meta = { ...DEFAULT_META };
    this.presence = [];
    this.status = 'connecting';
    this.video = null;          // situação do vídeo de Natal no servidor (pronto, fazendo, chave)
    this.photoCache = new Map();
    this.photoWaiters = new Map();
    this.undoStack = [];
  }

  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }

  async start() {
    // Mostra na hora o último estado conhecido (cache), depois o backend confirma.
    const cache = await idbGet(`cache:${this.treeId}`);
    if (cache?.items) this._snapshot(cache, true);
    await this.backend.connect(this.treeId, this.me, {
      snapshot: (s) => this._snapshot(s, false),
      add: (it) => this._add(it, true),
      update: (id, patch) => this._update(id, patch, true),
      remove: (id) => this._remove(id, true),
      meta: (m) => { this.meta = { ...DEFAULT_META, ...m }; this.emit('meta', this.meta); this._saveCache(); },
      presence: (list) => { this.presence = list; this.emit('presence', list); },
      status: (s) => { this.status = s; this.emit('status', s); },
      photo: (id, data) => this._gotPhoto(id, data),
      video: (m) => { if (m.t === 'video') this.video = m; this.emit('video', m); },
      videoBin: (buf) => this.emit('video-bin', buf),
    });
  }

  _snapshot({ meta, items }, fromCache) {
    this.meta = { ...DEFAULT_META, ...(meta || {}) };
    this.items = new Map((items || []).filter(valid).map((it) => [it.id, it]));
    this.emit('reset', { items: [...this.items.values()], meta: this.meta, fromCache });
    this.emit('meta', this.meta);
    if (!fromCache) this._saveCache();
  }

  _saveCache() {
    clearTimeout(this._cacheT);
    this._cacheT = setTimeout(() => idbSet(`cache:${this.treeId}`, { meta: this.meta, items: [...this.items.values()] }), 600);
  }

  _add(item, remote) {
    if (!valid(item) || this.items.has(item.id)) return;
    this.items.set(item.id, item);
    this.emit('item-added', { item, remote: remote && item.authorId !== this.me.id });
    this._saveCache();
  }
  _update(id, patch, remote) {
    const it = this.items.get(id);
    if (!it) return;
    Object.assign(it, patch);
    this.emit('item-updated', { item: it, patch, remote });
    this._saveCache();
  }
  _remove(id, remote) {
    const it = this.items.get(id);
    if (!it) return;
    this.items.delete(id);
    this.emit('item-removed', { item: it, remote });
    this._saveCache();
  }

  // ---------- ações do usuário ----------
  addItem(data) {
    const item = {
      ...data,
      id: newId(),
      author: this.me.name,
      authorId: this.me.id,
      at: Date.now(),
    };
    if (item.p) item.p = item.p.map(round);
    if (typeof item.ry === 'number') item.ry = round(item.ry);
    this._add(item, false);
    this.backend.add(item);
    this.undoStack.push({ op: 'add', id: item.id });
    if (this.undoStack.length > 50) this.undoStack.shift();
    return item;
  }

  removeItem(id, { undoable = true } = {}) {
    const it = this.items.get(id);
    if (!it) return;
    this._remove(id, false);
    this.backend.remove(id);
    if (undoable) this.undoStack.push({ op: 'remove', item: { ...it } });
  }

  updateItem(id, patch) {
    this._update(id, patch, false);
    this.backend.update(id, patch);
  }

  undo() {
    const u = this.undoStack.pop();
    if (!u) return null;
    if (u.op === 'add') {
      const it = this.items.get(u.id);
      this.removeItem(u.id, { undoable: false });
      return it ? { text: 'Enfeite retirado' } : null;
    }
    if (u.op === 'remove') {
      this._add(u.item, false);
      this.backend.add(u.item);
      return { text: 'Enfeite devolvido à árvore' };
    }
    return null;
  }

  setMeta(patch) {
    this.meta = { ...this.meta, ...patch };
    this.emit('meta', this.meta);
    this.backend.setMeta(patch);
    this._saveCache();
  }

  // ---------- fotos ----------
  async addPhoto(id, dataUrl) {
    this.photoCache.set(id, dataUrl);
    idbSet(`foto:${id}`, dataUrl);
    return this.backend.putPhoto(id, dataUrl);
  }

  async getPhoto(id) {
    if (this.photoCache.has(id)) return this.photoCache.get(id);
    const cached = await idbGet(`foto:${id}`);
    if (cached) { this.photoCache.set(id, cached); return cached; }
    if (this.photoWaiters.has(id)) return this.photoWaiters.get(id).promise;
    let resolve;
    const promise = new Promise((r) => (resolve = r));
    this.photoWaiters.set(id, { promise, resolve });
    this.backend.requestPhoto(id);
    return promise;
  }

  _gotPhoto(id, data) {
    if (!data) return;
    this.photoCache.set(id, data);
    idbSet(`foto:${id}`, data);
    const w = this.photoWaiters.get(id);
    if (w) { this.photoWaiters.delete(id); w.resolve(data); }
  }

  counts() {
    const c = { ornament: 0, photo: 0, gift: 0, note: 0, mural: 0 };
    for (const it of this.items.values()) c[it.kind] = (c[it.kind] || 0) + 1;
    return c;
  }
}

function valid(it) {
  return it && typeof it.id === 'string' && KINDS.has(it.kind) && Array.isArray(it.p) && it.p.length === 3 && it.p.every(Number.isFinite);
}
