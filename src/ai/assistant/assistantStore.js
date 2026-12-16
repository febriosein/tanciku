// Konteks & utilitas penyimpanan percakapan asisten
import { createContext, useContext } from 'react';
import { AI_CHAT_STORAGE } from '../config';

export const AssistantContext = createContext(null);

export const useAssistant = () => {
  const ctx = useContext(AssistantContext);
  if (!ctx) throw new Error('useAssistant must be used within AssistantProvider');
  return ctx;
};

const MAX_ITEMS = 80;
const MAX_API_MESSAGES = 40;

export const newItemId = () => `m_${Date.now()}${Math.random().toString(36).slice(2, 6)}`;

export const toolMessage = (toolCallId, result) => ({
  role: 'tool',
  tool_call_id: toolCallId,
  content: JSON.stringify(result),
});

export const SENT_PHOTO_NOTE = '[Foto struk terlampir dan sudah dibaca sebelumnya]';
// Foto yang belum sempat diproses AI (mis. gagal/dihentikan lalu aplikasi ditutup) tidak disimpan
export const UNSENT_PHOTO_NOTE = '[Foto struk tidak sempat terkirim ke AI — minta pengguna mengirim ulang fotonya]';

// Foto hanya dikirim sekali; di riwayat diganti catatan teks agar ringan & hemat token
export const stripImages = (api, note = SENT_PHOTO_NOTE) =>
  api.map((m) => {
    if (m.role !== 'user' || !Array.isArray(m.content)) return m;
    const text = m.content.filter((p) => p.type === 'text').map((p) => p.text).join('\n');
    const hadImage = m.content.some((p) => p.type === 'image_url');
    return { role: 'user', content: hadImage ? `${text}\n${note}` : text };
  });

// Pastikan riwayat selalu valid untuk API: setiap tool_call punya tepat satu hasil, dan tidak ada
// hasil tool "yatim" (tanpa tool_call di pesan asisten tepat sebelumnya) atau ganda
export const repairApi = (api) => {
  const out = [];
  for (let i = 0; i < api.length; i += 1) {
    const m = api[i];
    if (m.role === 'tool') continue; // yatim: tidak didahului pesan asisten dengan tool_calls
    out.push(m);
    if (m.role === 'assistant' && Array.isArray(m.tool_calls) && m.tool_calls.length) {
      const ids = new Set(m.tool_calls.map((tc) => tc.id));
      const answered = new Set();
      let j = i + 1;
      while (j < api.length && api[j].role === 'tool') {
        const id = api[j].tool_call_id;
        if (ids.has(id) && !answered.has(id)) {
          answered.add(id);
          out.push(api[j]);
        }
        j += 1;
      }
      m.tool_calls.forEach((tc) => {
        if (!answered.has(tc.id)) out.push(toolMessage(tc.id, { ok: false, error: 'Aksi kedaluwarsa (tidak dikonfirmasi).' }));
      });
      i = j - 1;
    }
  }
  return out;
};

// Potong riwayat lama di batas pesan pengguna. Bila jendela terakhir tidak memuat pesan
// pengguna sama sekali (rantai tool yang panjang), potong di pesan pengguna terakhir
// sebelumnya — riwayat tidak pernah dikosongkan.
export const trimApi = (api) => {
  if (api.length <= MAX_API_MESSAGES) return api;
  const start = api.length - MAX_API_MESSAGES;
  for (let i = start; i < api.length; i += 1) {
    if (api[i].role === 'user') return api.slice(i);
  }
  for (let i = start - 1; i >= 0; i -= 1) {
    if (api[i].role === 'user') return api.slice(i);
  }
  return api;
};

export const loadChat = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(AI_CHAT_STORAGE) || 'null');
    if (!raw || !Array.isArray(raw.items) || !Array.isArray(raw.api)) return { items: [], api: [] };
    const items = raw.items.map((it) => (it.role === 'action' && it.status === 'pending' ? { ...it, status: 'expired' } : it));
    return { items, api: repairApi(raw.api) };
  } catch {
    return { items: [], api: [] };
  }
};

export const saveChat = (items, api) => {
  const data = { v: 1, items: items.slice(-MAX_ITEMS), api: trimApi(stripImages(api, UNSENT_PHOTO_NOTE)) };
  try {
    localStorage.setItem(AI_CHAT_STORAGE, JSON.stringify(data));
  } catch {
    // Penyimpanan penuh: buang thumbnail foto lalu coba lagi
    try {
      data.items = data.items.map(({ thumb, ...rest }) => rest); // eslint-disable-line no-unused-vars
      localStorage.setItem(AI_CHAT_STORAGE, JSON.stringify(data));
    } catch {
      // abaikan
    }
  }
};

export const clearChat = () => {
  try {
    localStorage.removeItem(AI_CHAT_STORAGE);
  } catch {
    // abaikan
  }
};
