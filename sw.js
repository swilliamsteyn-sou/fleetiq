/* FLEETIQ — service worker: HANYA aset statis. Panggilan ke Google Apps Script tidak pernah di-cache di sini
 * (data dikelola lapisan SWR aplikasi). Strategi:
 *  - aset berversi (?v=) dan ikon/font: cache dulu → tampil instan, tanpa menunggu jaringan;
 *  - halaman (index.html / verif.html): tampil dari cache, diperbarui di latar (stale-while-revalidate);
 *  - js/config.js dan data/*.csv: jaringan dulu (agar URL backend & katalog selalu terbaru), cadangan cache saat offline. */
'use strict';
var VERSI = '2.16.0';
var CACHE = 'fleetiq-' + VERSI;
var ASET = [
  './',
  './index.html',
  './verif.html',
  './manifest.json',
  './fonts/nunito-latin-wght-normal.woff2',
  './css/app.css?v=2.16.0',
  './js/config.js?v=2.16.0',
  './js/ikon.js?v=2.16.0',
  './js/inti.js?v=2.16.0',
  './js/grafik.js?v=2.16.0',
  './js/ekspor.js?v=2.16.0',
  './js/defect-list.js?v=2.16.0',
  './js/xlsx-gaya.js?v=2.16.0',
  './js/impor-berkas.js?v=2.16.0',
  './js/spm-docx.js?v=2.16.0',
  './templat/checklist-spm-nr301.docx?v=2.16.0',
  './js/form-pdf.js?v=2.16.0',
  './js/formulir-kdk.js?v=2.16.0',
  './js/formulir-vote.js?v=2.16.0',
  './js/formulir-resmi.js?v=2.16.0',
  './js/hal-dashboard.js?v=2.16.0',
  './js/hal-kapal.js?v=2.16.0',
  './js/hal-sertifikat.js?v=2.16.0',
  './js/hal-kru.js?v=2.16.0',
  './js/vote-isi.js?v=2.16.0',
  './js/hal-inspeksi.js?v=2.16.0',
  './js/area-prioritas.js?v=2.16.0',
  './js/sea-trial.js?v=2.16.0',
  './js/periksa-ulang.js?v=2.16.0',
  './js/hal-temuan.js?v=2.16.0',
  './js/hal-laporan.js?v=2.16.0',
  './js/hal-admin.js?v=2.16.0',
  './js/hal-fase2.js?v=2.16.0',
  './js/hal-hso.js?v=2.16.0',
  './js/hal-mercusuar.js?v=2.16.0',
  './js/hal-safety.js?v=2.16.0',
  './js/mercusuar-pptx.js?v=2.16.0',
  './js/hal-v21.js?v=2.16.0',
  './js/cetak-umum.js?v=2.16.0',
  './js/defect-report.js?v=2.16.0',
  './js/pratinjau.js?v=2.16.0',
  './js/hal-formulir.js?v=2.16.0',
  './js/app.js?v=2.16.0',
  './img/aplikasi/fleetiq.svg',
  './img/aplikasi/fleetiq-16.png',
  './img/aplikasi/fleetiq-32.png',
  './img/aplikasi/fleetiq-192.png',
  './img/aplikasi/fleetiq-512.png',
  './img/aplikasi/fleetiq-maskable-192.png',
  './img/aplikasi/fleetiq-maskable-512.png',
  './img/aplikasi/fleetiq-apple-180.png',
  './img/app-icon.webp',
  './img/logo-fleetiq.webp',
  './img/logo-putih.webp',
  './img/latar-awal.webp',
  './img/latar-masuk.webp',
  './img/latar-masuk-kecil.webp',
  './img/menu/kapal.png',
  './img/menu/kru.png',
  './img/menu/sertifikat.png',
  './img/menu/inventaris.png',
  './img/menu/inspeksi.png',
  './img/menu/bbm.png',
  './img/menu/kinerja.png',
  './img/menu/notifikasi.png',
  './img/menu/master.png',
  './img/menu/dashboard.png',
  './img/menu/p2p.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASET); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k.indexOf('fleetiq-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); })); })
    .then(function () { return self.clients.claim(); }));
});

function jaringanDulu(req, batasMs) {
  return new Promise(function (ok) {
    var selesai = false, t = setTimeout(function () { if (!selesai) caches.match(req, { ignoreSearch: true }).then(function (r) { if (r && !selesai) { selesai = true; ok(r); } }); }, batasMs || 3000);
    fetch(req, { cache: 'no-cache' }).then(function (res) {
      if (res && res.ok) { var salin = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, salin); }); }
      if (!selesai) { selesai = true; clearTimeout(t); ok(res); }
    }).catch(function () { caches.match(req, { ignoreSearch: true }).then(function (r) { if (!selesai) { selesai = true; clearTimeout(t); ok(r || new Response('', { status: 504 })); } }); });
  });
}
function cacheLaluSegarkan(req, kunci) {
  return caches.open(CACHE).then(function (c) {
    return c.match(kunci || req).then(function (lama) {
      var baru = fetch(req).then(function (res) { if (res && res.ok) c.put(kunci || req, res.clone()); return res; }).catch(function () { return lama; });
      return lama || baru;
    });
  });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;                                  // POST ke GAS: lewat langsung
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;                   // script.google.com, googleusercontent, dll: tidak disentuh
  var p = url.pathname;
  if (/\/js\/config\.js$/.test(p) || /\/data\/[^/]+\.csv$/.test(p)) { e.respondWith(jaringanDulu(req)); return; }
  if (req.mode === 'navigate') {
    var halaman = /verif\.html$/.test(p) ? './verif.html' : './index.html';
    e.respondWith(cacheLaluSegarkan(new Request(halaman), halaman));
    return;
  }
  e.respondWith(caches.match(req).then(function (r) { return r || cacheLaluSegarkan(req); }));
});
