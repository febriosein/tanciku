import React, { useState, useEffect } from 'react';
import { useTransactions } from '../../context/TransactionContext';
import { useToast } from '../../context/ToastContext';
import { WALLET_ICONS, WALLET_COLORS } from '../../utils/wallets';
import { parsePastedAmount } from '../../utils/amountInput';
import Modal from '../ui/Modal';
import './WalletModal.css';

const INITIAL_WALLET_FORM = {
  label: '',
  initialBalance: '',
  icon: 'account_balance',
  color: '#6366F1',
};

const WalletModal = ({ isOpen, onClose, wallet = null }) => {
  const { dispatch } = useTransactions();
  const toast = useToast();
  const isEditing = !!wallet;

  const [form, setForm] = useState(INITIAL_WALLET_FORM);
  const [error, setError] = useState('');

  useEffect(() => {
    if (wallet) {
      setForm({
        id: wallet.id,
        label: wallet.label || '',
        initialBalance: wallet.initialBalance !== undefined && wallet.initialBalance !== null ? String(wallet.initialBalance) : '',
        icon: wallet.icon || 'account_balance',
        color: wallet.color || '#6366F1',
      });
    } else {
      setForm(INITIAL_WALLET_FORM);
    }
    setError('');
  }, [wallet, isOpen]);

  // Tempel nominal format bank ("1.500.000,00") → 1500000, bukan 150000000
  const handleAmountPaste = (e) => {
    const amount = parsePastedAmount(e.clipboardData?.getData('text'));
    if (amount === null) return;
    e.preventDefault();
    setForm((f) => ({ ...f, initialBalance: amount }));
    if (error) setError('');
  };

  const handleAmountChange = (e) => {
    const raw = e.target.value.replace(/\D/g, '');
    setForm((f) => ({ ...f, initialBalance: raw }));
    if (error) setError('');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.label.trim()) {
      setError('Nama dompet tidak boleh kosong');
      return;
    }

    const payload = {
      ...form,
      label: form.label.trim(),
      initialBalance: Number(form.initialBalance || 0),
    };

    if (isEditing) {
      dispatch({ type: 'UPDATE_WALLET', payload });
      toast.success(`Dompet "${payload.label}" berhasil diperbarui!`);
    } else {
      dispatch({ type: 'ADD_WALLET', payload });
      toast.success(`Dompet "${payload.label}" berhasil ditambahkan!`);
    }

    onClose();
  };

  const formatDisplayAmount = (val) => {
    if (!val) return '';
    return Number(val).toLocaleString('id-ID');
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Edit Dompet' : 'Tambah Dompet'}
    >
      <form onSubmit={handleSubmit} className="wallet-form" noValidate>
        {/* Pratinjau */}
        <div className="wallet-preview" style={{ '--w-color': form.color }} aria-hidden="true">
          <div className="ui-icon-tile wallet-preview__icon">
            <span className="material-symbols-outlined">{form.icon}</span>
          </div>
          <div className="wallet-preview__text">
            <span className="wallet-preview__name">{form.label || 'Nama dompet'}</span>
            <span className="wallet-preview__balance ui-amount">
              Rp {formatDisplayAmount(form.initialBalance) || '0'}
            </span>
          </div>
        </div>

        {/* Nama */}
        <div className="wallet-form__field">
          <label htmlFor="wallet-name" className="ui-label">Nama</label>
          <input
            id="wallet-name"
            type="text"
            className={`ui-input ${error ? 'wallet-form__input--error' : ''}`}
            placeholder="Contoh: Bank Jago"
            value={form.label}
            onChange={(e) => {
              setForm((f) => ({ ...f, label: e.target.value }));
              if (error) setError('');
            }}
            maxLength={30}
            aria-invalid={!!error}
            aria-describedby={error ? 'wallet-name-error' : undefined}
            autoFocus
          />
          {error && <p id="wallet-name-error" className="wallet-form__error">{error}</p>}
        </div>

        {/* Saldo awal */}
        <div className="wallet-form__field">
          <label htmlFor="wallet-balance" className="ui-label">
            Saldo awal <span className="wallet-form__optional">(opsional)</span>
          </label>
          <div className="wallet-form__amount">
            <span className="wallet-form__currency">Rp</span>
            <input
              id="wallet-balance"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              className="ui-input ui-amount wallet-form__amount-input"
              placeholder="0"
              value={formatDisplayAmount(form.initialBalance)}
              onChange={handleAmountChange}
              onPaste={handleAmountPaste}
            />
          </div>
        </div>

        {/* Ikon */}
        <fieldset className="wallet-form__field">
          <legend className="ui-label">Ikon</legend>
          <div className="wallet-form__icons">
            {WALLET_ICONS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`wallet-icon-option ${form.icon === item.id ? 'wallet-icon-option--active' : ''}`}
                onClick={() => setForm((f) => ({ ...f, icon: item.id }))}
                title={item.label}
                aria-label={item.label}
                aria-pressed={form.icon === item.id}
              >
                <span className="material-symbols-outlined">{item.id}</span>
              </button>
            ))}
          </div>
        </fieldset>

        {/* Warna */}
        <fieldset className="wallet-form__field">
          <legend className="ui-label">Warna</legend>
          <div className="wallet-form__colors">
            {WALLET_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                className={`wallet-color-option ${form.color === color ? 'wallet-color-option--active' : ''}`}
                style={{ '--swatch': color }}
                onClick={() => setForm((f) => ({ ...f, color }))}
                aria-label={`Pilih warna ${color}`}
                aria-pressed={form.color === color}
              >
                {form.color === color && (
                  <span className="material-symbols-outlined">check</span>
                )}
              </button>
            ))}
          </div>
        </fieldset>

        {/* Aksi */}
        <div className="wallet-form__footer">
          <button type="button" className="ui-btn ui-btn--secondary" onClick={onClose}>
            Batal
          </button>
          <button type="submit" className="ui-btn ui-btn--primary">
            {isEditing ? 'Simpan' : 'Tambah Dompet'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

export default WalletModal;
