// Klien AI: memanggil proxy /api/ai dan menerjemahkan error ke pesan yang jelas.
import { AI_MODEL, AI_CHAT_URL, AI_STATUS_URL, AI_KEY_STORAGE, AI_KEY_EVENT } from './config';

export class AiError extends Error {
  constructor(message, code = 'unknown') {
    super(message);
    this.name = 'AiError';
    this.code = code;
  }
}

// ---- Kunci API di perangkat ----
// Kunci yang disalin dari dasbor/chat kadang membawa spasi, tanda kutip, atau karakter tak
// terlihat (mis. U+200B). Browser menolak header seperti itu dengan galat "jaringan",
// jadi dibersihkan dulu, lalu hanya karakter ASCII yang tampak yang diterima.
export const normalizeKey = (key) =>
  String(key || '')
    .replace(/[\s​-‍⁠﻿]/g, '')
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, '');

export const isValidKey = (key) => /^[\x21-\x7E]{8,}$/.test(key);

export const getStoredKey = () => {
  try {
    return localStorage.getItem(AI_KEY_STORAGE) || '';
  } catch {
    return '';
  }
};

export const setStoredKey = (key) => {
  const value = normalizeKey(key);
  try {
    if (value) localStorage.setItem(AI_KEY_STORAGE, value);
    else localStorage.removeItem(AI_KEY_STORAGE);
  } catch {
    // penyimpanan penuh / diblokir — abaikan
  }
  window.dispatchEvent(new Event(AI_KEY_EVENT));
};

// ---- Status proxy ----
export const fetchAiStatus = async () => {
  try {
    const res = await fetch(AI_STATUS_URL, { cache: 'no-store' });
    const isJson = (res.headers.get('content-type') || '').includes('application/json');
    if (!res.ok || !isJson) return { proxy: false, serverKey: false };
    const data = await res.json();
    return { proxy: true, serverKey: Boolean(data?.serverKey) };
  } catch {
    return { proxy: false, serverKey: false };
  }
};

const errorFromResponse = (status, data, { deviceKey = false } = {}) => {
  const code = data?.error?.code;
  if (code === 'no_key') return new AiError('API key AI belum diatur. Buka Pengaturan → Asisten AI.', 'no_key');
  if (code === 'forbidden') return new AiError('Akses AI ditolak untuk alamat ini.', 'forbidden');
  if (code === 'too_large' || status === 413) return new AiError('Gambar terlalu besar. Coba foto dengan resolusi lebih kecil.', 'too_large');
  if (code === 'upstream_timeout' || status === 504) return new AiError('AI terlalu lama merespons. Coba lagi.', 'timeout');
  if (code === 'upstream_unreachable' || status === 502) return new AiError('Server AI tidak dapat dihubungi. Coba lagi nanti.', 'unreachable');
  if (status === 401) {
    return deviceKey
      ? new AiError('API key tidak valid atau sudah kedaluwarsa. Periksa di Pengaturan → Asisten AI.', 'unauthorized')
      : new AiError('API key server ditolak oleh Deploy. Periksa DEPLOY_API_KEY di pengaturan hosting, atau simpan API key sendiri di Pengaturan → Asisten AI.', 'unauthorized');
  }
  if (status === 405) return new AiError('Saldo akun Deploy habis. Isi ulang saldo untuk memakai AI.', 'no_balance');
  if (status === 429) return new AiError('Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.', 'rate_limited');
  if (status === 404) return new AiError('Layanan AI belum tersedia di server ini.', 'no_proxy');
  return new AiError(`AI gagal memproses permintaan (kode ${status}).`, 'http_error');
};

/**
 * Panggil chat completion. Mengembalikan { message, usage }.
 * @param {object} opts
 * @param {Array} opts.messages - pesan format OpenAI
 * @param {Array} [opts.tools] - definisi tools
 * @param {'none'|'low'|'high'|'max'} [opts.reasoningEffort]
 * @param {object} [opts.responseFormat] - mis. { type: 'json_object' }
 * @param {AbortSignal} [opts.signal]
 */
export const chatCompletion = async ({
  messages,
  tools,
  toolChoice = 'auto',
  reasoningEffort = 'low',
  responseFormat,
  maxTokens,
  temperature,
  signal,
  timeoutMs = 60_000,
}) => {
  // Sinyal yang sudah dibatalkan sebelum dipanggil tidak memicu event 'abort' lagi,
  // jadi diperiksa langsung — permintaan yang dibatalkan tidak boleh tetap terkirim
  const aborted = () => new AiError('Dibatalkan.', 'aborted');
  if (signal?.aborted) throw aborted();

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new AiError('Tidak ada koneksi internet. Fitur AI membutuhkan internet.', 'offline');
  }

  const key = getStoredKey();
  if (key && !isValidKey(key)) {
    throw new AiError('API key di perangkat ini berisi karakter yang tidak valid. Hapus lalu simpan ulang di Pengaturan → Asisten AI.', 'bad_key');
  }

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);

  const body = {
    model: AI_MODEL,
    messages,
    reasoning_effort: reasoningEffort,
    ...(tools?.length ? { tools, tool_choice: toolChoice } : {}),
    ...(responseFormat ? { response_format: responseFormat } : {}),
    ...(maxTokens ? { max_completion_tokens: maxTokens } : {}),
    ...(temperature !== undefined ? { temperature } : {}),
  };

  let res;
  try {
    res = await fetch(AI_CHAT_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(key ? { Authorization: `Bearer ${key}` } : {}),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
    if (signal?.aborted) throw aborted();
    if (timedOut) throw new AiError('AI terlalu lama merespons. Coba lagi.', 'timeout');
    throw new AiError('Tidak dapat terhubung ke server AI. Periksa koneksi internet.', 'network');
  }

  // Isi respons dibaca masih di bawah batas waktu & tombol Stop
  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  let data = null;
  try {
    data = isJson ? await res.json().catch(() => null) : null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
  if (signal?.aborted) throw aborted();
  if (timedOut) throw new AiError('AI terlalu lama merespons. Coba lagi.', 'timeout');
  if (!res.ok) throw errorFromResponse(res.status, data, { deviceKey: Boolean(key) });
  // Hosting tanpa proxy biasanya mengembalikan index.html (200) untuk /api/ai
  if (!isJson) throw new AiError('Layanan AI belum tersedia di server ini.', 'no_proxy');

  const message = data?.choices?.[0]?.message;
  if (!message) throw new AiError('Respons AI tidak valid. Coba lagi.', 'bad_response');
  return { message, usage: data.usage };
};

// Ambil objek JSON dari teks AI (toleran terhadap ```json ... ``` atau teks tambahan)
export const parseJsonLoose = (text) => {
  if (!text) return null;
  const cleaned = String(text).replace(/```(?:json)?/gi, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start === -1 || end <= start) return null;
    try {
      return JSON.parse(cleaned.slice(start, end + 1));
    } catch {
      return null;
    }
  }
};
