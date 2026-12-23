// Mural da família: um quadro de cortiça de verdade no cenário (com telhadinho nevado e
// pisca-pisca) mostrando as fotos mais recentes, e a tela do mural com todas as fotos,
// visualizador grande, apresentação de slides e "pôr fotos direto no mural".
import * as THREE from 'three';
import { photoTexture, handwriting } from './ornaments.js';
import { groundHeight } from './environment.js';

export const MURAL_POS = new THREE.Vector3(-2.75, 0, 0.55);
const MURAL_RY = 0.62;
const COLS = 4, ROWS = 3;
const CORK_W = 1.56, CORK_H = 0.92;

function hashf(s) { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h >>> 0) % 10000) / 10000; }

// fotos do mural = fotos penduradas na árvore + fotos postas só no mural, mais novas primeiro
export function muralPhotos(store) {
  return [...store.items.values()].filter((i) => (i.kind === 'photo' || i.kind === 'mural') && i.photoId).sort((a, b) => (b.at || 0) - (a.at || 0));
}

function corkTexture() {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 320;
  const g = cv.getContext('2d');
  g.fillStyle = '#a8794a'; g.fillRect(0, 0, 512, 320);
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * 512, y = Math.random() * 320, r = 0.6 + Math.random() * 2.2;
    const l = Math.random();
    g.fillStyle = l < 0.45 ? `rgba(80,48,22,${0.25 + Math.random() * 0.35})` : l < 0.8 ? `rgba(200,150,95,${0.2 + Math.random() * 0.3})` : `rgba(60,36,16,${0.4 + Math.random() * 0.3})`;
    g.beginPath(); g.ellipse(x, y, r, r * (0.6 + Math.random() * 0.6), Math.random() * 3, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function woodTexture(base = '#5b3a20') {
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 256;
  const g = cv.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 70; i++) {
    g.fillStyle = Math.random() > 0.5 ? `rgba(0,0,0,${0.1 + Math.random() * 0.2})` : `rgba(255,220,170,${0.05 + Math.random() * 0.1})`;
    g.fillRect(Math.random() * 64, 0, 0.6 + Math.random() * 2, 256);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function plaqueTexture() {
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = 160;
  const g = cv.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 160);
  gr.addColorStop(0, '#4a2c16'); gr.addColorStop(1, '#2e1a0c');
  g.fillStyle = gr; g.fillRect(0, 0, 1024, 160);
  g.font = 'italic 92px Georgia, "Times New Roman", serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillText('Mural da Família', 514, 86);
  const tg = g.createLinearGradient(0, 30, 0, 130);
  tg.addColorStop(0, '#ffe7a6'); tg.addColorStop(1, '#c99a3e');
  g.fillStyle = tg; g.fillText('Mural da Família', 512, 82);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export class MuralBoard {
  constructor(stage, store) {
    this.stage = stage;
    this.store = store;
    this.group = new THREE.Group();
    this.group.name = 'mural';
    this.group.position.set(MURAL_POS.x, groundHeight(MURAL_POS.x, MURAL_POS.z) - 0.02, MURAL_POS.z);
    this.group.rotation.y = MURAL_RY;
    stage.scene.add(this.group);
    this.textures = new Map(); // photoId -> Promise<Texture>
    this.cards = new THREE.Group();
    this.bulbs = [];
    this.build();
    this.group.add(this.cards);
    stage.onUpdate((dt, t) => this.update(t));
  }

  build() {
    const g = this.group;
    const shadows = this.stage.q.shadows;
    const dark = new THREE.MeshStandardMaterial({ map: woodTexture('#4d301a'), roughness: 0.85 });
    const frameM = new THREE.MeshStandardMaterial({ map: woodTexture('#6b4526'), roughness: 0.7 });
    const snowM = new THREE.MeshStandardMaterial({ color: '#c9d3e2', roughness: 0.95 });
    const add = (geo, m, x, y, z, cast = true) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = shadows && cast; o.receiveShadow = shadows; g.add(o); return o; };
    // postes
    for (const x of [-0.86, 0.86]) {
      add(new THREE.BoxGeometry(0.075, 2.0, 0.075), dark, x, 1.0, -0.02);
      const mound = add(new THREE.SphereGeometry(0.16, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), snowM, x, 0.0, -0.02, false);
      mound.scale.set(1, 0.45, 1);
    }
    // quadro: moldura + cortiça
    const by = 1.12;
    add(new THREE.BoxGeometry(CORK_W + 0.14, CORK_H + 0.14, 0.05), frameM, 0, by, 0);
    const cork = add(new THREE.PlaneGeometry(CORK_W, CORK_H), new THREE.MeshStandardMaterial({ map: corkTexture(), roughness: 0.95 }), 0, by, 0.0255, false);
    cork.receiveShadow = shadows;
    this.boardY = by;
    // filete de neve em cima da moldura
    add(new THREE.BoxGeometry(CORK_W + 0.16, 0.025, 0.07), snowM, 0, by + CORK_H / 2 + 0.08, 0.005, false);
    // placa com o nome
    add(new THREE.BoxGeometry(0.98, 0.17, 0.035), frameM, 0, by + CORK_H / 2 + 0.2, 0.0);
    add(new THREE.PlaneGeometry(0.94, 0.147), new THREE.MeshStandardMaterial({ map: plaqueTexture(), roughness: 0.5, metalness: 0.2 }), 0, by + CORK_H / 2 + 0.2, 0.0182, false);
    // telhadinho de duas águas com neve
    const roofY = by + CORK_H / 2 + 0.36;
    for (const s of [-1, 1]) {
      const r = add(new THREE.BoxGeometry(1.06, 0.03, 0.42), dark, s * 0.49, roofY, 0.04);
      r.rotation.z = -s * 0.33;
      const sn = add(new THREE.BoxGeometry(1.06, 0.04, 0.44), snowM, s * 0.49 - s * 0.006, roofY + 0.03, 0.04, false);
      sn.rotation.z = -s * 0.33;
    }
    // pisca-pisca na beira do telhado
    const bulbGeo = new THREE.SphereGeometry(0.014, 8, 6);
    const cols = ['#ffcf7a', '#ff5a5a', '#7dff9a', '#6fb8ff', '#ffd94d', '#ff8ae6'];
    const n = 15;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const x = -0.98 + u * 1.96;
      const roofAt = roofY + 0.33 * (0.98 - Math.abs(x)) * 0.98 - 0.06;
      const sag = Math.sin(((u * (n - 1)) % 1 + 0.5) * Math.PI) * 0.0;
      const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(cols[i % cols.length]).multiplyScalar(3) });
      const b = new THREE.Mesh(bulbGeo, m);
      b.position.set(x, roofAt - 0.04 - sag, 0.27);
      b.userData.base = m.color.clone();
      b.userData.ph = Math.random() * 6.28;
      g.add(b);
      this.bulbs.push(b);
    }
    // luz quente que ilumina as fotos
    const lamp = new THREE.PointLight('#ffd9a8', 0.55, 3.2, 1.6);
    lamp.position.set(0, by + 0.2, 1.05);
    g.add(lamp);
    this.lamp = lamp;
  }

  update(t) {
    for (const b of this.bulbs) {
      const k = 0.55 + 0.45 * Math.max(0, Math.sin(t * 1.3 + b.userData.ph));
      b.material.color.copy(b.userData.base).multiplyScalar(k);
    }
  }

  texture(photoId) {
    if (!this.textures.has(photoId)) {
      this.textures.set(photoId, this.store.getPhoto(photoId).then((src) => (src ? photoTexture(src) : null)).catch(() => null));
    }
    return this.textures.get(photoId);
  }

  refresh() {
    clearTimeout(this._t);
    this._t = setTimeout(() => this._refresh(), 250);
  }

  _refresh() {
    const list = muralPhotos(this.store).slice(0, COLS * ROWS);
    const key = list.map((p) => p.id + (p.caption || '')).join('|');
    if (key === this._key) return;
    this._key = key;
    for (const c of [...this.cards.children]) {
      this.cards.remove(c);
      c.traverse((o) => { if (o.isMesh && o.userData.own) { o.geometry.dispose(); o.material.map?.dispose?.(); o.material.dispose(); } });
    }
    // libera texturas de fotos que saíram do quadro
    const keep = new Set(list.map((p) => p.photoId));
    for (const [id, pr] of this.textures) if (!keep.has(id)) { pr.then((t) => t?.dispose()); this.textures.delete(id); }

    const frameM = new THREE.MeshStandardMaterial({ color: '#d9d3c6', roughness: 0.8 });
    const pinGeo = new THREE.SphereGeometry(0.011, 10, 8);
    const pinM = [new THREE.MeshStandardMaterial({ color: '#c8283a', roughness: 0.3, metalness: 0.1 }), new THREE.MeshStandardMaterial({ color: '#2f6fd6', roughness: 0.3 }), new THREE.MeshStandardMaterial({ color: '#e8c26e', roughness: 0.25, metalness: 0.5 })];
    const W = 0.24, H = 0.27, PIC = 0.205;
    const slotW = CORK_W / COLS, slotH = CORK_H / ROWS;
    const cards = list.length ? list : [null];
    cards.forEach((p, i) => {
      const c = new THREE.Group();
      const col = list.length ? i % COLS : 1.5, row = list.length ? Math.floor(i / COLS) : 1;
      const r = p ? hashf(p.id) : 0.5;
      c.position.set(-CORK_W / 2 + slotW * (col + 0.5) + (r - 0.5) * 0.04, this.boardY + CORK_H / 2 - slotH * (row + 0.5) + (hashf(r) - 0.5) * 0.03, 0.03 + i * 0.0004);
      c.rotation.z = (r - 0.5) * 0.2;
      const frame = new THREE.Mesh(new THREE.PlaneGeometry(W, H), frameM);
      c.add(frame);
      if (p) {
        const picM = new THREE.MeshStandardMaterial({ color: '#9aa4b5', roughness: 0.5 });
        const pic = new THREE.Mesh(new THREE.PlaneGeometry(PIC, PIC), picM);
        pic.position.set(0, H / 2 - 0.0175 - PIC / 2, 0.0008);
        pic.userData.own = true;
        c.add(pic);
        this.texture(p.photoId).then((t) => { if (t && pic.parent) { picM.map = t; picM.color.set('#ffffff'); picM.needsUpdate = true; } });
        const capText = p.caption || p.author || '';
        if (capText) {
          const cap = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.92, 0.042), new THREE.MeshStandardMaterial({ map: handwriting(capText, 512, 92, '#2b2b2b'), transparent: true, roughness: 0.8 }));
          cap.position.set(0, -H / 2 + 0.027, 0.0008);
          cap.userData.own = true;
          c.add(cap);
        }
      } else {
        const msg = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.9, H * 0.8), new THREE.MeshStandardMaterial({ map: handwriting('Ponha aqui a primeira foto da família!', 360, 400, '#3a2a16'), transparent: true, roughness: 0.8 }));
        msg.position.z = 0.0008;
        msg.userData.own = true;
        c.add(msg);
      }
      const pin = new THREE.Mesh(pinGeo, pinM[Math.floor(r * 3)]);
      pin.position.set(0, H / 2 - 0.012, 0.01);
      c.add(pin);
      this.cards.add(c);
    });
  }

  hit(ray) { return ray.intersectObject(this.group, true).length > 0; }

  // ponto para a câmera olhar o mural de frente
  viewPose() {
    const target = new THREE.Vector3(0, this.boardY, 0).applyMatrix4(this.group.matrixWorld);
    const front = new THREE.Vector3(0, 0, 1).applyQuaternion(this.group.quaternion);
    // distância para o quadro (com o telhado) caber inteiro, em pé ou deitado
    const cam = this.stage.camera;
    const vh = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    const dist = Math.max(2.0, 1.25 / (vh * cam.aspect), 1.3 / vh);
    return { target, position: target.clone().addScaledVector(front, dist).add(new THREE.Vector3(0, 0.1, 0)) };
  }
}

// ---------- tela do mural ----------
export function initMuralUI({ store, board, $, $$, esc, toast, modal, compressPhoto, newId, timeAgo, goTo, sfx, me }) {
  const scr = $('#mural');
  const viewer = $('#viewer');
  let tab = 'fotos';
  let list = [];
  let idx = 0;
  let showT = null;

  function open(which = 'fotos') {
    tab = which;
    scr.classList.remove('hidden');
    render();
  }
  function close() { scr.classList.add('hidden'); stopShow(); }

  function render() {
    list = muralPhotos(store);
    const notes = [...store.items.values()].filter((i) => i.kind === 'note' || (i.kind === 'ornament' && i.msg) || i.kind === 'gift' || (i.kind === 'mural' && !i.photoId && i.msg)).sort((a, b) => (b.at || 0) - (a.at || 0));
    $('#mural-nfotos').textContent = list.length || '';
    $('#mural-nrec').textContent = notes.length || '';
    for (const b of $$('.mural-tabs button')) b.classList.toggle('sel', b.dataset.tab === tab);
    $('#mural-grid').classList.toggle('hidden', tab !== 'fotos');
    $('#mural-notes').classList.toggle('hidden', tab !== 'recados');
    $('#mural-show').classList.toggle('hidden', tab !== 'fotos' || list.length < 2);
    $('#mural-video').classList.toggle('hidden', tab !== 'fotos' || !list.length);
    const empty = $('#mural-empty');
    if (tab === 'fotos') {
      empty.innerHTML = 'Ainda não tem fotos no mural.<br>Toque em <b>➕ Pôr fotos</b> e escolha fotos do celular ou do computador!';
      empty.classList.toggle('hidden', list.length > 0);
      $('#mural-grid').innerHTML = list.map((p, i) => {
        const r = (hashf(p.id) - 0.5) * 7;
        const pin = ['red', 'blue', 'gold'][Math.floor(hashf(p.id + 'x') * 3)];
        return `<button class="pol pin-${pin}" data-i="${i}" style="--r:${r.toFixed(2)}deg">
          <img alt="" data-photo="${p.photoId}" loading="lazy">
          <span class="pol-cap">${esc(p.caption || '')}</span>
          <span class="pol-meta">${esc(p.author || '')} · ${timeAgo(p.at || Date.now())}${p.kind === 'photo' ? ' · 🎄' : ''}</span>
        </button>`;
      }).join('');
      for (const img of $$('#mural-grid img')) store.getPhoto(img.dataset.photo).then((src) => { if (src) img.src = src; });
    } else {
      empty.innerHTML = 'Nenhum recado ainda. Toque em <b>💌 Recado</b> na barra para escrever um!';
      empty.classList.toggle('hidden', notes.length > 0);
      $('#mural-notes').innerHTML = notes.map((n) => `<button class="sticky" data-id="${n.id}" style="--r:${((hashf(n.id) - 0.5) * 5).toFixed(2)}deg">
        <p>${n.kind === 'mural' ? `💌 “${esc(n.msg)}”<br><small>(recado do telão da festa)</small>` : n.kind === 'gift' ? `🎁 Presente para <b>${esc(n.to || '…')}</b><br><small>(abra embaixo da árvore para ler)</small>` : `“${esc(n.msg)}”`}</p>
        <span>${esc(n.kind === 'gift' ? n.from || n.author : n.author)} · ${timeAgo(n.at || Date.now())}</span></button>`).join('');
    }
  }

  // ---------- visualizador ----------
  function show(i) {
    if (!list.length) return;
    idx = (i + list.length) % list.length;
    const p = list[idx];
    const img = $('#viewer-img');
    img.classList.add('fading');
    store.getPhoto(p.photoId).then((src) => {
      if (list[idx] !== p) return;
      const done = () => img.classList.remove('fading');
      if (!src) { img.removeAttribute('src'); done(); return; }
      const pre = new Image();
      pre.onload = () => { img.src = src; requestAnimationFrame(done); };
      pre.src = src;
      $('#viewer-dl').href = src;
      $('#viewer-dl').download = `${(p.caption || 'foto-da-familia').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'foto'}.jpg`;
    });
    $('#viewer-cap').textContent = p.caption || '';
    $('#viewer-meta').textContent = `${p.author || ''} · ${timeAgo(p.at || Date.now())}${p.kind === 'photo' ? ' · pendurada na árvore' : ' · no mural'}`;
    $('#viewer-count').textContent = `${idx + 1} / ${list.length}`;
    $('#viewer-tree').classList.toggle('hidden', p.kind !== 'photo');
    viewer.classList.remove('hidden');
  }
  function closeViewer() { viewer.classList.add('hidden'); stopShow(); }
  function startShow() {
    stopShow();
    if (viewer.classList.contains('hidden')) show(0);
    showT = setInterval(() => show(idx + 1), 5000);
    $('#viewer-play').textContent = '⏸';
    $('#viewer-play').title = 'Pausar apresentação';
    viewer.classList.add('playing');
  }
  function stopShow() {
    clearInterval(showT); showT = null;
    $('#viewer-play').textContent = '▶';
    $('#viewer-play').title = 'Apresentação de slides';
    viewer.classList.remove('playing');
  }

  // ---------- pôr fotos direto no mural ----------
  async function addPhotos(files) {
    files = files.slice(0, 12);
    let n = 0;
    for (let k = 0; k < files.length; k++) {
      let ph;
      const closeT = toast(`Preparando a foto ${files.length > 1 ? `${k + 1} de ${files.length}` : ''}…`, { ms: 10000 });
      try { ph = await compressPhoto(files[k]); } catch (err) { closeT(); toast(err.message || 'Não consegui abrir essa foto'); continue; }
      closeT();
      const r = await modal({
        title: '📌 Pôr no mural',
        html: `<div class="preview-polaroid"><img src="${ph.dataUrl}" alt=""></div>
               <label for="m-cap">Legenda (opcional)</label>
               <input id="m-cap" name="caption" maxlength="40" placeholder="Ex.: Ceia de 2018 na casa da vó">`,
        ok: 'Pôr no mural', cancel: k < files.length - 1 ? 'Pular' : 'Cancelar',
      });
      if (!r) continue;
      const photoId = newId();
      store.addPhoto(photoId, ph.dataUrl).then((ok) => { if (ok === false && store.status === 'online') toast('A foto demorou para subir; vou tentar de novo.'); });
      store.addItem({ kind: 'mural', photoId, caption: r.caption?.slice(0, 40) || '', aspect: ph.aspect, p: [0, 0, 0] });
      n++;
      sfx?.tink?.();
    }
    if (n) { toast(n > 1 ? `${n} fotos no mural! 📌` : 'Foto no mural! 📌', { ms: 2600 }); tab = 'fotos'; render(); }
  }

  // ---------- eventos ----------
  $('#mural-close').addEventListener('click', close);
  scr.addEventListener('click', (e) => { if (e.target === scr) close(); });
  $('.mural-tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { tab = b.dataset.tab; render(); } });
  $('#mural-grid').addEventListener('click', (e) => { const b = e.target.closest('.pol'); if (b) show(+b.dataset.i); });
  $('#mural-notes').addEventListener('click', (e) => { const b = e.target.closest('.sticky'); if (b && store.items.get(b.dataset.id)?.kind !== 'mural') { close(); goTo(b.dataset.id); } });
  $('#mural-add').addEventListener('click', () => $('#mural-input').click());
  $('#mural-input').addEventListener('change', (e) => { const f = [...e.target.files]; e.target.value = ''; if (f.length) addPhotos(f); });
  $('#mural-show').addEventListener('click', () => startShow());
  $('#viewer-prev').addEventListener('click', (e) => { e.stopPropagation(); stopShow(); show(idx - 1); });
  $('#viewer-next').addEventListener('click', (e) => { e.stopPropagation(); stopShow(); show(idx + 1); });
  $('#viewer-close').addEventListener('click', closeViewer);
  $('#viewer-play').addEventListener('click', () => (showT ? stopShow() : startShow()));
  $('#viewer-tree').addEventListener('click', () => { const p = list[idx]; closeViewer(); close(); if (p) goTo(p.id); });
  $('#viewer-del').addEventListener('click', async () => {
    const p = list[idx];
    if (!p) return;
    stopShow();
    const mine = p.authorId === me.id;
    const r = await modal({ title: 'Tirar esta foto?', html: `<p>${mine ? 'A foto' : `A foto que <b>${esc(p.author || 'alguém')}</b> colocou`} sai do mural${p.kind === 'photo' ? ' e da árvore' : ''} para todo mundo.</p>`, ok: 'Tirar', cancel: 'Deixar' });
    if (!r) return;
    store.removeItem(p.id);
    toast('Foto retirada', { action: 'Desfazer', onAction: () => store.undo(), ms: 4000 });
    list = muralPhotos(store);
    if (!list.length) closeViewer(); else show(Math.min(idx, list.length - 1));
  });
  viewer.addEventListener('click', (e) => { if (e.target === viewer || e.target.id === 'viewer-stage') closeViewer(); });
  // deslizar o dedo para trocar de foto
  let sx = null;
  viewer.addEventListener('pointerdown', (e) => { sx = e.clientX; });
  viewer.addEventListener('pointerup', (e) => {
    if (sx == null) return;
    const dx = e.clientX - sx; sx = null;
    if (Math.abs(dx) > 50) { stopShow(); show(idx + (dx < 0 ? 1 : -1)); }
  });
  addEventListener('keydown', (e) => {
    if (!$('#modal').classList.contains('hidden') || e.target.matches?.('input, textarea')) return;
    if (!viewer.classList.contains('hidden')) {
      if (e.key === 'ArrowRight') { stopShow(); show(idx + 1); }
      else if (e.key === 'ArrowLeft') { stopShow(); show(idx - 1); }
      else if (e.key === 'Escape') closeViewer();
      else if (e.key === ' ') { e.preventDefault(); showT ? stopShow() : startShow(); }
      e.stopImmediatePropagation();
    } else if (!scr.classList.contains('hidden') && e.key === 'Escape') { close(); e.stopImmediatePropagation(); }
  }, true);

  const refresh = () => { board.refresh(); if (!scr.classList.contains('hidden')) render(); };
  return { open, close, refresh, isOpen: () => !scr.classList.contains('hidden') || !viewer.classList.contains('hidden') };
}
