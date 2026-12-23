// Service worker: deixa a árvore abrir rápido e funcionar mesmo com internet ruim.
// Arquivos do site: rede primeiro (sempre a versão nova), cache como reserva.
// Bibliotecas da CDN (versões fixas): cache primeiro.
const CACHE = 'arvore-v16';
const SHELL = ['./', 'index.html', 'css/style.css', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const cdn = url.hostname === 'cdn.jsdelivr.net';
  if (url.origin !== location.origin && !cdn) return;
  if (cdn) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    })));
    return;
  }
  // no-cache: confere com o GitHub (resposta 304 é levinha) em vez de usar cópia de até 10 min do navegador
  e.respondWith(fetch(req, { cache: 'no-cache' }).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req).then((hit) => hit || caches.match('index.html'))));
});

// ---------- notificações (o servidor avisa quando o vídeo de Natal fica pronto) ----------
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch {}
  const q = new URLSearchParams({ video: '1' });
  if (d.arvore && d.arvore !== 'familia') q.set('arvore', d.arvore);
  e.waitUntil(self.registration.showNotification(d.titulo || '🎄 Árvore de Natal', { body: d.texto || '', icon: 'icons/icon-192.png', tag: 'video-natal', renotify: true, data: { url: `./?${q}` } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const url = new URL(e.notification.data?.url || './', self.registration.scope);
    const abertas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const c = abertas.find((w) => { const p = new URL(w.url).pathname; return p.endsWith('/') || p.endsWith('/index.html'); });
    if (c) { await c.focus(); c.postMessage({ abrir: 'video' }); return; }
    await self.clients.openWindow(url.href);
  })());
});
