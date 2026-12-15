/* FLEETIQ — Sertifikat Kapal: matriks kapal × jenis, tabel pemantauan, detail + riwayat, tambah / ubah / perpanjang / batal.
 * Satu baca (sertifikat.matriks) melayani matriks DAN tabel; semua filter di klien → ganti tampilan & filter = 0 panggilan. */
'use strict';
var Sertifikat = {
  kat: function (kode) { return Sesi.peta.katKapal[kode] || {}; },
  kelompok: function (s) { return s === 'VALID' || s === 'PERMANEN' ? 'VALID' : s === 'AKAN_KEDALUWARSA' ? 'AKAN' : s === 'KEDALUWARSA' ? 'KEDALUWARSA' : s === 'BELUM_ADA' ? 'BELUM_ADA' : 'LAIN'; },
  RIWAYAT: ['sertifikat.list', { riwayat: 1 }],

  /** Formulir. o: { kapal_id, kode_jenis, id, mode: 'UBAH'|'PERPANJANG', data } */
  form: function (o) {
    o = o || {};
    if (!Sesi.boleh('SERTIFIKAT', o.mode === 'UBAH' ? 'ubah' : 'tambah')) { Toast.awas('Anda tidak memiliki izin untuk ini.'); return; }
    var d = o.data || {}, mode = o.mode || 'BARU', kunci = mode !== 'BARU';
    var nilai = mode === 'PERPANJANG' ? { kapal_id: d.kapal_id, kode_jenis: d.kode_jenis, penerbit: d.penerbit }
      : mode === 'UBAH' ? Object.assign({}, d) : { kapal_id: o.kapal_id || (Sesi.boot.kapal.length === 1 ? Sesi.boot.kapal[0].kapal_id : ''), kode_jenis: o.kode_jenis || '' };
    var katOpsi = urutkan(Sesi.boot.katalog_kapal, function (k) { return (KATEGORI[k.kategori] || k.kategori) + ' ' + k.nama; })
      .map(function (k) { return [k.kode, (KATEGORI[k.kategori] || k.kategori) + ' · ' + k.nama]; });
    var fields = [
      { k: 'kapal_id', l: 'Kapal', t: 'pilih', w: 1, o: opsiKapal(), nonaktif: kunci, atr: ' data-ubah="atur"' },
      { k: 'kode_jenis', l: 'Jenis sertifikat', t: 'pilih', w: 1, o: katOpsi, nonaktif: kunci, atr: ' data-ubah="atur"' },
      { t: 'html', penuh: 1, html: '<div data-info-jenis></div>' },
      mode === 'PERPANJANG' ? null : { k: 'tidak_berlaku', l: '', t: 'cek', teks: 'Tidak berlaku untuk kapal ini (mis. kapal tidak membawa peralatan terkait)', penuh: 1, atr: ' data-ubah="atur"' },
      { k: 'alasan_tidak_berlaku', l: 'Alasan tidak berlaku', t: 'panjang', w: 1 },
      { k: 'nomor', l: 'Nomor sertifikat', w: 1, p: 'Sesuai dokumen' },
      { k: 'penerbit', l: 'Penerbit', p: 'mis. KSOP / BKI / Ditjen Hubla' },
      { k: 'tgl_terbit', l: 'Tanggal terbit', t: 'tanggal', w: 1 },
      { k: 'tgl_kedaluwarsa', l: 'Berlaku sampai', t: 'tanggal', w: 1 },
      { k: 'tgl_endorsement_terakhir', l: 'Endorsement terakhir', t: 'tanggal' },
      { k: 'tgl_survei_berikut', l: 'Survei / endorsement berikut', t: 'tanggal' },
      { k: 'berkas_id', l: 'Scan sertifikat', t: 'berkas', modul: 'SERTIFIKAT_KAPAL', kapal: nilai.kapal_id },
      { k: 'catatan', l: 'Catatan', t: 'panjang' }
    ].filter(Boolean);
    var judul = { BARU: 'Tambah sertifikat kapal', UBAH: 'Koreksi data sertifikat', PERPANJANG: 'Perpanjang / perbarui sertifikat' }[mode];
    var rec = Laci.buka({ judul: judul, laci: true, lebar: 'lebar', atas: kunci ? '<span class="redup kecil">' + esc(Sesi.namaKapal(d.kapal_id)) + '</span>' : '',
      isi: (mode === 'PERPANJANG' ? '<div class="kotak kotak-info mb">' + ikon('info') + '<div>Sertifikat lama (' + esc(d.nomor || '-') + ', berlaku s.d. ' + tgl(d.tgl_kedaluwarsa) + ') otomatis menjadi riwayat setelah disimpan.</div></div>' : '') +
        '<form novalidate>' + Form.html(fields, nilai) + '</form>',
      kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
      aksi: {
        atur: function () { atur(); },
        simpan: function (btn) {
          var f = $('form', rec.el), data = Form.baca(f);
          if (!Form.cekWajib(f)) return;
          var fe = {};
          if (data.tgl_terbit && data.tgl_kedaluwarsa && data.tgl_kedaluwarsa <= data.tgl_terbit) fe.tgl_kedaluwarsa = 'Harus setelah tanggal terbit.';
          if (Object.keys(fe).length) return Form.galat(f, { fields: fe });
          sibuk(btn, T('sertifikat.simpan', { data: data, id: mode === 'BARU' ? '' : o.id, mode: mode === 'PERPANJANG' ? 'PERPANJANG' : '' }, { sesudah: sesudahPlus([Sertifikat.RIWAYAT]) }))
            .then(function (r) {
              Laci.tutupSemua(); segarkanHalaman();
              Toast.ok(mode === 'PERPANJANG' ? 'Sertifikat diperpanjang. Data lama tersimpan sebagai riwayat.' : mode === 'UBAH' ? 'Perubahan tersimpan.' : 'Sertifikat tersimpan.');
              if (mode !== 'BARU') Sertifikat.detail(r.id);
            }).catch(function (er) { if (!Form.galat(f, er)) Toast.galat(er); });
        }
      } });
    Berkas.pasang(rec.el);
    function atur() {
      var f = $('form', rec.el), kode = $('[name=kode_jenis]', f).value, k = Sertifikat.kat(kode), tb = $('[name=tidak_berlaku]', f), tidak = tb && tb.checked;
      var info = $('[data-info-jenis]', f);
      info.innerHTML = kode ? '<div class="kotak kotak-info kecil">' + ikon('info') + '<div><b>' + esc(KATEGORI[k.kategori] || k.kategori || '') + '</b> · ' +
        (k.perilaku === 'PERMANEN' ? 'Permanen: tidak memiliki tanggal kedaluwarsa.' : k.perilaku === 'LAINNYA' ? 'Masa berlaku mengikuti dokumen (boleh tanpa tanggal kedaluwarsa).' : 'Berkala: wajib diisi tanggal berlaku sampai.') +
        (k.wajib === 'YA' ? ' Wajib untuk kapal penyeberangan.' : '') + '</div></div>' : '';
      $('[data-berkas]', f).setAttribute('data-kapal', $('[name=kapal_id]', f).value);
      var tampil = function (nama, ya, wajib) {
        var fld = f.querySelector('[data-fld="' + nama + '"]'); if (!fld) return;
        fld.classList.toggle('sembunyi', !ya); var el = fld.querySelector('[name="' + nama + '"]:not([type=hidden])') || fld.querySelector('[name="' + nama + '"]');
        if (el) { if (ya && wajib) el.setAttribute('required', ''); else el.removeAttribute('required'); }
        var bintang = fld.querySelector('label .wajib'); if (bintang) bintang.style.display = wajib ? '' : 'none';
      };
      ['nomor', 'tgl_terbit'].forEach(function (n) { tampil(n, !tidak, true); });
      ['penerbit', 'tgl_endorsement_terakhir', 'tgl_survei_berikut', 'berkas_id'].forEach(function (n) { tampil(n, !tidak, false); });
      tampil('tgl_kedaluwarsa', !tidak && k.perilaku !== 'PERMANEN', k.perilaku === 'BERKALA' || !kode);
      if (k.perilaku === 'PERMANEN') $('[name=tgl_kedaluwarsa]', f).value = '';
      tampil('alasan_tidak_berlaku', tidak, true);
    }
    atur();
    return rec;
  },

  /** Laci detail + riwayat. Data dari sertifikat.list {riwayat:1} (diprefetch saat menu Sertifikat dibuka). */
  detail: function (id) {
    var rec = Laci.buka({ judul: 'Sertifikat kapal', laci: true, lebar: 'lebar', isi: '<div class="skel"><i style="height:90px"></i><i style="height:220px"></i></div>', kaki: '<span></span>' });
    Berkas.pasang(rec.el);
    var isi = function (d) {
      var s = d.rows.filter(function (x) { return x.sertifikat_id === id; })[0];
      if (!s) { rec.setIsi(Kosong.html('circle-alert', 'Sertifikat tidak ditemukan', 'Data mungkin sudah dibatalkan atau di luar cakupan akses Anda.')); rec.kaki.innerHTML = ''; return; }
      var riw = urutkan(d.rows.filter(function (x) { return x.kapal_id === s.kapal_id && x.kode_jenis === s.kode_jenis && x.sertifikat_id !== id; }), 'tgl_terbit', -1);
      var aktif = s.status_baris !== 'DIGANTI' && s.status_baris !== 'BATAL';
      $('.modal-kepala h2', rec.el).textContent = s.nama_jenis;
      var dl = [['Kapal', '<a href="#/kapal/' + encodeURIComponent(s.kapal_id) + '">' + esc(s.nama_kapal) + '</a>'], ['Kategori', esc(KATEGORI[s.kategori] || s.kategori)], ['Nomor', esc(s.nomor || '–')], ['Penerbit', esc(s.penerbit || '–')],
        ['Tanggal terbit', tgl(s.tgl_terbit)], ['Berlaku sampai', s.tgl_kedaluwarsa ? tgl(s.tgl_kedaluwarsa) + (s.sisa != null ? ' <span class="redup kecil">(' + sisaTeks(s.sisa) + ')</span>' : '') : (s.status === 'PERMANEN' ? 'Permanen' : '–')],
        ['Endorsement terakhir', tgl(s.tgl_endorsement_terakhir)], ['Survei berikut', tgl(s.tgl_survei_berikut)], ['Wajib', s.wajib === 'YA' ? 'Ya (kapal penyeberangan)' : 'Tidak']];
      rec.setIsi(
        '<div class="baris bungkus mb">' + pil('dokumen', s.status) + (aktif ? '' : '<span class="pil p-pudar">' + (s.status_baris === 'BATAL' ? 'Dibatalkan' : 'Riwayat (sudah diganti)') + '</span>') + '<span class="redup kecil">' + esc(s.kode_jenis) + ' · ' + esc(s.sertifikat_id) + '</span></div>' +
        (s.tidak_berlaku === 'YA' ? '<div class="kotak kotak-info mb">' + ikon('info') + '<div><b>Tidak berlaku untuk kapal ini.</b><br>' + esc(s.alasan_tidak_berlaku || '') + '</div></div>' : '') +
        '<div class="dl mb">' + dl.map(function (x) { return '<div><dt>' + x[0] + '</dt><dd>' + x[1] + '</dd></div>'; }).join('') + '</div>' +
        (s.berkas_id ? '<div class="fld mb"><label>Berkas</label><div class="berkas-daftar"><span class="bk">' + ikon('file-text', 'ik-s') + '<a href="#" data-lihat-berkas="' + esc(s.berkas_id) + '">Lihat scan sertifikat</a></span>' + (s.drive_file_id ? Berkas.tautanDrive(s.drive_file_id, 'Buka di Google Drive', 'bk') : '') + '</div></div>' : '<p class="redup kecil mb">' + ikon('image', 'ik-s') + ' Belum ada scan sertifikat.</p>') +
        (s.catatan ? '<div class="fld mb"><label>Catatan</label><p style="margin:0;white-space:pre-wrap">' + esc(s.catatan) + '</p></div>' : '') +
        '<h3 class="serif mt">Riwayat</h3>' + (riw.length ? '<div class="lini">' + riw.map(function (r) {
          return '<div class="' + (r.status_baris === 'BATAL' ? 'merah' : '') + '"><a class="kartu" href="#" data-aksi="buka" data-id="' + esc(r.sertifikat_id) + '" style="display:block;text-decoration:none;color:inherit"><div class="baris-antara"><b>' + esc(r.nomor || 'Tanpa nomor') + '</b>' +
            '<span class="pil p-pudar">' + (r.status_baris === 'BATAL' ? 'Batal' : r.status_baris === 'DIGANTI' ? 'Diganti' : 'Aktif') + '</span></div><div class="kecil redup">Terbit ' + tgl(r.tgl_terbit) + ' · berlaku s.d. ' + tgl(r.tgl_kedaluwarsa) + '</div></a></div>';
        }).join('') + '</div>' : '<p class="redup kecil">Belum ada riwayat perpanjangan.</p>'));
      var b = '<button class="tbl tbl-hantu" data-aksi="ekspor">' + ikon('download') + 'Ekspor</button><span class="isi-flex"></span>';
      if (aktif && Sesi.boleh('SERTIFIKAT', 'hapus')) b += '<button class="tbl tbl-hantu" data-aksi="batal" style="color:var(--brick)">' + ikon('trash-2') + 'Batalkan</button>';
      if (aktif && Sesi.boleh('SERTIFIKAT', 'ubah')) b += '<button class="tbl" data-aksi="ubah">' + ikon('pencil') + 'Koreksi</button>';
      if (aktif && s.tidak_berlaku !== 'YA' && Sesi.boleh('SERTIFIKAT', 'tambah')) b += '<button class="tbl tbl-utama" data-aksi="perpanjang">' + ikon('rotate-ccw') + 'Perpanjang</button>';
      rec.kaki.innerHTML = b;
      rec.aksi.buka = function (el) { id = el.getAttribute('data-id'); isi(d); rec.isi.scrollTop = 0; };
      rec.aksi.ubah = function () { Sertifikat.form({ id: s.sertifikat_id, mode: 'UBAH', data: s }); };
      rec.aksi.perpanjang = function () { Sertifikat.form({ id: s.sertifikat_id, mode: 'PERPANJANG', data: s }); };
      rec.aksi.batal = function () {
        Laci.konfirmasi({ judul: 'Batalkan sertifikat?', pesan: 'Sertifikat <b>' + esc(s.nama_jenis) + '</b> nomor ' + esc(s.nomor || '-') + ' akan ditandai batal (salah input). Data tidak dihapus dan tetap tercatat di audit.', alasan: true, alasanWajib: true, bahaya: true, ya: 'Batalkan sertifikat' })
          .then(function (alasan) {
            if (!alasan) return;
            T('sertifikat.batal', { id: s.sertifikat_id, alasan: alasan }, { sesudah: sesudahPlus([Sertifikat.RIWAYAT]) }).then(function () { Laci.tutupSemua(); segarkanHalaman(); Toast.ok('Sertifikat dibatalkan.'); }).catch(Toast.galat.bind(Toast));
          });
      };
      rec.aksi.ekspor = function (el) { Ekspor.menu(el, function () { return Sertifikat.dok(s, riw); }, { modul: 'SERTIFIKAT', ref: s.sertifikat_id }); };
    };
    Q(Sertifikat.RIWAYAT[0], Sertifikat.RIWAYAT[1]).then(function (d) { if (rec.el.isConnected) isi(d); }).catch(function (er) { rec.setIsi(Kosong.html('wifi-off', 'Gagal memuat', esc(er.message))); });
    return rec;
  },
  dok: function (s, riw) {
    return { judul: 'Sertifikat ' + s.nama_jenis, sub: s.nama_kapal, nama: 'Sertifikat_' + s.kode_jenis + '_' + namaKapalPendek(s.nama_kapal),
      meta: [['Status', LABEL.dokumen[s.status] || s.status], ['Dicetak', tgl(hariIni(), true)]],
      bagian: [{ judul: 'Data sertifikat', kv: [['Kapal', s.nama_kapal], ['Jenis', s.nama_jenis], ['Nomor', s.nomor], ['Penerbit', s.penerbit], ['Tanggal terbit', s.tgl_terbit], ['Berlaku sampai', s.tgl_kedaluwarsa || (s.status === 'PERMANEN' ? 'Permanen' : '')], ['Sisa hari', s.sisa == null ? '' : s.sisa], ['Endorsement terakhir', s.tgl_endorsement_terakhir], ['Survei berikut', s.tgl_survei_berikut], ['Catatan', s.catatan]] },
        { judul: 'Riwayat', tabel: { kepala: ['Nomor', 'Terbit', 'Berlaku s.d.', 'Keterangan'], baris: riw.map(function (r) { return [r.nomor, r.tgl_terbit, r.tgl_kedaluwarsa, r.status_baris === 'BATAL' ? 'Batal' : 'Diganti']; }) } }] };
  }
};

/* ---------------- Halaman Sertifikat ---------------- */
Router.daftar('sertifikat', {
  judul: 'Sertifikat Kapal', kerangka: 'tabel',
  muat: function () { return [['sertifikat.matriks', {}]]; },
  render: function (ctx) { return HalSertifikat.render(ctx); }
});

var HalSertifikat = {
  /** Sel matriks → baris datar untuk tabel & ekspor. */
  datar: function (d) {
    var jenis = {}; d.jenis.forEach(function (j) { jenis[j.kode] = j; });
    var rows = [];
    d.baris.forEach(function (b) {
      d.jenis.forEach(function (j) {
        var c = b.sel[j.kode]; if (!c || c.s === 'TIDAK_WAJIB') return;
        rows.push({ id: c.id || '', kapal_id: b.kapal_id, nama_kapal: b.nama_kapal, kode_jenis: j.kode, nama_jenis: j.nama, kategori: j.kategori, wajib: j.wajib, nomor: c.n || '', tgl: c.t || '', terbit: c.a || '', drive: c.f || '', sisa: c.d == null ? null : c.d, status: c.s, kel: Sertifikat.kelompok(c.s) });
      });
    });
    return rows;
  },
  render: function (ctx) {
    bukaDariQ(ctx, 'buka', function (id) { Sertifikat.detail(id); });
    return Q('sertifikat.matriks', {}).then(function (d) {
      if (ctx.basi()) return;
      Data.prefetch([Sertifikat.RIWAYAT]);
      var q = ctx.q, b = Sesi.boot, semua = HalSertifikat.datar(d);
      var tampil = q.tampil || ctx.st.tampil || (window.innerWidth < 768 || q.status || q.pita || q.bulan ? 'tabel' : 'matriks');
      var bolehTambah = Sesi.boleh('SERTIFIKAT', 'tambah');
      var kategori = Object.keys(kelompokkan(d.jenis, 'kategori')).sort().map(function (k) { return [k, KATEGORI[k] || k]; });
      var kpi = function (kel, label, kls, n) { return '<a href="#" class="kartu kpi ' + kls + (q.status === kel ? ' aktif-kpi' : '') + '" data-aksi="kpi" data-v="' + kel + '"><b>' + n + '</b><span>' + label + '</span></a>'; };
      ctx.el.innerHTML = '<div class="kepala-hal"><div><h1>Sertifikat Kapal</h1><p>Masa berlaku seluruh sertifikat dan dokumen kapal. Klik sel atau baris untuk detail.</p></div><div class="baris bungkus">' +
        '<div class="segmen"><button data-aksi="tampil" data-v="matriks" class="' + (tampil === 'matriks' ? 'aktif' : '') + '">' + ikon('layout-grid', 'ik-s') + 'Matriks</button><button data-aksi="tampil" data-v="tabel" class="' + (tampil === 'tabel' ? 'aktif' : '') + '">' + ikon('table', 'ik-s') + 'Tabel</button></div>' +
        '<button class="tbl" data-aksi="ekspor">' + ikon('download') + 'Ekspor</button>' +
        (bolehTambah || Sesi.boleh('SERTIFIKAT', 'ubah') ? '<a class="tbl" href="#/impor-berkas?jenis=KAPAL" title="Masukkan banyak scan sertifikat dari folder laptop">' + ikon('folder-up') + 'Impor berkas</a>' : '') +
        (bolehTambah ? '<button class="tbl tbl-utama" data-aksi="tambah">' + ikon('plus') + 'Tambah Sertifikat</button>' : '') + '</div></div>' +
        '<div class="grid g5 kpi-grid mb">' + kpi('VALID', 'Valid', 'laik', d.ringkas.VALID) + kpi('AKAN', 'Akan Kedaluwarsa', 'syarat', d.ringkas.AKAN) + kpi('KEDALUWARSA', 'Kedaluwarsa', 'tidak', d.ringkas.KEDALUWARSA) + kpi('BELUM_ADA', 'Belum Ada', 'blm', d.ringkas.BELUM_ADA || 0) + kpi('LAIN', 'Lainnya', '', d.ringkas.LAIN) + '</div>' +
        '<div class="kartu filter-bar mb">' +
          (b.cabang.length > 1 ? pilihFilter('cabang_id', 'Cabang', b.cabang.map(function (c) { return [c.id, c.nama]; }), q.cabang_id) : '') +
          (b.kapal.length > 1 ? pilihFilter('kapal_id', 'Kapal', opsiKapal(), q.kapal_id) : '') +
          pilihFilter('kategori', 'Kategori', kategori, q.kategori) +
          pilihFilter('status', 'Status', [['VALID', 'Valid / permanen'], ['AKAN', 'Akan kedaluwarsa'], ['KEDALUWARSA', 'Kedaluwarsa'], ['BELUM_ADA', 'Belum ada (wajib)'], ['LAIN', 'Lainnya']], q.status) +
          pilihFilter('pita', 'Sisa hari', [['30', '≤ 30 hari'], ['14', '≤ 14 hari'], ['7', '≤ 7 hari']], q.pita) +
          '<div class="fld"><label>Berakhir pada bulan</label><input class="in" type="month" name="bulan" value="' + esc(q.bulan || '') + '" data-ubah="saring"></div>' +
          (q.bulan ? '<button class="tbl tbl-kecil" data-aksi="rekapBulan" title="Rekap sertifikat kapal yang berakhir bulan ini, kirim ke email & WhatsApp">' + ikon('send', 'ik-s') + 'Rekap ' + esc(V21.namaBulan(q.bulan)) + '</button>' : '') +
          cariFilter(q.q, 'Cari sertifikat / nomor') +
          '<button class="tbl tbl-kecil tbl-hantu" data-aksi="reset">' + ikon('rotate-ccw', 'ik-s') + 'Reset</button>' +
          '<button class="tbl tbl-kecil" data-aksi="segarkan" title="Ambil data terbaru dari server">' + ikon('refresh-cw', 'ik-s') + 'Segarkan</button></div>' +
        '<div data-isi></div>';
      var isi = $('[data-isi]', ctx.el), tabel = null;
      var saring = function () {
        var t = (q.q || '').toLowerCase(), kapalCab = {};
        b.kapal.forEach(function (k) { kapalCab[k.kapal_id] = k.cabang_id; });
        return semua.filter(function (r) {
          if (q.kapal_id && r.kapal_id !== q.kapal_id) return false;
          if (q.cabang_id && kapalCab[r.kapal_id] !== q.cabang_id) return false;
          if (q.kategori && r.kategori !== q.kategori) return false;
          if (q.status && r.kel !== q.status) return false;
          if (q.pita && !(r.sisa != null && r.sisa >= 0 && r.sisa <= +q.pita)) return false;
          if (q.bulan && String(r.tgl || '').slice(0, 7) !== q.bulan) return false;
          if (t && (r.nama_jenis + ' ' + r.kode_jenis + ' ' + r.nomor + ' ' + r.nama_kapal).toLowerCase().indexOf(t) < 0) return false;
          return true;
        });
      };
      var gambar = function () {
        var rows = saring();
        if (tampil === 'tabel') {
          if (!tabel) { isi.innerHTML = '<div class="kartu" data-tabel></div>'; tabel = Tabel.pasang($('[data-tabel]', isi), { id: 'sertifikat', rows: rows, klik: buka, kolom: [
            { k: 'nama_jenis', l: 'Sertifikat', f: function (r) { return '<span class="sel-utama">' + esc(r.nama_jenis) + '</span><span class="sub">' + esc(KATEGORI[r.kategori] || r.kategori) + (r.wajib === 'YA' ? ' · wajib' : '') + '</span>'; } },
            { k: 'nama_kapal', l: 'Kapal', f: function (r) { return esc(namaKapalPendek(r.nama_kapal)); } },
            { k: 'nomor', l: 'Nomor', f: function (r) { return r.nomor ? '<span class="mono kecil">' + esc(r.nomor) + '</span>' : '<span class="redup">–</span>'; } },
            { k: 'terbit', l: 'Terbit', f: function (r) { return '<span class="nowrap">' + (r.terbit ? tgl(r.terbit) : '–') + '</span>'; } },
            { k: 'tgl', l: 'Berlaku s.d.', f: function (r) { return '<span class="nowrap">' + (r.tgl ? tgl(r.tgl) : '–') + '</span>'; } },
            { k: 'sisa', l: 'Sisa', kls: 'angka', nilai: function (r) { return r.sisa == null ? 99999 : r.sisa; }, f: function (r) { return r.sisa == null ? '<span class="redup">–</span>' : '<b style="color:' + (r.sisa < 0 ? 'var(--brick)' : r.sisa <= 30 ? '#8a6a10' : 'inherit') + '">' + sisaTeks(r.sisa) + '</b>'; } },
            { k: 'status', l: 'Status', f: function (r) { return pil('dokumen', r.status); } },
            { k: 'drive', l: 'Dokumen', urut: false, f: function (r) { return r.drive ? Berkas.tautanDrive(r.drive, 'Buka') : '<span class="redup kecil">' + (r.id ? 'Belum ada scan' : '–') + '</span>'; } }
          ], kosong: Kosong.html('badge-check', 'Tidak ada sertifikat', 'Tidak ada sertifikat yang cocok dengan filter.') }); }
          else tabel.set(rows);
          return;
        }
        // Matriks: baris = jenis sertifikat (dikelompokkan per kategori), kolom = kapal
        var kapal = d.baris.filter(function (k) { return rows.some(function (r) { return r.kapal_id === k.kapal_id; }) || (!q.status && !q.pita && !q.q && (!q.kapal_id || k.kapal_id === q.kapal_id) && (!q.cabang_id || (Sesi.peta.kapal[k.kapal_id] || {}).cabang_id === q.cabang_id)); });
        var adaJenis = {}; rows.forEach(function (r) { adaJenis[r.kode_jenis] = 1; });
        var jenis = d.jenis.filter(function (j) { return (!q.kategori || j.kategori === q.kategori) && adaJenis[j.kode]; });
        if (!kapal.length || !jenis.length) { isi.innerHTML = '<div class="kartu">' + Kosong.html('badge-check', 'Tidak ada data', 'Tidak ada sertifikat yang cocok dengan filter.') + '</div>'; return; }
        var cocok = {}; rows.forEach(function (r) { cocok[r.kapal_id + '|' + r.kode_jenis] = 1; });
        var grup = kelompokkan(jenis, 'kategori'), h = '';
        Object.keys(grup).sort().forEach(function (kat) {
          h += '<tr class="grup-baris"><td colspan="' + (kapal.length + 1) + '">' + esc(KATEGORI[kat] || kat) + '</td></tr>';
          grup[kat].forEach(function (j) {
            h += '<tr><td title="' + esc(j.nama) + '"><span class="potong" style="display:inline-block;max-width:260px;vertical-align:middle">' + esc(j.nama) + '</span>' + (j.wajib === 'YA' ? '' : ' <span class="redup kecil">(opsional)</span>') + '</td>' +
              kapal.map(function (k) {
                var c = k.sel[j.kode] || { s: 'TIDAK_WAJIB' }, redup = (q.status || q.pita || q.q) && !cocok[k.kapal_id + '|' + j.kode];
                var tip = esc(k.nama_kapal + ' · ' + j.nama + ' — ' + (LABEL.dokumen[c.s] || c.s) + (c.t ? ' · s.d. ' + tgl(c.t) : '') + (c.d != null ? ' (' + sisaTeks(c.d) + ')' : ''));
                var bisa = c.id || bolehTambah;
                return '<td' + (redup ? ' style="opacity:.22"' : '') + '>' + (bisa ? '<button class="sel s-' + esc(c.s) + '" data-aksi="sel" data-k="' + esc(k.kapal_id) + '" data-j="' + esc(j.kode) + '" data-tip="' + tip + '">' : '<span class="sel s-' + esc(c.s) + '" data-tip="' + tip + '">') +
                  esc(c.s === 'PERMANEN' ? 'Perm' : c.s === 'BELUM_ADA' ? 'Belum' : c.s === 'TIDAK_BERLAKU' || c.s === 'TIDAK_WAJIB' ? '–' : c.s === 'TANPA_TANGGAL' ? '?' : c.s === 'KEDALUWARSA' ? 'Exp' : c.s === 'AKAN_KEDALUWARSA' && c.d != null ? c.d + ' h' : c.t ? BLN[+String(c.t).slice(5, 7) - 1] + " '" + String(c.t).slice(2, 4) : 'OK') +
                  (bisa ? '</button>' : '</span>') + '</td>';
              }).join('') + '</tr>';
          });
        });
        isi.innerHTML = '<div class="kartu"><div class="tabel-wadah"><table class="tb tb-padat matriks"><thead><tr><th>Jenis sertifikat</th>' + kapal.map(function (k) { return '<th><a href="#/kapal/' + encodeURIComponent(k.kapal_id) + '" title="' + esc(k.nama_kapal) + '">' + esc(namaKapalPendek(k.nama_kapal)) + '</a></th>'; }).join('') + '</tr></thead><tbody>' + h + '</tbody></table></div>' +
          '<div class="tabel-kaki"><div class="legenda">' + [['VALID', 'Valid (bulan & tahun berakhir)'], ['AKAN_KEDALUWARSA', 'Akan kedaluwarsa (sisa hari)'], ['KEDALUWARSA', 'Kedaluwarsa'], ['BELUM_ADA', 'Wajib, belum ada'], ['PERMANEN', 'Permanen'], ['TIDAK_BERLAKU', 'Tidak berlaku / tidak wajib']].map(function (x) { return '<span><span class="sel s-' + x[0] + '" style="min-width:0;padding:0 6px;cursor:default">' + (x[0] === 'VALID' ? "Des '27" : x[0] === 'AKAN_KEDALUWARSA' ? '30 h' : x[0] === 'KEDALUWARSA' ? 'Exp' : x[0] === 'BELUM_ADA' ? 'Belum' : x[0] === 'PERMANEN' ? 'Perm' : '–') + '</span>' + x[1] + '</span>'; }).join('') + '</div>' +
          '<span>Per ' + tgl(d.hari) + '</span></div></div>';
      };
      function buka(r) { if (r.id) Sertifikat.detail(r.id); else if (bolehTambah) Sertifikat.form({ kapal_id: r.kapal_id, kode_jenis: r.kode_jenis }); }
      var ubahQ = function (perubahan) { var nq = Object.assign({}, q, perubahan); gantiQ(ctx, nq); q = ctx.q; };
      ctx.aksi.saring = function (el) { var p = {}; p[el.name] = el.value; if (el.name === 'cabang_id') p.kapal_id = ''; ubahQ(p); if (el.name === 'cabang_id' || el.name === 'bulan') { ctx.muatUlang(); return; } gambar(); };
      ctx.aksi.rekapBulan = function () { V21.rekapBulanan(q.bulan, q.kapal_id); };
      ctx.aksi.cari = debounce(function (el) { ubahQ({ q: el.value }); gambar(); }, 160);
      ctx.aksi.kpi = function (el) { var v = el.getAttribute('data-v'); ubahQ({ status: q.status === v ? '' : v }); ctx.muatUlang(); };
      ctx.aksi.reset = function () { gantiQ(ctx, tampil !== 'matriks' ? { tampil: tampil } : {}); ctx.muatUlang(); };
      ctx.aksi.tampil = function (el) { ctx.st.tampil = el.getAttribute('data-v'); ubahQ({ tampil: ctx.st.tampil }); ctx.muatUlang(); };
      ctx.aksi.tambah = function () { Sertifikat.form({ kapal_id: q.kapal_id }); };
      ctx.aksi.sel = function (el) { var k = el.getAttribute('data-k'), j = el.getAttribute('data-j'), row = d.baris.filter(function (x) { return x.kapal_id === k; })[0], c = row && row.sel[j]; if (c && c.id) Sertifikat.detail(c.id); else if (bolehTambah) Sertifikat.form({ kapal_id: k, kode_jenis: j }); };
      ctx.aksi.segarkan = function (el) { sibuk(el, Q('sertifikat.matriks', {}, { paksa: true })).then(function () { ctx.muatUlang(); Toast.ok('Data diperbarui.'); }).catch(Toast.galat.bind(Toast)); };
      ctx.aksi.ekspor = function (el) {
        Ekspor.menu(el, function () {
          var rows = urutkan(saring(), 'nama_kapal');
          return { judul: 'Monitoring Sertifikat Kapal', lanskap: true, nama: 'Sertifikat_Kapal_' + hariIni(),
            // WhatsApp: format rekap per wilayah (Ambon/Tual) untuk bulan filter "Berakhir pada bulan" (kosong = bulan berjalan)
            teksWA: function () { return Q('sertifikat.teksWa', { bulan: q.bulan || hariIni().slice(0, 7), kapal_id: q.kapal_id || '', cabang_id: q.cabang_id || '', kategori: q.kategori || '' }, { paksa: true }).then(function (r) { return r.teks; }); },
            meta: [['Per tanggal', tgl(d.hari, true)], ['Jumlah baris', rows.length], ['Filter', [q.kapal_id ? Sesi.namaKapal(q.kapal_id) : '', q.kategori ? KATEGORI[q.kategori] || q.kategori : '', q.status || '', q.pita ? '≤ ' + q.pita + ' hari' : '', q.bulan ? 'berakhir ' + V21.namaBulan(q.bulan) : ''].filter(Boolean).join(', ') || 'Semua']],
            bagian: [{ judul: 'Ringkasan', kv: [['Valid', d.ringkas.VALID], ['Akan kedaluwarsa', d.ringkas.AKAN], ['Kedaluwarsa', d.ringkas.KEDALUWARSA], ['Belum ada', d.ringkas.BELUM_ADA || 0], ['Lainnya', d.ringkas.LAIN]] },
              { judul: 'Daftar sertifikat', waMaks: 40, tabel: { kepala: ['Kapal', 'Sertifikat', 'Kategori', 'Nomor', 'Terbit', 'Berlaku s.d.', 'Sisa hari', 'Status', 'Dokumen'],
                baris: rows.map(function (r) { return [r.nama_kapal, r.nama_jenis, KATEGORI[r.kategori] || r.kategori, r.nomor, r.terbit, r.tgl, r.sisa == null ? '' : r.sisa, LABEL.dokumen[r.status] || r.status, r.drive ? { teks: 'Buka dokumen', url: Berkas.urlDrive(r.drive), wa: false } : '']; }) } }] };
        }, { modul: 'SERTIFIKAT' });
      };
      gambar();
    });
  }
};
