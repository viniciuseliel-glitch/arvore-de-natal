// Liga os itens do store aos objetos 3D: cria, anima (cair/balançar), remove, estrela do topo,
// faíscas quando alguém pendura algo, presentes que abrem.
import * as THREE from 'three';
import { createOrnament, makePhoto, makePhotoLite, photoTexture, sizeOf, makeTopper, disposeOrnament } from './ornaments.js';
import { createGift } from './gifts.js';
import { groundHeight } from './environment.js';
import { TREE_H } from './tree.js';

// quantas fotos do mural cabem na árvore em cada qualidade (as mais novas têm preferência)
const MURAL_MAX = { alto: 220, medio: 150, leve: 90, tv: 40 };

export class Decor {
  constructor(stage, store, tree = null) {
    this.tree = tree;
    this.slots = new Map();   // fotos do mural penduradas sozinhas: id -> lugar na árvore
    this.stage = stage;
    this.store = store;
    this.group = new THREE.Group();
    this.group.name = 'enfeites';
    stage.scene.add(this.group);
    this.objects = new Map();
    this.anims = new Set();
    this.selected = null;
    this.setTopper('dourada');
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.finishAnims(); });
    stage.onUpdate((dt, t) => this.update(dt, t));
  }

  build(item) {
    let obj;
    if (item.kind === 'gift') {
      obj = createGift(item);
      obj.position.set(item.p[0], groundHeight(item.p[0], item.p[2]) - 0.005, item.p[2]);
      obj.rotation.y = item.ry || 0;
    } else {
      obj = item.auto ? makePhotoLite(item) : item.kind === 'photo' ? makePhoto(item, null) : createOrnament(item);
      obj.position.fromArray(item.p);
      // fotos e recados são planos: ficam um pouco à frente das pontas para nenhuma agulha cobrir
      if (item.kind !== 'ornament') {
        const r = Math.hypot(item.p[0], item.p[2]) || 1;
        obj.position.x += (item.p[0] / r) * 0.07;
        obj.position.z += (item.p[2] / r) * 0.07;
      }
      obj.rotation.y = Math.atan2(item.p[0], item.p[2]) + (item.kind === 'ornament' ? (hashf(item.id) - 0.5) * 1.2 : 0);
      obj.scale.setScalar(sizeOf(item));
      if (item.kind === 'photo' && item.photoId) {
        this.store.getPhoto(item.photoId).then((d) => photoTexture(d, item.auto ? 256 : 512)).then((tex) => {
          if (!tex || !this.objects.has(item.id)) return;
          const m = obj.userData.picMat;
          m.map = tex; m.color.set(item.auto ? '#d6d6d6' : '#ffffff'); m.needsUpdate = true;
        });
      }
    }
    obj.traverse((o) => { if (o.isMesh) { o.castShadow = this.stage.q.shadows && item.kind === 'gift'; o.userData.itemId = item.id; } });
    obj.userData.itemId = item.id;
    obj.userData.kind = item.kind;
    obj.userData.baseScale = obj.scale.x;
    obj.userData.swing = { amp: 0.02, phase: hashf(item.id + 'p') * 6.28, freq: 1.4 + hashf(item.id + 'f') * 0.8, rx: 0, rz: 0 };
    return obj;
  }

  add(item, { animate = true, remote = false } = {}) {
    if (this.objects.has(item.id)) return;
    if (item.kind === 'mural') {
      if (!item.photoId || !(item = this.hangAuto(item))) return;   // recado do telão, ou árvore cheia
    }
    const obj = this.build(item);
    this.objects.set(item.id, obj);
    this.group.add(obj);
    // aba escondida: sem animação (o presente vai direto para o chão)
    if (animate && !document.hidden) this.dropIn(obj, item.kind === 'gift');
    if (remote) this.sparkle(obj.getWorldPosition(new THREE.Vector3()));
  }

  remove(id, { animate = true } = {}) {
    const obj = this.objects.get(id);
    if (!obj) return;
    this.objects.delete(id);
    this.slots.delete(id);
    if (this.selected === id) this.selected = null;
    const done = () => { this.group.remove(obj); disposeOrnament(obj); };
    if (!animate) return done();
    const s0 = obj.scale.x;
    this.tween(0.35, (e) => obj.scale.setScalar(s0 * (1 - e)), done);
  }

  // termina na hora qualquer animação pendente (usado quando a aba volta a ficar visível)
  finishAnims() {
    for (const a of [...this.anims]) { a.fn(a.ease(1)); this.anims.delete(a); a.done?.(); }
  }

  reset(items) {
    for (const id of [...this.objects.keys()]) this.remove(id, { animate: false });
    for (const it of items) if (it.kind !== 'mural') this.add(it, { animate: false });
    // fotos do mural: as mais novas até o limite, penduradas da mais antiga para a mais nova
    const wall = items.filter((i) => i.kind === 'mural' && i.photoId).sort((a, b) => (a.at || 0) - (b.at || 0));
    for (const it of wall.slice(-this.muralMax())) this.add(it, { animate: false });
  }

  // realidade aumentada: só as 30 fotos do mural mais novas, para não pesar no celular
  arLite(on) {
    const ids = [...this.slots.keys()], from = on ? ids.length - 30 : 0;
    ids.forEach((id, i) => { const o = this.objects.get(id); if (o) o.visible = i >= from; });
  }

  muralMax() { return MURAL_MAX[this.stage.qualityKey] || 90; }

  // escolhe um lugar livre na árvore para uma foto do mural (não muda nada no servidor)
  hangAuto(item) {
    if (!this.tree) return null;
    if (this.slots.size >= this.muralMax()) this.remove(this.slots.keys().next().value, { animate: false });
    const used = new Set(this.slots.values());
    const busy = [...this.store.items.values()].filter((i) => i.kind !== 'mural' && i.kind !== 'gift' && Array.isArray(i.p)).map((i) => i.p);
    let best = null;
    for (let n = 0; n < 700; n++) {
      if (used.has(n)) continue;
      const p = this.slotPos(n);
      best = best || [n, p];
      if (busy.every((b) => Math.hypot(b[0] - p[0], b[1] - p[1], b[2] - p[2]) > 0.13)) { best = [n, p]; break; }
    }
    this.slots.set(item.id, best[0]);
    return { ...item, kind: 'photo', p: best[1], auto: true };
  }
  // lugares bem espalhados pela copa (sequência R2): mais fotos embaixo, onde a árvore é larga
  slotPos(n) {
    const u = (0.5 + n * 0.7548776662) % 1, v = (0.5 + n * 0.5698402910) % 1;
    const y = 0.56 + (TREE_H - 0.42 - 0.56) * (1 - Math.sqrt(1 - v * 0.97));
    const a = u * Math.PI * 2, r = Math.max(0.05, this.tree.outerR(y)) + 0.005;
    return [Math.sin(a) * r, y + 0.075, Math.cos(a) * r];
  }

  dropIn(obj, isGift) {
    const s = obj.userData.baseScale;
    if (isGift) {
      const y0 = obj.position.y;
      obj.position.y = y0 + 1.2;
      this.tween(0.7, (e) => {
        obj.position.y = y0 + 1.2 * (1 - e);
        const sq = e > 0.85 ? 1 - Math.sin(((e - 0.85) / 0.15) * Math.PI) * 0.12 : 1;
        obj.scale.set(s / Math.sqrt(sq), s * sq, s / Math.sqrt(sq));
      }, () => obj.scale.setScalar(s), (t) => t * t);
    } else {
      obj.scale.setScalar(0.001);
      obj.userData.swing.amp = 0.55;
      this.tween(0.6, (e) => obj.scale.setScalar(s * e), null, backOut);
    }
  }

  tween(dur, fn, done, ease = (t) => 1 - Math.pow(1 - t, 3)) {
    const a = { t0: performance.now(), dur, fn, done, ease };
    this.anims.add(a);
  }

  sparkle(atWorld) {
    const N = 46;
    // coordenadas do grupo dos enfeites (que pode estar na sua sala, em realidade aumentada)
    const at = this.group.worldToLocal(atWorld.clone());
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(N * 3), vel = [];
    for (let i = 0; i < N; i++) {
      pos.set([at.x, at.y, at.z], i * 3);
      vel.push(new THREE.Vector3().randomDirection().multiplyScalar(0.25 + Math.random() * 0.45));
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({ color: new THREE.Color('#ffe6a0').multiplyScalar(3), size: 0.025, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(g, m);
    this.group.add(pts);
    this.tween(1.3, (e) => {
      for (let i = 0; i < N; i++) {
        const v = vel[i];
        pos[i * 3] = at.x + v.x * e; pos[i * 3 + 1] = at.y + v.y * e - 0.2 * e * e; pos[i * 3 + 2] = at.z + v.z * e;
      }
      g.attributes.position.needsUpdate = true;
      m.opacity = 1 - e;
    }, () => { this.group.remove(pts); g.dispose(); m.dispose(); }, (t) => 1 - Math.pow(1 - t, 2));
  }

  openGift(id) {
    const obj = this.objects.get(id);
    const lid = obj?.userData.lid;
    if (!lid || obj.userData.opening) return;
    obj.userData.opening = true;
    const y0 = lid.position.y;
    this.tween(0.9, (e) => {
      lid.position.y = y0 + Math.sin(e * Math.PI) * 0.18 + e * 0.02;
      lid.rotation.z = Math.sin(e * Math.PI) * 0.5;
    }, () => { lid.position.y = y0; lid.rotation.z = 0; obj.userData.opening = false; });
    const p = obj.getWorldPosition(new THREE.Vector3());
    p.y += obj.userData.height + 0.05;
    this.sparkle(p);
  }

  setTopper(kind) {
    if (this.topperKind === kind) return;
    this.topperKind = kind;
    if (this.topper) { this.group.remove(this.topper); }
    this.topper = makeTopper(kind);
    this.topper.position.set(0, TREE_H + 0.06, 0);
    this.group.add(this.topper);
  }

  select(id) {
    this.selected = id;
  }

  pickables() { return [...this.objects.values()]; }

  update(dt, t) {
    // animações pelo relógio real: se a aba pausar, terminam no lugar certo ao voltar
    const now = performance.now();
    for (const a of [...this.anims]) {
      const k = Math.min(1, (now - a.t0) / 1000 / a.dur);
      a.fn(a.ease(k));
      if (k >= 1) { this.anims.delete(a); a.done?.(); }
    }
    const wind = Math.sin(t * 0.37) * 0.5 + Math.sin(t * 0.13) * 0.5;
    for (const [id, o] of this.objects) {
      const s = o.userData.swing;
      if (o.userData.kind === 'gift') {
        if (id === this.selected) o.scale.setScalar(o.userData.baseScale * (1 + Math.sin(t * 5) * 0.02));
        continue;
      }
      if (s.amp > 0.022) s.amp *= Math.pow(0.35, dt);
      const amp = s.amp + 0.012 * (1 + wind);
      o.rotation.x = Math.sin(t * s.freq + s.phase) * amp;
      o.rotation.z = Math.cos(t * s.freq * 0.83 + s.phase) * amp * 0.7;
      if (id === this.selected) {
        const k = o.userData.baseScale * (1.12 + Math.sin(t * 5) * 0.05);
        o.scale.setScalar(k);
      } else if (!this.animating(o) && o.scale.x !== o.userData.baseScale && o.userData.baseScale) {
        o.scale.setScalar(THREE.MathUtils.lerp(o.scale.x, o.userData.baseScale, Math.min(1, dt * 10)));
      }
    }
    if (this.topper) {
      const u = this.topper.userData;
      this.topper.rotation.y = Math.sin(t * 0.4) * 0.35;
      u.rays.material.rotation = t * 0.05;
      const pulse = 0.85 + 0.15 * Math.sin(t * 1.7);
      u.rays.material.opacity = pulse;
      u.light.intensity = 1.4 * pulse;
    }
  }

  animating(o) {
    return o.scale.x < o.userData.baseScale * 0.98 && this.anims.size > 0;
  }
}

function backOut(t) { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
function hashf(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; }
