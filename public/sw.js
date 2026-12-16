// Naikkan versi ini setiap strategi cache berubah: cache lama dihapus saat activate
const CACHE_VERSION = 'v3';
const CACHE_NAME = `tanciku-pwa-${CACHE_VERSION}`;
const STATIC_CACHE = `tanciku-static-${CACHE_VERSION}`;
const FONT_CACHE = `tanciku-fonts-${CACHE_VERSION}`;
const CURRENT_CACHES = [CACHE_NAME, STATIC_CACHE, FONT_CACHE];

// Jumlah maksimal entri aset statis; yang paling lama disimpan dibuang lebih dulu
const STATIC_CACHE_LIMIT = 60;

// Kunci app shell: selalu berisi index.html terbaru yang berhasil diambil dari jaringan
const APP_SHELL = '/index.html';

const CORE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/favicon.png',
  '/favicon-16x16.png',
  '/favicon-32x32.png',
  '/apple-touch-icon.png',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png'
];

// Install Event: pre-cache core shell assets (langsung dari jaringan, bukan cache HTTP)
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

// Activate Event: clean up legacy caches (v1, v2, ...)
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => Promise.all(
        cacheNames
          .filter((name) => name.startsWith('tanciku-') && !CURRENT_CACHES.includes(name))
          .map((name) => caches.delete(name))
      ))
      .then(() => self.clients.claim())
  );
});

// Respons hasil redirect tidak boleh dipakai untuk menjawab navigasi, jadi salin tanpa status itu
const withoutRedirect = async (response) => {
  if (!response.redirected) return response;
  const body = await response.blob();
  return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
};

// Buang entri paling lama (urutan keys() = urutan disimpan) sampai tersisa maxEntries
const trimCache = async (cacheName, maxEntries) => {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  const excess = keys.slice(0, Math.max(0, keys.length - maxEntries));
  await Promise.all(excess.map((key) => cache.delete(key)));
};

// 1. Google Fonts & Material Symbols (Cache-First)
const handleFont = async (event) => {
  const cache = await caches.open(FONT_CACHE);
  const cached = await cache.match(event.request);
  if (cached) return cached;

  const response = await fetch(event.request);
  // Respons opaque (status 0) juga disimpan agar ikon tidak berubah jadi teks saat offline
  if (response.type === 'opaque' || response.status === 200) {
    const copy = response.clone();
    event.waitUntil(cache.put(event.request, copy).catch(() => {}));
  }
  return response;
};

// 2. Navigasi SPA (/, /transactions, /statistics, ...): Network-First.
// Halaman terbaru disimpan sebagai /index.html agar peluncuran offline memakai
// HTML yang menunjuk ke /assets/* versi terbaru, bukan versi saat install.
const handleNavigation = async (event) => {
  try {
    const response = await fetch(event.request);
    const isHtml = (response.headers.get('content-type') || '').includes('text/html');
    if (response.ok && response.type === 'basic' && isHtml) {
      const copy = response.clone();
      event.waitUntil(
        withoutRedirect(copy)
          .then((clean) => caches.open(CACHE_NAME).then((cache) => cache.put(APP_SHELL, clean)))
          .catch(() => {})
      );
    }
    return response;
  } catch (err) {
    const cached = (await caches.match(APP_SHELL)) || (await caches.match('/'));
    if (cached) return withoutRedirect(cached);
    throw err;
  }
};

// 3. Static JS / CSS / Media Assets (Stale-While-Revalidate, dibatasi jumlahnya)
const handleStatic = async (event) => {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(event.request);

  const network = fetch(event.request).then((response) => {
    if (response.status === 200 && response.type === 'basic') {
      const copy = response.clone();
      event.waitUntil(
        cache.put(event.request, copy)
          .then(() => trimCache(STATIC_CACHE, STATIC_CACHE_LIMIT))
          .catch(() => {})
      );
    }
    return response;
  });

  if (cached) {
    event.waitUntil(network.catch(() => {}));
    return cached;
  }
  return network;
};

// 4. Default: Network first with Cache fallback
const handleDefault = async (event) => {
  try {
    const response = await fetch(event.request);
    if (response.status === 200 && response.type === 'basic') {
      const copy = response.clone();
      event.waitUntil(
        caches.open(CACHE_NAME)
          .then((cache) => cache.put(event.request, copy))
          .catch(() => {})
      );
    }
    return response;
  } catch (err) {
    const cached = await caches.match(event.request);
    if (cached) return cached;
    throw err;
  }
};

// Fetch Event: Multi-layer caching strategy
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  if (url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com') {
    event.respondWith(handleFont(event));
    return;
  }

  // Permintaan lintas domain lainnya dibiarkan ditangani browser
  if (url.origin !== self.location.origin) return;

  // Permintaan API (mis. /api/ai) selalu langsung ke jaringan, tidak pernah di-cache
  if (url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(event));
    return;
  }

  if (url.pathname.startsWith('/assets/') || /\.(png|svg|ico)$/.test(url.pathname)) {
    event.respondWith(handleStatic(event));
    return;
  }

  event.respondWith(handleDefault(event));
});
