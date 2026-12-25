// Transaksi berulang tiap bulan. Tanciku tidak punya server, jadi transaksinya dicatat saat aplikasi
// dibuka; tanggalnya tetap sesuai jadwal walau dibuka terlambat.
//
// Aturan: { id, type, category, amount, note, wallet, day, nextDate }
//   day      = tanggal yang diinginkan (1–31); di bulan yang lebih pendek dipakai hari terakhirnya
//   nextDate = jadwal berikutnya yang belum dicatat
import { CATEGORIES, getCategoryById } from './categories';
import { toAmount } from './sanitize';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const MAX_CATCH_UP = 60; // pengaman: paling banyak 5 tahun yang terlewat
const MAX_AMOUNT = 1_000_000_000_000;

const pad = (n) => String(n).padStart(2, '0');

/** Tanggal jadwal di bulan tertentu (month boleh di luar 0–11, mis. 12 = Januari tahun depan). */
const occurrence = (year, month, day) => {
  const first = new Date(year, month, 1);
  const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return `${first.getFullYear()}-${pad(first.getMonth() + 1)}-${pad(Math.min(day, lastDay))}`;
};

const monthOf = (iso) => [Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1];
const followingMonth = (iso, day) => {
  const [year, month] = monthOf(iso);
  return occurrence(year, month + 1, day);
};

/** Jadwal pertama SETELAH tanggal `after`. */
export const nextOccurrence = (day, after) => {
  const [year, month] = monthOf(after);
  const sameMonth = occurrence(year, month, day);
  return sameMonth > after ? sameMonth : occurrence(year, month + 1, day);
};

/** Tanggalnya diganti: tetap di bulan jadwal semula, supaya bulan yang sudah tercatat tidak dobel. */
export const reschedule = (rule, day, today) => {
  const [year, month] = monthOf(rule.nextDate);
  const moved = occurrence(year, month, day);
  return moved > today ? moved : followingMonth(moved, day);
};

export const normalizeRecurring = (list, today) => {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  return list.flatMap((raw) => {
    if (!raw || typeof raw !== 'object') return [];
    const id = String(raw.id || '');
    const amount = toAmount(raw.amount);
    const day = Math.round(Number(raw.day));
    const type = raw.type === 'income' ? 'income' : raw.type === 'expense' ? 'expense' : null;
    if (!id || seen.has(id) || !type || !(amount > 0) || amount > MAX_AMOUNT || !(day >= 1 && day <= 31)) return [];
    seen.add(id);
    return [{
      id,
      type,
      category: CATEGORIES[type].some((c) => c.id === raw.category) ? raw.category : `other_${type}`,
      amount,
      note: String(raw.note || '').slice(0, 100),
      wallet: String(raw.wallet || 'cash'),
      day,
      nextDate: ISO.test(raw.nextDate || '') ? raw.nextDate : nextOccurrence(day, today),
    }];
  });
};

export const recurringName = (rule) => rule.note || getCategoryById(rule.category).label;

/**
 * Transaksi yang sudah jatuh tempo, dan aturan dengan jadwal yang sudah dimajukan.
 * ID-nya tetap per aturan per bulan, jadi tidak mungkin tercatat dua kali (mis. dari dua tab
 * sekaligus, atau setelah memulihkan cadangan).
 */
export const runRecurring = ({ recurring, transactions, wallets }, today) => {
  if (!recurring.some((r) => r.nextDate <= today)) return { created: [], recurring };
  const existing = new Set(transactions.map((t) => t.id));
  const fallback = (wallets.find((w) => w.isDefault) || wallets[0])?.id || 'cash';
  const created = [];

  const updated = recurring.map((rule) => {
    let { nextDate } = rule;
    for (let i = 0; nextDate <= today && i < MAX_CATCH_UP; i += 1) {
      const id = `rec_${rule.id}_${nextDate.slice(0, 7)}`;
      if (!existing.has(id)) {
        created.push({
          id,
          type: rule.type,
          category: rule.category,
          amount: rule.amount,
          note: rule.note,
          date: nextDate,
          wallet: wallets.some((w) => w.id === rule.wallet) ? rule.wallet : fallback,
        });
      }
      nextDate = followingMonth(nextDate, rule.day);
    }
    if (nextDate <= today) nextDate = nextOccurrence(rule.day, today);
    return nextDate === rule.nextDate ? rule : { ...rule, nextDate };
  });
  return { created, recurring: updated };
};

/** Aturan baru. Mulai dari jadwal berikutnya: yang tanggalnya sudah lewat atau hari ini tidak dicatat mundur. */
export const newRule = ({ type, category, amount, note, wallet, day }, today) => ({
  id: `${Date.now()}${Math.random().toString(36).slice(2, 7)}`,
  type,
  category,
  amount,
  note: note || '',
  wallet,
  day,
  nextDate: nextOccurrence(day, today),
});

/** Transaksi ini dicatat otomatis oleh sebuah aturan? */
export const isRecurringTransaction = (t) => String(t.id).startsWith('rec_');
