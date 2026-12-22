// Telão leve para a TV (tv.html): sem 3D. Mostra as fotos, os presentes e os recados da árvore
// em apresentação, e quando alguém posta algo novo aparece na hora, com aviso, para quem está assistindo.
import { Store, newId } from './store.js';
import { PeerBackend } from './sync-peer.js';
import { LocalBackend } from './sync-local.js';
import { DEFAULT_TREE } from './config.js';
import { gerarQrSvg } from './qr.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const params = new URLSearchParams(location.search);
const treeId = (params.get('arvore') || DEFAULT_TREE).toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 32) || DEFAULT_TREE;

let me = JSON.parse(localStorage.getItem('arvore:eu-tv') || 'null');
if (!me?.id) me = { id: newId() };
Object.assign(me, { name: '📺 TV', color: '#2f6fd6' });
localStorage.setItem('arvore:eu-tv', JSON.stringify(me));

const store = new Store({ backend: params.has('local') ? new LocalBackend() : new PeerBackend(), treeId, me });
window.__tv = { store };

// ---------- cenário (neve e pisca-pisca em CSS, levinho: 16 flocos e 2 grupos de lâmpadas) ----------
{
  let h = '';
  for (let i = 0; i < 16; i++) {
    const size = 3 + Math.random() * 6;
    h += `<i style="left:${(Math.random() * 100).toFixed(1)}%;width:${size.toFixed(1)}px;height:${size.toFixed(1)}px;animation-duration:${(10 + Math.random() * 12).toFixed(1)}s;animation-delay:-${(Math.random() * 22).toFixed(1)}s;opacity:${(0.4 + Math.random() * 0.5).toFixed(2)}"></i>`;
  }
  $('#snow').innerHTML = h;
  const cols = ['#ff4d5e', '#ffd34d', '#4dff88', '#4db8ff', '#ff8af0', '#ffb04d'];
  const row = (cls, even) => {
    let h = '';
    for (let i = 0; i < 20; i++) h += `<b class="${(i % 2 === 0) === even ? '' : 'off'}" style="--c:${cols[i % cols.length]};top:${(Math.sin((i / 19) * Math.PI * 4) * 10 + 12).toFixed(1)}px"></b>`;
    return `<div class="row ${cls}">${h}</div>`;
  };
  $('#garland').innerHTML = row('a', true) + row('b', false);
}

// ---------- topo ----------
function countdownText() {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let xmas = new Date(now.getFullYear(), 11, 25);
  if (today > xmas) {
    if (now.getMonth() === 11) return '🎆 Feliz Ano Novo chegando! 🎆';
    xmas = new Date(now.getFullYear() + 1, 11, 25);
  }
  const d = Math.round((xmas - today) / 86400000);
  if (d === 0) return '🎄 Feliz Natal! 🎄';
  if (d === 1) return '✨ Amanhã é Natal! ✨';
  return `✨ Faltam ${d} dias para o Natal ✨`;
}
const initials = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map((p) => [...p][0] || '').join('').toUpperCase();

function counts() {
  const c = { photos: 0, msgs: 0, gift: 0, ornament: 0 };
  for (const it of store.items.values()) {
    if (isPhoto(it)) c.photos++;
    else if (isCard(it) || it.kind === 'note') c.msgs++;
    else if (it.kind === 'gift') c.gift++;
    else if (it.kind === 'ornament') c.ornament++;
  }
  return c;
}

function renderTop() {
  $('#title').textContent = store.meta?.title || 'Nossa Árvore de Natal';
  document.title = `${$('#title').textContent} — TV`;
  $('#countdown').textContent = countdownText();
  const c = counts();
  $('#counts').innerHTML = `<span>📷 ${c.photos}</span><span>💌 ${c.msgs}</span><span>🎁 ${c.gift}</span><span>🎄 ${c.ornament}</span>`;
  const seen = new Set();
  const people = (store.presence || []).filter((p) => p?.id && !seen.has(p.id) && seen.add(p.id) && !String(p.name || '').startsWith('📺'));
  $('#people').innerHTML = people.length
    ? people.slice(0, 7).map((p) => `<span class="av" style="background:${esc(p.color || '#2f6fd6')}">${esc(initials(p.name))}</span>`).join('') +
      `<span class="ptxt">${people.length === 1 ? `${esc(people[0].name)} está enfeitando agora` : `${people.length} pessoas enfeitando agora`}</span>`
    : '';
}
setInterval(() => ($('#countdown').textContent = countdownText()), 60000);

// QR para quem está na sala entrar pelo celular
// leva para a página levinha de mandar foto/recado (não abre a árvore 3D)
const joinUrl = (() => { const u = new URL('festa.html', location.href); if (treeId !== DEFAULT_TREE) u.search = `?arvore=${treeId}`; return u.href; })();
try { $('#qr').innerHTML = gerarQrSvg(joinUrl, { margem: 2 }); } catch {}

// ---------- slides ----------
const PAPER_CSS = {
  listras: 'repeating-linear-gradient(45deg,#b3121f 0 22px,#f4efe4 22px 44px)',
  bolinhas: 'radial-gradient(circle at 25% 25%,#f6e7c1 0 9px,transparent 10px) 0 0/44px 44px,radial-gradient(circle at 75% 75%,#f6e7c1 0 9px,transparent 10px) 0 0/44px 44px,#14603a',
  estrelas: 'radial-gradient(circle,#e8c26e 0 5px,transparent 6px) 0 0/38px 38px,radial-gradient(circle,#e8c26e 0 3px,transparent 4px) 19px 19px/38px 38px,#16306e',
  xadrez: 'repeating-linear-gradient(0deg,rgba(29,77,47,.75) 0 20px,transparent 20px 40px),repeating-linear-gradient(90deg,rgba(29,77,47,.75) 0 20px,transparent 20px 40px),#8a1426',
  dourado: 'linear-gradient(135deg,#9c7228,#f3d488 35%,#c9973c 55%,#f3d488 80%,#9c7228)',
  kraft: 'repeating-linear-gradient(90deg,rgba(0,0,0,.05) 0 2px,transparent 2px 9px),#a77b4f',
};
const RIBBON = { vermelho: '#c41a2a', dourado: '#d4a238', prata: '#c9ccd3', verde: '#178041', branco: '#f2f2ee', azul: '#1b4fb3' };
const timeAgo = (at) => {
  if (!at) return '';
  const m = Math.round((Date.now() - at) / 60000);
  if (m < 1) return 'agora mesmo';
  if (m < 60) return `há ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'ontem' : `há ${d} dias`;
};
const isPhoto = (it) => (it.kind === 'photo' || it.kind === 'mural') && it.photoId;
const isCard = (it) => it.kind === 'mural' && !it.photoId && it.msg; // recado mandado na festa
const showable = (it) => isPhoto(it) || isCard(it) || it.kind === 'gift' || it.kind === 'note';

function playlist() {
  return [...store.items.values()].filter(showable).sort((a, b) => (b.at || 0) - (a.at || 0));
}

// ---------- fotos: uma grande, ou 2-3 lado a lado quando são em pé/quadradas ----------
const NARROW = 1.05; // foto em pé ou quadrada (sozinha sobraria muito espaço dos lados)
const MIN_GROUP_H = 52; // não junta se cada foto ficar menor que isso (% da altura da tela)
async function loadPhoto(it, wait = 9000) {
  const src = await Promise.race([store.getPhoto(it.photoId), new Promise((r) => setTimeout(() => r(null), wait))]);
  if (!src) return null;
  // decodifica a foto antes de trocar o slide (evita engasgo na troca)
  const im = new Image();
  im.src = src;
  try { await im.decode(); } catch { await new Promise((r) => { im.onload = im.onerror = r; if (im.complete) r(); }); }
  const a = im.naturalWidth && im.naturalHeight ? im.naturalWidth / im.naturalHeight : it.aspect || 1.33;
  return { it, src, a };
}
// altura (vh) de cada foto: até 71% da altura e, juntas, até 74-78% da largura (o QR do canto fica livre)
function photoH(group) {
  const S = innerWidth / innerHeight, n = group.length;
  const sumA = group.reduce((t, g) => t + g.a, 0);
  return Math.max(30, Math.min(71, ((n === 1 ? 74 : 78) * S - 3 * (n - 1) - 2.4 * n) / sumA));
}
function photosHtml(group, fresh) {
  const H = photoH(group);
  return `<div class="photo-area${group.length > 1 ? ' multi' : ''}">${group.map(({ it, src, a }) => {
    const who = esc(it.author || 'alguém'), when = esc(timeAgo(it.at));
    const tilt = (Math.random() * 3 - 1.5).toFixed(1);
    return `<figure class="polaroid" style="--r:${tilt}deg">${fresh ? '<div class="fresh">✨ Novo!</div>' : ''}<div class="ph"><img src="${src}" alt="" style="height:${H.toFixed(1)}vh;width:${(H * a).toFixed(1)}vh"></div>
      <figcaption><span class="cap">${esc(it.caption || '')}</span><small>por ${who}${when ? ` · ${when}` : ''}</small></figcaption></figure>`;
  }).join('')}</div>`;
}
// junta à primeira foto as próximas candidatas, enquanto forem em pé/quadradas e couberem grandes
async function groupPhotos(first, nextCandidate, wait) {
  const group = [first];
  while (group.length < 3 && first.a <= NARROW) {
    const c = nextCandidate(group);
    if (!c || !isPhoto(c)) break;
    if (c.aspect && c.aspect > NARROW) break; // deitada: nem precisa baixar
    const g = await loadPhoto(c, wait);
    if (!g || g.a > NARROW || photoH([...group, g]) < MIN_GROUP_H) break;
    group.push(g);
    nextCandidate.take?.();
  }
  return group;
}

async function buildSlide(it, fresh) {
  const badge = fresh ? '<div class="fresh">✨ Novo!</div>' : '';
  if (it === 'join') {
    const c = counts();
    return {
      ms: 11000,
      html: `<div class="join-slide">
        <div class="join-qr">${$('#qr').innerHTML}</div>
        <div class="join-txt"><h2>Mande sua foto para o telão! 📸</h2>
          <p>Aponte a câmera do celular para o código e mande uma foto da festa ou um recado de Natal.<br>Aparece aqui na TV na hora!</p>
          <p class="join-count">Até agora: <b>${c.photos}</b> fotos · <b>${c.msgs}</b> recados · <b>${c.gift}</b> presentes</p></div></div>`,
    };
  }
  const who = esc(it.kind === 'gift' ? it.from || it.author : it.author || 'alguém');
  const when = esc(timeAgo(it.at));
  if (isPhoto(it)) {
    const group = it.group || [await loadPhoto(it)];
    if (!group[0]) return null;
    return { ms: 10000 + 3500 * (group.length - 1), html: photosHtml(group, fresh) };
  }
  if (it.kind === 'gift') {
    const paper = PAPER_CSS[it.paper] || PAPER_CSS.listras;
    const rib = RIBBON[it.ribbon] || RIBBON.dourado;
    return {
      ms: 9000 + Math.min(6000, (it.msg || '').length * 35),
      html: `<div class="gift-slide">${badge}
        <div class="gift" style="--paper:${paper};--rib:${rib}"><div class="lid"></div><div class="box"></div><div class="bow"><i></i><i></i><b></b></div></div>
        <div class="tag"><p class="tag-to">Para: <b>${esc(it.to || '…')}</b></p><p class="tag-from">De: ${who}</p>
          ${it.msg ? `<p class="hand">${esc(it.msg)}</p>` : ''}<small>${when}</small></div></div>`,
    };
  }
  if (isCard(it)) {
    const msg = it.msg;
    const deco = { vermelho: '🎄', verde: '🎁', dourado: '⭐', azul: '❄️', neve: '⛄' }[it.card] || '🎄';
    return {
      ms: Math.min(17000, 8000 + msg.length * 45),
      html: `<div class="card card-${esc(it.card || 'vermelho')}">${badge}<div class="card-deco">${deco}</div><p class="hand ${msg.length > 160 ? 'long' : ''}">${esc(msg)}</p><p class="card-by">— ${who}<small>${when ? ` · ${when}` : ''}</small></p></div>`,
    };
  }
  if (it.kind === 'note') {
    const msg = it.msg || it.text || '';
    return {
      ms: Math.min(17000, 8000 + msg.length * 45),
      html: `<div class="note">${badge}<div class="note-pin"></div><p class="hand ${msg.length > 160 ? 'long' : ''}">${esc(msg)}</p><p class="note-by">— ${who}<small>${when ? ` · ${when}` : ''}</small></p></div>`,
    };
  }
  return null;
}

let front = $('#slide-a'), back = $('#slide-b');
let currentId = null, currentIds = [], slideT = null, shown = 0, busy = false;
const freshQueue = [];
const edited = new Set(); // fotos editadas no celular: aparecem de novo na hora, sem o selo "Novo!"

function setProgress(ms) {
  const bar = $('#progress i');
  bar.style.transition = 'none'; bar.style.transform = 'scaleX(0)';
  void bar.offsetWidth;
  bar.style.transition = `transform ${ms}ms linear`; bar.style.transform = 'scaleX(1)';
}

async function next() {
  if (busy) return;
  busy = true;
  clearTimeout(slideT);
  try {
    let it = null, fresh = false, list = null, idx = -1;
    while (freshQueue.length && !it) { const id = freshQueue.shift(); it = store.items.get(id) || null; fresh = !!it && !edited.delete(id); }
    if (!it) {
      list = playlist();
      shown++;
      if (!list.length || shown % 7 === 0) it = 'join';
      else {
        idx = (list.findIndex((x) => x.id === currentId) + 1) % list.length;
        it = list[idx];
      }
    }
    let ids = it === 'join' ? [] : [it.id];
    if (it !== 'join' && isPhoto(it)) {
      const first = await loadPhoto(it);
      if (first) {
        let cand;
        if (fresh) {
          // fotos novas que chegaram juntas (ex.: várias da galeria) aparecem juntas
          cand = () => store.items.get(freshQueue[0]);
          cand.take = () => freshQueue.shift();
        } else {
          // as próximas da lista, em sequência, sem dar a volta até a primeira
          cand = (g) => { const j = idx + g.length; return j < list.length ? list[j] : null; };
        }
        const group = await groupPhotos(first, cand, fresh ? 4000 : 12000);
        it = { ...it, group };
        ids = group.map((g) => g.it.id);
      }
    }
    let s = await buildSlide(it, fresh);
    if (!s) { currentId = it.id; s = await buildSlide('join', false); it = 'join'; ids = []; }
    if (it !== 'join') currentId = ids[ids.length - 1];
    currentIds = ids;
    back.innerHTML = s.html;
    back.classList.add('show');
    front.classList.remove('show');
    [front, back] = [back, front];
    setTimeout(() => { if (!back.classList.contains('show')) back.innerHTML = ''; }, 1400);
    setProgress(s.ms);
    warmPhotos();
    slideT = setTimeout(() => { busy = false; next(); }, s.ms);
    $('#boot')?.remove();
  } catch (e) {
    console.warn(e);
    slideT = setTimeout(() => { busy = false; next(); }, 3000);
  }
  busy = false;
}

// ---------- baixa as fotos com antecedência (vêm do minipc devagar, em pedaços) ----------
// uma de cada vez, começando pelas próximas a aparecer; assim dá para juntar as fotos em pé
let warming = false;
const warmFailed = new Set();
async function warmPhotos() {
  if (warming) return;
  warming = true;
  try {
    for (;;) {
      const all = playlist();
      const i = Math.max(0, all.findIndex((x) => x.id === currentId));
      const it = [...all.slice(i + 1), ...all.slice(0, i + 1)].find((x) => isPhoto(x) && !store.photoCache.has(x.photoId) && !warmFailed.has(x.photoId));
      if (!it) break;
      const ok = await Promise.race([store.getPhoto(it.photoId), new Promise((r) => setTimeout(() => r(null), 30000))]);
      if (!ok) warmFailed.add(it.photoId);
    }
  } finally { warming = false; }
}

// ---------- novidades ao vivo ----------
function announce(text) {
  const el = document.createElement('div');
  el.className = 'news-item';
  el.textContent = text;
  $('#news').append(el);
  setTimeout(() => el.classList.add('out'), 6500);
  setTimeout(() => el.remove(), 7200);
}
function describe(it) {
  const n = it.kind === 'gift' ? it.from || it.author : it.author;
  if (isPhoto(it)) return `📷 ${n} acabou de postar uma foto!`;
  if (isCard(it)) return `💌 ${n} mandou um recado!`;
  if (it.kind === 'gift') return `🎁 ${n} deixou um presente para ${it.to || 'alguém'}!`;
  if (it.kind === 'note') return `💌 ${n} deixou um recado!`;
  return `🎄 ${n} pendurou um enfeite na árvore!`;
}

let started = false;
store.addEventListener('reset', () => { renderTop(); if (!started) { started = true; next(); } });
store.addEventListener('meta', renderTop);
store.addEventListener('presence', renderTop);
store.addEventListener('item-removed', ({ detail }) => { renderTop(); if (currentIds.includes(detail.item.id)) { busy = false; next(); } });
store.addEventListener('item-added', ({ detail }) => {
  const it = detail.item;
  renderTop();
  if (!started) return;
  announce(describe(it));
  if (showable(it)) {
    freshQueue.push(it.id);
    if (isPhoto(it)) store.getPhoto(it.photoId); // já vai baixando
    // mostra logo a novidade (dá 2 s para a foto chegar)
    clearTimeout(slideT);
    slideT = setTimeout(() => { busy = false; next(); }, 2000);
  }
});
store.addEventListener('item-updated', ({ detail }) => {
  const { item, patch } = detail;
  if (!started || !isPhoto(item) || !('photoId' in patch || 'caption' in patch)) return;
  renderTop();
  if (!freshQueue.includes(item.id)) { edited.add(item.id); freshQueue.unshift(item.id); }
  store.getPhoto(item.photoId);
  clearTimeout(slideT);
  slideT = setTimeout(() => { busy = false; next(); }, 2000);
});
let offT = null;
store.addEventListener('status', ({ detail }) => {
  clearTimeout(offT);
  if (detail === 'online') { $('#status').classList.add('hidden'); return; }
  offT = setTimeout(() => { $('#status').textContent = '📡 Reconectando…'; $('#status').classList.remove('hidden'); }, 6000);
});

// se não vier nada (sem internet, árvore vazia), começa mesmo assim
setTimeout(() => { if (!started) { started = true; renderTop(); next(); } }, 8000);

store.start().catch(() => {});

// modo econômico automático: mede os quadros por segundo; se a TV estiver sofrendo, para a neve e o pisca-pisca
// Chromecast (CrKey) já entra no modo econômico
if (params.get('eco') === '1' || (/CrKey/.test(navigator.userAgent) && params.get('eco') !== '0')) document.body.classList.add('eco');
else if (params.get('eco') !== '0') {
  let frames = 0, t0 = 0, checks = 0;
  const meter = (t) => {
    if (!t0) t0 = t;
    frames++;
    if (t - t0 >= 4000) {
      const fps = (frames * 1000) / (t - t0);
      checks++;
      if (fps < 40) { document.body.classList.add('eco'); window.__tv.eco = fps; return; }
      if (checks >= 4) return; // depois de ~16 s bom, para de medir
      frames = 0; t0 = t;
    }
    requestAnimationFrame(meter);
  };
  setTimeout(() => requestAnimationFrame(meter), 6000);
}

// tela sempre acesa
async function keepAwake() { try { await navigator.wakeLock?.request('screen'); } catch {} }
keepAwake();
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && keepAwake());

// TV fica ligada horas: a cada 10 min confere se saiu versão nova do telão (meta "versao" do tv.html) e recarrega
const myVersion = document.querySelector('meta[name="versao"]')?.content;
setInterval(async () => {
  try {
    const html = await (await fetch(`tv.html?v=${Date.now()}`, { cache: 'no-store' })).text();
    const v = html.match(/name="versao" content="([^"]+)"/)?.[1];
    if (v && myVersion && v !== myVersion) location.reload();
  } catch {}
}, 600000);

// TV fica ligada dias: recarrega de madrugada para pegar versão nova do site
setInterval(() => { const d = new Date(); if (d.getHours() === 4 && d.getMinutes() < 2 && performance.now() > 3600000) location.reload(); }, 60000);
