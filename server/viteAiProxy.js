// Plugin Vite: menyediakan /api/ai/* di `npm run dev` dan `npm run preview`
// dengan handler yang sama seperti di produksi (server/aiProxy.js).
import { handleAiRequest } from './aiProxy.js';

const readBody = async (req) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return chunks.length ? Buffer.concat(chunks) : undefined;
};

const toWebRequest = async (req) => {
  const headers = new Headers();
  ['authorization', 'content-type', 'origin'].forEach((name) => {
    if (req.headers[name]) headers.set(name, req.headers[name]);
  });
  const hasBody = !['GET', 'HEAD'].includes(req.method);
  // Host asli (mis. localhost:5173) dipakai untuk pemeriksaan asal permintaan di proxy
  return new Request(`http://${req.headers.host || 'localhost'}${req.url}`, {
    method: req.method,
    headers,
    body: hasBody ? await readBody(req) : undefined,
  });
};

export function aiProxyPlugin({ serverKey } = {}) {
  const middleware = async (req, res, next) => {
    if (!req.url || !req.url.startsWith('/api/ai')) return next();
    try {
      const response = await handleAiRequest(await toWebRequest(req), { serverKey });
      res.statusCode = response.status;
      response.headers.forEach((value, name) => res.setHeader(name, value));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: { code: 'proxy_error', message: String(error?.message || error) } }));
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
