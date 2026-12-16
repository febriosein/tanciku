// Logika periode filter yang dipakai bersama (context, form transaksi, statistik)
import { parseISODate, daysAgoISO, todayISO, formatMonthLabel } from './formatDate';

// Apakah tanggal 'YYYY-MM-DD' masuk periode filter aktif?
export const matchesPeriod = (dateISO, filter, today = todayISO()) => {
  if (!dateISO) return false;
  switch (filter.mode) {
    case 'month': {
      const d = parseISODate(dateISO);
      return d.getMonth() === filter.month && d.getFullYear() === filter.year;
    }
    case '7days':
      // 7 hari terakhir = hari ini + 6 hari sebelumnya
      return dateISO >= daysAgoISO(6) && dateISO <= today;
    case '30days':
      return dateISO >= daysAgoISO(29) && dateISO <= today;
    case 'year':
      return parseISODate(dateISO).getFullYear() === filter.year;
    case 'custom': {
      // Tanggal yang dikosongkan berarti tanpa batas awal / sampai hari ini
      const start = filter.startDate || '0000-01-01';
      const end = filter.endDate || today;
      return dateISO >= start && dateISO <= end;
    }
    default:
      return true; // 'all'
  }
};

// Label periode untuk tanggal tertentu, mis. "Januari 2027"
export const monthLabelOf = (dateISO) => {
  const d = parseISODate(dateISO);
  return formatMonthLabel(d.getFullYear(), d.getMonth());
};

// Daftar tahun untuk pilihan filter: dari tahun data tertua s/d tahun ini (terbaru dulu)
export const getYearOptions = (transactions = [], ...extraYears) => {
  const current = new Date().getFullYear();
  let min = current;
  transactions.forEach((t) => {
    const y = Number(String(t.date || '').slice(0, 4));
    if (y > 1900 && y < min) min = y;
  });
  extraYears.forEach((y) => {
    if (Number.isFinite(y) && y < min) min = y;
  });
  const years = [];
  for (let y = current; y >= min; y -= 1) years.push(y);
  return years;
};
