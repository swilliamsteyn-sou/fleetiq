/* FLEETIQ — Fase 2: Inventaris & Pengadaan, Perawatan & Perbaikan, Docking & Sea Trial, Operasional & BBM, Safe Manning.
 * Semua data terhubung ke register temuan bersama: perbaikan, pekerjaan docking, dan rekomendasi sea trial menulis tindak lanjut
 * ke temuan yang sama (tidak ada pencatatan ganda). */
'use strict';

/* ---------------- Bantu bersama ---------------- */
var F2 = {
  kpi: function (n, l, kls, aksi, v, aktif) {
    var isi = '<b>' + (n == null ? '–' : n) + '</b><span>' + esc(l) + '</span>';
    return aksi ? '<a href="#" class="kartu kpi ' + (kls || '') + (aktif ? ' aktif-kpi' : '') + '" data-aksi="' + aksi + '" data-v="' + esc(v || '') + '">' + isi + '</a>' : '<div class="kartu kpi ' + (kls || '') + '">' + isi + '</div>';
  },
  bar: function (p, kls) { var v = Math.max(0, Math.min(100, Number(p) || 0)); return '<div class="bar ' + (kls || '') + '" title="' + v + '%"><i style="width:' + v + '%"></i></div>'; },
  sisa: function (s) { return s == null ? '' : '<span class="sub" style="color:' + (s < 0 ? 'var(--brick)' : s <= 30 ? '#8a6a10' : 'inherit') + ';font-weight:700">' + sisaTeks(s) + '</span>'; },
  segmen: function (ctx, seg, daftar) {
    return '<div class="segmen mb" role="tablist">' + daftar.map(function (x) {
      return '<a role="tab" href="#/' + ctx.id + qs(Object.assign({}, ctx.q, { seg: x[0], k: '' })) + '" class="' + (seg === x[0] ? 'aktif' : '') + '">' + ikon(x[2], 'ik-s') + esc(x[1]) + (x[3] ? ' <span class="jml">' + x[3] + '</span>' : '') + '</a>';
    }).join('') + '</div>';
  },
  filterKapal: function (q) { return Sesi.boot.kapal.length > 1 ? pilihFilter('kapal_id', 'Kapal', opsiKapal(), q.kapal_id) : ''; },
  kapalDef: function (id) { return id || (Sesi.boot.kapal.length === 1 ? Sesi.boot.kapal[0].kapal_id : ''); },
  temuanLink: function (id, kl) { return id ? '<a href="#/temuan?buka=' + encodeURIComponent(id) + '" class="kecil">' + (kl ? klas(kl) + ' ' : '') + esc(id) + '</a>' : '<span class="redup">–</span>'; },
  /** Simpan via T lalu segarkan halaman. */
  tulis: function (btn, aksi, p, pesan, f) {
    return sibuk(btn, T(aksi, p, { sesudah: sesudahPlus([]) })).then(function (r) { Laci.tutupSemua(); segarkanHalaman(); if (pesan) Toast.ok(typeof pesan === 'function' ? pesan(r) : pesan); return r; })
      .catch(function (er) { if (!(f && Form.galat(f, er))) Toast.galat(er); throw er; });
  },
  aturKapalBerkas: function (rec) {
    var k = $('[name=kapal_id]', rec.el); if (!k) return;
    var atur = function () { $$('[data-berkas]', rec.el).forEach(function (i) { i.setAttribute('data-kapal', k.value); }); }; k.addEventListener('change', atur); atur();
  },
  rupiah: function (n) { return n === '' || n == null || isNaN(n) ? '–' : 'Rp ' + Number(n).toLocaleString('id-ID'); }
};

/* =====================================================================
 * INVENTARIS & PENGADAAN
 * ===================================================================== */
var Inventaris = {
  form: function (o) {
    o = o || {};
    if (!Sesi.boleh('INVENTARIS', o.id ? 'ubah' : 'tambah')) { Toast.awas('Anda tidak memiliki izin untuk ini.'); return; }
    Q('inv.katalog', {}).then(function (k) {
      var d = o.data || {}, ubah = !!o.id, kat = {};
      k.rows.forEach(function (x) { kat[x.kode_jenis] = x; });
      var opsiJenis = k.rows.slice().sort(function (a, b) { return String(a.kategori).localeCompare(String(b.kategori)) || String(a.nama).localeCompare(String(b.nama)); })
        .map(function (x) { return [x.kode_jenis, (LABEL.kategori_inv[x.kategori] || x.kategori) + ' · ' + x.nama + (x.kritis === 'YA' ? ' (kritis)' : '')]; });
      var fields = [
        ubah ? { k: 'kapal_info', t: 'html', html: '<div class="fld"><label>Kapal</label><div class="tebal">' + esc(Sesi.namaKapal(d.kapal_id)) + '</div></div>' } : { k: 'kapal_id', l: 'Kapal', t: 'pilih', w: 1, o: opsiKapal(), def: F2.kapalDef(o.kapal_id) },
        { k: 'kode_jenis', l: 'Jenis peralatan', t: 'pilih', w: 1, o: opsiJenis, atr: ' data-ubah="jenis"', nonaktif: ubah },
        { k: 'merek_tipe', l: 'Merek / tipe' }, { k: 'nomor_seri', l: 'Nomor seri' },
        { k: 'jumlah', l: 'Jumlah', t: 'angka', def: '1', atr: ' min="0"' }, { k: 'lokasi_di_kapal', l: 'Lokasi di kapal', p: 'mis. Anjungan, Sekoci kanan' },
        { k: 'kondisi', l: 'Kondisi', t: 'pilih', kosong: false, def: 'GOOD', o: opsiLabel('kondisi_inv'), atr: ' data-ubah="kondisi"' },
        { k: 'tgl_kedaluwarsa', l: 'Tanggal kedaluwarsa', t: 'tanggal', b: 'Wajib untuk peralatan yang punya masa berlaku (mis. EPIRB battery, flare, APAR).' },
        { k: 'tgl_servis_terakhir', l: 'Servis terakhir', t: 'tanggal', atr: ' max="' + hariIni() + '"' },
        { k: 'tgl_servis_berikut', l: 'Servis berikutnya', t: 'tanggal', b: 'Kosongkan agar dihitung otomatis dari interval servis katalog.' },
        { k: 'berkas_id', l: 'Sertifikat servis / foto', t: 'berkas', modul: 'INVENTARIS', kapal: d.kapal_id || o.kapal_id || '' },
        { k: 'catatan', l: 'Catatan', t: 'panjang' },
        { k: 'ajukan_pengadaan', t: 'cek', teks: 'Ajukan kebutuhan pengadaan penggantian (bila kondisi bukan Baik)', penuh: 1 }
      ];
      var b = Sesi.boleh('INVENTARIS', 'hapus') && ubah;
      var rec = Laci.buka({ judul: ubah ? 'Ubah peralatan' : 'Tambah peralatan', lebar: 'lebar', laci: true, atas: ubah ? '<span class="redup kecil">' + esc(o.id) + '</span>' : '',
        isi: '<div data-info-jenis class="mb"></div><form novalidate>' + Form.html(fields, d) + '</form>',
        kaki: (b ? '<button class="tbl tbl-hantu" data-aksi="hapus" style="color:var(--brick)">' + ikon('trash-2') + 'Hapus</button><span class="isi-flex"></span>' : '') +
          '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
        aksi: {
          jenis: function () { info(); },
          kondisi: function () { info(); },
          simpan: function (btn) {
            var f = $('form', rec.el); if (!Form.cekWajib(f)) return; var x = Form.baca(f), aj = x.ajukan_pengadaan === 'YA'; delete x.ajukan_pengadaan; delete x.kapal_info;
            if (ubah) { x.kapal_id = d.kapal_id; x.kode_jenis = d.kode_jenis; }
            var tt = V21.tutupDipilih(rec);
            if (tt.ids.length && x.kondisi !== 'GOOD') return Toast.awas('Untuk menutup temuan, ubah kondisi peralatan menjadi Baik.');
            F2.tulis(btn, 'inv.simpan', { id: o.id || '', data: x, ajukan_pengadaan: aj, tutup_temuan: tt.ids, uraian_tl: tt.uraian }, function (r) {
              var n = (r && r.temuan || []).length, tutup = (r && r.temuan || []).filter(function (h) { return h.status === 'CLOSED'; }).length;
              return 'Peralatan tersimpan.' + (n ? ' ' + (tutup ? tutup + ' temuan ditutup' : '') + (n - tutup ? (tutup ? ', ' : ' ') + (n - tutup) + ' temuan menunggu verifikasi' : '') + '.' : '') + (aj && x.kondisi !== 'GOOD' ? ' Kebutuhan pengadaan diajukan.' : '');
            }, f).then(function () { if (o.saatSimpan) o.saatSimpan(); }).catch(function () { });
          },
          hapus: function () {
            Laci.konfirmasi({ judul: 'Hapus peralatan?', pesan: 'Data ditandai dihapus dan tidak dihitung lagi dalam kesiapan. Tercatat di audit.', alasan: true, alasanWajib: true, bahaya: true, ya: 'Hapus' })
              .then(function (a) { if (a) F2.tulis(null, 'inv.hapus', { id: o.id, alasan: a }, 'Peralatan dihapus.').catch(function () { }); });
          }
        } });
      var info = function () {
        var kj = $('[name=kode_jenis]', rec.el).value, x = kat[kj], kon = $('[name=kondisi]', rec.el).value;
        $('[data-fld=ajukan_pengadaan]', rec.el).style.display = kon && kon !== 'GOOD' ? '' : 'none';
        $('[data-info-jenis]', rec.el).innerHTML = x ? '<div class="kotak kotak-info">' + ikon('info') + '<div class="kecil">' + esc(LABEL.kategori_inv[x.kategori] || x.kategori) +
          (x.punya_masa_berlaku === 'YA' ? ' · punya masa berlaku' : '') + (Number(x.interval_servis_bulan) ? ' · servis tiap ' + x.interval_servis_bulan + ' bulan' : '') +
          (Number(x.wajib_minimal_per_kapal) ? ' · minimal ' + x.wajib_minimal_per_kapal + ' ' + esc(x.satuan || '') + ' per kapal' : '') + (x.kritis === 'YA' ? ' · <b>peralatan kritis</b> (masuk gerbang kelaiklautan)' : '') +
          (x.regulasi ? '<br>Regulasi: ' + esc(x.regulasi) : '') + '</div></div>' : '';
        var t = $('[data-fld=tgl_kedaluwarsa] label', rec.el); if (t) t.innerHTML = 'Tanggal kedaluwarsa' + (x && x.punya_masa_berlaku === 'YA' ? ' <span class="wajib">*</span>' : '');
      };
      Berkas.pasang(rec.el); F2.aturKapalBerkas(rec); info();
      if (ubah) V21.temuanDiFormInv(rec, o.id, o.tutup);
    }).catch(Toast.galat.bind(Toast));
  },

  /** o: { id, data, kapal_id, katalog: [{kode, nama, kelompok, jenis, satuan}] } */
  formPublikasi: function (o) {
    o = o || {};
    if (!Sesi.boleh('INVENTARIS', o.id ? 'ubah' : 'tambah')) { Toast.awas('Anda tidak memiliki izin untuk ini.'); return; }
    var d = Object.assign({ jumlah: '1' }, o.data || {}), ubah = !!o.id, kat = o.katalog || [], katPeta = {};
    kat.forEach(function (k) { katPeta[k.kode] = k; });
    var opsiKat = kat.map(function (k) { return [k.kode, k.nama + ' (' + (LABEL.kelompok_pub[k.kelompok] || k.kelompok) + ')']; });
    var rec = Laci.buka({ judul: ubah ? 'Ubah publikasi nautika' : 'Tambah publikasi nautika', lebar: 'lebar', laci: true,
      isi: '<form novalidate>' + Form.html([
        ubah ? { k: 'x', t: 'html', html: '<div class="fld"><label>Kapal</label><div class="tebal">' + esc(Sesi.namaKapal(d.kapal_id)) + '</div></div>' } : { k: 'kapal_id', l: 'Kapal', t: 'pilih', w: 1, o: opsiKapal(), def: F2.kapalDef(o.kapal_id) },
        { k: 'kode_jenis', l: 'Jenis standar (daftar inventaris)', t: 'pilih', o: opsiKat, b: 'Kosongkan untuk publikasi di luar daftar standar.' },
        { k: 'jenis', l: 'Jenis', t: 'pilih', kosong: false, def: 'PETA', o: opsiLabel('jenis_pub') },
        { k: 'judul', l: 'Judul', w: 1, penuh: 1 }, { k: 'nomor_peta', l: 'Nomor peta / publikasi' }, { k: 'edisi', l: 'Edisi / tahun' },
        { k: 'penerbit', l: 'Penerbit' }, { k: 'jumlah', l: 'Jumlah', t: 'angka', atr: ' min="0"' }, { k: 'lokasi', l: 'Lokasi di kapal' },
        { k: 'tgl_terbit', l: 'Tanggal terbit', t: 'tanggal' }, { k: 'tgl_koreksi_terakhir', l: 'Koreksi / pemeriksaan terakhir', t: 'tanggal', atr: ' max="' + hariIni() + '"' },
        { k: 'nomor_notice_terakhir', l: 'Nomor BPI / NtM terakhir' }, { k: 'kondisi', l: 'Kondisi', t: 'pilih', kosong: false, def: 'TERKOREKSI', o: opsiLabel('publikasi') },
        { k: 'catatan', l: 'Catatan', t: 'panjang' }], d) + '</form>',
      kaki: (ubah && Sesi.boleh('INVENTARIS', 'hapus') ? '<button class="tbl tbl-hantu" data-aksi="hapus" style="color:var(--brick)">' + ikon('trash-2') + 'Hapus</button><span class="isi-flex"></span>' : '') +
        '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
      aksi: {
        simpan: function (btn) { var f = $('form', rec.el); if (!Form.cekWajib(f)) return; var x = Form.baca(f); delete x.x; if (ubah) x.kapal_id = d.kapal_id; F2.tulis(btn, 'pub.simpan', { id: o.id || '', data: x }, 'Publikasi tersimpan.', f).catch(function () { }); },
        hapus: function () { Laci.konfirmasi({ judul: 'Hapus publikasi?', alasan: true, bahaya: true, ya: 'Hapus' }).then(function (a) { if (a) F2.tulis(null, 'pub.hapus', { id: o.id, alasan: a === true ? '' : a }, 'Publikasi dihapus.').catch(function () { }); }); }
      } });
    var pk = $('[name=kode_jenis]', rec.el);
    if (pk) pk.addEventListener('change', function () {
      var k = katPeta[pk.value]; if (!k) return;
      var j = $('[name=judul]', rec.el), jn = $('[name=jenis]', rec.el);
      if (j && !j.value.trim()) j.value = k.nama;
      if (jn && k.jenis) jn.value = k.jenis;
    });
  },

  /** o: { kapal_id, sumber, ref_id, uraian, kode_jenis, prioritas, id, data } */
  formPengadaan: function (o) {
    o = o || {};
    if (!Sesi.boleh('INVENTARIS', o.id ? 'ubah' : 'tambah')) { Toast.awas('Anda tidak memiliki izin untuk ini.'); return; }
    var d = Object.assign({ uraian: o.uraian || '', prioritas: o.prioritas || 'SEDANG', jumlah: '1' }, o.data || {}), ubah = !!o.id, dariRef = !!(o.sumber && o.ref_id);
    var rec = Laci.buka({ judul: ubah ? 'Ubah kebutuhan pengadaan' : 'Ajukan kebutuhan pengadaan', lebar: 'lebar', laci: true,
      isi: (dariRef ? '<div class="kotak kotak-info mb">' + ikon('info') + '<div>Diajukan dari ' + esc(o.sumber === 'TEMUAN' ? 'temuan' : o.sumber.toLowerCase()) + ' <b>' + esc(o.ref_id) + '</b>. Satu sumber hanya punya satu pengajuan yang berjalan.</div></div>' : '') +
        '<form novalidate>' + Form.html([
          ubah || dariRef ? { k: 'x', t: 'html', html: '<div class="fld"><label>Kapal</label><div class="tebal">' + esc(Sesi.namaKapal(d.kapal_id || o.kapal_id)) + '</div></div>' } : { k: 'kapal_id', l: 'Kapal', t: 'pilih', w: 1, o: opsiKapal(), def: F2.kapalDef(o.kapal_id) },
          { k: 'uraian', l: 'Uraian kebutuhan', t: 'panjang', w: 1, penuh: 1 },
          { k: 'jumlah', l: 'Jumlah', t: 'angka', atr: ' min="0"' }, { k: 'satuan', l: 'Satuan', p: 'unit, buah, set' },
          { k: 'prioritas', l: 'Prioritas', t: 'pilih', kosong: false, o: opsiLabel('prioritas') }, { k: 'perkiraan_biaya', l: 'Perkiraan biaya (Rp)', t: 'angka' },
          { k: 'catatan', l: 'Catatan', t: 'panjang' }], d) + '</form>',
      kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('send') + (ubah ? 'Simpan' : 'Ajukan') + '</button>',
      aksi: { simpan: function (btn) {
        var f = $('form', rec.el); if (!Form.cekWajib(f)) return; var x = Form.baca(f); delete x.x;
        if (!x.kapal_id) x.kapal_id = d.kapal_id || o.kapal_id;
        if (dariRef) { x.sumber = o.sumber; x.ref_id = o.ref_id; x.kode_jenis = o.kode_jenis || ''; }
        F2.tulis(btn, 'pgd.simpan', { id: o.id || '', data: x }, ubah ? 'Pengadaan tersimpan.' : 'Kebutuhan pengadaan diajukan.', f).catch(function () { });
      } } });
  },
  statusPengadaan: function (r, status) {
    Laci.konfirmasi({ judul: 'Ubah status pengadaan ke ' + LABEL.pengadaan[status] + '?', pesan: esc(r.uraian) + '<br><span class="redup kecil">' + esc(r.nama_kapal) + ' · ' + esc(r.pengadaan_id) + '</span>',
      alasan: true, alasanWajib: status === 'BATAL', labelAlasan: status === 'BATAL' ? 'Alasan pembatalan' : 'Catatan (opsional)', bahaya: status === 'BATAL', ya: LABEL.pengadaan[status] })
      .then(function (a) { if (a) F2.tulis(null, 'pgd.status', { id: r.pengadaan_id, status: status, catatan: a === true ? '' : a }, 'Status pengadaan: ' + LABEL.pengadaan[status] + '.').catch(function () { }); });
  },
  menuPengadaan: function (el, r, boleh) {
    var it = [];
    (r.lanjut || []).forEach(function (s) {
      if (s === 'DISETUJUI' && !boleh.setujui) return;
      if (!boleh.ubah) return;
      it.push({ t: s === 'BATAL' ? 'Batalkan' : 'Tandai ' + LABEL.pengadaan[s], ikon: s === 'BATAL' ? 'circle-x' : s === 'DITERIMA' ? 'circle-check' : 'arrow-right', bahaya: s === 'BATAL', fn: function () { Inventaris.statusPengadaan(r, s); } });
    });
    if (r.status === 'DIAJUKAN' && boleh.ubah) it.unshift({ t: 'Ubah pengajuan', ikon: 'pencil', fn: function () { Inventaris.formPengadaan({ id: r.pengadaan_id, data: r }); } });
    if (r.sumber === 'TEMUAN' && r.ref_id) it.push('-', { t: 'Buka temuan ' + r.ref_id, ikon: 'triangle-alert', fn: function () { Temuan.detail(r.ref_id); } });
    if (!it.length) { Toast.info('Tidak ada tindakan untuk pengadaan ini.'); return; }
    menuTarik(el, it);
  },
  kolom: function (tanpaKapal) {
    return [
      { k: 'nama', l: 'Peralatan', f: function (r) { return '<span class="sel-utama">' + esc(r.nama) + (r.kritis ? ' <span class="lencana" title="Peralatan kritis">kritis</span>' : '') + '</span><span class="sub">' + esc([LABEL.kategori_inv[r.kategori] || r.kategori, r.merek_tipe, r.nomor_seri].filter(Boolean).join(' · ')) + '</span>'; } },
      tanpaKapal ? null : { k: 'nama_kapal', l: 'Kapal', f: function (r) { return esc(namaKapalPendek(r.nama_kapal)); } },
      { k: 'lokasi_di_kapal', l: 'Lokasi' }, { k: 'jumlah', l: 'Jml', kls: 'angka', nilai: function (r) { return Number(r.jumlah) || 0; } },
      { k: 'kondisi', l: 'Kondisi', f: function (r) { return pil('kondisi_inv', r.kondisi); } },
      { k: 'tgl_kedaluwarsa', l: 'Kedaluwarsa', nilai: function (r) { return r.sisa == null ? 99999 : r.sisa; }, f: function (r) { return r.tgl_kedaluwarsa ? '<span class="nowrap">' + tgl(r.tgl_kedaluwarsa) + '</span>' + F2.sisa(r.sisa) : '<span class="redup">–</span>'; } },
      { k: 'tgl_servis_berikut', l: 'Servis berikut', nilai: function (r) { return r.servis_sisa == null ? 99999 : r.servis_sisa; }, f: function (r) { return r.tgl_servis_berikut ? '<span class="nowrap">' + tgl(r.tgl_servis_berikut) + '</span>' + F2.sisa(r.servis_sisa) : '<span class="redup">–</span>'; } },
      { k: 'siap', l: 'Kesiapan', nilai: function (r) { return r.siap ? (r.masalah.length ? 1 : 2) : 0; }, f: function (r) { return (r.siap ? (r.masalah.length ? '<span class="pil p-syarat">Perlu perhatian</span>' : '<span class="pil p-laik">Siap</span>') : '<span class="pil p-tidak">Tidak siap</span>') + (r.masalah.length ? '<span class="sub">' + esc(r.masalah.join(', ')) + '</span>' : ''); } }
    ].filter(Boolean);
  },
  kolomPengadaan: function (tanpaKapal) {
    return [
      { k: 'uraian', l: 'Kebutuhan', f: function (r) { return '<span class="sel-utama">' + esc(r.uraian) + '</span><span class="sub">' + esc(r.pengadaan_id + ' · ' + ({ INVENTARIS: 'Inventaris', TEMUAN: 'Temuan', PERAWATAN: 'Perawatan', DOCKING: 'Docking' }[r.sumber] || 'Lainnya') + (r.ref_id ? ' ' + r.ref_id : '')) + '</span>'; } },
      tanpaKapal ? null : { k: 'nama_kapal', l: 'Kapal', f: function (r) { return esc(namaKapalPendek(r.nama_kapal)); } },
      { k: 'jumlah', l: 'Jumlah', kls: 'angka', f: function (r) { return esc(angka(r.jumlah, 0) + ' ' + (r.satuan || '')); } },
      { k: 'prioritas', l: 'Prioritas', nilai: function (r) { return { TINGGI: 0, SEDANG: 1, RENDAH: 2 }[r.prioritas]; }, f: function (r) { return pil('prioritas', r.prioritas); } },
      { k: 'perkiraan_biaya', l: 'Perkiraan', kls: 'angka', nilai: function (r) { return Number(r.perkiraan_biaya) || 0; }, f: function (r) { return r.perkiraan_biaya ? F2.rupiah(r.perkiraan_biaya) : '<span class="redup">–</span>'; } },
      { k: 'tgl_diajukan', l: 'Diajukan', f: function (r) { return '<span class="nowrap">' + tgl(r.tgl_diajukan) + '</span>' + (r.umur != null && ['DITERIMA', 'BATAL'].indexOf(r.status) < 0 ? '<span class="sub">' + r.umur + ' hari</span>' : ''); } },
      { k: 'status', l: 'Status', f: function (r) { return pil('pengadaan', r.status); } }
    ].filter(Boolean);
  },
  kolomPublikasi: function (tanpaKapal) {
    return [
      { k: 'judul', l: 'Publikasi', nilai: function (r) { return r.kelompok + ' ' + (r.kode_jenis || 'ZZZ') + ' ' + r.judul; }, f: function (r) { return '<span class="sel-utama">' + esc(r.judul) + (r.wajib === true ? ' <span class="pil p-info" title="Wajib menurut standar katalog">Wajib</span>' : '') + '</span><span class="sub">' + esc([LABEL.kelompok_pub[r.kelompok] || '', LABEL.jenis_pub[r.jenis] || r.jenis, r.nomor_peta, r.edisi ? 'Edisi ' + r.edisi : '', r.penerbit].filter(Boolean).join(' · ')) + '</span>'; } },
      tanpaKapal ? null : { k: 'nama_kapal', l: 'Kapal', f: function (r) { return esc(namaKapalPendek(r.nama_kapal)); } },
      { k: 'jumlah', l: 'Jumlah', kls: 'angka', nilai: function (r) { return Number(r.jumlah) || 0; }, f: function (r) { return '<span class="nowrap" title="' + (r.jumlah_standar ? 'Standar ' + r.jumlah_standar : 'Tanpa jumlah standar') + '">' + esc(r.jumlah || '1') + (r.jumlah_standar ? '<span class="redup"> / ' + r.jumlah_standar + '</span>' : '') + '</span>'; } },
      { k: 'lokasi', l: 'Lokasi', f: function (r) { return esc(r.lokasi || '') || '<span class="redup">–</span>'; } },
      { k: 'tgl_koreksi_terakhir', l: 'Koreksi / periksa', nilai: function (r) { return r.umur_koreksi == null ? 99999 : r.umur_koreksi; }, f: function (r) { return r.tgl_koreksi_terakhir ? '<span class="nowrap">' + tgl(r.tgl_koreksi_terakhir) + '</span><span class="sub">' + r.umur_koreksi + ' hari lalu' + (r.nomor_notice_terakhir ? ' · BPI ' + esc(r.nomor_notice_terakhir) : '') + '</span>' : '<span class="redup">Belum dicatat</span>'; } },
      { k: 'kondisi', l: 'Kondisi', f: function (r) { return pil('publikasi', r.kondisi); } }
    ].filter(Boolean);
  },
  /** Dokumen ekspor "Daftar Inventaris Publikasi Nautika": satu bagian per kapal × kelompok. */
  dokPublikasi: function (rows, q) {
    var perKapal = {}, urutKapal = [];
    rows.forEach(function (r) { if (!perKapal[r.kapal_id]) { perKapal[r.kapal_id] = []; urutKapal.push(r.kapal_id); } perKapal[r.kapal_id].push(r); });
    var bagian = [];
    urutKapal.forEach(function (kid) {
      var rs = perKapal[kid];
      ['NAV', 'KONV', 'RADIO', 'KAPAL'].forEach(function (g) {
        var b = rs.filter(function (r) { return r.kelompok === g; }); if (!b.length) return;
        bagian.push({ judul: (urutKapal.length > 1 ? rs[0].nama_kapal + ' · ' : '') + LABEL.kelompok_pub[g], tabel: { kepala: ['No', 'Publikasi', 'Nomor / Edisi', 'Penerbit', 'Jumlah', 'Lokasi', 'Koreksi / periksa terakhir', 'BPI / NtM', 'Kondisi', 'Keterangan'],
          baris: b.map(function (r, i) { return [i + 1, r.judul, [r.nomor_peta, r.edisi].filter(Boolean).join(' / '), r.penerbit || '', r.jumlah || '1', r.lokasi || '', r.tgl_koreksi_terakhir ? tgl(r.tgl_koreksi_terakhir) : '', r.nomor_notice_terakhir || '', LABEL.publikasi[r.kondisi] || r.kondisi, [r.wajib === true ? 'Wajib' : r.wajib === false ? 'Disarankan' : '', r.regulasi, r.catatan].filter(Boolean).join('; ')]; }) } });
      });
    });
    var namaK = urutKapal.length === 1 ? perKapal[urutKapal[0]][0].nama_kapal : 'Semua kapal';
    return { judul: 'Daftar Inventaris Publikasi Nautika', lanskap: true, nama: 'Inventaris_Publikasi_' + namaK.replace(/\W+/g, '_'),
      meta: [['Kapal', namaK], ['Tanggal', tgl(hariIni(), true)], ['Jumlah item', rows.length]],
      bagian: bagian.concat(urutKapal.length === 1 ? [{ judul: 'Pengesahan', wa: false, tabel: { kepala: ['', 'NAMA', 'JABATAN', 'TANDA TANGAN'], baris: [['Diperiksa oleh', '', 'Mualim II', ''], ['Mengetahui', '', 'Nakhoda', '']] } }] : []) };
  },
  kesiapanHtml: function (rows, katalog) {
    if (!rows.length) return Kosong.html('package', 'Belum ada kapal', '');
    return '<div class="grid g2">' + rows.map(function (r) {
      var s = r.kesiapan;
      if (!s) return '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('ship') + esc(r.nama_kapal) + '</h3><span class="pil p-abu">Belum ada data</span></div><div class="kartu-isi redup kecil">Inventaris belum diisi. Indikator kesiapan peralatan dinilai NA (tidak memengaruhi status) sampai data diisi.</div></section>';
      var kls = s.kritis_tidak_siap ? 'b-tidak' : '';
      return '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('ship') + esc(r.nama_kapal) + '</h3><a class="kecil tebal" href="#/inventaris' + qs({ kapal_id: r.kapal_id }) + '">Rincian ' + ikon('arrow-right', 'ik-s') + '</a></div><div class="kartu-isi kolom">' +
        '<div class="baris-antara kecil tebal"><span>Kesiapan peralatan siaga (' + s.siap + '/' + s.total + ')</span><span class="mono">' + persen(s.persen) + '</span></div>' + F2.bar(s.persen, kls) +
        (s.kritis_tidak_siap ? '<div class="kotak kotak-galat">' + ikon('circle-x') + '<div class="kecil"><b>' + s.kritis_tidak_siap + ' peralatan kritis tidak siap / kurang</b><br>' + s.daftar_kritis.slice(0, 6).map(esc).join('<br>') + (s.daftar_kritis.length > 6 ? '<br>…' : '') + '</div></div>' : '<div class="kecil" style="color:var(--laik)">' + ikon('circle-check', 'ik-s') + ' Semua peralatan kritis siap.</div>') +
        (s.kurang.length ? '<div class="kecil"><b>Kurang dari jumlah minimal:</b> ' + s.kurang.slice(0, 8).map(function (k) { return esc(k.nama) + ' (' + k.siap + '/' + k.minimal + ')'; }).join(', ') + (s.kurang.length > 8 ? ', …' : '') + '</div>' : '') +
        '</div></section>';
    }).join('') + '</div>';
  }
};

Router.daftar('inventaris', {
  judul: 'Inventaris', kerangka: 'tabel',
  muat: function (q) { var s = (q || {}).seg || 'peralatan'; return s === 'standar' ? [['inv.standar', (q || {}).kapal_id ? { kapal_id: q.kapal_id } : {}]] : s === 'publikasi' ? [['pub.list', (q || {}).kapal_id ? { kapal_id: q.kapal_id } : {}]] : s === 'pengadaan' ? [['pgd.list', {}]] : [['inv.list', {}]]; },
  render: function (ctx) {
    var q = ctx.q, seg = q.seg || 'peralatan', m = this.muat(q)[0];
    return Q(m[0], m[1]).then(function (d) {
      if (ctx.basi()) return;
      var boleh = d.boleh || {};
      var h = '<div class="kepala-hal"><div><h1>Inventaris & Pengadaan</h1><p>Peralatan keselamatan, navigasi, pemadam, radio, publikasi nautika, dan kebutuhan pengadaan per kapal.</p></div><div class="baris bungkus">' +
        '<button class="tbl" data-aksi="ekspor">' + ikon('download') + 'Ekspor</button>' +
        (boleh.tambah ? '<button class="tbl tbl-utama" data-aksi="tambah">' + ikon('plus') + (seg === 'publikasi' ? 'Tambah Publikasi' : seg === 'pengadaan' ? 'Ajukan Pengadaan' : 'Tambah Peralatan') + '</button>' : '') + '</div></div>' +
        F2.segmen(ctx, seg, [['peralatan', 'Peralatan', 'package'], ['standar', 'Standar per kapal', 'list-checks'], ['kesiapan', 'Kesiapan per kapal', 'gauge'], ['publikasi', 'Publikasi nautika', 'book-open'], ['pengadaan', 'Pengadaan', 'send']]);
      var saring, kolom, judulEks, barisEks, kepalaEks;
      if (seg === 'standar') return InvStandar.render(ctx, h, d);
      if (seg === 'kesiapan') {
        var rs = d.ringkas.filter(function (r) { return !q.kapal_id || r.kapal_id === q.kapal_id; });
        ctx.el.innerHTML = h + '<div class="kartu filter-bar mb">' + F2.filterKapal(q) + '</div>' + Inventaris.kesiapanHtml(rs, d.katalog);
        ctx.aksi.saring = function (el) { var p = Object.assign({}, q); p[el.name] = el.value; ctx.pergi(p); };
        ctx.aksi.tambah = function () { Inventaris.form({ kapal_id: q.kapal_id }); };
        ctx.aksi.ekspor = function (el) { Ekspor.menu(el, function () { return { judul: 'Kesiapan Peralatan per Kapal', meta: [['Tanggal', tgl(hariIni(), true)]], bagian: [{ judul: 'Kesiapan', tabel: { kepala: ['Kapal', 'Siap', 'Total', '%', 'Kritis tidak siap', 'Jenis kurang'], baris: rs.map(function (r) { var s = r.kesiapan || {}; return [r.nama_kapal, s.siap == null ? '' : s.siap, s.total == null ? '' : s.total, s.persen == null ? 'NA' : s.persen, s.kritis_tidak_siap || 0, (s.kurang || []).map(function (k) { return k.nama + ' ' + k.siap + '/' + k.minimal; }).join('; ')]; }) } }] }; }, { modul: 'INVENTARIS' }); };
        return;
      }
      if (seg === 'peralatan') {
        var ring = d.ringkas.filter(function (r) { return r.kesiapan && (!q.kapal_id || r.kapal_id === q.kapal_id); });
        var rata = ring.length ? Math.round(ring.reduce(function (a, r) { return a + (r.kesiapan.persen || 0); }, 0) / ring.length * 10) / 10 : null;
        var kritis = hitung(d.rows, function (r) { return (!q.kapal_id || r.kapal_id === q.kapal_id) && r.kritis && !r.siap; });
        var perlu = hitung(d.rows, function (r) { return (!q.kapal_id || r.kapal_id === q.kapal_id) && r.masalah.length; });
        h += '<div class="grid g4 kpi-grid mb">' + F2.kpi(persen(rata), 'Rata-rata kesiapan', rata != null && rata < 95 ? 'syarat' : 'laik') + F2.kpi(kritis, 'Kritis tidak siap', kritis ? 'tidak' : '', 'kpi', 'kritis', q.k === 'kritis') +
          F2.kpi(perlu, 'Perlu tindakan', perlu ? 'syarat' : '', 'kpi', 'perlu', q.k === 'perlu') + F2.kpi(hitung(d.rows, function (r) { return !q.kapal_id || r.kapal_id === q.kapal_id; }), 'Item tercatat', '') + '</div>' +
          '<div class="kartu filter-bar mb">' + F2.filterKapal(q) + pilihFilter('kategori', 'Kategori', opsiLabel('kategori_inv'), q.kategori) + pilihFilter('kondisi', 'Kondisi', opsiLabel('kondisi_inv'), q.kondisi) +
          cariFilter(q.q, 'Cari peralatan / lokasi / seri') + '</div><div class="kartu" data-tabel></div>';
        saring = function () { var t = (q.q || '').toLowerCase(); return d.rows.filter(function (r) {
          if (q.kapal_id && r.kapal_id !== q.kapal_id) return false; if (q.kategori && r.kategori !== q.kategori) return false; if (q.kondisi && r.kondisi !== q.kondisi) return false;
          if (q.k === 'kritis' && !(r.kritis && !r.siap)) return false; if (q.k === 'perlu' && !r.masalah.length) return false;
          return !t || (r.nama + ' ' + r.lokasi_di_kapal + ' ' + r.nomor_seri + ' ' + r.merek_tipe + ' ' + r.nama_kapal).toLowerCase().indexOf(t) >= 0; }); };
        kolom = Inventaris.kolom(); judulEks = 'Inventaris Peralatan';
        kepalaEks = ['Kapal', 'Peralatan', 'Kategori', 'Merek/Tipe', 'No. Seri', 'Jumlah', 'Lokasi', 'Kondisi', 'Kedaluwarsa', 'Servis berikut', 'Kesiapan'];
        barisEks = function (r) { return [r.nama_kapal, r.nama, LABEL.kategori_inv[r.kategori] || r.kategori, r.merek_tipe, r.nomor_seri, r.jumlah, r.lokasi_di_kapal, LABEL.kondisi_inv[r.kondisi] || r.kondisi, r.tgl_kedaluwarsa, r.tgl_servis_berikut, r.siap ? (r.masalah.length ? 'Perlu perhatian: ' + r.masalah.join(', ') : 'Siap') : 'Tidak siap: ' + r.masalah.join(', ')]; };
      } else if (seg === 'publikasi') {
        var pr = d.rows.filter(function (r) { return !q.kapal_id || r.kapal_id === q.kapal_id; }), rk = d.ringkas;
        var nBelum = hitung(pr, function (r) { return r.kondisi === 'BELUM_DIPERIKSA'; }), nPerlu = hitung(pr, function (r) { return ['PERLU_KOREKSI', 'USANG'].indexOf(r.kondisi) >= 0; }), nTiada = hitung(pr, function (r) { return ['TIDAK_ADA', 'HILANG'].indexOf(r.kondisi) >= 0; });
        h += '<div class="grid g4 kpi-grid mb">' + (rk ? F2.kpi(rk.wajib_ok + '/' + rk.wajib, 'Wajib terpenuhi', rk.wajib_ok < rk.wajib ? 'syarat' : 'laik') : F2.kpi(pr.length, 'Item tercatat', '')) +
          F2.kpi(nPerlu, 'Perlu koreksi / usang', nPerlu ? 'syarat' : '', 'kpi', 'perlu', q.k === 'perlu') + F2.kpi(nTiada, 'Tidak ada / hilang', nTiada ? 'tidak' : '', 'kpi', 'tiada', q.k === 'tiada') +
          F2.kpi(nBelum, 'Belum diperiksa', '', 'kpi', 'belum', q.k === 'belum') + '</div>';
        if (boleh.tambah && (q.kapal_id ? (d.belum_ada || []).length : true)) h += '<div class="kotak kotak-info mb">' + ikon('list-checks') + '<div class="isi-flex kecil">' +
          (q.kapal_id ? '<b>' + d.belum_ada.length + ' jenis publikasi standar belum ada di daftar kapal ini</b> (' + esc(d.belum_ada.slice(0, 5).join(', ')) + (d.belum_ada.length > 5 ? ', …' : '') + ').' : 'Daftar standar dibuat dari Katalog Inventaris kategori Publikasi (jumlah mengikuti aturan per kapal). Jenis yang sudah ada tidak dibuat ulang.') +
          '</div><button class="tbl" data-aksi="standarPub">' + ikon('plus') + (q.kapal_id ? 'Lengkapi daftar standar' : 'Buat daftar standar semua kapal') + '</button></div>';
        h += '<div class="kartu filter-bar mb">' + F2.filterKapal(q) + pilihFilter('kelompok', 'Kelompok', opsiLabel('kelompok_pub'), q.kelompok) + pilihFilter('kondisi', 'Kondisi', opsiLabel('publikasi'), q.kondisi) + cariFilter(q.q, 'Cari judul / nomor peta / lokasi') + '</div>' +
          '<p class="redup kecil">Daftar inventaris peta & publikasi nautika per kapal, termasuk kendali koreksi peta (NR-104.03.01). Item berkode standar ikut dihitung di Standar per kapal; yang perlu koreksi, usang, atau tidak ada muncul di dashboard Inventaris.</p><div class="kartu" data-tabel></div>';
        saring = function () { var t = (q.q || '').toLowerCase(); return d.rows.filter(function (r) {
          if (q.kapal_id && r.kapal_id !== q.kapal_id) return false; if (q.kondisi && r.kondisi !== q.kondisi) return false; if (q.kelompok && r.kelompok !== q.kelompok) return false;
          if (q.k === 'perlu' && ['PERLU_KOREKSI', 'USANG'].indexOf(r.kondisi) < 0) return false; if (q.k === 'tiada' && ['TIDAK_ADA', 'HILANG'].indexOf(r.kondisi) < 0) return false; if (q.k === 'belum' && r.kondisi !== 'BELUM_DIPERIKSA') return false;
          return !t || (r.judul + ' ' + r.nomor_peta + ' ' + r.nama_kapal + ' ' + (r.lokasi || '') + ' ' + (r.penerbit || '')).toLowerCase().indexOf(t) >= 0; }); };
        kolom = Inventaris.kolomPublikasi(!!q.kapal_id); judulEks = 'Publikasi Nautika';
        kepalaEks = ['Kapal', 'Kelompok', 'Jenis', 'Judul', 'Nomor', 'Edisi', 'Penerbit', 'Jumlah', 'Lokasi', 'Koreksi terakhir', 'BPI/NtM terakhir', 'Kondisi'];
        barisEks = function (r) { return [r.nama_kapal, LABEL.kelompok_pub[r.kelompok] || r.kelompok, LABEL.jenis_pub[r.jenis] || r.jenis, r.judul, r.nomor_peta, r.edisi, r.penerbit, r.jumlah, r.lokasi, r.tgl_koreksi_terakhir, r.nomor_notice_terakhir, LABEL.publikasi[r.kondisi] || r.kondisi]; };
      } else {
        var jalan = d.rows.filter(function (r) { return ['DITERIMA', 'BATAL'].indexOf(r.status) < 0 && (!q.kapal_id || r.kapal_id === q.kapal_id); });
        h += '<div class="grid g4 kpi-grid mb">' + F2.kpi(jalan.length, 'Berjalan', '', 'kpi', 'jalan', q.k === 'jalan') + F2.kpi(hitung(jalan, function (r) { return r.prioritas === 'TINGGI'; }), 'Prioritas tinggi', 'tidak', 'kpi', 'tinggi', q.k === 'tinggi') +
          F2.kpi(hitung(jalan, function (r) { return r.status === 'DIAJUKAN'; }), 'Menunggu persetujuan', 'syarat', 'kpi', 'diajukan', q.k === 'diajukan') + F2.kpi(hitung(d.rows, function (r) { return r.status === 'DITERIMA' && (!q.kapal_id || r.kapal_id === q.kapal_id); }), 'Diterima', 'laik') + '</div>' +
          '<div class="kartu filter-bar mb">' + F2.filterKapal(q) + pilihFilter('status', 'Status', opsiLabel('pengadaan'), q.status) + pilihFilter('prioritas', 'Prioritas', opsiLabel('prioritas'), q.prioritas) + cariFilter(q.q, 'Cari uraian / ID') + '</div><div class="kartu" data-tabel></div>';
        saring = function () { var t = (q.q || '').toLowerCase(); return d.rows.filter(function (r) {
          if (q.kapal_id && r.kapal_id !== q.kapal_id) return false; if (q.status && r.status !== q.status) return false; if (q.prioritas && r.prioritas !== q.prioritas) return false;
          var j = ['DITERIMA', 'BATAL'].indexOf(r.status) < 0;
          if (q.k === 'jalan' && !j) return false; if (q.k === 'tinggi' && !(j && r.prioritas === 'TINGGI')) return false; if (q.k === 'diajukan' && r.status !== 'DIAJUKAN') return false;
          return !t || (r.uraian + ' ' + r.pengadaan_id + ' ' + r.ref_id + ' ' + r.nama_kapal).toLowerCase().indexOf(t) >= 0; }); };
        kolom = Inventaris.kolomPengadaan(); judulEks = 'Kebutuhan Pengadaan';
        kepalaEks = ['ID', 'Kapal', 'Uraian', 'Sumber', 'Jumlah', 'Prioritas', 'Perkiraan biaya', 'Diajukan', 'Status'];
        barisEks = function (r) { return [r.pengadaan_id, r.nama_kapal, r.uraian, r.sumber + (r.ref_id ? ' ' + r.ref_id : ''), r.jumlah + ' ' + (r.satuan || ''), LABEL.prioritas[r.prioritas], r.perkiraan_biaya, r.tgl_diajukan, LABEL.pengadaan[r.status] || r.status]; };
      }
      ctx.el.innerHTML = h;
      var tabel = Tabel.pasang($('[data-tabel]', ctx.el), { id: 'inv_' + seg, rows: saring(), kolom: kolom,
        klik: function (r, e) {
          if (seg === 'peralatan') Inventaris.form({ id: r.inventaris_id, data: r });
          else if (seg === 'publikasi') Inventaris.formPublikasi({ id: r.publikasi_id, data: r, katalog: d.katalog });
          else Inventaris.menuPengadaan(e.target.closest('tr'), r, boleh);
        },
        kosong: Kosong.html(seg === 'pengadaan' ? 'send' : seg === 'publikasi' ? 'book-open' : 'package', 'Belum ada data', seg === 'peralatan' ? 'Tambahkan peralatan per kapal. Jenis peralatan diambil dari Katalog Inventaris (Master Data).' : 'Ubah filter atau tambahkan data baru.') });
      var ubahQ = function (p) { gantiQ(ctx, Object.assign({}, q, p)); q = ctx.q; tabel.set(saring()); };
      ctx.aksi.saring = function (el) { var p = {}; p[el.name] = el.value; if (el.name === 'kapal_id') { gantiQ(ctx, Object.assign({}, q, p)); ctx.muatUlang(); return; } ubahQ(p); };
      ctx.aksi.cari = debounce(function (el) { ubahQ({ q: el.value }); }, 160);
      ctx.aksi.kpi = function (el) { var v = el.getAttribute('data-v'); gantiQ(ctx, Object.assign({}, q, { k: q.k === v ? '' : v })); ctx.muatUlang(); };
      ctx.aksi.standarPub = function (btn) { Laci.konfirmasi({ judul: q.kapal_id ? 'Lengkapi daftar standar publikasi?' : 'Buat daftar standar publikasi untuk semua kapal?', pesan: 'Jenis publikasi standar yang belum ada akan ditambahkan dengan kondisi "Belum diperiksa". Data yang sudah ada tidak diubah.', ya: 'Buat' }).then(function (a) { if (a) F2.tulis(btn, 'pub.terapkanStandar', q.kapal_id ? { kapal_id: q.kapal_id } : {}, 'Daftar publikasi diperbarui.').catch(function () { }); }); };
      ctx.aksi.tambah = function () { if (seg === 'publikasi') Inventaris.formPublikasi({ kapal_id: q.kapal_id, katalog: d.katalog }); else if (seg === 'pengadaan') Inventaris.formPengadaan({ kapal_id: q.kapal_id }); else Inventaris.form({ kapal_id: q.kapal_id }); };
      ctx.aksi.ekspor = function (el) { Ekspor.menu(el, function () { var rs = saring(); if (seg === 'publikasi') return Inventaris.dokPublikasi(rs, q); return { judul: judulEks, lanskap: true, nama: judulEks.replace(/\s+/g, '_') + '_' + hariIni(), meta: [['Tanggal', tgl(hariIni(), true)], ['Jumlah', rs.length]], bagian: [{ judul: judulEks, tabel: { kepala: kepalaEks, baris: rs.map(barisEks) } }] }; }, { modul: 'INVENTARIS' }); };
    });
  }
});

/* =====================================================================
 * PERAWATAN & PERBAIKAN
 * ===================================================================== */
var Perawatan = {
  /** Perbaikan baru / ubah. o: { kapal_id, temuan_id, temuan (obj), id, data } */
  formPerbaikan: function (o) {
    o = o || {};
    if (!Sesi.boleh('PERAWATAN', o.id ? 'ubah' : 'tambah')) { Toast.awas('Anda tidak memiliki izin untuk ini.'); return; }
    var d = Object.assign({}, o.data || {}), ubah = !!o.id, t = o.temuan;
    if (t) { d.peralatan = d.peralatan || t.komponen; d.uraian_kerusakan = d.uraian_kerusakan || t.uraian; }
    var rec = Laci.buka({ judul: ubah ? 'Ubah perbaikan' : 'Catat perbaikan / kerusakan', lebar: 'lebar', laci: true, atas: ubah ? '<span class="redup kecil">' + esc(o.id) + '</span>' : '',
      isi: (t ? '<div class="kotak kotak-info mb">' + ikon('triangle-alert') + '<div>Dari temuan <b>' + esc(t.temuan_id) + '</b> (' + esc(LABEL.klasifikasi[t.klasifikasi] || t.klasifikasi) + '). Status temuan ikut berjalan otomatis: dibuat → Proses, selesai + bukti → Menunggu verifikasi.</div></div>' : '') +
        '<form novalidate>' + Form.html([
          ubah || t ? { k: 'x', t: 'html', html: '<div class="fld"><label>Kapal</label><div class="tebal">' + esc(Sesi.namaKapal(d.kapal_id || (t && t.kapal_id))) + '</div></div>' } : { k: 'kapal_id', l: 'Kapal', t: 'pilih', w: 1, o: opsiKapal(), def: F2.kapalDef(o.kapal_id) },
          { k: 'peralatan', l: 'Peralatan / sistem', p: 'mis. Mesin induk kiri' },
          { k: 'uraian_kerusakan', l: 'Uraian kerusakan', t: 'panjang', w: 1, penuh: 1 },
          { k: 'lokasi', l: 'Dikerjakan di', t: 'pilih', kosong: false, def: 'KAPAL', o: opsiLabel('lokasi_prb') }, { k: 'pelaksana', l: 'Pelaksana', p: 'ABK / bengkel / vendor' },
          { k: 'tgl_mulai', l: 'Tanggal mulai', t: 'tanggal' }, { k: 'biaya', l: 'Biaya (Rp)', t: 'angka' },
          { k: 'catatan', l: 'Catatan', t: 'panjang' }], d) + '</form>',
      kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
      aksi: { simpan: function (btn) {
        var f = $('form', rec.el); if (!Form.cekWajib(f)) return; var x = Form.baca(f); delete x.x;
        if (t) { x.temuan_id = t.temuan_id; x.kapal_id = t.kapal_id; } else if (ubah) x.kapal_id = d.kapal_id;
        sibuk(btn, T('prb.simpan', { id: o.id || '', data: x }, { sesudah: sesudahPlus(t ? [['temuan.detail', { id: t.temuan_id }]] : []) })).then(function (r) {
          Laci.tutupSemua(); segarkanHalaman(); Toast.ok(ubah ? 'Perbaikan tersimpan.' : 'Perbaikan ' + r.id + ' dicatat.' + (t ? ' Temuan ditandai Proses.' : ''));
          if (t) Temuan.detail(t.temuan_id);
        }).catch(function (er) { if (er.code === 'CONFLICT') { Toast.awas(er.message); return; } if (!Form.galat(f, er)) Toast.galat(er); });
      } } });
  },
  detailPerbaikan: function (r, boleh) {
    boleh = boleh || { ubah: Sesi.boleh('PERAWATAN', 'ubah') };
    var bk = String(r.berkas_id || '').split(',').filter(Boolean);
    var dl = [['Kapal', '<a href="#/kapal/' + encodeURIComponent(r.kapal_id) + '?tab=perawatan">' + esc(r.nama_kapal) + '</a>'], ['Peralatan', esc(r.peralatan || '–')], ['Dikerjakan di', esc(LABEL.lokasi_prb[r.lokasi] || r.lokasi || '–')],
      ['Pelaksana', esc(r.pelaksana || '–')], ['Diajukan', tgl(r.tgl_diajukan)], ['Mulai', r.tgl_mulai ? tgl(r.tgl_mulai) : '–'], ['Selesai', r.tgl_selesai ? tgl(r.tgl_selesai) : '–'],
      ['Lama', r.umur == null ? '–' : r.umur + ' hari'], ['Biaya', F2.rupiah(r.biaya)], ['Temuan', r.temuan_id ? F2.temuanLink(r.temuan_id, r.temuan_klasifikasi) + (r.temuan_status ? ' ' + pil('temuan', r.temuan_status) : '') : '–']];
    var rec = Laci.buka({ judul: 'Perbaikan ' + r.perbaikan_id, laci: true, lebar: 'lebar',
      isi: '<div class="baris bungkus mb">' + pil('perbaikan', r.status) + '</div><p style="font-size:16px;color:var(--espresso);margin:0 0 14px;white-space:pre-wrap">' + esc(r.uraian_kerusakan) + '</p>' +
        '<div class="dl mb">' + dl.map(function (x) { return '<div><dt>' + x[0] + '</dt><dd>' + x[1] + '</dd></div>'; }).join('') + '</div>' +
        (r.hasil ? '<div class="fld mb"><label>Hasil perbaikan</label><p style="margin:0;white-space:pre-wrap">' + esc(r.hasil) + '</p></div>' : '') +
        (r.catatan ? '<div class="fld mb"><label>Catatan</label><p style="margin:0;white-space:pre-wrap">' + esc(r.catatan) + '</p></div>' : '') +
        (bk.length ? '<div class="fld mb"><label>Bukti</label><div class="foto-item">' + bk.map(function (f, n) { return '<a href="#" class="bk" data-lihat-berkas="' + esc(f) + '">' + ikon('file-text', 'ik-s') + 'Bukti ' + (n + 1) + '</a>'; }).join('') + '</div></div>' : ''),
      kaki: '<span class="isi-flex"></span>' });
    Berkas.pasang(rec.el);
    var k = '', lain = [];
    if (boleh.ubah && r.lanjut.length) {
      if (['SELESAI', 'DIBATALKAN'].indexOf(r.status) < 0) lain.push({ t: 'Ubah rincian', ikon: 'pencil', fn: function () { Perawatan.formPerbaikan({ id: r.perbaikan_id, data: r }); } });
      if (Sesi.boleh('INVENTARIS', 'tambah')) lain.push({ t: 'Ajukan kebutuhan suku cadang', ikon: 'send', fn: function () { Inventaris.formPengadaan({ kapal_id: r.kapal_id, sumber: 'PERAWATAN', ref_id: r.perbaikan_id, uraian: 'Suku cadang: ' + (r.peralatan || r.uraian_kerusakan) }); } });
      r.lanjut.filter(function (s) { return s === 'DIBATALKAN'; }).forEach(function () { lain.push('-', { t: 'Batalkan perbaikan', ikon: 'circle-x', bahaya: true, fn: function () { Perawatan.statusPerbaikan(r, 'DIBATALKAN'); } }); });
      if (lain.length) k += '<button class="tbl tbl-hantu tbl-ikon" data-aksi="lain" aria-label="Lainnya">' + ikon('ellipsis') + '</button>';
      r.lanjut.filter(function (s) { return s !== 'DIBATALKAN'; }).forEach(function (s) {
        k += '<button class="tbl ' + (s === 'SELESAI' ? 'tbl-hijau' : '') + '" data-aksi="st" data-s="' + s + '">' + ikon(s === 'SELESAI' ? 'circle-check' : s === 'DIKERJAKAN' ? 'wrench' : 'hourglass') + esc(s === 'SELESAI' ? 'Selesai' : LABEL.perbaikan[s]) + '</button>';
      });
    }
    rec.kaki.innerHTML = '<span class="isi-flex"></span>' + k;
    rec.aksi.lain = function (el) { menuTarik(el, lain); };
    rec.aksi.st = function (el) { Perawatan.statusPerbaikan(r, el.getAttribute('data-s')); };
  },
  statusPerbaikan: function (r, status) {
    var selesai = status === 'SELESAI', batal = status === 'DIBATALKAN';
    var rec = Laci.buka({ judul: selesai ? 'Perbaikan selesai' : batal ? 'Batalkan perbaikan' : 'Ubah status: ' + LABEL.perbaikan[status], lebar: selesai ? 'lebar' : '', atas: '<span class="redup kecil">' + esc(r.perbaikan_id) + '</span>',
      isi: (selesai && r.temuan_id ? '<div class="kotak kotak-info mb">' + ikon('info') + '<div>Bila bukti dilampirkan, temuan <b>' + esc(r.temuan_id) + '</b> otomatis diajukan untuk verifikasi penutupan.</div></div>' : '') +
        '<form novalidate>' + Form.html([
          { k: 'tanggal', l: 'Tanggal', t: 'tanggal', w: 1, def: hariIni(), atr: ' max="' + hariIni() + '"' },
          selesai ? { k: 'biaya', l: 'Biaya (Rp)', t: 'angka', def: r.biaya } : null,
          selesai ? { k: 'hasil', l: 'Hasil perbaikan', t: 'panjang', w: 1, penuh: 1 } : null,
          selesai ? { k: 'berkas', l: 'Foto / berkas bukti', t: 'berkas', modul: 'PERBAIKAN', kapal: r.kapal_id, banyak: 1 } : null,
          { k: 'catatan', l: batal ? 'Alasan pembatalan' : 'Catatan', t: 'panjang', w: batal ? 1 : 0, penuh: 1 }].filter(Boolean)) + '</form>',
      kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl ' + (batal ? 'tbl-bahaya' : 'tbl-utama') + '" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
      aksi: { simpan: function (btn) {
        var f = $('form', rec.el); if (!Form.cekWajib(f)) return; var x = Form.baca(f);
        x.berkas = x.berkas ? x.berkas.split(',') : []; x.id = r.perbaikan_id; x.status = status;
        sibuk(btn, T('prb.status', x, { sesudah: sesudahPlus([]) })).then(function (h) {
          Laci.tutupSemua(); segarkanHalaman();
          Toast.ok('Perbaikan: ' + LABEL.perbaikan[status] + '.' + (h.status_temuan === 'PENDING_VERIFICATION' ? ' Temuan diajukan untuk verifikasi.' : h.status_temuan === 'IN_PROGRESS' ? ' Temuan ditandai Proses.' : ''));
        }).catch(function (er) { if (!Form.galat(f, er)) Toast.galat(er); });
      } } });
    Berkas.pasang(rec.el);
  },
  formRencana: function (o) {
    o = o || {};
    if (!Sesi.boleh('PERAWATAN', o.id ? 'ubah' : 'tambah')) { Toast.awas('Anda tidak memiliki izin untuk ini.'); return; }
    var d = o.data || {}, ubah = !!o.id;
    var rec = Laci.buka({ judul: ubah ? 'Ubah rencana perawatan' : 'Rencana perawatan (PMS)', lebar: 'lebar', laci: true,
      isi: '<form novalidate>' + Form.html([
        ubah ? { k: 'x', t: 'html', html: '<div class="fld"><label>Kapal</label><div class="tebal">' + esc(Sesi.namaKapal(d.kapal_id)) + '</div></div>' } : { k: 'kapal_id', l: 'Kapal', t: 'pilih', w: 1, o: opsiKapal(), def: F2.kapalDef(o.kapal_id) },
        { k: 'peralatan', l: 'Peralatan / sistem', w: 1, p: 'mis. Generator 1' }, { k: 'pekerjaan', l: 'Pekerjaan', t: 'panjang', w: 1, penuh: 1, p: 'mis. Ganti oli & filter' },
        { k: 'tgl_rencana', l: 'Tanggal rencana', t: 'tanggal', w: 1 }, { k: 'interval', l: 'Interval (bulan)', p: 'mis. 3', b: 'Isi angka bulan agar rencana berikutnya dibuat otomatis setelah selesai.' },
        { k: 'pic', l: 'PIC' }, ubah ? { k: 'status', l: 'Status', t: 'pilih', kosong: false, o: [['RENCANA', 'Rencana'], ['TUNDA', 'Ditunda'], ['BATAL', 'Batal']] } : null,
        { k: 'catatan', l: 'Catatan', t: 'panjang' }].filter(Boolean), d) + '</form>',
      kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
      aksi: { simpan: function (btn) { var f = $('form', rec.el); if (!Form.cekWajib(f)) return; var x = Form.baca(f); delete x.x; if (ubah) x.kapal_id = d.kapal_id; F2.tulis(btn, 'pwt.simpanRencana', { id: o.id || '', data: x }, 'Rencana perawatan tersimpan.', f).catch(function () { }); } } });
  },
  /** o: { rencana (obj), kapal_id } */
  formKegiatan: function (o) {
    o = o || {};
    if (!Sesi.boleh('PERAWATAN', 'tambah')) { Toast.awas('Anda tidak memiliki izin untuk ini.'); return; }
    var rc = o.rencana;
    var rec = Laci.buka({ judul: 'Catat kegiatan perawatan', lebar: 'lebar', laci: true,
      isi: (rc ? '<div class="kotak kotak-info mb">' + ikon('calendar-clock') + '<div>Pelaksanaan rencana <b>' + esc(rc.peralatan) + '</b>: ' + esc(rc.pekerjaan) + ' (' + tgl(rc.tgl_rencana) + ').' + (parseInt(rc.interval, 10) > 0 ? ' Rencana berikutnya dibuat otomatis ' + parseInt(rc.interval, 10) + ' bulan setelah tanggal selesai.' : '') + '</div></div>' : '') +
        '<form novalidate>' + Form.html([
          rc ? { k: 'x', t: 'html', html: '<div class="fld"><label>Kapal</label><div class="tebal">' + esc(Sesi.namaKapal(rc.kapal_id)) + '</div></div>' } : { k: 'kapal_id', l: 'Kapal', t: 'pilih', w: 1, o: opsiKapal(), def: F2.kapalDef(o.kapal_id) },
          { k: 'jenis', l: 'Jenis', t: 'pilih', kosong: false, def: 'RUTIN', o: [['RUTIN', 'Perawatan rutin'], ['SERVIS', 'Servis'], ['OVERHAUL', 'Overhaul'], ['PENGGANTIAN', 'Penggantian suku cadang'], ['LAINNYA', 'Lainnya']] },
          { k: 'peralatan', l: 'Peralatan / sistem', def: rc ? rc.peralatan : '' }, { k: 'uraian', l: 'Pekerjaan yang dilakukan', t: 'panjang', w: 1, penuh: 1, def: rc ? rc.pekerjaan : '' },
          { k: 'tgl_selesai', l: 'Tanggal selesai', t: 'tanggal', w: 1, def: hariIni(), atr: ' max="' + hariIni() + '"' }, { k: 'jam_kerja_mesin', l: 'Jam kerja mesin (RH)', t: 'angka' },
          { k: 'suku_cadang', l: 'Suku cadang dipakai', t: 'panjang' }, { k: 'hasil', l: 'Hasil / kondisi sesudah', t: 'panjang' }, { k: 'oleh', l: 'Dikerjakan oleh', def: Sesi.boot.me.nama },
          { k: 'berkas_id', l: 'Foto / laporan', t: 'berkas', modul: 'PERAWATAN', kapal: rc ? rc.kapal_id : (o.kapal_id || '') }]) + '</form>',
      kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
      aksi: { simpan: function (btn) {
        var f = $('form', rec.el); if (!Form.cekWajib(f)) return; var x = Form.baca(f); delete x.x; if (rc) { x.rencana_id = rc.rencana_id; x.kapal_id = rc.kapal_id; }
        F2.tulis(btn, 'pwt.simpanKegiatan', { data: x }, function (r) { return 'Kegiatan perawatan dicatat.' + (r.rencana_berikut ? ' Rencana berikutnya dibuat (' + r.rencana_berikut + ').' : ''); }, f).catch(function () { });
      } } });
    Berkas.pasang(rec.el); F2.aturKapalBerkas(rec);
  },
  menuRencana: function (el, r, boleh) {
    var it = [];
    if (r.status !== 'SELESAI' && boleh.tambah) it.push({ t: 'Catat pelaksanaan', ikon: 'circle-check', fn: function () { Perawatan.formKegiatan({ rencana: r }); } });
    if (r.status !== 'SELESAI' && boleh.ubah) it.push({ t: 'Ubah / tunda rencana', ikon: 'pencil', fn: function () { Perawatan.formRencana({ id: r.rencana_id, data: r }); } });
    if (r.kegiatan_id) it.push({ t: 'Selesai lewat ' + r.kegiatan_id, ikon: 'info', fn: function () { } });
    if (!it.length) return;
    menuTarik(el, it);
  },
  kolomPerbaikan: function (tanpaKapal) {
    return [
      { k: 'uraian_kerusakan', l: 'Kerusakan', f: function (r) { return '<span class="sel-utama">' + esc(r.uraian_kerusakan) + '</span><span class="sub">' + esc([r.perbaikan_id, r.peralatan].filter(Boolean).join(' · ')) + '</span>'; } },
      tanpaKapal ? null : { k: 'nama_kapal', l: 'Kapal', f: function (r) { return esc(namaKapalPendek(r.nama_kapal)); } },
      { k: 'lokasi', l: 'Di', f: function (r) { return esc(LABEL.lokasi_prb[r.lokasi] || r.lokasi || ''); } },
      { k: 'temuan_id', l: 'Temuan', f: function (r) { return F2.temuanLink(r.temuan_id, r.temuan_klasifikasi); } },
      { k: 'tgl_diajukan', l: 'Diajukan', f: function (r) { return '<span class="nowrap">' + tgl(r.tgl_diajukan) + '</span>' + (r.umur != null ? '<span class="sub">' + r.umur + ' hari</span>' : ''); } },
      { k: 'status', l: 'Status', f: function (r) { return pil('perbaikan', r.status); } }
    ].filter(Boolean);
  },
  kolomRencana: function (tanpaKapal) {
    return [
      { k: 'peralatan', l: 'Peralatan', f: function (r) { return '<span class="sel-utama">' + esc(r.peralatan) + '</span><span class="sub">' + esc(r.pekerjaan) + '</span>'; } },
      tanpaKapal ? null : { k: 'nama_kapal', l: 'Kapal', f: function (r) { return esc(namaKapalPendek(r.nama_kapal)); } },
      { k: 'tgl_rencana', l: 'Rencana', nilai: function (r) { return r.tgl_rencana; }, f: function (r) { return '<span class="nowrap">' + tgl(r.tgl_rencana) + '</span>' + (r.status === 'RENCANA' ? F2.sisa(r.sisa) : ''); } },
      { k: 'interval', l: 'Interval', f: function (r) { return r.interval ? esc(r.interval) + (/^\d+$/.test(r.interval) ? ' bln' : '') : '–'; } },
      { k: 'pic', l: 'PIC' },
      { k: 'status', l: 'Status', f: function (r) { return r.terlambat ? '<span class="pil p-tidak">Terlambat</span>' : pil('rencana', r.status); } }
    ].filter(Boolean);
  },
  kolomKegiatan: function (tanpaKapal) {
    var J = { RUTIN: 'Rutin', SERVIS: 'Servis', OVERHAUL: 'Overhaul', PENGGANTIAN: 'Penggantian', LAINNYA: 'Lainnya' };
    return [
      { k: 'tgl_selesai', l: 'Tanggal', f: function (r) { return '<span class="nowrap">' + tgl(r.tgl_selesai) + '</span>'; } },
      tanpaKapal ? null : { k: 'nama_kapal', l: 'Kapal', f: function (r) { return esc(namaKapalPendek(r.nama_kapal)); } },
      { k: 'peralatan', l: 'Pekerjaan', f: function (r) { return '<span class="sel-utama">' + esc(r.peralatan || '–') + '</span><span class="sub potong-2">' + esc(r.uraian) + '</span>'; } },
      { k: 'jenis', l: 'Jenis', f: function (r) { return '<span class="lencana">' + esc(J[r.jenis] || r.jenis) + '</span>'; } },
      { k: 'jam_kerja_mesin', l: 'RH', kls: 'angka' }, { k: 'oleh', l: 'Oleh' }
    ].filter(Boolean);
  },
  detailKegiatan: function (r) {
    var bk = String(r.berkas_id || '').split(',').filter(Boolean);
    var rec = Laci.buka({ judul: 'Kegiatan ' + r.kegiatan_id, laci: true, isi: '<div class="dl mb">' + [['Kapal', esc(r.nama_kapal)], ['Tanggal', tgl(r.tgl_selesai)], ['Peralatan', esc(r.peralatan || '–')], ['Jenis', esc(r.jenis)], ['Jam kerja mesin', esc(r.jam_kerja_mesin || '–')], ['Oleh', esc(r.oleh || '–')], ['Rencana', esc(r.rencana_id || '–')]]
      .map(function (x) { return '<div><dt>' + x[0] + '</dt><dd>' + x[1] + '</dd></div>'; }).join('') + '</div>' +
      [['Pekerjaan', r.uraian], ['Suku cadang', r.suku_cadang], ['Hasil', r.hasil]].filter(function (x) { return x[1]; }).map(function (x) { return '<div class="fld mb"><label>' + x[0] + '</label><p style="margin:0;white-space:pre-wrap">' + esc(x[1]) + '</p></div>'; }).join('') +
      (bk.length ? '<div class="foto-item">' + bk.map(function (f, n) { return '<a href="#" class="bk" data-lihat-berkas="' + esc(f) + '">' + ikon('file-text', 'ik-s') + 'Lampiran ' + (n + 1) + '</a>'; }).join('') + '</div>' : '') });
    Berkas.pasang(rec.el);
  }
};

Router.daftar('perawatan', {
  judul: 'Perawatan & Perbaikan', kerangka: 'tabel',
  muat: function (q) { return ((q || {}).seg || 'perbaikan') === 'perbaikan' ? [['prb.list', {}]] : [['pwt.list', {}]]; },
  render: function (ctx) {
    var q = ctx.q, seg = q.seg || 'perbaikan', m = this.muat(q)[0];
    bukaDariQ(ctx, 'buka', function (id) { Q('prb.list', {}).then(function (d) { var r = d.rows.filter(function (x) { return x.perbaikan_id === id; })[0]; if (r) Perawatan.detailPerbaikan(r, d.boleh); }); });
    return Q(m[0], m[1]).then(function (d) {
      if (ctx.basi()) return;
      var boleh = d.boleh || {}, dk = function (r) { return !q.kapal_id || r.kapal_id === q.kapal_id; };
      var h = '<div class="kepala-hal"><div><h1>Perawatan & Perbaikan</h1><p>Perbaikan kerusakan (terhubung ke temuan), rencana perawatan berkala (PMS), dan riwayat kegiatan perawatan.</p></div><div class="baris bungkus">' +
        '<button class="tbl" data-aksi="ekspor">' + ikon('download') + 'Ekspor</button>' +
        (boleh.tambah ? '<button class="tbl tbl-utama" data-aksi="tambah">' + ikon('plus') + (seg === 'perbaikan' ? 'Catat Perbaikan' : seg === 'rencana' ? 'Rencana Perawatan' : 'Catat Kegiatan') + '</button>' : '') + '</div></div>' +
        F2.segmen(ctx, seg, [['perbaikan', 'Perbaikan', 'wrench'], ['rencana', 'Rencana (PMS)', 'calendar-clock'], ['kegiatan', 'Riwayat kegiatan', 'history']]);
      var rows, saring, kolom, klik, judulEks, kepalaEks, barisEks, t = function () { return (q.q || '').toLowerCase(); };
      if (seg === 'perbaikan') {
        rows = d.rows; var jalan = rows.filter(function (r) { return dk(r) && ['SELESAI', 'DIBATALKAN'].indexOf(r.status) < 0; });
        var s30 = hitung(rows, function (r) { return dk(r) && r.status === 'SELESAI' && r.tgl_selesai && selisihHari(r.tgl_selesai, hariIni()) <= 30; });
        h += '<div class="grid g4 kpi-grid mb">' + F2.kpi(jalan.length, 'Berjalan', '', 'kpi', 'jalan', q.k === 'jalan') + F2.kpi(hitung(jalan, function (r) { return r.status === 'MENUNGGU_SUKU_CADANG'; }), 'Menunggu suku cadang', 'syarat', 'kpi', 'sc', q.k === 'sc') +
          F2.kpi(hitung(jalan, function (r) { return r.umur > 30; }), 'Berjalan > 30 hari', 'tidak', 'kpi', 'lama', q.k === 'lama') + F2.kpi(s30, 'Selesai 30 hari', 'laik') + '</div>' +
          '<div class="kartu filter-bar mb">' + F2.filterKapal(q) + pilihFilter('status', 'Status', opsiLabel('perbaikan'), q.status) + pilihFilter('lokasi', 'Dikerjakan di', opsiLabel('lokasi_prb'), q.lokasi) + cariFilter(q.q, 'Cari kerusakan / peralatan / ID') + '</div><div class="kartu" data-tabel></div>';
        saring = function () { return rows.filter(function (r) {
          if (!dk(r)) return false; if (q.status && r.status !== q.status) return false; if (q.lokasi && r.lokasi !== q.lokasi) return false;
          var j = ['SELESAI', 'DIBATALKAN'].indexOf(r.status) < 0;
          if (q.k === 'jalan' && !j) return false; if (q.k === 'sc' && r.status !== 'MENUNGGU_SUKU_CADANG') return false; if (q.k === 'lama' && !(j && r.umur > 30)) return false;
          return !t() || (r.uraian_kerusakan + ' ' + r.peralatan + ' ' + r.perbaikan_id + ' ' + r.temuan_id + ' ' + r.nama_kapal).toLowerCase().indexOf(t()) >= 0; }); };
        kolom = Perawatan.kolomPerbaikan(); klik = function (r) { Perawatan.detailPerbaikan(r, boleh); };
        judulEks = 'Perbaikan & Kerusakan'; kepalaEks = ['ID', 'Kapal', 'Peralatan', 'Kerusakan', 'Lokasi', 'Pelaksana', 'Temuan', 'Diajukan', 'Selesai', 'Lama (hari)', 'Biaya', 'Status', 'Hasil'];
        barisEks = function (r) { return [r.perbaikan_id, r.nama_kapal, r.peralatan, r.uraian_kerusakan, LABEL.lokasi_prb[r.lokasi] || r.lokasi, r.pelaksana, r.temuan_id, r.tgl_diajukan, r.tgl_selesai, r.umur, r.biaya, LABEL.perbaikan[r.status], r.hasil]; };
      } else if (seg === 'rencana') {
        rows = d.rencana; var rr = rows.filter(function (r) { return dk(r) && r.status === 'RENCANA'; });
        h += '<div class="grid g4 kpi-grid mb">' + F2.kpi(hitung(rr, function (r) { return r.terlambat; }), 'Terlambat', 'tidak', 'kpi', 'terlambat', q.k === 'terlambat') +
          F2.kpi(hitung(rr, function (r) { return !r.terlambat && r.sisa != null && r.sisa <= 30; }), '30 hari ke depan', 'syarat', 'kpi', 'segera', q.k === 'segera') + F2.kpi(rr.length, 'Rencana aktif', '') +
          F2.kpi(hitung(d.kegiatan, function (r) { return dk(r) && r.tgl_selesai && selisihHari(r.tgl_selesai, hariIni()) <= 30; }), 'Kegiatan 30 hari', 'laik') + '</div>' +
          '<div class="kartu filter-bar mb">' + F2.filterKapal(q) + pilihFilter('status', 'Status', opsiLabel('rencana').filter(function (x) { return x[0] !== 'BATAL'; }), q.status) + cariFilter(q.q, 'Cari peralatan / pekerjaan') + '</div><div class="kartu" data-tabel></div>';
        saring = function () { return rows.filter(function (r) {
          if (!dk(r)) return false; if (q.status && r.status !== q.status) return false; if (!q.status && !q.k && r.status === 'SELESAI') return false;
          if (q.k === 'terlambat' && !r.terlambat) return false; if (q.k === 'segera' && !(r.status === 'RENCANA' && !r.terlambat && r.sisa != null && r.sisa <= 30)) return false;
          return !t() || (r.peralatan + ' ' + r.pekerjaan + ' ' + r.nama_kapal).toLowerCase().indexOf(t()) >= 0; }); };
        kolom = Perawatan.kolomRencana(); klik = function (r, e) { Perawatan.menuRencana(e.target.closest('tr'), r, boleh); };
        judulEks = 'Rencana Perawatan'; kepalaEks = ['ID', 'Kapal', 'Peralatan', 'Pekerjaan', 'Tanggal rencana', 'Interval', 'PIC', 'Status'];
        barisEks = function (r) { return [r.rencana_id, r.nama_kapal, r.peralatan, r.pekerjaan, r.tgl_rencana, r.interval, r.pic, r.terlambat ? 'Terlambat' : LABEL.rencana[r.status]]; };
      } else {
        rows = d.kegiatan;
        h += '<div class="kartu filter-bar mb">' + F2.filterKapal(q) + cariFilter(q.q, 'Cari peralatan / pekerjaan / suku cadang') + '</div><div class="kartu" data-tabel></div>';
        saring = function () { return rows.filter(function (r) { return dk(r) && (!t() || (r.peralatan + ' ' + r.uraian + ' ' + r.suku_cadang + ' ' + r.nama_kapal).toLowerCase().indexOf(t()) >= 0); }); };
        kolom = Perawatan.kolomKegiatan(); klik = Perawatan.detailKegiatan;
        judulEks = 'Riwayat Kegiatan Perawatan'; kepalaEks = ['Tanggal', 'Kapal', 'Peralatan', 'Pekerjaan', 'Jenis', 'RH', 'Suku cadang', 'Hasil', 'Oleh'];
        barisEks = function (r) { return [r.tgl_selesai, r.nama_kapal, r.peralatan, r.uraian, r.jenis, r.jam_kerja_mesin, r.suku_cadang, r.hasil, r.oleh]; };
      }
      ctx.el.innerHTML = h;
      var tabel = Tabel.pasang($('[data-tabel]', ctx.el), { id: 'pwt_' + seg, rows: saring(), kolom: kolom, klik: klik,
        kosong: Kosong.html(seg === 'perbaikan' ? 'wrench' : 'calendar-clock', 'Belum ada data', seg === 'perbaikan' ? 'Perbaikan dapat dibuat langsung dari detail temuan (tombol Buat perbaikan) atau dari tombol di atas.' : 'Ubah filter atau tambahkan data baru.') });
      var ubahQ = function (p) { gantiQ(ctx, Object.assign({}, q, p)); q = ctx.q; tabel.set(saring()); };
      ctx.aksi.saring = function (el) { var p = {}; p[el.name] = el.value; ubahQ(p); };
      ctx.aksi.cari = debounce(function (el) { ubahQ({ q: el.value }); }, 160);
      ctx.aksi.kpi = function (el) { var v = el.getAttribute('data-v'); gantiQ(ctx, Object.assign({}, q, { k: q.k === v ? '' : v })); ctx.muatUlang(); };
      ctx.aksi.tambah = function () { if (seg === 'perbaikan') Perawatan.formPerbaikan({ kapal_id: q.kapal_id }); else if (seg === 'rencana') Perawatan.formRencana({ kapal_id: q.kapal_id }); else Perawatan.formKegiatan({ kapal_id: q.kapal_id }); };
      ctx.aksi.ekspor = function (el) { Ekspor.menu(el, function () { var rs = saring(); if (seg === 'publikasi') return Inventaris.dokPublikasi(rs, q); return { judul: judulEks, lanskap: true, nama: judulEks.replace(/\W+/g, '_') + '_' + hariIni(), meta: [['Tanggal', tgl(hariIni(), true)], ['Jumlah', rs.length]], bagian: [{ judul: judulEks, tabel: { kepala: kepalaEks, baris: rs.map(barisEks) } }] }; }, { modul: 'PERAWATAN' }); };
    });
  }
});

/* =====================================================================
 * DOCKING & SEA TRIAL
 * ===================================================================== */
var Docking = {
  href: function (id) { return '#/docking/' + encodeURIComponent(id); },
  /** v2.15: ringkasan sinkron otomatis ke Data Kapal & temuan (dari jawaban dck.simpan / dck.status). */
  teksSinkron: function (r) {
    r = r || {}; var k = r.kapal || {}, u = [];
    if (k.tgl_docking_berikut !== undefined) u.push('Docking Berikut ' + (k.tgl_docking_berikut ? tgl(k.tgl_docking_berikut) : 'dikosongkan'));
    if (k.tgl_docking_terakhir !== undefined) u.push('Docking Terakhir ' + tgl(k.tgl_docking_terakhir));
    if (k.tgl_special_survey_terakhir !== undefined) u.push('Special Survey Terakhir ' + tgl(k.tgl_special_survey_terakhir));
    var t = u.length ? ' Data Kapal diperbarui: ' + u.join(', ') + '.' : '';
    if (r.temuan_disesuaikan) t += ' Batas waktu ' + r.temuan_disesuaikan + ' temuan ikut tanggal docking.';
    if (r.temuan_dilepas) t += ' ' + r.temuan_dilepas + ' temuan dilepas dari docking ini dan tetap berstatus usulan docking.';
    return t;
  },
  form: function (o) {
    o = o || {};
    if (!Sesi.boleh('DOCKING', o.id ? 'ubah' : 'tambah')) { Toast.awas('Anda tidak memiliki izin untuk ini.'); return; }
    var d = o.data || {}, ubah = !!o.id;
    var fields = [
      ubah ? { k: 'x', t: 'html', html: '<div class="fld"><label>Kapal</label><div class="tebal">' + esc(Sesi.namaKapal(d.kapal_id)) + '</div></div>' } : { k: 'kapal_id', l: 'Kapal', t: 'pilih', w: 1, o: opsiKapal(), def: F2.kapalDef(o.kapal_id), atr: ' data-ubah="kapal"' },
      { k: 'jenis', l: 'Jenis docking', t: 'pilih', w: 1, o: opsiLabel('jenis_dck'), def: 'ANNUAL' }, { k: 'galangan', l: 'Galangan', w: 1 },
      { k: 'nomor_kontrak', l: 'Nomor kontrak / SPK' }, { k: 'nilai_kontrak', l: 'Nilai kontrak (Rp)', t: 'angka' },
      { k: 'tgl_rencana_naik', l: 'Rencana naik dok', t: 'tanggal', w: !ubah }, { k: 'target_hari', l: 'Target lama docking (hari)', t: 'angka', b: 'Dipakai Rekap Mercusuar: On Target / Below Target.' }];
    if (ubah) fields = fields.concat([{ k: 'tgl_naik_dok', l: 'Naik dok', t: 'tanggal' }, { k: 'tgl_turun_dok', l: 'Turun dok', t: 'tanggal' }, { k: 'tgl_sea_trial', l: 'Sea trial', t: 'tanggal' },
      { k: 'tgl_serah_terima', l: 'Serah terima', t: 'tanggal' }, { k: 'tgl_akhir_pemeliharaan', l: 'Akhir masa pemeliharaan', t: 'tanggal' }]);
    fields.push({ k: 'catatan', l: 'Catatan', t: 'panjang' }, { k: 'berkas_id', l: 'Kontrak / repair list', t: 'berkas', modul: 'DOCKING', kapal: d.kapal_id || o.kapal_id || '' });
    if (!ubah) fields.push({ k: 'tm', t: 'html', penuh: 1, html: '<div class="fld penuh"><label>Temuan terbuka yang dikerjakan saat docking</label><div data-temuan class="kolom kecil redup">Pilih kapal untuk melihat temuan terbuka.</div><span class="bantu">Temuan yang dipilih menjadi daftar pekerjaan docking dan status temuannya ikut berjalan (tidak perlu dicatat ulang).</span></div>' });
    var rec = Laci.buka({ judul: ubah ? 'Ubah data docking' : 'Rencana docking', lebar: 'lebar', laci: true, atas: ubah ? '<span class="redup kecil">' + esc(o.id) + '</span>' : '',
      isi: '<form novalidate>' + Form.html(fields, d) + '</form>',
      kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
      aksi: {
        kapal: function () { muatTemuan(); },
        simpan: function (btn) {
          var f = $('form', rec.el); if (!Form.cekWajib(f)) return; var x = Form.baca(f), dari = [];
          Object.keys(x).forEach(function (k) { if (k.indexOf('tm_') === 0) { if (x[k] === 'YA') dari.push(k.slice(3)); delete x[k]; } }); delete x.x;
          if (ubah) x.kapal_id = d.kapal_id;
          sibuk(btn, T('dck.simpan', { id: o.id || '', data: x, dari_temuan: dari }, { sesudah: sesudahPlus([]) })).then(function (r) {
            Laci.tutupSemua(); Toast.ok((ubah ? 'Data docking tersimpan.' : 'Rencana docking dibuat' + (dari.length ? ' dengan ' + dari.length + ' pekerjaan dari temuan.' : '.')) + Docking.teksSinkron(r));
            if (!ubah) location.hash = Docking.href(r.id); else segarkanHalaman();
          }).catch(function (er) { if (er.code === 'CONFLICT' && er.fields && er.fields.id) { Toast.awas(er.message); return; } if (!Form.galat(f, er)) Toast.galat(er); });
        }
      } });
    var muatTemuan = function () {
      var w = $('[data-temuan]', rec.el), kid = $('[name=kapal_id]', rec.el); if (!w || !kid) return;
      if (!kid.value) { w.innerHTML = 'Pilih kapal untuk melihat temuan terbuka.'; return; }
      if (!Sesi.boleh('TEMUAN')) { w.innerHTML = 'Anda tidak memiliki akses ke temuan.'; return; }
      w.innerHTML = 'Memuat temuan…';
      Q('temuan.list', {}).then(function (tl) {
        var rs = tl.rows.filter(function (t) { return t.kapal_id === kid.value && t.terbuka; })
          .sort(function (a, b) { return (b.usulan_docking === 'YA') - (a.usulan_docking === 'YA'); });
        var nUsul = hitung(rs, function (t) { return t.usulan_docking === 'YA'; });
        w.classList.remove('redup');
        // v2.9: temuan yang sudah diusulkan sebagai pekerjaan docking tampil paling atas dan langsung tercentang
        w.innerHTML = rs.length ? (nUsul ? '<div class="kecil mb-s"><span class="lencana lencana-dock">Usulan docking</span> ' + nUsul + ' temuan sudah diusulkan untuk docking dan sudah dipilih.</div>' : '') +
          rs.map(function (t) { var u = t.usulan_docking === 'YA'; return '<label class="cek"><input type="checkbox" name="tm_' + esc(t.temuan_id) + '"' + (u ? ' checked' : '') + '> ' + klas(t.klasifikasi) + ' ' + esc(u && t.usulan_docking_uraian ? t.usulan_docking_uraian : t.uraian) + ' <span class="redup">(' + esc(t.temuan_id) + ')</span>' + (u ? ' <span class="lencana lencana-dock">Usulan docking</span>' : '') + '</label>'; }).join('') : '<span class="redup">Tidak ada temuan terbuka untuk kapal ini.</span>';
      }).catch(function () { w.innerHTML = 'Gagal memuat temuan.'; });
    };
    Berkas.pasang(rec.el); F2.aturKapalBerkas(rec); muatTemuan();
  },
  status: function (dk, status) {
    var tglK = { NAIK_DOK: 'Tanggal naik dok', TURUN_DOK: 'Tanggal turun dok', SEA_TRIAL: 'Tanggal sea trial', SERAH_TERIMA: 'Tanggal serah terima' }[status];
    var info = status === 'NAIK_DOK' ? 'Status operasi kapal otomatis menjadi Docking.' : (status === 'SERAH_TERIMA' || status === 'SELESAI') ? 'Status operasi kapal otomatis kembali Beroperasi bila masih Docking.' : '';
    var rec = Laci.buka({ judul: status === 'BATAL' ? 'Batalkan docking' : 'Ubah status: ' + LABEL.docking[status], atas: '<span class="redup kecil">' + esc(dk.docking_id + ' · ' + dk.nama_kapal) + '</span>',
      isi: (info ? '<div class="kotak kotak-info mb">' + ikon('info') + '<div>' + info + '</div></div>' : '') + '<form novalidate>' + Form.html([
        tglK || status === 'SELESAI' || status === 'PEMELIHARAAN' ? { k: 'tanggal', l: tglK || 'Tanggal', t: 'tanggal', w: 1, def: hariIni(), atr: ' max="' + hariIni() + '"' } : null,
        status === 'PEMELIHARAAN' ? { k: 'tgl_akhir_pemeliharaan', l: 'Akhir masa pemeliharaan (garansi)', t: 'tanggal', def: tambahHari(hariIni(), 180) } : null,
        { k: 'catatan', l: status === 'BATAL' ? 'Alasan pembatalan' : 'Catatan', t: 'panjang', w: status === 'BATAL' ? 1 : 0, penuh: 1 }].filter(Boolean)) + '</form>',
      kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl ' + (status === 'BATAL' ? 'tbl-bahaya' : 'tbl-utama') + '" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
      aksi: { simpan: function (btn) {
        var f = $('form', rec.el); if (!Form.cekWajib(f)) return; var x = Form.baca(f); x.id = dk.docking_id; x.status = status;
        F2.tulis(btn, 'dck.status', x, function (r) { return 'Status docking: ' + LABEL.docking[status] + '.' + (r.status_kapal ? ' Status kapal: ' + (LABEL.operasi[r.status_kapal] || r.status_kapal) + '.' : '') + Docking.teksSinkron(r); }, f).then(function () { Q('auth.boot', {}, { paksa: true }).then(function (b) { Sesi.terapkanBoot(b); }).catch(function () { }); }).catch(function () { });
      } } });
  },
  formPekerjaan: function (dk, d, meta) {
    d = d || {}; var ubah = !!d.pekerjaan_id;
    var rec = Laci.buka({ judul: ubah ? 'Perbarui pekerjaan' : 'Tambah pekerjaan docking', lebar: 'lebar', atas: '<span class="redup kecil">' + esc(dk.docking_id) + '</span>',
      isi: (d.temuan_id ? '<div class="kotak kotak-info mb">' + ikon('triangle-alert') + '<div>Terhubung ke temuan <b>' + esc(d.temuan_id) + '</b>. Saat pekerjaan selesai, temuan diajukan untuk verifikasi (lampirkan bukti).</div></div>' : '') +
        '<form novalidate>' + Form.html([
          { k: 'kategori', l: 'Kategori', t: 'pilih', kosong: false, def: 'LAINNYA', o: Object.keys(meta.kategori).map(function (k) { return [k, meta.kategori[k]]; }) },
          { k: 'tambahan', l: '', t: 'cek', teks: 'Pekerjaan tambahan (di luar repair list awal)' },
          { k: 'uraian', l: 'Uraian pekerjaan', t: 'panjang', w: !d.temuan_id, penuh: 1 },
          ubah ? { k: 'progres_persen', l: 'Progres (%)', t: 'angka', atr: ' min="0" max="100"' } : null,
          ubah ? { k: 'status', l: 'Status', t: 'pilih', kosong: false, o: Object.keys(meta.status_pekerjaan).map(function (k) { return [k, meta.status_pekerjaan[k]]; }) } : null,
          { k: 'catatan', l: 'Catatan', t: 'panjang' },
          ubah && d.temuan_id ? { k: 'berkas', l: 'Bukti selesai', t: 'berkas', modul: 'DOCKING', kapal: dk.kapal_id, banyak: 1 } : null].filter(Boolean), d) + '</form>',
      kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
      aksi: { simpan: function (btn) {
        var f = $('form', rec.el); if (!Form.cekWajib(f)) return; var x = Form.baca(f), bk = x.berkas ? x.berkas.split(',') : []; delete x.berkas;
        F2.tulis(btn, 'dck.pekerjaan', { docking_id: dk.docking_id, id: d.pekerjaan_id || '', data: x, berkas: bk }, function (r) { return 'Pekerjaan tersimpan. Progres docking ' + (r.progres == null ? 0 : r.progres) + '%.'; }, f).catch(function () { });
      } } });
    Berkas.pasang(rec.el);
  },
  dariTemuan: function (dk, d) {
    var sudah = {}; d.pekerjaan.forEach(function (p) { if (p.temuan_id) sudah[p.temuan_id] = 1; });
    var rs = d.temuan_terbuka.filter(function (t) { return !sudah[t.temuan_id]; });
    if (!rs.length) { Toast.info('Semua temuan terbuka kapal ini sudah masuk daftar pekerjaan.'); return; }
    var rec = Laci.buka({ judul: 'Tambah pekerjaan dari temuan', lebar: 'lebar',
      isi: '<p class="redup kecil">Temuan terbuka ' + esc(dk.nama_kapal) + ' yang belum masuk daftar pekerjaan. Temuan berlabel <span class="lencana lencana-dock">Usulan docking</span> sudah diusulkan dari menu Temuan dan langsung tercentang.</p><div class="kolom">' + rs.map(function (t) { return '<label class="cek"><input type="checkbox" value="' + esc(t.temuan_id) + '"' + (t.usulan_docking ? ' checked' : '') + '> ' + klas(t.klasifikasi) + ' ' + esc(t.usulan_docking && t.usulan_uraian ? t.usulan_uraian : (t.komponen ? t.komponen + ': ' : '') + t.uraian) + ' <span class="redup">(' + esc(t.temuan_id) + ')</span>' + (t.usulan_docking ? ' <span class="lencana lencana-dock">Usulan docking' + (t.usulan_kategori && LABEL.kategori_pkd && LABEL.kategori_pkd[t.usulan_kategori] ? ' · ' + esc(LABEL.kategori_pkd[t.usulan_kategori]) : '') + '</span>' : '') + '</label>'; }).join('') + '</div>',
      kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('plus') + 'Tambahkan</button>',
      aksi: { simpan: function (btn) {
        var pilih = $$('input:checked', rec.el).map(function (i) { return i.value; }); if (!pilih.length) { Toast.awas('Pilih minimal satu temuan.'); return; }
        var jalan = pilih.reduce(function (pr, id) { return pr.then(function () { return T('dck.pekerjaan', { docking_id: dk.docking_id, data: { temuan_id: id } }); }); }, Promise.resolve());
        sibuk(btn, jalan).then(function () { Laci.tutupSemua(); Data.hapusSemua(); segarkanHalaman(); Toast.ok(pilih.length + ' temuan ditambahkan ke pekerjaan docking.'); }).catch(Toast.galat.bind(Toast));
      } } });
  },
  seaTrial: function (dk, meta) {
    var baris = function (i) {
      return '<div class="kartu kartu-isi mb" data-st="' + i + '"><div class="form">' +
        '<div class="fld"><label>Item uji <span class="wajib">*</span></label><input name="item_uji" placeholder="mis. Kecepatan penuh, uji kemudi, uji jangkar"></div>' +
        '<div class="fld"><label>Hasil</label><select name="hasil">' + Object.keys(meta.hasil_st).map(function (k) { return '<option value="' + k + '">' + esc(meta.hasil_st[k]) + '</option>'; }).join('') + '</select></div>' +
        '<div class="fld penuh"><label>Rekomendasi (bila ada)</label><textarea name="rekomendasi" placeholder="Kosongkan bila tidak ada catatan"></textarea></div>' +
        '<div class="fld"><label class="cek"><input type="checkbox" name="jadikan_temuan" checked> Catat rekomendasi sebagai temuan (SEA_TRIAL)</label></div>' +
        '<div class="fld"><label>Klasifikasi temuan</label><select name="klasifikasi"><option value="">Otomatis (Gagal → Major, lainnya Minor)</option>' + opsiLabel('klasifikasi').map(function (o) { return '<option value="' + o[0] + '">' + esc(o[1]) + '</option>'; }).join('') + '</select></div>' +
        '<div class="fld penuh"><label>Catatan</label><input name="catatan"></div></div></div>';
    };
    var n = 1;
    var rec = Laci.buka({ judul: 'Hasil sea trial', lebar: 'sangat-lebar', laci: true, atas: '<span class="redup kecil">' + esc(dk.docking_id + ' · ' + dk.nama_kapal) + '</span>',
      isi: '<div class="kotak kotak-info mb">' + ikon('info') + '<div>Rekomendasi yang dicatat sebagai temuan masuk register temuan bersama. Bila masalah yang sama sudah tercatat, sistem menambah kejadian pada temuan yang ada (tidak membuat temuan ganda).</div></div>' +
        '<div class="fld mb" style="max-width:240px"><label>Tanggal sea trial</label><input type="date" name="tanggal" value="' + hariIni() + '" max="' + hariIni() + '"></div><div data-daftar-st>' + baris(0) + '</div>' +
        '<button class="tbl tbl-kecil" data-aksi="tambahBaris">' + ikon('plus', 'ik-s') + 'Tambah item uji</button>',
      kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan hasil</button>',
      aksi: {
        tambahBaris: function () { $('[data-daftar-st]', rec.el).insertAdjacentHTML('beforeend', baris(n++)); },
        simpan: function (btn) {
          var item = $$('[data-st]', rec.el).map(function (b) { return { item_uji: $('[name=item_uji]', b).value.trim(), hasil: $('[name=hasil]', b).value, rekomendasi: $('[name=rekomendasi]', b).value.trim(), jadikan_temuan: $('[name=jadikan_temuan]', b).checked, klasifikasi: $('[name=klasifikasi]', b).value, catatan: $('[name=catatan]', b).value.trim() }; })
            .filter(function (x) { return x.item_uji; });
          if (!item.length) { Toast.awas('Isi minimal satu item uji.'); return; }
          F2.tulis(btn, 'st.simpan', { docking_id: dk.docking_id, tanggal: $('[name=tanggal]', rec.el).value, item: item }, function (r) { var t = r.rows.filter(function (x) { return x.temuan_id; }).length; return item.length + ' item sea trial dicatat' + (t ? ', ' + t + ' rekomendasi tercatat di register temuan.' : '.'); }).catch(function () { });
        }
      } });
  },
  tutupRekomendasi: function (s) {
    var rec = Laci.buka({ judul: 'Tutup rekomendasi sea trial', lebar: 'lebar', atas: '<span class="redup kecil">' + esc(s.sea_trial_id) + '</span>',
      isi: '<p><b>' + esc(s.item_uji) + '</b>: ' + esc(s.rekomendasi) + '</p>' + (s.temuan_id ? '<div class="kotak kotak-info mb">' + ikon('info') + '<div>Temuan <b>' + esc(s.temuan_id) + '</b> ikut diajukan untuk verifikasi bila bukti dilampirkan.</div></div>' : '') +
        '<form novalidate>' + Form.html([{ k: 'catatan', l: 'Penyelesaian', t: 'panjang', w: 1, penuh: 1 }, { k: 'berkas', l: 'Bukti', t: 'berkas', modul: 'SEA_TRIAL', kapal: s.kapal_id, banyak: 1 }]) + '</form>',
      kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('circle-check') + 'Tutup rekomendasi</button>',
      aksi: { simpan: function (btn) { var f = $('form', rec.el); if (!Form.cekWajib(f)) return; var x = Form.baca(f); F2.tulis(btn, 'st.tutup', { id: s.sea_trial_id, catatan: x.catatan, berkas: x.berkas ? x.berkas.split(',') : [] }, 'Rekomendasi ditutup.', f).catch(function () { }); } } });
    Berkas.pasang(rec.el);
  },
  kolom: function (tanpaKapal) {
    return [
      { k: 'nama_kapal', l: 'Docking', f: function (r) { return '<span class="sel-utama">' + esc(tanpaKapal ? LABEL.jenis_dck[r.jenis] || r.jenis : r.nama_kapal) + '</span><span class="sub">' + esc(r.docking_id + (tanpaKapal ? '' : ' · ' + (LABEL.jenis_dck[r.jenis] || r.jenis))) + '</span>'; } },
      { k: 'galangan', l: 'Galangan' },
      { k: 'tgl_naik_dok', l: 'Naik / turun dok', nilai: function (r) { return r.tgl_naik_dok || r.tgl_rencana_naik; }, f: function (r) { return r.tgl_naik_dok ? '<span class="nowrap">' + tgl(r.tgl_naik_dok) + (r.tgl_turun_dok ? ' – ' + tgl(r.tgl_turun_dok) : '') + '</span>' + (r.lama_dok != null ? '<span class="sub">' + r.lama_dok + ' hari di dok</span>' : '') : '<span class="nowrap redup">Rencana ' + tgl(r.tgl_rencana_naik) + '</span>'; } },
      { k: 'progres_persen', l: 'Progres', nilai: function (r) { return Number(r.progres_persen) || 0; }, f: function (r) { return '<div style="min-width:110px">' + F2.bar(r.progres_persen) + '<span class="sub">' + persen(r.progres_persen) + ' · ' + r.pekerjaan_selesai + '/' + r.jumlah_pekerjaan + ' pekerjaan</span></div>'; } },
      { k: 'status', l: 'Status', f: function (r) { return pil('docking', r.status) + (r.status === 'PEMELIHARAAN' && r.sisa_pemeliharaan != null ? '<span class="sub">garansi ' + sisaTeks(r.sisa_pemeliharaan) + '</span>' : ''); } }
    ];
  },
  detail: function (ctx) {
    var id = ctx.param[0];
    return Q('dck.detail', { id: id }).then(function (d) {
      if (ctx.basi()) return;
      var dk = d.docking, b = d.boleh, terbuka = ['SELESAI', 'BATAL'].indexOf(dk.status) < 0;
      var tombol = '';
      if (b.ubah) dk.lanjut.forEach(function (s) { tombol += '<button class="tbl ' + (s === 'BATAL' ? 'tbl-hantu' : 'tbl-utama') + '" data-aksi="status" data-s="' + s + '">' + ikon(s === 'BATAL' ? 'circle-x' : 'arrow-right') + esc(s === 'BATAL' ? 'Batalkan' : LABEL.docking[s]) + '</button>'; });
      var dl = [['Kapal', '<a href="#/kapal/' + encodeURIComponent(dk.kapal_id) + '?tab=docking">' + esc(dk.nama_kapal) + '</a>'], ['Jenis', esc(LABEL.jenis_dck[dk.jenis] || dk.jenis)], ['Galangan', esc(dk.galangan)], ['Kontrak', esc(dk.nomor_kontrak || '–')],
        ['Nilai kontrak', F2.rupiah(dk.nilai_kontrak)], ['Rencana naik dok', tgl(dk.tgl_rencana_naik)], ['Naik dok', dk.tgl_naik_dok ? tgl(dk.tgl_naik_dok) : '–'], ['Turun dok', dk.tgl_turun_dok ? tgl(dk.tgl_turun_dok) : '–'],
        ['Lama di dok', (dk.lama_dok == null ? '–' : dk.lama_dok + ' hari') + (dk.target_hari ? ' · target ' + esc(dk.target_hari) + ' hari' + (dk.lama_dok != null ? (Number(dk.lama_dok) > Number(dk.target_hari) ? ' <b style="color:var(--brick)">(lewat ' + (dk.lama_dok - dk.target_hari) + ' hari)</b>' : ' <b style="color:var(--laik)">(sesuai target)</b>') : '') : '')], ['Sea trial', dk.tgl_sea_trial ? tgl(dk.tgl_sea_trial) : '–'], ['Serah terima', dk.tgl_serah_terima ? tgl(dk.tgl_serah_terima) : '–'],
        ['Akhir pemeliharaan', dk.tgl_akhir_pemeliharaan ? tgl(dk.tgl_akhir_pemeliharaan) + (dk.sisa_pemeliharaan != null ? ' (' + sisaTeks(dk.sisa_pemeliharaan) + ')' : '') : '–']];
      var alur = ['RENCANA', 'NAIK_DOK', 'TURUN_DOK', 'SEA_TRIAL', 'SERAH_TERIMA', 'PEMELIHARAAN', 'SELESAI'], iAk = alur.indexOf(dk.status);
      var stTerbuka = d.sea_trial.filter(function (s) { return s.status_rekomendasi === 'TERBUKA'; }).length;
      ctx.el.innerHTML = '<div class="remah"><a href="#/docking">Docking</a>' + ikon('chevron-right') + '<span>' + esc(dk.docking_id) + '</span></div>' +
        '<div class="kepala-hal"><div class="baris bungkus gap-l"><h1>' + esc(dk.nama_kapal) + '</h1>' + pil('docking', dk.status) + '<span class="lencana">' + esc(LABEL.jenis_dck[dk.jenis] || dk.jenis) + '</span></div>' +
        '<div class="baris bungkus"><button class="tbl" data-aksi="ekspor">' + ikon('download') + 'Ekspor</button>' + (b.ubah && terbuka ? '<button class="tbl" data-aksi="ubah">' + ikon('pencil') + 'Ubah</button>' : '') + tombol + '</div></div>' +
        (dk.status !== 'BATAL' ? '<div class="langkah mb">' + alur.map(function (s, i) { return '<span class="' + (i < iAk ? 'lewat' : i === iAk ? 'kini' : '') + '">' + esc(LABEL.docking[s]) + '</span>'; }).join('') + '</div>' : '') +
        '<div class="grid g2 mb" style="align-items:start"><section class="kartu"><div class="pita-sage"><h3>' + ikon('anchor') + 'Data Docking</h3></div><div class="kartu-isi"><div class="dl">' + dl.map(function (x) { return '<div><dt>' + x[0] + '</dt><dd>' + x[1] + '</dd></div>'; }).join('') + '</div>' +
          (dk.catatan ? '<p class="kecil mt" style="white-space:pre-wrap">' + esc(dk.catatan) + '</p>' : '') +
          (d.berkas.length ? '<div class="foto-item mt">' + d.berkas.map(function (x) { return '<a href="#" class="bk" data-lihat-berkas="' + esc(x.berkas_id) + '">' + ikon('file-text', 'ik-s') + esc(x.nama_asli || x.berkas_id) + '</a>'; }).join('') + '</div>' : '') + '</div></section>' +
        '<section class="kartu"><div class="pita-sage"><h3>' + ikon('gauge') + 'Progres</h3></div><div class="kartu-isi kolom">' +
          '<div class="baris-antara tebal"><span>Progres pekerjaan</span><span class="mono">' + persen(dk.progres_persen) + '</span></div>' + F2.bar(dk.progres_persen) +
          '<div class="grid g3 mt-s">' + F2.kpi(dk.jumlah_pekerjaan, 'Pekerjaan') + F2.kpi(dk.pekerjaan_selesai, 'Selesai', 'laik') + F2.kpi(dk.pekerjaan_tambahan, 'Tambahan', 'syarat') + '</div>' +
          (stTerbuka ? '<div class="kotak kotak-peringatan">' + ikon('triangle-alert') + '<span>' + stTerbuka + ' rekomendasi sea trial belum ditutup (masuk kriteria kelaiklautan).</span></div>' : '') + '</div></section></div>' +
        '<section class="kartu mb"><div class="kartu-kepala"><h3>' + ikon('list-checks') + 'Daftar Pekerjaan (Repair List)</h3><div class="baris">' +
          (b.ubah && terbuka ? '<button class="tbl tbl-kecil" data-aksi="dariTemuan">' + ikon('triangle-alert', 'ik-s') + 'Dari temuan (' + d.temuan_terbuka.length + ')' + (function () { var n = hitung(d.temuan_terbuka, function (t) { return t.usulan_docking; }); return n ? ' · ' + n + ' usulan' : ''; })() + '</button><button class="tbl tbl-kecil tbl-utama" data-aksi="tambahPkj">' + ikon('plus', 'ik-s') + 'Tambah</button>' : '') + '</div></div><div class="kartu-isi" data-tabel="pkj"></div></section>' +
        '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('ship-wheel') + 'Sea Trial</h3>' + (b.tambah && SeaTrial.bolehStatus(dk.status) ? '<button class="tbl tbl-kecil tbl-utama" data-aksi="seaTrial">' + ikon('plus', 'ik-s') + 'Isi data sea trial</button>' : '') + '</div><div class="kartu-isi">' +
          ((d.sea_trial_data || []).length ? SeaTrial.daftarHtml(d) + '<h4 class="mt">Rincian hasil uji</h4>' : (b.tambah && SeaTrial.bolehStatus(dk.status) ? '<p class="redup kecil" style="margin-top:0">Catat data pelaksanaan, kondisi mesin per beban, dan ' + (d.item_st_jumlah || 25) + ' item uji fungsi standar (kemudi, jangkar, listrik darurat, navigasi, keselamatan). Bisa diisi bertahap.</p>' : '')) +
          '<div data-tabel="st"></div></div></section>';
      Berkas.pasang(ctx.el);
      Tabel.pasang($('[data-tabel=pkj]', ctx.el), { id: 'dckPkj', rows: d.pekerjaan, klik: b.ubah && terbuka ? function (p) { Docking.formPekerjaan(dk, p, d); } : null,
        kosong: Kosong.html('list-checks', 'Belum ada pekerjaan', 'Tambahkan pekerjaan atau ambil dari temuan terbuka kapal ini.'), kolom: [
          { k: 'kategori', l: 'Kategori', f: function (p) { return esc(d.kategori[p.kategori] || p.kategori) + (p.tambahan === 'YA' ? ' <span class="lencana">tambahan</span>' : ''); } },
          { k: 'uraian', l: 'Pekerjaan', f: function (p) { return '<span class="sel-utama">' + esc(p.uraian) + '</span>' + (p.catatan ? '<span class="sub potong-2">' + esc(p.catatan) + '</span>' : ''); } },
          { k: 'temuan_id', l: 'Temuan', f: function (p) { return F2.temuanLink(p.temuan_id, p.temuan_klasifikasi) + (p.temuan_status ? '<span class="sub">' + esc(LABEL.temuan[p.temuan_status] || p.temuan_status) + '</span>' : ''); } },
          { k: 'progres_persen', l: 'Progres', nilai: function (p) { return Number(p.progres_persen) || 0; }, f: function (p) { return '<div style="min-width:90px">' + F2.bar(p.status === 'SELESAI' ? 100 : p.progres_persen) + '<span class="sub">' + persen(p.status === 'SELESAI' ? 100 : p.progres_persen) + '</span></div>'; } },
          { k: 'status', l: 'Status', f: function (p) { return pil('pekerjaan', p.status); } }] });
      Tabel.pasang($('[data-tabel=st]', ctx.el), { id: 'dckSt', rows: d.sea_trial, klik: function (s) { if (s.status_rekomendasi === 'TERBUKA' && b.ubah) Docking.tutupRekomendasi(s); else if (s.temuan_id) Temuan.detail(s.temuan_id); },
        kosong: Kosong.html('ship-wheel', 'Belum ada hasil sea trial', 'Catat hasil sea trial setelah kapal turun dok.'), kolom: [
          { k: 'tanggal', l: 'Tanggal', f: function (s) { return '<span class="nowrap">' + tgl(s.tanggal) + '</span>'; } },
          { k: 'item_uji', l: 'Item uji', f: function (s) { return '<span class="sel-utama">' + (s.kode_item ? '<span class="lencana">' + esc(s.kode_item) + '</span> ' : '') + esc(s.item_uji) + '</span>' + (s.catatan ? '<span class="sub potong-2">' + esc(s.catatan) + '</span>' : ''); } },
          { k: 'nilai', l: 'Nilai', f: function (s) { return s.nilai ? '<span class="nowrap mono">' + esc(s.nilai + (s.satuan ? ' ' + s.satuan : '')) + '</span>' + (s.kriteria ? '<span class="sub">' + esc(s.kriteria) + '</span>' : '') : '<span class="redup">–</span>'; } },
          { k: 'hasil', l: 'Hasil', f: function (s) { return pil('hasil_st', s.hasil); } },
          { k: 'rekomendasi', l: 'Rekomendasi', f: function (s) { return s.rekomendasi ? esc(s.rekomendasi) + '<span class="sub">' + (s.status_rekomendasi === 'TERBUKA' ? '<b style="color:var(--brick)">Terbuka</b>' : 'Selesai') + '</span>' : '<span class="redup">–</span>'; } },
          { k: 'temuan_id', l: 'Temuan', f: function (s) { return F2.temuanLink(s.temuan_id, s.temuan_klasifikasi); } }] });
      ctx.aksi.status = function (el) { Docking.status(dk, el.getAttribute('data-s')); };
      ctx.aksi.ubah = function () { Docking.form({ id: dk.docking_id, data: dk }); };
      ctx.aksi.tambahPkj = function () { Docking.formPekerjaan(dk, {}, d); };
      ctx.aksi.dariTemuan = function () { Docking.dariTemuan(dk, d); };
      ctx.aksi.seaTrial = function () { SeaTrial.form(dk); };
      ctx.aksi.stLanjut = function (el) { SeaTrial.form(dk, el.getAttribute('data-id')); };
      ctx.aksi.stLaporan = function (el) { SeaTrial.laporan(el, d, el.getAttribute('data-id')); };
      ctx.aksi.ekspor = function (el) { Ekspor.menu(el, function () { return { judul: 'Docking ' + dk.nama_kapal, sub: dk.docking_id + ' · ' + (LABEL.jenis_dck[dk.jenis] || dk.jenis), nama: dk.docking_id, meta: [['Status', LABEL.docking[dk.status]], ['Progres', persen(dk.progres_persen)]],
        bagian: [{ judul: 'Data docking', kv: dl.map(function (x) { return [x[0], x[1].replace(/<[^>]+>/g, '')]; }) },
          { judul: 'Daftar pekerjaan', tabel: { kepala: ['Kategori', 'Pekerjaan', 'Tambahan', 'Temuan', 'Progres', 'Status'], baris: d.pekerjaan.map(function (p) { return [d.kategori[p.kategori] || p.kategori, p.uraian, p.tambahan, p.temuan_id, (p.status === 'SELESAI' ? 100 : p.progres_persen || 0) + '%', LABEL.pekerjaan[p.status] || p.status]; }) } },
          { judul: 'Sea trial', tabel: { kepala: ['Tanggal', 'Kode', 'Item uji', 'Nilai', 'Hasil', 'Rekomendasi', 'Status', 'Temuan'], baris: d.sea_trial.map(function (s) { return [s.tanggal, s.kode_item || '', s.item_uji, s.nilai ? s.nilai + (s.satuan ? ' ' + s.satuan : '') : '', LABEL.hasil_st[s.hasil] || s.hasil, s.rekomendasi, s.status_rekomendasi, s.temuan_id]; }) } }] }; }, { modul: 'DOCKING', ref: dk.docking_id }); };
    });
  }
};

Router.daftar('docking', {
  judul: function (ctx) { return ctx.param[0] ? 'Docking ' + ctx.param[0] : 'Docking'; }, kerangka: 'tabel',
  muat: function (q, param) { return param && param[0] ? [['dck.detail', { id: param[0] }]] : [['dck.list', {}]]; },
  render: function (ctx) {
    if (ctx.param[0]) return Docking.detail(ctx);
    var q = ctx.q;
    return Q('dck.list', {}).then(function (d) {
      if (ctx.basi()) return;
      var dk = function (r) { return !q.kapal_id || r.kapal_id === q.kapal_id; }, thn = hariIni().slice(0, 4);
      var jalan = d.rows.filter(function (r) { return dk(r) && ['SELESAI', 'BATAL', 'RENCANA'].indexOf(r.status) < 0; });
      ctx.el.innerHTML = '<div class="kepala-hal"><div><h1>Docking</h1><p>Rencana dan monitoring docking, daftar pekerjaan galangan, sea trial, dan masa pemeliharaan.</p></div><div class="baris bungkus">' +
        '<button class="tbl" data-aksi="ekspor">' + ikon('download') + 'Ekspor</button>' + (Sesi.boleh('KAPAL', 'ubah') && Sesi.boot && Sesi.boot.cakupan_semua ? '<button class="tbl" data-aksi="sinkron" title="Hitung ulang Docking Terakhir / Berikut di Data Kapal dan sijil terakhir Buku Pelaut">' + ikon('refresh-cw') + 'Sinkronkan ke Data Kapal</button>' : '') + (d.boleh.tambah ? '<button class="tbl tbl-utama" data-aksi="tambah">' + ikon('plus') + 'Rencana Docking</button>' : '') + '</div></div>' +
        '<div class="grid g4 kpi-grid mb">' + F2.kpi(jalan.length, 'Sedang berjalan', 'syarat', 'kpi', 'jalan', q.k === 'jalan') + F2.kpi(hitung(d.rows, function (r) { return dk(r) && r.status === 'RENCANA'; }), 'Direncanakan', '', 'kpi', 'rencana', q.k === 'rencana') +
          F2.kpi(hitung(d.rows, function (r) { return dk(r) && r.status === 'PEMELIHARAAN'; }), 'Masa pemeliharaan', '') + F2.kpi(hitung(d.rows, function (r) { return dk(r) && r.status === 'SELESAI' && String(r.tgl_serah_terima || r.tgl_turun_dok).slice(0, 4) === thn; }), 'Selesai ' + thn, 'laik') + '</div>' +
        '<div class="kartu filter-bar mb">' + F2.filterKapal(q) + pilihFilter('status', 'Status', opsiLabel('docking'), q.status) + pilihFilter('jenis', 'Jenis', opsiLabel('jenis_dck'), q.jenis) + cariFilter(q.q, 'Cari galangan / ID') + '</div><div class="kartu" data-tabel></div>';
      var saring = function () { var t = (q.q || '').toLowerCase(); return d.rows.filter(function (r) {
        if (!dk(r)) return false; if (q.status && r.status !== q.status) return false; if (q.jenis && r.jenis !== q.jenis) return false;
        if (q.k === 'jalan' && ['SELESAI', 'BATAL', 'RENCANA'].indexOf(r.status) >= 0) return false; if (q.k === 'rencana' && r.status !== 'RENCANA') return false;
        return !t || (r.galangan + ' ' + r.docking_id + ' ' + r.nama_kapal + ' ' + r.nomor_kontrak).toLowerCase().indexOf(t) >= 0; }); };
      var tabel = Tabel.pasang($('[data-tabel]', ctx.el), { id: 'docking', rows: saring(), kolom: Docking.kolom(), klik: function (r) { location.hash = Docking.href(r.docking_id); }, niat: function (r) { return ['dck.detail', { id: r.docking_id }]; },
        kosong: Kosong.html('anchor', 'Belum ada docking', 'Buat rencana docking tahunan atau special survey.') });
      var ubahQ = function (p) { gantiQ(ctx, Object.assign({}, q, p)); q = ctx.q; tabel.set(saring()); };
      ctx.aksi.saring = function (el) { var p = {}; p[el.name] = el.value; ubahQ(p); };
      ctx.aksi.cari = debounce(function (el) { ubahQ({ q: el.value }); }, 160);
      ctx.aksi.sinkron = function (btn) {
        sibuk(btn, T('sinkron.semua', {}, { sesudah: sesudahPlus([]) })).then(function (r) {
          Toast.ok(r.kapal || r.buku_pelaut ? 'Sinkron selesai: ' + r.kapal + ' kapal dan ' + r.buku_pelaut + ' buku pelaut diperbarui.' : 'Semua data sudah sinkron.'); segarkanHalaman();
        }).catch(Toast.galat.bind(Toast));
      };
      ctx.aksi.kpi = function (el) { var v = el.getAttribute('data-v'); gantiQ(ctx, Object.assign({}, q, { k: q.k === v ? '' : v })); ctx.muatUlang(); };
      ctx.aksi.tambah = function () { Docking.form({ kapal_id: q.kapal_id }); };
      ctx.aksi.ekspor = function (el) { Ekspor.menu(el, function () { var rs = saring(); return { judul: 'Daftar Docking', lanskap: true, meta: [['Tanggal', tgl(hariIni(), true)], ['Jumlah', rs.length]], bagian: [{ judul: 'Docking', tabel: { kepala: ['ID', 'Kapal', 'Jenis', 'Galangan', 'Rencana naik', 'Naik dok', 'Turun dok', 'Lama (hari)', 'Progres', 'Pekerjaan', 'Status'], baris: rs.map(function (r) { return [r.docking_id, r.nama_kapal, LABEL.jenis_dck[r.jenis] || r.jenis, r.galangan, r.tgl_rencana_naik, r.tgl_naik_dok, r.tgl_turun_dok, r.lama_dok == null ? '' : r.lama_dok, (r.progres_persen || 0) + '%', r.pekerjaan_selesai + '/' + r.jumlah_pekerjaan, LABEL.docking[r.status]]; }) } }] }; }, { modul: 'DOCKING' }); };
    });
  }
});

/* =====================================================================
 * OPERASIONAL & BBM
 * ===================================================================== */
var Ops = {
  param: function (q) { var o = {}; if (q.kapal_id) o.kapal_id = q.kapal_id; if (q.dari) o.dari = q.dari; if (q.sampai) o.sampai = q.sampai; return o; },
  kolomKapal: function () {
    return [
      { k: 'nama_kapal', l: 'Kapal', f: function (s) { return '<span class="sel-utama">' + esc(s.nama_kapal) + '</span><span class="sub">' + s.hari_data + ' hari data</span>'; } },
      { k: 'trip', l: 'Trip', kls: 'angka' }, { k: 'jarak_nm', l: 'Jarak (NM)', kls: 'angka', f: function (s) { return angka(s.jarak_nm); } },
      { k: 'jam_me', l: 'Jam ME', kls: 'angka', f: function (s) { return angka(s.jam_me); } }, { k: 'penumpang', l: 'Penumpang', kls: 'angka', f: function (s) { return angka(s.penumpang, 0); } },
      { k: 'kendaraan', l: 'Kendaraan', kls: 'angka', f: function (s) { return angka(s.kendaraan, 0); } }, { k: 'konsumsi', l: 'BBM (L)', kls: 'angka', f: function (s) { return angka(s.konsumsi, 0); } },
      { k: 'l_per_jam', l: 'L/jam', kls: 'angka', f: function (s) { return angka(s.l_per_jam); } }, { k: 'l_per_nm', l: 'L/NM', kls: 'angka', f: function (s) { return angka(s.l_per_nm); } },
      { k: 'rob_akhir', l: 'ROB akhir', kls: 'angka', f: function (s) { return s.rob_akhir == null ? '–' : angka(s.rob_akhir, 0) + '<span class="sub">' + tglPendek(s.rob_tanggal) + '</span>'; } },
      { k: 'anomali', l: 'Anomali', kls: 'angka', f: function (s) { return s.anomali ? '<b style="color:var(--brick)">' + s.anomali + '</b>' : '0'; } }
    ];
  },
  kolomAnomali: function () {
    return [
      { k: 'tanggal', l: 'Tanggal', f: function (a) { return '<span class="nowrap">' + tgl(a.tanggal) + '</span>'; } }, { k: 'nama_kapal', l: 'Kapal' },
      { k: 'l_per_jam', l: 'L/jam ME', kls: 'angka', f: function (a) { return angka(a.l_per_jam); } }, { k: 'rata', l: 'Rata-rata 30 hari', kls: 'angka', f: function (a) { return angka(a.rata); } },
      { k: 'deviasi', l: 'Deviasi', kls: 'angka', f: function (a) { return '<b style="color:' + (a.deviasi > 0 ? 'var(--brick)' : 'var(--sage-dark)') + '">' + (a.deviasi > 0 ? '+' : '') + angka(a.deviasi) + '%</b>'; } },
      { k: 'konsumsi', l: 'BBM (L)', kls: 'angka', f: function (a) { return angka(a.konsumsi, 0); } }, { k: 'jam_me', l: 'Jam ME', kls: 'angka', f: function (a) { return angka(a.jam_me); } }
    ];
  },
  html: function (d, st, q, dalamProfil) {
    var T0 = d.total, tren = d.tren.map(function (t) { return { x: tglPendek(t.tanggal), y: Math.round(t.konsumsi) }; });
    var trip = d.tren.map(function (t) { return { l: tglPendek(t.tanggal).split(' ')[0], v: t.trip }; });
    var adaData = d.kapal.some(function (k) { return k.hari_data; });
    var h = '<div class="grid g4 kpi-grid mb">' + F2.kpi(angka(T0.trip, 0), 'Trip') + F2.kpi(angka(T0.penumpang, 0), 'Penumpang') + F2.kpi(angka(T0.kendaraan, 0), 'Kendaraan') + F2.kpi(angka(T0.konsumsi, 0), 'BBM terpakai (L)') + '</div>';
    if (!adaData) h += '<div class="kartu mb">' + Kosong.html('fuel', 'Belum ada data operasional pada periode ini', 'Data trip & BBM ditarik otomatis dari aplikasi operasional (tidak diinput ulang). ' +
      (st && !st.sumber_terisi ? 'Isi <b>OPS_SUMBER_ID</b> (ID spreadsheet aplikasi operasional) di <a href="#/pengaturan">Pengaturan</a>, atau impor CSV OPS_PERJALANAN / OPS_BBM di menu Data & Migrasi.' : 'Ubah periode atau jalankan sinkron.')) + '</div>';
    else h += '<div class="grid g2 mb"><section class="kartu"><div class="kartu-kepala"><h3>' + ikon('fuel') + 'Konsumsi BBM harian (L)</h3></div><div class="kartu-isi">' + Grafik.garis(tren, { label: 'Konsumsi BBM harian' }) + '</div></section>' +
      '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('chart-column') + 'Trip per hari</h3></div><div class="kartu-isi">' + Grafik.kolom(trip.slice(-31), { label: 'Trip per hari' }) + '</div></section></div>';
    h += (dalamProfil ? '' : '<section class="kartu mb"><div class="kartu-kepala"><h3>' + ikon('ship') + 'Per kapal</h3><span class="redup kecil">' + tgl(d.dari) + ' – ' + tgl(d.sampai) + '</span></div><div class="kartu-isi" data-tabel="opsKapal"></div></section>') +
      (q.kapal_id && d.harian.length ? '<section class="kartu mb"><div class="kartu-kepala"><h3>' + ikon('calendar') + 'Data harian</h3></div><div class="kartu-isi" data-tabel="opsHarian"></div></section>' : '') +
      '<section class="kartu mb"><div class="kartu-kepala"><h3>' + ikon('triangle-alert') + 'Anomali konsumsi (deviasi > ' + d.ambang + '% dari rata-rata 30 hari)</h3></div><div class="kartu-isi" data-tabel="opsAnomali"></div></section>';
    return h;
  },
  pasang: function (el, d, q, dalamProfil) {
    if (!dalamProfil) Tabel.pasang($('[data-tabel=opsKapal]', el), { id: 'opsKapal', rows: d.kapal, kolom: Ops.kolomKapal(), klik: function (s) { location.hash = '#/operasional' + qs(Object.assign({}, q, { kapal_id: s.kapal_id })); } });
    var hr = $('[data-tabel=opsHarian]', el);
    if (hr) Tabel.pasang(hr, { id: 'opsHarian', rows: d.harian.slice().reverse(), batas: 31, kolom: [
      { k: 'tanggal', l: 'Tanggal', f: function (r) { return '<span class="nowrap">' + tgl(r.tanggal) + '</span>'; } }, { k: 'trip', l: 'Trip', kls: 'angka' },
      { k: 'jarak_nm', l: 'NM', kls: 'angka', f: function (r) { return angka(r.jarak_nm); } }, { k: 'jam_me', l: 'Jam ME', kls: 'angka', f: function (r) { return angka(r.jam_me); } },
      { k: 'penumpang', l: 'Pnp', kls: 'angka' }, { k: 'kendaraan', l: 'Kend', kls: 'angka' }, { k: 'konsumsi', l: 'BBM (L)', kls: 'angka', f: function (r) { return angka(r.konsumsi, 0); } },
      { k: 'bunker', l: 'Bunker (L)', kls: 'angka', f: function (r) { return r.bunker ? angka(r.bunker, 0) : '–'; } }, { k: 'rob_akhir', l: 'ROB (L)', kls: 'angka', f: function (r) { return angka(r.rob_akhir, 0); } },
      { k: 'l_per_jam', l: 'L/jam', kls: 'angka', f: function (r) { return angka(r.l_per_jam); } }] });
    Tabel.pasang($('[data-tabel=opsAnomali]', el), { id: 'opsAnomali', rows: d.anomali, kolom: Ops.kolomAnomali(), batas: 30, kosong: '<div class="redup kecil" style="padding:12px">Tidak ada anomali pada periode ini. Anomali dihitung bila kapal punya minimal 5 hari data pembanding.</div>' });
  },
  statusHtml: function (st) {
    if (!st) return '';
    var log = st.log || [];
    return '<section class="kartu mb"><div class="kartu-kepala"><h3>' + ikon(st.sumber_terisi ? 'cloud-check' : 'cloud-off') + 'Sinkron aplikasi operasional</h3><div class="baris">' +
      (st.boleh.sinkron && st.sumber_terisi ? '<button class="tbl tbl-kecil tbl-utama" data-aksi="sinkron">' + ikon('refresh-cw', 'ik-s') + 'Sinkron sekarang</button>' : '') + '</div></div><div class="kartu-isi">' +
      '<div class="dl"><div><dt>Sumber</dt><dd>' + (st.sumber_terisi ? '<span class="pil p-laik">Terhubung</span>' : '<span class="pil p-abu">Belum diatur</span>') + '</dd></div>' +
      '<div><dt>Sinkron otomatis</dt><dd>' + (st.aktif ? 'Tiap jam + saat menu dibuka' : 'Nonaktif') + '</dd></div><div><dt>Ikuti hapus di sumber</dt><dd>' + (st.cermin ? '<span class="pil p-laik">Aktif</span>' : '<span class="pil p-abu">Nonaktif</span>') + '</dd></div><div><dt>Sinkron terakhir</dt><dd>' + (st.terakhir_sinkron ? tglJam(st.terakhir_sinkron) : '–') + '</dd></div><div><dt>Sheet sumber</dt><dd>' + esc(st.sheet.perjalanan) + ' · ' + esc(st.sheet.bbm) + '</dd></div>' +
      '<div><dt>Data tersimpan</dt><dd>' + angka(st.jumlah.perjalanan, 0) + ' trip · ' + angka(st.jumlah.bbm, 0) + ' catatan BBM</dd></div><div><dt>Data terbaru</dt><dd>' + (st.terakhir_data ? tgl(st.terakhir_data) : '–') + '</dd></div></div>' +
      (log.length ? '<details class="mt-s"><summary class="kecil tebal">Riwayat sinkron (' + log.length + ')</summary><div class="kecil mt-s">' + log.map(function (l) { return '<div>' + tglJam(l.waktu) + ' · ' + esc(l.cara) + ' · baru ' + esc(l.jumlah_baru || 0) + ', ubah ' + esc(l.jumlah_ubah || 0) + ', hapus ' + esc(l.jumlah_hapus || 0) + ', tetap ' + esc(l.jumlah_lewati || 0) + (l.galat ? ' <span style="color:var(--brick)">' + esc(String(l.galat).slice(0, 160)) + '</span>' : '') + '</div>'; }).join('') + '</div></details>' : '') +
      (!st.sumber_terisi ? '<p class="redup kecil mt-s">Isi OPS_SUMBER_ID di Pengaturan (kelompok Operasional) dengan ID spreadsheet aplikasi operasional. Data juga bisa diimpor sebagai CSV (OPS_PERJALANAN / OPS_BBM) di menu Data & Migrasi.</p>' : '') +
      '</div></section>';
  }
};

Router.daftar('operasional', {
  judul: 'Operasional & BBM', kerangka: 'kartu',
  muat: function (q) { return [['ops.ringkas', Ops.param(q || {})], ['ops.status', {}]]; },
  render: function (ctx) {
    var q = ctx.q;
    return Promise.all([Q('ops.ringkas', Ops.param(q)), Q('ops.status', {})]).then(function (r) {
      if (ctx.basi()) return;
      var d = r[0], st = r[1];
      ctx.el.innerHTML = '<div class="kepala-hal"><div><h1>Operasional & BBM</h1><p>Trip, muatan, jam mesin, dan konsumsi BBM dari aplikasi operasional (tanpa input ganda).</p></div><div class="baris bungkus"><button class="tbl" data-aksi="ekspor">' + ikon('download') + 'Ekspor</button></div></div>' +
        '<div class="kartu filter-bar mb">' + F2.filterKapal(q) + '<div class="fld"><label>Dari</label><input class="in" type="date" name="dari" value="' + esc(d.dari) + '" data-ubah="saring"></div><div class="fld"><label>Sampai</label><input class="in" type="date" name="sampai" value="' + esc(d.sampai) + '" max="' + hariIni() + '" data-ubah="saring"></div>' +
        '<div class="isi-flex"></div><button class="tbl tbl-kecil" data-aksi="segarkan">' + ikon('refresh-cw', 'ik-s') + 'Segarkan</button></div>' +
        Ops.html(d, st, q) + Ops.statusHtml(st);
      Ops.pasang(ctx.el, d, q);
      ctx.aksi.saring = function (el) { var p = Object.assign({}, q); p[el.name] = el.value; ctx.pergi(p); };
      ctx.aksi.segarkan = function (el) { sibuk(el, Promise.all([Q('ops.ringkas', Ops.param(q), { paksa: true }), Q('ops.status', {}, { paksa: true })])).then(function () { ctx.muatUlang(); }).catch(Toast.galat.bind(Toast)); };
      var jalankanSinkron = function (el, hapus, diam) {
        return (el ? sibuk(el, T('ops.sinkron', { hapus: !!hapus })) : T('ops.sinkron', { hapus: !!hapus }, { diam: true })).then(function (h) {
          var ringkas = (h.baru || 0) + ' baru, ' + (h.ubah || 0) + ' diperbarui, ' + (h.hapus || 0) + ' dihapus mengikuti sumber';
          if (h.hapus_ditahan && !diam) {
            return Laci.konfirmasi({ judul: 'Hapus data yang sudah tidak ada di sumber?', pesan: '<b>' + h.hapus_ditahan + '</b> baris trip/BBM di FLEETIQ tidak ada lagi di aplikasi sumber (PTP 2027). Jumlahnya besar, jadi penghapusan ditahan. Periksa dulu nama tab di Pengaturan (OPS_SHEET_PERJALANAN / OPS_SHEET_BBM). Bila memang data itu sudah dihapus di sumber, lanjutkan.', ya: 'Hapus juga', bahaya: true })
              .then(function (ok) { if (ok) return jalankanSinkron(el, true); Data.hapusSemua(); ctx.muatUlang(); });
          }
          if (!diam) { if (h.galat && h.galat.length) Toast.awas('Sinkron selesai (' + ringkas + ') dengan catatan: ' + h.galat.slice(0, 2).join(' · ')); else Toast.ok('Sinkron selesai: ' + ringkas + '.'); }
          if (diam && !(h.baru || h.ubah || h.hapus)) return;
          Data.hapusSemua(); if (!ctx.basi()) ctx.muatUlang();
        });
      };
      ctx.aksi.sinkron = function (el) { jalankanSinkron(el, false).catch(Toast.galat.bind(Toast)); };
      // ikuti PTP 2027: sinkron diam-diam saat menu dibuka bila sinkron terakhir sudah lama
      var menit = Number(((Sesi.boot && Sesi.boot.konfig) || {}).OPS_SINKRON_BUKA_MENIT || 15);
      if (st.boleh.sinkron && st.sumber_terisi && st.aktif && menit > 0 && !Ops._sinkronJalan && (!st.terakhir_sinkron || Date.now() - new Date(String(st.terakhir_sinkron).replace(' ', 'T') + '+09:00').getTime() > menit * 60000)) {
        Ops._sinkronJalan = true;
        jalankanSinkron(null, false, true).catch(function () { }).then(function () { Ops._sinkronJalan = false; });
      }
      ctx.aksi.ekspor = function (el) { Ekspor.menu(el, function () { return { judul: 'Operasional & BBM', lanskap: true, nama: 'Operasional_' + d.dari + '_' + d.sampai, meta: [['Periode', tgl(d.dari) + ' – ' + tgl(d.sampai)], ['Trip', T0(d).trip], ['BBM (L)', T0(d).konsumsi]],
        bagian: [{ judul: 'Per kapal', tabel: { kepala: ['Kapal', 'Hari data', 'Trip', 'Jarak NM', 'Jam ME', 'Penumpang', 'Kendaraan', 'BBM (L)', 'L/jam', 'L/NM', 'ROB akhir', 'Anomali'], baris: d.kapal.map(function (s) { return [s.nama_kapal, s.hari_data, s.trip, s.jarak_nm, s.jam_me, s.penumpang, s.kendaraan, s.konsumsi, s.l_per_jam == null ? '' : s.l_per_jam, s.l_per_nm == null ? '' : s.l_per_nm, s.rob_akhir == null ? '' : s.rob_akhir, s.anomali]; }) } },
          { judul: 'Anomali konsumsi', tabel: { kepala: ['Tanggal', 'Kapal', 'L/jam', 'Rata-rata', 'Deviasi %'], baris: d.anomali.map(function (a) { return [a.tanggal, a.nama_kapal, a.l_per_jam, a.rata, a.deviasi]; }) } }] }; }, { modul: 'OPERASIONAL' }); };
      function T0(x) { return x.total; }
    });
  }
});

/* =====================================================================
 * SAFE MANNING (dasar jumlah minimum awak & ijazah minimum per jabatan)
 * ===================================================================== */
var SafeManning = {
  /** Kartu evaluasi satu kapal. e = evaluasiPengawakan_ (null = belum ada dokumen). */
  kartu: function (k, e, boleh, ringkas, diKru) {
    if (!e) return '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('ship') + esc(k.nama_kapal) + '</h3><span class="pil p-abu">Belum ada Safe Manning</span></div><div class="kartu-isi kecil redup">Kriteria Safe Manning dinilai NA sampai dokumen diisi.' +
      (boleh && boleh.tambah ? ' <a href="#" data-aksi="smBaru" data-kapal="' + esc(k.kapal_id) + '">Isi dokumen</a>' : '') + '</div></section>';
    var sm = e.sm, st = e.patuh ? 'OK' : e.kurang ? 'KURANG' : 'IJAZAH';
    return '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('shield-check') + esc(k.nama_kapal) + '</h3><div class="baris">' + pil('sm', st, e.patuh ? 'Memenuhi' : null) +
      (boleh && boleh.ubah ? '<button class="tbl tbl-kecil tbl-hantu tbl-ikon" data-aksi="smUbah" data-kapal="' + esc(k.kapal_id) + '" title="Ubah dokumen">' + ikon('pencil', 'ik-s') + '</button>' : '') + '</div></div><div class="kartu-isi kolom">' +
      (diKru ? '<div class="kecil redup">Dasar: Safe Manning No. <b class="mono">' + esc(sm.nomor_dokumen) + '</b>' + (sm.tempat_terbit ? ' · ' + esc(sm.tempat_terbit) : '') + '. Masa berlaku dokumen dipantau di menu Sertifikat Kapal.</div>'
        : '<div class="kecil">No. <b class="mono">' + esc(sm.nomor_dokumen) + '</b> · ' + esc(sm.tempat_terbit || '') + ' · berlaku s.d. ' + tgl(sm.tgl_kedaluwarsa) + ' ' + pil('dokumen', sm.status) + '</div>') +
      '<div class="grid g3">' + F2.kpi(e.jumlah_minimum, 'Minimum') + F2.kpi(e.jumlah_onboard, 'On board', e.jumlah_onboard < e.jumlah_minimum ? 'tidak' : 'laik') + F2.kpi(e.kurang + e.ijazah_kurang, 'Kekurangan', e.kurang + e.ijazah_kurang ? 'tidak' : 'laik') + '</div>' +
      (ringkas ? '' : '<div class="tabel-wadah m-polos"><table class="tb tb-padat"><thead><tr><th>Jabatan Safe Manning</th><th>Ijazah minimum</th><th class="angka">Min</th><th class="angka">Terisi</th><th>Kru</th><th>Status</th></tr></thead><tbody>' +
        e.baris.map(function (b) {
          return '<tr><td><b>' + esc(b.label) + '</b>' + (b.uraian_dokumen ? '<span class="sub">' + esc(b.uraian_dokumen) + (b.stcw_reg ? ' · STCW ' + esc(b.stcw_reg) : '') + '</span>' : '') + '</td>' +
            '<td>' + esc(b.ijazah_label || '–') + (b.ijazah_sumber === 'SARAN' ? ' <span class="lencana" title="Turunan dari aturan STCW yang tertulis, perlu ditinjau">saran</span>' : '') + '</td>' +
            '<td class="angka">' + b.jumlah_minimum + '</td><td class="angka">' + b.terisi + '</td>' +
            '<td class="kecil">' + (b.kru.length ? b.kru.map(function (c) { return '<a href="#/kru?buka=' + encodeURIComponent(c.crew_id) + '"' + (c.ok ? '' : ' style="color:var(--brick)" title="' + esc(c.alasan) + '"') + '>' + esc(c.nama) + '</a>' + (c.ok ? '' : ' ' + ikon('circle-alert', 'ik-s')); }).join(', ') : '<span class="redup">–</span>') + '</td>' +
            '<td>' + pil('sm', b.status) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        (e.di_luar_sm.length ? '<div class="kecil redup">Awak di luar komposisi minimum: ' + e.di_luar_sm.map(function (c) { return esc(c.nama) + ' (' + esc(c.jabatan) + ')'; }).join(', ') + '</div>' : '')) +
      '</div></section>';
  },
  pasangAksi: function (aksi, muatUlang) {
    aksi.smBaru = function (el) { SafeManning.form(el.getAttribute('data-kapal'), 'BARU'); };
    aksi.smUbah = function (el) {
      menuTarik(el, [{ t: 'Koreksi dokumen aktif', ikon: 'pencil', fn: function () { SafeManning.form(el.getAttribute('data-kapal'), 'UBAH'); } },
        { t: 'Dokumen baru (perpanjangan)', ikon: 'file-up', fn: function () { SafeManning.form(el.getAttribute('data-kapal'), 'BARU'); } }]);
    };
  },
  /** Form dokumen + baris komposisi. mode UBAH = koreksi dokumen aktif; BARU = dokumen pengganti (yang lama jadi riwayat). */
  form: function (kapalId, mode) {
    Q('sm.detail', { kapal_id: kapalId }).then(function (d) {
      var e = d.evaluasi, sm = e ? e.sm : {}, baris = d.baris_mentah.length ? d.baris_mentah : [{ kategori: 'NKH', jumlah_minimum: 1 }];
      var kepala = mode === 'BARU' && e ? { daerah_pelayaran: sm.daerah_pelayaran, gt: sm.gt, daya_mesin: sm.daya_mesin } : sm;
      var opsiKat = d.urut_kategori.map(function (k) { return [k, d.kategori[k].l]; });
      var satuBaris = function (b) {
        return '<tr data-sm-baris><td><select name="kategori">' + opsiKat.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === b.kategori ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></td>' +
          '<td><input name="uraian_dokumen" value="' + esc(b.uraian_dokumen || '') + '" placeholder="sesuai dokumen"></td><td><input name="stcw_reg" value="' + esc(b.stcw_reg || '') + '" style="width:80px"></td>' +
          '<td><input name="ijazah_minimum" value="' + esc(b.ijazah_minimum || '') + '" placeholder="ANT-V / CC-ABD" style="width:110px"></td>' +
          '<td><select name="ijazah_sumber"><option value="DOKUMEN"' + (b.ijazah_sumber !== 'SARAN' ? ' selected' : '') + '>Dokumen</option><option value="SARAN"' + (b.ijazah_sumber === 'SARAN' ? ' selected' : '') + '>Saran</option></select></td>' +
          '<td><input name="jumlah_minimum" type="number" min="0" max="50" value="' + esc(b.jumlah_minimum || 0) + '" style="width:64px"></td>' +
          '<td><input name="jabatan_cocok" value="' + esc(b.jabatan_cocok || '') + '" placeholder="otomatis" style="width:110px"></td>' +
          '<td><input name="catatan" value="' + esc(b.catatan || '') + '"></td><td><button type="button" class="tbl tbl-hantu tbl-ikon tbl-kecil" data-aksi="hapusBaris" aria-label="Hapus baris">' + ikon('x', 'ik-s') + '</button></td></tr>';
      };
      var rec = Laci.buka({ judul: (mode === 'BARU' ? 'Safe Manning baru · ' : 'Koreksi Safe Manning · ') + Sesi.namaKapal(kapalId), lebar: 'sangat-lebar', laci: true,
        isi: (mode === 'BARU' && e ? '<div class="kotak kotak-info mb">' + ikon('info') + '<div>Dokumen aktif ' + esc(sm.nomor_dokumen) + ' akan disimpan sebagai riwayat. Komposisi awak disalin agar tinggal disesuaikan.</div></div>' : '') +
          '<form novalidate>' + Form.html([
            { k: 'nomor_dokumen', l: 'Nomor dokumen', w: 1 }, { k: 'tempat_terbit', l: 'Diterbitkan di' },
            { k: 'tgl_terbit', l: 'Tanggal terbit', t: 'tanggal' }, { k: 'tgl_kedaluwarsa', l: 'Berlaku sampai', t: 'tanggal', w: 1 },
            { k: 'daerah_pelayaran', l: 'Daerah pelayaran' }, { k: 'gt', l: 'GT' }, { k: 'daya_mesin', l: 'Daya mesin (kW)' }, { k: 'kondisi_khusus', l: 'Kondisi khusus' },
            { k: 'berkas_id', l: 'Pindaian dokumen', t: 'berkas', modul: 'SAFE_MANNING', kapal: kapalId }, { k: 'catatan', l: 'Catatan', t: 'panjang' }], kepala) + '</form>' +
          '<h3 class="serif mt">Komposisi awak minimum</h3><p class="redup kecil">Ijazah: tulis tingkat COC (ANT-I…ANT-V, ATT-I…ATT-V, ANT-D/ATT-D) atau kode sertifikat rating (CC-RFPN, CC-ABD, CC-RFPE, CC-ABE, CC-BST). "Saran" = turunan dari aturan STCW di dokumen, perlu ditinjau. Jabatan cocok kosong = otomatis sesuai kategori.</p>' +
          '<div class="tabel-wadah"><table class="tb tb-padat sm-form"><thead><tr><th>Kategori</th><th>Uraian di dokumen</th><th>STCW</th><th>Ijazah min.</th><th>Sumber</th><th>Jumlah</th><th>Jabatan cocok</th><th>Catatan</th><th></th></tr></thead><tbody data-sm-isi>' + baris.map(satuBaris).join('') + '</tbody></table></div>' +
          '<button class="tbl tbl-kecil mt-s" data-aksi="tambahBaris">' + ikon('plus', 'ik-s') + 'Tambah baris</button><div class="galat-sm kecil mt-s" style="color:var(--brick)"></div>',
        kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
        aksi: {
          tambahBaris: function () { $('[data-sm-isi]', rec.el).insertAdjacentHTML('beforeend', satuBaris({ kategori: 'LAIN', jumlah_minimum: 1 })); },
          hapusBaris: function (el) { el.closest('tr').remove(); },
          simpan: function (btn) {
            var f = $('form', rec.el); if (!Form.cekWajib(f)) return; var x = Form.baca(f);
            var b = $$('[data-sm-baris]', rec.el).map(function (tr) { var o = {}; $$('input,select', tr).forEach(function (i) { o[i.name] = i.value.trim(); }); return o; });
            var g = $('.galat-sm', rec.el); g.textContent = '';
            $$('[data-sm-baris] .salah', rec.el).forEach(function (i) { i.classList.remove('salah'); });
            sibuk(btn, T('sm.simpan', { kapal_id: kapalId, mode: mode, id: mode === 'UBAH' ? sm.sm_id : '', data: x, baris: b }, { sesudah: sesudahPlus([]) })).then(function () {
              Laci.tutupSemua(); segarkanHalaman(); Toast.ok('Safe Manning tersimpan. Evaluasi pengawakan dihitung ulang.');
            }).catch(function (er) {
              Form.galat(f, er);
              if (er.fields) Object.keys(er.fields).forEach(function (k) { var m = /^baris\.(\d+)\.(\w+)$/.exec(k); if (m) { var tr = $$('[data-sm-baris]', rec.el)[+m[1]], i = tr && $('[name=' + m[2] + ']', tr); if (i) i.classList.add('salah'); g.textContent = 'Baris ' + (+m[1] + 1) + ': ' + er.fields[k]; } else if (k === 'baris') g.textContent = er.fields[k]; });
              Toast.galat(er);
            });
          }
        } });
      Berkas.pasang(rec.el);
    }).catch(Toast.galat.bind(Toast));
  },
  imporCsv: function (btn) {
    Laci.konfirmasi({ judul: 'Impor Safe Manning dari data bawaan?', pesan: 'Mengimpor <b>data/safe_manning.csv</b> (11 kapal, dibaca dari Safe Manning Certificate). Kapal yang sudah punya dokumen dengan nomor sama dilewati; dokumen yang lebih lama dari yang aktif juga dilewati.', ya: 'Impor' })
      .then(function (ok) {
        if (!ok) return;
        sibuk(btn, fetch('data/safe_manning.csv', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('Berkas data/safe_manning.csv tidak ditemukan.'); return r.text(); })
          .then(function (csv) { var rows = Admin.csv(csv); if (!rows.length) throw new Error('Berkas safe_manning.csv kosong.'); return T('impor.data', { jenis: 'SAFE_MANNING', rows: rows, dryRun: false }); }))
          .then(function (h) { Data.hapusSemua(); segarkanHalaman(); Toast.ok('Impor Safe Manning: ' + (h.tambah || 0) + ' dokumen baru, ' + (h.ubah || 0) + ' diperbarui, ' + (h.lewati || 0) + ' dilewati.' + (h.galat && h.galat.length ? ' ' + h.galat.length + ' catatan.' : '')); })
          .catch(Toast.galat.bind(Toast));
      });
  },
  halaman: function (ctx, kepala) {
    var q = ctx.q;
    return Q('sm.list', {}).then(function (d) {
      if (ctx.basi()) return;
      var rows = d.kapal.filter(function (k) { return !q.kapal_id || k.kapal_id === q.kapal_id; });
      var ada = d.kapal.filter(function (k) { return k.ada; }), patuh = ada.filter(function (k) { return k.evaluasi.patuh; }).length;
      var kurang = ada.reduce(function (n, k) { return n + k.evaluasi.kurang; }, 0), ijz = ada.reduce(function (n, k) { return n + k.evaluasi.ijazah_kurang; }, 0);
      ctx.el.innerHTML = kepala +
        '<div class="grid g4 kpi-grid mb">' + F2.kpi(ada.length + '/' + d.kapal.length, 'Kapal ber-Safe Manning') + F2.kpi(patuh, 'Memenuhi', 'laik') + F2.kpi(kurang, 'Posisi kosong', kurang ? 'tidak' : '') + F2.kpi(ijz, 'Ijazah di bawah minimum', ijz ? 'syarat' : '') + '</div>' +
        '<div class="kartu filter-bar mb">' + (d.kapal.length > 1 ? '<div class="fld"><label>Kapal</label><select class="in" name="kapal_id" data-ubah="saringSm"><option value="">Semua</option>' + d.kapal.map(function (k) { return '<option value="' + esc(k.kapal_id) + '"' + (q.kapal_id === k.kapal_id ? ' selected' : '') + '>' + esc(k.nama_kapal) + '</option>'; }).join('') + '</select></div>' : '') +
        '<div class="isi-flex"></div>' + (d.boleh.tambah && ada.length < d.kapal.length ? '<button class="tbl tbl-kecil" data-aksi="imporSm">' + ikon('file-up', 'ik-s') + 'Impor data Safe Manning bawaan</button>' : '') + '</div>' +
        '<div class="kotak kotak-info mb">' + ikon('info') + '<div class="kecil">Dasar evaluasi: <b>Safe Manning Certificate</b> tiap kapal (jumlah minimum awak & ijazah minimum per jabatan) dibandingkan dengan kru <b>On Board</b> dan COC/sertifikat yang masih berlaku. Hasilnya masuk Matriks Kelaiklautan (KLM-12 jumlah awak, KLM-13 ijazah). Pastikan penempatan kru on board sudah lengkap agar penilaian akurat.</div></div>' +
        '<div class="kolom gap-l">' + rows.map(function (k) { return SafeManning.kartu(k, k.evaluasi, d.boleh, false, true); }).join('') + '</div>';
      SafeManning.pasangAksi(ctx.aksi);
      ctx.aksi.saringSm = function (el) { var p = Object.assign({}, q); p.kapal_id = el.value; ctx.pergi(p); };
      ctx.aksi.imporSm = function (el) { SafeManning.imporCsv(el); };
    });
  }
};

/* =====================================================================
 * Tab profil kapal (Inventaris, Perawatan, Docking, Operasional)
 * ===================================================================== */
var F2Tab = {
  inventaris: function (ctx, p, el) {
    var id = p.kapal.kapal_id;
    return Promise.all([Q('inv.list', {}), Q('pgd.list', {})]).then(function (r) {
      var d = r[0], pg = r[1], rows = d.rows.filter(function (x) { return x.kapal_id === id; }), ring = (d.ringkas.filter(function (x) { return x.kapal_id === id; })[0] || { kapal_id: id, nama_kapal: p.kapal.nama_kapal });
      var pgr = pg.rows.filter(function (x) { return x.kapal_id === id && ['DITERIMA', 'BATAL'].indexOf(x.status) < 0; });
      el.innerHTML = '<div class="mb">' + Inventaris.kesiapanHtml([ring]) + '</div>' +
        '<section class="kartu mb"><div class="kartu-kepala"><h3>' + ikon('package') + 'Peralatan (' + rows.length + ')</h3><div class="baris">' + (d.boleh.tambah ? '<button class="tbl tbl-kecil tbl-utama" data-aksi="f2Tambah">' + ikon('plus', 'ik-s') + 'Tambah Peralatan</button>' : '') + '<a class="tbl tbl-kecil" href="#/inventaris?kapal_id=' + encodeURIComponent(id) + '">' + ikon('external-link', 'ik-s') + 'Buka modul</a></div></div><div class="kartu-isi" data-tabel="f2a"></div></section>' +
        '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('send') + 'Pengadaan berjalan (' + pgr.length + ')</h3>' + (pg.boleh.tambah ? '<button class="tbl tbl-kecil" data-aksi="f2Pgd">' + ikon('plus', 'ik-s') + 'Ajukan</button>' : '') + '</div><div class="kartu-isi" data-tabel="f2b"></div></section>';
      Tabel.pasang($('[data-tabel=f2a]', el), { id: 'kapInv', rows: rows, kolom: Inventaris.kolom(true), klik: function (x) { Inventaris.form({ id: x.inventaris_id, data: x }); }, kosong: Kosong.html('package', 'Belum ada inventaris', 'Tambahkan peralatan kapal ini.') });
      Tabel.pasang($('[data-tabel=f2b]', el), { id: 'kapPgd', rows: pgr, kolom: Inventaris.kolomPengadaan(true), klik: function (x, e) { Inventaris.menuPengadaan(e.target.closest('tr'), x, pg.boleh); }, kosong: '<div class="redup kecil" style="padding:10px">Tidak ada pengadaan berjalan.</div>' });
      ctx.aksi.f2Tambah = function () { Inventaris.form({ kapal_id: id }); };
      ctx.aksi.f2Pgd = function () { Inventaris.formPengadaan({ kapal_id: id }); };
    });
  },
  perawatan: function (ctx, p, el) {
    var id = p.kapal.kapal_id;
    return Promise.all([Q('prb.list', {}), Q('pwt.list', {})]).then(function (r) {
      var pr = r[0], pw = r[1], prb = pr.rows.filter(function (x) { return x.kapal_id === id; }), ren = pw.rencana.filter(function (x) { return x.kapal_id === id && x.status !== 'SELESAI'; }), keg = pw.kegiatan.filter(function (x) { return x.kapal_id === id; });
      el.innerHTML = '<section class="kartu mb"><div class="kartu-kepala"><h3>' + ikon('wrench') + 'Perbaikan (' + prb.length + ')</h3><div class="baris">' + (pr.boleh.tambah ? '<button class="tbl tbl-kecil tbl-utama" data-aksi="f2Prb">' + ikon('plus', 'ik-s') + 'Catat Perbaikan</button>' : '') + '<a class="tbl tbl-kecil" href="#/perawatan?kapal_id=' + encodeURIComponent(id) + '">' + ikon('external-link', 'ik-s') + 'Buka modul</a></div></div><div class="kartu-isi" data-tabel="f2a"></div></section>' +
        '<div class="grid g2"><section class="kartu"><div class="kartu-kepala"><h3>' + ikon('calendar-clock') + 'Rencana perawatan (' + ren.length + ')</h3>' + (pw.boleh.tambah ? '<button class="tbl tbl-kecil" data-aksi="f2Rpw">' + ikon('plus', 'ik-s') + 'Rencana</button>' : '') + '</div><div class="kartu-isi" data-tabel="f2b"></div></section>' +
        '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('history') + 'Kegiatan terakhir</h3>' + (pw.boleh.tambah ? '<button class="tbl tbl-kecil" data-aksi="f2Kpw">' + ikon('plus', 'ik-s') + 'Kegiatan</button>' : '') + '</div><div class="kartu-isi" data-tabel="f2c"></div></section></div>';
      Tabel.pasang($('[data-tabel=f2a]', el), { id: 'kapPrb', rows: prb, kolom: Perawatan.kolomPerbaikan(true), klik: function (x) { Perawatan.detailPerbaikan(x, pr.boleh); }, kosong: Kosong.html('wrench', 'Belum ada perbaikan', 'Perbaikan bisa dibuat dari detail temuan.') });
      Tabel.pasang($('[data-tabel=f2b]', el), { id: 'kapRpw', rows: ren, batas: 15, kolom: Perawatan.kolomRencana(true).filter(function (k) { return k.k !== 'pic'; }), klik: function (x, e) { Perawatan.menuRencana(e.target.closest('tr'), x, pw.boleh); }, kosong: '<div class="redup kecil" style="padding:10px">Belum ada rencana.</div>' });
      Tabel.pasang($('[data-tabel=f2c]', el), { id: 'kapKpw', rows: keg, batas: 15, kolom: Perawatan.kolomKegiatan(true).filter(function (k) { return k.k !== 'jam_kerja_mesin'; }), klik: Perawatan.detailKegiatan, kosong: '<div class="redup kecil" style="padding:10px">Belum ada kegiatan.</div>' });
      ctx.aksi.f2Prb = function () { Perawatan.formPerbaikan({ kapal_id: id }); };
      ctx.aksi.f2Rpw = function () { Perawatan.formRencana({ kapal_id: id }); };
      ctx.aksi.f2Kpw = function () { Perawatan.formKegiatan({ kapal_id: id }); };
    });
  },
  docking: function (ctx, p, el) {
    var id = p.kapal.kapal_id;
    return Q('dck.list', {}).then(function (d) {
      var rows = d.rows.filter(function (x) { return x.kapal_id === id; });
      el.innerHTML = '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('anchor') + 'Riwayat docking</h3><div class="baris">' + (d.boleh.tambah ? '<button class="tbl tbl-kecil tbl-utama" data-aksi="f2Dck">' + ikon('plus', 'ik-s') + 'Rencana Docking</button>' : '') + '</div></div>' +
        '<div class="kartu-isi"><div class="dl mb"><div><dt>Docking terakhir</dt><dd>' + (p.kapal.tgl_docking_terakhir ? tgl(p.kapal.tgl_docking_terakhir) : '–') + '</dd></div><div><dt>Docking berikut</dt><dd>' + (p.kapal.tgl_docking_berikut ? tgl(p.kapal.tgl_docking_berikut) : '–') + '</dd></div></div><div data-tabel="f2a"></div></div></section>';
      Tabel.pasang($('[data-tabel=f2a]', el), { id: 'kapDck', rows: rows, kolom: Docking.kolom(true), klik: function (x) { location.hash = Docking.href(x.docking_id); }, kosong: Kosong.html('anchor', 'Belum ada data docking', 'Buat rencana docking untuk kapal ini.') });
      ctx.aksi.f2Dck = function () { Docking.form({ kapal_id: id }); };
    });
  },
  operasional: function (ctx, p, el) {
    var id = p.kapal.kapal_id, q = { kapal_id: id };
    return Q('ops.ringkas', q).then(function (d) {
      el.innerHTML = '<div class="baris-antara mb"><span class="redup kecil">' + tgl(d.dari) + ' – ' + tgl(d.sampai) + ' (30 hari terakhir)</span><a class="tbl tbl-kecil" href="#/operasional?kapal_id=' + encodeURIComponent(id) + '">' + ikon('external-link', 'ik-s') + 'Buka modul</a></div>' +
        Ops.html(d, null, q, true);
      Ops.pasang(el, d, q, true);
    });
  }
};
