/* Service worker SOKA: semua halaman hitung tersedia offline.
   Data katalog (luar origin / folder data) selalu diambil dari jaringan. */
var VERSI = 'soka-v1.34.0';
var SHELL = [
  './',
  'index.html',
  'css/style.css',
  'fonts/plus-jakarta-sans-latin-wght-normal.woff2',
  'js/config.js',
  'js/calc.js',
  'js/ilustrasi.js',
  'js/app.js',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'kebijakan-privasi.html'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSI).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSI; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  // Katalog & semua request ke luar: langsung jaringan (tidak di-cache SW)
  if (url.origin !== self.location.origin || url.pathname.indexOf('/data/') >= 0) return;

  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (hit) {
      var net = fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(VERSI).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () {
        return hit || (req.mode === 'navigate' ? caches.match('index.html') : undefined);
      });
      // cache dulu (cepat & offline), perbarui di latar belakang
      return hit || net;
    })
  );
});
