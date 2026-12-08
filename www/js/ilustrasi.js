/* SOKA — ilustrasi SVG yang mengikuti hasil hitungan (tanpa DOM, hanya merakit string SVG).
   Warna diambil dari CSS (kelas il-*), jadi ikut mode terang/gelap. */
(function () {
  'use strict';

  function fmt(n, d) {
    if (!isFinite(n)) return '–';
    return Number(n).toLocaleString('id-ID', { maximumFractionDigits: d == null ? 0 : d });
  }
  function fmtWh(wh) { return wh >= 1000 ? fmt(wh / 1000, 2) + ' kWh' : fmt(wh) + ' Wh'; }
  function svg(w, h, body, label) {
    return '<svg class="il" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + label + '">' + body + '</svg>';
  }
  function t(x, y, s, cls, anchor) {
    return '<text x="' + x + '" y="' + y + '" class="' + (cls || 'il-txt') + '"' + (anchor ? ' text-anchor="' + anchor + '"' : '') + '>' + s + '</text>';
  }
  // Lebih dari batas: gambar sebagian, sisanya jadi teks "+n".
  var MAX_KOLOM = 6, MAX_BARIS = 4;

  /* ---------- Baterai: baris = jalur paralel, kolom = baterai seri ---------- */
  function baterai(b) {
    if (!b.unit) return '';
    var cols = Math.min(b.seri, MAX_KOLOM), rows = Math.min(b.paralel, MAX_BARIS);
    var BW = 40, BH = 56, GX = 22, GY = 18, X0 = 34, Y0 = 26;
    var blokW = cols * BW + (cols - 1) * GX, blokH = rows * BH + (rows - 1) * GY;
    var busL = X0 - 16, busR = X0 + blokW + 16;
    var W = Math.max(busR + 112, 300), H = Y0 + blokH + 30;
    var isi = Math.max(0.05, Math.min(1, b.dod / 100));
    var o = '';
    // bus bar paralel: kiri (−) dan kanan (+)
    o += '<path class="il-wire neg" d="M' + busL + ' ' + (Y0 + BH / 2) + 'V' + (Y0 + blokH - BH / 2) + '"/>';
    o += '<path class="il-wire pos" d="M' + busR + ' ' + (Y0 + BH / 2) + 'V' + (Y0 + blokH - BH / 2) + '"/>';
    for (var r = 0; r < rows; r++) {
      var y = Y0 + r * (BH + GY), cy = y + BH / 2;
      o += '<path class="il-wire neg" d="M' + busL + ' ' + cy + 'H' + X0 + '"/>';
      o += '<path class="il-wire pos" d="M' + (X0 + blokW) + ' ' + cy + 'H' + busR + '"/>';
      for (var c = 0; c < cols; c++) {
        var x = X0 + c * (BW + GX);
        if (c < cols - 1) o += '<path class="il-wire" d="M' + (x + BW) + ' ' + cy + 'H' + (x + BW + GX) + '"/>';
        var delay = ((r * cols + c) * 40) + 'ms';
        o += '<g class="il-batt">' +
          '<rect class="il-term" x="' + (x + 7) + '" y="' + (y - 5) + '" width="9" height="6" rx="1.5"/>' +
          '<rect class="il-term" x="' + (x + BW - 16) + '" y="' + (y - 5) + '" width="9" height="6" rx="1.5"/>' +
          '<rect class="il-body" x="' + x + '" y="' + y + '" width="' + BW + '" height="' + BH + '" rx="7"/>' +
          '<rect class="il-fill" style="animation-delay:' + delay + '" x="' + (x + 4) + '" y="' + (y + 4 + (BH - 8) * (1 - isi)) +
          '" width="' + (BW - 8) + '" height="' + ((BH - 8) * isi) + '" rx="4"/>' +
          t(x + BW / 2, y + 22, b.unitV + 'V', 'il-txt il-on', 'middle') +
          t(x + BW / 2, y + 35, fmt(b.unitAh), 'il-txt il-on il-sm', 'middle') +
          '</g>';
      }
    }
    if (b.seri > cols) o += t(X0 + blokW / 2, Y0 - 10, '+' + (b.seri - cols) + ' seri lagi', 'il-txt il-sm il-muted', 'middle');
    if (b.paralel > rows) o += t(X0 + blokW / 2, Y0 + blokH + 22, '+' + (b.paralel - rows) + ' jalur paralel lagi', 'il-txt il-sm il-muted', 'middle');
    o += t(busL - 4, Y0 + BH / 2 - 8, '−', 'il-txt il-b', 'end');
    o += t(busR + 4, Y0 + BH / 2 - 8, '+', 'il-txt il-b');
    // keluaran
    var my = Y0 + blokH / 2;
    o += t(busR + 16, my - 6, b.sysV + ' V', 'il-big');
    o += t(busR + 16, my + 12, fmt(b.terpasangAh) + ' Ah', 'il-txt il-b');
    o += t(busR + 16, my + 28, fmtWh(b.terpasangWh), 'il-txt il-sm il-muted');
    return svg(W, H, o, 'Susunan ' + b.unit + ' baterai: ' + b.seri + ' seri, ' + b.paralel + ' paralel') +
      '<div class="il-legend"><span><i class="k-fill"></i>Bisa dipakai ' + fmt(b.dod) + '% (DoD)</span>' +
      '<span><i class="k-seri"></i>' + b.seri + ' seri → ' + b.sysV + ' V</span>' +
      '<span><i class="k-par"></i>' + b.paralel + ' paralel → ' + fmt(b.terpasangAh) + ' Ah</span></div>';
  }

  /* ---------- Panel: matahari → susunan panel → SCC → baterai ---------- */
  function panel(p, sysV) {
    if (!p.jumlah) return '';
    var cols = Math.min(p.seri, MAX_KOLOM), rows = Math.min(p.paralel, MAX_BARIS);
    var PW = 34, PH = 48, GX = 8, GY = 12, X0 = 12, Y0 = 62;
    var blokW = cols * PW + (cols - 1) * GX, blokH = rows * PH + (rows - 1) * GY;
    var bus = X0 + blokW + 14, sccX = bus + 26, sccW = 54, sccH = 40;
    var my = Y0 + blokH / 2, battX = sccX + sccW + 26;
    var W = Math.max(battX + 44, 300), H = Math.max(Y0 + blokH + 30, my + 50);
    var o = '';
    // matahari + sinar jatuh ke panel
    o += '<g class="il-sun" transform="translate(30 28)"><g class="il-rays">';
    for (var i = 0; i < 8; i++) o += '<path d="M0 -24V-18" transform="rotate(' + (i * 45) + ')"/>';
    o += '</g><circle r="13"/></g>';
    for (var k = 0; k < Math.min(cols, 4); k++) {
      var tx = X0 + (k + 0.5) * (blokW / Math.min(cols, 4));
      o += '<path class="il-beam" d="M' + (44 + k * 6) + ' ' + (34 + k * 2) + 'L' + tx + ' ' + (Y0 - 6) + '"/>';
    }
    o += t(60, 24, fmt(p.psh, 1) + ' jam matahari/hari', 'il-txt il-sm il-muted');
    // panel
    for (var r = 0; r < rows; r++) {
      var y = Y0 + r * (PH + GY), cy = y + PH / 2;
      o += '<path class="il-wire pos" d="M' + (X0 + blokW) + ' ' + cy + 'H' + bus + '"/>';
      for (var c = 0; c < cols; c++) {
        var x = X0 + c * (PW + GX);
        if (c < cols - 1) o += '<path class="il-wire" d="M' + (x + PW) + ' ' + cy + 'H' + (x + PW + GX) + '"/>';
        o += '<g class="il-pv" style="animation-delay:' + ((r * cols + c) * 35) + 'ms">' +
          '<rect class="il-pv-body" x="' + x + '" y="' + y + '" width="' + PW + '" height="' + PH + '" rx="3"/>' +
          '<path class="il-pv-grid" d="M' + (x + PW / 2) + ' ' + (y + 2) + 'V' + (y + PH - 2) +
          'M' + (x + 2) + ' ' + (y + PH / 3) + 'H' + (x + PW - 2) + 'M' + (x + 2) + ' ' + (y + 2 * PH / 3) + 'H' + (x + PW - 2) + '"/>' +
          '<path class="il-pv-shine" d="M' + (x + 4) + ' ' + (y + PH - 6) + 'L' + (x + PW - 6) + ' ' + (y + 4) + '"/>' +
          '</g>';
      }
    }
    if (rows > 1) o += '<path class="il-wire pos" d="M' + bus + ' ' + (Y0 + PH / 2) + 'V' + (Y0 + blokH - PH / 2) + '"/>';
    if (p.seri > cols) o += t(X0 + blokW / 2, Y0 + blokH + 16, '+' + (p.seri - cols) + ' seri lagi', 'il-txt il-sm il-muted', 'middle');
    if (p.paralel > rows) o += t(X0 + blokW / 2, Y0 + blokH + (p.seri > cols ? 28 : 16), '+' + (p.paralel - rows) + ' baris paralel lagi', 'il-txt il-sm il-muted', 'middle');
    // aliran energi bus → SCC → baterai
    o += '<path class="il-flow" d="M' + bus + ' ' + my + 'H' + sccX + '"/>';
    o += '<path class="il-flow" d="M' + (sccX + sccW) + ' ' + my + 'H' + battX + '"/>';
    o += '<rect class="il-box" x="' + sccX + '" y="' + (my - sccH / 2) + '" width="' + sccW + '" height="' + sccH + '" rx="9"/>';
    o += t(sccX + sccW / 2, my - 2, 'SCC', 'il-txt il-b', 'middle');
    o += t(sccX + sccW / 2, my + 11, p.sccLabel + ' ' + fmt(p.ukuranSCC) + 'A', 'il-txt il-sm il-muted', 'middle');
    o += '<rect class="il-term" x="' + (battX + 6) + '" y="' + (my - 20) + '" width="8" height="5" rx="1.5"/>' +
      '<rect class="il-term" x="' + (battX + 22) + '" y="' + (my - 20) + '" width="8" height="5" rx="1.5"/>' +
      '<rect class="il-body" x="' + battX + '" y="' + (my - 16) + '" width="36" height="34" rx="6"/>' +
      '<rect class="il-fill" x="' + (battX + 4) + '" y="' + (my - 4) + '" width="28" height="18" rx="3"/>' +
      t(battX + 18, my + 32, sysV + ' V', 'il-txt il-sm il-muted', 'middle');
    return svg(W, H, o, p.jumlah + ' panel ' + p.wp + ' Wp, ' + p.seri + ' seri ' + p.paralel + ' paralel') +
      '<div class="il-legend"><span><i class="k-pv"></i>' + p.jumlah + ' × ' + fmt(p.wp) + ' Wp = ' + fmt(p.terpasangWp) + ' Wp</span>' +
      '<span><i class="k-seri"></i>' + p.seri + ' seri × ' + p.paralel + ' paralel</span>' +
      '<span><i class="k-flow"></i>±' + fmtWh(p.produksiWh) + ' / hari</span></div>';
  }

  /* ---------- Inverter: baterai → inverter → rumah, plus meteran beban ---------- */
  function inverter(v, puncakW) {
    var W = 340, o = '';
    // rantai alir
    o += '<path class="il-flow" d="M58 34H128"/><path class="il-flow ac" d="M212 34H272"/>';
    o += '<rect class="il-term" x="16" y="14" width="8" height="5" rx="1.5"/><rect class="il-term" x="32" y="14" width="8" height="5" rx="1.5"/>' +
      '<rect class="il-body" x="10" y="18" width="36" height="34" rx="6"/><rect class="il-fill" x="14" y="30" width="28" height="18" rx="3"/>';
    o += t(28, 68, v.inputV + ' V DC', 'il-txt il-sm il-muted', 'middle');
    o += '<rect class="il-box hi" x="128" y="10" width="84" height="48" rx="11"/>' +
      '<path class="il-sine" d="M140 34c5-12 10-12 15 0s10 12 15 0"/>';
    o += t(186, 30, fmt(v.ukuranW), 'il-txt il-b', 'start') + t(186, 43, 'W', 'il-txt il-sm il-muted', 'start');
    o += t(170, 72, 'Inverter', 'il-txt il-sm il-muted', 'middle');
    o += '<g class="il-house"><path d="M276 34l22-18 22 18v22h-44z"/><path class="il-door" d="M292 56V42h12v14"/></g>';
    o += t(298, 72, '220 V AC', 'il-txt il-sm il-muted', 'middle');
    // meteran: skala sampai kemampuan lonjakan inverter (2× nominal)
    var maks = Math.max(v.ukuranW * 2, v.lonjakanW, 1) * 1.05;
    var X0 = 12, BW = W - 24, Y = 112, sx = function (w) { return X0 + BW * Math.min(w, maks) / maks; };
    o += '<rect class="il-track" x="' + X0 + '" y="' + Y + '" width="' + BW + '" height="14" rx="7"/>';
    o += '<rect class="il-surge" x="' + sx(v.ukuranW) + '" y="' + Y + '" width="' + (sx(v.ukuranW * 2) - sx(v.ukuranW)) + '" height="14"/>';
    o += '<rect class="il-reserve" x="' + X0 + '" y="' + Y + '" width="' + (sx(v.kontinuW) - X0) + '" height="14" rx="7"/>';
    o += '<rect class="il-load" x="' + X0 + '" y="' + Y + '" width="' + Math.max(sx(puncakW) - X0, 0) + '" height="14" rx="7"/>';
    o += '<path class="il-cap" d="M' + sx(v.ukuranW) + ' ' + (Y - 8) + 'V' + (Y + 22) + '"/>';
    o += t(sx(v.ukuranW), Y - 12, 'kapasitas ' + fmt(v.ukuranW) + ' W', 'il-txt il-sm il-b', v.ukuranW / maks > 0.7 ? 'end' : 'middle');
    if (v.lonjakanW > puncakW) {
      var lx = sx(v.lonjakanW);
      o += '<path class="il-spike" d="M' + lx + ' ' + (Y + 18) + 'l-5 8h10z"/>';
      o += t(lx, Y + 40, 'start motor ' + fmt(v.lonjakanW) + ' W', 'il-txt il-sm', lx > W * 0.7 ? 'end' : 'middle');
    }
    var aman = puncakW <= v.ukuranW && v.lonjakanW <= v.ukuranW * 2;
    return svg(W, 160, o, 'Inverter ' + v.ukuranW + ' W untuk beban puncak ' + puncakW + ' W') +
      '<div class="il-legend"><span><i class="k-load"></i>Beban puncak ' + fmt(puncakW) + ' W</span>' +
      '<span><i class="k-reserve"></i>+ cadangan ' + fmt(v.kontinuW) + ' W</span>' +
      '<span><i class="k-surge"></i>Tahan lonjakan s.d. ' + fmt(v.ukuranW * 2) + ' W</span>' +
      '<span class="' + (aman ? 'ok' : 'no') + '">' + (aman ? 'Muat' : 'Tidak muat') + '</span></div>';
  }

  /* ---------- Topologi: Panel → SCC → Baterai → Inverter → Rumah (alur huruf S), tiap kotak bisa diketuk ---------- */
  // Proyeksi isometrik: x ke kanan-depan, y ke kiri-depan, z ke atas. (cx, cy) = titik lantai di tengah benda.
  var C30 = 0.866, S30 = 0.5;
  function f1(n) { return Math.round(n * 10) / 10; }
  function iso(cx, cy, x, y, z) { return f1(cx + (x - y) * C30) + ' ' + f1(cy + (x + y) * S30 - z); }
  function poly(cls, pts) { return '<path class="' + cls + '" d="M' + pts.join('L') + 'Z"/>'; }
  // balok w×d×h; z0 = tinggi alasnya. Hanya 3 muka yang terlihat: kiri-depan, kanan-depan, atas.
  function balok(cx, cy, w, d, h, cls, z0) {
    var a = w / 2, b = d / 2, z = z0 || 0;
    var P = function (px, py, pz) { return iso(cx, cy, px, py, z + pz); };
    return '<g class="' + cls + '">' +
      poly('f-l', [P(-a, b, 0), P(a, b, 0), P(a, b, h), P(-a, b, h)]) +
      poly('f-r', [P(a, b, 0), P(a, -b, 0), P(a, -b, h), P(a, b, h)]) +
      poly('f-t', [P(-a, -b, h), P(a, -b, h), P(a, b, h), P(-a, b, h)]) + '</g>';
  }
  // gambar 2D (u ke kanan, v ke bawah dari tepi atas) ditempel di muka kiri-depan / atas sebuah balok
  function mukaKiri(cx, cy, w, d, h, z0, isi) {
    var a = w / 2, b = d / 2;
    return '<g transform="matrix(' + C30 + ' ' + S30 + ' 0 1 ' + f1(cx + (-a - b) * C30) + ' ' + f1(cy + (-a + b) * S30 - (z0 || 0) - h) + ')">' + isi + '</g>';
  }
  function mukaAtas(cx, cy, w, d, h, z0, isi) {
    var a = w / 2, b = d / 2;
    return '<g transform="matrix(' + C30 + ' ' + S30 + ' ' + (-C30) + ' ' + S30 + ' ' + f1(cx + (-a + b) * C30) + ' ' + f1(cy + (-a - b) * S30 - (z0 || 0) - h) + ')">' + isi + '</g>';
  }
  function geser(cx, cy, px, py) { return [cx + (px - py) * C30, cy + (px + py) * S30]; }

  var BENDA = {
    panel: function (cx, cy) {
      var o = balok(cx, cy, 4, 4, 9, 'm-metal');
      o += balok(cx, cy, 48, 30, 3, 'm-pv', 9);
      var grid = '';
      for (var u = 12; u < 48; u += 12) grid += '<path d="M' + u + ' 0V30"/>';
      grid += '<path d="M0 15H48"/>';
      return o + mukaAtas(cx, cy, 48, 30, 3, 9, '<g class="pv-grid">' + grid + '</g><rect class="pv-glint" width="7" height="30"/>');
    },
    scc: function (cx, cy) {
      return balok(cx, cy, 22, 10, 30, 'm-dev') +
        mukaKiri(cx, cy, 22, 10, 30, 0, '<rect class="scr" x="4" y="5" width="14" height="8" rx="1"/><circle class="led" cx="6" cy="20" r="1.8"/><circle class="led2" cx="11" cy="20" r="1.8"/>');
    },
    baterai: function (cx, cy) {
      var o = balok(cx, cy, 38, 22, 22, 'm-bat');
      var bar = '';
      for (var i = 0; i < 4; i++) bar += '<rect class="chg" style="animation-delay:' + (i * 0.25) + 's" x="' + (5 + i * 7.5) + '" y="7" width="5.5" height="10" rx="1"/>';
      o += mukaKiri(cx, cy, 38, 22, 22, 0, bar);
      [-11, 11].forEach(function (px, k) {
        var c = geser(cx, cy, px, 0);
        o += balok(c[0], c[1], 4, 4, 3, k ? 'm-pos' : 'm-neg', 22);
      });
      return o;
    },
    inverter: function (cx, cy) {
      return balok(cx, cy, 28, 12, 34, 'm-dev') +
        mukaKiri(cx, cy, 28, 12, 34, 0, '<rect class="scr" x="4" y="5" width="20" height="10" rx="1"/>' +
          '<path class="sine" d="M6 10c2-5 3.5-5 5 0s3 5 5 0 3-5 5 0"/><circle class="led" cx="7" cy="25" r="1.8"/>');
    },
    rumah: function (cx, cy) {
      var w = 34, d = 26, h = 18, a = w / 2 + 2, b = d / 2 + 3, top = 30;
      var P = function (px, py, pz) { return iso(cx, cy, px, py, pz); };
      return balok(cx, cy, w, d, h, 'm-house') +
        mukaKiri(cx, cy, w, d, h, 0, '<rect class="win" x="5" y="5" width="8" height="7" rx="1"/><rect class="door" x="20" y="6" width="7" height="12" rx="1"/>') +
        '<g class="m-roof">' + poly('f-t', [P(-a, -b, h), P(a, -b, h), P(a, 0, top), P(-a, 0, top)]) +
        poly('f-r', [P(w / 2, d / 2, h), P(w / 2, -d / 2, h), P(w / 2, 0, top)]) +
        poly('f-l', [P(-a, b, h), P(a, b, h), P(a, 0, top), P(-a, 0, top)]) + '</g>';
    }
  };

  var NW = 150, NH = 134;
  function node(key, x, y, judul, nilai, sub, aksi, warn) {
    var W = NW, H = NH, cx = x + W / 2, cy = y + 58;
    var attr = aksi.charAt(0) === '#' ? 'data-go="' + aksi.slice(1) + '"' : 'data-open="' + aksi + '"';
    return '<g class="tp-node' + (warn ? ' warn' : '') + '" ' + attr + ' tabindex="0" role="button" aria-label="' + judul + ': ' + nilai + '. Ketuk untuk mengubah">' +
      '<rect class="tp-card" x="' + x + '" y="' + y + '" width="' + W + '" height="' + H + '" rx="16"/>' +
      '<ellipse class="iso-shadow" cx="' + cx + '" cy="' + (cy + 4) + '" rx="34" ry="11"/>' +
      '<g class="iso-obj">' + BENDA[key](cx, cy) + '</g>' +
      '<path class="tp-more" d="M' + (x + W - 18) + ' ' + (y + 15) + 'l4 4-4 4"/>' +
      t(x + 12, y + 94, judul, 'tp-title') +
      t(x + 12, y + 112, nilai, 'tp-val') +
      t(x + 12, y + 126, sub, 'tp-sub') +
      (warn ? '<circle class="tp-warn" cx="' + (x + W - 34) + '" cy="' + (y + 19) + '" r="6"/>' + t(x + W - 34, y + 22.5, '!', 'tp-warn-t', 'middle') : '') +
      '</g>';
  }
  function topologi(r) {
    var b = r.beban, bt = r.baterai, p = r.panel, v = r.inverter;
    var L = 8, R = 182, Y1 = 30, Y2 = Y1 + NH + 36, Y3 = Y2 + NH + 36;
    var o = '';
    o += t(L + 2, 18, fmt(p.psh, 1) + ' jam matahari/hari', 'il-txt il-sm il-muted');
    // aliran energi (DC oranye, AC hijau)
    var mid = function (y) { return y + NH / 2; };
    o += '<path class="il-flow" d="M' + (L + NW) + ' ' + mid(Y1) + 'H' + R + '"/>';
    o += '<path class="il-flow" d="M' + (R + NW / 2) + ' ' + (Y1 + NH) + 'V' + Y2 + '"/>';
    o += '<path class="il-flow" d="M' + R + ' ' + mid(Y2) + 'H' + (L + NW) + '"/>';
    o += '<path class="il-flow ac" d="M' + (L + NW / 2) + ' ' + (Y2 + NH) + 'V' + Y3 + '"/>';
    o += t(R + NW / 2 + 8, Y1 + NH + 22, bt.sysV + ' V', 'il-txt il-sm il-muted');
    o += t(L + NW / 2 + 8, Y2 + NH + 22, '220 V AC', 'il-txt il-sm il-muted');
    // seberapa besar kebutuhan dipenuhi surya
    var persen = b.harianWh > 0 ? Math.round(p.produksiWh / b.harianWh * 100) : 0;
    o += node('panel', L, Y1, 'Panel surya', p.jumlah + ' × ' + fmt(p.wp) + ' Wp',
      '±' + fmtWh(p.produksiWh) + '/hari (' + persen + '%)', 'panel', p.warnings.length);
    o += node('scc', R, Y1, 'Charge ctrl.', (p.jumlahSCC > 1 ? p.jumlahSCC + ' × ' : '') + p.sccLabel + ' ' + fmt(p.ukuranSCC) + ' A',
      'panel ' + p.seri + ' seri × ' + p.paralel + ' paralel', 'panel', 0);
    o += node('baterai', R, Y2, 'Baterai', bt.unit + ' × ' + bt.unitV + 'V ' + fmt(bt.unitAh) + 'Ah',
      r.isi && r.isi.jam > 0 ? 'penuh ±' + fmt(r.isi.jam, 1) + ' jam matahari' : bt.seri + ' seri × ' + bt.paralel + ' paralel', 'baterai', bt.warnings.length);
    o += node('inverter', L, Y2, 'Inverter', fmt(v.ukuranW) + ' W',
      v.inputV + ' V DC → 220 V AC', 'inverter', v.warnings.length);
    o += node('rumah', L, Y3, 'Rumah', fmtWh(b.harianWh) + '/hari',
      r.hemat ? 'hemat PLN ' + rpSingkat(r.hemat.hematBulan) + '/bln' : 'puncak ' + fmt(b.puncakW) + ' W', '#beban', r.warnings.length);
    var cx = R + NW / 2, cy = Y3 + NH / 2, rr = 34, keliling = 2 * Math.PI * rr;
    var isi = Math.min(persen, 100) / 100;
    o += '<g class="tp-ring"><circle class="tp-ring-bg" cx="' + cx + '" cy="' + cy + '" r="' + rr + '"/>' +
      '<circle class="tp-ring-fg" cx="' + cx + '" cy="' + cy + '" r="' + rr + '" stroke-dasharray="' + (keliling * isi).toFixed(1) + ' ' + keliling.toFixed(1) +
      '" transform="rotate(-90 ' + cx + ' ' + cy + ')"/>' +
      t(cx, cy + 2, persen + '%', 'il-big', 'middle') + t(cx, cy + 16, 'dari surya', 'il-txt il-sm il-muted', 'middle') + '</g>';
    return svg(340, Y3 + NH + 6, o, 'Topologi sistem tenaga surya');
  }

  /* ---------- Rupiah singkat untuk label topologi ---------- */
  function rpSingkat(n) {
    if (n >= 1e9) return 'Rp' + fmt(n / 1e9, 1) + ' M';
    if (n >= 1e6) return 'Rp' + fmt(n / 1e6, 1) + ' jt';
    if (n >= 1e3) return 'Rp' + fmt(n / 1e3) + ' rb';
    return 'Rp' + fmt(n);
  }
  /* ---------- Simulasi: kartu perangkat (panel → baterai → inverter → rumah), tiap kartu membuka panel isian ---------- */
  function simNodes(x, s) {
    var L = 8, R = 182, Y1 = 8, Y2 = Y1 + NH + 36, o = '';
    var mid = function (y) { return y + NH / 2; };
    o += '<path class="il-flow" d="M' + (L + NW) + ' ' + mid(Y1) + 'H' + R + '"/>';
    o += '<path class="il-flow" d="M' + (R + NW / 2) + ' ' + (Y1 + NH) + 'V' + Y2 + '"/>';
    o += '<path class="il-flow ac" d="M' + R + ' ' + mid(Y2) + 'H' + (L + NW) + '"/>';
    var isi = function (v) { return v ? v : 'Ketuk untuk isi'; };
    var tipe = (BATT[s.batTipe] || '');
    o += node('panel', L, Y1, 'Panel surya', isi(x.panelWp && (fmt(s.panelJumlah) + ' × ' + fmt(s.panelWp) + ' Wp')),
      x.panelWp ? '±' + fmtWh(x.produksiWh) + '/hari' : fmt(x.psh, 1) + ' jam matahari', 'sim-panel', 0);
    o += node('baterai', R, Y1, 'Baterai', isi(x.batWh && (fmt(s.batJumlah) + ' × ' + fmt(s.batV) + 'V ' + fmt(s.batAh) + 'Ah')),
      x.batWh ? tipe + ' ±' + fmtWh(x.pakaiWh) : tipe, 'sim-baterai', 0);
    o += node('inverter', R, Y2, 'Inverter', isi(x.inverterW && (fmt(x.inverterW) + ' W')),
      x.inverterW ? 'terpakai ' + fmt(x.inverterPersen) + '%' : 'DC → 220 V AC', 'sim-inverter', !x.inverterKuat);
    o += node('rumah', L, Y2, 'Beban rumah', isi(x.bebanKwh && (fmt(x.bebanKwh, 1) + ' kWh/hari')),
      x.siap ? (x.nonstop ? 'nyala terus 24 jam' : '±' + fmt(x.jamHarian, 1) + ' jam/hari') : 'pemakaian sehari', 'sim-beban', 0);
    return svg(340, Y2 + NH + 8, o, 'Perangkat panel surya Anda');
  }
  var BATT = { lifepo4: 'LiFePO4', agm: 'AGM', gel: 'Gel', flooded: 'Aki basah' };

  /* ---------- Simulasi: panel → baterai → rumah, dengan matahari/bulan. Bagian dinamis punya kelas ss-* ---------- */
  function simulasi() {
    var o = '<rect class="ss-sky" width="340" height="190" rx="12"/>' +
      '<g class="ss-stars"><circle cx="40" cy="30" r="1.2"/><circle cx="96" cy="18" r="1"/><circle cx="170" cy="36" r="1.3"/><circle cx="232" cy="22" r="1"/><circle cx="300" cy="40" r="1.2"/><circle cx="268" cy="62" r="1"/></g>' +
      '<g class="ss-moon"><circle cx="290" cy="34" r="11"/><circle class="ss-sky" cx="296" cy="30" r="10"/></g>' +
      '<g class="ss-sun"><circle r="13"/><circle class="ss-halo" r="20"/></g>' +
      '<rect class="ss-ground" x="0" y="150" width="340" height="40"/>' +
      // panel di tiang (benda bisa diketuk untuk mengubah)
      '<g class="ss-tap" data-open="sim-panel"><path class="ss-pole" d="M66 132v18M96 128v22"/>' +
      '<polygon class="ss-pv" points="28,126 112,112 126,132 42,146"/>' +
      '<path class="ss-pv-grid" d="M56,121.3 L70,141.3 M84,116.7 L98,136.7 M35,136 L119,122"/>' +
      '<polygon class="ss-pv-glow" points="28,126 112,112 126,132 42,146"/></g>' +
      // aliran
      '<path class="ss-flow ss-f1" d="M118 134 C136 136 140 142 150 142"/>' +
      '<path class="ss-flow ss-f2" d="M196 142 H244"/>' +
      // baterai
      '<g class="ss-tap" data-open="sim-baterai"><rect class="ss-bat" x="152" y="96" width="42" height="54" rx="6"/><rect class="ss-bat-top" x="164" y="91" width="18" height="6" rx="2"/>' +
      '<rect class="ss-fill" x="157" y="101" width="32" height="44" rx="3"/></g>' +
      // rumah
      '<g class="ss-tap" data-open="sim-beban"><polygon class="ss-roof" points="238,112 282,84 326,112"/>' +
      '<rect class="ss-wall" x="246" y="110" width="72" height="40"/>' +
      '<rect class="ss-win" x="256" y="118" width="16" height="14" rx="2"/><rect class="ss-win" x="292" y="118" width="16" height="14" rx="2"/>' +
      '<rect class="ss-door" x="276" y="126" width="12" height="24" rx="1.5"/></g>' +
      // label
      '<text class="ss-txt" x="77" y="170" text-anchor="middle" id="ss-pv-t"></text>' +
      '<text class="ss-txt" x="173" y="170" text-anchor="middle" id="ss-bat-t"></text>' +
      '<text class="ss-txt" x="282" y="170" text-anchor="middle" id="ss-rumah-t"></text>' +
      '<text class="ss-sub" x="77" y="183" text-anchor="middle" id="ss-pv-s"></text>' +
      '<text class="ss-sub" x="173" y="183" text-anchor="middle" id="ss-bat-s"></text>' +
      '<text class="ss-sub" x="282" y="183" text-anchor="middle" id="ss-rumah-s"></text>';
    return '<svg class="ss" viewBox="0 0 340 190" role="img" aria-label="Simulasi panel surya, baterai, dan rumah sepanjang hari">' + o + '</svg>';
  }

  /* ---------- Ikon alat listrik (ditebak dari nama, jadi alat isian manual pun dapat ikon) ---------- */
  var IKON_ALAT = {
    lampu: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2v.1h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
    kipas: '<circle cx="12" cy="9" r="1.6"/><path d="M12 7.4C11 4 13 2.6 14.8 3.6c1.6 1-.2 3.6-1.9 4.4M13.4 9.8c3.2 1 3.6 3.4 2.2 4.4-1.6 1.1-3.2-1.4-3.2-3.2M10.6 9.6c-2.4 2.3-4.8 1.6-5-.2-.3-1.9 2.6-2.4 4.2-1.4"/><path d="M12 10.6V20M8 20h8"/>',
    tv: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>',
    kulkas: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M6 9h12M9 5v2M9 12v3"/>',
    masak: '<path d="M4 11h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z"/><path d="M6 11a6 4 0 0 1 12 0M12 5v2"/>',
    dispenser: '<path d="M9 2h6v6H9z"/><rect x="6" y="8" width="12" height="14" rx="2"/><path d="M10 13h4M12 13v3"/>',
    pompa: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/><path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5"/>',
    cuci: '<rect x="4" y="2" width="16" height="20" rx="2"/><circle cx="12" cy="13" r="5"/><path d="M7 5h2M10 14.5c1-1 3-1 4 0"/>',
    setrika: '<path d="M3 18h16a2 2 0 0 0 2-2v-1a8 8 0 0 0-8-8H9"/><path d="M3 18l2-5h16"/>',
    ac: '<rect x="2" y="5" width="20" height="8" rx="2"/><path d="M6 10h12M8 16v3M12 16v4M16 16v3"/>',
    laptop: '<rect x="5" y="4" width="14" height="10" rx="1.5"/><path d="M2 18h20"/>',
    pc: '<rect x="2" y="4" width="14" height="10" rx="1.5"/><path d="M6 18h6M9 14v4"/><rect x="18" y="4" width="4" height="14" rx="1"/>',
    router: '<rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 13V9M17 13V9M7 16.5h.01M11 16.5h.01"/><path d="M9 6a4 4 0 0 1 6 0"/>',
    hp: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
    cctv: '<path d="M3 7l13 4-1.5 4L2 11z"/><path d="M16 11l4 1.3M14.5 15l-1 4H9"/>',
    microwave: '<rect x="2" y="5" width="20" height="14" rx="2"/><rect x="5" y="8" width="10" height="8" rx="1"/><path d="M18 9v.01M18 12v.01"/>',
    blender: '<path d="M7 3h10l-2 11H9z"/><path d="M8 14h8l1 7H7z"/>',
    colokan: '<path d="M9 2v5M15 2v5M6 7h12v4a6 6 0 0 1-12 0zM12 17v5"/>'
  };
  var TEBAK_IKON = [
    [/\btv\b|televisi/i, 'tv'], [/lampu|bohlam/i, 'lampu'], [/kipas/i, 'kipas'], [/kulkas|freezer|showcase/i, 'kulkas'],
    [/rice|magic|masak|cooker/i, 'masak'], [/dispenser/i, 'dispenser'], [/pompa|sanyo/i, 'pompa'], [/cuci/i, 'cuci'],
    [/setrika/i, 'setrika'], [/\bac\b|\bpk\b/i, 'ac'], [/laptop/i, 'laptop'], [/komputer|\bpc\b/i, 'pc'],
    [/router|wifi|modem/i, 'router'], [/charger|\bhp\b|ponsel/i, 'hp'], [/cctv|kamera|dvr/i, 'cctv'],
    [/microwave|oven/i, 'microwave'], [/blender|mixer/i, 'blender']
  ];
  function ikonAlat(nama) {
    var k = 'colokan';
    for (var i = 0; i < TEBAK_IKON.length; i++) if (TEBAK_IKON[i][0].test(nama || '')) { k = TEBAK_IKON[i][1]; break; }
    return '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">' + IKON_ALAT[k] + '</svg>';
  }

  var api = { baterai: baterai, panel: panel, inverter: inverter, topologi: topologi, simulasi: simulasi, simNodes: simNodes, ikonAlat: ikonAlat };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.SokaIlus = api;
})();
