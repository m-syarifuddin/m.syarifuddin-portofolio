# Portfolio M. Syarifuddin

Website portofolio pribadi yang dibuat dengan HTML, CSS, JavaScript, jQuery, dan Express. Konten portofolio dapat dikelola melalui dashboard admin.

## Fitur

- Mengelola profil, pendidikan, pengalaman, keahlian, dan proyek melalui `/admin`.
- Menampilkan semua pengalaman aktif sesuai urutan yang diatur.
- Klik foto pengalaman untuk melihat foto berukuran besar beserta judul dan deskripsinya.
- Upload gambar tanpa batas ukuran dari aplikasi; browser dan layanan hosting tetap dapat menerapkan batasnya sendiri.
- Upload gambar menerima MIME type gambar kecuali SVG. Dokumen yang didukung adalah PDF.

## Menjalankan Secara Lokal

```sh
npm install
npm start
```

Situs berjalan di `http://localhost:3000`. Untuk menggunakan dashboard admin, atur `ADMIN_USERNAME` dan salah satu dari `ADMIN_PASSWORD` atau `ADMIN_PASSWORD_HASH` di file `.env`. Atur juga `SESSION_SECRET` dengan nilai acak untuk lingkungan yang digunakan.

## Teknologi

- HTML, CSS, JavaScript, dan jQuery
- Node.js dan Express
- JSON untuk penyimpanan data konten

## Kontak

- Email: [m.syarifuddin131203@gmail.com](mailto:m.syarifuddin131203@gmail.com)
- GitHub: [m-syarifuddin](https://github.com/m-syarifuddin)
- Instagram: [@syarifdvlpr](https://www.instagram.com/syarifdvlpr)
