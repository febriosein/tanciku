import React from 'react';
import { useTransactions } from '../../context/TransactionContext';
import { useToast } from '../../context/ToastContext';
import { newRule, nextOccurrence, reschedule } from '../../utils/recurring';
import { FormDialog } from '../transactions/TransactionModal';

// Tambah / edit transaksi berulang. Formnya sama dengan form transaksi, hanya tanggalnya diganti
// "tanggal berapa tiap bulan". Dipasang hanya saat dibuka.
const RecurringModal = ({ rule = null, onClose }) => {
  const { wallets, today, dispatch } = useTransactions();
  const toast = useToast();

  const nextDateFor = (day) => {
    if (!rule) return nextOccurrence(day, today);
    return day === rule.day ? rule.nextDate : reschedule(rule, day, today);
  };

  const handleSubmit = ({ type, category, amount, note, wallet, day }) => {
    const fields = { type, category, amount, note, wallet, day };
    dispatch({
      type: 'SAVE_RECURRING',
      payload: rule ? { ...rule, ...fields, nextDate: nextDateFor(day) } : newRule(fields, today),
    });
    toast.success(rule ? 'Transaksi berulang diperbarui' : 'Transaksi berulang ditambahkan');
  };

  return (
    <FormDialog
      isOpen
      onClose={onClose}
      title={rule ? 'Edit transaksi berulang' : 'Transaksi berulang'}
      transaction={rule}
      wallets={wallets}
      onSubmit={handleSubmit}
      nextDateFor={nextDateFor}
    />
  );
};

export default RecurringModal;
