import { useCallback, useRef, useState } from 'react';
import { useToast } from '../context/ToastContext';
import { loadPdfExporter } from '../lazyParts';

/** Unduh laporan PDF. Pembuat PDF baru dimuat saat pertama kali dipakai. */
export const usePdfExport = () => {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const exportPdf = useCallback(async (...args) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const create = await loadPdfExporter().catch(() => null);
      if (!create) {
        toast.error('Pembuat PDF belum bisa dimuat. Periksa internet lalu coba lagi.');
        return;
      }
      create(...args);
      toast.success('Laporan PDF berhasil diunduh!');
    } catch {
      toast.error('Gagal membuat dokumen PDF!');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [toast]);

  return { exportPdf, busy };
};
