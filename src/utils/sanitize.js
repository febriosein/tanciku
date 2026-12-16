// Pembersih & validator data Tanciku.
// Dipakai saat memuat dari localStorage dan saat impor cadangan JSON,
// supaya satu data rusak tidak bisa membuat aplikasi crash.
import { DEFAULT_WALLETS, WALLET_PRESETS } from './wallets';

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})/;
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// "50.000", "Rp 50000", 50000 → 50000. Nominal selalu positif & bulat.
const toAmount = (value) => {
  if (typeof value === 'number') return Number.isFinite(value) ? Math.round(Math.abs(value)) : NaN;
  if (typeof value === 'string') {
    const digits = value.replace(/[^\d]/g, '');
    return digits ? Number(digits) : NaN;
  }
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

export const normalizeTransaction = (raw) => {
  if (!isObject(raw)) return null;

  const amount = toAmount(raw.amount);
  const date = toISODate(raw.date);
  const type = toType(raw.type);
  if (!(amount > 0) || amount > MAX_AMOUNT || !date || !type) return null;
  const category = typeof raw.category === 'string' && raw.category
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

// Kembalikan { items, skipped }. ID kosong/duplikat diberi ID baru.
export const normalizeTransactions = (list) => {
  if (!Array.isArray(list)) return { items: [], skipped: 0 };
  const seen = new Set();
  const items = [];
  let skipped = 0;

  list.forEach((raw, index) => {
    const t = normalizeTransaction(raw);
    if (!t) {
      skipped += 1;
      return;
    }
    let id = t.id || `tx_${Date.now()}_${index}`;
    while (seen.has(id)) id = `${id}_${index}`;
    seen.add(id);
    items.push({ ...t, id });
  });

  return { items, skipped };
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
