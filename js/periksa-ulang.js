/* FLEETIQ v2.16 — Temuan & Tindak Lanjut per lokasi.
 * 1) Pita area: jumlah temuan per area kapal sesuai filter lain; klik untuk menyaring.
 * 2) Periksa ulang per lokasi: pemeriksa berjalan per area dan menandai tiap temuan terbuka
 *    (Masih ditemukan / Sudah diperbaiki / Diperbaiki & ditutup), sekaligus memberi area pada temuan yang belum ber-area.
 * 3) Daftar periksa ulang cetak (PDF / Excel / Word) dikelompokkan per area, untuk dibawa keliling kapal. */
'use strict';
var PeriksaUlang = {
  KONDISI: [['MASIH', 'Masih ditemukan', 'masih'], ['BAIK', 'Sudah diperbaiki', 'baik'], ['TUTUP', 'Diperbaiki & ditutup', 'tutup']],

  /** Urutan area: urutan Master Data, lalu "Tanpa area" ('-'). */
  urutArea: function (rows) {
    var ada = {}; rows.forEach(function (r) { ada[r.kode_lokasi || '-'] = (ada[r.kode_lokasi || '-'] || 0) + 1; });
    var urut = Area.daftar().map(function (a) { return a.kode; }).filter(function (k) { return ada[k]; });
    Object.keys(ada).forEach(function (k) { if (k !== '-' && urut.indexOf(k) < 0) urut.push(k); });
    if (ada['-']) urut.push('-');
    return urut.map(function (k) { return { kode: k, nama: k === '-' ? 'Belum ada area' : Area.nama(k), n: ada[k] }; });
  },

  /** Pita chip area di halaman Temuan. rows = hasil filter tanpa filter lokasi. */
  pita: function (rows, aktif) {
    if (!Area.daftar().length && !rows.some(function (r) { return r.kode_lokasi; })) return '';
    var ar = PeriksaUlang.urutArea(rows);
    return '<div class="pita-area mb" role="group" aria-label="Saring per area / lokasi"><span class="kecil tebal redup">' + ikon('map-pin', 'ik-s') + 'Lokasi</span>' +
      '<button type="button" class="chip' + (!aktif ? ' aktif' : '') + '" data-aksi="pitaArea" data-v="">Semua <b>' + rows.length + '</b></button>' +
      ar.map(function (a) { return '<button type="button" class="chip' + (a.kode === '-' ? ' c-abu' : '') + (aktif === a.kode ? ' aktif' : '') + '" data-aksi="pitaArea" data-v="' + esc(a.kode) + '">' + esc(a.nama) + ' <b>' + a.n + '</b></button>'; }).join('') +
      (aktif && !ar.some(function (a) { return a.kode === aktif; }) ? '<button type="button" class="chip aktif" data-aksi="pitaArea" data-v="' + esc(aktif) + '">' + esc(aktif === '-' ? 'Belum ada area' : Area.nama(aktif)) + ' <b>0</b></button>' : '') + '</div>';
  },

  /** Pilih kapal lebih dulu bila filter kapal kosong (pemeriksaan ulang selalu per kapal). */
  mulai: function (semua, q, selesai) {
    var terbuka = semua.filter(function (r) { return r.terbuka; });
    if (q.kapal_id) return PeriksaUlang.buka(terbuka, q.kapal_id, q.lokasi || '', selesai);
    var per = {}; terbuka.forEach(function (r) { per[r.kapal_id] = per[r.kapal_id] || { id: r.kapal_id, nama: r.nama_kapal, n: 0 }; per[r.kapal_id].n++; });
    var daftar = Object.keys(per).map(function (k) { return per[k]; }).sort(function (a, b) { return b.n - a.n || String(a.nama).localeCompare(String(b.nama)); });
    if (!daftar.length) { Toast.info('Tidak ada temuan terbuka untuk diperiksa ulang.'); return; }
    if (daftar.length === 1) return PeriksaUlang.buka(terbuka, daftar[0].id, q.lokasi || '', selesai);
    var rec = Laci.buka({ judul: 'Periksa ulang: pilih kapal', lebar: 'lebar',
      isi: '<p class="redup kecil" style="margin-top:0">Pemeriksaan ulang dilakukan per kapal, berkeliling dari satu area ke area berikutnya.</p><div class="kolom">' + daftar.map(function (k) {
        return '<button type="button" class="kartu kartu-isi baris pu-kapal" data-aksi="pilihKapal" data-id="' + esc(k.id) + '">' + ikon('ship') + '<span class="isi-flex tebal">' + esc(k.nama) + '</span><span class="lencana">' + k.n + ' terbuka</span>' + ikon('chevron-right') + '</button>';
      }).join('') + '</div>',
      kaki: '<button class="tbl" data-aksi="tutup">Batal</button>',
      aksi: { pilihKapal: function (el) { Laci.tutup(rec); PeriksaUlang.buka(terbuka, el.getAttribute('data-id'), q.lokasi || '', selesai); } } });
  },

  buka: function (terbuka, kapalId, areaAwal, selesai) {
    var rows = terbuka.filter(function (r) { return r.kapal_id === kapalId; });
    if (!rows.length) { Toast.info('Kapal ini tidak punya temuan terbuka.'); return; }
    var namaKapal = rows[0].nama_kapal, ar = PeriksaUlang.urutArea(rows), bolehTutup = Sesi.boleh('TEMUAN', 'setujui');
    var S = { area: ar.some(function (a) { return a.kode === areaAwal; }) ? areaAwal : '' };
    var opsiArea = Area.opsi();
    var itemHtml = function (t) {
      var a = t.kode_lokasi || '-';
      return '<article class="pu-item" data-pu="' + esc(t.temuan_id) + '" data-area="' + esc(a) + '">' +
        '<div class="baris-antara bungkus"><div class="isi-flex">' + klas(t.klasifikasi) + ' <b>' + esc(t.uraian) + '</b>' + (t.prioritas === 'YA' ? ' ' + Prioritas.lencana(t) : '') + '</div>' + pil('temuan', t.status) + '</div>' +
        '<span class="sub">' + esc([t.temuan_id, t.komponen, t.batas_waktu ? 'batas ' + tgl(t.batas_waktu) + (t.sisa != null ? ' (' + (t.sisa < 0 ? 'lewat ' + (-t.sisa) + ' hari' : 'sisa ' + t.sisa + ' hari') + ')' : '') : '', t.terakhir_dilihat ? 'terakhir dilihat ' + tgl(t.terakhir_dilihat) : ''].filter(Boolean).join(' · ')) + '</span>' +
        '<div class="pu-hasil" role="group" aria-label="Hasil pemeriksaan ulang">' + PeriksaUlang.KONDISI.filter(function (k) { return k[0] !== 'TUTUP' || bolehTutup; }).map(function (k) {
          var mati = k[0] === 'BAIK' && t.status === 'PENDING_VERIFICATION';
          return '<button type="button" class="' + k[2] + '" data-aksi="puHasil" data-v="' + k[0] + '"' + (mati ? ' disabled title="Sudah menunggu verifikasi"' : '') + '>' + ikon(k[0] === 'MASIH' ? 'circle-alert' : k[0] === 'BAIK' ? 'wrench' : 'circle-check', 'ik-s') + esc(k[1]) + '</button>';
        }).join('') + '</div>' +
        '<div class="pu-rinci sembunyi"><input class="in" data-f="catatan" placeholder="Catatan kondisi (wajib untuk penutupan)">' +
          '<div data-bukti class="sembunyi">' + Form.satu({ k: 'pu_' + t.temuan_id, l: 'Foto / bukti perbaikan', t: 'berkas', modul: 'TEMUAN', kapal: kapalId, foto: 1, banyak: 1, b: 'Dengan bukti, temuan "Sudah diperbaiki" langsung diajukan untuk verifikasi.' }, '') + '</div></div>' +
        (opsiArea.length ? '<label class="pu-area kecil"><span>' + ikon('map-pin', 'ik-s') + (t.kode_lokasi ? 'Area' : 'Beri area') + '</span><select class="in in-kecil" data-f="kode_lokasi" data-asal="' + esc(t.kode_lokasi || '') + '"><option value="">— Belum ada area —</option>' +
          opsiArea.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === t.kode_lokasi ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></label>' : '') +
        '<span class="galat"></span></article>';
    };
    var rec = Laci.buka({ judul: 'Periksa ulang per lokasi', lebar: 'sangat-lebar', laci: true, atas: '<span class="redup kecil">' + esc(namaKapal) + ' · ' + rows.length + ' temuan terbuka</span>',
      isi: '<details class="kotak kotak-info mb pu-info"' + (innerWidth >= 768 ? ' open' : '') + '><summary>' + ikon('info') + '<b>Cara menandai</b></summary><div>Berjalan dari area ke area dan tandai tiap temuan. <b>Masih ditemukan</b> dicatat sebagai tindak lanjut (status tetap); <b>Sudah diperbaiki</b> menjadi Proses, atau langsung diajukan verifikasi bila foto bukti dilampirkan' + (bolehTutup ? '; <b>Diperbaiki &amp; ditutup</b> menutup temuan (butuh catatan)' : '') + '. Temuan yang tidak ditandai tidak berubah.</div></details>' +
        '<div class="baris bungkus mb pu-atas"><div class="fld" style="max-width:200px;margin:0"><label>Tanggal periksa</label><input type="date" class="in" name="tanggal" value="' + hariIni() + '" max="' + hariIni() + '"></div>' +
          '<button type="button" class="tbl tbl-kecil" data-aksi="puCetak">' + ikon('printer', 'ik-s') + 'Cetak daftar periksa</button></div>' +
        '<div class="segmen segmen-gulir pu-tab mb" role="tablist">' + '<button type="button" data-aksi="puArea" data-v="">Semua <span class="jml" data-jml="">' + rows.length + '</span></button>' +
          ar.map(function (a) { return '<button type="button" data-aksi="puArea" data-v="' + esc(a.kode) + '">' + esc(a.nama) + ' <span class="jml" data-jml="' + esc(a.kode) + '">' + a.n + '</span></button>'; }).join('') + '</div>' +
        ar.map(function (a) {
          return '<section class="pu-grup" data-grup="' + esc(a.kode) + '"><div class="baris-antara bungkus mb-s"><h4 style="margin:0">' + ikon('map-pin', 'ik-s') + ' ' + esc(a.nama) + ' <span class="redup kecil" data-prog="' + esc(a.kode) + '"></span></h4>' +
            '<button type="button" class="tbl tbl-kecil tbl-hantu" data-aksi="puSisa" data-v="' + esc(a.kode) + '" title="Tandai temuan yang belum ditandai di area ini sebagai masih ditemukan">' + ikon('check', 'ik-s') + 'Sisa = masih ditemukan</button></div>' +
            rows.filter(function (r) { return (r.kode_lokasi || '-') === a.kode; }).map(itemHtml).join('') + '</section>';
        }).join(''),
      kaki: '<span class="redup kecil" data-ringkas-pu></span><span class="isi-flex"></span><button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan hasil periksa</button>' });

    var baca = function (el) {
      var b = $('.pu-hasil button.pilih', el), sel = $('[data-f=kode_lokasi]', el), bk = $('input[type=hidden]', el);
      return { id: el.getAttribute('data-pu'), kondisi: b ? b.getAttribute('data-v') : '', catatan: $('[data-f=catatan]', el).value.trim(), berkas: bk && bk.value ? bk.value.split(',').filter(Boolean) : [],
        kode_lokasi: sel ? sel.value : '', area_ubah: !!(sel && sel.value && sel.value !== sel.getAttribute('data-asal')) };
    };
    var ringkas = function () {
      var n = { MASIH: 0, BAIK: 0, TUTUP: 0, area: 0 }, per = {};
      $$('[data-pu]', rec.el).forEach(function (el) {
        var x = baca(el), a = el.getAttribute('data-area'); per[a] = per[a] || [0, 0]; per[a][1]++;
        if (x.kondisi) { n[x.kondisi]++; per[a][0]++; } if (x.area_ubah) n.area++;
        el.classList.toggle('ditandai', !!x.kondisi);
      });
      Object.keys(per).forEach(function (a) { var p = $('[data-prog="' + CSS.escape(a) + '"]', rec.el); if (p) p.textContent = per[a][0] + '/' + per[a][1] + ' ditandai'; });
      var tot = n.MASIH + n.BAIK + n.TUTUP;
      $('[data-ringkas-pu]', rec.el).textContent = tot || n.area ? tot + ' ditandai: ' + n.MASIH + ' masih, ' + n.BAIK + ' diperbaiki' + (bolehTutup ? ', ' + n.TUTUP + ' ditutup' : '') + (n.area ? ' · ' + n.area + ' area diperbarui' : '') : 'Belum ada yang ditandai';
    };
    var tampilArea = function () {
      $$('[data-aksi=puArea]', rec.el).forEach(function (b) { b.classList.toggle('aktif', b.getAttribute('data-v') === S.area); });
      $$('[data-grup]', rec.el).forEach(function (g) { g.classList.toggle('sembunyi', !!S.area && g.getAttribute('data-grup') !== S.area); });
    };
    rec.aksi.puArea = function (el) { S.area = el.getAttribute('data-v'); tampilArea(); var m = $('.modal-isi', rec.el); if (m) m.scrollTop = 0; };
    rec.aksi.puHasil = function (el) {
      var w = el.closest('[data-pu]'), sudah = el.classList.contains('pilih'), v = el.getAttribute('data-v');
      $$('.pu-hasil button', w).forEach(function (b) { b.classList.remove('pilih'); });
      if (!sudah) el.classList.add('pilih');
      var aktif = !sudah ? v : '';
      $('.pu-rinci', w).classList.toggle('sembunyi', !aktif);
      $('[data-bukti]', w).classList.toggle('sembunyi', !(aktif === 'BAIK' || aktif === 'TUTUP'));
      $('[data-f=catatan]', w).placeholder = aktif === 'TUTUP' ? 'Catatan penutupan (wajib)' : aktif === 'BAIK' ? 'Perbaikan yang terlihat (opsional)' : 'Kondisi saat ini (opsional)';
      w.classList.remove('salah'); $('.galat', w).textContent = '';
      if (aktif === 'TUTUP') setTimeout(function () { $('[data-f=catatan]', w).focus(); }, 30);
      ringkas();
    };
    rec.aksi.puSisa = function (el) {
      var a = el.getAttribute('data-v');
      $$('[data-pu]', rec.el).filter(function (x) { return x.getAttribute('data-area') === a && !$('.pu-hasil button.pilih', x); }).forEach(function (x) { var b = $('.pu-hasil [data-v=MASIH]', x); if (b) rec.aksi.puHasil(b); });
    };
    rec.aksi.puCetak = function (el) { PeriksaUlang.cetak(el, rows, namaKapal); };
    rec.el.addEventListener('change', function (e) { if (e.target.getAttribute && e.target.getAttribute('data-f') === 'kode_lokasi') ringkas(); });
    rec.aksi.simpan = function (btn) {
      var hasil = [], salah = [];
      $$('[data-pu]', rec.el).forEach(function (el) {
        var x = baca(el); el.classList.remove('salah');
        if (!x.kondisi && !x.area_ubah) return;
        if (x.kondisi === 'TUTUP' && !x.catatan) { salah.push(el); $('.galat', el).textContent = 'Isi catatan penutupan.'; return; }
        var o = { id: x.id, kondisi: x.kondisi, catatan: x.catatan, berkas: x.berkas }; if (x.area_ubah) o.kode_lokasi = x.kode_lokasi;
        hasil.push(o);
      });
      if (salah.length) { salah.forEach(function (el) { el.classList.add('salah'); }); S.area = ''; tampilArea(); salah[0].scrollIntoView({ behavior: 'smooth', block: 'center' }); Toast.awas(salah.length + ' temuan perlu catatan penutupan.'); return; }
      if (!hasil.length) { Toast.awas('Tandai minimal satu temuan.'); return; }
      sibuk(btn, T('temuan.periksaUlang', { tanggal: $('[name=tanggal]', rec.el).value, hasil: hasil }, { sesudah: sesudahPlus([]) })).then(function (r) {
        Laci.tutupSemua(); if (selesai) selesai(); else segarkanHalaman();
        Toast.ok('Periksa ulang tersimpan: ' + r.masih + ' masih ditemukan, ' + r.baik + ' sudah diperbaiki' + (r.diajukan ? ' (' + r.diajukan + ' diajukan verifikasi)' : '') + (r.ditutup ? ', ' + r.ditutup + ' ditutup' : '') + (r.area ? '; ' + r.area + ' area diperbarui' : '') + '.');
      }).catch(function (er) {
        var d = er && er.fields && er.fields.hasil;
        if (d) String(d).split('\n').forEach(function (s) { var id = s.split(':')[0], el = $('[data-pu="' + CSS.escape(id) + '"]', rec.el); if (el) { el.classList.add('salah'); $('.galat', el).textContent = s.slice(id.length + 1).trim(); } });
        Toast.galat(er);
      });
    };
    tampilArea(); ringkas();
    return rec;
  },

  /** Daftar periksa ulang cetak, dikelompokkan per area. rows = temuan terbuka (boleh beberapa kapal). */
  cetak: function (el, rows, judulKapal) {
    Ekspor.menu(el, function () {
      var kapal = {}; rows.forEach(function (r) { kapal[r.nama_kapal] = 1; });
      var namaK = judulKapal || Object.keys(kapal).join(', ');
      var bagian = PeriksaUlang.urutArea(rows).map(function (a) {
        var rs = rows.filter(function (r) { return (r.kode_lokasi || '-') === a.kode; });
        return { judul: a.nama + ' (' + rs.length + ')', tabel: { kepala: ['No', 'ID'].concat(Object.keys(kapal).length > 1 ? ['Kapal'] : []).concat(['Temuan', 'Komponen', 'Klasifikasi', 'Status', 'Batas', 'Masih', 'Baik', 'Catatan pemeriksa']),
          baris: rs.map(function (t, i) { return [i + 1, t.temuan_id].concat(Object.keys(kapal).length > 1 ? [t.nama_kapal] : []).concat([t.uraian, t.komponen || '', LABEL.klasifikasi[t.klasifikasi] || t.klasifikasi, LABEL.temuan[t.status] || t.status, t.batas_waktu || '', '☐', '☐', '']); }) } };
      });
      return { judul: 'Daftar Periksa Ulang Temuan per Lokasi', sub: namaK, nama: 'PeriksaUlang_' + String(namaK).replace(/\W+/g, '_').slice(0, 40) + '_' + hariIni(), lanskap: true,
        meta: [['Tanggal periksa', '……………………'], ['Pemeriksa', '……………………'], ['Temuan terbuka', rows.length], ['Area', bagian.length]], bagian: bagian };
    }, { modul: 'TEMUAN', ref: 'periksa-ulang' });
  }
};
