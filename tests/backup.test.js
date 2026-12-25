// Pengingat cadangan: kapan muncul, dan apa yang dianggap "sudah dicadangkan".
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { WALLETS, load, tx } from './helpers/app.js';

const B = await load('/src/utils/backup.js');
const at = (iso) => new Date(iso).getTime();
const DAY = 86_400_000;
const now = at('2026-12-25T10:00:00');
const list = (count, date = '2026-12-20') => Array.from({ length: count }, (_, i) => tx('expense', 1000 + i, date, { id: `t${i}` }));
const mark = (transactions, extra = {}) => B.fingerprintOf({ transactions, wallets: WALLETS, profile: { name: 'Uji' }, ...extra });
const due = (info, transactions, time = now) =>
  B.isBackupDue({ info: { at: null, fingerprint: null, snoozeUntil: null, every: 30, ...info }, transactions, fingerprint: mark(transactions), now: time });

beforeEach(() => localStorage.clear());

test('belum pernah mencadangkan', () => {
  assert.equal(due({}, []), false);
  assert.equal(due({}, list(9)), false);
  assert.equal(due({}, list(10)), true);
  assert.equal(due({}, list(1, '2026-11-20')), true);
});

test('jadwal bulanan dan mingguan, termasuk lintas tahun', () => {
  assert.equal(due({ at: at('2026-11-26T09:00'), fingerprint: 'lama' }, list(3)), false);
  assert.equal(due({ at: at('2026-11-25T23:00'), fingerprint: 'lama' }, list(3)), true);
  assert.equal(due({ at: at('2026-12-18T09:00'), fingerprint: 'lama', every: 7 }, list(3)), true);
  assert.equal(due({ at: at('2026-12-10T20:00'), fingerprint: 'lama' }, list(3), at('2027-01-09T08:00')), true);
});

test('diam bila tidak ada perubahan, dimatikan, atau ditunda', () => {
  assert.equal(due({ at: at('2026-10-20T09:00'), fingerprint: mark(list(3)) }, list(3)), false);
  assert.equal(due({ every: 0, at: at('2025-01-01'), fingerprint: 'lama' }, list(50)), false);
  assert.equal(due({ snoozeUntil: now + 6 * DAY }, list(20)), false);
  assert.equal(due({ snoozeUntil: now - 1 }, list(20)), true);
});

test('jam perangkat yang sempat salah tidak membungkam pengingat', () => {
  assert.equal(due({ snoozeUntil: now + 400 * DAY }, list(20)), true);
  assert.equal(due({ at: now + 5 * DAY, fingerprint: 'lama' }, list(20)), false);
});

test('label waktu cadangan terakhir', () => {
  assert.equal(B.lastBackupLabel(at('2026-12-25T00:05'), now), 'hari ini');
  assert.equal(B.lastBackupLabel(at('2026-12-24T23:59'), now), 'kemarin');
  assert.equal(B.lastBackupLabel(at('2026-11-21T12:00'), now), '34 hari lalu');
  assert.equal(B.lastBackupLabel(at('2026-08-03T12:00'), now), '3 Agu 2026');
  assert.equal(B.lastBackupLabel(null), null);
});

test('perubahan data terdeteksi; saldo hasil hitungan diabaikan', () => {
  const base = list(3);
  assert.equal(mark(base), mark(structuredClone(base), { wallets: WALLETS.map((w) => ({ ...w, balance: 999 })) }));
  assert.equal(mark(base), mark(base, { budgets: {}, recurring: [], goals: [] }), 'cadangan sebelum ada fitur ini tidak dianggap berubah');
  const variants = [
    mark(base), mark([{ ...base[0], amount: 1 }, ...base.slice(1)]), mark([{ ...base[0], note: 'a' }, ...base.slice(1)]),
    mark(base, { wallets: [{ ...WALLETS[0], initialBalance: 9 }] }), mark(base, { profile: { name: 'Lain' } }), mark(base, { budgets: { food: 1 } }),
    mark(base, { recurring: [{ id: 'a' }] }), mark(base, { goals: [{ id: 'a' }] }),
  ];
  assert.equal(new Set(variants).size, variants.length);
});

test('mencatat, menunda, dan mengganti jadwal', () => {
  B.setBackupInterval(7);
  B.recordBackup('abc', now);
  assert.deepEqual(B.readBackupInfo(), { at: now, fingerprint: 'abc', snoozeUntil: null, every: 7 });
  B.snoozeBackup(now);
  assert.equal(B.readBackupInfo().snoozeUntil, now + 7 * DAY);
  B.recordBackup('def', now);
  assert.equal(B.readBackupInfo().snoozeUntil, null);
});

test('catatan yang rusak kembali ke bawaan', () => {
  for (const junk of ['{rusak', '5', '"x"', '{"at":"kemarin","every":3}']) {
    localStorage.setItem(B.BACKUP_KEY, junk);
    assert.deepEqual(B.readBackupInfo(), { at: null, fingerprint: null, snoozeUntil: null, every: 30 }, junk);
  }
});
