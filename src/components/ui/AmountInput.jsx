import React from 'react';
import { parsePastedAmount } from '../../utils/amountInput';
import '../wallets/WalletModal.css';

// Kolom nominal rupiah: hanya angka, titik ribuan otomatis, dan menerima tempelan format bank.
// value & onChange memakai teks angka polos ("1500000"); kosong = ''.
const AmountInput = ({ value, onChange, invalid = false, ...props }) => (
  <div className="wallet-form__amount">
    <span className="wallet-form__currency" aria-hidden="true">Rp</span>
    <input
      type="text"
      inputMode="numeric"
      autoComplete="off"
      placeholder="0"
      {...props}
      className={`ui-input ui-amount wallet-form__amount-input ${invalid ? 'wallet-form__input--error' : ''}`}
      aria-invalid={invalid}
      value={value ? Number(value).toLocaleString('id-ID') : ''}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 15))}
      onPaste={(e) => {
        const amount = parsePastedAmount(e.clipboardData?.getData('text'));
        if (amount === null) return;
        e.preventDefault();
        onChange(amount);
      }}
    />
  </div>
);

export default AmountInput;
