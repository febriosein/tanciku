// Definisi tools untuk asisten (format OpenAI function calling)
import { ALL_CATEGORY_IDS, EXPENSE_CATEGORY_IDS } from '../appContext';

// Jenis tool menentukan perlakuannya:
//  read  → dijalankan langsung, hanya membaca data
//  app   → dijalankan langsung, mengatur tampilan aplikasi (tidak mengubah data)
//  write → mengubah data, WAJIB dikonfirmasi pengguna lewat kartu aksi
export const TOOL_KIND = {
  get_summary: 'read',
  list_transactions: 'read',
  get_wallets: 'read',
  get_budgets: 'read',
  get_recurring: 'read',
  get_goals: 'read',
  navigate: 'app',
  set_filter: 'app',
  set_theme: 'app',
  set_hide_balance: 'app',
  add_transactions: 'write',
  update_transactions: 'write',
  delete_transactions: 'write',
  add_wallet: 'write',
  update_wallet: 'write',
  delete_wallet: 'write',
  set_budgets: 'write',
  save_recurring: 'write',
  delete_recurring: 'write',
  save_goal: 'write',
  add_goal_savings: 'write',
  delete_goal: 'write',
};

const fn = (name, description, properties, required = []) => ({
  type: 'function',
  function: {
    name,
    description,
    parameters: { type: 'object', properties, required, additionalProperties: false },
  },
});

const DATE = { type: 'string', description: 'Tanggal format YYYY-MM-DD' };
const TYPE = { type: 'string', enum: ['income', 'expense'] };

export const buildTools = (wallets) => {
  const walletIds = wallets.map((w) => w.id);
  const WALLET = { type: 'string', enum: walletIds, description: 'id dompet' };
  const CATEGORY = { type: 'string', enum: ALL_CATEGORY_IDS, description: 'id kategori' };

  const txFields = {
    type: TYPE,
    amount: { type: 'number', description: 'Nominal rupiah, bilangan bulat positif' },
    category: CATEGORY,
    wallet: WALLET,
    date: DATE,
    note: { type: 'string', description: 'Catatan singkat' },
  };

  return [
    fn('get_summary', 'Total pemasukan, pengeluaran, selisih, jumlah transaksi, dan pengeluaran per kategori (lengkap, dari yang terbesar) pada rentang tanggal.', {
      start_date: DATE,
      end_date: DATE,
      type: TYPE,
      category: CATEGORY,
      wallet: WALLET,
    }, ['start_date', 'end_date']),

    fn('list_transactions', 'Cari transaksi. Pakai untuk menjawab pertanyaan rinci atau mendapatkan id sebelum mengubah/menghapus.', {
      start_date: DATE,
      end_date: DATE,
      type: TYPE,
      category: CATEGORY,
      wallet: WALLET,
      search: { type: 'string', description: 'Kata di catatan, nama kategori, atau nama dompet' },
      min_amount: { type: 'number' },
      max_amount: { type: 'number' },
      sort: { type: 'string', enum: ['date_desc', 'date_asc', 'amount_desc', 'amount_asc'] },
      limit: { type: 'integer', description: 'Maksimal 50, bawaan 20' },
    }),

    fn('get_wallets', 'Daftar dompet beserta saldo saat ini dan total saldo.', {}),

    fn('get_budgets', 'Anggaran bulanan per kategori untuk bulan ini: batas, yang sudah terpakai, dan sisanya.', {}),

    fn('get_recurring', 'Daftar transaksi berulang bulanan: nominal, tanggal tiap bulan, dan jadwal berikutnya.', {}),

    fn('get_goals', 'Daftar target tabungan: jumlah target, yang terkumpul, tenggat, dan yang perlu ditabung per bulan.', {}),

    fn('add_transactions', 'Catat satu atau beberapa transaksi baru. Pengguna akan mengonfirmasi.', {
      transactions: {
        type: 'array',
        items: { type: 'object', properties: txFields, required: ['type', 'amount', 'category', 'date'], additionalProperties: false },
      },
    }, ['transactions']),

    fn('update_transactions', 'Ubah transaksi yang sudah ada (id dari list_transactions). Isi hanya kolom yang berubah. Pengguna akan mengonfirmasi.', {
      updates: {
        type: 'array',
        items: {
          type: 'object',
          properties: { id: { type: 'string' }, ...txFields },
          required: ['id'],
          additionalProperties: false,
        },
      },
    }, ['updates']),

    fn('delete_transactions', 'Hapus transaksi (id dari list_transactions). Pengguna akan mengonfirmasi.', {
      ids: { type: 'array', items: { type: 'string' } },
    }, ['ids']),

    fn('add_wallet', 'Tambah dompet baru. Pengguna akan mengonfirmasi.', {
      label: { type: 'string', description: 'Nama dompet, maks 30 karakter' },
      initial_balance: { type: 'number', description: 'Saldo awal rupiah' },
    }, ['label']),

    fn('update_wallet', 'Ubah nama atau saldo awal dompet. Pengguna akan mengonfirmasi.', {
      id: WALLET,
      label: { type: 'string' },
      initial_balance: { type: 'number' },
    }, ['id']),

    fn('delete_wallet', 'Hapus dompet (bukan dompet utama); transaksinya dipindahkan ke dompet utama. Pengguna akan mengonfirmasi.', {
      id: WALLET,
    }, ['id']),

    fn('set_budgets', 'Buat, ubah, atau hapus anggaran bulanan per kategori pengeluaran. Kategori yang tidak disebut tidak berubah. Pengguna akan mengonfirmasi.', {
      budgets: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            category: { type: 'string', enum: EXPENSE_CATEGORY_IDS, description: 'id kategori pengeluaran' },
            amount: { type: 'number', description: 'Batas rupiah per bulan; 0 = hapus anggarannya' },
          },
          required: ['category', 'amount'],
          additionalProperties: false,
        },
      },
    }, ['budgets']),

    fn('save_recurring', 'Buat transaksi berulang yang tercatat otomatis tiap bulan, atau ubah yang ada (sertakan id dari get_recurring, isi hanya yang berubah). Pengguna akan mengonfirmasi.', {
      id: { type: 'string', description: 'Hanya untuk mengubah' },
      type: TYPE,
      amount: txFields.amount,
      category: CATEGORY,
      wallet: WALLET,
      day: { type: 'integer', description: 'Tanggal tiap bulan, 1–31 (31 = selalu hari terakhir)' },
      note: { type: 'string', description: 'Nama singkat, mis. "Netflix"' },
    }),

    fn('delete_recurring', 'Hentikan satu transaksi berulang. Transaksi yang sudah tercatat tidak berubah. Pengguna akan mengonfirmasi.', {
      id: { type: 'string', description: 'id dari get_recurring' },
    }, ['id']),

    fn('save_goal', 'Buat target tabungan, atau ubah yang ada (sertakan id dari get_goals, isi hanya yang berubah). Pengguna akan mengonfirmasi.', {
      id: { type: 'string', description: 'Hanya untuk mengubah' },
      label: { type: 'string', description: 'Menabung untuk apa, maks 40 karakter' },
      target: { type: 'number', description: 'Jumlah rupiah yang ingin dikumpulkan' },
      deadline: { type: 'string', description: 'Tenggat YYYY-MM-DD, opsional; "" = hapus tenggat' },
    }),

    fn('add_goal_savings', 'Catat uang yang ditabung ke sebuah target, atau diambil kembali (nominal negatif). Saldo dompet tidak berubah. Pengguna akan mengonfirmasi.', {
      id: { type: 'string', description: 'id dari get_goals' },
      amount: { type: 'number', description: 'Rupiah; negatif = diambil' },
    }, ['id', 'amount']),

    fn('delete_goal', 'Hapus target tabungan beserta riwayatnya. Pengguna akan mengonfirmasi.', {
      id: { type: 'string', description: 'id dari get_goals' },
    }, ['id']),

    fn('navigate', 'Buka halaman aplikasi.', {
      page: { type: 'string', enum: ['beranda', 'transaksi', 'statistik', 'pengaturan', 'asisten'] },
    }, ['page']),

    fn('set_filter', 'Atur filter/periode yang tampil di Beranda & Transaksi. Kolom yang tidak diisi direset ke "semua".', {
      period: { type: 'string', enum: ['month', '7days', '30days', 'year', 'custom', 'all'] },
      month: { type: 'integer', description: '1–12, untuk period=month' },
      year: { type: 'integer', description: 'untuk period=month atau year' },
      start_date: DATE,
      end_date: DATE,
      type: TYPE,
      category: CATEGORY,
      wallet: WALLET,
      search: { type: 'string' },
      open_transactions: { type: 'boolean', description: 'Buka halaman Transaksi setelahnya (bawaan true)' },
    }, ['period']),

    fn('set_theme', 'Ganti tema tampilan.', {
      theme: { type: 'string', enum: ['light', 'dark'] },
    }, ['theme']),

    fn('set_hide_balance', 'Sembunyikan atau tampilkan nominal saldo di Beranda.', {
      hidden: { type: 'boolean' },
    }, ['hidden']),
  ];
};
