import React, { useState } from 'react';
import { useTransactions } from '../../context/TransactionContext';
import { useToast } from '../../context/ToastContext';
import { MAX_GOAL, createGoalId } from '../../utils/goals';
import AmountInput from '../ui/AmountInput';
import Modal from '../ui/Modal';

// Buat / edit target. Dipasang hanya saat dibuka.
const GoalFormModal = ({ goal = null, onClose }) => {
  const { today, dispatch } = useTransactions();
  const toast = useToast();
  const [label, setLabel] = useState(goal?.label || '');
  const [target, setTarget] = useState(goal ? String(goal.target) : '');
  const [deadline, setDeadline] = useState(goal?.deadline || '');
  const [error, setError] = useState(null); // { field, message }

  const reject = (field, message) => {
    setError({ field, message });
    document.getElementById(`goal-${field}`)?.focus();
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const amount = Number(target || 0);
    if (!label.trim()) return reject('label', 'Beri nama targetnya');
    if (amount <= 0) return reject('target', 'Isi jumlah yang ingin dikumpulkan');
    if (amount > MAX_GOAL) return reject('target', 'Maksimal Rp 1 triliun');
    // Tenggat lama yang sudah lewat boleh tetap, tapi yang baru harus di masa depan
    if (deadline && deadline <= today && deadline !== goal?.deadline) return reject('deadline', 'Pilih tanggal setelah hari ini');

    dispatch({
      type: 'SAVE_GOAL',
      payload: { id: goal?.id || createGoalId(), label: label.trim(), target: amount, deadline: deadline || null, ...(goal ? {} : { entries: [] }) },
    });
    toast.success(goal ? 'Target diperbarui' : 'Target dibuat');
    return onClose();
  };

  const errorFor = (field) => error?.field === field && (
    <p id={`goal-${field}-error`} className="wallet-form__error" role="alert">{error.message}</p>
  );
  const describe = (field) => (error?.field === field ? `goal-${field}-error` : undefined);

  return (
    <Modal isOpen onClose={onClose} title={goal ? 'Edit target' : 'Target baru'}>
      <form className="wallet-form" onSubmit={handleSubmit} noValidate>
        <div className="wallet-form__field">
          <label className="ui-label" htmlFor="goal-label">Menabung untuk</label>
          <input
            id="goal-label"
            type="text"
            className={`ui-input ${error?.field === 'label' ? 'wallet-form__input--error' : ''}`}
            placeholder="Contoh: Laptop"
            value={label}
            onChange={(e) => { setLabel(e.target.value); setError(null); }}
            maxLength={40}
            aria-invalid={error?.field === 'label'}
            aria-describedby={describe('label')}
            autoFocus={!goal}
          />
          {errorFor('label')}
        </div>

        <div className="wallet-form__field">
          <label className="ui-label" htmlFor="goal-target">Jumlah</label>
          <AmountInput
            id="goal-target"
            value={target}
            onChange={(v) => { setTarget(v); setError(null); }}
            invalid={error?.field === 'target'}
            aria-describedby={describe('target')}
          />
          {errorFor('target')}
        </div>

        <div className="wallet-form__field">
          <label className="ui-label" htmlFor="goal-deadline">
            Tenggat <span className="wallet-form__optional">(opsional)</span>
          </label>
          <input
            id="goal-deadline"
            type="date"
            className={`ui-input ${error?.field === 'deadline' ? 'wallet-form__input--error' : ''}`}
            value={deadline}
            onChange={(e) => { setDeadline(e.target.value); setError(null); }}
            aria-invalid={error?.field === 'deadline'}
            aria-describedby={describe('deadline')}
          />
          {errorFor('deadline')}
        </div>

        <div className="wallet-form__footer">
          <button type="button" className="ui-btn ui-btn--secondary" onClick={onClose}>Batal</button>
          <button type="submit" className="ui-btn ui-btn--primary">{goal ? 'Simpan' : 'Buat target'}</button>
        </div>
      </form>
    </Modal>
  );
};

export default GoalFormModal;
