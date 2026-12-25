import React, { useState } from 'react';
import { useTransactions } from '../../context/TransactionContext';
import { useToast } from '../../context/ToastContext';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDateShort } from '../../utils/formatDate';
import { MAX_GOAL, createGoalId, goalHint, goalProgress } from '../../utils/goals';
import AmountInput from '../ui/AmountInput';
import Modal from '../ui/Modal';
import GoalMeter from './GoalMeter';

const VISIBLE_ENTRIES = 5;

// Kemajuan sebuah target: menabung, mengambil, dan riwayatnya
const GoalDetailModal = ({ goal, money, onEdit, onClose }) => {
  const { today, dispatch } = useTransactions();
  const toast = useToast();
  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');
  const [showAll, setShowAll] = useState(false);

  const progress = goalProgress(goal, today);
  const entries = [...goal.entries].reverse();
  const visible = showAll ? entries : entries.slice(0, VISIBLE_ENTRIES);

  const handleEntry = (sign) => {
    const value = Number(amount || 0);
    if (value <= 0) return setError('Isi nominalnya dulu');
    if (value > MAX_GOAL) return setError('Maksimal Rp 1 triliun');
    if (sign < 0 && value > progress.saved) return setError(`Tabungannya baru ${formatCurrency(progress.saved)}`);

    const entry = { id: createGoalId('e'), amount: sign * value, date: today };
    dispatch({ type: 'ADD_GOAL_ENTRY', payload: { goalId: goal.id, entry } });
    setAmount('');
    setError('');
    // Angka dan riwayatnya langsung berubah di layar; pemberitahuan hanya untuk momen tercapai
    if (sign > 0 && !progress.done && progress.saved + value >= goal.target) toast.success(`Target ${goal.label} tercapai!`);
    return undefined;
  };

  const handleDelete = () => {
    onClose();
    dispatch({ type: 'DELETE_GOAL', payload: goal.id });
    toast.show({
      type: 'info',
      message: `Target ${goal.label} dihapus`,
      duration: 6000,
      actionText: 'Urungkan',
      onAction: () => dispatch({ type: 'SAVE_GOAL', payload: goal }),
    });
  };

  return (
    <Modal isOpen onClose={onClose} title={goal.label}>
      <div className="goal-detail">
        <div>
          <p>
            <span className="goal-detail__figure ui-amount">{money(progress.saved)}</span>
            {' '}
            <span className="goal-detail__of">dari {formatCurrency(goal.target)}</span>
          </p>
          <GoalMeter progress={progress} />
          <p className="goal-detail__hint">{goalHint(goal, progress, money)}</p>
        </div>

        <form onSubmit={(e) => { e.preventDefault(); handleEntry(1); }} noValidate>
          <label className="ui-label" htmlFor="goal-entry">Nominal</label>
          <div className="goal-detail__entry">
            <AmountInput
              id="goal-entry"
              value={amount}
              onChange={(v) => { setAmount(v); setError(''); }}
              invalid={!!error}
              aria-describedby="goal-entry-hint"
            />
            <button type="submit" className="ui-btn ui-btn--primary">Tabung</button>
            <button type="button" className="ui-btn ui-btn--secondary" onClick={() => handleEntry(-1)} disabled={progress.saved === 0}>
              Ambil
            </button>
          </div>
          {error
            ? <p id="goal-entry-hint" className="wallet-form__error" role="alert">{error}</p>
            : <p id="goal-entry-hint" className="goal-detail__note">Saldo dompet tidak berubah.</p>}
        </form>

        {entries.length > 0 && (
          <div>
            <h3 className="ui-label">Riwayat</h3>
            <ul className="goal-history">
              {visible.map((e) => (
                <li key={e.id} className="goal-history__item">
                  <span className="goal-history__date">{formatDateShort(e.date)}</span>
                  <span className="goal-history__kind">{e.amount > 0 ? 'Ditabung' : 'Diambil'}</span>
                  <span className="ui-amount goal-history__amount">{money(Math.abs(e.amount))}</span>
                  <button
                    type="button"
                    className="ui-icon-btn ui-icon-btn--sm ui-icon-btn--danger"
                    onClick={() => dispatch({ type: 'DELETE_GOAL_ENTRY', payload: { goalId: goal.id, entryId: e.id } })}
                    aria-label={`Hapus catatan ${formatDateShort(e.date)}`}
                    title="Hapus"
                  >
                    <span className="material-symbols-outlined">delete</span>
                  </button>
                </li>
              ))}
            </ul>
            {entries.length > VISIBLE_ENTRIES && !showAll && (
              <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm goal-history__more" onClick={() => setShowAll(true)}>
                Tampilkan semua ({entries.length})
              </button>
            )}
          </div>
        )}

        <div className="goal-detail__footer">
          <button type="button" className="ui-btn ui-btn--danger-ghost" onClick={handleDelete}>Hapus target</button>
          <button type="button" className="ui-btn ui-btn--secondary" onClick={onEdit}>Edit</button>
        </div>
      </div>
    </Modal>
  );
};

export default GoalDetailModal;
