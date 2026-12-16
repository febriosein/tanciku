// Ubah hasil AI menjadi draf transaksi yang aman dipakai aplikasi.
// Semua nilai divalidasi ulang — hasil AI tidak pernah langsung dipercaya.
import { normalizeTransaction } from '../utils/sanitize';
import { todayISO } from '../utils/formatDate';
import { EXPENSE_CATEGORY_IDS, INCOME_CATEGORY_IDS, defaultWalletId } from './appContext';

export const MAX_AI_AMOUNT = 1_000_000_000_000; // Rp 1 triliun, sama dengan batas form

/**
 * @returns {{type, amount, category, wallet, date, note} | null}
 */
export const toDraft = (raw, { wallets }) => {
  if (!raw || typeof raw !== 'object') return null;
  const today = todayISO();

  const base = normalizeTransaction({
    id: 'draft',
    type: raw.type || 'expense',
    amount: raw.amount,
    date: raw.date || today,
    category: raw.category,
    note: raw.note,
    wallet: raw.wallet,
  });
  if (!base || base.amount > MAX_AI_AMOUNT) return null;

  const allowed = base.type === 'income' ? INCOME_CATEGORY_IDS : EXPENSE_CATEGORY_IDS;
  const category = allowed.includes(base.category)
    ? base.category
    : base.type === 'income' ? 'other_income' : 'other_expense';

  const wallet = wallets.some((w) => w.id === raw.wallet) ? raw.wallet : defaultWalletId(wallets);
  const date = base.date > today ? today : base.date;

  return {
    type: base.type,
    amount: base.amount,
    category,
    wallet,
    date,
    note: String(base.note || '').slice(0, 100),
  };
};
