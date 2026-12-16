import React from 'react';
import { useTransactions } from '../../context/TransactionContext';
import { formatCurrency } from '../../utils/formatCurrency';
import { useHideBalance, HIDDEN_AMOUNT } from '../../hooks/useHideBalance';
import './TotalBalanceCard.css';

// Hanya tampilan: "Rp" ditulis lebih kecil dari angkanya; teks yang terbaca tetap "Rp 720.000"
const renderAmount = (text) => {
  const match = /^(-?)Rp\s?(.*)$/u.exec(text);
  if (!match) return text;
  return (
    <>
      {match[1]}
      <span className="balance-card__currency">Rp</span>
      {' '}
      {match[2]}
    </>
  );
};

const TotalBalanceCard = () => {
  const { totalBalance, wallets } = useTransactions();
  const [hideBalance, toggleHideBalance] = useHideBalance();

  return (
    <section className="balance-card" data-purpose="total-saldo-card">
      <div className="balance-card__top">
        <span className="balance-card__label">Total saldo</span>
        <button
          type="button"
          className="balance-card__eye"
          onClick={toggleHideBalance}
          aria-label={hideBalance ? 'Tampilkan saldo' : 'Sembunyikan saldo'}
          aria-pressed={hideBalance}
        >
          <span className="material-symbols-outlined">
            {hideBalance ? 'visibility_off' : 'visibility'}
          </span>
        </button>
      </div>

      <p className="balance-card__amount ui-amount">
        {renderAmount(hideBalance ? HIDDEN_AMOUNT : formatCurrency(totalBalance))}
      </p>

      <p className="balance-card__meta">{wallets.length} dompet</p>
    </section>
  );
};

export default TotalBalanceCard;
