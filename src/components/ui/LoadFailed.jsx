import React from 'react';

// Pengganti bagian yang gagal dimuat (sinyal putus, atau versi baru baru saja terbit). Halaman lain
// tetap jalan — tidak sampai memunculkan layar error yang menawarkan menghapus data.
const LoadFailed = () => (
  <div className="load-failed" role="alert">
    <p>Bagian ini belum bisa dimuat. Periksa internet, lalu muat ulang.</p>
    <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm" onClick={() => window.location.reload()}>
      Muat ulang
    </button>
  </div>
);

export default LoadFailed;
