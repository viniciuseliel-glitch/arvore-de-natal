// Árvore procedural realista (pinheiro tipo abeto):
// tronco com casca, verticilos de galhos que sobem e caem nas pontas, raminhos laterais e
// milhares de "cartões" de agulhas instanciados (textura desenhada em canvas), com variação de cor,
// sombreamento interno, neve opcional e balanço leve com o vento.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const TREE_H = 2.45;
export const TREE_BASE = 0.44;
export const TREE_R = 0.98;

export function envelope(y) {
  const t = THREE.MathUtils.clamp((y - TREE_BASE) / (TREE_H - TREE_BASE), 0, 1);
  return TREE_R * Math.pow(1 - t, 0.93) + 0.03;
}

function rng(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- texturas ----------
// Atlas com 3 variações de raminho (abeto escuro, abeto azulado, ponta de broto novo), 256x512 cada.
// Cada agulha é desenhada como uma lâmina fina: borda escura + nervura clara, afinando na ponta.
export const SPRIG_VARIANTS = 3;
function sprigTexture(maxAniso) {
  const W = 256, H = 512;
  const cv = document.createElement('canvas');
  cv.width = W * SPRIG_VARIANTS; cv.height = H;
  const g = cv.getContext('2d');
  g.lineCap = 'round';
  const palettes = [
    { dark: '#0c2416', mid: '#1d4a2b', light: '#3f7a45', tip: '#5d9150', stem: '#4b3a22' },
    { dark: '#0d2621', mid: '#21493f', light: '#47786a', tip: '#6c9a88', stem: '#4a3b26' },
    { dark: '#10291a', mid: '#25562f', light: '#4c8a45', tip: '#8fbd62', stem: '#56442a' },
  ];
  for (let v = 0; v < SPRIG_VARIANTS; v++) {
    const R = rng(11 + v * 97);
    const pal = palettes[v];
    const ox = v * W;
    const bend = (R() - 0.5) * 10;
    const stem = (t) => ({ x: ox + W / 2 + Math.sin(t * 2.4) * bend, y: H - 14 - t * (H - 40) });
    // lâmina de agulha
    const needle = (x, y, ang, len, w, t) => {
      const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
      const cx = (x + x2) / 2 + Math.cos(ang + 1.57) * len * 0.07, cy = (y + y2) / 2 + Math.sin(ang + 1.57) * len * 0.07;
      // corpo escuro
      const gr = g.createLinearGradient(x, y, x2, y2);
      gr.addColorStop(0, pal.dark); gr.addColorStop(0.55, pal.mid); gr.addColorStop(1, t > 0.7 ? pal.tip : pal.light);
      g.strokeStyle = gr; g.lineWidth = w;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(cx, cy, x2, y2); g.stroke();
      // nervura clara (reflexo da cera da agulha)
      g.strokeStyle = `rgba(170,215,150,${0.1 + R() * 0.1})`; g.lineWidth = Math.max(1, w * 0.32);
      g.beginPath(); g.moveTo(x + (x2 - x) * 0.15, y + (y2 - y) * 0.15); g.quadraticCurveTo(cx, cy, x2 - (x2 - x) * 0.08, y2 - (y2 - y) * 0.08); g.stroke();
    };
    // raminhos secundários (dão a forma de "pena" ramificada)
    const twigs = [];
    for (let i = 0; i < 4; i++) twigs.push({ t: 0.18 + i * 0.17 + R() * 0.05, side: i % 2 ? 1 : -1, ang: 0.65 + R() * 0.25, len: 0.32 - i * 0.04 });
    // agulhas de baixo (para trás, mais escuras e longas)
    for (let pass = 0; pass < 3; pass++) {
      const n = [70, 80, 60][pass];
      for (let i = 0; i < n; i++) {
        const t = 0.03 + (i / n) * 0.95;
        const s = stem(t);
        const taper = 1 - Math.pow(t, 2.4) * 0.6;
        for (const side of [-1, 1]) {
          const spread = [1.05, 0.8, 0.45][pass] + R() * 0.3;
          const ang = -Math.PI / 2 + side * spread;
          const len = [64, 54, 40][pass] * taper * (0.8 + R() * 0.35);
          needle(s.x + (R() - 0.5) * 3, s.y, ang, len, [5.2, 4.6, 4][pass], t);
        }
      }
    }
    // raminhos laterais com as próprias agulhas
    for (const tw of twigs) {
      const s = stem(tw.t);
      const ang = -Math.PI / 2 + tw.side * tw.ang;
      const L = tw.len * H * 0.55;
      const ex = s.x + Math.cos(ang) * L, ey = s.y + Math.sin(ang) * L;
      g.strokeStyle = pal.stem; g.lineWidth = 3;
      g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(ex, ey); g.stroke();
      const m = 22;
      for (let i = 0; i < m; i++) {
        const u = 0.08 + (i / m) * 0.9;
        const px = s.x + (ex - s.x) * u, py = s.y + (ey - s.y) * u;
        for (const sd of [-1, 1]) needle(px, py, ang + sd * (0.9 + R() * 0.3), 34 * (1 - u * 0.5) * (0.8 + R() * 0.3), 4, u * 0.9 + 0.1);
      }
    }
    // agulhas de cima (apontando para frente) e broto da ponta
    for (let i = 0; i < 70; i++) {
      const t = 0.06 + R() * 0.92;
      const s = stem(t);
      needle(s.x, s.y, -Math.PI / 2 + (R() - 0.5) * 1.0, 22 + R() * 22, 4, t + 0.2);
    }
    for (let i = 0; i < 14; i++) {
      const s = stem(0.93 + R() * 0.05);
      needle(s.x, s.y, -Math.PI / 2 + (R() - 0.5) * 0.8, 20 + R() * 16, 3.6, 1);
    }
    // caule
    g.strokeStyle = pal.stem; g.lineWidth = 4.5;
    g.beginPath();
    for (let t = 0; t <= 1.001; t += 0.05) { const s = stem(t); t === 0 ? g.moveTo(s.x, s.y) : g.lineTo(s.x, s.y); }
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

// Cartão do raminho: dobrado em "V" ao longo do caule e arqueado para baixo na ponta,
// para não parecer um papel chato de nenhum ângulo.
function sprigGeometry() {
  const geo = new THREE.PlaneGeometry(1, 1, 2, 6);
  geo.translate(0, 0.5, 0);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    p.setZ(i, 0.022 * (1 - Math.abs(x) * 2) - 0.035 * y * y);
  }
  geo.computeVertexNormals();
  return geo;
}

function barkTexture() {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 512;
  const g = cv.getContext('2d');
  g.fillStyle = '#4a3220'; g.fillRect(0, 0, 128, 512);
  const R = rng(3);
  for (let i = 0; i < 260; i++) {
    const x = R() * 128, w = 1 + R() * 4, y = R() * 512, h = 20 + R() * 120;
    g.fillStyle = R() > 0.5 ? `rgba(20,12,6,${0.3 + R() * 0.4})` : `rgba(120,90,60,${0.15 + R() * 0.25})`;
    g.fillRect(x, y, w, h);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 3);
  return t;
}

export class Tree {
  constructor(stage) {
    this.stage = stage;
    this.group = new THREE.Group();
    this.group.name = 'arvore';
    stage.scene.add(this.group);
    this.u = { time: { value: 0 }, frost: { value: 0.18 } };
    this.sprigTex = sprigTexture(stage.renderer.capabilities.getMaxAnisotropy());
    this.build(stage.q.density);
    stage.onUpdate((dt, t) => (this.u.time.value = t));
  }

  build(density) {
    for (const c of [...this.group.children]) {
      this.group.remove(c);
      c.geometry?.dispose();
      if (c.material && c.material !== this.needleMat) c.material.dispose?.();
    }
    const R = rng(20251224);
    const up = new THREE.Vector3(0, 1, 0);
    const cards = []; // {pos, dir, roll, len, wid, shade, snow}
    const branchGeos = [];

    const addSprig = (pos, dir, len, shade, outer, crossed = true) => {
      const rolls = crossed ? [-0.5 - R() * 0.25, 0.5 + R() * 0.25] : [(R() - 0.5) * 0.6];
      for (const roll of rolls) {
        cards.push({ pos: pos.clone(), dir: dir.clone(), roll, len: len * (0.9 + R() * 0.2), wid: len * 0.7, shade: shade * (0.88 + R() * 0.24), snow: outer });
      }
    };

    const spacing = 0.04 / Math.sqrt(density);
    const sizeK = 1 / Math.pow(density, 0.25);
    const levelStep = 0.068 / Math.sqrt(Math.max(density, 0.5));
    let level = 0;
    for (let y0 = TREE_BASE; y0 < TREE_H - 0.16; y0 += levelStep * (0.85 + R() * 0.3), level++) {
      const t = (y0 - TREE_BASE) / (TREE_H - TREE_BASE);
      const env = envelope(y0 + 0.05);
      const nb = Math.round(THREE.MathUtils.lerp(8, 4, t) + R());
      const off = level * 2.39996;
      for (let b = 0; b < nb; b++) {
        const az = off + (b / nb) * Math.PI * 2 + (R() - 0.5) * 0.5;
        const L = env * (0.82 + R() * 0.24);
        const h = new THREE.Vector3(Math.cos(az), 0, Math.sin(az));
        const side = new THREE.Vector3().crossVectors(h, up);
        const rise = THREE.MathUtils.lerp(0.16, 0.55, t) + (R() - 0.5) * 0.1;
        const droop = THREE.MathUtils.lerp(0.36, 0.14, t) + R() * 0.06;
        const wig = (R() - 0.5) * 0.18;
        const S = h.clone().multiplyScalar(0.035).setY(y0);
        const P = (s) => S.clone()
          .addScaledVector(h, L * s)
          .addScaledVector(up, L * (rise * s - droop * s * s))
          .addScaledVector(side, L * wig * s * s);
        const T = (s) => {
          const a = P(Math.max(0, s - 0.01)), c = P(Math.min(1, s + 0.01));
          return c.sub(a).normalize();
        };
        // madeira do galho
        const pts = [];
        for (let i = 0; i <= 6; i++) pts.push(P(i / 6));
        const curve = new THREE.CatmullRomCurve3(pts);
        const tube = new THREE.TubeGeometry(curve, 6, 0.011 * (1 - t * 0.55), 5, false);
        // afina na ponta
        const tp = tube.attributes.position;
        for (let i = 0; i < tp.count; i++) {
          const seg = Math.floor(i / 6) / 6;
          const c = curve.getPointAt(Math.min(seg, 1));
          const v = new THREE.Vector3(tp.getX(i), tp.getY(i), tp.getZ(i)).sub(c).multiplyScalar(1 - seg * 0.7).add(c);
          tp.setXYZ(i, v.x, v.y, v.z);
        }
        branchGeos.push(tube);

        // raminhos ao longo do galho
        const steps = Math.max(3, Math.floor(L / spacing));
        const sizeT = THREE.MathUtils.lerp(1.0, 0.72, t) * sizeK;
        for (let i = 0; i <= steps; i++) {
          const s = 0.16 + (i / steps) * 0.84;
          const p = P(s), d = T(s);
          const sd = new THREE.Vector3().crossVectors(d, up).normalize();
          const shade = 0.5 + 0.5 * s;            // dentro mais escuro
          const tipShort = 1 - Math.pow(s, 3) * 0.35;
          const len = 0.17 * sizeT * tipShort;
          for (const k of [-1, 1]) {
            const beta = 0.85 + R() * 0.35;
            const dir = d.clone().multiplyScalar(Math.cos(beta)).addScaledVector(sd, k * Math.sin(beta)).addScaledVector(up, -0.12 + R() * 0.1).normalize();
            addSprig(p, dir, len, shade, s);
          }
          if (i % 2 === 0 && R() > 0.3) {
            // raminho de cima, para dar volume
            const dir = d.clone().addScaledVector(up, 0.5).addScaledVector(sd, (R() - 0.5) * 0.8).normalize();
            addSprig(p, dir, len * 0.8, shade * 1.05, s, false);
          }
        }
        // ponta do galho
        addSprig(P(1), T(1), 0.19 * sizeT, 1.05, 1);
      }
    }

    // broto do topo (guia)
    for (let i = 0; i < 9; i++) {
      const yy = TREE_H - 0.3 + i * 0.03;
      const az = i * 2.4;
      const dir = new THREE.Vector3(Math.cos(az) * 0.55, 0.85, Math.sin(az) * 0.55).normalize();
      addSprig(new THREE.Vector3(0, yy, 0), dir, 0.15 * sizeK, 1.0, 0.8);
    }
    addSprig(new THREE.Vector3(0, TREE_H - 0.12, 0), up.clone(), 0.16, 1.05, 0.5);

    // enchimento interno escuro (esconde o vazio entre os galhos)
    const coreCount = cards.length; // sem o enchimento (modo leve da realidade aumentada)
    const fill = Math.round(1900 * density);
    for (let i = 0; i < fill; i++) {
      const y = TREE_BASE + 0.05 + R() * (TREE_H - TREE_BASE - 0.3);
      const env = envelope(y);
      const r = env * (0.25 + R() * 0.5);
      const az = R() * Math.PI * 2;
      const p = new THREE.Vector3(Math.cos(az) * r, y, Math.sin(az) * r);
      const dir = new THREE.Vector3(Math.cos(az), -0.1 + R() * 0.4, Math.sin(az)).normalize();
      addSprig(p, dir, 0.17 * sizeK, 0.42 + R() * 0.15, 0.1, false);
    }

    // ---------- monta o InstancedMesh das agulhas ----------
    const cardGeo = sprigGeometry();
    const N = cards.length;
    const snowAttr = new Float32Array(N), phase = new Float32Array(N), variant = new Float32Array(N);
    if (!this.needleMat) this.needleMat = this.makeNeedleMaterial();
    const mesh = new THREE.InstancedMesh(cardGeo, this.needleMat, N);
    const m = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
    const col = new THREE.Color();
    const q = new THREE.Quaternion();
    for (let i = 0; i < N; i++) {
      const c = cards[i];
      Y.copy(c.dir);
      Z.copy(up).addScaledVector(Y, -up.dot(Y));
      if (Z.lengthSq() < 1e-4) Z.set(1, 0, 0);
      Z.normalize();
      q.setFromAxisAngle(Y, c.roll);
      Z.applyQuaternion(q);
      X.crossVectors(Y, Z).normalize();
      m.makeBasis(X.multiplyScalar(c.wid), Y.clone().multiplyScalar(c.len), Z);
      m.setPosition(c.pos);
      mesh.setMatrixAt(i, m);
      // a cor vem da textura; aqui só um leve desvio de tom e a sombra interna
      const k = c.shade * (0.92 + R() * 0.22);
      col.setRGB(k * (0.92 + R() * 0.12), k, k * (0.9 + R() * 0.14));
      mesh.setColorAt(i, col);
      const vr = R();
      variant[i] = c.shade < 0.6 ? (vr < 0.6 ? 0 : 1) : c.snow > 0.85 && vr < 0.45 ? 2 : vr < 0.55 ? 0 : 1;
      snowAttr[i] = c.snow > 0.55 && Math.abs(Z.y) > 0.35 && R() > 0.25 ? c.snow * (0.6 + R() * 0.4) : 0;
      phase[i] = R() * 6.28;
    }
    cardGeo.setAttribute('aSnow', new THREE.InstancedBufferAttribute(snowAttr, 1));
    cardGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
    cardGeo.setAttribute('aVar', new THREE.InstancedBufferAttribute(variant, 1));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.customDepthMaterial = this.depthMat || (this.depthMat = this.makeDepthMaterial());
    mesh.frustumCulled = false;
    mesh.name = 'agulhas';
    this.needles = mesh;
    this.group.add(mesh);
    this.cardCount = N;
    this.coreCount = coreCount;

    // galhos
    const bg = mergeGeometries(branchGeos.map((g) => { g.deleteAttribute('uv'); return g; }));
    const branches = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ color: '#3b2a1a', roughness: 0.95 }));
    branches.castShadow = true;
    this.group.add(branches);

    // tronco
    const bark = barkTexture();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.08, TREE_H - 0.1, 14, 8),
      new THREE.MeshStandardMaterial({ map: bark, roughness: 0.95, color: '#a08060' }),
    );
    trunk.position.y = (TREE_H - 0.1) / 2;
    trunk.castShadow = true;
    this.group.add(trunk);

    // cone interno bem escuro
    const pts = [];
    for (let y = TREE_BASE; y <= TREE_H - 0.15; y += 0.05) pts.push(new THREE.Vector2(envelope(y) * 0.42, y));
    pts.push(new THREE.Vector2(0, TREE_H - 0.1));
    const inner = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), new THREE.MeshStandardMaterial({ color: '#06140b', roughness: 1 }));
    this.group.add(inner);

    // contorno real da folhagem (percentil 85 do raio das pontas por faixa de altura)
    this.profile = this.measureProfile(cards);

    // casca invisível para o raycast de colocação dos enfeites (um pouco para dentro das pontas)
    const sp = [new THREE.Vector2(0.02, TREE_BASE - 0.12)];
    for (let y = TREE_BASE - 0.06; y <= TREE_H - 0.12; y += 0.03) sp.push(new THREE.Vector2(Math.max(0.03, this.outerR(y) - 0.012), y));
    sp.push(new THREE.Vector2(0.02, TREE_H - 0.06));
    this.shell = new THREE.Mesh(new THREE.LatheGeometry(sp, 48), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    this.shell.visible = false;
    this.shell.name = 'casca';
    this.group.add(this.shell);
  }

  measureProfile(cards) {
    const BIN = 0.04, n = Math.ceil((TREE_H + 0.2) / BIN);
    const bins = Array.from({ length: n }, () => []);
    const tip = new THREE.Vector3();
    for (const c of cards) {
      if (c.shade < 0.45) continue; // enchimento interno
      tip.copy(c.pos).addScaledVector(c.dir, c.len * 0.6);
      const b = Math.floor(tip.y / BIN);
      if (b >= 0 && b < n) bins[b].push(Math.hypot(tip.x, tip.z));
    }
    const prof = bins.map((a, i) => {
      if (a.length < 4) return i * BIN < TREE_BASE ? 0.08 : envelope(i * BIN) * 0.9;
      a.sort((x, y) => x - y);
      return a[Math.floor(a.length * 0.85)];
    });
    // suaviza
    return prof.map((v, i) => (prof[Math.max(0, i - 1)] + v * 2 + prof[Math.min(n - 1, i + 1)]) / 4);
  }

  // raio externo da folhagem na altura y
  outerR(y) {
    const BIN = 0.04, p = this.profile;
    const f = THREE.MathUtils.clamp(y / BIN - 0.5, 0, p.length - 1.001);
    const i = Math.floor(f);
    return p[i] + (p[i + 1] - p[i]) * (f - i);
  }

  makeNeedleMaterial() {
    const mat = new THREE.MeshStandardMaterial({
      map: this.sprigTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.88, metalness: 0, envMapIntensity: 0.28,
      alphaToCoverage: this.stage.q.msaa > 0,
    });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.time = this.u.time;
      sh.uniforms.frost = this.u.frost;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aSnow; attribute float aPhase; attribute float aVar; uniform float time; varying float vSnow; varying vec2 vUv2;')
        .replace('#include <uv_vertex>', `#include <uv_vertex>\n          vMapUv.x = (vMapUv.x + aVar) / ${SPRIG_VARIANTS}.0;`)
        // Normais "de copa": mistura a normal do cartão (virada para fora) com a direção radial
        // a partir do eixo da árvore, para a folhagem receber luz como um volume macio.
        .replace('#include <defaultnormal_vertex>', `
          vec3 cardN = normalize(mat3(instanceMatrix) * objectNormal);
          vec3 ip = instanceMatrix[3].xyz;
          vec3 radial = normalize(vec3(ip.x, 0.45 * length(ip.xz) + 0.12, ip.z));
          if (dot(cardN, radial) < 0.0) cardN = -cardN;
          vec3 transformedNormal = normalMatrix * normalize(mix(cardN, radial, 0.62));`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vSnow = aSnow; vUv2 = uv;
          float sway = uv.y * uv.y;
          transformed.x += sin(time * 1.6 + aPhase) * 0.025 * sway;
          transformed.z += cos(time * 1.1 + aPhase * 1.3) * 0.02 * sway;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float frost; varying float vSnow; varying vec2 vUv2;')
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n          normal = normalize(vNormal);')
        .replace('#include <map_fragment>', `#include <map_fragment>
          {
            float n = fract(sin(dot(floor(vUv2 * vec2(10.0, 22.0)), vec2(12.9898, 78.233))) * 43758.5453);
            float s = clamp(vSnow * frost * 1.6, 0.0, 1.0) * smoothstep(0.25, 0.9, vUv2.y) * step(0.35, n);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.95, 1.0), s);
          }`);
    };
    return mat;
  }

  // sombra com o recorte certo das agulhas (mesmo deslocamento no atlas)
  makeDepthMaterial() {
    const mat = new THREE.MeshDepthMaterial({ map: this.sprigTex, alphaTest: 0.45, depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aVar;')
        .replace('#include <uv_vertex>', `#include <uv_vertex>\n          vMapUv.x = (vMapUv.x + aVar) / ${SPRIG_VARIANTS}.0;`);
    };
    return mat;
  }

  setFrost(v) { this.u.frost.value = v; }

  rebuild(density) {
    this.needleMat.alphaToCoverage = this.stage.q.msaa > 0;
    this.needleMat.needsUpdate = true;
    this.build(density);
  }
}
