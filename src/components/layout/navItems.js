// mobile: tampil di navigasi bawah (Pengaturan di mobile lewat ikon di bilah atas & menu)
export const NAV_ITEMS = [
  { to: '/', label: 'Beranda', icon: 'home', end: true, mobile: true },
  { to: '/transactions', label: 'Transaksi', icon: 'receipt_long', mobile: true },
  { to: '/statistics', label: 'Statistik', icon: 'bar_chart', mobile: true },
  { to: '/assistant', label: 'Asisten', icon: 'auto_awesome', mobile: true },
  { to: '/settings', label: 'Pengaturan', icon: 'settings', mobile: false },
];
