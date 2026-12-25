// Proxy AI: kunci server tidak boleh dipakai pihak lain, dan galatnya selalu jelas.
// fetch ke Deploy diganti tiruan — tes ini tidak pernah menghubungi AI sungguhan.
import { beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { handleAiRequest } from '../server/aiProxy.js';

const URL_CHAT = 'https://tanciku.example/api/ai/chat/completions';
const BODY = { model: 'deepseek-ai/deepseek-v4.1-flash-1214', messages: [{ role: 'user', content: 'hai' }] };
let ip = 0;
let upstream;
let reply;

beforeEach(() => {
  upstream = [];
  reply = () => new Response('{"choices":[]}', { headers: { 'content-type': 'application/json' } });
  mock.method(globalThis, 'fetch', async (url, init) => { upstream.push(init); return reply(init); });
});

const send = (body = BODY, headers = {}, url = URL_CHAT) => handleAiRequest(
  new Request(url, { method: 'POST', headers: { 'x-forwarded-for': `10.0.0.${(ip += 1)}`, ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) }),
  { serverKey: 'kunci-server' }
);
const APP = { origin: 'https://tanciku.example' };
const code = async (response) => (await response.json()).error.code;

test('kunci server hanya untuk halaman Tanciku sendiri', async () => {
  assert.equal((await send(BODY)).status, 403, 'tanpa Origin (mis. curl)');
  assert.equal((await send(BODY, { origin: 'https://situs-lain.example' })).status, 403);
  assert.equal((await send(BODY, { origin: 'null' })).status, 403);
  assert.equal(upstream.length, 0);
  assert.equal((await send(BODY, APP)).status, 200);
  assert.equal((await send(BODY, { 'sec-fetch-site': 'same-origin' })).status, 200);
  assert.equal(upstream[0].headers.Authorization, 'Bearer kunci-server');
});

test('kunci milik pengguna dipakai bila ada', async () => {
  await send(BODY, { ...APP, authorization: 'Bearer kunci-pengguna' });
  assert.equal(upstream[0].headers.Authorization, 'Bearer kunci-pengguna');
});

test('permintaan mahal dibatasi, field asing dibuang', async () => {
  await send({ ...BODY, n: 64, max_completion_tokens: 1e6, reasoning_effort: 'max', stream: true, asing: 1 }, APP);
  const sent = JSON.parse(upstream[0].body);
  assert.deepEqual([sent.n, sent.asing, sent.max_completion_tokens, sent.reasoning_effort, sent.stream], [undefined, undefined, 8192, 'low', false]);
});

test('model lain, isi rusak, dan body terlalu besar ditolak', async () => {
  assert.equal(await code(await send({ ...BODY, model: 'model-lain' }, APP)), 'bad_model');
  assert.equal(await code(await send('{rusak', APP)), 'bad_json');
  const big = { ...BODY, messages: [{ role: 'user', content: '€'.repeat(1_500_000) }] }; // 4,5 MB dalam byte
  assert.equal(await code(await send(big, APP)), 'too_large');
  assert.equal(upstream.length, 0);
});

test('bentuk rute setelah rewrite Vercel, dan cek status', async () => {
  assert.equal((await send(BODY, APP, 'https://tanciku.example/api/ai?route=chat/completions')).status, 200);
  const status = await handleAiRequest(new Request('https://tanciku.example/api/ai/status'), { serverKey: 'rahasia' });
  assert.deepEqual(await status.json(), { ok: true, serverKey: true });
});

test('batas 40 permintaan per menit per alamat', async () => {
  let last;
  for (let i = 0; i < 41; i += 1) last = await send(BODY, { ...APP, 'x-forwarded-for': '9.9.9.9' });
  assert.equal(last.status, 429);
});

test('AI terlalu lama atau tidak terjangkau: galat yang rapi, tanpa membocorkan kunci', async () => {
  reply = () => { throw Object.assign(new Error('x'), { name: 'TimeoutError' }); };
  assert.equal(await code(await send(BODY, APP)), 'upstream_timeout');
  reply = () => new Response(new ReadableStream({ start: (c) => c.error(Object.assign(new Error('x'), { name: 'TimeoutError' })) }));
  assert.equal(await code(await send(BODY, APP)), 'upstream_timeout', 'macet saat isi respons dibaca');
  reply = () => { throw new Error('kunci-server'); };
  const text = await (await send(BODY, APP)).text();
  assert.match(text, /upstream_unreachable/);
  assert.ok(!text.includes('kunci-server'));
});
