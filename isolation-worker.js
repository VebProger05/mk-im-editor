// Enable threaded WebAssembly on static HTTPS hosts when the browser supports it.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin ||
      (request.cache === 'only-if-cached' && request.mode !== 'same-origin')) return;
  event.respondWith((async () => {
    const response = await fetch(request);
    if (response.status === 0 || !response.ok || response.redirected) return response;
    const headers = new Headers(response.headers);
    headers.set('Cross-Origin-Opener-Policy', 'same-origin');
    headers.set('Cross-Origin-Embedder-Policy', 'credentialless');
    return new Response(response.body, {status:response.status, statusText:response.statusText, headers});
  })());
});
