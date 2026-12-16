import React from 'react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import './OfflineBanner.css';

const OfflineBanner = () => {
  const { isOnline, wasOffline } = useOnlineStatus();

  if (isOnline && !wasOffline) return null;

  return (
    <div className="offline-banner" role="status">
      <div className={`offline-pill ${isOnline ? 'offline-pill--online' : 'offline-pill--offline'}`}>
        <span className="material-symbols-outlined">{isOnline ? 'wifi' : 'wifi_off'}</span>
        <span>{isOnline ? 'Kembali online' : 'Offline — data tetap tersimpan'}</span>
      </div>
    </div>
  );
};

export default OfflineBanner;
