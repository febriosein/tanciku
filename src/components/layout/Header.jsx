import React, { useState } from 'react';
import { useTransactions } from '../../context/TransactionContext';
import { getGreeting } from '../../utils/formatDate';
import TransactionModal from '../transactions/TransactionModal';
import './Header.css';

const Header = ({ title, subtitle, showGreeting = false }) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const { profile } = useTransactions();

  const userName = profile?.name ? profile.name : 'Pengguna';
  const heading = showGreeting ? `${getGreeting()}, ${userName}` : title;

  return (
    <>
      <header className="page-header">
        <div className="page-header__titles">
          <h1 className="page-header__title">{heading}</h1>
          {subtitle && <p className="page-header__subtitle">{subtitle}</p>}
        </div>

        <button
          type="button"
          className="ui-btn ui-btn--primary page-header__add-btn"
          onClick={() => setIsModalOpen(true)}
          id="btn-add-transaction"
        >
          <span className="material-symbols-outlined">add</span>
          <span>Tambah Transaksi</span>
        </button>
      </header>

      <TransactionModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
      />
    </>
  );
};

export default Header;
