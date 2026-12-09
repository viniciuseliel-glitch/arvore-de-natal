// Presentes embaixo da árvore: caixa + tampa com papel de presente, fitas, laço e etiqueta "Para/De".
import * as THREE from 'three';
import { makeBow, handwriting } from './ornaments.js';

export const PAPERS = {
  listras:  { label: 'Listras',  a: '#b3121f', b: '#f4efe4' },
  bolinhas: { label: 'Bolinhas', a: '#14603a', b: '#f6e7c1' },
  estrelas: { label: 'Estrelas', a: '#16306e', b: '#e8c26e' },
  xadrez:   { label: 'Xadrez',   a: '#8a1426', b: '#1d4d2f' },
  dourado:  { label: 'Dourado',  a: '#c9973c', b: '#f3d488' },
  kraft:    { label: 'Kraft',    a: '#a77b4f', b: '#f4efe4' },
};
export const RIBBONS = { vermelho: '#b3121f', dourado: '#d4a238', prata: '#c9ccd3', verde: '#136b36', branco: '#f2f2ee', azul: '#1b4fb3' };
export const GIFT_SIZES = { p: [0.2, 0.14, 0.18], m: [0.3, 0.2, 0.26], g: [0.42, 0.28, 0.34] };

const texCache = new Map();
export function paperCanvas(key, size = 256) {
  const p = PAPERS[key] || PAPERS.listras;
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d');
  const s = size / 256;
  g.fillStyle = p.a; g.fillRect(0, 0, size, size);
  g.fillStyle = p.b;
  if (key === 'listras') {
    g.save(); g.translate(size / 2, size / 2); g.rotate(-Math.PI / 4); g.translate(-size, -size);
    for (let x = 0; x < size * 2; x += 40 * s) g.fillRect(x, 0, 14 * s, size * 2);
    g.restore();
  } else if (key === 'bolinhas') {
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.beginPath(); g.arc((x + (y % 2) * 0.5) * 32 * s + 8 * s, y * 32 * s + 16 * s, 6 * s, 0, 7); g.fill(); }
  } else if (key === 'estrelas') {
    for (let i = 0; i < 26; i++) {
      const x = ((i * 97) % 256) * s, y = ((i * 57 + (i % 3) * 40) % 256) * s, r = (6 + (i % 3) * 3) * s;
      g.beginPath();
      for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, rr = k % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
      g.fill();
    }
  } else if (key === 'xadrez') {
    g.globalAlpha = 0.55;
    for (let x = 0; x < size; x += 64 * s) g.fillRect(x, 0, 28 * s, size);
    for (let y = 0; y < size; y += 64 * s) g.fillRect(0, y, size, 28 * s);
    g.globalAlpha = 0.5; g.fillStyle = '#e8c26e';
    for (let x = 40 * s; x < size; x += 64 * s) g.fillRect(x, 0, 3 * s, size);
    for (let y = 40 * s; y < size; y += 64 * s) g.fillRect(0, y, size, 3 * s);
    g.globalAlpha = 1;
  } else if (key === 'dourado') {
    for (let i = 0; i < 900; i++) { g.globalAlpha = Math.random() * 0.5; g.fillRect(Math.random() * size, Math.random() * size, 2 * s, 2 * s); }
    g.globalAlpha = 1;
  } else if (key === 'kraft') {
    for (let i = 0; i < 1200; i++) { g.fillStyle = `rgba(60,35,10,${Math.random() * 0.12})`; g.fillRect(Math.random() * size, Math.random() * size, 3 * s, 1 * s); }
    g.fillStyle = '#f4efe4'; g.font = `${22 * s}px serif`;
    for (let i = 0; i < 12; i++) g.fillText('✻', ((i * 83) % 230) * s, ((i * 61) % 230 + 20) * s);
  }
  return cv;
}
function paperTexture(key) {
  if (texCache.has(key)) return texCache.get(key);
  const t = new THREE.CanvasTexture(paperCanvas(key));
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  texCache.set(key, t);
  return t;
}

export function createGift(item) {
  const g = new THREE.Group();
  const [w, h, d] = GIFT_SIZES[item.size] || GIFT_SIZES.m;
  const paper = paperTexture(item.paper || 'listras');
  const shiny = item.paper === 'dourado';
  const pm = new THREE.MeshPhysicalMaterial({ map: paper, roughness: shiny ? 0.3 : 0.55, metalness: shiny ? 0.6 : 0.0, clearcoat: shiny ? 0.8 : 0.25, clearcoatRoughness: 0.3 });
  const ribCol = RIBBONS[item.ribbon] || RIBBONS.dourado;
  const rm = new THREE.MeshPhysicalMaterial({ color: ribCol, roughness: 0.35, metalness: 0.25, sheen: 0.6, sheenColor: new THREE.Color('#ffffff'), clearcoat: 0.6 });

  const lidH = Math.min(0.05, h * 0.22);
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h - lidH * 0.6, d), pm);
  body.position.y = (h - lidH * 0.6) / 2;
  body.castShadow = body.receiveShadow = true;
  g.add(body);

  const lid = new THREE.Group();
  const lidBox = new THREE.Mesh(new THREE.BoxGeometry(w + 0.012, lidH, d + 0.012), pm);
  lidBox.position.y = lidH / 2;
  lidBox.castShadow = true;
  lid.add(lidBox);
  lid.position.y = h - lidH;
  g.add(lid);

  // fitas em cruz (corpo e tampa)
  const rw = Math.max(0.018, w * 0.09);
  const r1 = new THREE.Mesh(new THREE.BoxGeometry(rw, h - lidH * 0.6 + 0.002, d + 0.004), rm); r1.position.y = body.position.y; g.add(r1);
  const r2 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.004, h - lidH * 0.6 + 0.002, rw), rm); r2.position.y = body.position.y; g.add(r2);
  const l1 = new THREE.Mesh(new THREE.BoxGeometry(rw, lidH + 0.003, d + 0.016), rm); l1.position.y = lidH / 2; lid.add(l1);
  const l2 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.016, lidH + 0.003, rw), rm); l2.position.y = lidH / 2; lid.add(l2);

  // laço grande
  const bow = makeBow(ribCol, Math.max(2.2, w * 9));
  bow.position.y = lidH + 0.012;
  bow.rotation.x = -Math.PI / 2.4;
  lid.add(bow);

  // etiqueta
  if (item.to) {
    const tagTex = handwriting(`Para: ${item.to}`, 320, 160, '#4a2c12', '#f2e6c9');
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.05), new THREE.MeshStandardMaterial({ map: tagTex, roughness: 0.85, side: THREE.DoubleSide }));
    tag.position.set(w * 0.18, lidH + 0.004, d * 0.22);
    tag.rotation.x = -Math.PI / 2;
    tag.rotation.z = 0.35;
    lid.add(tag);
  }
  g.userData.lid = lid;
  g.userData.height = h;
  return g;
}
