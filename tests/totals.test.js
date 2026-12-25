// Hitungan uang: ringkasan, saldo dompet, dan pergantian bulan/tahun.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WALLETS, load, openApp, setNow, tx } from './helpers/app.js';

const { matchesPeriod } = await load('/src/utils/period.js');
const { formatRangeLabel } = await load('/src/utils/formatDate.js');

test('ringkasan hanya menghitung bulan ini, saldo menghitung semuanya', () => {
  setNow('2026-12-16T15:00:00');
  const app = openApp({
    wallets: WALLETS,
    transactions: [
      tx('income', 8_500_000, '2026-12-01'),
      tx('expense', 420_000, '2026-12-31'),
      tx('expense', 80_000, '2026-12-01'),
      tx('expense', 999_999, '2026-11-30'),
      tx('income', 5_000_000, '2025-12-10'),
    ],
  });
  const { summary, totalBalance } = app.ctx();
  assert.deepEqual(summary, { income: 8_500_000, expense: 500_000, balance: 8_000_000 });
  assert.equal(totalBalance, 13_500_000 - 1_499_999);
});

test('saldo dompet = saldo awal + pemasukan − pengeluaran, dan jumlahnya sama dengan total', () => {
  setNow('2026-12-16T15:00:00');
  const wallets = [{ ...WALLETS[0], initialBalance: 100_000 }, { ...WALLETS[1], id: 'bca', label: 'BCA', initialBalance: 500_000 }];
  const app = openApp({
    wallets,
    transactions: [tx('income', 50_000, '2026-01-01'), tx('expense', 30_000, '2026-12-02', { wallet: 'bca' }), tx('expense', 10_000, '2026-12-02', { wallet: undefined })],
  });
  const { walletBalances, totalBalance } = app.ctx();
  assert.deepEqual(walletBalances, { cash: 140_000, bca: 470_000 });
  assert.equal(totalBalance, 610_000);
});

test('tambah, ubah, hapus: ringkasan ikut berubah', () => {
  setNow('2026-12-16T15:00:00');
  const app = openApp({ wallets: WALLETS, transactions: [] });
  app.dispatch({ type: 'ADD_TRANSACTION', payload: tx('expense', 25_000, '2026-12-16', { id: 'kopi' }) });
  assert.equal(app.ctx().summary.expense, 25_000);
  app.dispatch({ type: 'UPDATE_TRANSACTION', payload: { id: 'kopi', type: 'income', category: 'gift' } });
  assert.deepEqual(app.ctx().summary, { income: 25_000, expense: 0, balance: 25_000 });
  app.dispatch({ type: 'DELETE_TRANSACTION', payload: 'kopi' });
  assert.deepEqual([app.ctx().summary.balance, app.ctx().totalBalance], [0, 0]);
});

test('menghapus dompet memindahkan transaksinya; hanya saldo awalnya yang hilang', () => {
  setNow('2026-12-16T15:00:00');
  const wallets = [WALLETS[0], { ...WALLETS[1], initialBalance: 200_000 }];
  const app = openApp({ wallets, transactions: [tx('income', 70_000, '2026-12-01', { wallet: 'other_wallet' })] });
  assert.equal(app.ctx().totalBalance, 270_000);
  app.dispatch({ type: 'DELETE_WALLET', payload: 'other_wallet' });
  assert.deepEqual(app.ctx().walletBalances, { cash: 70_000 });
  app.dispatch({ type: 'DELETE_WALLET', payload: 'cash' });
  assert.equal(app.state().wallets.length, 1, 'dompet terakhir tidak boleh terhapus');
});

test('dompet yang dipakai transaksi tetapi tidak ada di daftar dibuat otomatis', () => {
  setNow('2026-12-16T15:00:00');
  const app = openApp({ wallets: WALLETS, transactions: [tx('income', 10_000, '2026-12-01', { wallet: 'gopay' })] });
  assert.equal(app.ctx().walletBalances.gopay, 10_000);
  assert.equal(app.ctx().totalBalance, 10_000);
});

test('ganti tahun: Januari 2027 mulai dari nol, saldo tetap terbawa', () => {
  const data = { wallets: WALLETS, transactions: [tx('income', 1_000_000, '2026-12-31'), tx('expense', 100_000, '2027-01-01')] };
  setNow('2026-12-31T23:59:00');
  assert.deepEqual(openApp(data).ctx().summary, { income: 1_000_000, expense: 0, balance: 1_000_000 });
  setNow('2027-01-01T00:01:00');
  const { summary, totalBalance, filter } = openApp(data).ctx();
  assert.deepEqual([filter.month, filter.year], [0, 2027]);
  assert.deepEqual(summary, { income: 0, expense: 100_000, balance: -100_000 });
  assert.equal(totalBalance, 900_000);
});

test('aplikasi dibiarkan terbuka lewat tengah malam: "bulan ini" ikut maju, pilihan manual tidak', () => {
  setNow('2026-12-31T23:59:00');
  const app = openApp({ wallets: WALLETS });
  const roll = { type: 'ROLL_PERIOD', payload: { prevToday: '2026-12-31', today: '2027-01-01' } };
  app.dispatch(roll);
  assert.deepEqual([app.state().filter.month, app.state().filter.year], [0, 2027]);
  app.dispatch({ type: 'SET_FILTER', payload: { month: 5, year: 2026 } });
  app.dispatch(roll);
  assert.deepEqual([app.state().filter.month, app.state().filter.year], [5, 2026]);
});

test('periode 7 hari, tahun, dan kustom', () => {
  setNow('2027-01-03T08:00:00');
  const today = '2027-01-03';
  const inside = (filter, date) => matchesPeriod(date, filter, today);
  assert.deepEqual(['2026-12-28', '2026-12-27', '2027-01-03'].map((d) => inside({ mode: '7days' }, d)), [true, false, true]);
  assert.deepEqual(['2026-12-31', '2027-01-01'].map((d) => inside({ mode: 'year', year: 2026 }, d)), [true, false]);
  assert.deepEqual(['2020-01-01', '2026-12-10', '2026-12-11'].map((d) => inside({ mode: 'custom', startDate: '', endDate: '2026-12-10' }, d)), [true, true, false]);
});

test('label rentang tanggal', () => {
  setNow('2026-12-16T15:00:00');
  assert.equal(formatRangeLabel('2026-12-03', '2026-12-16'), '3 Des – 16 Des');
  assert.equal(formatRangeLabel('2025-12-16', '2026-12-16'), '16 Des 2025 – 16 Des 2026');
  assert.equal(formatRangeLabel('', '2026-12-16'), 'Sampai 16 Des 2026');
  assert.equal(formatRangeLabel('2026-01-01', ''), 'Sejak 1 Jan 2026');
});
