/* SOKA — antarmuka aplikasi */
(function () {
  'use strict';

  var C = window.SokaCalc;
  var IL = window.SokaIlus;
  var CFG = window.SOKA_CONFIG || {};
  var KEY = 'soka:state:v1';
  var KEY_KAT = 'soka:katalog:v1';
  var PAGES = ['beban', 'sistem', 'simulasi', 'menu', 'tutorial', 'kalkulator', 'kamus', 'katalog'];
  var SUB_MENU = ['tutorial', 'kalkulator', 'kamus', 'katalog']; // halaman di bawah tab Menu
  var SHEETS = ['baterai', 'panel', 'inverter']; // dulu halaman sendiri, kini panel isian di halaman Sistem
  var kat = { data: null, status: 'idle', filter: 'Semua', cari: '' };

  var state = load();
  var hasil = null;

  /* ---------------- util ---------------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(n, d) {
    if (!isFinite(n)) return '–';
    return Number(n).toLocaleString('id-ID', { maximumFractionDigits: d == null ? 0 : d, minimumFractionDigits: 0 });
  }
  function fmtWh(wh) { return wh >= 1000 ? fmt(wh / 1000, 2) + ' kWh' : fmt(wh) + ' Wh'; }
  function rupiah(n) { return 'Rp' + fmt(Math.round(n)); }
  function getPath(o, p) { return p.split('.').reduce(function (a, k) { return a == null ? undefined : a[k]; }, o); }
  function setPath(o, p, v) {
    var ks = p.split('.'), t = o;
    for (var i = 0; i < ks.length - 1; i++) { if (t[ks[i]] == null) t[ks[i]] = {}; t = t[ks[i]]; }
    t[ks[ks.length - 1]] = v;
  }
  function stat(label, value, sub) {
    return '<div class="stat"><span>' + esc(label) + '</span><strong>' + value + '</strong>' +
      (sub ? '<small>' + sub + '</small>' : '') + '</div>';
  }
  function warns(list) {
    return (list || []).map(function (w) { return '<div class="warn">' + esc(w) + '</div>'; }).join('');
  }
  function toast(msg) {
    var t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }

  /* ---------------- penyimpanan ---------------- */
  // Pertama kali dibuka / mulai ulang: belum ada alat dan belum ada angka tagihan.
  function stateKosong() {
    var s = C.defaultState();
    s.items = [];
    s.tagihan.kwhBulan = null;
    return s;
  }
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var s = JSON.parse(raw), d = C.defaultState();
        // gabungkan dengan default agar aman saat versi data bertambah
        ['tagihan', 'sistem', 'baterai', 'panel', 'inverter', 'hemat', 'simulasi'].forEach(function (k) { s[k] = Object.assign({}, d[k], s[k] || {}); });
        if (!Array.isArray(s.items)) s.items = d.items;
        if (!s.mode) s.mode = 'rincian';
        // isian beban simulasi lama dalam watt → kWh/hari
        if (s.simulasi.bebanKwh == null && s.simulasi.bebanW) s.simulasi.bebanKwh = Math.round(s.simulasi.bebanW * 24 / 100) / 10;
        delete s.simulasi.bebanW;
        // sejak fitur kunci: data lama mulai dari kondisi terkunci sekali
        if (s.kunciV !== 1) { s.auto = true; s.kunciV = 1; }
        return s;
      }
    } catch (e) { /* abaikan */ }
    return stateKosong();
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* abaikan */ } }

  /* ---------------- binding form ---------------- */
  // Mode cek meteran: kWh dari meteran, daftar alat hanya untuk alat bermotor (daya kejut inverter).
  function modeMeter() { return state.mode === 'tagihan'; }
  function daftar() {
    if (!modeMeter()) return state.items;
    return state.tagihan.items || (state.tagihan.items = []);
  }
  function renderRail() {
    $('#preset-rail').innerHTML =
      '<button type="button" class="preset manual" id="btn-add-blank"><span class="preset-ico">+</span><b>Isi manual</b><small>' + (modeMeter() ? 'alat bermotor lain' : 'alat lain') + '</small></button>' +
      C.APPLIANCES.map(function (a, i) {
        if (modeMeter() && !a.motor) return '';
        return '<button type="button" class="preset" data-add="' + i + '">' + IL.ikonAlat(a.nama) +
          '<b>' + esc(a.nama) + '</b><small>' + a.watt + ' W</small></button>';
      }).join('');
    out('judulTambah', modeMeter() ? 'Tambah alat bermotor' : 'Tambah alat');
    out('judulDaftar', modeMeter() ? 'Alat bermotor' : 'Alat di rumah');
  }

  function fillStaticOptions() {
    renderRail();
    $('#sel-sim-tipe').innerHTML = $('#sel-tipe-baterai').innerHTML = Object.keys(C.BATTERY_TYPES).map(function (k) {
      return '<option value="' + k + '">' + esc(C.BATTERY_TYPES[k].label) + '</option>';
    }).join('');
    $$('[data-chips]').forEach(function (box) {
      box.innerHTML = box.dataset.values.split(',').map(function (v) {
        return '<button type="button" data-value="' + v + '">' + v + '</button>';
      }).join('');
    });
  }

  function fillUnitVoltage() {
    var t = C.BATTERY_TYPES[state.baterai.tipe] || C.BATTERY_TYPES.lifepo4;
    var sysV = state.sistem.voltase;
    var opsi = t.unitVoltages.filter(function (v) { return v <= sysV; });
    if (!opsi.length) opsi = [12];
    if (opsi.indexOf(Number(state.baterai.unitV)) < 0) state.baterai.unitV = opsi[opsi.length - 1];
    $('#sel-unitv').innerHTML = opsi.map(function (v) {
      var label = state.baterai.tipe === 'lifepo4' ? v + ' V (' + (v / 12 * 12.8).toFixed(1).replace('.', ',') + ' V nominal)' : v + ' V';
      return '<option value="' + v + '">' + label + '</option>';
    }).join('');
  }

  function syncInputs() {
    $$('[data-bind]').forEach(function (el) {
      if (el === document.activeElement) return;
      var v = getPath(state, el.dataset.bind);
      el.value = v == null ? '' : v;
    });
  }

  function syncToggles() {
    $$('[data-seg]').forEach(function (box) {
      var v = String(getPath(state, box.dataset.seg));
      $$('button', box).forEach(function (b) { b.classList.toggle('active', b.dataset.value === v); });
    });
    $$('[data-chips]').forEach(function (box) {
      var v = String(getPath(state, box.dataset.chips));
      $$('button', box).forEach(function (b) { b.classList.toggle('active', b.dataset.value === v); });
    });
    $$('[data-show]').forEach(function (el) {
      var p = el.dataset.show.split(':');
      el.hidden = String(getPath(state, p[0])) !== p[1];
    });
  }

  function readValue(el) {
    var isNum = el.type === 'number' || el.hasAttribute('data-num');
    if (!isNum) return el.value;
    if (el.value === '') return null;
    var n = parseFloat(String(el.value).replace(',', '.'));
    return isFinite(n) ? n : null;
  }

  /* ---------------- daftar alat ---------------- */
  // Bar porsi: 3 alat paling boros diberi oranye bertingkat, sisanya abu-abu. Satu warna aksen, bukan pelangi.
  var WARNA_PERINGKAT = ['var(--brand)', 'color-mix(in srgb, var(--brand) 55%, var(--surface))', 'color-mix(in srgb, var(--brand) 28%, var(--surface))'];
  var openId = null; // alat yang sedang dibuka untuk diedit
  var baruId = null; // alat yang baru ditambah (disorot sebentar)

  function renderItems() {
    var box = $('#item-list');
    if (!daftar().length) {
      box.innerHTML = '<div class="empty">' + (modeMeter() ? 'Belum ada alat bermotor. Ketuk alat di atas untuk menambah.' : 'Belum ada alat. Ketuk alat di atas untuk menambah.') + '</div>';
      return;
    }
    var meter = modeMeter();
    box.innerHTML = daftar().map(function (it, i) {
      var buka = it.id === openId;
      return '<div class="item' + (buka ? ' open' : '') + (it.id === baruId ? ' baru' : '') + '" data-id="' + esc(it.id) + '">' +
        '<div class="item-row" data-toggle role="button" tabindex="0" aria-expanded="' + buka + '">' +
        '<span class="item-ico">' + IL.ikonAlat(it.nama) + '</span>' +
        '<span class="item-txt"><b data-name>' + esc(it.nama) + '</b><small data-meta></small></span>' +
        '</div>' +
        '<div class="stepper"><button type="button" data-step="-1" aria-label="Kurangi ' + esc(it.nama) + '">−</button>' +
        '<span data-qty>' + esc(it.qty) + '</span>' +
        '<button type="button" data-step="1" aria-label="Tambah ' + esc(it.nama) + '">+</button></div>' +
        (buka ? '<div class="item-edit">' +
          '<div class="edit-grid"><label class="field"><span>Nama alat</span><input class="item-name" data-f="nama" value="' + esc(it.nama) + '"></label>' +
          '<label class="field"><span>Watt</span><input type="number" inputmode="decimal" min="0" data-f="watt" value="' + esc(it.watt) + '"></label>' +
          (meter ? '</div>' :
          '<label class="field"><span>Jam/hari</span><input type="number" inputmode="decimal" min="0" max="24" step="0.5" data-f="jam" value="' + esc(it.jam) + '"></label></div>' +
          '<label class="switch"><input type="checkbox" data-f="motor"' + (it.motor ? ' checked' : '') + '>' +
          '<span><b>Motor / kompresor</b><small>Kulkas, AC, pompa, kipas, mesin cuci: butuh daya kejut saat menyala.</small></span></label>') +
          '<button type="button" class="btn btn-danger-ghost" data-del>Hapus alat ini</button>' +
          '</div>' : '') +
        '</div>';
    }).join('');
  }

  function updateItemTotals() {
    var map = {};
    hasil.beban.rows.forEach(function (r) { map[r.id] = r; });
    var total = hasil.beban.harianWh || 0;
    if (modeMeter()) {
      var n = 0;
      $$('#item-list .item').forEach(function (el) {
        var it = daftar().filter(function (x) { return x.id === el.dataset.id; })[0];
        if (!it) return;
        n += Number(it.qty) || 0;
        $('[data-meta]', el).innerHTML = fmt(Number(it.watt) || 0) + ' W · kejut ±' + fmt((Number(it.watt) || 0) * 3) + ' W';
        $('[data-qty]', el).textContent = fmt(Number(it.qty) || 0);
        $('[data-name]', el).textContent = it.nama;
      });
      out('jumlahAlat', daftar().length ? n + ' unit · kejut ' + fmt(hasil.beban.lonjakanW) + ' W' : '');
      return;
    }
    $$('#item-list .item').forEach(function (el) {
      var r = map[el.dataset.id];
      if (!r) return;
      var pct = total > 0 ? Math.round(r.wh / total * 100) : 0;
      $('[data-meta]', el).innerHTML = '<b>' + fmtWh(r.wh) + '</b> <i class="pct">' + pct + '%</i> · ' + fmt(r.watt) + ' W · ' + fmt(r.jam, 1) + ' jam';
      $('[data-qty]', el).textContent = fmt(r.qty);
      $('[data-name]', el).textContent = r.nama;
    });
    out('jumlahAlat', state.items.length ? state.items.length + ' jenis · ' + fmt(hasil.beban.rows.reduce(function (n, r) { return n + r.qty; }, 0)) + ' unit' : '');
  }

  /* ---------------- render hasil ---------------- */
  function renderBeban(r) {
    var b = r.beban;
    var html = '<div class="result-card compact"><h2>Kebutuhan listrik harian</h2>' +
      '<div class="hero"><strong>' + fmtWh(b.harianWh) + '</strong><span>per hari</span></div>' +
      '<div class="stats">' +
      stat('Per bulan', fmt(b.bulananKwh, 1) + ' kWh') +
      stat('Puncak', fmt(b.puncakW) + ' W', 'semua nyala') +
      stat('Lonjakan', fmt(b.lonjakanW) + ' W', b.motorW ? 'start motor' : 'tanpa motor') +
      '</div>' + porsiAlat(b) + '</div>';
    html += warns(r.warnings);
    out('beban', html);
    var c = b.cek;
    out('cekMeter', !c ? '' : c.salah
      ? '<div class="warn">Sisa token akhir harus lebih kecil dari token awal. Jangan isi token di tengah pencatatan.</div>'
      : '<p class="isi-info">Terpakai ' + fmt(c.selisihKwh, 2) + ' kWh dalam ' + fmt(c.jam, 1) + ' jam, jadi ±' + fmt(c.harianKwh, 2) + ' kWh per hari.</p>');
  }

  // Bar bertumpuk: berapa persen energi harian dipakai tiap alat, plus 3 alat paling boros.
  function porsiAlat(b) {
    if (b.mode !== 'rincian' || !(b.harianWh > 0)) return '';
    var rows = b.rows.filter(function (r) { return r.wh > 0; })
      .sort(function (a, c) { return c.wh - a.wh; })
      .map(function (r, i) { return { r: r, c: WARNA_PERINGKAT[i] || 'var(--line-strong)' }; });
    var bar = rows.map(function (x) {
      return '<i style="width:' + (x.r.wh / b.harianWh * 100).toFixed(2) + '%;background:' + x.c + '" title="' + esc(x.r.nama) + '"></i>';
    }).join('');
    var top = rows.slice(0, 3).map(function (x) {
      return '<span><i style="background:' + x.c + '"></i>' + esc(x.r.nama) + ' <b>' + Math.round(x.r.wh / b.harianWh * 100) + '%</b></span>';
    }).join('');
    return '<div class="share"><div class="share-bar">' + bar + '</div><div class="share-top"><small>Paling boros</small>' + top + '</div></div>';
  }

  function renderBaterai(r) {
    var b = r.baterai;
    var html = '<div class="result-card"><h2>Bank baterai ' + b.sysV + ' V</h2>' +
      '<div class="hero"><strong>' + b.unit + ' unit</strong><span>' + esc(b.label) + ' ' + b.unitV + ' V ' + fmt(b.unitAh) + ' Ah</span></div>' +
      '<div class="stats">' +
      stat('Kapasitas minimum', fmt(b.ah) + ' Ah', '@ ' + b.sysV + ' V') +
      stat('Terpasang', fmt(b.terpasangAh) + ' Ah', fmtWh(b.terpasangWh)) +
      stat('Energi bisa dipakai', fmtWh(b.bisaDipakaiWh), 'DoD ' + fmt(b.dod) + '%') +
      stat('Rangkaian', b.seri + ' seri × ' + b.paralel + ' paralel') +
      stat('Tahan ±', fmt(b.otonomiJam, 1) + ' jam', 'dengan beban rata-rata') +
      stat('Arus cas maks.', fmt(b.arusCasMaks) + ' A') +
      '</div></div>';
    html += warns(b.warnings);
    out('baterai', html);
    out('ilus-baterai', IL.baterai(b) || '<p class="empty">Tambahkan beban dulu untuk melihat susunan baterai.</p>');
    out('dod', null, 'Otomatis: ' + C.BATTERY_TYPES[b.tipe].dod + '%');
    out('isiBaterai', r.isi.jam > 0 ? 'Terisi penuh dari kosong dalam ' + teksIsi(r.isi) + ' oleh panel ' + r.panel.jumlah + ' × ' + fmt(r.panel.wp) + ' Wp (tanpa beban siang).' : '');
    out('saranV', 'Saran untuk beban Anda: <b>' + r.saranVoltase + ' V</b>' +
      (r.saranVoltase !== Number(state.sistem.voltase) ? '. Tegangan pilihan Anda berbeda.' : '.'));
  }

  function renderPanel(r) {
    var p = r.panel;
    out('jumlahPanel', null, 'Otomatis: ' + p.jumlahOtomatis + ' lembar');
    var html = '<div class="result-card"><h2>Panel surya</h2>' +
      '<div class="hero"><strong>' + fmt(p.jumlah) + ' pcs</strong><span>panel ' + fmt(p.wp) + ' Wp</span></div>' +
      '<div class="stats">' +
      stat('Kebutuhan minimum', fmt(p.wpDibutuhkan) + ' Wp') +
      stat('Total terpasang', fmt(p.terpasangWp) + ' Wp') +
      stat('Produksi / hari ±', fmtWh(p.produksiWh), 'PSH ' + fmt(p.psh, 1) + ' jam') +
      stat('Rangkaian', p.seri + ' seri × ' + p.paralel + ' paralel', 'Voc ' + fmt(p.vocString, 1) + ' V') +
      stat('SCC ' + p.sccLabel, (p.jumlahSCC > 1 ? p.jumlahSCC + ' × ' : '') + fmt(p.ukuranSCC) + ' A', 'arus ±' + fmt(p.arusSCC) + ' A') +
      stat('Luas atap ±', fmt(p.luasM2, 1) + ' m²') +
      '</div></div>';
    var opsi = [50, 100, 200, 550].filter(function (w) { return w !== p.wp; }).map(function (w) {
      var t = JSON.parse(JSON.stringify(state)); t.panel.wp = w; t.panel.vmp = null; t.panel.voc = null;
      var x = C.compute(t).panel;
      return '<b>' + x.jumlah + ' × ' + w + ' Wp</b>';
    });
    html += warns(p.warnings);
    if (p.jumlah) html += '<div class="tip">Perbandingan: ' + opsi.join(' · ') + '</div>';
    out('panel', html);
    out('ilus-panel', IL.panel(p, r.baterai.sysV) || '<p class="empty">Tambahkan beban dulu untuk melihat susunan panel.</p>');
    out('vmp', null, 'Otomatis: ' + C.panelSpec(p.wp).vmp + ' V');
    out('voc', null, 'Otomatis: ' + C.panelSpec(p.wp).voc + ' V');
  }

  function renderInverter(r) {
    var v = r.inverter;
    var html = '<div class="result-card"><h2>Inverter</h2>' +
      '<div class="hero"><strong>' + fmt(v.ukuranW) + ' W</strong><span>pure sine wave · input ' + v.inputV + ' V DC</span></div>' +
      '<div class="stats">' +
      stat('Beban puncak', fmt(r.beban.puncakW) + ' W') +
      stat('+ cadangan', fmt(v.kontinuW) + ' W') +
      stat('Lonjakan start', fmt(v.lonjakanW) + ' W', 'inverter tahan ±' + fmt(v.ukuranW * 2) + ' W') +
      stat('Arus DC maks.', fmt(v.arusDC) + ' A') +
      stat('Sekring / MCB DC', fmt(v.sekringA) + ' A', 'baterai → inverter') +
      stat('Output', '220 V AC') +
      '</div></div>';
    html += warns(v.warnings);
    html += '<div class="tip">Alternatif praktis: <b>inverter hybrid ' + fmt(v.ukuranW) + ' W ' + v.inputV +
      ' V</b> yang sudah termasuk SCC MPPT, cocok bila arus SCC-nya ≥ ' + fmt(r.panel.ukuranSCC) + ' A.</div>';
    out('inverter', html);
    out('ilus-inverter', IL.inverter(v, r.beban.puncakW));
  }

  // Adegan simulasi: hasil terakhir & jam yang sedang dilihat
  var sim = null, simJam = 0, simPutar = null; // simJam = urutan di perJam (0 = pukul 18.00)

  function pasangJam(i) {
    simJam = i;
    var svg = $('.ss'), d = sim && sim.perJam[i];
    if (!svg || !d) return;
    var h = d.jam;
    var t = h + 0.5, siang = t > 6 && t < 18;
    // matahari menyusuri busur 06.00-18.00
    var u = Math.min(1, Math.max(0, (t - 6) / 12));
    $('.ss-sun', svg).setAttribute('transform', 'translate(' + (24 + u * 292).toFixed(1) + ' ' + (104 - Math.sin(u * Math.PI) * 80).toFixed(1) + ')');
    var pct = Math.max(0, Math.min(100, d.baterai));
    var fill = $('.ss-fill', svg);
    fill.style.transform = 'scaleY(' + (pct / 100).toFixed(3) + ')';
    fill.setAttribute('class', 'ss-fill' + (pct < 20 ? ' kosong' : pct < 50 ? ' sedang' : ''));
    svg.setAttribute('class', 'ss' + (siang ? '' : ' malam') + (d.panelW > 0 ? ' cas' : '') + (d.nyala > 0.5 ? ' nyala' : ' padam'));
    $('.ss-pv-glow', svg).style.opacity = sim.panelWp ? (d.panelW / (sim.panelWp * 0.76) * 0.55).toFixed(2) : 0;
    $('#ss-pv-t').textContent = fmt(d.panelW) + ' W';
    $('#ss-bat-t').textContent = fmt(pct) + '%';
    $('#ss-rumah-t').textContent = d.nyala >= 0.99 ? 'Menyala' : d.nyala > 0 ? 'Sebagian' : 'Padam';
    $('#ss-pv-s').textContent = sim.jamIsiPenuh > 0 ? 'cas penuh ±' + fmt(sim.jamIsiPenuh, 1) + ' jam' : 'belum diisi';
    $('#ss-bat-s').textContent = sim.jamBaterai > 0 ? 'kuat ±' + fmt(sim.jamBaterai, 1) + ' jam' : 'belum diisi';
    $('#ss-rumah-s').textContent = fmt(sim.bebanKwh, 1) + ' kWh/hari';
    var jamTxt = (h < 10 ? '0' : '') + h + '.00';
    $('#sim-baca').innerHTML = '<b>' + jamTxt + '</b> · panel ' + fmt(d.panelW) + ' W · baterai ' + fmt(pct) + '% · ' +
      (d.nyala >= 0.99 ? 'beban menyala' : d.nyala > 0 ? 'menyala ±' + fmt(d.nyala * 60) + ' menit lalu padam' :
        '<span class="padam-t">padam, ' + (d.panelW > 0 ? 'baterai dicas dulu sampai 20%' : 'baterai habis') + '</span>');
    $('#sim-jam').value = i;
    $$('.sim-bar').forEach(function (b) { b.classList.toggle('aktif', Number(b.dataset.jam) === i); });
  }

  function hentikanPutar() {
    if (simPutar) { clearInterval(simPutar); simPutar = null; }
    $('#btn-sim-play').textContent = 'Putar sehari';
  }
  function putarSehari() {
    if (simPutar) { hentikanPutar(); return; }
    var h = simJam >= 23 ? 0 : simJam;
    pasangJam(h);
    $('#btn-sim-play').textContent = 'Jeda';
    simPutar = setInterval(function () {
      if (simJam >= 23 || location.hash !== '#simulasi') { hentikanPutar(); return; }
      pasangJam(simJam + 1);
    }, 450);
  }

  function renderSimulasi() {
    var x = C.simulasi(state.simulasi);
    sim = x;
    var kwhBeban = Math.round((hasil && hasil.beban.harianWh || 0) / 100) / 10;
    out('simDariBeban', kwhBeban > 0 ? '<button type="button" class="btn btn-ghost btn-block" id="btn-sim-dari-beban" data-kwh="' + kwhBeban + '">Pakai ' + fmt(kwhBeban, 1) + ' kWh dari halaman Beban</button>' : '');
    $('#sim-scene').hidden = !x.siap;
    out('simNodes', IL.simNodes(x, state.simulasi));
    if (x.siap) {
      out('simScene', IL.simulasi());
      out('simChart', x.perJam.map(function (d, i) {
        return '<button type="button" class="sim-bar' + (d.nyala < 0.99 ? ' off' : '') + '" data-jam="' + i + '" style="--p:' + Math.max(3, d.baterai).toFixed(1) + '" aria-label="Jam ' + d.jam + ', baterai ' + fmt(d.baterai) + '%"><i></i></button>';
      }).join(''));
      pasangJam(simJam);
    }
    if (!x.siap) {
      out('simulasi', '<div class="card offline-box">Ketuk gambar panel, baterai, inverter, dan rumah di bawah untuk mengisi perangkat Anda.</div>');
      return;
    }
    var html = '<div class="result-card"><h2>Kuat menyala</h2>' +
      '<div class="hero"><strong>' + (!x.inverterKuat ? 'Tidak menyala' : x.nonstop ? 'Terus 24 jam' : '±' + fmt(x.jamHarian, 1) + ' jam') + '</strong><span>' + (x.inverterKuat ? 'per hari untuk pemakaian ' + fmt(x.bebanKwh, 1) + ' kWh/hari, baterai diisi panel tiap hari' : 'pemakaian rata-rata ±' + fmt(x.bebanW) + ' W melebihi inverter ' + fmt(x.inverterW) + ' W') + '</span></div>' +
      '<div class="stats">' +
      stat('Baterai saja', '±' + fmt(x.jamBaterai, 1) + ' jam', 'malam / mendung') +
      stat('Produksi panel', fmtWh(x.produksiWh), 'per hari') +
      stat('Isi baterai', x.jamIsiPenuh > 0 ? '±' + fmt(x.jamIsiPenuh, 1) + ' jam' : '-', 'terik, dari kosong') +
      stat('Inverter', x.inverterW > 0 ? fmt(x.inverterPersen) + '%' : '-', x.inverterW > 0 ? 'dari ' + fmt(x.inverterW) + ' W' : 'belum diisi') +
      '</div></div>';
    var w = [];
    if (!x.inverterKuat) w.push('Pemakaian ' + fmt(x.bebanKwh, 1) + ' kWh/hari berarti rata-rata ±' + fmt(x.bebanW) + ' W, melebihi inverter ' + fmt(x.inverterW) + ' W. Inverter akan mati atau rusak. Kurangi beban atau ganti inverter yang lebih besar.');
    else if (x.inverterPersen > 80) w.push('Inverter terpakai ' + fmt(x.inverterPersen) + '%. Sisakan ruang untuk daya kejut alat bermotor.');
    if (x.panelWp > 0 && !x.nonstop && x.jamIsiPenuh > x.psh) w.push('Panel butuh ±' + fmt(x.jamIsiPenuh, 1) + ' jam terik untuk mengisi baterai dari kosong, lebih lama dari ' + fmt(x.psh) + ' jam matahari sehari. Tambah panel supaya baterai bisa penuh tiap hari.');
    out('simulasi', html + warns(w));
  }


  function ringkasanBaris(r) {
    var b = r.beban, bt = r.baterai, p = r.panel, v = r.inverter;
    return [
      ['Beban listrik', [
        ['Kebutuhan harian', fmtWh(b.harianWh)],
        ['Per bulan', fmt(b.bulananKwh, 1) + ' kWh'],
        ['Beban puncak', fmt(b.puncakW) + ' W']]],
      ['Baterai', [
        ['Tegangan sistem', bt.sysV + ' V'],
        ['Jenis', bt.label],
        ['Jumlah', bt.unit + ' × ' + bt.unitV + ' V ' + fmt(bt.unitAh) + ' Ah'],
        ['Rangkaian', bt.seri + 'S × ' + bt.paralel + 'P = ' + fmt(bt.terpasangAh) + ' Ah']]],
      ['Panel surya', [
        ['Jumlah panel', p.jumlah + ' × ' + fmt(p.wp) + ' Wp'],
        ['Total', fmt(p.terpasangWp) + ' Wp'],
        ['Rangkaian', p.seri + 'S × ' + p.paralel + 'P'],
        ['Charge controller', (p.jumlahSCC > 1 ? p.jumlahSCC + ' × ' : '') + p.sccLabel + ' ' + p.ukuranSCC + ' A']]],
      ['Inverter', [
        ['Kapasitas', fmt(v.ukuranW) + ' W pure sine'],
        ['Input', v.inputV + ' V DC'],
        ['Sekring DC', v.sekringA + ' A']]],
      ['Hemat', [
        ['Tagihan berkurang', rupiah(r.hemat.hematBulan) + '/bulan'],
        ['Balik modal', r.hemat.balikTahun != null ? fmt(r.hemat.balikTahun, 1) + ' tahun' : (r.hemat.biaya > 0 ? '> ' + r.hemat.horizon + ' tahun' : '–')]]]
    ];
  }

  function renderRingkasan(r) {
    var rows = ringkasanBaris(r);
    var html = '<div class="card"><table class="summary">' + rows.map(function (g) {
      return '<tr><th colspan="2">' + esc(g[0]) + '</th></tr>' + g[1].map(function (x) {
        return '<tr><td>' + esc(x[0]) + '</td><td>' + esc(x[1]) + '</td></tr>';
      }).join('');
    }).join('') + '</table></div>';
    var semua = [].concat(r.warnings, r.baterai.warnings, r.panel.warnings, r.inverter.warnings);
    html += warns(semua);
    out('ringkasan', html);
    out('rap', dokumenRAP(r, semua));
  }

  // Dokumen RAP untuk dicetak (hanya tampil saat print). Kolom harga sengaja kosong: diisi tangan / oleh toko.
  function dokumenRAP(r, catatan) {
    var b = r.beban, bt = r.baterai, p = r.panel, v = r.inverter, h = r.hemat;
    var tgl = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    var titik = '<span class="rap-isi"></span>';
    var baris = function (cells) { return '<tr>' + cells.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>'; };

    var dasar = [
      ['Kebutuhan energi harian', fmtWh(b.harianWh) + ' (' + fmt(b.bulananKwh, 1) + ' kWh/bulan)'],
      ['Beban puncak / lonjakan start', fmt(b.puncakW) + ' W / ' + fmt(b.lonjakanW) + ' W'],
      ['Tegangan sistem DC', bt.sysV + ' V'],
      ['Rata-rata jam matahari', fmt(p.psh, 1) + ' jam/hari'],
      ['Porsi kebutuhan dari surya', fmt(p.cakupan) + '%'],
      ['Cadangan baterai', fmt(bt.hari, 1) + ' hari (DoD ' + fmt(bt.dod) + '%)'],
      ['Perkiraan produksi panel', '±' + fmtWh(p.produksiWh) + '/hari'],
      ['Perkiraan tagihan PLN berkurang', rupiah(h.hematBulan) + '/bulan']
    ];

    var beban = b.mode === 'rincian'
      ? b.rows.map(function (x, i) {
          return '<tr><td class="c">' + (i + 1) + '</td><td>' + esc(x.nama) + '</td><td class="c">' + fmt(x.qty) + '</td><td class="n">' +
            fmt(x.watt) + '</td><td class="n">' + fmt(x.jam, 1) + '</td><td class="n">' + fmt(x.wh) + '</td></tr>';
        }).join('') +
        '<tr class="rap-sum"><td colspan="5">Jumlah energi per hari</td><td class="n">' + fmt(b.harianWh) + '</td></tr>'
      : '<tr><td class="c">1</td><td colspan="4">Dari cek meteran PLN (' + fmt(b.bulananKwh, 1) + ' kWh/bulan)</td><td class="n">' + fmt(b.harianWh) + '</td></tr>';

    var sccN = p.jumlahSCC || 1;
    var material = [
      ['Panel surya', fmt(p.wp) + ' Wp, total ' + fmt(p.terpasangWp) + ' Wp, rangkaian ' + p.seri + ' seri × ' + p.paralel + ' paralel', p.jumlah, 'lembar'],
      ['Solar charge controller', p.sccLabel + ' ' + fmt(p.ukuranSCC) + ' A, ' + bt.sysV + ' V, Voc rangkaian panel ' + fmt(p.vocString, 1) + ' V', sccN, 'unit'],
      ['Baterai', bt.label + ' ' + bt.unitV + ' V ' + fmt(bt.unitAh) + ' Ah, rangkaian ' + bt.seri + ' seri × ' + bt.paralel + ' paralel (' + fmt(bt.terpasangAh) + ' Ah @ ' + bt.sysV + ' V)', bt.unit, 'unit'],
      ['Inverter', 'Pure sine wave ' + fmt(v.ukuranW) + ' W, input ' + v.inputV + ' V DC, output 220 V AC, tahan lonjakan ≥ ' + fmt(v.lonjakanW) + ' W', 1, 'unit'],
      ['Sekring / MCB DC', fmt(v.sekringA) + ' A, antara baterai dan inverter', 1, 'unit'],
      ['Rangka dudukan panel', 'Untuk ' + p.jumlah + ' lembar panel', 1, 'set'],
      ['Kabel DC, konektor MC4, skun, dan aksesori', 'Ukuran kabel sesuai arus dan panjang jalur di lapangan', 1, 'lot'],
      ['Jasa pemasangan dan pengujian', 'Termasuk pengetesan sistem', 1, 'ls']
    ].map(function (m, i) {
      return '<tr><td class="c">' + (i + 1) + '</td><td><b>' + m[0] + '</b><small>' + esc(m[1]) + '</small></td><td class="c">' + fmt(m[2]) + '</td><td class="c">' + m[3] +
        '</td><td class="n rap-harga"></td><td class="n rap-harga"></td></tr>';
    }).join('');

    return '<header class="rap-kop"><div><strong>RENCANA ANGGARAN PELAKSANAAN</strong>' +
        '<span>Pemasangan Pembangkit Listrik Tenaga Surya (PLTS) dengan Baterai</span></div></header>' +
      '<table class="rap-meta">' +
        baris(['Pekerjaan', ':', 'Pemasangan PLTS rumah tinggal']) +
        baris(['Pemilik', ':', titik]) +
        baris(['Lokasi', ':', titik]) +
        baris(['Tanggal', ':', tgl]) +
      '</table>' +

      '<h3>A. Dasar perhitungan</h3><table class="rap-tbl rap-kv">' +
        dasar.map(function (d) { return '<tr><td>' + d[0] + '</td><td>' + esc(d[1]) + '</td></tr>'; }).join('') + '</table>' +

      '<h3>B. Rincian beban listrik</h3><table class="rap-tbl">' +
        '<thead><tr><th class="c">No</th><th>Nama alat</th><th class="c">Jml</th><th class="n">Daya (W)</th><th class="n">Jam/hari</th><th class="n">Energi (Wh)</th></tr></thead>' +
        '<tbody>' + beban + '</tbody></table>' +

      '<h3>C. Rincian anggaran</h3><table class="rap-tbl rap-biaya">' +
        '<thead><tr><th class="c">No</th><th>Uraian dan spesifikasi</th><th class="c">Vol</th><th class="c">Sat</th><th class="n">Harga satuan (Rp)</th><th class="n">Jumlah (Rp)</th></tr></thead>' +
        '<tbody>' + material + '</tbody>' +
        '<tfoot><tr><td colspan="5">Jumlah total</td><td class="rap-harga"></td></tr>' +
        '<tr><td colspan="6" class="rap-terbilang">Terbilang: </td></tr></tfoot></table>' +

      '<h3>D. Catatan</h3><ol class="rap-catatan">' +
        catatan.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') +
        '<li>Angka di atas adalah perkiraan perencanaan. Ukuran kabel, proteksi, dan pembumian ditentukan teknisi saat survei lokasi.</li>' +
        '<li>Harga mengikuti penawaran toko/penyedia pada saat pembelian.</li></ol>' +

      '<div class="rap-ttd"><div><span>Disetujui oleh,</span><span>Pemilik</span><i></i><span>(' + titik + ')</span></div>' +
        '<div><span>' + titik + ', ' + tgl + '</span><span>Perencana / teknisi</span><i></i><span>(' + titik + ')</span></div></div>' +
      '<footer class="rap-kaki">Dihitung dengan SoKa (Solar Kalkulator MRK).</footer>';
  }

  function ringkasanTeks() {
    var lines = ['Rencana PLTS (SoKa)', ''];
    ringkasanBaris(hasil).forEach(function (g) {
      lines.push('▸ ' + g[0]);
      g[1].forEach(function (x) { lines.push('  ' + x[0] + ': ' + x[1]); });
    });
    lines.push('', 'Perkiraan untuk perencanaan, cek ulang dengan teknisi.');
    return lines.join('\n');
  }

  function out(name, html, placeholder) {
    $$('[data-out="' + name + '"]').forEach(function (el) {
      if (html != null && el._html !== html) { el.innerHTML = html; el._html = html; }
    });
    if (placeholder != null) {
      $$('[data-placeholder-out="' + name + '"]').forEach(function (el) { el.placeholder = placeholder; });
    }
  }

  /* ---------------- katalog (online) ---------------- */
  function loadKatalog(force) {
    if (kat.status === 'loading') return;
    if (kat.data && !force) { renderKatalog(); return; }
    kat.status = 'loading';
    renderKatalog();
    var urls = [CFG.KATALOG_URL, CFG.KATALOG_LOKAL].filter(Boolean);
    var bust = force ? '?t=' + Date.now() : '';
    fetchJsonList(urls, 0, bust, function (d) { return d && Array.isArray(d.produk); }).then(function (d) {
      kat.data = d; kat.status = 'ok';
      try { localStorage.setItem(KEY_KAT, JSON.stringify({ waktu: Date.now(), data: d })); } catch (e) { /* abaikan */ }
      renderKatalog();
    }).catch(function () {
      try {
        var c = JSON.parse(localStorage.getItem(KEY_KAT));
        if (c && c.data) { kat.data = c.data; kat.data._cacheWaktu = c.waktu; kat.status = 'cache'; renderKatalog(); return; }
      } catch (e) { /* abaikan */ }
      kat.status = 'error'; renderKatalog();
    });
  }

  function fetchJsonList(urls, i, bust, valid) {
    if (i >= urls.length) return Promise.reject(new Error('gagal'));
    return fetch(urls[i] + (i === 0 ? bust : ''), { cache: 'no-store' }).then(function (res) {
      if (!res.ok) throw new Error(res.status);
      return res.json();
    }).then(function (d) {
      if (!valid(d)) throw new Error('format');
      return d;
    }).catch(function () { return fetchJsonList(urls, i + 1, bust, valid); });
  }

  function renderKatalog() {
    if (kat.status === 'loading' && !kat.data) {
      out('katalog', '<div class="card offline-box">Memuat katalog…</div>');
      return;
    }
    if (!kat.data) {
      out('katalog', '<div class="card offline-box">' +
        '<svg viewBox="0 0 24 24"><path d="M2 8.5a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0"/><circle cx="12" cy="19" r="1"/><path d="M3 3l18 18"/></svg>' +
        '<h2>Perlu koneksi internet</h2><p class="lead">Katalog dan gambar produk diambil secara online.</p></div>');
      return;
    }
    var d = kat.data;
    var produk = d.produk || [];
    // hanya tampilkan kategori yang ada isinya
    var kategori = (d.kategori || []).filter(function (k) {
      return produk.some(function (p) { return p.kategori === k; });
    });
    produk.forEach(function (p) { if (p.kategori && kategori.indexOf(p.kategori) < 0) kategori.push(p.kategori); });
    if (kat.filter !== 'Semua' && kategori.indexOf(kat.filter) < 0) kat.filter = 'Semua';

    var q = kat.cari.trim().toLowerCase();
    var tampil = produk.filter(function (p) {
      return (kat.filter === 'Semua' || p.kategori === kat.filter) && (!q || p.nama.toLowerCase().indexOf(q) >= 0);
    });

    var chips = ['Semua'].concat(kategori).map(function (k) {
      var n = k === 'Semua' ? produk.length : produk.filter(function (p) { return p.kategori === k; }).length;
      return '<button type="button" data-kat="' + esc(k) + '" class="' + (k === kat.filter ? 'active' : '') + '">' +
        esc(k) + ' <small>' + n + '</small></button>';
    }).join('');

    var grid = tampil.map(function (p) {
      return '<a class="kat-item" href="' + esc(p.link) + '" target="_blank" rel="noopener">' +
        '<div class="kat-img"><img loading="lazy" referrerpolicy="no-referrer" src="' + esc(p.gambar) + '" alt="" onerror="this.remove()"></div>' +
        '<div class="kat-body"><span class="kat-cat">' + esc(p.kategori || '') + '</span>' +
        '<span class="kat-name">' + esc(p.nama) + '</span>' +
        (p.harga ? '<span class="kat-price">' + rupiah(p.harga) + '</span>' : '') +
        '<span class="kat-buy">Lihat di Shopee ↗</span></div></a>';
    }).join('');

    var info = kat.status === 'cache'
      ? '<div class="warn">Sedang offline. Menampilkan katalog tersimpan ' + new Date(d._cacheWaktu).toLocaleDateString('id-ID') + '.</div>'
      : '';
    var searchVal = $('#kat-cari') ? $('#kat-cari').value : kat.cari;
    var html = info +
      '<input type="search" id="kat-cari" placeholder="Cari barang…" aria-label="Cari barang" value="' + esc(searchVal) + '">' +
      '<div class="chips kat-chips">' + chips + '</div>' +
      (tampil.length ? '<div class="kat-grid">' + grid + '</div>' : '<div class="card empty">Tidak ada barang yang cocok.</div>') +
      (d.sumber ? '<a class="btn btn-ghost btn-block" href="' + esc(d.sumber) + '" target="_blank" rel="noopener">Buka koleksi lengkap ↗</a>' : '') +
      '<p class="hint center">Tautan afiliasi Shopee. Harga & stok mengikuti toko.</p>';
    out('katalog', html);
    if (d.deskripsi) out('katalog-desc', esc(d.deskripsi) + ' <span class="badge">Butuh internet</span>');
  }

  function ringkasKomponen(r) {
    return r.panel.jumlah + ' × ' + fmt(r.panel.wp) + ' Wp, ' + r.baterai.unit + ' × ' + r.baterai.unitV + ' V ' + fmt(r.baterai.unitAh) +
      ' Ah ' + r.baterai.label.split(' ')[0] + ', inverter ' + fmt(r.inverter.ukuranW) + ' W, sistem ' + r.baterai.sysV + ' V';
  }
  function teksIsi(isi) {
    if (!(isi.jam > 0)) return '–';
    return '±' + fmt(isi.jam, 1) + ' jam matahari' + (isi.hari > 1 ? ' (±' + fmt(isi.hari, 1) + ' hari cerah)' : '');
  }
  // Catatan kunci: Terkunci = ukuran mengikuti saran; Manual = diatur sendiri.
  function catatanKunci(r) {
    if (state.auto !== false) {
      return '<div class="auto-note"><b>Terkunci</b><span>Ukuran mengikuti saran untuk beban Anda.</span>' +
        '<button type="button" class="btn btn-ghost" data-kunci="0">Ubah manual</button></div>';
    }
    var rs = C.compute(C.pakaiSaran(state));
    var sama = ringkasKomponen(rs) === ringkasKomponen(r);
    return '<div class="auto-note manual"><b>Manual</b><span>' + (sama ? 'Pilihan Anda sama dengan saran.' :
      'Saran: ' + esc(ringkasKomponen(rs)) + '.') + '</span>' +
      '<button type="button" class="btn btn-ghost" data-kunci="1">Kunci ke saran</button></div>';
  }
  function renderSaran(r) {
    var kunci = catatanKunci(r);
    out('saran', kunci);
    out('kunci', kunci);
  }
  // Kunci input ukuran komponen saat mode terkunci. Tegangan sistem tetap bisa dipilih.
  function syncKunci() {
    var kunci = state.auto !== false;
    C.FIELD_SARAN.forEach(function (path) {
      if (path === 'sistem.voltase') return;
      $$('[data-bind="' + path + '"], [data-seg="' + path + '"] button, [data-chips="' + path + '"] button').forEach(function (el) { el.disabled = kunci; });
    });
  }

  /* ---------------- siklus ---------------- */
  function update() {
    // mode otomatis (bawaan): komponen selalu mengikuti saran untuk beban saat ini
    if (state.auto !== false) {
      var s2 = C.pakaiSaran(state);
      ['sistem', 'baterai', 'panel'].forEach(function (k) { state[k] = s2[k]; });
      fillUnitVoltage();
      syncInputs();
    }
    hasil = C.compute(state);
    renderSaran(hasil);
    syncKunci();
    save();
    syncToggles();
    updateItemTotals();
    renderBeban(hasil);
    renderBaterai(hasil);
    renderPanel(hasil);
    renderInverter(hasil);
    renderRingkasan(hasil);
    renderSimulasi();
    out('topologi', IL.topologi(hasil));
  }

  function currentPage() {
    var h = location.hash.replace('#', '');
    if (SHEETS.indexOf(h) >= 0 || h === 'hasil') return 'sistem'; // tautan lama tetap jalan
    return PAGES.indexOf(h) >= 0 ? h : 'beban';
  }

  function route() {
    var page = currentPage();
    $$('.page').forEach(function (s) { s.classList.toggle('active', s.dataset.page === page); });
    var tab = SUB_MENU.indexOf(page) >= 0 ? 'menu' : page;
    $$('.tabbar a').forEach(function (a) {
      var on = a.dataset.tab === tab;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    moveTabInd();
    if (page === 'katalog') loadKatalog(false);
    var h = location.hash.replace('#', '');
    if (SHEETS.indexOf(h) >= 0) openSheet(h);
    else window.scrollTo(0, 0);
  }

  function openSheet(name) {
    var d = $('#sheet-' + name);
    if (d && !d.open) { d.showModal(); d.querySelector('.sheet-body').scrollTop = 0; }
  }

  // Pil oranye bergeser ke menu aktif; transisi baru dipasang setelah posisi pertama supaya tidak meluncur saat dibuka.
  function moveTabInd() {
    var a = $('.tabbar a.active'), ind = $('.tab-ind');
    if (!a || !ind) return;
    ind.style.width = a.offsetWidth + 'px';
    ind.style.transform = 'translateX(' + a.offsetLeft + 'px)';
    var bar = $('.tabbar');
    if (!bar.classList.contains('ready')) requestAnimationFrame(function () { bar.classList.add('ready'); });
  }

  // Tema terang/gelap. simpan=true saat dipilih lewat tombol (pilihan diingat).
  function pasangTema(t, simpan) {
    document.documentElement.dataset.theme = t;
    $('meta[name=theme-color]').content = t === 'dark' ? '#141110' : '#fbf6f2';
    $('#btn-tema').setAttribute('aria-label', t === 'dark' ? 'Ganti ke mode terang' : 'Ganti ke mode gelap');
    if (simpan) { try { localStorage.setItem('soka:tema', t); } catch (e) { /* abaikan */ } }
  }

  function netStatus() {
    var el = $('#net-status');
    var on = navigator.onLine;
    el.textContent = 'Offline';
    el.hidden = on; // status hanya muncul saat perlu diperhatikan
    el.classList.toggle('offline', !on);
  }

  /* ---------------- event ---------------- */
  function bind() {
    document.addEventListener('input', function (e) {
      var el = e.target;
      if (el.id === 'kat-cari') {
        kat.cari = el.value;
        var pos = el.selectionStart;
        renderKatalog();
        var n = $('#kat-cari'); n.focus(); try { n.setSelectionRange(pos, pos); } catch (x) { /* abaikan */ }
        return;
      }
      if (el.dataset.bind) {
        setPath(state, el.dataset.bind, readValue(el));
        if (C.FIELD_SARAN.indexOf(el.dataset.bind) >= 0) state.auto = false;
        if (el.dataset.bind === 'baterai.tipe') { state.baterai.dod = null; fillUnitVoltage(); syncInputs(); }
        if (el.dataset.bind === 'panel.wp') { state.panel.vmp = null; state.panel.voc = null; syncInputs(); }
        update();
        return;
      }
      var row = el.closest('.item');
      if (row && el.dataset.f) {
        var it = daftar().filter(function (x) { return x.id === row.dataset.id; })[0];
        if (!it) return;
        it[el.dataset.f] = el.type === 'checkbox' ? el.checked : (el.type === 'number' ? readValue(el) : el.value);
        update();
      }
    });
    document.addEventListener('change', function (e) {
      // beberapa WebView lama hanya mengirim 'change' untuk select & checkbox
      if (e.target.tagName === 'SELECT' || e.target.type === 'checkbox') {
        e.target.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });

    document.addEventListener('click', function (e) {
      var open = e.target.closest('[data-open]');
      if (open) { openSheet(open.dataset.open); return; }
      var go = e.target.closest('[data-go]');
      if (go) { location.hash = '#' + go.dataset.go; return; }
      // tombol tutup, atau ketuk di luar panel (latar gelap) = tutup
      if (e.target.closest('[data-close]') || (e.target.matches && e.target.matches('dialog.sheet'))) {
        (e.target.closest('dialog') || e.target).close();
        return;
      }
      var tog = e.target.closest('[data-toggle]');
      if (tog) {
        var tid = tog.closest('.item').dataset.id;
        openId = openId === tid ? null : tid; baruId = null;
        renderItems(); updateItemTotals();
        return;
      }
      var btn = e.target.closest('button');
      if (btn && btn.dataset.kunci) {
        state.auto = btn.dataset.kunci === '1';
        if (state.auto) state.sistem.voltaseKunci = state.sistem.voltase; // pertahankan tegangan yang sedang dipakai
        update();
        toast(state.auto ? 'Ukuran dikunci ke saran' : 'Silakan ubah ukuran komponen');
        return;
      }
      if (!btn) return;
      if (btn.dataset.step) {
        var sid = btn.closest('.item').dataset.id;
        var si = daftar().filter(function (x) { return x.id === sid; })[0];
        if (si) { si.qty = Math.max(1, (Number(si.qty) || 0) + Number(btn.dataset.step)); update(); }
        return;
      }
      if (btn.dataset.add) {
        var a = C.APPLIANCES[Number(btn.dataset.add)];
        var ada = daftar().filter(function (x) { return x.nama === a.nama; })[0];
        if (ada) { ada.qty = (Number(ada.qty) || 0) + 1; baruId = ada.id; toast(a.nama + ' ×' + ada.qty); }
        else { var ni = { id: C.uid(), nama: a.nama, watt: a.watt, qty: 1, jam: a.jam, motor: !!a.motor }; daftar().push(ni); baruId = ni.id; toast(a.nama + ' ditambahkan'); }
        renderItems(); update();
        var nb = $('.item.baru'); if (nb) nb.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        return;
      }
      if (btn.dataset.jam) { hentikanPutar(); pasangJam(Number(btn.dataset.jam)); return; }
      if (btn.id === 'btn-sim-play') { putarSehari(); return; }
      if (btn.id === 'btn-sim-dari-beban') { state.simulasi.bebanKwh = Number(btn.dataset.kwh); save(); syncInputs(); update(); return; }
      if (btn.dataset.kat) { kat.filter = btn.dataset.kat; renderKatalog(); return; }
      if (btn.id === 'btn-reload-kat') { loadKatalog(true); return; }
      var seg = btn.closest('[data-seg]');
      var chips = btn.closest('[data-chips]');
      if (seg || chips) {
        var box = seg || chips;
        var path = box.dataset.seg || box.dataset.chips;
        var isNum = box.hasAttribute('data-num') || !!chips;
        setPath(state, path, isNum ? Number(btn.dataset.value) : btn.dataset.value);
        // tegangan dipilih saat terkunci: simpan sebagai pilihan, komponen lain dihitung ulang
        if (path === 'sistem.voltase' && state.auto !== false) state.sistem.voltaseKunci = Number(btn.dataset.value);
        else if (C.FIELD_SARAN.indexOf(path) >= 0) state.auto = false;
        if (path === 'sistem.voltase') fillUnitVoltage();
        if (path === 'mode') { openId = null; baruId = null; renderRail(); renderItems(); }
        if (path === 'panel.wp') { state.panel.vmp = null; state.panel.voc = null; }
        syncInputs();
        update();
        return;
      }
      if (btn.hasAttribute('data-del')) {
        var id = btn.closest('.item').dataset.id;
        var hapusDi = daftar().map(function (x) { return x.id; }).indexOf(id);
        if (hapusDi >= 0) daftar().splice(hapusDi, 1);
        renderItems(); update();
        return;
      }
      switch (btn.id) {
        case 'btn-add-blank':
          var nb2 = { id: C.uid(), nama: modeMeter() ? 'Alat bermotor' : 'Alat baru', watt: 100, qty: 1, jam: 1, motor: modeMeter() };
          daftar().push(nb2); openId = nb2.id; baruId = null;
          renderItems(); update();
          var last = $$('#item-list .item-name').pop();
          if (last) { last.scrollIntoView({ block: 'center', behavior: 'smooth' }); last.focus(); last.select(); }
          break;
        case 'btn-simulasikan':
          if (!hasil || hasil.beban.harianWh <= 0) { toast('Isi beban listrik dulu di halaman Beban.'); break; }
          state.simulasi = Object.assign({}, state.simulasi, {
            panelWp: hasil.panel.wp, panelJumlah: hasil.panel.jumlah, psh: hasil.panel.psh,
            batTipe: hasil.baterai.tipe, batV: hasil.baterai.unitV, batAh: hasil.baterai.unitAh, batJumlah: hasil.baterai.unit,
            inverterW: hasil.inverter.ukuranW, bebanKwh: Math.round(hasil.beban.harianWh / 100) / 10
          });
          save(); syncInputs(); update();
          location.hash = '#simulasi';
          break;
        case 'btn-copy':
          copyText(ringkasanTeks());
          break;
        case 'btn-share':
          if (navigator.share) {
            navigator.share({ title: 'Rencana PLTS (SoKa)', text: ringkasanTeks() }).catch(function () { /* dibatalkan */ });
          } else copyText(ringkasanTeks());
          break;
        case 'btn-tema':
          pasangTema(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark', true);
          break;
        case 'btn-print':
          // judul halaman jadi nama file PDF
          var judulLama = document.title;
          document.title = 'RAP PLTS ' + new Date().toISOString().slice(0, 10);
          // APK: WebView mengabaikan window.print(), jadi panggil plugin native Cetak (MainActivity.java) lewat bridge Capacitor
          if (window.Capacitor && Capacitor.nativePromise && Capacitor.isNativePlatform && Capacitor.isNativePlatform()) {
            Capacitor.nativePromise('Cetak', 'cetak', { judul: document.title })
              .catch(function (e) { toast('Gagal membuka dialog cetak: ' + (e && e.message || e)); });
          } else window.print();
          document.title = judulLama;
          break;
        case 'btn-reset':
          if (confirm('Hapus semua isian dan mulai dari awal?')) {
            state = stateKosong();
            fillUnitVoltage(); renderItems(); syncInputs(); update();
            location.hash = '#beban';
            toast('Data diatur ulang');
          }
          break;
      }
    });

    window.addEventListener('hashchange', route);
    document.addEventListener('keydown', function (e) {
      var n = e.target.closest && e.target.closest('[data-open],[data-go],[data-toggle]');
      if (n && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); n.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
    });
    $$('dialog.sheet').forEach(function (d) {
      d.addEventListener('close', function () {
        if (SHEETS.indexOf(location.hash.replace('#', '')) >= 0) history.replaceState(null, '', '#sistem');
      });
    });
    window.addEventListener('resize', moveTabInd);
    window.addEventListener('online', function () { netStatus();
      if (currentPage() === 'katalog' && kat.status !== 'ok') loadKatalog(true); });
    window.addEventListener('offline', netStatus);
  }

  function copyText(text) {
    var done = function () { toast('Ringkasan disalin'); };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
    } else { fallbackCopy(text); done(); }
  }
  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) { /* abaikan */ }
    document.body.removeChild(ta);
  }

  /* ---------------- mulai ---------------- */
  fillStaticOptions();
  // Kalkulator: tiap kartu berumus c = a × b × k. Dua kolom yang terakhir diisi jadi masukan, kolom ketiga dihitung.
  $$('.kalk').forEach(function (kartu) {
    var f = $$('input', kartu), k = Number(kartu.dataset.kali), urutan = [];
    // titik = pemisah ribuan hanya bila diikuti tepat 3 angka (1.444); selain itu desimal (0.5). Koma selalu desimal.
    function angka(el) {
      var v = el.value.trim().replace(/\s/g, '');
      v = /^\d{1,3}(\.\d{3})+(,\d*)?$/.test(v) ? v.replace(/\./g, '').replace(',', '.') : v.replace(',', '.');
      var n = parseFloat(v); return isFinite(n) ? n : null;
    }
    kartu.addEventListener('input', function (e) {
      var i = Number(e.target.dataset.k);
      urutan = urutan.filter(function (x) { return x !== i; });
      if (e.target.value.trim()) urutan.push(i);
      e.target.classList.remove('hitung');
      var masuk = urutan.slice(-2);
      if (masuk.length < 2) { // belum cukup masukan: kosongkan hasil lama
        f.forEach(function (x) { if (x.classList.contains('hitung')) { x.value = ''; x.classList.remove('hitung'); } });
        return;
      }
      var t = [0, 1, 2].filter(function (x) { return masuk.indexOf(x) < 0; })[0];
      var a = angka(f[0]), b = angka(f[1]), c = angka(f[2]), v = null;
      if (masuk.length === 2) {
        if (t === 2 && a != null && b != null) v = a * b * k;
        else if (t === 0 && b && c != null) v = c / (b * k);
        else if (t === 1 && a && c != null) v = c / (a * k);
      }
      f[t].value = v == null ? '' : v.toLocaleString('id-ID', { maximumFractionDigits: 3 });
      f[t].classList.toggle('hitung', v != null);
      urutan = urutan.filter(function (x) { return x !== t; });
    });
  });

  $('#sim-jam').addEventListener('input', function () { hentikanPutar(); pasangJam(Number(this.value)); });

  // Kamus: saring istilah sambil mengetik
  $('#cari-kamus').addEventListener('input', function () {
    var q = this.value.trim().toLowerCase(), ada = 0;
    $$('.kamus .istilah').forEach(function (el) {
      var cocok = !q || el.textContent.toLowerCase().indexOf(q) >= 0;
      el.hidden = !cocok; if (cocok) ada++;
    });
    $('#kamus-kosong').hidden = ada > 0;
  });
  fillUnitVoltage();
  renderItems();
  syncInputs();
  bind();
  update();
  route();
  netStatus();
  pasangTema(document.documentElement.dataset.theme, false);

  var diApk = window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform();
  if (diApk && 'serviceWorker' in navigator) {
    // APK: file sudah ada di dalam aplikasi; SW justru menyajikan kode lama setelah APK diperbarui
    navigator.serviceWorker.getRegistrations().then(function (rs) { rs.forEach(function (r) { r.unregister(); }); });
    if (window.caches) caches.keys().then(function (ks) { ks.forEach(function (k) { caches.delete(k); }); });
  } else if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { /* abaikan */ });
    });
  }
})();
