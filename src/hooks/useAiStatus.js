import { useEffect, useState, useCallback } from 'react';
import { fetchAiStatus, getStoredKey } from '../ai/client';
import { AI_KEY_EVENT } from '../ai/config';
import { useOnlineStatus } from './useOnlineStatus';

// Status proxy dibagi antar komponen supaya tidak dicek berulang kali.
// Hanya hasil BERHASIL yang disimpan: kegagalan (mis. dibuka saat sinyal hilang) selalu dicek
// ulang, supaya AI tidak "mati" sampai aplikasi ditutup paksa.
let cachedStatus = null;
let inflight = null;

const loadStatus = (force = false) => {
  if (!force && cachedStatus) return Promise.resolve(cachedStatus);
  if (!inflight) {
    inflight = fetchAiStatus().then((status) => {
      cachedStatus = status.proxy ? status : null;
      inflight = null;
      return status;
    });
  }
  return inflight;
};

export const AI_UNAVAILABLE_TEXT = {
  offline: 'Fitur AI membutuhkan internet.',
  loading: 'Memeriksa layanan AI…',
  no_proxy: 'Layanan AI belum tersedia di server ini.',
  no_key: 'Atur API key AI dulu di Pengaturan → Asisten AI.',
};

/**
 * Apakah fitur AI siap dipakai di perangkat ini?
 * reason: null (siap) | 'offline' | 'loading' | 'no_proxy' | 'no_key'
 */
export const useAiStatus = () => {
  const [status, setStatus] = useState(cachedStatus);
  const [hasKey, setHasKey] = useState(() => Boolean(getStoredKey()));
  const { isOnline } = useOnlineStatus();

  useEffect(() => {
    let alive = true;
    loadStatus().then((s) => {
      if (alive) setStatus(s);
    });
    const onKeyChange = () => setHasKey(Boolean(getStoredKey()));
    window.addEventListener(AI_KEY_EVENT, onKeyChange);
    return () => {
      alive = false;
      window.removeEventListener(AI_KEY_EVENT, onKeyChange);
    };
  }, []);

  const refresh = useCallback(async () => {
    const s = await loadStatus(true);
    setStatus(s);
    return s;
  }, []);

  // Status terakhir gagal: cek lagi saat internet kembali atau aplikasi dibuka lagi
  const failed = Boolean(status && !status.proxy);
  useEffect(() => {
    if (!failed || !isOnline) return undefined;
    let alive = true;
    const recheck = () => {
      if (document.visibilityState === 'hidden') return;
      loadStatus(true).then((s) => {
        if (alive) setStatus(s);
      });
    };
    recheck(); // baru online lagi
    document.addEventListener('visibilitychange', recheck);
    window.addEventListener('focus', recheck);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', recheck);
      window.removeEventListener('focus', recheck);
    };
  }, [failed, isOnline]);

  let reason = null;
  if (!isOnline) reason = 'offline';
  else if (!status) reason = 'loading';
  else if (!status.proxy) reason = 'no_proxy';
  else if (!status.serverKey && !hasKey) reason = 'no_key';

  return {
    ready: reason === null,
    reason,
    message: reason ? AI_UNAVAILABLE_TEXT[reason] : null,
    hasKey,
    serverKey: Boolean(status?.serverKey),
    refresh,
  };
};
