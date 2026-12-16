// Ubah hasil AI menjadi draf transaksi yang aman dipakai aplikasi.
// Semua nilai divalidasi ulang — hasil AI tidak pernah langsung dipercaya.
import { normalizeTransaction } from '../utils/sanitize';
import { todayISO } from '../utils/formatDate';
import { CATEGORIES } from '../utils/categories';
import { EXPENSE_CATEGORY_IDS, INCOME_CATEGORY_IDS, defaultWalletId } from './appContext';

export const MAX_AI_AMOUNT = 1_000_000_000_000; // Rp 1 triliun, sama dengan batas form
export const MAX_NOTE = 100; // sama dengan batas kolom catatan di form

const norm = (v) => String(v ?? '').trim().toLowerCase();

// Dompet dari AI boleh berupa id ("cash") atau nama ("Utama"). null bila tidak dikenal.
export const resolveWallet = (value, wallets) => {
  const v = norm(value);
  if (!v) return null;
  return (wallets.find((w) => w.id.toLowerCase() === v) || wallets.find((w) => norm(w.label) === v))?.id || null;
};

// Kategori dari AI boleh berupa id ("food") atau nama ("Makanan & Minuman"), sesuai jenisnya.
export const resolveCategory = (value, type) => {
  const v = norm(value);
  if (!v) return null;
  const list = type === 'income' ? CATEGORIES.income : CATEGORIES.expense;
  return (list.find((c) => c.id === v) || list.find((c) => norm(c.label) === v))?.id || null;
};

const pad = (n) => String(n).padStart(2, '0');
const validDate = (y, m, d) => {
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null;
};

// Nama bulan Indonesia & Inggris (cukup 3 huruf awal): "Des", "Desember", "Dec", "Agustus", "Aug"
const MONTH_PREFIXES = [
  ['jan'], ['feb', 'peb'], ['mar'], ['apr'], ['mei', 'may'], ['jun'],
  ['jul'], ['agu', 'ags', 'aug'], ['sep'], ['okt', 'oct'], ['nov', 'nop'], ['des', 'dec'],
];
const monthFromName = (name) => {
  const p = String(name).toLowerCase().slice(0, 3);
  const index = MONTH_PREFIXES.findIndex((list) => list.includes(p));
  return index === -1 ? null : index + 1;
};

// Tanggal dari AI: "2026-12-16", "2026-12-6", "2026/12/16", "2026-12-16T10:00", "16/12/2026",
// "16-12-2026", "16 Des 2026", "16 Desember 2026", "Dec 16, 2026". null bila tidak bisa dibaca.
export const parseLooseDate = (value) => {
  if (typeof value !== 'string') return null;
  const v = value.trim();
  let m = v.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:$|[T\s])/);
  if (m) return validDate(Number(m[1]), Number(m[2]), Number(m[3]));
  m = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) return validDate(Number(m[3]), Number(m[2]), Number(m[1]));
  m = v.match(/^(\d{1,2})\s+([A-Za-z]+)\.?,?\s+(\d{4})$/);
  if (m && monthFromName(m[2])) return validDate(Number(m[3]), monthFromName(m[2]), Number(m[1]));
  m = v.match(/^([A-Za-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})$/);
  if (m && monthFromName(m[1])) return validDate(Number(m[3]), monthFromName(m[1]), Number(m[2]));
  return null;
};

/**
 * @returns {{type, amount, category, wallet, date, note} | null}
 *   null hanya bila nominal/jenis tidak valid. Tanggal yang tidak terbaca → hari ini,
 *   dompet/kategori yang tidak dikenal → bawaan (form & kartu tetap menampilkannya).
 */
export const toDraft = (raw, { wallets }) => {
  if (!raw || typeof raw !== 'object') return null;
  const today = todayISO();

  const base = normalizeTransaction({
    id: 'draft',
    type: raw.type || 'expense',
    amount: raw.amount,
    date: parseLooseDate(raw.date) || today,
    category: raw.category,
    note: raw.note,
    wallet: raw.wallet,
  });
  if (!base || base.amount > MAX_AI_AMOUNT) return null;

  const allowed = base.type === 'income' ? INCOME_CATEGORY_IDS : EXPENSE_CATEGORY_IDS;
  const category = allowed.includes(base.category)
    ? base.category
    : resolveCategory(raw.category, base.type) || (base.type === 'income' ? 'other_income' : 'other_expense');

  const wallet = resolveWallet(raw.wallet, wallets) || defaultWalletId(wallets);
  const date = base.date > today ? today : base.date;

  return {
    type: base.type,
    amount: base.amount,
    category,
    wallet,
    date,
    note: String(base.note || '').slice(0, MAX_NOTE),
  };
};
