// Kompres foto (mis. struk dari kamera HP 4–12 MB) menjadi JPEG kecil sebelum dikirim ke AI
import { AiError } from './client';

const loadImage = async (file) => {
  if (typeof createImageBitmap === 'function') {
    try {
      // 'from-image' memutar foto sesuai orientasi EXIF kamera
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      // lanjut ke cara cadangan
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
};

// Batas sisi terpanjang kanvas yang aman di Safari iPhone
const MAX_CANVAS_SIDE = 4096;

/**
 * Ukuran dibatasi berdasarkan LUAS (maxSize × maxSize piksel), bukan sisi terpanjang, supaya
 * screenshot yang sangat panjang (mis. riwayat e-wallet 1179×8000) tetap cukup lebar untuk dibaca.
 * @param {object} [opts]
 * @param {'area'|'side'} [opts.fit] - 'side': sisi terpanjang ≤ maxSize (dipakai untuk thumbnail)
 * @returns {Promise<{ dataUrl: string, width: number, height: number }>}
 */
export const compressImage = async (file, { maxSize = 1600, quality = 0.82, fit = 'area' } = {}) => {
  if (!file || !String(file.type).startsWith('image/')) {
    throw new AiError('File harus berupa gambar (JPG atau PNG).', 'bad_file');
  }

  let image;
  try {
    image = await loadImage(file);
  } catch {
    throw new AiError('Gambar tidak bisa dibuka. Coba format JPG atau PNG.', 'bad_file');
  }

  const srcW = image.width || image.naturalWidth;
  const srcH = image.height || image.naturalHeight;
  const scale = fit === 'side'
    ? Math.min(1, maxSize / Math.max(srcW, srcH))
    : Math.min(1, Math.sqrt((maxSize * maxSize) / (srcW * srcH)), MAX_CANVAS_SIDE / Math.max(srcW, srcH));
  const width = Math.max(1, Math.round(srcW * scale));
  const height = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff'; // PNG transparan → latar putih
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(image, 0, 0, width, height);
  if (typeof image.close === 'function') image.close();

  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  return { dataUrl, width, height };
};

// Thumbnail kecil untuk ditampilkan di riwayat chat (tidak dikirim ulang ke AI)
export const makeThumbnail = async (file) => {
  const { dataUrl } = await compressImage(file, { maxSize: 240, quality: 0.7, fit: 'side' });
  return dataUrl;
};
