// Target tabungan: { id, label, target, deadline, entries: [{ id, amount, date }] }.
// Hanya mencatat kemajuan — uangnya tetap di dompet, jadi saldo tidak berubah.
// amount negatif = uang yang diambil kembali.
import { formatCurrency } from './formatCurrency';
import { toAmount } from './sanitize';

export const MAX_GOAL = 1_000_000_000_000;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const DAYS_PER_MONTH = 30.44;
const MAX_ESTIMATE_MONTHS = 120; // lebih dari 10 tahun: perkiraannya tidak berguna lagi

const toDate = (iso) => new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));

export const normalizeGoals = (list) => {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  return list.flatMap((raw) => {
    if (!raw || typeof raw !== 'object') return [];
    const id = String(raw.id || '');
    const label = String(raw.label || '').trim().slice(0, 40);
    const target = toAmount(raw.target);
    if (!id || seen.has(id) || !label || !(target > 0) || target > MAX_GOAL) return [];
    seen.add(id);
    const entries = (Array.isArray(raw.entries) ? raw.entries : []).flatMap((e, i) => {
      const amount = Math.round(Number(e?.amount));
      if (!Number.isFinite(amount) || amount === 0 || !ISO.test(e?.date || '')) return [];
      return [{ id: String(e.id || `${id}_${i}`), amount, date: e.date }];
    });
    return [{ id, label, target, deadline: ISO.test(raw.deadline || '') ? raw.deadline : null, entries }];
  });
};

export const savedOf = (goal) => Math.max(0, goal.entries.reduce((sum, e) => sum + e.amount, 0));

const addMonths = (iso, count) => {
  const d = toDate(iso);
  const moved = new Date(d.getFullYear(), d.getMonth() + count, 1);
  return { year: moved.getFullYear(), month: moved.getMonth() };
};

/**
 * Kemajuan sebuah target:
 *   perMonth   = yang perlu ditabung tiap bulan supaya sampai pada tenggatnya (bila ada tenggat)
 *   pace, eta  = rata-rata menabung per bulan sejauh ini, dan perkiraan bulan tercapainya
 */
export const goalProgress = (goal, today) => {
  const saved = savedOf(goal);
  const remaining = Math.max(0, goal.target - saved);
  const result = {
    saved,
    remaining,
    percent: Math.min(100, Math.floor((saved / goal.target) * 100)),
    done: remaining === 0,
    late: false,
    perMonth: null,
    pace: null,
    eta: null,
  };
  if (result.done) return result;

  if (goal.deadline) {
    if (goal.deadline < today) return { ...result, late: true };
    const days = (toDate(goal.deadline) - toDate(today)) / 86_400_000;
    const exact = remaining / Math.max(1, days / DAYS_PER_MONTH);
    return { ...result, perMonth: Math.min(remaining, Math.ceil(exact / 1000) * 1000) };
  }

  if (saved > 0) {
    const first = goal.entries.reduce((min, e) => (e.date < min ? e.date : min), today);
    const months = Math.max(1, (toDate(today) - toDate(first)) / 86_400_000 / DAYS_PER_MONTH);
    const pace = Math.round(saved / months);
    // Panjang bulan berbeda-beda: selisih beberapa hari tidak dihitung sebagai sebulan tambahan
    const left = Math.max(1, Math.ceil(remaining / pace - 0.1));
    if (pace > 0 && left <= MAX_ESTIMATE_MONTHS) return { ...result, pace, eta: addMonths(today, left) };
  }
  return result;
};

export const createGoalId = (prefix = 'g') => `${prefix}${Date.now()}${Math.random().toString(36).slice(2, 7)}`;

/** Satu kalimat tentang apa yang perlu dilakukan untuk mencapai target. `money` = pemformat nominal. */
export const goalHint = (goal, progress, money = formatCurrency) => {
  const { done, late, remaining, perMonth, eta, saved } = progress;
  if (done) return 'Tercapai';
  if (late) return `Lewat tenggat, kurang ${money(remaining)}`;
  if (perMonth !== null) {
    return perMonth < remaining
      ? `${money(perMonth)} per bulan sampai ${monthYear(toDate(goal.deadline))}`
      : `Kurang ${money(remaining)} sampai ${toDate(goal.deadline).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}`;
  }
  if (eta) return `Perkiraan tercapai ${monthYear(new Date(eta.year, eta.month, 1))}`;
  return saved > 0 ? `Kurang ${money(remaining)}` : 'Belum ada tabungan';
};

const monthYear = (date) => date.toLocaleDateString('id-ID', { month: 'short', year: 'numeric' });
