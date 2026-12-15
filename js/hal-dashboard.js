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
      (o.tombol || '') + '<button class="tbl tbl-kecil" data-aksi="segarkan" title="Ambil data terbaru dari server">' + ikon('refresh-cw', 'ik-s') + 'Segarkan</button></div>';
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
  var t = [['armada', 'Ringkasan Armada'], ['kapal', 'Detail Kapal'], ['sertikru', 'Sertifikat & Kru'], ['inspeksi', 'Inspeksi & Temuan'], ['teknis', 'Teknis & Perawatan'], ['inventaris', 'Inventaris'], ['ops', 'Operasional & BBM']]
    .filter(function (x) { return ['teknis', 'inventaris', 'ops'].indexOf(x[0]) < 0 || Sesi.boleh({ teknis: 'PERAWATAN', inventaris: 'INVENTARIS', ops: 'OPERASIONAL' }[x[0]]); });
  var dasar = FilterArmada.dari(q);
  return '<div class="segmen segmen-gulir mb" role="tablist">' + t.map(function (x) { return '<a role="tab" href="#/dashboard' + qs(Object.assign({ tab: x[0] === 'armada' ? '' : x[0] }, dasar)) + '" class="' + (aktif === x[0] ? 'aktif' : '') + '">' + esc(x[1]) + '</a>'; }).join('') + '</div>';
}

/* ---------- Halaman Dashboard ---------- */
Router.daftar('dashboard', {
  judul: 'Dashboard', kerangka: 'kartu',
  muat: function (q) {
    var f = FilterArmada.dari(q || {}), tab = (q || {}).tab;
    if (tab === 'kapal') return [['kapal.profil', { id: q.id || q.kapal_id || (Sesi.boot.kapal[0] || {}).kapal_id }]];
    if (tab === 'sertikru') return [['dash.sertikru', f]];
    if (tab === 'inspeksi') return [['dash.inspeksi', Object.assign({ dari: q.dari || '', sampai: q.sampai || '' }, f)]];
    if (tab === 'teknis') return [['dash.teknis', f]];
    if (tab === 'inventaris') return [['dash.inventaris', f]];
    if (tab === 'ops') return [['dash.ops', Object.assign({}, f, q.dari ? { dari: q.dari } : {}, q.sampai ? { sampai: q.sampai } : {})]];
    return [['dash.armada', f]];
  },
  render: function (ctx) {
    var tab = ctx.q.tab || 'armada', m = this.muat(ctx.q)[0];
    FilterArmada.pasang(ctx);
    if (tab === 'kapal' && !m[1].id) { ctx.el.innerHTML = tabDashboard(tab, ctx.q) + '<div class="kartu">' + Kosong.html('ship', 'Belum ada kapal', 'Tambahkan kapal di menu Kapal atau impor data migrasi.') + '</div>'; return; }
    return Q(m[0], m[1]).then(function (d) {
      if (ctx.basi()) return;
      var kepala = '<div class="kepala-hal"><div><h1>' + ({ kapal: 'Detail Kapal', sertikru: 'Sertifikat & Kru', inspeksi: 'Inspeksi & Temuan', teknis: 'Teknis & Perawatan', inventaris: 'Inventaris & Peralatan', ops: 'Operasional & BBM' }[tab] || 'Ringkasan Armada') + '</h1><p>' + tanggalPanjangWIT() + ' · ' + jamWIT() + ' WIT</p></div>' +
        (Sesi.boleh('INSPEKSI', 'tambah') ? '<button class="tbl tbl-utama" data-aksi="inspeksiBaru">' + ikon('plus') + 'Inspeksi Baru</button>' : '') + '</div>';
      var h = kepala + tabDashboard(tab, ctx.q);
      if (tab === 'armada') h += Dash.armada(d, ctx);
      else if (tab === 'kapal') h += Dash.kapal(d, ctx);
      else if (tab === 'sertikru') h += Dash.sertikru(d, ctx);
      else if (tab === 'teknis') h += Dash.teknis(d, ctx);
      else if (tab === 'inventaris') h += Dash.inventarisD(d, ctx);
      else if (tab === 'ops') h += Dash.ops(d, ctx);
      else h += Dash.inspeksi(d, ctx);
      ctx.el.innerHTML = h;
      if (tab === 'armada') Tabel.pasang($('[data-tabel=temuanDash]', ctx.el), Dash.specTemuan(d.temuan_tindakan));
      if (tab === 'inspeksi') Dash.pasangInspeksi(ctx, d);
      if (tab === 'sertikru') Dash.pasangSertikru(ctx, d);
      if (tab === 'teknis') Dash.pasangTeknis(ctx, d);
      if (tab === 'inventaris') Dash.pasangInventaris(ctx, d);
      if (tab === 'ops') Ops.pasang(ctx.el, d, ctx.q);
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
      chip(k.sert_kedaluwarsa, 'Sertifikat Kedaluwarsa', 'c-tidak', '#/sertifikat?tampil=tabel&status=KEDALUWARSA') + chip(k.sert_belum_ada || 0, 'Sertifikat Belum Ada', 'c-blm', '#/sertifikat?tampil=tabel&status=BELUM_ADA') + chip(k.dok_kru_akan, 'Dokumen Kru Akan Kedaluwarsa', 'c-syarat', '#/dashboard?tab=sertikru') +
      chip(k.dok_kru_kedaluwarsa, 'Dokumen Kru Kedaluwarsa', 'c-tidak', '#/kru?tampil=matriks&stdok=KEDALUWARSA') + chip(k.dok_kru_belum_ada || 0, 'Dokumen Kru Belum Ada', 'c-blm', '#/kru?tampil=matriks&stdok=BELUM_ADA') + chip(k.temuan_terbuka, 'Temuan Terbuka', 'c-tidak', '#/temuan?status=TERBUKA') +
      chip(k.temuan_lewat, 'Temuan Lewat Batas', 'c-tidak', '#/temuan?lewat=1') + chip(k.temuan_selesai, 'Temuan Selesai', '', '#/temuan?status=CLOSED') +
      chip(k.kapal_docking_rusak, 'Kapal Docking/Rusak', 'c-biru', '#/kapal?operasi=DOCKING') + chip(k.kapal_beroperasi, 'Kapal Beroperasi', '', '#/kapal?operasi=BEROPERASI') + '</div>' +
      (d.persen ? Dash.kartuPersen(d.persen, ctx) : '') +
      '<div class="grid g-utama">' +
        '<div class="kolom gap-l">' +
          '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('ship') + 'Status Armada</h3><a class="tebal kecil" href="#/kapal' + kq({}) + '">Lihat semua kapal ' + ikon('arrow-right', 'ik-s') + '</a></div>' +
          '<div class="kartu-isi"><div class="grid g2">' + (kartu.length ? kartu.slice(0, 6).map(function (x) { return KartuKapal.html(x); }).join('') : Kosong.html('ship', 'Belum ada kapal', 'Tambahkan kapal di menu Kapal.')) + '</div></div></section>' +
          '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('triangle-alert') + 'Temuan Perlu Tindakan</h3>' + (Sesi.boleh('TEMUAN', 'tambah') ? '<button class="tbl tbl-kecil" data-aksi="tambahTemuan">' + ikon('plus', 'ik-s') + 'Tambah Temuan</button>' : '') + '</div><div class="kartu-isi" data-tabel="temuanDash"></div></section>' +
        '</div>' +
        '<div class="kolom gap-l">' +
          '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('calendar-clock') + 'Agenda Kedaluwarsa</h3></div><div class="kartu-isi">' +
            '<div class="agenda-pita"><a href="#/dashboard?tab=sertikru"><i>' + (a.h30 || 0) + '</i>30 hari</a><a href="#/dashboard?tab=sertikru" class="c2"><i>' + (a.h14 || 0) + '</i>14 hari</a><a href="#/dashboard?tab=sertikru" class="c3"><i>' + (a.h7 || 0) + '</i>7 hari</a></div>' +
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
  /** v2.9: kartu Persentase Armada — 6 cincin (temuan selesai, sertifikat berlaku, dokumen kru berlaku, BBM, air tawar, pelumas). */
  warnaPersen: function (p, cairan, ambang) {
    if (p == null) return WARNA.status.LAIN;
    if (cairan) return p < ambang ? WARNA.status.KEDALUWARSA : p < ambang * 2 ? WARNA.status.AKAN : '#2F63B5';
    return p >= 90 ? WARNA.status.VALID : p >= 75 ? WARNA.status.AKAN : WARNA.status.KEDALUWARSA;
  },
  cincin: function (p, warna) {
    var r = 30, c = 2 * Math.PI * r, d = p == null ? 0 : Math.max(0, Math.min(100, p)) / 100 * c;
    return '<svg class="cincin" viewBox="0 0 76 76" aria-hidden="true"><circle cx="38" cy="38" r="' + r + '" fill="none" stroke="' + WARNA.grid + '" stroke-width="9"/>' +
      (d ? '<circle cx="38" cy="38" r="' + r + '" fill="none" stroke="' + warna + '" stroke-width="9" stroke-linecap="round" stroke-dasharray="' + d.toFixed(2) + ' ' + (c - d).toFixed(2) + '" transform="rotate(-90 38 38)"/>' : '') + '</svg>';
  },
  kartuPersen: function (P, ctx) {
    var amb = P.ambang_rob || 25, liter = function (v) { return v == null ? '–' : angka(v, 0) + ' L'; };
    var ubin = function (o) {
      var w = Dash.warnaPersen(o.p, o.cairan, amb);
      return '<a class="persen-ubin" href="' + o.href + '"' + (o.aksi ? ' data-aksi="' + o.aksi + '"' : '') + ' title="' + esc(o.tip || '') + '">' + Dash.cincin(o.p, w) +
        '<div class="isi-flex"><span class="persen-lbl">' + ikon(o.ik, 'ik-s') + esc(o.l) + '</span><b style="color:' + (o.p == null ? 'var(--taupe)' : w) + '">' + (o.p == null ? '–' : angka(o.p, o.p % 1 ? 1 : 0) + '%') + '</b>' +
        '<small>' + o.sub + '</small>' + (o.peringatan ? '<small class="persen-awas">' + o.peringatan + '</small>' : '') + '</div></a>';
    };
    var t = P.temuan || {}, s = P.sertifikat || {}, k = P.dokumen_kru || {};
    var dokSub = function (x, kata) { return x.total ? angka(x.berlaku) + ' dari ' + angka(x.total) + ' ' + kata + ' berlaku' : 'Belum ada data'; };
    var dokAwas = function (x) { return [x.kedaluwarsa ? x.kedaluwarsa + ' kedaluwarsa' : '', x.belum_ada ? x.belum_ada + ' belum ada' : ''].filter(Boolean).join(' · '); };
    var cair = function (key, l, ik) {
      var c = P[key];
      if (!c) return ubin({ l: l, ik: ik, p: null, cairan: true, href: '#', aksi: 'rincianCairan', sub: 'Belum ada data' });
      var sub = c.total_kap ? liter(c.total_rob) + ' dari ' + liter(c.total_kap) + ' · ' + c.kapal_data + '/' + c.kapal.length + ' kapal' : c.kapal_kap ? 'Belum ada ROB tercatat' : 'Isi kapasitas tangki di Data Kapal';
      var awas = [c.rendah ? c.rendah + ' kapal < ' + amb + '%' : '', c.kapal_basi ? c.kapal_basi + ' data > ' + (P.basi_hari || 7) + ' hari' : ''].filter(Boolean).join(' · ');
      return ubin({ l: l, ik: ik, p: c.persen, cairan: true, href: '#', aksi: 'rincianCairan', sub: sub, peringatan: awas, tip: 'Persentase = total ROB terakhir ÷ total kapasitas tangki kapal yang terdata. Klik untuk rincian per kapal.' });
    };
    ctx.aksi.rincianCairan = function () { Dash.rincianCairan(P); };
    ctx.aksi.catatRob = function () { Dash.formRob(P); };
    return '<section class="kartu mb"><div class="kartu-kepala" style="flex-wrap:wrap"><h3>' + ikon('gauge') + 'Persentase Armada</h3><div class="baris bungkus">' +
      '<button class="tbl tbl-kecil" data-aksi="rincianCairan">' + ikon('table', 'ik-s') + 'Rincian tangki per kapal</button>' +
      (P.boleh_rob ? '<button class="tbl tbl-kecil" data-aksi="catatRob">' + ikon('plus', 'ik-s') + 'Catat ROB</button>' : '') + '</div></div>' +
      '<div class="kartu-isi"><div class="grid g6 persen-grid">' +
        ubin({ l: 'Temuan selesai', ik: 'clipboard-check', p: t.persen, href: '#/temuan', sub: t.total ? angka(t.selesai) + ' dari ' + angka(t.total) + ' temuan' : 'Belum ada temuan', peringatan: t.lewat ? t.lewat + ' lewat batas' : '', tip: 'Temuan Close ÷ semua temuan (tidak termasuk yang dibatalkan).' }) +
        ubin({ l: 'Sertifikat kapal', ik: 'badge-check', p: s.persen, href: '#/sertifikat?tampil=tabel', sub: dokSub(s, 'sertifikat'), peringatan: dokAwas(s), tip: 'Valid + akan kedaluwarsa ÷ semua sertifikat wajib/tercatat (kecuali Tidak Berlaku).' }) +
        ubin({ l: 'Dokumen kru', ik: 'users', p: k.persen, href: '#/dashboard?tab=sertikru&jenis=kru', sub: dokSub(k, 'dokumen'), peringatan: dokAwas(k), tip: 'Dokumen wajib kru on board yang masih berlaku ÷ semua dokumen wajib.' }) +
        cair('bbm', 'Bahan bakar (BBM)', 'fuel') + cair('air', 'Air tawar', 'droplet') + cair('pelumas', 'Minyak pelumas', 'oil-can') +
      '</div><p class="redup kecil mt-s">Tangki = ROB terakhir tiap kapal ÷ kapasitas tangki (Data Kapal › Tangki). Merah bila &lt; ' + amb + '%, data ROB dianggap lama bila lebih dari ' + (P.basi_hari || 7) + ' hari.</p></div></section>';
  },
  rincianCairan: function (P) {
    var jenis = [['bbm', 'BBM'], ['air', 'Air tawar'], ['pelumas', 'Pelumas']], amb = P.ambang_rob || 25, peta = {};
    jenis.forEach(function (j) { ((P[j[0]] || {}).kapal || []).forEach(function (r) { (peta[r.kapal_id] = peta[r.kapal_id] || { nama: r.nama_kapal })[j[0]] = r; }); });
    var ids = Object.keys(peta).sort(function (a, b) { return String(peta[a].nama).localeCompare(String(peta[b].nama)); });
    var sel = function (r) {
      if (!r) return '<td>–</td>';
      var w = Dash.warnaPersen(r.persen, true, amb);
      return '<td data-l="">' + (r.persen != null ? '<div class="baris-antara kecil"><b style="color:' + w + '">' + angka(r.persen, r.persen % 1 ? 1 : 0) + '%</b><span class="redup">' + angka(r.rob, 0) + ' / ' + angka(r.kapasitas, 0) + ' L</span></div><div class="bar mt-s"><i style="width:' + Math.min(100, r.persen) + '%;background:' + w + '"></i></div>'
        : '<span class="redup kecil">' + (r.rob != null ? angka(r.rob, 0) + ' L · kapasitas belum diisi' : r.kapasitas != null ? 'Belum ada ROB' : 'Belum ada data') + '</span>') +
        (r.tanggal ? '<span class="sub' + (r.basi ? '" style="color:var(--brick)' : '') + '">' + tgl(r.tanggal) + (r.basi ? ' · lama' : '') + '</span>' : '') + '</td>';
    };
    Laci.buka({ judul: 'Isi tangki per kapal', lebar: 'lebar', isi: '<div class="tabel-wadah"><table class="tb tb-padat kartu-m"><thead><tr><th>Kapal</th><th>BBM</th><th>Air tawar</th><th>Minyak pelumas</th></tr></thead><tbody>' +
      (ids.map(function (id) { var x = peta[id]; return '<tr><td data-l="Kapal"><b>' + esc(x.nama) + '</b></td>' + sel(x.bbm) + sel(x.air) + sel(x.pelumas) + '</tr>'; }).join('') || '<tr><td colspan="4" class="redup">Belum ada kapal.</td></tr>') +
      '</tbody></table></div><p class="redup kecil mt-s">Sumber: data Operasional & BBM (sinkron aplikasi operasional) dan catatan ROB manual. Kapasitas tangki diisi di Data Kapal › Tangki.</p>',
      kaki: (P.boleh_rob ? '<button class="tbl" data-aksi="rob">' + ikon('plus') + 'Catat ROB</button>' : '') + '<button class="tbl tbl-utama" data-aksi="tutup">Tutup</button>',
      aksi: { rob: function () { Dash.formRob(P); } } });
  },
  formRob: function (P) {
    var kapal = Sesi.boot.kapal.map(function (k) { return [k.kapal_id, k.nama_kapal]; });
    var rec = Laci.buka({ judul: 'Catat ROB tangki', isi: '<div class="kotak kotak-info mb">' + ikon('info') + '<div>Untuk hasil sounding harian bila aplikasi operasional belum mengirim angka air tawar atau minyak pelumas. Mencatat ulang kapal dan tanggal yang sama akan memperbarui catatan itu.</div></div>' +
      '<form novalidate>' + Form.html([
        { k: 'kapal_id', l: 'Kapal', t: 'pilih', w: 1, o: kapal, def: kapal.length === 1 ? kapal[0][0] : '' },
        { k: 'tanggal', l: 'Tanggal sounding', t: 'tanggal', w: 1, def: hariIni() },
        { k: 'grup1', l: 'Sisa di tangki (ROB, liter)', t: 'grup' },
        { k: 'rob_akhir_liter', l: 'BBM', t: 'angka', p: 'liter' },
        { k: 'air_tawar_rob_akhir', l: 'Air tawar', t: 'angka', p: 'liter' },
        { k: 'pelumas_rob_akhir', l: 'Minyak pelumas', t: 'angka', p: 'liter' },
        { k: 'grup2', l: 'Pengisian hari itu (opsional, liter)', t: 'grup' },
        { k: 'bunker_liter', l: 'Bunker BBM', t: 'angka' }, { k: 'air_tawar_isi', l: 'Isi air tawar', t: 'angka' }, { k: 'pelumas_isi', l: 'Isi pelumas', t: 'angka' },
        { k: 'catatan', l: 'Catatan', t: 'panjang', penuh: 1 }
      ]) + '</form>',
      kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
      aksi: { simpan: function (btn) {
        var f = $('form', rec.el); if (!Form.cekWajib(f)) return; var x = Form.baca(f);
        sibuk(btn, T('ops.catatRob', x)).then(function () { Laci.tutupSemua(); Toast.ok('ROB tercatat.'); segarkanHalaman(); }).catch(function (er) { if (!Form.galat(f, er)) Toast.galat(er); });
      } } });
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
    var seg = function (x) { return [{ l: 'Valid', v: x.VALID, w: W.VALID }, { l: 'Akan kedaluwarsa', v: x.AKAN, w: W.AKAN }, { l: 'Kedaluwarsa', v: x.KEDALUWARSA, w: W.KEDALUWARSA }, { l: 'Belum ada', v: x.BELUM_ADA || 0, w: W.BELUM_ADA }, { l: 'Lainnya', v: x.LAIN, w: W.LAIN }]; };
    var pitaH = d.pita_hari || [60, 30, 14, 7];
    // v2.3: filter jenis dokumen (Semua / Sertifikat kapal / Dokumen kru) + ekspor
    var jenis = ({ kapal: 'kapal', kru: 'kru' })[ctx.q.jenis] || '', adaKapal = jenis !== 'kru', adaKru = jenis !== 'kapal';
    var cocok = function (r) { return !jenis || (jenis === 'kapal' ? r.asal === 'KAPAL' : r.asal === 'KRU'); };
    var nLewat = jenis ? d.kedaluwarsa.filter(cocok).length + (d.jumlah_kedaluwarsa > d.kedaluwarsa.length ? '+' : '') : d.jumlah_kedaluwarsa;
    var filterJenis = '<div class="fld"><label>Jenis dokumen</label><select class="in" data-ubah="jenisDok" name="jenis">' +
      [['', 'Semua'], ['kapal', 'Sertifikat kapal'], ['kru', 'Dokumen kru']].map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === jenis ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></div>';
    var tombolEkspor = '<button class="tbl tbl-kecil" data-aksi="ekspor" title="Ekspor ke PDF, Excel, Word, CSV atau WhatsApp">' + ikon('download', 'ik-s') + 'Ekspor</button>';
    var kartuKapal = '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('badge-check') + 'Sertifikat Kapal</h3><a class="kecil tebal" href="#/sertifikat">Matriks ' + ikon('arrow-right', 'ik-s') + '</a></div><div class="kartu-isi">' + Grafik.donat(seg(dS), null, 'sertifikat') + '</div></section>';
    var kartuKru = '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('users') + 'Dokumen Kru (wajib)</h3><a class="kecil tebal" href="#/kru?tampil=matriks">Matriks ' + ikon('arrow-right', 'ik-s') + '</a></div><div class="kartu-isi">' + Grafik.donat(seg(dK), null, 'dokumen') + '</div></section>';
    var h = FilterArmada.html(ctx.q, { tambahan: filterJenis, tombol: tombolEkspor }) +
      (jenis ? '<div class="mb">' + (adaKapal ? kartuKapal : kartuKru) + '</div>' : '<div class="grid g2 mb">' + kartuKapal + kartuKru + '</div>') +
      '<section class="kartu mb"><div class="kartu-kepala"><h3>' + ikon('calendar-clock') + (jenis === 'kapal' ? 'Sertifikat Kapal ' : jenis === 'kru' ? 'Dokumen Kru ' : '') + 'Akan Kedaluwarsa (≤ ' + pitaH[0] + ' hari)</h3><div class="segmen">' + pitaH.map(function (x) { return '<button data-aksi="pita" data-h="' + x + '" class="' + ((ctx.st.pita || pitaH[0]) == x ? 'aktif' : '') + '">≤ ' + x + ' h</button>'; }).join('') + '</div></div><div class="kartu-isi" data-tabel="pita"></div></section>' +
      '<div class="' + (adaKru ? 'grid g2 ' : '') + 'mb"><section class="kartu"><div class="kartu-kepala"><h3>' + ikon('circle-x') + 'Sudah Kedaluwarsa (' + nLewat + ')</h3></div><div class="kartu-isi" data-tabel="lewat"></div></section>' +
      (adaKru ? '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('user') + 'Kru dengan Dokumen Tidak Valid (' + d.jumlah_kru_tidak_valid + ')</h3></div><div class="kartu-isi" data-tabel="kruTV"></div></section>' : '') + '</div>' +
      (adaKru && d.pengawakan && d.pengawakan.length ? '<section class="kartu mb"><div class="kartu-kepala"><h3>' + ikon('shield-check') + 'Pengawakan vs Safe Manning</h3><a class="kecil tebal" href="#/kru?tampil=sm">Rincian ' + ikon('arrow-right', 'ik-s') + '</a></div><div class="kartu-isi"><div class="tabel-wadah m-polos"><table class="tb tb-padat kartu-m"><thead><tr><th>Kapal</th><th>Safe Manning</th><th class="angka">Minimum</th><th class="angka">On board</th><th class="angka">Posisi kosong</th><th class="angka">Ijazah kurang</th><th>Masalah</th></tr></thead><tbody>' +
        d.pengawakan.map(function (x) {
          return '<tr class="klik" onclick="location.hash=\'#/kru?tampil=sm&kapal_id=' + encodeURIComponent(x.kapal_id) + '\'"><td data-l="Kapal"><b>' + esc(x.nama_kapal) + '</b></td>' + (x.ada_sm ? '<td data-l="Safe Manning">' + esc(x.nomor) + ' ' + pil('dokumen', x.status_sm) + '</td><td class="angka" data-l="Minimum">' + x.minimum + '</td><td class="angka" data-l="On board">' + x.onboard + '</td>' +
            '<td class="angka" data-l="Posisi kosong"><b style="color:' + (x.kurang ? 'var(--brick)' : 'var(--laik)') + '">' + x.kurang + '</b></td><td class="angka" data-l="Ijazah kurang"><b style="color:' + (x.ijazah_kurang ? '#8a6a10' : 'var(--laik)') + '">' + x.ijazah_kurang + '</b></td>' +
            '<td data-l="Masalah" class="kecil">' + (x.masalah.length ? esc(x.masalah.slice(0, 3).map(function (m) { return m.label + (m.kurang ? ' kurang ' + m.kurang : '') + (m.ijazah_kurang ? ' (' + m.ijazah_kurang + ' ijazah < ' + m.ijazah + ')' : ''); }).join('; ')) + (x.masalah.length > 3 ? ' …' : '') : '<span style="color:var(--laik)">Memenuhi</span>') + '</td>'
            : '<td colspan="6" class="redup kecil">Belum ada data Safe Manning</td>') + '</tr>';
        }).join('') + '</tbody></table></div></div></section>' : '') +
      (!adaKru ? '' : '<div class="grid g2"><section class="kartu"><div class="kartu-kepala"><h3>' + ikon('shield-check') + 'Kompetensi & PKL</h3></div><div class="kartu-isi"><div class="dl">' +
        Object.keys(d.kompetensi || {}).map(function (k) { var x = d.kompetensi[k]; return '<div><dt>' + esc(k) + '</dt><dd>' + (typeof x === 'object' ? Object.keys(x).map(function (s) { return esc(s) + ': ' + esc(x[s]); }).join(' · ') : esc(x)) + '</dd></div>'; }).join('') +
      '</div></div></section>' +
      '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('book-user') + 'Buku Pelaut</h3><a class="kecil tebal" href="#/buku-pelaut">Kelola ' + ikon('arrow-right', 'ik-s') + '</a></div><div class="kartu-isi"><div class="dl">' +
        Object.keys(d.buku || {}).map(function (k) { var x = d.buku[k]; return '<div><dt>' + esc(k.replace(/_/g, ' ')) + '</dt><dd>' + (typeof x === 'object' ? Object.keys(x).map(function (s) { return esc(LABEL.posisi[s] || s) + ': ' + esc(x[s]); }).join(' · ') : esc(x)) + '</dd></div>'; }).join('') +
      '</div></div></section></div>');
    ctx.aksi.pita = function (el) { ctx.st.pita = +el.getAttribute('data-h'); ctx.muatUlang(); };
    ctx.aksi.jenisDok = function (el) { var q = Object.assign({}, ctx.q); if (el.value) q.jenis = el.value; else delete q.jenis; ctx.pergi(q); };
    ctx.aksi.ekspor = function (el) {
      Ekspor.menu(el, function () {
        return Q('dash.sertikru', Object.assign({}, FilterArmada.dari(ctx.q), { lengkap: 1 })).then(function (L) { return Dash.dokSertikru(L, jenis, ctx.q); });
      }, { modul: 'DASHBOARD', ref: 'sertikru' + (jenis ? ':' + jenis : '') });
    };
    return h;
  },
  /** Dokumen ekspor Dashboard Sertifikat & Kru (v2.3). jenis: '' | 'kapal' | 'kru'. */
  dokSertikru: function (L, jenis, q) {
    var lbl = function (s) { return LABEL.dokumen[s] || s || ''; }, sisa = function (v) { return v == null ? '' : v; };
    var cak = q.kapal_id ? (Sesi.peta.kapal[q.kapal_id] || {}).nama_kapal || q.kapal_id : q.cabang_id ? 'Cabang ' + ((Sesi.peta.cabang[q.cabang_id] || {}).nama || q.cabang_id) : q.regional_id ? 'Regional ' + q.regional_id : 'Semua kapal';
    var ring = function (x) { return [x.VALID, x.AKAN, x.KEDALUWARSA, x.BELUM_ADA || 0, x.LAIN]; };
    var judulJ = jenis === 'kapal' ? 'Sertifikat Kapal' : jenis === 'kru' ? 'Dokumen Kru' : 'Sertifikat Kapal & Dokumen Kru';
    var bagian = [{ judul: 'Ringkasan', tabel: { kepala: ['Kelompok', 'Valid', 'Akan kedaluwarsa', 'Kedaluwarsa', 'Belum ada', 'Lainnya'],
      baris: [].concat(jenis !== 'kru' ? [['Sertifikat kapal'].concat(ring(L.donut_sertifikat))] : [], jenis !== 'kapal' ? [['Dokumen kru (wajib)'].concat(ring(L.donut_kru))] : []) } }];
    if (jenis !== 'kru') bagian.push({ judul: 'Sertifikat Kapal', waMaks: 40, tabel: { kepala: ['Kapal', 'Kode', 'Sertifikat', 'Nomor', 'Berakhir', 'Sisa (hari)', 'Status'],
      baris: L.daftar_kapal.map(function (r) { return [r.nama_kapal, r.kode, r.nama, r.nomor, r.tgl ? tgl(r.tgl) : '', sisa(r.sisa), lbl(r.status)]; }) } });
    if (jenis !== 'kapal') {
      bagian.push({ judul: 'Dokumen Kru (wajib)', waMaks: 40, tabel: { kepala: ['Kru', 'Jabatan', 'Kapal', 'Kode', 'Dokumen', 'Berakhir', 'Sisa (hari)', 'Status'],
        baris: L.daftar_kru.map(function (r) { return [r.nama_kru, r.jabatan, r.nama_kapal, String(r.kode).replace('CC-', ''), r.nama, r.tgl ? tgl(r.tgl) : '', sisa(r.sisa), lbl(r.status)]; }) } });
      bagian.push({ judul: 'Kru dengan Dokumen Tidak Valid', waMaks: 30, tabel: { kepala: ['Kru', 'Jabatan', 'Kapal', 'Jumlah', 'Dokumen bermasalah'],
        baris: L.kru_tidak_valid.map(function (r) { return [r.nama, r.jabatan, r.nama_kapal, r.masalah.length, r.masalah.map(function (m) { return String(m.kode).replace('CC-', '') + ' (' + lbl(m.status) + ')'; }).join('; ')]; }) } });
    }
    return { judul: 'Monitoring ' + judulJ, sub: cak, lanskap: true, nama: 'Monitoring_' + judulJ.replace(/[^A-Za-z]+/g, '_') + '_' + hariIni(),
      meta: [['Per tanggal', tgl(hariIni(), true)], ['Cakupan', cak], ['Jenis', jenis === 'kapal' ? 'Sertifikat kapal' : jenis === 'kru' ? 'Dokumen kru' : 'Semua']], bagian: bagian };
  },
  pasangSertikru: function (ctx, d) {
    var batas = ctx.st.pita || (d.pita_hari || [60])[0];
    var kolomDok = [
      { k: 'nama', l: 'Dokumen', f: function (r) { return '<span class="sel-utama">' + esc(r.nama) + '</span><span class="sub">' + (r.asal === 'KAPAL' ? 'Sertifikat kapal' : 'Dokumen kru') + '</span>'; } },
      { k: 'pemilik', l: 'Kapal / Kru' }, { k: 'tgl', l: 'Berakhir', f: function (r) { return '<span class="nowrap">' + tgl(r.tgl) + '</span>'; } },
      { k: 'sisa', l: 'Sisa', kls: 'angka', f: function (r) { return '<b style="color:' + (r.sisa < 0 ? 'var(--brick)' : r.sisa <= 14 ? '#8a6a10' : 'inherit') + '">' + sisaTeks(r.sisa) + '</b>'; } }
    ];
    var buka = function (r) { if (r.asal === 'KAPAL') Sertifikat.detail(r.ref); else Kru.detail(r.crew_id); };
    var jenis = ({ kapal: 'KAPAL', kru: 'KRU' })[ctx.q.jenis] || '', cocok = function (r) { return !jenis || r.asal === jenis; };
    Tabel.pasang($('[data-tabel=pita]', ctx.el), { id: 'dashPita', rows: d.pita.filter(function (r) { return r.sisa <= batas && cocok(r); }), kolom: kolomDok, klik: buka, batas: 25 });
    Tabel.pasang($('[data-tabel=lewat]', ctx.el), { id: 'dashLewat', rows: d.kedaluwarsa.filter(cocok), kolom: kolomDok, klik: buka, batas: 15 });
    if ($('[data-tabel=kruTV]', ctx.el)) Tabel.pasang($('[data-tabel=kruTV]', ctx.el), { id: 'dashKruTV', rows: d.kru_tidak_valid, batas: 15, kolom: [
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
  teknis: function (d, ctx) {
    var k = d.kpi, st = d.perbaikan_status || {};
    var h = FilterArmada.html(ctx.q, { waktu: d.diperbarui_pada }) +
      '<div class="grid g4 kpi-grid mb">' + '<a class="kartu kpi syarat" href="#/perawatan?k=jalan"><b>' + k.perbaikan_jalan + '</b><span>Perbaikan berjalan</span></a>' +
        '<div class="kartu kpi"><b>' + (k.mttr_hari == null ? '–' : angka(k.mttr_hari)) + '</b><span>Rata-rata hari perbaikan (90 hari)</span></div>' +
        '<a class="kartu kpi ' + (k.rencana_terlambat ? 'tidak' : 'laik') + '" href="#/perawatan?seg=rencana&k=terlambat"><b>' + k.rencana_terlambat + '</b><span>Perawatan terlambat</span></a>' +
        '<a class="kartu kpi ' + (k.sea_trial_terbuka ? 'tidak' : '') + '" href="#/docking"><b>' + k.docking_jalan + '</b><span>Docking berjalan</span></a></div>' +
      '<div class="chips mb"><a class="chip" href="#/perawatan?seg=rencana&k=segera"><i></i>Perawatan 30 hari ke depan (' + k.rencana_30 + ')</a><a class="chip" href="#/perawatan?seg=kegiatan"><i></i>Kegiatan perawatan 30 hari (' + k.kegiatan_30 + ')</a>' +
        '<a class="chip" href="#/perawatan?status=SELESAI"><i></i>Perbaikan selesai 90 hari (' + k.perbaikan_selesai_90 + ')</a><a class="chip c-tidak" href="#/docking"><i></i>Rekomendasi sea trial terbuka (' + k.sea_trial_terbuka + ')</a></div>' +
      '<div class="grid g2 mb"><section class="kartu"><div class="kartu-kepala"><h3>' + ikon('wrench') + 'Perbaikan berjalan per status</h3></div><div class="kartu-isi">' +
        Grafik.donat(Object.keys(LABEL.perbaikan).filter(function (s) { return s !== 'SELESAI' && s !== 'DIBATALKAN'; }).map(function (s, i) { return { l: LABEL.perbaikan[s], v: st[s] || 0, w: ['#E2A72E', '#3F6FA8', '#A63F3C'][i] }; }), null, 'berjalan') + '</div></section>' +
      '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('ship') + 'Per kapal</h3></div><div class="kartu-isi" data-tabel="tkKapal"></div></section></div>' +
      '<div class="grid g2 mb"><section class="kartu"><div class="kartu-kepala"><h3>' + ikon('hourglass') + 'Perbaikan paling lama</h3><a class="kecil tebal" href="#/perawatan">Semua ' + ikon('arrow-right', 'ik-s') + '</a></div><div class="kartu-isi" data-tabel="tkLama"></div></section>' +
      '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('calendar-clock') + 'Perawatan terlambat</h3></div><div class="kartu-isi" data-tabel="tkRpw"></div></section></div>' +
      '<div class="grid g2"><section class="kartu"><div class="kartu-kepala"><h3>' + ikon('anchor') + 'Docking berjalan</h3></div><div class="kartu-isi" data-tabel="tkDck"></div></section>' +
      '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('ship-wheel') + 'Rekomendasi sea trial terbuka</h3></div><div class="kartu-isi" data-tabel="tkSt"></div></section></div>';
    return h;
  },
  pasangTeknis: function (ctx, d) {
    Tabel.pasang($('[data-tabel=tkKapal]', ctx.el), { id: 'tkKapal', rows: d.per_kapal, batas: 20, klik: function (r) { location.hash = '#/kapal/' + encodeURIComponent(r.kapal_id) + '?tab=perawatan'; }, kolom: [
      { k: 'nama_kapal', l: 'Kapal', f: function (r) { return '<span class="sel-utama">' + esc(r.nama_kapal) + '</span>'; } }, { k: 'perbaikan', l: 'Perbaikan', kls: 'angka' },
      { k: 'terlambat', l: 'PMS terlambat', kls: 'angka', f: function (r) { return r.terlambat ? '<b style="color:var(--brick)">' + r.terlambat + '</b>' : '0'; } }, { k: 'sea_trial', l: 'Sea trial', kls: 'angka' },
      { k: 'docking', l: 'Docking', f: function (r) { return r.docking ? pil('docking', r.docking) : '<span class="redup">–</span>'; } }] });
    Tabel.pasang($('[data-tabel=tkLama]', ctx.el), { id: 'tkLama', rows: d.perbaikan_lama, batas: 10, kosong: '<div class="redup kecil" style="padding:10px">Tidak ada perbaikan berjalan.</div>', klik: function (r) { location.hash = '#/perawatan?buka=' + encodeURIComponent(r.perbaikan_id); }, kolom: [
      { k: 'uraian', l: 'Perbaikan', f: function (r) { return '<span class="sel-utama">' + esc(r.uraian) + '</span><span class="sub">' + esc(namaKapalPendek(r.nama_kapal) + (r.peralatan ? ' · ' + r.peralatan : '')) + '</span>'; } },
      { k: 'umur', l: 'Umur', kls: 'angka', f: function (r) { return r.umur + ' h'; } }, { k: 'status', l: 'Status', f: function (r) { return pil('perbaikan', r.status); } }] });
    Tabel.pasang($('[data-tabel=tkRpw]', ctx.el), { id: 'tkRpw', rows: d.rencana_terlambat, batas: 10, kosong: '<div class="redup kecil" style="padding:10px">Tidak ada perawatan terlambat.</div>', klik: function () { location.hash = '#/perawatan?seg=rencana&k=terlambat'; }, kolom: [
      { k: 'peralatan', l: 'Perawatan', f: function (r) { return '<span class="sel-utama">' + esc(r.peralatan) + '</span><span class="sub">' + esc(namaKapalPendek(r.nama_kapal) + ' · ' + r.pekerjaan) + '</span>'; } },
      { k: 'tgl_rencana', l: 'Rencana', f: function (r) { return '<span class="nowrap">' + tgl(r.tgl_rencana) + '</span>'; } }, { k: 'lewat', l: 'Lewat', kls: 'angka', f: function (r) { return '<b style="color:var(--brick)">' + r.lewat + ' h</b>'; } }] });
    Tabel.pasang($('[data-tabel=tkDck]', ctx.el), { id: 'tkDck', rows: d.docking, kosong: '<div class="redup kecil" style="padding:10px">Tidak ada docking berjalan.</div>', klik: function (r) { location.hash = '#/docking/' + encodeURIComponent(r.docking_id); }, kolom: Docking.kolom().filter(function (c) { return c.k !== 'galangan'; }) });
    Tabel.pasang($('[data-tabel=tkSt]', ctx.el), { id: 'tkSt', rows: d.sea_trial, batas: 10, kosong: '<div class="redup kecil" style="padding:10px">Tidak ada rekomendasi terbuka.</div>', klik: function (r) { if (r.temuan_id) Temuan.detail(r.temuan_id); }, kolom: [
      { k: 'item_uji', l: 'Rekomendasi', f: function (r) { return '<span class="sel-utama">' + esc(r.rekomendasi) + '</span><span class="sub">' + esc(namaKapalPendek(r.nama_kapal) + ' · ' + r.item_uji) + '</span>'; } },
      { k: 'tanggal', l: 'Tanggal', f: function (r) { return '<span class="nowrap">' + tgl(r.tanggal) + '</span>'; } }, { k: 'temuan_id', l: 'Temuan', f: function (r) { return esc(r.temuan_id || '–'); } }] });
  },
  inventarisD: function (d, ctx) {
    var k = d.kpi, ps = d.pengadaan_status || {};
    return FilterArmada.html(ctx.q, { waktu: d.diperbarui_pada }) +
      '<div class="grid g4 kpi-grid mb"><a class="kartu kpi ' + (k.rata_kesiapan != null && k.rata_kesiapan < 95 ? 'syarat' : 'laik') + '" href="#/inventaris?seg=kesiapan"><b>' + persen(k.rata_kesiapan) + '</b><span>Rata-rata kesiapan (' + k.kapal_terdata + '/' + k.kapal_total + ' kapal)</span></a>' +
        '<a class="kartu kpi ' + (k.kritis ? 'tidak' : 'laik') + '" href="#/inventaris?k=kritis"><b>' + k.kritis + '</b><span>Peralatan kritis tidak siap</span></a>' +
        '<a class="kartu kpi syarat" href="#/inventaris?k=perlu"><b>' + k.segera + '</b><span>Kedaluwarsa / servis ≤ 30 hari</span></a>' +
        '<a class="kartu kpi" href="#/inventaris?seg=pengadaan&k=jalan"><b>' + k.pengadaan_jalan + '</b><span>Pengadaan berjalan</span></a></div>' +
      '<div class="chips mb"><a class="chip c-tidak" href="#/inventaris?seg=pengadaan&k=tinggi"><i></i>Pengadaan prioritas tinggi (' + k.pengadaan_tinggi + ')</a><a class="chip c-syarat" href="#/inventaris?seg=publikasi"><i></i>Publikasi perlu koreksi / usang (' + k.publikasi_perlu + ')</a></div>' +
      '<div class="grid g2 mb"><section class="kartu"><div class="kartu-kepala"><h3>' + ikon('gauge') + 'Kesiapan per kapal</h3></div><div class="kartu-isi kolom">' +
        (d.per_kapal.length ? urutkan(d.per_kapal, function (x) { return x.persen == null ? 999 : x.persen; }).map(function (x) {
          return '<a href="#/kapal/' + encodeURIComponent(x.kapal_id) + '?tab=inventaris" style="color:inherit;text-decoration:none"><div class="baris-antara kecil tebal"><span>' + esc(x.nama_kapal) + (x.kritis ? ' <span class="pil p-tidak">' + x.kritis + ' kritis</span>' : '') + '</span><span class="mono">' + (x.ada ? persen(x.persen) : 'NA') + '</span></div>' + (x.ada ? F2.bar(x.persen, x.kritis ? 'b-tidak' : '') : '<div class="redup kecil">Inventaris belum diisi</div>') + '</a>';
        }).join('') : '<span class="redup">Belum ada kapal.</span>') + '</div></section>' +
      '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('chart-column') + 'Kesiapan per kategori</h3></div><div class="kartu-isi">' +
        (d.per_kategori.length ? Grafik.kolom(d.per_kategori.map(function (c) { return { l: c.label.split(' ')[0], v: c.persen == null ? 0 : Math.round(c.persen), w: c.persen < 95 ? '#E2A72E' : WARNA.seri }; }), { label: 'Kesiapan per kategori (%)' }) : '<div class="kosong" style="padding:20px">Belum ada data inventaris.</div>') +
        '<div class="chips mt">' + Object.keys(ps).map(function (s) { return '<a class="chip" href="#/inventaris?seg=pengadaan&status=' + s + '">' + esc(LABEL.pengadaan[s] || s) + ' (' + ps[s] + ')</a>'; }).join('') + '</div></div></section></div>' +
      '<div class="grid g2"><section class="kartu"><div class="kartu-kepala"><h3>' + ikon('circle-x') + 'Peralatan kritis tidak siap</h3></div><div class="kartu-isi" data-tabel="ivKritis"></div></section>' +
      '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('calendar-clock') + 'Segera kedaluwarsa / servis</h3></div><div class="kartu-isi" data-tabel="ivSegera"></div></section></div>' +
      '<section class="kartu mt"><div class="kartu-kepala"><h3>' + ikon('send') + 'Pengadaan berjalan</h3><a class="kecil tebal" href="#/inventaris?seg=pengadaan">Semua ' + ikon('arrow-right', 'ik-s') + '</a></div><div class="kartu-isi" data-tabel="ivPgd"></div></section>';
  },
  pasangInventaris: function (ctx, d) {
    Tabel.pasang($('[data-tabel=ivKritis]', ctx.el), { id: 'ivKritis', rows: d.kritis, batas: 15, kosong: '<div class="redup kecil" style="padding:10px">Semua peralatan kritis siap.</div>', klik: function (r) { location.hash = '#/inventaris' + qs({ kapal_id: r.kapal_id, k: 'kritis' }); }, kolom: [
      { k: 'nama', l: 'Peralatan', f: function (r) { return '<span class="sel-utama">' + esc(r.nama) + '</span><span class="sub">' + esc(namaKapalPendek(r.nama_kapal) + (r.lokasi ? ' · ' + r.lokasi : '')) + '</span>'; } }, { k: 'masalah', l: 'Masalah', f: function (r) { return '<span style="color:var(--brick)">' + esc(r.masalah) + '</span>'; } }] });
    Tabel.pasang($('[data-tabel=ivSegera]', ctx.el), { id: 'ivSegera', rows: d.segera, batas: 15, kosong: '<div class="redup kecil" style="padding:10px">Tidak ada yang jatuh tempo 60 hari ke depan.</div>', kolom: [
      { k: 'nama', l: 'Peralatan', f: function (r) { return '<span class="sel-utama">' + esc(r.nama) + '</span><span class="sub">' + esc(namaKapalPendek(r.nama_kapal)) + '</span>'; } }, { k: 'jenis', l: 'Jenis' },
      { k: 'tgl', l: 'Tanggal', f: function (r) { return '<span class="nowrap">' + tgl(r.tgl) + '</span>'; } }, { k: 'sisa', l: 'Sisa', kls: 'angka', f: function (r) { return sisaTeks(r.sisa); } }] });
    Tabel.pasang($('[data-tabel=ivPgd]', ctx.el), { id: 'ivPgd', rows: d.pengadaan, batas: 15, kosong: '<div class="redup kecil" style="padding:10px">Tidak ada pengadaan berjalan.</div>', klik: function (r) { location.hash = '#/inventaris?seg=pengadaan&q=' + encodeURIComponent(r.pengadaan_id); }, kolom: [
      { k: 'uraian', l: 'Kebutuhan', f: function (r) { return '<span class="sel-utama">' + esc(r.uraian) + '</span><span class="sub">' + esc(namaKapalPendek(r.nama_kapal || '') + ' · ' + r.pengadaan_id) + '</span>'; } },
      { k: 'prioritas', l: 'Prioritas', f: function (r) { return pil('prioritas', r.prioritas); } }, { k: 'umur', l: 'Umur', kls: 'angka', f: function (r) { return r.umur == null ? '–' : r.umur + ' h'; } }, { k: 'status', l: 'Status', f: function (r) { return pil('pengadaan', r.status); } }] });
  },
  ops: function (d, ctx) {
    var st = d.status_sinkron || {};
    ctx.aksi.periodeOps = function () { var q = Object.assign({}, ctx.q); $$('[data-ubah=periodeOps]', ctx.el).forEach(function (i) { q[i.name] = i.value; }); ctx.pergi(q); };
    return FilterArmada.html(ctx.q, { waktu: d.diperbarui_pada, tambahan: '<div class="fld"><label>Dari</label><input class="in" type="date" name="dari" value="' + esc(d.dari) + '" data-ubah="periodeOps"></div><div class="fld"><label>Sampai</label><input class="in" type="date" name="sampai" value="' + esc(d.sampai) + '" max="' + hariIni() + '" data-ubah="periodeOps"></div>' }) +
      (st.terakhir_data ? '<p class="redup kecil" style="margin-top:-6px">Data operasional terakhir masuk ' + tglJam(st.terakhir_data) + ' · ' + angka(st.jumlah, 0) + ' baris tersimpan.</p>' : '') +
      Ops.html(d, { sumber_terisi: st.sumber_terisi }, ctx.q);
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
