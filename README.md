# SoKa: Solar Kalkulator MRK

Aplikasi untuk merancang PLTS (panel surya) rumah. Hitung **beban listrik**, dapatkan ukuran **panel, baterai, SCC, dan inverter**, lalu **simulasikan** sistemnya kuat menyala berapa jam.

Satu kode untuk **web (PWA)** dan **APK Android** (lewat Capacitor). Semua hitungan berjalan **offline**; hanya halaman **Katalog** yang butuh internet.

## Download

APK Android ada di halaman [**Releases**](../../releases/latest). Unduh file `.apk`, buka di HP, izinkan *instal dari sumber tidak dikenal*, lalu instal.

## Fitur

<table>
<tr>
<td width="33%"><img src="docs/screenshots/1-beban.jpg" alt="Halaman Beban"></td>
<td width="33%"><img src="docs/screenshots/2-sistem.jpg" alt="Halaman Sistem"></td>
<td width="33%"><img src="docs/screenshots/3-simulasi.jpg" alt="Halaman Simulasi"></td>
</tr>
<tr>
<td><b>Beban</b><br>Dua cara: rincian alat listrik (preset + isian manual), atau <b>cek meteran token PLN</b> (sisa kWh di jam awal dan 24 jam kemudian, plus daya puncak dari kode 47/09). Alat bermotor seperti kulkas dan AC bisa ditambahkan untuk menghitung lonjakan start.</td>
<td><b>Sistem</b><br>Rancangan Panel → SCC → Baterai → Inverter → Rumah. Ketuk komponen untuk mengubahnya. Ada ringkasan lengkap, bagikan, salin, cetak/PDF, dan tombol <b>Simulasikan sistem ini</b>.</td>
<td><b>Simulasi</b><br>Isi panel, baterai, inverter, dan pemakaian kWh/hari. Hasilnya: kuat menyala berapa jam per hari, berapa jam dari baterai saja, dan berapa lama baterai penuh dicas panel.</td>
</tr>
<tr>
<td><img src="docs/screenshots/4-simulasi-animasi.jpg" alt="Animasi simulasi 24 jam"></td>
<td><img src="docs/screenshots/5-menu.jpg" alt="Halaman Menu"></td>
<td><img src="docs/screenshots/6-katalog.jpg" alt="Halaman Katalog"></td>
</tr>
<tr>
<td><b>Animasi 24 jam</b><br>Dimulai pukul 18.00 saat matahari terbenam. Matahari, isi baterai, dan lampu rumah bergerak per jam. Saat baterai habis, beban diputus dan panel mengecas baterai dulu. Grafik batang: hijau menyala, merah padam.</td>
<td><b>Menu</b><br>Halaman tambahan: Katalog, Tutorial, Kalkulator, dan Kamus.</td>
<td><b>Katalog</b> <i>(online)</i><br>Barang pilihan untuk sistem panel surya, dengan filter kategori, pencarian, dan tautan ke Shopee.</td>
</tr>
<tr>
<td><img src="docs/screenshots/7-tutorial.jpg" alt="Halaman Tutorial"></td>
<td><img src="docs/screenshots/8-kalkulator.jpg" alt="Halaman Kalkulator"></td>
<td><img src="docs/screenshots/9-kamus.jpg" alt="Halaman Kamus"></td>
</tr>
<tr>
<td><b>Tutorial</b><br>Cara mengukur kebutuhan listrik rumah dari meteran PLN: daya puncak untuk inverter, dan konsumsi harian untuk panel dan baterai.</td>
<td><b>Kalkulator</b><br>Ubah satuan listrik: Volt × Ampere = Watt, Watt ke kWh, kapasitas baterai (Ah ke Wh), dan biaya listrik. Isi dua kolom, kolom ketiga terhitung otomatis.</td>
<td><b>Kamus</b><br>Arti istilah teknis seperti kWh, Wp, Ampere, Ah, DoD, PSH, MPPT, dengan pencarian.</td>
</tr>
</table>

Ada juga **mode gelap/terang** (tombol di pojok kanan atas).

## Rumus singkat

- Beban harian = Σ (watt × jumlah × jam/hari), atau selisih token PLN dalam 24 jam
- Baterai (Ah) = beban harian × hari cadangan ÷ efisiensi inverter ÷ DoD ÷ tegangan sistem
- Panel (Wp) = beban harian ÷ efisiensi inverter ÷ (PSH × derating × efisiensi SCC)
- Inverter = maks(beban puncak × (1 + cadangan), lonjakan start ÷ 2), dibulatkan ke ukuran pasaran
- Simulasi per jam: matahari 06.00–18.00 (kurva sinus, total = produksi harian), pemakaian dibagi rata 24 jam

Asumsi bawaan: panel menghasilkan ±80% dari Wp, SCC MPPT 95%, inverter 90%, LiFePO4 dipakai sampai 90% (DoD), satu unit baterai maksimal 48 V 100 Ah. Konsumsi inverter saat diam belum dihitung. Hasilnya perkiraan untuk perencanaan.

## Struktur

```
www/                   aplikasi (web & isi APK)
  index.html
  css/style.css
  js/calc.js           mesin hitung (tanpa DOM, ada tesnya)
  js/ilustrasi.js      gambar SVG (sistem, simulasi)
  js/app.js            antarmuka
  js/config.js         URL data katalog
  sw.js                service worker (offline, hanya versi web)
  data/katalog.json    daftar produk Katalog
android/               proyek Android (Capacitor)
docs/screenshots/      gambar untuk README
tests/calc.test.js
```

## Menjalankan

```bash
npm run serve
```

Buka `http://localhost:8080/www/`. Bisa juga lewat MAMP: `http://localhost:8888/soka-mrk/www/`.

Tes rumus:

```bash
node tests/calc.test.js
```

## Menambah barang ke Katalog

Tambahkan objek baru di `www/data/katalog.json` → `produk`:

```json
{ "nama": "Nama produk", "kategori": "Solar Panel", "gambar": "https://…/gambar", "link": "https://s.shopee.co.id/xxxx", "harga": 350000 }
```

`harga` opsional. Kategori tanpa barang tidak ditampilkan. Aplikasi membaca versi online dari `KATALOG_URL` di `www/js/config.js` (file mentah di GitHub), dan memakai salinan lokal bila tidak bisa diambil. Versi online hanya bisa dibaca kalau repo ini publik.

## Membuat APK / AAB

Butuh Node.js 20+, Android Studio, dan JDK 21.

```bash
npm install
npx cap sync android       # setiap kali isi www/ berubah
cd android && ./gradlew assembleDebug
```

APK ada di `android/app/build/outputs/apk/debug/`.

Untuk Play Store:
- **Versi**: naikkan `versionCode` / `versionName` di `android/app/build.gradle` setiap rilis.
- **Rilis**: Android Studio → Build → Generate Signed Bundle → **Android App Bundle (.aab)**. Simpan keystore baik-baik dan jangan di-commit (sudah ada di `.gitignore`).
- **Kebijakan privasi**: `www/kebijakan-privasi.html`.
- **Data safety**: tidak mengumpulkan dan tidak membagikan data.
- **Ikon 512×512**: `www/icons/icon-512.png`.
