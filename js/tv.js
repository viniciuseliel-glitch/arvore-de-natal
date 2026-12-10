// Ver na TV: transmitir para Chromecast/Google TV (Presentation API do Chrome), instruções para
// espelhar a tela (Smart View / Transmitir tela) e o "Modo TV": tela limpa para deixar ligada na
// sala, com passeio de câmera, contagem para o Natal, quem está online e as fotos do mural surgindo.
import { muralPhotos } from './mural.js';

// Telão leve da festa (tv.html, sem 3D) e página dos convidados (festa.html)
export function tvUrl(treeId) {
  const u = new URL('tv.html', location.href);
  if (treeId !== 'familia') u.searchParams.set('arvore', treeId);
  return u.href;
}
export function festaUrl(treeId) {
  const u = new URL('festa.html', location.href);
  if (treeId !== 'familia') u.searchParams.set('arvore', treeId);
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
      toast('📺 O telão está indo para a TV…', { ms: 4000 });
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
  void isPhone;

  const guestUrl = festaUrl(treeId);
  const shortUrl = (u) => u.replace(/^https?:\/\//, '');

  async function openMenu() {
    // Telão da festa: página leve (sem 3D) que roda até em TV fraca. Jeito mais simples na Android TV:
    // abrir o link no navegador da própria TV. Alternativa: espelhar o celular/PC.
    const mirror = isAndroid
      ? `<li>Celular e TV no <b>mesmo Wi-Fi</b>. No app <b>Google Home</b>: toque na TV → <b>Transmitir minha tela</b>${isSamsung ? ' (ou <b>Smart View</b> na barra de cima)' : ''}.</li>
         <li>Volte aqui, toque em <b>Abrir o telão aqui</b> e deite o celular.</li>`
      : isIOS
      ? `<li>Na TV, instale um app de AirPlay (ex.: <b>AirScreen</b>). No iPhone: <b>Central de Controle → Espelhar Tela</b>.</li>
         <li>Volte aqui, toque em <b>Abrir o telão aqui</b> e deite o celular.</li>`
      : `<li>${showCast ? 'Use o botão dourado abaixo, ou o' : 'No Chrome, use o'} menu <b>⋮ → Transmitir…</b> e escolha a TV (mesmo Wi-Fi).</li>
         <li>Ou ligue o computador na TV pelo <b>cabo HDMI</b> e toque em <b>Abrir o telão aqui</b>.</li>`;
    await modal({
      title: '📺 Telão da Festa na TV',
      html: `
        <p>Na TV aparecem as <b>fotos, presentes e recados</b>, com neve e pisca-pisca de Natal. O pessoal manda pelo <b>QR code</b> que fica no canto da tela e aparece na hora! Bem leve, sem a árvore 3D.</p>
        <p class="tv-badge">📺 Jeito mais fácil: navegador da Android TV</p>
        <ol class="tv-steps">
          <li>Na TV, abra a <b>Play Store</b> e instale um navegador (ex.: <b>TV Bro</b>).</li>
          <li>Abra este endereço nele:</li>
        </ol>
        <div class="share-row"><input id="tv-link" readonly value="${esc(shortUrl(url))}"><button type="button" class="btn btn-ghost" id="tv-copy">Copiar</button></div>
        <details class="install-help" style="margin-top:10px">
          <summary>📱 Ou transmitir a tela para a TV</summary>
          <ol class="tv-steps">${mirror}</ol>
        </details>
        ${showCast ? `<button type="button" class="btn btn-gold btn-wide" id="tv-cast" style="margin-top:10px">📡 Transmitir o telão para a TV</button>` : ''}
        <button type="button" class="btn btn-green btn-wide" id="tv-here" style="margin-top:10px">🖥️ Abrir o telão aqui</button>
        <details class="install-help" style="margin-top:10px">
          <summary>🎉 Link para os convidados mandarem fotos</summary>
          <p class="small">É o mesmo do QR code da TV. Dá para mandar no grupo da família:</p>
          <div class="share-row"><input id="festa-link" readonly value="${esc(guestUrl)}"><button type="button" class="btn btn-ghost" id="festa-copy">Copiar</button></div>
        </details>
        <button type="button" class="btn btn-ghost btn-wide" id="tv-3d" style="margin-top:10px">🎄 Árvore 3D girando nesta tela (mais pesado)</button>`,
      ok: 'Fechar', cancel: '',
      onOpen: (body) => {
        const close = () => $('#modal-form').requestSubmit();
        const copy = async (text, input, msg) => { try { await navigator.clipboard.writeText(text); toast(msg); } catch { input.select(); } };
        body.querySelector('#tv-cast')?.addEventListener('click', async () => {
          close();
          if (!(await cast())) toast('Não achei a TV. Confira se ela está ligada e no mesmo Wi-Fi do computador, ou abra o link no navegador da TV.', { ms: 8000 });
        });
        body.querySelector('#tv-here').addEventListener('click', () => { close(); location.href = url; });
        body.querySelector('#tv-3d').addEventListener('click', () => { close(); enter(); });
        body.querySelector('#tv-copy').addEventListener('click', () => copy(url, body.querySelector('#tv-link'), 'Link do telão copiado'));
        body.querySelector('#festa-copy').addEventListener('click', () => copy(guestUrl, body.querySelector('#festa-link'), 'Link dos convidados copiado'));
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
