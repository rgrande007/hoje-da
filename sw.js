const FONTS_CACHE = 'hoje-da-fonts-v1';

const PRECACHE = [
  '/',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/papel.webp',
];

// Lista gerada no build pelo vite-plugin-pwa: index.html, JS/CSS com hash, manifest e ícones.
const WB_MANIFEST = self.__WB_MANIFEST || [];

// cache.addAll recusa a lista INTEIRA se um endereço aparece duas vezes ("/icons/x.png" e
// "icons/x.png" são o mesmo arquivo) — e aí o service worker nunca instala. Por isso a lista
// é deduplicada pelo endereço completo.
const URLS_PRECACHE = [...new Set(
  [...PRECACHE, ...WB_MANIFEST.map(e => e.url)].map(u => new URL(u, self.location.href).href)
)];

// Um cache por versão, com o nome tirado da lista de arquivos: a página guardada e o programa dela são sempre da mesma publicação.
const CACHE = 'hoje-da-' + [...JSON.stringify(WB_MANIFEST)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 0).toString(36);

// Tudo ou nada: se a rede cair no meio, a versão antiga continua inteira e a instalação é refeita depois. Instalada, a nova
// espera: quem a faz assumir é a página (src/dados/atualizacao.js), ou o navegador, quando o app não está aberto.
async function instalar() {
  const pagina = await fetch('/', { cache: 'no-cache' });
  const programa = [...(await pagina.clone().text()).matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(([, u]) => new URL(u, self.location.href).href);
  if (!pagina.ok || !programa.every(u => URLS_PRECACHE.includes(u))) throw new Error('A página não é desta versão'); // publicaram outra agora mesmo
  // Baixa tudo antes de abrir o cache: no WebKit, abri-lo e a instalação cair no meio esvaziava também o da versão em uso.
  const arquivos = await Promise.all(URLS_PRECACHE.filter(u => new URL(u).pathname !== '/').map(async u => {
    const res = await fetch(u);
    if (!res.ok) throw new Error('Falta um arquivo desta versão');
    return [u, new Response(await res.blob(), { headers: { 'Content-Type': res.headers.get('Content-Type') } })];
  }));
  const cache = await caches.open(CACHE);
  await Promise.all(arquivos.map(([u, res]) => cache.put(u, res)));
  await cache.put('/', pagina);
}
self.addEventListener('install', e => e.waitUntil(instalar()));

// Até a versão publicada em dez/2026 (cache "hoje-da-v3"), a página recarrega sozinha quando a versão muda. Com outra janela
// aberta, ela pode ser uma dessas, com algo digitado: espera fechar.
async function assumir() {
  const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  if (janelas.length > 1 && await caches.has('hoje-da-v3')) return;
  await self.skipWaiting();
}

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k !== CACHE && k !== FONTS_CACHE).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

// Notificações locais agendadas pelo app principal
self.addEventListener('message', e => {
  if (e.data?.type === 'ASSUMIR') e.waitUntil(assumir());
  if (e.data?.type === 'SHOW_NOTIFICATION') {
    const { title = 'Hoje Dá', body = '', icon = '/icons/icon-192.png' } = e.data;
    self.registration.showNotification(title, {
      body,
      icon,
      badge: '/icons/icon-192.png',
      tag: 'daily-reminder',
      vibrate: [200, 100, 200],
    });
  }
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;

  const url = new URL(e.request.url);

  // Google Fonts: cache-first. `ignoreVary`: a folha de estilos varia com quem a pede (a página ou `guardarLetra`)
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(
      caches.open(FONTS_CACHE).then(cache =>
        cache.match(e.request, { ignoreVary: true }).then(cached => {
          if (cached) return cached;
          return fetch(e.request).then(res => {
            if (res.ok) cache.put(e.request, res.clone());
            return res;
          }).catch(() => cached || new Response('Offline', { status: 503, statusText: 'Service Unavailable' }));
        })
      )
    );
    return;
  }

  // Não intercepta outras requisições cross-origin
  if (url.origin !== location.origin) return;

  // Tudo sai do cache desta versão, sem esperar a rede; o que não está nele vem da rede e não é guardado. Abrir o app é sempre a
  // mesma página, também pelos atalhos (?action=…) e na volta do Google (?code=…): quem lê o endereço é ela.
  const chave = e.request.mode === 'navigate' && url.pathname === '/' ? '/' : e.request;
  e.respondWith(
    caches.open(CACHE).then(cache => cache.match(chave)).catch(() => undefined)
      .then(guardado => {
        if (!guardado && chave === '/') e.waitUntil(instalar().catch(() => {})); // o navegador apagou o cache: refaz, inteiro e só desta versão
        return guardado || fetch(e.request);
      })
      .catch(() => new Response('Offline', { status: 503, statusText: 'Service Unavailable' }))
  );
});
