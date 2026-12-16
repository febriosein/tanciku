// Format number to Indonesian Rupiah
export const formatCurrency = (amount) => {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(num);
};

const COMPACT_UNITS = [
  { value: 1_000, suffix: 'Rb' },
  { value: 1_000_000, suffix: 'Jt' },
  { value: 1_000_000_000, suffix: 'M' },
];

// Koma desimal, titik ribuan, ",0" di belakang otomatis hilang
const compactNumber = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });

// Format compact number (e.g. 1.200.000 -> "Rp 1,2 Jt", -1.500 -> "-Rp 1,5 Rb")
// Spasi memakai NBSP (sama seperti formatCurrency) agar nominal tidak terpotong baris.
export const formatCompact = (amount) => {
  const num = Number(amount) || 0;
  const abs = Math.abs(num);

  // Di bawah seribu: nominal penuh. `|| 0` membuang -0 agar tidak tampil "-Rp 0".
  if (Math.round(abs) < 1_000) return formatCurrency(Math.round(num) || 0);

  let unit = COMPACT_UNITS.length - 1;
  while (unit > 0 && abs < COMPACT_UNITS[unit].value) unit -= 1;

  let scaled = Math.round((abs / COMPACT_UNITS[unit].value) * 10) / 10;
  // 999.999 dibulatkan jadi "1000 Rb" → naikkan ke satuan berikutnya ("1 Jt")
  if (scaled >= 1_000 && unit < COMPACT_UNITS.length - 1) {
    unit += 1;
    scaled = Math.round((abs / COMPACT_UNITS[unit].value) * 10) / 10;
  }

  const sign = num < 0 ? '-' : '';
  return `${sign}Rp ${compactNumber.format(scaled)} ${COMPACT_UNITS[unit].suffix}`;
};
