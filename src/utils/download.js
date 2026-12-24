// Simpan data sebagai file JSON.
const makeBlob = (data) => new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });

export const downloadJson = (data, filename) => {
  const url = URL.createObjectURL(makeBlob(data));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  // Ditunda: sebagian browser HP baru membaca filenya setelah pengguna menyetujui unduhan
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

/**
 * Di HP yang mendukung (mis. iPhone), buka lembar Bagikan supaya filenya bisa langsung disimpan
 * ke Files, Google Drive, atau dikirim ke perangkat lain. Selain itu: unduh biasa.
 * @returns {Promise<'shared'|'downloaded'|'cancelled'>}
 */
export const saveJson = async (data, filename) => {
  const touch = window.matchMedia?.('(pointer: coarse)').matches;
  if (touch && typeof File === 'function' && navigator.canShare) {
    const file = new File([JSON.stringify(data, null, 2)], filename, { type: 'application/json' });
    if (navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return 'shared';
      } catch (error) {
        if (error?.name === 'AbortError') return 'cancelled';
        // lembar Bagikan gagal dibuka → unduh biasa
      }
    }
  }
  downloadJson(data, filename);
  return 'downloaded';
};
