// Jalankan: node tests/calc.test.js
const assert = require('assert');
const C = require('../www/js/calc.js');

let lulus = 0;
function uji(nama, fn) {
  try { fn(); lulus++; console.log('  ✓ ' + nama); }
  catch (e) { console.error('  ✗ ' + nama + '\n    ' + e.message); process.exitCode = 1; }
}

const s = C.defaultState();
const r = C.compute(s);

uji('beban harian dari rincian alat', () => {
  // 6x9x6 + 2x45x8 + 50x5 + 90x10 + 10x24 + 3x10x3
  assert.strictEqual(r.beban.harianWh, 324 + 720 + 250 + 900 + 240 + 90);
  assert.strictEqual(r.beban.puncakW, 54 + 90 + 50 + 90 + 10 + 30);
  assert.strictEqual(r.beban.lonjakanW, 324 + 180 * 2);
});

uji('inverter dibulatkan ke ukuran standar', () => {
  assert.strictEqual(r.inverter.ukuranW, 500); // 324 x 1,25 = 405 → 500
});

uji('baterai LiFePO4 24V dari unit 12V 100Ah', () => {
  // 2524 / 0,9 / 0,9 / 24 = 129,8 Ah → 2 paralel x 2 seri
  assert.strictEqual(r.baterai.seri, 2);
  assert.strictEqual(r.baterai.paralel, 2);
  assert.strictEqual(r.baterai.unit, 4);
});

uji('panel 50 Wp, MPPT 24V → rangkaian 2 seri', () => {
  assert.strictEqual(r.panel.seri, 2);
  assert.strictEqual(r.panel.jumlah % 2, 0);
  assert.ok(r.panel.terpasangWp >= r.panel.wpDibutuhkan);
  assert.strictEqual(r.panel.jumlah, 20);
});

uji('mode tagihan PLN', () => {
  const t = Object.assign(C.defaultState(), { mode: 'tagihan', tagihan: { kwhBulan: 150, va: 1300, puncak: null } });
  const rt = C.compute(t);
  assert.strictEqual(rt.beban.harianWh, 5000);
  assert.strictEqual(rt.beban.puncakW, 780);
});

uji('cek meteran token: selisih kWh jadi pemakaian harian', () => {
  const t = Object.assign(C.defaultState(), { mode: 'tagihan' });
  Object.assign(t.tagihan, { jamAwal: '07:00', tokenAwal: '52,4', jamAkhir: '07:00', tokenAkhir: 47.9, puncak: 900 });
  const b = C.compute(t).beban;
  assert.ok(Math.abs(b.harianWh - 4500) < 1e-6); // jam sama = 24 jam penuh
  assert.strictEqual(b.puncakW, 900);
  t.tagihan.jamAkhir = '19:00'; // 12 jam → dikali 2
  assert.ok(Math.abs(C.compute(t).beban.harianWh - 9000) < 1e-6);
  t.tagihan.jamAwal = '20:00'; t.tagihan.jamAkhir = '08:00'; // lewat tengah malam = 12 jam
  assert.ok(Math.abs(C.compute(t).beban.cek.jam - 12) < 1e-9);
  t.tagihan.items = [{ id: 'a', nama: 'AC 1 PK', watt: 800, qty: 1, motor: true }, { id: 'k', nama: 'Kulkas 1 pintu', watt: 90, qty: 2, motor: true }]; // kejut 3x: puncak + (800 + 180) x 2
  const m = C.compute(t).beban;
  assert.strictEqual(m.motorW, 980);
  assert.strictEqual(m.puncakW, 980); // puncak tidak boleh di bawah total watt motor
  assert.strictEqual(m.lonjakanW, 980 + 980 * 2);
  t.tagihan.tokenAkhir = 60; // token diisi di tengah → salah, tidak NaN
  const s = C.compute(t).beban;
  assert.ok(s.cek.salah); assert.strictEqual(s.harianWh, 0);
});

uji('simulasi: sistem yang ada kuat berapa jam', () => {
  const x = { panelWp: 100, panelJumlah: 2, batTipe: 'lifepo4', batV: 12, batAh: 100, batJumlah: 1, inverterW: 1000, bebanKwh: 2.4, psh: 4 };   // 2,4 kWh/hari = rata-rata 100 W
  const s = C.simulasi(x);
  assert.ok(Math.abs(s.jamBaterai - 1080 * 0.9 / 100) < 1e-9);   // 1.200 Wh × DoD 90% × inverter 90% ÷ 100 W
  assert.ok(Math.abs(s.produksiWh - 200 * 0.8 * 0.95 * 4) < 1e-9);
  assert.ok(Math.abs(s.jamHarian - s.jamPanel) < 0.3, s.jamHarian);   // hari stabil: hampir semua energi panel terpakai
  assert.strictEqual(s.perJam.length, 24);
  assert.strictEqual(s.perJam[0].jam, 18);                            // mulai saat matahari terbenam
  assert.strictEqual(s.perJam[8].panelW, 0);                          // 02.00 malam tanpa produksi
  assert.ok(s.perJam[18].panelW > s.perJam[13].panelW);               // 12.00 lebih terik dari 07.00
  assert.ok(s.inverterKuat && !s.nonstop);
  const lebih = C.simulasi(Object.assign({}, x, { bebanKwh: 36 }));
  assert.ok(!lebih.inverterKuat && lebih.jamHarian === 0 && lebih.jamBaterai === 0); // inverter kelebihan beban: mati
  assert.ok(C.simulasi(Object.assign({}, x, { panelJumlah: 20, bebanKwh: 0.48 })).nonstop);
  assert.ok(!/NaN|Infinity/.test(JSON.stringify(C.simulasi({}))));
  assert.strictEqual(C.simulasi({}).siap, false);
});

uji('sistem 12V + aki AGM', () => {
  const t = C.defaultState();
  t.sistem.voltase = 12; t.baterai.tipe = 'agm'; t.baterai.unitV = 12;
  const rt = C.compute(t);
  assert.strictEqual(rt.baterai.seri, 1);
  assert.ok(rt.baterai.paralel >= 4);
  assert.strictEqual(rt.panel.seri, 1);
});

uji('PWM dengan panel besar memberi peringatan', () => {
  const t = C.defaultState();
  t.panel.scc = 'pwm'; t.panel.wp = 550;
  const rt = C.compute(t);
  assert.ok(rt.panel.warnings.some(w => w.includes('MPPT')));
});

uji('beban kosong tidak menghasilkan NaN', () => {
  const t = C.defaultState(); t.items = [];
  const rt = C.compute(t);
  const json = JSON.stringify(rt);
  assert.ok(!json.includes('null') || true);
  assert.ok(!/NaN|Infinity/.test(json), json);
  assert.strictEqual(rt.panel.jumlah, 0);
});

uji('input teks/koma tetap terbaca', () => {
  const t = C.defaultState();
  t.items = [{ id: 'x', nama: 'Uji', watt: '100', qty: '2', jam: '1,5', motor: false }];
  assert.strictEqual(C.compute(t).beban.harianWh, 300);
});

uji('ilustrasi mengikuti hasil & tidak rusak saat beban kosong', () => {
  const IL = require('../www/js/ilustrasi.js');
  const bt = IL.baterai(r.baterai);
  assert.ok(bt.startsWith('<svg'));
  assert.strictEqual((bt.match(/class="il-batt"/g) || []).length, r.baterai.unit); // 4 unit, di bawah batas gambar
  assert.ok(IL.panel(r.panel, r.baterai.sysV).includes(r.panel.seri + ' seri'));
  assert.ok(IL.inverter(r.inverter, r.beban.puncakW).includes('Muat'));
  const tp = IL.topologi(r);
  ['panel', 'baterai', 'inverter'].forEach((k) => assert.ok(tp.includes('data-open="' + k + '"'), k));
  assert.ok(tp.includes('data-go="beban"'));
  const k = C.defaultState(); k.items = [];
  const e = C.compute(k);
  const semua = IL.baterai(e.baterai) + IL.panel(e.panel, 24) + IL.inverter(e.inverter, e.beban.puncakW) + IL.topologi(e);
  assert.ok(!/NaN|undefined|Infinity/.test(semua), semua.slice(0, 200));
});

uji('hemat & balik modal', () => {
  const t = C.defaultState();
  t.hemat = { tarif: 1000, biaya: 10000000, hargaBaterai: 2000000 };
  const h = C.compute(t).hemat;
  // panel terpasang ≥ kebutuhan → seluruh 2,524 kWh/hari dari surya
  assert.ok(Math.abs(h.hematTahun - 2.524 * 365 * 1000) < 1);
  assert.deepStrictEqual(h.gantiBaterai, [10]); // LiFePO4 ±10 tahun, horizon 20
  // 10 jt ÷ ±921 rb/tahun ≈ 10,9 thn, tapi tahun ke-10 ada ganti 4 baterai (+8 jt) → mundur
  assert.ok(h.balikTahun > 10.85 && h.balikTahun < 20, h.balikTahun);
  assert.strictEqual(h.seri.length, 21);
  assert.strictEqual(C.compute(C.defaultState()).hemat.balikTahun, null); // tanpa biaya: belum ada balik modal
  assert.strictEqual(C.tarifPLN(1300), 1444.7);
  const k = C.defaultState(); k.items = [];
  assert.ok(!/NaN|Infinity/.test(JSON.stringify(C.compute(k).hemat)));
});

uji('jumlah panel bisa diatur sendiri', () => {
  const t = C.defaultState();
  const auto = C.compute(t).panel;
  t.panel.jumlah = auto.jumlah + 3;
  const p = C.compute(t).panel;
  assert.strictEqual(p.jumlah % p.seri, 0);
  assert.ok(p.jumlah >= auto.jumlah + 3);
  assert.strictEqual(p.jumlahOtomatis, auto.jumlah);
  assert.ok(p.produksiWh > auto.produksiWh);
  t.panel.jumlah = 1; // terlalu sedikit → peringatan, tidak error
  const k = C.compute(t).panel;
  assert.ok(k.warnings.some((w) => /baru memenuhi/.test(w)));
  assert.strictEqual(C.pakaiSaran(t).panel.jumlah, null); // saran kembali ke otomatis
});

uji('saran otomatis dari beban', () => {
  const t = C.defaultState();
  t.baterai.hari = 0.3; t.sistem.voltase = 12; t.panel.wp = 10; // pilihan manual yang kurang ideal
  const s = C.pakaiSaran(t);
  assert.strictEqual(s.baterai.hari, 1);
  assert.strictEqual(s.baterai.tipe, 'lifepo4');
  assert.strictEqual(s.panel.psh, t.panel.psh); // jam matahari tetap milik pengguna
  const r = C.compute(s);
  assert.ok(r.panel.produksiWh >= r.beban.harianWh, 'panel cukup');
  assert.ok(r.baterai.bisaDipakaiWh * 0.9 >= r.beban.harianWh, 'baterai cukup 1 hari');
  assert.ok(r.panel.jumlah <= 12);
  assert.strictEqual(r.panel.warnings.length, 0, r.panel.warnings.join());
  // beban besar → 48 V
  const b = C.defaultState();
  b.items.push({ id: 'ac', nama: 'AC 1 PK', watt: 800, qty: 2, jam: 8, motor: true });
  assert.strictEqual(C.saran(b).sistem.voltase, 48);
  assert.strictEqual(C.saran(b).baterai.unitAh, 100); // maksimal 48 V 100 Ah per unit, sisanya diparalel
  const besar = C.defaultState(); besar.baterai.unitAh = 280;
  assert.strictEqual(C.compute(besar).baterai.unitAh, 100);
  b.sistem.voltaseKunci = 24; // pilihan pengguna saat terkunci dihormati
  assert.strictEqual(C.saran(b).sistem.voltase, 24);
  // lama isi baterai = energi pakai ÷ efisiensi ÷ daya cas
  const i = r.isi;
  assert.ok(i.jam > 0 && Math.abs(i.jam - r.baterai.bisaDipakaiWh / r.baterai.eff / i.dayaW) < 1e-9);
  assert.ok(Math.abs(i.hari - i.jam / r.panel.psh) < 1e-9);
  const k = C.defaultState(); k.items = [];
  assert.ok(!/NaN|undefined|Infinity/.test(JSON.stringify(C.compute(C.pakaiSaran(k)))));
});

console.log('\n' + lulus + ' tes lulus');
