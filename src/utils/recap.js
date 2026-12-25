// Rekap satu bulan: total, dibanding bulan sebelumnya, dan hal yang paling menonjol.
import { budgetRows, spentByCategory } from './budget';
import { getCategoryById } from './categories';
import { formatCurrency } from './formatCurrency';
import { parseISODate } from './formatDate';

export const RECAP_KEY = 'tanciku_recap_seen';
const SHOW_UNTIL_DAY = 7; // tampil di Beranda selama minggu pertama bulan baru

export const previousMonthKey = (key) => {
  const [year, month] = key.split('-').map(Number);
  return month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, '0')}`;
};

const totalOf = (list, type) => list.filter((t) => t.type === type).reduce((sum, t) => sum + t.amount, 0);

/** null bila tidak ada transaksi di bulan itu. */
export const monthRecap = (transactions, budgets, key) => {
  const list = transactions.filter((t) => t.date.startsWith(key));
  if (!list.length) return null;
  const beforeKey = previousMonthKey(key);
  const before = transactions.filter((t) => t.date.startsWith(beforeKey));

  const income = totalOf(list, 'income');
  const expense = totalOf(list, 'expense');
  const expenseBefore = totalOf(before, 'expense');

  // Kategori yang naik paling banyak — hanya bila bulan sebelumnya ada datanya untuk dibandingkan
  const spent = spentByCategory(list, key);
  const spentBefore = spentByCategory(before, beforeKey);
  const rise = expenseBefore > 0
    ? Object.entries(spent)
      .map(([category, amount]) => ({ label: getCategoryById(category).label, amount: amount - (spentBefore[category] || 0) }))
      .filter((r) => r.amount > 0)
      .sort((a, b) => b.amount - a.amount)[0] || null
    : null;

  const biggest = list.filter((t) => t.type === 'expense').sort((a, b) => b.amount - a.amount)[0];
  const rows = budgetRows(budgets, transactions, key);
  return {
    key,
    beforeKey,
    income,
    expense,
    net: income - expense,
    // Persen perubahan pengeluaran; null bila tidak bisa dibandingkan
    change: expenseBefore > 0 ? Math.round(((expense - expenseBefore) / expenseBefore) * 100) : null,
    rise,
    biggest: biggest ? { label: biggest.note || getCategoryById(biggest.category).label, amount: biggest.amount } : null,
    hasBudgets: rows.length > 0,
    overBudget: rows.filter((r) => r.level === 'over').map((r) => r.label),
  };
};

/** Bulan yang rekapnya perlu ditampilkan di Beranda hari ini, atau null. */
export const recapDue = (today, seen) => {
  if (Number(today.slice(8, 10)) > SHOW_UNTIL_DAY) return null;
  const key = previousMonthKey(today.slice(0, 7));
  return seen === key ? null : key;
};

/** Bulan-bulan yang sudah selesai di sebuah tahun dan ada transaksinya, dari yang terbaru. */
export const recapMonths = (transactions, year, today) => {
  const current = today.slice(0, 7);
  const keys = new Set(transactions.map((t) => t.date.slice(0, 7)));
  return [...keys].filter((k) => k.startsWith(`${year}-`) && k < current).sort().reverse();
};

const monthName = (key) => parseISODate(`${key}-01`).toLocaleDateString('id-ID', { month: 'long' });

/** Hal-hal yang menonjol, masing-masing satu kalimat: [{ icon, text, tone }]. */
export const recapHighlights = (recap) => {
  const { change, rise, biggest, hasBudgets, overBudget } = recap;
  const out = [];
  if (change !== null) {
    const before = monthName(recap.beforeKey);
    const percent = Math.abs(change).toLocaleString('id-ID');
    if (change > 0) out.push({ icon: 'trending_up', tone: 'bad', text: `Pengeluaran naik ${percent}% dari ${before}` });
    else if (change < 0) out.push({ icon: 'trending_down', tone: 'good', text: `Pengeluaran turun ${percent}% dari ${before}` });
    else out.push({ icon: 'trending_flat', tone: '', text: `Pengeluaran sama seperti ${before}` });
  }
  if (rise) out.push({ icon: 'category', tone: '', text: `${rise.label} naik paling banyak, ${formatCurrency(rise.amount)} lebih` });
  if (biggest) out.push({ icon: 'receipt_long', tone: '', text: `Pengeluaran terbesar ${biggest.label}, ${formatCurrency(biggest.amount)}` });
  if (hasBudgets) {
    out.push(overBudget.length
      ? { icon: 'error', tone: 'bad', text: `Lewat anggaran: ${overBudget.join(', ')}` }
      : { icon: 'check_circle', tone: 'good', text: 'Semua anggaran terjaga' });
  }
  return out;
};
