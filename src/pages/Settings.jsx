import React, { useEffect, useState } from 'react';
import Header from '../components/layout/Header';
import { useTransactions } from '../context/TransactionContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import WalletModal from '../components/wallets/WalletModal';
import InstallGuideModal from '../components/pwa/InstallGuideModal';
import AiSettings from '../components/ai/AiSettings';
import RecurringSection from '../components/recurring/RecurringSection';
import { formatCurrency } from '../utils/formatCurrency';
import { todayISO } from '../utils/formatDate';
import { getFallbackWallet } from '../utils/wallets';
import { normalizeTransactions, normalizeWallets, normalizeProfile } from '../utils/sanitize';
import { readQuarantine, quarantineCount, clearQuarantine, QUARANTINE_EVENT, QUARANTINE_KEY } from '../utils/quarantine';
import { useHideBalance, HIDDEN_AMOUNT } from '../hooks/useHideBalance';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { useBackup } from '../hooks/useBackup';
import { usePdfExport } from '../hooks/usePdfExport';
import { APP_COMMIT, APP_VERSION } from '../utils/version';
import { BACKUP_INTERVALS, BACKUP_KEY, fingerprintOf, recordBackup, setBackupInterval } from '../utils/backup';
import { downloadJson } from '../utils/download';
import { hasBudgets, normalizeBudgets } from '../utils/budget';
import { RECAP_KEY } from '../utils/recap';
import './Settings.css';

const Settings = () => {
  const { transactions, wallets, walletBalances, totalBalance, profile, dispatch, getLatestState } = useTransactions();
  const { theme, setTheme } = useTheme();
  const toast = useToast();

  const [userName, setUserName] = useState(profile?.name || '');
  const [isEditingName, setIsEditingName] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  // Wallet Modal state
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [selectedWalletToEdit, setSelectedWalletToEdit] = useState(null);
  const [walletToDelete, setWalletToDelete] = useState(null);

  // Data impor yang menunggu konfirmasi sebelum menimpa data saat ini
  const [pendingImport, setPendingImport] = useState(null);

  // PWA Install Modal state
  const [installModalOpen, setInstallModalOpen] = useState(false);

  // "Sembunyikan saldo" berlaku juga di halaman ini
  const [hideBalance] = useHideBalance();
  const money = (value) => (hideBalance ? HIDDEN_AMOUNT : formatCurrency(value));

  const { lastLabel, changed, every, backup } = useBackup();

  // Data rusak yang disimpan terpisah saat aplikasi dimuat
  const [quarantine, setQuarantine] = useState(readQuarantine);
  useEffect(() => {
    const sync = () => setQuarantine(readQuarantine());
    window.addEventListener(QUARANTINE_EVENT, sync);
    return () => window.removeEventListener(QUARANTINE_EVENT, sync);
  }, []);
  const brokenCount = quarantineCount(quarantine);

  const handleDownloadBroken = () => {
    if (!quarantine) return;
    downloadJson(quarantine, `tanciku_data_rusak_${todayISO()}.json`);
  };

  const handleClearBroken = () => {
    clearQuarantine();
    toast.info('Data rusak dihapus');
  };

  const handleSaveProfile = (e) => {
    if (e) e.preventDefault();
    if (!userName.trim()) {
      toast.error('Nama profil tidak boleh kosong');
      return;
    }
    dispatch({ type: 'SET_PROFILE', payload: { name: userName.trim() } });
    setIsEditingName(false);
    toast.success('Nama profil berhasil disimpan!');
  };

  const handleOpenAddWallet = () => {
    setSelectedWalletToEdit(null);
    setWalletModalOpen(true);
  };

  const handleOpenEditWallet = (wallet) => {
    setSelectedWalletToEdit(wallet);
    setWalletModalOpen(true);
  };

  // Dialog konfirmasi: fokus & tombol Esc
  const deleteDialogRef = useDialogFocus(Boolean(walletToDelete), () => setWalletToDelete(null));
  const importDialogRef = useDialogFocus(Boolean(pendingImport), () => setPendingImport(null));

  // Dompet tujuan untuk transaksi dari dompet yang akan dihapus
  const deleteTarget = walletToDelete ? getFallbackWallet(wallets, walletToDelete.id) : null;

  const handleConfirmDeleteWallet = () => {
    if (!walletToDelete || !deleteTarget) return;
    dispatch({ type: 'DELETE_WALLET', payload: walletToDelete.id });
    toast.info(`Dompet "${walletToDelete.label}" dihapus. Transaksinya dipindahkan ke ${deleteTarget.label}.`);
    setWalletToDelete(null);
  };

  const { exportPdf, busy: pdfBusy } = usePdfExport();
  const handleExportPDF = () => {
    // Laporan seluruh waktu: total dihitung dari SEMUA transaksi (bukan filter aktif),
    // baris diurutkan dari tanggal terbaru
    const allSorted = [...transactions].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    const income = transactions.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const expense = transactions.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    exportPdf(allSorted, { income, expense, balance: income - expense }, 'Laporan Lengkap Seluruh Waktu', profile, wallets);
  };

  const handleImportJSON = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      let imported;
      try {
        imported = JSON.parse(event.target.result);
      } catch {
        toast.error('File bukan JSON yang valid');
        return;
      }

      // File "Unduh cadangan data" dari layar error berbentuk { raw: { tanciku_transactions, … } }
      const emergency = imported?.raw && Array.isArray(imported.raw.tanciku_transactions) ? imported.raw : null;
      if (emergency) {
        imported = {
          transactions: emergency.tanciku_transactions,
          wallets: emergency.tanciku_wallets,
          profile: emergency.tanciku_profile,
          budgets: emergency.tanciku_budgets,
          recurring: emergency.tanciku_recurring,
          goals: emergency.tanciku_goals,
        };
      }

      const isBackup = imported && !Array.isArray(imported) && Array.isArray(imported.transactions);
      const rawTransactions = Array.isArray(imported) ? imported : isBackup ? imported.transactions : null;
      if (!rawTransactions) {
        toast.error('Format file tidak dikenali');
        return;
      }

      const { items, skipped } = normalizeTransactions(rawTransactions);
      if (items.length === 0 && rawTransactions.length > 0) {
        toast.error('Tidak ada transaksi valid di file ini');
        return;
      }

      // Tampilkan konfirmasi dulu — impor akan mengganti data saat ini
      setPendingImport({
        transactions: items,
        skipped,
        wallets: isBackup && Array.isArray(imported.wallets) ? normalizeWallets(imported.wallets) : null,
        profile: isBackup && imported.profile ? normalizeProfile(imported.profile) : null,
        // File dari sebelum ada fitur ini: yang sekarang dibiarkan
        budgets: isBackup && imported.budgets ? normalizeBudgets(imported.budgets) : null,
        recurring: isBackup && Array.isArray(imported.recurring) ? imported.recurring : null,
        goals: isBackup && Array.isArray(imported.goals) ? imported.goals : null,
      });
    };
    reader.onerror = () => toast.error('Gagal membaca file');
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmImport = () => {
    if (!pendingImport) return;
    const { transactions: items, wallets: importedWallets, profile: importedProfile, budgets: importedBudgets, recurring: importedRecurring, goals: importedGoals, skipped } = pendingImport;

    // Transaksi dulu, baru dompet: dompet yang dipakai transaksi tapi tidak ada di file
    // dibuat otomatis, dan tidak ada dompet sisa dari data lama yang ikut tercipta
    dispatch({ type: 'SET_TRANSACTIONS', payload: items });
    if (importedWallets) dispatch({ type: 'SET_WALLETS', payload: importedWallets });
    if (importedBudgets) dispatch({ type: 'SET_BUDGETS', payload: importedBudgets });
    if (importedRecurring) dispatch({ type: 'SET_RECURRING', payload: importedRecurring });
    if (importedGoals) dispatch({ type: 'SET_GOALS', payload: importedGoals });
    if (importedProfile && importedProfile.name) {
      dispatch({ type: 'SET_PROFILE', payload: importedProfile });
      setUserName(importedProfile.name);
    }

    // File cadangan lengkap = data sekarang sudah punya salinan, jadi pengingat mulai dihitung dari sini
    const latest = getLatestState();
    const complete = importedWallets && !skipped &&
      (importedBudgets || !hasBudgets(latest.budgets)) &&
      (importedRecurring || !latest.recurring.length) &&
      (importedGoals || !latest.goals.length);
    if (complete) recordBackup(fingerprintOf(latest));

    setPendingImport(null);
    toast.success(
      skipped > 0
        ? `${items.length} transaksi dipulihkan · ${skipped} data tidak dikenali dilewati`
        : `${items.length} transaksi dipulihkan`
    );
  };

  const handleResetData = () => {
    // Hapus semua data tanciku dari localStorage secara langsung (sinkron)
    // supaya saat halaman di-reload, App.jsx mendeteksi pengguna "baru"
    // dan menampilkan layar onboarding dari awal.
    localStorage.removeItem('tanciku_transactions');
    localStorage.removeItem('tanciku_wallets');
    localStorage.removeItem('tanciku_filter');
    // Riwayat chat AI berisi nominal, catatan & foto struk — ikut dihapus
    localStorage.removeItem('tanciku_ai_chat');
    localStorage.removeItem(QUARANTINE_KEY);
    localStorage.removeItem(BACKUP_KEY);
    ['tanciku_budgets', 'tanciku_recurring', 'tanciku_goals', RECAP_KEY].forEach((key) => localStorage.removeItem(key));
    // Set profil dengan nama kosong → memicu onboarding saat reload
    localStorage.setItem('tanciku_profile', JSON.stringify({ name: '', currency: 'IDR' }));

    // Reload halaman — App.jsx akan cek isFirstTime dan tampilkan onboarding
    window.location.reload();
  };

  const userInitial = (userName || 'R').charAt(0).toUpperCase();

  return (
    <>
      <Header title="Pengaturan" />

      <div className="settings">
        {/* ===== Profil ===== */}
        <section className="settings-section">
          <h2 className="settings-section__title">Profil</h2>
          <div className="ui-card settings-card">
            {!isEditingName ? (
              <div className="settings-row">
                <div className="settings-avatar" aria-hidden="true">{userInitial}</div>
                <div className="settings-row__text">
                  <span className="settings-row__label settings-row__label--lg">{userName}</span>
                  <span className="settings-row__hint">Rupiah Indonesia (IDR)</span>
                </div>
                <button
                  type="button"
                  className="ui-btn ui-btn--ghost ui-btn--sm"
                  onClick={() => setIsEditingName(true)}
                >
                  <span className="material-symbols-outlined">edit</span>
                  <span>Ubah</span>
                </button>
              </div>
            ) : (
              <form onSubmit={handleSaveProfile} className="settings-row settings-profile-form">
                <div className="settings-avatar" aria-hidden="true">{userInitial}</div>
                <input
                  type="text"
                  className="ui-input settings-profile-form__input"
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  placeholder="Nama panggilan"
                  aria-label="Nama panggilan"
                  maxLength={30}
                  autoFocus
                />
                <div className="settings-profile-form__actions">
                  <button
                    type="button"
                    className="ui-btn ui-btn--ghost ui-btn--sm"
                    onClick={() => {
                      setUserName(profile?.name || '');
                      setIsEditingName(false);
                    }}
                  >
                    Batal
                  </button>
                  <button type="submit" className="ui-btn ui-btn--primary ui-btn--sm">
                    Simpan
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>

        {/* ===== Tampilan ===== */}
        <section className="settings-section">
          <h2 className="settings-section__title">Tampilan</h2>
          <div className="ui-card settings-card">
            <div className="settings-row">
              <div className="ui-icon-tile settings-row__icon">
                <span className="material-symbols-outlined">contrast</span>
              </div>
              <div className="settings-row__text">
                <span className="settings-row__label">Tema</span>
              </div>
              <div className="ui-segmented settings-theme" role="radiogroup" aria-label="Tema">
                <button
                  type="button"
                  role="radio"
                  aria-checked={theme === 'light'}
                  className={`ui-segmented__item ${theme === 'light' ? 'ui-segmented__item--active' : ''}`}
                  onClick={() => setTheme('light')}
                >
                  <span className="material-symbols-outlined">light_mode</span>
                  <span>Terang</span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={theme === 'dark'}
                  className={`ui-segmented__item ${theme === 'dark' ? 'ui-segmented__item--active' : ''}`}
                  onClick={() => setTheme('dark')}
                >
                  <span className="material-symbols-outlined">dark_mode</span>
                  <span>Gelap</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* ===== Asisten AI ===== */}
        <AiSettings />

        {/* ===== Dompet ===== */}
        <section className="settings-section">
          <div className="settings-section__head">
            <h2 className="settings-section__title">Dompet</h2>
            <button
              type="button"
              className="ui-btn ui-btn--tonal ui-btn--sm"
              onClick={handleOpenAddWallet}
            >
              <span className="material-symbols-outlined">add</span>
              <span>Tambah Dompet</span>
            </button>
          </div>

          <div className="ui-card settings-card">
            <div className="wallets-total">
              <span className="wallets-total__label">Total saldo</span>
              <span className="wallets-total__amount ui-amount">{money(totalBalance)}</span>
              <span className="wallets-total__count">{wallets.length} dompet</span>
            </div>

            <ul className="wallet-list">
              {wallets.map((w) => {
                const bal = w.balance ?? walletBalances?.[w.id] ?? 0;

                return (
                  <li key={w.id} className="wallet-row" style={{ '--w-color': w.color }}>
                    <div className="ui-icon-tile wallet-row__icon">
                      <span className="material-symbols-outlined">{w.icon}</span>
                    </div>

                    <div className="wallet-row__name">
                      <span className="wallet-row__label">{w.label}</span>
                      {/* Lencana "Utama" tidak perlu bila namanya sudah "Utama" */}
                      {w.isDefault && w.label.trim().toLowerCase() !== 'utama' && (
                        <span className="ui-badge ui-badge--primary">Utama</span>
                      )}
                    </div>

                    <span className="wallet-row__sub ui-amount">
                      Saldo awal {money(w.initialBalance || 0)}
                    </span>

                    <span className={`wallet-row__balance ui-amount ${bal < 0 && !hideBalance ? 'text-expense' : ''}`}>
                      {money(bal)}
                    </span>

                    <div className="wallet-row__actions">
                      <button
                        type="button"
                        className="ui-icon-btn ui-icon-btn--sm"
                        onClick={() => handleOpenEditWallet(w)}
                        title={`Edit dompet ${w.label}`}
                        aria-label={`Edit dompet ${w.label}`}
                      >
                        <span className="material-symbols-outlined">edit</span>
                      </button>
                      <button
                        type="button"
                        className="ui-icon-btn ui-icon-btn--sm ui-icon-btn--danger"
                        onClick={() => setWalletToDelete(w)}
                        title={w.isDefault ? 'Dompet utama tidak bisa dihapus' : `Hapus dompet ${w.label}`}
                        aria-label={`Hapus dompet ${w.label}`}
                        disabled={wallets.length <= 1 || w.isDefault}
                      >
                        <span className="material-symbols-outlined">delete</span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        <RecurringSection />

        {/* ===== Data ===== */}
        <section className="settings-section">
          <h2 className="settings-section__title">Data</h2>
          <div className="ui-card settings-card settings-card--list">
            <div className="settings-row">
              <div className="ui-icon-tile settings-row__icon">
                <span className="material-symbols-outlined">download</span>
              </div>
              <div className="settings-row__text">
                <span className="settings-row__label">Ekspor cadangan</span>
                <span className="settings-row__hint">
                  {lastLabel
                    ? `Terakhir ${lastLabel}${changed ? ' · ada perubahan baru' : ''}`
                    : 'Belum pernah dicadangkan'}
                </span>
              </div>
              <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm" onClick={backup}>
                Ekspor
              </button>
            </div>

            <div className="settings-row">
              <div className="ui-icon-tile settings-row__icon">
                <span className="material-symbols-outlined">notifications</span>
              </div>
              <div className="settings-row__text">
                <label className="settings-row__label" htmlFor="backup-interval">Pengingat cadangan</label>
                <span className="settings-row__hint">Muncul di Beranda</span>
              </div>
              <select
                id="backup-interval"
                className="ui-select settings-row__select"
                value={every}
                onChange={(e) => setBackupInterval(Number(e.target.value))}
              >
                {BACKUP_INTERVALS.map((i) => (
                  <option key={i.days} value={i.days}>{i.label}</option>
                ))}
              </select>
            </div>

            <div className="settings-row">
              <div className="ui-icon-tile settings-row__icon">
                <span className="material-symbols-outlined">upload</span>
              </div>
              <div className="settings-row__text">
                <span className="settings-row__label">Impor cadangan</span>
                <span className="settings-row__hint">Pulihkan dari file JSON</span>
              </div>
              <label className="ui-btn ui-btn--secondary ui-btn--sm settings-file-btn">
                <span>Pilih File</span>
                <input
                  type="file"
                  accept=".json"
                  onChange={handleImportJSON}
                  className="sr-only"
                />
              </label>
            </div>

            {brokenCount > 0 && (
              <div className="settings-row">
                <div className="ui-icon-tile settings-row__icon settings-danger__icon">
                  <span className="material-symbols-outlined">report</span>
                </div>
                <div className="settings-row__text">
                  <span className="settings-row__label">Data rusak tersimpan</span>
                  <span className="settings-row__hint">
                    {brokenCount} data tidak bisa dimuat dan disimpan terpisah — unduh untuk diperiksa
                  </span>
                </div>
                <div className="settings-row__buttons">
                  <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm" onClick={handleDownloadBroken}>
                    Unduh
                  </button>
                  <button type="button" className="ui-btn ui-btn--danger-ghost ui-btn--sm" onClick={handleClearBroken}>
                    Hapus
                  </button>
                </div>
              </div>
            )}

            <div className="settings-row">
              <div className="ui-icon-tile settings-row__icon">
                <span className="material-symbols-outlined">picture_as_pdf</span>
              </div>
              <div className="settings-row__text">
                <span className="settings-row__label">Laporan PDF</span>
                <span className="settings-row__hint">Semua transaksi, siap cetak</span>
              </div>
              <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm" onClick={handleExportPDF} disabled={pdfBusy}>
                {pdfBusy ? 'Menyiapkan…' : 'Unduh'}
              </button>
            </div>
          </div>

          {/* Zona berbahaya */}
          <div className="ui-card settings-card settings-danger">
            {!showResetConfirm ? (
              <div className="settings-row">
                <div className="ui-icon-tile settings-row__icon settings-danger__icon">
                  <span className="material-symbols-outlined">delete_forever</span>
                </div>
                <div className="settings-row__text">
                  <span className="settings-row__label">Hapus semua data</span>
                  <span className="settings-row__hint">Transaksi, dompet, anggaran, target, profil, dan chat AI di perangkat ini</span>
                </div>
                <button
                  type="button"
                  className="ui-btn ui-btn--danger-ghost ui-btn--sm"
                  onClick={() => setShowResetConfirm(true)}
                >
                  Hapus
                </button>
              </div>
            ) : (
              <div className="settings-danger__confirm animate-fade-in" role="alert">
                <div className="settings-danger__confirm-text">
                  <span className="material-symbols-outlined">warning</span>
                  <span>Hapus semua data? Tindakan ini tidak bisa dibatalkan.</span>
                </div>
                <div className="settings-danger__confirm-actions">
                  <button
                    type="button"
                    className="ui-btn ui-btn--secondary ui-btn--sm"
                    onClick={() => setShowResetConfirm(false)}
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    className="ui-btn ui-btn--danger ui-btn--sm"
                    onClick={handleResetData}
                  >
                    Ya, Hapus
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* ===== Aplikasi ===== */}
        <section className="settings-section">
          <h2 className="settings-section__title">Aplikasi</h2>
          <div className="ui-card settings-card settings-card--list">
            <div className="settings-row">
              <div className="ui-icon-tile settings-row__icon">
                <span className="material-symbols-outlined">install_mobile</span>
              </div>
              <div className="settings-row__text">
                <span className="settings-row__label">Pasang di layar utama</span>
                <span className="settings-row__hint">Buka seperti aplikasi, bisa offline</span>
              </div>
              <button
                type="button"
                className="ui-btn ui-btn--secondary ui-btn--sm"
                onClick={() => setInstallModalOpen(true)}
              >
                Panduan
              </button>
            </div>

            <dl className="settings-info">
              <div className="settings-info__item">
                <dt>Versi</dt>
                <dd>v{APP_VERSION}{APP_COMMIT ? ` (${APP_COMMIT})` : ''}</dd>
              </div>
              <div className="settings-info__item">
                <dt>Penyimpanan</dt>
                <dd>Lokal di perangkat (offline)</dd>
              </div>
              <div className="settings-info__item">
                <dt>Dompet</dt>
                <dd className="ui-amount">{wallets.length}</dd>
              </div>
              <div className="settings-info__item">
                <dt>Transaksi</dt>
                <dd className="ui-amount">{transactions.length}</dd>
              </div>
            </dl>
          </div>
        </section>
      </div>

      {/* Wallet Modal */}
      <WalletModal
        isOpen={walletModalOpen}
        onClose={() => setWalletModalOpen(false)}
        wallet={selectedWalletToEdit}
      />

      {/* PWA Install Modal */}
      <InstallGuideModal
        isOpen={installModalOpen}
        onClose={() => setInstallModalOpen(false)}
      />

      {/* Delete Wallet Confirmation Dialog */}
      {walletToDelete && (
        <div
          className="modal-overlay modal-overlay--center"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-wallet-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setWalletToDelete(null);
          }}
        >
          <div className="confirm-dialog" ref={deleteDialogRef}>
            <div className="confirm-dialog__icon">
              <span className="material-symbols-outlined">delete</span>
            </div>
            <h3 id="delete-wallet-title" className="confirm-dialog__title">
              Hapus dompet "{walletToDelete.label}"?
            </h3>
            <p className="confirm-dialog__desc">
              Transaksinya akan dipindahkan ke {deleteTarget?.label || 'dompet lain'}.
              {walletToDelete.initialBalance > 0 &&
                ` Saldo awal ${formatCurrency(walletToDelete.initialBalance)} ikut terhapus.`}
            </p>
            <div className="confirm-dialog__actions">
              <button
                type="button"
                className="ui-btn ui-btn--secondary"
                onClick={() => setWalletToDelete(null)}
              >
                Batal
              </button>
              <button
                type="button"
                className="ui-btn ui-btn--danger"
                onClick={handleConfirmDeleteWallet}
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import Confirmation Dialog */}
      {pendingImport && (
        <div
          className="modal-overlay modal-overlay--center"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="import-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPendingImport(null);
          }}
        >
          <div className="confirm-dialog" ref={importDialogRef}>
            <div className="confirm-dialog__icon confirm-dialog__icon--neutral">
              <span className="material-symbols-outlined">upload</span>
            </div>
            <h3 id="import-title" className="confirm-dialog__title">Pulihkan cadangan?</h3>
            <p className="confirm-dialog__desc">
              {transactions.length} transaksi saat ini akan diganti dengan{' '}
              {pendingImport.transactions.length} transaksi dari file
              {pendingImport.wallets ? `, termasuk daftar dompet${pendingImport.goals || pendingImport.recurring ? ', anggaran, transaksi berulang, dan target' : pendingImport.budgets ? ' dan anggaran' : ''}` : ''}.
              {pendingImport.skipped > 0 && ` ${pendingImport.skipped} data tidak dikenali akan dilewati.`}
            </p>
            <div className="confirm-dialog__actions">
              <button type="button" className="ui-btn ui-btn--secondary" onClick={() => setPendingImport(null)}>
                Batal
              </button>
              <button type="button" className="ui-btn ui-btn--primary" onClick={handleConfirmImport}>
                Pulihkan
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default Settings;
