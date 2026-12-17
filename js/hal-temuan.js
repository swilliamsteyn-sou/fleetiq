/* FLEETIQ — Temuan (Defect List & Non-Conformity terpadu dari KDK, SPM, VOTE, GI, laporan kerusakan, sea trial, docking, audit):
 * daftar dengan filter klien, detail + linimasa tindak lanjut, catat tindakan + bukti, verifikasi penutupan, ubah klasifikasi, batal. */
'use strict';
var Temuan = {
  STATUS_TERBUKA: { OPEN: 1, IN_PROGRESS: 1, PENDING_VERIFICATION: 1, REJECTED: 1 },
  /** Kolom tabel temuan (dipakai juga di profil kapal & dashboard). */
  kolom: function () {
    return [
      { k: 'uraian', l: 'Temuan', f: function (t) { return '<span class="sel-utama">' + (t.prioritas === 'YA' && t.terbuka ? Prioritas.lencana(t) + ' ' : '') + esc(t.uraian) + (t.jumlah_kejadian > 1 ? ' <span class="lencana lencana-ulang" title="Masalah yang sama tercatat ' + t.jumlah_kejadian + ' kali (inspeksi/laporan berbeda)">×' + t.jumlah_kejadian + '</span>' : '') + (t.usulan_docking === 'YA' ? ' <span class="lencana lencana-dock" title="Diusulkan sebagai pekerjaan docking' + (t.pekerjaan_docking_id ? ' (sudah masuk daftar pekerjaan)' : '') + '">' + ikon('anchor', 'ik-s') + 'Docking</span>' : '') + '</span><span class="sub">' + esc([t.temuan_id, t.komponen, t.kode_lokasi ? Area.nama(t.kode_lokasi) : ''].filter(Boolean).join(' · ')) + '</span>'; } },
      { k: 'nama_kapal', l: 'Kapal', f: function (t) { return esc(namaKapalPendek(t.nama_kapal)); } },
      { k: 'sumber', l: 'Sumber', f: function (t) { return esc(t.jenis_inspeksi ? (t.jenis_inspeksi === 'GI' ? 'GI' : t.jenis_inspeksi) : LABEL.sumber[t.sumber] || t.sumber) + (t.jenis_temuan === 'NC' ? ' <span class="lencana">NC</span>' : ''); } },
      { k: 'klasifikasi', l: 'Klasifikasi', nilai: function (t) { return { CRITICAL: 0, MAJOR: 1, MINOR: 2, OBSERVATION: 3 }[t.klasifikasi]; }, f: function (t) { return klas(t.klasifikasi); } },
      { k: 'batas_waktu', l: 'Batas waktu', nilai: function (t) { return t.sisa == null ? 99999 : t.sisa; }, f: function (t) { return t.batas_waktu ? '<span class="nowrap">' + tgl(t.batas_waktu) + '</span>' + (t.terbuka && t.sisa != null ? '<span class="sub" style="color:' + (t.sisa < 0 ? 'var(--brick)' : t.sisa <= 7 ? '#8a6a10' : 'inherit') + ';font-weight:700">' + sisaTeks(t.sisa) + '</span>' : '') : '<span class="redup">–</span>'; } },
      { k: 'status', l: 'Status', f: function (t) { return pil('temuan', t.status); } }
    ];
  },

  /** Laporan temuan / kerusakan baru di luar inspeksi, atau ubah rincian. o: { kapal_id, id, data } */
  form: function (o) {
    o = o || {};
    if (!Sesi.boleh('TEMUAN', o.id ? 'ubah' : 'tambah')) { Toast.awas('Anda tidak memiliki izin untuk ini.'); return; }
    var d = o.data || {}, ubah = !!o.id;
    var fields = ubah ? [
      { k: 'uraian', l: 'Uraian temuan', t: 'panjang', w: 1, penuh: 1 }, { k: 'komponen', l: 'Komponen / lokasi' }, Area.field(d.kode_lokasi), { k: 'pic', l: 'PIC' },
      { k: 'penyebab', l: 'Penyebab', t: 'panjang' }, { k: 'tindakan_perbaikan', l: 'Tindakan perbaikan', t: 'panjang' },
      { k: 'tindakan_pencegahan', l: 'Tindakan pencegahan', t: 'panjang' }, { k: 'rekomendasi', l: 'Rekomendasi', t: 'panjang' }
    ] : [
      { k: 'kapal_id', l: 'Kapal', t: 'pilih', w: 1, o: opsiKapal(), def: o.kapal_id || (Sesi.boot.kapal.length === 1 ? Sesi.boot.kapal[0].kapal_id : '') },
      { k: 'sumber', l: 'Sumber', t: 'pilih', w: 1, kosong: false, def: 'LAPORAN_KERUSAKAN', o: opsiLabel('sumber').filter(function (x) { return x[0] !== 'INSPEKSI'; }) },
      { k: 'tanggal', l: 'Tanggal ditemukan', t: 'tanggal', w: 1, def: hariIni(), atr: ' max="' + hariIni() + '"' },
      { k: 'jenis_temuan', l: 'Jenis', t: 'pilih', kosong: false, o: [['DEFECT', 'Defect (kerusakan)'], ['NC', 'Non-Conformity (ketidaksesuaian)']] },
      { k: 'komponen', l: 'Komponen / lokasi', p: 'mis. Mesin induk kiri' }, Area.field(d.kode_lokasi), { k: 'kondisi', l: 'Kondisi', p: 'mis. bocor, aus, tidak berfungsi' },
      { k: 'uraian', l: 'Uraian temuan', t: 'panjang', w: 1, penuh: 1 },
      { k: 'klasifikasi', l: 'Klasifikasi', t: 'pilih', w: 1, def: 'MAJOR', kosong: false, o: opsiLabel('klasifikasi'), atr: ' data-ubah="klas"' },
      { k: 'alasan_klasifikasi', l: 'Alasan klasifikasi', p: 'opsional' },
      { k: 'penyebab', l: 'Dugaan penyebab', t: 'panjang' }, { k: 'rekomendasi', l: 'Rekomendasi', t: 'panjang' },
      { k: 'regulasi', l: 'Rujukan regulasi', p: 'opsional' }, { k: 'pic', l: 'PIC' },
      { k: 'foto', l: 'Foto', t: 'berkas', modul: 'TEMUAN', foto: 1, banyak: 1 },
      { k: 'prioritas', l: '', t: 'cek', teks: 'Tandai sebagai item prioritas (tampil paling atas di daftar temuan)', penuh: 1 }
    ];
    var rec = Laci.buka({ judul: ubah ? 'Ubah rincian temuan' : 'Laporkan temuan / kerusakan', lebar: 'lebar', laci: true, atas: ubah ? '<span class="redup kecil">' + esc(o.id) + '</span>' : '',
      isi: (ubah ? '' : '<div class="kotak kotak-info mb">' + ikon('info') + '<div>Temuan dari inspeksi dicatat otomatis saat mengisi checklist. Formulir ini untuk laporan kerusakan dari kapal, sea trial, docking, atau audit. Batas waktu ditetapkan otomatis sesuai klasifikasi.</div></div>') +
        '<form novalidate>' + Form.html(fields, d) + '</form>' + (ubah ? '' : '<div data-mirip></div>'),
      kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
      aksi: { simpan: function (btn) {
        var f = $('form', rec.el); if (!Form.cekWajib(f)) return; var x = Form.baca(f);
        if (!ubah) { x.foto = x.foto ? x.foto.split(',') : []; if (x.tanggal > hariIni()) return Form.galat(f, { fields: { tanggal: 'Tidak boleh di masa depan.' } }); }
        var gb = !ubah && $('[name=gabung_ke]:checked', rec.el), gabungKe = gb && gb.value ? gb.value : '';
        sibuk(btn, T('temuan.simpan', { id: o.id || '', data: x, gabung_ke: gabungKe }, { sesudah: sesudahPlus(ubah ? [['temuan.detail', { id: o.id }]] : []) })).then(function (r) {
          Laci.tutupSemua(); segarkanHalaman();
          Toast.ok(ubah ? 'Rincian temuan tersimpan.' : r.digabung ? 'Masalah ini sudah tercatat: dicatat sebagai kejadian ulang pada ' + r.id + ' (tidak membuat temuan ganda).' : 'Temuan dilaporkan.' + (x.klasifikasi === 'CRITICAL' ? ' Notifikasi CRITICAL dikirim.' : '')); Temuan.detail(r.id);
        }).catch(function (er) { if (!Form.galat(f, er)) Toast.galat(er); });
      } } });
    Berkas.pasang(rec.el);
    if (!ubah) {
      var kapalSel = $('[name=kapal_id]', rec.el), fotoIn = $('[data-berkas=foto]', rec.el);
      var atur = function () { fotoIn.setAttribute('data-kapal', kapalSel.value); }; kapalSel.addEventListener('change', atur); atur();
      Temuan.pasangMirip(rec.el, function () { return { kapal_id: kapalSel.value, uraian: $('[name=uraian]', rec.el).value, komponen: $('[name=komponen]', rec.el).value }; });
    }
  },

  /** Cek temuan serupa yang masih terbuka saat mengetik (register temuan bersama → tidak ada temuan ganda). */
  pasangMirip: function (root, ambil) {
    var w = $('[data-mirip]', root), terakhir = '';
    var cek = debounce(function () {
      var p = ambil(), kunci = p.kapal_id + '|' + p.komponen + '|' + p.uraian;
      if (kunci === terakhir) return; terakhir = kunci;
      if (!p.kapal_id || (p.komponen + ' ' + p.uraian).trim().length < 6) { w.innerHTML = ''; return; }
      Q('temuan.cariMirip', p).then(function (r) {
        if (terakhir !== kunci || !w.isConnected) return;
        w.innerHTML = r.rows.length ? '<div class="kotak kotak-peringatan mt">' + ikon('copy') + '<div class="isi-flex"><b>Masalah serupa sudah tercatat di kapal ini.</b> Pilih bila ini masalah yang sama, agar dicatat sebagai kejadian ulang (bukan temuan baru):' +
          '<div class="kolom mt-s">' + r.rows.map(function (m) {
            return '<label class="cek"><input type="radio" name="gabung_ke" value="' + esc(m.temuan_id) + '"> ' + klas(m.klasifikasi) + ' <span>' + esc((m.komponen ? m.komponen + ': ' : '') + m.uraian) + ' <span class="redup kecil">(' + esc(m.temuan_id) + ' · ' + esc(m.jenis_inspeksi || LABEL.sumber[m.sumber] || m.sumber) + ' · ' + tgl(m.dibuat_pada) + (m.jumlah_kejadian > 1 ? ' · ×' + m.jumlah_kejadian : '') + ' · kemiripan ' + m.skor + '%)</span></span></label>';
          }).join('') + '<label class="cek"><input type="radio" name="gabung_ke" value="" checked> Bukan, ini temuan baru</label></div></div></div>' : '';
      }).catch(function () { });
    }, 450);
    root.addEventListener('input', function (e) { if (e.target.name === 'uraian' || e.target.name === 'komponen') cek(); });
    root.addEventListener('change', function (e) { if (e.target.name === 'kapal_id') cek(); });
  },
  /** Gabungkan dua temuan: sumber (yang lebih baru) menjadi kejadian ulang dari tujuan. */
  gabung: function (sumber, tujuan, sesudah) {
    Laci.konfirmasi({ judul: 'Gabungkan temuan?', pesan: '<b>' + esc(sumber.temuan_id) + '</b> (' + esc(sumber.uraian) + ') dicatat sebagai kejadian ulang dari <b>' + esc(tujuan.temuan_id) + '</b> (' + esc(tujuan.uraian) + '). Riwayat dan foto tetap tersimpan; tindak lanjut cukup di satu temuan.',
      alasan: true, labelAlasan: 'Catatan (opsional)', ya: 'Gabungkan' })
      .then(function (a) {
        if (!a) return;
        T('temuan.gabung', { id: sumber.temuan_id, ke: tujuan.temuan_id, alasan: a === true ? '' : a }).then(function (r) { Data.hapusSemua(); Laci.tutupSemua(); segarkanHalaman(); Toast.ok('Temuan digabung ke ' + r.id + '.'); if (sesudah) sesudah(r); else Temuan.detail(r.id); }).catch(Toast.galat.bind(Toast));
      });
  },
  /** Pindai temuan terbuka yang kemungkinan ganda (data lama sebelum register bersama). */
  periksaGanda: function (kapalId) {
    var rec = Laci.buka({ judul: 'Periksa temuan ganda', laci: true, lebar: 'lebar', isi: '<div class="skel"><i style="height:120px"></i><i style="height:120px"></i></div>' });
    Q('temuan.ganda', kapalId ? { kapal_id: kapalId } : {}, { paksa: true }).then(function (d) {
      if (!rec.el.isConnected) return;
      if (!d.grup.length) { rec.setIsi(Kosong.html('circle-check', 'Tidak ada temuan ganda', 'Semua temuan terbuka sudah unik per kapal.')); return; }
      var semua = {};
      rec.setIsi('<p class="redup kecil">Kelompok temuan terbuka dengan kunci masalah sama atau uraian sangat mirip (≥ 75%). Gabungkan yang memang sama; yang pertama (paling lama) menjadi temuan induk.</p>' +
        d.grup.map(function (g, gi) {
          semua['i' + gi] = g.induk; g.anggota.forEach(function (a, ai) { semua['a' + gi + '_' + ai] = a; });
          var baris = function (x, kunci, induk) { return '<div class="baris-antara" style="padding:6px 0;border-top:1px solid var(--sand)"><div class="isi-flex">' + klas(x.klasifikasi) + ' ' + esc(x.uraian) + '<div class="kecil redup">' + esc(x.temuan_id) + ' · ' + esc(x.sumber) + ' · ' + tgl(x.tgl) + ' · ' + esc(LABEL.temuan[x.status] || x.status) + (x.skor != null ? ' · ' + (x.pasti ? 'kunci sama' : 'mirip ' + x.skor + '%') : '') + '</div></div>' +
            (induk ? '<span class="lencana">induk</span>' : d.boleh.gabung ? '<button class="tbl tbl-kecil" data-aksi="gabung" data-a="' + kunci + '" data-i="i' + gi + '">' + ikon('copy', 'ik-s') + 'Gabungkan</button>' : '') + '</div>'; };
          return '<section class="kartu mb"><div class="kartu-kepala"><h3>' + ikon('ship') + esc(g.nama_kapal) + '</h3><span class="redup kecil">' + (g.anggota.length + 1) + ' temuan</span></div><div class="kartu-isi">' +
            baris(g.induk, 'i' + gi, true) + g.anggota.map(function (a, ai) { return baris(a, 'a' + gi + '_' + ai); }).join('') + '</div></section>';
        }).join(''));
      rec.aksi.gabung = function (el) { Temuan.gabung(semua[el.getAttribute('data-a')], semua[el.getAttribute('data-i')], function () { Temuan.periksaGanda(kapalId); }); };
    }).catch(function (er) { rec.setIsi(Kosong.html('circle-alert', 'Gagal memuat', esc(er.message))); });
  },

  /** Laci detail + linimasa tindak lanjut. */
  detail: function (id) {
    var rec = Laci.buka({ judul: 'Temuan ' + id, laci: true, lebar: 'lebar', isi: '<div class="skel"><i style="height:90px"></i><i style="height:200px"></i></div>', kaki: '<span></span>' });
    Berkas.pasang(rec.el);
    Q('temuan.detail', { id: id }).then(function (d) {
      if (!rec.el.isConnected) return;
      var t = d.temuan, b = d.boleh;
      var foto = String(t.foto || '').split(',').filter(Boolean);
      var dl = [['Kapal', '<a href="#/kapal/' + encodeURIComponent(t.kapal_id) + '">' + esc(t.nama_kapal) + '</a>'], ['Sumber', esc(t.jenis_inspeksi ? LABEL.jenis_inspeksi[t.jenis_inspeksi] || t.jenis_inspeksi : LABEL.sumber[t.sumber] || t.sumber)],
        ['Jenis', t.jenis_temuan === 'NC' ? 'Non-Conformity' : 'Defect'], ['Komponen', esc(t.komponen || '–')], ['Area / lokasi', esc(t.nama_lokasi || (t.kode_lokasi ? Area.nama(t.kode_lokasi) : '–'))], ['Kondisi', esc(t.kondisi || '–')], ['PIC', esc(t.pic || '–')]]
        .concat(t.pemeriksa ? [['Pemeriksa', esc(t.pemeriksa)]] : []).concat(t.ref_asli ? [['Ref. rekap', '<span class="mono">' + esc(t.ref_asli) + '</span>']] : []).concat([
        ['Dicatat', tgl(String(t.dibuat_pada).slice(0, 10)) + (t.umur != null && t.terbuka ? ' <span class="redup kecil">(' + t.umur + ' hari)</span>' : '')],
        ['Batas waktu', t.batas_waktu ? tgl(t.batas_waktu) + (t.terbuka && t.sisa != null ? ' <b style="color:' + (t.sisa < 0 ? 'var(--brick)' : 'inherit') + '">(' + sisaTeks(t.sisa) + ')</b>' : '') : '–'],
        ['Ditutup', t.ditutup_pada ? tglJam(t.ditutup_pada) : '–']]);
      var tl = d.tindak_lanjut;
      var kj = d.kejadian || [], mirip = d.mirip || [], prb = d.perbaikan || [], pgd = d.pengadaan || [];
      rec.setIsi((d.dialihkan_dari ? '<div class="kotak kotak-info mb">' + ikon('copy') + '<div>Temuan <b>' + esc(d.dialihkan_dari) + '</b> sudah digabung ke temuan ini (masalah yang sama).</div></div>' : '') +
        '<div class="baris bungkus mb">' + Prioritas.lencana(t) + klas(t.klasifikasi) + pil('temuan', t.status) + (t.lewat ? '<span class="pil p-tidak">' + ikon('clock', 'ik-s') + 'Lewat batas</span>' : '') + (t.jumlah_kejadian > 1 ? '<span class="lencana lencana-ulang" title="Masalah yang sama tercatat di beberapa inspeksi/laporan">Tercatat ' + t.jumlah_kejadian + '×</span>' : '') + '<span class="redup kecil">' + esc(t.temuan_id) + '</span>' + (b.ubah_status ? '<button class="tbl tbl-kecil" data-aksi="ubahStatus">' + ikon('pencil', 'ik-s') + 'Ubah batas waktu & status</button>' : '') + '</div>' +
        '<p style="font-size:16px;color:var(--espresso);margin:0 0 14px;white-space:pre-wrap">' + esc(t.uraian) + '</p>' +
        (t.prioritas === 'YA' ? '<div class="kotak kotak-peringatan mb">' + ikon('star') + '<div><b>Item prioritas</b>' + (t.prioritas_catatan ? ': ' + esc(t.prioritas_catatan) : '') + '<span class="redup kecil"> · ditandai ' + esc(t.prioritas_oleh || '') + (t.prioritas_pada ? ' ' + tgl(String(t.prioritas_pada).slice(0, 10)) : '') + '</span></div></div>' : '') +
        (t.alasan_klasifikasi ? '<p class="redup kecil" style="margin-top:-6px">Alasan klasifikasi: ' + esc(t.alasan_klasifikasi) + '</p>' : '') +
        '<div class="dl mb">' + dl.map(function (x) { return '<div><dt>' + x[0] + '</dt><dd>' + x[1] + '</dd></div>'; }).join('') + '</div>' +
        (d.inspeksi ? '<div class="kotak kotak-info mb">' + ikon('clipboard-check') + '<div class="isi-flex">Dari <a href="' + Inspeksi.href(d.inspeksi.inspeksi_id) + '">' + esc(LABEL.jenis_inspeksi[d.inspeksi.jenis] || d.inspeksi.jenis) + ' ' + tgl(d.inspeksi.tgl) + '</a>' + (t.item ? '<br><span class="kecil">Item ' + esc(t.item.no || t.item.kode) + ' · ' + esc(t.item.bagian) + ': ' + esc(t.item.uraian) + '</span>' : '') + '</div></div>' : '') +
        (d.inventaris ? V21.kartuInvTemuan(d.inventaris, t, b) : '') + Temuan.kartuDocking(t, d, b) +
        (Object.keys(d.regulasi).length ? '<div class="fld mb"><label>Regulasi</label><div class="baris bungkus">' + Object.keys(d.regulasi).map(function (k) { var r = d.regulasi[k]; return '<span class="lencana" data-tip="' + esc(r.judul || '') + '">' + esc(r.nomor || k) + '</span>'; }).join('') + '</div></div>' : '') +
        ([['Penyebab', t.penyebab], ['Tindakan perbaikan', t.tindakan_perbaikan], ['Tindakan pencegahan', t.tindakan_pencegahan], ['Rekomendasi', t.rekomendasi]].filter(function (x) { return x[1]; }).map(function (x) { return '<div class="fld mb"><label>' + x[0] + '</label><p style="margin:0;white-space:pre-wrap">' + esc(x[1]) + '</p></div>'; }).join('')) +
        (foto.length ? '<div class="fld mb"><label>Foto temuan</label><div class="foto-item">' + foto.map(function (f, n) { return '<a href="#" class="bk" data-lihat-berkas="' + esc(f) + '">' + ikon('image', 'ik-s') + 'Foto ' + (n + 1) + '</a>'; }).join('') + '</div></div>' : '') +
        (kj.length ? '<h3 class="serif mt">Riwayat kejadian (' + (kj.length + 1) + ')</h3><p class="redup kecil" style="margin-top:-4px">Masalah ini tercatat pertama ' + tgl(String(t.dibuat_pada).slice(0, 10)) + ' lalu terlihat lagi di:</p><div class="kolom mb">' + kj.map(function (k) {
          var fk = String(k.foto || '').split(',').filter(Boolean);
          return '<div class="kartu kartu-isi kecil"><div class="baris-antara"><b>' + tgl(k.tanggal) + ' · ' + esc(k.jenis_inspeksi ? (LABEL.jenis_inspeksi[k.jenis_inspeksi] || k.jenis_inspeksi) : LABEL.sumber[k.sumber] || k.sumber || '') + '</b>' + (k.klasifikasi ? klas(k.klasifikasi) : '') + '</div>' +
            (k.inspeksi_id ? '<a href="' + Inspeksi.href(k.inspeksi_id) + '">' + esc(k.inspeksi_id) + '</a> ' : '') + (k.catatan ? '<span style="white-space:pre-wrap">' + esc(k.catatan) + '</span>' : '') + (k.oleh_nama ? ' <span class="redup">· ' + esc(k.oleh_nama) + '</span>' : '') +
            (fk.length ? '<div class="foto-item mt-s">' + fk.map(function (f, n) { return '<a href="#" class="bk" data-lihat-berkas="' + esc(f) + '">' + ikon('image', 'ik-s') + 'Foto ' + (n + 1) + '</a>'; }).join('') + '</div>' : '') + '</div>';
        }).join('') + '</div>' : '') +
        (prb.length || pgd.length ? '<h3 class="serif mt">Perbaikan & pengadaan</h3><div class="kolom mb">' +
          prb.map(function (r) { return '<a class="kartu kartu-isi baris" href="#/perawatan?buka=' + encodeURIComponent(r.perbaikan_id) + '" style="color:inherit;text-decoration:none">' + ikon('wrench') + '<span class="isi-flex">Perbaikan <b>' + esc(r.perbaikan_id) + '</b> · ' + esc(LABEL.lokasi_prb[r.lokasi] || r.lokasi || '') + (r.tgl_selesai ? ' · selesai ' + tgl(r.tgl_selesai) : '') + '</span>' + pil('perbaikan', r.status) + '</a>'; }).join('') +
          pgd.map(function (r) { return '<a class="kartu kartu-isi baris" href="#/inventaris?seg=pengadaan&q=' + encodeURIComponent(r.pengadaan_id) + '" style="color:inherit;text-decoration:none">' + ikon('send') + '<span class="isi-flex">Pengadaan <b>' + esc(r.pengadaan_id) + '</b> · ' + esc(r.uraian) + '</span>' + pil('pengadaan', r.status) + '</a>'; }).join('') + '</div>' : '') +
        (mirip.length ? '<div class="kotak kotak-peringatan mt">' + ikon('copy') + '<div class="isi-flex"><b>Kemungkinan temuan yang sama</b> (masih terbuka di kapal ini):' + mirip.map(function (m, i) {
          return '<div class="baris-antara mt-s"><span>' + klas(m.klasifikasi) + ' ' + esc((m.komponen ? m.komponen + ': ' : '') + m.uraian) + ' <span class="redup kecil">(' + esc(m.temuan_id) + ' · ' + tgl(m.dibuat_pada) + ' · ' + m.skor + '%)</span></span>' +
            '<span class="baris"><a href="#" class="tbl tbl-kecil tbl-hantu" data-aksi="bukaMirip" data-i="' + i + '">' + ikon('eye', 'ik-s') + '</a>' + (b.gabung ? '<button class="tbl tbl-kecil" data-aksi="gabungMirip" data-i="' + i + '">' + ikon('copy', 'ik-s') + 'Gabungkan</button>' : '') + '</span></div>';
        }).join('') + '</div></div>' : '') +
        '<h3 class="serif mt">Tindak lanjut</h3>' + (tl.length ? '<div class="lini">' + tl.map(function (x) {
          var bk = String(x.berkas || '').split(',').filter(Boolean);
          return '<div class="' + (x.hasil_verifikasi === 'TOLAK' ? 'merah' : '') + '"><div class="kartu"><div class="baris-antara"><b>' + tgl(x.tanggal) + ' · ' + esc(x.oleh_nama) + '</b>' + pil('temuan', x.status_sesudah) + '</div><p style="margin:6px 0;white-space:pre-wrap">' + esc(x.uraian) + '</p>' +
            (bk.length ? '<div class="foto-item">' + bk.map(function (f, n) { return '<a href="#" class="bk" data-lihat-berkas="' + esc(f) + '">' + ikon('file-text', 'ik-s') + 'Bukti ' + (n + 1) + '</a>'; }).join('') + '</div>' : '') +
            (x.hasil_verifikasi ? '<div class="kecil mt-s ' + (x.hasil_verifikasi === 'TOLAK' ? '' : '') + '"><b style="color:' + (x.hasil_verifikasi === 'TOLAK' ? 'var(--brick)' : 'var(--laik)') + '">' + (x.hasil_verifikasi === 'TOLAK' ? 'Bukti ditolak' : 'Diverifikasi & ditutup') + '</b> oleh ' + esc(x.diverifikasi_oleh) + (x.catatan_verifikasi ? ': ' + esc(x.catatan_verifikasi) : '') + '</div>' : '') + '</div></div>';
        }).join('') + '</div>' : '<p class="redup kecil">Belum ada tindak lanjut.</p>'));
      var k = '<button class="tbl tbl-hantu" data-aksi="ekspor">' + ikon('download') + 'Ekspor</button><span class="isi-flex"></span>';
      var lain = [];
      if (b.perbaikan && window.Perawatan) lain.push({ t: prb.some(function (r) { return ['SELESAI', 'DIBATALKAN'].indexOf(r.status) < 0; }) ? 'Perbaikan sedang berjalan' : 'Buat perbaikan', ikon: 'wrench', fn: function () {
        var jalan = prb.filter(function (r) { return ['SELESAI', 'DIBATALKAN'].indexOf(r.status) < 0; })[0];
        if (jalan) location.hash = '#/perawatan?buka=' + encodeURIComponent(jalan.perbaikan_id); else Perawatan.formPerbaikan({ temuan: t });
      } });
      if (b.pengadaan && window.Inventaris) lain.push({ t: 'Ajukan kebutuhan pengadaan', ikon: 'send', fn: function () { Inventaris.formPengadaan({ kapal_id: t.kapal_id, sumber: 'TEMUAN', ref_id: t.temuan_id, uraian: 'Kebutuhan untuk perbaikan: ' + (t.komponen ? t.komponen + ' - ' : '') + t.uraian, prioritas: t.klasifikasi === 'CRITICAL' ? 'TINGGI' : 'SEDANG' }); } });
      if (b.inventaris) lain.push({ t: 'Perbarui peralatan di Inventaris', ikon: 'package', fn: function () { V21.perbaruiDariTemuan(t); } });
      if (b.taut_inventaris) lain.push({ t: d.inventaris && d.inventaris.inventaris_id ? 'Ganti tautan peralatan inventaris' : 'Tautkan ke peralatan inventaris', ikon: 'package', fn: function () { V21.tautkanInv(t); } });
      if (b.prioritas) lain.push({ t: t.prioritas === 'YA' ? 'Lepas dari prioritas' : 'Tandai sebagai prioritas', ikon: 'star', fn: function () { Prioritas.ubah(t); } });
      if (b.usul_docking) lain.push({ t: t.usulan_docking === 'YA' ? 'Ubah usulan pekerjaan docking' : 'Usulkan pekerjaan docking', ikon: 'anchor', fn: function () { Temuan.usulDocking(t, d); } });
      if (b.ubah_status) lain.push({ t: 'Ubah batas waktu & status', ikon: 'calendar-clock', fn: function () { Temuan.ubahStatus(t, b); } });
      if (b.ubah) lain.push({ t: 'Ubah rincian', ikon: 'pencil', fn: function () { Temuan.form({ id: t.temuan_id, data: t }); } });
      if (b.klasifikasi) lain.push({ t: 'Ubah klasifikasi', ikon: 'flag', fn: function () { Temuan.ubahKlas(t); } });
      if (b.batal) lain.push({ t: 'Batalkan temuan', ikon: 'trash-2', bahaya: true, fn: function () { Temuan.batal(t); } });
      if (lain.length) k += '<button class="tbl tbl-hantu tbl-ikon" data-aksi="lain" aria-label="Lainnya">' + ikon('ellipsis') + '</button>';
      if (b.verifikasi) k += '<button class="tbl" data-aksi="tolak">' + ikon('circle-x') + 'Tolak bukti</button><button class="tbl tbl-hijau" data-aksi="terima">' + ikon('circle-check') + 'Terima & tutup</button>';
      if (b.tindak) k += '<button class="tbl tbl-utama" data-aksi="tindak">' + ikon('wrench') + 'Catat tindak lanjut</button>';
      rec.kaki.innerHTML = k;
      rec.aksi.lain = function (el) { menuTarik(el, lain); };
      rec.aksi.perbaruiInv = function () { V21.perbaruiDariTemuan(t); };
      rec.aksi.bukaMirip = function (el) { Temuan.detail(mirip[+el.getAttribute('data-i')].temuan_id); };
      rec.aksi.gabungMirip = function (el) {
        var m = mirip[+el.getAttribute('data-i')], mObj = { temuan_id: m.temuan_id, uraian: m.uraian }, tObj = { temuan_id: t.temuan_id, uraian: t.uraian };
        if (String(m.dibuat_pada) < String(t.dibuat_pada).slice(0, 10)) Temuan.gabung(tObj, mObj); else Temuan.gabung(mObj, tObj);
      };
      rec.aksi.tindak = function () { Temuan.tindak(t); };
      rec.aksi.ubahStatus = function () { Temuan.ubahStatus(t, b); };
      rec.aksi.usulDocking = function () { Temuan.usulDocking(t, d); };
      rec.aksi.batalUsulDocking = function () { Temuan.batalUsulDocking(t); };
      rec.aksi.terima = function (el) { Temuan.verifikasi(t, 'TERIMA', el); };
      rec.aksi.tolak = function (el) { Temuan.verifikasi(t, 'TOLAK', el); };
      rec.aksi.ekspor = function (el) { Ekspor.menu(el, function () { return Temuan.dok(d); }, { modul: 'TEMUAN', ref: t.temuan_id, tambahan: [DefectList.butirMenu(function () { return [t.temuan_id]; })] }); };
    }).catch(function (er) { rec.setIsi(Kosong.html('circle-alert', 'Gagal memuat', esc(er.message))); });
    return rec;
  },
  _tulis: function (aksi, p, pesan, btn) {
    return sibuk(btn, T(aksi, p, { sesudah: sesudahPlus([['temuan.detail', { id: p.id }]]) })).then(function () { Laci.tutupSemua(); segarkanHalaman(); Toast.ok(pesan); Temuan.detail(p.id); });
  },
  tindak: function (t) {
    var rec = Laci.buka({ judul: 'Catat tindak lanjut', lebar: 'lebar', atas: '<span class="redup kecil">' + esc(t.temuan_id) + '</span>',
      isi: (t.status === 'REJECTED' ? '<div class="kotak kotak-peringatan mb">' + ikon('circle-alert') + '<div>Bukti sebelumnya ditolak. Lengkapi perbaikan lalu ajukan verifikasi kembali.</div></div>' : '') + '<form novalidate>' + Form.html([
        { k: 'uraian', l: 'Tindakan yang dilakukan', t: 'panjang', w: 1, penuh: 1 },
        { k: 'tanggal', l: 'Tanggal', t: 'tanggal', w: 1, def: hariIni(), atr: ' max="' + hariIni() + '"' }, { k: 'pic', l: 'PIC', def: t.pic },
        { k: 'penyebab', l: 'Penyebab', t: 'panjang', def: t.penyebab }, { k: 'tindakan_perbaikan', l: 'Tindakan perbaikan', t: 'panjang', def: t.tindakan_perbaikan },
        { k: 'tindakan_pencegahan', l: 'Tindakan pencegahan', t: 'panjang', def: t.tindakan_pencegahan },
        { k: 'berkas', l: 'Foto / berkas bukti', t: 'berkas', modul: 'TINDAK_LANJUT', kapal: t.kapal_id, banyak: 1 },
        { k: 'ajukan', l: '', t: 'cek', teks: 'Perbaikan selesai — ajukan untuk diverifikasi (wajib lampirkan bukti)', penuh: 1 }
      ]) + '</form>',
      kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
      aksi: { simpan: function (btn) {
        var f = $('form', rec.el); if (!Form.cekWajib(f)) return; var x = Form.baca(f);
        x.berkas = x.berkas ? x.berkas.split(',') : []; x.ajukan = x.ajukan === 'YA'; x.id = t.temuan_id;
        if (x.ajukan && !x.berkas.length) return Form.galat(f, { fields: { berkas: 'Lampirkan minimal satu bukti untuk verifikasi.' } });
        Temuan._tulis('temuan.tindakLanjut', x, x.ajukan ? 'Tindak lanjut diajukan untuk verifikasi.' : 'Tindak lanjut dicatat.', btn).catch(function (er) { if (!Form.galat(f, er)) Toast.galat(er); });
      } } });
    Berkas.pasang(rec.el);
  },
  verifikasi: function (t, hasil, btn) {
    Laci.konfirmasi({ judul: hasil === 'TERIMA' ? 'Terima bukti & tutup temuan?' : 'Tolak bukti tindak lanjut?', pesan: hasil === 'TERIMA' ? 'Temuan ditutup (Closed) dan tercatat di riwayat kapal.' : 'Temuan kembali ke pelaksana untuk diperbaiki.',
      alasan: true, alasanWajib: hasil === 'TOLAK', labelAlasan: hasil === 'TERIMA' ? 'Catatan verifikasi (opsional)' : 'Alasan penolakan', ya: hasil === 'TERIMA' ? 'Terima & tutup' : 'Tolak bukti', bahaya: hasil === 'TOLAK' })
      .then(function (a) { if (!a) return; Temuan._tulis('temuan.verifikasi', { id: t.temuan_id, hasil: hasil, catatan: a === true ? '' : a }, hasil === 'TERIMA' ? 'Temuan ditutup.' : 'Bukti ditolak, temuan dikembalikan.', btn).catch(Toast.galat.bind(Toast)); });
  },
  /** v2.8: ubah batas waktu & status. Proses wajib disertai tindak lanjut; Selesai (hak verifikasi) wajib catatan penutupan. */
  ubahStatus: function (t, b) {
    var tunggu = t.status === 'PENDING_VERIFICATION';
    var opsi = [['OPEN', 'Terbuka'], ['IN_PROGRESS', 'Proses']].concat(b.tutup ? [['CLOSED', 'Selesai (tutup temuan)']] : []);
    if (!opsi.some(function (o) { return o[0] === t.status; })) opsi.unshift([t.status, LABEL.temuan[t.status] || t.status]);
    var rec = Laci.buka({ judul: 'Ubah batas waktu & status', lebar: 'lebar', atas: '<span class="redup kecil">' + esc(t.temuan_id) + '</span>',
      isi: (tunggu ? '<div class="kotak kotak-info mb">' + ikon('clock') + '<div>Temuan sedang <b>menunggu verifikasi</b>. Status berubah lewat <i>Terima & tutup</i> atau <i>Tolak bukti</i>; di sini hanya batas waktu yang bisa diubah.</div></div>' : '') +
        '<form novalidate>' + Form.html([
          { k: 'batas_waktu', l: 'Batas waktu', t: 'tanggal', def: t.batas_waktu, atr: ' min="' + esc(String(t.dibuat_pada).slice(0, 10)) + '"', b: t.batas_waktu ? 'Sekarang ' + tgl(t.batas_waktu) + (t.sisa != null ? ' (' + sisaTeks(t.sisa) + ')' : '') : 'Belum ada batas waktu.' },
          { k: 'status', l: 'Status', t: 'pilih', kosong: false, def: t.status, o: opsi, atr: tunggu ? ' disabled' : '' },
          { k: 'tindak_lanjut', l: 'Tindak lanjut yang dilakukan', t: 'panjang', penuh: 1, p: 'Contoh: Sudah dipesan suku cadang, teknisi dijadwalkan 20 Des.', b: 'Wajib untuk status Proses. Tercatat di riwayat tindak lanjut.' },
          { k: 'tanggal', l: 'Tanggal tindak lanjut', t: 'tanggal', def: hariIni(), atr: ' max="' + hariIni() + '"' },
          { k: 'berkas', l: 'Foto / berkas (opsional)', t: 'berkas', modul: 'TINDAK_LANJUT', kapal: t.kapal_id, banyak: 1 },
          { k: 'alasan', l: 'Alasan perubahan', t: 'panjang', penuh: 1 }
        ]) + '</form>',
      kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
      aksi: { simpan: function (btn) {
        var f = $('form', rec.el), x = Form.baca(f);
        if (tunggu) x.status = t.status;
        var gStatus = x.status !== t.status, gBatas = (x.batas_waktu || '') !== (t.batas_waktu || ''), g = {};
        if (!gStatus && !gBatas) return Toast.info('Tidak ada yang diubah.');
        if (gStatus && x.status === 'IN_PROGRESS' && !String(x.tindak_lanjut || '').trim()) g.tindak_lanjut = 'Status Proses wajib disertai tindak lanjut.';
        if (gStatus && x.status === 'CLOSED' && !String(x.alasan || '').trim()) g.alasan = 'Catatan penutupan wajib diisi.';
        if ((gBatas || (gStatus && x.status === 'OPEN')) && !String(x.alasan || '').trim()) g.alasan = 'Alasan perubahan wajib diisi.';
        if (Object.keys(g).length) return Form.galat(f, { fields: g });
        x.id = t.temuan_id; x.berkas = x.berkas ? x.berkas.split(',') : [];
        if (!gBatas) delete x.batas_waktu;
        var pesan = gStatus ? 'Status temuan: ' + (LABEL.temuan[x.status] || x.status) + (gBatas ? ', batas waktu ' + tgl(x.batas_waktu) : '') + '.' : 'Batas waktu diubah ke ' + tgl(x.batas_waktu) + '.';
        Temuan._tulis('temuan.ubahStatus', x, pesan, btn).catch(function (er) { if (!Form.galat(f, er)) Toast.galat(er); });
      } } });
    Berkas.pasang(rec.el);
    var f = $('form', rec.el), sel = $('[name=status]', f);
    var atur = function () {
      var v = tunggu ? t.status : sel.value, proses = v === 'IN_PROGRESS' && v !== t.status, tutup = v === 'CLOSED';
      ['tindak_lanjut', 'tanggal', 'berkas'].forEach(function (k) { $('[data-fld=' + k + ']', f).hidden = !proses; });
      var la = $('[data-fld=alasan] label', f); if (la) la.textContent = tutup ? 'Catatan penutupan' : 'Alasan perubahan';
      var bt = $('[data-fld=alasan] .bantu', f) || (function () { var e = document.createElement('span'); e.className = 'bantu'; $('[data-fld=alasan]', f).insertBefore(e, $('[data-fld=alasan] .galat', f)); return e; })();
      bt.textContent = tutup ? 'Wajib. Temuan langsung ditutup tanpa verifikasi bukti dan tercatat di audit.' : proses ? 'Opsional, kecuali batas waktu juga diubah.' : 'Wajib bila batas waktu diubah atau status dikembalikan ke Terbuka.';
    };
    sel.addEventListener('change', atur); atur();
  },
  /** v2.9: kartu usulan pekerjaan docking di detail temuan. */
  kartuDocking: function (t, d, b) {
    var dk = d.docking || {}, pk = dk.pekerjaan;
    if (t.usulan_docking !== 'YA') return '';
    return '<div class="kotak kotak-dock mb">' + ikon('anchor') + '<div class="isi-flex"><b>Usulan pekerjaan docking</b> · ' + esc((LABEL.kategori_pkd || {})[t.usulan_docking_kategori] || t.usulan_docking_kategori || '') +
      '<div style="white-space:pre-wrap;margin:4px 0">' + esc(t.usulan_docking_uraian || t.uraian) + '</div>' +
      '<div class="kecil redup">' + (pk ? 'Masuk daftar pekerjaan <a href="#/docking/' + encodeURIComponent(pk.docking_id) + '">' + esc(pk.docking_id) + '</a> (' + esc(pk.pekerjaan_id) + ' · ' + esc(LABEL.pekerjaan[pk.status] || pk.status) + (pk.progres ? ' · ' + esc(pk.progres) + '%' : '') + ')'
        : 'Menunggu docking berikutnya' + (dk.tgl_docking_berikut ? ' (rencana ' + tgl(dk.tgl_docking_berikut) + ')' : '') + '. Otomatis tercentang saat docking kapal ini dibuat.') +
        (t.usulan_docking_oleh ? ' · diusulkan ' + esc(t.usulan_docking_oleh) + (t.usulan_docking_pada ? ', ' + tgl(String(t.usulan_docking_pada).slice(0, 10)) : '') : '') + '</div>' +
      (b.usul_docking ? '<div class="baris bungkus mt-s"><button class="tbl tbl-kecil" data-aksi="usulDocking">' + ikon('pencil', 'ik-s') + (pk ? 'Lihat / ubah' : 'Ubah usulan') + '</button>' + (!pk ? '<button class="tbl tbl-kecil tbl-hantu" data-aksi="batalUsulDocking">' + ikon('x', 'ik-s') + 'Batalkan usulan</button>' : '') + '</div>' : '') +
      '</div></div>';
  },
  /** v2.9: usulkan temuan sebagai pekerjaan docking (kategori + uraian pekerjaan), langsung ke docking yang sedang direncanakan bila ada. */
  usulDocking: function (t, d) {
    var dk = d.docking || {}, terbuka = dk.terbuka || [], sudah = dk.pekerjaan, bolehDck = d.boleh && d.boleh.docking_ubah;
    var opsiDck = [['', 'Docking berikutnya (belum dijadwalkan)']].concat(bolehDck && !sudah ? terbuka.map(function (x) { return [x.docking_id, x.docking_id + ' · ' + (LABEL.jenis_dck[x.jenis] || x.jenis) + ' · ' + x.galangan + ' · ' + (LABEL.docking[x.status] || x.status) + (x.tgl_rencana_naik ? ' · rencana ' + tgl(x.tgl_rencana_naik) : '')]; }) : []);
    var kategori = Object.keys(dk.kategori || LABEL.kategori_pkd).map(function (k) { return [k, (dk.kategori || LABEL.kategori_pkd)[k]]; });
    var rec = Laci.buka({ judul: t.usulan_docking === 'YA' ? 'Ubah usulan pekerjaan docking' : 'Usulkan pekerjaan docking', lebar: 'lebar', atas: '<span class="redup kecil">' + esc(t.temuan_id) + '</span>',
      isi: '<div class="kotak kotak-info mb">' + ikon('anchor') + '<div>Untuk temuan yang baru bisa dikerjakan saat kapal naik dok. Usulan tercatat di riwayat dan ikut di ekspor Defect List (kolom Recommendation). ' +
        (sudah ? 'Temuan ini sudah masuk pekerjaan docking <b>' + esc(sudah.docking_id) + '</b>; perubahan di sini hanya memperbarui catatan usulan.' : terbuka.length ? 'Kapal ini punya docking yang sedang direncanakan, jadi usulan bisa langsung dimasukkan ke daftar pekerjaannya.' : 'Belum ada docking terjadwal; usulan akan otomatis tercentang saat docking kapal ini dibuat.') + '</div></div>' +
        '<form novalidate>' + Form.html([
          { k: 'kategori', l: 'Kategori pekerjaan', t: 'pilih', w: 1, kosong: false, def: t.usulan_docking_kategori || 'LAINNYA', o: kategori },
          { k: 'docking_id', l: 'Masukkan ke docking', t: 'pilih', kosong: false, def: '', o: opsiDck, atr: sudah ? ' disabled' : '', b: sudah ? 'Sudah di ' + sudah.docking_id + '.' : !bolehDck && terbuka.length ? 'Memasukkan langsung ke docking butuh hak ubah Docking.' : '' },
          { k: 'uraian', l: 'Uraian pekerjaan docking', t: 'panjang', w: 1, penuh: 1, def: t.usulan_docking_uraian || [t.komponen, t.uraian].filter(Boolean).join(': '), p: 'mis. Ganti plat lambung frame 12–14 sisi kiri, ketebalan 8 mm' },
          { k: 'sesuaikan_batas', l: '', t: 'cek', penuh: 1, teks: 'Sesuaikan batas waktu temuan ke tanggal docking' + (dk.tgl_docking_berikut ? ' (Docking Berikut ' + tgl(dk.tgl_docking_berikut) + ', atau rencana naik dok docking terpilih)' : ' (rencana naik dok docking terpilih, atau Docking Berikut di Data Kapal)') },
          { k: 'catatan', l: 'Catatan (opsional)', t: 'panjang', penuh: 1 }
        ], {}) + '</form>',
      kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan usulan</button>',
      aksi: { simpan: function (btn) {
        var f = $('form', rec.el); if (!Form.cekWajib(f)) return; var x = Form.baca(f);
        x.id = t.temuan_id; x.sesuaikan_batas = x.sesuaikan_batas === 'YA'; if (sudah) delete x.docking_id;
        Temuan._tulis('temuan.usulDocking', x, x.docking_id ? 'Usulan masuk daftar pekerjaan docking ' + x.docking_id + '.' : 'Usulan pekerjaan docking tersimpan.', btn).catch(function (er) { if (!Form.galat(f, er)) Toast.galat(er); });
      } } });
  },
  batalUsulDocking: function (t) {
    Laci.konfirmasi({ judul: 'Batalkan usulan docking?', pesan: 'Temuan <b>' + esc(t.temuan_id) + '</b> tidak lagi diusulkan sebagai pekerjaan docking. Tercatat di Audit Log.', alasan: true, alasanWajib: true, ya: 'Batalkan usulan', bahaya: true })
      .then(function (a) { if (!a) return; Temuan._tulis('temuan.usulDocking', { id: t.temuan_id, aksi: 'BATAL', alasan: a }, 'Usulan docking dibatalkan.').catch(Toast.galat.bind(Toast)); });
  },
  ubahKlas: function (t) {
    var rec = Laci.buka({ judul: 'Ubah klasifikasi', atas: '<span class="redup kecil">' + esc(t.temuan_id) + '</span>',
      isi: '<p class="kecil redup">Batas waktu dihitung ulang sesuai klasifikasi baru (Pengaturan › BATAS_*).</p><form novalidate>' + Form.html([{ k: 'klasifikasi', l: 'Klasifikasi baru', t: 'pilih', w: 1, kosong: false, def: t.klasifikasi, o: opsiLabel('klasifikasi') }, { k: 'alasan', l: 'Alasan perubahan', t: 'panjang', w: 1, penuh: 1 }]) + '</form>',
      kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
      aksi: { simpan: function (btn) { var f = $('form', rec.el); if (!Form.cekWajib(f)) return; var x = Form.baca(f); x.id = t.temuan_id; Temuan._tulis('temuan.ubahKlasifikasi', x, 'Klasifikasi diubah.', btn).catch(function (er) { if (!Form.galat(f, er)) Toast.galat(er); }); } } });
  },
  batal: function (t) {
    Laci.konfirmasi({ judul: 'Batalkan temuan?', pesan: 'Temuan <b>' + esc(t.temuan_id) + '</b> ditandai batal (salah input) dan tidak dihitung lagi. Tercatat di audit.', alasan: true, alasanWajib: true, bahaya: true, ya: 'Batalkan temuan' })
      .then(function (a) { if (!a) return; T('temuan.batal', { id: t.temuan_id, alasan: a }).then(function () { Laci.tutupSemua(); segarkanHalaman(); Toast.ok('Temuan dibatalkan.'); }).catch(Toast.galat.bind(Toast)); });
  },
  dok: function (d) {
    var t = d.temuan;
    return { judul: 'Temuan ' + t.temuan_id, sub: t.nama_kapal, nama: t.temuan_id, meta: [['Klasifikasi', LABEL.klasifikasi[t.klasifikasi]], ['Status', LABEL.temuan[t.status] || t.status], ['Batas waktu', t.batas_waktu || '–']],
      bagian: [{ judul: 'Rincian', kv: [['Uraian', t.uraian], ['Kapal', t.nama_kapal], ['Sumber', t.jenis_inspeksi || LABEL.sumber[t.sumber]], ['Komponen', t.komponen], ['Kondisi', t.kondisi], ['Penyebab', t.penyebab], ['Tindakan perbaikan', t.tindakan_perbaikan], ['Tindakan pencegahan', t.tindakan_pencegahan], ['Rekomendasi', t.rekomendasi], ['Usulan pekerjaan docking', t.usulan_docking === 'YA' ? ((LABEL.kategori_pkd || {})[t.usulan_docking_kategori] || '') + ': ' + (t.usulan_docking_uraian || '') : ''], ['PIC', t.pic], ['Pemeriksa', t.pemeriksa || ''], ['Ref. rekap', t.ref_asli || ''], ['Dicatat', String(t.dibuat_pada).slice(0, 10)], ['Ditutup', String(t.ditutup_pada || '').slice(0, 10)]].filter(function (x) { return x[0] !== 'Pemeriksa' && x[0] !== 'Ref. rekap' || x[1]; }) },
        { judul: 'Tindak lanjut', tabel: { kepala: ['Tanggal', 'Oleh', 'Uraian', 'Status', 'Verifikasi'], baris: d.tindak_lanjut.map(function (x) { return [x.tanggal, x.oleh_nama, x.uraian, LABEL.temuan[x.status_sesudah] || x.status_sesudah, x.hasil_verifikasi ? x.hasil_verifikasi + (x.catatan_verifikasi ? ': ' + x.catatan_verifikasi : '') : '']; }) } }] };
  }
};

/* ---------------- Halaman Temuan ---------------- */
Router.daftar('temuan', {
  judul: 'Temuan', kerangka: 'tabel',
  muat: function () { return [['temuan.list', {}]]; },
  render: function (ctx) {
    bukaDariQ(ctx, 'buka', function (id) { Temuan.detail(id); });
    return Q('temuan.list', {}).then(function (d) {
      if (ctx.basi()) return;
      var q = ctx.q, R = d.ringkas, status = q.status || (q.lewat ? 'TERBUKA' : 'TERBUKA');
      if (!q.status) q.status = status;
      var kpi = function (v, label, kls, n) { return '<a href="#" class="kartu kpi ' + kls + (q.k === v ? ' aktif-kpi' : '') + '" data-aksi="kpi" data-v="' + v + '"><b>' + n + '</b><span>' + label + '</span></a>'; };
      var critical = hitung(d.rows, function (t) { return t.terbuka && t.klasifikasi === 'CRITICAL'; });
      ctx.el.innerHTML = '<div class="kepala-hal"><div><h1>Temuan</h1><p>Defect list & non-conformity terpadu dari inspeksi, GI, laporan kerusakan, sea trial, docking, dan audit.</p></div><div class="baris bungkus">' +
        '<button class="tbl" data-aksi="ganda" title="Cari temuan terbuka yang tercatat lebih dari sekali">' + ikon('copy') + 'Periksa ganda</button>' +
        (Sesi.boleh('TEMUAN', 'ubah') ? '<button class="tbl" data-aksi="pilihPrioritas" title="Centang temuan terbuka yang harus diprioritaskan">' + ikon('star') + 'Pilih prioritas</button>' : '') +
        (Sesi.boleh('TEMUAN', 'ubah') ? '<button class="tbl" data-aksi="periksaUlang" title="Berkeliling kapal per area dan tandai temuan yang masih ada / sudah diperbaiki">' + ikon('map-pinned') + 'Periksa ulang per lokasi</button>' : '<button class="tbl" data-aksi="cetakPeriksa">' + ikon('printer') + 'Daftar periksa per lokasi</button>') +
        '<button class="tbl" data-aksi="ekspor">' + ikon('download') + 'Ekspor</button>' + (d.boleh.tambah ? '<button class="tbl tbl-utama" data-aksi="baru">' + ikon('plus') + 'Laporkan Temuan</button>' : '') + '</div></div>' +
        '<div class="grid g4 kpi-grid mb">' + kpi('terbuka', 'Terbuka', 'tidak', R.terbuka) + kpi('critical', 'Critical terbuka', 'tidak', critical) + kpi('lewat', 'Lewat batas', 'syarat', R.lewat) + kpi('verifikasi', 'Menunggu verifikasi', '', R.status.PENDING_VERIFICATION || 0) + '</div>' +
        '<div class="kartu filter-bar mb">' + (Sesi.boot.kapal.length > 1 ? pilihFilter('kapal_id', 'Kapal', opsiKapal(), q.kapal_id) : '') +
          pilihFilter('status', 'Status', [['TERBUKA', 'Semua yang terbuka'], ['OPEN', 'Terbuka (baru)'], ['IN_PROGRESS', 'Proses'], ['PENDING_VERIFICATION', 'Menunggu verifikasi'], ['REJECTED', 'Bukti ditolak'], ['CLOSED', 'Selesai'], ['SEMUA', 'Semua status']], q.status).replace('<option value="">Semua</option>', '') +
          pilihFilter('klasifikasi', 'Klasifikasi', opsiLabel('klasifikasi'), q.klasifikasi) +
          pilihFilter('sumber', 'Sumber', opsiSumberTemuan(), q.sumber) +
          (Area.daftar().length ? pilihFilter('lokasi', 'Area / lokasi', [['-', '(Belum ada area)']].concat(Area.opsi(q.lokasi && q.lokasi !== '-' ? q.lokasi : '')), q.lokasi) : '') +
          '<label class="cek" style="align-self:end;padding-bottom:9px"><input type="checkbox" data-ubah="prio"' + (q.prio ? ' checked' : '') + '> ' + ikon('star', 'ik-s') + 'Prioritas (' + (R.prioritas || 0) + ')</label>' +
          '<label class="cek" style="align-self:end;padding-bottom:9px"><input type="checkbox" data-ubah="lewat"' + (q.lewat ? ' checked' : '') + '> Lewat batas</label>' +
          '<label class="cek" style="align-self:end;padding-bottom:9px"><input type="checkbox" data-ubah="usulDock"' + (q.dock ? ' checked' : '') + '> Usulan docking (' + hitung(d.rows, function (r) { return r.usulan_docking === 'YA' && r.terbuka; }) + ')</label>' +
          cariFilter(q.q, 'Cari uraian / komponen / ID') + '<button class="tbl tbl-kecil" data-aksi="segarkan">' + ikon('refresh-cw', 'ik-s') + 'Segarkan</button></div>' +
        '<div data-pita-area></div><div class="kartu" data-tabel></div>';
      var saring = function (tanpaLokasi) {
        var t = (q.q || '').toLowerCase();
        return d.rows.filter(function (r) {
          if (q.kapal_id && r.kapal_id !== q.kapal_id) return false;
          if (q.status === 'TERBUKA' && !r.terbuka) return false;
          if (q.status && q.status !== 'TERBUKA' && q.status !== 'SEMUA' && r.status !== q.status) return false;
          if (q.klasifikasi && r.klasifikasi !== q.klasifikasi) return false;
          if (q.sumber && (r.jenis_inspeksi || r.sumber) !== q.sumber) return false;
          if (q.lewat && !r.lewat) return false;
          if (q.dock && r.usulan_docking !== 'YA') return false;
          if (q.prio && r.prioritas !== 'YA') return false;
          if (!tanpaLokasi && q.lokasi && (q.lokasi === '-' ? !!r.kode_lokasi : r.kode_lokasi !== q.lokasi)) return false;
          if (q.k === 'critical' && !(r.terbuka && r.klasifikasi === 'CRITICAL')) return false;
          if (q.k === 'lewat' && !r.lewat) return false;
          if (q.k === 'verifikasi' && r.status !== 'PENDING_VERIFICATION') return false;
          if (q.k === 'terbuka' && !r.terbuka) return false;
          if (t && (r.temuan_id + ' ' + r.uraian + ' ' + r.komponen + ' ' + r.nama_kapal + ' ' + (r.kode_lokasi ? Area.nama(r.kode_lokasi) : '')).toLowerCase().indexOf(t) < 0) return false;
          return true;
        });
      };
      var tabel = Tabel.pasang($('[data-tabel]', ctx.el), { id: 'temuan', rows: saring(), klik: function (t) { Temuan.detail(t.temuan_id); }, niat: function (t) { return ['temuan.detail', { id: t.temuan_id }]; }, kolom: Temuan.kolom().concat([{ k: 'umur', l: 'Umur', kls: 'angka', f: function (t) { return t.umur == null ? '–' : t.umur + ' h'; } }]),
        kosong: Kosong.html('circle-check', 'Tidak ada temuan', q.status === 'TERBUKA' ? 'Semua temuan sudah ditindaklanjuti. Ubah filter status untuk melihat riwayat.' : 'Ubah filter untuk melihat temuan lain.') });
      var ubahQ = function (p) { gantiQ(ctx, Object.assign({}, q, p)); q = ctx.q; if (!q.status) q.status = 'TERBUKA'; };
      // v2.16: pita area (jumlah per lokasi mengikuti filter lain) + sinkron dengan pilihan "Area / lokasi"
      var pita = function () { var w = $('[data-pita-area]', ctx.el); if (w) w.innerHTML = PeriksaUlang.pita(saring(true), q.lokasi || ''); var s = $('select[name=lokasi]', ctx.el); if (s) s.value = q.lokasi || ''; };
      var terap = function () { tabel.set(saring()); pita(); };
      pita();
      ctx.aksi.pitaArea = function (el) { ubahQ({ lokasi: el.getAttribute('data-v') }); terap(); };
      ctx.aksi.periksaUlang = function () { PeriksaUlang.mulai(d.rows, q, function () { ctx.muatUlang(); }); };
      ctx.aksi.cetakPeriksa = function (el) { PeriksaUlang.cetak(el, saring().filter(function (r) { return r.terbuka; })); };
      ctx.aksi.saring = function (el) { var p = {}; p[el.name] = el.value; ubahQ(p); terap(); };
      ctx.aksi.lewat = function (el) { ubahQ({ lewat: el.checked ? '1' : '' }); terap(); };
      ctx.aksi.prio = function (el) { ubahQ({ prio: el.checked ? '1' : '' }); terap(); };
      ctx.aksi.pilihPrioritas = function () { Prioritas.pilih(saring(), function () { ctx.muatUlang(); }); };
      ctx.aksi.usulDock = function (el) { ubahQ({ dock: el.checked ? '1' : '' }); terap(); };
      ctx.aksi.cari = debounce(function (el) { ubahQ({ q: el.value }); terap(); }, 160);
      ctx.aksi.kpi = function (el) { var v = el.getAttribute('data-v'); ubahQ({ k: q.k === v ? '' : v, status: q.k === v ? q.status : 'TERBUKA' }); ctx.muatUlang(); };
      ctx.aksi.baru = function () { Temuan.form({ kapal_id: q.kapal_id }); };
      ctx.aksi.ganda = function () { Temuan.periksaGanda(q.kapal_id); };
      ctx.aksi.segarkan = function (el) { sibuk(el, Q('temuan.list', {}, { paksa: true })).then(function () { ctx.muatUlang(); Toast.ok('Data diperbarui.'); }).catch(Toast.galat.bind(Toast)); };
      ctx.aksi.ekspor = function (el) {
        Ekspor.menu(el, function () {
          var rows = saring();
          return { judul: 'Defect List / Daftar Temuan', lanskap: true, nama: 'Temuan_' + hariIni(), meta: [['Per tanggal', tgl(d.hari, true)], ['Jumlah', rows.length], ['Terbuka (semua)', R.terbuka], ['Lewat batas', R.lewat]],
            bagian: [{ judul: 'Temuan', waMaks: 40, tabel: { kepala: ['ID', 'Kapal', 'Sumber', 'Uraian', 'Komponen', 'Area / lokasi', 'Prioritas', 'Klasifikasi', 'Tercatat (x)', 'Batas waktu', 'Sisa hari', 'Status', 'PIC', 'Usulan docking'],
              baris: rows.map(function (t) { return [t.temuan_id, t.nama_kapal, t.jenis_inspeksi || LABEL.sumber[t.sumber] || t.sumber, t.uraian, t.komponen, t.kode_lokasi ? Area.nama(t.kode_lokasi) : '', t.prioritas === 'YA' ? 'Ya' : '', LABEL.klasifikasi[t.klasifikasi], t.jumlah_kejadian || 1, t.batas_waktu, t.sisa == null ? '' : t.sisa, LABEL.temuan[t.status] || t.status, t.pic, t.usulan_docking === 'YA' ? 'Ya' : '']; }) } }] };
        }, { modul: 'TEMUAN', tambahan: [DefectList.butirMenu(function () { return saring().map(function (t) { return t.temuan_id; }); })] });
      };
    });
  }
});
