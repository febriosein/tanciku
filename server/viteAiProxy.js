// Plugin Vite: menyediakan /api/ai/* di `npm run dev` dan `npm run preview`
// dengan handler yang sama seperti di produksi (server/aiProxy.js).
import { handleAiRequest } from './aiProxy.js';

// Sedikit di atas batas proxy: body yang lebih besar langsung ditolak tanpa ditampung
const MAX_READ_BYTES = 4 * 1024 * 1024 + 1;

const readBody = async (req) => {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    // Lewat batas: sisa body hanya dibuang (tidak ditampung) supaya respons 413 tetap terkirim
    if (size <= MAX_READ_BYTES) chunks.push(chunk);
  }
  if (size > MAX_READ_BYTES) return { tooLarge: true };
  return { body: chunks.length ? Buffer.concat(chunks) : undefined };
};

const toWebRequest = (req, body) => {
  const headers = new Headers();
  ['authorization', 'content-type', 'origin', 'sec-fetch-site'].forEach((name) => {
    if (req.headers[name]) headers.set(name, req.headers[name]);
  });
  if (req.socket?.remoteAddress) headers.set('x-real-ip', req.socket.remoteAddress);
  // Host asli (mis. localhost:5173) dipakai untuk pemeriksaan asal permintaan di proxy
  return new Request(`http://${req.headers.host || 'localhost'}${req.url}`, {
    method: req.method,
    headers,
    body,
  });
};

const sendJson = (res, status, data) => {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
};

export function aiProxyPlugin({ serverKey } = {}) {
  const middleware = async (req, res, next) => {
    if (!req.url || !req.url.startsWith('/api/ai')) return next();
    try {
      let body;
      if (!['GET', 'HEAD'].includes(req.method)) {
        const read = await readBody(req);
        if (read.tooLarge) {
          sendJson(res, 413, { error: { code: 'too_large', message: 'Permintaan terlalu besar.' } });
          return;
        }
        body = read.body;
      }
      const response = await handleAiRequest(toWebRequest(req, body), { serverKey });
      res.statusCode = response.status;
      response.headers.forEach((value, name) => res.setHeader(name, value));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      sendJson(res, 500, { error: { code: 'proxy_error', message: String(error?.message || error) } });
    }
  };

  return {
    name: 'tanciku-ai-proxy',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}
