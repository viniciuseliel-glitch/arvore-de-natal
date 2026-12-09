// Redimensiona e comprime fotos no navegador (nunca sobe o arquivo original).
const MAX_SIDE = 720;
const TARGET_BYTES = 170 * 1024;

export async function compressPhoto(file) {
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
  const w0 = bmp.width, h0 = bmp.height;
  if (!w0 || !h0) throw new Error('Imagem vazia.');
  let scale = Math.min(1, MAX_SIDE / Math.max(w0, h0));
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
    g.drawImage(bmp, 0, 0, w, h);
    let q = 0.86;
    for (; q >= 0.5; q -= 0.08) {
      dataUrl = c.toDataURL('image/jpeg', q);
      if (dataUrl.length * 0.75 <= TARGET_BYTES) break;
    }
    if (dataUrl.length * 0.75 <= TARGET_BYTES) break;
    scale *= 0.8;
  }
  bmp.close?.();
  return { dataUrl, w, h, aspect: w / h };
}
