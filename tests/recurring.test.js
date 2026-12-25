// Transaksi berulang: jadwal, pencatatan yang terlewat, dan tidak pernah tercatat dua kali.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WALLETS, load, openApp, setNow, tx } from './helpers/app.js';

const R = await load('/src/utils/recurring.js');
const rule = (extra = {}) => ({ id: 'gaji', type: 'income', category: 'salary', amount: 5_000_000, note: 'Gaji', wallet: 'cash', day: 25, nextDate: '2026-12-25', ...extra });
const run = (recurring, today, transactions = []) => R.runRecurring({ recurring, transactions, wallets: WALLETS }, today);
const dates = (result) => result.created.map((t) => t.date);

test('jadwal berikutnya, termasuk ganti tahun dan bulan pendek', () => {
  assert.equal(R.nextOccurrence(25, '2026-12-24'), '2026-12-25');
  assert.equal(R.nextOccurrence(25, '2026-12-25'), '2027-01-25', 'hari ini sudah tidak dihitung');
  assert.equal(R.nextOccurrence(31, '2027-01-31'), '2027-02-28');
  assert.equal(R.nextOccurrence(31, '2028-02-01'), '2028-02-29', 'tahun kabisat');
  assert.equal(R.nextOccurrence(31, '2027-02-28'), '2027-03-31', 'kembali ke tanggal 31');
});

test('belum jatuh tempo: tidak ada yang berubah', () => {
  const list = [rule()];
  const result = run(list, '2026-12-24');
  assert.deepEqual([result.created.length, result.recurring === list], [0, true]);
});

test('yang terlewat selama aplikasi tidak dibuka tetap dicatat, sesuai tanggalnya', () => {
  const result = run([rule({ day: 31, nextDate: '2026-12-31' })], '2027-03-30');
  assert.deepEqual(dates(result), ['2026-12-31', '2027-01-31', '2027-02-28']);
  assert.equal(result.recurring[0].nextDate, '2027-03-31');
});

test('dijalankan dua kali, dari dua tab, atau setelah pulih dari cadangan: tidak dobel', () => {
  const first = run([rule()], '2026-12-26');
  assert.equal(first.created.length, 1);
  assert.equal(run(first.recurring, '2026-12-26', first.created).created.length, 0);
  assert.equal(run([rule()], '2026-12-26', first.created).created.length, 0, 'aturan lama, transaksinya sudah ada');
});

test('jadwal rusak yang sangat lama tidak membuat ribuan transaksi', () => {
  const result = run([rule({ nextDate: '1990-01-25' })], '2026-12-26');
  assert.ok(result.created.length <= 60);
  assert.equal(result.recurring[0].nextDate, '2027-01-25');
});

test('mengganti tanggal tidak mencatat ulang bulan yang sudah tercatat', () => {
  assert.equal(R.reschedule(rule({ nextDate: '2027-01-25' }), 28, '2026-12-26'), '2027-01-28');
  assert.equal(R.reschedule(rule({ day: 28, nextDate: '2026-12-28' }), 10, '2026-12-26'), '2027-01-10');
});

test('data rusak dibuang, kategori dan dompet asing diperbaiki', () => {
  const list = R.normalizeRecurring([
    rule(), rule(), null, rule({ id: 'a', amount: 0 }), rule({ id: 'b', day: 32 }), rule({ id: 'c', type: 'transfer' }),
    rule({ id: 'd', category: 'food', nextDate: 'kapan' }),
  ], '2026-12-26');
  assert.deepEqual(list.map((r) => [r.id, r.category, r.nextDate]), [['gaji', 'salary', '2026-12-25'], ['d', 'other_income', '2027-01-25']]);
  assert.equal(run([rule({ wallet: 'hilang' })], '2026-12-26').created[0].wallet, 'cash');
  assert.deepEqual([null, {}, 'x'].map((v) => R.normalizeRecurring(v, '2026-12-26')), [[], [], []]);
});

test('di aplikasi: tercatat, masuk saldo, dan yang dihapus tidak muncul lagi', () => {
  setNow('2026-12-26T08:00:00');
  const app = openApp({ wallets: WALLETS, transactions: [tx('expense', 1_000_000, '2026-12-01')], recurring: [rule()] });
  app.dispatch({ type: 'RUN_RECURRING', payload: '2026-12-26' });
  assert.equal(app.ctx().totalBalance, 4_000_000);
  const created = app.state().transactions.find(R.isRecurringTransaction);
  app.dispatch({ type: 'DELETE_TRANSACTION', payload: created.id });
  app.dispatch({ type: 'RUN_RECURRING', payload: '2026-12-26' });
  assert.equal(app.ctx().totalBalance, -1_000_000);
});

test('menghapus dompet memindahkan aturannya juga', () => {
  const app = openApp({ wallets: WALLETS, recurring: [rule({ wallet: 'other_wallet', nextDate: '2027-01-25' })] });
  app.dispatch({ type: 'DELETE_WALLET', payload: 'other_wallet' });
  assert.equal(app.state().recurring[0].wallet, 'cash');
});
