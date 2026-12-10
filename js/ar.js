// Realidade aumentada: põe a árvore da família (com enfeites, fotos, presentes e pisca-pisca)
// no chão da sua sala, pela câmera do celular. WebXR "immersive-ar" com hit-test
// (Chrome no Android com o Google Play Services para RA). Sem suporte → explica o porquê.
import * as THREE from 'three';
import { groundHeight } from './environment.js';
import { TREE_H } from './tree.js';

const MIN_S = 0.12, MAX_S = 1.0;   // de árvore de mesa (~30 cm) a tamanho real (~2,7 m com a estrela)
const FULL_H = TREE_H + 0.3;

export async function arSupport() {
  if (!window.isSecureContext) return { ok: false, why: 'insecure' };
  if (!navigator.xr?.isSessionSupported) {
    const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    return { ok: false, why: ios ? 'ios' : /Android/i.test(navigator.userAgent) ? 'android-old' : 'desktop' };
  }
  try {
    if (await navigator.xr.isSessionSupported('immersive-ar')) return { ok: true };
  } catch {}
  return { ok: false, why: /Android/i.test(navigator.userAgent) ? 'android-noar' : 'desktop' };
}

export const AR_WHY = {
  insecure: 'A realidade aumentada só funciona no site publicado (https).',
  ios: 'No iPhone e no iPad o Safari ainda não deixa sites usarem a realidade aumentada. Abra o link num celular Android com o Chrome para ver a árvore na sua sala.',
  'android-old': 'Este navegador não tem realidade aumentada. Abra o link no Google Chrome atualizado.',
  'android-noar': 'Este celular não está pronto para realidade aumentada. Instale ou atualize o app “Google Play Services para RA” na Play Store e abra o link no Chrome.',
  desktop: 'A realidade aumentada usa a câmera do celular. Abra este link num celular Android com o Chrome para colocar a árvore na sua sala.',
};

function snowPatch() {
  // tapetinho de neve redondo embaixo da árvore, com borda que some no chão
  const geo = new THREE.CircleGeometry(2.05, 72, 0, Math.PI * 2);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z);
    p.setY(i, Math.max(0, groundHeight(x, z)) * (1 - THREE.MathUtils.smoothstep(d, 1.2, 2.05)) + 0.004);
  }
  geo.computeVertexNormals();
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 40, 128, 128, 128);
  gr.addColorStop(0, '#fff'); gr.addColorStop(0.62, '#fff'); gr.addColorStop(0.86, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  // bordas irregulares
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 160; i++) {
    const a = Math.random() * Math.PI * 2, r = 100 + Math.random() * 30;
    g.fillStyle = `rgba(0,0,0,${0.15 + Math.random() * 0.4})`;
    g.beginPath(); g.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 4 + Math.random() * 12, 0, 7); g.fill();
  }
  const alpha = new THREE.CanvasTexture(cv);
  const mat = new THREE.MeshStandardMaterial({ color: '#f3f7ff', roughness: 0.9, alphaMap: alpha, transparent: true, depthWrite: false });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = -1;
  return m;
}

function blob(color, inner, outer, size) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, inner); gr.addColorStop(1, outer);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(cv);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, color }));
  m.rotation.x = -Math.PI / 2;
  return m;
}

export class ArMode {
  constructor({ stage, env, tree, lights, decor, board, music, toast, $ }) {
    Object.assign(this, { stage, env, tree, lights, decor, board, music, toast, $ });
    this.session = null;
    this.anchor = new THREE.Group();
    this.anchor.name = 'ar-ancora';
    this.anchor.visible = false;
    this.content = new THREE.Group();     // árvore + luzes + enfeites (escala e giro)
    this.anchor.add(this.content);
    this.patch = snowPatch();
    this.content.add(this.patch);
    // sombra suave de contato e brilho quente do pisca-pisca no chão
    this.shadow = blob('#ffffff', 'rgba(0,0,0,0.55)', 'rgba(0,0,0,0)', 1.7);
    this.shadow.position.y = 0.006;
    this.content.add(this.shadow);
    this.glow = blob('#ffffff', 'rgba(255,190,110,0.45)', 'rgba(255,170,90,0)', 3.2);
    this.glow.material.blending = THREE.AdditiveBlending;
    this.glow.position.y = 0.012;
    this.content.add(this.glow);
    // anel que mostra onde a árvore vai ficar
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.11, 0.135, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffe3a1' }));
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.025, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    this.reticle = new THREE.Group();
    this.reticle.add(ring, dot);
    this.reticle.matrixAutoUpdate = false;
    this.reticle.visible = false;
    this.scale = +(localStorage.getItem('arvore:ar-tamanho') || 0.62);
    this.rot = 0;
    this.placed = false;
    this.hitSource = null;
    this._onFrame = (dt, t, frame) => this.frame(dt, t, frame);
    this.wireUi();
  }

  wireUi() {
    const $ = this.$;
    const ov = $('#ar-overlay');
    // toques nos botões não contam como "colocar a árvore"
    ov.querySelector('.ar-bar').addEventListener('beforexrselect', (e) => e.preventDefault());
    ov.querySelector('.ar-top').addEventListener('beforexrselect', (e) => e.preventDefault());
    $('#ar-exit').addEventListener('click', () => this.exit());
    $('#ar-move').addEventListener('click', () => this.unplace());
    $('#ar-left').addEventListener('click', () => { this.rot += Math.PI / 8; this.apply(); });
    $('#ar-right').addEventListener('click', () => { this.rot -= Math.PI / 8; this.apply(); });
    const sz = $('#ar-size');
    sz.min = MIN_S; sz.max = MAX_S; sz.step = 0.01; sz.value = this.scale;
    sz.addEventListener('input', () => { this.scale = +sz.value; localStorage.setItem('arvore:ar-tamanho', this.scale); this.apply(); });
    this.updateSizeLabel();
  }

  updateSizeLabel() {
    const h = FULL_H * this.scale;
    this.$('#ar-size-label').textContent = h < 1 ? `${Math.round(h * 100)} cm` : `${h.toFixed(1).replace('.', ',')} m`;
  }

  apply() {
    this.content.scale.setScalar(this.scale);
    this.content.rotation.y = this.rot;
    this.updateSizeLabel();
  }

  setHint(text) { this.$('#ar-hint').textContent = text; }

  // ---------- montar / desmontar a cena para a sala ----------
  stageScene() {
    const { stage, env } = this;
    const scene = stage.scene;
    this.saved = {
      bg: scene.background, fog: scene.fog, envI: scene.environmentIntensity,
      vis: scene.children.map((o) => [o, o.visible]),
      hemi: [env.hemi.color.clone(), env.hemi.groundColor.clone(), env.hemi.intensity],
      moon: [env.moonLight.color.clone(), env.moonLight.intensity, env.moonLight.castShadow],
      glowParent: env.groundGlow.parent,
      bloom: stage.bloom?.enabled,
      cam: { pos: stage.camera.position.clone(), quat: stage.camera.quaternion.clone(), target: stage.controls.target.clone() },
    };
    for (const o of scene.children) o.visible = false;
    // árvore, pisca-pisca e enfeites vão para a âncora
    for (const g of [this.tree.group, this.lights.group, this.decor.group]) { this.content.add(g); g.visible = true; }
    this.content.add(env.groundGlow);
    env.groundGlow.visible = true;
    scene.add(this.anchor, this.reticle);
    this.anchor.visible = false;
    this.placed = false;
    // luz neutra de ambiente interno (sem céu de inverno)
    scene.background = null;
    scene.fog = null;
    scene.environmentIntensity = 0.9;
    env.hemi.color.set('#fff6ea'); env.hemi.groundColor.set('#8a7a6a'); env.hemi.intensity = 1.1;
    env.hemi.visible = true;
    env.moonLight.color.set('#fff3e2'); env.moonLight.intensity = 0.9; env.moonLight.castShadow = false;
    env.moonLight.visible = true;
    if (stage.bloom) stage.bloom.enabled = false;
    this.apply();
  }

  restoreScene() {
    const { stage, env } = this;
    const scene = stage.scene;
    const s = this.saved;
    if (!s) return;
    scene.remove(this.anchor, this.reticle);
    for (const g of [this.tree.group, this.lights.group, this.decor.group]) scene.add(g);
    (s.glowParent || scene).add(env.groundGlow);
    for (const [o, v] of s.vis) o.visible = v;
    scene.background = s.bg; scene.fog = s.fog; scene.environmentIntensity = s.envI;
    env.hemi.color.copy(s.hemi[0]); env.hemi.groundColor.copy(s.hemi[1]); env.hemi.intensity = s.hemi[2];
    env.moonLight.color.copy(s.moon[0]); env.moonLight.intensity = s.moon[1]; env.moonLight.castShadow = s.moon[2];
    if (stage.bloom) stage.bloom.enabled = s.bloom;
    stage.camera.position.copy(s.cam.pos);
    stage.camera.quaternion.copy(s.cam.quat);
    stage.controls.target.copy(s.cam.target);
    stage.camera.updateMatrixWorld();
    stage.resize();
    stage.controls.update();
    this.saved = null;
  }

  // ---------- sessão ----------
  async enter() {
    if (this.session) return;
    const r = this.stage.renderer;
    const ov = this.$('#ar-overlay');
    ov.classList.remove('hidden', 'placed');
    this._foundOnce = false;
    let session;
    try {
      session = await navigator.xr.requestSession('immersive-ar', {
        requiredFeatures: ['hit-test'],
        optionalFeatures: ['dom-overlay', 'local-floor'],
        domOverlay: { root: ov },
      });
    } catch (err) {
      ov.classList.add('hidden');
      this.toast('Não consegui abrir a câmera em realidade aumentada. Confira se o Chrome tem permissão para usar a câmera.', { ms: 6000 });
      return;
    }
    this.session = session;
    document.body.classList.add('in-ar');
    this.stageScene();
    this.setHint('Aponte o celular para o chão e mexa devagar até aparecer o anel dourado…');
    r.xr.enabled = true;
    r.xr.setReferenceSpaceType('local');
    await r.xr.setSession(session);
    this.offFrame = this.stage.onUpdate(this._onFrame);
    session.addEventListener('select', () => this.place());
    session.addEventListener('end', () => this.onEnd());
    try {
      const viewer = await session.requestReferenceSpace('viewer');
      this.hitSource = await session.requestHitTestSource({ space: viewer });
    } catch { this.setHint('Este celular não conseguiu achar o chão. Tente com mais luz no ambiente.'); }
  }

  exit() { this.session?.end(); }

  onEnd() {
    this.offFrame?.();
    this.hitSource?.cancel?.();
    this.hitSource = null;
    this.session = null;
    const r = this.stage.renderer;
    r.xr.enabled = false;
    this.restoreScene();
    this.$('#ar-overlay').classList.add('hidden');
    document.body.classList.remove('in-ar');
  }

  frame(dt, t, frame) {
    if (!frame || !this.session) return;
    // brilho no chão acompanha o pisca-pisca
    this.glow.material.opacity = 0.55 + (this.lights.glow || 0) * 0.6;
    if (this.placed || !this.hitSource) return;
    const ref = this.stage.renderer.xr.getReferenceSpace();
    const hits = frame.getHitTestResults(this.hitSource);
    if (hits.length) {
      const pose = hits[0].getPose(ref);
      this.reticle.matrix.fromArray(pose.transform.matrix);
      this.reticle.visible = true;
      if (!this._foundOnce) { this._foundOnce = true; this.setHint('Toque na tela para colocar a árvore aqui ✨'); }
    } else {
      this.reticle.visible = false;
    }
  }

  place() {
    if (this.placed || !this.reticle.visible) return;
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    this.reticle.matrix.decompose(p, q, s);
    this.anchor.position.copy(p);
    // de frente para quem está olhando
    const cam = this.stage.renderer.xr.getCamera();
    const cp = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld);
    this.anchor.rotation.set(0, Math.atan2(cp.x - p.x, cp.z - p.z), 0);
    this.anchor.visible = true;
    this.reticle.visible = false;
    this.placed = true;
    this.$('#ar-overlay').classList.add('placed');
    this.setHint('Que linda! Use os botões para mudar o tamanho, girar ou trocar de lugar.');
    // entrada: cresce do chão
    const s0 = this.scale;
    let k = 0;
    const off = this.stage.onUpdate((dt) => {
      k = Math.min(1, k + dt / 0.8);
      const e = 1 - Math.pow(1 - k, 3);
      this.content.scale.setScalar(s0 * (0.05 + 0.95 * e));
      if (k >= 1) { off(); this.apply(); }
    });
  }

  unplace() {
    this.placed = false;
    this.anchor.visible = false;
    this.$('#ar-overlay').classList.remove('placed');
    this.setHint('Aponte para o lugar novo e toque na tela.');
  }
}
