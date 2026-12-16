import React, { useState } from 'react';
import { useTransactions } from '../context/TransactionContext';
import { useToast } from '../context/ToastContext';
import './Onboarding.css';

const Onboarding = ({ onComplete }) => {
  const { dispatch } = useTransactions();
  const toast = useToast();
  const [name, setName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error('Nama tidak boleh kosong!');
      return;
    }
    setIsSubmitting(true);
    dispatch({ type: 'SET_PROFILE', payload: { name: trimmed } });

    // Sedikit delay agar terasa smooth sebelum transisi
    setTimeout(() => {
      onComplete();
    }, 300);
  };

  return (
    <div className="onboarding-screen">
      <div className="onboarding-content animate-fade-in">
        <img
          src="/apple-touch-icon.png"
          alt="Tanciku"
          className="onboarding-logo"
          onError={(e) => { e.target.style.display = 'none'; }}
        />

        <h1 className="onboarding-title">Selamat datang di Tanciku</h1>

        <form onSubmit={handleSubmit} className="onboarding-form">
          <input
            id="onboarding-name"
            type="text"
            className="onboarding-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nama panggilan"
            aria-label="Nama panggilan"
            maxLength={30}
            autoFocus
            autoComplete="off"
          />

          <button
            type="submit"
            className="onboarding-btn"
            disabled={isSubmitting}
            aria-label={isSubmitting ? 'Memulai' : undefined}
          >
            {isSubmitting ? (
              <span className="material-symbols-outlined onboarding-btn-icon spinning">progress_activity</span>
            ) : (
              <>
                <span>Mulai</span>
                <span className="material-symbols-outlined onboarding-btn-icon">arrow_forward</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};

export default Onboarding;
