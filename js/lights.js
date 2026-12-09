// Pisca-pisca: fio em espiral que se apoia nas pontas dos galhos (com barriguinha entre os apoios),
// lâmpadas instanciadas com brilho HDR (o bloom faz o halo) e luzes pontuais que acompanham as cores.
import * as THREE from 'three';
import { envelope, TREE_H, TREE_BASE } from './tree.js';

export const LIGHT_MODES = {
  classico:  { label: 'Clássico',   desc: 'branco quente',          dots: ['#ffcf8a', '#ffcf8a', '#ffcf8a'] },
  colorido:  { label: 'Colorido',   desc: 'cores firmes',           dots: ['#ff4d5e', '#4dff88', '#5aa8ff'] },
  pisca:     { label: 'Pisca-pisca', desc: 'acende e apaga',        dots: ['#ffd94d', '#ff4d5e', '#4dff88'] },
  sequencia: { label: 'Sequência',  desc: 'ondas descendo',         dots: ['#ff7ae0', '#ffd94d', '#5aa8ff'] },
  arcoiris:  { label: 'Arco-íris',  desc: 'cores que correm',       dots: ['#ff4d5e', '#ffd94d', '#4dff88'] },
  respirar:  { label: 'Respirar',   desc: 'acende devagar',         dots: ['#ffb35c', '#ff4d5e', '#ffb35c'] },
  neve:      { label: 'Cristal',    desc: 'faíscas brancas',        dots: ['#dff1ff', '#bfe0ff', '#ffffff'] },
  desligado: { label: 'Desligado',  desc: 'só a luz da lua',        dots: ['#333', '#333', '#333'] },
};

const PALETTE = ['#ff2a3d', '#2bff6a', '#2f7dff', '#ffb11f', '#ff4fd8', '#ffe14d', '#3fe0ff'].map((c) => new THREE.Color(c));
const WARM = new THREE.Color('#ffb257');
const COOL = new THREE.Color('#cfe6ff');

export class TreeLights {
  constructor(stage, tree) {
    this.stage = stage;
    this.tree = tree;
    this.group = new THREE.Group();
    stage.scene.add(this.group);
    this.mode = localStorage.getItem('arvore:luzes') || 'pisca';
    if (!LIGHT_MODES[this.mode]) this.mode = 'pisca';
    this.speed = +localStorage.getItem('arvore:luzes-vel') || 1;
    this.bright = +localStorage.getItem('arvore:luzes-brilho') || 1;
    this.level = 1; // apaga/acende suave
    this.build();
    stage.onUpdate((dt, t) => this.update(dt, t));
  }

  build() {
    const turns = 8.5;
    const top = TREE_H - 0.22, bottom = TREE_BASE + 0.06;
    // pontos de apoio nas pontas dos galhos e barriguinha entre eles
    const pts = [];
    const STEPS = 2400;
    const supportsPerTurn = 9;
    for (let i = 0; i <= STEPS; i++) {
      const s = i / STEPS;
      const y0 = top - s * (top - bottom);
      const ang = s * turns * Math.PI * 2;
      const f = (s * turns * supportsPerTurn) % 1;
      const sag = Math.sin(f * Math.PI);
      const r = (this.tree ? this.tree.outerR(y0) * 0.93 : envelope(y0 + 0.04) * 0.9) - sag * 0.03;
      const y = y0 - sag * 0.035 * (0.6 + (1 - s) * 0.4);
      pts.push(new THREE.Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r));
    }
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    this.curve = curve;
    const wire = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 2400, 0.0022, 4, false),
      new THREE.MeshStandardMaterial({ color: '#0d2a16', roughness: 0.6 }),
    );
    this.group.add(wire);

    const len = curve.getLength();
    const N = Math.floor(len / 0.085);
    this.N = N;
    // lâmpada (formato de minilâmpada) + soquete
    const bulbGeo = new THREE.CapsuleGeometry(0.0085, 0.016, 4, 10);
    bulbGeo.translate(0, 0.022, 0);
    const sockGeo = new THREE.CylinderGeometry(0.0065, 0.0075, 0.014, 8);
    sockGeo.translate(0, 0.007, 0);
    this.bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: true });
    this.bulbs = new THREE.InstancedMesh(bulbGeo, this.bulbMat, N);
    this.sockets = new THREE.InstancedMesh(sockGeo, new THREE.MeshStandardMaterial({ color: '#123d20', roughness: 0.5 }), N);
    this.halo = this.makeHalo(N);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1);
    this.pos = [];
    this.base = [];
    this.phase = new Float32Array(N);
    this.rand = new Float32Array(N);
    const haloPos = this.halo.geometry.attributes.position.array;
    for (let i = 0; i < N; i++) {
      const u = (i + 0.5) / N;
      const p = curve.getPointAt(u);
      const out = new THREE.Vector3(p.x, 0, p.z).normalize();
      const dir = out.clone().multiplyScalar(0.8).add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.35 + Math.random() * 0.5, (Math.random() - 0.5) * 0.6)).normalize();
      q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      m.compose(p, q, s);
      this.bulbs.setMatrixAt(i, m);
      this.sockets.setMatrixAt(i, m);
      const tip = p.clone().addScaledVector(dir, 0.024);
      this.pos.push(tip);
      haloPos.set([tip.x, tip.y, tip.z], i * 3);
      this.base.push(PALETTE[i % PALETTE.length]);
      this.phase[i] = Math.random() * 100;
      this.rand[i] = Math.random();
      this.bulbs.setColorAt(i, WARM);
    }
    this.halo.geometry.attributes.position.needsUpdate = true;
    this.bulbs.frustumCulled = false;
    this.group.add(this.bulbs, this.sockets, this.halo);

    // luzes pontuais distribuídas pela altura (iluminam os enfeites)
    this.points = [];
    const nl = this.stage.q.lights;
    for (let k = 0; k < nl; k++) {
      const u = (k + 0.5) / nl;
      const p = curve.getPointAt(u);
      const L = new THREE.PointLight('#ffb35c', 0.6, 1.6, 2);
      L.position.set(p.x * 0.85, p.y, p.z * 0.85);
      L.userData.range = [Math.floor((k / nl) * N), Math.floor(((k + 1) / nl) * N)];
      this.points.push(L);
      this.group.add(L);
    }
  }

  // halo suave (aparece mais quando o bloom está fraco/desligado)
  makeHalo(N) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    const m = new THREE.ShaderMaterial({
      uniforms: { scale: { value: innerHeight * this.stage.renderer.getPixelRatio() * 0.5 }, amt: { value: 0.5 } },
      vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `uniform float scale; varying vec3 vC; void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix * mv; gl_PointSize = 0.07 * scale / -mv.z; }`,
      fragmentShader: `uniform float amt; varying vec3 vC; void main(){ float d = length(gl_PointCoord-.5)*2.; float a = exp(-d*d*5.0) * (1.0 - d); gl_FragColor = vec4(vC * a * amt, 1.0); }`,
    });
    addEventListener('resize', () => (m.uniforms.scale.value = innerHeight * this.stage.renderer.getPixelRatio() * 0.5));
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    return pts;
  }

  setMode(mode) {
    if (!LIGHT_MODES[mode]) return;
    this.mode = mode;
    localStorage.setItem('arvore:luzes', mode);
  }
  setSpeed(v) { this.speed = v; localStorage.setItem('arvore:luzes-vel', v); }
  setBright(v) { this.bright = v; localStorage.setItem('arvore:luzes-brilho', v); }

  // intensidade e cor de cada lâmpada no tempo t
  colorAt(i, t, out) {
    const N = this.N, ph = this.phase[i], r = this.rand[i];
    const u = i / N;
    let k = 1;
    switch (this.mode) {
      case 'classico':
        out.copy(WARM);
        k = 0.85 + 0.15 * Math.sin(t * 2.2 + ph) * Math.sin(t * 0.9 + ph * 2.0);
        break;
      case 'colorido':
        out.copy(this.base[i]);
        k = 0.88 + 0.12 * Math.sin(t * 1.4 + ph);
        break;
      case 'pisca': {
        out.copy(this.base[i]);
        const cyc = (t * (0.35 + r * 0.5) + ph) % 1;
        k = cyc < 0.62 ? 1 : cyc < 0.7 ? 1 - (cyc - 0.62) / 0.08 : cyc < 0.92 ? 0.04 : (cyc - 0.92) / 0.08;
        break;
      }
      case 'sequencia': {
        out.copy(this.base[(Math.floor(i / 3)) % PALETTE.length]);
        const w = Math.sin((u * 40 - t * 2.2) );
        k = 0.06 + 0.94 * Math.pow(Math.max(0, w), 3);
        break;
      }
      case 'arcoiris':
        out.setHSL((((u * 3 - t * 0.12) % 1) + 1) % 1, 1, 0.55);
        k = 1;
        break;
      case 'respirar': {
        const grp = i % 2;
        out.copy(grp ? WARM : PALETTE[0]);
        k = 0.1 + 0.9 * Math.pow(0.5 + 0.5 * Math.sin(t * 0.9 + grp * Math.PI), 2);
        break;
      }
      case 'neve': {
        out.copy(COOL);
        const sp = Math.pow(Math.max(0, Math.sin(t * (1.8 + r * 2.5) + ph * 7)), 24);
        k = 0.25 + 1.6 * sp;
        break;
      }
      case 'desligado':
        out.setRGB(0.02, 0.02, 0.02);
        k = 0;
        break;
    }
    return k;
  }

  update(dt, t) {
    const T = t * this.speed;
    const c = this._c || (this._c = new THREE.Color());
    const col = this._c2 || (this._c2 = new THREE.Color());
    const hc = this.halo.geometry.attributes.color.array;
    const sums = this.points.map(() => [0, 0, 0, 0]);
    const B = 3.2 * this.bright;
    for (let i = 0; i < this.N; i++) {
      const k = this.colorAt(i, T, c) * this.level;
      const on = Math.max(k, 0.03);
      col.copy(c).multiplyScalar(B * on + 0.08);
      this.bulbs.setColorAt(i, col);
      hc[i * 3] = c.r * k; hc[i * 3 + 1] = c.g * k; hc[i * 3 + 2] = c.b * k;
      const L = Math.min(this.points.length - 1, Math.floor((i / this.N) * this.points.length));
      const sm = sums[L]; sm[0] += c.r * k; sm[1] += c.g * k; sm[2] += c.b * k; sm[3]++;
    }
    this.bulbs.instanceColor.needsUpdate = true;
    this.halo.geometry.attributes.color.needsUpdate = true;
    this.halo.material.uniforms.amt.value = (this.stage.bloom?.enabled ? 0.35 : 0.9) * this.bright;
    let total = 0;
    this.points.forEach((L, k) => {
      const [r, g, b, n] = sums[k];
      const avg = new THREE.Color(r / n, g / n, b / n);
      const I = Math.max(avg.r, avg.g, avg.b);
      if (I > 0) L.color.copy(avg.multiplyScalar(1 / I));
      L.intensity = I * 1.1 * this.bright;
      total += I;
    });
    this.glow = total / Math.max(1, this.points.length);
  }
}
