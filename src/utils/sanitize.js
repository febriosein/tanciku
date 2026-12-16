// Pembersih & validator data Tanciku.
// Dipakai saat memuat dari localStorage dan saat impor cadangan JSON,
// supaya satu data rusak tidak bisa membuat aplikasi crash.
import { DEFAULT_WALLETS, WALLET_PRESETS } from './wallets';
import { CATEGORIES } from './categories';

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})/;
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// Nominal dari teks, format Indonesia maupun Inggris. Nominal selalu positif & bulat.
//   "50.000" / "Rp 50.000" / "50,000" → 50000      "Rp 45.500,00" / "25000.00" → 45500 / 25000
//   "12,5" → 13 (desimal dibulatkan)               "1,5 juta" → 1500000, "25rb" / "25k" → 25000
const parseAmountText = (input) => {
  let v = input.trim().toLowerCase().replace(/^-|^\+/, '').replace(/rp\.?|idr/g, '').replace(/\s+/g, '');
  let multiplier = 1;
  const suffix = v.match(/(juta|jt|ribu|rb|k)$/);
  if (suffix) {
    multiplier = suffix[1] === 'juta' || suffix[1] === 'jt' ? 1_000_000 : 1_000;
    v = v.slice(0, -suffix[1].length);
  }
  v = v.replace(/^-|,-$|\.-$/g, '');

  let num;
  if (/^\d+(\.\d+)?e[+-]?\d+$/.test(v)) num = Number(v); // 2.5e4
  else if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(v)) num = Number(v.replace(/\./g, '').replace(',', '.')); // 1.234.567,89
  else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(v)) num = Number(v.replace(/,/g, '')); // 1,234,567.89
  else if (/^\d+,\d+$/.test(v)) num = Number(v.replace(',', '.')); // 12,5
  else if (/^\d+(\.\d+)?$/.test(v)) num = Number(v); // 25000.00
  else {
    const digits = v.replace(/[^\d]/g, ''); // format lain: ambil angkanya saja (cara lama)
    num = digits ? Number(digits) : NaN;
  }
  return Number.isFinite(num) ? Math.round(num * multiplier) : NaN;
};

export const toAmount = (value) => {
  if (typeof value === 'number') return Number.isFinite(value) ? Math.round(Math.abs(value)) : NaN;
  if (typeof value === 'string') return parseAmountText(value);
  return NaN;
};

// Terima 'YYYY-MM-DD' atau ISO lengkap, kembalikan 'YYYY-MM-DD' yang valid.
const toISODate = (value) => {
  if (typeof value !== 'string') return null;
  const m = value.match(ISO_DATE);
  if (!m) return null;
  const [, y, mo, d] = m.map(Number);
  const date = new Date(y, mo - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
};

const toText = (value, max = 200) => {
  if (value === null || value === undefined) return '';
  return String(value).slice(0, max);
};

// Nominal maksimum yang diterima (Rp 1 kuadriliun) — jauh di atas kebutuhan nyata,
// tetapi masih di bawah batas presisi angka JavaScript
export const MAX_AMOUNT = 1_000_000_000_000_000;

// Jenis transaksi dari file impor: tidak peduli huruf besar/kecil, terima istilah Indonesia.
// Jenis yang tidak dikenal (mis. "transfer") ditolak, BUKAN dianggap pengeluaran.
const TYPE_ALIASES = {
  income: ['income', 'pemasukan', 'masuk', 'in', 'credit', 'kredit'],
  expense: ['expense', 'pengeluaran', 'keluar', 'out', 'debit'],
};
const toType = (value) => {
  const v = String(value ?? '').trim().toLowerCase();
  if (TYPE_ALIASES.income.includes(v)) return 'income';
  if (TYPE_ALIASES.expense.includes(v)) return 'expense';
  return null;
};

const pad2 = (n) => String(n).padStart(2, '0');
const localISO = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

// ID buatan Tanciku memuat waktu pembuatannya (mis. "1797419941767t4dyz", "ai_1797…", "tx_1797…").
// Dipakai untuk menebak tanggal transaksi lama yang tanggalnya kosong/rusak.
const dateFromId = (id) => {
  const m = String(id ?? '').match(/(\d{13})/);
  if (!m) return null;
  const d = new Date(Number(m[1]));
  if (Number.isNaN(d.getTime()) || d.getFullYear() < 2000 || d.getTime() > Date.now() + 86_400_000) return null;
  return localISO(d);
};

// Kategori yang tidak dikenal (mis. dari impor) diperlakukan sama persis dengan "Lainnya":
// tampil, terfilter, dan terhitung di statistik sebagai satu kategori yang sama
const EXPENSE_CATEGORY_IDS = new Set(CATEGORIES.expense.map((c) => c.id));
const INCOME_CATEGORY_IDS = new Set(CATEGORIES.income.map((c) => c.id));

/**
 * @param {object} [opts]
 * @param {boolean} [opts.repair] - saat memuat data milik pengguna sendiri: tanggal kosong/rusak
 *   diperbaiki (dari waktu pembuatan di ID, atau hari ini) alih-alih membuang transaksinya
 */
export const normalizeTransaction = (raw, { repair = false } = {}) => {
  if (!isObject(raw)) return null;

  const amount = toAmount(raw.amount);
  let date = toISODate(raw.date);
  if (!date && repair) date = dateFromId(raw.id) || localISO(new Date());
  const type = toType(raw.type);
  if (!(amount > 0) || amount > MAX_AMOUNT || !date || !type) return null;
  const known = type === 'income' ? INCOME_CATEGORY_IDS : EXPENSE_CATEGORY_IDS;
  const category = typeof raw.category === 'string' && known.has(raw.category)
    ? raw.category
    : (type === 'income' ? 'other_income' : 'other_expense');

  return {
    id: raw.id !== undefined && raw.id !== null && raw.id !== '' ? String(raw.id) : '',
    type,
    category,
    amount,
    date,
    note: toText(raw.note),
    wallet: typeof raw.wallet === 'string' && raw.wallet ? raw.wallet : 'cash',
  };
};

// Kembalikan { items, skipped, rejected, repaired }. ID kosong/duplikat diberi ID baru.
// rejected = data mentah yang ditolak (untuk disimpan terpisah, bukan dibuang).
export const normalizeTransactions = (list, { repair = false } = {}) => {
  if (!Array.isArray(list)) return { items: [], skipped: 0, rejected: [], repaired: 0 };
  const seen = new Set();
  const items = [];
  const rejected = [];
  let skipped = 0;
  let repaired = 0;

  list.forEach((raw, index) => {
    const t = normalizeTransaction(raw, { repair });
    if (!t) {
      skipped += 1;
      rejected.push(raw);
      return;
    }
    if (repair && !toISODate(raw.date)) repaired += 1;
    let id = t.id || `tx_${Date.now()}_${index}`;
    while (seen.has(id)) id = `${id}_${index}`;
    seen.add(id);
    items.push({ ...t, id });
  });

  return { items, skipped, rejected, repaired };
};

export const normalizeWallets = (list) => {
  if (!Array.isArray(list)) return DEFAULT_WALLETS;
  const seen = new Set();
  const wallets = list
    .filter((w) => isObject(w) && typeof w.id === 'string' && w.id && !seen.has(w.id) && seen.add(w.id))
    .map((w) => ({
      ...w,
      label: toText(w.label, 40) || 'Dompet',
      icon: typeof w.icon === 'string' && w.icon ? w.icon : 'account_balance_wallet',
      color: typeof w.color === 'string' && w.color ? w.color : '#64748B',
      initialBalance: Number.isFinite(Number(w.initialBalance)) ? Number(w.initialBalance) : 0,
    }));
  return wallets.length > 0 ? wallets : DEFAULT_WALLETS;
};

// Buat dompet untuk setiap ID dompet di transaksi yang belum ada di daftar dompet.
// Mengembalikan array yang sama bila tidak ada yang kurang (aman untuk perbandingan referensi).
const prettyLabel = (id) =>
  String(id).replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/\b\w/g, (c) => c.toUpperCase()) || 'Dompet';

export const ensureWalletsForTransactions = (wallets, transactions) => {
  const known = new Set(wallets.map((w) => w.id));
  const missing = [];
  transactions.forEach((t) => {
    const id = t.wallet || 'cash';
    if (!known.has(id)) {
      known.add(id);
      const preset = WALLET_PRESETS.find((w) => w.id === id);
      missing.push(preset
        ? { ...preset, isDefault: false, initialBalance: 0 }
        : { id, label: prettyLabel(id), icon: 'account_balance_wallet', color: '#64748B', initialBalance: 0 });
    }
  });
  return missing.length ? [...wallets, ...missing] : wallets;
};

export const normalizeProfile = (raw) => ({
  currency: 'IDR',
  ...(isObject(raw) ? raw : {}),
  name: isObject(raw) ? toText(raw.name, 30) : '',
});
