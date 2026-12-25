import React, { Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTransactions } from '../context/TransactionContext';
import Header from '../components/layout/Header';
import TotalBalanceCard from '../components/dashboard/TotalBalanceCard';
import SummaryCard from '../components/dashboard/SummaryCard';
import BackupReminder from '../components/dashboard/BackupReminder';
import { DonutChart, LineChart } from '../lazyParts';
import TransactionList from '../components/transactions/TransactionList';
import FilterBar from '../components/transactions/FilterBar';
import BudgetCard from '../components/budget/BudgetCard';
import BudgetModal from '../components/budget/BudgetModal';
import GoalsCard from '../components/goals/GoalsCard';
import RecapCard from '../components/recap/RecapCard';
import WalletModal from '../components/wallets/WalletModal';
import { formatCurrency } from '../utils/formatCurrency';
import { hasBudgets } from '../utils/budget';
import { useHideBalance, HIDDEN_AMOUNT } from '../hooks/useHideBalance';
import { formatMonthLabel, formatRangeLabel } from '../utils/formatDate';
import './Dashboard.css';

const getPeriodLabel = (filter) => {
  switch (filter.mode) {
    case '7days': return '7 hari terakhir';
    case '30days': return '30 hari terakhir';
    case 'year': return `Tahun ${filter.year}`;
    case 'custom': return formatRangeLabel(filter.startDate, filter.endDate);
    case 'all': return 'Semua waktu';
    default: return formatMonthLabel(filter.year, filter.month);
  }
};

const Dashboard = () => {
  const { summary, filter, wallets, budgets, dispatch } = useTransactions();
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [selectedWalletToEdit, setSelectedWalletToEdit] = useState(null);
  const [hideBalance] = useHideBalance();

  const activeWallet = wallets.find((w) => w.id === filter?.wallet);

  const setWalletFilter = (walletId) => {
    dispatch({ type: 'SET_FILTER', payload: { wallet: walletId } });
  };

  const handleWalletClick = (walletId) => {
    setWalletFilter(filter.wallet === walletId ? 'all' : walletId);
  };

  const handleOpenAddWallet = () => {
    setSelectedWalletToEdit(null);
    setWalletModalOpen(true);
  };

  const handleOpenEditWallet = (e, wallet) => {
    e.stopPropagation();
    setSelectedWalletToEdit(wallet);
    setWalletModalOpen(true);
  };

  return (
    <>
      <Header showGreeting subtitle={getPeriodLabel(filter)} />

      <div className="dashboard">
        <TotalBalanceCard />

        <BackupReminder />

        <RecapCard />

        {/* Semua filter yang memengaruhi angka di halaman ini harus terlihat */}
        <FilterBar showTypeFilter showWalletFilter />

        <div className="dashboard__stats">
          <SummaryCard type="income" amount={summary.income} />
          <SummaryCard type="expense" amount={summary.expense} />
          <SummaryCard type="balance" amount={summary.balance} />
        </div>

        <BudgetCard onEdit={() => setBudgetModalOpen(true)} />

        {/* Dompet */}
        <section className="dashboard__wallets-section" data-purpose="wallets-grid-section">
          <div className="ui-section-header">
            <div className="dashboard__title-row">
              <h2 className="ui-section-title">Dompet</h2>
              {activeWallet && (
                <button
                  type="button"
                  className="dashboard__filter-chip"
                  onClick={() => setWalletFilter('all')}
                  aria-label={`Hapus filter ${activeWallet.label}`}
                >
                  <span>{activeWallet.label}</span>
                  <span className="material-symbols-outlined">close</span>
                </button>
              )}
            </div>
            <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm" onClick={handleOpenAddWallet}>
              <span className="material-symbols-outlined">add</span>
              <span>Tambah</span>
            </button>
          </div>

          <div className="dashboard__wallets">
            {wallets.map((w) => {
              const bal = w.balance || 0;
              const isSelected = filter?.wallet === w.id;

              return (
                <div
                  key={w.id}
                  className={`wallet-card ${isSelected ? 'wallet-card--selected' : ''}`}
                  style={{ '--w-color': w.color }}
                  onClick={() => handleWalletClick(w.id)}
                  onKeyDown={(e) => {
                    // Hanya kartu itu sendiri; Enter pada tombol "Edit dompet" di dalamnya membuka editor
                    if (e.target !== e.currentTarget) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleWalletClick(w.id);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  title={`Filter transaksi ${w.label}`}
                >
                  <div className="wallet-card__top">
                    <span className="wallet-card__icon" aria-hidden="true">
                      <span className="material-symbols-outlined">{w.icon || 'account_balance_wallet'}</span>
                    </span>
                    <button
                      type="button"
                      className="ui-icon-btn ui-icon-btn--sm wallet-card__edit"
                      onClick={(e) => handleOpenEditWallet(e, w)}
                      aria-label={`Edit dompet ${w.label}`}
                      title="Edit dompet"
                    >
                      <span className="material-symbols-outlined">edit</span>
                    </button>
                  </div>
                  <span className="wallet-card__name">{w.label}</span>
                  <span className={`wallet-card__balance ui-amount ${bal < 0 && !hideBalance ? 'text-expense' : ''}`}>
                    {hideBalance ? HIDDEN_AMOUNT : formatCurrency(bal)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <GoalsCard />

        {/* Grafik */}
        <div className="dashboard__charts" data-purpose="charts-analytics">
          <section className="ui-card">
            <div className="ui-section-header">
              <h2 className="ui-section-title">Tren 6 bulan</h2>
              <div className="dashboard__legend">
                <span className="dashboard__legend-item">
                  <span className="dashboard__legend-dot dashboard__legend-dot--income" />
                  Pemasukan
                </span>
                <span className="dashboard__legend-item">
                  <span className="dashboard__legend-dot dashboard__legend-dot--expense" />
                  Pengeluaran
                </span>
              </div>
            </div>
            <Suspense fallback={<div className="dashboard__chart-loading" />}>
              <LineChart />
            </Suspense>
          </section>

          <section className="ui-card">
            <div className="ui-section-header">
              <h2 className="ui-section-title">Pengeluaran per kategori</h2>
              {!hasBudgets(budgets) && (
                <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm" onClick={() => setBudgetModalOpen(true)}>
                  <span className="material-symbols-outlined">add</span>
                  <span>Anggaran</span>
                </button>
              )}
            </div>
            <Suspense fallback={<div className="dashboard__chart-loading" />}>
              <DonutChart />
            </Suspense>
          </section>
        </div>

        {/* Transaksi terbaru */}
        <section className="ui-card dashboard__recent" data-purpose="recent-transactions-card">
          <div className="ui-section-header">
            <h2 className="ui-section-title">Transaksi terbaru</h2>
            <Link to="/transactions" className="dashboard__link">
              Lihat semua
              <span className="material-symbols-outlined">chevron_right</span>
            </Link>
          </div>
          <TransactionList limit={5} />
        </section>
      </div>

      <WalletModal
        isOpen={walletModalOpen}
        onClose={() => setWalletModalOpen(false)}
        wallet={selectedWalletToEdit}
      />

      {budgetModalOpen && <BudgetModal onClose={() => setBudgetModalOpen(false)} />}
    </>
  );
};

export default Dashboard;
