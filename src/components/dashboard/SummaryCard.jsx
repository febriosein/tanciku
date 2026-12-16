import React from 'react';
import { formatCurrency } from '../../utils/formatCurrency';
import './SummaryCard.css';

const VARIANTS = {
  income: { label: 'Pemasukan', icon: 'south_west' },
  expense: { label: 'Pengeluaran', icon: 'north_east' },
  balance: { label: 'Selisih', icon: 'swap_vert' },
};

const SummaryCard = ({ type, amount }) => {
  const { label, icon } = VARIANTS[type] || VARIANTS.balance;
  const isNegative = type === 'balance' && amount < 0;

  return (
    <article className={`stat-card stat-card--${type}`}>
      <div className="stat-card__head">
        <span className="stat-card__icon" aria-hidden="true">
          <span className="material-symbols-outlined">{icon}</span>
        </span>
        <span className="stat-card__label">{label}</span>
      </div>
      <p className={`stat-card__value ui-amount ${isNegative ? 'text-expense' : ''}`}>
        {formatCurrency(amount)}
      </p>
    </article>
  );
};

export default SummaryCard;
