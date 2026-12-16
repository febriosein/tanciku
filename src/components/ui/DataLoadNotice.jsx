import { useEffect, useRef } from 'react';
import { useTransactions } from '../../context/TransactionContext';
import { useToast } from '../../context/ToastContext';

// Pemberitahuan sekali saat aplikasi dibuka bila ada data lama yang diperbaiki
// atau data rusak yang disimpan terpisah (lihat TransactionContext → loadNotice)
const DataLoadNotice = () => {
  const { loadNotice } = useTransactions();
  const toast = useToast();
  const shownRef = useRef(false);

  useEffect(() => {
    if (!loadNotice || shownRef.current) return;
    shownRef.current = true;
    toast.info(loadNotice, { duration: 8000 });
  }, [loadNotice, toast]);

  return null;
};

export default DataLoadNotice;
