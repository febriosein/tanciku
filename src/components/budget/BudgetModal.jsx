import React, { useState } from 'react';
import { useTransactions } from '../../context/TransactionContext';
import { useToast } from '../../context/ToastContext';
import { CATEGORIES } from '../../utils/categories';
import { formatCurrency } from '../../utils/formatCurrency';
import { parsePastedAmount } from '../../utils/amountInput';
import { MAX_BUDGET, budgetPeriod, hasBudgets, normalizeBudgets, spentByCategory } from '../../utils/budget';
import Modal from '../ui/Modal';
import './BudgetModal.css';

// Dipasang hanya saat dibuka (lihat Dashboard), jadi isian selalu mulai dari anggaran yang tersimpan
const BudgetModal = ({ onClose }) => {
  const { budgets, transactions, today, dispatch } = useTransactions();
  const toast = useToast();
  const [values, setValues] = useState(() =>
    Object.fromEntries(CATEGORIES.expense.map(({ id }) => [id, budgets[id] ? String(budgets[id]) : '']))
  );
  const [error, setError] = useState(null); // id kategori yang nominalnya terlalu besar

  // Pengeluaran bulan lalu sebagai patokan menentukan batas
  const lastMonth = spentByCategory(transactions, budgetPeriod(null, today).previousKey);

  const setValue = (id, value) => {
    setValues((v) => ({ ...v, [id]: value }));
    if (error === id) setError(null);
  };

  const handlePaste = (e, id) => {
    const amount = parsePastedAmount(e.clipboardData?.getData('text'));
    if (amount === null) return;
    e.preventDefault();
    setValue(id, amount);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const tooBig = CATEGORIES.expense.find(({ id }) => Number(values[id] || 0) > MAX_BUDGET);
    if (tooBig) {
      setError(tooBig.id);
      document.getElementById(`budget-${tooBig.id}`)?.focus();
      return;
    }
    const next = normalizeBudgets(Object.fromEntries(Object.entries(values).map(([id, v]) => [id, Number(v || 0)])));
    dispatch({ type: 'SET_BUDGETS', payload: next });
    if (hasBudgets(next)) toast.success('Anggaran disimpan');
    else if (hasBudgets(budgets)) toast.info('Semua anggaran dihapus');
    onClose();
  };

  return (
    <Modal isOpen onClose={onClose} title="Atur anggaran">
      <form onSubmit={handleSubmit} noValidate>
        <p className="budget-form__intro">Batas pengeluaran per bulan. Kosongkan kategori yang tidak perlu dibatasi.</p>

        <ul className="budget-form__list">
          {CATEGORIES.expense.map(({ id, label, icon }) => (
            <li key={id} className="budget-form__row">
              <span className="budget-form__icon" aria-hidden="true">{icon}</span>
              <div className="budget-form__text">
                <label htmlFor={`budget-${id}`} className="budget-form__label">{label}</label>
                {error === id ? (
                  <span id={`budget-${id}-hint`} className="budget-form__error" role="alert">Maksimal Rp 1 triliun</span>
                ) : (
                  <span id={`budget-${id}-hint`} className="budget-form__hint">
                    Bulan lalu {formatCurrency(lastMonth[id] || 0)}
                  </span>
                )}
              </div>
              <div className="budget-form__amount">
                <span className="budget-form__currency" aria-hidden="true">Rp</span>
                <input
                  id={`budget-${id}`}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  className="ui-input ui-amount budget-form__input"
                  placeholder="–"
                  value={values[id] ? Number(values[id]).toLocaleString('id-ID') : ''}
                  onChange={(e) => setValue(id, e.target.value.replace(/\D/g, '').slice(0, 15))}
                  onPaste={(e) => handlePaste(e, id)}
                  aria-invalid={error === id}
                  aria-describedby={`budget-${id}-hint`}
                />
              </div>
            </li>
          ))}
        </ul>

        <div className="budget-form__footer">
          <button type="button" className="ui-btn ui-btn--secondary" onClick={onClose}>Batal</button>
          <button type="submit" className="ui-btn ui-btn--primary">Simpan</button>
        </div>
      </form>
    </Modal>
  );
};

export default BudgetModal;
