import React, { useEffect, useRef } from 'react';
import { useTransactions } from '../../context/TransactionContext';
import { useToast } from '../../context/ToastContext';
import { getCategoryById } from '../../utils/categories';
import { getWalletById } from '../../utils/wallets';
import { parseISODate } from '../../utils/formatDate';
import './TransactionDetailModal.css';

const TransactionDetailModal = ({
  isOpen,
  onClose,
  transaction,
  onEdit,
  onDuplicate,
  onDelete,
}) => {
  const { wallets } = useTransactions();
  const toast = useToast();
  const overlayRef = useRef(null);

  // Kunci scroll & tombol Escape — hanya saat modal ini terbuka, supaya baris lain
  // yang detailnya tertutup tidak membuka kunci scroll milik modal yang sedang tampil
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  // Fokus keyboard/pembaca layar pindah ke lembar detail, lalu kembali ke baris asal saat ditutup
  useEffect(() => {
    if (!isOpen) return undefined;
    const previous = document.activeElement;
    const frame = requestAnimationFrame(() => overlayRef.current?.querySelector('button')?.focus());
    return () => {
      cancelAnimationFrame(frame);
      if (previous instanceof HTMLElement && document.contains(previous)) previous.focus();
    };
  }, [isOpen]);

  if (!isOpen || !transaction) return null;

  const category = getCategoryById(transaction.category);
  const wallet = getWalletById(transaction.wallet || 'cash', wallets);
  const isIncome = transaction.type === 'income';

  // Format full date (e.g., "Kamis, 24 September 2026")
  const parsedDate = parseISODate(transaction.date);
  const formattedFullDate = parsedDate.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  // Reference number format: #TRX-YYYYMMDD-XXXX
  const dateNum = String(transaction.date || '').replace(/-/g, '');
  const idSuffix = String(transaction.id || '').replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase() || '8A2F';
  const referenceNumber = `#TRX-${dateNum}-${idSuffix}`;

  const formattedAmount = `${isIncome ? '+' : '-'}Rp ${Number(transaction.amount || 0).toLocaleString('id-ID')}`;

  const handleCopyRef = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(referenceNumber);
      toast.success('Nomor referensi disalin');
    }
  };

  const handleShareReceipt = async () => {
    const receiptText = `*BUKTI TRANSAKSI - TANCIKU*
================================
Status        : Berhasil
Nominal       : ${formattedAmount}
Jenis         : ${isIncome ? 'Pemasukan' : 'Pengeluaran'}
Kategori      : ${category.label}
Sumber Dana   : ${wallet.label}
Tanggal       : ${formattedFullDate}
Catatan       : ${transaction.note || '-'}
No. Referensi : ${referenceNumber}
================================
Dicatat dengan Tanciku Financial Suite`;

    if (navigator.share && window.innerWidth <= 768) {
      try {
        await navigator.share({
          title: 'Bukti Transaksi Tanciku',
          text: receiptText,
        });
        return;
      } catch (err) {
        // User cancelled or share failed, fallback to copy
        if (err.name === 'AbortError') return;
      }
    }

    if (navigator.clipboard) {
      navigator.clipboard.writeText(receiptText);
      toast.success('Struk disalin ke clipboard');
    }
  };

  const handleOverlayClick = (e) => {
    if (e.target === overlayRef.current) {
      onClose();
    }
  };

  return (
    <div
      className="receipt-overlay"
      ref={overlayRef}
      onClick={handleOverlayClick}
      role="dialog"
      aria-modal="true"
      aria-label="Detail transaksi"
    >
      <div className="receipt-sheet">
        <div className="receipt-sheet__header">
          <span className="receipt-sheet__title">Detail transaksi</span>
          <button
            type="button"
            className="ui-icon-btn"
            onClick={onClose}
            aria-label="Tutup"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div className="receipt-sheet__body">
          {/* Ringkasan */}
          <div className="receipt-hero">
            <div className="receipt-hero__icon" style={{ '--cat-color': category.color }} aria-hidden="true">
              {category.icon}
            </div>
            <div className={`receipt-hero__amount ui-amount ${isIncome ? 'receipt-hero__amount--income' : 'receipt-hero__amount--expense'}`}>
              {formattedAmount}
            </div>
            <div className="receipt-hero__category">{category.label}</div>
          </div>

          <div className="receipt-divider" aria-hidden="true" />

          {/* Rincian */}
          <dl className="receipt-details">
            <div className="receipt-row">
              <dt>Tanggal</dt>
              <dd>{formattedFullDate}</dd>
            </div>

            <div className="receipt-row">
              <dt>Jenis</dt>
              <dd>
                <span className={`ui-badge ${isIncome ? 'ui-badge--income' : 'ui-badge--expense'}`}>
                  {isIncome ? 'Pemasukan' : 'Pengeluaran'}
                </span>
              </dd>
            </div>

            <div className="receipt-row">
              <dt>Dompet</dt>
              <dd className="receipt-row__wallet">
                <span className="material-symbols-outlined" aria-hidden="true">{wallet.icon}</span>
                <span>{wallet.label}</span>
              </dd>
            </div>

            <div className="receipt-row">
              <dt>Kategori</dt>
              <dd>{category.label}</dd>
            </div>

            <div className="receipt-row">
              <dt>Catatan</dt>
              <dd className={transaction.note ? 'receipt-row__note' : 'receipt-row__empty'}>
                {transaction.note || '—'}
              </dd>
            </div>

            <div className="receipt-row">
              <dt>No. referensi</dt>
              <dd className="receipt-row__ref">
                <span className="ui-amount">{referenceNumber}</span>
                <button
                  type="button"
                  className="ui-icon-btn ui-icon-btn--sm"
                  onClick={handleCopyRef}
                  title="Salin nomor referensi"
                  aria-label="Salin nomor referensi"
                >
                  <span className="material-symbols-outlined">content_copy</span>
                </button>
              </dd>
            </div>
          </dl>

          {/* Aksi */}
          <div className="receipt-actions">
            <button
              type="button"
              className="ui-btn ui-btn--primary ui-btn--block"
              onClick={handleShareReceipt}
            >
              <span className="material-symbols-outlined">ios_share</span>
              <span>Bagikan struk</span>
            </button>

            <div className={`receipt-actions__row ${onDuplicate ? '' : 'receipt-actions__row--two'}`}>
              {onDuplicate && (
                <button
                  type="button"
                  className="ui-btn ui-btn--secondary"
                  onClick={() => {
                    onClose();
                    onDuplicate(transaction);
                  }}
                >
                  <span className="material-symbols-outlined">content_copy</span>
                  <span>Duplikat</span>
                </button>
              )}

              <button
                type="button"
                className="ui-btn ui-btn--secondary"
                onClick={() => {
                  onClose();
                  if (onEdit) onEdit(transaction);
                }}
              >
                <span className="material-symbols-outlined">edit</span>
                <span>Edit</span>
              </button>

              <button
                type="button"
                className="ui-btn ui-btn--secondary receipt-actions__delete"
                onClick={() => {
                  onClose();
                  if (onDelete) onDelete(transaction);
                }}
              >
                <span className="material-symbols-outlined">delete</span>
                <span>Hapus</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TransactionDetailModal;
