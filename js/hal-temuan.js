/* FLEETIQ — Temuan (Defect List & Non-Conformity terpadu dari KDK, SPM, VOTE, GI, laporan kerusakan, sea trial, docking, audit):
 * daftar dengan filter klien, detail + linimasa tindak lanjut, catat tindakan + bukti, verifikasi penutupan, ubah klasifikasi, batal. */
'use strict';
var Temuan = {
  STATUS_TERBUKA: { OPEN: 1, IN_PROGRESS: 1, PENDING_VERIFICATION: 1, REJECTED: 1 },
  /** Kolom tabel temuan (dipakai juga di profil kapal & dashboard). */
  kolom: function () {
    return [
      { k: 'uraian', l: 'Temuan', f: function (t) { return '<span class="sel-utama">' + esc(t.uraian) + '</span><span class="sub">' + esc([t.temuan_id, t.komponen].filter(Boolean).join(' · ')) + '</span>'; } },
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
      { k: 'uraian', l: 'Uraian temuan', t: 'panjang', w: 1, penuh: 1 }, { k: 'komponen', l: 'Komponen / lokasi' }, { k: 'pic', l: 'PIC' },
      { k: 'penyebab', l: 'Penyebab', t: 'panjang' }, { k: 'tindakan_perbaikan', l: 'Tindakan perbaikan', t: 'panjang' },
      { k: 'tindakan_pencegahan', l: 'Tindakan pencegahan', t: 'panjang' }, { k: 'rekomendasi', l: 'Rekomendasi', t: 'panjang' }
    ] : [
      { k: 'kapal_id', l: 'Kapal', t: 'pilih', w: 1, o: opsiKapal(), def: o.kapal_id || (Sesi.boot.kapal.length === 1 ? Sesi.boot.kapal[0].kapal_id : '') },
      { k: 'sumber', l: 'Sumber', t: 'pilih', w: 1, kosong: false, def: 'LAPORAN_KERUSAKAN', o: opsiLabel('sumber').filter(function (x) { return x[0] !== 'INSPEKSI'; }) },
      { k: 'tanggal', l: 'Tanggal ditemukan', t: 'tanggal', w: 1, def: hariIni(), atr: ' max="' + hariIni() + '"' },
      { k: 'jenis_temuan', l: 'Jenis', t: 'pilih', kosong: false, o: [['DEFECT', 'Defect (kerusakan)'], ['NC', 'Non-Conformity (ketidaksesuaian)']] },
      { k: 'komponen', l: 'Komponen / lokasi', p: 'mis. Mesin induk kiri' }, { k: 'kondisi', l: 'Kondisi', p: 'mis. bocor, aus, tidak berfungsi' },
      { k: 'uraian', l: 'Uraian temuan', t: 'panjang', w: 1, penuh: 1 },
      { k: 'klasifikasi', l: 'Klasifikasi', t: 'pilih', w: 1, def: 'MAJOR', kosong: false, o: opsiLabel('klasifikasi'), atr: ' data-ubah="klas"' },
      { k: 'alasan_klasifikasi', l: 'Alasan klasifikasi', p: 'opsional' },
      { k: 'penyebab', l: 'Dugaan penyebab', t: 'panjang' }, { k: 'rekomendasi', l: 'Rekomendasi', t: 'panjang' },
      { k: 'regulasi', l: 'Rujukan regulasi', p: 'opsional' }, { k: 'pic', l: 'PIC' },
      { k: 'foto', l: 'Foto', t: 'berkas', modul: 'TEMUAN', foto: 1, banyak: 1 }
    ];
    var rec = Laci.buka({ judul: ubah ? 'Ubah rincian temuan' : 'Laporkan temuan / kerusakan', lebar: 'lebar', laci: true, atas: ubah ? '<span class="redup kecil">' + esc(o.id) + '</span>' : '',
      isi: (ubah ? '' : '<div class="kotak kotak-info mb">' + ikon('info') + '<div>Temuan dari inspeksi dicatat otomatis saat mengisi checklist. Formulir ini untuk laporan kerusakan dari kapal, sea trial, docking, atau audit. Batas waktu ditetapkan otomatis sesuai klasifikasi.</div></div>') +
        '<form novalidate>' + Form.html(fields, d) + '</form>',
      kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
      aksi: { simpan: function (btn) {
        var f = $('form', rec.el); if (!Form.cekWajib(f)) return; var x = Form.baca(f);
        if (!ubah) { x.foto = x.foto ? x.foto.split(',') : []; if (x.tanggal > hariIni()) return Form.galat(f, { fields: { tanggal: 'Tidak boleh di masa depan.' } }); }
        sibuk(btn, T('temuan.simpan', { id: o.id || '', data: x }, { sesudah: sesudahPlus(ubah ? [['temuan.detail', { id: o.id }]] : []) })).then(function (r) {
          Laci.tutupSemua(); segarkanHalaman(); Toast.ok(ubah ? 'Rincian temuan tersimpan.' : 'Temuan dilaporkan.' + (x.klasifikasi === 'CRITICAL' ? ' Notifikasi CRITICAL dikirim.' : '')); Temuan.detail(r.id);
        }).catch(function (er) { if (!Form.galat(f, er)) Toast.galat(er); });
      } } });
    Berkas.pasang(rec.el);
    if (!ubah) {
      var kapalSel = $('[name=kapal_id]', rec.el), fotoIn = $('[data-berkas=foto]', rec.el);
      var atur = function () { fotoIn.setAttribute('data-kapal', kapalSel.value); }; kapalSel.addEventListener('change', atur); atur();
    }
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
        ['Jenis', t.jenis_temuan === 'NC' ? 'Non-Conformity' : 'Defect'], ['Komponen', esc(t.komponen || '–')], ['Kondisi', esc(t.kondisi || '–')], ['PIC', esc(t.pic || '–')]]
        .concat(t.pemeriksa ? [['Pemeriksa', esc(t.pemeriksa)]] : []).concat(t.ref_asli ? [['Ref. rekap', '<span class="mono">' + esc(t.ref_asli) + '</span>']] : []).concat([
        ['Dicatat', tgl(String(t.dibuat_pada).slice(0, 10)) + (t.umur != null && t.terbuka ? ' <span class="redup kecil">(' + t.umur + ' hari)</span>' : '')],
        ['Batas waktu', t.batas_waktu ? tgl(t.batas_waktu) + (t.terbuka && t.sisa != null ? ' <b style="color:' + (t.sisa < 0 ? 'var(--brick)' : 'inherit') + '">(' + sisaTeks(t.sisa) + ')</b>' : '') : '–'],
        ['Ditutup', t.ditutup_pada ? tglJam(t.ditutup_pada) : '–']]);
      var tl = d.tindak_lanjut;
      rec.setIsi('<div class="baris bungkus mb">' + klas(t.klasifikasi) + pil('temuan', t.status) + (t.lewat ? '<span class="pil p-tidak">' + ikon('clock', 'ik-s') + 'Lewat batas</span>' : '') + '<span class="redup kecil">' + esc(t.temuan_id) + '</span></div>' +
        '<p style="font-size:16px;color:var(--espresso);margin:0 0 14px;white-space:pre-wrap">' + esc(t.uraian) + '</p>' +
        (t.alasan_klasifikasi ? '<p class="redup kecil" style="margin-top:-6px">Alasan klasifikasi: ' + esc(t.alasan_klasifikasi) + '</p>' : '') +
        '<div class="dl mb">' + dl.map(function (x) { return '<div><dt>' + x[0] + '</dt><dd>' + x[1] + '</dd></div>'; }).join('') + '</div>' +
        (d.inspeksi ? '<div class="kotak kotak-info mb">' + ikon('clipboard-check') + '<div class="isi-flex">Dari <a href="' + Inspeksi.href(d.inspeksi.inspeksi_id) + '">' + esc(LABEL.jenis_inspeksi[d.inspeksi.jenis] || d.inspeksi.jenis) + ' ' + tgl(d.inspeksi.tgl) + '</a>' + (t.item ? '<br><span class="kecil">Item ' + esc(t.item.no || t.item.kode) + ' · ' + esc(t.item.bagian) + ': ' + esc(t.item.uraian) + '</span>' : '') + '</div></div>' : '') +
        (Object.keys(d.regulasi).length ? '<div class="fld mb"><label>Regulasi</label><div class="baris bungkus">' + Object.keys(d.regulasi).map(function (k) { var r = d.regulasi[k]; return '<span class="lencana" data-tip="' + esc(r.judul || '') + '">' + esc(r.nomor || k) + '</span>'; }).join('') + '</div></div>' : '') +
        ([['Penyebab', t.penyebab], ['Tindakan perbaikan', t.tindakan_perbaikan], ['Tindakan pencegahan', t.tindakan_pencegahan], ['Rekomendasi', t.rekomendasi]].filter(function (x) { return x[1]; }).map(function (x) { return '<div class="fld mb"><label>' + x[0] + '</label><p style="margin:0;white-space:pre-wrap">' + esc(x[1]) + '</p></div>'; }).join('')) +
        (foto.length ? '<div class="fld mb"><label>Foto temuan</label><div class="foto-item">' + foto.map(function (f, n) { return '<a href="#" class="bk" data-lihat-berkas="' + esc(f) + '">' + ikon('image', 'ik-s') + 'Foto ' + (n + 1) + '</a>'; }).join('') + '</div></div>' : '') +
        '<h3 class="serif mt">Tindak lanjut</h3>' + (tl.length ? '<div class="lini">' + tl.map(function (x) {
          var bk = String(x.berkas || '').split(',').filter(Boolean);
          return '<div class="' + (x.hasil_verifikasi === 'TOLAK' ? 'merah' : '') + '"><div class="kartu"><div class="baris-antara"><b>' + tgl(x.tanggal) + ' · ' + esc(x.oleh_nama) + '</b>' + pil('temuan', x.status_sesudah) + '</div><p style="margin:6px 0;white-space:pre-wrap">' + esc(x.uraian) + '</p>' +
            (bk.length ? '<div class="foto-item">' + bk.map(function (f, n) { return '<a href="#" class="bk" data-lihat-berkas="' + esc(f) + '">' + ikon('file-text', 'ik-s') + 'Bukti ' + (n + 1) + '</a>'; }).join('') + '</div>' : '') +
            (x.hasil_verifikasi ? '<div class="kecil mt-s ' + (x.hasil_verifikasi === 'TOLAK' ? '' : '') + '"><b style="color:' + (x.hasil_verifikasi === 'TOLAK' ? 'var(--brick)' : 'var(--laik)') + '">' + (x.hasil_verifikasi === 'TOLAK' ? 'Bukti ditolak' : 'Diverifikasi & ditutup') + '</b> oleh ' + esc(x.diverifikasi_oleh) + (x.catatan_verifikasi ? ': ' + esc(x.catatan_verifikasi) : '') + '</div>' : '') + '</div></div>';
        }).join('') + '</div>' : '<p class="redup kecil">Belum ada tindak lanjut.</p>'));
      var k = '<button class="tbl tbl-hantu" data-aksi="ekspor">' + ikon('download') + 'Ekspor</button><span class="isi-flex"></span>';
      var lain = [];
      if (b.ubah) lain.push({ t: 'Ubah rincian', ikon: 'pencil', fn: function () { Temuan.form({ id: t.temuan_id, data: t }); } });
      if (b.klasifikasi) lain.push({ t: 'Ubah klasifikasi', ikon: 'flag', fn: function () { Temuan.ubahKlas(t); } });
      if (b.batal) lain.push({ t: 'Batalkan temuan', ikon: 'trash-2', bahaya: true, fn: function () { Temuan.batal(t); } });
      if (lain.length) k += '<button class="tbl tbl-hantu tbl-ikon" data-aksi="lain" aria-label="Lainnya">' + ikon('ellipsis') + '</button>';
      if (b.verifikasi) k += '<button class="tbl" data-aksi="tolak">' + ikon('circle-x') + 'Tolak bukti</button><button class="tbl tbl-hijau" data-aksi="terima">' + ikon('circle-check') + 'Terima & tutup</button>';
      if (b.tindak) k += '<button class="tbl tbl-utama" data-aksi="tindak">' + ikon('wrench') + 'Catat tindak lanjut</button>';
      rec.kaki.innerHTML = k;
      rec.aksi.lain = function (el) { menuTarik(el, lain); };
      rec.aksi.tindak = function () { Temuan.tindak(t); };
      rec.aksi.terima = function (el) { Temuan.verifikasi(t, 'TERIMA', el); };
      rec.aksi.tolak = function (el) { Temuan.verifikasi(t, 'TOLAK', el); };
      rec.aksi.ekspor = function (el) { Ekspor.menu(el, function () { return Temuan.dok(d); }, { modul: 'TEMUAN', ref: t.temuan_id }); };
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
      bagian: [{ judul: 'Rincian', kv: [['Uraian', t.uraian], ['Kapal', t.nama_kapal], ['Sumber', t.jenis_inspeksi || LABEL.sumber[t.sumber]], ['Komponen', t.komponen], ['Kondisi', t.kondisi], ['Penyebab', t.penyebab], ['Tindakan perbaikan', t.tindakan_perbaikan], ['Tindakan pencegahan', t.tindakan_pencegahan], ['Rekomendasi', t.rekomendasi], ['PIC', t.pic], ['Pemeriksa', t.pemeriksa || ''], ['Ref. rekap', t.ref_asli || ''], ['Dicatat', String(t.dibuat_pada).slice(0, 10)], ['Ditutup', String(t.ditutup_pada || '').slice(0, 10)]].filter(function (x) { return x[0] !== 'Pemeriksa' && x[0] !== 'Ref. rekap' || x[1]; }) },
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
        '<button class="tbl" data-aksi="ekspor">' + ikon('download') + 'Ekspor</button>' + (d.boleh.tambah ? '<button class="tbl tbl-utama" data-aksi="baru">' + ikon('plus') + 'Laporkan Temuan</button>' : '') + '</div></div>' +
        '<div class="grid g4 kpi-grid mb">' + kpi('terbuka', 'Terbuka', 'tidak', R.terbuka) + kpi('critical', 'Critical terbuka', 'tidak', critical) + kpi('lewat', 'Lewat batas', 'syarat', R.lewat) + kpi('verifikasi', 'Menunggu verifikasi', '', R.status.PENDING_VERIFICATION || 0) + '</div>' +
        '<div class="kartu filter-bar mb">' + (Sesi.boot.kapal.length > 1 ? pilihFilter('kapal_id', 'Kapal', opsiKapal(), q.kapal_id) : '') +
          pilihFilter('status', 'Status', [['TERBUKA', 'Semua yang terbuka'], ['OPEN', 'Terbuka (baru)'], ['IN_PROGRESS', 'Proses'], ['PENDING_VERIFICATION', 'Menunggu verifikasi'], ['REJECTED', 'Bukti ditolak'], ['CLOSED', 'Selesai'], ['SEMUA', 'Semua status']], q.status).replace('<option value="">Semua</option>', '') +
          pilihFilter('klasifikasi', 'Klasifikasi', opsiLabel('klasifikasi'), q.klasifikasi) +
          pilihFilter('sumber', 'Sumber', [['KDK', 'Inspeksi Kondisi Kapal'], ['SPM', 'Pemeriksaan SPM'], ['VOTE', 'VOTE'], ['GI', 'General Inspection'], ['LAPORAN_KERUSAKAN', 'Laporan kerusakan'], ['SEA_TRIAL', 'Sea trial'], ['DOCKING', 'Docking'], ['AUDIT', 'Audit']], q.sumber) +
          '<label class="cek" style="align-self:end;padding-bottom:9px"><input type="checkbox" data-ubah="lewat"' + (q.lewat ? ' checked' : '') + '> Lewat batas</label>' +
          cariFilter(q.q, 'Cari uraian / komponen / ID') + '<button class="tbl tbl-kecil" data-aksi="segarkan">' + ikon('refresh-cw', 'ik-s') + 'Segarkan</button></div>' +
        '<div class="kartu" data-tabel></div>';
      var saring = function () {
        var t = (q.q || '').toLowerCase();
        return d.rows.filter(function (r) {
          if (q.kapal_id && r.kapal_id !== q.kapal_id) return false;
          if (q.status === 'TERBUKA' && !r.terbuka) return false;
          if (q.status && q.status !== 'TERBUKA' && q.status !== 'SEMUA' && r.status !== q.status) return false;
          if (q.klasifikasi && r.klasifikasi !== q.klasifikasi) return false;
          if (q.sumber && (r.jenis_inspeksi || r.sumber) !== q.sumber) return false;
          if (q.lewat && !r.lewat) return false;
          if (q.k === 'critical' && !(r.terbuka && r.klasifikasi === 'CRITICAL')) return false;
          if (q.k === 'lewat' && !r.lewat) return false;
          if (q.k === 'verifikasi' && r.status !== 'PENDING_VERIFICATION') return false;
          if (q.k === 'terbuka' && !r.terbuka) return false;
          if (t && (r.temuan_id + ' ' + r.uraian + ' ' + r.komponen + ' ' + r.nama_kapal).toLowerCase().indexOf(t) < 0) return false;
          return true;
        });
      };
      var tabel = Tabel.pasang($('[data-tabel]', ctx.el), { id: 'temuan', rows: saring(), klik: function (t) { Temuan.detail(t.temuan_id); }, niat: function (t) { return ['temuan.detail', { id: t.temuan_id }]; }, kolom: Temuan.kolom().concat([{ k: 'umur', l: 'Umur', kls: 'angka', f: function (t) { return t.umur == null ? '–' : t.umur + ' h'; } }]),
        kosong: Kosong.html('circle-check', 'Tidak ada temuan', q.status === 'TERBUKA' ? 'Semua temuan sudah ditindaklanjuti. Ubah filter status untuk melihat riwayat.' : 'Ubah filter untuk melihat temuan lain.') });
      var ubahQ = function (p) { gantiQ(ctx, Object.assign({}, q, p)); q = ctx.q; if (!q.status) q.status = 'TERBUKA'; };
      ctx.aksi.saring = function (el) { var p = {}; p[el.name] = el.value; ubahQ(p); tabel.set(saring()); };
      ctx.aksi.lewat = function (el) { ubahQ({ lewat: el.checked ? '1' : '' }); tabel.set(saring()); };
      ctx.aksi.cari = debounce(function (el) { ubahQ({ q: el.value }); tabel.set(saring()); }, 160);
      ctx.aksi.kpi = function (el) { var v = el.getAttribute('data-v'); ubahQ({ k: q.k === v ? '' : v, status: q.k === v ? q.status : 'TERBUKA' }); ctx.muatUlang(); };
      ctx.aksi.baru = function () { Temuan.form({ kapal_id: q.kapal_id }); };
      ctx.aksi.segarkan = function (el) { sibuk(el, Q('temuan.list', {}, { paksa: true })).then(function () { ctx.muatUlang(); Toast.ok('Data diperbarui.'); }).catch(Toast.galat.bind(Toast)); };
      ctx.aksi.ekspor = function (el) {
        Ekspor.menu(el, function () {
          var rows = saring();
          return { judul: 'Defect List / Daftar Temuan', lanskap: true, nama: 'Temuan_' + hariIni(), meta: [['Per tanggal', tgl(d.hari, true)], ['Jumlah', rows.length], ['Terbuka (semua)', R.terbuka], ['Lewat batas', R.lewat]],
            bagian: [{ judul: 'Temuan', waMaks: 40, tabel: { kepala: ['ID', 'Kapal', 'Sumber', 'Uraian', 'Komponen', 'Klasifikasi', 'Batas waktu', 'Sisa hari', 'Status', 'PIC'],
              baris: rows.map(function (t) { return [t.temuan_id, t.nama_kapal, t.jenis_inspeksi || LABEL.sumber[t.sumber] || t.sumber, t.uraian, t.komponen, LABEL.klasifikasi[t.klasifikasi], t.batas_waktu, t.sisa == null ? '' : t.sisa, LABEL.temuan[t.status] || t.status, t.pic]; }) } }] };
        }, { modul: 'TEMUAN' });
      };
    });
  }
});
