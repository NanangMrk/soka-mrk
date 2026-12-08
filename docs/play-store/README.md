# Bahan Play Store

Salin teks di bawah ke Play Console → **Kehadiran di Play Store → Listingan Play Store utama**.

## Nama aplikasi (maks. 30 karakter)

```
SoKa: Kalkulator Panel Surya
```

## Deskripsi singkat (maks. 80 karakter)

```
Hitung panel surya, baterai, dan inverter untuk rumah, lalu simulasikan.
```

## Deskripsi lengkap (maks. 4.000 karakter)

```
Mau pasang panel surya di rumah tapi bingung harus beli berapa panel, baterai sebesar apa, dan inverter berapa watt? SoKa menghitungnya dari pemakaian listrik Anda sendiri.

HITUNG BEBAN LISTRIK
• Catat alat listrik di rumah: lampu, kipas, TV, kulkas, AC, pompa air, dan lainnya. Tersedia daftar alat siap pilih, atau isi sendiri.
• Atau ukur langsung dari meteran token PLN: catat sisa kWh, lalu catat lagi 24 jam kemudian. Daya puncak bisa dilihat dengan kode 47 atau 09 di meteran.
• Lonjakan daya alat bermotor (kulkas, AC, pompa) ikut dihitung, supaya inverter tidak kekecilan.

RANCANG SISTEM
• Ukuran panel surya, charge controller (MPPT/PWM), baterai, dan inverter dihitung otomatis.
• Pilih jenis baterai: LiFePO4, AGM, Gel, atau aki basah, dengan tegangan 12, 24, atau 48 V.
• Ketuk tiap komponen untuk melihat atau mengubah ukurannya.
• Ringkasan lengkap bisa dibagikan, disalin, atau dicetak ke PDF.

SIMULASI 24 JAM
• Isi panel, baterai, inverter, dan pemakaian kWh per hari, lalu lihat kuat menyala berapa jam.
• Animasi per jam mulai matahari terbenam: isi baterai, produksi panel, dan kapan beban padam.
• Saat baterai habis, simulasi menunjukkan panel mengecas baterai dulu di pagi hari.
• Satu ketukan dari halaman Sistem untuk menyimulasikan rancangan Anda.

ALAT BANTU
• Kalkulator: Volt × Ampere = Watt, Watt ke kWh, kapasitas baterai (Ah ke Wh), dan biaya listrik.
• Kamus: arti istilah seperti kWh, Wp, Ah, DoD, PSH, MPPT, inverter pure sine wave.
• Tutorial: cara mengukur kebutuhan listrik rumah dari meteran PLN.
• Katalog barang panel surya pilihan (butuh internet).

TANPA AKUN, TANPA IKLAN
Semua hitungan berjalan di HP Anda dan bisa dipakai tanpa internet. SoKa tidak meminta login dan tidak mengumpulkan data pribadi. Tersedia mode gelap dan terang.

Hasil hitungan adalah perkiraan untuk perencanaan. Untuk pemasangan, tetap konsultasikan dengan teknisi listrik.
```

## Grafis

| Bahan | File |
|---|---|
| Ikon 512×512 | `www/icons/icon-512.png` |
| Feature graphic 1024×500 | `docs/play-store/feature-graphic.png` |
| Screenshot ponsel (8 buah, 1080×1920, 9:16) | `docs/play-store/screenshots/` |

Feature graphic dibuat dari `feature-graphic.html`. Untuk membuat ulang setelah diubah:

```bash
cd docs/play-store && "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --hide-scrollbars --allow-file-access-from-files --force-device-scale-factor=1 --window-size=1024,500 --screenshot="$PWD/feature-graphic.png" "file://$PWD/feature-graphic.html"
```

## Jawaban formulir Play Console

| Formulir | Jawaban |
|---|---|
| Kategori | Alat (Tools) |
| Iklan | Tidak ada iklan |
| Akses aplikasi | Semua fitur bisa dipakai tanpa login |
| Data safety | Tidak mengumpulkan data, tidak membagikan data |
| Target audiens | 18 tahun ke atas |
| Rating konten | Isi kuesioner; tidak ada kekerasan, judi, atau konten pengguna |
| Kebijakan privasi | https://nanangmrk.github.io/soka-mrk/www/kebijakan-privasi.html |
| Kontak | Email developer (wajib diisi di Play Console) |
