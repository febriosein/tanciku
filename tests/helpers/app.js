// Memuat kode aplikasi yang SEBENARNYA di Node (lewat Vite, jadi JSX & impor tanpa ekstensi jalan),
// dengan localStorage tiruan dan jam yang bisa diatur.
import { after, mock } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const storage = new Map();
const localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => { storage.set(key, String(value)); },
  removeItem: (key) => { storage.delete(key); },
  clear: () => storage.clear(),
};
globalThis.localStorage = localStorage;
globalThis.window = {
  localStorage,
  innerWidth: 1280,
  addEventListener() {},
  removeEventListener() {},
  dispatchEvent: () => true,
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
};

const vite = await createServer({
  root: fileURLToPath(new URL('../..', import.meta.url)),
  configFile: false,
  logLevel: 'error',
  appType: 'custom',
  cacheDir: 'node_modules/.vite-test',
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, watch: null, hmr: false, ws: false },
});
after(() => vite.close());

export const load = (path) => vite.ssrLoadModule(path);

const React = await import('react');
const { renderToStaticMarkup } = await import('react-dom/server');
export const h = React.createElement;
export const render = (element) => renderToStaticMarkup(element);

/** Atur jam perangkat, mis. setNow('2026-12-31T23:59:00') (waktu setempat). */
export const setNow = (iso) => {
  mock.timers.reset();
  mock.timers.enable({ apis: ['Date'], now: new Date(iso) });
};

const { TransactionProvider, useTransactions } = await load('/src/context/TransactionContext.jsx');

/**
 * Buka aplikasi dengan data tertentu. `ctx()` = isi konteks (total, saldo dompet, ringkasan) setelah
 * semua perubahan; `dispatch` memakai reducer asli; `state()` = data mentah terkini.
 */
export const openApp = (data = {}) => {
  localStorage.clear();
  const save = (d) => Object.entries(d).forEach(([key, value]) => {
    if (value !== undefined) localStorage.setItem(`tanciku_${key}`, typeof value === 'string' ? value : JSON.stringify(value));
  });
  save(data);

  let current;
  const Probe = () => { current = useTransactions(); return null; };
  const mount = () => render(h(TransactionProvider, null, h(Probe)));
  mount();

  return {
    loadNotice: current.loadNotice,
    dispatch: (action) => current.dispatch(action),
    state: () => current.getLatestState(),
    ctx: () => {
      const { transactions, wallets, budgets, recurring, goals, profile } = current.getLatestState();
      save({ transactions, wallets, budgets, recurring, goals, profile });
      mount();
      return current;
    },
  };
};

let counter = 0;
export const tx = (type, amount, date, extra = {}) => {
  counter += 1;
  return { id: `t${counter}`, type, amount, date, category: type === 'income' ? 'salary' : 'food', note: '', wallet: 'cash', ...extra };
};

export const WALLETS = [
  { id: 'cash', label: 'Utama', icon: 'wallet', color: '#10b981', initialBalance: 0, isDefault: true },
  { id: 'other_wallet', label: 'Lainnya', icon: 'credit_card', color: '#64748b', initialBalance: 0 },
];

/** formatCurrency memakai spasi tak terpisah; disamakan supaya teks harapan mudah ditulis. */
export const plain = (text) => (typeof text === 'string' ? text.replace(/[\u00a0\u202f]/g, ' ').replace(/\u2060/g, '') : text);
