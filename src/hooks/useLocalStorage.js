import { useState, useCallback, useRef } from 'react';
import { quarantineRaw } from '../utils/quarantine';

const read = (key, initialValue) => {
  let item = null;
  try {
    item = window.localStorage.getItem(key);
    return item ? JSON.parse(item) : initialValue;
  } catch (error) {
    console.error('Error reading localStorage key "' + key + '":', error);
    // Isi yang rusak disalin dulu sebelum nanti tertimpa nilai bawaan
    if (item) quarantineRaw(key, item);
    return initialValue;
  }
};

// Setter stabil (tidak berubah antar render) dan hanya menulis bila isi berubah,
// supaya tab/jendela lain tidak tertimpa oleh tulis-ulang yang tidak perlu.
export const useLocalStorage = (key, initialValue) => {
  const [storedValue, setStoredValue] = useState(() => read(key, initialValue));
  const lastWritten = useRef(null);

  const setValue = useCallback((value) => {
    setStoredValue((prev) => {
      const next = value instanceof Function ? value(prev) : value;
      try {
        const serialized = JSON.stringify(next);
        if (serialized !== lastWritten.current && serialized !== window.localStorage.getItem(key)) {
          window.localStorage.setItem(key, serialized);
        }
        lastWritten.current = serialized;
      } catch (error) {
        console.error('Error setting localStorage key "' + key + '":', error);
      }
      return next;
    });
  }, [key]);

  return [storedValue, setValue];
};
