// Proxy AI Tanciku → Deploy (API kompatibel OpenAI).
//
// Kenapa perlu proxy: server Deploy tidak mengizinkan panggilan langsung dari browser (CORS),
// dan API key tidak boleh ditanam di kode aplikasi karena bisa dilihat siapa pun.
//
// Handler ini memakai Request/Response standar Web, jadi bisa dipakai di:
//   - dev server & preview Vite (lihat server/viteAiProxy.js)
//   - Vercel (lihat api/ai.js dan vercel.json)
//
// Kunci yang dipakai: header Authorization dari aplikasi (kunci yang dimasukkan pengguna di
// Pengaturan) bila ada; kalau tidak, DEPLOY_API_KEY milik server.

const UPSTREAM = 'https://api-cdn.deploy.com/api/v1/chat/completions';

// Hanya model Deploy ini yang boleh dipakai lewat proxy
const ALLOWED_MODELS = new Set([
  'deepseek-ai/deepseek-v4.1-flash-1214',
  'deepseek-ai/deepseek-v4.1-flash-1017',
  'zai-org/glm-5.3-flash',
]);

const MAX_BODY_BYTES = 4 * 1024 * 1024; // batas body fungsi Vercel 4,5 MB; foto struk dikompres jauh di bawahnya
// Di bawah maxDuration fungsi Vercel (60 dtk) agar galat yang rapi sempat terkirim
const UPSTREAM_TIMEOUT_MS = 55_000;

// Rute bisa datang sebagai path (/api/ai/chat/completions) atau, setelah rewrite Vercel,
// sebagai query (/api/ai?route=chat/completions)
const getRoute = (url) => {
  const fromPath = url.pathname.replace(/^\/api\/ai\/?/, '').replace(/\/+$/, '');
  return fromPath || (url.searchParams.get('route') || '').replace(/^\/+|\/+$/g, '');
};

// Hanya situs Tanciku sendiri yang boleh memakai proxy dari browser, supaya situs lain
// tidak bisa menumpang memakai API key server lewat pengunjungnya
const isCrossSite = (request, url) => {
  const origin = request.headers.get('origin');
  if (!origin) return false; // permintaan non-browser / navigasi biasa
  try {
    return new URL(origin).host !== url.host;
  } catch {
    return true;
  }
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

const proxyError = (status, code, message) => json({ error: { code, message } }, status);

export async function handleAiRequest(request, { serverKey } = {}) {
  const url = new URL(request.url);
  const route = getRoute(url);

  if (isCrossSite(request, url)) {
    return proxyError(403, 'forbidden', 'Akses AI hanya dari aplikasi Tanciku.');
  }

  if (route === 'status') {
    return json({ ok: true, serverKey: Boolean(serverKey) });
  }

  if (route !== 'chat/completions' || request.method !== 'POST') {
    return proxyError(404, 'not_found', 'Endpoint AI tidak ditemukan.');
  }

  const header = (request.headers.get('authorization') || '').trim();
  const authorization = /^Bearer\s+\S+/i.test(header)
    ? header
    : serverKey ? `Bearer ${serverKey}` : '';
  if (!authorization) {
    return proxyError(401, 'no_key', 'API key AI belum diatur.');
  }

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    return proxyError(413, 'too_large', 'Permintaan terlalu besar.');
  }

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    return proxyError(400, 'bad_json', 'Permintaan tidak valid.');
  }
  if (!ALLOWED_MODELS.has(payload?.model)) {
    return proxyError(400, 'bad_model', 'Model AI tidak diizinkan.');
  }
  payload.stream = false;

  let upstream;
  try {
    upstream = await fetch(UPSTREAM, {
      method: 'POST',
      headers: { Authorization: authorization, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch (error) {
    const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    return timedOut
      ? proxyError(504, 'upstream_timeout', 'Server AI terlalu lama merespons.')
      : proxyError(502, 'upstream_unreachable', 'Server AI tidak dapat dihubungi.');
  }

  const body = await upstream.text();
  return new Response(body, {
    status: upstream.status,
    headers: {
      'Content-Type': upstream.headers.get('content-type') || 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}
