// Rede primeiro; sem sinal na roça, abre a cópia guardada. Só arquivos do próprio app.
const CACHE = 'panha-v16';
const ARQUIVOS = ['./', 'index.html', 'style.css', 'dados.js', 'recibo.js', 'config.js', 'nuvem.js', 'app.js', 'manifest.webmanifest', 'cotacao.html', 'icones/icone.svg', 'icones/icone-192.png', 'icones/icone-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('panha-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url), rel = url.pathname.slice(new URL('./', self.location).pathname.length) || './';
  if (e.request.method !== 'GET' || url.origin !== self.location.origin || !ARQUIVOS.includes(rel)) return;
  // Sinal fraco é comum na lavoura: depois de 3 segundos usa a cópia.
  const rede = fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; });
  e.waitUntil(rede.catch(() => {}));
  e.respondWith((async () => {
    const copia = await caches.match(e.request, { ignoreSearch: true });
    if (!copia) return rede;
    return Promise.race([rede.catch(() => copia), new Promise(r => setTimeout(r, 3000, copia))]);
  })());
});
