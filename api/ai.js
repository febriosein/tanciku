// Fungsi Vercel (runtime Node.js) untuk proxy AI di produksi.
// vercel.json meneruskan /api/ai/status dan /api/ai/chat/completions ke fungsi ini.
//
// Environment variable di Vercel (Project → Settings → Environment Variables):
//   DEPLOY_API_KEY — opsional. Bila diisi, semua pengunjung situs bisa memakai AI dengan kunci ini
//                    (biaya ditanggung pemilik kunci). Bila kosong, setiap pengguna memasukkan
//                    API key-nya sendiri di Pengaturan → Asisten AI.
import { handleAiRequest } from '../server/aiProxy.js';

export default {
  fetch(request) {
    return handleAiRequest(request, { serverKey: process.env.DEPLOY_API_KEY });
  },
};
