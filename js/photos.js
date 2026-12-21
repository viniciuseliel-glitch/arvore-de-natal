// Redimensiona e comprime fotos no navegador (nunca sobe o arquivo original).
const MAX_SIDE = 720;
const TARGET_BYTES = 170 * 1024;

// opts.crop = { x, y, w, h } normalizado (0..1) para recortar; opts.maxSide/targetBytes para fotos maiores (telão)
export async function compressPhoto(file, opts = {}) {
  const maxSide = opts.maxSide || MAX_SIDE, target = opts.targetBytes || TARGET_BYTES;
  let bmp;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    bmp = await new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => rej(new Error('Não consegui abrir essa imagem.'));
      img.src = URL.createObjectURL(file);
    });
  }
  const W = bmp.width, H = bmp.height;
  if (!W || !H) throw new Error('Imagem vazia.');
  const c0 = opts.crop;
  const sx = c0 ? Math.round(c0.x * W) : 0, sy = c0 ? Math.round(c0.y * H) : 0;
  const w0 = c0 ? Math.max(1, Math.min(W - sx, Math.round(c0.w * W))) : W;
  const h0 = c0 ? Math.max(1, Math.min(H - sy, Math.round(c0.h * H))) : H;
  let scale = Math.min(1, maxSide / Math.max(w0, h0));
  let dataUrl = '', w = 0, h = 0;
  for (let attempt = 0; attempt < 6; attempt++) {
    w = Math.max(1, Math.round(w0 * scale));
    h = Math.max(1, Math.round(h0 * scale));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    g.drawImage(bmp, sx, sy, w0, h0, 0, 0, w, h);
    let q = 0.86;
    for (; q >= 0.5; q -= 0.08) {
      dataUrl = c.toDataURL('image/jpeg', q);
      if (dataUrl.length * 0.75 <= target) break;
    }
    if (dataUrl.length * 0.75 <= target) break;
    scale *= 0.8;
  }
  bmp.close?.();
  return { dataUrl, w, h, aspect: w / h };
}
