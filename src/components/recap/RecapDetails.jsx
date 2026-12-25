import React from 'react';
import { formatCurrency } from '../../utils/formatCurrency';
import { recapHighlights } from '../../utils/recap';
import './Recap.css';

// Isi rekap satu bulan; dipakai kartu di Beranda dan bagian "Rekap" di Statistik
const RecapDetails = ({ recap }) => (
  <>
    <dl className="recap-totals">
      <div className="recap-totals__item">
        <dt>Pemasukan</dt>
        <dd className="ui-amount">{formatCurrency(recap.income)}</dd>
      </div>
      <div className="recap-totals__item">
        <dt>Pengeluaran</dt>
        <dd className="ui-amount">{formatCurrency(recap.expense)}</dd>
      </div>
      <div className="recap-totals__item recap-totals__item--net">
        <dt>Selisih</dt>
        <dd className={`ui-amount ${recap.net < 0 ? 'text-expense' : 'text-income'}`}>{formatCurrency(recap.net)}</dd>
      </div>
    </dl>

    <ul className="recap-list">
      {recapHighlights(recap).map(({ icon, tone, text }) => (
        <li key={icon} className="recap-list__item">
          <span className={`material-symbols-outlined recap-list__icon ${tone ? `recap-list__icon--${tone}` : ''}`} aria-hidden="true">{icon}</span>
          <span>{text}</span>
        </li>
      ))}
    </ul>
  </>
);

export default RecapDetails;
