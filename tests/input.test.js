// Membaca nominal & tanggal, dan melindungi data lama yang rusak.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WALLETS, load, openApp, setNow, tx } from './helpers/app.js';

const { toAmount, normalizeTransactions } = await load('/src/utils/sanitize.js');
const { parsePastedAmount } = await load('/src/utils/amountInput.js');
const { parseLooseDate, toDraft } = await load('/src/ai/drafts.js');
const { evaluateMathExpression } = await load('/src/utils/calculator.js');

const each = (cases, fn) => cases.forEach(([input, expected]) => assert.deepEqual(fn(input), expected, `masukan ${JSON.stringify(input)}`));

test('nominal format Indonesia, Inggris, dan singkatan', () => {
  each([
    [50000, 50000], ['50.000', 50000], ['Rp 50.000', 50000], ['50,000', 50000], ['Rp 45.500,00', 45500], ['25000.00', 25000],
    ['1.234.567,89', 1234568], ['1,234,567.89', 1234568], ['1,5 juta', 1500000], ['25rb', 25000], ['2.5e4', 25000],
    ['Rp 50.000,-', 50000], ['-30000', 30000], ['abc', NaN], ['', NaN],
  ], toAmount);
});

test('tempel nominal dari aplikasi bank tidak menjadi 100 kali lipat', () => {
  each([
    ['Rp150.000,00', '150000'], ['1.500.000,00', '1500000'], ['150,000.00', '150000'], ['Rp 1.500.000,-', '1500000'],
    ['10000+5000', null], ['100-20', null], ['abc', null],
  ], parsePastedAmount);
});

test('kalkulator di kolom nominal', () => {
  assert.equal(evaluateMathExpression('50000-12500'), 37500);
  assert.equal(evaluateMathExpression('2+3*4'), 14);
  for (const wrong of ['10/0', '5+']) assert.ok(!(evaluateMathExpression(wrong) > 0), wrong);
});

test('tanggal dari AI', () => {
  each([
    ['2026-12-6', '2026-12-06'], ['2026/11/03', '2026-11-03'], ['16/12/2026', '2026-12-16'], ['16 Desember 2026', '2026-12-16'],
    ['3 Agustus 2026', '2026-08-03'], ['Dec 16, 2026', '2026-12-16'], ['2026-12-16T23:30+07:00', '2026-12-16'],
    ['2026-02-30', null], ['kemarin', null],
  ], parseLooseDate);
});

test('hasil AI divalidasi: tanggal masa depan, dompet asing, jenis tak dikenal', () => {
  setNow('2026-12-16T15:00:00');
  const draft = (extra) => toDraft({ type: 'expense', amount: 25000, category: 'food', wallet: 'cash', date: '2026-12-10', ...extra }, { wallets: WALLETS });
  assert.equal(draft({ date: '2027-05-01' }).date, '2026-12-16');
  assert.equal(draft({ wallet: 'Lainnya' }).wallet, 'other_wallet');
  assert.equal(draft({ wallet: 'entah' }).wallet, 'cash');
  assert.equal(draft({ type: 'income' }).category, 'other_income');
  assert.deepEqual([draft({ amount: 0 }), draft({ type: 'transfer' }), draft({ amount: 2e12 })], [null, null, null]);
});

test('data lama: tanggal rusak diperbaiki, yang tidak bisa diperbaiki dilaporkan', () => {
  setNow('2026-12-20T10:00:00');
  const created = new Date('2026-12-11T09:00:00').getTime();
  const list = [
    { id: `${created}abcde`, type: 'expense', amount: 250000, date: '', category: 'food' },
    { id: 'lama', type: 'expense', amount: 5000, date: 'rusak', category: 'kategori_asing' },
    { id: 'transfer', type: 'transfer', amount: 1, date: '2026-12-01' },
  ];
  const result = normalizeTransactions(list, { repair: true });
  assert.deepEqual(result.items.map((t) => [t.date, t.category]), [['2026-12-11', 'food'], ['2026-12-20', 'other_expense']]);
  assert.deepEqual([result.repaired, result.rejected.map((t) => t.id)], [2, ['transfer']]);
  assert.equal(normalizeTransactions(list).items.length, 0, 'impor tetap menolak tanggal rusak');
});

test('aplikasi tetap terbuka walau penyimpanan rusak, dan memberi tahu pengguna', (t) => {
  setNow('2026-12-20T10:00:00');
  t.mock.method(console, 'error', () => {}); // galat baca penyimpanan memang diharapkan
  const app = openApp({ transactions: [tx('income', 1000, '2026-12-01'), { id: 'x', type: 'entah', amount: 5 }], wallets: '{rusak', profile: '5', budgets: '[]' });
  const { transactions, wallets, budgets } = app.state();
  assert.equal(transactions.length, 1);
  assert.ok(wallets.length > 0);
  assert.deepEqual(budgets, {});
  assert.match(app.loadNotice, /1 data transaksi rusak disimpan terpisah/);
  assert.equal(JSON.parse(localStorage.getItem('tanciku_rusak')).raw.tanciku_wallets, '{rusak', 'isi asli disalin sebelum tertimpa');
});
