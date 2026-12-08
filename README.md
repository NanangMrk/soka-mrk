# SoKa: Solar Kalkulator MRK

Aplikasi untuk menghitung kebutuhan PLTS rumah: **beban listrik, baterai, panel surya, dan inverter**.
Satu kode untuk **web (PWA)** dan **APK Android** (lewat Capacitor). Semua hitungan berjalan **offline**;
hanya halaman **Katalog** yang mengambil data dari internet.

## Fitur

| Halaman | Isi |
|---|---|
| **Beban** | Daftar alat listrik (23 preset + isian manual) atau perkiraan dari kWh tagihan PLN. Hasil: Wh/hari, kWh/bulan, beban puncak, lonjakan start motor. |
| **Sistem** | Topologi interaktif Panel → SCC → Baterai → Inverter → Rumah. Ketuk komponen untuk membuka panel isiannya: **Baterai** (12/24/48 V, jenis, Ah, hari cadangan), **Panel & SCC** (Wp per lembar, PSH, MPPT/PWM), **Inverter** (cadangan, lonjakan motor). Tiap panel punya ilustrasi yang ikut hasil hitungan. Di bawahnya ringkasan lengkap, bagikan, salin, cetak/PDF. |
| **Hemat** | Tagihan PLN yang berkurang per bulan/tahun (tarif otomatis dari daya PLN, bisa diubah), balik modal, dan untung 20 tahun termasuk biaya ganti baterai. Grafik total hemat vs total biaya. |
| **Katalog** *(online)* | Barang pilihan dari [collshp.com/nanangmrk](https://collshp.com/nanangmrk) — filter kategori, pencarian, tautan afiliasi Shopee. Data: `www/data/katalog.json`. |

### Menambah barang ke Katalog
Tambahkan objek baru di `www/data/katalog.json` → `produk`:
```json
{ "nama": "Nama produk", "kategori": "Mikrotik", "gambar": "https://…/gambar", "link": "https://s.shopee.co.id/xxxx", "harga": 350000 }
```
`harga` opsional. Kategori kosong tidak ditampilkan. Push ke GitHub — aplikasi langsung ikut, tanpa rilis ulang APK.

### Rumus singkat
- Beban harian = Σ (watt × jumlah × jam/hari)
- Baterai (Ah) = beban harian × porsi baterai × hari cadangan ÷ efisiensi inverter ÷ DoD ÷ tegangan sistem
- Panel (Wp) = beban harian × target% ÷ efisiensi inverter × faktor rugi baterai ÷ (PSH × derating × efisiensi SCC)
- Inverter = maks(beban puncak × (1 + cadangan), lonjakan start ÷ 2), dibulatkan ke ukuran pasaran

## Struktur

```
www/                 ← aplikasi (web & isi APK)
  index.html
  css/style.css
  js/calc.js         ← mesin hitung (tanpa DOM, ada tesnya)
  js/app.js          ← antarmuka
  js/config.js       ← URL data katalog
  sw.js              ← service worker (offline)
  manifest.webmanifest, icons/, kebijakan-privasi.html
www/data/katalog.json  ← daftar produk Katalog (salinan ikut ke APK, versi online dipakai bila ada)
tests/calc.test.js
capacitor.config.json
```

## Menjalankan di MAMP

Buka `http://localhost:8888/soka-mrk/www/` (sesuaikan port MAMP Anda).
Saat lokal, halaman Katalog otomatis memakai `www/data/katalog.json` bila URL GitHub belum tersedia.

Tes rumus: `node tests/calc.test.js`

## Publikasi ke GitHub

1. Buat repo `soka-mrk`, push folder ini.
2. Sesuaikan `KATALOG_URL` di `www/js/config.js` dengan nama akun/repo Anda
   (formatnya `https://raw.githubusercontent.com/<akun>/<repo>/main/www/data/katalog.json`).
3. **Settings → Pages → Source: GitHub Actions**. Workflow `.github/workflows/pages.yml` akan menjalankan tes lalu
   menerbitkan folder `www` ke `https://<akun>.github.io/soka-mrk/`.

Untuk memperbarui produk cukup edit `www/data/katalog.json` dan push — web maupun APK langsung ikut
tanpa rilis ulang.

## Membuat APK / AAB (Play Store)

Butuh Node.js 20+, Android Studio, dan JDK 17+.

```bash
npm install @capacitor/core @capacitor/android
npm install -D @capacitor/cli
npx cap add android        # sekali saja, membuat folder android/
npx cap sync android       # setiap kali isi www/ berubah
npx cap open android       # buka di Android Studio
```

Di Android Studio:
- **Ikon**: klik kanan `app` → New → Image Asset → pakai `www/icons/icon-1024.png`.
- **Versi**: ubah `versionCode` / `versionName` di `android/app/build.gradle` setiap rilis.
- **Rilis Play Store**: Build → Generate Signed Bundle → **Android App Bundle (.aab)**. Simpan keystore baik-baik
  (jangan di-commit — sudah ada di `.gitignore`).
- Uji APK cepat: Build → Build APK(s).

Izin internet sudah otomatis ada di Capacitor (dipakai hanya oleh halaman Katalog).

### Checklist Play Console
- Kebijakan privasi: terbitkan `www/kebijakan-privasi.html` (otomatis ikut di GitHub Pages) dan isi URL-nya.
- Data safety: *tidak mengumpulkan & tidak membagikan data*.
- Ikon 512×512: `www/icons/icon-512.png`; feature graphic 1024×500 perlu dibuat terpisah.
- Screenshot ponsel minimal 2 buah.

## Catatan
Hasil hitungan adalah perkiraan untuk perencanaan.
