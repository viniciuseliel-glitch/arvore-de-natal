// Catálogo e fábrica de enfeites. Cada enfeite é um Group cuja origem é o gancho
// (assim ele balança em volta do ponto onde está pendurado).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const COLORS = {
  vermelho: '#b3121f', dourado: '#d4a238', prata: '#c9ccd3', verde: '#136b36', azul: '#1b4fb3',
  rosa: '#e0609a', roxo: '#6a2aa8', branco: '#f2f2ee', cobre: '#b36a3c', turquesa: '#18a3a0', vinho: '#5e0f22', champanhe: '#e8d3a8',
};
export const FINISHES = {
  espelhado: 'Espelhado', acetinado: 'Acetinado', glitter: 'Glitter', furtacor: 'Furta-cor', listrado: 'Listrado', pintado: 'Pintado',
};
export const SIZES = { p: ['P', 0.95], m: ['M', 1.25], g: ['G', 1.6] };

// id: [nome, emoji, usa cor?, usa acabamento?, cor padrão]
export const CATALOG = {
  bola:     ['Bola', '🔴', true, true, 'vermelho'],
  gota:     ['Gota', '💧', true, true, 'dourado'],
  sino:     ['Sino', '🔔', true, false, 'dourado'],
  estrela:  ['Estrela', '⭐', true, false, 'dourado'],
  floco:    ['Floco de neve', '❄️', true, false, 'prata'],
  coracao:  ['Coração', '❤️', true, false, 'vermelho'],
  bengala:  ['Bengala doce', '🍬', true, false, 'vermelho'],
  pinha:    ['Pinha', '🌰', false, false, 'cobre'],
  laco:     ['Laço', '🎀', true, false, 'vermelho'],
  gengibre: ['Biscoito', '🍪', false, false, 'cobre'],
  pingente: ['Pingente de gelo', '🧊', false, false, 'branco'],
  anjo:     ['Anjinho', '👼', true, false, 'branco'],
};

const cacheGeo = new Map();
const cacheMat = new Map();
const cacheTex = new Map();
function geo(key, make) { if (!cacheGeo.has(key)) cacheGeo.set(key, make()); return cacheGeo.get(key); }
function mat(key, make) { if (!cacheMat.has(key)) cacheMat.set(key, make()); return cacheMat.get(key); }

// ---------- texturas ----------
function canvasTex(key, w, h, draw, srgb = true) {
  if (cacheTex.has(key)) return cacheTex.get(key);
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  cacheTex.set(key, t);
  return t;
}
const glitterNormal = () => canvasTex('glitterN', 256, 256, (g, w, h) => {
  const img = g.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const a = Math.random() * 6.28, r = Math.pow(Math.random(), 0.6) * 0.9;
    img.data[i * 4] = (Math.cos(a) * r * 0.5 + 0.5) * 255;
    img.data[i * 4 + 1] = (Math.sin(a) * r * 0.5 + 0.5) * 255;
    img.data[i * 4 + 2] = 200; img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}, false);
const stripeTex = (hex) => canvasTex('stripe' + hex, 256, 256, (g, w, h) => {
  g.fillStyle = hex; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 64) {
    g.fillStyle = '#f4e3b0'; g.fillRect(0, y + 22, w, 14);
    g.fillStyle = '#d6a740'; g.fillRect(0, y + 20, w, 3); g.fillRect(0, y + 36, w, 3);
  }
});
const paintedTex = (hex) => canvasTex('paint' + hex, 512, 256, (g, w, h) => {
  g.fillStyle = hex; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#f1d27a'; g.lineWidth = 3; g.lineCap = 'round';
  // flocos e arabescos dourados
  for (let i = 0; i < 9; i++) {
    const x = (i / 9) * w + 20, y = h * (0.35 + 0.3 * ((i % 2) ? 1 : 0));
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 16, y + Math.sin(a) * 16); g.stroke();
      g.beginPath(); g.moveTo(x + Math.cos(a) * 9, y + Math.sin(a) * 9); g.lineTo(x + Math.cos(a + 0.5) * 13, y + Math.sin(a + 0.5) * 13); g.stroke();
    }
  }
  g.lineWidth = 2.5;
  for (const yy of [h * 0.12, h * 0.88]) {
    g.beginPath();
    for (let x = 0; x <= w; x += 4) g.lineTo(x, yy + Math.sin(x / 18) * 6);
    g.stroke();
  }
  g.fillStyle = '#ffffff';
  for (let i = 0; i < 60; i++) { g.globalAlpha = 0.5 + Math.random() * 0.5; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 1.2, 0, 7); g.fill(); }
  g.globalAlpha = 1;
});
const candyTex = () => canvasTex('candy', 64, 512, (g, w, h) => {
  g.fillStyle = '#fbf7ef'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#c8102e';
  for (let y = -64; y < h + 64; y += 48) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + 32); g.lineTo(w, y + 50); g.lineTo(0, y + 18); g.fill(); }
  g.fillStyle = '#2e8b57';
  for (let y = -64; y < h + 64; y += 48) { g.beginPath(); g.moveTo(0, y + 22); g.lineTo(w, y + 54); g.lineTo(w, y + 58); g.lineTo(0, y + 26); g.fill(); }
});
const gingerTex = () => canvasTex('ginger', 256, 256, (g, w, h) => {
  g.fillStyle = '#b8743c'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(80,40,10,${Math.random() * 0.25})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  g.strokeStyle = '#fffaf0'; g.lineWidth = 5; g.lineCap = 'round';
  // olhos, boca e botões (a forma ocupa o centro da textura)
  g.fillStyle = '#fffaf0';
  g.beginPath(); g.arc(112, 62, 6, 0, 7); g.arc(144, 62, 6, 0, 7); g.fill();
  g.beginPath(); g.arc(128, 74, 16, 0.3, Math.PI - 0.3); g.stroke();
  g.fillStyle = '#d0213a'; g.beginPath(); g.arc(128, 128, 8, 0, 7); g.fill();
  g.fillStyle = '#2e9b57'; g.beginPath(); g.arc(128, 156, 8, 0, 7); g.fill();
  g.strokeStyle = '#fffaf0'; g.lineWidth = 4;
  for (const [x, y] of [[60, 120], [196, 120]]) { g.beginPath(); for (let k = 0; k < 5; k++) g.lineTo(x - 14 + k * 7, y + (k % 2 ? 6 : -6)); g.stroke(); }
  for (const [x, y] of [[96, 226], [160, 226]]) { g.beginPath(); for (let k = 0; k < 5; k++) g.lineTo(x - 14 + k * 7, y + (k % 2 ? 6 : -6)); g.stroke(); }
});

// ---------- materiais ----------
function finishMaterial(colorKey, finish) {
  const hex = COLORS[colorKey] || colorKey || COLORS.vermelho;
  return mat(`f:${hex}:${finish}`, () => {
    const c = new THREE.Color(hex);
    switch (finish) {
      case 'acetinado':
        return new THREE.MeshPhysicalMaterial({ color: c, metalness: 0.65, roughness: 0.38, clearcoat: 0.35, clearcoatRoughness: 0.4 });
      case 'glitter': {
        const n = glitterNormal();
        n.repeat.set(4, 2);
        return new THREE.MeshPhysicalMaterial({ color: c, metalness: 0.9, roughness: 0.32, normalMap: n, normalScale: new THREE.Vector2(1.4, 1.4), clearcoat: 0.6, clearcoatRoughness: 0.15 });
      }
      case 'furtacor':
        return new THREE.MeshPhysicalMaterial({ color: c.clone().lerp(new THREE.Color('#ffffff'), 0.35), metalness: 0.15, roughness: 0.05, transparent: true, opacity: 0.55, iridescence: 1, iridescenceIOR: 1.6, iridescenceThicknessRange: [200, 900], clearcoat: 1, side: THREE.DoubleSide, depthWrite: false });
      case 'listrado':
        return new THREE.MeshPhysicalMaterial({ map: stripeTex(hex), metalness: 0.45, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 });
      case 'pintado':
        return new THREE.MeshPhysicalMaterial({ map: paintedTex(hex), metalness: 0.3, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06 });
      default: // espelhado
        return new THREE.MeshPhysicalMaterial({ color: c, metalness: 1, roughness: 0.07, clearcoat: 1, clearcoatRoughness: 0.03 });
    }
  });
}
const gold = () => mat('gold', () => new THREE.MeshPhysicalMaterial({ color: '#d9ab45', metalness: 1, roughness: 0.22 }));
const goldWire = () => mat('goldwire', () => new THREE.MeshStandardMaterial({ color: '#c9a04a', metalness: 0.9, roughness: 0.35 }));
const colorMetal = (key, rough = 0.2) => mat(`cm:${key}:${rough}`, () => new THREE.MeshPhysicalMaterial({ color: COLORS[key] || key, metalness: 1, roughness: rough, clearcoat: 0.5 }));
const velvet = (key) => mat(`velvet:${key}`, () => new THREE.MeshPhysicalMaterial({ color: COLORS[key] || key, roughness: 0.75, sheen: 1, sheenRoughness: 0.4, sheenColor: new THREE.Color(COLORS[key] || key).lerp(new THREE.Color('#fff'), 0.4) }));

// ---------- peças comuns ----------
function capAndLoop(group, yTop, r = 0.011) {
  const cap = new THREE.Mesh(geo('cap', () => {
    const pts = [];
    for (let i = 0; i <= 8; i++) { const y = (i / 8) * 0.014; pts.push(new THREE.Vector2(0.011 * (1 - (i % 2) * 0.08) - y * 0.12, y)); }
    pts.push(new THREE.Vector2(0.0, 0.0142));
    return new THREE.LatheGeometry(pts, 18);
  }), gold());
  cap.scale.setScalar(r / 0.011);
  cap.position.y = yTop - 0.003;
  const loop = new THREE.Mesh(geo('loop', () => new THREE.TorusGeometry(0.0045, 0.0011, 6, 14)), gold());
  loop.position.y = yTop + 0.016 * (r / 0.011);
  group.add(cap, loop);
  return yTop + 0.02 * (r / 0.011);
}
function hook(group, fromY) {
  // fiozinho dourado do enfeite até o galho (origem do grupo)
  const len = Math.max(0.002, -fromY);
  const w = new THREE.Mesh(geo('wire', () => new THREE.CylinderGeometry(0.0007, 0.0007, 1, 4).translate(0, 0.5, 0)), goldWire());
  w.scale.y = len;
  w.position.y = fromY;
  group.add(w);
}

function lathe(key, profile, seg = 40) {
  return geo(key, () => {
    const g = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), seg);
    g.computeVertexNormals();
    return g;
  });
}

// ---------- tipos ----------
const builders = {
  bola(g, o) {
    const R = 0.04;
    const m = new THREE.Mesh(geo('sphere', () => new THREE.SphereGeometry(R, 48, 32)), finishMaterial(o.color, o.finish));
    m.position.y = -R - 0.03;
    g.add(m);
    const top = capAndLoop(g, -0.03 - 0.001);
    hook(g, top);
  },
  gota(g, o) {
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40; // 0 embaixo (ponta) -> 1 em cima
      const y = -0.1 + t * 0.1;
      const r = 0.034 * Math.sin(Math.PI * Math.pow(t, 0.75)) * (t < 0.15 ? Math.pow(t / 0.15, 0.6) : 1) + 0.0005;
      pts.push([r, y]);
    }
    const m = new THREE.Mesh(lathe('gota', pts), finishMaterial(o.color, o.finish));
    m.position.y = -0.03;
    g.add(m);
    hook(g, capAndLoop(g, -0.032, 0.008));
  },
  sino(g, o) {
    const pts = [[0.0, -0.002], [0.034, -0.004], [0.036, 0.0], [0.031, 0.006], [0.024, 0.016], [0.019, 0.03], [0.017, 0.042], [0.014, 0.05], [0.006, 0.054], [0.0, 0.055]];
    const bell = new THREE.Mesh(lathe('sino', pts.map(([x, y]) => [x, y])), colorMetal(o.color, 0.18));
    bell.material.side = THREE.DoubleSide;
    bell.position.y = -0.085;
    g.add(bell);
    const clap = new THREE.Mesh(geo('clap', () => new THREE.SphereGeometry(0.008, 16, 12)), gold());
    clap.position.y = -0.088;
    g.add(clap);
    // lacinho de veludo vermelho
    const bow = makeBow('vermelho', 0.45);
    bow.position.y = -0.027;
    g.add(bow);
    hook(g, -0.022);
  },
  estrela(g, o) {
    const m = new THREE.Mesh(geo('estrela', () => starGeo(0.045, 0.019, 0.008)), colorMetal(o.color, 0.12));
    m.position.y = -0.06;
    g.add(m);
    hook(g, -0.016);
  },
  floco(g, o) {
    const m = new THREE.Mesh(geo('floco', snowflakeGeo), colorMetal(o.color === 'dourado' ? 'dourado' : o.color, 0.25));
    m.position.y = -0.058;
    g.add(m);
    const gem = new THREE.Mesh(geo('gem', () => new THREE.IcosahedronGeometry(0.008, 0)), mat('gem', () => new THREE.MeshPhysicalMaterial({ color: '#d8f0ff', metalness: 0, roughness: 0, transmission: 0, clearcoat: 1, iridescence: 1 })));
    gem.position.y = -0.058;
    g.add(gem);
    hook(g, -0.006);
  },
  coracao(g, o) {
    const m = new THREE.Mesh(geo('coracao', heartGeo), finishMaterial(o.color, 'glitter'));
    m.position.y = -0.065;
    g.add(m);
    hook(g, -0.022);
  },
  bengala(g) {
    const m = new THREE.Mesh(geo('bengala', () => {
      const path = new THREE.CurvePath();
      path.add(new THREE.LineCurve3(new THREE.Vector3(0, -0.12, 0), new THREE.Vector3(0, -0.01, 0)));
      const arc = new THREE.EllipseCurve(0.018, -0.01, 0.018, 0.018, Math.PI, 0, true);
      const ap = arc.getPoints(16).map((p) => new THREE.Vector3(p.x, p.y, 0));
      path.add(new THREE.CatmullRomCurve3(ap));
      const tube = new THREE.TubeGeometry(path, 64, 0.0065, 12, false);
      return tube;
    }), mat('candyMat', () => { const t = candyTex(); t.repeat.set(1, 3); return new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05 }); }));
    m.position.set(-0.036, -0.004, 0);
    g.add(m);
  },
  pinha(g) {
    const m = new THREE.Mesh(geo('pinha', pineconeGeo), mat('pinhaMat', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })));
    m.position.y = -0.085;
    g.add(m);
    const bow = makeBow('vermelho', 0.4);
    bow.position.y = -0.016;
    g.add(bow);
    hook(g, -0.012);
  },
  laco(g, o) {
    const bow = makeBow(o.color, 1);
    bow.position.y = -0.03;
    g.add(bow);
    hook(g, -0.02);
  },
  gengibre(g) {
    const m = new THREE.Mesh(geo('gengibre', gingerGeo), [
      mat('gingerFront', () => new THREE.MeshStandardMaterial({ map: gingerTex(), roughness: 0.8 })),
      mat('gingerSide', () => new THREE.MeshStandardMaterial({ color: '#8f5427', roughness: 0.9 })),
    ]);
    m.position.y = -0.068;
    g.add(m);
    hook(g, -0.012);
  },
  pingente(g) {
    const pts = [];
    for (let i = 0; i <= 30; i++) { const t = i / 30; pts.push([0.0095 * Math.pow(t, 0.55) * (1 + 0.12 * Math.sin(t * 40)), -0.13 + t * 0.13]); }
    const m = new THREE.Mesh(lathe('pingente', pts, 10), mat('ice', () => new THREE.MeshPhysicalMaterial({ color: '#e8f6ff', metalness: 0, roughness: 0.02, transparent: true, opacity: 0.6, iridescence: 0.6, clearcoat: 1, flatShading: true, depthWrite: false })));
    m.position.y = -0.008;
    g.add(m);
    hook(g, -0.008);
  },
  anjo(g, o) {
    const body = new THREE.Mesh(lathe('anjoCorpo', [[0, -0.075], [0.03, -0.075], [0.022, -0.05], [0.014, -0.03], [0.01, -0.022], [0, -0.02]], 28), velvet(o.color));
    g.add(body);
    const head = new THREE.Mesh(geo('cabeca', () => new THREE.SphereGeometry(0.011, 20, 14)), mat('pele', () => new THREE.MeshStandardMaterial({ color: '#f2c9a0', roughness: 0.6 })));
    head.position.y = -0.011;
    g.add(head);
    const halo = new THREE.Mesh(geo('aureola', () => new THREE.TorusGeometry(0.01, 0.0016, 8, 24)), gold());
    halo.rotation.x = Math.PI / 2 - 0.3; halo.position.y = 0.003;
    g.add(halo);
    for (const s of [-1, 1]) {
      const w = new THREE.Mesh(geo('asa', wingGeo), gold());
      w.position.set(s * 0.008, -0.035, -0.008);
      w.scale.x = s;
      w.rotation.y = s * 0.5;
      g.add(w);
    }
    hook(g, 0.003);
  },
};

function starGeo(R, r, depth) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i / 10) * Math.PI * 2;
    const rr = i % 2 ? r : R;
    i ? s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: depth * 0.6, bevelSize: depth * 0.5, bevelSegments: 2 });
  g.translate(0, 0, -depth / 2);
  return g;
}
function heartGeo() {
  const s = new THREE.Shape();
  const k = 0.0011;
  s.moveTo(0, -30 * k);
  s.bezierCurveTo(-8 * k, -22 * k, -32 * k, -10 * k, -32 * k, 8 * k);
  s.bezierCurveTo(-32 * k, 24 * k, -12 * k, 30 * k, 0, 16 * k);
  s.bezierCurveTo(12 * k, 30 * k, 32 * k, 24 * k, 32 * k, 8 * k);
  s.bezierCurveTo(32 * k, -10 * k, 8 * k, -22 * k, 0, -30 * k);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 4, curveSegments: 24 });
  g.translate(0, 0, -0.006);
  return g;
}
function snowflakeGeo() {
  const parts = [];
  const arm = (len, w) => new THREE.BoxGeometry(w, len, 0.003);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const main = arm(0.05, 0.0045); main.translate(0, 0.025, 0);
    const b1 = arm(0.016, 0.003); b1.rotateZ(0.8); b1.translate(-0.006, 0.03, 0);
    const b2 = arm(0.016, 0.003); b2.rotateZ(-0.8); b2.translate(0.006, 0.03, 0);
    const b3 = arm(0.01, 0.003); b3.rotateZ(0.8); b3.translate(-0.004, 0.042, 0);
    const b4 = arm(0.01, 0.003); b4.rotateZ(-0.8); b4.translate(0.004, 0.042, 0);
    for (const p of [main, b1, b2, b3, b4]) { p.rotateZ(a); parts.push(p); }
  }
  const ring = new THREE.TorusGeometry(0.012, 0.002, 6, 6);
  parts.push(ring);
  return mergeGeometries(parts.map((p) => { const q = p.toNonIndexed(); q.deleteAttribute('uv'); return q; }));
}
function pineconeGeo() {
  const parts = [];
  const core = new THREE.SphereGeometry(0.018, 10, 8); core.scale(1, 2.2, 1);
  parts.push(core);
  const scale = new THREE.SphereGeometry(0.011, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  scale.scale(1, 0.35, 1.3);
  const rows = 14;
  for (let r = 0; r < rows; r++) {
    const t = r / (rows - 1);
    const y = -0.04 + t * 0.08;
    const rad = 0.022 * Math.sin(Math.PI * (0.12 + t * 0.8));
    const n = Math.max(5, Math.round(rad * 450));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + r * 0.5;
      const s = scale.clone();
      s.scale(0.7 + rad * 14, 1, 0.7 + rad * 14);
      s.rotateX(-0.9 + t * 0.6);
      s.rotateY(-a + Math.PI / 2);
      s.translate(Math.cos(a) * rad, y, Math.sin(a) * rad);
      parts.push(s);
    }
  }
  const merged = mergeGeometries(parts.map((p) => { const q = p.toNonIndexed(); q.deleteAttribute('uv'); return q; }));
  const pos = merged.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const tipLight = Math.random();
    c.setHSL(0.07, 0.55, 0.16 + tipLight * 0.1);
    if (pos.getY(i) > 0.02 && Math.random() > 0.6) c.set('#e8eef6'); // neve nas pontas
    col.set([c.r, c.g, c.b], i * 3);
  }
  merged.setAttribute('color', new THREE.BufferAttribute(col, 3));
  merged.computeVertexNormals();
  return merged;
}
function gingerGeo() {
  const s = new THREE.Shape();
  const k = 0.00042; // textura 256 -> ~0.107 m
  const P = (x, y) => [(x - 128) * k, (128 - y) * k];
  s.moveTo(...P(128, 18));
  s.absarc(...P(128, 62), 42 * k, Math.PI * 0.62, Math.PI * 2.38, true);
  const pts = [[160, 104], [205, 108], [215, 126], [200, 140], [168, 140], [170, 170], [196, 236], [180, 250], [150, 246], [128, 200], [106, 246], [76, 250], [60, 236], [86, 170], [88, 140], [56, 140], [41, 126], [51, 108], [96, 104]];
  for (const [x, y] of pts) s.lineTo(...P(x, y));
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 2, curveSegments: 20 });
  // UV da frente = posição (para a textura cobrir a forma)
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / (256 * k) + 0.5, pos.getY(i) / (256 * k) + 0.5);
  g.translate(0, 0, -0.004);
  return g;
}
function wingGeo() {
  const s = new THREE.Shape();
  s.moveTo(0, 0); s.bezierCurveTo(0.012, 0.02, 0.03, 0.02, 0.034, 0.004); s.bezierCurveTo(0.026, 0.0, 0.03, -0.012, 0.02, -0.014); s.bezierCurveTo(0.012, -0.012, 0.006, -0.008, 0, 0);
  return new THREE.ExtrudeGeometry(s, { depth: 0.002, bevelEnabled: false, curveSegments: 12 });
}

export function makeBow(colorKey, scale = 1) {
  const g = new THREE.Group();
  const m = velvet(colorKey);
  const loopG = geo('bowLoop', () => { const t = new THREE.TorusGeometry(0.014, 0.0045, 8, 24, Math.PI * 1.7); t.scale(1, 0.62, 0.6); return t; });
  for (const s of [-1, 1]) {
    const l = new THREE.Mesh(loopG, m);
    l.position.x = s * 0.013;
    l.rotation.z = s > 0 ? -0.5 : Math.PI + 0.5;
    g.add(l);
    const tail = new THREE.Mesh(geo('bowTail', () => new THREE.BoxGeometry(0.008, 0.032, 0.0025).translate(0, -0.016, 0)), m);
    tail.position.set(s * 0.004, -0.002, 0.002);
    tail.rotation.z = s * 0.35;
    g.add(tail);
  }
  const knot = new THREE.Mesh(geo('bowKnot', () => new THREE.SphereGeometry(0.0055, 12, 8).scale(1, 1.1, 0.8)), m);
  g.add(knot);
  g.scale.setScalar(scale);
  return g;
}

// ---------- polaroide de foto ----------
const photoFrameMat = () => mat('polaroid', () => new THREE.MeshStandardMaterial({ color: '#f5f1e6', roughness: 0.7 }));
export function makePhoto(item, texture) {
  const g = new THREE.Group();
  const W = 0.105, H = 0.125;
  const frame = new THREE.Mesh(geo('polFrame', () => new THREE.BoxGeometry(W, H, 0.0025)), photoFrameMat());
  frame.position.y = -H / 2 - 0.02;
  g.add(frame);
  const picMat = new THREE.MeshStandardMaterial({ map: texture || null, color: texture ? '#ffffff' : '#9aa4b5', roughness: 0.45 });
  const pic = new THREE.Mesh(geo('polPic', () => new THREE.PlaneGeometry(0.09, 0.09)), picMat);
  pic.position.set(0, -0.02 - 0.0075 - 0.045, 0.0014);
  g.add(pic);
  const back = pic.clone();
  back.material = picMat;
  back.rotation.y = Math.PI;
  back.position.z = -0.0014;
  g.add(back);
  // legenda escrita à mão
  if (item.caption) {
    const cap = new THREE.Mesh(geo('polCap', () => new THREE.PlaneGeometry(0.095, 0.022)), new THREE.MeshStandardMaterial({ map: handwriting(item.caption, 512, 118, '#2b2b2b'), transparent: true, roughness: 0.8 }));
    cap.position.set(0, -0.02 - H + 0.014, 0.0014);
    g.add(cap);
  }
  // prendedor de madeira e fita
  const clip = new THREE.Mesh(geo('clip', () => new THREE.BoxGeometry(0.012, 0.03, 0.009)), mat('wood', () => new THREE.MeshStandardMaterial({ color: '#c79a62', roughness: 0.7 })));
  clip.position.y = -0.022;
  g.add(clip);
  const bow = makeBow('vermelho', 0.55);
  bow.position.y = -0.006;
  g.add(bow);
  hook(g, 0);
  g.userData.picMat = picMat;
  return g;
}

// versão leve (3 malhas em vez de 12) para as dezenas de fotos que vêm do mural
export function makePhotoLite(item) {
  const g = new THREE.Group(), W = 0.105, H = 0.125;
  const frame = new THREE.Mesh(geo('polFrame', () => new THREE.BoxGeometry(W, H, 0.0025)), mat('polaroidLite', () => new THREE.MeshStandardMaterial({ color: '#b3ada0', roughness: 1 })))   // fosca e mais escura: dezenas delas estouravam no brilho;
  frame.position.y = -H / 2 - 0.02;
  const picMat = new THREE.MeshStandardMaterial({ color: '#9aa4b5', roughness: 1 });
  const pic = new THREE.Mesh(geo('polPic', () => new THREE.PlaneGeometry(0.09, 0.09)), picMat);
  pic.position.set(0, -0.0725, 0.0014);
  const clip = new THREE.Mesh(geo('clip', () => new THREE.BoxGeometry(0.012, 0.03, 0.009)), mat('wood', () => new THREE.MeshStandardMaterial({ color: '#c79a62', roughness: 0.7 })));
  clip.position.y = -0.022;
  g.add(frame, pic, clip);
  g.userData.picMat = picMat;
  return g;
}

export function photoTexture(dataUrl, max = 512) {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      // recorte quadrado do centro (como uma polaroide)
      const s = Math.min(img.width, img.height);
      const cv = document.createElement('canvas');
      cv.width = cv.height = Math.min(max, s);
      cv.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, cv.width, cv.height);
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      res(t);
    };
    img.onerror = () => res(null);
    img.src = dataUrl;
  });
}

export function handwriting(text, w, h, color = '#3a2a16', bg = null) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const font = (px) => `${px}px "Segoe Print", "Bradley Hand", "Comic Sans MS", cursive`;
  const lines = wrap(g, text, w * 0.9, h, font);
  const lh = lines.px * 1.15;
  lines.list.forEach((ln, i) => g.fillText(ln, w / 2, h / 2 + (i - (lines.list.length - 1) / 2) * lh));
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function wrap(g, text, maxW, maxH, font) {
  for (let px = Math.floor(maxH * 0.62); px >= 12; px -= 2) {
    g.font = font(px);
    const words = String(text).split(/\s+/);
    const list = [];
    let cur = '';
    for (const w of words) {
      const t = cur ? cur + ' ' + w : w;
      if (g.measureText(t).width > maxW && cur) { list.push(cur); cur = w; } else cur = t;
    }
    if (cur) list.push(cur);
    if (list.length * px * 1.15 <= maxH * 0.92 && list.every((l) => g.measureText(l).width <= maxW)) return { list, px };
  }
  g.font = font(12);
  return { list: [String(text).slice(0, 60)], px: 12 };
}

// ---------- cartão de recado ----------
export function makeNote(item) {
  const g = new THREE.Group();
  const W = 0.09, H = 0.115;
  const tex = handwriting(item.msg || '♥', 360, 460, '#4a2c12', '#efe0bd');
  const card = new THREE.Mesh(geo('noteCard', () => {
    const s = new THREE.Shape();
    const w = W / 2;
    s.moveTo(-w, 0); s.lineTo(-w, -H + 0.012); s.quadraticCurveTo(-w, -H, -w + 0.012, -H); s.lineTo(w - 0.012, -H); s.quadraticCurveTo(w, -H, w, -H + 0.012); s.lineTo(w, 0); s.lineTo(0.016, 0.022); s.lineTo(-0.016, 0.022); s.lineTo(-w, 0);
    const hole = new THREE.Path(); hole.absarc(0, 0.01, 0.005, 0, Math.PI * 2, true); s.holes.push(hole);
    const geom = new THREE.ShapeGeometry(s, 12);
    const p = geom.attributes.position, uv = geom.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / W + 0.5, (p.getY(i) + H) / H);
    return geom;
  }), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide }));
  card.position.y = -0.03;
  g.add(card);
  const string = new THREE.Mesh(geo('twine', () => new THREE.TorusGeometry(0.012, 0.0012, 6, 16).scale(0.7, 1.4, 1)), mat('twineMat', () => new THREE.MeshStandardMaterial({ color: '#b3202f', roughness: 0.8 })));
  string.position.y = -0.014;
  g.add(string);
  return g;
}

// ---------- fábrica principal ----------
export function createOrnament(item) {
  const g = new THREE.Group();
  if (item.kind === 'note') return makeNote(item);
  const b = builders[item.type] || builders.bola;
  b(g, { color: item.color || CATALOG[item.type]?.[4] || 'vermelho', finish: item.finish || 'espelhado' });
  return g;
}

export function sizeOf(item) {
  return SIZES[item.size]?.[1] || 1;
}

// ---------- estrela do topo ----------
export const TOPPERS = { dourada: 'Dourada', prateada: 'Prateada', vermelha: 'Vermelha', cometa: 'Estrela-guia' };
export function makeTopper(kind) {
  const g = new THREE.Group();
  const col = { dourada: '#ffcf5a', prateada: '#e8eef8', vermelha: '#ff3b4f', cometa: '#ffe9a8' }[kind] || '#ffcf5a';
  const metal = new THREE.MeshPhysicalMaterial({ color: col, metalness: 1, roughness: 0.15, clearcoat: 1, emissive: new THREE.Color(col), emissiveIntensity: 0.25 });
  const star = new THREE.Mesh(starGeo(0.13, 0.055, 0.03), metal);
  g.add(star);
  // miolo brilhante (bloom)
  const core = new THREE.Mesh(starGeo(0.07, 0.03, 0.036), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(3.2) }));
  g.add(core);
  // raios de luz
  const rays = new THREE.Sprite(new THREE.SpriteMaterial({ map: raysTexture(), color: new THREE.Color(col).multiplyScalar(1.2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  rays.scale.setScalar(kind === 'cometa' ? 1.2 : 0.75);
  g.add(rays);
  if (kind === 'cometa') {
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.35, 16, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(1.8), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    tail.position.set(0, -0.12, -0.02); tail.rotation.x = Math.PI;
    g.add(tail);
  }
  const light = new THREE.PointLight(col, 1.6, 2.2, 2);
  g.add(light);
  g.userData = { rays, light, star, core };
  return g;
}
function raysTexture() {
  return canvasTex('rays', 256, 256, (g, w, h) => {
    const c = w / 2;
    const grd = g.createRadialGradient(c, c, 0, c, c, c);
    grd.addColorStop(0, 'rgba(255,255,255,0.9)'); grd.addColorStop(0.12, 'rgba(255,240,200,0.35)'); grd.addColorStop(1, 'rgba(255,220,150,0)');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.translate(c, c);
    for (let i = 0; i < 16; i++) {
      g.rotate((Math.PI * 2) / 16);
      const L = i % 2 ? c * 0.6 : c * 0.98;
      const gr = g.createLinearGradient(0, 0, L, 0);
      gr.addColorStop(0, 'rgba(255,245,215,0.55)'); gr.addColorStop(1, 'rgba(255,245,215,0)');
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(0, -2.5); g.lineTo(L, 0); g.lineTo(0, 2.5); g.fill();
    }
  });
}

// libera materiais/texturas próprios do enfeite (os compartilhados ficam no cache)
export function disposeOrnament(g) {
  g.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if ([...cacheMat.values()].includes(m)) continue;
      if (m.map && ![...cacheTex.values()].includes(m.map)) m.map.dispose();
      m.dispose();
    }
  });
}
