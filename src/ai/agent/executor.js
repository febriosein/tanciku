// Menjalankan tools asisten terhadap data aplikasi.
// Argumen dari AI selalu divalidasi ulang; perubahan data disiapkan dulu (prepare) dan baru
// diterapkan setelah pengguna menyetujui kartu aksi, lengkap dengan fungsi urungkan.
import { getCategoryById } from '../../utils/categories';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatMonthLabel, parseISODate, todayISO } from '../../utils/formatDate';
import { getFallbackWallet } from '../../utils/wallets';
import { toDraft, MAX_AI_AMOUNT } from '../drafts';
import { ALL_CATEGORY_IDS } from '../appContext';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const isISO = (v) => typeof v === 'string' && ISO.test(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const fail = (error) => ({ ok: false, error });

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
 * @param {() => {transactions: object[], wallets: object[]}} api.getState - data terbaru
 * @param {Function} api.dispatch
 * @param {(path: string) => void} api.navigate
 * @param {(theme: 'light'|'dark') => void} api.setTheme
 * @param {(hidden: boolean) => void} api.setHideBalance
 */
export const createExecutor = (api) => {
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
        const top = Object.entries(byCat)
          .sort((x, y) => y[1] - x[1])
          .slice(0, 5)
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
          top_expense_categories: top,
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
        return fail(`Tool ${name} tidak dikenal.`);
    }
  };

  // ======================= WRITE: disiapkan, menunggu persetujuan =======================
  const prepare = (name, args = {}) => {
    const { transactions, wallets } = api.getState();

    switch (name) {
      case 'add_transactions': {
        const list = Array.isArray(args.transactions) ? args.transactions : [];
        if (!list.length) return fail('Tidak ada transaksi untuk ditambahkan.');
        if (list.length > 50) return fail('Maksimal 50 transaksi sekaligus.');
        const drafts = list.map((t) => toDraft(t, { wallets }));
        const invalid = drafts.filter((d) => !d).length;
        if (invalid) return fail(`${invalid} transaksi tidak valid (periksa nominal dan tanggal).`);
        return {
          ok: true,
          title: drafts.length > 1 ? `Tambah ${drafts.length} transaksi` : 'Tambah transaksi',
          icon: 'add_circle',
          lines: drafts.map((d) => describeTx(d, wallets)),
          apply: () => {
            const ids = drafts.map(() => newId('ai_'));
            drafts.forEach((d, i) => api.dispatch({ type: 'ADD_TRANSACTION', payload: { ...d, id: ids[i] } }));
            return {
              result: { ok: true, added: drafts.map((d, i) => ({ id: ids[i], ...d })) },
              undo: () => api.dispatch({ type: 'DELETE_MULTIPLE_TRANSACTIONS', payload: ids }),
            };
          },
        };
      }

      case 'update_transactions': {
        const updates = Array.isArray(args.updates) ? args.updates : [];
        if (!updates.length) return fail('Tidak ada perubahan.');
        const plans = [];
        for (const u of updates) {
          const prev = transactions.find((t) => t.id === String(u?.id));
          if (!prev) return fail(`Transaksi id ${u?.id} tidak ditemukan. Cari dulu dengan list_transactions.`);
          const merged = { ...prev, wallet: prev.wallet || 'cash' };
          ['type', 'amount', 'category', 'wallet', 'date', 'note'].forEach((k) => {
            if (u[k] !== undefined && u[k] !== null) merged[k] = u[k];
          });
          if (u.type && u.type !== prev.type && !u.category) merged.category = undefined;
          const draft = toDraft(merged, { wallets });
          if (!draft) return fail(`Perubahan untuk ${txName(prev)} tidak valid.`);
          const next = { ...prev, ...draft };
          const changes = [];
          if (next.type !== prev.type) changes.push(`jenis ${typeLabel(prev.type)} → ${typeLabel(next.type)}`);
          if (next.amount !== prev.amount) changes.push(`nominal ${formatCurrency(prev.amount)} → ${formatCurrency(next.amount)}`);
          if (next.category !== prev.category) changes.push(`kategori ${getCategoryById(prev.category).label} → ${getCategoryById(next.category).label}`);
          if ((next.wallet || 'cash') !== (prev.wallet || 'cash')) changes.push(`dompet ${walletLabel(wallets, prev.wallet)} → ${walletLabel(wallets, next.wallet)}`);
          if (next.date !== prev.date) changes.push(`tanggal ${shortDate(prev.date)} → ${shortDate(next.date)}`);
          if ((next.note || '') !== (prev.note || '')) changes.push(`catatan “${prev.note || '-'}” → “${next.note || '-'}”`);
          if (changes.length) plans.push({ prev, next, changes });
        }
        if (!plans.length) return fail('Tidak ada yang berubah dari data saat ini.');
        return {
          ok: true,
          title: plans.length > 1 ? `Ubah ${plans.length} transaksi` : 'Ubah transaksi',
          icon: 'edit',
          lines: plans.map((p) => `${txName(p.prev)} (${shortDate(p.prev.date)}): ${p.changes.join(', ')}`),
          apply: () => {
            plans.forEach((p) => api.dispatch({ type: 'UPDATE_TRANSACTION', payload: p.next }));
            return {
              result: { ok: true, updated: plans.map((p) => publicTx(p.next, wallets)) },
              undo: () => plans.forEach((p) => api.dispatch({ type: 'UPDATE_TRANSACTION', payload: p.prev })),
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
            api.dispatch({ type: 'DELETE_MULTIPLE_TRANSACTIONS', payload: ids });
            return {
              result: { ok: true, deleted: ids.length },
              undo: () => [...found].reverse().forEach((t) => api.dispatch({ type: 'RESTORE_TRANSACTION', payload: t })),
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
              undo: () => api.dispatch({ type: 'DELETE_WALLET', payload: id }),
            };
          },
        };
      }

      case 'update_wallet': {
        const prev = wallets.find((w) => w.id === args.id);
        if (!prev) return fail('Dompet tidak ditemukan.');
        const next = cleanWallet(prev);
        const changes = [];
        if (typeof args.label === 'string' && args.label.trim() && args.label.trim() !== prev.label) {
          next.label = args.label.trim().slice(0, 30);
          changes.push(`nama “${prev.label}” → “${next.label}”`);
        }
        if (isNum(args.initial_balance) && Math.round(args.initial_balance) !== (prev.initialBalance || 0)) {
          const value = Math.round(args.initial_balance);
          if (value < 0 || value > MAX_AI_AMOUNT) return fail('Saldo awal tidak valid.');
          next.initialBalance = value;
          changes.push(`saldo awal ${formatCurrency(prev.initialBalance || 0)} → ${formatCurrency(value)}`);
        }
        if (!changes.length) return fail('Tidak ada yang berubah.');
        return {
          ok: true,
          title: 'Ubah dompet',
          icon: 'edit',
          lines: [`${prev.label}: ${changes.join(', ')}`],
          apply: () => {
            api.dispatch({ type: 'UPDATE_WALLET', payload: next });
            return {
              result: { ok: true, wallet: { id: next.id, label: next.label, initial_balance: next.initialBalance || 0 } },
              undo: () => api.dispatch({ type: 'UPDATE_WALLET', payload: cleanWallet(prev) }),
            };
          },
        };
      }

      case 'delete_wallet': {
        const wallet = wallets.find((w) => w.id === args.id);
        if (!wallet) return fail('Dompet tidak ditemukan.');
        if (wallet.isDefault) return fail('Dompet utama tidak bisa dihapus.');
        const target = getFallbackWallet(wallets, wallet.id);
        if (!target) return fail('Dompet terakhir tidak bisa dihapus.');
        const moved = transactions.filter((t) => (t.wallet || 'cash') === wallet.id).map((t) => t.id);
        return {
          ok: true,
          title: 'Hapus dompet',
          icon: 'delete',
          danger: true,
          lines: [
            `Dompet “${wallet.label}”`,
            moved.length ? `${moved.length} transaksi dipindahkan ke ${target.label}` : 'Tidak ada transaksi di dompet ini',
            wallet.initialBalance ? `Saldo awal ${formatCurrency(wallet.initialBalance)} ikut terhapus` : null,
          ].filter(Boolean),
          apply: () => {
            const prevWallets = api.getState().wallets.map(cleanWallet);
            api.dispatch({ type: 'DELETE_WALLET', payload: wallet.id });
            return {
              result: { ok: true, deleted: wallet.label, moved_transactions: moved.length, moved_to: target.label },
              undo: () => {
                api.dispatch({ type: 'SET_WALLETS', payload: prevWallets });
                moved.forEach((id) => api.dispatch({ type: 'UPDATE_TRANSACTION', payload: { id, wallet: wallet.id } }));
              },
            };
          },
        };
      }

      default:
        return fail(`Tool ${name} tidak dikenal.`);
    }
  };

  return { run, prepare };
};
