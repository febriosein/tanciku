import React from 'react';
import { useBackup } from '../../hooks/useBackup';
import { snoozeBackup } from '../../utils/backup';
import './BackupReminder.css';

// Pengingat mencadangkan data. Hanya tampil bila sudah waktunya (lihat utils/backup.js → isBackupDue);
// seberapa seringnya diatur di Pengaturan → Data.
const BackupReminder = () => {
  const { due, lastLabel, backup } = useBackup();
  if (!due) return null;

  return (
    <section className="ui-card backup-reminder" aria-labelledby="backup-reminder-title">
      <span className="ui-icon-tile backup-reminder__icon" aria-hidden="true">
        <span className="material-symbols-outlined">save</span>
      </span>
      <div className="backup-reminder__text">
        <h2 id="backup-reminder-title" className="backup-reminder__title">
          {lastLabel ? `Terakhir dicadangkan ${lastLabel}` : 'Data belum pernah dicadangkan'}
        </h2>
        <p className="backup-reminder__desc">Transaksi hanya tersimpan di perangkat ini.</p>
      </div>
      <div className="backup-reminder__actions">
        <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm" onClick={() => snoozeBackup()}>
          Nanti
        </button>
        <button type="button" className="ui-btn ui-btn--primary ui-btn--sm" onClick={backup}>
          Cadangkan
        </button>
      </div>
    </section>
  );
};

export default BackupReminder;
