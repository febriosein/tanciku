// Anggaran bulanan per kategori pengeluaran: { food: 500000, shopping: 300000 }.
// Berlaku sama setiap bulan; terpakainya dihitung dari semua dompet.
import { CATEGORIES } from './categories';
import { formatCurrency } from './formatCurrency';
import { toAmount } from './sanitize';

export const MAX_BUDGET = 1_000_000_000_000; // Rp 1 triliun, sama dengan batas nominal di form
export const NEAR_LIMIT = 0.8; // mulai diperingatkan saat 80% terpakai

const LEVEL_RANK = { ok: 0, near: 1, over: 2 };

// Hanya kategori pengeluaran yang dikenal dengan nominal wajar. Urutan kunci selalu sama,
// supaya data yang isinya sama juga tersimpan sama persis.
export const normalizeBudgets = (raw) => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  CATEGORIES.expense.forEach(({ id }) => {
    const amount = toAmount(raw[id]);
    if (amount > 0 && amount <= MAX_BUDGET) out[id] = amount;
  });
  return out;
};

export const hasBudgets = (budgets) => Object.keys(budgets || {}).length > 0;

const monthKey = (year, month) => `${year}-${String(month + 1).padStart(2, '0')}`;

/** Bulan yang ditampilkan: bulan yang dipilih di filter Beranda, atau bulan ini untuk periode lain. */
export const budgetPeriod = (filter, today) => {
  const [year, month] = filter?.mode === 'month'
    ? [filter.year, filter.month]
    : [Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1];
  const previous = new Date(year, month - 1, 1);
  return {
    year,
    month,
    key: monthKey(year, month),
    previousKey: monthKey(previous.getFullYear(), previous.getMonth()),
  };
};

/** Total pengeluaran per kategori dalam satu bulan ("2026-12"). */
export const spentByCategory = (transactions, key) => {
  const spent = {};
  transactions.forEach((t) => {
    if (t.type === 'expense' && t.date.startsWith(key)) spent[t.category] = (spent[t.category] || 0) + t.amount;
  });
  return spent;
};

/** Status tiap anggaran, dari yang paling banyak terpakai. */
export const budgetRows = (budgets, transactions, key) => {
  const spentMap = spentByCategory(transactions, key);
  return CATEGORIES.expense
    .filter(({ id }) => budgets[id])
    .map(({ id, label, icon, color }) => {
      const limit = budgets[id];
      const spent = spentMap[id] || 0;
      const level = spent > limit ? 'over' : spent >= limit * NEAR_LIMIT ? 'near' : 'ok';
      return { category: id, label, icon, color, limit, spent, remaining: limit - spent, percent: Math.round((spent / limit) * 100), level };
    })
    .sort((a, b) => b.spent / b.limit - a.spent / a.limit);
};

export const budgetTotals = (rows) => {
  const limit = rows.reduce((s, r) => s + r.limit, 0);
  const spent = rows.reduce((s, r) => s + r.spent, 0);
  return { limit, spent, remaining: limit - spent };
};

const ALLOWANCE_STEP = 500;

/**
 * Sisa anggaran dibagi hari yang tersisa di bulan ini (termasuk hari ini), dibulatkan ke bawah.
 * null untuk bulan lain, atau bila sisanya sudah habis.
 */
export const dailyAllowance = (remaining, key, today) => {
  if (remaining <= 0 || !today.startsWith(key)) return null;
  const [year, month, day] = today.split('-').map(Number);
  const lastDay = new Date(year, month, 0).getDate();
  const amount = Math.floor(remaining / (lastDay - day + 1) / ALLOWANCE_STEP) * ALLOWANCE_STEP;
  return amount > 0 ? amount : null;
};

/** Pengeluaran terbesar sebuah kategori dalam satu bulan, dan berapa banyak yang tidak ditampilkan. */
export const largestExpenses = (transactions, category, key, count = 3) => {
  const list = transactions
    .filter((t) => t.type === 'expense' && t.category === category && t.date.startsWith(key))
    .sort((a, b) => b.amount - a.amount);
  return { items: list.slice(0, count), more: Math.max(0, list.length - count) };
};

const alertText = (row) => {
  if (row.level === 'over') return `Anggaran ${row.label} lewat ${formatCurrency(-row.remaining)}`;
  if (row.remaining === 0) return `Anggaran ${row.label} sudah habis`;
  return `Anggaran ${row.label} tinggal ${formatCurrency(row.remaining)}`;
};

/**
 * Peringatan untuk anggaran yang BARU SAJA naik tingkat (hampir habis, atau terlampaui).
 * Anggaran yang sejak tadi sudah hampir habis tidak diperingatkan berulang-ulang. null = tidak ada.
 */
export const budgetAlert = (before, after) => {
  const previous = new Map(before.map((r) => [r.category, LEVEL_RANK[r.level]]));
  const raised = after.filter((r) => LEVEL_RANK[r.level] > (previous.get(r.category) ?? LEVEL_RANK[r.level]));
  if (!raised.length) return null;
  const shown = raised.slice(0, 2).map(alertText);
  if (raised.length > 2) shown.push(`${raised.length - 2} anggaran lain juga hampir habis atau terlampaui`);
  return `${shown.join('. ')}.`;
};
