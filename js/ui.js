// Peças de interface reaproveitáveis: avisos (toasts), gavetas, janela (modal), foto em tela cheia,
// e miniaturas 3D dos enfeites para o catálogo.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createOrnament } from './ornaments.js';

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function toast(text, { action, onAction, ms = 3200 } = {}) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span>${esc(text)}</span>`;
  if (action) {
    const b = document.createElement('button');
    b.textContent = action;
    b.onclick = () => { onAction?.(); close(); };
    el.append(b);
  }
  $('#toasts').append(el);
  const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 300); };
  setTimeout(close, ms);
  while ($('#toasts').children.length > 4) $('#toasts').firstChild.remove();
  return close;
}

// ---------- gavetas ----------
let openDrawer = null;
export function toggleDrawer(name, force) {
  const el = $(`#drawer-${name}`);
  if (!el) return;
  const willOpen = force ?? !el.classList.contains('open');
  for (const d of $$('.drawer.open')) if (d !== el) d.classList.remove('open');
  el.classList.toggle('open', willOpen);
  openDrawer = willOpen ? name : null;
  for (const b of $$('.tool[data-drawer]')) b.classList.toggle('active', b.dataset.drawer === openDrawer);
  document.dispatchEvent(new CustomEvent('drawer', { detail: openDrawer }));
}
export function closeDrawers() { if (openDrawer) toggleDrawer(openDrawer, false); }
export function currentDrawer() { return openDrawer; }

// ---------- janela ----------
export function modal({ title, html, ok = 'OK', cancel = 'Cancelar', onOpen }) {
  return new Promise((resolve) => {
    const scr = $('#modal');
    $('#modal-title').textContent = title;
    $('#modal-body').innerHTML = html;
    $('#modal-ok').textContent = ok;
    $('#modal-cancel').textContent = cancel;
    $('#modal-cancel').classList.toggle('hidden', !cancel);
    scr.classList.remove('hidden');
    onOpen?.($('#modal-body'));
    const first = $('#modal-body input, #modal-body textarea');
    if (first && matchMedia('(pointer: fine)').matches) setTimeout(() => first.focus(), 50);
    const form = $('#modal-form');
    const done = (val) => {
      scr.classList.add('hidden');
      form.onsubmit = null; $('#modal-cancel').onclick = null; scr.onclick = null;
      resolve(val);
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      const data = {};
      for (const el of $$('[name]', form)) data[el.name] = el.type === 'checkbox' ? el.checked : el.value.trim();
      for (const el of $$('[data-value]', form)) if (el.classList.contains('sel')) data[el.dataset.group] = el.dataset.value;
      done(data);
    };
    $('#modal-cancel').onclick = () => done(null);
    scr.onclick = (e) => { if (e.target === scr) done(null); };
  });
}
export function isModalOpen() { return !$('#modal').classList.contains('hidden'); }

// botões de escolha única dentro de uma janela (data-group/data-value)
export function wirePickers(root) {
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-value]');
    if (!b) return;
    for (const o of $$(`[data-group="${b.dataset.group}"]`, root)) o.classList.toggle('sel', o === b);
    root.dispatchEvent(new CustomEvent('pick', { detail: { group: b.dataset.group, value: b.dataset.value } }));
  });
}

export function lightbox(src, caption) {
  const lb = $('#lightbox');
  $('#lightbox-img').src = src;
  $('#lightbox-cap').textContent = caption || '';
  lb.classList.remove('hidden');
  lb.onclick = () => lb.classList.add('hidden');
}

// ---------- miniaturas 3D do catálogo ----------
let thumbR = null, thumbScene, thumbCam;
export function ornamentThumb(item) {
  if (!thumbR) {
    thumbR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    thumbR.setSize(128, 128);
    thumbR.toneMapping = THREE.ACESFilmicToneMapping;
    thumbR.outputColorSpace = THREE.SRGBColorSpace;
    thumbScene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(thumbR);
    thumbScene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    thumbScene.environmentIntensity = 1.1;
    const key = new THREE.DirectionalLight('#fff2dc', 2.2);
    key.position.set(1, 2, 2);
    thumbScene.add(key, new THREE.AmbientLight('#8aa0d0', 0.6));
    thumbCam = new THREE.PerspectiveCamera(30, 1, 0.01, 10);
  }
  const o = createOrnament(item);
  const box = new THREE.Box3().setFromObject(o);
  const c = box.getCenter(new THREE.Vector3());
  const s = box.getSize(new THREE.Vector3());
  const r = Math.max(s.x, s.y, s.z) * 0.5;
  o.position.sub(c);
  o.rotation.y = -0.35;
  thumbScene.add(o);
  thumbCam.position.set(0, r * 0.25, r / Math.tan((15 * Math.PI) / 180) * 1.12);
  thumbCam.lookAt(0, 0, 0);
  thumbR.render(thumbScene, thumbCam);
  const url = thumbR.domElement.toDataURL('image/png');
  thumbScene.remove(o);
  return url;
}

export function initials(name) {
  const p = String(name || '?').trim().split(/\s+/);
  return ((p[0]?.[0] || '?') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
}

export function timeAgo(ms) {
  const s = (Date.now() - ms) / 1000;
  if (s < 60) return 'agora mesmo';
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  const d = Math.floor(s / 86400);
  return d === 1 ? 'ontem' : `há ${d} dias`;
}
