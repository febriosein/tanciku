import React, { useState } from 'react';
import { useTransactions } from '../../context/TransactionContext';
import { CATEGORIES } from '../../utils/categories';
import { todayISO } from '../../utils/formatDate';
import { getYearOptions } from '../../utils/period';
import './FilterBar.css';

const MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];


const FilterBar = ({ showTypeFilter = true, showWalletFilter = true }) => {
  const { filter, wallets, transactions, dispatch } = useTransactions();
  // Tahun dari data tertua s/d tahun ini, supaya data lama tetap bisa dibuka per bulan
  const years = getYearOptions(transactions, filter.year);
  const [showCustomAmount, setShowCustomAmount] = useState(false);

  const setFilter = (payload) => {
    dispatch({ type: 'SET_FILTER', payload });
  };

  const handleModeChange = (e) => {
    const mode = e.target.value;
    // "Tahun ini" selalu berarti tahun berjalan, bukan tahun yang terakhir dipilih
    if (mode === 'year') {
      setFilter({ mode, year: new Date().getFullYear() });
    } else {
      setFilter({ mode });
    }
  };

  const handleAmountPresetChange = (e) => {
    const val = e.target.value;
    if (val === 'all') {
      setShowCustomAmount(false);
      setFilter({ minAmount: '', maxAmount: '' });
    } else if (val === 'under50k') {
      setShowCustomAmount(false);
      setFilter({ minAmount: '', maxAmount: 50000 });
    } else if (val === '50k-500k') {
      setShowCustomAmount(false);
      setFilter({ minAmount: 50000, maxAmount: 500000 });
    } else if (val === 'above500k') {
      setShowCustomAmount(false);
      setFilter({ minAmount: 500000, maxAmount: '' });
    } else if (val === 'custom') {
      setShowCustomAmount(true);
    }
  };

  let activeAmountPreset = 'all';
  if (showCustomAmount) {
    activeAmountPreset = 'custom';
  } else if (!filter.minAmount && filter.maxAmount === 50000) {
    activeAmountPreset = 'under50k';
  } else if (filter.minAmount === 50000 && filter.maxAmount === 500000) {
    activeAmountPreset = '50k-500k';
  } else if (filter.minAmount === 500000 && !filter.maxAmount) {
    activeAmountPreset = 'above500k';
  } else if (filter.minAmount || filter.maxAmount) {
    activeAmountPreset = 'custom';
  }

  const isWalletActive = Boolean(filter.wallet) && filter.wallet !== 'all';
  const isCategoryActive = filter.category !== 'all';
  const isTypeActive = filter.type !== 'all';
  const isAmountActive = activeAmountPreset !== 'all';
  const hasNarrowingFilter =
    Boolean(filter.search) || isWalletActive || isCategoryActive || isTypeActive || isAmountActive;

  // Hapus filter penyempit (periode waktu tetap)
  const handleClearFilters = () => {
    setShowCustomAmount(false);
    setFilter({
      search: '',
      wallet: 'all',
      category: 'all',
      type: 'all',
      minAmount: '',
      maxAmount: '',
    });
  };

  const selectClass = (active) => `ui-select filter-bar__select${active ? ' filter-bar__select--active' : ''}`;

  return (
    <section className="filter-bar" data-purpose="filter-bar">
      {/* Pencarian */}
      <div className="filter-bar__search">
        <span className="material-symbols-outlined filter-bar__search-icon" aria-hidden="true">search</span>
        <input
          type="text"
          className="ui-input filter-bar__search-input"
          placeholder="Cari catatan atau kategori"
          value={filter.search}
          onChange={(e) => setFilter({ search: e.target.value })}
          id="input-search"
          aria-label="Cari transaksi"
        />
        {filter.search && (
          <button
            type="button"
            className="ui-icon-btn ui-icon-btn--sm filter-bar__search-clear"
            onClick={() => setFilter({ search: '' })}
            aria-label="Hapus pencarian"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        )}
      </div>

      {/* Baris filter */}
      <div className="filter-bar__selects">
        <select
          className={selectClass(false)}
          value={filter.mode || 'month'}
          onChange={handleModeChange}
          id="select-filter-mode"
          aria-label="Periode"
        >
          <option value="month">Per bulan</option>
          <option value="7days">7 hari terakhir</option>
          <option value="30days">30 hari terakhir</option>
          <option value="year">Tahun ini</option>
          <option value="custom">Rentang tanggal</option>
          <option value="all">Semua waktu</option>
        </select>

        {(filter.mode === 'month' || !filter.mode) && (
          <>
            <select
              className={selectClass(false)}
              value={filter.month}
              onChange={(e) => setFilter({ month: Number(e.target.value) })}
              id="select-month"
              aria-label="Bulan"
            >
              {MONTHS.map((m, i) => (
                <option key={i} value={i}>{m}</option>
              ))}
            </select>

            <select
              className={selectClass(false)}
              value={filter.year}
              onChange={(e) => setFilter({ year: Number(e.target.value) })}
              id="select-year"
              aria-label="Tahun"
            >
              {years.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </>
        )}

        {filter.mode === 'custom' && (
          <div className="filter-bar__range">
            <input
              type="date"
              className="ui-input filter-bar__range-input"
              value={filter.startDate || ''}
              onChange={(e) => setFilter({ startDate: e.target.value })}
              max={filter.endDate || todayISO()}
              aria-label="Tanggal mulai"
              title="Tanggal mulai"
            />
            <span className="filter-bar__range-sep" aria-hidden="true">–</span>
            <input
              type="date"
              className="ui-input filter-bar__range-input"
              value={filter.endDate || ''}
              onChange={(e) => setFilter({ endDate: e.target.value })}
              min={filter.startDate || ''}
              max={todayISO()}
              aria-label="Tanggal akhir"
              title="Tanggal akhir"
            />
          </div>
        )}

        {showWalletFilter && (
          <select
            className={selectClass(isWalletActive)}
            value={filter.wallet || 'all'}
            onChange={(e) => setFilter({ wallet: e.target.value })}
            id="select-wallet"
            aria-label="Dompet"
          >
            <option value="all">Semua dompet</option>
            {wallets.map((w) => (
              <option key={w.id} value={w.id}>{w.label}</option>
            ))}
          </select>
        )}

        <select
          className={selectClass(isCategoryActive)}
          value={filter.category}
          onChange={(e) => setFilter({ category: e.target.value })}
          id="select-category"
          aria-label="Kategori"
        >
          <option value="all">Semua kategori</option>
          {/* Dikelompokkan per jenis: "Lainnya" ada di pengeluaran & pemasukan */}
          <optgroup label="Pengeluaran">
            {CATEGORIES.expense.map((c) => (
              <option key={c.id} value={c.id}>{c.id === 'other_expense' ? 'Lainnya (pengeluaran)' : c.label}</option>
            ))}
          </optgroup>
          <optgroup label="Pemasukan">
            {CATEGORIES.income.map((c) => (
              <option key={c.id} value={c.id}>{c.id === 'other_income' ? 'Lainnya (pemasukan)' : c.label}</option>
            ))}
          </optgroup>
        </select>

        {showTypeFilter && (
          <select
            className={selectClass(isTypeActive)}
            value={filter.type}
            onChange={(e) => setFilter({ type: e.target.value })}
            id="select-type"
            aria-label="Jenis"
          >
            <option value="all">Semua jenis</option>
            <option value="income">Pemasukan</option>
            <option value="expense">Pengeluaran</option>
          </select>
        )}

        <select
          className={selectClass(isAmountActive)}
          value={activeAmountPreset}
          onChange={handleAmountPresetChange}
          id="select-amount-range"
          aria-label="Nominal"
        >
          <option value="all">Semua nominal</option>
          <option value="under50k">&lt; Rp 50.000</option>
          <option value="50k-500k">Rp 50rb – 500rb</option>
          <option value="above500k">&gt; Rp 500.000</option>
          <option value="custom">Nominal kustom…</option>
        </select>

        {(showCustomAmount || (activeAmountPreset === 'custom' && (filter.minAmount || filter.maxAmount))) && (
          <div className="filter-bar__range">
            <input
              type="number"
              inputMode="numeric"
              className="ui-input filter-bar__range-input filter-bar__range-input--num"
              placeholder="Min"
              aria-label="Nominal minimum"
              value={filter.minAmount || ''}
              onChange={(e) => setFilter({ minAmount: e.target.value })}
            />
            <span className="filter-bar__range-sep" aria-hidden="true">–</span>
            <input
              type="number"
              inputMode="numeric"
              className="ui-input filter-bar__range-input filter-bar__range-input--num"
              placeholder="Maks"
              aria-label="Nominal maksimum"
              value={filter.maxAmount || ''}
              onChange={(e) => setFilter({ maxAmount: e.target.value })}
            />
            <button
              type="button"
              className="ui-icon-btn ui-icon-btn--sm"
              onClick={() => {
                setShowCustomAmount(false);
                setFilter({ minAmount: '', maxAmount: '' });
              }}
              aria-label="Hapus filter nominal"
              title="Hapus filter nominal"
            >
              <span className="material-symbols-outlined">close</span>
            </button>
          </div>
        )}

        {hasNarrowingFilter && (
          <button
            type="button"
            className="ui-btn ui-btn--ghost ui-btn--sm filter-bar__clear"
            onClick={handleClearFilters}
          >
            <span className="material-symbols-outlined">filter_alt_off</span>
            <span>Reset</span>
          </button>
        )}
      </div>
    </section>
  );
};

export default FilterBar;
