// Konteks aplikasi untuk prompt AI: tanggal hari ini, kategori, dan dompet.
// Sengaja TIDAK menyertakan nama pengguna atau daftar transaksi — data transaksi hanya
// dikirim bila asisten memintanya lewat tools.
import { CATEGORIES } from '../utils/categories';
import { todayISO, parseISODate } from '../utils/formatDate';

export const EXPENSE_CATEGORY_IDS = CATEGORIES.expense.map((c) => c.id);
export const INCOME_CATEGORY_IDS = CATEGORIES.income.map((c) => c.id);
export const ALL_CATEGORY_IDS = [...EXPENSE_CATEGORY_IDS, ...INCOME_CATEGORY_IDS];

export const todayLine = () => {
  const today = todayISO();
  const weekday = parseISODate(today).toLocaleDateString('id-ID', { weekday: 'long' });
  return `Hari ini ${weekday}, ${today}.`;
};

export const categoriesText = () =>
  [
    'Kategori pengeluaran: ' + CATEGORIES.expense.map((c) => `${c.id} (${c.label})`).join(', ') + '.',
    'Kategori pemasukan: ' + CATEGORIES.income.map((c) => `${c.id} (${c.label})`).join(', ') + '.',
  ].join('\n');

export const walletsText = (wallets) =>
  'Dompet: ' +
  wallets.map((w) => `${w.id} (${w.label}${w.isDefault ? ', dompet utama' : ''})`).join(', ') +
  '.';

export const defaultWalletId = (wallets) =>
  (wallets.find((w) => w.isDefault) || wallets[0])?.id || 'cash';
