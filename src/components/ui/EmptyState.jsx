import React from 'react';
import './EmptyState.css';

const EmptyState = ({
  title = 'Belum ada transaksi',
  description = 'Ubah filter atau catat transaksi baru.',
  actionLabel,
  onAction,
  icon = 'receipt_long',
}) => {
  return (
    <div className="empty-state">
      <div className="empty-state__icon">
        <span className="material-symbols-outlined">{icon}</span>
      </div>
      <p className="empty-state__title">{title}</p>
      {description && <p className="empty-state__desc">{description}</p>}
      {actionLabel && (
        <button type="button" className="ui-btn ui-btn--tonal ui-btn--sm empty-state__action" onClick={onAction}>
          <span className="material-symbols-outlined">add</span>
          <span>{actionLabel}</span>
        </button>
      )}
    </div>
  );
};

export default EmptyState;
