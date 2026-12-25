import { useEffect, useRef } from 'react';
import { useTransactions } from '../../context/TransactionContext';
import { useToast } from '../../context/ToastContext';
import { budgetAlert, budgetPeriod, budgetRows } from '../../utils/budget';

// Memberi tahu tepat saat sebuah transaksi membuat anggaran bulan ini hampir habis atau terlampaui,
// dari mana pun transaksinya dicatat (form, foto struk, suara, atau Asisten).
const BudgetWatcher = () => {
  const { budgets, transactions, today } = useTransactions();
  const toast = useToast();
  const previousRef = useRef(null);
  const { key } = budgetPeriod(null, today);

  useEffect(() => {
    const rows = budgetRows(budgets, transactions, key);
    const previous = previousRef.current;
    previousRef.current = { rows, budgets, key };
    // Baru dibuka, anggarannya diubah, atau ganti bulan: bukan karena transaksi baru
    if (!previous || previous.budgets !== budgets || previous.key !== key) return;
    const message = budgetAlert(previous.rows, rows);
    if (message) toast.info(message, { duration: 7000 });
  }, [budgets, transactions, key, toast]);

  return null;
};

export default BudgetWatcher;
