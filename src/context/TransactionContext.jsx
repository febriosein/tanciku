import React, { createContext, useCallback, useContext, useReducer, useEffect, useRef, useState } from 'react';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { parseISODate, daysAgoISO, todayISO } from '../utils/formatDate';
import { DEFAULT_WALLETS, getFallbackWallet } from '../utils/wallets';
import { getCategoryById } from '../utils/categories';
import { normalizeTransactions, normalizeWallets, normalizeProfile, ensureWalletsForTransactions } from '../utils/sanitize';
import { matchesPeriod } from '../utils/period';
import { normalizeBudgets } from '../utils/budget';
import { normalizeRecurring, runRecurring } from '../utils/recurring';
import { normalizeGoals } from '../utils/goals';
import { quarantineItems, quarantineRaw } from '../utils/quarantine';

// ===== INITIAL SAMPLE DATA =====
const SAMPLE_TRANSACTIONS = [
  { id: '1', type: 'income', category: 'salary', amount: 8000000, date: '2026-08-01', note: 'Gaji bulan Agustus', wallet: 'bca' },
  { id: '2', type: 'expense', category: 'food', amount: 85000, date: '2026-08-02', note: 'Makan siang', wallet: 'cash' },
  { id: '3', type: 'expense', category: 'transport', amount: 50000, date: '2026-08-03', note: 'Bensin motor', wallet: 'cash' },
  { id: '4', type: 'income', category: 'freelance', amount: 1500000, date: '2026-08-04', note: 'Project desain logo', wallet: 'bca' },
  { id: '5', type: 'expense', category: 'bills', amount: 350000, date: '2026-08-05', note: 'Listrik & Internet', wallet: 'bca' },
  { id: '6', type: 'expense', category: 'shopping', amount: 450000, date: '2026-08-06', note: 'Belanja bulanan', wallet: 'gopay' },
  { id: '7', type: 'expense', category: 'entertainment', amount: 120000, date: '2026-08-07', note: 'Netflix', wallet: 'gopay' },
  { id: '8', type: 'income', category: 'investment', amount: 250000, date: '2026-07-28', note: 'Dividen reksa dana', wallet: 'bca' },
  { id: '9', type: 'expense', category: 'health', amount: 180000, date: '2026-07-25', note: 'Vitamin & obat', wallet: 'cash' },
  { id: '10', type: 'expense', category: 'food', amount: 65000, date: '2026-07-20', note: 'Kopi & snack', wallet: 'gopay' },
  { id: '11', type: 'income', category: 'salary', amount: 8000000, date: '2026-07-01', note: 'Gaji bulan Juli', wallet: 'bca' },
  { id: '12', type: 'expense', category: 'education', amount: 299000, date: '2026-07-15', note: 'Kursus online Udemy', wallet: 'bca' },
  { id: '13', type: 'income', category: 'freelance', amount: 2000000, date: '2026-06-20', note: 'Pembuatan website', wallet: 'bca' },
  { id: '14', type: 'income', category: 'salary', amount: 8000000, date: '2026-06-01', note: 'Gaji bulan Juni', wallet: 'bca' },
  { id: '15', type: 'expense', category: 'shopping', amount: 750000, date: '2026-06-10', note: 'Baju baru', wallet: 'cash' },
];

const DEFAULT_PROFILE = {
  name: '',
  currency: 'IDR',
};

// Dihitung saat dipanggil (bukan saat modul dimuat) agar selalu memakai tanggal hari ini
const getDefaultFilter = () => ({
  mode: 'month',
  month: new Date().getMonth(),
  year: new Date().getFullYear(),
  startDate: daysAgoISO(29),
  endDate: todayISO(),
  category: 'all',
  type: 'all',
  wallet: 'all',
  search: '',
  minAmount: '',
  maxAmount: '',
  sortBy: 'date-desc',
});

const SORT_OPTIONS = ['date-desc', 'date-asc', 'amount-desc', 'amount-asc'];

// Periode & filter selalu mulai dari "bulan ini" setiap aplikasi dibuka.
// Hanya urutan yang diingat, supaya tidak ada filter lama yang tersembunyi.
const restoreFilter = (saved) => {
  const filter = getDefaultFilter();
  if (saved && SORT_OPTIONS.includes(saved.sortBy)) filter.sortBy = saved.sortBy;
  return filter;
};

const getDefaultWalletId = (wallets) =>
  (wallets.find((w) => w.isDefault) || wallets[0])?.id || 'cash';

// ID unik walau beberapa item dibuat pada milidetik yang sama
const createId = (prefix = '') =>
  `${prefix}${Date.now()}${Math.random().toString(36).slice(2, 7)}`;

// ===== CONTEXT =====
const TransactionContext = createContext(null);

// ===== REDUCER =====
const transactionReducer = (state, action) => {
  switch (action.type) {
    case 'SET_TRANSACTIONS':
      return { ...state, transactions: action.payload };

    case 'RESET_TRANSACTIONS':
      return {
        ...state,
        transactions: SAMPLE_TRANSACTIONS,
        wallets: DEFAULT_WALLETS,
      };

    case 'ADD_TRANSACTION': {
      const defaultWalletId = getDefaultWalletId(state.wallets);
      // ID boleh diberikan (mis. oleh asisten AI agar bisa diurungkan); harus unik
      const requestedId = action.payload.id && !state.transactions.some((t) => t.id === action.payload.id)
        ? String(action.payload.id)
        : null;
      const newTransaction = {
        ...action.payload,
        id: requestedId || createId(),
        wallet: action.payload.wallet || defaultWalletId,
      };
      return { ...state, transactions: [newTransaction, ...state.transactions] };
    }

    case 'UPDATE_TRANSACTION': {
      const updated = state.transactions.map((t) =>
        t.id === action.payload.id ? { ...t, ...action.payload } : t
      );
      return { ...state, transactions: updated };
    }

    case 'DELETE_TRANSACTION': {
      return {
        ...state,
        transactions: state.transactions.filter((t) => t.id !== action.payload),
      };
    }

    case 'DELETE_MULTIPLE_TRANSACTIONS': {
      const idsToDelete = new Set(action.payload);
      return {
        ...state,
        transactions: state.transactions.filter((t) => !idsToDelete.has(t.id)),
      };
    }

    case 'CHANGE_MULTIPLE_WALLET': {
      const { ids, wallet } = action.payload;
      const targetIds = new Set(ids);
      return {
        ...state,
        transactions: state.transactions.map((t) =>
          targetIds.has(t.id) ? { ...t, wallet } : t
        ),
      };
    }

    case 'CHANGE_MULTIPLE_CATEGORY': {
      const { ids, category } = action.payload;
      const targetIds = new Set(ids);
      return {
        ...state,
        transactions: state.transactions.map((t) =>
          targetIds.has(t.id) ? { ...t, category } : t
        ),
      };
    }

    case 'RESTORE_TRANSACTION': {
      const existing = state.transactions.find((t) => t.id === action.payload.id);
      if (existing) return state;
      return {
        ...state,
        transactions: [action.payload, ...state.transactions],
      };
    }

    // ===== WALLET ACTIONS =====
    case 'SET_WALLETS': {
      // Filter dompet yang tidak ada lagi dikembalikan ke "Semua dompet"
      const walletStillExists = action.payload.some((w) => w.id === state.filter.wallet);
      return {
        ...state,
        wallets: action.payload,
        filter: walletStillExists ? state.filter : { ...state.filter, wallet: 'all' },
      };
    }

    case 'ADD_WALLET': {
      const newWallet = {
        ...action.payload,
        id: action.payload.id && !state.wallets.some((w) => w.id === action.payload.id)
          ? action.payload.id
          : createId('wallet_'),
        initialBalance: Number(action.payload.initialBalance || 0),
      };
      return { ...state, wallets: [...state.wallets, newWallet] };
    }

    case 'UPDATE_WALLET': {
      const updatedWallets = state.wallets.map((w) =>
        w.id === action.payload.id
          ? { ...w, ...action.payload, initialBalance: Number(action.payload.initialBalance || 0) }
          : w
      );
      return { ...state, wallets: updatedWallets };
    }

    case 'DELETE_WALLET': {
      const fallback = getFallbackWallet(state.wallets, action.payload);
      if (!fallback) return state; // dompet terakhir tidak boleh dihapus
      // Transaksi tanpa field dompet dihitung sebagai 'cash', jadi ikut dipindahkan
      const remappedTransactions = state.transactions.map((t) =>
        (t.wallet || 'cash') === action.payload ? { ...t, wallet: fallback.id } : t
      );
      const filteredWallets = state.wallets.filter((w) => w.id !== action.payload);
      return {
        ...state,
        transactions: remappedTransactions,
        wallets: filteredWallets,
        recurring: state.recurring.map((r) => (r.wallet === action.payload ? { ...r, wallet: fallback.id } : r)),
        filter: state.filter.wallet === action.payload
          ? { ...state.filter, wallet: 'all' }
          : state.filter,
      };
    }

    case 'SET_FILTER':
      return { ...state, filter: { ...state.filter, ...action.payload } };

    case 'RESET_FILTER':
      return { ...state, filter: getDefaultFilter() };

    case 'SET_PROFILE':
      return { ...state, profile: { ...state.profile, ...action.payload } };

    // Anggaran bulanan per kategori. SET = ganti semua; UPDATE = hanya kategori yang disebut (0 = hapus)
    case 'SET_BUDGETS':
      return { ...state, budgets: normalizeBudgets(action.payload) };

    case 'UPDATE_BUDGETS':
      return { ...state, budgets: normalizeBudgets({ ...state.budgets, ...action.payload }) };

    // Transaksi berulang. RUN mencatat semua yang sudah jatuh tempo sampai hari ini
    case 'SET_RECURRING':
      return { ...state, recurring: normalizeRecurring(action.payload, todayISO()) };

    case 'SAVE_RECURRING': {
      const [rule] = normalizeRecurring([action.payload], todayISO());
      if (!rule) return state;
      const exists = state.recurring.some((r) => r.id === rule.id);
      return {
        ...state,
        recurring: exists ? state.recurring.map((r) => (r.id === rule.id ? rule : r)) : [...state.recurring, rule],
      };
    }

    case 'DELETE_RECURRING':
      return { ...state, recurring: state.recurring.filter((r) => r.id !== action.payload) };

    case 'RUN_RECURRING': {
      const { created, recurring } = runRecurring(state, action.payload);
      if (recurring === state.recurring) return state;
      return { ...state, recurring, transactions: created.length ? [...created, ...state.transactions] : state.transactions };
    }

    // Target tabungan
    case 'SET_GOALS':
      return { ...state, goals: normalizeGoals(action.payload) };

    case 'SAVE_GOAL': {
      const exists = state.goals.some((g) => g.id === action.payload.id);
      return {
        ...state,
        goals: normalizeGoals(exists
          ? state.goals.map((g) => (g.id === action.payload.id ? { ...g, ...action.payload } : g))
          : [...state.goals, action.payload]),
      };
    }

    case 'DELETE_GOAL':
      return { ...state, goals: state.goals.filter((g) => g.id !== action.payload) };

    case 'ADD_GOAL_ENTRY':
      return {
        ...state,
        goals: normalizeGoals(state.goals.map((g) =>
          g.id === action.payload.goalId ? { ...g, entries: [...g.entries, action.payload.entry] } : g
        )),
      };

    case 'DELETE_GOAL_ENTRY':
      return {
        ...state,
        goals: state.goals.map((g) =>
          g.id === action.payload.goalId ? { ...g, entries: g.entries.filter((e) => e.id !== action.payload.entryId) } : g
        ),
      };

    // Tanggal berganti saat aplikasi masih terbuka (mis. lewat tengah malam / ganti bulan).
    // Periode yang masih menunjuk "hari itu" ikut maju; periode yang dipilih manual tidak diubah.
    case 'ROLL_PERIOD': {
      const { prevToday, today } = action.payload;
      const prev = parseISODate(prevToday);
      const now = parseISODate(today);
      const f = state.filter;
      let next = null;
      if (f.mode === 'month' && f.month === prev.getMonth() && f.year === prev.getFullYear()) {
        next = { month: now.getMonth(), year: now.getFullYear() };
      } else if (f.mode === 'year' && f.year === prev.getFullYear()) {
        next = { year: now.getFullYear() };
      } else if (f.mode === 'custom' && f.endDate === prevToday) {
        next = { endDate: today };
      }
      return next ? { ...state, filter: { ...f, ...next } } : state;
    }

    default:
      return state;
  }
};

// Setiap transaksi harus punya dompet di daftar dompet. Kalau tidak (mis. dari impor),
// dompetnya dibuat otomatis supaya Total saldo selalu cocok dengan Pemasukan − Pengeluaran.
const reducerWithWalletGuard = (state, action) => {
  const next = transactionReducer(state, action);
  if (next.transactions === state.transactions && next.wallets === state.wallets) return next;
  const wallets = ensureWalletsForTransactions(next.wallets, next.transactions);
  return wallets === next.wallets ? next : { ...next, wallets };
};

// ===== INITIAL STATE =====
const initialState = {
  transactions: [],
  wallets: DEFAULT_WALLETS,
  profile: DEFAULT_PROFILE,
  budgets: {},
  recurring: [],
  goals: [],
  filter: getDefaultFilter(),
};

const STORAGE_KEYS = {
  transactions: 'tanciku_transactions',
  wallets: 'tanciku_wallets',
  profile: 'tanciku_profile',
  budgets: 'tanciku_budgets',
  recurring: 'tanciku_recurring',
  goals: 'tanciku_goals',
};

const parseStored = (raw) => {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

// ===== PROVIDER =====
export const TransactionProvider = ({ children }) => {
  const [savedTransactions, setSavedTransactions] = useLocalStorage(STORAGE_KEYS.transactions, []);
  const [savedWallets, setSavedWallets] = useLocalStorage(STORAGE_KEYS.wallets, DEFAULT_WALLETS);
  const [savedProfile, setSavedProfile] = useLocalStorage(STORAGE_KEYS.profile, DEFAULT_PROFILE);
  const [savedBudgets, setSavedBudgets] = useLocalStorage(STORAGE_KEYS.budgets, {});
  const [savedRecurring, setSavedRecurring] = useLocalStorage(STORAGE_KEYS.recurring, []);
  const [savedGoals, setSavedGoals] = useLocalStorage(STORAGE_KEYS.goals, []);
  const [savedFilter, setSavedFilter] = useLocalStorage('tanciku_filter', null);

  // Data dari penyimpanan selalu dibersihkan dulu: data rusak tidak boleh membuat crash.
  // Tapi data milik pengguna TIDAK dibuang diam-diam: tanggal kosong/rusak diperbaiki, dan yang
  // tidak bisa diperbaiki disimpan terpisah (karantina) sebelum penyimpanan ditulis ulang.
  const [loaded] = useState(() => {
    const result = normalizeTransactions(savedTransactions, { repair: true });
    const transactions = result.items;
    return {
      report: {
        rejected: result.rejected,
        repaired: result.repaired,
        badShape: savedTransactions != null && !Array.isArray(savedTransactions) ? savedTransactions : null,
      },
      state: {
        ...initialState,
        transactions,
        wallets: ensureWalletsForTransactions(normalizeWallets(savedWallets), transactions),
        profile: normalizeProfile(savedProfile),
        budgets: normalizeBudgets(savedBudgets),
        recurring: normalizeRecurring(savedRecurring, todayISO()),
        goals: normalizeGoals(savedGoals),
        filter: restoreFilter(savedFilter),
      },
    };
  });
  const [state, reactDispatch] = useReducer(reducerWithWalletGuard, loaded.state);

  // Amankan data yang ditolak saat dimuat (sebelum efek tulis di bawah menimpa penyimpanan).
  // Pesannya ditampilkan oleh <DataLoadNotice /> lewat loadNotice.
  const loadReportedRef = useRef(false);
  useEffect(() => {
    if (loadReportedRef.current) return;
    loadReportedRef.current = true;
    const { rejected, badShape } = loaded.report;
    if (badShape) quarantineRaw(STORAGE_KEYS.transactions, JSON.stringify(badShape));
    if (rejected.length) quarantineItems(rejected);
  }, [loaded]);
  const [loadNotice] = useState(() => {
    const { rejected, repaired, badShape } = loaded.report;
    const parts = [];
    if (repaired) parts.push(`${repaired} transaksi tanpa tanggal valid diberi tanggal pembuatannya`);
    if (rejected.length || badShape) {
      parts.push(`${rejected.length || 'Sebagian'} data transaksi rusak disimpan terpisah — lihat Pengaturan → Data`);
    }
    return parts.length ? `${parts.join('. ')}.` : null;
  });

  // Salinan state terbaru yang langsung diperbarui saat dispatch, sebelum React merender ulang.
  // Dipakai saat beberapa perubahan dijalankan berturut-turut dalam satu klik (mis. kartu asisten
  // berisi beberapa aksi, atau tombol Urungkan) supaya tiap langkah membaca data yang sudah terkini.
  const latestRef = useRef(state);
  latestRef.current = state;
  const dispatch = useCallback((action) => {
    latestRef.current = reducerWithWalletGuard(latestRef.current, action);
    reactDispatch(action);
  }, []);
  const getLatestState = useCallback(() => latestRef.current, []);

  // Pantau pergantian tanggal selama aplikasi terbuka (tengah malam, ganti bulan/tahun)
  const [today, setToday] = useState(todayISO);
  const prevTodayRef = useRef(today);

  useEffect(() => {
    const check = () => setToday(todayISO());
    const onVisible = () => { if (document.visibilityState === 'visible') check(); };
    const timer = setInterval(check, 30 * 1000);
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  useEffect(() => {
    if (prevTodayRef.current !== today) {
      dispatch({ type: 'ROLL_PERIOD', payload: { prevToday: prevTodayRef.current, today } });
      prevTodayRef.current = today;
    }
  }, [today, dispatch]);

  // Sinkron dengan tab/jendela lain yang membuka Tanciku bersamaan
  useEffect(() => {
    const onStorage = (e) => {
      if (e.storageArea !== window.localStorage) return;
      if (e.key === STORAGE_KEYS.transactions) {
        const synced = normalizeTransactions(parseStored(e.newValue), { repair: true });
        if (synced.rejected.length) quarantineItems(synced.rejected); // jangan sampai hilang saat ditulis ulang
        dispatch({ type: 'SET_TRANSACTIONS', payload: synced.items });
      } else if (e.key === STORAGE_KEYS.wallets) {
        dispatch({ type: 'SET_WALLETS', payload: normalizeWallets(parseStored(e.newValue)) });
      } else if (e.key === STORAGE_KEYS.profile) {
        dispatch({ type: 'SET_PROFILE', payload: normalizeProfile(parseStored(e.newValue)) });
      } else if (e.key === STORAGE_KEYS.budgets) {
        dispatch({ type: 'SET_BUDGETS', payload: parseStored(e.newValue) });
      } else if (e.key === STORAGE_KEYS.recurring) {
        dispatch({ type: 'SET_RECURRING', payload: parseStored(e.newValue) });
      } else if (e.key === STORAGE_KEYS.goals) {
        dispatch({ type: 'SET_GOALS', payload: parseStored(e.newValue) });
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [dispatch]);

  // Sync to localStorage
  useEffect(() => {
    setSavedTransactions(state.transactions);
  }, [state.transactions, setSavedTransactions]);

  useEffect(() => {
    setSavedWallets(state.wallets);
  }, [state.wallets, setSavedWallets]);

  useEffect(() => {
    setSavedProfile(state.profile);
  }, [state.profile, setSavedProfile]);

  useEffect(() => {
    setSavedBudgets(state.budgets);
  }, [state.budgets, setSavedBudgets]);

  useEffect(() => {
    setSavedRecurring(state.recurring);
  }, [state.recurring, setSavedRecurring]);

  useEffect(() => {
    setSavedGoals(state.goals);
  }, [state.goals, setSavedGoals]);

  useEffect(() => {
    setSavedFilter(state.filter);
  }, [state.filter, setSavedFilter]);

  // Derived: filtered transactions based on active filter mode
  const searchQuery = (state.filter.search || '').trim().toLowerCase();
  const walletLabels = Object.fromEntries(state.wallets.map((w) => [w.id, (w.label || '').toLowerCase()]));

  const filteredTransactions = state.transactions.filter((t) => {
    const matchTime = matchesPeriod(t.date, state.filter, today);

    const matchCategory =
      state.filter.category === 'all' || t.category === state.filter.category;

    const matchType =
      state.filter.type === 'all' || t.type === state.filter.type;

    const matchWallet =
      !state.filter.wallet || state.filter.wallet === 'all' || (t.wallet || 'cash') === state.filter.wallet;

    // Cari di catatan, nama kategori (yang dilihat pengguna), dan nama dompet
    const matchSearch =
      !searchQuery ||
      String(t.note || '').toLowerCase().includes(searchQuery) ||
      getCategoryById(t.category).label.toLowerCase().includes(searchQuery) ||
      (walletLabels[t.wallet || 'cash'] || '').includes(searchQuery);

    const matchMinAmount =
      !state.filter.minAmount || t.amount >= Number(state.filter.minAmount);

    const matchMaxAmount =
      !state.filter.maxAmount || t.amount <= Number(state.filter.maxAmount);

    return matchTime && matchCategory && matchType && matchWallet && matchSearch && matchMinAmount && matchMaxAmount;
  });

  // Derived: sorted transactions
  const sortedTransactions = [...filteredTransactions].sort((a, b) => {
    const sortBy = state.filter.sortBy || 'date-desc';
    if (sortBy === 'date-asc') {
      return new Date(a.date) - new Date(b.date);
    } else if (sortBy === 'amount-desc') {
      return b.amount - a.amount;
    } else if (sortBy === 'amount-asc') {
      return a.amount - b.amount;
    }
    // Default: date-desc
    return new Date(b.date) - new Date(a.date);
  });

  // Derived: summary calculations based on filtered transactions
  const income = filteredTransactions
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);

  const expense = filteredTransactions
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);

  const balance = income - expense;

  // Derived: wallet balances calculated dynamically from all transactions
  const walletsWithBalance = state.wallets.map((wallet) => {
    const walletTransactions = state.transactions.filter(
      (t) => (t.wallet || 'cash') === wallet.id
    );
    const wIncome = walletTransactions
      .filter((t) => t.type === 'income')
      .reduce((sum, t) => sum + t.amount, 0);
    const wExpense = walletTransactions
      .filter((t) => t.type === 'expense')
      .reduce((sum, t) => sum + t.amount, 0);
    const currentBalance = (wallet.initialBalance || 0) + wIncome - wExpense;

    return {
      ...wallet,
      balance: currentBalance,
      income: wIncome,
      expense: wExpense,
      transactionCount: walletTransactions.length,
    };
  });

  // Derived: walletBalances dictionary
  const walletBalances = {};
  walletsWithBalance.forEach((w) => {
    walletBalances[w.id] = w.balance;
  });

  // Total balance combining all wallets
  const totalCombinedBalance = walletsWithBalance.reduce(
    (sum, w) => sum + (w.balance || 0),
    0
  );

  const value = {
    transactions: state.transactions,
    filteredTransactions: sortedTransactions,
    rawFilteredTransactions: filteredTransactions,
    wallets: walletsWithBalance,
    walletBalances,
    totalBalance: totalCombinedBalance,
    totalCombinedBalance,
    profile: state.profile,
    budgets: state.budgets,
    recurring: state.recurring,
    goals: state.goals,
    filter: state.filter,
    today,
    summary: { income, expense, balance },
    dispatch,
    getLatestState,
    loadNotice,
  };

  return (
    <TransactionContext.Provider value={value}>
      {children}
    </TransactionContext.Provider>
  );
};

export const useTransactions = () => {
  const context = useContext(TransactionContext);
  if (!context) {
    throw new Error('useTransactions must be used within a TransactionProvider');
  }
  return context;
};
