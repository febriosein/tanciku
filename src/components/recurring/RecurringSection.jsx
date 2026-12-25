import React, { useState } from 'react';
import { useTransactions } from '../../context/TransactionContext';
import { useToast } from '../../context/ToastContext';
import { getCategoryById } from '../../utils/categories';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDateShort } from '../../utils/formatDate';
import { recurringName } from '../../utils/recurring';
import RecurringModal from './RecurringModal';

// Daftar transaksi berulang di Pengaturan
const RecurringSection = () => {
  const { recurring, dispatch } = useTransactions();
  const toast = useToast();
  const [editing, setEditing] = useState(null); // aturan yang diedit, atau 'new'

  const rows = [...recurring].sort((a, b) => a.day - b.day);

  const handleDelete = (rule) => {
    dispatch({ type: 'DELETE_RECURRING', payload: rule.id });
    toast.show({
      type: 'info',
      message: `${recurringName(rule)} tidak lagi berulang`,
      duration: 6000,
      actionText: 'Urungkan',
      onAction: () => dispatch({ type: 'SAVE_RECURRING', payload: rule }),
    });
  };

  return (
    <section className="settings-section">
      <div className="settings-section__head">
        <h2 className="settings-section__title">Transaksi berulang</h2>
        <button type="button" className="ui-btn ui-btn--tonal ui-btn--sm" onClick={() => setEditing('new')}>
          <span className="material-symbols-outlined">add</span>
          <span>Tambah</span>
        </button>
      </div>

      <div className="ui-card settings-card">
        {rows.length === 0 ? (
          <div className="settings-row">
            <div className="ui-icon-tile settings-row__icon">
              <span className="material-symbols-outlined">event_repeat</span>
            </div>
            <div className="settings-row__text">
              <span className="settings-row__hint">Gaji, kos, atau langganan bisa tercatat sendiri tiap bulan.</span>
            </div>
          </div>
        ) : (
          <ul className="wallet-list">
            {rows.map((rule) => {
              const category = getCategoryById(rule.category);
              const name = recurringName(rule);
              return (
                <li key={rule.id} className="wallet-row" style={{ '--w-color': category.color }}>
                  <div className="ui-icon-tile wallet-row__icon" aria-hidden="true">{category.icon}</div>
                  <div className="wallet-row__name">
                    <span className="wallet-row__label">{name}</span>
                  </div>
                  <span className="wallet-row__sub">Berikutnya {formatDateShort(rule.nextDate)}</span>
                  <span className={`wallet-row__balance ui-amount ${rule.type === 'income' ? 'text-income' : ''}`}>
                    {rule.type === 'income' ? '+' : '-'}{formatCurrency(rule.amount)}
                  </span>
                  <div className="wallet-row__actions">
                    <button
                      type="button"
                      className="ui-icon-btn ui-icon-btn--sm"
                      onClick={() => setEditing(rule)}
                      title="Edit"
                      aria-label={`Edit ${name}`}
                    >
                      <span className="material-symbols-outlined">edit</span>
                    </button>
                    <button
                      type="button"
                      className="ui-icon-btn ui-icon-btn--sm ui-icon-btn--danger"
                      onClick={() => handleDelete(rule)}
                      title="Hapus"
                      aria-label={`Hapus ${name}`}
                    >
                      <span className="material-symbols-outlined">delete</span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {editing && <RecurringModal rule={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </section>
  );
};

export default RecurringSection;
