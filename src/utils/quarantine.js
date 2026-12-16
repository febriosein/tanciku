// "Karantina" data rusak: data tersimpan yang tidak bisa dimuat TIDAK dibuang diam-diam,
// melainkan disimpan terpisah supaya bisa diunduh / diperiksa dari Pengaturan → Data.
export const QUARANTINE_KEY = 'tanciku_rusak';
export const QUARANTINE_EVENT = 'tanciku-rusak-change';

export const readQuarantine = () => {
  try {
    const data = JSON.parse(localStorage.getItem(QUARANTINE_KEY) || 'null');
    if (!data || typeof data !== 'object') return null;
    return {
      items: Array.isArray(data.items) ? data.items : [],
      raw: data.raw && typeof data.raw === 'object' ? data.raw : {},
      savedAt: data.savedAt || null,
    };
  } catch {
    return null;
  }
};

export const quarantineCount = (q) => (q ? q.items.length + Object.keys(q.raw).length : 0);

const write = (data) => {
  try {
    localStorage.setItem(QUARANTINE_KEY, JSON.stringify({ ...data, savedAt: new Date().toISOString() }));
    window.dispatchEvent(new Event(QUARANTINE_EVENT));
    return true;
  } catch {
    return false; // penyimpanan penuh: tetap jangan sampai aplikasi crash
  }
};

/** Simpan transaksi mentah yang ditolak (tanpa duplikat). Mengembalikan jumlah yang baru disimpan. */
export const quarantineItems = (items) => {
  if (!items?.length) return 0;
  const current = readQuarantine() || { items: [], raw: {} };
  const seen = new Set(current.items.map((it) => JSON.stringify(it)));
  const fresh = items.filter((it) => !seen.has(JSON.stringify(it)));
  if (!fresh.length) return 0;
  return write({ ...current, items: [...current.items, ...fresh] }) ? fresh.length : 0;
};

/** Simpan isi mentah sebuah kunci penyimpanan yang bukan JSON valid. */
export const quarantineRaw = (key, text) => {
  const current = readQuarantine() || { items: [], raw: {} };
  if (current.raw[key] === text) return false;
  return write({ ...current, raw: { ...current.raw, [key]: text } });
};

export const clearQuarantine = () => {
  try {
    localStorage.removeItem(QUARANTINE_KEY);
    window.dispatchEvent(new Event(QUARANTINE_EVENT));
  } catch {
    // abaikan
  }
};
