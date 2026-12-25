// Asisten AI: perubahan data lewat kartu persetujuan & Urungkan, memakai reducer aplikasi yang asli.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WALLETS, load, openApp, plain, setNow, tx } from './helpers/app.js';

const { createExecutor } = await load('/src/ai/agent/executor.js');
const { buildTools, TOOL_KIND } = await load('/src/ai/agent/tools.js');
const { repairApi, stripImages, toolMessage, trimApi } = await load('/src/ai/assistant/assistantStore.js');

setNow('2026-12-16T15:00:00');
const BRI = { id: 'bri', label: 'BRI', icon: 'x', color: '#000', initialBalance: 500_000 };
const JAGO = { id: 'jago', label: 'Jago', icon: 'x', color: '#000', initialBalance: 300_000 };
const start = (data) => {
  const app = openApp({ wallets: WALLETS, transactions: [], ...data });
  const executor = createExecutor({ getState: () => app.state(), getLatest: () => app.state(), dispatch: app.dispatch });
  return { ...app, ...executor, find: (id) => app.state().transactions.find((t) => t.id === id) };
};

test('mencatat beberapa transaksi lalu mengurungkannya', () => {
  const app = start();
  const card = app.prepare('add_transactions', { transactions: [
    { type: 'expense', amount: 35_000, category: 'food', date: '2026-12-16', note: 'Makan siang' },
    { type: 'income', amount: 5_000_000, category: 'salary', date: '2026-12-01', wallet: 'Lainnya' },
  ] });
  assert.equal(plain(card.lines[0]), 'Pengeluaran Rp 35.000 · Makanan & Minuman · Utama · 16 Des 2026 · “Makan siang”');
  assert.equal(app.state().transactions.length, 0, 'belum ada yang berubah sebelum disetujui');
  const { undo } = card.apply();
  assert.deepEqual(app.ctx().summary, { income: 5_000_000, expense: 35_000, balance: 4_965_000 });
  assert.equal(undo(), 2);
  assert.equal(app.state().transactions.length, 0);
});

test('permintaan yang tidak valid ditolak, bukan ditebak', () => {
  const app = start({ transactions: [tx('expense', 1000, '2026-12-01', { id: 'a' })] });
  const add = (extra) => app.prepare('add_transactions', { transactions: [{ type: 'expense', amount: 1000, category: 'food', date: '2026-12-01', ...extra }] }).ok;
  assert.deepEqual([add({ wallet: 'entah' }), add({ category: 'salary' }), add({ date: 'kapan-kapan' }), add({ amount: 0 })], [false, false, false, false]);
  assert.equal(app.prepare('update_transactions', { updates: [{ id: 'a', date: '2027-01-01' }] }).ok, false);
  assert.equal(app.prepare('delete_transactions', { ids: ['tidak-ada'] }).ok, false);
  assert.equal(app.prepare('delete_wallet', { id: 'cash' }).ok, false);
});

test('editan pengguna di antara kartu dan persetujuan tidak tertimpa', () => {
  const app = start({ transactions: [tx('expense', 10_000, '2026-12-01', { id: 'a', note: 'makan' })] });
  const card = app.prepare('update_transactions', { updates: [{ id: 'a', category: 'transport' }] });
  app.dispatch({ type: 'UPDATE_TRANSACTION', payload: { id: 'a', amount: 99_000 } });
  const { undo } = card.apply();
  assert.deepEqual([app.find('a').amount, app.find('a').category], [99_000, 'transport']);
  undo();
  assert.deepEqual([app.find('a').amount, app.find('a').category], [99_000, 'food']);
});

test('urungkan tidak menimpa kolom yang sudah diubah lagi oleh pengguna', () => {
  const app = start({ transactions: [tx('expense', 10_000, '2026-12-01', { id: 'a', note: 'lama' })] });
  const { undo } = app.prepare('update_transactions', { updates: [{ id: 'a', amount: 20_000, note: 'dari AI' }] }).apply();
  app.dispatch({ type: 'UPDATE_TRANSACTION', payload: { id: 'a', amount: 33_000 } });
  assert.equal(undo(), 1);
  assert.deepEqual([app.find('a').amount, app.find('a').note], [33_000, 'lama']);
  assert.equal(undo(), 0, 'tidak ada lagi yang bisa dikembalikan');
});

test('mengurungkan perubahan jenis menjaga kategorinya tetap cocok', () => {
  const app = start({ transactions: [tx('expense', 10_000, '2026-12-01', { id: 'a' })] });
  const { undo } = app.prepare('update_transactions', { updates: [{ id: 'a', type: 'income' }] }).apply();
  app.dispatch({ type: 'UPDATE_TRANSACTION', payload: { id: 'a', category: 'salary' } });
  undo();
  assert.deepEqual([app.find('a').type, app.find('a').category], ['expense', 'food']);
});

test('mengurungkan hapus dompet hanya mengembalikan dompet itu', () => {
  const app = start({ wallets: [...WALLETS, BRI, JAGO], transactions: [tx('expense', 1000, '2026-12-01', { id: 'a', wallet: 'bri' }), tx('expense', 1000, '2026-12-01', { id: 'b', wallet: 'jago' })] });
  const before = app.ctx().totalBalance;
  const first = app.prepare('delete_wallet', { id: 'bri' }).apply();
  const second = app.prepare('delete_wallet', { id: 'jago' }).apply();
  app.dispatch({ type: 'ADD_WALLET', payload: { id: 'baru', label: 'Baru', initialBalance: 7 } });
  first.undo();
  second.undo();
  assert.equal(app.ctx().totalBalance, before + 7);
  assert.deepEqual([app.find('a').wallet, app.find('b').wallet], ['bri', 'jago']);
});

test('dompet tujuan dihapus sebelum kartu disetujui: pakai dompet utama', () => {
  const app = start({ wallets: [...WALLETS, BRI] });
  const card = app.prepare('add_transactions', { transactions: [{ type: 'expense', amount: 1000, category: 'food', date: '2026-12-01', wallet: 'bri' }] });
  app.dispatch({ type: 'DELETE_WALLET', payload: 'bri' });
  card.apply();
  assert.equal(app.state().transactions[0].wallet, 'cash');
});

test('hapus transaksi lalu urungkan mengembalikan versi terakhirnya', () => {
  const app = start({ transactions: [tx('expense', 10_000, '2026-12-01', { id: 'a' })] });
  const card = app.prepare('delete_transactions', { ids: ['a'] });
  app.dispatch({ type: 'UPDATE_TRANSACTION', payload: { id: 'a', amount: 12_000 } });
  const { undo } = card.apply();
  assert.equal(app.find('a'), undefined);
  assert.deepEqual([undo(), app.find('a').amount, undo()], [1, 12_000, 0]);
});

test('anggaran: baca, atur, hapus, urungkan', () => {
  const app = start({ transactions: [tx('expense', 450_000, '2026-12-10', { category: 'shopping' })] });
  assert.equal(app.run('get_budgets').message, 'Belum ada anggaran.');
  app.prepare('set_budgets', { budgets: [{ category: 'shopping', amount: 500_000 }, { category: 'food', amount: 300_000 }] }).apply();
  assert.deepEqual(app.run('get_budgets').budgets.map((b) => [b.category, b.remaining]), [['shopping', 50_000], ['food', 300_000]]);
  const card = app.prepare('set_budgets', { budgets: [{ category: 'shopping', amount: 600_000 }, { category: 'food', amount: 0 }] });
  assert.deepEqual(card.lines.map(plain), ['Belanja: Rp 500.000 → Rp 600.000 per bulan', 'Makanan & Minuman: anggaran Rp 300.000 dihapus']);
  const { undo } = card.apply();
  app.dispatch({ type: 'UPDATE_BUDGETS', payload: { shopping: 700_000 } });
  assert.deepEqual([undo(), app.state().budgets], [1, { food: 300_000, shopping: 700_000 }]);
});

test('transaksi berulang: buat, ubah, hapus, urungkan', () => {
  const app = start({ recurring: [] });
  assert.equal(app.run('get_recurring').message, 'Belum ada transaksi berulang.');
  const card = app.prepare('save_recurring', { type: 'expense', amount: 186_000, category: 'entertainment', day: 5, note: 'Netflix' });
  assert.deepEqual(card.lines.map(plain), ['Pengeluaran Rp 186.000 · Hiburan · Utama · “Netflix”', 'Tiap tanggal 5, mulai 5 Jan 2027']);
  assert.equal(app.state().recurring.length, 0, 'belum ada yang berubah sebelum disetujui');
  const added = card.apply();
  const [{ id, next_date: next }] = app.run('get_recurring').recurring;
  assert.equal(next, '2027-01-05');

  const edited = app.prepare('save_recurring', { id, amount: 200_000, day: 20 }).apply();
  assert.deepEqual([app.state().recurring[0].amount, app.state().recurring[0].nextDate], [200_000, '2027-01-20']);
  app.dispatch({ type: 'SAVE_RECURRING', payload: { ...app.state().recurring[0], amount: 250_000 } });
  assert.equal(edited.undo(), 1);
  assert.deepEqual([app.state().recurring[0].amount, app.state().recurring[0].day, app.state().recurring[0].nextDate], [250_000, 5, '2027-01-05']);

  const removed = app.prepare('delete_recurring', { id }).apply();
  assert.equal(app.state().recurring.length, 0);
  assert.deepEqual([removed.undo(), app.state().recurring.length, added.undo(), app.state().recurring.length], [1, 1, 1, 0]);
});

test('target tabungan: buat, tabung, ambil, urungkan', () => {
  const app = start({ goals: [] });
  const made = app.prepare('save_goal', { label: 'Laptop', target: 8_000_000, deadline: '2027-06-30' }).apply();
  const [{ id }] = app.run('get_goals').goals;
  const saved = app.prepare('add_goal_savings', { id, amount: 1_000_000 }).apply();
  assert.equal(app.prepare('add_goal_savings', { id, amount: -2_000_000 }).ok, false, 'tidak bisa mengambil lebih dari yang terkumpul');
  assert.deepEqual([app.run('get_goals').goals[0].saved, app.ctx().totalBalance], [1_000_000, 0]);
  assert.equal(made.undo(), 0, 'target yang sudah berisi tabungan tidak ikut terhapus');
  assert.equal(saved.undo(), 1);
  app.prepare('save_goal', { id, deadline: '' }).apply();
  assert.equal(app.state().goals[0].deadline, null);
  assert.deepEqual([made.undo(), app.state().goals.length], [1, 0]);
});

test('transaksi berulang & target yang tidak valid ditolak', () => {
  const app = start({ recurring: [], goals: [] });
  const rule = (extra) => app.prepare('save_recurring', { type: 'expense', amount: 1000, category: 'food', day: 5, ...extra }).ok;
  assert.deepEqual([rule({}), rule({ day: undefined }), rule({ day: 32 }), rule({ amount: 0 }), rule({ category: 'salary' }), rule({ wallet: 'entah' }), rule({ id: 'x' })], [true, false, false, false, false, false, false]);
  const goal = (extra) => app.prepare('save_goal', { label: 'A', target: 1000, ...extra }).ok;
  assert.deepEqual([goal({}), goal({ label: ' ' }), goal({ target: 0 }), goal({ deadline: '2026-12-16' }), goal({ id: 'x' })], [true, false, false, false, false]);
});

test('mengurungkan hapus dompet mengembalikan dompet transaksi berulangnya', () => {
  const app = start({ wallets: [...WALLETS, BRI], recurring: [{ id: 'r', type: 'expense', category: 'bills', amount: 1000, note: '', wallet: 'bri', day: 5, nextDate: '2027-01-05' }] });
  const { undo } = app.prepare('delete_wallet', { id: 'bri' }).apply();
  assert.equal(app.state().recurring[0].wallet, 'cash');
  undo();
  assert.equal(app.state().recurring[0].wallet, 'bri');
});

test('ringkasan untuk AI memuat semua kategori dan jumlahnya cocok', () => {
  const categories = ['food', 'transport', 'shopping', 'bills', 'health', 'entertainment', 'education'];
  const app = start({ transactions: categories.map((category, i) => tx('expense', 10_000 * (i + 1), '2026-12-05', { category })) });
  const summary = app.run('get_summary', { start_date: '2026-12-01', end_date: '2026-12-31' });
  assert.equal(summary.expense_by_category.length, categories.length);
  assert.equal(summary.expense_by_category.reduce((s, c) => s + c.total, 0), summary.expense);
});

test('setiap tool punya jenis (baca, tampilan, atau butuh persetujuan)', () => {
  assert.deepEqual(buildTools(WALLETS).map((t) => t.function.name).sort(), Object.keys(TOOL_KIND).sort());
});

test('riwayat percakapan selalu valid untuk AI', () => {
  const call = (id) => ({ role: 'assistant', content: '', tool_calls: [{ id, type: 'function', function: { name: 'x', arguments: '{}' } }] });
  const repaired = repairApi([{ role: 'user', content: 'a' }, toolMessage('yatim', {}), call('1'), toolMessage('1', {}), toolMessage('1', {}), call('2')]);
  assert.deepEqual(repaired.map((m) => m.tool_call_id || m.role), ['user', 'assistant', '1', 'assistant', '2']);

  const long = [{ role: 'user', content: 'mulai' }, ...Array.from({ length: 60 }, (_, i) => [call(`${i}`), toolMessage(`${i}`, {})]).flat()];
  assert.equal(trimApi(long)[0].role, 'user', 'tidak pernah dikosongkan');
  const chat = Array.from({ length: 100 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: `${i}` }));
  assert.ok(trimApi(chat).length <= 40);

  const photo = [{ role: 'user', content: [{ type: 'text', text: 'struk' }, { type: 'image_url', image_url: { url: 'data:x' } }] }];
  assert.ok(!JSON.stringify(stripImages(photo)).includes('data:x'));
});
