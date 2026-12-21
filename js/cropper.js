// Recortar foto antes de mandar (festa.html). Tela cheia, feita para o dedo:
// arrasta o quadro para mover, puxa os cantos para mudar o tamanho, e escolhe o formato.
// Devolve o recorte normalizado { x, y, w, h } (0..1 da foto) ou null se a pessoa cancelar.

const RATIOS = [
  { r: 0, label: 'Livre' },
  { r: 16 / 9, label: '📺 Tela da TV' },
  { r: 1, label: '◻ Quadrada' },
  { r: 3 / 4, label: '▯ Em pé' },
];
const MIN = 48; // tamanho mínimo do quadro na tela (px)

export function openCropper(src, start = null) {
  return new Promise((resolve) => {
    const root = document.createElement('div');
    root.id = 'crop';
    root.innerHTML = `
      <div class="crop-head"><b>✂️ Recortar a foto</b><small>Arraste o quadro ou puxe os cantos</small></div>
      <div class="crop-area"><div class="crop-wrap"><img alt="" draggable="false">
        <div class="crop-box"><i class="crop-grid"></i><b data-h="nw"></b><b data-h="ne"></b><b data-h="sw"></b><b data-h="se"></b></div></div></div>
      <div class="crop-ratios">${RATIOS.map((o, i) => `<button type="button" data-r="${i}"${i ? '' : ' class="sel"'}>${o.label}</button>`).join('')}</div>
      <div class="row crop-actions">
        <button type="button" class="btn btn-ghost" data-act="cancel">Cancelar</button>
        <button type="button" class="btn btn-ghost" data-act="full">Foto inteira</button>
        <button type="button" class="btn btn-gold" data-act="ok">✅ Pronto</button>
      </div>`;
    document.body.append(root);
    document.body.classList.add('cropping');
    const area = root.querySelector('.crop-area');
    const wrap = root.querySelector('.crop-wrap');
    const img = root.querySelector('img');
    const box = root.querySelector('.crop-box');

    let dw = 0, dh = 0;         // tamanho da foto na tela
    let ratio = 0;              // 0 = livre
    let b = { x: 0, y: 0, w: 0, h: 0 }; // quadro em px da tela
    let norm = start ? { ...start } : { x: 0, y: 0, w: 1, h: 1 };

    const clamp = (v, a, z) => Math.max(a, Math.min(z, v));
    const draw = () => {
      box.style.transform = `translate(${b.x}px, ${b.y}px)`;
      box.style.width = `${b.w}px`;
      box.style.height = `${b.h}px`;
    };
    const toNorm = () => (dw ? { x: b.x / dw, y: b.y / dh, w: b.w / dw, h: b.h / dh } : norm);
    function layout() {
      if (!img.naturalWidth) return;
      const aw = area.clientWidth, ah = area.clientHeight;
      const s = Math.min(aw / img.naturalWidth, ah / img.naturalHeight);
      dw = Math.round(img.naturalWidth * s);
      dh = Math.round(img.naturalHeight * s);
      wrap.style.width = `${dw}px`;
      wrap.style.height = `${dh}px`;
      b = { x: norm.x * dw, y: norm.y * dh, w: norm.w * dw, h: norm.h * dh };
      draw();
    }
    // maior quadro do formato escolhido, centrado no quadro atual
    function applyRatio() {
      if (!ratio) return;
      let w = Math.min(dw, dh * ratio), h = w / ratio;
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      b = { x: clamp(cx - w / 2, 0, dw - w), y: clamp(cy - h / 2, 0, dh - h), w, h };
      draw();
    }

    let drag = null;
    box.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      box.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, h: e.target.dataset.h || 'move', x0: e.clientX, y0: e.clientY, b: { ...b } };
    });
    box.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0, o = drag.b;
      if (drag.h === 'move') {
        b = { ...o, x: clamp(o.x + dx, 0, dw - o.w), y: clamp(o.y + dy, 0, dh - o.h) };
      } else {
        // canto oposto fica parado
        const west = drag.h.includes('w'), north = drag.h.includes('n');
        const sx = west ? -1 : 1, sy = north ? -1 : 1;
        const ax = west ? o.x + o.w : o.x, ay = north ? o.y + o.h : o.y;
        const maxW = sx > 0 ? dw - ax : ax, maxH = sy > 0 ? dh - ay : ay;
        let w = clamp(sx * ((west ? o.x : o.x + o.w) + dx - ax), MIN, maxW);
        let h = clamp(sy * ((north ? o.y : o.y + o.h) + dy - ay), MIN, maxH);
        if (ratio) {
          h = w / ratio;
          if (h > maxH) { h = maxH; w = h * ratio; }
          if (h < MIN) { h = Math.min(MIN, maxH); w = h * ratio; }
        }
        b = { x: sx > 0 ? ax : ax - w, y: sy > 0 ? ay : ay - h, w, h };
      }
      draw();
    });
    const endDrag = () => { if (drag) { drag = null; norm = toNorm(); } };
    box.addEventListener('pointerup', endDrag);
    box.addEventListener('pointercancel', endDrag);

    root.querySelector('.crop-ratios').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-r]');
      if (!btn) return;
      ratio = RATIOS[+btn.dataset.r].r;
      root.querySelectorAll('.crop-ratios button').forEach((x) => x.classList.toggle('sel', x === btn));
      applyRatio();
      norm = toNorm();
    });

    const onResize = () => { norm = toNorm(); layout(); };
    window.addEventListener('resize', onResize);
    function close(result) {
      window.removeEventListener('resize', onResize);
      document.body.classList.remove('cropping');
      root.remove();
      resolve(result);
    }
    root.querySelector('.crop-actions').addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'cancel') close(null);
      else if (act === 'full') close({ x: 0, y: 0, w: 1, h: 1 });
      else if (act === 'ok') {
        const n = toNorm();
        // arredonda para não ficar uma tirinha de 1 px sobrando na borda
        const fix = (v) => (v < 0.004 ? 0 : v);
        const x = fix(n.x), y = fix(n.y);
        close({ x, y, w: Math.min(1 - x, 1 - fix(1 - n.x - n.w) - x), h: Math.min(1 - y, 1 - fix(1 - n.y - n.h) - y) });
      }
    });

    img.onload = layout;
    img.src = src;
    if (img.complete) layout();
  });
}

export const isFullCrop = (c) => !c || (c.x <= 0.001 && c.y <= 0.001 && c.w >= 0.998 && c.h >= 0.998);
