// Gerador de QR code (SVG), copiado do Bingo da Casa (bingo-casa/lib/qr.js) e convertido para ES module.
// Gerador de QR code mínimo (modo byte, correção M, versões 1-10), sem dependências.
// Baseado no algoritmo público do padrão ISO/IEC 18004.

const ECC_POR_BLOCO = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
const NUM_BLOCOS = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
const FORMATO_M = 0;

function modulosBrutos(v) {
  let r = (16 * v + 128) * v + 64;
  if (v >= 2) {
    const na = Math.floor(v / 7) + 2;
    r -= (25 * na - 10) * na - 55;
    if (v >= 7) r -= 36;
  }
  return r;
}
const codewordsDados = (v) => Math.floor(modulosBrutos(v) / 8) - ECC_POR_BLOCO[v] * NUM_BLOCOS[v];

function mulGF(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xff;
}
function divisorRS(grau) {
  const r = new Array(grau - 1).fill(0);
  r.push(1);
  let raiz = 1;
  for (let i = 0; i < grau; i++) {
    for (let j = 0; j < r.length; j++) {
      r[j] = mulGF(r[j], raiz);
      if (j + 1 < r.length) r[j] ^= r[j + 1];
    }
    raiz = mulGF(raiz, 0x02);
  }
  return r;
}
function restoRS(dados, divisor) {
  const r = divisor.map(() => 0);
  for (const b of dados) {
    const f = b ^ r.shift();
    r.push(0);
    divisor.forEach((c, i) => (r[i] ^= mulGF(c, f)));
  }
  return r;
}
const bit = (x, i) => ((x >>> i) & 1) !== 0;

function gerarMatriz(texto) {
  const bytes = Array.from(new TextEncoder().encode(String(texto)));
  let v = 1;
  for (; v <= 10; v++) {
    const bitsCont = v < 10 ? 8 : 16;
    if (4 + bitsCont + bytes.length * 8 <= codewordsDados(v) * 8) break;
  }
  if (v > 10) throw new Error('texto longo demais para o QR');

  // Monta o fluxo de bits
  const bits = [];
  const add = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  add(4, 4);
  add(bytes.length, v < 10 ? 8 : 16);
  bytes.forEach((b) => add(b, 8));
  const cap = codewordsDados(v) * 8;
  add(0, Math.min(4, cap - bits.length));
  add(0, (8 - (bits.length % 8)) % 8);
  for (let p = 0xec; bits.length < cap; p ^= 0xec ^ 0x11) add(p, 8);
  const dados = [];
  for (let i = 0; i < bits.length; i += 8) dados.push(parseInt(bits.slice(i, i + 8).join(''), 2));

  // Correção de erros e intercalação
  const nb = NUM_BLOCOS[v], ecLen = ECC_POR_BLOCO[v];
  const brutos = Math.floor(modulosBrutos(v) / 8);
  const curtos = nb - (brutos % nb);
  const lenCurto = Math.floor(brutos / nb);
  const div = divisorRS(ecLen);
  const blocos = [];
  for (let i = 0, k = 0; i < nb; i++) {
    const d = dados.slice(k, k + lenCurto - ecLen + (i < curtos ? 0 : 1));
    k += d.length;
    const ec = restoRS(d, div);
    if (i < curtos) d.push(0);
    blocos.push(d.concat(ec));
  }
  const final = [];
  for (let i = 0; i < blocos[0].length; i++)
    blocos.forEach((b, j) => { if (i !== lenCurto - ecLen || j >= curtos) final.push(b[i]); });

  const n = v * 4 + 17;
  const mod = Array.from({ length: n }, () => new Array(n).fill(false));
  const fun = Array.from({ length: n }, () => new Array(n).fill(false));
  const set = (x, y, d) => { mod[y][x] = d; fun[y][x] = true; };

  for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  const finder = (cx, cy) => {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy;
      if (x >= 0 && x < n && y >= 0 && y < n) set(x, y, d !== 2 && d !== 4);
    }
  };
  finder(3, 3); finder(n - 4, 3); finder(3, n - 4);
  if (v > 1) {
    const na = Math.floor(v / 7) + 2;
    const passo = Math.floor((v * 8 + na * 3 + 5) / (na * 4 - 4)) * 2;
    const pos = [6];
    for (let p = n - 7; pos.length < na; p -= passo) pos.splice(1, 0, p);
    for (let i = 0; i < na; i++) for (let j = 0; j < na; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === na - 1) || (i === na - 1 && j === 0)) continue;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++)
        set(pos[i] + dx, pos[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  }
  const formato = (mask) => {
    const d = (FORMATO_M << 3) | mask;
    let r = d;
    for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    const b = ((d << 10) | r) ^ 0x5412;
    for (let i = 0; i <= 5; i++) set(8, i, bit(b, i));
    set(8, 7, bit(b, 6)); set(8, 8, bit(b, 7)); set(7, 8, bit(b, 8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(b, i));
    for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(b, i));
    for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(b, i));
    set(8, n - 8, true);
  };
  formato(0);
  if (v >= 7) {
    let r = v;
    for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
    const b = (v << 12) | r;
    for (let i = 0; i < 18; i++) {
      const a = n - 11 + (i % 3), c = Math.floor(i / 3);
      set(a, c, bit(b, i)); set(c, a, bit(b, i));
    }
  }
  // Dados em zigue-zague
  let i = 0;
  for (let dir = n - 1; dir >= 1; dir -= 2) {
    if (dir === 6) dir = 5;
    for (let vert = 0; vert < n; vert++) for (let j = 0; j < 2; j++) {
      const x = dir - j, sobe = ((dir + 1) & 2) === 0, y = sobe ? n - 1 - vert : vert;
      if (!fun[y][x] && i < final.length * 8) { mod[y][x] = bit(final[i >>> 3], 7 - (i & 7)); i++; }
    }
  }
  const mascaras = [
    (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
    (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
  ];
  const aplicar = (m) => {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fun[y][x] && mascaras[m](x, y)) mod[y][x] = !mod[y][x];
  };
  const penalidade = () => {
    let p = 0, escuros = 0;
    for (let a = 0; a < n; a++) {
      let runH = 1, runV = 1;
      for (let b = 1; b < n; b++) {
        if (mod[a][b] === mod[a][b - 1]) runH++; else { if (runH >= 5) p += runH - 2; runH = 1; }
        if (mod[b][a] === mod[b - 1][a]) runV++; else { if (runV >= 5) p += runV - 2; runV = 1; }
      }
      if (runH >= 5) p += runH - 2;
      if (runV >= 5) p += runV - 2;
    }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if (mod[y][x]) escuros++;
      if (x < n - 1 && y < n - 1) {
        const c = mod[y][x];
        if (c === mod[y][x + 1] && c === mod[y + 1][x] && c === mod[y + 1][x + 1]) p += 3;
      }
    }
    const k = Math.ceil(Math.abs(escuros * 20 - n * n * 10) / (n * n)) - 1;
    return p + k * 10;
  };
  let melhor = 0, menor = Infinity;
  for (let m = 0; m < 8; m++) {
    aplicar(m); formato(m);
    const pen = penalidade();
    if (pen < menor) { menor = pen; melhor = m; }
    aplicar(m);
  }
  aplicar(melhor); formato(melhor);
  return mod;
}

function gerarQrSvg(texto, { margem = 4, escuro = '#111', claro = '#fff' } = {}) {
  const m = gerarMatriz(texto);
  const n = m.length, t = n + margem * 2;
  let caminho = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++)
    if (m[y][x]) caminho += `M${x + margem},${y + margem}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${t} ${t}" shape-rendering="crispEdges">` +
    `<rect width="${t}" height="${t}" fill="${claro}"/><path d="${caminho}" fill="${escuro}"/></svg>`;
}

export { gerarMatriz, gerarQrSvg };
