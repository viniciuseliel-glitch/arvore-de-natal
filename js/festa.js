// Página dos convidados (festa.html): manda foto e recado de Natal para o telão (tv.html).
// Tudo entra na mesma árvore como item 'mural' (não fica pendurado na árvore 3D).
import { Store, newId } from './store.js';
import { PeerBackend } from './sync-peer.js';
import { LocalBackend } from './sync-local.js';
import { DEFAULT_TREE } from './config.js';
import { compressPhoto } from './photos.js';
import { openCropper, isFullCrop } from './cropper.js';

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const treeId = (params.get('arvore') || DEFAULT_TREE).toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 32) || DEFAULT_TREE;
const COLORS = ['#c8283a', '#1f7a4a', '#2f6fd6', '#b8862f', '#8a3fc8', '#d6467e', '#159a8f', '#d26a1f'];

// mesma identidade da árvore 3D (se a pessoa já usou), para o nome aparecer igual
let me = JSON.parse(localStorage.getItem('arvore:eu') || 'null');
if (!me?.id) me = { id: newId(), name: '', color: COLORS[Math.floor(Math.random() * COLORS.length)] };
$('#name').value = me.name || '';
if (treeId !== DEFAULT_TREE) $('#tree-link').href = `./?arvore=${treeId}`;

const store = new Store({ backend: params.has('local') ? new LocalBackend() : new PeerBackend(), treeId, me });
window.__festa = { store };

// neve leve
{
  let h = '';
  for (let i = 0; i < 22; i++) {
    const s = 3 + Math.random() * 5;
    h += `<i style="left:${(Math.random() * 100).toFixed(1)}%;width:${s.toFixed(1)}px;height:${s.toFixed(1)}px;animation-duration:${(8 + Math.random() * 10).toFixed(1)}s;animation-delay:-${(Math.random() * 18).toFixed(1)}s"></i>`;
  }
  $('#snow').innerHTML = h;
}

let toastT = null;
function toast(text, ms = 3200) {
  const el = $('#toast');
  el.textContent = text;
  el.classList.remove('hidden');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.add('hidden'), ms);
}

function needName() {
  const n = $('#name').value.trim();
  if (!n) { toast('Escreva seu nome primeiro 🙂'); $('#name').focus(); $('#who').classList.add('shake'); setTimeout(() => $('#who').classList.remove('shake'), 500); return null; }
  me.name = n.slice(0, 24);
  localStorage.setItem('arvore:eu', JSON.stringify(me));
  return me.name;
}
$('#name').addEventListener('change', () => { if ($('#name').value.trim()) needName(); });

const escHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ---------- foto ----------
// fila das fotos escolhidas; cada uma pode ser recortada antes de mandar
let queue = [];
let cur = null; // { file, url, crop }
// prévia só do pedaço recortado
async function cropPreview(url, c) {
  const src = new Image();
  src.src = url;
  await src.decode().catch(() => {});
  const sw = src.naturalWidth * c.w, sh = src.naturalHeight * c.h;
  const k = Math.min(1, 900 / Math.max(sw, sh));
  const cv = document.createElement('canvas');
  cv.width = Math.round(sw * k); cv.height = Math.round(sh * k);
  cv.getContext('2d').drawImage(src, src.naturalWidth * c.x, src.naturalHeight * c.y, sw, sh, 0, 0, cv.width, cv.height);
  return cv.toDataURL('image/jpeg', 0.85);
}
async function showPreview() {
  const img = $('#preview-img');
  if (isFullCrop(cur.crop)) { img.src = cur.url; $('#crop-btn').textContent = '✂️ Recortar'; return; }
  img.src = await cropPreview(cur.url, cur.crop);
  $('#crop-btn').textContent = '✂️ Recortar de novo';
}
function showNext() {
  if (cur) URL.revokeObjectURL(cur.url);
  const file = queue.shift();
  cur = file ? { file, url: URL.createObjectURL(file), crop: null } : null;
  if (!cur) { $('#preview').classList.add('hidden'); return; }
  $('#preview').classList.remove('hidden');
  showPreview();
  $('#caption').value = '';
  $('#send-photo').textContent = queue.length ? `✨ Mandar (faltam ${queue.length + 1})` : '✨ Mandar para o telão';
  $('#preview').scrollIntoView({ behavior: 'smooth', block: 'center' });
}
for (const id of ['#cam', '#gal']) {
  $(id).addEventListener('change', (e) => {
    queue = [...e.target.files].filter((f) => f.type.startsWith('image/')).slice(0, 10);
    e.target.value = '';
    showNext();
  });
}
$('#crop-btn').addEventListener('click', async () => {
  if (!cur) return;
  const c = await openCropper(cur.url, cur.crop);
  if (!c || !cur) return;
  cur.crop = isFullCrop(c) ? null : c;
  showPreview();
});
$('#cancel-photo').addEventListener('click', () => { queue = []; showNext(); });
$('#send-photo').addEventListener('click', async () => {
  if (!needName()) return;
  if (!cur) return;
  const btn = $('#send-photo');
  btn.disabled = true; btn.textContent = 'Enviando…';
  try {
    // fotos do telão saem maiores que as da árvore (aparecem grandes na TV)
    const ph = await compressPhoto(cur.file, { crop: cur.crop, maxSide: 1280, targetBytes: 300 * 1024 });
    const photoId = newId();
    const okP = store.addPhoto(photoId, ph.dataUrl);
    store.addItem({ kind: 'mural', photoId, caption: $('#caption').value.trim().slice(0, 40), aspect: ph.aspect, p: [0, 0, 0] });
    toast('📸 Foto enviada! Olhe na TV 🎄');
    Promise.resolve(okP).then((ok) => { if (ok === false) toast('A internet está lenta — a foto vai chegar ao telão assim que conectar.', 5000); });
    showNext();
  } catch {
    toast('Não consegui abrir essa foto. Tente outra.');
    btn.textContent = '✨ Mandar para o telão';
  } finally {
    btn.disabled = false;
  }
});

// ---------- recado ----------
let card = 'vermelho';
for (const b of document.querySelectorAll('.pick')) {
  b.addEventListener('click', () => {
    card = b.dataset.card;
    document.querySelectorAll('.pick').forEach((x) => x.classList.toggle('sel', x === b));
  });
}
for (const b of document.querySelectorAll('.quick button')) b.addEventListener('click', () => { $('#msg').value = b.dataset.q; $('#msg').focus(); });
$('#send-msg').addEventListener('click', () => {
  if (!needName()) return;
  const msg = $('#msg').value.trim().slice(0, 400);
  if (!msg) { toast('Escreva o recado 💌'); $('#msg').focus(); return; }
  store.addItem({ kind: 'mural', msg, card, p: [0, 0, 0] });
  $('#msg').value = '';
  toast('💌 Recado enviado! Vai aparecer na TV 🎄');
});

// ---------- o que já foi mandado (com botão de apagar) ----------
// "Você mandou": o que esta pessoa mandou. "Tudo no telão": tudo da festa, para quem organiza poder tirar.
// mesmos itens que o telão mostra: fotos (da festa e da árvore), recados, cartões e presentes
const onWall = (it) => ((it.kind === 'mural' || it.kind === 'photo') && it.photoId) || (it.kind === 'mural' && it.msg) || it.kind === 'note' || it.kind === 'gift';
const short = (t, n = 60) => (t.length > n ? t.slice(0, n) + '…' : t);
function rowHtml(it, showAuthor) {
  const thumb = it.photoId ? `<img data-photo="${escHtml(it.photoId)}" alt="">`
    : it.kind === 'gift' ? '<span class="mini-card mc-dourado">🎁</span>'
    : it.kind === 'note' ? '<span class="mini-card mc-neve">📝</span>'
    : `<span class="mini-card mc-${escHtml(it.card || 'vermelho')}">💌</span>`;
  const text = it.photoId ? escHtml(it.caption || 'Foto') : it.kind === 'gift' ? `Presente para ${escHtml(it.to || '…')}` : escHtml(short(it.msg || ''));
  const tag = it.kind === 'mural' ? '' : ' · na árvore 3D';
  const who = showAuthor ? `<small>${escHtml((it.kind === 'gift' ? it.from || it.author : it.author) || 'alguém')}${tag}</small>` : '';
  const del = `<button type="button" class="del" data-del="${escHtml(it.id)}" aria-label="Apagar">🗑️</button>`;
  // foto: a linha inteira abre o editor (recortar e legenda)
  if (it.photoId) return `<div class="mine-item"><button type="button" class="edit-row" data-edit="${escHtml(it.id)}" aria-label="Editar foto">${thumb}<span class="mi-txt">${text}${who}</span><span class="pen" aria-hidden="true">✏️</span></button>${del}</div>`;
  return `<div class="mine-item">${thumb}<span class="mi-txt">${text}${who}</span>${del}</div>`;
}
let renderT = null;
function renderLists() {
  clearTimeout(renderT);
  renderT = setTimeout(() => {
    const all = [...store.items.values()].filter(onWall).sort((a, b) => (b.at || 0) - (a.at || 0));
    const mine = all.filter((it) => it.authorId === me.id);
    $('#mine').classList.toggle('hidden', !mine.length);
    $('#mine-list').innerHTML = mine.map((it) => rowHtml(it, false)).join('');
    $('#all').classList.toggle('hidden', !all.length);
    $('#all-n').textContent = all.length;
    $('#all-list').innerHTML = all.map((it) => rowHtml(it, true)).join('');
    for (const img of document.querySelectorAll('img[data-photo]')) store.getPhoto(img.dataset.photo).then((src) => { if (src) img.src = src; });
  }, 120);
}
async function askDelete(it) {
  const what = it.photoId ? 'esta foto' : it.kind === 'gift' ? 'este presente' : 'este recado';
  let extra = it.authorId === me.id ? '' : `\n(Foi mandado por ${it.author || 'outra pessoa'}.)`;
  if (it.kind !== 'mural') extra += '\nIsso também tira da árvore 3D.';
  if (!confirm(`Apagar ${what} do telão?${extra}`)) return;
  store.removeItem(it.id, { undoable: false });
  toast('🗑️ Apagado do telão');
}
// ---------- editar foto já mandada ----------
let editing = null; // { id, src, crop }
async function openEdit(it) {
  const src = await store.getPhoto(it.photoId);
  if (!src) { toast('A foto ainda não chegou — tente de novo daqui a pouco.'); return; }
  editing = { id: it.id, src, crop: null };
  $('#edit-img').src = src;
  $('#edit-cap').value = it.caption || '';
  $('#edit-crop').textContent = '✂️ Recortar';
  $('#edit-who').textContent = it.authorId === me.id ? '' : `Mandada por ${it.author || 'outra pessoa'}.`;
  $('#edit').classList.remove('hidden');
  document.body.classList.add('cropping');
}
function closeEdit() {
  editing = null;
  $('#edit').classList.add('hidden');
  document.body.classList.remove('cropping');
}
$('#edit-cancel').addEventListener('click', closeEdit);
$('#edit').addEventListener('click', (e) => { if (e.target.id === 'edit') closeEdit(); });
$('#edit-crop').addEventListener('click', async () => {
  if (!editing) return;
  const ed = editing;
  const c = await openCropper(ed.src, ed.crop);
  document.body.classList.add('cropping'); // o recorte tira a trava ao fechar; o editor continua aberto
  if (!c || editing !== ed) return;
  ed.crop = isFullCrop(c) ? null : c;
  if (!ed.crop) { $('#edit-img').src = ed.src; $('#edit-crop').textContent = '✂️ Recortar'; return; }
  $('#edit-img').src = await cropPreview(ed.src, ed.crop);
  $('#edit-crop').textContent = '✂️ Recortar de novo';
});
$('#edit-save').addEventListener('click', async () => {
  if (!editing) return;
  const it = store.items.get(editing.id);
  if (!it) { closeEdit(); toast('Essa foto foi apagada.'); return; }
  const patch = {};
  const cap = $('#edit-cap').value.trim().slice(0, 40);
  if (cap !== (it.caption || '')) patch.caption = cap;
  const btn = $('#edit-save');
  btn.disabled = true;
  try {
    if (editing.crop) {
      // recorta a foto guardada e manda como foto nova (a antiga fica sem uso)
      const blob = await (await fetch(editing.src)).blob();
      const ph = await compressPhoto(blob, { crop: editing.crop, maxSide: 1280, targetBytes: 300 * 1024 });
      const photoId = newId();
      const okP = store.addPhoto(photoId, ph.dataUrl);
      Promise.resolve(okP).then((ok) => { if (ok === false) toast('A internet está lenta — a foto nova chega ao telão assim que conectar.', 5000); });
      Object.assign(patch, { photoId, aspect: ph.aspect });
    }
    if (Object.keys(patch).length) {
      store.updateItem(it.id, patch);
      toast('✅ Foto atualizada no telão');
    }
    closeEdit();
  } catch {
    toast('Não consegui editar essa foto. Tente de novo.');
  } finally {
    btn.disabled = false;
  }
});

document.addEventListener('click', (e) => {
  const ed = e.target.closest('[data-edit]');
  if (ed) { const it = store.items.get(ed.dataset.edit); if (it) openEdit(it); return; }
  const b = e.target.closest('[data-del]');
  if (!b) return;
  const it = store.items.get(b.dataset.del);
  if (it) askDelete(it);
});
for (const ev of ['reset', 'item-added', 'item-removed', 'item-updated']) store.addEventListener(ev, renderLists);

// ---------- conexão ----------
store.addEventListener('status', ({ detail }) => {
  $('#conn').textContent = detail === 'online' ? '🟢 Conectado ao telão' : detail === 'offline' ? '🔴 Sem conexão — o que mandar fica guardado' : 'Conectando…';
});
store.addEventListener('meta', ({ detail }) => { if (detail?.title) $('#sub').textContent = `${detail.title} — mande fotos e recados, aparecem na TV na hora!`; });
store.start().catch(() => {});
