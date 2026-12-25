// Anggaran: status, jatah harian, dan peringatan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WALLETS, load, openApp, plain, setNow, tx } from './helpers/app.js';

const B = await load('/src/utils/budget.js');
const spend = (category, amount, date = '2026-12-01', extra = {}) => tx('expense', amount, date, { category, ...extra });
const rowsFor = (spent, budgets = { food: 100_000 }) =>
  B.budgetRows(budgets, Object.entries(spent).map(([category, amount]) => spend(category, amount)), '2026-12');

test('hanya kategori pengeluaran dengan nominal wajar yang disimpan', () => {
  assert.deepEqual(B.normalizeBudgets({ shopping: '500.000', food: 300000, salary: 9, asing: 5, health: 0, education: 2e12 }), { food: 300000, shopping: 500000 });
  assert.deepEqual([null, [], 'x'].map(B.normalizeBudgets), [{}, {}, {}]);
});

test('terpakai dihitung dari bulan itu saja, semua dompet, tanpa pemasukan', () => {
  const list = [
    spend('food', 250_000, '2026-12-03'), spend('food', 30_000, '2026-12-31', { wallet: 'bca' }),
    spend('food', 999_999, '2026-11-30'), spend('food', 999_999, '2027-01-01'), tx('income', 5_000_000, '2026-12-01', { category: 'food' }),
    spend('shopping', 450_000, '2026-12-10'),
  ];
  const rows = B.budgetRows({ food: 300_000, shopping: 400_000, health: 50_000 }, list, '2026-12');
  assert.deepEqual(rows.map((r) => [r.category, r.spent, r.remaining, r.level]), [
    ['shopping', 450_000, -50_000, 'over'], ['food', 280_000, 20_000, 'near'], ['health', 0, 50_000, 'ok'],
  ]);
  assert.deepEqual(B.budgetTotals(rows), { limit: 750_000, spent: 730_000, remaining: 20_000 });
});

test('batas tingkat: tepat 80% hampir habis, tepat 100% belum lewat', () => {
  assert.deepEqual([79_999, 80_000, 100_000, 100_001].map((s) => rowsFor({ food: s })[0].level), ['ok', 'near', 'near', 'over']);
});

test('jatah per hari termasuk hari ini, dibulatkan ke bawah', () => {
  assert.equal(B.dailyAllowance(63_000, '2026-12', '2026-12-26'), 10_500);
  assert.equal(B.dailyAllowance(9_000, '2026-12', '2026-12-31'), 9_000);
  assert.equal(B.dailyAllowance(28_000, '2027-02', '2027-02-01'), 1_000);
  assert.deepEqual([['2026-11', 9_000], ['2026-12', -1], ['2026-12', 400]].map(([key, left]) => B.dailyAllowance(left, key, '2026-12-31')), [null, null, null]);
});

test('bulan yang ditampilkan, dan "bulan lalu" di bulan Januari', () => {
  assert.equal(B.budgetPeriod({ mode: 'month', year: 2026, month: 10 }, '2026-12-25').key, '2026-11');
  assert.equal(B.budgetPeriod({ mode: '7days' }, '2026-12-25').key, '2026-12');
  assert.equal(B.budgetPeriod(null, '2027-01-03').previousKey, '2026-12');
});

test('peringatan hanya saat naik tingkat', () => {
  const alert = (before, after) => plain(B.budgetAlert(rowsFor(before), rowsFor(after)));
  assert.equal(alert({ food: 50_000 }, { food: 85_000 }), 'Anggaran Makanan & Minuman tinggal Rp 15.000.');
  assert.equal(alert({ food: 50_000 }, { food: 100_000 }), 'Anggaran Makanan & Minuman sudah habis.');
  assert.equal(alert({ food: 85_000 }, { food: 120_000 }), 'Anggaran Makanan & Minuman lewat Rp 20.000.');
  assert.deepEqual([alert({ food: 85_000 }, { food: 90_000 }), alert({ food: 120_000 }, { food: 130_000 }), alert({ food: 120_000 }, { food: 20_000 })], [null, null, null]);
});

test('anggaran tersimpan; UPDATE hanya mengubah kategori yang disebut', () => {
  setNow('2026-12-16T15:00:00');
  const app = openApp({ wallets: WALLETS, budgets: { food: 300_000, shopping: 500_000 } });
  app.dispatch({ type: 'UPDATE_BUDGETS', payload: { shopping: 0, bills: 1_000_000 } });
  assert.deepEqual(app.ctx().budgets, { food: 300_000, bills: 1_000_000 });
});

test('pengeluaran terbesar', () => {
  const { items, more } = B.largestExpenses([1, 5, 3, 4].map((a) => spend('food', a)), 'food', '2026-12');
  assert.deepEqual([items.map((t) => t.amount), more], [[5, 4, 3], 1]);
});
