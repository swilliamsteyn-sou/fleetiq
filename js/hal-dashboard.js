/* FLEETIQ — Dashboard: Ringkasan Armada (A), Detail Kapal (B), Sertifikat & Kru (C–D), Inspeksi & Temuan (E–F). */
'use strict';

/* ---------- Komponen bersama ---------- */
var FilterArmada = {
  /** Ambil filter cakupan dari query. */
  dari: function (q) { var o = {}; ['regional_id', 'cabang_id', 'kapal_id'].forEach(function (k) { if (q[k]) o[k] = q[k]; }); return o; },
  html: function (q, o) {
    o = o || {}; var b = Sesi.boot;
    var cab = b.cabang.filter(function (c) { return !q.regional_id || c.regional_id === q.regional_id; });
    var kap = b.kapal.filter(function (k) { return (!q.cabang_id || k.cabang_id === q.cabang_id) && (!q.regional_id || (Sesi.peta.cabang[k.cabang_id] || {}).regional_id === q.regional_id); });
    var pilih = function (nama, label, opsi, v) { return '<div class="fld"><label>' + label + '</label><select class="in" data-ubah="filterArmada" name="' + nama + '"><option value="">Semua</option>' + opsi.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (x[0] === v ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select></div>'; };
    return '<div class="kartu filter-bar mb">' +
      (b.regional.length > 1 ? pilih('regional_id', 'Regional', b.regional.map(function (r) { return [r.id, r.nama]; }), q.regional_id) : '') +
      (b.cabang.length > 1 ? pilih('cabang_id', 'Cabang', cab.map(function (c) { return [c.id, c.nama]; }), q.cabang_id) : '') +
      (o.kapal !== false ? pilih('kapal_id', 'Kapal', kap.map(function (k) { return [k.kapal_id, k.nama_kapal]; }), q.kapal_id) : '') +
      (o.tambahan || '') +
      '<div class="isi-flex"></div>' + (o.waktu ? '<span class="info-baris">' + ikon('clock', 'ik-s') + 'Diperbarui ' + esc(String(o.waktu).slice(11, 16)) + ' WIT</span>' : '') +
      '<button class="tbl tbl-kecil" data-aksi="segarkan" title="Ambil data terbaru dari server">' + ikon('refresh-cw', 'ik-s') + 'Segarkan</button></div>';
  },
  /** Pasang aksi filter & segarkan pada ctx. */
  pasang: function (ctx, kunciMuat) {
    ctx.aksi.filterArmada = function (el) {
      var q = Object.assign({}, ctx.q); q[el.name] = el.value;
      if (el.name === 'regional_id') { delete q.cabang_id; delete q.kapal_id; } if (el.name === 'cabang_id') delete q.kapal_id;
      ctx.pergi(q);
    };
    ctx.aksi.segarkan = function (el) {
      sibuk(el, Promise.all(ctx.def.muat(ctx.q, ctx.param).map(function (x) { return Q(x[0], x[1], { paksa: true }); }))).then(function () { ctx.muatUlang(); Toast.ok('Data diperbarui.'); }).catch(Toast.galat.bind(Toast));
    };
  }
};
var KartuKapal = {
  html: function (k, ringkas) {
    var st = k.kelaiklautan, kls = st === 'TIDAK_LAIK' ? 'tidak' : '', pem = (k.pemicu || []).filter(function (p) { return p.status !== 'LAIK'; })[0];
    var tglIns = k.inspeksi_terakhir && k.inspeksi_terakhir.tgl;
    return '<a class="kartu kapal-k ' + kls + '" href="#/kapal/' + encodeURIComponent(k.kapal_id) + '">' +
      '<div class="pita-sage"><h3>' + ikon('compass') + esc(k.nama_kapal) + '</h3>' + (tglIns ? '<span class="lingkar-tgl" title="Inspeksi terakhir">' + esc(tglIns.slice(8, 10)) + '<br>' + esc(BLN[+tglIns.slice(5, 7) - 1].toUpperCase()) + '</span>' : '') + '</div>' +
      '<div class="isi">' + (k.lintas ? '<span class="redup kecil">Lintas ' + esc(k.lintas) + '</span>' : '<span class="redup kecil">' + esc(k.kapal_id) + ' · ' + esc(LABEL.operasi[k.status_operasi] ? 'Layanan ' + (k.tipe_layanan === 'EKSPRES' ? 'Ekspres' : 'Reguler') : '') + '</span>') +
      '<div class="baris bungkus">' + pil('kelaiklautan', st || '', st ? null : 'Belum dihitung') + pil('operasi', k.status_operasi) + '</div>' +
      (pem && !ringkas ? '<div class="pemicu ' + (pem.status === 'BERSYARAT' ? 'syarat' : '') + '">' + esc(pem.nama) + (pem.nilai != null ? ' (' + esc(pem.nilai) + (pem.satuan ? ' ' + esc(pem.satuan) : '') + ')' : '') + '</div>' : '') +
      '<div><div class="baris-antara kecil tebal"><span>Skor Kelaiklautan</span><span class="mono">' + persen(k.skor) + '</span></div><div class="bar mt-s ' + (st === 'TIDAK_LAIK' ? 'b-tidak' : '') + '"><i style="width:' + Math.max(0, Math.min(100, Number(k.skor) || 0)) + '%"></i></div></div>' +
      '<div class="meta"><span>' + ikon('triangle-alert', 'ik-s') + k.temuan_terbuka + ' Temuan</span><span>' + ikon('badge-check', 'ik-s') + k.sert_masalah + ' Sert. perlu tindakan</span><span>' + ikon('users', 'ik-s') + (k.jumlah_kru || 0) + ' Kru</span></div>' +
      '</div></a>';
  }
};
function tabDashboard(aktif, q) {
  var t = [['armada', 'Ringkasan Armada'], ['kapal', 'Detail Kapal'], ['sertikru', 'Sertifikat & Kru'], ['inspeksi', 'Inspeksi & Temuan']];
  var dasar = FilterArmada.dari(q);
  return '<div class="segmen mb" role="tablist">' + t.map(function (x) { return '<a role="tab" href="#/dashboard' + qs(Object.assign({ tab: x[0] === 'armada' ? '' : x[0] }, dasar)) + '" class="' + (aktif === x[0] ? 'aktif' : '') + '">' + esc(x[1]) + '</a>'; }).join('') + '</div>';
}

/* ---------- Halaman Dashboard ---------- */
Router.daftar('dashboard', {
  judul: 'Dashboard', kerangka: 'kartu',
  muat: function (q) {
    var f = FilterArmada.dari(q || {}), tab = (q || {}).tab;
    if (tab === 'kapal') return [['kapal.profil', { id: q.id || q.kapal_id || (Sesi.boot.kapal[0] || {}).kapal_id }]];
    if (tab === 'sertikru') return [['dash.sertikru', f]];
    if (tab === 'inspeksi') return [['dash.inspeksi', Object.assign({ dari: q.dari || '', sampai: q.sampai || '' }, f)]];
    return [['dash.armada', f]];
  },
  render: function (ctx) {
    var tab = ctx.q.tab || 'armada', m = this.muat(ctx.q)[0];
    FilterArmada.pasang(ctx);
    if (tab === 'kapal' && !m[1].id) { ctx.el.innerHTML = tabDashboard(tab, ctx.q) + '<div class="kartu">' + Kosong.html('ship', 'Belum ada kapal', 'Tambahkan kapal di menu Kapal atau impor data migrasi.') + '</div>'; return; }
    return Q(m[0], m[1]).then(function (d) {
      if (ctx.basi()) return;
      var kepala = '<div class="kepala-hal"><div><h1>' + (tab === 'kapal' ? 'Detail Kapal' : tab === 'sertikru' ? 'Sertifikat & Kru' : tab === 'inspeksi' ? 'Inspeksi & Temuan' : 'Ringkasan Armada') + '</h1><p>' + tanggalPanjangWIT() + ' · ' + jamWIT() + ' WIT</p></div>' +
        (Sesi.boleh('INSPEKSI', 'tambah') ? '<button class="tbl tbl-utama" data-aksi="inspeksiBaru">' + ikon('plus') + 'Inspeksi Baru</button>' : '') + '</div>';
      var h = kepala + tabDashboard(tab, ctx.q);
      if (tab === 'armada') h += Dash.armada(d, ctx);
      else if (tab === 'kapal') h += Dash.kapal(d, ctx);
      else if (tab === 'sertikru') h += Dash.sertikru(d, ctx);
      else h += Dash.inspeksi(d, ctx);
      ctx.el.innerHTML = h;
      if (tab === 'armada') Tabel.pasang($('[data-tabel=temuanDash]', ctx.el), Dash.specTemuan(d.temuan_tindakan));
      if (tab === 'inspeksi') Dash.pasangInspeksi(ctx, d);
      if (tab === 'sertikru') Dash.pasangSertikru(ctx, d);
    });
  }
});

var Dash = {
  armada: function (d, ctx) {
    var k = d.kpi, f = FilterArmada.dari(ctx.q), kq = function (o) { return qs(Object.assign({}, f, o)); };
    var kpi = function (n, l, kls, href) { return '<a class="kartu kpi ' + kls + '" href="' + href + '"><b>' + angka(n, 0) + '</b><span>' + l + '</span><span class="ornamen-kecil"></span></a>'; };
    var chip = function (n, l, kls, href) { return '<a class="chip ' + kls + '" href="' + href + '"><i></i>' + esc(l) + ' (' + angka(n, 0) + ')</a>'; };
    var kartu = urutkan(d.kartu, function (x) { return { TIDAK_LAIK: 0, BERSYARAT: 1, LAIK: 2 }[x.kelaiklautan] != null ? { TIDAK_LAIK: 0, BERSYARAT: 1, LAIK: 2 }[x.kelaiklautan] * 1000 + (x.skor || 0) : 3000; });
    var a = d.agenda_hitung || {};
    var h = FilterArmada.html(ctx.q, { waktu: d.diperbarui_pada }) +
      '<div class="grid g4 kpi-grid mb">' + kpi(k.total_kapal, 'Total Kapal', '', '#/kapal' + kq({})) + kpi(k.laik, 'Laik', 'laik', '#/kapal' + kq({ status: 'LAIK' })) +
      kpi(k.bersyarat, 'Laik Bersyarat', 'syarat', '#/kapal' + kq({ status: 'BERSYARAT' })) + kpi(k.tidak_laik, 'Tidak Laik', 'tidak', '#/kapal' + kq({ status: 'TIDAK_LAIK' })) + '</div>' +
      '<div class="chips mb">' + chip(k.sert_valid, 'Sertifikat Valid', '', '#/sertifikat?tampil=tabel&status=VALID') + chip(k.sert_akan, 'Sertifikat Akan Kedaluwarsa', 'c-syarat', '#/sertifikat?tampil=tabel&status=AKAN') +
      chip(k.sert_kedaluwarsa, 'Sertifikat Kedaluwarsa', 'c-tidak', '#/sertifikat?tampil=tabel&status=KEDALUWARSA') + chip(k.dok_kru_akan, 'Dokumen Kru Akan Kedaluwarsa', 'c-syarat', '#/dashboard?tab=sertikru') +
      chip(k.dok_kru_kedaluwarsa, 'Dokumen Kru Kedaluwarsa/Belum Ada', 'c-tidak', '#/dashboard?tab=sertikru') + chip(k.temuan_terbuka, 'Temuan Terbuka', 'c-tidak', '#/temuan?status=TERBUKA') +
      chip(k.temuan_lewat, 'Temuan Lewat Batas', 'c-tidak', '#/temuan?lewat=1') + chip(k.temuan_selesai, 'Temuan Selesai', '', '#/temuan?status=CLOSED') +
      chip(k.kapal_docking_rusak, 'Kapal Docking/Rusak', 'c-biru', '#/kapal?operasi=DOCKING') + chip(k.kapal_beroperasi, 'Kapal Beroperasi', '', '#/kapal?operasi=BEROPERASI') + '</div>' +
      '<div class="grid g-utama">' +
        '<div class="kolom gap-l">' +
          '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('ship') + 'Status Armada</h3><a class="tebal kecil" href="#/kapal' + kq({}) + '">Lihat semua kapal ' + ikon('arrow-right', 'ik-s') + '</a></div>' +
          '<div class="kartu-isi"><div class="grid g2">' + (kartu.length ? kartu.slice(0, 6).map(function (x) { return KartuKapal.html(x); }).join('') : Kosong.html('ship', 'Belum ada kapal', 'Tambahkan kapal di menu Kapal.')) + '</div></div></section>' +
          '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('triangle-alert') + 'Temuan Perlu Tindakan</h3>' + (Sesi.boleh('TEMUAN', 'tambah') ? '<button class="tbl tbl-kecil" data-aksi="tambahTemuan">' + ikon('plus', 'ik-s') + 'Tambah Temuan</button>' : '') + '</div><div class="kartu-isi" data-tabel="temuanDash"></div></section>' +
        '</div>' +
        '<div class="kolom gap-l">' +
          '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('calendar-clock') + 'Agenda Kedaluwarsa</h3></div><div class="kartu-isi">' +
            '<div class="agenda-pita"><a href="#/dashboard?tab=sertikru" class=""><i>' + (a.h60 || 0) + '</i>60 hari</a><a href="#/dashboard?tab=sertikru"><i>' + (a.h30 || 0) + '</i>30 hari</a><a href="#/dashboard?tab=sertikru" class="c2"><i>' + (a.h14 || 0) + '</i>14 hari</a><a href="#/dashboard?tab=sertikru" class="c3"><i>' + (a.h7 || 0) + '</i>7 hari</a></div>' +
            '<p class="redup kecil mt-s">Jumlah sertifikat kapal & dokumen kru yang berakhir dalam rentang hari tersebut. ' + (a.lewat ? '<b style="color:var(--brick)">' + a.lewat + ' sudah lewat (≤30 hari terakhir).</b>' : '') + '</p></div></section>' +
          '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('shield-check') + 'Kepatuhan Kru per Kapal</h3></div><div class="kartu-isi kolom">' +
            (urutkan(d.kartu, 'kepatuhan_kru', -1).map(function (x) { var p = Number(x.kepatuhan_kru) || 0; return '<a href="#/kru?tampil=matriks&kapal=' + encodeURIComponent(x.kapal_id) + '" style="color:inherit;text-decoration:none"><div class="baris-antara kecil tebal"><span>' + esc(x.nama_kapal) + '</span><span class="mono" style="' + (p < 60 ? 'color:var(--brick)' : '') + '">' + persen(x.kepatuhan_kru) + '</span></div><div class="bar mt-s ' + (p < 60 ? 'b-tidak' : '') + '"><i style="width:' + p + '%"></i></div></a>'; }).join('') || '<span class="redup">Belum ada data kru.</span>') + '</div></section>' +
          '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('calendar') + 'Jatuh Tempo Minggu Ini</h3></div><div class="kartu-isi daftar-tempo">' +
            (d.jatuh_tempo_minggu.length ? d.jatuh_tempo_minggu.map(function (j) { return '<a href="' + Dash.hrefAgenda(j) + '"><span class="tgl-kotak">' + tglPendek(j.tgl) + '</span><span class="isi-flex"><b class="potong" style="display:block">' + esc(j.judul) + '</b><small class="redup">' + esc(j.sub) + '</small></span></a>'; }).join('') : '<div class="redup">Tidak ada yang jatuh tempo 7 hari ke depan.</div>') +
          '</div></section>' +
        '</div>' +
      '</div>';
    ctx.aksi.tambahTemuan = function () { Temuan.form(); };
    return h;
  },
  specTemuan: function (rows) {
    return { rows: rows, kolom: [
      { k: 'uraian', l: 'Temuan', f: function (t) { return '<span class="sel-utama">' + esc(t.uraian) + '</span><span class="sub">' + esc(t.temuan_id) + '</span>'; } },
      { k: 'nama_kapal', l: 'Kapal' }, { k: 'klasifikasi', l: 'Klasifikasi', f: function (t) { return klas(t.klasifikasi); } },
      { k: 'batas_waktu', l: 'Batas Waktu', f: function (t) { return '<span class="nowrap">' + tgl(t.batas_waktu) + '</span>' + (t.sisa != null ? '<span class="sub" style="' + (t.sisa < 0 ? 'color:var(--brick);font-weight:700' : '') + '">' + sisaTeks(t.sisa) + '</span>' : ''); } },
      { k: 'status', l: 'Status', f: function (t) { return pil('temuan', t.status); } }
    ], klik: function (t) { Temuan.detail(t.temuan_id); }, kosong: Kosong.html('circle-check', 'Tidak ada temuan terbuka', 'Semua temuan sudah ditindaklanjuti.') };
  },
  hrefAgenda: function (j) {
    if (j.jenis === 'TEMUAN') return '#/temuan?buka=' + encodeURIComponent(j.ref);
    if (j.jenis === 'DOKUMEN_KRU') return '#/kru?buka=' + encodeURIComponent(j.crew_id || '');
    return '#/sertifikat?buka=' + encodeURIComponent(j.ref);
  },

  kapal: function (p, ctx) {
    var pilihan = '<div class="kartu filter-bar mb"><div class="fld" style="flex:1 1 280px;max-width:420px"><label>Kapal</label><select class="in" data-ubah="pilihKapal">' +
      Sesi.boot.kapal.map(function (k) { return '<option value="' + esc(k.kapal_id) + '"' + (k.kapal_id === p.kapal.kapal_id ? ' selected' : '') + '>' + esc(k.nama_kapal) + '</option>'; }).join('') + '</select></div><div class="isi-flex"></div>' +
      '<a class="tbl" href="#/kapal/' + encodeURIComponent(p.kapal.kapal_id) + '">' + ikon('external-link') + 'Buka profil lengkap</a></div>';
    ctx.aksi.pilihKapal = function (el) { ctx.pergi({ tab: 'kapal', id: el.value }); };
    return pilihan + Kapal.ringkasan(p, ctx);
  },

  sertikru: function (d, ctx) {
    var dS = d.donut_sertifikat, dK = d.donut_kru, W = WARNA.status;
    var seg = function (x) { return [{ l: 'Valid', v: x.VALID, w: W.VALID }, { l: 'Akan kedaluwarsa', v: x.AKAN, w: W.AKAN }, { l: 'Kedaluwarsa / belum ada', v: x.KEDALUWARSA, w: W.KEDALUWARSA }, { l: 'Lainnya', v: x.LAIN, w: W.LAIN }]; };
    var pitaH = d.pita_hari || [60, 30, 14, 7];
    var h = FilterArmada.html(ctx.q, {}) +
      '<div class="grid g2 mb"><section class="kartu"><div class="kartu-kepala"><h3>' + ikon('badge-check') + 'Sertifikat Kapal</h3><a class="kecil tebal" href="#/sertifikat">Matriks ' + ikon('arrow-right', 'ik-s') + '</a></div><div class="kartu-isi">' + Grafik.donat(seg(dS), null, 'sertifikat') + '</div></section>' +
      '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('users') + 'Dokumen Kru (wajib)</h3><a class="kecil tebal" href="#/kru?tampil=matriks">Matriks ' + ikon('arrow-right', 'ik-s') + '</a></div><div class="kartu-isi">' + Grafik.donat(seg(dK), null, 'dokumen') + '</div></section></div>' +
      '<section class="kartu mb"><div class="kartu-kepala"><h3>' + ikon('calendar-clock') + 'Akan Kedaluwarsa (≤ ' + pitaH[0] + ' hari)</h3><div class="segmen">' + pitaH.map(function (x) { return '<button data-aksi="pita" data-h="' + x + '" class="' + ((ctx.st.pita || pitaH[0]) == x ? 'aktif' : '') + '">≤ ' + x + ' h</button>'; }).join('') + '</div></div><div class="kartu-isi" data-tabel="pita"></div></section>' +
      '<div class="grid g2 mb"><section class="kartu"><div class="kartu-kepala"><h3>' + ikon('circle-x') + 'Sudah Kedaluwarsa (' + d.jumlah_kedaluwarsa + ')</h3></div><div class="kartu-isi" data-tabel="lewat"></div></section>' +
      '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('user') + 'Kru dengan Dokumen Tidak Valid (' + d.jumlah_kru_tidak_valid + ')</h3></div><div class="kartu-isi" data-tabel="kruTV"></div></section></div>' +
      '<div class="grid g2"><section class="kartu"><div class="kartu-kepala"><h3>' + ikon('shield-check') + 'Kompetensi & PKL</h3></div><div class="kartu-isi"><div class="dl">' +
        Object.keys(d.kompetensi || {}).map(function (k) { var x = d.kompetensi[k]; return '<div><dt>' + esc(k) + '</dt><dd>' + (typeof x === 'object' ? Object.keys(x).map(function (s) { return esc(s) + ': ' + esc(x[s]); }).join(' · ') : esc(x)) + '</dd></div>'; }).join('') +
      '</div></div></section>' +
      '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('book-user') + 'Buku Pelaut</h3><a class="kecil tebal" href="#/buku-pelaut">Kelola ' + ikon('arrow-right', 'ik-s') + '</a></div><div class="kartu-isi"><div class="dl">' +
        Object.keys(d.buku || {}).map(function (k) { var x = d.buku[k]; return '<div><dt>' + esc(k.replace(/_/g, ' ')) + '</dt><dd>' + (typeof x === 'object' ? Object.keys(x).map(function (s) { return esc(LABEL.posisi[s] || s) + ': ' + esc(x[s]); }).join(' · ') : esc(x)) + '</dd></div>'; }).join('') +
      '</div></div></section></div>';
    ctx.aksi.pita = function (el) { ctx.st.pita = +el.getAttribute('data-h'); ctx.muatUlang(); };
    return h;
  },
  pasangSertikru: function (ctx, d) {
    var batas = ctx.st.pita || (d.pita_hari || [60])[0];
    var kolomDok = [
      { k: 'nama', l: 'Dokumen', f: function (r) { return '<span class="sel-utama">' + esc(r.nama) + '</span><span class="sub">' + (r.asal === 'KAPAL' ? 'Sertifikat kapal' : 'Dokumen kru') + '</span>'; } },
      { k: 'pemilik', l: 'Kapal / Kru' }, { k: 'tgl', l: 'Berakhir', f: function (r) { return '<span class="nowrap">' + tgl(r.tgl) + '</span>'; } },
      { k: 'sisa', l: 'Sisa', kls: 'angka', f: function (r) { return '<b style="color:' + (r.sisa < 0 ? 'var(--brick)' : r.sisa <= 14 ? '#8a6a10' : 'inherit') + '">' + sisaTeks(r.sisa) + '</b>'; } }
    ];
    var buka = function (r) { if (r.asal === 'KAPAL') Sertifikat.detail(r.ref); else Kru.detail(r.crew_id); };
    Tabel.pasang($('[data-tabel=pita]', ctx.el), { id: 'dashPita', rows: d.pita.filter(function (r) { return r.sisa <= batas; }), kolom: kolomDok, klik: buka, batas: 25 });
    Tabel.pasang($('[data-tabel=lewat]', ctx.el), { id: 'dashLewat', rows: d.kedaluwarsa, kolom: kolomDok, klik: buka, batas: 15 });
    Tabel.pasang($('[data-tabel=kruTV]', ctx.el), { id: 'dashKruTV', rows: d.kru_tidak_valid, batas: 15, kolom: [
      { k: 'nama', l: 'Kru', f: function (r) { return '<span class="sel-utama">' + esc(r.nama) + '</span><span class="sub">' + esc(r.jabatan) + '</span>'; } },
      { k: 'nama_kapal', l: 'Kapal' },
      { k: 'masalah', l: 'Masalah', urut: false, f: function (r) { return r.masalah.slice(0, 3).map(function (m) { return '<span class="pil ' + KELAS_PIL.dokumen[m.status] + '" style="margin:1px">' + esc(m.kode.replace('CC-', '')) + '</span>'; }).join(' ') + (r.masalah.length > 3 ? ' <span class="redup kecil">+' + (r.masalah.length - 3) + '</span>' : ''); } }
    ], klik: function (r) { Kru.detail(r.crew_id); } });
  },

  inspeksi: function (d, ctx) {
    var K = WARNA.klas, kunci = [{ k: 'CRITICAL', l: 'Critical', w: K.CRITICAL }, { k: 'MAJOR', l: 'Major', w: K.MAJOR }, { k: 'MINOR', l: 'Minor', w: K.MINOR }, { k: 'OBSERVATION', l: 'Observation', w: K.OBSERVATION }];
    var pj = d.penyelesaian || {};
    var h = FilterArmada.html(ctx.q, { tambahan: '<div class="fld"><label>Dari</label><input class="in" type="date" name="dari" value="' + esc(d.dari) + '" data-ubah="periode"></div><div class="fld"><label>Sampai</label><input class="in" type="date" name="sampai" value="' + esc(d.sampai) + '" data-ubah="periode"></div>' }) +
      '<div class="grid g4 kpi-grid mb">' +
        '<div class="kartu kpi"><b>' + angka(pj.total || 0, 0) + '</b><span>Total Temuan</span></div>' +
        '<div class="kartu kpi laik"><b>' + persen(pj.persen) + '</b><span>Terselesaikan</span></div>' +
        '<div class="kartu kpi"><b>' + (pj.tepat_waktu == null ? '–' : persen(pj.tepat_waktu)) + '</b><span>Tepat Waktu</span></div>' +
        '<div class="kartu kpi tidak"><b>' + angka((d.per_status || {}).OPEN || 0, 0) + '</b><span>Masih Terbuka</span></div></div>' +
      '<div class="grid g2 mb"><section class="kartu"><div class="kartu-kepala"><h3>' + ikon('chart-column') + 'Temuan per Kapal & Klasifikasi</h3></div><div class="kartu-isi">' +
        (d.per_kapal.some(function (x) { return x.total; }) ? Grafik.tumpukH(d.per_kapal.filter(function (x) { return x.total; }).map(function (x) { return { l: namaKapalPendek(x.nama_kapal), nilai: x }; }), kunci, { label: 'Temuan per kapal' }) : '<div class="kosong" style="padding:24px">Belum ada temuan pada periode ini.</div>') + '</div></section>' +
      '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('clipboard-check') + 'Temuan per Jenis Inspeksi</h3></div><div class="kartu-isi">' +
        Grafik.kolom(Object.keys(d.per_jenis).map(function (k) { return { l: k === 'LAINNYA' ? 'Lainnya' : k, v: d.per_jenis[k] }; }), { label: 'Temuan per jenis inspeksi' }) +
        '<div class="chips mt">' + Object.keys(d.per_status || {}).map(function (s) { return '<a class="chip" href="#/temuan?status=' + s + '">' + esc(LABEL.temuan[s] || s) + ' (' + d.per_status[s] + ')</a>'; }).join('') + '</div></div></section></div>' +
      '<div class="grid g2"><section class="kartu"><div class="kartu-kepala"><h3>' + ikon('gauge') + 'Peringkat Kapal (rata-rata skor inspeksi)</h3></div><div class="kartu-isi" data-tabel="peringkat"></div></section>' +
      '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('history') + 'Riwayat Inspeksi</h3><a class="kecil tebal" href="#/inspeksi">Semua ' + ikon('arrow-right', 'ik-s') + '</a></div><div class="kartu-isi" data-tabel="riwayatIns"></div></section></div>';
    ctx.aksi.periode = function () { var q = Object.assign({}, ctx.q); $$('[data-ubah=periode]', ctx.el).forEach(function (i) { q[i.name] = i.value; }); ctx.pergi(q); };
    return h;
  },
  pasangInspeksi: function (ctx, d) {
    Tabel.pasang($('[data-tabel=peringkat]', ctx.el), { id: 'dashPeringkat', rows: d.peringkat, batas: 20, kolom: [
      { k: 'nama_kapal', l: 'Kapal', f: function (r) { return '<span class="sel-utama">' + esc(r.nama_kapal) + '</span>'; } },
      { k: 'rata_skor', l: 'Skor', kls: 'angka', f: function (r) { return persen(r.rata_skor); } }, { k: 'jumlah_inspeksi', l: 'Inspeksi', kls: 'angka' },
      { k: 'temuan_terbuka', l: 'Terbuka', kls: 'angka' }, { k: 'temuan_total', l: 'Total temuan', kls: 'angka' }
    ], klik: function (r) { location.hash = '#/kapal/' + encodeURIComponent(r.kapal_id) + '?tab=inspeksi'; } });
    Tabel.pasang($('[data-tabel=riwayatIns]', ctx.el), { id: 'dashRiwayat', rows: d.riwayat, batas: 15, kosong: Kosong.html('clipboard-check', 'Belum ada inspeksi', 'Inspeksi yang diajukan pada periode ini tampil di sini.'), kolom: [
      { k: 'tgl', l: 'Tanggal', f: function (r) { return '<span class="nowrap">' + tgl(r.tgl) + '</span>'; } }, { k: 'nama_kapal', l: 'Kapal' },
      { k: 'jenis', l: 'Jenis', f: function (r) { return '<span class="lencana">' + esc(r.jenis) + '</span>'; } }, { k: 'skor', l: 'Skor', kls: 'angka', f: function (r) { return persen(r.skor); } },
      { k: 'status', l: 'Status', f: function (r) { return pil('inspeksi', r.status); } }
    ], klik: function (r) { location.hash = (r.jenis === 'GI' ? '#/general-inspection/' : '#/inspeksi/') + encodeURIComponent(r.inspeksi_id); } });
  }
};
