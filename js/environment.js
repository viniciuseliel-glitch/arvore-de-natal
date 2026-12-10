// Ambiente: céu (degradê, aurora, lua), estrelas, neve caindo, chão de neve com cintilância,
// floresta, cabana, poste, boneco de neve, luzes da cena e mapa de ambiente para reflexos.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const SKIES = {
  aurora:     { label: 'Aurora boreal', zenith: '#02040d', horizon: '#0b1a35', glow: '#12305a', aurora: 1.0, stars: 1.0, milky: 0.5, moon: 1, fog: '#0b1628', fogD: 0.034, moonCol: '#a9c2ff', moonI: 1.0, hemiSky: '#2c4a85', hemiGround: '#a9bad6', hemiI: 0.35, snow: 0.55, preview: 'linear-gradient(180deg,#02040d,#0e3a3a 45%,#1d6b52 60%,#0b1a35)' },
  estrelada:  { label: 'Noite estrelada', zenith: '#01020a', horizon: '#0d1a33', glow: '#1a2b52', aurora: 0.0, stars: 1.4, milky: 1.0, moon: 1, fog: '#0b1527', fogD: 0.032, moonCol: '#b7c9ff', moonI: 1.15, hemiSky: '#2a3f74', hemiGround: '#a7b6d2', hemiI: 0.33, snow: 0.35, preview: 'linear-gradient(180deg,#01020a,#0b1330 60%,#1b2a52)' },
  crepusculo: { label: 'Fim de tarde', zenith: '#151a46', horizon: '#d9826a', glow: '#ff9a6a', aurora: 0.0, stars: 0.35, milky: 0.0, moon: 0.6, fog: '#4f3a62', fogD: 0.03, moonCol: '#ffc8a0', moonI: 0.9, hemiSky: '#6a5aa8', hemiGround: '#e8c4b8', hemiI: 0.55, snow: 0.3, preview: 'linear-gradient(180deg,#151a46,#5a3f7a 45%,#d9826a 80%,#ffb487)' },
  nevasca:    { label: 'Nevasca', zenith: '#1a2232', horizon: '#3d4a5e', glow: '#4a5870', aurora: 0.0, stars: 0.0, milky: 0.0, moon: 0, fog: '#344055', fogD: 0.06, moonCol: '#c4d2ea', moonI: 0.6, hemiSky: '#6c7d9a', hemiGround: '#c8d3e3', hemiI: 0.6, snow: 1.0, preview: 'linear-gradient(180deg,#1a2232,#2f3b4f 50%,#56647a)' },
};

const MOON_DIR = new THREE.Vector3(-0.55, 0.42, -0.72).normalize();

// ---------- ruído simples (JS) ----------
function hash2(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < 4; i++) { s += a * vnoise(x * f, y * f); f *= 2; a *= 0.5; } return s; }

export function groundHeight(x, z) {
  const d = Math.hypot(x, z);
  const far = THREE.MathUtils.smoothstep(d, 6, 40);
  let h = (fbm(x * 0.035 + 10, z * 0.035 - 4) - 0.45) * 7 * far;
  h += (vnoise(x * 0.9, z * 0.9) - 0.5) * 0.04 * (1 - far * 0.5);
  h += 0.07 * Math.exp(-(d * d) / 0.12); // montinho de neve no pé da árvore
  return h;
}

const GLSL_NOISE = /* glsl */`
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),u.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),u.x), u.y); }
float fbm2(vec2 p){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=a*vn(p); p*=2.03; a*=.5; } return s; }
`;

export class Environment {
  constructor(stage) {
    this.stage = stage;
    this.scene = stage.scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.skyKey = 'aurora';
    this.snowAmount = 0.6;

    this.buildSky();
    this.buildStars();
    this.buildMoon();
    this.buildLights();
    this.buildGround();
    this.buildForest();
    this.buildCabin();
    this.buildLamp();
    this.buildSnowman();
    this.buildSnow(stage.q.snow);
    this.buildEnvMap();

    stage.onUpdate((dt, t) => this.update(dt, t));
  }

  // ---------- céu ----------
  buildSky() {
    const u = (this.skyU = {
      zenith: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, glowCol: { value: new THREE.Color() },
      aurora: { value: 1 }, milky: { value: 0.5 }, moonAmt: { value: 1 }, moonDir: { value: MOON_DIR }, time: { value: 0 },
    });
    const mat = new THREE.ShaderMaterial({
      uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: /* glsl */`
        varying vec3 vDir;
        void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_Position = p.xyww; }`,
      fragmentShader: /* glsl */`
        uniform vec3 zenith, horizon, glowCol, moonDir; uniform float aurora, milky, moonAmt, time;
        varying vec3 vDir;
        ${GLSL_NOISE}
        void main(){
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 col = mix(horizon, zenith, pow(smoothstep(-0.02, 0.85, h), 0.6));
          col += glowCol * exp(-max(h, 0.0) * 7.0) * 0.55;
          // Via Láctea: faixa difusa num grande círculo inclinado
          vec3 axis = normalize(vec3(0.35, 0.55, 0.76));
          float band = exp(-pow(dot(d, axis) * 4.2, 2.0));
          float az = atan(d.x, d.z);
          float mw = band * (0.55 + 0.45 * fbm2(vec2(az * 3.0, d.y * 6.0) + 3.0)) * smoothstep(0.0, 0.25, h);
          col += vec3(0.32, 0.36, 0.5) * mw * 0.22 * milky;
          // brilho da lua
          float md = max(dot(d, moonDir), 0.0);
          col += vec3(0.55, 0.65, 0.9) * (pow(md, 60.0) * 0.25 + pow(md, 8.0) * 0.05) * moonAmt;
          // aurora boreal: cortinas que ondulam
          if (aurora > 0.001 && h > 0.0) {
            float a = az;
            float n = fbm2(vec2(a * 1.6 + time * 0.02, time * 0.01));
            float base = 0.10 + 0.16 * n;
            float hh = h - base;
            float curtain = smoothstep(-0.015, 0.02, hh) * exp(-max(hh, 0.0) * 5.5);
            float rays = 0.35 + 0.65 * fbm2(vec2(a * 34.0 + n * 6.0 + time * 0.12, hh * 2.0 - time * 0.05));
            float mask = smoothstep(-0.1, 0.65, sin(a + 2.4)) * smoothstep(0.0, 0.08, h);
            float fold = 0.6 + 0.4 * sin(a * 9.0 + time * 0.3 + n * 8.0);
            vec3 ac = mix(vec3(0.15, 1.0, 0.55), vec3(0.55, 0.25, 0.95), smoothstep(0.02, 0.32, hh));
            ac = mix(ac, vec3(1.0, 0.25, 0.45), smoothstep(0.0, -0.02, hh) * 0.5);
            col += ac * curtain * rays * mask * fold * aurora * 0.85;
          }
          // abaixo do horizonte escurece (coberto pelo chão de qualquer jeito)
          col = mix(col, horizon * 0.6, smoothstep(0.0, -0.1, h));
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(240, 48, 24), mat);
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
    this.group.add(this.sky);
  }

  buildStars() {
    const N = 4200;
    const pos = new Float32Array(N * 3), size = new Float32Array(N), ph = new Float32Array(N), col = new Float32Array(N * 3);
    const c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const y = Math.pow(Math.random(), 0.7) * 0.98 + 0.02;
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - y * y);
      pos.set([Math.cos(a) * r * 200, y * 200, Math.sin(a) * r * 200], i * 3);
      const big = Math.random();
      size[i] = big > 0.985 ? 3.2 + Math.random() * 1.5 : 0.8 + Math.pow(Math.random(), 3) * 2.2;
      ph[i] = Math.random() * 100;
      const t = Math.random();
      c.set(t < 0.15 ? '#ffd2a1' : t < 0.35 ? '#bcd4ff' : '#ffffff');
      col.set([c.r, c.g, c.b], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    g.setAttribute('aPh', new THREE.BufferAttribute(ph, 1));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.starU = { time: { value: 0 }, amt: { value: 1 }, pr: { value: this.stage.renderer.getPixelRatio() } };
    const m = new THREE.ShaderMaterial({
      uniforms: this.starU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, vertexColors: true,
      vertexShader: /* glsl */`
        attribute float aSize; attribute float aPh; uniform float time, amt, pr; varying float vA; varying vec3 vC;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.);
          gl_Position = projectionMatrix * mv; gl_Position.z = gl_Position.w * 0.99999;
          float tw = 0.65 + 0.35 * sin(time * (1.5 + fract(aPh) * 3.0) + aPh) * sin(time * 0.7 + aPh * 3.1);
          vA = tw * amt * smoothstep(0.0, 25.0, position.y); vC = color;
          gl_PointSize = aSize * pr * (0.8 + 0.2 * tw);
        }`,
      fragmentShader: /* glsl */`
        varying float vA; varying vec3 vC;
        void main(){ vec2 p = gl_PointCoord - .5; float d = length(p); float a = smoothstep(.5, .0, d); a *= a;
          gl_FragColor = vec4(vC * 1.4, a * vA); }`,
    });
    this.stars = new THREE.Points(g, m);
    this.stars.frustumCulled = false;
    this.stars.renderOrder = -9;
    this.group.add(this.stars);
  }

  buildMoon() {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 256;
    const g = cv.getContext('2d');
    const grd = g.createRadialGradient(118, 118, 10, 128, 128, 120);
    grd.addColorStop(0, '#fffdf4'); grd.addColorStop(0.85, '#e9e6da'); grd.addColorStop(1, '#cfcab9');
    g.fillStyle = grd; g.beginPath(); g.arc(128, 128, 120, 0, Math.PI * 2); g.fill();
    g.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 70; i++) {
      const x = 30 + Math.random() * 196, y = 30 + Math.random() * 196, r = 3 + Math.pow(Math.random(), 3) * 30;
      g.fillStyle = `rgba(120,118,110,${0.08 + Math.random() * 0.16})`;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    // mares escuros
    g.fillStyle = 'rgba(110,110,105,0.22)';
    [[90, 100, 38], [150, 80, 26], [140, 150, 34], [100, 170, 20]].forEach(([x, y, r]) => { g.beginPath(); g.ellipse(x, y, r, r * 0.8, 0.4, 0, 7); g.fill(); });
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(1.5, 1.5, 1.45), fog: false, depthWrite: false, transparent: true });
    this.moon = new THREE.Sprite(mat);
    this.moon.position.copy(MOON_DIR).multiplyScalar(200);
    this.moon.scale.setScalar(11);
    this.moon.renderOrder = -8;
    this.group.add(this.moon);
  }

  buildLights() {
    this.hemi = new THREE.HemisphereLight('#2c4a85', '#a9bad6', 0.35);
    this.scene.add(this.hemi);
    const d = (this.moonLight = new THREE.DirectionalLight('#a9c2ff', 1.0));
    d.position.copy(MOON_DIR).multiplyScalar(12);
    d.castShadow = true;
    d.shadow.mapSize.set(this.stage.q.shadowSize, this.stage.q.shadowSize);
    const sc = d.shadow.camera;
    sc.left = -3.2; sc.right = 3.2; sc.top = 4; sc.bottom = -1.5; sc.near = 2; sc.far = 25;
    d.shadow.bias = -0.0006;
    d.shadow.normalBias = 0.02;
    d.shadow.radius = 4;
    this.scene.add(d);
    this.scene.add(d.target);
    // brilho quente que o pisca-pisca joga na neve
    this.groundGlow = new THREE.PointLight('#ffb36b', 1.2, 4.5, 2);
    this.groundGlow.position.set(0, 0.35, 0);
    this.scene.add(this.groundGlow);
  }

  // ---------- chão de neve ----------
  buildGround() {
    const geo = new THREE.PlaneGeometry(240, 240, 220, 220);
    geo.rotateX(-Math.PI / 2);
    // concentra vértices perto da árvore
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), z = p.getZ(i);
      const d = Math.hypot(x, z) / 120;
      const k = Math.pow(d, 1.8) / Math.max(d, 1e-6);
      x *= k; z *= k;
      p.setXYZ(i, x, groundHeight(x, z), z);
    }
    geo.computeVertexNormals();

    // textura de relevo fino (grãos de neve)
    const cv = document.createElement('canvas');
    cv.width = cv.height = 256;
    const g = cv.getContext('2d');
    const img = g.createImageData(256, 256);
    const hgt = new Float32Array(256 * 256);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) hgt[y * 256 + x] = fbm(x / 18, y / 18) * 0.7 + Math.random() * 0.3;
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
      const hL = hgt[y * 256 + ((x + 255) & 255)], hR = hgt[y * 256 + ((x + 1) & 255)];
      const hU = hgt[((y + 255) & 255) * 256 + x], hD = hgt[((y + 1) & 255) * 256 + x];
      const nx = (hL - hR) * 2, ny = (hU - hD) * 2;
      const i = (y * 256 + x) * 4;
      img.data[i] = (nx * 0.5 + 0.5) * 255; img.data[i + 1] = (ny * 0.5 + 0.5) * 255; img.data[i + 2] = 255; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const nTex = new THREE.CanvasTexture(cv);
    nTex.wrapS = nTex.wrapT = THREE.RepeatWrapping;
    nTex.repeat.set(90, 90);

    const mat = new THREE.MeshStandardMaterial({ color: '#e6eef9', roughness: 0.82, metalness: 0, normalMap: nTex, normalScale: new THREE.Vector2(0.5, 0.5) });
    this.glintU = { glint: { value: 1 } };
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.glint = this.glintU.glint;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWPos; uniform float glint;\nfloat gh(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }')
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
          {
            vec3 V = normalize(cameraPosition - vWPos);
            float dist = length(cameraPosition - vWPos);
            vec2 cell = floor(vWPos.xz * 140.0);
            vec2 f = fract(vWPos.xz * 140.0) - 0.5;
            float r = gh(cell);
            float view = gh(cell + floor(V.xz * 22.0 + V.y * 9.0));
            float s = step(0.993, view) * smoothstep(0.32, 0.0, length(f)) * smoothstep(9.0, 2.0, dist);
            gl_FragColor.rgb += vec3(1.2, 1.25, 1.4) * s * glint * (0.6 + r);
          }`);
    };
    this.ground = new THREE.Mesh(geo, mat);
    this.ground.receiveShadow = true;
    this.ground.name = 'chao';
    this.group.add(this.ground);
  }

  // ---------- floresta ao fundo ----------
  // Pinheiros feitos de "saias" de galhos: cada verticilo é um disco irregular com pontas de galho,
  // caído nas bordas, com neve assentada em cima e o miolo escuro. 3 modelos diferentes, instanciados.
  makeFir(seed) {
    let sd = seed;
    const R = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; };
    const pos = [], col = [], idx = [];
    const dark = new THREE.Color('#04110a'), green = new THREE.Color('#0c2717'), tipC = new THREE.Color('#1a4226');
    const snowC = new THREE.Color('#c6d3e6'), snowShade = new THREE.Color('#8797b3');
    const tmp = new THREE.Color();
    const L = 13 + Math.floor(R() * 4);
    const A = 44;
    const lean = (R() - 0.5) * 0.04;
    for (let j = 0; j < L; j++) {
      const t = j / (L - 1);
      const y = 0.06 + Math.pow(t, 0.92) * 0.86;
      const r = (0.4 + R() * 0.06) * Math.pow(1 - t, 0.9) + 0.025;
      const droop = r * (0.42 + R() * 0.2);
      const base = pos.length / 3;
      const ph = R() * 6.28;
      // centro
      pos.push(lean * y, y + r * 0.18, 0); col.push(dark.r, dark.g, dark.b);
      for (let k = 0; k < A; k++) {
        const th = (k / A) * Math.PI * 2 + ph;
        const tipK = k % 2 === 0 ? 1 : 0.68 + R() * 0.12;         // pontas de galho alternadas
        const rr = r * tipK * (0.82 + R() * 0.3);
        const snowy = Math.max(0, Math.sin(th * 2.0 + j * 1.7) * 0.6 + 0.4 + (R() - 0.5) * 0.5) * (0.35 + 0.65 * (1 - t * 0.5));
        for (const f of [0.5, 1]) {
          const rad = rr * f;
          const yy = y + r * 0.18 - droop * Math.pow(f, 1.5) - (f === 1 ? (1 - tipK) * 0.03 : 0);
          pos.push(Math.cos(th) * rad + lean * yy, yy, Math.sin(th) * rad);
          // cor: miolo escuro, ponta mais clara; neve assentada no meio do galho
          tmp.copy(f === 1 ? tipC : green);
          const sn = f === 0.5 ? snowy : snowy * 0.55 * tipK;
          if (sn > 0.6) tmp.lerp(R() > 0.3 ? snowC : snowShade, Math.min(1, (sn - 0.6) * 2.6));
          col.push(tmp.r, tmp.g, tmp.b);
        }
      }
      for (let k = 0; k < A; k++) {
        const c = base, m0 = base + 1 + k * 2, o0 = m0 + 1;
        const m1 = base + 1 + ((k + 1) % A) * 2, o1 = m1 + 1;
        idx.push(c, m1, m0, m0, m1, o1, m0, o1, o0);
      }
    }
    // tronco
    const tb = pos.length / 3, seg = 6;
    for (let k = 0; k <= seg; k++) {
      const th = (k / seg) * Math.PI * 2;
      for (const [yy, rr] of [[-0.05, 0.035], [0.5, 0.014]]) { pos.push(Math.cos(th) * rr, yy, Math.sin(th) * rr); col.push(0.07, 0.05, 0.035); }
    }
    for (let k = 0; k < seg; k++) { const a0 = tb + k * 2; idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  buildForest() {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide, envMapIntensity: 0.3 });
    const total = Math.round(240 * (0.55 + 0.45 * this.stage.q.density));
    const spots = [];
    let tries = 0;
    while (spots.length < total && tries++ < 6000) {
      const a = Math.random() * Math.PI * 2;
      const r = 15 + Math.pow(Math.random(), 0.75) * 62;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.hypot(x + 9, z + 16) < 5.5) continue; // espaço da cabana
      if (z > 4 && Math.abs(x) < r * 0.35 && r < 24) continue; // deixa a frente aberta
      if (spots.some((p) => Math.hypot(p.x - x, p.z - z) < 1.6)) continue;
      spots.push({ x, z, r });
    }
    // alguns pinheiros jovens mais perto, para dar profundidade
    for (let i = 0; i < 14; i++) {
      const a = -2.6 + Math.random() * 2.2 + (i % 2) * 3.4;
      const r = 8.5 + Math.random() * 5;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (z > 2 || Math.hypot(x + 9, z + 16) < 5.5) continue;
      spots.push({ x, z, r, young: true });
    }
    const variants = [this.makeFir(101), this.makeFir(2027), this.makeFir(777)];
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pos = new THREE.Vector3();
    const per = variants.map(() => []);
    spots.forEach((p, i) => per[i % variants.length].push(p));
    variants.forEach((geo, vi) => {
      const list = per[vi];
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((p, i) => {
        const h = p.young ? 2.2 + Math.random() * 1.6 : 5 + Math.random() * 7 * (p.r / 45 + 0.55);
        const w = h * (0.78 + Math.random() * 0.3);
        pos.set(p.x, groundHeight(p.x, p.z) - 0.15, p.z);
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.28);
        sc.set(w, h, w);
        m.compose(pos, q, sc);
        mesh.setMatrixAt(i, m);
        const k = 0.75 + Math.random() * 0.4;
        mesh.setColorAt(i, new THREE.Color(k * (0.9 + Math.random() * 0.15), k, k * (0.85 + Math.random() * 0.2)));
      });
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      this.group.add(mesh);
    });
    this.buildMountains();
  }

  // ---------- cordilheira nevada ao longe (some na névoa) ----------
  buildMountains() {
    const SEG = 320, ROWS = 7, R0 = 175;
    const pos = [], col = [], idx = [];
    for (let i = 0; i <= SEG; i++) {
      const th = (i / SEG) * Math.PI * 2;
      const u = i / SEG * 24;
      const peak = Math.pow(fbm(u * 0.55 + 3, 1.7), 1.6) * 70 + Math.pow(fbm(u * 1.8, 9.1), 2) * 18 + 6;
      for (let k = 0; k <= ROWS; k++) {
        const f = k / ROWS;                                 // 0 = base, 1 = cume
        const ridge = fbm(u * 3.1 + f * 2, f * 4 + 7) - 0.5;
        const h = -4 + peak * Math.pow(f, 0.85) + ridge * 6 * f;
        const rr = R0 + (1 - f) * 18 + ridge * 8;
        pos.push(Math.cos(th) * rr, h, Math.sin(th) * rr);
        // neve no alto, rocha escura nas encostas íngremes (ruído)
        const rock = fbm(u * 6 + 11, f * 9) > 0.52 + f * 0.12 ? 1 : 0;
        const sn = THREE.MathUtils.smoothstep(h, 10, 26);
        const c = new THREE.Color('#2a3550').lerp(new THREE.Color('#aebcd8'), Math.max(sn * (1 - rock * 0.75), 0.15 * (1 - rock)));
        col.push(c.r, c.g, c.b);
      }
    }
    for (let i = 0; i < SEG; i++) for (let k = 0; k < ROWS; k++) {
      const a = i * (ROWS + 1) + k, b = (i + 1) * (ROWS + 1) + k;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    this.mountU = { haze: { value: new THREE.Color('#0b1a35') }, hazeAmt: { value: 0.55 }, moonDir: { value: MOON_DIR }, moonI: { value: 1 }, moonCol: { value: new THREE.Color('#a9c2ff') } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.mountU, vertexColors: true, fog: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */`
        varying vec3 vC; varying vec3 vN; varying float vH;
        void main(){ vC = color; vN = normalize(normal); vH = position.y;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: /* glsl */`
        uniform vec3 haze, moonDir, moonCol; uniform float hazeAmt, moonI; varying vec3 vC; varying vec3 vN; varying float vH;
        void main(){
          float lit = 0.18 + 0.82 * max(dot(normalize(vN), moonDir), 0.0) * moonI;
          vec3 c = vC * lit * moonCol * 0.55;
          // perspectiva aérea: a base some na névoa, os cumes aparecem mais
          float k = mix(hazeAmt, hazeAmt * 0.55, smoothstep(0.0, 60.0, vH));
          c = mix(c, haze, clamp(k, 0.0, 1.0));
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mountains = new THREE.Mesh(g, mat);
    this.mountains.renderOrder = -7;
    this.mountains.frustumCulled = false;
    this.group.add(this.mountains);
  }

  // ---------- cabana com janelas acesas ----------
  buildCabin() {
    const g = new THREE.Group();
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 256;
    const c = cv.getContext('2d');
    for (let i = 0; i < 16; i++) {
      const y = i * 16;
      const l = 22 + Math.random() * 10;
      c.fillStyle = `hsl(25, 40%, ${l}%)`;
      c.fillRect(0, y, 256, 16);
      c.fillStyle = 'rgba(0,0,0,0.45)';
      c.fillRect(0, y + 14, 256, 2);
      for (let k = 0; k < 6; k++) { c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(Math.random() * 256, y + 3 + Math.random() * 9, 30 + Math.random() * 60, 1); }
    }
    const wood = new THREE.CanvasTexture(cv);
    wood.colorSpace = THREE.SRGBColorSpace;
    wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
    wood.repeat.set(2, 1.2);
    const wm = new THREE.MeshStandardMaterial({ map: wood, roughness: 0.9 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.4, 3.4), wm);
    body.position.y = 1.2;
    g.add(body);
    // telhado
    const roofShape = new THREE.Shape();
    roofShape.moveTo(-2.5, 0); roofShape.lineTo(0, 1.6); roofShape.lineTo(2.5, 0); roofShape.lineTo(-2.5, 0);
    const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 4.0, bevelEnabled: false });
    roofGeo.translate(0, 2.4, -2.0);
    const roof = new THREE.Mesh(roofGeo, new THREE.MeshStandardMaterial({ color: '#eef3fb', roughness: 0.85 }));
    g.add(roof);
    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.4, 0.5), new THREE.MeshStandardMaterial({ color: '#5a3a2c', roughness: 0.95 }));
    chim.position.set(1.2, 3.6, -0.6);
    g.add(chim);
    // janelas quentes
    const winMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb257').multiplyScalar(2.2) });
    const frameMat = new THREE.MeshStandardMaterial({ color: '#2a1a10' });
    for (const x of [-1.2, 1.2]) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.7), winMat);
      w.position.set(x, 1.35, 1.71);
      g.add(w);
      const fv = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.7, 0.04), frameMat); fv.position.set(x, 1.35, 1.73); g.add(fv);
      const fh = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.05, 0.04), frameMat); fh.position.set(x, 1.35, 1.73); g.add(fh);
    }
    const door = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.6), new THREE.MeshStandardMaterial({ color: '#3b2416', roughness: 0.8 }));
    door.position.set(0, 0.8, 1.705);
    g.add(door);
    const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.06, 8, 20), new THREE.MeshStandardMaterial({ color: '#1d5a32', roughness: 0.8 }));
    wreath.position.set(0, 1.25, 1.75);
    g.add(wreath);
    const glow = new THREE.PointLight('#ffa64d', 6, 9, 2);
    glow.position.set(0, 1.3, 2.6);
    g.add(glow);
    this.cabinGlow = glow;
    g.position.set(-9, groundHeight(-9, -16) - 0.1, -16);
    g.rotation.y = 0.55;
    this.group.add(g);
  }

  buildLamp() {
    const g = new THREE.Group();
    const iron = new THREE.MeshStandardMaterial({ color: '#1b1d22', metalness: 0.7, roughness: 0.45 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 2.3, 10), iron);
    pole.position.y = 1.15; g.add(pole);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.16, 4), iron);
    cap.position.y = 2.55; cap.rotation.y = Math.PI / 4; g.add(cap);
    const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.26, 0.2), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc477').multiplyScalar(2.6) }));
    lantern.position.y = 2.36; g.add(lantern);
    const snowCap = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#eef3fb', roughness: 0.9 }));
    snowCap.scale.y = 0.45; snowCap.position.y = 2.62; g.add(snowCap);
    const l = new THREE.PointLight('#ffb867', 3.2, 7, 2);
    l.position.y = 2.3; g.add(l);
    g.position.set(-3.1, groundHeight(-3.1, -2.6), -2.6);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.group.add(g);
  }

  buildSnowman() {
    const g = new THREE.Group();
    const snowM = new THREE.MeshStandardMaterial({ color: '#f2f6fc', roughness: 0.9 });
    const sizes = [[0.3, 0.27], [0.22, 0.68], [0.16, 0.98]];
    for (const [r, y] of sizes) { const s = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), snowM); s.position.y = y; s.castShadow = true; s.receiveShadow = true; g.add(s); }
    const coal = new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.6 });
    for (const x of [-0.055, 0.055]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), coal); e.position.set(x, 1.02, 0.145); g.add(e); }
    for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), coal); b.position.set(0, 0.6 + i * 0.09, 0.21 - Math.abs(i - 1) * 0.01); g.add(b); }
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.14, 10), new THREE.MeshStandardMaterial({ color: '#e8701a', roughness: 0.6 }));
    nose.rotation.x = Math.PI / 2; nose.position.set(0, 0.98, 0.21); g.add(nose);
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.035, 10, 24), new THREE.MeshStandardMaterial({ color: '#b3202f', roughness: 0.85 }));
    scarf.rotation.x = Math.PI / 2; scarf.position.y = 0.84; g.add(scarf);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.22, 0.02), scarf.material);
    tail.position.set(0.09, 0.74, 0.13); tail.rotation.z = 0.2; g.add(tail);
    const hat = new THREE.Group();
    const hm = new THREE.MeshStandardMaterial({ color: '#161616', roughness: 0.5 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 24), hm);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.18, 24), hm);
    top.position.y = 0.1;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.112, 0.035, 24), new THREE.MeshStandardMaterial({ color: '#b3202f' }));
    band.position.y = 0.035;
    hat.add(brim, top, band);
    hat.position.y = 1.12; hat.rotation.z = -0.12; g.add(hat);
    const stickM = new THREE.MeshStandardMaterial({ color: '#4a2e1a', roughness: 0.9 });
    for (const sd of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.42, 6), stickM);
      arm.position.set(sd * 0.36, 0.78, 0); arm.rotation.z = sd * -1.0; g.add(arm);
    }
    g.position.set(2.3, groundHeight(2.3, -0.5) - 0.03, -0.5);
    g.rotation.y = -0.75;
    this.group.add(g);
  }

  // ---------- neve caindo ----------
  buildSnow(n) {
    if (this.snow) { this.group.remove(this.snow); this.snow.geometry.dispose(); }
    const N = 9000;
    n = Math.min(n * 1.3, N);
    const pos = new Float32Array(N * 3), rnd = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) {
      const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 14;
      pos.set([Math.cos(a) * r, Math.random() * 10, Math.sin(a) * r], i * 3);
      rnd.set([Math.random(), Math.random()], i * 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aR', new THREE.BufferAttribute(rnd, 2));
    this.maxSnow = n;
    this.snowU = { time: { value: 0 }, amount: { value: 0.6 }, scale: { value: innerHeight * this.stage.renderer.getPixelRatio() * 0.5 }, maxFrac: { value: n / N }, wind: { value: 0.3 } };
    addEventListener('resize', () => (this.snowU.scale.value = innerHeight * this.stage.renderer.getPixelRatio() * 0.5));
    const m = new THREE.ShaderMaterial({
      uniforms: this.snowU, transparent: true, depthWrite: false,
      vertexShader: /* glsl */`
        attribute vec2 aR; uniform float time, amount, scale, maxFrac, wind; varying float vA;
        void main(){
          vec3 p = position;
          float sp = 0.28 + aR.x * 0.42;
          p.y = mod(p.y - time * sp, 10.0);
          p.x += sin(time * (0.4 + aR.y) + aR.x * 40.0) * 0.22 + wind * (10.0 - p.y) * 0.08;
          p.z += cos(time * (0.3 + aR.x * 0.6) + aR.y * 30.0) * 0.22;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float on = step(aR.y, amount * maxFrac);
          gl_PointSize = on * (0.012 + aR.x * 0.022) * scale / -mv.z;
          vA = on * smoothstep(0.0, 0.6, p.y) * smoothstep(10.0, 8.5, p.y) * smoothstep(0.15, 0.6, -mv.z);
        }`,
      fragmentShader: /* glsl */`
        varying float vA;
        void main(){ float d = length(gl_PointCoord - .5); float a = smoothstep(.5, .1, d);
          gl_FragColor = vec4(vec3(0.95, 0.97, 1.0) * 1.15, a * vA * 0.9); }`,
    });
    this.snow = new THREE.Points(g, m);
    this.snow.frustumCulled = false;
    this.group.add(this.snow);
    this.setSnow(this.snowAmount);
  }

  setSnow(v) {
    this.snowAmount = v;
    if (this.snowU) this.snowU.amount.value = v;
  }

  // ---------- mapa de ambiente para reflexos das bolas ----------
  buildEnvMap() {
    const env = new THREE.Scene();
    const skyGeo = new THREE.SphereGeometry(20, 32, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `varying vec3 vP; void main(){ float h = normalize(vP).y;
        vec3 c = mix(vec3(0.55,0.6,0.7), vec3(0.03,0.05,0.12), smoothstep(-0.3, 0.6, h));
        c = mix(c, vec3(0.75,0.82,0.95), smoothstep(-0.05,-0.5,h)*0.6);
        gl_FragColor = vec4(c, 1.); }`,
    });
    env.add(new THREE.Mesh(skyGeo, skyMat));
    const palette = ['#ffb35c', '#ffcf8a', '#ff4d5e', '#4dff88', '#5aa8ff', '#ffd94d', '#ff7ae0'];
    const sg = new THREE.SphereGeometry(0.25, 8, 6);
    for (let i = 0; i < 70; i++) {
      const c = new THREE.Color(palette[i % palette.length]).multiplyScalar(4 + Math.random() * 5);
      const m = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: c }));
      const a = Math.random() * 6.28, y = (Math.random() - 0.3) * 6, r = 5 + Math.random() * 6;
      m.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      m.scale.setScalar(0.4 + Math.random() * 0.8);
      env.add(m);
    }
    const moonSpot = new THREE.Mesh(new THREE.SphereGeometry(1.4, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color('#cfe0ff').multiplyScalar(6) }));
    moonSpot.position.copy(MOON_DIR).multiplyScalar(16);
    env.add(moonSpot);
    const soft = new THREE.Mesh(new THREE.PlaneGeometry(14, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff2dc').multiplyScalar(1.6), side: THREE.DoubleSide }));
    soft.position.set(0, 12, 6); soft.lookAt(0, 0, 0);
    env.add(soft);
    const pm = new THREE.PMREMGenerator(this.stage.renderer);
    this.envRT = pm.fromScene(env, 0.02);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.75;
    pm.dispose();
  }

  // ---------- temas ----------
  setSky(key) {
    const s = SKIES[key] || SKIES.aurora;
    this.skyKey = key;
    const u = this.skyU;
    u.zenith.value.set(s.zenith); u.horizon.value.set(s.horizon); u.glowCol.value.set(s.glow);
    this.targetAurora = s.aurora;
    u.milky.value = s.milky; u.moonAmt.value = s.moon;
    this.starU.amt.value = s.stars;
    this.moon.visible = s.moon > 0;
    this.moon.material.opacity = s.moon;
    this.scene.fog = new THREE.FogExp2(s.fog, s.fogD);
    this.moonLight.color.set(s.moonCol);
    this.moonLight.intensity = s.moonI;
    this.hemi.color.set(s.hemiSky); this.hemi.groundColor.set(s.hemiGround); this.hemi.intensity = s.hemiI;
    this.snowU.wind.value = key === 'nevasca' ? 1.6 : 0.3;
    if (this.mountU) {
      this.mountU.haze.value.set(s.horizon).lerp(new THREE.Color(s.fog), 0.5);
      this.mountU.hazeAmt.value = key === 'nevasca' ? 0.92 : key === 'crepusculo' ? 0.5 : 0.48;
      this.mountU.moonI.value = s.moon > 0 ? s.moonI : 0.35;
      this.mountU.moonCol.value.set(s.moonCol);
    }
  }

  update(dt, t) {
    this.skyU.time.value = t;
    if (this.targetAurora != null) this.skyU.aurora.value += (this.targetAurora - this.skyU.aurora.value) * Math.min(1, dt * 1.5);
    this.starU.time.value = t;
    this.snowU.time.value = t;
    // céu e neve acompanham a câmera (parecem infinitos)
    const cp = this.stage.camera.position;
    this.sky.position.copy(cp);
    this.stars.position.copy(cp);
    this.moon.position.copy(MOON_DIR).multiplyScalar(200).add(cp);
  }
}
