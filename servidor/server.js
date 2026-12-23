// Servidor da Árvore de Natal: roda no minipc e recebe a família de qualquer lugar via PeerJS.
// Guarda enfeites, presentes, recados e fotos em disco (dados/<arvore>/), com backup diário.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ServidorPeer } from './rede.js';
import { Arvores } from './arvores.js';
import { Videos } from './videos.js';
import { criarAvisos } from './avisos.js';

const PEER_ID = process.env.PEER_ID || 'arvore-natal-srv-q4m8xz';
const PASTA = process.env.ARVORE_DADOS || path.join(path.dirname(fileURLToPath(import.meta.url)), 'dados');
const CHUNK = 12000;
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

const arvores = new Arvores(PASTA, { log });
const videos = new Videos({
  arvores, log,
  push: await criarAvisos(PASTA, log),
  gerador: path.join(path.dirname(fileURLToPath(import.meta.url)), 'gerar-video.mjs'),
  avisar: (a, msg) => espalhar(a, msg),
});

function espalhar(a, msg, exceto) {
  for (const c of a.clientes) if (c !== exceto) c.enviar(msg);
}

function enviarFoto(cliente, a, id) {
  const data = arvores.lerFoto(a, id);
  if (!data) return cliente.enviar({ t: 'foto-falta', id });
  const n = Math.ceil(data.length / CHUNK);
  for (let i = 0; i < n; i++) cliente.enviar({ t: 'foto', id, i, n, d: data.slice(i * CHUNK, (i + 1) * CHUNK) });
}

new ServidorPeer(PEER_ID, {
  maxConexoes: 200,
  onConexao(cliente) {
    let a = null;
    let visto = Date.now();
    const uploads = new Map(); // fotos chegando em pedaços
    let ops = [];             // limite de ações por cliente
    const vigia = setInterval(() => { if (Date.now() - visto > 25000) cliente.fechar(); }, 5000);

    const devagar = () => {
      const agora = Date.now();
      ops = ops.filter((t) => agora - t < 10000);
      ops.push(agora);
      return ops.length > 60;
    };

    cliente.onMensagem = (m) => {
      visto = Date.now();
      if (!m || typeof m.t !== 'string') return;
      if (m.t === 'ping') return cliente.enviar({ t: 'pong' });

      if (m.t === 'entrar') {
        if (a) return;
        a = arvores.abrir(String(m.arvore || '').toLowerCase());
        if (!a) { cliente.enviar({ t: 'erro', texto: 'Árvore inválida.' }); return cliente.fechar(); }
        cliente.quem = {
          id: String(m.id || '').slice(0, 40),
          name: String(m.nome || 'Visitante').slice(0, 24),
          color: /^#[0-9a-f]{6}$/i.test(m.cor) ? m.cor : '#888888',
        };
        a.clientes.add(cliente);
        cliente.enviar(arvores.snapshot(a));
        cliente.enviar(videos.estado(a));
        espalhar(a, { t: 'presenca', lista: arvores.presenca(a) }, cliente);
        log(`+ ${cliente.quem.name} na árvore "${a.id}" (${a.clientes.size} online)`);
        return;
      }
      if (!a) return;

      if (m.t === 'foto-pedir') return enviarFoto(cliente, a, String(m.id || ''));

      if (m.t === 'foto-enviar') {
        const id = String(m.id || '');
        const n = m.n | 0, i = m.i | 0;
        if (n < 1 || n > 80 || i < 0 || i >= n || typeof m.d !== 'string') return;
        let up = uploads.get(id);
        if (!up) { if (uploads.size > 5) return; uploads.set(id, (up = { n, partes: new Array(n), got: 0, t: Date.now() })); }
        if (up.partes[i] == null) { up.partes[i] = m.d; up.got++; }
        if (up.got === up.n) {
          uploads.delete(id);
          const ok = arvores.gravarFoto(a, id, up.partes.join(''));
          cliente.enviar(ok ? { t: 'foto-ok', id } : { t: 'erro', texto: 'Foto recusada.' });
          if (ok) log(`  foto ${id} de ${cliente.quem.name}`);
        }
        return;
      }

      if (m.t === 'video-parar') return cliente.parar?.();

      if (devagar()) return cliente.enviar({ t: 'erro', texto: 'Calma! Muitas ações seguidas.' });
      if (m.t === 'video-baixar') return videos.baixar(a, cliente, m);
      if (m.t === 'video-pedir') return cliente.enviar({ t: 'video-pedido', r: videos.pedir(a, m, cliente.quem.name) });
      let saida = null;
      if (m.t === 'add') {
        const item = m.item && { ...m.item, author: m.item.author || cliente.quem.name, authorId: m.item.authorId || cliente.quem.id };
        saida = arvores.add(a, item);
      } else if (m.t === 'upd') saida = arvores.upd(a, String(m.id || ''), m.patch);
      else if (m.t === 'del') {
        const it = a.estado.itens[m.id];
        saida = arvores.del(a, String(m.id || ''));
        // a foto de um item tirado fica guardada mais um dia (permite desfazer)
        if (saida && it?.photoId) { try { const f = arvores.arqFoto(a, it.photoId); const t = new Date(); fs.utimesSync(f, t, t); } catch {} }
      } else if (m.t === 'meta') saida = arvores.meta(a, m.patch);
      if (saida) espalhar(a, saida); // inclusive para quem mandou (confirma)
    };

    cliente.onFechar = () => {
      clearInterval(vigia);
      cliente.parar?.();
      if (!a) return;
      a.clientes.delete(cliente);
      espalhar(a, { t: 'presenca', lista: arvores.presenca(a) });
      log(`- ${cliente.quem?.name} saiu de "${a.id}" (${a.clientes.size} online)`);
    };
  },
});

// vídeos pedidos antes de um reinício continuam
for (const id of fs.readdirSync(PASTA)) { const a = arvores.abrir(id); if (a) videos.retomar(a); }

// faxina de fotos não usadas, 1x por hora
setInterval(() => {
  try {
    for (const id of fs.readdirSync(PASTA)) {
      const a = arvores.abrir(id);
      if (a) { const n = arvores.limparFotos(a); if (n) log(`faxina: ${n} foto(s) sem uso apagada(s) em "${id}"`); }
    }
  } catch (e) { log('faxina falhou:', e.message); }
}, 3600_000);

log(`Árvore de Natal pronta. Dados em ${PASTA}`);
process.on('uncaughtException', (e) => log('erro não tratado:', e));
function desligar() { videos.desligar(); arvores.salvarTudo(); process.exit(0); }
process.on('SIGTERM', desligar);
process.on('SIGINT', desligar);
