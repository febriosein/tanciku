// Foto struk / bukti transaksi → draf transaksi
import { chatCompletion, parseJsonLoose, AiError } from './client';
import { compressImage } from './image';
import { todayLine, categoriesText, walletsText } from './appContext';
import { toDraft } from './drafts';

const buildPrompt = (wallets) => `Kamu membaca foto struk atau bukti transaksi (struk belanja, nota, bukti transfer, tagihan, slip gaji) untuk aplikasi pencatat keuangan Tanciku.
${todayLine()}
${categoriesText()}
${walletsText(wallets)}

Balas HANYA dengan JSON valid berbentuk:
{"is_receipt": boolean, "type": "expense" | "income", "amount": number, "date": "YYYY-MM-DD" | null, "merchant": string | null, "category": string, "wallet": string | null, "note": string, "confidence": "high" | "medium" | "low"}

Aturan:
- amount = total akhir yang benar-benar dibayar/diterima (setelah pajak, diskon, ongkir), bilangan bulat rupiah tanpa titik.
- type "income" hanya bila dokumen menunjukkan uang MASUK ke pengguna (bukti transfer masuk, slip gaji). Selain itu "expense".
- category: satu id dari daftar kategori yang sesuai dengan type.
- wallet: id dompet yang paling cocok dengan metode pembayaran di struk (mis. GOPAY → dompet GoPay, tunai → dompet tunai/utama), atau null bila tidak jelas.
- date: tanggal di struk; null bila tidak ada.
- note: ringkas, maksimal 60 karakter, mis. "Kopi Senja – 2 Es Kopi Susu, Croissant".
- confidence: seberapa yakin kamu dengan nominal & tanggal.
- Bila gambar bukan struk/bukti transaksi atau totalnya tidak terbaca: is_receipt=false.`;

/**
 * @returns {Promise<{ draft: object, merchant: string|null, confidence: string }>}
 */
export const scanReceipt = async (file, { wallets, signal }) => {
  const { dataUrl } = await compressImage(file);

  const { message } = await chatCompletion({
    messages: [
      { role: 'system', content: buildPrompt(wallets) },
      {
        role: 'user',
        content: [
          { type: 'text', text: 'Baca struk ini.' },
          { type: 'image_url', image_url: { url: dataUrl } },
        ],
      },
    ],
    reasoningEffort: 'none',
    responseFormat: { type: 'json_object' },
    signal,
    timeoutMs: 60_000, // proxy berhenti di 55 dtk dan mengirim galat yang jelas
  });

  const data = parseJsonLoose(message.content);
  if (!data || data.is_receipt === false) {
    throw new AiError('Foto ini tidak terbaca sebagai struk. Coba foto lebih dekat dan terang.', 'not_receipt');
  }

  const draft = toDraft(data, { wallets });
  if (!draft) {
    throw new AiError('Total transaksi tidak ditemukan di foto. Coba foto ulang.', 'no_amount');
  }

  return {
    draft,
    merchant: typeof data.merchant === 'string' ? data.merchant : null,
    confidence: ['high', 'medium', 'low'].includes(data.confidence) ? data.confidence : 'medium',
  };
};
