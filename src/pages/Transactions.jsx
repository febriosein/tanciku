import React, { useState } from 'react';
import Header from '../components/layout/Header';
import FilterBar from '../components/transactions/FilterBar';
import TransactionList from '../components/transactions/TransactionList';
import TransactionModal from '../components/transactions/TransactionModal';
import { useTransactions } from '../context/TransactionContext';
import { useToast } from '../context/ToastContext';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { getCategoryById } from '../utils/categories';
import { exportCSV } from '../utils/exportCSV';
import { exportPDF } from '../utils/exportPDF';
import { formatCurrency, formatCompact } from '../utils/formatCurrency';
import { formatMonthLabel, formatRangeLabel, parseISODate, todayISO } from '../utils/formatDate';
import './Transactions.css';

const DAY_MS = 24 * 60 * 60 * 1000;
const daysBetween = (startISO, endISO) =>
  Math.round((parseISODate(endISO) - parseISODate(startISO)) / DAY_MS) + 1;

// Jumlah hari dalam periode filter aktif (yang belum lewat tidak dihitung)
const getPeriodDays = (filter, transactions) => {
  const today = todayISO();
  const now = new Date();
  const earliest = transactions.reduce((min, t) => (t.date < min ? t.date : min), today);

  switch (filter.mode) {
    case '7days': return 7;
    case '30days': return 30;
    case 'month': {
      const isCurrent = filter.year === now.getFullYear() && filter.month === now.getMonth();
      return isCurrent ? now.getDate() : new Date(filter.year, filter.month + 1, 0).getDate();
    }
    case 'year': {
      const isCurrent = filter.year === now.getFullYear();
      return isCurrent ? daysBetween(`${filter.year}-01-01`, today) : daysBetween(`${filter.year}-01-01`, `${filter.year}-12-31`);
    }
    case 'custom': {
      const end = filter.endDate && filter.endDate < today ? filter.endDate : today;
      return Math.max(1, daysBetween(filter.startDate || earliest, end));
    }
    default:
      return Math.max(1, daysBetween(earliest, today));
  }
};

const Transactions = () => {
  const { filteredTransactions, summary, filter, wallets, profile, dispatch } = useTransactions();
  const toast = useToast();

  // Selection & Bulk Actions State
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);
  const [showBulkWalletModal, setShowBulkWalletModal] = useState(false);
  const [targetWalletId, setTargetWalletId] = useState('');

  // Dialog konfirmasi: fokus & tombol Esc
  const bulkDeleteRef = useDialogFocus(showBulkDeleteConfirm, () => setShowBulkDeleteConfirm(false));
  const bulkWalletRef = useDialogFocus(showBulkWalletModal, () => setShowBulkWalletModal(false));

  // Quick Duplicate Modal State
  const [duplicateTarget, setDuplicateTarget] = useState(null);
  const [isDuplicateOpen, setIsDuplicateOpen] = useState(false);

  // Dynamic filter description
  let filterDesc = '';
  if (filter.mode === '7days') {
    filterDesc = '7 Hari Terakhir';
  } else if (filter.mode === '30days') {
    filterDesc = '30 Hari Terakhir';
  } else if (filter.mode === 'year') {
    filterDesc = `Tahun ${filter.year}`;
  } else if (filter.mode === 'custom') {
    filterDesc = formatRangeLabel(filter.startDate, filter.endDate);
  } else if (filter.mode === 'all') {
    filterDesc = 'Semua Waktu';
  } else {
    filterDesc = formatMonthLabel(filter.year, filter.month);
  }

  // Mini Insights Calculations
  const expenses = filteredTransactions.filter((t) => t.type === 'expense');
  const largestExpense = expenses.length > 0
    ? [...expenses].sort((a, b) => b.amount - a.amount)[0]
    : null;
  const largestExpenseCategory = largestExpense ? getCategoryById(largestExpense.category) : null;

  // Rata-rata per hari = total pengeluaran ÷ jumlah hari dalam periode (bukan hanya hari yang ada transaksinya)
  const periodDays = getPeriodDays(filter, filteredTransactions);
  const dailyAverageExpense = expenses.reduce((sum, t) => sum + t.amount, 0) / periodDays;

  const categoryFrequency = expenses.reduce((acc, t) => {
    acc[t.category] = (acc[t.category] || 0) + 1;
    return acc;
  }, {});
  const topCategoryEntry = Object.entries(categoryFrequency).sort((a, b) => b[1] - a[1])[0];
  const topCategory = topCategoryEntry ? getCategoryById(topCategoryEntry[0]) : null;

  // Pilihan hanya berlaku untuk transaksi yang sedang terlihat. Transaksi yang
  // tersembunyi oleh filter tidak pernah ikut terhapus/dipindahkan.
  const visibleIds = new Set(filteredTransactions.map((t) => t.id));
  const selected = selectedIds.filter((id) => visibleIds.has(id));
  const allSelected = filteredTransactions.length > 0 && selected.length === filteredTransactions.length;

  // Selection Handlers
  const handleToggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredTransactions.map((t) => t.id));
    }
  };

  const handleExitSelection = () => {
    setIsSelectionMode(false);
    setSelectedIds([]);
  };

  // Bulk Actions
  const handleConfirmBulkDelete = () => {
    const count = selected.length;
    dispatch({ type: 'DELETE_MULTIPLE_TRANSACTIONS', payload: selected });
    toast.info(`${count} transaksi terpilih telah dihapus.`);
    setSelectedIds([]);
    setIsSelectionMode(false);
    setShowBulkDeleteConfirm(false);
  };

  const handleConfirmBulkWalletChange = () => {
    if (!targetWalletId) {
      toast.error('Pilih dompet tujuan terlebih dahulu');
      return;
    }
    const count = selected.length;
    const targetWallet = wallets.find((w) => w.id === targetWalletId);
    dispatch({
      type: 'CHANGE_MULTIPLE_WALLET',
      payload: { ids: selected, wallet: targetWalletId },
    });
    toast.success(`${count} transaksi dipindahkan ke dompet "${targetWallet?.label || targetWalletId}".`);
    setSelectedIds([]);
    setIsSelectionMode(false);
    setShowBulkWalletModal(false);
  };

  // Quick Duplicate Handler
  const handleDuplicate = (transaction) => {
    setDuplicateTarget(transaction);
    setIsDuplicateOpen(true);
  };

  const handleExportCSV = () => {
    exportCSV(filteredTransactions, wallets);
    toast.success('Data CSV berhasil diunduh!');
  };

  const handleExportPDF = () => {
    try {
      exportPDF(filteredTransactions, summary, filterDesc, profile, wallets);
      toast.success('Laporan PDF berhasil diunduh!');
    } catch {
      toast.error('Gagal membuat dokumen PDF!');
    }
  };

  const handleSortChange = (e) => {
    dispatch({ type: 'SET_FILTER', payload: { sortBy: e.target.value } });
  };

  const balancePositive = summary.balance >= 0;

  return (
    <>
      <Header
        title="Transaksi"
        subtitle={`${filterDesc} · ${filteredTransactions.length} transaksi`}
      />

      <div className="transactions-page">
        <FilterBar showTypeFilter={true} showWalletFilter={true} />

        {/* Ringkasan periode */}
        <section className="trx-summary" aria-label="Ringkasan periode">
          <div className="trx-summary__item">
            <span className="trx-summary__label">
              <span className="trx-summary__dot trx-summary__dot--income" aria-hidden="true" />
              Pemasukan
            </span>
            <span className="trx-summary__value ui-amount text-income">
              {formatCurrency(summary.income)}
            </span>
          </div>

          <div className="trx-summary__item">
            <span className="trx-summary__label">
              <span className="trx-summary__dot trx-summary__dot--expense" aria-hidden="true" />
              Pengeluaran
            </span>
            <span className="trx-summary__value ui-amount text-expense">
              {formatCurrency(summary.expense)}
            </span>
          </div>

          <div className="trx-summary__item trx-summary__item--balance">
            <span className="trx-summary__label">
              <span className={`trx-summary__dot ${balancePositive ? 'trx-summary__dot--neutral' : 'trx-summary__dot--expense'}`} aria-hidden="true" />
              Selisih
            </span>
            <span className={`trx-summary__value ui-amount ${balancePositive ? '' : 'text-expense'}`}>
              {formatCurrency(summary.balance)}
            </span>
          </div>
        </section>

        {/* Insight singkat */}
        {filteredTransactions.length > 0 && (
          <section className="trx-insights" aria-label="Insight">
            {largestExpense && (
              <div className="trx-insight">
                <span className="trx-insight__icon trx-insight__icon--expense" aria-hidden="true">
                  <span className="material-symbols-outlined">arrow_upward</span>
                </span>
                <div className="trx-insight__text">
                  <span className="trx-insight__label">Pengeluaran terbesar</span>
                  <span className="trx-insight__value">
                    <span className="ui-amount">{formatCurrency(largestExpense.amount)}</span>
                    <span className="trx-insight__muted"> · {largestExpenseCategory?.label}</span>
                  </span>
                </div>
              </div>
            )}

            <div className="trx-insight">
              <span className="trx-insight__icon" aria-hidden="true">
                <span className="material-symbols-outlined">calendar_today</span>
              </span>
              <div className="trx-insight__text">
                <span className="trx-insight__label">Rata-rata pengeluaran</span>
                <span className="trx-insight__value">
                  <span className="ui-amount">{formatCompact(dailyAverageExpense)}</span>
                  <span className="trx-insight__muted"> / hari</span>
                </span>
              </div>
            </div>

            {topCategory && (
              <div className="trx-insight">
                <span className="trx-insight__icon trx-insight__icon--emoji" style={{ '--cat-color': topCategory.color }} aria-hidden="true">
                  {topCategory.icon}
                </span>
                <div className="trx-insight__text">
                  <span className="trx-insight__label">Kategori tersering</span>
                  <span className="trx-insight__value">
                    {topCategory.label}
                    <span className="trx-insight__muted"> · {topCategoryEntry[1]}x</span>
                  </span>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Daftar transaksi */}
        <section className="trx-list-card">
          <div className="trx-list-card__toolbar">
            <h2 className="ui-section-title">Riwayat</h2>

            <div className="trx-list-card__controls">
              <label className="sr-only" htmlFor="select-sort">Urutkan</label>
              <select
                id="select-sort"
                className="ui-select trx-list-card__sort"
                value={filter.sortBy || 'date-desc'}
                onChange={handleSortChange}
                title="Urutkan"
              >
                <option value="date-desc">Terbaru</option>
                <option value="date-asc">Terlama</option>
                <option value="amount-desc">Nominal terbesar</option>
                <option value="amount-asc">Nominal terkecil</option>
              </select>

              <button
                type="button"
                className={`ui-btn ui-btn--sm ${isSelectionMode ? 'ui-btn--tonal' : 'ui-btn--secondary'}`}
                onClick={() => {
                  if (isSelectionMode) {
                    handleExitSelection();
                  } else {
                    setIsSelectionMode(true);
                  }
                }}
                aria-pressed={isSelectionMode}
                aria-label={isSelectionMode ? 'Selesai memilih' : 'Pilih beberapa transaksi'}
                title={isSelectionMode ? 'Keluar dari mode pilih' : 'Pilih beberapa transaksi'}
              >
                <span className="material-symbols-outlined">{isSelectionMode ? 'close' : 'checklist'}</span>
                <span>{isSelectionMode ? 'Selesai' : 'Pilih'}</span>
              </button>

              <button
                type="button"
                className="ui-btn ui-btn--secondary ui-btn--sm"
                onClick={handleExportPDF}
                title="Unduh laporan PDF"
                aria-label="Unduh laporan PDF"
                id="btn-export-pdf"
              >
                <span className="material-symbols-outlined">picture_as_pdf</span>
                <span>PDF</span>
              </button>

              <button
                type="button"
                className="ui-btn ui-btn--secondary ui-btn--sm"
                onClick={handleExportCSV}
                title="Unduh data CSV (Excel)"
                aria-label="Unduh data CSV"
                id="btn-export-csv"
              >
                <span className="material-symbols-outlined">download</span>
                <span>CSV</span>
              </button>
            </div>
          </div>

          {isSelectionMode && (
            <div className="trx-selection-bar animate-fade-in">
              <label className="trx-selection-bar__all">
                <input
                  type="checkbox"
                  className="transaction-checkbox"
                  checked={allSelected}
                  onChange={handleSelectAll}
                />
                <span>Pilih semua</span>
              </label>
              <span className="trx-selection-bar__count">
                {selected.length} dari {filteredTransactions.length} dipilih
              </span>
            </div>
          )}

          <div className="trx-list-card__body">
            <TransactionList
              isSelectionMode={isSelectionMode}
              selectedIds={selected}
              onToggleSelect={handleToggleSelect}
              onDuplicate={handleDuplicate}
            />
          </div>
        </section>

        {/* Aksi massal */}
        {isSelectionMode && selected.length > 0 && (
          <div className="trx-bulk-bar animate-slide-up" role="toolbar" aria-label="Aksi untuk transaksi terpilih">
            <span className="trx-bulk-bar__count">{selected.length} dipilih</span>

            <div className="trx-bulk-bar__actions">
              <button
                type="button"
                className="trx-bulk-bar__btn"
                onClick={() => {
                  setTargetWalletId(wallets[0]?.id || 'cash');
                  setShowBulkWalletModal(true);
                }}
              >
                <span className="material-symbols-outlined">account_balance_wallet</span>
                <span>Pindah dompet</span>
              </button>

              <button
                type="button"
                className="trx-bulk-bar__btn trx-bulk-bar__btn--danger"
                onClick={() => setShowBulkDeleteConfirm(true)}
              >
                <span className="material-symbols-outlined">delete</span>
                <span>Hapus</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Duplikat transaksi */}
      <TransactionModal
        isOpen={isDuplicateOpen}
        onClose={() => {
          setIsDuplicateOpen(false);
          setDuplicateTarget(null);
        }}
        transaction={duplicateTarget}
        isDuplicate={true}
      />

      {/* Konfirmasi hapus massal */}
      {showBulkDeleteConfirm && (
        <div className="modal-overlay modal-overlay--center" role="alertdialog" aria-modal="true" aria-labelledby="bulk-delete-title">
          <div className="trx-dialog" ref={bulkDeleteRef}>
            <span className="trx-dialog__icon trx-dialog__icon--danger" aria-hidden="true">
              <span className="material-symbols-outlined">delete</span>
            </span>
            <h3 className="trx-dialog__title" id="bulk-delete-title">
              Hapus {selected.length} transaksi?
            </h3>
            <p className="trx-dialog__desc">
              Saldo dompet akan dihitung ulang. Tindakan ini tidak bisa dibatalkan.
            </p>
            <div className="trx-dialog__actions">
              <button
                type="button"
                className="ui-btn ui-btn--secondary"
                onClick={() => setShowBulkDeleteConfirm(false)}
              >
                Batal
              </button>
              <button
                type="button"
                className="ui-btn ui-btn--danger"
                onClick={handleConfirmBulkDelete}
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pindah dompet massal */}
      {showBulkWalletModal && (
        <div className="modal-overlay modal-overlay--center" role="dialog" aria-modal="true" aria-labelledby="bulk-wallet-title">
          <div className="trx-dialog" ref={bulkWalletRef}>
            <span className="trx-dialog__icon" aria-hidden="true">
              <span className="material-symbols-outlined">account_balance_wallet</span>
            </span>
            <h3 className="trx-dialog__title" id="bulk-wallet-title">
              Pindahkan {selected.length} transaksi
            </h3>

            <label className="ui-label trx-dialog__label" htmlFor="bulk-wallet-select">Dompet tujuan</label>
            <select
              id="bulk-wallet-select"
              className="ui-select"
              value={targetWalletId}
              onChange={(e) => setTargetWalletId(e.target.value)}
            >
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.label}
                </option>
              ))}
            </select>

            <div className="trx-dialog__actions">
              <button
                type="button"
                className="ui-btn ui-btn--secondary"
                onClick={() => setShowBulkWalletModal(false)}
              >
                Batal
              </button>
              <button
                type="button"
                className="ui-btn ui-btn--primary"
                onClick={handleConfirmBulkWalletChange}
              >
                Pindahkan
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default Transactions;
