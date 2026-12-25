import { useEffect } from 'react';
import { useTransactions } from '../../context/TransactionContext';
import { useToast } from '../../context/ToastContext';
import { formatCurrency } from '../../utils/formatCurrency';
import { recurringName } from '../../utils/recurring';

// Mencatat transaksi berulang yang sudah jatuh tempo: saat aplikasi dibuka, saat tanggal berganti,
// dan setelah cadangan dipulihkan.
const RecurringRunner = () => {
  const { recurring, today, dispatch, getLatestState } = useTransactions();
  const toast = useToast();

  useEffect(() => {
    const before = getLatestState();
    if (!before.recurring.some((r) => r.nextDate <= today)) return;
    const known = new Set(before.transactions.map((t) => t.id));
    dispatch({ type: 'RUN_RECURRING', payload: today });
    const created = getLatestState().transactions.filter((t) => !known.has(t.id));
    if (!created.length) return;

    toast.show({
      type: 'info',
      message: created.length === 1
        ? `${recurringName(created[0])} ${formatCurrency(created[0].amount)} tercatat otomatis`
        : `${created.length} transaksi berulang tercatat otomatis`,
      duration: 8000,
      actionText: 'Urungkan',
      onAction: () => dispatch({ type: 'DELETE_MULTIPLE_TRANSACTIONS', payload: created.map((t) => t.id) }),
    });
  }, [recurring, today, dispatch, getLatestState, toast]);

  return null;
};

export default RecurringRunner;
