import React, { useState } from 'react';
import { useTransactions } from '../../context/TransactionContext';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDateShort, formatMonthLabel } from '../../utils/formatDate';
import { budgetPeriod, budgetRows, budgetTotals, dailyAllowance, largestExpenses } from '../../utils/budget';
import './BudgetCard.css';

const VISIBLE_ROWS = 4;

const BudgetRow = ({ row, transactions, monthKey, open, onToggle }) => {
  const over = row.level === 'over';
  const panelId = `budget-detail-${row.category}`;

  return (
    <li className={`budget-row budget-row--${row.level}`} style={{ '--c-color': row.color }}>
      <button type="button" className="budget-row__main" onClick={onToggle} aria-expanded={open} aria-controls={panelId}>
        <span className="budget-row__icon" aria-hidden="true">{row.icon}</span>
        <span className="budget-row__name">
          <span className="budget-row__label">{row.label}</span>
          <span className="budget-row__caption">Batas {formatCurrency(row.limit)}</span>
        </span>
        <span className="budget-row__left">
          <span className="budget-row__amount ui-amount">{formatCurrency(Math.abs(row.remaining))}</span>
          <span className="budget-row__caption">{over ? 'lewat batas' : 'tersisa'}</span>
        </span>
        <span className="material-symbols-outlined budget-row__chevron" aria-hidden="true">expand_more</span>
        <span className="budget-row__meter" role="img" aria-label={`${row.percent}% terpakai`}>
          <span className="budget-row__track">
            <span className="budget-row__fill" style={{ width: `${Math.min(100, row.percent)}%` }} />
          </span>
          {/* Sepanjang kelebihannya; dibatasi di CSS supaya tidak keluar dari kartu */}
          {over && <span className="budget-row__overflow" style={{ width: `${row.percent - 100}%` }} />}
        </span>
      </button>

      {open && <BudgetDetail id={panelId} row={row} transactions={transactions} monthKey={monthKey} />}
    </li>
  );
};

// Jawaban untuk "kenapa segini?": pengeluaran terbesar di kategori itu
const BudgetDetail = ({ id, row, transactions, monthKey }) => {
  const { items, more } = largestExpenses(transactions, row.category, monthKey);
  return (
    <div id={id} className="budget-detail">
      {items.length === 0 ? (
        <p className="budget-detail__intro">Belum ada pengeluaran di bulan ini.</p>
      ) : (
        <>
          <p className="budget-detail__intro">
            Terpakai {formatCurrency(row.spent)}{items.length > 1 ? ', yang terbesar:' : ''}
          </p>
          <ul>
            {items.map((t) => (
              <li key={t.id} className="budget-detail__item">
                <span className="budget-detail__note">{t.note || row.label}</span>
                <span className="budget-detail__date">{formatDateShort(t.date)}</span>
                <span className="ui-amount">{formatCurrency(t.amount)}</span>
              </li>
            ))}
          </ul>
          {more > 0 && <p className="budget-detail__intro">dan {more} pengeluaran lain</p>}
        </>
      )}
    </div>
  );
};

// Anggaran bulan yang sedang dilihat. Terpakainya dihitung dari semua dompet, jadi filter lain
// di Beranda (dompet, kategori, pencarian) tidak mengubahnya.
const BudgetCard = ({ onEdit }) => {
  const { budgets, transactions, filter, today } = useTransactions();
  const [openId, setOpenId] = useState(null);
  const [showAll, setShowAll] = useState(false);

  const { key, year, month } = budgetPeriod(filter, today);
  const rows = budgetRows(budgets, transactions, key);
  if (!rows.length) return null;

  const totals = budgetTotals(rows);
  const daily = dailyAllowance(totals.remaining, key, today);
  // Satu baris tersembunyi lebih baik langsung ditampilkan daripada diganti tombol
  const collapsible = rows.length > VISIBLE_ROWS + 1;
  const visible = collapsible && !showAll ? rows.slice(0, VISIBLE_ROWS) : rows;

  return (
    <section className="ui-card budget-card" aria-labelledby="budget-card-title">
      <div className="budget-card__head">
        <h2 id="budget-card-title" className="ui-section-title">Anggaran {formatMonthLabel(year, month)}</h2>
        <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm budget-card__edit" onClick={onEdit}>
          Atur
        </button>
      </div>

      {rows.length > 1 ? (
        <div className="budget-card__summary">
          <p className={totals.remaining < 0 ? 'budget-card__total--over' : undefined}>
            <span className="budget-card__figure ui-amount">{formatCurrency(Math.abs(totals.remaining))}</span>
            <span className="budget-card__caption">
              {totals.remaining < 0 ? 'lewat dari' : 'tersisa dari'} {formatCurrency(totals.limit)}
            </span>
          </p>
          {daily && (
            <p className="budget-card__daily">
              <span className="budget-card__daily-figure ui-amount">{formatCurrency(daily)}</span>
              <span className="budget-card__caption">jatah per hari</span>
            </p>
          )}
        </div>
      ) : (
        // Satu anggaran: sisanya sudah tertulis di barisnya
        daily && <p className="budget-card__caption">Jatah {formatCurrency(daily)} per hari sampai akhir bulan</p>
      )}

      <ul className="budget-list">
        {visible.map((row) => (
          <BudgetRow
            key={row.category}
            row={row}
            transactions={transactions}
            monthKey={key}
            open={openId === row.category}
            onToggle={() => setOpenId((id) => (id === row.category ? null : row.category))}
          />
        ))}
      </ul>

      {collapsible && (
        <button
          type="button"
          className="ui-btn ui-btn--ghost ui-btn--sm budget-card__more"
          onClick={() => setShowAll((v) => !v)}
          aria-expanded={showAll}
        >
          {showAll ? 'Tampilkan lebih sedikit' : `Tampilkan ${rows.length - VISIBLE_ROWS} anggaran lain`}
        </button>
      )}
    </section>
  );
};

export default BudgetCard;
