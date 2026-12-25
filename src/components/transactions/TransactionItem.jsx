import React, { useState } from 'react';
import { useTransactions } from '../../context/TransactionContext';
import { useToast } from '../../context/ToastContext';
import { getCategoryById } from '../../utils/categories';
import { getWalletById } from '../../utils/wallets';
import { formatDateShort } from '../../utils/formatDate';
import { isRecurringTransaction } from '../../utils/recurring';
import TransactionModal from './TransactionModal';
import TransactionDetailModal from './TransactionDetailModal';
import './TransactionItem.css';

const TransactionItem = ({
  transaction,
  isSelectionMode = false,
  isSelected = false,
  onToggleSelect,
  onDuplicate,
  showDate = false,
}) => {
  const { wallets, dispatch } = useTransactions();
  const toast = useToast();
  const [isEditing, setIsEditing] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [showDetail, setShowDetail] = useState(false);

  const category = getCategoryById(transaction.category);
  const wallet = getWalletById(transaction.wallet || 'cash', wallets);
  const isIncome = transaction.type === 'income';

  const handleDelete = () => {
    const deletedCopy = { ...transaction };
    dispatch({ type: 'DELETE_TRANSACTION', payload: transaction.id });
    setShowConfirm(false);

    toast.show({
      message: 'Transaksi dihapus',
      type: 'info',
      duration: 5000,
      actionText: 'Urungkan',
      onAction: () => {
        dispatch({ type: 'RESTORE_TRANSACTION', payload: deletedCopy });
        toast.success('Transaksi dipulihkan');
      },
    });
  };

  const handleItemClick = (e) => {
    if (isSelectionMode && onToggleSelect) {
      e.stopPropagation();
      onToggleSelect(transaction.id);
    } else {
      setShowDetail(true);
    }
  };

  const handleItemKeyDown = (e) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleItemClick(e);
    }
  };

  return (
    <>
      <div
        className={`transaction-item ${isSelectionMode ? 'transaction-item--selectable' : ''} ${isSelected ? 'transaction-item--selected' : ''}`}
        onClick={handleItemClick}
        onKeyDown={handleItemKeyDown}
        role="button"
        tabIndex={0}
        aria-pressed={isSelectionMode ? isSelected : undefined}
      >
        {isSelectionMode && (
          <div className="transaction-item__checkbox" onClick={(e) => e.stopPropagation()}>
            <input
              type="checkbox"
              className="transaction-checkbox"
              checked={isSelected}
              onChange={() => onToggleSelect && onToggleSelect(transaction.id)}
              aria-label={`Pilih transaksi ${category.label}`}
            />
          </div>
        )}

        <div className="transaction-item__icon" style={{ '--cat-color': category.color }} aria-hidden="true">
          {category.icon}
        </div>

        <div className="transaction-item__info">
          <div className="transaction-item__title">{category.label}</div>
          <div className="transaction-item__meta">
            {showDate && (
              <>
                <span className="transaction-item__date">{formatDateShort(transaction.date)}</span>
                <span className="transaction-item__sep" aria-hidden="true">·</span>
              </>
            )}
            <span className="transaction-item__wallet">
              <span className="material-symbols-outlined" aria-hidden="true">{wallet.icon}</span>
              <span>{wallet.label}</span>
              {isRecurringTransaction(transaction) && (
                <span className="material-symbols-outlined" role="img" aria-label="Dicatat otomatis" title="Dicatat otomatis">event_repeat</span>
              )}
            </span>
            {transaction.note && (
              <>
                <span className="transaction-item__sep" aria-hidden="true">·</span>
                <span className="transaction-item__note">{transaction.note}</span>
              </>
            )}
          </div>
        </div>

        <span className={`transaction-item__amount ui-amount ${isIncome ? 'transaction-item__amount--income' : 'transaction-item__amount--expense'}`}>
          {isIncome ? '+' : '-'}Rp {Number(transaction.amount || 0).toLocaleString('id-ID')}
        </span>

        {!isSelectionMode && (
          <div className="transaction-item__actions">
            {onDuplicate && (
              <button
                type="button"
                className="ui-icon-btn ui-icon-btn--sm"
                onClick={(e) => {
                  e.stopPropagation();
                  onDuplicate(transaction);
                }}
                title="Duplikat"
                aria-label="Duplikat transaksi"
              >
                <span className="material-symbols-outlined">content_copy</span>
              </button>
            )}

            <button
              type="button"
              className="ui-icon-btn ui-icon-btn--sm"
              onClick={(e) => {
                e.stopPropagation();
                setIsEditing(true);
              }}
              title="Edit"
              aria-label="Edit transaksi"
            >
              <span className="material-symbols-outlined">edit</span>
            </button>

            <button
              type="button"
              className="ui-icon-btn ui-icon-btn--sm ui-icon-btn--danger"
              onClick={(e) => {
                e.stopPropagation();
                setShowConfirm(true);
              }}
              title="Hapus"
              aria-label="Hapus transaksi"
            >
              <span className="material-symbols-outlined">delete</span>
            </button>
          </div>
        )}

        {showConfirm && (
          <div
            className="transaction-item__confirm animate-fade-in"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            role="alertdialog"
            aria-label="Konfirmasi hapus"
          >
            <span className="transaction-item__confirm-text">Hapus transaksi ini?</span>
            <div className="transaction-item__confirm-actions">
              <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm" onClick={() => setShowConfirm(false)}>
                Batal
              </button>
              <button type="button" className="ui-btn ui-btn--danger ui-btn--sm" onClick={handleDelete}>
                Hapus
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modal hanya dipasang saat dibuka: daftar ribuan transaksi tetap ringan */}
      {isEditing && (
        <TransactionModal
          isOpen
          onClose={() => setIsEditing(false)}
          transaction={transaction}
        />
      )}

      {showDetail && (
        <TransactionDetailModal
          isOpen
          onClose={() => setShowDetail(false)}
          transaction={transaction}
          onEdit={() => setIsEditing(true)}
          onDuplicate={onDuplicate}
          onDelete={handleDelete}
        />
      )}
    </>
  );
};

export default TransactionItem;
