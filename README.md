# Hitung Dapur

Aplikasi web UMKM makanan untuk customer dan pemilik toko.

## Fitur
- Mode customer: lihat menu aktif, keranjang, data pembeli, catatan, dan kirim pesanan.
- Mode pemilik (PIN awal `1234`): tambah/edit/hapus menu, aktif/nonaktif menu, pengaturan stok, lihat pesanan, ubah status, laporan penjualan hari ini.
- Kalkulator HPP: biaya bahan, biaya tambahan, porsi, margin, harga jual saran.
- Generator kartu menu dan unduh PNG.
- Export data menu dan pesanan ke JSON.
- Responsive untuk HP dan desktop.

## Menjalankan
Buka `index.html` melalui browser. Untuk publikasi gratis, unggah file ke GitHub dan aktifkan GitHub Pages.

## Catatan penyimpanan
Versi ini menggunakan LocalStorage. Data hanya ada pada browser/perangkat yang digunakan. Pesanan dari customer di perangkat berbeda belum tersinkron ke pemilik. Untuk pemakaian toko nyata lintas HP, perlu database/backend online (contoh Supabase) dan autentikasi pemilik.

## Publikasi GitHub Pages
1. Buat repository baru, misalnya `hitung-dapur`.
2. Upload semua file (`index.html`, `style.css`, `app.js`, `README.md`) ke root repository.
3. Buka Settings → Pages.
4. Pada Build and deployment, pilih Deploy from a branch.
5. Branch `main`, folder `/ (root)`, lalu Save.
6. Tunggu proses selesai; link Pages akan muncul di halaman Settings → Pages.

PIN default demo `1234`; ubah di Mode Pemilik → Pengaturan. PIN demo bukan keamanan kuat karena aplikasi statis.
