// Página dos convidados (festa.html): manda foto e recado de Natal para o telão (tv.html).
// Tudo entra na mesma árvore como item 'mural' (não fica pendurado na árvore 3D).
import { Store, newId } from './store.js';
import { PeerBackend } from './sync-peer.js';
import { LocalBackend } from './sync-local.js';
import { DEFAULT_TREE } from './config.js';
import { compressPhoto } from './photos.js';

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

function addMine(html) {
  $('#mine').classList.remove('hidden');
  const d = document.createElement('div');
  d.className = 'mine-item';
  d.innerHTML = html;
  $('#mine-list').prepend(d);
}
const escHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ---------- foto ----------
let queue = [];
async function showNext() {
  const file = queue.shift();
  if (!file) { $('#preview').classList.add('hidden'); return; }
  $('#preview').classList.remove('hidden');
  $('#preview-img').src = URL.createObjectURL(file);
  $('#preview').dataset.ready = '';
  $('#caption').value = '';
  $('#send-photo').textContent = queue.length ? `✨ Mandar (faltam ${queue.length + 1})` : '✨ Mandar para o telão';
  $('#preview').scrollIntoView({ behavior: 'smooth', block: 'center' });
  showNext.file = file;
}
for (const id of ['#cam', '#gal']) {
  $(id).addEventListener('change', (e) => {
    queue = [...e.target.files].filter((f) => f.type.startsWith('image/')).slice(0, 10);
    e.target.value = '';
    showNext();
  });
}
$('#cancel-photo').addEventListener('click', () => { queue = []; showNext(); });
$('#send-photo').addEventListener('click', async () => {
  if (!needName()) return;
  const file = showNext.file;
  if (!file) return;
  const btn = $('#send-photo');
  btn.disabled = true; btn.textContent = 'Enviando…';
  try {
    const ph = await compressPhoto(file);
    const photoId = newId();
    const okP = store.addPhoto(photoId, ph.dataUrl);
    store.addItem({ kind: 'mural', photoId, caption: $('#caption').value.trim().slice(0, 40), aspect: ph.aspect, p: [0, 0, 0] });
    addMine(`<img src="${ph.dataUrl}" alt=""><span>${escHtml($('#caption').value.trim() || 'Foto')}</span>`);
    toast('📸 Foto enviada! Olhe na TV 🎄');
    okP.then((ok) => { if (ok === false) toast('A internet está lenta — a foto vai chegar ao telão assim que conectar.', 5000); });
    showNext.file = null;
    showNext();
  } catch {
    toast('Não consegui abrir essa foto. Tente outra.');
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
  addMine(`<span class="mini-card mc-${card}">💌</span><span>${escHtml(msg.length > 60 ? msg.slice(0, 60) + '…' : msg)}</span>`);
  $('#msg').value = '';
  toast('💌 Recado enviado! Vai aparecer na TV 🎄');
});

// ---------- conexão ----------
store.addEventListener('status', ({ detail }) => {
  $('#conn').textContent = detail === 'online' ? '🟢 Conectado ao telão' : detail === 'offline' ? '🔴 Sem conexão — o que mandar fica guardado' : 'Conectando…';
});
store.addEventListener('meta', ({ detail }) => { if (detail?.title) $('#sub').textContent = `${detail.title} — mande fotos e recados, aparecem na TV na hora!`; });
store.start().catch(() => {});
