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

  const ua = navigator.userAgent;
  const isAndroid = /Android/i.test(ua);
  const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isSamsung = /SamsungBrowser|SM-[A-Z0-9]+|Samsung/i.test(ua);
  const isPhone = isAndroid || isIOS;
  // A busca de TVs do navegador (Presentation API) só acha Chromecast/Google TV e só funciona
  // para sites no Chrome do computador; no celular o caminho certo é espelhar a tela.
  const showCast = canPresent && !isPhone;

  async function openMenu() {
    // A família tem Android TV (Chromecast embutido): pelo celular, o caminho que funciona é o
    // "Transmitir minha tela" do Google Home; Smart View / Transmitir tela ficam como alternativa.
    const steps = isAndroid
      ? `<p class="tv-badge">📺 Android TV / Google TV / Chromecast</p>
         <ol class="tv-steps">
           <li>Celular e TV ligados no <b>mesmo Wi-Fi</b>.</li>
           <li>Abra o app <b>Google Home</b> (se não tiver, instale pela Play Store).</li>
           <li>Toque na sua TV e depois em <b>Transmitir minha tela</b> → <b>Iniciar agora</b>.</li>
           <li>Volte aqui e toque em <b>Modo TV</b>. Deite o celular para encher a tela da TV.</li>
         </ol>
         <p class="muted small">Atalho: puxe a barra de cima do celular e toque em <b>Transmitir tela</b>${isSamsung ? ' (ou <b>Smart View</b>)' : ''} — a Android TV aparece na lista.</p>`
      : isIOS
      ? `<ol class="tv-steps">
           <li>iPhone não transmite para Android TV direto. Instale na TV um app de AirPlay (ex.: <b>AirScreen</b>, grátis na Play Store da TV).</li>
           <li>No iPhone: <b>Central de Controle</b> → <b>Espelhar Tela</b> → escolha a TV.</li>
           <li>Volte aqui e toque em <b>Modo TV</b>. Deite o celular.</li>
         </ol>`
      : `<ol class="tv-steps">
           <li><b>Android TV / Chromecast:</b> use o botão dourado acima, ou o menu <b>⋮</b> do Chrome → <b>Transmitir…</b> → sua TV. O computador precisa estar no <b>mesmo Wi-Fi</b> da TV.</li>
           <li>Se a TV não aparecer: confira o Wi-Fi, ligue a TV antes, e no Edge use <b>⋯ → Mais ferramentas → Transmitir mídia</b>.</li>
           <li><b>Cabo HDMI:</b> ligue o computador na TV e toque em <b>Modo TV</b>.</li>
         </ol>`;
    await modal({
      title: '📺 Ver a árvore na TV',
      html: `
        ${showCast ? `<button type="button" class="btn btn-gold btn-wide" id="tv-cast">📡 Transmitir para Chromecast / Google TV</button>
        <p class="muted small" style="margin:.4rem 0 .8rem">Acha Android TV, Google TV e Chromecast que estejam no mesmo Wi-Fi.</p>` : ''}
        ${steps}
        <button type="button" class="btn btn-green btn-wide" id="tv-here">🖥️ Modo TV nesta tela</button>
        <details class="install-help" style="margin-top:10px">
          <summary>🌐 Abrir no navegador da TV</summary>
          <p class="small">Se a sua TV tem navegador de internet, abra este link nela:</p>
          <div class="share-row"><input id="tv-link" readonly value="${esc(url)}"><button type="button" class="btn btn-ghost" id="tv-copy">Copiar</button></div>
        </details>`,
      ok: 'Fechar', cancel: '',
      onOpen: (body) => {
        const close = () => $('#modal-form').requestSubmit();
        body.querySelector('#tv-cast')?.addEventListener('click', async () => {
          close();
          if (!(await cast())) toast('Não achei a TV. Confira se ela está ligada e no mesmo Wi-Fi do computador, ou transmita pelo celular com o app Google Home.', { ms: 8000 });
        });
        body.querySelector('#tv-here').addEventListener('click', () => { close(); enter(); });
        body.querySelector('#tv-copy').addEventListener('click', async () => {
          try { await navigator.clipboard.writeText(url); toast('Link do modo TV copiado'); } catch { body.querySelector('#tv-link').select(); }
        });
      },
    });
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
    // tela cheia, deitado e sem apagar a tela (importante quando o celular está espelhando na TV)
    try { await document.documentElement.requestFullscreen?.(); } catch {}
    try { await screen.orientation?.lock?.('landscape'); } catch {}
    keepAwake();
  }

  let wake = null;
  async function keepAwake() {
    try { wake = await navigator.wakeLock?.request('screen'); } catch {}
  }
  document.addEventListener('visibilitychange', () => { if (on && document.visibilityState === 'visible') keepAwake(); });

  function exit() {
    if (!on) return;
    on = false;
    document.body.classList.remove('tv-mode');
    $('#tv-overlay').classList.add('hidden');
    $('#tv-photo').classList.remove('show');
    clearInterval(photoT);
    stopTour();
    wake?.release?.().catch(() => {}); wake = null;
    try { screen.orientation?.unlock?.(); } catch {}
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
