// Interação com a cena: fantasma que segue o dedo/mouse, colocar enfeites na árvore e
// presentes no chão, selecionar itens com um toque.
import * as THREE from 'three';
import { createOrnament, makePhoto, sizeOf, makeNote } from './ornaments.js';
import { createGift } from './gifts.js';
import { groundHeight } from './environment.js';

export class Placement extends EventTarget {
  constructor(stage, tree, decor, ground) {
    super();
    this.stage = stage;
    this.tree = tree;
    this.decor = decor;
    this.ground = ground;
    this.ray = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.mode = null; // { kind: 'hang'|'ground', template }
    this.ghost = null;
    this.last = null;
    const el = stage.renderer.domElement;
    el.addEventListener('pointermove', (e) => this.onMove(e));
    el.addEventListener('pointerdown', (e) => this.onDown(e));
    el.addEventListener('pointerup', (e) => this.onUp(e));
    el.addEventListener('pointerleave', () => { if (this.ghost) this.ghost.visible = false; });
  }

  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }

  begin(kind, template) {
    this.cancel(true);
    this.mode = { kind, template };
    this.ghost = this.makeGhost(template);
    this.ghost.visible = false;
    this.stage.scene.add(this.ghost);
    this.stage.renderer.domElement.style.cursor = 'crosshair';
  }

  cancel(silent) {
    if (this.ghost) {
      this.stage.scene.remove(this.ghost);
      this.ghost.traverse((o) => { if (o.isMesh && o.userData.ghostMat) o.material.dispose(); });
      this.ghost = null;
    }
    const had = !!this.mode;
    this.mode = null;
    this.stage.renderer.domElement.style.cursor = '';
    if (had && !silent) this.emit('cancel');
  }

  makeGhost(t) {
    let g;
    if (t.kind === 'gift') g = createGift(t);
    else if (t.kind === 'photo') g = makePhoto(t, t.texture || null);
    else if (t.kind === 'note') g = makeNote(t);
    else g = createOrnament(t);
    g.traverse((o) => {
      if (!o.isMesh) return;
      const mats = [].concat(o.material).map((m) => {
        const c = m.clone();
        c.transparent = true;
        c.opacity = 0.72;
        c.depthWrite = false;
        return c;
      });
      o.material = Array.isArray(o.material) ? mats : mats[0];
      o.userData.ghostMat = true;
      o.raycast = () => {};
    });
    if (t.kind !== 'gift') g.scale.setScalar(sizeOf(t) * 1.05);
    return g;
  }

  setNdc(e) {
    const r = this.stage.renderer.domElement.getBoundingClientRect();
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.stage.camera);
  }

  // onde o item ficaria se tocasse aqui
  target(e) {
    this.setNdc(e);
    if (this.mode.kind === 'hang') {
      const hit = this.ray.intersectObject(this.tree.shell, false)[0];
      if (!hit) return null;
      const p = hit.point;
      const out = new THREE.Vector3(p.x, 0, p.z);
      const r = out.length();
      if (r > 1e-3) out.divideScalar(r);
      const hookUp = this.mode.template.kind === 'photo' ? 0.09 : this.mode.template.kind === 'note' ? 0.06 : 0.055;
      const pos = new THREE.Vector3(p.x + out.x * 0.02, p.y + hookUp * sizeOf(this.mode.template), p.z + out.z * 0.02);
      return { p: pos, ry: Math.atan2(pos.x, pos.z), ok: true };
    }
    const hit = this.ray.intersectObject(this.ground, false)[0];
    if (!hit) return null;
    const p = hit.point;
    const d = Math.hypot(p.x, p.z);
    const ok = d > 0.3 && d < 1.9;
    const face = Math.atan2(this.stage.camera.position.x - p.x, this.stage.camera.position.z - p.z);
    return { p: new THREE.Vector3(p.x, groundHeight(p.x, p.z), p.z), ry: face + (Math.random() - 0.5) * 0.5, ok };
  }

  onMove(e) {
    if (!this.mode || !this.ghost) {
      if (e.pointerType === 'mouse' && !this._hoverRaf) {
        this._hoverRaf = requestAnimationFrame(() => {
          this._hoverRaf = 0;
          this.setNdc(e);
          const hit = this.ray.intersectObjects(this.decor.pickables(), true)[0];
          this.stage.renderer.domElement.style.cursor = hit ? 'pointer' : '';
        });
      }
      return;
    }
    if (e.pointerType !== 'mouse' && !this._down) return;
    const t = this.target(e);
    this.showGhost(t);
  }

  showGhost(t) {
    if (!this.ghost) return;
    if (!t) { this.ghost.visible = false; return; }
    this.ghost.visible = true;
    this.ghost.position.copy(t.p);
    this.ghost.rotation.y = t.ry;
    this.ghost.traverse((o) => { if (o.isMesh) [].concat(o.material).forEach((m) => (m.opacity = t.ok ? 0.75 : 0.25)); });
  }

  onDown(e) {
    this._down = { x: e.clientX, y: e.clientY, t: performance.now() };
  }

  onUp(e) {
    const d = this._down;
    this._down = null;
    if (!d) return;
    const moved = Math.hypot(e.clientX - d.x, e.clientY - d.y);
    if (moved > 8 || performance.now() - d.t > 600) return; // foi arrasto (girar a câmera)
    if (this.mode) {
      const t = this.target(e);
      if (!t) return this.emit('miss', { kind: this.mode.kind });
      if (!t.ok) return this.emit('miss', { kind: this.mode.kind, far: true });
      this.showGhost(t);
      this.emit('place', { p: [t.p.x, t.p.y, t.p.z], ry: t.ry, template: this.mode.template });
      return;
    }
    this.setNdc(e);
    const hit = this.ray.intersectObjects(this.decor.pickables(), true)[0];
    if (!hit && this.sceneTap?.(this.ray)) return;
    let id = null;
    for (let o = hit?.object; o; o = o.parent) if (o.userData.itemId) { id = o.userData.itemId; break; }
    this.emit(id ? 'select' : 'deselect', { id });
  }
}
