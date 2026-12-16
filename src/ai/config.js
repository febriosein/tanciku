// Konfigurasi fitur AI Tanciku (provider: Deploy, API kompatibel OpenAI)
export const AI_MODEL = 'deepseek-ai/deepseek-v4.1-flash-1214';

// Selalu lewat proxy di server sendiri (lihat server/aiProxy.js): Deploy menolak panggilan
// langsung dari browser (CORS) dan API key tidak boleh ada di kode aplikasi.
export const AI_CHAT_URL = '/api/ai/chat/completions';
export const AI_STATUS_URL = '/api/ai/status';

// Kunci API milik pengguna (opsional) — hanya disimpan di perangkat ini
export const AI_KEY_STORAGE = 'tanciku_ai_key';
export const AI_KEY_EVENT = 'tanciku:ai-key';

// Riwayat chat asisten — hanya di perangkat ini
export const AI_CHAT_STORAGE = 'tanciku_ai_chat';
