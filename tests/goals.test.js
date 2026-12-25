// Target tabungan: kemajuan, perkiraan, dan saldo yang tidak boleh ikut berubah.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WALLETS, load, openApp, plain, setNow, tx } from './helpers/app.js';

const G = await load('/src/utils/goals.js');
const TODAY = '2026-12-26';
const goal = (entries = [], extra = {}) => ({
  id: 'g1', label: 'Laptop', target: 8_000_000, deadline: null,
  entries: entries.map(([amount, date], i) => ({ id: `e${i}`, amount, date })), ...extra,
});
const hint = (g) => plain(G.goalHint(g, G.goalProgress(g, TODAY)));

test('kemajuan, uang yang diambil, dan target yang tercapai', () => {
  const half = G.goalProgress(goal([[5_000_000, '2026-12-01'], [-1_000_000, '2026-12-10']]), TODAY);
  assert.deepEqual([half.saved, half.remaining, half.percent, half.done], [4_000_000, 4_000_000, 50, false]);
  assert.equal(G.goalProgress(goal([[7_999_999, TODAY]]), TODAY).percent, 99, 'belum 100% sebelum benar-benar tercapai');
  const over = G.goalProgress(goal([[9_000_000, TODAY]]), TODAY);
  assert.deepEqual([over.percent, over.remaining, over.done], [100, 0, true]);
  assert.equal(G.savedOf(goal([[-500, TODAY]])), 0);
});

test('dengan tenggat: yang perlu ditabung per bulan', () => {
  const p = G.goalProgress(goal([], { deadline: '2027-12-26' }), TODAY);
  assert.ok(Math.abs(p.perMonth - 8_000_000 / 12) < 2_000, `${p.perMonth}`);
  assert.equal(hint(goal([], { deadline: '2027-01-05' })), 'Kurang Rp 8.000.000 sampai 5 Jan');
  assert.equal(hint(goal([[3_000_000, '2026-11-01']], { deadline: '2026-12-25' })), 'Lewat tenggat, kurang Rp 5.000.000');
});

test('tanpa tenggat: perkiraan dari kebiasaan menabung', () => {
  assert.equal(hint(goal()), 'Belum ada tabungan');
  assert.equal(hint(goal([[4_000_000, '2026-08-26']])), 'Perkiraan tercapai Apr 2027');
  assert.equal(hint(goal([[1_000, '2020-01-01']])), 'Kurang Rp 7.999.000', 'perkiraan ratusan tahun tidak ditampilkan');
  assert.equal(hint(goal([[8_000_000, TODAY]])), 'Tercapai');
});

test('data rusak dibuang tanpa menghilangkan targetnya', () => {
  const [ok, ...rest] = G.normalizeGoals([
    goal([[1000, '2026-12-01']], { entries: [{ amount: 1000, date: '2026-12-01' }, { amount: 'x', date: TODAY }, { amount: 5, date: 'x' }, null] }),
    goal(), { id: 'x', label: '', target: 5 }, { id: 'y', label: 'Y', target: 0 }, null,
  ]);
  assert.deepEqual([rest.length, ok.entries.length, G.savedOf(ok)], [0, 1, 1000]);
});

test('di aplikasi: menabung ke target tidak mengubah saldo dompet', () => {
  setNow('2026-12-26T08:00:00');
  const app = openApp({ wallets: WALLETS, transactions: [tx('income', 5_000_000, '2026-12-01')] });
  app.dispatch({ type: 'SAVE_GOAL', payload: goal() });
  app.dispatch({ type: 'ADD_GOAL_ENTRY', payload: { goalId: 'g1', entry: { id: 'a', amount: 2_000_000, date: TODAY } } });
  app.dispatch({ type: 'SAVE_GOAL', payload: { id: 'g1', label: 'Laptop kerja' } });
  const ctx = app.ctx();
  assert.deepEqual([ctx.totalBalance, ctx.goals[0].label, G.savedOf(ctx.goals[0])], [5_000_000, 'Laptop kerja', 2_000_000]);
  app.dispatch({ type: 'DELETE_GOAL_ENTRY', payload: { goalId: 'g1', entryId: 'a' } });
  assert.equal(G.savedOf(app.state().goals[0]), 0);
  app.dispatch({ type: 'DELETE_GOAL', payload: 'g1' });
  assert.deepEqual(app.ctx().goals, []);
});
