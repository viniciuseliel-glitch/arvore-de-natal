// Ver na TV: transmitir para Chromecast/Google TV (Presentation API do Chrome), instruções para
// espelhar a tela (Smart View / Transmitir tela) e o "Modo TV": tela limpa para deixar ligada na
// sala, com passeio de câmera, contagem para o Natal, quem está online e as fotos do mural surgindo.
import { muralPhotos } from './mural.js';

export function tvUrl(treeId) {
  const u = new URL(location.href);
  u.search = '';
  u.hash = '';
  u.searchParams.set('arvore', treeId);
  u.searchParams.set('tv', '1');
  return u.href;
}

export function initTv({ store, music, treeId, $, esc, toast, modal, startTour, stopTour, countdownText, initials, audioCtx }) {
  const url = tvUrl(treeId);
  const canPresent = 'PresentationRequest' in window && window.isSecureContext;
  let on = false, photoT = null, photoIdx = 0, hideT = null;

  // No Chrome do computador, "⋮ → Transmitir…" passa a mandar a árvore em modo TV (em vez de espelhar a aba).
  if (canPresent && navigator.presentation) {
    try { navigator.presentation.defaultRequest = new PresentationRequest([url]); } catch {}
  }

  async function cast() {
    try {
      const req = new PresentationRequest([url]);
      const conn = await req.start();
      toast('📺 A árvore está indo para a TV…', { ms: 4000 });
      conn.addEventListener('terminate', () => toast('📺 Transmissão encerrada'));
      return true;
    } catch (err) {
      if (err?.name === 'NotAllowedError' || err?.name === 'AbortError') return true; // a pessoa fechou a lista
      return false;
    }
  }

  async function openMenu() {
    const r = await modal({
      title: '📺 Ver a árvore na TV',
      html: `
        ${canPresent ? `<button type="button" class="btn btn-gold btn-wide" id="tv-cast">📡 Transmitir para Chromecast / Google TV</button>
        <p class="muted small" style="margin:.4rem 0 1rem">Funciona no Chrome do computador e em TVs com Chromecast ou Google TV na mesma rede Wi-Fi.</p>` : ''}
        <div class="tv-ways">
          <p><b>📱 Pelo celular (Samsung, Android):</b> puxe a barra de cima do celular, toque em <b>Smart View</b> (ou <b>Transmitir tela</b>) e escolha a TV. Depois toque em <b>Modo TV</b> aqui embaixo.</p>
          <p><b>🍏 iPhone:</b> Central de Controle → <b>Espelhar Tela</b> (TV com AirPlay ou Apple TV), depois <b>Modo TV</b>.</p>
          <p><b>💻 Computador (Chrome):</b> menu <b>⋮</b> → <b>Transmitir…</b> → escolha a TV.</p>
          <p><b>📺 TV com navegador ou cabo HDMI:</b> abra este link na TV:</p>
          <div class="share-row"><input id="tv-link" readonly value="${esc(url)}"><button type="button" class="btn btn-ghost" id="tv-copy">Copiar</button></div>
        </div>
        <button type="button" class="btn btn-green btn-wide" id="tv-here" style="margin-top:12px">🖥️ Modo TV nesta tela</button>`,
      ok: 'Fechar', cancel: '',
      onOpen: (body) => {
        const close = () => $('#modal-form').requestSubmit();
        body.querySelector('#tv-cast')?.addEventListener('click', async () => {
          close();
          if (!(await cast())) toast('Não achei uma TV para transmitir. Confira se a TV e o computador estão no mesmo Wi-Fi, ou use o espelhamento de tela.', { ms: 7000 });
        });
        body.querySelector('#tv-here').addEventListener('click', () => { close(); enter(); });
        body.querySelector('#tv-copy').addEventListener('click', async () => {
          try { await navigator.clipboard.writeText(url); toast('Link do modo TV copiado'); } catch { body.querySelector('#tv-link').select(); }
        });
      },
    });
    return r;
  }

  // ---------- modo TV ----------
  function renderInfo() {
    $('#tv-title').textContent = store.meta?.title || $('#tree-title').textContent || 'Nossa Árvore de Natal';
    $('#tv-countdown').textContent = countdownText(true);
    const people = [];
    const seen = new Set();
    for (const p of store.presence || []) if (p?.id && !seen.has(p.id) && !String(p.name || '').startsWith('📺')) { seen.add(p.id); people.push(p); }
    $('#tv-people').innerHTML = people.length
      ? people.slice(0, 8).map((p) => `<span class="avatar" style="background:${esc(p.color || '#2f6fd6')}" title="${esc(p.name)}">${esc(initials(p.name))}</span>`).join('') + `<span class="tv-people-txt">${people.length === 1 ? `${esc(people[0].name)} está enfeitando` : `${people.length} pessoas enfeitando agora`}</span>`
      : '<span class="tv-people-txt">Abra o link no celular e enfeite junto! 🎄</span>';
  }

  function nextPhoto() {
    const list = muralPhotos(store);
    const card = $('#tv-photo');
    if (!list.length) { card.classList.remove('show'); return; }
    const p = list[photoIdx++ % list.length];
    store.getPhoto(p.photoId).then((src) => {
      if (!on || !src) return;
      card.classList.remove('show');
      setTimeout(() => {
        if (!on) return;
        $('#tv-photo-img').src = src;
        $('#tv-photo-cap').textContent = p.caption || '';
        $('#tv-photo-by').textContent = p.author ? `por ${p.author}` : '';
        card.style.setProperty('--r', `${(Math.random() * 6 - 3).toFixed(1)}deg`);
        card.classList.add('show');
      }, 700);
    });
  }

  function showExit() {
    $('#tv-exit').classList.add('show');
    clearTimeout(hideT);
    hideT = setTimeout(() => $('#tv-exit').classList.remove('show'), 3000);
  }

  async function enter() {
    if (on) return;
    on = true;
    document.body.classList.add('tv-mode');
    $('#tv-overlay').classList.remove('hidden');
    renderInfo();
    startTour({ silent: true });
    clearInterval(photoT);
    photoIdx = 0;
    setTimeout(nextPhoto, 2500);
    photoT = setInterval(nextPhoto, 11000);
    if (!music.playing) music.play();
    setTimeout(() => { if (audioCtx?.()?.state !== 'running') $('#tv-sound').classList.remove('hidden'); }, 1200);
    try { await document.documentElement.requestFullscreen?.(); } catch {}
  }

  function exit() {
    if (!on) return;
    on = false;
    document.body.classList.remove('tv-mode');
    $('#tv-overlay').classList.add('hidden');
    $('#tv-photo').classList.remove('show');
    clearInterval(photoT);
    stopTour();
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  }

  $('#tv-exit').addEventListener('click', exit);
  $('#tv-sound').addEventListener('click', () => { music.play(); audioCtx?.()?.resume?.(); $('#tv-sound').classList.add('hidden'); });
  addEventListener('pointermove', () => { if (on) showExit(); });
  addEventListener('pointerdown', () => { if (on) showExit(); });
  addEventListener('keydown', (e) => { if (on && e.key === 'Escape') { exit(); e.stopImmediatePropagation(); } }, true);
  store.addEventListener('presence', () => on && renderInfo());
  store.addEventListener('meta', () => on && renderInfo());
  setInterval(() => on && ($('#tv-countdown').textContent = countdownText(true)), 60000);

  return { openMenu, enter, exit, cast, isOn: () => on, url };
}
