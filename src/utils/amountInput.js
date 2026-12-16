import { toAmount } from './sanitize';

/**
 * Nominal yang DITEMPEL ke kolom jumlah, mis. dari aplikasi bank / e-wallet:
 * "Rp150.000,00", "150,000.00", "Rp 1.500.000,-", "IDR 25.000" → "150000" / "1500000" / "25000".
 * Mengembalikan null untuk teks yang bukan nominal tunggal (mis. hitungan "10000+5000"),
 * supaya tempelan seperti itu diproses seperti biasa.
 */
export const parsePastedAmount = (text) => {
  const value = String(text || '').trim();
  if (!value) return null;
  if (/[+*/×÷xX]/.test(value) || /\d\s*-\s*\d/.test(value)) return null;
  const amount = toAmount(value);
  return Number.isFinite(amount) && amount > 0 ? String(amount) : null;
};
