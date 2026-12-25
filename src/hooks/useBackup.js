import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTransactions } from '../context/TransactionContext';
import { useToast } from '../context/ToastContext';
import { todayISO } from '../utils/formatDate';
import { saveJson } from '../utils/download';
import { APP_VERSION } from '../utils/version';
import {
  BACKUP_EVENT,
  BACKUP_KEY,
  fingerprintOf,
  isBackupDue,
  lastBackupLabel,
  readBackupInfo,
  recordBackup,
} from '../utils/backup';

/** Status cadangan data + aksi mencadangkan; dipakai Beranda (pengingat) dan Pengaturan. */
export const useBackup = () => {
  const { transactions, wallets, profile, budgets, recurring, goals } = useTransactions();
  const toast = useToast();
  const [info, setInfo] = useState(readBackupInfo);

  useEffect(() => {
    const sync = () => setInfo(readBackupInfo());
    const onStorage = (e) => { if (e.key === BACKUP_KEY || e.key === null) sync(); };
    window.addEventListener(BACKUP_EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(BACKUP_EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const fingerprint = useMemo(
    () => fingerprintOf({ transactions, wallets, profile, budgets, recurring, goals }),
    [transactions, wallets, profile, budgets, recurring, goals]
  );

  const savingRef = useRef(false); // ketukan kedua saat lembar Bagikan masih terbuka diabaikan
  const backup = useCallback(async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    try {
      const result = await saveJson(
        { version: APP_VERSION, exportedAt: new Date().toISOString(), profile, budgets, recurring, goals, wallets, transactions },
        `tanciku_backup_${todayISO()}.json`
      );
      if (result === 'cancelled') {
        toast.info('Cadangan belum disimpan');
        return;
      }
      recordBackup(fingerprint);
      toast.success(
        result === 'shared'
          ? 'Cadangan disimpan'
          : 'Cadangan diunduh. Simpan juga salinannya di luar perangkat ini, mis. Google Drive.',
        { duration: 6000 }
      );
    } catch {
      toast.error('Cadangan gagal dibuat. Coba lagi.');
    } finally {
      savingRef.current = false;
    }
  }, [budgets, fingerprint, goals, profile, recurring, toast, transactions, wallets]);

  return {
    due: isBackupDue({ info, transactions, fingerprint }),
    lastLabel: lastBackupLabel(info.at),
    changed: Boolean(info.at) && fingerprint !== info.fingerprint,
    every: info.every,
    backup,
  };
};
