// Register before Chirpy's cache-first fetch listener. Leave other routes and
// the theme's install/activation lifecycle to the original worker.
(() => {
  const manifest = new URL('site-release.json', self.registration.scope).pathname;
  self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET' || req.headers.has('range')) return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;
    if (url.pathname === manifest) {
      event.stopImmediatePropagation();
      event.respondWith(fetch(req, {cache:'no-store'}));
      return;
    }
    if (req.mode !== 'navigate' && req.destination !== 'script' && req.destination !== 'style') return;
    event.stopImmediatePropagation();
    url.searchParams.delete('site_refresh');
    const key = url.href;
    event.respondWith((async () => {
      let response;
      try {
        response = await fetch(req, {cache:'no-cache'});
        if (response.status < 500) {
          if (response.ok && !response.redirected && !swconf.purge) {
            try {
              await (await caches.open(swconf.cacheName)).put(key, response.clone());
            } catch { /* Quota or privacy mode must not block live content. */ }
          }
          return response;
        }
      } catch { /* Read the already cached page only when the network fails. */ }
      return (await caches.match(key)) || response || Response.error();
    })());
  });
})();
