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
//
// Pengaman bila server punya DEPLOY_API_KEY (kunci itu menanggung biaya pemakaian):
//   - hanya permintaan dari halaman Tanciku sendiri (header Origin / Sec-Fetch-Site) yang dilayani
//   - isi permintaan disaring: hanya field yang dipakai aplikasi, dengan batas token & usaha
//   - ukuran body dibatasi dalam byte (dibaca bertahap, berhenti begitu melewati batas)
//   - batas laju sederhana per alamat IP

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

// Batas isi permintaan — jauh di atas kebutuhan aplikasi, tetapi mencegah permintaan mahal
// Longgar: riwayat asisten sudah dipangkas di aplikasi; ukuran body tetap dibatasi 4 MB
const MAX_MESSAGES = 400;
const MAX_TOOLS = 32;
const MAX_COMPLETION_TOKENS = 8192;
const ALLOWED_EFFORT = new Set(['none', 'low']);

// Batas laju per IP (per instance server; cukup untuk menahan penyalahgunaan sederhana)
const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 40;
const hits = new Map();

const rateLimited = (ip) => {
  const now = Date.now();
  if (hits.size > 5000) hits.clear();
  const recent = (hits.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > RATE_MAX;
};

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
  if (!origin) return false; // diperiksa terpisah di isFromApp untuk permintaan AI
  try {
    return new URL(origin).host !== url.host;
  } catch {
    return true;
  }
};

// Browser selalu mengirim Origin untuk POST (juga dari situs sendiri). Permintaan tanpa tanda
// asal sama sekali (mis. skrip curl) tidak boleh memakai kunci server.
const isFromApp = (request) =>
  Boolean(request.headers.get('origin')) || request.headers.get('sec-fetch-site') === 'same-origin';

const clientIp = (request) =>
  (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
  request.headers.get('x-real-ip') ||
  'unknown';

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

const proxyError = (status, code, message) => json({ error: { code, message } }, status);

// Baca body dalam byte, berhenti begitu melewati batas (tidak menampung body raksasa)
const readBodyLimited = async (request, maxBytes) => {
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) return { tooLarge: true };
  if (!request.body) return { text: '' };

  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => {});
      return { tooLarge: true };
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  chunks.forEach((c) => {
    bytes.set(c, offset);
    offset += c.byteLength;
  });
  return { text: new TextDecoder().decode(bytes) };
};

// Hanya field yang dipakai aplikasi yang diteruskan; nilai mahal dibatasi
const sanitizePayload = (payload) => {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  if (!ALLOWED_MODELS.has(payload.model)) return { error: 'bad_model' };
  if (!Array.isArray(payload.messages) || !payload.messages.length || payload.messages.length > MAX_MESSAGES) {
    return { error: 'bad_messages' };
  }

  const out = {
    model: payload.model,
    messages: payload.messages,
    stream: false,
    reasoning_effort: ALLOWED_EFFORT.has(payload.reasoning_effort) ? payload.reasoning_effort : 'low',
  };

  const maxTokens = Number(payload.max_completion_tokens);
  out.max_completion_tokens = Number.isFinite(maxTokens) && maxTokens > 0
    ? Math.min(Math.floor(maxTokens), MAX_COMPLETION_TOKENS)
    : MAX_COMPLETION_TOKENS;

  if (Array.isArray(payload.tools) && payload.tools.length) {
    out.tools = payload.tools.slice(0, MAX_TOOLS);
    if (payload.tool_choice === 'auto' || payload.tool_choice === 'none' || payload.tool_choice === 'required') {
      out.tool_choice = payload.tool_choice;
    }
  }
  const format = payload.response_format?.type;
  if (format === 'json_object' || format === 'text') out.response_format = { type: format };

  const temperature = Number(payload.temperature);
  if (payload.temperature !== undefined && Number.isFinite(temperature)) {
    out.temperature = Math.min(2, Math.max(0, temperature));
  }
  return { payload: out };
};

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
  const userKey = /^Bearer\s+\S+/i.test(header);
  const authorization = userKey ? header : serverKey ? `Bearer ${serverKey}` : '';
  if (!authorization) {
    return proxyError(401, 'no_key', 'API key AI belum diatur.');
  }

  // Kunci server hanya untuk aplikasi Tanciku sendiri
  if (!userKey) {
    if (!isFromApp(request)) {
      return proxyError(403, 'forbidden', 'Akses AI hanya dari aplikasi Tanciku.');
    }
    if (rateLimited(clientIp(request))) {
      return proxyError(429, 'rate_limited', 'Terlalu banyak permintaan. Tunggu sebentar.');
    }
  }

  let raw;
  try {
    const body = await readBodyLimited(request, MAX_BODY_BYTES);
    if (body.tooLarge) return proxyError(413, 'too_large', 'Permintaan terlalu besar.');
    raw = body.text;
  } catch {
    return proxyError(400, 'bad_body', 'Permintaan tidak valid.');
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return proxyError(400, 'bad_json', 'Permintaan tidak valid.');
  }
  const clean = sanitizePayload(parsed);
  if (!clean || clean.error === 'bad_messages') return proxyError(400, 'bad_request', 'Permintaan tidak valid.');
  if (clean.error === 'bad_model') return proxyError(400, 'bad_model', 'Model AI tidak diizinkan.');

  // Satu batas waktu untuk koneksi DAN pembacaan isi respons
  const signal = AbortSignal.timeout(UPSTREAM_TIMEOUT_MS);
  const isTimeout = (error) => error?.name === 'TimeoutError' || error?.name === 'AbortError';
  try {
    const upstream = await fetch(UPSTREAM, {
      method: 'POST',
      headers: { Authorization: authorization, 'Content-Type': 'application/json' },
      body: JSON.stringify(clean.payload),
      signal,
    });
    const body = await upstream.text();
    return new Response(body, {
      status: upstream.status,
      headers: {
        'Content-Type': upstream.headers.get('content-type') || 'application/json',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return isTimeout(error)
      ? proxyError(504, 'upstream_timeout', 'Server AI terlalu lama merespons.')
      : proxyError(502, 'upstream_unreachable', 'Server AI tidak dapat dihubungi.');
  }
}
