/* FLEETIQ — kerangka aplikasi: menu, header, login, boot tanpa menunggu, notifikasi, pencarian, PWA. */
'use strict';
var MENU_DEF = [
  { id: 'dashboard', l: 'Dashboard', i: 'layout-dashboard', g: 1, img: 'dashboard' }, { id: 'kapal', l: 'Kapal', i: 'ship', g: 1, img: 'kapal' }, { id: 'sertifikat', l: 'Sertifikat Kapal', i: 'badge-check', g: 1, img: 'sertifikat' },
  { id: 'kru', l: 'Kru', i: 'users', g: 1, img: 'kru' }, { id: 'buku-pelaut', l: 'Buku Pelaut', i: 'book-user', g: 1 }, { id: 'inspeksi', l: 'Inspeksi', i: 'clipboard-check', g: 1, img: 'inspeksi' },
{ id: 'temuan', l: 'Temuan & Tindak Lanjut', i: 'triangle-alert', g: 1 }, { id: 'safety', l: 'Safety Matter', i: 'life-buoy', g: 1 },
  { id: 'inventaris', l: 'Inventaris', i: 'package', g: 2, img: 'inventaris' }, { id: 'perawatan', l: 'Perawatan & Perbaikan', i: 'wrench', g: 2 }, { id: 'docking', l: 'Docking', i: 'anchor', g: 2 },
  { id: 'operasional', l: 'Operasional & BBM', i: 'fuel', g: 2, img: 'bbm' }, { id: 'hso', l: 'Hari Siap Operasi (HSO)', i: 'calendar-check', g: 2, img: 'kinerja' },
  { id: 'laporan', l: 'Laporan', i: 'chart-column', g: 3, img: 'p2p' }, { id: 'mercusuar', l: 'Rekap Mercusuar', i: 'lighthouse', g: 3 }, { id: 'notifikasi', l: 'Notifikasi', i: 'bell', g: 3, img: 'notifikasi' }, { id: 'master', l: 'Master Data', i: 'database', g: 3, img: 'master' }, { id: 'regulasi', l: 'Regulasi', i: 'book-open', g: 3 },
  { id: 'pengguna', l: 'Pengguna', i: 'user-cog', g: 3 }, { id: 'audit', l: 'Audit Log', i: 'history', g: 3 }, { id: 'pengaturan', l: 'Pengaturan', i: 'settings', g: 3 },
  { id: 'formulir', l: 'Template Formulir', i: 'layout-template', g: 3 }
];
var MENU_PETA = {}; MENU_DEF.forEach(function (m) { MENU_PETA[m.id] = m; });
/** v2.10: ikon menu berpetak — gambar ikon FLEETIQ (img/menu) bila ada, selain itu ikon garis berwarna navy. */
function ikonMenu(m) { return '<span class="ik-menu">' + (m.img ? '<img src="./img/menu/' + m.img + '.png" alt="" width="24" height="24" decoding="async">' : ikon(m.i)) + '</span>'; }

/* ======================= Shell ======================= */
var Shell = {
  terpasang: false,
  gambar: function () {
    var b = Sesi.boot, me = b.me;
    $('#app').innerHTML =
      '<div class="progres-atas" id="progres"></div>' +
      '<div class="tata"><aside class="sisi" id="sisi" aria-label="Menu utama"></aside>' +
        '<div class="utama">' +
        '<header class="hdr">' +
          '<a class="logo" href="#/' + Sesi.halamanAwal() + '" aria-label="FLEETIQ beranda"><img class="logo-ikon" src="./img/app-icon.webp" alt="" width="34" height="34"><b>FLEET<em>IQ</em></b><small>Fleet Management &amp; Monitoring System</small></a>' +
          '<div class="sapa" id="sapa"></div>' +
          '<div class="cari" id="cari">' + ikon('search') + '<input type="search" id="cariInput" placeholder="Cari kapal, kru, sertifikat, inspeksi, temuan…" autocomplete="off" aria-label="Pencarian global"><div class="cari-hasil sembunyi" id="cariHasil"></div></div>' +
          '<div class="hdr-aksi">' +
            '<button class="tbl tbl-hantu tbl-ikon sembunyi tbl-cari-m" data-aksi="cariMobile" aria-label="Cari">' + ikon('search') + '</button>' +
          (Sesi.boleh('INSPEKSI', 'tambah') ? '<button class="tbl tbl-utama tbl-lebar" data-aksi="inspeksiBaru">' + ikon('clipboard-check') + 'Inspeksi Baru</button>' : '') +
            '<button class="tbl tbl-lebar" data-aksi="tambah">' + ikon('plus') + 'Tambah</button>' +
          (Sesi.punyaMenu('notifikasi') ? '<button class="lonceng" data-aksi="lonceng" aria-label="Notifikasi">' + ikon('bell', 'ik-l') + '<span class="titik sembunyi" id="titikNotif"></span></button>' : '') +
            '<button class="profil" data-aksi="profil" aria-label="Menu akun">' + avatarHtml(me) + '<span class="teks"><b>' + esc(me.nama) + '</b><small>' + esc(me.peran_nama || me.peran) + '</small></span>' + ikon('chevron-down', 'ik-s') + '</button>' +
          '</div>' +
        '</header>' +
        '<div id="pitaJaringan"></div><main id="isi" tabindex="-1"></main>' +
        '<footer class="kaki"><span id="jamKaki"></span><a href="#" data-aksi="bantuan">' + ikon('circle-help', 'ik-s') + ' Bantuan</a></footer></div></div>' +
      '<nav class="bawah" id="bawah" aria-label="Navigasi bawah"></nav>' +
      '<div class="toasts" id="toasts" aria-live="polite"></div>';
    Muat.el = $('#progres');
    this.gambarMenu();
    if (localStorage.getItem('fiq_ciut') === '1') document.body.classList.add('ciut');
    if (!this.terpasang) {
      this.terpasang = true;
      delegasi(document.body, function () { return Router.ctx && Router.ctx.el.isConnected ? Object.assign({}, Shell.aksi, Router.ctx.aksi) : Shell.aksi; });
      Berkas.pasang(document.body);
      window.addEventListener('hashchange', function () { $$('.menu-tarik').forEach(function (m) { m.remove(); }); if (Laci.tumpuk.length) { Router.tertunda = false; Laci.tutupSemua(); } Router.tampilkan(); Notif.tandaiDilihat(location.hash); });
      Cari.pasang(); this.niatPrefetch();
      // v2.3: header halaman diringkas saat digulir (histeresis agar tidak berkedip saat tinggi header berubah)
      var gulirHal = function () { var y = window.scrollY || 0, b = document.body, on = b.classList.contains('gulir-hal'); if (!on && y > 96) b.classList.add('gulir-hal'); else if (on && y < 8) b.classList.remove('gulir-hal'); };
      window.addEventListener('scroll', gulirHal, { passive: true }); gulirHal();
      window.addEventListener('online', function () { API.putus = false; Shell.statusJaringan(); window.Inspeksi_sinkron && window.Inspeksi_sinkron(); });
      window.addEventListener('offline', function () { Shell.statusJaringan(); });
    } else Cari.pasang();
    this.jam(); clearInterval(this._jam); this._jam = setInterval(this.jam, 30000);
    this.perbaruiLonceng(b.notif_belum || 0);
    this.statusJaringan();
  },
  gambarMenu: function () {
    var menu = Sesi.boot.menu, g = 0,
      h = '<a class="sisi-merek" href="#/' + Sesi.halamanAwal() + '" aria-label="FLEETIQ beranda"><img class="merek-ikon" src="./img/app-icon.webp" alt="" width="46" height="46"><span class="lbl"><b class="merek-kata">FLEET<em>IQ</em></b><small>Fleet Management &amp; Monitoring System</small></span></a><nav>';
    MENU_DEF.forEach(function (m) {
      if (menu.indexOf(m.id) < 0) return;
      if (m.g !== g) { if (g) h += '<div class="pemisah"></div>'; if (m.g === 2) h += '<div class="grup-label">Teknis & Operasional</div>'; g = m.g; }
      h += '<a class="menu" href="#/' + m.id + '" data-menu="' + m.id + '" title="' + esc(m.l) + '">' + ikonMenu(m) + '<span class="lbl">' + esc(m.l) + '</span></a>';
    });
    h += '</nav>';
    // v2.8: kartu "Butuh bantuan?" dihapus; Bantuan tetap ada di kaki halaman dan menu profil
    h += '<button class="ciutkan" data-aksi="ciutkan">' + ikon('chevrons-left') + '<span class="lbl">Ciutkan</span></button>';
    $('#sisi').innerHTML = h;
    var bawah = ['dashboard', 'kapal', 'inspeksi', 'temuan'].filter(function (id) { return menu.indexOf(id) >= 0; });
    $('#bawah').innerHTML = bawah.map(function (id) { var m = MENU_PETA[id]; return '<a href="#/' + id + '" data-menu="' + id + '">' + ikonMenu(m) + '<span>' + esc(id === 'temuan' ? 'Temuan' : m.l) + '</span></a>'; }).join('') +
      '<button data-aksi="lainnya">' + ikon('ellipsis') + '<span>Lainnya</span></button>';
    if (Router.ctx) this.tandaiMenu(Router.ctx.id);
  },
  tandaiMenu: function (id) {
    $$('[data-menu]').forEach(function (a) { a.classList.toggle('aktif', a.getAttribute('data-menu') === id); a.toggleAttribute('aria-current', a.getAttribute('data-menu') === id); });
    var akt = $('#sisi a.menu.aktif'), nav = akt && akt.parentNode;     // v2.6: menu aktif selalu terlihat di sidebar yang bisa digulir
    if (nav && nav.scrollHeight > nav.clientHeight) { var a0 = akt.offsetTop - nav.offsetTop, a1 = a0 + akt.offsetHeight; if (a0 < nav.scrollTop || a1 > nav.scrollTop + nav.clientHeight) nav.scrollTop = a0 - nav.clientHeight / 2 + akt.offsetHeight / 2; }
  },
  jam: function () {
    var sp = $('#sapa'); if (sp && Sesi.boot) { var j = Number(jamWIT().slice(0, 2)), w = j < 11 ? 'pagi' : j < 15 ? 'siang' : j < 18 ? 'sore' : 'malam'; sp.innerHTML = '<b>Selamat ' + w + ', ' + esc(String(Sesi.boot.me.nama || '').split(' ')[0]) + ' <span aria-hidden="true">👋</span></b><small>' + tanggalPanjangWIT() + '</small>'; }
    var el = $('#jamKaki'); if (el) el.textContent = (((Sesi.boot && Sesi.boot.konfig) || {}).KUTIPAN_FOOTER || 'Laik laut hari ini, selamat sampai tujuan.') + ' • ' + tanggalPanjangWIT() + ' • ' + jamWIT() + ' WIT • FLEETIQ v' + VERSI; },
  perbaruiLonceng: function (n) { var t = $('#titikNotif'); if (!t) return; t.textContent = n > 99 ? '99+' : n; t.classList.toggle('sembunyi', !n); },
  statusJaringan: function () {
    var el = $('#pitaJaringan'); if (!el) return;
    var off = navigator.onLine === false || API.putus;
    el.innerHTML = off ? '<div class="pita-offline">' + ikon('cloud-off') + 'Offline — data yang tampil dari cache. Isian inspeksi tetap tersimpan di perangkat.</div>' : '';
  },
  niatPrefetch: function () {
    var niat = {};
    ['mouseover', 'touchstart', 'focusin'].forEach(function (ev) {
      document.addEventListener(ev, function (e) {
        var a = e.target.closest && e.target.closest('a[href^="#/"]'); if (!a || !Sesi.boot) return;
        var h = a.getAttribute('href').slice(2), bag = h.split('?'), parts = bag[0].split('/'), id = parts[0], d = Hal[id];
        if (!d || !d.muat || Date.now() - (niat[h] || 0) < 30000) return;
        var q = {}; new URLSearchParams(bag[1] || '').forEach(function (v, k) { q[k] = v; });
        niat[h] = Date.now(); try { Data.prefetch(d.muat(q, parts.slice(1)), true); } catch (x) { }
      }, { passive: true });
    });
  },
  menuLainnya: function () {
    var menu = Sesi.boot.menu;
    var rec = Laci.buka({ judul: 'Menu', isi: '<div class="grid g2 m2">' + MENU_DEF.filter(function (m) { return menu.indexOf(m.id) >= 0; }).map(function (m) {
      return '<a class="kartu kartu-isi baris" href="#/' + m.id + '" data-aksi="tutupNav" style="color:var(--cocoa);text-decoration:none">' + ikonMenu(m) + '<span class="tebal">' + esc(m.l) + '</span></a>';
    }).join('') + '</div>', aksi: { tutupNav: function (el) { rec.tutup(); location.hash = el.getAttribute('href'); } } });
  },
  aksi: {
    ciutkan: function () { document.body.classList.toggle('ciut'); localStorage.setItem('fiq_ciut', document.body.classList.contains('ciut') ? '1' : '0'); },
    lainnya: function () { Shell.menuLainnya(); },
    inspeksiBaru: function () { if (window.Inspeksi) Inspeksi.modalBaru(); },
    tambah: function (el) {
      var it = [];
      if (Sesi.boleh('INSPEKSI', 'tambah')) it.push({ t: 'Inspeksi baru', ikon: 'clipboard-check', fn: function () { Inspeksi.modalBaru(); } });
      if (Sesi.boleh('SERTIFIKAT', 'tambah')) it.push({ t: 'Sertifikat kapal', ikon: 'badge-check', fn: function () { Sertifikat.form(); } });
      if (Sesi.boleh('KRU', 'tambah')) it.push({ t: 'Kru', ikon: 'users', fn: function () { Kru.formKru(); } });
      if (Sesi.boleh('BUKU_PELAUT', 'tambah')) it.push({ t: 'Buku pelaut', ikon: 'book-user', fn: function () { Buku.form(); } });
      if (Sesi.boleh('SERTIFIKAT', 'tambah') || Sesi.boleh('SERTIFIKAT', 'ubah') || Sesi.boleh('KRU', 'tambah') || Sesi.boleh('KRU', 'ubah')) it.push({ t: 'Impor berkas massal', ikon: 'folder-up', fn: function () { location.hash = '#/impor-berkas'; } });
      if (Sesi.boleh('TEMUAN', 'tambah')) it.push({ t: 'Temuan / laporan kerusakan', ikon: 'triangle-alert', fn: function () { Temuan.form(); } });
      if (Sesi.boleh('PERAWATAN', 'tambah') && window.Perawatan) it.push({ t: 'Perbaikan / kerusakan', ikon: 'wrench', fn: function () { Perawatan.formPerbaikan({}); } });
      if (Sesi.boleh('INVENTARIS', 'tambah') && window.Inventaris) it.push({ t: 'Peralatan inventaris', ikon: 'package', fn: function () { Inventaris.form({}); } });
      if (Sesi.boleh('INVENTARIS', 'tambah') && window.Inventaris) it.push({ t: 'Kebutuhan pengadaan', ikon: 'send', fn: function () { Inventaris.formPengadaan({}); } });
      if (Sesi.boleh('DOCKING', 'tambah') && window.Docking) it.push({ t: 'Rencana docking', ikon: 'anchor', fn: function () { Docking.form({}); } });
      if (Sesi.boleh('KAPAL', 'tambah')) it.push({ t: 'Kapal', ikon: 'ship', fn: function () { Kapal.formData(); } });
      if (!it.length) it.push({ t: 'Tidak ada aksi tambah untuk peran Anda', fn: function () { } });
      menuTarik(el, it);
    },
    profil: function (el) {
      menuTarik(el, [
        { t: Sesi.boot.me.nama + ' (' + Sesi.boot.me.username + ')', ikon: 'user', fn: function () { Router.pergi('#/akun'); } }, '-',
        { t: 'Profil, foto & warna', ikon: 'user-cog', fn: function () { Router.pergi('#/akun'); } },
        { t: 'Ganti kata sandi', ikon: 'key-round', fn: function () { Layar.modalGantiSandi(); } }].concat(PWA.prompt ? [{ t: 'Pasang aplikasi di perangkat', ikon: 'download', fn: function () { PWA.pasang(); } }] : []).concat([
        { t: 'Bantuan', ikon: 'circle-help', fn: function () { Shell.aksi.bantuan(); } },
        { t: 'Segarkan data', ikon: 'refresh-cw', fn: function () { Data.hapusSemua(); Router.tampilkan(); Toast.info('Data dimuat ulang dari server.'); } },
        '-', { t: 'Keluar', ikon: 'log-out', bahaya: true, fn: function () { Layar.keluar(); } }
      ]));
    },
    lonceng: function (el) { Notif.panel(el); },
    cariMobile: function () { var c = $('#cari'); c.classList.add('buka'); $('#cariInput').focus(); },
    bantuan: function () {
      Laci.buka({ judul: 'Bantuan FLEETIQ', isi:
        '<p><b>Navigasi cepat.</b> Menu yang pernah dibuka tampil seketika dari cache dan diperbarui diam-diam di latar. Arahkan kursor ke menu untuk memuat lebih dulu.</p>' +
        '<p><b>Status kelaiklautan</b> dihitung otomatis dari Matriks Kelaiklautan (Pengaturan). Buka profil kapal → "Mengapa status ini?" untuk melihat pemicunya.</p>' +
        '<p><b>Inspeksi di lapangan.</b> Isian tersimpan di perangkat setiap kali Anda memilih jawaban, termasuk saat tanpa sinyal, lalu terkirim otomatis saat online.</p>' +
        '<p><b>Ekspor.</b> Setiap laporan dapat diunduh sebagai PDF (cetak), Excel, Word, CSV, atau teks WhatsApp.</p>' +
        '<p class="redup kecil">Versi aplikasi ' + VERSI + (API.versiServer ? ' · server ' + esc(API.versiServer) : '') + (API.lastMs ? ' · respons terakhir ' + API.lastMs + ' ms' : '') + '</p>' });
    }
  }
};

/* ======================= Pencarian global ======================= */
var Cari = {
  pasang: function () {
    var inp = $('#cariInput'), hasil = $('#cariHasil'), self = this; if (!inp) return;
    var cari = debounce(function () {
      var q = inp.value.trim(); if (q.length < 2) { hasil.classList.add('sembunyi'); return; }
      Q('cari.global', { q: q }, { ttl: 60000 }).then(function (d) { if (inp.value.trim() !== q) return; self.gambar(d, q); }).catch(function (e) { hasil.innerHTML = '<div class="kotak kotak-galat">' + esc(e.message) + '</div>'; hasil.classList.remove('sembunyi'); });
    }, 250);
    inp.addEventListener('input', cari);
    inp.addEventListener('keydown', function (e) {
      var a = $$('a', hasil), i = a.indexOf($('a.aktif', hasil));
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!a.length) return; if (i >= 0) a[i].classList.remove('aktif'); i = e.key === 'ArrowDown' ? (i + 1) % a.length : (i - 1 + a.length) % a.length; a[i].classList.add('aktif'); a[i].scrollIntoView({ block: 'nearest' }); }
      else if (e.key === 'Enter' && i >= 0) { e.preventDefault(); a[i].click(); }
      else if (e.key === 'Escape') { self.tutup(); inp.blur(); }
    });
    hasil.addEventListener('click', function (e) { if (e.target.closest('a')) self.tutup(); });
    document.addEventListener('click', function (e) { if (!e.target.closest('#cari') && !e.target.closest('[data-aksi=cariMobile]')) self.tutup(); });
  },
  tutup: function () { var h = $('#cariHasil'); if (h) h.classList.add('sembunyi'); var c = $('#cari'); if (c) c.classList.remove('buka'); },
  href: function (j, it) {
    return { kapal: '#/kapal/' + encodeURIComponent(it.id), kru: '#/kru?buka=' + encodeURIComponent(it.id), sertifikat: '#/sertifikat?buka=' + encodeURIComponent(it.id), buku: '#/buku-pelaut?q=' + encodeURIComponent(it.t),
      inspeksi: '#/inspeksi/' + encodeURIComponent(it.id), temuan: '#/temuan?buka=' + encodeURIComponent(it.id) }[j] || '#/';
  },
  gambar: function (d, q) {
    var h = $('#cariHasil'), self = this;
    h.innerHTML = d.grup.length ? d.grup.map(function (g) { return '<h4>' + esc(g.judul) + '</h4>' + g.item.map(function (it) { return '<a href="' + self.href(g.jenis, it) + '">' + esc(it.t) + '<small>' + esc(it.s || '') + '</small></a>'; }).join(''); }).join('')
      : '<div class="kosong" style="padding:18px">Tidak ada hasil untuk “' + esc(q) + '”.</div>';
    h.classList.remove('sembunyi');
  }
};

/* ======================= Notifikasi (lonceng + polling adaptif) ======================= */
var Notif = {
  aktifTerakhir: Date.now(), t: null,
  mulai: function () {
    var self = this; ['click', 'keydown', 'touchstart'].forEach(function (ev) { document.addEventListener(ev, function () { self.aktifTerakhir = Date.now(); }, { passive: true }); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) self.cek(); });
    this.jadwal();
  },
  jadwal: function () { var self = this; clearTimeout(this.t); this.t = setTimeout(function () { self.cek(); self.jadwal(); }, Date.now() - this.aktifTerakhir > 120000 ? 180000 : 60000); },
  cek: function () {
    if (document.hidden || !Sesi.boot || !Sesi.punyaMenu('notifikasi')) return;
    Q('notif.list', { per: 8, halaman: 1 }, { ttl: 50000 }).then(function (d) { if (d) { Notif.ingat(d.rows); Shell.perbaruiLonceng(d.belum); Notif.tandaiDilihat(); } }).catch(function () { });
  },
  /* v2.3.0: tanda notifikasi hilang otomatis untuk item yang sudah dilihat. */
  dikenal: {},
  ingat: function (rows) { var self = this; (rows || []).forEach(function (n) { if (n.notif_id) self.dikenal[n.notif_id] = n; }); },
  /** Tandai dibaca semua notifikasi belum-dibaca yang merujuk ke halaman/item yang sedang dibuka (hash sama). */
  tandaiDilihat: function (hash) {
    if (!Sesi.boot || !Sesi.punyaMenu('notifikasi')) return;
    hash = hash || location.hash; var self = this, ids = [];
    Object.keys(this.dikenal).forEach(function (id) { var n = self.dikenal[id]; if (n.belum && Notif.href(n) === hash) ids.push(id); });
    if (ids.length) this.baca(ids);
  },
  baca: function (ids) {
    var self = this; ids = [].concat(ids).filter(function (id) { return self.dikenal[id] ? self.dikenal[id].belum : true; });
    if (!ids.length) return Promise.resolve();
    ids.forEach(function (id) { if (self.dikenal[id]) self.dikenal[id].belum = false; });
    var t = $('#titikNotif'), n = t && !t.classList.contains('sembunyi') ? parseInt(t.textContent, 10) || 0 : 0;
    Shell.perbaruiLonceng(Math.max(0, n - ids.length));                       // optimistis
    return T('notif.baca', { ids: ids }, { diam: true, sesudah: [] }).then(function (r) {
      Shell.perbaruiLonceng(r.belum); if (Sesi.boot) Sesi.boot.notif_belum = r.belum;
      Object.keys(Data.c).forEach(function (k) { if (k.indexOf('notif.list') === 0) delete Data.c[k]; });
      $$('[data-notif-id]').forEach(function (a) { if (ids.indexOf(a.getAttribute('data-notif-id')) >= 0) { a.classList.remove('belum'); a.style.background = ''; } });
    }).catch(function () { });
  },
  panel: function (el) {
    $$('.menu-tarik').forEach(function (m) { m.remove(); });
    var m = document.createElement('div'); m.className = 'menu-tarik'; m.style.width = 'min(380px, calc(100vw - 16px))';
    m.innerHTML = '<div class="baris-antara" style="padding:8px 10px"><b>Notifikasi</b><span class="redup kecil">memuat…</span></div>';
    document.body.appendChild(m);
    var r = el.getBoundingClientRect(); m.style.top = (window.scrollY + r.bottom + 6) + 'px'; m.style.left = Math.max(8, Math.min(r.right - m.offsetWidth, window.innerWidth - m.offsetWidth - 8)) + 'px';
    setTimeout(function () { document.addEventListener('click', function tutup(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('click', tutup); } }); }, 0);
    Q('notif.list', { per: 8, halaman: 1 }, { ttl: 50000 }).then(function (d) {
      Shell.perbaruiLonceng(d.belum); Notif.ingat(d.rows);
      m.innerHTML = '<div class="baris-antara" style="padding:8px 10px"><b>Notifikasi</b>' + (d.belum ? '<button class="tbl tbl-kecil tbl-hantu" data-baca>Tandai dibaca</button>' : '') + '</div>' +
        (d.rows.length ? d.rows.map(function (n) { return '<a href="' + Notif.href(n) + '" data-notif-id="' + esc(n.notif_id) + '" style="align-items:flex-start' + (n.belum ? ';background:#fbf1e6' : '') + '">' + ikon(n.tingkat === 'KRITIS' || n.tingkat === 'BAHAYA' ? 'circle-alert' : 'bell') + '<span><b style="display:block;font-weight:700">' + esc(n.judul) + '</b><small class="redup">' + esc(n.nama_kapal || '') + ' · ' + tglJam(n.dibuat_pada) + '</small></span></a>'; }).join('')
          : '<div class="kosong" style="padding:20px">Belum ada notifikasi.</div>') +
        '<hr><a href="#/notifikasi">' + ikon('arrow-right') + 'Lihat semua notifikasi</a>';
      var b = m.querySelector('[data-baca]'); if (b) b.onclick = function () { Notif.tandaiBaca(); m.remove(); };
      m.addEventListener('click', function (e) { var a = e.target.closest('a'); if (!a) return; var id = a.getAttribute('data-notif-id'); if (id) Notif.baca([id]); m.remove(); });
    }).catch(function (e) { m.innerHTML = '<div class="kotak kotak-galat">' + esc(e.message) + '</div>'; });
  },
  href: function (n) {
    if (n.jenis === 'TEMUAN') return '#/temuan?buka=' + encodeURIComponent(n.ref_id);
    if (n.jenis === 'SERTIFIKAT_KAPAL') return '#/sertifikat?buka=' + encodeURIComponent(n.ref_id);
    if (n.jenis === 'DOKUMEN_KRU') return '#/kru' + (n.kapal_id ? '?kapal=' + encodeURIComponent(n.kapal_id) : '');
    if (n.jenis === 'INVENTARIS') return '#/inventaris' + (n.kapal_id ? '?kapal_id=' + encodeURIComponent(n.kapal_id) : '');
    if (n.jenis === 'OPERASIONAL') return '#/operasional' + (n.kapal_id ? '?kapal_id=' + encodeURIComponent(n.kapal_id) : '');
    if (n.kapal_id) return '#/kapal/' + encodeURIComponent(n.kapal_id);
    return '#/notifikasi';
  },
  tandaiBaca: function () { return T('notif.tandaiBaca', {}).then(function () { Shell.perbaruiLonceng(0); Object.keys(Notif.dikenal).forEach(function (id) { Notif.dikenal[id].belum = false; }); Object.keys(Data.c).forEach(function (k) { if (k.indexOf('notif.list') === 0) delete Data.c[k]; }); if (Router.ctx && Router.ctx.id === 'notifikasi') Router.ctx.muatUlang(); }).catch(Toast.galat.bind(Toast)); }
};

/* ======================= Layar masuk & sandi ======================= */
var ILUSTRASI_KAPAL = '<svg viewBox="0 0 540 300" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="color:#F7EDE0">' +
  '<path d="M140 40c30-14 60-14 90 0M310 40c30-14 60-14 90 0" opacity=".55"/><path d="M255 36c4-8 26-8 30 0s-26 8-30 0z" opacity=".55"/>' +
  '<path d="M238 98h40l6-26h-52z"/><path d="M160 140l20-36h182l22 36"/><path d="M110 184l26-44h272l34 44"/><path d="M70 184h400l-26 58H96z"/><path d="M86 214h368" opacity=".6"/>' +
  '<g opacity=".9">' + [0, 1, 2, 3, 4, 5].map(function (i) { return '<rect x="' + (196 + i * 26) + '" y="116" width="18" height="10" rx="3"/>'; }).join('') + '</g>' +
  '<g>' + [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(function (i) { return '<circle cx="' + (150 + i * 24) + '" cy="162" r="4"/>'; }).join('') + '</g>' +
  '<path d="M390 196v18M382 204h16M384 212c4 4 8 4 12 0"/>' +
  '<path d="M20 238c26-14 46-14 72 0s46 14 72 0 46-14 72 0 46 14 72 0 46-14 72 0 46 14 72 0 46-14 72 0"/>' +
  '<path d="M60 262c26-12 46-12 72 0s46 12 72 0 46-12 72 0 46 12 72 0 46-12 72 0" opacity=".7"/><path d="M110 284c26-10 46-10 72 0s46 10 72 0 46-10 72 0 46 10 72 0" opacity=".45"/></svg>';

var Layar = {
  awal: function () { $('#app').innerHTML = '<div class="layar-awal latar"><div class="muat-awal"><i></i>Menyiapkan armada…</div></div>'; },
  masuk: function (pesan) {
    Notif.t && clearTimeout(Notif.t);
    document.title = 'Masuk · FLEETIQ';
    $('#app').innerHTML = '<div class="masuk">' +
      '<section class="masuk-kiri"><div class="merek"><img src="./img/logo-putih.webp" alt="FLEETIQ" width="500" height="158"></div>' +
      '<div class="ilustrasi">' + ILUSTRASI_KAPAL + '</div><div class="kaki-m"><span>Sistem Manajemen Kelaiklautan Armada Ferry RO-RO</span><span>FLEETIQ v' + VERSI + '</span></div></section>' +
      '<section class="masuk-kanan"><form class="kartu masuk-kartu" id="formMasuk" novalidate>' +
        '<img class="logo-kartu" src="./img/logo-fleetiq.webp" alt="FLEETIQ" width="489" height="285"><h1>Masuk ke FLEETIQ</h1><p class="redup">Gunakan akun yang diberikan Super Admin</p><div class="ornamen">' + ikon('anchor') + '</div>' +
        '<div class="kolom gap-l">' +
          '<div class="fld" data-fld="username"><label for="u">Nama pengguna</label><div class="in-ikon">' + ikon('user') + '<input id="u" name="username" autocomplete="username" autocapitalize="none" placeholder="Masukkan nama pengguna" required></div><span class="galat"></span></div>' +
          '<div class="fld" data-fld="sandi"><label for="s">Kata sandi</label><div class="in-ikon sandi-wadah">' + ikon('lock') + '<input id="s" name="sandi" type="password" autocomplete="current-password" placeholder="Masukkan kata sandi" required><button type="button" class="tbl tbl-hantu tbl-kecil tbl-ikon" id="lihatSandi" aria-label="Tampilkan sandi">' + ikon('eye') + '</button></div><span class="galat"></span></div>' +
          '<label class="cek"><input type="checkbox" id="ingat" checked> Ingat perangkat ini</label>' +
          '<button class="tbl tbl-utama lebar-penuh" style="height:46px" id="tblMasuk">Masuk ' + ikon('arrow-right') + '</button>' +
          '<div id="pesanMasuk">' + (pesan ? '<div class="kotak kotak-info">' + ikon('info') + '<span>' + esc(pesan) + '</span></div>' : '') + '</div>' +
        '</div></form></section></div><div class="toasts" id="toasts"></div>';
    API.hangatkan('masuk');
    var f = $('#formMasuk');
    $('#lihatSandi').onclick = function () { var s = $('#s'); s.type = s.type === 'password' ? 'text' : 'password'; this.innerHTML = ikon(s.type === 'password' ? 'eye' : 'eye-off'); };
    setTimeout(function () { $('#u').focus(); }, 50);
    f.onsubmit = function (e) {
      e.preventDefault(); if (!Form.cekWajib(f)) return;
      var d = Form.baca(f), ingat = $('#ingat').checked, btn = $('#tblMasuk'), pesanEl = $('#pesanMasuk');
      pesanEl.innerHTML = '';
      sibuk(btn, Layar.prosesMasuk(d.username, d.sandi, ingat)).catch(function (er) {
        pesanEl.innerHTML = '<div class="kotak kotak-galat">' + ikon('circle-alert') + '<span>' + esc(er.message) + '</span></div>';
        $('#s').select();
      });
    };
  },
  muatAwal: function () { var r = Router.parse(), d = Hal[r.id || 'dashboard'] || Hal.dashboard; try { return d && d.muat ? d.muat(r.q, r.param) : []; } catch (e) { return []; } },
  prosesMasuk: function (u, s, ingat) {
    Data.hapusSemua(); Sesi.token = '';
    return T('auth.login', { username: u, sandi: s }, { lengkap: true, sesudah: [['auth.boot', {}]].concat(this.muatAwal()).slice(0, 6) }).then(function (res) {
      Sesi.simpan(res.data.token, res.data.me, ingat);
      if (res.data.wajib_ganti_sandi) { Layar.gantiSandi(true, s); return; }
      var boot = res.sesudah && res.sesudah[0];
      if (!boot || !boot.ok) return Q('auth.boot', {}, { paksa: true }).then(function (b) { Sesi.terapkanBoot(b); mulaiAplikasi(); });
      Sesi.terapkanBoot(boot.data); mulaiAplikasi();
    });
  },
  gantiSandi: function (wajib, sandiLama) {
    document.title = 'Ganti kata sandi · FLEETIQ';
    $('#app').innerHTML = '<div class="masuk"><section class="masuk-kiri"><div class="merek"><img src="./img/logo-putih.webp" alt="FLEETIQ" width="500" height="158"></div><p>Keamanan akun</p><div class="ilustrasi">' + ILUSTRASI_KAPAL + '</div><div class="kaki-m"><span>Sandi minimal 8 karakter, berisi huruf dan angka.</span><span>FLEETIQ v' + VERSI + '</span></div></section>' +
      '<section class="masuk-kanan"><form class="kartu masuk-kartu" id="formSandi" novalidate><h1>Buat kata sandi baru</h1><p class="redup">' + (wajib ? 'Demi keamanan, ganti kata sandi sementara Anda sebelum melanjutkan.' : 'Ganti kata sandi akun Anda.') + '</p><div class="ornamen">' + ikon('key-round') + '</div>' +
      '<div class="kolom gap-l">' + (sandiLama ? '<input type="hidden" name="lama" value="' + esc(sandiLama) + '">' : Form.satu({ k: 'lama', l: 'Kata sandi saat ini', t: 'sandi', w: 1, atr: ' autocomplete="current-password"' })) +
      Form.satu({ k: 'baru', l: 'Kata sandi baru', t: 'sandi', w: 1, b: 'Minimal 8 karakter, kombinasi huruf dan angka.', atr: ' autocomplete="new-password"' }) +
      Form.satu({ k: 'ulang', l: 'Ulangi kata sandi baru', t: 'sandi', w: 1, atr: ' autocomplete="new-password"' }) +
      '<button class="tbl tbl-utama lebar-penuh" style="height:46px" id="tblSandi">Simpan &amp; lanjutkan ' + ikon('arrow-right') + '</button>' +
      '<button type="button" class="tbl tbl-hantu" id="tblBatalSandi">' + ikon('log-out') + 'Keluar</button><div id="pesanSandi"></div></div></form></section></div><div class="toasts" id="toasts"></div>';
    var f = $('#formSandi');
    $('#tblBatalSandi').onclick = function () { Layar.keluar(); };
    f.onsubmit = function (e) {
      e.preventDefault(); if (!Form.cekWajib(f)) return;
      var d = Form.baca(f);
      if (d.baru !== d.ulang) return Form.galat(f, { fields: { ulang: 'Tidak sama dengan sandi baru.' } });
      if (d.baru.length < 8 || !/\d/.test(d.baru) || !/[A-Za-z]/.test(d.baru)) return Form.galat(f, { fields: { baru: 'Minimal 8 karakter, berisi huruf dan angka.' } });
      sibuk($('#tblSandi'), T('auth.gantiSandi', { lama: d.lama, baru: d.baru }, { lengkap: true, sesudah: [['auth.boot', {}]].concat(Layar.muatAwal()).slice(0, 6) })).then(function (res) {
        if (res.data && res.data.token) Sesi.simpanToken(res.data.token);
        var boot = res.sesudah && res.sesudah[0];
        Toast.ok('Kata sandi diperbarui.');
        if (boot && boot.ok) { Sesi.terapkanBoot(boot.data); mulaiAplikasi(); }
        else Q('auth.boot', {}, { paksa: true }).then(function (b) { Sesi.terapkanBoot(b); mulaiAplikasi(); });
      }).catch(function (er) { if (!Form.galat(f, er)) $('#pesanSandi').innerHTML = '<div class="kotak kotak-galat">' + ikon('circle-alert') + '<span>' + esc(er.message) + '</span></div>'; });
    };
  },
  modalGantiSandi: function () {
    var rec = Laci.buka({ judul: 'Ganti kata sandi', isi: '<form id="fSandi" data-kirim="simpan" novalidate>' + Form.html([{ k: 'lama', l: 'Kata sandi saat ini', t: 'sandi', w: 1, penuh: 1 }, { k: 'baru', l: 'Kata sandi baru', t: 'sandi', w: 1, b: 'Minimal 8 karakter, huruf dan angka.' }, { k: 'ulang', l: 'Ulangi sandi baru', t: 'sandi', w: 1 }]) + '</form>',
      kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
      aksi: { simpan: function () {
        var f = $('#fSandi', rec.el); if (!Form.cekWajib(f)) return; var d = Form.baca(f);
        if (d.baru !== d.ulang) return Form.galat(f, { fields: { ulang: 'Tidak sama.' } });
        sibuk($('[data-aksi=simpan]', rec.el), T('auth.gantiSandi', { lama: d.lama, baru: d.baru }, { sesudah: [] })).then(function (r) { if (r && r.token) Sesi.simpanToken(r.token); rec.tutup(); Toast.ok('Kata sandi diperbarui. Sesi di perangkat lain berakhir.'); }).catch(function (er) { if (!Form.galat(f, er)) Toast.galat(er); });
      } } });
  },
  keluar: function () {
    var t = Sesi.token; if (t) API.panggil('auth.keluar', {}, { diam: true, sesudah: [] }).catch(function () { });
    Sesi.hapus(); Laci.tutupSemua(); Layar.masuk('Anda telah keluar.');
  }
};

/* ======================= Mulai ======================= */
/* window.Inspeksi_sinkron dipasang oleh hal-inspeksi.js */
function mulaiAplikasi() {
  Shell.gambar();
  if (!Router.parse().id) location.replace('#/' + Sesi.halamanAwal());
  Router.tampilkan();
  // prefetch saat idle: data 4 menu teratas peran ini (tergabung 1 batch)
  var daftar = [];
  Sesi.boot.menu.slice(0, 5).forEach(function (id) { var d = Hal[id]; if (d && d.muat && d.prefetch !== false) try { daftar = daftar.concat(d.muat({}, [])); } catch (e) { } });
  setTimeout(function () { Data.prefetch(daftar.slice(0, 8)); }, 1500);
  // v2.12: setelah itu seluruh menu lain diambil bertahap (paket kecil) agar perpindahan menu pertama kali tidak menunggu server
  setTimeout(function () {
    var sisa = [];
    Sesi.boot.menu.slice(5).forEach(function (id) { var d = Hal[id]; if (d && d.muat && d.prefetch !== false) try { sisa = sisa.concat(d.muat({}, []).slice(0, 2)); } catch (e) { } });
    Data.prefetchBertahap(sisa, 3);
  }, 4500);
  Notif.mulai(); Profil.mulai();
  if (window.Inspeksi_sinkron) setTimeout(window.Inspeksi_sinkron, 3000);
}

/* ======================= v2.4: profil tersinkron antarperangkat =======================
 * Masalah v2.3: foto profil yang diganti di HP tidak muncul di laptop. Laptop memakai salinan data boot di sessionStorage
 * (F5 tidak mengambil ulang tampilan header) dan tab yang terbuka tidak pernah mengecek perubahan profil.
 * Sekarang: setiap kali tab kembali aktif dan tiap 5 menit, sidik profil (auth.profilVersi, sangat ringan) dibandingkan;
 * bila berbeda, data boot diambil ulang dan foto/nama/warna di header langsung diperbarui. */
var Profil = {
  t: null, terakhir: 0,
  mulai: function () {
    var self = this;
    if (!this._pasang) { this._pasang = true; document.addEventListener('visibilitychange', function () { if (!document.hidden) self.cek(); }); window.addEventListener('focus', function () { self.cek(); }); }
    clearInterval(this.t); this.t = setInterval(function () { if (!document.hidden) self.cek(true); }, 300000);
  },
  cek: function (paksa) {
    var self = this; if (!Sesi.token || !Sesi.boot || navigator.onLine === false) return;
    if (!paksa && Date.now() - this.terakhir < 30000) return; this.terakhir = Date.now();
    API.panggil('auth.profilVersi', {}, { diam: true, sesudah: [] }).then(function (r) {
      if (!r || !r.v || r.v === (Sesi.boot.me || {}).profil_v) return;
      return API.panggil('auth.boot', { _fresh: 1 }, { diam: true }).then(function (b) { Data.isi('auth.boot', {}, b); Sesi.terapkanBoot(b); Shell.gambarMenu(); self.terapkanHeader(); });
    }).catch(function () { });
  },
  terapkanHeader: function () {
    var me = Sesi.boot && Sesi.boot.me, p = $('.hdr .profil'); if (!me || !p) return;
    p.innerHTML = avatarHtml(me) + '<span class="teks"><b>' + esc(me.nama) + '</b><small>' + esc(me.peran_nama || me.peran) + '</small></span>' + ikon('chevron-down', 'ik-s');
  }
};
function boot() {
  if (!Sesi.muat()) { Layar.masuk(); return; }
  var lama = Sesi.bootTersimpan();
  if (lama) {
    Sesi.terapkanBoot(lama); Data.pulihkanSesi(); mulaiAplikasi();          // F5: 0 menunggu
    API.panggil('auth.boot', {}, { diam: true }).then(function (b) {
      Data.isi('auth.boot', {}, b);
      if (hashData(b) !== hashData(lama)) { Sesi.terapkanBoot(b); Shell.gambarMenu(); Shell.perbaruiLonceng(b.notif_belum || 0); Profil.terapkanHeader(); }
    }).catch(function (er) { if (er.code === 'AUTH_REQUIRED') Sesi.berakhir(er.message); });
    return;
  }
  // v2.12: aplikasi dibuka lagi (sesi "Ingat saya"): tampil langsung dari simpanan perangkat, lalu diperbarui dari server
  if (Sesi.ingat) {
    Layar.awal();
    Simpanan.baca(Sesi.uid).then(function (o) {
      if (!o) return bootJaringan();
      Sesi.terapkanBoot(o.boot); Data.pulihkanSesi(o.swr || {}); mulaiAplikasi();
      API.panggil('auth.boot', {}, { diam: true }).then(function (b) {
        Data.isi('auth.boot', {}, b);
        if (hashData(b) !== hashData(o.boot)) { Sesi.terapkanBoot(b); Shell.gambarMenu(); Shell.perbaruiLonceng(b.notif_belum || 0); Profil.terapkanHeader(); if (Router.ctx) Router.segarkanDiam(); }
      }).catch(function (er) { if (er.code === 'AUTH_REQUIRED') Sesi.berakhir(er.message); else if (er.code === 'GANTI_SANDI') Layar.gantiSandi(true); });
    });
    return;
  }
  bootJaringan();
}
function bootJaringan() {
  Layar.awal(); API.hangatkan('boot');
  var r = Router.parse(), d = Hal[r.id], muat = []; try { muat = d && d.muat ? d.muat(r.q, r.param) : []; } catch (e) { }
  muat.forEach(function (x) { Q(x[0], x[1]).catch(function () { }); });       // tik yang sama → 1 batch bersama boot
  Q('auth.boot', {}).then(function (b) { Sesi.terapkanBoot(b); mulaiAplikasi(); }).catch(function (er) {
    if (er.code === 'AUTH_REQUIRED') { Sesi.hapus(); Layar.masuk(er.message); }
    else if (er.code === 'GANTI_SANDI') Layar.gantiSandi(true);
    else $('#app').innerHTML = '<div class="layar-awal"><div class="kartu" style="max-width:460px">' + Kosong.html('wifi-off', 'Tidak dapat memuat aplikasi', esc(er.message), '<button class="tbl tbl-utama" onclick="location.reload()">' + ikon('refresh-cw') + 'Coba lagi</button> <button class="tbl" onclick="Sesi.hapus();Layar.masuk()">Masuk ulang</button>') + '</div></div>';
  });
}

/* ======================= PWA ======================= */
var PWA = {
  prompt: null,
  daftar: function () {
    if (!('serviceWorker' in navigator) || location.protocol === 'file:' || /[?&]nosw/.test(location.search)) return;
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').then(function (reg) {
        reg.addEventListener('updatefound', function () {
          var w = reg.installing; if (!w) return;
          w.addEventListener('statechange', function () { if (w.state === 'installed' && navigator.serviceWorker.controller) Toast.tampil('Versi baru FLEETIQ tersedia. Muat ulang halaman untuk memakai.', 'peringatan', 9000); });
        });
      }).catch(function () { });
    });
    window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); PWA.prompt = e; });
    window.addEventListener('appinstalled', function () { PWA.prompt = null; Toast.ok('FLEETIQ terpasang di perangkat.'); });
  },
  pasang: function () { var p = PWA.prompt; if (!p) return; p.prompt(); (p.userChoice || Promise.resolve()).then(function () { PWA.prompt = null; }); }
};
PWA.daftar();
document.addEventListener('DOMContentLoaded', boot);
