import React, { useState } from 'react';
import { useTransactions } from '../../context/TransactionContext';
import { monthLabelOf } from '../../utils/period';
import { RECAP_KEY, monthRecap, recapDue } from '../../utils/recap';
import RecapDetails from './RecapDetails';

const readSeen = () => {
  try {
    return localStorage.getItem(RECAP_KEY);
  } catch {
    return null;
  }
};

// Rekap bulan lalu, tampil di Beranda selama minggu pertama bulan baru sampai ditutup.
// Sesudahnya tetap bisa dilihat di Statistik.
const RecapCard = () => {
  const { transactions, budgets, today } = useTransactions();
  const [seen, setSeen] = useState(readSeen);

  const key = recapDue(today, seen);
  const recap = key && monthRecap(transactions, budgets, key);
  if (!recap) return null;

  const handleClose = () => {
    try {
      localStorage.setItem(RECAP_KEY, key);
    } catch (e) {
      console.error(e);
    }
    setSeen(key);
  };

  return (
    <section className="ui-card" aria-labelledby="recap-title">
      <div className="ui-section-header">
        <h2 id="recap-title" className="ui-section-title">Rekap {monthLabelOf(`${key}-01`)}</h2>
        <button type="button" className="ui-icon-btn ui-icon-btn--sm" onClick={handleClose} aria-label="Tutup rekap">
          <span className="material-symbols-outlined">close</span>
        </button>
      </div>
      <RecapDetails recap={recap} />
    </section>
  );
};

export default RecapCard;
