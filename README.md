# Portfolio M. Syarifuddin

Website portofolio pribadi dengan dashboard admin untuk mengelola konten. Aplikasi menggunakan Express untuk API, Supabase untuk database dan file, serta Vercel untuk hosting.

## Fitur

- Mengelola profil, pendidikan, pengalaman, keahlian, proyek, dan pengaturan melalui `/admin`.
- Menampilkan semua pengalaman aktif sesuai urutan yang diatur.
- Klik foto pengalaman untuk melihat foto berukuran besar beserta judul dan deskripsinya.
- Upload foto langsung ke Supabase Storage menggunakan signed URL; file tidak dikirim melalui request body Vercel.
- Kontak pengunjung disimpan di Supabase.

## Menjalankan Secara Lokal

```sh
npm install
copy .env.example .env
npm run setup-admin
npm start
```

Buka `http://localhost:3000`. Tanpa konfigurasi Supabase, server lokal menggunakan file JSON dan folder `uploads/`.

## Deploy ke Vercel + Supabase

Gunakan Node.js 22 atau yang lebih baru.

1. Buat project Supabase.
2. Di Supabase **SQL Editor**, jalankan [`supabase/migrations/20261205070000_portfolio_schema.sql`](./supabase/migrations/20261205070000_portfolio_schema.sql). Ini membuat tabel dan bucket `portfolio-uploads`.
3. Isi `.env` lokal dengan nilai dari Supabase:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY` (atau publishable key)
   - `SUPABASE_SERVICE_ROLE_KEY` (rahasia; jangan pernah masukkan ke kode frontend atau GitHub)
   - `SUPABASE_STORAGE_BUCKET=portfolio-uploads`
   - `SESSION_SECRET` dengan nilai acak yang panjang

   Buat secret acak dengan `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` lalu simpan langsung ke `.env`. Jangan kirim secret ke chat atau commit ke Git.
4. Jalankan `npm run setup-admin` untuk membuat kredensial admin lokal, lalu impor data dan gambar yang ada:

   ```sh
   npm run migrate:supabase
   ```

   Jalankan impor setelah migration SQL dan konfigurasi Supabase selesai. Pastikan file lokal di `uploads/` masih tersedia.
5. Push proyek ke GitHub, lalu import repository tersebut ke Vercel. Tambahkan variabel Supabase dan `SESSION_SECRET` di **Vercel Project Settings → Environment Variables**. Buat `ADMIN_USERNAME` dan `ADMIN_PASSWORD_HASH` menggunakan `npm run setup-admin`, lalu salin nilainya dari `.env` lokal ke Vercel.
6. File `api/index.js` dan rewrite di `vercel.json` meneruskan semua endpoint `/api/*` ke Express. Pastikan **Framework Preset** Vercel adalah **Other**, **Root Directory** menunjuk ke root repository, dan **Output Directory** tidak diarahkan ke folder statis lain. Deploy ulang commit terbaru, lalu cek halaman utama, `/admin`, dan proses login.

Jangan commit `.env` atau `login.txt`. Keduanya pernah tercatat dalam riwayat Git proyek ini; jika repo pernah dipush, buat ulang password admin dan `SESSION_SECRET` sebelum deploy. Menghapus file dari commit terbaru tidak menghapusnya dari riwayat lama. Paket gratis Supabase memiliki kuota database dan file; ukuran upload juga tetap dibatasi oleh paket Supabase.

## Teknologi

- HTML, CSS, JavaScript, dan jQuery
- Node.js dan Express
- Supabase Postgres dan Storage
- Vercel

## Kontak

- Email: [m.syarifuddin131203@gmail.com](mailto:m.syarifuddin131203@gmail.com)
- GitHub: [m-syarifuddin](https://github.com/m-syarifuddin)
- Instagram: [@syarifdvlpr](https://www.instagram.com/syarifdvlpr)
