import { useState, useEffect, useCallback } from 'react';

const KEY = 'tanciku_hide_balance';
const EVENT = 'tanciku:hide-balance';

const readHidden = () => {
  try {
    return localStorage.getItem(KEY) === 'true';
  } catch {
    return false;
  }
};

// Status "sembunyikan saldo" yang sama untuk semua komponen (total & tiap dompet)
export const useHideBalance = () => {
  const [hidden, setHidden] = useState(readHidden);

  useEffect(() => {
    const sync = () => setHidden(readHidden());
    const onStorage = (e) => { if (e.key === KEY) sync(); };
    window.addEventListener(EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const toggle = useCallback(() => {
    const next = !readHidden();
    try {
      localStorage.setItem(KEY, String(next));
    } catch (e) {
      console.error(e);
    }
    setHidden(next);
    window.dispatchEvent(new Event(EVENT));
  }, []);

  return [hidden, toggle];
};

export const HIDDEN_AMOUNT = 'Rp ••••••';

// Atur nilai secara langsung (dipakai asisten AI)
export const setHideBalance = (hidden) => {
  try {
    localStorage.setItem(KEY, String(Boolean(hidden)));
  } catch (e) {
    console.error(e);
  }
  window.dispatchEvent(new Event(EVENT));
};
