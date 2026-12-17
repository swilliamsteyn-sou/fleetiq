/* FLEETIQ — inti klien: utilitas, API (turbo2), lapisan data SWR + batch, sesi, router, komponen UI.
 * Aturan: halaman tidak pernah memanggil fetch langsung, hanya Q() (baca) dan T() (tulis). */
'use strict';
var CFG = window.CONFIG || {};
var VERSI = '2.16.0';
var ZONA = 'Asia/Jayapura';

/* ======================= Utilitas ======================= */
function $(s, el) { return (el || document).querySelector(s); }
function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
function esc(v) { return v == null ? '' : String(v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function ikon(n, k) { return '<svg class="ik ' + (k || '') + '" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }
function jeda(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
function debounce(fn, ms) { var t; return function () { var a = arguments, s = this; clearTimeout(t); t = setTimeout(function () { fn.apply(s, a); }, ms); }; }
function hashData(d) { var s = typeof d === 'string' ? d : JSON.stringify(d), h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return h; }
function kosong(v) { return v == null || String(v).trim() === ''; }
function angka(n, d) { if (n === '' || n == null || isNaN(n)) return '–'; return Number(n).toLocaleString('id-ID', { maximumFractionDigits: d == null ? 1 : d }); }
function persen(n) { return n === '' || n == null ? '–' : angka(n, 0) + '%'; }
function kelompokkan(rows, kunci) { var o = {}; rows.forEach(function (r) { var k = typeof kunci === 'function' ? kunci(r) : r[kunci]; (o[k] = o[k] || []).push(r); }); return o; }
function hitung(rows, fn) { return rows.reduce(function (n, r) { return n + (fn(r) ? 1 : 0); }, 0); }
function urutkan(rows, k, arah) {
  arah = arah || 1;
  return rows.slice().sort(function (a, b) {
    var x = typeof k === 'function' ? k(a) : a[k], y = typeof k === 'function' ? k(b) : b[k];
    var xk = x === '' || x == null, yk = y === '' || y == null; if (xk && yk) return 0; if (xk) return 1; if (yk) return -1;
    if (typeof x === 'number' && typeof y === 'number') return (x - y) * arah;
    return String(x).localeCompare(String(y), 'id', { numeric: true }) * arah;
  });
}
var BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
var BLN_P = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
var HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
/** "2026-12-09" → "09 Des 2026" (tanpa konversi zona: tanggal server sudah WIT). */
function tgl(s, panjang) {
  var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); if (!m) return s ? esc(s) : '–';
  return (panjang ? +m[3] : m[3]) + ' ' + (panjang ? BLN_P : BLN)[+m[2] - 1] + ' ' + m[1];
}
function tglJam(s) { var m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/.exec(String(s || '')); return m ? tgl(m[1]) + ' ' + m[2] : tgl(s); }
function tglPendek(s) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? m[3] + ' ' + BLN[+m[2] - 1] : '–'; }
/** Tanggal hari ini di WIT, "yyyy-MM-dd". */
function hariIni() { return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
function tambahHari(s, n) { var d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function selisihHari(a, b) { return Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 864e5); }
function jamWIT() { return new Intl.DateTimeFormat('id-ID', { timeZone: ZONA, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()).replace('.', ':'); }
function tanggalPanjangWIT() { var s = hariIni(), d = new Date(s + 'T00:00:00Z'); return HARI[d.getUTCDay()] + ', ' + tgl(s, true); }
function sisaTeks(sisa) {
  if (sisa === null || sisa === undefined || sisa === '') return '';
  sisa = Number(sisa); if (sisa < 0) return 'lewat ' + (-sisa) + ' hari'; if (sisa === 0) return 'hari ini'; return sisa + ' hari lagi';
}
function unduhBlob(blob, nama) { var a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = nama; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 1500); }
function salin(teks) {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(teks);
  var t = document.createElement('textarea'); t.value = teks; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select();
  try { document.execCommand('copy'); } finally { t.remove(); } return Promise.resolve();
}
/** Avatar pengguna: foto profil bila ada, selain itu inisial berwarna tema. */
function avatarHtml(me, ukuran) {
  var st = ukuran ? ' style="width:' + ukuran + 'px;height:' + ukuran + 'px;font-size:' + Math.round(ukuran * .34) + 'px"' : '';
  return me && me.foto ? '<span class="avatar avatar-foto"' + st + '><img src="' + esc(me.foto) + '" alt=""></span>' : '<span class="avatar"' + st + '>' + esc(inisial(me && me.nama)) + '</span>';
}
/** Tema warna per pengguna (disimpan di profil, berlaku di semua perangkat). */
var Tema = {
  // v2.10: Navy FLEETIQ (warna logo baru) = bawaan; Lavender (bawaan v2.6–v2.9) tetap bisa dipilih. "Maritim klasik" = warna & latar FLEETIQ lama.
  BAWAAN: '#0B3D82', MARITIM: '#6B2222',
  PRESET: [['#0B3D82', 'Navy FLEETIQ (bawaan)', '#F8B000'], ['#6A4BDB', 'Lavender', '#3F9A68'], ['#6B2222', 'Maritim klasik', '#56744A'], ['#1F4E79', 'Biru laut', '#2F5D62'], ['#0E6655', 'Hijau toska', '#2C5F4A'], ['#7A4E12', 'Cokelat kayu', '#5F6B3A'],
    ['#4A2C6B', 'Ungu malam', '#3E5A6B'], ['#B03A2E', 'Merah bata', '#4F6D4F'], ['#2E4053', 'Abu baja', '#3F5E5A'], ['#9C640C', 'Emas kuningan', '#3D5B4B']],
  hex: function (h) { var m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) return null; var n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255]; },
  campur: function (h, ke, t) { var a = this.hex(h), b = this.hex(ke); if (!a || !b) return h; return '#' + a.map(function (v, i) { return ('0' + Math.round(v + (b[i] - v) * t).toString(16)).slice(-2); }).join(''); },
  terapkan: function (warna, pref) {
    var r = document.documentElement.style, w = this.hex(warna) ? warna.toUpperCase() : '', K = ['--maroon', '--maroon-2', '--rose', '--blush', '--utama-lembut', '--utama-bayang', '--t-ungu', '--t-ungu-bg', '--fokus'];
    var maritim = w === this.MARITIM;
    if (!w || w === this.BAWAAN || maritim) K.forEach(function (k) { r.removeProperty(k); });
    else {
      var c = this.hex(w), rgba = function (a) { return 'rgba(' + c.join(',') + ', ' + a + ')'; };
      r.setProperty('--maroon', w); r.setProperty('--maroon-2', this.campur(w, '#000000', .2)); r.setProperty('--rose', this.campur(w, '#FFFFFF', .3));
      r.setProperty('--blush', this.campur(w, '#FFFFFF', .88)); r.setProperty('--utama-lembut', this.campur(w, '#FFFFFF', .91)); r.setProperty('--utama-bayang', rgba(.28));
      r.setProperty('--t-ungu', w); r.setProperty('--t-ungu-bg', this.campur(w, '#FFFFFF', .88)); r.setProperty('--fokus', '0 0 0 3px ' + rgba(.22));
    }
    if (document.body) { document.body.classList.toggle('tema-maritim', maritim); document.body.classList.toggle('padat', !!(pref && pref.padat)); }
    var meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.setAttribute('content', maritim ? '#F5EEE5' : '#0B3D82');
  }
};
function inisial(n) { return String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(function (x) { return x[0]; }).join('').toUpperCase(); }
function namaKapalPendek(n) { return String(n || '').replace(/^KMP\.?\s*/i, ''); }
function qs(o) { var s = Object.keys(o || {}).filter(function (k) { return !kosong(o[k]); }).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(o[k]); }).join('&'); return s ? '?' + s : ''; }

/* ======================= Label & pil status ======================= */
var LABEL = {
  kelaiklautan: { LAIK: 'LAIK', BERSYARAT: 'LAIK BERSYARAT', TIDAK_LAIK: 'TIDAK LAIK' },
  dokumen: { VALID: 'Valid', PERMANEN: 'Permanen', AKAN_KEDALUWARSA: 'Akan Kedaluwarsa', KEDALUWARSA: 'Kedaluwarsa', BELUM_ADA: 'Belum Ada', TIDAK_BERLAKU: 'Tidak Berlaku', TANPA_TANGGAL: 'Tanggal Belum Diisi', TIDAK_WAJIB: 'Tidak Wajib' },
  operasi: { BEROPERASI: 'Beroperasi', STANDBY: 'Standby', DOCKING: 'Docking', RUSAK: 'Rusak', OFF_HIRE: 'Off Hire' },
  inspeksi: { DRAFT: 'Draft', DIAJUKAN: 'Diajukan', DIKETAHUI: 'Diketahui', DISETUJUI: 'Disetujui', ARSIP: 'Arsip', BATAL: 'Batal' },
  temuan: { DRAF: 'Draf', OPEN: 'Terbuka', IN_PROGRESS: 'Proses', PENDING_VERIFICATION: 'Menunggu Verifikasi', CLOSED: 'Selesai', REJECTED: 'Ditolak', BATAL: 'Batal', DIGABUNG: 'Sudah tercatat' },
  klasifikasi: { CRITICAL: 'Critical', MAJOR: 'Major', MINOR: 'Minor', OBSERVATION: 'Observation' },
  jenis_inspeksi: { KDK: 'Inspeksi Kondisi Kapal', SPM: 'Pemeriksaan SPM', VOTE: 'VOTE', GI: 'General Inspection' },
  sumber: { INSPEKSI: 'Inspeksi', LAPORAN_KERUSAKAN: 'Laporan Kerusakan', SEA_TRIAL: 'Sea Trial', DOCKING: 'Docking', AUDIT: 'Audit' },
  penempatan: { ON_BOARD: 'On Board', CUTI: 'Cuti', OFF: 'Sijil Off', MUTASI: 'Mutasi' },
  posisi: { DI_KAPAL: 'Di Kapal', DI_KANTOR: 'Di Kantor', DI_KSOP: 'Di KSOP', DI_KUPP: 'Di KUPP', DI_KRU: 'Di Kru', HILANG: 'Hilang' },
  kondisi_inv: { GOOD: 'Baik', DAMAGED: 'Rusak', MISSING: 'Hilang', NEED_REPLACEMENT: 'Perlu Ganti', NOT_CHECKED: 'Belum diperiksa' },
  kategori_inv: { NAVIGASI: 'Navigasi', KESELAMATAN: 'Keselamatan (LSA)', PEMADAM: 'Pemadam (FFA)', RADIO: 'Komunikasi Radio', PUBLIKASI: 'Publikasi Nautika', MESIN: 'Mesin', UMUM: 'Umum' },
  pengadaan: { DIAJUKAN: 'Diajukan', DISETUJUI: 'Disetujui', DIPESAN: 'Dipesan', DITERIMA: 'Diterima', BATAL: 'Batal' },
  prioritas: { TINGGI: 'Tinggi', SEDANG: 'Sedang', RENDAH: 'Rendah' },
  publikasi: { TERKOREKSI: 'Terkoreksi / lengkap', PERLU_KOREKSI: 'Perlu Koreksi', USANG: 'Edisi Usang', HILANG: 'Hilang', TIDAK_ADA: 'Tidak ada', BELUM_DIPERIKSA: 'Belum diperiksa' },
  kelompok_pub: { NAV: 'Peta & publikasi navigasi', KONV: 'Konvensi, kode & peraturan', RADIO: 'Radio & komunikasi', KAPAL: 'Manual, rencana & buku catatan kapal' },
  jenis_pub: { PETA: 'Peta laut', KATALOG_PETA: 'Katalog peta', DAFTAR_SUAR: 'Daftar suar', KEPANDUAN: 'Kepanduan bahari', PASUT: 'Pasang surut', BERITA_PELAUT: 'Berita Pelaut Indonesia', KONVENSI: 'Konvensi / kode IMO', PERATURAN: 'Peraturan', RADIO: 'Radio', MANUAL: 'Manual / rencana / buku catatan', LAINNYA: 'Lainnya' },
  perbaikan: { DIAJUKAN: 'Diajukan', DIKERJAKAN: 'Dikerjakan', MENUNGGU_SUKU_CADANG: 'Menunggu Suku Cadang', SELESAI: 'Selesai', DIBATALKAN: 'Dibatalkan' },
  lokasi_prb: { KAPAL: 'Di Kapal (ABK)', BENGKEL: 'Bengkel Darat', GALANGAN: 'Galangan', VENDOR: 'Vendor / Teknisi Luar' },
  rencana: { RENCANA: 'Rencana', SELESAI: 'Selesai', TUNDA: 'Ditunda', BATAL: 'Batal' },
  docking: { RENCANA: 'Rencana', NAIK_DOK: 'Naik Dok', TURUN_DOK: 'Turun Dok', SEA_TRIAL: 'Sea Trial', SERAH_TERIMA: 'Serah Terima', PEMELIHARAAN: 'Masa Pemeliharaan', SELESAI: 'Selesai', BATAL: 'Batal' },
  jenis_dck: { ANNUAL: 'Docking Tahunan', INTERMEDIATE: 'Intermediate Survey', SPECIAL: 'Special Survey', DARURAT: 'Docking Darurat / Perbaikan' },
  kategori_pkd: { LAMBUNG: 'Lambung & Konstruksi', MESIN: 'Mesin Induk & Bantu', PROPULSI: 'Propeller & Poros', LISTRIK: 'Kelistrikan', KESELAMATAN: 'Alat Keselamatan', AKOMODASI: 'Akomodasi', LAINNYA: 'Lainnya' },
  pekerjaan: { BELUM: 'Belum', PROSES: 'Proses', SELESAI: 'Selesai', DITUNDA: 'Ditunda' },
  hasil_st: { BAIK: 'Baik', CATATAN: 'Baik dengan catatan', GAGAL: 'Tidak memenuhi', NA: 'Tidak diuji / tidak ada' },
  sm: { OK: 'Memenuhi', KURANG: 'Kurang orang', IJAZAH: 'Ijazah kurang' }
};
var KELAS_PIL = {
  kelaiklautan: { LAIK: 'p-laik', BERSYARAT: 'p-syarat', TIDAK_LAIK: 'p-tidak' },
  dokumen: { VALID: 'p-laik', PERMANEN: 'p-abu', AKAN_KEDALUWARSA: 'p-syarat', KEDALUWARSA: 'p-tidak', BELUM_ADA: 'p-garis', TIDAK_BERLAKU: 'p-pudar', TANPA_TANGGAL: 'p-syarat', TIDAK_WAJIB: 'p-pudar' },
  operasi: { BEROPERASI: 'p-biru', STANDBY: 'p-biru', DOCKING: 'p-abu', RUSAK: 'p-tidak', OFF_HIRE: 'p-abu' },
  inspeksi: { DRAFT: 'p-abu', DIAJUKAN: 'p-biru', DIKETAHUI: 'p-syarat', DISETUJUI: 'p-laik', ARSIP: 'p-abu', BATAL: 'p-pudar' },
  temuan: { DRAF: 'p-abu', OPEN: 'p-tidak', IN_PROGRESS: 'p-syarat', PENDING_VERIFICATION: 'p-biru', CLOSED: 'p-laik', REJECTED: 'p-tidak', BATAL: 'p-pudar' },
  penempatan: { ON_BOARD: 'p-laik', CUTI: 'p-syarat', OFF: 'p-abu', MUTASI: 'p-abu' },
  posisi: { DI_KAPAL: 'p-laik', DI_KANTOR: 'p-biru', DI_KSOP: 'p-syarat', DI_KUPP: 'p-syarat', DI_KRU: 'p-abu', HILANG: 'p-tidak' },
  kondisi_inv: { GOOD: 'p-laik', DAMAGED: 'p-tidak', MISSING: 'p-tidak', NEED_REPLACEMENT: 'p-syarat', NOT_CHECKED: 'p-abu' },
  pengadaan: { DIAJUKAN: 'p-syarat', DISETUJUI: 'p-biru', DIPESAN: 'p-biru', DITERIMA: 'p-laik', BATAL: 'p-pudar' },
  prioritas: { TINGGI: 'p-tidak', SEDANG: 'p-syarat', RENDAH: 'p-abu' },
  publikasi: { TERKOREKSI: 'p-laik', PERLU_KOREKSI: 'p-syarat', USANG: 'p-tidak', HILANG: 'p-tidak', TIDAK_ADA: 'p-tidak', BELUM_DIPERIKSA: 'p-abu' },
  perbaikan: { DIAJUKAN: 'p-syarat', DIKERJAKAN: 'p-biru', MENUNGGU_SUKU_CADANG: 'p-syarat', SELESAI: 'p-laik', DIBATALKAN: 'p-pudar' },
  rencana: { RENCANA: 'p-biru', SELESAI: 'p-laik', TUNDA: 'p-syarat', BATAL: 'p-pudar' },
  docking: { RENCANA: 'p-abu', NAIK_DOK: 'p-tidak', TURUN_DOK: 'p-syarat', SEA_TRIAL: 'p-syarat', SERAH_TERIMA: 'p-biru', PEMELIHARAAN: 'p-biru', SELESAI: 'p-laik', BATAL: 'p-pudar' },
  pekerjaan: { BELUM: 'p-abu', PROSES: 'p-syarat', SELESAI: 'p-laik', DITUNDA: 'p-pudar' },
  hasil_st: { BAIK: 'p-laik', CATATAN: 'p-syarat', GAGAL: 'p-tidak', NA: 'p-pudar' },
  sm: { OK: 'p-laik', KURANG: 'p-tidak', IJAZAH: 'p-syarat' }
};
function pil(jenis, v, teks) { if (kosong(v)) return '<span class="redup">–</span>'; return '<span class="pil ' + ((KELAS_PIL[jenis] || {})[v] || 'p-abu') + '">' + esc(teks || (LABEL[jenis] || {})[v] || v) + '</span>'; }
function klas(v) { return v ? '<span class="klas k-' + esc(v) + '">' + esc(LABEL.klasifikasi[v] || v) + '</span>' : '–'; }
function selDok(s, d, teks) {
  var t = teks || (s === 'PERMANEN' ? 'Perm' : s === 'BELUM_ADA' ? 'Belum' : s === 'TIDAK_BERLAKU' || s === 'TIDAK_WAJIB' ? '–' : s === 'TANPA_TANGGAL' ? '?' : s === 'KEDALUWARSA' ? 'Exp' : (d != null ? d + ' h' : 'OK'));
  return '<span class="sel s-' + esc(s) + '">' + esc(t) + '</span>';
}

/* ======================= Galat & API ======================= */
function ApiError(code, message, fields) { this.code = code || 'SERVER'; this.message = message || 'Terjadi kesalahan.'; this.fields = fields || null; }
ApiError.prototype = Object.create(Error.prototype);
var BACA = {};
function aksiBaca(daftar) { daftar.split(/\s+/).forEach(function (a) { if (a) BACA[a] = 1; }); }
aksiBaca('auth.boot pengguna.list hak.list data.list berkas.ambil sertifikat.matriks sertifikat.list temuan.list temuan.detail matriks.list matriks.simulasi kelaiklautan.riwayat ' +
  'template.list template.item inspeksi.list inspeksi.detail inspeksi.laporan verif.cek laporan.daftar laporan.data konfig.list rahasia.status audit.list cari.global sistem.info ' +
  'notif.list notif.antrean dash.armada dash.sertikru dash.inspeksi kapal.profil kru.list kru.detail kru.kepatuhan buku.list buku.riwayatMutasi ' +
  'temuan.cariMirip temuan.kejadian temuan.ganda sm.list sm.detail inv.list inv.katalog pub.list pgd.list pwt.list prb.list dck.list dck.detail st.list ' +
  'ops.ringkas ops.status dash.teknis dash.inventaris dash.ops');
/** Tulis yang tidak mengubah data yang tampil: cache klien tidak perlu dibuang. */
aksiBaca('auth.profilVersi formulir.list formulir.detail formulir.item');   // v2.4
var TULIS_RINGAN = { 'berkas.unggah': 1, 'notif.kuras': 1, 'notif.tandaiBaca': 1, 'audit.ekspor': 1, 'notif.uji': 1 };

var Muat = {
  n: 0, el: null,
  mulai: function () { this.n++; if (!this.el) this.el = $('#progres'); if (this.el && this.n === 1) { this.el.className = 'progres-atas'; void this.el.offsetWidth; this.el.className = 'progres-atas jalan'; } },
  selesai: function () { this.n = Math.max(0, this.n - 1); if (this.el && !this.n) this.el.className = 'progres-atas selesai'; }
};

var API = {
  putus: false, lastMs: 0, versiServer: '',
  url: function () { return CFG.GAS_URL || ''; },
  panggil: function (action, payload, o) {
    o = o || {};
    if (!this.url() || /GANTI_DENGAN/.test(this.url())) return Promise.reject(new ApiError('CONFIG', 'URL backend belum diisi di js/config.js.'));
    var self = this, req = { action: action, token: Sesi.token, payload: payload || {} };
    if (o.sesudah && o.sesudah.length) req.payload._sesudah = o.sesudah;
    if (!o.diam) Muat.mulai();
    return this._kirim(req, o, 0).then(function (res) {
      if (!o.diam) Muat.selesai();
      if (res.tokenBaru) Sesi.simpanToken(res.tokenBaru);
      if (res.ms != null) self.lastMs = res.ms;
      if (res.v) self.versiServer = res.v;
      if (res.nq > 0) kurasNotif();
      if (!res.ok) {
        var er = res.error || {};
        if (er.code === 'AUTH_REQUIRED' && action !== 'auth.login') Sesi.berakhir(er.message);
        if (er.code === 'GANTI_SANDI') Sesi.wajibGanti();
        throw new ApiError(er.code, er.message, er.fields);
      }
      if (!BACA[action] && action !== 'batch' && !TULIS_RINGAN[action]) Data.setelahTulis(o.sesudah, res.sesudah);
      return o.lengkap ? res : res.data;
    }, function (err) { if (!o.diam) Muat.selesai(); throw err instanceof ApiError ? err : new ApiError('JARINGAN', (err && err.message) || 'Koneksi gagal.'); });
  },
  _kirim: function (req, o, coba) {
    var self = this, ctrl = window.AbortController ? new AbortController() : null;
    var batas = setTimeout(function () { if (ctrl) ctrl.abort(); }, o.batasMs || 45000);
    var bolehUlang = BACA[req.action] || req.action === 'batch';
    return fetch(this.url(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(req), redirect: 'follow', signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { clearTimeout(batas); if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
      .then(function (t) { try { return JSON.parse(t); } catch (e) { throw new ApiError('CONFIG', 'Respons server bukan JSON. Periksa URL /exec dan akses "Anyone" di deployment GAS.'); } })
      .then(function (res) {
        if (self.putus) { self.putus = false; Shell.statusJaringan(); }
        if (!res.ok && res.error && res.error.code === 'SERVER_BUSY' && coba < 2) return jeda(700 * (coba + 1)).then(function () { return self._kirim(req, o, coba + 1); });
        return res;
      }, function (err) {
        clearTimeout(batas);
        if (err instanceof ApiError) throw err;
        if (bolehUlang && coba < 2 && navigator.onLine !== false) return jeda(600 * (coba + 1)).then(function () { return self._kirim(req, o, coba + 1); });
        self.putus = true; Shell.statusJaringan();
        throw new ApiError('JARINGAN', err && err.name === 'AbortError' ? 'Server tidak merespons (batas waktu). Coba lagi.' : 'Tidak dapat terhubung ke server. Periksa sinyal.');
      });
  },
  hangatkan: function (lingkup) {
    try {
      var k = 'fiq_warm_' + lingkup, t = +sessionStorage.getItem(k) || 0; if (Date.now() - t < 240000 || !this.url()) return;
      sessionStorage.setItem(k, Date.now()); fetch(this.url() + (this.url().indexOf('?') < 0 ? '?' : '&') + 'w=' + lingkup, { mode: 'no-cors' }).catch(function () { });
    } catch (e) { }
  }
};
var kurasNotif = debounce(function () { API.panggil('notif.kuras', {}, { diam: true }).catch(function () { }); }, 600);

/* ======================= Lapisan data (SWR + dedupe + epoch + batch + prefetch) ======================= */
var Data = {
  c: {}, inflight: {}, epoch: 0, dipakai: {}, antre: null, SEGAR: 30000,
  kunci: function (a, p) { return a + '|' + JSON.stringify(p || {}); },
  ambil: function (a, p, o) {
    o = o || {}; var k = this.kunci(a, p), e = this.c[k], segar = o.ttl == null ? this.SEGAR : o.ttl;
    this.dipakai[k] = 1;
    if (e && !o.paksa && !e.tulis) {
      if (e.basi || Date.now() - e.t > segar) this._jaringan(a, p, k, true);
      return Promise.resolve(e.d);
    }
    return this._jaringan(a, p, k, false, o.paksa, o.diam);
  },
  ada: function (a, p) { var e = this.c[this.kunci(a, p)]; return !!(e && !e.tulis); },
  /** latar: segarkan di belakang (galat ditelan). diam: tanpa bilah progres (untuk ambil-lebih-dulu yang hasilnya tetap dipakai). */
  _jaringan: function (a, p, k, latar, segarServer, diam) {
    var self = this, ep = this.epoch;
    if (this.inflight[k]) return this.inflight[k];
    var kirimP = segarServer ? Object.assign({}, p, { _fresh: true }) : p;
    var pr = this._antre(a, kirimP, latar || !!diam).then(function (d) {
      delete self.inflight[k];
      if (ep !== self.epoch && latar) return d;
      var lama = self.c[k], h = hashData(d);
      self.c[k] = { d: d, t: Date.now(), h: h };
      self.simpanSesi();
      if (latar && lama && lama.h !== h && self.dipakai[k]) Router.segarkanDiam();
      return d;
    }, function (er) { delete self.inflight[k]; if (latar) return null; throw er; });
    this.inflight[k] = pr; return pr;
  },
  _antre: function (a, p, diam) {
    var self = this;
    return new Promise(function (ok, gagal) {
      if (!self.antre) { self.antre = []; setTimeout(function () { self._kirimAntre(); }, 0); }
      self.antre.push({ a: a, p: p, ok: ok, gagal: gagal, diam: diam });
    });
  },
  _kirimAntre: function () {
    var q = this.antre; this.antre = null;
    while (q && q.length) {
      var paket = q.splice(0, 10);
      if (paket.length === 1) { var j = paket[0]; API.panggil(j.a, j.p, { diam: j.diam }).then(j.ok, j.gagal); continue; }
      (function (paket) {
        API.panggil('batch', { calls: paket.map(function (j) { return { action: j.a, payload: j.p }; }) }, { diam: paket.every(function (j) { return j.diam; }) })
          .then(function (hasil) {
            paket.forEach(function (j, i) {
              var r = hasil[i] || {};
              if (r.tokenBaru) Sesi.simpanToken(r.tokenBaru);
              if (r.ok) j.ok(r.data);
              else { var er = r.error || {}; if (er.code === 'AUTH_REQUIRED') Sesi.berakhir(er.message); j.gagal(new ApiError(er.code, er.message, er.fields)); }
            });
          }, function (er) { paket.forEach(function (j) { j.gagal(er); }); });
      })(paket);
    }
  },
  setelahTulis: function (minta, hasil) {
    this.epoch++; var c = this.c, self = this;
    Object.keys(c).forEach(function (k) { c[k].basi = true; c[k].tulis = true; });
    (hasil || []).forEach(function (r, i) { var q = minta && minta[i]; if (r && r.ok && q) self.c[self.kunci(q[0], q[1])] = { d: r.data, t: Date.now(), h: hashData(r.data) }; });
    this.simpanSesi();
  },
  isi: function (a, p, d) { this.c[this.kunci(a, p)] = { d: d, t: Date.now(), h: hashData(d) }; },
  hapusSemua: function () { this.c = {}; this.inflight = {}; this.dipakai = {}; this.epoch++; try { sessionStorage.removeItem('fiq_swr_' + Sesi.uid); } catch (e) { } Simpanan.hapus(Sesi.uid); },
  /** v2.12: ambil-lebih-dulu bertahap: paket kecil (3 panggilan) berurutan, agar klik menu tidak tertahan oleh paket besar yang belum selesai. */
  prefetchBertahap: function (daftar, ukuran) {
    var self = this, sisa = daftar.slice(), n = ukuran || 3;
    var lanjut = function () {
      if (!Sesi.boot || !sisa.length || navigator.onLine === false) return;
      var paket = sisa.splice(0, n).filter(function (x) { var k = self.kunci(x[0], x[1] || {}), e = self.c[k]; return (!e || e.tulis) && !self.inflight[k]; });
      if (!paket.length) return lanjut();
      Promise.all(paket.map(function (x) { return self._jaringan(x[0], x[1] || {}, self.kunci(x[0], x[1] || {}), true); })).then(function () { setTimeout(lanjut, 250); });
    };
    lanjut();
  },
  prefetch: function (daftar, segera) {
    var self = this, f = function () { daftar.forEach(function (x) { var k = self.kunci(x[0], x[1] || {}), e = self.c[k]; if ((!e || e.tulis) && !self.inflight[k]) self._jaringan(x[0], x[1] || {}, k, true); }); };
    if (segera) f(); else if (window.requestIdleCallback) requestIdleCallback(f, { timeout: 2500 }); else setTimeout(f, 900);
  },
  simpanSesi: debounce(function () {
    if (!Sesi.uid) return;
    try {
      var o = {}; Object.keys(Data.c).filter(function (k) { return !Data.c[k].tulis && k.indexOf('template.item') !== 0; })
        .sort(function (a, b) { return Data.c[b].t - Data.c[a].t; }).slice(0, 24).forEach(function (k) { o[k] = Data.c[k]; });
      sessionStorage.setItem('fiq_swr_' + Sesi.uid, JSON.stringify(o));
      // simpanan perangkat juga menyimpan data yang ditandai basi oleh penulisan: saat dibuka lagi tetap tampil, lalu disegarkan
      var o2 = {}; Object.keys(Data.c).filter(function (k) { return k.indexOf('template.item') !== 0 && k.indexOf('auth.boot') !== 0; })
        .sort(function (a, b) { return Data.c[b].t - Data.c[a].t; }).slice(0, 24).forEach(function (k) { var e = Data.c[k]; o2[k] = { d: e.d, t: e.t, h: e.h }; });
      Simpanan.tulis({ swr: o2 });
    } catch (e) { }
  }, 1200),
  pulihkanSesi: function (o) { try { o = o || JSON.parse(sessionStorage.getItem('fiq_swr_' + Sesi.uid) || '{}'); Object.keys(o).forEach(function (k) { o[k].basi = true; Data.c[k] = o[k]; }); } catch (e) { } }
};

/** v2.12: simpanan data di perangkat (IndexedDB) untuk sesi "Ingat saya". Aplikasi yang dibuka lagi langsung tampil dari data terakhir
 *  (data boot + 24 halaman terakhir), lalu diperbarui diam-diam dari server. Dihapus saat keluar atau sesi berakhir. Umur maksimal 7 hari. */
var Simpanan = {
  UMUR: 7 * 864e5, _isi: {},
  aktif: function () { return !!(Sesi.ingat && Sesi.uid && Sesi.token); },
  tulis: function (bagian) {
    if (!this.aktif()) return;
    Object.assign(this._isi, bagian); this._kirim();
  },
  _kirim: debounce(function () {
    if (!Simpanan.aktif()) return;
    var o = Object.assign({ v: VERSI, t: Date.now(), uid: Sesi.uid }, Simpanan._isi);
    if (!o.boot && Sesi.boot) o.boot = Sesi.boot;
    if (!o.boot) return;
    Lokal.simpan('cache', Sesi.uid, o);
  }, 1500),
  baca: function (uid) {
    if (!uid) return Promise.resolve(null);
    var batas = new Promise(function (ok) { setTimeout(function () { ok(null); }, 700); });   // IndexedDB lambat/rusak: jangan menahan pembukaan
    return Promise.race([Lokal.ambil('cache', uid), batas]).then(function (o) {
      if (!o || o.v !== VERSI || o.uid !== uid || !o.boot || Date.now() - (o.t || 0) > Simpanan.UMUR) return null;
      Simpanan._isi = { swr: o.swr || {} }; return o;
    }).catch(function () { return null; });
  },
  hapus: function (uid) { this._isi = {}; if (uid) Lokal.hapus('cache', uid); }
};
function Q(a, p, o) { return Data.ambil(a, p || {}, o); }
/** Tulis. Secara bawaan menyertakan data halaman aktif sebagai _sesudah agar layar terbarui dalam 1 panggilan. */
function T(a, p, o) {
  o = o || {};
  if (o.sesudah === undefined && !TULIS_RINGAN[a]) o.sesudah = Router.muatKini();
  return API.panggil(a, p, o);
}

/* ======================= Sesi ======================= */
var Sesi = {
  token: '', me: null, boot: null, uid: '', ingat: true, peta: {},
  muat: function () {
    try {
      var s = localStorage.getItem('fiq_tok') ? localStorage : sessionStorage;
      this.ingat = s === localStorage;
      this.token = s.getItem('fiq_tok') || ''; this.me = JSON.parse(s.getItem('fiq_me') || 'null'); this.uid = this.me ? this.me.user_id : '';
    } catch (e) { this.token = ''; }
    return !!this.token;
  },
  gudang: function () { return this.ingat ? localStorage : sessionStorage; },
  simpan: function (token, me, ingat) {
    this.ingat = ingat !== false; this.token = token; this.me = me; this.uid = me.user_id;
    try { localStorage.removeItem('fiq_tok'); sessionStorage.removeItem('fiq_tok'); var s = this.gudang(); s.setItem('fiq_tok', token); s.setItem('fiq_me', JSON.stringify(me)); } catch (e) { }
  },
  simpanToken: function (t) { this.token = t; try { this.gudang().setItem('fiq_tok', t); } catch (e) { } },
  terapkanBoot: function (b) {
    this.boot = b; this.me = Object.assign({}, this.me || {}, b.me); this.uid = b.me.user_id;
    try { sessionStorage.setItem('fiq_boot_' + this.uid, JSON.stringify(b)); this.gudang().setItem('fiq_me', JSON.stringify(this.me)); } catch (e) { }
    Simpanan.tulis({ boot: b });
    var p = this.peta = { kapal: {}, jabatan: {}, katKapal: {}, katKru: {}, cabang: {}, regional: {} };
    b.kapal.forEach(function (k) { p.kapal[k.kapal_id] = k; });
    b.jabatan.forEach(function (j) { p.jabatan[j.kode] = j; });
    b.katalog_kapal.forEach(function (k) { p.katKapal[k.kode] = k; });
    b.katalog_kru.forEach(function (k) { p.katKru[k.kode] = k; });
    b.cabang.forEach(function (c) { p.cabang[c.id] = c; });
    b.regional.forEach(function (r) { p.regional[r.id] = r; });
    if (b.ref && b.ref.tipe_jawaban) REF_JAWAB = b.ref.tipe_jawaban;
    if (b.ref && b.ref.jenis_inspeksi) LABEL.jenis_inspeksi = Object.assign({}, b.ref.jenis_inspeksi_semua || {}, b.ref.jenis_inspeksi);   // v2.4: jenis dinamis
    Tema.terapkan(b.me.warna, b.me.pref);
  },
  bootTersimpan: function () { try { return JSON.parse(sessionStorage.getItem('fiq_boot_' + this.uid) || 'null'); } catch (e) { return null; } },
  hapus: function () {
    try { ['fiq_tok', 'fiq_me'].forEach(function (k) { localStorage.removeItem(k); sessionStorage.removeItem(k); }); sessionStorage.removeItem('fiq_boot_' + this.uid); } catch (e) { }
    Simpanan.hapus(this.uid);
    Data.hapusSemua(); HST = {}; this.token = ''; this.me = null; this.boot = null; this.uid = ''; Tema.terapkan('');
  },
  berakhir: function (pesan) {
    if (!this.token && !this.boot) return;
    this.hapus(); Laci.tutupSemua(); Layar.masuk(pesan || 'Sesi berakhir. Silakan masuk lagi.');
  },
  wajibGanti: function () { if (this.token) Layar.gantiSandi(true); },
  boleh: function (modul, izin) { var b = this.boot; if (!b) return false; if (b.hak === 'SEMUA') return true; return !!(b.hak[modul] && b.hak[modul][izin || 'lihat']); },
  punyaMenu: function (id) { return !!(this.boot && this.boot.menu.indexOf(id) >= 0); },
  superAdmin: function () { return !!(this.boot && this.boot.me.peran === 'SUPER_ADMIN'); },
  kapal: function (id) { return this.peta.kapal[id] || { kapal_id: id, nama_kapal: id }; },
  namaKapal: function (id) { return (this.peta.kapal[id] || {}).nama_kapal || id || '–'; },
  halamanAwal: function () { var m = this.boot ? this.boot.menu : [], pb = this.boot && this.boot.me.pref && this.boot.me.pref.beranda; if (pb && m.indexOf(pb) >= 0) return pb; return m.indexOf('dashboard') >= 0 ? 'dashboard' : (m[0] || 'akun'); }
};
var REF_JAWAB = {};

/* ======================= Toast, modal, laci, menu tarik ======================= */
var Toast = {
  tampil: function (teks, jenis, ms) {
    var w = $('#toasts'); if (!w) return;
    var el = document.createElement('div'); el.className = 'toast ' + (jenis || ''); el.setAttribute('role', jenis === 'galat' ? 'alert' : 'status');
    el.innerHTML = ikon(jenis === 'ok' ? 'circle-check' : jenis === 'galat' ? 'circle-alert' : 'info') + '<span>' + esc(teks) + '</span><button aria-label="Tutup">' + ikon('x', 'ik-s') + '</button>';
    el.querySelector('button').onclick = function () { el.remove(); };
    w.appendChild(el); setTimeout(function () { el.remove(); }, ms || (jenis === 'galat' ? 6500 : 3500));
  },
  ok: function (t) { this.tampil(t, 'ok'); }, galat: function (t) { this.tampil(t && t.message ? t.message : t, 'galat'); }, info: function (t) { this.tampil(t, ''); }, awas: function (t) { this.tampil(t, 'peringatan'); }
};

/** Pasang delegasi event: data-aksi (klik), data-ubah (change), data-ketik (input), form[data-kirim] (submit). */
function delegasi(root, ambilAksi) {
  // elemen di dalam modal (.lapis) hanya ditangani delegasi modal itu sendiri, bukan halaman di belakangnya
  var milik = function (el) { var lp = el.closest('.lapis'); return !lp || lp === root || root.classList && root.classList.contains('lapis') && lp === root; };
  root.addEventListener('click', function (e) {
    var el = e.target.closest('[data-aksi]'); if (!el || !root.contains(el) || !milik(el)) return;
    var a = ambilAksi(), fn = a && a[el.getAttribute('data-aksi')]; if (!fn) return;
    if (el.tagName === 'A' || el.tagName === 'BUTTON') e.preventDefault();
    fn(el, e);
  });
  root.addEventListener('change', function (e) { var el = e.target.closest('[data-ubah]'); if (!el || !milik(el)) return; var a = ambilAksi(), fn = a && a[el.getAttribute('data-ubah')]; if (fn) fn(el, e); });
  root.addEventListener('input', function (e) { var el = e.target.closest('[data-ketik]'); if (!el || !milik(el)) return; var a = ambilAksi(), fn = a && a[el.getAttribute('data-ketik')]; if (fn) fn(el, e); });
  root.addEventListener('submit', function (e) { var el = e.target.closest('form[data-kirim]'); if (!el || !milik(el)) return; e.preventDefault(); var a = ambilAksi(), fn = a && a[el.getAttribute('data-kirim')]; if (fn) fn(el, e); });
}
var Laci = {
  tumpuk: [],
  /** o: { judul, isi (html), kaki (html), lebar: ''|'lebar'|'sangat-lebar', laci: bool, aksi: {}, saatTutup } */
  buka: function (o) {
    var lapis = document.createElement('div'); lapis.className = 'lapis' + (o.laci ? ' laci' : '');
    lapis.innerHTML = '<div class="modal ' + (o.lebar || '') + '" role="dialog" aria-modal="true" aria-label="' + esc(o.judul || '') + '">' +
      '<div class="modal-kepala"><div class="isi-flex">' + (o.atas || '') + '<h2>' + esc(o.judul || '') + '</h2></div><button class="tbl tbl-hantu tbl-ikon" data-aksi="__tutup" aria-label="Tutup">' + ikon('x') + '</button></div>' +
      '<div class="modal-isi">' + (o.isi || '') + '</div>' + (o.kaki ? '<div class="modal-kaki">' + o.kaki + '</div>' : '') + '</div>';
    var self = this, rec = { el: lapis, o: o, aksi: Object.assign({}, o.aksi || {}) };
    rec.aksi.__tutup = function () { self.tutup(rec); };
    rec.aksi.tutup = rec.aksi.tutup || rec.aksi.__tutup;
    delegasi(lapis, function () { return rec.aksi; });
    lapis.addEventListener('mousedown', function (e) { if (e.target === lapis && !o.wajib) self.tutup(rec); });
    document.body.appendChild(lapis); this.tumpuk.push(rec);
    rec.fokusSebelum = document.activeElement;
    setTimeout(function () { var f = lapis.querySelector('[autofocus], .modal-isi input:not([type=hidden]):not([type=checkbox]), .modal-isi select, .modal-isi textarea'); if (f && window.innerWidth > 767) f.focus(); }, 30);
    rec.tutup = function () { self.tutup(rec); }; rec.isi = lapis.querySelector('.modal-isi'); rec.kaki = lapis.querySelector('.modal-kaki');
    rec.setIsi = function (h) { rec.isi.innerHTML = h; };
    return rec;
  },
  tutup: function (rec) {
    rec = rec || this.tumpuk[this.tumpuk.length - 1]; if (!rec) return;
    var i = this.tumpuk.indexOf(rec); if (i >= 0) this.tumpuk.splice(i, 1);
    rec.el.remove(); if (rec.o.saatTutup) rec.o.saatTutup();
    if (rec.fokusSebelum && rec.fokusSebelum.focus) try { rec.fokusSebelum.focus(); } catch (e) { }
    if (!this.tumpuk.length && Router.tertunda) { Router.tertunda = false; Router.segarkanDiam(); }
  },
  tutupSemua: function () { while (this.tumpuk.length) this.tutup(); },
  /** Konfirmasi; o.alasan: tampilkan kotak alasan (wajib bila o.alasanWajib). Resolve: alasan (string) atau true; reject bila batal. */
  konfirmasi: function (o) {
    var self = this;
    return new Promise(function (ok) {
      var rec = self.buka({
        judul: o.judul || 'Konfirmasi', wajib: false,
        isi: '<p>' + (o.pesan || 'Lanjutkan?') + '</p>' + (o.alasan ? '<div class="fld mt-s"><label>' + esc(o.labelAlasan || 'Alasan') + (o.alasanWajib ? ' <span class="wajib">*</span>' : '') + '</label><textarea data-alasan placeholder="' + esc(o.placeholder || '') + '"></textarea><span class="galat">Wajib diisi.</span></div>' : ''),
        kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl ' + (o.bahaya ? 'tbl-bahaya' : 'tbl-utama') + '" data-aksi="ya">' + esc(o.ya || 'Ya, lanjutkan') + '</button>',
        aksi: { ya: function () {
          var t = rec.el.querySelector('[data-alasan]'), v = t ? t.value.trim() : true;
          if (o.alasanWajib && !v) { t.closest('.fld').classList.add('salah'); t.focus(); return; }
          ok(v === '' ? true : v); self.tutup(rec);
        } },
        saatTutup: function () { ok(null); }
      });
    });
  }
};
/** Menu tarik kecil di bawah elemen pemicu. item: [{t, ikon, fn, bahaya}] atau '-' */
function menuTarik(pemicu, item) {
  $$('.menu-tarik').forEach(function (m) { m.remove(); });
  var m = document.createElement('div'); m.className = 'menu-tarik';
  m.innerHTML = item.map(function (x, i) { return x === '-' ? '<hr>' : '<button data-i="' + i + '"' + (x.bahaya ? ' style="color:var(--brick)"' : '') + '>' + (x.ikon ? ikon(x.ikon) : '') + esc(x.t) + '</button>'; }).join('');
  document.body.appendChild(m);
  var r = pemicu.getBoundingClientRect(), lebar = m.offsetWidth;
  m.style.top = (window.scrollY + r.bottom + 6) + 'px';
  m.style.left = Math.max(8, Math.min(window.scrollX + r.right - lebar, window.innerWidth - lebar - 8)) + 'px';
  m.addEventListener('click', function (e) { var b = e.target.closest('[data-i]'); if (!b) return; m.remove(); item[+b.getAttribute('data-i')].fn(); });
  setTimeout(function () { document.addEventListener('click', function tutup(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('click', tutup); } }); }, 0);
}

/** Tombol sibuk selama promise berjalan. */
function sibuk(btn, pr) {
  if (!btn) return pr; btn.classList.add('sibuk'); btn.disabled = true;
  return pr.then(function (v) { btn.classList.remove('sibuk'); btn.disabled = false; return v; }, function (e) { btn.classList.remove('sibuk'); btn.disabled = false; throw e; });
}

/* ======================= Formulir ======================= */
/** Field: { k, l, t: teks|angka|tanggal|pilih|panjang|cek|saklar|sandi|email|hp|kode|berkas|tersembunyi|grup, o: [[v,t]] | ['v'], w (wajib), b (bantu), p (placeholder), penuh, kosong (opsi kosong), atr, modul (berkas), kapal } */
var Form = {
  opsi: function (o) { return (o || []).map(function (x) { return Array.isArray(x) ? x : (typeof x === 'object' ? [x.v, x.t] : [x, x]); }); },
  html: function (fields, nilai, kelas) {
    nilai = nilai || {};
    return '<div class="form ' + (kelas || '') + '">' + fields.map(function (f) { return Form.satu(f, nilai[f.k]); }).join('') + '</div>';
  },
  satu: function (f, v) {
    if (f.t === 'grup') return '<div class="form-grup">' + esc(f.l) + '</div>';
    if (f.t === 'html') return '<div class="' + (f.penuh ? 'penuh' : '') + '">' + f.html + '</div>';
    v = v == null ? (f.def == null ? '' : f.def) : v;
    var id = 'f_' + f.k + '_' + Math.random().toString(36).slice(2, 7), atr = (f.atr || '') + (f.nonaktif ? ' disabled' : '') + (f.w ? ' required' : '');
    var lbl = f.l ? '<label for="' + id + '">' + esc(f.l) + (f.w ? ' <span class="wajib">*</span>' : '') + '</label>' : '', inp;
    switch (f.t) {
      case 'tersembunyi': return '<input type="hidden" name="' + f.k + '" value="' + esc(v) + '">';
      case 'pilih':
        inp = '<select id="' + id + '" name="' + f.k + '"' + atr + '>' + (f.kosong !== false ? '<option value="">' + esc(f.kosong || '— Pilih —') + '</option>' : '') +
          Form.opsi(f.o).map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(v) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>'; break;
      case 'panjang': inp = '<textarea id="' + id + '" name="' + f.k + '" placeholder="' + esc(f.p || '') + '"' + atr + '>' + esc(v) + '</textarea>'; break;
      case 'cek': inp = '<label class="cek"><input type="checkbox" id="' + id + '" name="' + f.k + '"' + (v === true || v === 'YA' || v === 1 ? ' checked' : '') + atr + '> ' + esc(f.teks || f.l) + '</label>'; lbl = f.teks ? lbl : ''; break;
      case 'saklar': inp = '<div class="baris"><label class="saklar"><input type="checkbox" id="' + id + '" name="' + f.k + '"' + (v === true || v === 'YA' || v === 'on' ? ' checked' : '') + atr + '><i></i></label><span>' + esc(f.teks || '') + '</span></div>'; break;
      case 'berkas':
        var bv = Berkas.bolehVideo(f.modul);
        inp = '<input type="hidden" name="' + f.k + '" value="' + esc(v) + '"><label class="unggah">' + ikon(f.foto ? 'camera' : 'upload') + '<span>' + esc(f.p || (f.foto ? (bv ? 'Ambil / pilih foto atau video' : 'Ambil / pilih foto') : (bv ? 'Pilih berkas (PDF/JPG/PNG maks ' + Berkas.maksBerkasMB() + ' MB, video maks ' + Berkas.maksVideoMB() + ' MB)' : 'Pilih berkas (PDF/JPG/PNG, maks ' + Berkas.maksBerkasMB() + ' MB)'))) + '</span>' +
          '<input type="file" data-berkas="' + f.k + '" data-modul="' + esc(f.modul || '') + '" data-kapal="' + esc(f.kapal || '') + '" accept="' + (f.foto ? 'image/*' : 'application/pdf,image/*') + (bv ? ',video/*' : '') + '"' + (f.foto && !bv ? ' capture="environment"' : '') + (f.banyak ? ' multiple' : '') + '></label>' +
          '<div class="berkas-daftar" data-daftar="' + f.k + '">' + (v ? String(v).split(',').filter(Boolean).map(function (b) { return Berkas.chip(b); }).join('') : '') + '</div>'; break;
      default:
        var tipe = { angka: 'number', tanggal: 'date', sandi: 'password', email: 'email', hp: 'tel' }[f.t] || 'text';
        inp = '<input id="' + id + '" type="' + tipe + '" name="' + f.k + '" value="' + esc(v) + '" placeholder="' + esc(f.p || '') + '"' + (f.t === 'angka' ? ' step="any" inputmode="decimal"' : '') + (f.t === 'kode' ? ' style="text-transform:uppercase"' : '') + atr + '>';
    }
    return '<div class="fld ' + (f.penuh || f.t === 'panjang' || f.t === 'berkas' ? 'penuh' : '') + '" data-fld="' + f.k + '">' + lbl + inp + (f.b ? '<span class="bantu">' + f.b + '</span>' : '') + '<span class="galat"></span></div>';
  },
  baca: function (root) {
    var o = {};
    $$('input[name], select[name], textarea[name]', root).forEach(function (el) {
      if (el.type === 'checkbox') o[el.name] = el.checked ? 'YA' : '';
      else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
      else o[el.name] = el.value.trim();
      if (el.style.textTransform === 'uppercase') o[el.name] = o[el.name].toUpperCase();
    });
    return o;
  },
  galat: function (root, er) {
    $$('.fld.salah', root).forEach(function (f) { f.classList.remove('salah'); });
    var fields = er && er.fields, pertama = null;
    if (fields) Object.keys(fields).forEach(function (k) {
      var f = root.querySelector('[data-fld="' + k + '"]'); if (!f) return;
      f.classList.add('salah'); f.querySelector('.galat').textContent = typeof fields[k] === 'string' ? fields[k] : 'Periksa isian ini.'; if (!pertama) pertama = f;
    });
    if (pertama) { var i = pertama.querySelector('input,select,textarea'); if (i) i.focus(); pertama.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    return !!pertama;
  },
  /** Validasi wajib di klien sebelum kirim (hemat 1 perjalanan). */
  cekWajib: function (root) {
    var f = {}; $$('[required]', root).forEach(function (el) { if ((el.type === 'checkbox' && !el.checked) || (el.type !== 'checkbox' && !el.value.trim())) f[el.name] = 'Wajib diisi.'; });
    if (Object.keys(f).length) { Form.galat(root, { fields: f }); return false; } return true;
  }
};

/* ======================= Berkas (unggah dengan kompresi gambar) ======================= */
var Berkas = {
  maks: 5 * 1024 * 1024,
  bacaDataURL: function (file) { return new Promise(function (ok, gagal) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = gagal; r.readAsDataURL(file); }); },
  kompres: function (file) {
    if (!/^image\/(jpeg|png|webp)/.test(file.type)) return this.bacaDataURL(file);
    return this.bacaDataURL(file).then(function (url) {
      return new Promise(function (ok) {
        var img = new Image(); img.onload = function () {
          var m = 1600, s = Math.min(1, m / Math.max(img.width, img.height));
          if (s === 1 && file.size < 450000) return ok(url);
          var c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); ok(c.toDataURL('image/jpeg', 0.82));
        }; img.onerror = function () { ok(url); }; img.src = url;
      });
    });
  },
  /** v2.3.0: video hanya untuk berkas bukti (inspeksi, temuan, tindak lanjut, perbaikan, docking). */
  MODUL_VIDEO: { INSPEKSI: 1, TEMUAN: 1, TINDAK_LANJUT: 1, PERBAIKAN: 1, PERAWATAN: 1, DOCKING: 1, SEA_TRIAL: 1 },
  bolehVideo: function (modul) { return !!this.MODUL_VIDEO[modul]; },
  maksVideoMB: function () { return Number(((Sesi.boot && Sesi.boot.konfig) || {}).VIDEO_MAKS_MB || 100); },
  apakahVideo: function (x) { return /^video\//.test(x && (x.type || x.mime || x) || ''); },
  /** v2.4: Word/Excel sebagai evidence (modul bukti). Tipe kosong di sebagian HP: dikenali dari ekstensi. */
  MIME_DOK: { doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  apakahDokumen: function (f) { var ext = String(f.name || '').split('.').pop().toLowerCase(); return /msword|officedocument|ms-excel/.test(f.type || '') || !!(!f.type && this.MIME_DOK[ext]); },
  ACCEPT_BUKTI: 'image/*,video/*,application/pdf,.doc,.docx,.xls,.xlsx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ikonMime: function (m) { m = String(m || ''); return /^video\//.test(m) ? 'video' : /^image\//.test(m) ? 'image' : /pdf/.test(m) ? 'file-text' : /sheet|excel/.test(m) ? 'file-spreadsheet' : 'paperclip'; },
  /** Unggah video bertahap (potongan 4 MB) agar tidak terbentur batas ukuran permintaan Apps Script. onProgres(persen). */
  /** v2.9: batas berkas dokumen (PDF/gambar) lewat jalur bertahap — Pengaturan BERKAS_MAKS_MB (default 25). */
  maksBerkasMB: function () { return Number(((Sesi.boot && Sesi.boot.konfig) || {}).BERKAS_MAKS_MB || 25); },
  unggahVideo: function (file, modul, kapalId, onProgres, refId) {
    var maks = this.maksVideoMB() * 1048576, mime = file.type || 'video/mp4';
    if (!this.bolehVideo(modul)) return Promise.reject(new ApiError('VALIDATION', 'Video hanya untuk berkas bukti (inspeksi, temuan, tindak lanjut, perbaikan, docking).'));
    if (file.size > maks) return Promise.reject(new ApiError('VALIDATION', 'Ukuran video maksimal ' + this.maksVideoMB() + ' MB. Rekam lebih singkat atau pakai resolusi 720p.'));
    return this.unggahBertahap(file, modul, kapalId, onProgres, refId, mime);
  },
  /** Unggah bertahap (potongan 4 MB) lewat sesi resumable Drive: video, dan sejak v2.9 juga PDF/gambar > 5 MB. */
  unggahBertahap: function (file, modul, kapalId, onProgres, refId, mime) {
    mime = mime || file.type || 'application/pdf';
    if (navigator.onLine === false) return Promise.reject(new ApiError('VALIDATION', 'Unggah berkas besar memerlukan koneksi internet.'));
    var baca = function (blob) { return new Promise(function (ok, gagal) { var r = new FileReader(); r.onload = function () { ok(String(r.result).split(',')[1] || ''); }; r.onerror = gagal; r.readAsDataURL(blob); }); };
    return T('berkas.videoMulai', { modul: modul, kapal_id: kapalId || '', ref_id: refId || '', nama: file.name, mime: mime, ukuran: file.size }, { sesudah: [] }).then(function (s) {
      var uk = s.potong || 4194304;
      var kirim = function (mulai, coba) {
        return baca(file.slice(mulai, Math.min(file.size, mulai + uk))).then(function (data) {
          return T('berkas.videoPotong', { upload_id: s.upload_id, mulai: mulai, data: data }, { sesudah: [] });
        }).then(function (r) {
          if (onProgres) onProgres(Math.min(100, Math.round((r.selesai ? file.size : r.diterima) / file.size * 100)));
          return r.selesai ? r : kirim(r.diterima, 0);
        }, function (er) { if ((coba || 0) < 2 && er.code !== 'VALIDATION' && er.code !== 'FORBIDDEN') return kirim(mulai, (coba || 0) + 1); throw er; });
      };
      return kirim(0, 0);
    });
  },
  unggah: function (file, modul, kapalId, onProgres, refId) {
    var self = this;
    if (this.apakahVideo(file)) return this.unggahVideo(file, modul, kapalId, onProgres, refId);
    var dok = this.bolehVideo(modul) && this.apakahDokumen(file);
    if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(file.type) && !dok) return Promise.reject(new ApiError('VALIDATION', this.bolehVideo(modul) ? 'Hanya foto (JPG/PNG/WEBP), video, PDF, Word, atau Excel.' : 'Hanya JPG, PNG, WEBP, atau PDF.'));
    var maksB = this.maksBerkasMB() * 1048576, mimeDok = dok ? (file.type && !/octet-stream/.test(file.type) ? file.type : self.MIME_DOK[String(file.name).split('.').pop().toLowerCase()]) : file.type;
    // v2.9: PDF/dokumen > 5 MB (mis. scan sertifikat) langsung lewat jalur bertahap, maks BERKAS_MAKS_MB.
    if (!/^image\//.test(file.type) && file.size > self.maks) {
      if (file.size > maksB) return Promise.reject(new ApiError('VALIDATION', 'Ukuran berkas maksimal ' + this.maksBerkasMB() + ' MB (Pengaturan › BERKAS_MAKS_MB). Kecilkan PDF dulu, mis. cetak ulang ke PDF 150 dpi.'));
      return this.unggahBertahap(file, modul, kapalId, onProgres, refId, mimeDok);
    }
    return this.kompres(file).then(function (data) {
      if (dok && /^data:;base64,|^data:application\/octet-stream;/.test(data)) data = data.replace(/^data:[^;]*;/, 'data:' + mimeDok + ';');
      if (data.length * 0.75 > self.maks) {
        if (file.size <= maksB) return self.unggahBertahap(file, modul, kapalId, onProgres, refId, mimeDok);
        throw new ApiError('VALIDATION', 'Ukuran berkas maksimal ' + self.maksBerkasMB() + ' MB.');
      }
      return T('berkas.unggah', { modul: modul, kapal_id: kapalId || '', ref_id: refId || '', data: data, nama: file.name });
    });
  },
  /** v2.10: alamat dokumen di Google Drive (dibuka langsung; perlu akses ke folder FLEETIQ › Berkas di Drive pemilik). */
  urlDrive: function (id) { return 'https://drive.google.com/file/d/' + encodeURIComponent(id) + '/view'; },
  tautanDrive: function (id, teks, kls) { return '<a class="tautan-drive ' + (kls || '') + '" href="' + this.urlDrive(id) + '" target="_blank" rel="noopener" title="Buka dokumen di Google Drive">' + ikon('external-link', 'ik-s') + esc(teks || 'Buka') + '</a>'; },
  chip: function (id, nama, mime) { return '<span class="bk" data-bk="' + esc(id) + '">' + ikon(this.apakahVideo(mime) ? 'video' : 'file-text', 'ik-s') + '<a href="#" data-lihat-berkas="' + esc(id) + '" class="potong">' + esc(nama || id) + '</a><button type="button" class="tbl tbl-hantu tbl-kecil tbl-ikon" data-hapus-berkas="' + esc(id) + '" aria-label="Hapus">' + ikon('x', 'ik-s') + '</button></span>'; },
  /** Video & berkas besar: ambil per potongan lalu putar di jendela sendiri. */
  lihatBertahap: function (b, id, w) {
    var bagian = [], tulis = function (t) { try { if (w && w.document && w.document.body) w.document.body.innerHTML = '<p style="font-family:sans-serif;padding:20px">' + t + '</p>'; } catch (x) { } };
    var ambil = function (mulai) {
      tulis('Memuat ' + esc(b.nama_file) + '… ' + Math.round(mulai / Math.max(1, b.ukuran) * 100) + '%');
      return Q('berkas.ambilPotong', { berkas_id: id, mulai: mulai }, { paksa: true, ttl: 0 }).then(function (r) {
        var bin = atob(r.data), arr = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        bagian.push(arr); return r.selesai || !arr.length ? null : ambil(mulai + arr.length);
      });
    };
    return ambil(0).then(function () {
      var blob = new Blob(bagian, { type: b.mime }), url = URL.createObjectURL(blob);
      if (w && Berkas.apakahVideo(b.mime)) { w.document.open(); w.document.write('<!DOCTYPE html><title>' + esc(b.nama_file) + '</title><body style="margin:0;background:#111;display:grid;place-items:center;min-height:100vh"><video src="' + url + '" controls autoplay playsinline style="max-width:100%;max-height:100vh"></video>'); w.document.close(); }
      else if (w) w.location = url; else unduhBlob(blob, b.nama_file);
    });
  },
  lihat: function (id) {
    var w = window.open('', '_blank'); if (w) w.document.write('<p style="font-family:sans-serif;padding:20px">Memuat berkas…</p>');
    Q('berkas.ambil', { berkas_id: id }).then(function (b) {
      if (b.bertahap) return Berkas.lihatBertahap(b, id, w);
      var bin = atob(b.data.split(',')[1]), arr = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      var url = URL.createObjectURL(new Blob([arr], { type: b.mime }));
      if (w) w.location = url; else unduhBlob(new Blob([arr], { type: b.mime }), b.nama_file);
    }).catch(function (e) { if (w) w.close(); Toast.galat(e); });
  },
  /** Pasang pengunggah pada semua input[data-berkas] di root (delegasi). */
  pasang: function (root) {
    root.addEventListener('change', function (e) {
      var inp = e.target.closest('input[data-berkas]'); if (!inp || !inp.files.length) return;
      var k = inp.getAttribute('data-berkas'), fld = inp.closest('.fld'), hid = fld.querySelector('input[name="' + k + '"]'), daftar = fld.querySelector('[data-daftar]'), lbl = inp.closest('.unggah');
      var files = Array.prototype.slice.call(inp.files); lbl.classList.add('sibuk');
      var span = lbl.querySelector('span'), teks = span.textContent; span.textContent = 'Mengunggah…';
      Promise.all(files.map(function (f) { return Berkas.unggah(f, inp.getAttribute('data-modul'), inp.getAttribute('data-kapal'), function (pr) { span.textContent = 'Mengunggah… ' + pr + '%'; }).then(function (r) { return { id: r.berkas_id, nama: r.nama_file, mime: r.mime }; }); }))
        .then(function (hs) {
          var ada = hid.value ? hid.value.split(',') : [];
          if (!inp.multiple) { ada = []; daftar.innerHTML = ''; }
          hs.forEach(function (h) { ada.push(h.id); daftar.insertAdjacentHTML('beforeend', Berkas.chip(h.id, h.nama, h.mime)); });
          hid.value = ada.join(','); fld.classList.remove('salah');
        }).catch(function (er) { Toast.galat(er); })
        .then(function () { lbl.classList.remove('sibuk'); span.textContent = teks; inp.value = ''; });
    });
    root.addEventListener('click', function (e) {
      var l = e.target.closest('[data-lihat-berkas]'); if (l) { e.preventDefault(); Berkas.lihat(l.getAttribute('data-lihat-berkas')); return; }
      var h = e.target.closest('[data-hapus-berkas]'); if (!h) return; e.preventDefault();
      var fld = h.closest('.fld'), hid = fld.querySelector('input[type=hidden]'), id = h.getAttribute('data-hapus-berkas');
      hid.value = hid.value.split(',').filter(function (x) { return x && x !== id; }).join(','); h.closest('.bk').remove();
    });
  }
};

/* ======================= Tabel ======================= */
/** spec: { kolom: [{ k, l, f(row) → html, kls, urut (default true), csv(row) }], rows, kunci, klik(row), niat(row) → [aksi, payload] (ambil-lebih-dulu detail), kosong (html), batas (100), id (simpan urutan di HST), kartuM (default true), padat } */
var Tabel = {
  pasang: function (wadah, spec) {
    if (!wadah) return null;
    var st = spec.id ? (HST['tabel:' + spec.id] = HST['tabel:' + spec.id] || {}) : {};
    var t = { spec: spec, rows: spec.rows || [], tampil: spec.batas || 100, st: st };
    t.set = function (rows) { t.rows = rows; t.tampil = spec.batas || 100; gambar(); };
    function gambar() {
      var rows = st.urut ? urutkan(t.rows, (spec.kolom.filter(function (k) { return k.k === st.urut; })[0] || {}).nilai || st.urut, st.arah) : t.rows;
      t.terurut = rows;
      if (!rows.length) { wadah.innerHTML = spec.kosong || Kosong.html('list-filter', 'Tidak ada data', 'Ubah filter atau tambahkan data baru.'); return; }
      var h = '<div class="tabel-wadah m-polos"><table class="tb ' + (spec.kartuM === false ? '' : 'kartu-m ') + (spec.padat ? 'tb-padat' : '') + '"><thead><tr>' +
        spec.kolom.map(function (k) { var bisa = k.urut !== false && k.k; return '<th class="' + (k.kls || '') + (bisa ? ' urut' : '') + '"' + (bisa ? ' data-urut="' + k.k + '"' : '') + '>' + esc(k.l) + (st.urut === k.k ? '<span class="panah">' + (st.arah > 0 ? '▲' : '▼') + '</span>' : '') + '</th>'; }).join('') +
        '</tr></thead><tbody>' + rows.slice(0, t.tampil).map(function (r, i) {
          return '<tr' + (spec.klik ? ' class="klik" data-baris="' + i + '" tabindex="0"' : '') + '>' + spec.kolom.map(function (k) {
            return '<td class="' + (k.kls || '') + '" data-l="' + esc(k.l) + '">' + (k.f ? k.f(r) : esc(r[k.k])) + '</td>';
          }).join('') + '</tr>';
        }).join('') + '</tbody></table></div>' +
        '<div class="tabel-kaki"><span>' + (rows.length > t.tampil ? 'Menampilkan ' + t.tampil + ' dari ' + rows.length : rows.length + ' baris') + '</span>' +
        (rows.length > t.tampil ? '<button class="tbl tbl-kecil" data-lebih>Tampilkan ' + Math.min(200, rows.length - t.tampil) + ' lagi</button>' : '') + '</div>';
      wadah.innerHTML = h;
    }
    wadah.onclick = function (e) {
      var th = e.target.closest('th[data-urut]'); if (th) { var k = th.getAttribute('data-urut'); st.arah = st.urut === k ? -st.arah : 1; st.urut = k; gambar(); return; }
      if (e.target.closest('[data-lebih]')) { t.tampil += 200; gambar(); return; }
      if (e.target.closest('a,button,input,select,label')) return;
      var tr = e.target.closest('tr[data-baris]'); if (tr && spec.klik) spec.klik(t.terurut[+tr.getAttribute('data-baris')], e);
    };
    wadah.onkeydown = function (e) { if (e.key === 'Enter') { var tr = e.target.closest('tr[data-baris]'); if (tr && spec.klik) spec.klik(t.terurut[+tr.getAttribute('data-baris')], e); } };
    if (spec.niat) {                       // ambil-lebih-dulu data detail saat kursor diam di baris (120 ms) atau jari menyentuh baris
      var tunda = null, sudah = {};
      var ambil = function (tr) { var r = tr && t.terurut[+tr.getAttribute('data-baris')], x = r && spec.niat(r); if (!x) return; var k = Data.kunci(x[0], x[1]); if (Date.now() - (sudah[k] || 0) < 30000) return; sudah[k] = Date.now(); Data.prefetch([x], true); };
      wadah.onmouseover = function (e) { var tr = e.target.closest('tr[data-baris]'); clearTimeout(tunda); if (tr) tunda = setTimeout(function () { ambil(tr); }, 120); };
      wadah.onmouseleave = function () { clearTimeout(tunda); };
      wadah.ontouchstart = function (e) { ambil(e.target.closest('tr[data-baris]')); };
      wadah.onfocusin = function (e) { ambil(e.target.closest('tr[data-baris]')); };
    }
    gambar();
    return t;
  }
};
var Kosong = {
  html: function (ik, judul, pesan, tombol) { return '<div class="kosong">' + ikon(ik || 'ship-wheel', 'ik-xl') + '<h3>' + esc(judul) + '</h3><p>' + (pesan || '') + '</p>' + (tombol || '') + '</div>'; }
};
var Kerangka = {
  html: function (jenis) {
    if (jenis === 'kartu') return '<div class="skel"><i style="height:44px;width:40%"></i><div class="grid g4"><i style="height:128px"></i><i style="height:128px"></i><i style="height:128px"></i><i style="height:128px"></i></div><div class="grid g-utama"><i style="height:420px"></i><i style="height:420px"></i></div></div>';
    if (jenis === 'form') return '<div class="skel"><i style="height:44px;width:50%"></i><div class="grid" style="grid-template-columns:280px 1fr"><i style="height:380px"></i><i style="height:520px"></i></div></div>';
    return '<div class="skel"><i style="height:44px;width:36%"></i><i style="height:70px"></i><i style="height:460px"></i></div>';
  }
};

/* ======================= Router ======================= */
var Hal = {};
var HST = {};
var Router = {
  seq: 0, ctx: null, tertunda: false,
  daftar: function (id, def) { Hal[id] = def; },
  parse: function () {
    var h = location.hash.replace(/^#\/?/, ''), bag = h.split('?'), parts = bag[0].split('/').filter(Boolean).map(decodeURIComponent), q = {};
    new URLSearchParams(bag[1] || '').forEach(function (v, k) { q[k] = v; });
    return { id: parts[0] || '', param: parts.slice(1), q: q };
  },
  pergi: function (href) { if (location.hash === href) this.tampilkan(); else location.hash = href; },
  /** Daftar baca halaman aktif (dikirim sebagai _sesudah saat menulis). */
  muatKini: function () { var c = this.ctx; if (!c || !c.def.muat) return []; try { return c.def.muat(c.q, c.param).slice(0, 6); } catch (e) { return []; } },
  tampilkan: function (opsi) {
    opsi = opsi || {};
    if (!Sesi.boot) return;
    var r = this.parse(); if (!r.id) { location.replace('#/' + Sesi.halamanAwal()); return; }
    var def = Hal[r.id];
    if (!def || (def.menu !== false && !Sesi.punyaMenu(r.id))) def = Hal.__404;
    var self = this, my = ++this.seq, wadah = $('#isi');
    var ctx = {
      id: r.id, param: r.param, q: r.q, def: def, el: document.createElement('div'), aksi: {}, _nanti: [],
      st: HST[r.id] = HST[r.id] || {},
      basi: function () { return my !== self.seq; },
      nanti: function (fn) { this._nanti.push(fn); },
      muatUlang: function () { self.tampilkan({ diam: true }); },
      pergi: function (q) { self.pergi('#/' + r.id + (r.param.length ? '/' + r.param.map(encodeURIComponent).join('/') : '') + qs(q)); }
    };
    ctx.el.className = 'hal';
    if (!opsi.diam) Shell.tandaiMenu(r.id);
    document.title = (def.judul ? (typeof def.judul === 'function' ? def.judul(ctx) : def.judul) + ' · ' : '') + 'FLEETIQ';
    var tSkel = null;
    if (!opsi.diam) tSkel = setTimeout(function () { if (my === self.seq) { wadah.classList.remove('memuat-ulang'); wadah.innerHTML = Kerangka.html(def.kerangka); } }, 90);
    else wadah.classList.add('memuat-ulang');
    var gulir = window.scrollY;
    Promise.resolve().then(function () { return def.render(ctx); }).then(function () {
      if (ctx.basi()) return;
      clearTimeout(tSkel); wadah.classList.remove('memuat-ulang');
      wadah.replaceChildren(ctx.el); self.ctx = ctx; document.body.setAttribute('data-hal', r.id + (r.param.length ? '-detail' : ''));
      ctx._nanti.forEach(function (fn) { try { fn(); } catch (e) { console.error(e); } });
      if (opsi.diam) window.scrollTo(0, gulir); else if (!opsi.tetap) window.scrollTo(0, 0);
    }).catch(function (er) {
      if (ctx.basi()) return; clearTimeout(tSkel); wadah.classList.remove('memuat-ulang'); self.ctx = ctx;
      console.error(er);
      if (opsi.diam) { Toast.galat(er); return; }
      ctx.el.innerHTML = '<div class="kartu">' + Kosong.html(er.code === 'JARINGAN' ? 'wifi-off' : 'circle-alert', er.code === 'JARINGAN' ? 'Tidak dapat terhubung' : er.code === 'FORBIDDEN' ? 'Akses ditolak' : 'Gagal memuat halaman',
        esc(er.message || 'Terjadi kesalahan.'), '<button class="tbl tbl-utama" data-aksi="__ulang">' + ikon('refresh-cw') + 'Coba lagi</button>') + '</div>';
      ctx.aksi.__ulang = function () { self.tampilkan(); };
      wadah.replaceChildren(ctx.el);
    });
  },
  segarkanDiam: debounce(function () {
    var c = Router.ctx; if (!c || c.basi()) return;
    if (Laci.tumpuk.length || c.tahan) { Router.tertunda = true; return; }
    var a = document.activeElement; if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && $('#isi').contains(a)) { Router.tertunda = true; return; }
    Router.tampilkan({ diam: true });
  }, 120)
};
Router.daftar('__404', { judul: 'Tidak ditemukan', menu: false, render: function (ctx) {
  ctx.el.innerHTML = '<div class="kartu">' + Kosong.html('compass', 'Halaman tidak ditemukan', 'Halaman ini tidak ada atau Anda tidak memiliki akses.', '<a class="tbl tbl-utama" href="#/' + Sesi.halamanAwal() + '">' + ikon('house') + 'Ke beranda</a>') + '</div>';
} });

/* ======================= IndexedDB kecil (templat & draf offline) ======================= */
var Lokal = {
  _db: null,
  db: function () {
    var self = this; if (this._db) return this._db;
    this._db = new Promise(function (ok, gagal) {
      if (!window.indexedDB) return gagal(new Error('IndexedDB tidak tersedia'));
      var r = indexedDB.open('fleetiq', 2);
      r.onupgradeneeded = function () { var d = r.result; ['templat', 'draf', 'cache'].forEach(function (s) { if (!d.objectStoreNames.contains(s)) d.createObjectStore(s); }); };
      r.onsuccess = function () { ok(r.result); }; r.onerror = function () { gagal(r.error); };
    });
    return this._db;
  },
  _tx: function (store, mode, fn) { return this.db().then(function (d) { return new Promise(function (ok, gagal) { var t = d.transaction(store, mode), s = t.objectStore(store), r = fn(s); t.oncomplete = function () { ok(r && r.result); }; t.onerror = function () { gagal(t.error); }; }); }); },
  ambil: function (store, k) { return this._tx(store, 'readonly', function (s) { return s.get(k); }).catch(function () { return null; }); },
  simpan: function (store, k, v) { return this._tx(store, 'readwrite', function (s) { return s.put(v, k); }).catch(function () { }); },
  hapus: function (store, k) { return this._tx(store, 'readwrite', function (s) { return s.delete(k); }).catch(function () { }); },
  kunci: function (store) { return this._tx(store, 'readonly', function (s) { return s.getAllKeys(); }).catch(function () { return []; }); }
};

/* ======================= Bantuan halaman ======================= */
/** Ganti query halaman aktif tanpa memuat ulang (filter klien = 0 panggilan, URL tetap bisa dibagikan). */
function gantiQ(ctx, q) {
  ctx.q = q; Object.keys(q).forEach(function (k) { if (kosong(q[k])) delete q[k]; });
  try { history.replaceState(null, '', '#/' + ctx.id + (ctx.param.length ? '/' + ctx.param.map(encodeURIComponent).join('/') : '') + qs(q)); } catch (e) { }
}
/** Buka detail dari ?buka=ID sekali saja (parameter dihapus agar penyegaran diam tidak membukanya lagi). */
function bukaDariQ(ctx, kunci, fn) {
  var v = ctx.q[kunci]; if (!v) return;
  var q = Object.assign({}, ctx.q); delete q[kunci]; gantiQ(ctx, q);
  ctx.nanti(function () { fn(v); });
}
/** Pilihan kapal dalam cakupan pengguna: [[id, nama]]. */
function opsiKapal() { return (Sesi.boot ? Sesi.boot.kapal : []).map(function (k) { return [k.kapal_id, k.nama_kapal]; }); }
function opsiJabatan() { return (Sesi.boot ? Sesi.boot.jabatan : []).slice().sort(function (a, b) { return a.urut - b.urut; }).map(function (j) { return [j.kode, j.nama]; }); }
function opsiLabel(jenis) { var o = LABEL[jenis] || {}; return Object.keys(o).map(function (k) { return [k, o[k]]; }); }
/** Kotak pilih kecil untuk bar filter. */
/** v2.12: pilihan "Sumber" temuan = seluruh jenis inspeksi (termasuk kategori tambahan) + sumber non-inspeksi. */
function opsiSumberTemuan() {
  var j = ((Sesi.boot && Sesi.boot.jenis_inspeksi) || []).map(function (x) { return [x.kode, x.nama]; });
  if (!j.length) j = Object.keys(LABEL.jenis_inspeksi || {}).map(function (k) { return [k, LABEL.jenis_inspeksi[k]]; });
  return j.concat([['LAPORAN_KERUSAKAN', 'Laporan kerusakan'], ['SEA_TRIAL', 'Sea trial (menu Docking)'], ['DOCKING', 'Docking (menu Docking)'], ['AUDIT', 'Audit (impor rekap)']]);
}
function pilihFilter(nama, label, opsi, v, aksi) {
  return '<div class="fld"><label>' + esc(label) + '</label><select class="in" name="' + nama + '" data-ubah="' + (aksi || 'saring') + '"><option value="">Semua</option>' +
    opsi.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (String(x[0]) === String(v || '') ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select></div>';
}
/** v2.7: filter pilihan ganda. opsi [[nilai, label, jumlah?]], dipilih = array nilai. Aksi halaman: pgUbah (centang), pgSemua, pgKosong, pgHapus (chip). */
var PilihGanda = {
  ringkas: function (dipilih, kosong) { return !dipilih.length ? (kosong || 'Semua') : dipilih.length === 1 ? dipilih[0] : dipilih.length + ' jenis dipilih'; },
  html: function (nama, label, opsi, dipilih, o) {
    o = o || {}; dipilih = dipilih || [];
    return '<div class="fld pg" data-pg="' + esc(nama) + '"><label>' + esc(label) + '</label><details class="pg-d">' +
      '<summary class="in pg-ring' + (dipilih.length ? ' terisi' : '') + '" data-pg-ring>' + esc(PilihGanda.ringkas(dipilih, o.kosong)) + '</summary>' +
      '<div class="pg-panel">' + (opsi.length > 6 ? '<div class="pg-cari in-ikon">' + ikon('search', 'ik-s') + '<input class="in" type="search" placeholder="' + esc(o.cari || 'Cari…') + '" data-ketik="pgCari" data-pg-cari></div>' : '') +
      '<div class="pg-daftar">' + (opsi.length ? opsi.map(function (x) {
        return '<label class="pg-opsi" data-teks="' + esc(String(x[1]).toLowerCase()) + '"><input type="checkbox" name="' + esc(nama) + '" value="' + esc(x[0]) + '" data-ubah="pgUbah"' + (dipilih.indexOf(x[0]) >= 0 ? ' checked' : '') + '>' +
          '<span>' + esc(x[1]) + '</span>' + (x[2] != null ? '<small>' + x[2] + '</small>' : '') + '</label>';
      }).join('') : '<p class="redup kecil" style="padding:8px">Tidak ada pilihan.</p>') + '</div>' +
      '<div class="pg-kaki"><button type="button" class="tbl tbl-kecil" data-aksi="pgSemua" data-pg-nama="' + esc(nama) + '">Pilih semua</button><button type="button" class="tbl tbl-kecil" data-aksi="pgKosong" data-pg-nama="' + esc(nama) + '">Kosongkan</button><button type="button" class="tbl tbl-kecil tbl-utama" data-aksi="pgTutup">Selesai</button></div>' +
      '</div></details></div>';
  },
  chip: function (nama, dipilih) {
    return dipilih.map(function (v) { return '<span class="pg-chip">' + esc(v) + '<button type="button" data-aksi="pgHapus" data-pg-nama="' + esc(nama) + '" data-v="' + esc(v) + '" aria-label="Hapus ' + esc(v) + '">×</button></span>'; }).join('');
  },
  nilai: function (wadah, nama) { return [].slice.call(wadah.querySelectorAll('.pg[data-pg="' + nama + '"] input[type=checkbox]:checked')).map(function (c) { return c.value; }); },
  /** Pasang aksi standar pada ctx.aksi; ubah(dipilih) dipanggil setiap pilihan berubah. */
  pasang: function (ctx, wadah, nama, o) {
    var sinkron = function () {
      var v = PilihGanda.nilai(wadah, nama), r = wadah.querySelector('.pg[data-pg="' + nama + '"] [data-pg-ring]');
      if (r) { r.textContent = PilihGanda.ringkas(v, o.kosong); r.classList.toggle('terisi', !!v.length); }
      o.ubah(v);
    };
    var semua = function (cek) { [].slice.call(wadah.querySelectorAll('.pg[data-pg="' + nama + '"] .pg-opsi')).forEach(function (l) { if (cek && l.hidden) return; l.querySelector('input').checked = cek; }); sinkron(); };
    ctx.aksi.pgUbah = sinkron;
    ctx.aksi.pgSemua = function () { semua(true); };
    ctx.aksi.pgKosong = function () { semua(false); };
    ctx.aksi.pgTutup = function (el) { var d = el.closest('details'); if (d) d.open = false; };
    ctx.aksi.pgHapus = function (el) { var c = wadah.querySelector('.pg[data-pg="' + nama + '"] input[value="' + (window.CSS && CSS.escape ? CSS.escape(el.getAttribute('data-v')) : el.getAttribute('data-v')) + '"]'); if (c) { c.checked = false; sinkron(); } };
    ctx.aksi.pgCari = function (el) { var t = el.value.toLowerCase(); [].slice.call(el.closest('.pg').querySelectorAll('.pg-opsi')).forEach(function (l) { l.hidden = t && l.getAttribute('data-teks').indexOf(t) < 0; }); };
  }
};
document.addEventListener('click', function (e) { [].slice.call(document.querySelectorAll('details.pg-d[open]')).forEach(function (d) { if (!d.contains(e.target)) d.open = false; }); });
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') [].slice.call(document.querySelectorAll('details.pg-d[open]')).forEach(function (d) { d.open = false; }); });
function cariFilter(v, ph, aksi) { return '<div class="cari-kecil">' + ikon('search') + '<input class="in" type="search" name="q" placeholder="' + esc(ph || 'Cari…') + '" value="' + esc(v || '') + '" data-ketik="' + (aksi || 'cari') + '"></div>'; }
var KATEGORI = {
  ASURANSI: 'Asuransi', ISM: 'ISM Code', ISPS: 'ISPS Code', IZIN: 'Perizinan', KESEHATAN: 'Kesehatan', KLAS: 'Klasifikasi', MLC: 'MLC', OPERASIONAL: 'Operasional',
  SERVIS_FFA: 'Servis Alat Pemadam', SERVIS_LSA: 'Servis Alat Keselamatan', STATUS_HUKUM: 'Status Hukum', STATUTORI: 'Statutori',
  COC: 'Kompetensi (COC)', COC_RADIO: 'Radio (GMDSS)', COP: 'Keterampilan (COP)', COP_KAPAL_PENUMPANG: 'COP Kapal Penumpang', COP_RATING: 'COP Rating', IDENTITAS: 'Identitas'
};
/** Render ulang halaman aktif dari cache (setelah tulis, data sudah ikut di _sesudah: 0 panggilan tambahan). */
function segarkanHalaman() { var c = Router.ctx; if (c && !c.basi()) c.muatUlang(); }
/** _sesudah = baca halaman aktif + baca tambahan (mis. data laci detail yang akan dibuka lagi). */
function sesudahPlus(tambahan) { var a = Router.muatKini().slice(0, 6 - tambahan.length), k = a.map(function (x) { return Data.kunci(x[0], x[1]); }); tambahan.forEach(function (x) { if (k.indexOf(Data.kunci(x[0], x[1])) < 0) a.push(x); }); return a; }
/** Tidak ada form yang dikirim cara lama: Enter di form modal = klik tombol utama modal. */
document.addEventListener('submit', function (e) {
  e.preventDefault();
  var f = e.target; if (f.hasAttribute('data-kirim') || f.onsubmit) return;
  var lp = f.closest('.lapis'), b = lp && lp.querySelector('.modal-kaki .tbl-utama:not([disabled])'); if (b) b.click();
});
