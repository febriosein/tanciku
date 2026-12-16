// Parse YYYY-MM-DD string into local Date object safely without UTC timezone shift
export const parseISODate = (dateStr) => {
  if (!dateStr) return new Date();
  if (dateStr instanceof Date) return dateStr;
  const parts = String(dateStr).split('T')[0].split('-');
  if (parts.length === 3) {
    const [year, month, day] = parts.map(Number);
    if (!isNaN(year) && !isNaN(month) && !isNaN(day)) {
      return new Date(year, month - 1, day);
    }
  }
  return new Date(dateStr);
};

// Format date to Indonesian locale
export const formatDate = (dateStr) => {
  const date = parseISODate(dateStr);
  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
};

// Format date short (e.g. "8 Agu")
export const formatDateShort = (dateStr) => {
  const date = parseISODate(dateStr);
  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
  });
};

// Label rentang tanggal kustom. Tahun ditulis bila rentangnya bukan di tahun berjalan,
// dan tanggal yang dikosongkan berarti "sejak awal" / "sampai sekarang":
//   "3 – 16 Des", "16 Des 2025 – 16 Des 2026", "Sampai 16 Des 2026", "Sejak 1 Jan 2026"
export const formatRangeLabel = (startDate, endDate) => {
  const fmt = (iso, withYear) =>
    parseISODate(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) });
  if (!startDate && !endDate) return 'Semua waktu';
  if (!startDate) return `Sampai ${fmt(endDate, true)}`;
  if (!endDate) return `Sejak ${fmt(startDate, true)}`;
  if (startDate === endDate) return fmt(startDate, startDate.slice(0, 4) !== String(new Date().getFullYear()));
  const sameYear = startDate.slice(0, 4) === endDate.slice(0, 4);
  const thisYear = sameYear && startDate.slice(0, 4) === String(new Date().getFullYear());
  return `${fmt(startDate, !sameYear)} – ${fmt(endDate, !thisYear)}`;
};

// Format month label (e.g. "Agustus 2026")
export const formatMonthLabel = (year, month) => {
  const date = new Date(year, month, 1);
  return date.toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric',
  });
};

// Format short month (e.g. "Agu")
export const formatMonthShort = (year, month) => {
  const date = new Date(year, month, 1);
  return date.toLocaleDateString('id-ID', { month: 'short' });
};

// Get today's date as YYYY-MM-DD in local time
export const todayISO = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Get N days ago ISO string
export const daysAgoISO = (days) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Get year and month from ISO date string
export const getYearMonth = (dateStr) => {
  const d = parseISODate(dateStr);
  return { year: d.getFullYear(), month: d.getMonth() };
};

// Dynamic friendly greeting based on time of day
export const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour >= 4 && hour < 11) return 'Selamat Pagi';
  if (hour >= 11 && hour < 15) return 'Selamat Siang';
  if (hour >= 15 && hour < 18) return 'Selamat Sore';
  return 'Selamat Malam';
};
