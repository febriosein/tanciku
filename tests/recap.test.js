// Rekap bulanan: angka, perbandingan, dan kapan ditampilkan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, plain, tx } from './helpers/app.js';

const R = await load('/src/utils/recap.js');
const spend = (amount, date, category = 'food', note = '') => tx('expense', amount, date, { category, note });
const texts = (recap) => R.recapHighlights(recap).map((x) => plain(x.text));

test('total, perbandingan, dan yang menonjol (Januari dibanding Desember tahun lalu)', () => {
  const list = [
    tx('income', 5_000_000, '2027-01-01'), spend(300_000, '2027-01-05'), spend(900_000, '2027-01-31', 'shopping', 'Sepatu'),
    spend(400_000, '2026-12-31'), spend(600_000, '2026-12-01', 'shopping'), spend(1, '2027-02-01'),
  ];
  const recap = R.monthRecap(list, { shopping: 800_000, food: 500_000 }, '2027-01');
  assert.deepEqual([recap.income, recap.expense, recap.net, recap.change], [5_000_000, 1_200_000, 3_800_000, 20]);
  assert.deepEqual(texts(recap), [
    'Pengeluaran naik 20% dari Desember', 'Belanja naik paling banyak, Rp 300.000 lebih',
    'Pengeluaran terbesar Sepatu, Rp 900.000', 'Lewat anggaran: Belanja',
  ]);
});

test('bulan pertama tidak dibandingkan dengan bulan kosong', () => {
  const recap = R.monthRecap([spend(10_000, '2026-12-05')], {}, '2026-12');
  assert.deepEqual([recap.change, recap.rise, texts(recap)], [null, null, ['Pengeluaran terbesar Makanan & Minuman, Rp 10.000']]);
  assert.equal(R.monthRecap([], {}, '2026-12'), null);
  assert.deepEqual(texts(R.monthRecap([tx('income', 5, '2026-12-01')], {}, '2026-12')), []);
});

test('turun, sama, dan anggaran yang terjaga', () => {
  const recap = (now) => R.monthRecap([spend(100_000, '2026-11-05'), spend(now, '2026-12-05')], { food: 500_000 }, '2026-12');
  assert.equal(texts(recap(50_000))[0], 'Pengeluaran turun 50% dari November');
  assert.equal(texts(recap(100_000))[0], 'Pengeluaran sama seperti November');
  assert.equal(texts(recap(50_000)).at(-1), 'Semua anggaran terjaga');
});

test('muncul di minggu pertama saja, sampai ditutup', () => {
  assert.equal(R.recapDue('2027-01-01', null), '2026-12');
  assert.equal(R.recapDue('2027-01-07', '2026-11'), '2026-12');
  assert.deepEqual([R.recapDue('2027-01-08', null), R.recapDue('2027-01-03', '2026-12')], [null, null]);
});

test('pilihan bulan di Statistik: hanya bulan yang sudah selesai', () => {
  const list = ['2026-10-01', '2026-12-05', '2026-12-09', '2027-01-02', '2025-12-01'].map((d) => spend(1, d));
  assert.deepEqual(R.recapMonths(list, 2026, '2027-01-03'), ['2026-12', '2026-10']);
  assert.deepEqual(R.recapMonths(list, 2027, '2027-01-03'), []);
});
