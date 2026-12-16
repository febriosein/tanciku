// Kalimat bebas (mis. hasil input suara) → satu atau beberapa draf transaksi
import { chatCompletion, parseJsonLoose, AiError } from './client';
import { todayLine, categoriesText, walletsText } from './appContext';
import { toDraft } from './drafts';

const buildPrompt = (wallets) => `Kamu mengubah ucapan/kalimat pengguna menjadi data transaksi untuk aplikasi pencatat keuangan Tanciku.
${todayLine()}
${categoriesText()}
${walletsText(wallets)}

Balas HANYA dengan JSON valid berbentuk:
{"transactions": [{"type": "expense" | "income", "amount": number, "category": string, "wallet": string | null, "date": "YYYY-MM-DD", "note": string}], "unclear": string | null}

Aturan:
- Pahami angka lisan Indonesia: "dua puluh lima ribu" = 25000, "1,5 juta" = 1500000, "25rb"/"25k" = 25000, "cepek" = 100, "goceng" = 5000, "ceban" = 10000.
- Tanggal relatif ("tadi", "kemarin", "senin lalu", "tanggal 3") ubah ke YYYY-MM-DD; tanpa keterangan berarti hari ini.
- wallet: id dompet yang disebut (mis. "pakai gopay"), atau null bila tidak disebut.
- note: ringkas, mis. "Bensin", "Makan siang".
- Satu kalimat bisa berisi beberapa transaksi.
- Bila tidak ada transaksi yang jelas (mis. nominal tidak disebut), kembalikan "transactions": [] dan jelaskan singkat di "unclear".`;

/**
 * @returns {Promise<{ drafts: object[], unclear: string|null }>}
 */
export const parseTransactionsFromText = async (text, { wallets, signal }) => {
  const input = String(text || '').trim();
  if (!input) throw new AiError('Tidak ada kata yang tertangkap. Coba bicara lagi.', 'empty');

  const { message } = await chatCompletion({
    messages: [
      { role: 'system', content: buildPrompt(wallets) },
      { role: 'user', content: input },
    ],
    reasoningEffort: 'none',
    responseFormat: { type: 'json_object' },
    signal,
  });

  const data = parseJsonLoose(message.content);
  const drafts = (Array.isArray(data?.transactions) ? data.transactions : [])
    .map((t) => toDraft(t, { wallets }))
    .filter(Boolean);

  return { drafts, unclear: typeof data?.unclear === 'string' && data.unclear ? data.unclear : null };
};
