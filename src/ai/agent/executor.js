// Menjalankan tools asisten terhadap data aplikasi.
// Argumen dari AI selalu divalidasi ulang; perubahan data disiapkan dulu (prepare) dan baru
// diterapkan setelah pengguna menyetujui kartu aksi, lengkap dengan fungsi urungkan.
import { getCategoryById } from '../../utils/categories';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatMonthLabel, parseISODate, todayISO } from '../../utils/formatDate';
import { getFallbackWallet } from '../../utils/wallets';
import { toAmount } from '../../utils/sanitize';
import { MAX_BUDGET, budgetPeriod, budgetRows, budgetTotals } from '../../utils/budget';
import { toDraft, MAX_AI_AMOUNT, MAX_NOTE, parseLooseDate, resolveCategory, resolveWallet } from '../drafts';
import { ALL_CATEGORY_IDS, EXPENSE_CATEGORY_IDS, INCOME_CATEGORY_IDS, defaultWalletId } from '../appContext';
import { preparePlanTool, runPlanTool } from './plans';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const isISO = (v) => typeof v === 'string' && ISO.test(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const fail = (error) => ({ ok: false, error });
const present = (v) => v !== undefined && v !== null && v !== '';
// Nilai field transaksi seperti yang dipakai aplikasi (transaksi tanpa dompet = 'cash')
const fieldOf = (t, key) => (key === 'wallet' ? t.wallet || 'cash' : key === 'note' ? t.note || '' : t[key]);

const newId = (prefix) => `${prefix}${Date.now()}${Math.random().toString(36).slice(2, 7)}`;

const shortDate = (iso) =>
  parseISODate(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });

const walletLabel = (wallets, id) => wallets.find((w) => w.id === (id || 'cash'))?.label || id || 'Utama';
const typeLabel = (type) => (type === 'income' ? 'Pemasukan' : 'Pengeluaran');
const txName = (t) => (t.note ? `“${t.note}”` : getCategoryById(t.category).label);

const describeTx = (t, wallets) =>
  `${typeLabel(t.type)} ${formatCurrency(t.amount)} · ${getCategoryById(t.category).label} · ${walletLabel(wallets, t.wallet)} · ${shortDate(t.date)}${t.note ? ` · “${t.note}”` : ''}`;

const publicTx = (t, wallets) => ({
  id: t.id,
  date: t.date,
  type: t.type,
  amount: t.amount,
  category: t.category,
  category_label: getCategoryById(t.category).label,
  wallet: t.wallet || 'cash',
  wallet_label: walletLabel(wallets, t.wallet),
  note: t.note || '',
});

// Field dompet yang disimpan (walletsWithBalance dari context membawa field turunan)
const cleanWallet = (w) => {
  const { balance, income, expense, transactionCount, ...rest } = w; // eslint-disable-line no-unused-vars
  return rest;
};

const matches = (t, a, wallets) => {
  if (isISO(a.start_date) && t.date < a.start_date) return false;
  if (isISO(a.end_date) && t.date > a.end_date) return false;
  if (a.type && t.type !== a.type) return false;
  if (a.category && t.category !== a.category) return false;
  if (a.wallet && (t.wallet || 'cash') !== a.wallet) return false;
  if (isNum(a.min_amount) && t.amount < a.min_amount) return false;
  if (isNum(a.max_amount) && t.amount > a.max_amount) return false;
  if (a.search) {
    const q = String(a.search).toLowerCase();
    const hay = `${t.note || ''} ${getCategoryById(t.category).label} ${walletLabel(wallets, t.wallet)}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
};

const SORTERS = {
  date_desc: (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0),
  date_asc: (a, b) => (a.date > b.date ? 1 : a.date < b.date ? -1 : 0),
  amount_desc: (a, b) => b.amount - a.amount,
  amount_asc: (a, b) => a.amount - b.amount,
};

const PAGES = {
  beranda: { path: '/', label: 'Beranda' },
  transaksi: { path: '/transactions', label: 'Transaksi' },
  statistik: { path: '/statistics', label: 'Statistik' },
  pengaturan: { path: '/settings', label: 'Pengaturan' },
  asisten: { path: '/assistant', label: 'Asisten' },
};

const PERIOD_LABEL = {
  '7days': '7 hari terakhir',
  '30days': '30 hari terakhir',
  all: 'Semua waktu',
};

/**
 * @param {object} api
 * @param {() => {transactions: object[], wallets: object[], budgets: object}} api.getState - data terbaru
 * @param {() => {transactions: object[], wallets: object[]}} [api.getLatest] - data terkini tanpa menunggu render
 * @param {Function} api.dispatch
 * @param {(path: string) => void} api.navigate
 * @param {(theme: 'light'|'dark') => void} api.setTheme
 * @param {(hidden: boolean) => void} api.setHideBalance
 */
export const createExecutor = (api) => {
  // Data terkini (termasuk perubahan yang baru saja di-dispatch dalam klik yang sama)
  const latest = () => (api.getLatest ? api.getLatest() : api.getState());

  // ======================= READ & APP: langsung dijalankan =======================
  const run = (name, args = {}) => {
    const { transactions, wallets } = api.getState();

    switch (name) {
      case 'get_summary': {
        const today = todayISO();
        const a = {
          ...args,
          start_date: isISO(args.start_date) ? args.start_date : `${today.slice(0, 8)}01`,
          end_date: isISO(args.end_date) ? args.end_date : today,
        };
        const list = transactions.filter((t) => matches(t, a, wallets));
        const income = list.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
        const expense = list.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
        const byCat = {};
        list.filter((t) => t.type === 'expense').forEach((t) => {
          byCat[t.category] = (byCat[t.category] || 0) + t.amount;
        });
        // Semua kategori (bukan hanya yang teratas), supaya rincian AI selalu lengkap & jumlahnya cocok
        const categories = Object.entries(byCat)
          .sort((x, y) => y[1] - x[1])
          .map(([id, total]) => ({
            category: id,
            label: getCategoryById(id).label,
            total,
            percent: expense ? Math.round((total / expense) * 100) : 0,
          }));
        return {
          ok: true,
          start_date: a.start_date,
          end_date: a.end_date,
          income,
          expense,
          balance: income - expense,
          transaction_count: list.length,
          expense_by_category: categories,
        };
      }

      case 'list_transactions': {
        const limit = Math.min(50, Math.max(1, Number.isInteger(args.limit) ? args.limit : 20));
        const sorter = SORTERS[args.sort] || SORTERS.date_desc;
        const list = transactions.filter((t) => matches(t, args, wallets)).sort(sorter);
        return {
          ok: true,
          total_matches: list.length,
          shown: Math.min(limit, list.length),
          transactions: list.slice(0, limit).map((t) => publicTx(t, wallets)),
        };
      }

      case 'get_wallets':
        return {
          ok: true,
          total_balance: wallets.reduce((s, w) => s + (w.balance || 0), 0),
          wallets: wallets.map((w) => ({
            id: w.id,
            label: w.label,
            balance: w.balance || 0,
            initial_balance: w.initialBalance || 0,
            is_default: Boolean(w.isDefault),
            transaction_count: w.transactionCount || 0,
          })),
        };

      case 'get_budgets': {
        const today = todayISO();
        const { key } = budgetPeriod(null, today);
        const rows = budgetRows(api.getState().budgets || {}, transactions, key);
        if (!rows.length) return { ok: true, month: key, budgets: [], message: 'Belum ada anggaran.' };
        const totals = budgetTotals(rows);
        return {
          ok: true,
          month: key,
          budgets: rows.map((r) => ({
            category: r.category,
            label: r.label,
            limit: r.limit,
            spent: r.spent,
            remaining: r.remaining,
            percent_used: r.percent,
          })),
          total_limit: totals.limit,
          total_spent: totals.spent,
          total_remaining: totals.remaining,
        };
      }

      case 'navigate': {
        const page = PAGES[args.page];
        if (!page) return fail('Halaman tidak dikenal.');
        api.navigate(page.path);
        return { ok: true, opened: args.page, event: `Membuka ${page.label}`, icon: 'open_in_new' };
      }

      case 'set_filter': {
        const now = new Date();
        const period = args.period;
        if (!['month', '7days', '30days', 'year', 'custom', 'all'].includes(period)) return fail('Periode tidak dikenal.');
        if (args.category && !ALL_CATEGORY_IDS.includes(args.category)) return fail('Kategori tidak dikenal.');
        if (args.wallet && !wallets.some((w) => w.id === args.wallet)) return fail('Dompet tidak dikenal.');

        const payload = {
          mode: period,
          type: args.type === 'income' || args.type === 'expense' ? args.type : 'all',
          category: args.category || 'all',
          wallet: args.wallet || 'all',
          search: typeof args.search === 'string' ? args.search : '',
          minAmount: '',
          maxAmount: '',
        };
        let periodLabel = PERIOD_LABEL[period];
        if (period === 'month') {
          payload.month = Number.isInteger(args.month) && args.month >= 1 && args.month <= 12 ? args.month - 1 : now.getMonth();
          payload.year = Number.isInteger(args.year) ? args.year : now.getFullYear();
          periodLabel = formatMonthLabel(payload.year, payload.month);
        } else if (period === 'year') {
          payload.year = Number.isInteger(args.year) ? args.year : now.getFullYear();
          periodLabel = `Tahun ${payload.year}`;
        } else if (period === 'custom') {
          if (!isISO(args.start_date) || !isISO(args.end_date)) return fail('start_date dan end_date wajib untuk period=custom.');
          payload.startDate = args.start_date;
          payload.endDate = args.end_date;
          periodLabel = `${shortDate(args.start_date)} – ${shortDate(args.end_date)}`;
        }

        api.dispatch({ type: 'SET_FILTER', payload });
        if (args.open_transactions !== false) api.navigate('/transactions');

        const parts = [periodLabel];
        if (payload.type !== 'all') parts.push(typeLabel(payload.type));
        if (payload.category !== 'all') parts.push(getCategoryById(payload.category).label);
        if (payload.wallet !== 'all') parts.push(walletLabel(wallets, payload.wallet));
        if (payload.search) parts.push(`“${payload.search}”`);
        return { ok: true, applied: parts.join(' · '), event: `Filter: ${parts.join(' · ')}`, icon: 'filter_list' };
      }

      case 'set_theme': {
        if (args.theme !== 'light' && args.theme !== 'dark') return fail('Tema tidak dikenal.');
        api.setTheme(args.theme);
        return { ok: true, theme: args.theme, event: args.theme === 'dark' ? 'Mode gelap aktif' : 'Mode terang aktif', icon: args.theme === 'dark' ? 'dark_mode' : 'light_mode' };
      }

      case 'set_hide_balance': {
        const hidden = Boolean(args.hidden);
        api.setHideBalance(hidden);
        return { ok: true, hidden, event: hidden ? 'Saldo disembunyikan' : 'Saldo ditampilkan', icon: hidden ? 'visibility_off' : 'visibility' };
      }

      default:
        return runPlanTool(name, api.getState()) || fail(`Tool ${name} tidak dikenal.`);
    }
  };

  // ======================= WRITE: disiapkan, menunggu persetujuan =======================
  // Kartu bisa disetujui beberapa saat kemudian, dan pengguna bisa mengubah data di sela-selanya.
  // Karena itu apply() & undo() selalu membaca data TERBARU dan hanya menyentuh field yang
  // memang diubah AI — perubahan pengguna di antaranya tidak tertimpa.
  const prepare = (name, args = {}) => {
    const { transactions, wallets } = api.getState();

    switch (name) {
      case 'add_transactions': {
        const list = Array.isArray(args.transactions) ? args.transactions : [];
        if (!list.length) return fail('Tidak ada transaksi untuk ditambahkan.');
        if (list.length > 50) return fail('Maksimal 50 transaksi sekaligus.');
        const drafts = [];
        for (const t of list) {
          const draft = toDraft(t, { wallets });
          if (!draft) return fail('Ada transaksi yang tidak valid (periksa nominal dan jenisnya).');
          if (present(t?.date) && !parseLooseDate(t.date)) {
            return fail(`Tanggal “${t.date}” tidak valid (pakai YYYY-MM-DD).`);
          }
          if (present(t?.wallet) && !resolveWallet(t.wallet, wallets)) {
            return fail(`Dompet “${t.wallet}” tidak ditemukan. Pakai id dari get_wallets.`);
          }
          if (present(t?.category) && !resolveCategory(t.category, draft.type)) {
            return fail(`Kategori “${t.category}” tidak dikenal untuk ${typeLabel(draft.type).toLowerCase()}.`);
          }
          drafts.push(draft);
        }
        return {
          ok: true,
          title: drafts.length > 1 ? `Tambah ${drafts.length} transaksi` : 'Tambah transaksi',
          icon: 'add_circle',
          lines: drafts.map((d) => describeTx(d, wallets)),
          apply: () => {
            const now = latest();
            // Dompet tujuan dihapus sebelum kartu disetujui → pakai dompet utama
            const final = drafts.map((d) => ({
              ...d,
              id: newId('ai_'),
              wallet: now.wallets.some((w) => w.id === d.wallet) ? d.wallet : defaultWalletId(now.wallets),
            }));
            final.forEach((t) => api.dispatch({ type: 'ADD_TRANSACTION', payload: t }));
            return {
              result: { ok: true, added: final },
              undo: () => {
                const ids = new Set(final.map((t) => t.id));
                const existing = latest().transactions.filter((t) => ids.has(t.id)).length;
                if (existing) api.dispatch({ type: 'DELETE_MULTIPLE_TRANSACTIONS', payload: [...ids] });
                return existing;
              },
            };
          },
        };
      }

      case 'update_transactions': {
        const updates = Array.isArray(args.updates) ? args.updates : [];
        if (!updates.length) return fail('Tidak ada perubahan.');
        const today = todayISO();
        const plans = [];
        for (const u of updates) {
          const prev = transactions.find((t) => t.id === String(u?.id));
          if (!prev) return fail(`Transaksi id ${u?.id} tidak ditemukan. Cari dulu dengan list_transactions.`);
          const patch = {};

          if (present(u.type)) {
            const type = String(u.type).trim().toLowerCase();
            if (type !== 'income' && type !== 'expense') return fail(`Jenis “${u.type}” tidak dikenal (pakai income/expense).`);
            if (type !== prev.type) patch.type = type;
          }
          const type = patch.type || prev.type;

          if (present(u.amount)) {
            const amount = toAmount(u.amount);
            if (!(amount > 0) || amount > MAX_AI_AMOUNT) return fail(`Nominal “${u.amount}” tidak valid.`);
            if (amount !== prev.amount) patch.amount = amount;
          }

          if (present(u.category)) {
            const category = resolveCategory(u.category, type);
            if (!category) return fail(`Kategori “${u.category}” tidak dikenal untuk ${typeLabel(type).toLowerCase()}.`);
            if (category !== prev.category) patch.category = category;
          } else if (patch.type) {
            // Jenis berubah tanpa kategori baru: kategori lama tidak cocok lagi
            const allowed = type === 'income' ? INCOME_CATEGORY_IDS : EXPENSE_CATEGORY_IDS;
            if (!allowed.includes(prev.category)) patch.category = type === 'income' ? 'other_income' : 'other_expense';
          }

          if (present(u.wallet)) {
            const wallet = resolveWallet(u.wallet, wallets);
            if (!wallet) return fail(`Dompet “${u.wallet}” tidak ditemukan. Pakai id dari get_wallets.`);
            if (wallet !== (prev.wallet || 'cash')) patch.wallet = wallet;
          }

          if (present(u.date)) {
            const date = parseLooseDate(u.date);
            if (!date) return fail(`Tanggal “${u.date}” tidak valid (pakai YYYY-MM-DD).`);
            if (date > today) return fail('Tanggal transaksi tidak boleh di masa depan.');
            if (date !== prev.date) patch.date = date;
          }

          if (u.note !== undefined && u.note !== null) {
            const note = String(u.note).slice(0, MAX_NOTE);
            if (note !== (prev.note || '')) patch.note = note;
          }

          const next = { ...prev, ...patch };
          const changes = [];
          if ('type' in patch) changes.push(`jenis ${typeLabel(prev.type)} → ${typeLabel(next.type)}`);
          if ('amount' in patch) changes.push(`nominal ${formatCurrency(prev.amount)} → ${formatCurrency(next.amount)}`);
          if ('category' in patch) changes.push(`kategori ${getCategoryById(prev.category).label} → ${getCategoryById(next.category).label}`);
          if ('wallet' in patch) changes.push(`dompet ${walletLabel(wallets, prev.wallet)} → ${walletLabel(wallets, next.wallet)}`);
          if ('date' in patch) changes.push(`tanggal ${shortDate(prev.date)} → ${shortDate(next.date)}`);
          if ('note' in patch) changes.push(`catatan “${prev.note || '-'}” → “${next.note || '-'}”`);
          if (changes.length) plans.push({ id: prev.id, prev, patch, changes });
        }
        if (!plans.length) return fail('Tidak ada yang berubah dari data saat ini.');
        return {
          ok: true,
          title: plans.length > 1 ? `Ubah ${plans.length} transaksi` : 'Ubah transaksi',
          icon: 'edit',
          lines: plans.map((p) => `${txName(p.prev)} (${shortDate(p.prev.date)}): ${p.changes.join(', ')}`),
          apply: () => {
            const now = latest();
            const applied = [];
            const missing = [];
            plans.forEach((p) => {
              const cur = now.transactions.find((t) => t.id === p.id);
              if (!cur) {
                missing.push(p.id);
                return;
              }
              const patch = { ...p.patch };
              if (patch.wallet && !now.wallets.some((w) => w.id === patch.wallet)) delete patch.wallet;
              if (!Object.keys(patch).length) return;
              const before = {};
              Object.keys(patch).forEach((k) => {
                before[k] = fieldOf(cur, k);
              });
              api.dispatch({ type: 'UPDATE_TRANSACTION', payload: { id: p.id, ...patch } });
              applied.push({ id: p.id, patch, before, prevCategory: cur.category, after: { ...cur, ...patch } });
            });
            if (!applied.length) throw new Error('Transaksi yang mau diubah sudah tidak ada.');
            return {
              result: {
                ok: true,
                updated: applied.map((a) => publicTx(a.after, now.wallets)),
                ...(missing.length ? { not_found: missing } : {}),
              },
              undo: () => {
                const fresh = latest();
                let count = 0;
                applied.forEach((a) => {
                  const cur = fresh.transactions.find((t) => t.id === a.id);
                  if (!cur) return;
                  const restore = {};
                  Object.keys(a.patch).forEach((k) => {
                    if (fieldOf(cur, k) !== a.patch[k]) return; // sudah diubah lagi oleh pengguna: biarkan
                    if (k === 'wallet' && !fresh.wallets.some((w) => w.id === a.before.wallet)) return;
                    restore[k] = a.before[k];
                  });
                  if (!Object.keys(restore).length) return;
                  // Jenis dikembalikan tapi kategorinya sudah diubah pengguna: jaga agar kategori
                  // tetap cocok dengan jenisnya (pengeluaran tidak boleh berkategori "Gaji")
                  const type = restore.type ?? cur.type;
                  const category = restore.category ?? cur.category;
                  const allowed = type === 'income' ? INCOME_CATEGORY_IDS : EXPENSE_CATEGORY_IDS;
                  if (!allowed.includes(category)) {
                    restore.category = allowed.includes(a.prevCategory)
                      ? a.prevCategory
                      : type === 'income' ? 'other_income' : 'other_expense';
                  }
                  api.dispatch({ type: 'UPDATE_TRANSACTION', payload: { id: a.id, ...restore } });
                  count += 1;
                });
                return count;
              },
            };
          },
        };
      }

      case 'delete_transactions': {
        const ids = [...new Set((Array.isArray(args.ids) ? args.ids : []).map(String))];
        if (!ids.length) return fail('Tidak ada transaksi yang dipilih.');
        const found = ids.map((id) => transactions.find((t) => t.id === id));
        const missing = ids.filter((_, i) => !found[i]);
        if (missing.length) return fail(`Transaksi id ${missing.join(', ')} tidak ditemukan.`);
        return {
          ok: true,
          title: found.length > 1 ? `Hapus ${found.length} transaksi` : 'Hapus transaksi',
          icon: 'delete',
          danger: true,
          lines: found.map((t) => describeTx(t, wallets)),
          apply: () => {
            // Versi terbaru yang dihapus (termasuk editan pengguna setelah kartu dibuat)
            const now = latest();
            const removed = ids.map((id) => now.transactions.find((t) => t.id === id)).filter(Boolean);
            if (!removed.length) throw new Error('Transaksi yang mau dihapus sudah tidak ada.');
            api.dispatch({ type: 'DELETE_MULTIPLE_TRANSACTIONS', payload: removed.map((t) => t.id) });
            return {
              result: { ok: true, deleted: removed.length },
              undo: () => {
                const fresh = latest();
                const fallback = defaultWalletId(fresh.wallets);
                const back = [...removed].reverse().filter((t) => !fresh.transactions.some((x) => x.id === t.id));
                back.forEach((t) => {
                  const walletExists = fresh.wallets.some((w) => w.id === (t.wallet || 'cash'));
                  api.dispatch({ type: 'RESTORE_TRANSACTION', payload: walletExists ? t : { ...t, wallet: fallback } });
                });
                return back.length;
              },
            };
          },
        };
      }

      case 'add_wallet': {
        const label = String(args.label || '').trim().slice(0, 30);
        if (!label) return fail('Nama dompet wajib diisi.');
        if (wallets.some((w) => w.label.toLowerCase() === label.toLowerCase())) return fail(`Dompet “${label}” sudah ada.`);
        const initial = isNum(args.initial_balance) ? Math.round(args.initial_balance) : 0;
        if (initial < 0 || initial > MAX_AI_AMOUNT) return fail('Saldo awal tidak valid.');
        return {
          ok: true,
          title: 'Tambah dompet',
          icon: 'account_balance_wallet',
          lines: [`Dompet “${label}” · saldo awal ${formatCurrency(initial)}`],
          apply: () => {
            const id = newId('wallet_');
            api.dispatch({
              type: 'ADD_WALLET',
              payload: { id, label, icon: 'account_balance_wallet', color: '#6366F1', initialBalance: initial },
            });
            return {
              result: { ok: true, wallet: { id, label, initial_balance: initial } },
              undo: () => {
                if (!latest().wallets.some((w) => w.id === id)) return 0;
                api.dispatch({ type: 'DELETE_WALLET', payload: id });
                return 1;
              },
            };
          },
        };
      }

      case 'update_wallet': {
        const prev = wallets.find((w) => w.id === args.id) || wallets.find((w) => w.id === resolveWallet(args.id, wallets));
        if (!prev) return fail('Dompet tidak ditemukan.');
        const patch = {};
        const changes = [];
        if (typeof args.label === 'string' && args.label.trim() && args.label.trim().slice(0, 30) !== prev.label) {
          patch.label = args.label.trim().slice(0, 30);
          changes.push(`nama “${prev.label}” → “${patch.label}”`);
        }
        if (isNum(args.initial_balance) && Math.round(args.initial_balance) !== (prev.initialBalance || 0)) {
          const value = Math.round(args.initial_balance);
          if (value < 0 || value > MAX_AI_AMOUNT) return fail('Saldo awal tidak valid.');
          patch.initialBalance = value;
          changes.push(`saldo awal ${formatCurrency(prev.initialBalance || 0)} → ${formatCurrency(value)}`);
        }
        if (!changes.length) return fail('Tidak ada yang berubah.');
        return {
          ok: true,
          title: 'Ubah dompet',
          icon: 'edit',
          lines: [`${prev.label}: ${changes.join(', ')}`],
          apply: () => {
            const cur = latest().wallets.find((w) => w.id === prev.id);
            if (!cur) throw new Error('Dompet sudah tidak ada.');
            const before = { label: cur.label, initialBalance: cur.initialBalance || 0 };
            const next = { ...cleanWallet(cur), ...patch };
            api.dispatch({ type: 'UPDATE_WALLET', payload: next });
            return {
              result: { ok: true, wallet: { id: next.id, label: next.label, initial_balance: next.initialBalance || 0 } },
              undo: () => {
                const w = latest().wallets.find((x) => x.id === prev.id);
                if (!w) return 0;
                const restore = {};
                if ('label' in patch && w.label === patch.label) restore.label = before.label;
                if ('initialBalance' in patch && (w.initialBalance || 0) === patch.initialBalance) {
                  restore.initialBalance = before.initialBalance;
                }
                if (!Object.keys(restore).length) return 0;
                api.dispatch({ type: 'UPDATE_WALLET', payload: { ...cleanWallet(w), ...restore } });
                return Object.keys(restore).length;
              },
            };
          },
        };
      }

      case 'delete_wallet': {
        const wallet = wallets.find((w) => w.id === args.id) || wallets.find((w) => w.id === resolveWallet(args.id, wallets));
        if (!wallet) return fail('Dompet tidak ditemukan.');
        if (wallet.isDefault) return fail('Dompet utama tidak bisa dihapus.');
        const target = getFallbackWallet(wallets, wallet.id);
        if (!target) return fail('Dompet terakhir tidak bisa dihapus.');
        const movedCount = transactions.filter((t) => (t.wallet || 'cash') === wallet.id).length;
        return {
          ok: true,
          title: 'Hapus dompet',
          icon: 'delete',
          danger: true,
          lines: [
            `Dompet “${wallet.label}”`,
            movedCount ? `${movedCount} transaksi dipindahkan ke ${target.label}` : 'Tidak ada transaksi di dompet ini',
            wallet.initialBalance ? `Saldo awal ${formatCurrency(wallet.initialBalance)} ikut terhapus` : null,
          ].filter(Boolean),
          apply: () => {
            const now = latest();
            const index = now.wallets.findIndex((w) => w.id === wallet.id);
            if (index === -1) throw new Error('Dompet sudah tidak ada.');
            const snapshot = cleanWallet(now.wallets[index]);
            const fallback = getFallbackWallet(now.wallets, wallet.id);
            if (!fallback) throw new Error('Dompet terakhir tidak bisa dihapus.');
            const moved = new Set(now.transactions.filter((t) => (t.wallet || 'cash') === wallet.id).map((t) => t.id));
            const movedRules = new Set((now.recurring || []).filter((r) => r.wallet === wallet.id).map((r) => r.id));
            api.dispatch({ type: 'DELETE_WALLET', payload: wallet.id });
            return {
              result: { ok: true, deleted: snapshot.label, moved_transactions: moved.size, moved_to: fallback.label },
              // Hanya dompet ini yang dikembalikan (dompet lain yang dibuat/diubah sesudahnya tetap),
              // lalu transaksinya dipindah balik bila masih berada di dompet pengganti
              undo: () => {
                const fresh = latest();
                let count = 0;
                if (!fresh.wallets.some((w) => w.id === snapshot.id)) {
                  const list = fresh.wallets.map(cleanWallet);
                  list.splice(Math.min(index, list.length), 0, snapshot);
                  api.dispatch({ type: 'SET_WALLETS', payload: list });
                  count += 1;
                }
                fresh.transactions.forEach((t) => {
                  if (moved.has(t.id) && (t.wallet || 'cash') === fallback.id) {
                    api.dispatch({ type: 'UPDATE_TRANSACTION', payload: { id: t.id, wallet: snapshot.id } });
                    count += 1;
                  }
                });
                (fresh.recurring || []).forEach((r) => {
                  if (movedRules.has(r.id) && r.wallet === fallback.id) {
                    api.dispatch({ type: 'SAVE_RECURRING', payload: { ...r, wallet: snapshot.id } });
                  }
                });
                return count;
              },
            };
          },
        };
      }

      case 'set_budgets': {
        const list = Array.isArray(args.budgets) ? args.budgets : [];
        if (!list.length) return fail('Tidak ada anggaran yang diatur.');
        const budgets = api.getState().budgets || {};
        const patch = {};
        for (const b of list) {
          const category = resolveCategory(b?.category, 'expense');
          if (!category) return fail(`Kategori “${b?.category}” bukan kategori pengeluaran.`);
          const amount = isNum(b.amount) && b.amount < 0 ? NaN : toAmount(b.amount);
          if (!(amount >= 0) || amount > MAX_BUDGET) return fail(`Nominal anggaran “${b?.amount}” tidak valid.`);
          patch[category] = amount;
        }
        Object.keys(patch).forEach((id) => {
          if (patch[id] === (budgets[id] || 0)) delete patch[id];
        });
        const ids = Object.keys(patch);
        if (!ids.length) return fail('Tidak ada yang berubah dari anggaran saat ini.');
        return {
          ok: true,
          title: ids.every((id) => !patch[id]) ? 'Hapus anggaran' : 'Atur anggaran',
          icon: 'savings',
          lines: ids.map((id) => {
            const { label } = getCategoryById(id);
            if (!patch[id]) return `${label}: anggaran ${formatCurrency(budgets[id])} dihapus`;
            return budgets[id]
              ? `${label}: ${formatCurrency(budgets[id])} → ${formatCurrency(patch[id])} per bulan`
              : `${label}: ${formatCurrency(patch[id])} per bulan`;
          }),
          apply: () => {
            const now = latest().budgets || {};
            const before = Object.fromEntries(ids.map((id) => [id, now[id] || 0]));
            api.dispatch({ type: 'UPDATE_BUDGETS', payload: patch });
            return {
              result: { ok: true, budgets: ids.map((id) => ({ category: id, label: getCategoryById(id).label, amount: patch[id] })) },
              undo: () => {
                const fresh = latest().budgets || {};
                // Yang sudah diubah lagi oleh pengguna dibiarkan
                const restore = Object.fromEntries(
                  ids.filter((id) => (fresh[id] || 0) === patch[id] && before[id] !== patch[id]).map((id) => [id, before[id]])
                );
                const count = Object.keys(restore).length;
                if (count) api.dispatch({ type: 'UPDATE_BUDGETS', payload: restore });
                return count;
              },
            };
          },
        };
      }

      default:
        return preparePlanTool(name, args, { state: api.getState(), latest, dispatch: api.dispatch }) || fail(`Tool ${name} tidak dikenal.`);
    }
  };

  return { run, prepare };
};
