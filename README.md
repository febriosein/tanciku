# Tanciku

Aplikasi pencatat keuangan pribadi (PWA) berbasis React + Vite. Data tersimpan di perangkat
(localStorage) dan aplikasi tetap bisa dipakai offline. Fitur AI opsional memakai provider
[Deploy](https://docs.deploy.com) (model `deepseek-ai/deepseek-v4.1-flash-1214`).

## Menjalankan di komputer

```bash
npm ci
npm run dev
```

> Bila folder proyek berada di jalur yang mengandung `&` (mis. `Proyek Coding & Video`),
> `npm run dev` gagal di Windows. Jalankan langsung: `node node_modules/vite/bin/vite.js`.

## Tes

```bash
npm test
```

Menguji hitungan uang, pergantian bulan/tahun, anggaran, transaksi berulang, target tabungan, rekap,
cadangan, pembacaan nominal & tanggal, Asisten
(persetujuan & Urungkan), tampilan jawaban AI, dan proxy. Tidak menghubungi AI sungguhan. Jalankan sebelum
setiap commit.

## Fitur AI

- **Foto struk** dan **Suara** di form "Transaksi baru" — mengisi form otomatis, pengguna tetap menekan Simpan.
- **Asisten** (menu Asisten) — tanya data keuangan, catat/ubah/hapus transaksi & dompet, atur anggaran, transaksi
  berulang, dan target tabungan, atur filter,
  halaman, dan tema. Setiap perubahan data menunggu tombol **Setujui** dan bisa diurungkan.

### Cara kerjanya

Server Deploy tidak mengizinkan panggilan langsung dari browser (CORS) dan API key tidak boleh
ada di kode aplikasi. Karena itu aplikasi memanggil proxy di server sendiri:

| Lingkungan | Proxy | Kunci yang dipakai |
|---|---|---|
| `npm run dev` / `npm run preview` | plugin Vite (`server/viteAiProxy.js`) | `DEPLOY_API_KEY` di `.env.local` |
| Vercel | fungsi `api/ai.js` + `vercel.json` | `DEPLOY_API_KEY` di Environment Variables Vercel |

Kunci yang dimasukkan pengguna di **Pengaturan → Asisten AI** (tersimpan di perangkat) selalu
didahulukan daripada kunci server. Logika proxy ada di `server/aiProxy.js`.

### Kunci untuk pengembangan lokal

Buat file `.env.local` di akar proyek (sudah diabaikan git):

```
DEPLOY_API_KEY=isi-kunci-anda
```

Tanpa awalan `VITE_`, jadi kunci ini **tidak** pernah ikut ke kode browser atau hasil build.

## Deploy ke Vercel

1. Push repo ke GitHub; Vercel membangun otomatis (preset **Vite**, output `dist`).
2. `vercel.json` sudah mengatur:
   - `/api/ai/*` → fungsi `api/ai.js` (maks. 60 detik),
   - semua alamat lain → `index.html`, supaya `/transactions`, `/assistant`, dll. tidak 404 saat di-refresh.
3. Pilih salah satu cara pemakaian kunci AI:
   - **Kunci di server** — Vercel → Project → Settings → Environment Variables → tambahkan
     `DEPLOY_API_KEY` (Production & Preview), lalu **Redeploy**. Semua pengunjung situs bisa memakai
     AI dengan kunci ini dan biayanya ditanggung pemilik kunci.
   - **Kunci per perangkat** — jangan isi variabel apa pun; tiap pengguna menempelkan API key di
     Pengaturan → Asisten AI.
4. Periksa: buka `https://<domain-anda>/api/ai/status` → harus berisi `{"ok":true,...}`.

Proxy hanya melayani `chat/completions` untuk model Deploy yang diizinkan, menolak permintaan dari
situs lain (header `Origin`), dan membatasi ukuran permintaan 4 MB.

## Privasi

Pesan chat, foto struk, dan data transaksi yang diminta asisten dikirim ke Deploy (server di AS)
untuk diproses. Riwayat chat hanya disimpan di perangkat. Fitur lain tidak mengirim data ke mana pun.
