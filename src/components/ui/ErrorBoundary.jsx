import React from 'react';
import { BACKUP_KEY } from '../../utils/backup';
import './ErrorBoundary.css';

// tanciku_rusak = data rusak yang disimpan terpisah saat dimuat (ikut dicadangkan)
const DATA_KEYS = ['tanciku_transactions', 'tanciku_wallets', 'tanciku_profile', 'tanciku_budgets', 'tanciku_recurring', 'tanciku_goals', 'tanciku_rusak'];

// Unduh data mentah apa adanya, supaya tidak ada yang hilang walau aplikasi error
const downloadRawBackup = () => {
  const backup = { exportedAt: new Date().toISOString(), raw: {} };
  DATA_KEYS.forEach((key) => {
    try {
      backup.raw[key] = JSON.parse(localStorage.getItem(key));
    } catch {
      backup.raw[key] = localStorage.getItem(key);
    }
  });
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'tanciku_cadangan_darurat.json';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, confirmReset: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error('Tanciku error:', error, info?.componentStack);
  }

  handleReset = () => {
    DATA_KEYS.forEach((key) => localStorage.removeItem(key));
    localStorage.removeItem('tanciku_filter');
    localStorage.removeItem('tanciku_ai_chat'); // riwayat chat AI ikut dihapus
    localStorage.removeItem(BACKUP_KEY);
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="error-screen" role="alert">
        <div className="error-screen__card">
          <div className="error-screen__icon">
            <span className="material-symbols-outlined">error</span>
          </div>
          <h1 className="error-screen__title">Terjadi kesalahan</h1>
          <p className="error-screen__desc">
            Data Anda masih tersimpan di perangkat ini. Coba muat ulang, atau unduh cadangan dulu.
          </p>

          <div className="error-screen__actions">
            <button type="button" className="ui-btn ui-btn--primary ui-btn--block" onClick={() => window.location.reload()}>
              Muat ulang
            </button>
            <button type="button" className="ui-btn ui-btn--secondary ui-btn--block" onClick={downloadRawBackup}>
              Unduh cadangan data
            </button>
            {!this.state.confirmReset ? (
              <button
                type="button"
                className="ui-btn ui-btn--danger-ghost ui-btn--block"
                onClick={() => this.setState({ confirmReset: true })}
              >
                Hapus data & mulai ulang
              </button>
            ) : (
              <button type="button" className="ui-btn ui-btn--danger ui-btn--block" onClick={this.handleReset}>
                Ya, hapus semua data
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
