// Naikkan versi ini setiap strategi cache berubah: cache lama dihapus saat activate
const CACHE_VERSION = 'v6';
const CACHE_NAME = `tanciku-pwa-${CACHE_VERSION}`;
const STATIC_CACHE = `tanciku-static-${CACHE_VERSION}`;
const FONT_CACHE = `tanciku-fonts-${CACHE_VERSION}`;
const CURRENT_CACHES = [CACHE_NAME, STATIC_CACHE, FONT_CACHE];

// Jumlah maksimal entri aset statis; yang paling lama disimpan dibuang lebih dulu
const STATIC_CACHE_LIMIT = 60;

// File milik aplikasi sendiri dicocokkan tanpa memperhatikan header Vary: file yang disimpan saat
// install (tanpa header Origin) tetap harus cocok dengan permintaan halaman (yang membawa Origin)
const MATCH = { ignoreVary: true };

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

// File JS/CSS hasil build (namanya berubah tiap rilis) — daftarnya dibuat saat build
// (vite.config.js → /precache-manifest.json). Tanpa ini, kunjungan pertama memuat aplikasi
// SEBELUM service worker aktif, sehingga membuka offline setelahnya hanya menampilkan layar putih.
const precacheBuild = async () => {
  try {
    const res = await fetch('/precache-manifest.json', { cache: 'no-store' });
    if (!res.ok) return;
    const { files } = await res.json();
    if (!Array.isArray(files)) return;
    const cache = await caches.open(STATIC_CACHE);
    await Promise.all(files.map((url) => cache.add(new Request(url, { cache: 'reload' })).catch(() => {})));
  } catch {
    // tetap lanjut: aset juga tersimpan saat dipakai (stale-while-revalidate)
  }
};

// Font & ikon Google: CSS-nya disimpan beserta file font yang dirujuknya, supaya saat offline
// ikon tidak berubah jadi tulisan (mis. "home") di kunjungan pertama
const FONT_CSS = [
  'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap',
  'https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap',
];
const precacheFonts = async () => {
  try {
    const cache = await caches.open(FONT_CACHE);
    await Promise.all(FONT_CSS.map(async (cssUrl) => {
      const res = await fetch(cssUrl, { mode: 'cors' });
      if (!res.ok) return;
      await cache.put(cssUrl, res.clone());
      const css = await res.text();
      const fontUrls = [...css.matchAll(/url\((https:\/\/fonts\.gstatic\.com[^)]+)\)/g)].map((m) => m[1]);
      await Promise.all(fontUrls.map(async (fontUrl) => {
        if (await cache.match(fontUrl)) return;
        const font = await fetch(fontUrl, { mode: 'cors' });
        if (font.ok) await cache.put(fontUrl, font);
      }));
    }));
  } catch {
    // font cadangan tetap dipakai bila gagal
  }
};

// Install Event: pre-cache app shell + file build + font (langsung dari jaringan, bukan cache HTTP)
self.addEventListener('install', (event) => {
  event.waitUntil(
    Promise.all([
      caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS.map((url) => new Request(url, { cache: 'reload' })))),
      precacheBuild(),
      precacheFonts(),
    ]).then(() => self.skipWaiting())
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
  // ignoreVary: font yang disimpan saat install tetap cocok walau header permintaannya beda
  const cached = await cache.match(event.request, { ignoreVary: true });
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
    const cached = (await caches.match(APP_SHELL, MATCH)) || (await caches.match('/', MATCH));
    if (cached) return withoutRedirect(cached);
    throw err;
  }
};

// 3. Static JS / CSS / Media Assets (Stale-While-Revalidate, dibatasi jumlahnya)
const handleStatic = async (event) => {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(event.request, MATCH);

  const network = fetch(event.request).then((response) => {
    // Halaman HTML yang dikirim sebagai pengganti file yang sudah tidak ada jangan ikut tersimpan
    const isHtml = (response.headers.get('content-type') || '').includes('text/html');
    if (response.status === 200 && response.type === 'basic' && !isHtml) {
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
    const cached = await caches.match(event.request, MATCH);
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
