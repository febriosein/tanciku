import React, { useState } from 'react';
import { Bar } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
  Legend,
} from 'chart.js';
import { useTransactions } from '../context/TransactionContext';
import { useTheme } from '../context/ThemeContext';
import Header from '../components/layout/Header';
import { getCategoryById } from '../utils/categories';
import { formatCurrency, formatCompact } from '../utils/formatCurrency';
import { formatMonthShort, parseISODate } from '../utils/formatDate';
import { getChartTheme } from '../utils/chartTheme';
import { getYearOptions, monthLabelOf } from '../utils/period';
import { monthRecap, recapMonths } from '../utils/recap';
import RecapDetails from '../components/recap/RecapDetails';
import './Statistics.css';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

const CHART_FONT = 'Plus Jakarta Sans';

const BreakdownColumn = ({ type, items, total, year, hiddenOnMobile }) => {
  const isIncome = type === 'income';
  const title = isIncome ? 'Pemasukan' : 'Pengeluaran';

  return (
    <div className={`breakdown-column ${hiddenOnMobile ? 'breakdown-column--hide-mobile' : ''}`}>
      <div className="breakdown-column__header">
        <span className={`breakdown-column__dot ${isIncome ? 'dot--income' : 'dot--expense'}`} />
        <h4 className="breakdown-column__title">{title}</h4>
        <span className="ui-badge">{items.length} kategori</span>
        <span className={`breakdown-column__total ui-amount ${isIncome ? 'text-income' : 'text-expense'}`}>
          {formatCurrency(total)}
        </span>
      </div>

      {items.length === 0 ? (
        <p className="breakdown-empty">Belum ada {title.toLowerCase()} di {year}</p>
      ) : (
        <ul className="breakdown-list">
          {items.map(([id, value]) => {
            const cat = getCategoryById(id);
            const pct = total > 0 ? (value / total) * 100 : 0;
            return (
              <li key={id} className="breakdown-row" style={{ '--cat-color': cat.color }}>
                <span className="breakdown-row__icon" aria-hidden="true">{cat.icon}</span>
                <div className="breakdown-row__body">
                  <div className="breakdown-row__top">
                    <span className="breakdown-row__label">{cat.label}</span>
                    <span className="breakdown-row__amount ui-amount">{formatCurrency(value)}</span>
                  </div>
                  <div className="breakdown-row__bottom">
                    <div className="breakdown-row__track">
                      <div className="breakdown-row__fill" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="breakdown-row__pct ui-amount">{pct.toFixed(1)}%</span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

// Rekap bulan yang sudah selesai (bulan berjalan belum bisa dibandingkan dengan adil)
const RecapSection = ({ year }) => {
  const { transactions, budgets, today } = useTransactions();
  const [selected, setSelected] = useState(null);
  const months = recapMonths(transactions, year, today);
  if (!months.length) return null;
  const key = months.includes(selected) ? selected : months[0];

  return (
    <section className="ui-card stats-card">
      <div className="ui-section-header stats-card__header">
        <h3 className="ui-section-title">Rekap bulanan</h3>
        <select
          className="ui-select stats-year__select"
          value={key}
          onChange={(e) => setSelected(e.target.value)}
          aria-label="Bulan yang direkap"
        >
          {months.map((k) => <option key={k} value={k}>{monthLabelOf(`${k}-01`)}</option>)}
        </select>
      </div>
      <RecapDetails recap={monthRecap(transactions, budgets, key)} />
    </section>
  );
};

const Statistics = () => {
  const { transactions } = useTransactions();
  const { isDark } = useTheme();
  const [activeBreakdownTab, setActiveBreakdownTab] = useState('expense');
  // Tahun yang dilihat — bisa memilih tahun lalu (mis. melihat 2026 setelah masuk 2027)
  const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear());
  const yearOptions = getYearOptions(transactions, selectedYear);
  // Warna chart per tema — sumber yang sama dengan grafik di Beranda
  const palette = getChartTheme(isDark);

  // --- Last 6 months bar chart ---
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
    return { year: d.getFullYear(), month: d.getMonth(), label: formatMonthShort(d.getFullYear(), d.getMonth()) };
  });

  const incomeData = months.map(({ year, month }) =>
    transactions.filter((t) => {
      const d = parseISODate(t.date);
      return d.getFullYear() === year && d.getMonth() === month && t.type === 'income';
    }).reduce((s, t) => s + t.amount, 0)
  );
  const expenseData = months.map(({ year, month }) =>
    transactions.filter((t) => {
      const d = parseISODate(t.date);
      return d.getFullYear() === year && d.getMonth() === month && t.type === 'expense';
    }).reduce((s, t) => s + t.amount, 0)
  );
  // Tanpa data, Chart.js memilih sumbu 0–1 sehingga label "Rp 1" muncul berulang
  const hasBarData = Math.max(...incomeData, ...expenseData) > 0;

  const barDataset = (label, data, color) => ({
    label,
    data,
    backgroundColor: color,
    hoverBackgroundColor: color,
    borderRadius: 6,
    borderSkipped: false,
    maxBarThickness: 28,
    barPercentage: 0.7,
    categoryPercentage: 0.6,
  });

  const barData = {
    labels: months.map((m) => m.label),
    datasets: [
      barDataset('Pemasukan', incomeData, palette.income),
      barDataset('Pengeluaran', expenseData, palette.expense),
    ],
  };

  const barOptions = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        ...palette.tooltip,
        titleFont: { family: CHART_FONT, size: 12, weight: '700' },
        bodyFont: { family: CHART_FONT, size: 12, weight: '500' },
        padding: 12,
        cornerRadius: 10,
        boxWidth: 8,
        boxHeight: 8,
        boxPadding: 4,
        usePointStyle: true,
        callbacks: {
          label: (ctx) => ` ${ctx.dataset.label}: ${formatCurrency(ctx.raw)}`,
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: palette.tick, font: { family: CHART_FONT, size: 12, weight: '500' } },
        border: { display: false },
      },
      y: {
        beginAtZero: true,
        ...(hasBarData ? {} : { suggestedMax: 100_000 }),
        grid: { color: palette.grid, drawTicks: false },
        ticks: {
          color: palette.tick,
          font: { family: CHART_FONT, size: 11, weight: '500' },
          padding: 8,
          maxTicksLimit: 5,
          precision: 0,
          callback: (v) => formatCompact(v),
        },
        border: { display: false },
      },
    },
  };

  // --- Category breakdown (current year) ---
  const yearExpenses = transactions.filter(
    (t) => t.type === 'expense' && parseISODate(t.date).getFullYear() === selectedYear
  );
  const yearIncome = transactions.filter(
    (t) => t.type === 'income' && parseISODate(t.date).getFullYear() === selectedYear
  );

  const expenseByCat = yearExpenses.reduce((acc, t) => {
    acc[t.category] = (acc[t.category] || 0) + t.amount;
    return acc;
  }, {});
  const incomeByCat = yearIncome.reduce((acc, t) => {
    acc[t.category] = (acc[t.category] || 0) + t.amount;
    return acc;
  }, {});

  const totalExpense = Object.values(expenseByCat).reduce((s, v) => s + v, 0);
  const totalIncome = Object.values(incomeByCat).reduce((s, v) => s + v, 0);

  const sortedExpense = Object.entries(expenseByCat).sort((a, b) => b[1] - a[1]);
  const sortedIncome = Object.entries(incomeByCat).sort((a, b) => b[1] - a[1]);

  // --- Annual summary ---
  const annualIncome = yearIncome.reduce((s, t) => s + t.amount, 0);
  const annualExpense = yearExpenses.reduce((s, t) => s + t.amount, 0);
  const netSavings = annualIncome - annualExpense;
  // Bisa minus saat defisit; tanpa pemasukan, tingkat tabungan tidak bisa dihitung
  const savingsRate = annualIncome > 0 ? (netSavings / annualIncome) * 100 : null;
  const savingsLabel = savingsRate === null ? '–' : `${savingsRate.toFixed(0)}%`;
  const monthsWithData = new Set([...yearIncome, ...yearExpenses].map((t) => parseISODate(t.date).getMonth())).size || 1;

  return (
    <>
      <Header title="Statistik" />

      <div className="stats-year">
        <label htmlFor="stats-year-select" className="stats-year__label">Tahun</label>
        <select
          id="stats-year-select"
          className="ui-select stats-year__select"
          value={selectedYear}
          onChange={(e) => setSelectedYear(Number(e.target.value))}
        >
          {yearOptions.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
      </div>

      <div className="statistics-container">
        {/* Ringkasan tahunan */}
        <div className="stats-summary-grid">
          <div className="ui-card stats-summary-card">
            <div className="stats-summary-card__head">
              <span className="stats-summary-card__icon stats-summary-card__icon--income">
                <span className="material-symbols-outlined">trending_up</span>
              </span>
              <span className="stats-summary-card__label">Pemasukan</span>
            </div>
            <div className="stats-summary-card__value ui-amount text-income">{formatCurrency(annualIncome)}</div>
            <div className="stats-summary-card__meta">
              Rata-rata <strong className="ui-amount">{formatCompact(annualIncome / monthsWithData)}</strong> / bulan
            </div>
          </div>

          <div className="ui-card stats-summary-card">
            <div className="stats-summary-card__head">
              <span className="stats-summary-card__icon stats-summary-card__icon--expense">
                <span className="material-symbols-outlined">trending_down</span>
              </span>
              <span className="stats-summary-card__label">Pengeluaran</span>
            </div>
            <div className="stats-summary-card__value ui-amount text-expense">{formatCurrency(annualExpense)}</div>
            <div className="stats-summary-card__meta">
              Rata-rata <strong className="ui-amount">{formatCompact(annualExpense / monthsWithData)}</strong> / bulan
            </div>
          </div>

          <div className="ui-card stats-summary-card">
            <div className="stats-summary-card__head">
              <span className="stats-summary-card__icon stats-summary-card__icon--savings">
                <span className="material-symbols-outlined">savings</span>
              </span>
              <span className="stats-summary-card__label">Tabungan bersih</span>
            </div>
            <div className={`stats-summary-card__value ui-amount ${netSavings >= 0 ? '' : 'text-expense'}`}>
              {formatCurrency(netSavings)}
            </div>
            <div className="stats-summary-card__meta stats-summary-card__meta--rate">
              <span>Tingkat tabungan</span>
              <div className="savings-rate" role="img" aria-label={`Tingkat tabungan ${savingsLabel}`}>
                <div className="savings-rate__track">
                  <div className="savings-rate__fill" style={{ width: `${Math.max(0, Math.min(savingsRate ?? 0, 100))}%` }} />
                </div>
                <strong className={`ui-amount ${savingsRate !== null && savingsRate < 0 ? 'text-expense' : ''}`}>{savingsLabel}</strong>
              </div>
            </div>
          </div>
        </div>

        <RecapSection year={selectedYear} />

        {/* Arus kas 6 bulan */}
        <section className="ui-card stats-card">
          <div className="ui-section-header stats-card__header">
            <h3 className="ui-section-title">Arus kas 6 bulan terakhir</h3>
            <div className="stats-legend" aria-hidden="true">
              <span className="stats-legend__item">
                <span className="stats-legend__dot" style={{ background: palette.income }} />
                Pemasukan
              </span>
              <span className="stats-legend__item">
                <span className="stats-legend__dot" style={{ background: palette.expense }} />
                Pengeluaran
              </span>
            </div>
          </div>
          <div className="stats-chart-wrapper">
            <Bar data={barData} options={barOptions} aria-label="Grafik pemasukan dan pengeluaran 6 bulan terakhir" role="img" />
          </div>
        </section>

        {/* Distribusi kategori */}
        <section className="ui-card stats-card">
          <div className="ui-section-header stats-card__header stats-card__header--wrap">
            <h3 className="ui-section-title">Kategori {selectedYear}</h3>

            {/* Toggle hanya muncul di layar kecil */}
            <div className="ui-segmented breakdown-toggle" role="tablist" aria-label="Jenis kategori">
              <button
                type="button"
                role="tab"
                aria-selected={activeBreakdownTab === 'expense'}
                className={`ui-segmented__item ${activeBreakdownTab === 'expense' ? 'ui-segmented__item--active' : ''}`}
                onClick={() => setActiveBreakdownTab('expense')}
              >
                Pengeluaran
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeBreakdownTab === 'income'}
                className={`ui-segmented__item ${activeBreakdownTab === 'income' ? 'ui-segmented__item--active' : ''}`}
                onClick={() => setActiveBreakdownTab('income')}
              >
                Pemasukan
              </button>
            </div>
          </div>

          <div className="breakdown-grid">
            <BreakdownColumn
              type="expense"
              items={sortedExpense}
              total={totalExpense}
              year={selectedYear}
              hiddenOnMobile={activeBreakdownTab === 'income'}
            />
            <BreakdownColumn
              type="income"
              items={sortedIncome}
              total={totalIncome}
              year={selectedYear}
              hiddenOnMobile={activeBreakdownTab === 'expense'}
            />
          </div>
        </section>
      </div>
    </>
  );
};

export default Statistics;
