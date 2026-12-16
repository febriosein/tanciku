import { getWalletById } from './wallets';
import { getCategoryById } from './categories';
import { todayISO } from './formatDate';

// Excel dengan pengaturan regional Indonesia memakai ';' sebagai pemisah daftar
// (koma dipakai untuk desimal), jadi CSV berkoma akan terbuka sebagai satu kolom.
const DELIMITER = ';';

// Sel teks yang diawali karakter ini bisa dieksekusi sebagai rumus oleh spreadsheet
const FORMULA_TRIGGER = /^[=+\-@\t\r]/;

// Sel teks: netralkan rumus dengan apostrof di depan, lalu kutip dan escape tanda kutip
export const csvTextCell = (value) => {
  let text = String(value ?? '');
  if (FORMULA_TRIGGER.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};

// Sel angka: tetap angka polos (tanpa kutip/apostrof); desimal pakai koma ala id-ID
export const csvNumberCell = (value) => {
  const num = Number(value) || 0;
  return Number.isInteger(num) ? String(num) : String(num).replace('.', ',');
};

export const buildCSV = (transactions, wallets = null) => {
  const headers = ['Tanggal', 'Jenis', 'Kategori', 'Dompet/Metode', 'Jumlah', 'Catatan'];
  const lines = [headers.map(csvTextCell).join(DELIMITER)];

  transactions.forEach((t) => {
    lines.push(
      [
        csvTextCell(t.date),
        csvTextCell(t.type === 'income' ? 'Pemasukan' : 'Pengeluaran'),
        csvTextCell(getCategoryById(t.category).label),
        csvTextCell(getWalletById(t.wallet || 'cash', wallets).label),
        csvNumberCell(t.amount),
        csvTextCell(t.note || ''),
      ].join(DELIMITER)
    );
  });

  return lines.join('\n');
};

export const exportCSV = (transactions, wallets = null) => {
  const csvContent = buildCSV(transactions, wallets);

  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `tanciku_transaksi_${todayISO()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
