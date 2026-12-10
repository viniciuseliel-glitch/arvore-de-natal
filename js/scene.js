// Renderer, câmera, controles, pós-processamento, níveis de qualidade e laço de animação.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export const QUALITY = {
  alto:  { label: 'Alto',  dpr: 2,    bloom: true,  bloomRes: 1,   msaa: 4, shadows: true,  shadowSize: 2048, density: 1.0,  snow: 7000, lights: 6 },
  medio: { label: 'Médio', dpr: 1.5,  bloom: true,  bloomRes: 0.6, msaa: 2, shadows: true,  shadowSize: 1024, density: 0.75, snow: 4000, lights: 4 },
  // TV (?tv=1): processador de TV é fraco — tela desenhada em até 1280 px e ampliada, 30 quadros/s fixos
  tv:    { label: 'TV',    dpr: 1,    bloom: true,  bloomRes: 0.3, msaa: 0, shadows: false, shadowSize: 512,  density: 0.3,  snow: 600,  lights: 1, maxW: 1280, maxFps: 30, adaptive: true },
  leve:  { label: 'Leve',  dpr: 1,    bloom: true,  bloomRes: 0.4, msaa: 0, shadows: false, shadowSize: 512,  density: 0.5,  snow: 1800, lights: 2 },
};

export function detectQuality() {
  const saved = localStorage.getItem('arvore:qualidade');
  if (saved && QUALITY[saved]) return saved;
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && innerWidth < 900);
  const cores = navigator.hardwareConcurrency || 4;
  if (mobile) return cores >= 8 ? 'medio' : 'leve';
  return cores >= 6 ? 'alto' : 'medio';
}

export class Stage {
  constructor(container, qualityKey) {
    this.container = container;
    this.qualityKey = qualityKey;
    this.q = QUALITY[qualityKey];
    this.updaters = new Set();
    this.clock = new THREE.Clock();
    this.time = 0;
    this.fps = 60;
    this._frames = 0; this._fpsT = 0;
    this.adapt = 1; this._last = 0; this._slow = 0;

    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', alpha: false, preserveDrawingBuffer: false }));
    r.setPixelRatio(this.pixelRatio());
    r.setSize(innerWidth, innerHeight);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.enabled = this.q.shadows;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(r.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.05, 500);
    this.camera.position.set(0.4, 1.55, innerWidth < innerHeight ? 6.6 : 5.0);

    const c = (this.controls = new OrbitControls(this.camera, r.domElement));
    c.target.set(0, 1.2, 0);
    c.enableDamping = true;
    c.dampingFactor = 0.07;
    c.minDistance = 1.6;
    c.maxDistance = 11;
    c.minPolarAngle = 0.25;
    c.maxPolarAngle = 1.58;
    c.enablePan = true;
    c.screenSpacePanning = true;
    c.autoRotate = localStorage.getItem('arvore:giro') !== '0';
    c.autoRotateSpeed = 0.35;
    c.rotateSpeed = 0.6;
    c.zoomSpeed = 0.8;
    this.userAutoRotate = c.autoRotate;
    this._idleT = 0;
    c.addEventListener('start', () => { this._interacting = true; c.autoRotate = false; });
    c.addEventListener('end', () => { this._interacting = false; this._idleT = 0; });

    this.buildComposer();
    addEventListener('resize', () => this.resize());
    this.resize();
  }

  buildComposer() {
    const r = this.renderer;
    const size = r.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: this.q.msaa });
    this.composer?.dispose?.();
    const comp = (this.composer = new EffectComposer(r, rt));
    comp.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x * this.q.bloomRes, size.y * this.q.bloomRes), 0.85, 0.5, 0.92);
    this.bloom.enabled = this.q.bloom;
    comp.addPass(this.bloom);
    comp.addPass(new OutputPass());
  }

  setQuality(key) {
    this.qualityKey = key;
    this.q = QUALITY[key];
    localStorage.setItem('arvore:qualidade', key);
    this.renderer.setPixelRatio(this.pixelRatio());
    this.renderer.shadowMap.enabled = this.q.shadows;
    this.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => (m.needsUpdate = true)); });
    this.buildComposer();
    this.resize();
  }

  resize() {
    if (this.renderer.xr.isPresenting) return;
    const w = innerWidth, h = innerHeight;
    this.camera.aspect = w / h;
    // Em tela em pé, abre um pouco o campo de visão para a árvore caber inteira.
    this.camera.fov = w < h ? 50 : 40;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.pixelRatio());
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
  }

  // Resolução de desenho: limite da qualidade, largura máxima (TV) e ajuste automático
  pixelRatio() {
    const byW = this.q.maxW ? this.q.maxW / Math.max(1, innerWidth) : 9;
    return Math.max(0.35, Math.min(devicePixelRatio, this.q.dpr, byW) * this.adapt);
  }

  // Se a máquina não aguenta (TV), baixa a resolução aos poucos e, no fim, desliga o brilho
  _adaptStep() {
    if (!this.q.adaptive || this.renderer.xr.isPresenting) return;
    const target = (this.q.maxFps || 60) * 0.8;
    this._slow = this.fps < target ? this._slow + 1 : 0;
    if (this._slow < 3) return;
    this._slow = 0;
    if (this.adapt > 0.56) { this.adapt = Math.max(0.55, this.adapt - 0.15); this.resize(); }
    else if (this.bloom?.enabled) this.bloom.enabled = false;
  }

  onUpdate(fn) { this.updaters.add(fn); return () => this.updaters.delete(fn); }

  setAutoRotate(on) {
    this.userAutoRotate = on;
    this.controls.autoRotate = on;
    localStorage.setItem('arvore:giro', on ? '1' : '0');
  }

  start() {
    // setAnimationLoop (em vez de requestAnimationFrame) para funcionar também em realidade aumentada
    const loop = (time, frame) => {
      // limite de quadros por segundo (TV): ritmo constante e processador mais folgado
      if (this.q.maxFps && !this.renderer.xr.isPresenting) {
        if (time - this._last < 1000 / this.q.maxFps - 3) return;
        this._last = time;
      }
      const dt = Math.min(this.clock.getDelta(), 0.05);
      this.time += dt;
      // Volta a girar sozinha depois de 6 s sem mexer
      if (!this._interacting && this.userAutoRotate && !this.controls.autoRotate) {
        this._idleT += dt;
        if (this._idleT > 6) this.controls.autoRotate = true;
      }
      for (const fn of this.updaters) fn(dt, this.time, frame);
      if (this.renderer.xr.isPresenting) {
        // em realidade aumentada não há pós-processamento: desenha direto sobre a câmera do celular
        this.renderer.render(this.scene, this.camera);
      } else {
        this.controls.update(dt);
        this.composer.render(dt);
      }
      this._frames++; this._fpsT += dt;
      if (this._fpsT >= 1) { this.fps = this._frames / this._fpsT; this._frames = 0; this._fpsT = 0; this._adaptStep(); }
    };
    this.renderer.setAnimationLoop(loop);
  }

  // Foto da árvore em alta resolução (2x), sem a interface.
  snapshot(scale = 2) {
    const r = this.renderer;
    const prev = r.getPixelRatio();
    r.setPixelRatio(Math.min(prev * scale, 3));
    this.composer.setPixelRatio(r.getPixelRatio());
    this.composer.setSize(innerWidth, innerHeight);
    this.composer.render(0);
    const url = r.domElement.toDataURL('image/jpeg', 0.93);
    r.setPixelRatio(prev);
    this.composer.setPixelRatio(prev);
    this.composer.setSize(innerWidth, innerHeight);
    return url;
  }

  // Voo suave da câmera até um ponto
  flyTo(point, dist = 1.6) {
    const c = this.controls;
    const from = { t: c.target.clone(), p: this.camera.position.clone() };
    const dir = new THREE.Vector3(point.x, 0, point.z).normalize();
    if (!isFinite(dir.x) || dir.lengthSq() < 0.01) dir.set(0, 0, 1);
    const to = {
      t: new THREE.Vector3(point.x * 0.6, point.y, point.z * 0.6),
      p: new THREE.Vector3(point.x + dir.x * dist, point.y + 0.15, point.z + dir.z * dist),
    };
    const dur = 1.4;
    let t = 0;
    c.autoRotate = false;
    this._idleT = -6;
    const off = this.onUpdate((dt) => {
      t = Math.min(1, t + dt / dur);
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      c.target.lerpVectors(from.t, to.t, e);
      this.camera.position.lerpVectors(from.p, to.p, e);
      if (t >= 1) off();
    });
  }
}
