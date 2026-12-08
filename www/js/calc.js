/*!
 * SOKA — mesin hitung kebutuhan PLTS (panel surya, baterai, inverter).
 * Murni JavaScript tanpa DOM, jadi bisa dipakai di browser, APK, maupun diuji di Node.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SokaCalc = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_UNIT_AH = 100; // variasi baterai dibatasi maksimal 48 V 100 Ah per unit
  var SYSTEM_VOLTAGES = [12, 24, 48];
  var INVERTER_SIZES = [300, 500, 600, 800, 1000, 1500, 2000, 2500, 3000, 3500, 4000, 5000, 6000, 8000, 10000, 12000];
  var SCC_SIZES = [10, 20, 30, 40, 50, 60, 80, 100, 120];
  var FUSE_SIZES = [10, 15, 20, 25, 30, 40, 50, 60, 80, 100, 125, 150, 175, 200, 250, 300, 350, 400];
  var PANEL_WP = [10, 20, 30, 50, 100, 150, 200, 300, 450, 550];

  // dod = kedalaman pengosongan aman, eff = efisiensi isi-ulang (round trip)
  var BATTERY_TYPES = {
    lifepo4: { label: 'LiFePO4 (lithium)', dod: 90, eff: 0.95, unitVoltages: [12, 24, 48], cRate: 0.5, umur: 10 },
    agm: { label: 'AGM / VRLA (aki kering)', dod: 50, eff: 0.85, unitVoltages: [12], cRate: 0.2, umur: 3 },
    gel: { label: 'Gel deep cycle', dod: 60, eff: 0.85, unitVoltages: [12], cRate: 0.2, umur: 4 },
    flooded: { label: 'Aki basah (flooded)', dod: 50, eff: 0.8, unitVoltages: [12], cRate: 0.15, umur: 2 }
  };

  var SCC_TYPES = {
    mppt: { label: 'MPPT', eff: 0.95 },
    pwm: { label: 'PWM', eff: 0.75 }
  };

  // Daftar alat umum di rumah Indonesia (watt & jam pakai rata-rata)
  var APPLIANCES = [
    { nama: 'Lampu LED 9W', watt: 9, jam: 6 },
    { nama: 'Lampu LED 15W', watt: 15, jam: 6 },
    { nama: 'Kipas angin', watt: 45, jam: 8, motor: true },
    { nama: 'TV LED 32"', watt: 50, jam: 5 },
    { nama: 'TV LED 43"', watt: 80, jam: 5 },
    { nama: 'Kulkas 1 pintu', watt: 90, jam: 10, motor: true },
    { nama: 'Kulkas 2 pintu', watt: 150, jam: 10, motor: true },
    { nama: 'Rice cooker (memasak)', watt: 400, jam: 0.5 },
    { nama: 'Rice cooker (menghangatkan)', watt: 40, jam: 8 },
    { nama: 'Dispenser (pemanas)', watt: 350, jam: 2 },
    { nama: 'Pompa air 125W', watt: 125, jam: 1, motor: true },
    { nama: 'Pompa air 250W', watt: 250, jam: 1, motor: true },
    { nama: 'Mesin cuci 1 tabung', watt: 300, jam: 1, motor: true },
    { nama: 'Setrika', watt: 350, jam: 0.5 },
    { nama: 'AC 1/2 PK', watt: 400, jam: 8, motor: true },
    { nama: 'AC 1 PK', watt: 800, jam: 8, motor: true },
    { nama: 'Laptop', watt: 65, jam: 6 },
    { nama: 'Komputer PC', watt: 200, jam: 5 },
    { nama: 'Router WiFi / modem', watt: 10, jam: 24 },
    { nama: 'Charger HP', watt: 10, jam: 3 },
    { nama: 'CCTV 4 kamera + DVR', watt: 40, jam: 24 },
    { nama: 'Microwave', watt: 800, jam: 0.25 },
    { nama: 'Blender', watt: 300, jam: 0.1, motor: true }
  ];

  function defaultState() {
    var pick = function (nama, qty) {
      var a = APPLIANCES.filter(function (x) { return x.nama === nama; })[0];
      return { id: uid(), nama: a.nama, watt: a.watt, qty: qty, jam: a.jam, motor: !!a.motor };
    };
    return {
      versi: 1,
      kunciV: 1,
      mode: 'rincian',
      items: [
        pick('Lampu LED 9W', 6),
        pick('Kipas angin', 2),
        pick('TV LED 32"', 1),
        pick('Kulkas 1 pintu', 1),
        pick('Router WiFi / modem', 1),
        pick('Charger HP', 3)
      ],
      simulasi: { panelWp: null, panelJumlah: null, psh: 4, batTipe: 'lifepo4', batV: 12, batAh: null, batJumlah: null, inverterW: null, bebanKwh: null },
      tagihan: { kwhBulan: 120, va: 1300, puncak: null, jamAwal: '07:00', tokenAwal: null, jamAkhir: '07:00', tokenAkhir: null, items: [] },
      sistem: { voltase: 24, invEff: 90 },
      baterai: { tipe: 'lifepo4', unitV: 12, unitAh: 100, hari: 1, porsi: 100, dod: null },
      panel: { wp: 50, psh: 4, cakupan: 100, scc: 'mppt', derating: 80, vmp: null, voc: null, sccMaxVoc: 100 },
      inverter: { cadangan: 25, lonjakan: 3 },
      hemat: { tarif: null, biaya: null, hargaBaterai: null }
    };
  }

  var _n = 0;
  function uid() { _n += 1; return 'a' + Date.now().toString(36) + _n; }

  function num(v, def) {
    var n = typeof v === 'string' ? parseFloat(v.replace(',', '.')) : v;
    return (typeof n === 'number' && isFinite(n)) ? n : def;
  }
  function pos(v, def) { var n = num(v, def); return n > 0 ? n : def; }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function ceilTo(list, need) {
    for (var i = 0; i < list.length; i++) if (list[i] >= need) return list[i];
    return null;
  }

  function panelSpec(wp) {
    // Perkiraan tegangan panel umum di pasaran
    if (wp <= 200) return { vmp: 18, voc: 22, sel: 36 };
    if (wp <= 350) return { vmp: 37, voc: 45, sel: 72 };
    return { vmp: 41, voc: 49.5, sel: 144 };
  }

  // Cek meteran token: sisa kWh di jam awal dan jam akhir. Jam akhir <= jam awal dianggap keesokan harinya (24 jam penuh bila sama).
  function menit(jam) {
    var m = /^(\d{1,2})[:.](\d{2})/.exec(String(jam || ''));
    return m ? (+m[1]) * 60 + (+m[2]) : null;
  }
  function cekMeteran(t) {
    var awal = num(t.tokenAwal, null), akhir = num(t.tokenAkhir, null);
    if (awal == null || akhir == null) return null;
    var a = menit(t.jamAwal), b = menit(t.jamAkhir);
    var durasi = a == null || b == null ? 24 : ((b - a + 1440) % 1440 || 1440) / 60;
    var selisih = awal - akhir;
    if (!(selisih > 0)) return { salah: true, selisihKwh: selisih, jam: durasi, harianKwh: 0 };
    return { salah: false, selisihKwh: selisih, jam: durasi, harianKwh: selisih / durasi * 24 };
  }

  /* ---------- 1. Beban ---------- */
  function hitungBeban(s) {
    var lonjakan = pos(s.inverter && s.inverter.lonjakan, 3);
    if (s.mode === 'tagihan') {
      var t = s.tagihan || {};
      var cek = cekMeteran(t);
      var kwh = cek ? cek.harianKwh * 30 : Math.max(0, num(t.kwhBulan, 0)); // kwhBulan: data lama sebelum cek meteran
      var va = pos(t.va, 1300);
      var motorW = 0; // alat bermotor yang dicatat: kWh-nya sudah ikut di meteran, di sini hanya untuk daya kejut
      (t.items || []).forEach(function (it) { if (it.motor !== false) motorW += Math.max(0, num(it.watt, 0)) * Math.max(0, num(it.qty, 0)); });
      var puncak = Math.max(pos(t.puncak, va * 0.6), motorW);
      return {
        mode: 'tagihan',
        cek: cek,
        harianWh: kwh * 1000 / 30,
        bulananKwh: kwh,
        puncakW: puncak,
        lonjakanW: puncak + motorW * (lonjakan - 1),
        motorW: motorW,
        rows: []
      };
    }
    var rows = (s.items || []).map(function (it) {
      var w = Math.max(0, num(it.watt, 0));
      var q = Math.max(0, num(it.qty, 0));
      var h = clamp(num(it.jam, 0), 0, 24);
      return { id: it.id, nama: it.nama, watt: w, qty: q, jam: h, motor: !!it.motor, totalW: w * q, wh: w * q * h };
    });
    var harian = 0, puncakW = 0, motorW = 0, terbesarMotor = 0;
    rows.forEach(function (r) {
      harian += r.wh;
      puncakW += r.totalW;
      if (r.motor) { motorW += r.totalW; terbesarMotor = Math.max(terbesarMotor, r.watt); }
    });
    return {
      mode: 'rincian',
      harianWh: harian,
      bulananKwh: harian * 30 / 1000,
      puncakW: puncakW,
      // anggap semua motor bisa start bersamaan (paling aman)
      lonjakanW: puncakW + motorW * (lonjakan - 1),
      motorW: motorW,
      rows: rows
    };
  }

  /* ---------- 4. Inverter (dipakai juga utk saran voltase) ---------- */
  function hitungInverter(s, beban) {
    var cadangan = Math.max(0, num(s.inverter && s.inverter.cadangan, 25));
    var invEff = clamp(num(s.sistem && s.sistem.invEff, 90), 50, 100) / 100;
    var sysV = SYSTEM_VOLTAGES.indexOf(num(s.sistem && s.sistem.voltase, 24)) >= 0 ? num(s.sistem.voltase) : 24;
    var kontinu = beban.puncakW * (1 + cadangan / 100);
    var dariLonjakan = beban.lonjakanW / 2; // inverter umumnya tahan lonjakan 2x daya nominal
    var butuh = Math.max(kontinu, dariLonjakan, 1);
    var ukuran = ceilTo(INVERTER_SIZES, butuh);
    var warnings = [];
    if (!ukuran) {
      ukuran = Math.ceil(butuh / 1000) * 1000;
      warnings.push('Beban sangat besar. Pertimbangkan beberapa inverter paralel atau sistem 3 fase.');
    }
    var arusDC = ukuran / sysV / invEff;
    var sekring = ceilTo(FUSE_SIZES, arusDC * 1.25) || Math.ceil(arusDC * 1.25 / 50) * 50;
    var saranV = saranVoltase(ukuran, beban.harianWh);
    if (sysV < saranV) {
      warnings.push('Untuk inverter ' + ukuran + ' W, sistem ' + saranV + 'V lebih disarankan. Di ' + sysV +
        'V arus DC-nya ' + Math.round(arusDC) + ' A sehingga butuh kabel sangat besar.');
    }
    if (beban.motorW > 0) warnings.push('Ada beban motor/kompresor: wajib pakai inverter pure sine wave.');
    return {
      ukuranW: ukuran,
      kontinuW: kontinu,
      lonjakanW: beban.lonjakanW,
      butuhW: butuh,
      arusDC: arusDC,
      sekringA: sekring,
      inputV: sysV,
      saranV: saranV,
      warnings: warnings
    };
  }

  function saranVoltase(inverterW, harianWh) {
    if (inverterW <= 1000 && harianWh <= 2500) return 12;
    if (inverterW <= 3000 && harianWh <= 8000) return 24;
    return 48;
  }

  /* ---------- 2. Baterai ---------- */
  function hitungBaterai(s, beban) {
    var b = s.baterai || {};
    var tipe = BATTERY_TYPES[b.tipe] ? b.tipe : 'lifepo4';
    var t = BATTERY_TYPES[tipe];
    var sysV = num(s.sistem.voltase, 24);
    var invEff = clamp(num(s.sistem.invEff, 90), 50, 100) / 100;
    var dod = clamp(pos(b.dod, t.dod), 10, 100) / 100;
    var hari = clamp(pos(b.hari, 1), 0.25, 10);
    var porsi = clamp(num(b.porsi, 100), 0, 100) / 100;
    var unitV = num(b.unitV, 12);
    var warnings = [];
    if (t.unitVoltages.indexOf(unitV) < 0 || unitV > sysV) {
      unitV = t.unitVoltages.filter(function (v) { return v <= sysV; }).pop() || 12;
    }
    var unitAh = Math.min(pos(b.unitAh, 100), MAX_UNIT_AH);

    var energiDibutuhkan = beban.harianWh * porsi * hari / invEff; // Wh yg harus keluar dari baterai
    var kapasitasWh = energiDibutuhkan / dod;                        // kapasitas nominal
    var ah = kapasitasWh / sysV;
    var seri = Math.round(sysV / unitV);
    var paralel = Math.max(ah > 0 ? 1 : 0, Math.ceil(ah / unitAh - 1e-9));
    var unit = seri * paralel;
    var terpasangAh = paralel * unitAh;
    var terpasangWh = terpasangAh * sysV;
    var bisaDipakaiWh = terpasangWh * dod;
    var bebanDariBaterai = beban.harianWh * porsi;
    var otonomiJam = bebanDariBaterai > 0 ? (bisaDipakaiWh * invEff) / (bebanDariBaterai / 24) : 0;
    var arusCasMaks = terpasangAh * t.cRate;

    if (tipe !== 'lifepo4' && paralel > 4) {
      warnings.push('Terlalu banyak aki diparalel (' + paralel + ' jalur). Gunakan aki Ah lebih besar, voltase sistem lebih tinggi, atau LiFePO4.');
    }
    if (tipe === 'lifepo4' && paralel > 4) {
      warnings.push('Lebih dari 4 baterai paralel. Pertimbangkan modul ' + (sysV >= 24 ? sysV + 'V' : '24V') + ' berkapasitas besar.');
    }
    if (porsi === 0) warnings.push('Porsi pemakaian dari baterai 0%: sistem tanpa baterai (on-grid).');

    return {
      tipe: tipe,
      label: t.label,
      sysV: sysV,
      dod: dod * 100,
      hari: hari,
      energiWh: energiDibutuhkan,
      kapasitasWh: kapasitasWh,
      ah: ah,
      unitV: unitV,
      unitAh: unitAh,
      seri: seri,
      paralel: paralel,
      unit: unit,
      terpasangAh: terpasangAh,
      terpasangWh: terpasangWh,
      bisaDipakaiWh: bisaDipakaiWh,
      otonomiJam: otonomiJam,
      arusCasMaks: arusCasMaks,
      eff: t.eff,
      warnings: warnings
    };
  }

  /* ---------- 3. Panel surya ---------- */
  function hitungPanel(s, beban, baterai) {
    var p = s.panel || {};
    var sysV = num(s.sistem.voltase, 24);
    var invEff = clamp(num(s.sistem.invEff, 90), 50, 100) / 100;
    var wp = pos(p.wp, 50);
    var psh = clamp(pos(p.psh, 4), 1, 8);
    var cakupan = clamp(num(p.cakupan, 100), 0, 200) / 100;
    var derating = clamp(pos(p.derating, 80), 40, 100) / 100;
    var sccTipe = SCC_TYPES[p.scc] ? p.scc : 'mppt';
    var sccEff = SCC_TYPES[sccTipe].eff;
    var spec = panelSpec(wp);
    var vmp = pos(p.vmp, spec.vmp);
    var voc = Math.max(pos(p.voc, spec.voc), vmp);
    var maxVoc = pos(p.sccMaxVoc, 100);
    var warnings = [];

    // Sebagian energi lewat baterai dulu (ada rugi cas/discas)
    var porsiBaterai = clamp(num(s.baterai && s.baterai.porsi, 100), 0, 100) / 100;
    var faktorBaterai = porsiBaterai / baterai.eff + (1 - porsiBaterai);
    var energiPanelWh = beban.harianWh * cakupan / invEff * faktorBaterai;
    var wpDibutuhkan = energiPanelWh / (psh * derating * sccEff);

    var seri;
    if (sccTipe === 'pwm') {
      if (vmp > 25) {
        warnings.push('Panel ' + wp + ' Wp (Vmp ±' + vmp + 'V) tidak cocok dengan SCC PWM, banyak daya terbuang. Gunakan MPPT.');
        seri = Math.max(1, Math.round(sysV / 24));
      } else {
        seri = Math.max(1, Math.round(sysV / 12));
      }
    } else {
      seri = Math.max(1, Math.ceil(sysV * 1.3 / vmp));
      var seriMaks = Math.floor(maxVoc / (voc * 1.1));
      if (seri > seriMaks) {
        warnings.push('Tegangan rangkaian seri (' + Math.round(seri * voc) + ' V Voc) melebihi batas SCC ' + maxVoc +
          ' V. Pilih SCC MPPT dengan Voc maks. lebih tinggi (mis. 150 V / 250 V).');
      }
    }

    var bulatSeri = function (n) { return n > 0 ? Math.ceil(n / seri) * seri : 0; }; // rangkaian seri harus lengkap
    var jumlahOtomatis = bulatSeri(wpDibutuhkan > 0 ? Math.ceil(wpDibutuhkan / wp - 1e-9) : 0);
    var pilihJumlah = Math.floor(num(p.jumlah, 0));
    var jumlah = pilihJumlah > 0 ? bulatSeri(pilihJumlah) : jumlahOtomatis;
    if (pilihJumlah > 0 && jumlah !== pilihJumlah) {
      warnings.push('Jumlah panel dibulatkan ke ' + jumlah + ' lembar supaya tiap rangkaian berisi ' + seri + ' panel seri.');
    }
    var paralel = jumlah / seri;
    var terpasangWp = jumlah * wp;
    var produksiWh = terpasangWp * psh * derating * sccEff;
    if (pilihJumlah > 0 && terpasangWp < wpDibutuhkan * 0.98) {
      warnings.push('Panel ' + jumlah + ' lembar baru memenuhi ±' + Math.round(terpasangWp / wpDibutuhkan * 100) +
        '% target. Butuh ±' + jumlahOtomatis + ' lembar untuk target penuh.');
    }

    var isc = wp / vmp * 1.08;
    var arusSCC = sccTipe === 'mppt' ? (terpasangWp / sysV) * 1.25 : isc * paralel * 1.25;
    var ukuranSCC = ceilTo(SCC_SIZES, arusSCC);
    var jumlahSCC = 1;
    if (!ukuranSCC && arusSCC > 0) {
      jumlahSCC = Math.ceil(arusSCC / 100);
      ukuranSCC = ceilTo(SCC_SIZES, arusSCC / jumlahSCC) || 120;
      warnings.push('Arus pengisian besar (' + Math.round(arusSCC) + ' A). Gunakan ' + jumlahSCC +
        ' SCC terpisah atau naikkan voltase sistem.');
    }
    if (baterai.arusCasMaks > 0 && sysV && terpasangWp / sysV > baterai.arusCasMaks * 1.05) {
      warnings.push('Arus cas dari panel (±' + Math.round(terpasangWp / sysV) + ' A) melebihi batas aman baterai (±' +
        Math.round(baterai.arusCasMaks) + ' A). Atur batas arus cas di SCC atau tambah kapasitas baterai.');
    }

    return {
      wp: wp,
      psh: psh,
      cakupan: cakupan * 100,
      derating: derating * 100,
      scc: sccTipe,
      sccLabel: SCC_TYPES[sccTipe].label,
      vmp: vmp,
      voc: voc,
      energiPanelWh: energiPanelWh,
      wpDibutuhkan: wpDibutuhkan,
      jumlah: jumlah,
      jumlahOtomatis: jumlahOtomatis,
      seri: seri,
      paralel: paralel,
      terpasangWp: terpasangWp,
      produksiWh: produksiWh,
      vocString: voc * seri,
      vmpString: vmp * seri,
      arusSCC: arusSCC,
      ukuranSCC: ukuranSCC,
      jumlahSCC: jumlahSCC,
      sccMaxVoc: maxVoc,
      luasM2: terpasangWp / 190,
      warnings: warnings
    };
  }

  /* ---------- 5. Hemat & balik modal ---------- */
  // Perkiraan tarif PLN rumah tangga per kWh (tarif tenaga listrik 2024–2025). Pengguna bisa menimpanya.
  function tarifPLN(va) {
    if (va <= 450) return 415;
    if (va <= 900) return 1352;      // 900 VA RTM; 900 VA bersubsidi Rp605
    if (va <= 2200) return 1444.7;
    return 1699.53;
  }
  var HORIZON_TAHUN = 20; // umur panel umumnya 20–25 tahun

  function hitungHemat(s, beban, baterai, panel) {
    var h = s.hemat || {};
    var va = num(s.tagihan && s.tagihan.va, 1300);
    var tarifOtomatis = tarifPLN(va);
    var tarif = pos(h.tarif, tarifOtomatis);
    // Energi surya yang benar-benar dipakai rumah: target cakupan, dikoreksi panel terpasang vs kebutuhan, maks. 100%
    var rasio = panel.wpDibutuhkan > 0 ? panel.terpasangWp / panel.wpDibutuhkan : 0;
    var suryaWh = Math.min(beban.harianWh, beban.harianWh * panel.cakupan / 100 * rasio);
    var hematTahun = suryaWh / 1000 * 365 * tarif;
    var biaya = Math.max(0, num(h.biaya, 0));
    var hargaBaterai = Math.max(0, num(h.hargaBaterai, 0));
    var umur = (BATTERY_TYPES[baterai.tipe] || {}).umur || 5;
    var gantiBaterai = [];
    if (baterai.unit > 0) for (var y = umur; y < HORIZON_TAHUN; y += umur) gantiBaterai.push(y);
    var biayaGanti = baterai.unit * hargaBaterai;

    function biayaSampai(t) {
      return biaya + gantiBaterai.filter(function (y) { return y <= t; }).length * biayaGanti;
    }
    // cari bulan pertama total hemat ≥ total biaya
    var balikTahun = null;
    if (biaya > 0 && hematTahun > 0) {
      for (var m = 0; m <= HORIZON_TAHUN * 12; m++) {
        if (hematTahun * m / 12 >= biayaSampai(m / 12)) { balikTahun = m / 12; break; }
      }
    }
    var seri = [];
    for (var t = 0; t <= HORIZON_TAHUN; t++) seri.push({ tahun: t, hemat: hematTahun * t, biaya: biayaSampai(t) });

    return {
      va: va,
      tarif: tarif,
      tarifOtomatis: tarifOtomatis,
      suryaKwhHari: suryaWh / 1000,
      persenSurya: beban.harianWh > 0 ? suryaWh / beban.harianWh * 100 : 0,
      hematBulan: hematTahun / 12,
      hematTahun: hematTahun,
      biaya: biaya,
      umurBaterai: umur,
      gantiBaterai: gantiBaterai,
      biayaGanti: biayaGanti,
      balikTahun: balikTahun,
      horizon: HORIZON_TAHUN,
      untung: hematTahun * HORIZON_TAHUN - biayaSampai(HORIZON_TAHUN),
      seri: seri
    };
  }

  /* ---------- 6. Saran otomatis: komponen minimal yang aman untuk beban ini ---------- */
  // Field yang diisi oleh saran. Kalau pengguna mengubah salah satunya, mode otomatis dimatikan.
  var FIELD_SARAN = ['sistem.voltase', 'baterai.tipe', 'baterai.unitV', 'baterai.unitAh', 'baterai.hari', 'baterai.dod',
    'panel.wp', 'panel.jumlah', 'panel.scc', 'panel.vmp', 'panel.voc', 'panel.sccMaxVoc'];
  var PANEL_SARAN = [50, 100, 200, 300, 450, 550]; // ukuran yang umum dijual
  var MAKS_PANEL = 12;                          // lebih dari ini pakai panel lebih besar bila ada
  var SCC_VOC = [100, 150, 250];                // batas Voc input SCC MPPT yang umum

  // Mengembalikan patch {sistem, baterai, panel}. Target cakupan, jam matahari, porsi baterai, dsb. tetap milik pengguna.
  function saran(state) {
    var s = JSON.parse(JSON.stringify(state || defaultState()));
    s.sistem = s.sistem || { voltase: 24, invEff: 90 };
    var beban = hitungBeban(s);
    // tegangan sistem boleh dipilih pengguna meski terkunci; komponen lain menyesuaikan
    var pilihV = num(s.sistem.voltaseKunci, null);
    var sysV = SYSTEM_VOLTAGES.indexOf(pilihV) >= 0 ? pilihV : saranVoltase(hitungInverter(s, beban).ukuranW, beban.harianWh);
    s.sistem.voltase = sysV;

    // Baterai LiFePO4 modul setegangan sistem, cadangan 1 hari. Ah terkecil yang cukup tanpa paralel; kalau tidak ada, 100 Ah (maksimal) diparalel.
    s.baterai = Object.assign({}, s.baterai, { tipe: 'lifepo4', unitV: sysV, hari: 1, dod: null });
    var pilihanAh = sysV === 12 ? [50, MAX_UNIT_AH] : [MAX_UNIT_AH];
    s.baterai.unitAh = pilihanAh[pilihanAh.length - 1];
    for (var i = 0; i < pilihanAh.length; i++) {
      var coba = Object.assign({}, s, { baterai: Object.assign({}, s.baterai, { unitAh: pilihanAh[i] }) });
      if (hitungBaterai(coba, beban).paralel <= 1) { s.baterai.unitAh = pilihanAh[i]; break; }
    }
    var baterai = hitungBaterai(s, beban);

    // Panel: paling sedikit lembar, asal total Wp tidak lebih dari 25% di atas pilihan paling pas (biar tidak boros).
    s.panel = Object.assign({}, s.panel, { jumlah: null, scc: 'mppt', vmp: null, voc: null, sccMaxVoc: 250 });
    var calon = PANEL_SARAN.map(function (wp) {
      var p = hitungPanel(Object.assign({}, s, { panel: Object.assign({}, s.panel, { wp: wp }) }), beban, baterai);
      return { wp: wp, jumlah: p.jumlah, total: p.terpasangWp, voc: p.vocString };
    });
    var muat = calon.filter(function (c) { return c.jumlah <= MAKS_PANEL; });
    if (!muat.length) muat = [calon[calon.length - 1]];
    var pas = Math.min.apply(null, muat.map(function (c) { return c.total; }));
    muat = muat.filter(function (c) { return c.total <= pas * 1.25; });
    muat.sort(function (a, b) { return a.jumlah - b.jumlah || a.total - b.total; });
    var p = muat[0];

    return {
      sistem: { voltase: sysV },
      baterai: { tipe: 'lifepo4', unitV: sysV, unitAh: s.baterai.unitAh, hari: 1, dod: null },
      panel: { wp: p.wp, jumlah: null, scc: 'mppt', vmp: null, voc: null, sccMaxVoc: ceilTo(SCC_VOC, p.voc * 1.1) || 250 }
    };
  }

  // salinan state dengan saran diterapkan
  function pakaiSaran(state) {
    var s = JSON.parse(JSON.stringify(state)), patch = saran(state);
    Object.keys(patch).forEach(function (k) { s[k] = Object.assign({}, s[k], patch[k]); });
    return s;
  }

  /* ---------- Simulasi: sistem yang sudah ada, kuat menyalakan beban berapa lama ---------- */
  // Asumsi sama dengan perancangan: derating panel 80%, SCC MPPT 95%, efisiensi inverter 90%.
  function simulasi(x) {
    x = x || {};
    var tipe = BATTERY_TYPES[x.batTipe] || BATTERY_TYPES.lifepo4;
    var panelWp = Math.max(0, num(x.panelWp, 0)) * Math.max(0, num(x.panelJumlah, 0));
    var batWh = Math.max(0, num(x.batV, 0)) * Math.max(0, num(x.batAh, 0)) * Math.max(0, num(x.batJumlah, 0));
    var invW = Math.max(0, num(x.inverterW, 0));
    // Beban diisi sebagai pemakaian kWh/hari, disimulasikan merata 24 jam. bebanW = isian lama (watt), dibaca untuk data tersimpan.
    var kwh = Math.max(0, num(x.bebanKwh, x.bebanW ? x.bebanW * 24 / 1000 : 0));
    var beban = kwh * 1000 / 24;
    var psh = clamp(pos(x.psh, 4), 1, 8);
    var invEff = 0.9;
    var pakaiWh = batWh * tipe.dod / 100;            // energi baterai yang aman dipakai
    var panelW = panelWp * 0.8 * 0.95;               // daya panel efektif saat terik
    var produksiWh = panelW * psh;                   // energi panel per hari
    var kuat = invW <= 0 || beban <= invW;           // beban di atas kapasitas: inverter mati, tidak menyala sama sekali
    var jam = function (wh) { return beban > 0 && kuat ? wh * invEff / beban : 0; };
    // Simulasi per jam: matahari 06.00-18.00 (kurva sinus, totalnya = produksi harian).
    // Mulai pukul 18.00 (matahari terbenam di Indonesia) dengan baterai penuh, jalan 3 hari:
    // hari pertama untuk grafik (urut 18.00 s.d. 17.00), hari ke-3 sebagai kondisi harian yang stabil.
    var bentuk = [], totalBentuk = 0, h;
    for (h = 0; h < 24; h++) { var b = h >= 6 && h < 18 ? Math.sin(Math.PI * (h + 0.5 - 6) / 12) : 0; bentuk.push(b); totalBentuk += b; }
    var butuhWh = kuat ? beban / invEff : 0;          // energi DC per jam saat beban menyala
    // Baterai habis → inverter memutus beban (low-voltage cut-off); semua daya panel dipakai mengecas
    // sampai baterai kembali SAMBUNG_PERSEN, baru beban menyala lagi.
    // shortcut: ambang sambung tetap 20%, ganti kalau nanti ada setelan inverter.
    var SAMBUNG_PERSEN = 20;
    var isi = pakaiWh, putus = false, perJam = [], jamHarian = 0;
    for (var hari = 0; hari < 3; hari++) {
      for (var i = 0; i < 24; i++) {
        h = (18 + i) % 24;
        var pv = totalBentuk ? produksiWh * bentuk[h] / totalBentuk : 0;
        if (putus && isi >= pakaiWh * SAMBUNG_PERSEN / 100) putus = false;
        var ada = pv + isi, nyala = putus || butuhWh <= 0 ? 0 : Math.min(1, ada / butuhWh);
        isi = Math.min(pakaiWh, ada - nyala * butuhWh);
        if (butuhWh > 0 && nyala < 1) putus = true;
        if (hari === 0) perJam.push({ jam: h, panelW: pv, nyala: nyala, putus: putus, baterai: pakaiWh > 0 ? isi / pakaiWh * 100 : 0 });
        if (hari === 2) jamHarian += nyala;
      }
    }
    return {
      siap: beban > 0 && (batWh > 0 || panelWp > 0),
      bebanKwh: kwh, bebanW: beban, inverterW: invW, panelWp: panelWp, psh: psh,
      inverterKuat: kuat,
      inverterPersen: invW > 0 ? beban / invW * 100 : 0,
      batWh: batWh, pakaiWh: pakaiWh,
      jamBaterai: jam(pakaiWh),                      // baterai penuh, tanpa matahari
      produksiWh: produksiWh,
      jamPanel: jam(produksiWh),                     // energi panel sehari setara berapa jam
      jamHarian: jamHarian,                          // tiap hari kalau baterai diisi panel
      nonstop: jamHarian >= 23.95,
      perJam: perJam,                                // 24 jam mulai 18.00: jam, panel W, % baterai (akhir jam), porsi nyala
      jamIsiPenuh: panelW > 0 ? pakaiWh / panelW : 0 // jam terik untuk mengisi baterai dari kosong
    };
  }

  function compute(state) {
    var s = state || defaultState();
    s.sistem = s.sistem || { voltase: 24, invEff: 90 };
    var beban = hitungBeban(s);
    var inverter = hitungInverter(s, beban);
    var baterai = hitungBaterai(s, beban);
    var panel = hitungPanel(s, beban, baterai);
    var hemat = hitungHemat(s, beban, baterai, panel);
    // Lama baterai terisi dari kosong (batas DoD) sampai penuh oleh panel, tanpa beban siang.
    // Daya cas dibatasi yang paling kecil: keluaran panel, kapasitas SCC, atau arus cas aman baterai.
    var dayaPanel = panel.terpasangWp * panel.derating / 100 * SCC_TYPES[panel.scc].eff;
    var dayaCas = Math.min(dayaPanel, (panel.ukuranSCC || 0) * (panel.jumlahSCC || 1) * baterai.sysV,
      baterai.arusCasMaks > 0 ? baterai.arusCasMaks * baterai.sysV : Infinity);
    var jamIsi = dayaCas > 0 && baterai.bisaDipakaiWh > 0 ? baterai.bisaDipakaiWh / baterai.eff / dayaCas : 0;
    var isi = { jam: jamIsi, hari: jamIsi / panel.psh, dayaW: dayaCas };
    var warnings = [];
    if (beban.harianWh <= 0) warnings.push('Belum ada beban listrik. Isi dulu di halaman Beban.');
    return {
      beban: beban,
      baterai: baterai,
      panel: panel,
      inverter: inverter,
      hemat: hemat,
      isi: isi,
      saranVoltase: inverter.saranV,
      warnings: warnings
    };
  }

  return {
    SYSTEM_VOLTAGES: SYSTEM_VOLTAGES,
    INVERTER_SIZES: INVERTER_SIZES,
    SCC_SIZES: SCC_SIZES,
    PANEL_WP: PANEL_WP,
    BATTERY_TYPES: BATTERY_TYPES,
    SCC_TYPES: SCC_TYPES,
    tarifPLN: tarifPLN,
    APPLIANCES: APPLIANCES,
    defaultState: defaultState,
    panelSpec: panelSpec,
    uid: uid,
    compute: compute,
    hitungBeban: hitungBeban,
    hitungBaterai: hitungBaterai,
    hitungPanel: hitungPanel,
    hitungInverter: hitungInverter,
    saranVoltase: saranVoltase,
    saran: saran,
    pakaiSaran: pakaiSaran,
    FIELD_SARAN: FIELD_SARAN,
    simulasi: simulasi
  };
});
