// Vídeo de Natal: a tela de pedir, acompanhar e baixar. Quem monta é o minipc (servidor/videos.js):
// dá para fechar o app depois de pedir, e chega uma notificação quando fica pronto.
import { SONGS } from './music.js';
import { FORMATS, PACES, planScenes, videoPhotos } from './video-cena.js';
import { newId } from './store.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const mb = (b) => Math.max(1, Math.round(b / 1e6));

export function initVideoUI({ store, stage, toast, timeAgo, $, esc }) {
  const el = document.createElement('div');
  el.id = 'video'; el.className = 'screen hidden';
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Vídeo de Natal');
  document.body.append(el);
  const opt = { fmt: innerWidth < innerHeight ? 'cel' : 'tv', pace: 'normal', song: 'mix' };
  let form = false, asking = false;
  let dl = null;       // download em andamento: { id, parts, got, bytes, last }
  let file = null;     // vídeo já baixado nesta visita: { id, url, file, fmt }
  const isOpen = () => !el.classList.contains('hidden');
  const online = () => store.status === 'online' && !!store.backend.rawSend;

  const chips = (group, list) => `<div class="vid-chips" role="radiogroup">${list.map(([v, l, s]) => `<button type="button" role="radio" data-g="${group}" data-v="${v}" aria-checked="${opt[group] === v}">${l}${s ? `<small>${s}</small>` : ''}</button>`).join('')}</div>`;

  // ---------- desenho da tela ----------
  let shown = '';
  function render() {
    if (!isOpen()) return;
    const v = store.video, p = v?.pronto, f = v?.fazendo;
    const key = JSON.stringify([online(), !!v, p?.id, !!f, v?.erro, form, asking, file?.id, !!dl]);
    if (key !== shown) { shown = key; el.innerHTML = `<div class="vid-box glass"><header><h2>🎬 Vídeo de Natal</h2><button class="round" data-act="close" aria-label="Fechar">✕</button></header>${body(v, p, f)}</div>`; estimate(); }
    if (f && $('#vid-bar')) {
      $('#vid-bar').style.width = `${Math.max(3, f.pct)}%`;
      $('#vid-step').textContent = f.fila ? 'Na fila: tem outro vídeo sendo feito antes' : `O servidor está montando o vídeo · ${f.pct}%`;
    }
    if (dl && $('#vid-dl')) {
      $('#vid-dl').style.width = `${(dl.got / dl.bytes) * 100}%`;
      $('#vid-dls').textContent = online() ? `Baixando · ${mb(dl.got)} de ${mb(dl.bytes)} MB` : 'Conexão caiu. Continuo de onde parou assim que voltar…';
    }
  }
  function body(v, p, f) {
    if (!v) return `<p class="muted">${online() ? 'Um instante…' : 'Sem conexão com o servidor da família agora. Tente de novo daqui a pouco.'}</p>`;
    let h = '';
    if (f) {
      h += `<section class="vid-card"><p id="vid-step" aria-live="polite"></p><div class="vid-bar"><i id="vid-bar"></i></div>
        <p class="muted small">Pedido por ${esc(f.por || 'alguém')}. Pode fechar o app: ${notifyOn() ? 'chega uma notificação quando ficar pronto' : 'o vídeo fica guardado aqui quando terminar'}.</p>
        ${notifyOn() || !canNotify(v) ? '' : '<button class="btn btn-ghost btn-wide" data-act="notify">🔔 Avisar neste aparelho</button>'}</section>`;
    }
    if (v.erro && !f) h += `<p class="vid-err">${esc(v.erro)}</p>`;
    if (p) {
      const mine = file?.id === p.id ? file : null;
      const share = mine && navigator.canShare?.({ files: [mine.file] });
      h += `<section class="vid-card"><h3>${f ? 'Vídeo anterior' : '✅ Vídeo pronto'}</h3>
        <p class="muted">${p.fotos} fotos · ${mmss(p.seg)} · ${mb(p.bytes)} MB · ${p.fmt === 'cel' ? 'em pé' : 'deitado'}<br>Feito ${timeAgo(p.em)}${p.por ? `, pedido por ${esc(p.por)}` : ''}</p>
        ${mine ? `<div class="vid-prev"><video src="${mine.url}" controls playsinline></video></div>` : ''}
        ${dl ? '<p id="vid-dls" aria-live="polite"></p><div class="vid-bar"><i id="vid-dl"></i></div><button class="btn btn-ghost btn-wide" data-act="stop">Cancelar</button>'
          : mine ? `<div class="vid-row"><a class="btn btn-gold" href="${mine.url}" download="${esc(mine.file.name)}">💾 Salvar</a>${share ? '<button class="btn btn-green" data-act="share">📤 Compartilhar</button>' : ''}</div>`
            : `<button class="btn btn-gold btn-big btn-wide" data-act="download" ${online() ? '' : 'disabled'}>⬇ Baixar vídeo</button>`}</section>`;
    }
    if (f) return h;
    if (p && !form) return `${h}<button class="btn btn-ghost btn-wide" data-act="form">🎬 Fazer um vídeo novo</button>`;
    const n = videoPhotos(store.items.values()).length;
    return `${h}<section><p class="muted">Junta <b>${n} foto${n === 1 ? '' : 's'}</b> num vídeo com animações, neve e música de Natal.${p ? ' O novo fica no lugar do atual quando terminar.' : ''}</p>
      <h3>Formato</h3>${chips('fmt', Object.entries(FORMATS).map(([k, x]) => [k, x.label, x.sub]))}
      <h3>Ritmo</h3>${chips('pace', Object.entries(PACES).map(([k, x]) => [k, x.label]))}
      <h3>Música</h3>${chips('song', [['mix', '🎶 Todas'], ...SONGS.map((s) => [s.id, `${s.icon} ${esc(s.title)}`])])}
      <p class="muted" id="vid-est"></p>
      <button class="btn btn-gold btn-big btn-wide" data-act="ask" ${n && online() && !asking ? '' : 'disabled'}>${asking ? 'Pedindo…' : '🎬 Criar vídeo'}</button>
      <p class="muted small">O servidor da família monta o vídeo. Você pode fechar o app e recebe um aviso quando ficar pronto.</p></section>`;
  }
  function estimate() {
    if (!$('#vid-est')) return;
    const list = videoPhotos(store.items.values()).map((p) => ({ aspect: p.aspect || 1 }));
    if (!list.length) return;
    const t = planScenes(list, opt.fmt, opt.pace).total;
    $('#vid-est').innerHTML = `Duração: cerca de <b>${mmss(t)}</b>. Deve ficar pronto em uns <b>${Math.max(1, Math.round((t * 1.3) / 60))} min</b>.`;
  }

  // ---------- notificação (Web Push) ----------
  const canNotify = (v) => !!v?.chave && 'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator && Notification.permission !== 'denied';
  let subscribed = false;
  const notifyOn = () => subscribed;
  async function subscribe() {
    const chave = store.video?.chave;
    if (!canNotify(store.video)) return null;
    try {
      if ((await Notification.requestPermission()) !== 'granted') return null;
      const reg = await Promise.race([navigator.serviceWorker.ready, wait(5000)]);
      if (!reg) return null;
      const key = Uint8Array.from(atob(chave.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
      let s = await reg.pushManager.getSubscription();
      const old = s?.options?.applicationServerKey && new Uint8Array(s.options.applicationServerKey);
      if (s && old && (old.length !== key.length || old.some((b, i) => b !== key[i]))) { await s.unsubscribe(); s = null; }
      s = s || (await Promise.race([reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }), wait(12000)]));
      subscribed = !!s;
      return s ? s.toJSON() : null;
    } catch (e) { console.warn('notificação', e); return null; }
  }

  // ---------- pedir ----------
  // retrato da árvore 3D no formato do vídeo, para a abertura
  function treeShot() {
    const { w, h } = FORMATS[opt.fmt], c = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const r = stage.renderer, cam = stage.camera, pos = cam.position.clone(), quat = cam.quaternion.clone();
    try {
      cam.aspect = w / h; cam.fov = w < h ? 50 : 40; cam.updateProjectionMatrix();
      cam.position.set(0.9, 1.5, w < h ? 5.6 : 6); cam.lookAt(0, w < h ? 0.95 : 0.98, 0); cam.updateMatrixWorld();
      r.setPixelRatio(1); r.setSize(w, h, false); stage.composer.setPixelRatio(1); stage.composer.setSize(w, h);
      stage.composer.render(0);
      c.getContext('2d').drawImage(r.domElement, 0, 0, w, h);
      for (const q of [0.9, 0.8, 0.65]) { const d = c.toDataURL('image/jpeg', q); if (d.length < 850000) return d; }
    } catch (e) { console.warn(e); } finally { cam.position.copy(pos); cam.quaternion.copy(quat); stage.resize(); }
    return null;
  }
  async function ask() {
    if (asking) return;
    asking = true; render();
    try {
      const push = await subscribe();   // primeiro: o navegador só pergunta logo após o toque
      let abertura = null;
      const shot = treeShot();
      if (shot) { const id = newId(); if (await store.backend.putPhoto(id, shot)) abertura = id; }
      const r = await new Promise((res) => {
        const off = (e) => { if (e.detail.t === 'video-pedido') { store.removeEventListener('video', off); res(e.detail.r); } };
        store.addEventListener('video', off);
        if (!store.backend.open || !store.backend.rawSend({ t: 'video-pedir', ...opt, abertura, push })) res('rede');
        setTimeout(() => { store.removeEventListener('video', off); res('rede'); }, 12000);
      });
      if (r === 'ok' || r === 'ja') {
        form = false;
        toast(r === 'ja' ? 'Já tem um vídeo sendo feito. Aviso quando ficar pronto 🎬' : push ? 'Pedido feito! Pode fechar o app, eu aviso 🔔' : 'Pedido feito! O vídeo fica guardado aqui quando terminar 🎬', { ms: 5000 });
      } else toast({ 'sem-fotos': 'Ainda não tem fotos para o vídeo.', cheio: 'Muitos pedidos agora. Tente daqui a pouco.' }[r] || 'Não consegui falar com o servidor. Tente de novo.', { ms: 5000 });
    } finally { asking = false; render(); }
  }

  // ---------- baixar (chega em pedaços; se a conexão cair, continua de onde parou) ----------
  function download() {
    const p = store.video?.pronto;
    if (!p || dl) return;
    dl = { id: p.id, fmt: p.fmt, parts: [], got: 0, bytes: p.bytes, on: false };
    request(); render();
  }
  function request() { if (dl && store.backend.open) { dl.on = false; dl.last = Date.now(); store.backend.rawSend({ t: 'video-baixar', id: dl.id, de: dl.got }); } }
  function stop() { dl = null; if (store.backend.open) store.backend.rawSend({ t: 'video-parar' }); render(); }
  function finish() {
    const blob = new Blob(dl.parts, { type: 'video/mp4' });
    const name = `${(store.meta.title || 'Natal').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'Natal'} - video.mp4`;
    if (file) URL.revokeObjectURL(file.url);
    file = { id: dl.id, file: new File([blob], name, { type: 'video/mp4' }), url: URL.createObjectURL(blob) };
    dl = null; render();
    const a = Object.assign(document.createElement('a'), { href: file.url, download: name });
    document.body.append(a); a.click(); a.remove();
    toast('Vídeo baixado 🎬');
  }
  setInterval(() => { if (dl && store.backend.open && Date.now() - dl.last > 15000) request(); }, 5000);

  store.addEventListener('video-bin', ({ detail }) => {
    if (!dl?.on) return;
    dl.parts.push(detail); dl.got += detail.byteLength; dl.last = Date.now();
    if (!dl.raf) dl.raf = requestAnimationFrame(() => { if (dl) dl.raf = 0; render(); });
  });
  store.addEventListener('video', ({ detail: m }) => {
    if (m.t === 'video-ini' && dl && m.id === dl.id && m.de === dl.got) { dl.on = true; dl.last = Date.now(); }
    else if (m.t === 'video-fim' && dl && m.id === dl.id) { if (dl.got === dl.bytes) finish(); else { dl.parts = []; dl.got = 0; request(); } }
    else if (m.t === 'video-falta' && dl) { dl = null; toast('Esse vídeo já foi trocado por um novo. Toque em Baixar de novo.', { ms: 5000 }); }
    if (m.t === 'video') {
      $('#mural-video').classList.toggle('btn-pulse', m.agora === 'pronto');
      if (m.agora === 'pronto' && !isOpen()) toast('🎬 O vídeo de Natal ficou pronto!', { ms: 12000, action: 'Ver', onAction: open });
    }
    render();
  });
  store.addEventListener('status', () => { if (dl) dl.on = false; if (store.status === 'online') request(); render(); });

  function open() { el.classList.remove('hidden'); $('#mural-video').classList.remove('btn-pulse'); form = false; shown = ''; render(); }
  function close() { if (dl) stop(); el.classList.add('hidden'); el.innerHTML = ''; shown = ''; }
  el.addEventListener('click', (e) => {
    if (e.target === el && !dl) return close();
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.g) { opt[b.dataset.g] = b.dataset.v; for (const x of el.querySelectorAll(`[data-g="${b.dataset.g}"]`)) x.setAttribute('aria-checked', x === b); estimate(); return; }
    const act = b.dataset.act;
    if (act === 'close') close();
    else if (act === 'ask') ask();
    else if (act === 'form') { form = true; render(); }
    else if (act === 'download') download();
    else if (act === 'stop') stop();
    else if (act === 'notify') subscribe().then((push) => { if (push && store.backend.open) { store.backend.rawSend({ t: 'video-pedir', push }); toast('Combinado, aviso neste aparelho 🔔'); } else toast('Este aparelho não liberou as notificações.'); shown = ''; render(); });
    else if (act === 'share') navigator.share({ files: [file.file], title: store.meta.title }).catch((err) => { if (err?.name !== 'AbortError') toast('Não consegui compartilhar. Use Salvar e mande o arquivo.'); });
  });
  // tocou na notificação com o app já aberto
  navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.abrir === 'video') open(); });
  return { open, close };
}
