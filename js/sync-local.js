// Modo local: guarda no próprio navegador e sincroniza entre abas (BroadcastChannel).
// Usado em desenvolvimento (?local=1) ou quando o servidor do minipc não responde.
import { idbGet, idbSet } from './idb.js';

export class LocalBackend {
  constructor() { this.kind = 'local'; }

  async connect(treeId, me, h) {
    this.treeId = treeId; this.me = me; this.h = h;
    this.key = `local:${treeId}`;
    this.state = (await idbGet(this.key)) || { meta: {}, items: [] };
    this.peers = new Map();
    this.ch = 'BroadcastChannel' in window ? new BroadcastChannel(`arvore-${treeId}`) : null;
    if (this.ch) this.ch.onmessage = (e) => this.onMsg(e.data);
    h.status('local');
    h.snapshot(this.state);
    this.beat();
    this.hb = setInterval(() => this.beat(), 4000);
    addEventListener('pagehide', () => this.post({ op: 'bye', id: me.id }));
  }

  post(m) { this.ch?.postMessage(m); }
  save() { idbSet(this.key, this.state); }

  beat() {
    this.post({ op: 'hi', who: { id: this.me.id, name: this.me.name, color: this.me.color } });
    const now = Date.now();
    for (const [id, p] of this.peers) if (now - p.t > 10000) this.peers.delete(id);
    this.h.presence([{ id: this.me.id, name: this.me.name, color: this.me.color }, ...[...this.peers.values()].map((p) => p.who)]);
  }

  onMsg(m) {
    if (!m || !m.op) return;
    if (m.op === 'hi') { this.peers.set(m.who.id, { who: m.who, t: Date.now() }); return; }
    if (m.op === 'bye') { this.peers.delete(m.id); return; }
    // outra aba já salvou; aqui só refletimos
    if (m.op === 'add') { this.state.items.push(m.item); this.h.add(m.item); }
    if (m.op === 'update') { const it = this.state.items.find((i) => i.id === m.id); if (it) Object.assign(it, m.patch); this.h.update(m.id, m.patch); }
    if (m.op === 'remove') { this.state.items = this.state.items.filter((i) => i.id !== m.id); this.h.remove(m.id); }
    if (m.op === 'meta') { Object.assign(this.state.meta, m.patch); this.h.meta(this.state.meta); }
  }

  add(item) { this.state.items = this.state.items.filter((i) => i.id !== item.id); this.state.items.push(item); this.save(); this.post({ op: 'add', item }); }
  update(id, patch) { const it = this.state.items.find((i) => i.id === id); if (it) Object.assign(it, patch); this.save(); this.post({ op: 'update', id, patch }); }
  remove(id) { this.state.items = this.state.items.filter((i) => i.id !== id); this.save(); this.post({ op: 'remove', id }); }
  setMeta(patch) { Object.assign(this.state.meta, patch); this.save(); this.post({ op: 'meta', patch }); }
  async putPhoto(id, data) { await idbSet(`foto:${id}`, data); }
  async requestPhoto(id) { const d = await idbGet(`foto:${id}`); if (d) this.h.photo(id, d); }
}
