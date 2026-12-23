// Inicialização: monta a cena, conecta os dados e liga toda a interface.
import { Stage, detectQuality, QUALITY } from './scene.js';
import { Environment, SKIES } from './environment.js';
import { Tree } from './tree.js';
import { TreeLights, LIGHT_MODES } from './lights.js';
import { Decor } from './decor.js';
import { Placement } from './placement.js';
import { CATALOG, COLORS, FINISHES, SIZES, TOPPERS, photoTexture } from './ornaments.js';
import { PAPERS, RIBBONS, GIFT_SIZES, paperCanvas } from './gifts.js';
import { Store, newId } from './store.js';
import { LocalBackend } from './sync-local.js';
import { PeerBackend } from './sync-peer.js';
import { DEFAULT_TREE } from './config.js';
import { compressPhoto } from './photos.js';
import { MusicPlayer, SONGS, audioCtx } from './music.js';
import { Sfx } from './sfx.js';
import { gerarQrSvg } from './qr.js';
import { idbGet } from './idb.js';
import { MuralBoard, initMuralUI } from './mural.js';
import { initVideoUI } from './video.js';
import { ArMode, arSupport, AR_WHY } from './ar.js';
import { initTv } from './tv.js';
import { $, $$, esc, toast, toggleDrawer, closeDrawers, modal, isModalOpen, wirePickers, lightbox, ornamentThumb, initials, timeAgo } from './ui.js';

const params = new URLSearchParams(location.search);
const treeId = (params.get('arvore') || DEFAULT_TREE).toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 32) || DEFAULT_TREE;
const AVATAR_COLORS = ['#c8283a', '#1f7a4a', '#2f6fd6', '#b8862f', '#8a3fc8', '#d6467e', '#159a8f', '#d26a1f'];

// ?tv=1: modo TV (transmitido para a TV); entra com identidade própria, sem tela de boas-vindas
const tvMode = params.has('tv');
let me = JSON.parse(localStorage.getItem(tvMode ? 'arvore:eu-tv' : 'arvore:eu') || 'null');
if (!me?.id) me = { id: newId(), name: '', color: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)] };
if (tvMode) { me.name = '📺 TV'; me.color = '#2f6fd6'; localStorage.setItem('arvore:eu-tv', JSON.stringify(me)); }

const setLoading = (t) => ($('#loading-text').textContent = t);

// ---------- cena ----------
setLoading('Preparando o céu de inverno…');
await new Promise((r) => requestAnimationFrame(r));
const stage = new Stage($('#app'), tvMode ? 'tv' : detectQuality());
const env = new Environment(stage);
setLoading('Plantando a árvore…');
await new Promise((r) => setTimeout(r, 0));
const tree = new Tree(stage);
setLoading('Enrolando o pisca-pisca…');
await new Promise((r) => setTimeout(r, 0));
const lights = new TreeLights(stage, tree);
const backend = params.has('local') ? new LocalBackend() : new PeerBackend();
const store = new Store({ backend, treeId, me });
const decor = new Decor(stage, store, tree);
const placement = new Placement(stage, tree, decor, env.ground);
const board = new MuralBoard(stage, store);
board.onTree = (id) => decor.objects.has(id);
let muralUI = null;
const music = new MusicPlayer();
const sfx = new Sfx();

env.setSky(localStorage.getItem('arvore:ceu') || 'aurora');
env.setSnow(+(localStorage.getItem('arvore:neve') ?? SKIES[env.skyKey].snow));
tree.setFrost(+(localStorage.getItem('arvore:geada') ?? 0.18));
stage.onUpdate(() => { env.groundGlow.intensity = 0.25 + (lights.glow || 0) * 0.7; });
// TV: menos luzes pontuais (cada uma pesa em todos os materiais); a cabana e o mural ficam só com o brilho próprio
if (tvMode) { if (env.cabinGlow) env.cabinGlow.visible = false; board.lamp.visible = false; }
stage.start();
window.__arvore = { store, stage, decor, tree, lights, env, music, placement, board, get mural() { return muralUI; }, get stats() { return { fps: stage.fps, agulhas: tree.cardCount, itens: store.items.size, qualidade: stage.qualityKey }; } };

// mostra os enfeites do último acesso por trás da tela de boas-vindas
const cached = await idbGet(`cache:${treeId}`);
if (cached?.items) { decor.reset(cached.items.filter((i) => Array.isArray(i.p))); if (cached.meta?.topper) decor.setTopper(cached.meta.topper); }
if (cached?.meta?.title) $('#welcome-tree-title').textContent = cached.meta.title;

$('#loading').classList.add('fade');
setTimeout(() => $('#loading').remove(), 900);

// ---------- boas-vindas ----------
$('#welcome-countdown').textContent = countdownText(true);
$('#welcome-name').value = me.name || '';
if (!tvMode) $('#welcome').classList.remove('hidden');
if (me.name) $('#welcome-form button').textContent = `🎄 Entrar como ${me.name}`;
$('#welcome-name').addEventListener('input', () => ($('#welcome-form button').textContent = '🎄 Entrar e enfeitar'));

$('#welcome-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = $('#welcome-name').value.trim().slice(0, 24);
  if (!name) return $('#welcome-name').focus();
  me.name = name;
  localStorage.setItem('arvore:eu', JSON.stringify(me));
  $('#welcome').classList.add('hidden');
  for (const id of ['#topbar', '#toolbar', '#sidebtns']) $(id).classList.remove('hidden');
  if (localStorage.getItem('arvore:musica') !== '0') music.play();
  sfx.wind(env.skyKey === 'nevasca' ? 1 : 0.3);
  try {
    await store.start();
  } catch (err) {
    console.error(err);
    toast('Não consegui falar com o servidor agora. Vou tentando de novo 🙏', { ms: 5000 });
  }
  if (params.has('video')) videoUI.open();   // veio pela notificação "o vídeo ficou pronto"
  if (!localStorage.getItem('arvore:dica-vista')) {
    localStorage.setItem('arvore:dica-vista', '1');
    setTimeout(() => toast('Arraste para girar, pinça/roda para aproximar. Toque em 🔴 Enfeites para começar!', { ms: 6500 }), 800);
  }
});

// ---------- eventos do store ----------
store.addEventListener('reset', (e) => { decor.reset(e.detail.items); refreshCounts(); refreshGallery(); });
store.addEventListener('item-added', (e) => {
  const { item, remote } = e.detail;
  decor.add(item, { animate: true, remote });
  if (remote) {
    toast(`✨ ${item.author} ${describeAction(item)}`);
    sfx.chime();
  }
  refreshCounts(); refreshGallerySoon();
});
store.addEventListener('item-removed', (e) => {
  decor.remove(e.detail.item.id);
  if (cardItem?.id === e.detail.item.id) hideCard();
  refreshCounts(); refreshGallerySoon();
});
store.addEventListener('item-updated', (e) => {
  const { item, patch } = e.detail;
  // foto editada pela página da festa (recorte/legenda): refaz o porta-retrato na árvore
  if ((item.kind === 'photo' || item.kind === 'mural') && ('photoId' in patch || 'aspect' in patch || 'caption' in patch)) {
    decor.remove(item.id, { animate: false });
    decor.add(item, { animate: false });
  }
  refreshGallerySoon();
});
store.addEventListener('meta', (e) => {
  const m = e.detail;
  $('#tree-title').textContent = m.title;
  document.title = `${m.title} 🎄`;
  decor.setTopper(m.topper || 'dourada');
  renderToppers();
});
store.addEventListener('presence', (e) => renderPresence(e.detail));
store.addEventListener('status', (e) => renderStatus(e.detail));

function describeAction(it) {
  if (it.kind === 'photo') return `pendurou uma foto${it.caption ? `: “${it.caption}”` : ''} 📷`;
  if (it.kind === 'mural' && !it.photoId) return 'mandou um recado para o telão 💌';
  if (it.kind === 'mural') return `pôs uma foto no mural e na árvore${it.caption ? `: “${it.caption}”` : ''} 📌`;
  if (it.kind === 'gift') return `deixou um presente para ${it.to || 'alguém'} 🎁`;
  if (it.kind === 'note') return 'pendurou um recado 💌';
  const c = CATALOG[it.type];
  return `pendurou ${c ? c[0].toLowerCase() : 'um enfeite'} ${c?.[1] || ''}`;
}

// ---------- topo ----------
function countdownText(long) {
  const now = new Date();
  let xmas = new Date(now.getFullYear(), 11, 25);
  const day = 86400000;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (today > xmas) {
    if (now.getMonth() === 11 && now.getDate() <= 31) return long ? '🎆 Feliz Ano Novo chegando! 🎆' : '🎆 Boas festas';
    xmas = new Date(now.getFullYear() + 1, 11, 25);
  }
  const d = Math.round((xmas - today) / day);
  if (d === 0) return long ? '🎄 Feliz Natal! 🎄' : '🎄 Feliz Natal!';
  if (d === 1) return long ? '✨ Amanhã é Natal! ✨' : '🎅 Amanhã é Natal!';
  return long ? `✨ Faltam ${d} dias para o Natal ✨` : `🎅 ${d} dias`;
}
$('#countdown').textContent = countdownText(false);

function refreshCounts() {
  const c = store.counts();
  let wallMsgs = 0;
  for (const it of store.items.values()) if (it.kind === 'mural' && !it.photoId) wallMsgs++;
  c.photo += (c.mural || 0) - wallMsgs;
  c.note += wallMsgs;
  const parts = [`🎄 ${c.ornament + c.note}`];
  if (c.photo) parts.push(`📷 ${c.photo}`);
  if (c.gift) parts.push(`🎁 ${c.gift}`);
  $('#counter').textContent = parts.join('  ');
  $('#counter').title = `${c.ornament} enfeites, ${c.note} recados, ${c.photo} fotos, ${c.gift} presentes`;
}

function renderPresence(list) {
  const seen = new Map();
  for (const p of list) if (p?.id && !seen.has(p.id)) seen.set(p.id, p);
  if (!seen.has(me.id)) seen.set(me.id, me);
  const arr = [...seen.values()].sort((a, b) => (a.id === me.id ? -1 : b.id === me.id ? 1 : 0));
  const show = arr.slice(0, 5);
  $('#presence-list').innerHTML = show.map((p) => `<span class="avatar${p.id === me.id ? ' me' : ''}" style="background:${esc(p.color || '#555')}" title="${esc(p.name || 'Visitante')}${p.id === me.id ? ' (você)' : ''}">${esc(initials(p.name))}</span>`).join('')
    + (arr.length > 5 ? `<span class="avatar" style="background:#333">+${arr.length - 5}</span>` : '');
  $('#presence').title = arr.length > 1 ? `Aqui agora: ${arr.map((p) => p.name).join(', ')}` : 'Só você aqui agora';
}

function renderStatus(s) {
  const dot = $('#sync-dot');
  dot.className = 'sync-dot' + (s === 'online' ? ' online' : s === 'offline' ? ' off' : '');
  const info = $('#sync-info');
  const msgs = {
    online: '🟢 <b>Conectado</b> ao servidor da família. Tudo o que você faz aparece na hora para quem estiver com o link.',
    connecting: '🟡 Conectando ao servidor da família…',
    offline: '🔴 <b>Sem conexão</b> com o servidor da família agora. Pode continuar enfeitando: eu envio tudo quando a conexão voltar.',
    local: '🟡 <b>Modo local</b>: o que você fizer fica só neste aparelho (endereço com <code>?local</code>).',
  };
  info.innerHTML = msgs[s] || '';
  info.classList.toggle('warn', s !== 'online');
  if (s === 'offline' && !renderStatus.warned) { renderStatus.warned = true; toast('Servidor da família fora do ar. Seus enfeites ficam guardados e são enviados depois 💛', { ms: 5000 }); }
  if (s === 'online') renderStatus.warned = false;
}
renderPresence([]);

$('#title-btn').addEventListener('click', async () => {
  const r = await modal({ title: 'Nome da árvore', html: `<label>Como a família chama esta árvore?</label><input name="title" maxlength="40" value="${esc(store.meta.title)}">`, ok: 'Salvar' });
  if (r?.title) store.setMeta({ title: r.title.slice(0, 40) });
});

// ---------- barra ----------
for (const b of $$('.tool[data-drawer]')) b.addEventListener('click', () => toggleDrawer(b.dataset.drawer));
for (const b of $$('.drawer-close')) b.addEventListener('click', () => { if (b.id === 'card-close') hideCard(); else closeDrawers(); });
document.addEventListener('drawer', (e) => {
  if (e.detail) { hideCard(); placement.cancel(); hidePlaceHint(); }
  if (e.detail === 'scene') updateFps();
  if (e.detail === 'share') renderShare();
  if (e.detail === 'ornaments') renderThumbs();
});

// ---------- catálogo de enfeites ----------
const sel = { type: 'bola', color: 'vermelho', finish: 'espelhado', size: 'm' };
function buildCatalog() {
  $('#orn-grid').innerHTML = Object.entries(CATALOG).map(([id, [name, emoji]]) =>
    `<button class="orn${id === sel.type ? ' sel' : ''}" data-type="${id}" title="${esc(name)}"><img alt="" data-thumb="${id}" src="data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><text x='32' y='44' font-size='34' text-anchor='middle'>${emoji}</text></svg>`)}"><span>${esc(name)}</span></button>`).join('');
  $('#orn-colors').innerHTML = Object.entries(COLORS).map(([k, hex]) => `<button class="sw" data-color="${k}" title="${k}" style="background:${hex}"></button>`).join('');
  $('#orn-finishes').innerHTML = Object.entries(FINISHES).map(([k, l]) => `<button class="chip" data-finish="${k}">${l}</button>`).join('');
  $('#orn-sizes').innerHTML = Object.entries(SIZES).map(([k, [l]]) => `<button class="chip" data-size="${k}">${l}</button>`).join('');
  syncCatalog();
}
function syncCatalog() {
  const [, , useColor, useFinish] = CATALOG[sel.type];
  for (const b of $$('#orn-grid .orn')) b.classList.toggle('sel', b.dataset.type === sel.type);
  for (const b of $$('#orn-colors .sw')) b.classList.toggle('sel', b.dataset.color === sel.color);
  for (const b of $$('#orn-finishes .chip')) { b.classList.toggle('sel', b.dataset.finish === sel.finish); b.disabled = !useFinish; }
  for (const b of $$('#orn-sizes .chip')) b.classList.toggle('sel', b.dataset.size === sel.size);
  $('#orn-colors').closest('.opt-row').style.opacity = useColor ? 1 : 0.35;
  $('#orn-finishes').closest('.opt-row').style.display = useFinish ? '' : 'none';
}
let thumbsDone = false, thumbKey = '';
function renderThumbs(onlyColor) {
  const key = `${sel.color}|${sel.finish}`;
  if (thumbsDone && key === thumbKey) return;
  thumbKey = key;
  const types = Object.keys(CATALOG);
  let i = 0;
  const step = () => {
    const t0 = performance.now();
    while (i < types.length && performance.now() - t0 < 12) {
      const id = types[i++];
      const [, , useColor, useFinish] = CATALOG[id];
      if (onlyColor && thumbsDone && !useColor) continue;
      const img = $(`[data-thumb="${id}"]`);
      if (!img) continue;
      try {
        img.src = ornamentThumb({ kind: 'ornament', type: id, color: useColor ? sel.color : CATALOG[id][4], finish: useFinish ? sel.finish : 'espelhado' });
      } catch (err) { console.warn('miniatura', id, err); }
    }
    if (i < types.length) setTimeout(step, 16); else thumbsDone = true;
  };
  setTimeout(step, 30);
}
buildCatalog();
$('#orn-grid').addEventListener('click', (e) => {
  const b = e.target.closest('.orn'); if (!b) return;
  sel.type = b.dataset.type;
  const def = CATALOG[sel.type][4];
  if (!CATALOG[sel.type][2]) sel.color = def;
  syncCatalog();
});
$('#orn-colors').addEventListener('click', (e) => { const b = e.target.closest('.sw'); if (!b) return; sel.color = b.dataset.color; syncCatalog(); renderThumbs(true); });
$('#orn-finishes').addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (!b || b.disabled) return; sel.finish = b.dataset.finish; syncCatalog(); renderThumbs(true); });
$('#orn-sizes').addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (!b) return; sel.size = b.dataset.size; syncCatalog(); });
$('#orn-go').addEventListener('click', () => {
  const [, , useColor, useFinish] = CATALOG[sel.type];
  const tpl = { kind: 'ornament', type: sel.type, color: useColor ? sel.color : CATALOG[sel.type][4], size: sel.size };
  if (useFinish) tpl.finish = sel.finish;
  const msg = $('#orn-msg').value.trim();
  if (msg) tpl.msg = msg.slice(0, 140);
  closeDrawers();
  startPlacing('hang', tpl, `Toque na árvore para pendurar ${CATALOG[sel.type][0].toLowerCase()}`, true);
});

// ---------- colocação ----------
let placingMulti = false;
function startPlacing(kind, tpl, hint, multi) {
  hideCard();
  placingMulti = multi;
  placement.begin(kind, tpl);
  $('#place-hint-text').textContent = hint;
  $('#place-hint').classList.remove('hidden');
}
function hidePlaceHint() { $('#place-hint').classList.add('hidden'); }
$('#place-cancel').addEventListener('click', () => { placement.cancel(); hidePlaceHint(); });
placement.addEventListener('cancel', hidePlaceHint);
placement.addEventListener('miss', (e) => {
  toast(e.detail.kind === 'ground' ? (e.detail.far ? 'Coloque o presente no chão, pertinho da árvore 🎁' : 'Toque no chão perto da árvore') : 'Toque em cima da árvore 🎄', { ms: 1800 });
});
placement.addEventListener('place', (e) => {
  const { p, ry, template } = e.detail;
  const data = { ...template, p, ry };
  delete data.texture;
  const item = store.addItem(data);
  if (item.kind === 'gift') sfx.thud(); else sfx.tink();
  if (item.msg && item.kind === 'ornament') $('#orn-msg').value = '';
  if (!placingMulti) {
    placement.cancel(true);
    hidePlaceHint();
    afterPlaceQueue.shift()?.();
  }
  toast(item.kind === 'gift' ? 'Presente embaixo da árvore! 🎁' : 'Pendurado! ✨', { action: 'Desfazer', onAction: doUndo, ms: 2600 });
});
let afterPlaceQueue = [];

// ---------- fotos ----------
$('#tool-photo').addEventListener('click', () => { closeDrawers(); $('#photo-input').click(); });
$('#photo-input').addEventListener('change', async (e) => {
  const files = [...e.target.files].slice(0, 10);
  e.target.value = '';
  afterPlaceQueue = [];
  const next = async () => {
    const f = files.shift();
    if (!f) return;
    let ph;
    const close = toast('Preparando a foto…', { ms: 10000 });
    try { ph = await compressPhoto(f); } catch (err) { close(); toast(err.message || 'Não consegui abrir essa foto'); return next(); }
    close();
    const r = await modal({
      title: '📷 Pendurar foto',
      html: `<div class="preview-polaroid"><img src="${ph.dataUrl}" alt=""></div>
             <label for="m-cap">Legenda (aparece escrita na polaroide)</label>
             <input id="m-cap" name="caption" maxlength="40" placeholder="Ex.: Natal 2019 com a vovó">`,
      ok: 'Escolher lugar na árvore', cancel: files.length ? 'Pular' : 'Cancelar',
    });
    if (!r) return next();
    const photoId = newId();
    store.addPhoto(photoId, ph.dataUrl).then((ok) => { if (ok === false && store.status === 'online') toast('A foto demorou para subir; vou tentar de novo.'); });
    const texture = await photoTexture(ph.dataUrl);
    if (files.length) afterPlaceQueue.push(next);
    startPlacing('hang', { kind: 'photo', photoId, caption: r.caption?.slice(0, 40) || '', aspect: ph.aspect, texture }, 'Toque na árvore para pendurar a foto', false);
  };
  next();
});

// ---------- presente ----------
$('#tool-gift').addEventListener('click', async () => {
  closeDrawers();
  const papers = Object.entries(PAPERS).map(([k, p], i) => `<button type="button" class="pattern${i === 0 ? ' sel' : ''}" data-group="paper" data-value="${k}" title="${p.label}" style="background-image:url(${paperCanvas(k, 64).toDataURL()})"></button>`).join('');
  const ribbons = Object.entries(RIBBONS).map(([k, c], i) => `<button type="button" class="sw${i === 1 ? ' sel' : ''}" data-group="ribbon" data-value="${k}" title="${k}" style="background:${c}"></button>`).join('');
  const sizes = Object.keys(GIFT_SIZES).map((k) => `<button type="button" class="chip${k === 'm' ? ' sel' : ''}" data-group="size" data-value="${k}">${{ p: 'Pequeno', m: 'Médio', g: 'Grande' }[k]}</button>`).join('');
  const r = await modal({
    title: '🎁 Deixar um presente',
    html: `<label>Para quem?</label><input name="to" maxlength="24" placeholder="Ex.: Mãe" required>
           <label>De</label><input name="from" maxlength="24" value="${esc(me.name)}">
           <label>Mensagem escondida (aparece quando abrirem)</label><textarea name="msg" maxlength="400" placeholder="Escreva algo carinhoso…"></textarea>
           <label>Papel</label><div class="pattern-row">${papers}</div>
           <label>Fita</label><div class="swatches">${ribbons}</div>
           <label>Tamanho</label><div class="chips">${sizes}</div>`,
    ok: 'Escolher lugar', onOpen: wirePickers,
  });
  if (!r) return;
  if (!r.to) return toast('Diga para quem é o presente 🎁');
  startPlacing('ground', { kind: 'gift', to: r.to, from: r.from || me.name, msg: r.msg?.slice(0, 400) || '', paper: r.paper || 'listras', ribbon: r.ribbon || 'dourado', size: r.size || 'm' }, 'Toque no chão perto da árvore', false);
});

// ---------- recado ----------
$('#tool-note').addEventListener('click', async () => {
  closeDrawers();
  const r = await modal({
    title: '💌 Pendurar um recado',
    html: `<label>Seu recado ou desejo de Natal</label><textarea name="msg" maxlength="240" required placeholder="Ex.: Que 2027 seja cheio de saúde e abraços!"></textarea>`,
    ok: 'Escolher lugar na árvore',
  });
  if (!r?.msg) return;
  startPlacing('hang', { kind: 'note', msg: r.msg.slice(0, 240) }, 'Toque na árvore para pendurar o recado', false);
});

// ---------- cartão do item ----------
let cardItem = null;
placement.addEventListener('select', (e) => showCard(store.items.get(e.detail.id)));
placement.addEventListener('deselect', () => hideCard());
function showCard(it) {
  if (!it) return;
  const wall = it.kind === 'mural';           // foto do mural, pendurada sozinha na árvore
  const kind = wall ? 'photo' : it.kind;
  closeDrawers();
  cardItem = it;
  decor.select(it.id);
  const c = CATALOG[it.type];
  const icon = { photo: '📷', gift: '🎁', note: '💌' }[kind] || c?.[1] || '🔴';
  const title = kind === 'photo' ? (it.caption || 'Foto da família') : it.kind === 'gift' ? `Presente para ${it.to || '…'}` : it.kind === 'note' ? 'Recado' : `${c?.[0] || 'Enfeite'}${it.color && c?.[2] ? ` ${colorName(it.color)}` : ''}`;
  $('#card-icon').textContent = icon;
  $('#card-title').textContent = title;
  const who = it.kind === 'gift' ? `De ${it.from || it.author}` : `${wall ? 'Foto do mural, de' : 'Pendurado por'} ${it.author || 'alguém'}`;
  $('#card-meta').textContent = `${who} · ${timeAgo(it.at || Date.now())}`;
  const msgEl = $('#card-msg');
  msgEl.className = 'card-msg';
  msgEl.textContent = '';
  if (it.kind === 'note' || (it.kind === 'ornament' && it.msg)) { msgEl.textContent = it.msg; msgEl.classList.add('hand'); }
  $('#card-open').classList.toggle('hidden', it.kind !== 'gift');
  const ph = $('#card-photo');
  ph.classList.toggle('hidden', kind !== 'photo');
  if (kind === 'photo') {
    ph.innerHTML = `<img alt=""><span>${esc(it.caption || '')}</span>`;
    store.getPhoto(it.photoId).then((src) => {
      if (cardItem !== it || !src) return;
      $('img', ph).src = src;
      ph.onclick = () => lightbox(src, it.caption);
    });
  }
  $('#item-card').classList.remove('hidden');
}
function hideCard() { cardItem = null; decor.select(null); $('#item-card').classList.add('hidden'); }
function colorName(k) { return { vermelho: 'vermelha', dourado: 'dourada', prata: 'prateada', verde: 'verde', azul: 'azul', rosa: 'rosa', roxo: 'roxa', branco: 'branca', cobre: 'cobre', turquesa: 'turquesa', vinho: 'vinho', champanhe: 'champanhe' }[k] || ''; }

$('#card-open').addEventListener('click', () => {
  const it = cardItem; if (!it) return;
  decor.openGift(it.id);
  sfx.fanfare();
  const msgEl = $('#card-msg');
  msgEl.textContent = it.msg ? it.msg : `Com carinho, ${it.from || it.author} 💛`;
  msgEl.classList.add('hand');
});
$('#card-remove').addEventListener('click', async () => {
  const it = cardItem; if (!it) return;
  const what = { photo: 'esta foto', mural: 'esta foto (ela sai também do mural)', gift: 'este presente', note: 'este recado' }[it.kind] || 'este enfeite';
  const mine = it.authorId === me.id;
  const r = await modal({ title: 'Tirar da árvore?', html: `<p>Tirar ${what}${mine ? '' : `, que foi colocado por <b>${esc(it.author)}</b>`}? Todo mundo deixa de ver.</p>`, ok: 'Tirar', cancel: 'Deixar' });
  if (!r) return;
  store.removeItem(it.id);
  sfx.whoosh();
  hideCard();
  toast('Tirado da árvore', { action: 'Desfazer', onAction: doUndo });
});

// ---------- pisca-pisca ----------
$('#light-modes').innerHTML = Object.entries(LIGHT_MODES).map(([k, m]) =>
  `<button class="mode" data-mode="${k}"><span class="dots">${m.dots.map((c) => `<i style="background:${c};box-shadow:0 0 6px ${c}"></i>`).join('')}</span><span><b>${m.label}</b><small>${m.desc}</small></span></button>`).join('');
function syncModes() { for (const b of $$('#light-modes .mode')) b.classList.toggle('sel', b.dataset.mode === lights.mode); }
syncModes();
$('#light-modes').addEventListener('click', (e) => { const b = e.target.closest('.mode'); if (!b) return; lights.setMode(b.dataset.mode); syncModes(); });
$('#light-speed').value = lights.speed; $('#light-bright').value = lights.bright;
$('#light-speed').addEventListener('input', (e) => lights.setSpeed(+e.target.value));
$('#light-bright').addEventListener('input', (e) => lights.setBright(+e.target.value));
function renderToppers() {
  $('#topper-opts').innerHTML = Object.entries(TOPPERS).map(([k, l]) => `<button class="chip${(store.meta.topper || 'dourada') === k ? ' sel' : ''}" data-topper="${k}">${l}</button>`).join('');
}
renderToppers();
$('#topper-opts').addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (!b) return; store.setMeta({ topper: b.dataset.topper }); });

// ---------- música ----------
$('#track-list').innerHTML = SONGS.map((s, i) => `<button class="track" data-i="${i}"><span>${s.icon}</span><span><div>${esc(s.title)}</div><div class="muted small">${esc(s.sub)}</div></span><span class="eq"><i></i><i></i><i></i></span></button>`).join('');
function renderMusic() {
  const s = music.song;
  $('#now-title').textContent = s.title;
  $('#now-sub').textContent = s.sub;
  $('#now-icon').textContent = s.icon;
  $('#mus-play').textContent = music.playing ? '⏸' : '▶';
  $('#mus-play').setAttribute('aria-label', music.playing ? 'Pausar' : 'Tocar');
  for (const b of $$('#track-list .track')) {
    b.classList.toggle('sel', !music.custom && +b.dataset.i === music.index);
    b.classList.toggle('playing', music.playing);
  }
}
music.addEventListener('change', renderMusic);
renderMusic();
$('#mus-play').addEventListener('click', () => music.toggle());
$('#mus-next').addEventListener('click', () => music.next());
$('#mus-prev').addEventListener('click', () => music.prev());
$('#mus-vol').value = music.volume;
$('#mus-vol').addEventListener('input', (e) => music.setVolume(+e.target.value));
$('#track-list').addEventListener('click', (e) => { const b = e.target.closest('.track'); if (!b) return; music.select(+b.dataset.i); if (!music.playing) music.play(); });
$('#sfx-on').checked = sfx.on;
$('#sfx-on').addEventListener('change', (e) => sfx.set(e.target.checked));
$('#mus-file').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) music.useFile(f); e.target.value = ''; });

// ---------- mural ----------
function refreshGallery() { board.refresh(); muralUI?.refresh(); }
function refreshGallerySoon() { refreshGallery(); }
function goTo(id) {
  const obj = decor.objects.get(id);
  const it = store.items.get(id);
  if (!obj || !it) return;
  closeDrawers();
  const p = obj.getWorldPosition(obj.position.clone().set(0, 0, 0));
  if (it.kind !== 'gift') p.y -= 0.06; else p.y += 0.15;
  stage.flyTo(p, it.kind === 'gift' ? 1.9 : 1.45);
  setTimeout(() => showCard(it), 700);
}
muralUI = initMuralUI({ store, board, $, $$, esc, toast, modal, compressPhoto, newId, timeAgo, goTo, sfx, me });
// vídeo com todas as fotos e música de Natal
const videoUI = initVideoUI({ store, stage, toast, timeAgo, $, esc });
$('#mural-video').addEventListener('click', () => videoUI.open());
$('#tool-mural').addEventListener('click', () => { closeDrawers(); hideCard(); placement.cancel(); hidePlaceHint(); muralUI.open(); });
// tocar no mural de madeira do cenário abre o mural
placement.sceneTap = (ray) => { if (!board.hit(ray)) return false; muralUI.open(); return true; };
board.refresh();

// ---------- realidade aumentada: a árvore na sua sala ----------
const ar = new ArMode({ stage, env, tree, lights, decor, board, music, toast, $ });
window.__arvore.ar = ar;
let arOk = null;
arSupport().then((r) => {
  arOk = r;
  $('#btn-ar').classList.toggle('hidden', !r.ok);
  if (!r.ok) $('#ar-info').textContent = AR_WHY[r.why] || AR_WHY.desktop;
});
async function startAr() {
  closeDrawers(); hideCard(); placement.cancel(); hidePlaceHint();
  if (!arOk?.ok) {
    await modal({ title: '📱 A árvore na sua sala', html: `<p>${esc(AR_WHY[arOk?.why] || AR_WHY.desktop)}</p>`, ok: 'Entendi', cancel: '' });
    return;
  }
  if (!localStorage.getItem('arvore:ar-dica')) {
    const r = await modal({ title: '📱 A árvore na sua sala', html: '<p>O celular vai abrir a câmera. Aponte para o <b>chão</b> e mexa o celular devagar até aparecer um <b>anel dourado</b>. Aí é só tocar na tela para a árvore aparecer!</p><p class="muted small">Dica: funciona melhor com o ambiente bem iluminado e um chão que não seja todo liso.</p>', ok: 'Abrir a câmera', cancel: 'Agora não' });
    if (!r) return;
    localStorage.setItem('arvore:ar-dica', '1');
  }
  ar.enter();
}
$('#btn-ar').addEventListener('click', startAr);

// ---------- ver na TV ----------
const tv = initTv({ store, music, treeId, $, esc, toast, modal, startTour: (o) => startTour(o), stopTour: () => stopTour(), countdownText, initials, audioCtx });
window.__arvore.tv = tv;
$('#btn-tv').addEventListener('click', () => { closeDrawers(); hideCard(); tv.openMenu(); });
$('#share-tv').addEventListener('click', () => { closeDrawers(); tv.openMenu(); });
$('#scene-ar').addEventListener('click', startAr);

// ---------- cenário ----------
$('#sky-opts').innerHTML = Object.entries(SKIES).map(([k, s]) => `<button class="sky" data-sky="${k}" style="background:${s.preview}">${s.label}</button>`).join('');
function syncSky() { for (const b of $$('#sky-opts .sky')) b.classList.toggle('sel', b.dataset.sky === env.skyKey); }
syncSky();
$('#sky-opts').addEventListener('click', (e) => {
  const b = e.target.closest('.sky'); if (!b) return;
  env.setSky(b.dataset.sky);
  localStorage.setItem('arvore:ceu', b.dataset.sky);
  const sn = SKIES[b.dataset.sky].snow;
  env.setSnow(sn); $('#snow-amt').value = sn; localStorage.setItem('arvore:neve', sn);
  sfx.wind(b.dataset.sky === 'nevasca' ? 1 : 0.3);
  syncSky();
});
$('#snow-amt').value = env.snowAmount;
$('#snow-amt').addEventListener('input', (e) => { env.setSnow(+e.target.value); localStorage.setItem('arvore:neve', e.target.value); });
$('#frost-amt').value = tree.u.frost.value;
$('#frost-amt').addEventListener('input', (e) => { tree.setFrost(+e.target.value); localStorage.setItem('arvore:geada', e.target.value); });
$('#quality-opts').innerHTML = Object.entries(QUALITY).map(([k, q]) => `<button class="chip" data-q="${k}">${q.label}</button>`).join('');
function syncQuality() { for (const b of $$('#quality-opts .chip')) b.classList.toggle('sel', b.dataset.q === stage.qualityKey); }
syncQuality();
$('#quality-opts').addEventListener('click', (e) => {
  const b = e.target.closest('.chip'); if (!b || b.dataset.q === stage.qualityKey) return;
  stage.setQuality(b.dataset.q);
  tree.rebuild(stage.q.density);
  env.buildSnow(stage.q.snow);
  env.moonLight.shadow.map?.dispose(); env.moonLight.shadow.map = null;
  env.moonLight.shadow.mapSize.set(stage.q.shadowSize, stage.q.shadowSize);
  syncQuality();
  toast(`Qualidade: ${stage.q.label}`);
});
$('#auto-rotate').checked = stage.userAutoRotate;
$('#auto-rotate').addEventListener('change', (e) => stage.setAutoRotate(e.target.checked));
function updateFps() {
  if (!$('#drawer-scene').classList.contains('open')) return;
  $('#fps-info').textContent = `${Math.round(stage.fps)} quadros/s · ${tree.cardCount.toLocaleString('pt-BR')} raminhos · qualidade ${stage.q.label.toLowerCase()}`;
  setTimeout(updateFps, 1000);
}

// ---------- convidar ----------
function shareLink() {
  const u = new URL(location.href);
  u.search = treeId === DEFAULT_TREE ? '' : `?arvore=${treeId}`;
  u.hash = '';
  return u.toString();
}
function renderShare() {
  const link = shareLink();
  $('#share-link').value = link;
  const text = `🎄 Vem enfeitar a nossa árvore de Natal comigo! Pendura um enfeite, uma foto ou deixa um recado: ${link}`;
  $('#share-wa').href = `https://wa.me/?text=${encodeURIComponent(text)}`;
  $('#share-native').classList.toggle('hidden', !navigator.share);
  try { $('#share-qr').innerHTML = gerarQrSvg(link); } catch { $('#share-qr').innerHTML = ''; }
  renderStatus(store.status);
}
$('#share-copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(shareLink()); toast('Link copiado! Agora é só colar no WhatsApp 💌'); }
  catch { $('#share-link').select(); document.execCommand('copy'); toast('Link copiado!'); }
});
$('#share-native').addEventListener('click', () => navigator.share?.({ title: store.meta.title, text: 'Vem enfeitar a nossa árvore de Natal comigo! 🎄', url: shareLink() }).catch(() => {}));
// ---------- instalar como app ----------
let installEvt = null;
const INSTALL_BTNS = ['#install-top', '#welcome-install', '#install-btn'];
const isInstalled = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
function syncInstallBtns() { for (const id of INSTALL_BTNS) $(id).classList.toggle('hidden', isInstalled()); }
syncInstallBtns();
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; syncInstallBtns(); });
addEventListener('appinstalled', () => { installEvt = null; for (const id of INSTALL_BTNS) $(id).classList.add('hidden'); toast('📲 App instalado! Procure a árvore na tela inicial.', { ms: 5000 }); });
async function installApp() {
  if (installEvt) {
    installEvt.prompt();
    const { outcome } = await installEvt.userChoice.catch(() => ({}));
    installEvt = null;
    if (outcome === 'accepted') for (const id of INSTALL_BTNS) $(id).classList.add('hidden');
    return;
  }
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const samsungNet = /SamsungBrowser/i.test(ua);
  const android = /Android/i.test(ua);
  const steps = ios
    ? '<ol class="tv-steps"><li>Abra o link no <b>Safari</b>.</li><li>Toque no botão <b>Compartilhar</b> (quadrado com seta para cima).</li><li>Toque em <b>Adicionar à Tela de Início</b> e depois em <b>Adicionar</b>.</li></ol>'
    : samsungNet
    ? '<ol class="tv-steps"><li>Toque no menu <b>☰</b> embaixo.</li><li>Toque em <b>Adicionar página a</b> → <b>Tela inicial</b>.</li></ol>'
    : android
    ? '<ol class="tv-steps"><li>No <b>Chrome</b>, toque no menu <b>⋮</b> (em cima, à direita).</li><li>Toque em <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</li><li>Confirme em <b>Instalar</b>.</li></ol>'
    : '<ol class="tv-steps"><li>No <b>Chrome</b> ou <b>Edge</b>, clique no ícone de instalar na barra de endereço (um monitor com seta) ou no menu <b>⋮</b> → <b>Instalar</b>.</li><li>Confirme em <b>Instalar</b>. A árvore abre numa janela própria, como um programa.</li></ol>';
  await modal({ title: '📲 Instalar a árvore como app', html: `<p>Assim ela fica com ícone na tela inicial, abre em tela cheia e funciona até com internet ruim.</p>${steps}`, ok: 'Entendi', cancel: '' });
}
for (const id of INSTALL_BTNS) $(id).addEventListener('click', installApp);
$('#new-tree').addEventListener('click', async () => {
  const r = await modal({ title: '🌲 Árvore nova', html: '<label>Nome da árvore nova</label><input name="title" maxlength="40" placeholder="Ex.: Árvore dos amigos" required>', ok: 'Criar' });
  if (!r?.title) return;
  const id = r.title.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 20) + '-' + Math.random().toString(36).slice(2, 6);
  sessionStorage.setItem(`arvore:titulo-novo:${id}`, r.title);
  location.href = `${location.pathname}?arvore=${id}`;
});
store.addEventListener('status', (e) => {
  const t = sessionStorage.getItem(`arvore:titulo-novo:${treeId}`);
  if (t && e.detail === 'online') { sessionStorage.removeItem(`arvore:titulo-novo:${treeId}`); store.setMeta({ title: t }); }
});

// ---------- botões laterais ----------
function doUndo() {
  const r = store.undo();
  toast(r ? `↶ ${r.text}` : 'Nada para desfazer');
}
$('#btn-undo').addEventListener('click', doUndo);
$('#btn-full').addEventListener('click', toggleFull);
function toggleFull() {
  if (document.fullscreenElement) document.exitFullscreen?.();
  else document.documentElement.requestFullscreen?.().catch(() => toast('Tela cheia não disponível aqui'));
}
$('#btn-hide').addEventListener('click', () => setUiHidden(true));
$('#btn-show').addEventListener('click', () => setUiHidden(false));
function setUiHidden(h) {
  document.body.classList.toggle('ui-hidden', h);
  $('#btn-show').classList.toggle('hidden', !h);
  if (h) toast('Toque em 👁 para mostrar os botões de novo', { ms: 2200 });
}
$('#btn-shot').addEventListener('click', () => {
  sfx.shutter();
  const url = stage.snapshot(2);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${(store.meta.title || 'arvore').replace(/[^\w\- ]+/g, '').trim() || 'arvore'} - Natal ${new Date().getFullYear()}.jpg`;
  document.body.append(a); a.click(); a.remove();
  const flash = document.createElement('div');
  flash.style.cssText = 'position:fixed;inset:0;background:#fff;z-index:90;pointer-events:none;transition:opacity .5s';
  document.body.append(flash);
  requestAnimationFrame(() => { flash.style.opacity = '0'; setTimeout(() => flash.remove(), 600); });
  toast('Foto da árvore salva 📸');
});

// passeio de câmera (cinematográfico)
let tourOff = null;
$('#btn-tour').addEventListener('click', () => (tourOff ? stopTour() : startTour()));
function startTour({ silent = false } = {}) {
  if (tourOff) return;
  closeDrawers(); hideCard();
  $('#btn-tour').classList.add('on');
  const c = stage.controls;
  c.enabled = false;
  let a = Math.atan2(stage.camera.position.x, stage.camera.position.z), t = 0;
  tourOff = stage.onUpdate((dt) => {
    t += dt; a += dt * 0.16;
    const r = 3.6 + Math.sin(t * 0.21) * 1.5;
    const y = 1.35 + Math.sin(t * 0.13 + 1) * 0.75;
    stage.camera.position.lerp({ x: Math.sin(a) * r, y, z: Math.cos(a) * r }, Math.min(1, dt * 1.5));
    c.target.lerp({ x: 0, y: 1.15 + Math.sin(t * 0.17) * 0.3, z: 0 }, Math.min(1, dt * 1.5));
  });
  if (!silent) toast('🎥 Passeio pela árvore — toque na tela para parar', { ms: 2600 });
}
function stopTour() {
  tourOff?.(); tourOff = null;
  stage.controls.enabled = true;
  $('#btn-tour').classList.remove('on');
}
stage.renderer.domElement.addEventListener('pointerdown', () => { if (tourOff && !tv.isOn()) stopTour(); });

// ---------- teclado ----------
addEventListener('keydown', (e) => {
  if (e.target.matches('input, textarea') || isModalOpen()) return;
  const k = e.key.toLowerCase();
  if (k === 'escape') { if (placement.mode) { placement.cancel(); hidePlaceHint(); } else if (cardItem) hideCard(); else closeDrawers(); }
  else if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); doUndo(); }
  else if (k === 'm') music.toggle();
  else if (k === 'l') { const ks = Object.keys(LIGHT_MODES); lights.setMode(ks[(ks.indexOf(lights.mode) + 1) % ks.length]); syncModes(); toast(`💡 ${LIGHT_MODES[lights.mode].label}`, { ms: 1200 }); }
  else if (k === 'f') toggleFull();
  else if (k === 'h') setUiHidden(!document.body.classList.contains('ui-hidden'));
});

// ---------- app instalável ----------
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// ?tv=1: entra direto no modo TV (depois que tudo acima está pronto)
if (tvMode) {
  store.start().catch(() => toast('Não consegui falar com o servidor agora. Vou tentando de novo 🙏', { ms: 5000 }));
  tv.enter();
}
