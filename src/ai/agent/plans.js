// Tools asisten untuk transaksi berulang & target tabungan. Aturannya sama dengan executor.js:
// argumen divalidasi ulang, perubahan menunggu persetujuan, dan Urungkan tidak menimpa editan pengguna.
import { getCategoryById } from '../../utils/categories';
import { formatCurrency } from '../../utils/formatCurrency';
import { parseISODate, todayISO } from '../../utils/formatDate';
import { toAmount } from '../../utils/sanitize';
import { newRule, recurringName, reschedule } from '../../utils/recurring';
import { MAX_GOAL, createGoalId, goalProgress, savedOf } from '../../utils/goals';
import { MAX_AI_AMOUNT, MAX_NOTE, parseLooseDate, resolveCategory, resolveWallet } from '../drafts';
import { defaultWalletId } from '../appContext';

const fail = (error) => ({ ok: false, error });
const present = (v) => v !== undefined && v !== null && v !== '';
const shortDate = (iso) => parseISODate(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
const typeLabel = (type) => (type === 'income' ? 'Pemasukan' : 'Pengeluaran');
const labelOf = (wallets, id) => wallets.find((w) => w.id === id)?.label || id;

// Hanya kolom yang masih bernilai seperti hasil AI yang dikembalikan
const revert = (current, patch, before) =>
  Object.fromEntries(Object.keys(patch).filter((k) => current[k] === patch[k]).map((k) => [k, before[k]]));
const pick = (obj, keys) => Object.fromEntries(keys.map((k) => [k, obj[k]]));

const publicRule = (rule, wallets) => ({
  id: rule.id,
  name: recurringName(rule),
  type: rule.type,
  amount: rule.amount,
  category: rule.category,
  category_label: getCategoryById(rule.category).label,
  wallet: rule.wallet,
  wallet_label: labelOf(wallets, rule.wallet),
  day: rule.day,
  next_date: rule.nextDate,
});

const publicGoal = (goal) => {
  const p = goalProgress(goal, todayISO());
  return {
    id: goal.id,
    label: goal.label,
    target: goal.target,
    saved: p.saved,
    remaining: p.remaining,
    percent: p.percent,
    deadline: goal.deadline,
    ...(p.perMonth !== null ? { needed_per_month: p.perMonth } : {}),
    ...(p.late ? { past_deadline: true } : {}),
    ...(p.eta ? { average_per_month: p.pace, estimated_month: `${p.eta.year}-${String(p.eta.month + 1).padStart(2, '0')}` } : {}),
  };
};

export const runPlanTool = (name, state) => {
  if (name === 'get_recurring') {
    const rules = state.recurring || [];
    return { ok: true, recurring: rules.map((r) => publicRule(r, state.wallets)), ...(rules.length ? {} : { message: 'Belum ada transaksi berulang.' }) };
  }
  if (name === 'get_goals') {
    const goals = state.goals || [];
    return { ok: true, goals: goals.map(publicGoal), ...(goals.length ? {} : { message: 'Belum ada target tabungan.' }) };
  }
  return null;
};

const describeRule = (r, wallets) =>
  `${typeLabel(r.type)} ${formatCurrency(r.amount)} · ${getCategoryById(r.category).label} · ${labelOf(wallets, r.wallet)}${r.note ? ` · “${r.note}”` : ''}`;

const saveRecurring = (args, { state, latest, dispatch }) => {
  const { wallets } = state;
  const today = todayISO();
  const prev = present(args.id) ? state.recurring.find((r) => r.id === String(args.id)) : null;
  if (present(args.id) && !prev) return fail(`Transaksi berulang id ${args.id} tidak ditemukan. Cari dulu dengan get_recurring.`);

  const type = present(args.type) ? args.type : prev?.type;
  if (type !== 'income' && type !== 'expense') return fail('Jenis wajib income atau expense.');
  const amount = present(args.amount) ? toAmount(args.amount) : prev?.amount;
  if (!(amount > 0) || amount > MAX_AI_AMOUNT) return fail('Nominal tidak valid.');
  const day = present(args.day) ? Number(args.day) : prev?.day;
  if (!Number.isInteger(day) || day < 1 || day > 31) return fail('Tanggal (day) wajib 1 sampai 31.');
  const wallet = present(args.wallet) ? resolveWallet(args.wallet, wallets) : prev?.wallet || defaultWalletId(wallets);
  if (!wallet) return fail(`Dompet “${args.wallet}” tidak ditemukan. Pakai id dari get_wallets.`);
  const category = present(args.category) ? resolveCategory(args.category, type) : prev && prev.type === type ? prev.category : `other_${type}`;
  if (!category) return fail(`Kategori “${args.category}” tidak dikenal untuk ${typeLabel(type).toLowerCase()}.`);
  const note = present(args.note) ? String(args.note).slice(0, MAX_NOTE) : prev?.note || '';
  const fields = { type, amount, category, wallet, note, day };

  if (!prev) {
    const rule = newRule(fields, today);
    return {
      ok: true,
      title: 'Tambah transaksi berulang',
      icon: 'event_repeat',
      lines: [describeRule(rule, wallets), `Tiap tanggal ${day}, mulai ${shortDate(rule.nextDate)}`],
      apply: () => {
        // Kartu bisa disetujui di hari lain: jadwal dihitung ulang, dan dompetnya bisa sudah dihapus
        const now = latest();
        const final = {
          ...newRule(fields, todayISO()),
          id: rule.id,
          wallet: now.wallets.some((w) => w.id === wallet) ? wallet : defaultWalletId(now.wallets),
        };
        dispatch({ type: 'SAVE_RECURRING', payload: final });
        return {
          result: { ok: true, recurring: publicRule(final, now.wallets) },
          undo: () => {
            if (!latest().recurring.some((r) => r.id === rule.id)) return 0;
            dispatch({ type: 'DELETE_RECURRING', payload: rule.id });
            return 1;
          },
        };
      },
    };
  }

  const patch = Object.fromEntries(Object.entries(fields).filter(([k, v]) => prev[k] !== v));
  if (!Object.keys(patch).length) return fail('Tidak ada yang berubah.');
  const TEXT = {
    type: typeLabel, amount: formatCurrency, category: (v) => getCategoryById(v).label, wallet: (v) => labelOf(wallets, v), note: (v) => `“${v || '-'}”`, day: (v) => `tanggal ${v}`,
  };
  const NAMES = { type: 'jenis', amount: 'nominal', category: 'kategori', wallet: 'dompet', note: 'catatan', day: 'jadwal' };
  return {
    ok: true,
    title: 'Ubah transaksi berulang',
    icon: 'event_repeat',
    lines: [`${recurringName(prev)}: ${Object.keys(patch).map((k) => `${NAMES[k]} ${TEXT[k](prev[k])} → ${TEXT[k](patch[k])}`).join(', ')}`],
    apply: () => {
      const cur = latest().recurring.find((r) => r.id === prev.id);
      if (!cur) throw new Error('Transaksi berulang itu sudah tidak ada.');
      const full = { ...patch };
      if ('day' in patch) full.nextDate = reschedule(cur, patch.day, todayISO());
      if ('wallet' in patch && !latest().wallets.some((w) => w.id === patch.wallet)) delete full.wallet;
      const before = pick(cur, Object.keys(full));
      dispatch({ type: 'SAVE_RECURRING', payload: { ...cur, ...full } });
      return {
        result: { ok: true, recurring: publicRule({ ...cur, ...full }, latest().wallets) },
        undo: () => {
          const fresh = latest().recurring.find((r) => r.id === prev.id);
          const restore = fresh ? revert(fresh, full, before) : {};
          if (!Object.keys(restore).length) return 0;
          dispatch({ type: 'SAVE_RECURRING', payload: { ...fresh, ...restore } });
          return 1;
        },
      };
    },
  };
};

const saveGoal = (args, { state, latest, dispatch }) => {
  const prev = present(args.id) ? state.goals.find((g) => g.id === String(args.id)) : null;
  if (present(args.id) && !prev) return fail(`Target id ${args.id} tidak ditemukan. Cari dulu dengan get_goals.`);
  const label = present(args.label) ? String(args.label).trim().slice(0, 40) : prev?.label;
  if (!label) return fail('Nama target wajib diisi.');
  const target = present(args.target) ? toAmount(args.target) : prev?.target;
  if (!(target > 0) || target > MAX_GOAL) return fail('Jumlah target tidak valid.');
  let deadline = prev?.deadline || null;
  if (args.deadline === '') deadline = null;
  else if (present(args.deadline)) {
    deadline = parseLooseDate(args.deadline);
    if (!deadline) return fail(`Tanggal “${args.deadline}” tidak valid (pakai YYYY-MM-DD).`);
    if (deadline <= todayISO() && deadline !== prev?.deadline) return fail('Tenggat harus setelah hari ini.');
  }

  if (!prev) {
    const goal = { id: createGoalId('ai_g'), label, target, deadline, entries: [] };
    return {
      ok: true,
      title: 'Buat target tabungan',
      icon: 'savings',
      lines: [`${label}: ${formatCurrency(target)}${deadline ? ` sampai ${shortDate(deadline)}` : ''}`],
      apply: () => {
        dispatch({ type: 'SAVE_GOAL', payload: goal });
        return {
          result: { ok: true, goal: publicGoal(goal) },
          undo: () => {
            const cur = latest().goals.find((g) => g.id === goal.id);
            if (!cur || cur.entries.length) return 0; // sudah diisi pengguna: jangan ikut terhapus
            dispatch({ type: 'DELETE_GOAL', payload: goal.id });
            return 1;
          },
        };
      },
    };
  }

  const patch = Object.fromEntries(Object.entries({ label, target, deadline }).filter(([k, v]) => prev[k] !== v));
  if (!Object.keys(patch).length) return fail('Tidak ada yang berubah.');
  const changes = [];
  if ('label' in patch) changes.push(`nama → ${label}`);
  if ('target' in patch) changes.push(`jumlah ${formatCurrency(prev.target)} → ${formatCurrency(target)}`);
  if ('deadline' in patch) changes.push(deadline ? `tenggat → ${shortDate(deadline)}` : 'tenggat dihapus');
  return {
    ok: true,
    title: 'Ubah target tabungan',
    icon: 'savings',
    lines: [`${prev.label}: ${changes.join(', ')}`],
    apply: () => {
      const cur = latest().goals.find((g) => g.id === prev.id);
      if (!cur) throw new Error('Target itu sudah tidak ada.');
      const before = pick(cur, Object.keys(patch));
      dispatch({ type: 'SAVE_GOAL', payload: { id: prev.id, ...patch } });
      return {
        result: { ok: true, goal: publicGoal({ ...cur, ...patch }) },
        undo: () => {
          const fresh = latest().goals.find((g) => g.id === prev.id);
          const restore = fresh ? revert(fresh, patch, before) : {};
          if (!Object.keys(restore).length) return 0;
          dispatch({ type: 'SAVE_GOAL', payload: { id: prev.id, ...restore } });
          return 1;
        },
      };
    },
  };
};

const addSavings = (args, { state, latest, dispatch }) => {
  const goal = state.goals.find((g) => g.id === String(args.id));
  if (!goal) return fail(`Target id ${args.id} tidak ditemukan. Cari dulu dengan get_goals.`);
  const amount = Number.isFinite(args.amount) ? Math.round(args.amount) : NaN;
  if (!amount || Math.abs(amount) > MAX_GOAL) return fail('Nominal tidak valid.');
  const tooMuch = (g) => amount < 0 && -amount > savedOf(g);
  if (tooMuch(goal)) return fail(`Yang terkumpul baru ${formatCurrency(savedOf(goal))}.`);
  return {
    ok: true,
    title: amount > 0 ? 'Tabung ke target' : 'Ambil dari target',
    icon: 'savings',
    lines: [`${goal.label}: ${formatCurrency(Math.abs(amount))} ${amount > 0 ? 'ditabung' : 'diambil'}`],
    apply: () => {
      const cur = latest().goals.find((g) => g.id === goal.id);
      if (!cur) throw new Error('Target itu sudah tidak ada.');
      if (tooMuch(cur)) throw new Error('Tabungannya sudah tidak cukup.');
      const entry = { id: createGoalId('ai_e'), amount, date: todayISO() };
      dispatch({ type: 'ADD_GOAL_ENTRY', payload: { goalId: goal.id, entry } });
      return {
        result: { ok: true, goal: publicGoal({ ...cur, entries: [...cur.entries, entry] }) },
        undo: () => {
          const fresh = latest().goals.find((g) => g.id === goal.id);
          if (!fresh?.entries.some((e) => e.id === entry.id)) return 0;
          dispatch({ type: 'DELETE_GOAL_ENTRY', payload: { goalId: goal.id, entryId: entry.id } });
          return 1;
        },
      };
    },
  };
};

// Hapus satu aturan / target; Urungkan mengembalikan versi terakhirnya
const remove = ({ list, id, missing, title, describe, del, save }, { state, latest, dispatch }) => {
  const item = state[list].find((x) => x.id === String(id));
  if (!item) return fail(missing);
  return {
    ok: true,
    title,
    icon: 'delete',
    danger: true,
    lines: [describe(item)],
    apply: () => {
      const cur = latest()[list].find((x) => x.id === item.id);
      if (!cur) throw new Error('Data itu sudah tidak ada.');
      dispatch({ type: del, payload: cur.id });
      return {
        result: { ok: true, deleted: 1 },
        undo: () => {
          if (latest()[list].some((x) => x.id === cur.id)) return 0;
          dispatch({ type: save, payload: cur });
          return 1;
        },
      };
    },
  };
};

export const preparePlanTool = (name, args, ctx) => {
  switch (name) {
    case 'save_recurring': return saveRecurring(args, ctx);
    case 'save_goal': return saveGoal(args, ctx);
    case 'add_goal_savings': return addSavings(args, ctx);
    case 'delete_recurring':
      return remove({
        list: 'recurring', id: args.id, del: 'DELETE_RECURRING', save: 'SAVE_RECURRING', title: 'Hapus transaksi berulang',
        missing: `Transaksi berulang id ${args.id} tidak ditemukan. Cari dulu dengan get_recurring.`,
        describe: (r) => `${recurringName(r)}: ${formatCurrency(r.amount)} tiap tanggal ${r.day}. Yang sudah tercatat tidak berubah.`,
      }, ctx);
    case 'delete_goal':
      return remove({
        list: 'goals', id: args.id, del: 'DELETE_GOAL', save: 'SAVE_GOAL', title: 'Hapus target tabungan',
        missing: `Target id ${args.id} tidak ditemukan. Cari dulu dengan get_goals.`,
        describe: (g) => `${g.label}: terkumpul ${formatCurrency(savedOf(g))} dari ${formatCurrency(g.target)}`,
      }, ctx);
    default: return null;
  }
};
