// Backend "servidor": fala com o serviço arvore-natal no minipc via PeerJS (WebRTC).
// O minipc fica conectado ao servidor público de sinalização do PeerJS com um ID fixo
// (SERVER_PEER_ID); o navegador abre um canal de dados direto com ele, de qualquer lugar.
import { SERVER_PEER_ID, ICE_SERVERS, PEERJS_URL } from './config.js';
import { idbGet, idbSet } from './idb.js';

const CHUNK = 12000;           // caracteres por mensagem (o canal aceita até ~16 KB com folga)
const PING_MS = 7000;
const OPEN_TIMEOUT = 15000;

function loadPeerJS() {
  if (window.Peer) return Promise.resolve();
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = PEERJS_URL;
    s.onload = () => res();
    s.onerror = () => rej(new Error('Não consegui carregar o PeerJS'));
    document.head.append(s);
  });
}

export class PeerBackend {
  constructor() {
    this.kind = 'servidor';
    this.open = false;
    this.queue = [];            // mensagens feitas sem conexão (persistidas)
    this.pendingAdds = new Map();
    this.photoParts = new Map();
    this.photoAcks = new Map();
    this.retry = 2000;
    this.everConnected = false;
  }

  async connect(treeId, me, h) {
    this.treeId = treeId; this.me = me; this.h = h;
    this.qKey = `fila:${treeId}`;
    this.queue = (await idbGet(this.qKey)) || [];
    for (const m of this.queue) if (m.t === 'add') this.pendingAdds.set(m.item.id, m.item);
    h.status('connecting');
    try {
      await loadPeerJS();
    } catch (e) {
      h.status('offline');
      throw e;
    }
    this.makePeer();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && !this.open) this.redial(300);
    });
    addEventListener('online', () => this.redial(300));
  }

  makePeer() {
    try { this.peer?.destroy(); } catch {}
    const peer = (this.peer = new window.Peer(undefined, { config: { iceServers: ICE_SERVERS }, debug: 0 }));
    peer.on('open', () => this.dial());
    peer.on('disconnected', () => { if (!peer.destroyed) setTimeout(() => { try { peer.reconnect(); } catch {} }, 1500); });
    peer.on('error', (e) => {
      if (e?.type === 'peer-unavailable') {
        this.h.status('offline');
        this.redial();
      } else if (['network', 'server-error', 'socket-error', 'socket-closed', 'unavailable-id'].includes(e?.type)) {
        this.h.status('offline');
        clearTimeout(this.peerT);
        this.peerT = setTimeout(() => this.makePeer(), Math.min(this.retry *= 1.6, 20000));
      }
    });
  }

  redial(ms) {
    clearTimeout(this.dialT);
    this.dialT = setTimeout(() => {
      if (this.open) return;
      if (!this.peer || this.peer.destroyed || this.peer.disconnected) return this.makePeer();
      this.dial();
    }, ms ?? (this.retry = Math.min(this.retry * 1.5, 20000)));
  }

  dial() {
    if (this.open) return;
    try { this.conn?.close(); } catch {}
    const conn = (this.conn = this.peer.connect(SERVER_PEER_ID, { reliable: true, serialization: 'raw' }));
    const timer = setTimeout(() => { if (!this.open && this.conn === conn) { try { conn.close(); } catch {} this.redial(); } }, OPEN_TIMEOUT);
    conn.on('open', () => {
      clearTimeout(timer);
      this.open = true;
      this.retry = 2000;
      this.rawSend({ t: 'entrar', arvore: this.treeId, id: this.me.id, nome: this.me.name, cor: this.me.color });
      for (const m of this.queue) this.rawSend(m);
      this.queue = [];
      idbSet(this.qKey, []);
      clearInterval(this.pingT);
      this.pingT = setInterval(() => this.rawSend({ t: 'ping' }), PING_MS);
    });
    conn.on('data', (d) => {
      if (d instanceof ArrayBuffer) { this.h.videoBin?.(d); return; }   // pedaço do vídeo
      let m;
      try { m = typeof d === 'string' ? JSON.parse(d) : d; } catch { return; }
      this.onData(m);
    });
    const down = () => {
      clearTimeout(timer);
      if (this.conn !== conn) return;
      const was = this.open;
      this.open = false;
      clearInterval(this.pingT);
      this.h.status('offline');
      this.redial(was ? 1000 : undefined);
    };
    conn.on('close', down);
    conn.on('error', down);
  }

  rawSend(m) {
    try { this.conn.send(JSON.stringify(m)); return true; } catch { return false; }
  }

  send(m) {
    if (this.open && this.rawSend(m)) return;
    this.queue.push(m);
    idbSet(this.qKey, this.queue);
  }

  onData(m) {
    switch (m?.t) {
      case 'estado': {
        this.everConnected = true;
        const items = [...(m.itens || [])];
        const ids = new Set(items.map((i) => i.id));
        for (const it of this.pendingAdds.values()) if (!ids.has(it.id)) items.push(it);
        this.h.snapshot({ meta: m.meta || {}, items });
        this.h.presence(m.presenca || []);
        this.h.status('online');
        break;
      }
      case 'add': this.pendingAdds.delete(m.item?.id); this.h.add(m.item); break;
      case 'upd': this.h.update(m.id, m.patch || {}); break;
      case 'del': this.h.remove(m.id); break;
      case 'meta': this.h.meta(m.meta || {}); break;
      case 'presenca': this.h.presence(m.lista || []); break;
      case 'foto': this.gotPart(m); break;
      case 'foto-ok': this.photoAcks.get(m.id)?.(true); this.photoAcks.delete(m.id); break;
      case 'foto-falta': this.h.photo(m.id, null); break;
      case 'video': case 'video-pedido': case 'video-ini': case 'video-fim': case 'video-falta': this.h.video?.(m); break;
      case 'erro': console.warn('Servidor:', m.texto); break;
    }
  }

  gotPart({ id, i, n, d }) {
    let p = this.photoParts.get(id);
    if (!p) this.photoParts.set(id, (p = { n, parts: new Array(n), got: 0 }));
    if (p.parts[i] == null) { p.parts[i] = d; p.got++; }
    if (p.got === p.n) {
      this.photoParts.delete(id);
      this.h.photo(id, p.parts.join(''));
    }
  }

  add(item) { this.pendingAdds.set(item.id, item); this.send({ t: 'add', item }); }
  update(id, patch) { this.send({ t: 'upd', id, patch }); }
  remove(id) { this.pendingAdds.delete(id); this.send({ t: 'del', id }); }
  setMeta(patch) { this.send({ t: 'meta', patch }); }

  putPhoto(id, data) {
    const n = Math.ceil(data.length / CHUNK);
    for (let i = 0; i < n; i++) this.send({ t: 'foto-enviar', id, i, n, d: data.slice(i * CHUNK, (i + 1) * CHUNK) });
    if (!this.open) return Promise.resolve(false);
    return new Promise((res) => {
      this.photoAcks.set(id, res);
      setTimeout(() => { if (this.photoAcks.has(id)) { this.photoAcks.delete(id); res(false); } }, 20000);
    });
  }

  requestPhoto(id) { this.send({ t: 'foto-pedir', id }); }
}
