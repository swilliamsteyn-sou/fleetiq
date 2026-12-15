/* FLEETIQ — Kru: daftar, matriks kepatuhan per kapal, detail kru (dokumen wajib, sertifikat, PKL, buku pelaut, penempatan),
 * sijil on/off/cuti, serta menu Buku Pelaut (monitoring, mutasi posisi buku, riwayat). Filter di klien = 0 panggilan. */
'use strict';
var DOK_OK = { VALID: 1, PERMANEN: 1, AKAN_KEDALUWARSA: 1 };

var Kru = {
  /** Formulir data kru. o: { id, data } — kru baru boleh langsung sijil on. */
  formKru: function (o) {
    o = o || {};
    if (!Sesi.boleh('KRU', o.id ? 'ubah' : 'tambah')) { Toast.awas('Anda tidak memiliki izin untuk ini.'); return; }
    var d = o.data || {};
    var fields = [
      { t: 'grup', l: 'Identitas' },
      { k: 'nama', l: 'Nama lengkap', w: 1, p: 'Sesuai buku pelaut' },
      { k: 'kode_pelaut', l: 'Kode pelaut', p: '10 digit', b: 'Dipakai sebagai ID kru (CRW-kode).', atr: ' inputmode="numeric" maxlength="10"', nonaktif: !!(o.id && d.kode_pelaut) },
      { k: 'nik', l: 'NIK (Nomor Induk Karyawan)' },
      { k: 'jenis_kelamin', l: 'Jenis kelamin', t: 'pilih', o: [['L', 'Laki-laki'], ['P', 'Perempuan']] },
      { k: 'tempat_lahir', l: 'Tempat lahir' }, { k: 'tgl_lahir', l: 'Tanggal lahir', t: 'tanggal' },
      { k: 'tgl_masuk_perusahaan', l: 'Tanggal masuk perusahaan', t: 'tanggal' },
      { t: 'grup', l: 'Kontak' },
      { k: 'telepon', l: 'No. HP / WhatsApp', t: 'hp', p: '08…' }, { k: 'email_kerja', l: 'Email', t: 'email' },
      { k: 'alamat', l: 'Alamat', t: 'panjang' },
      { k: 'foto_berkas_id', l: 'Foto', t: 'berkas', modul: 'KRU', foto: 1 },
      { k: 'catatan', l: 'Catatan', t: 'panjang' }
    ];
    if (!o.id) fields = fields.concat([{ t: 'grup', l: 'Penempatan (opsional)' },
      { k: 'p_kapal_id', l: 'Kapal', t: 'pilih', o: opsiKapal() }, { k: 'p_kode_jabatan', l: 'Jabatan', t: 'pilih', o: opsiJabatan() }, { k: 'p_tgl', l: 'Tanggal sijil on', t: 'tanggal' }]);
    var rec = Laci.buka({ judul: o.id ? 'Ubah data kru' : 'Tambah kru', laci: true, lebar: 'lebar', atas: o.id ? '<span class="redup kecil">' + esc(d.nama) + '</span>' : '',
      isi: '<form novalidate>' + Form.html(fields, d) + '</form>',
      kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
      aksi: { simpan: function (btn) {
        var f = $('form', rec.el); if (!Form.cekWajib(f)) return;
        var x = Form.baca(f), fe = {}, pen = null;
        if (x.kode_pelaut && !/^\d{10}$/.test(x.kode_pelaut)) fe.kode_pelaut = 'Kode pelaut 10 digit angka.';
        if (!o.id && (x.p_kapal_id || x.p_kode_jabatan || x.p_tgl)) {
          ['p_kapal_id', 'p_kode_jabatan', 'p_tgl'].forEach(function (k) { if (!x[k]) fe[k] = 'Lengkapi untuk sijil on.'; });
          pen = { kapal_id: x.p_kapal_id, kode_jabatan: x.p_kode_jabatan, tgl: x.p_tgl };
        }
        if (Object.keys(fe).length) return Form.galat(f, { fields: fe });
        ['p_kapal_id', 'p_kode_jabatan', 'p_tgl'].forEach(function (k) { delete x[k]; });
        if (o.id && d.kode_pelaut) x.kode_pelaut = d.kode_pelaut;
        var tambahan = o.id ? [['kru.detail', { crew_id: o.id }]] : [];
        sibuk(btn, T('kru.simpan', { data: x, id: o.id || '', penempatan: pen }, { sesudah: sesudahPlus(tambahan) })).then(function (r) {
          Laci.tutupSemua(); segarkanHalaman(); Toast.ok(o.id ? 'Data kru tersimpan.' : 'Kru ditambahkan.'); Kru.detail(r.id);
        }).catch(function (er) {
          if (er.fields) { ['kapal_id', 'kode_jabatan', 'tgl'].forEach(function (k) { if (er.fields[k]) er.fields['p_' + k] = er.fields[k]; }); }
          if (!Form.galat(f, er)) Toast.galat(er);
        });
      } } });
    Berkas.pasang(rec.el);
  },

  /** Formulir dokumen kru. o: { crew_id, nama, jenis: 'SERTIFIKAT'|'PKL', id, mode: 'UBAH'|'PERPANJANG', data, kode_jenis, kapal_id, kode_jabatan } */
  formDok: function (o) {
    var pkl = o.jenis === 'PKL', d = o.data || {}, mode = o.mode || 'BARU';
    var nilai = mode === 'UBAH' ? Object.assign({}, d) : mode === 'PERPANJANG' ? (pkl ? { kapal_id: d.kapal_id, kode_jabatan: d.kode_jabatan, disahkan_oleh: d.disahkan_oleh } : { kode_jenis: d.kode_jenis, level: d.level, tempat_terbit: d.tempat_terbit, posisi_dokumen: d.posisi_dokumen })
      : { kode_jenis: o.kode_jenis || '', kapal_id: o.kapal_id || '', kode_jabatan: o.kode_jabatan || '', posisi_dokumen: 'DI_KRU' };
    var katOpsi = urutkan(Sesi.boot.katalog_kru, function (k) { return (KATEGORI[k.kategori] || k.kategori) + ' ' + k.nama; }).map(function (k) { return [k.kode, k.nama + ' (' + k.kode.replace('CC-', '') + ')']; });
    var fields = pkl ? [
      { k: 'nomor_pkl', l: 'Nomor PKL', w: 1 }, { k: 'disahkan_oleh', l: 'Disahkan oleh', p: 'mis. KSOP Ambon' },
      { k: 'kapal_id', l: 'Kapal', t: 'pilih', o: opsiKapal() }, { k: 'kode_jabatan', l: 'Jabatan', t: 'pilih', o: opsiJabatan() },
      { k: 'tgl_mulai', l: 'Tanggal mulai', t: 'tanggal' }, { k: 'tgl_berakhir', l: 'Tanggal berakhir', t: 'tanggal', w: 1 },
      { k: 'berkas_id', l: 'Scan PKL', t: 'berkas', modul: 'PKL_KRU' }, { k: 'catatan', l: 'Catatan', t: 'panjang' }
    ] : [
      { k: 'kode_jenis', l: 'Jenis sertifikat', t: 'pilih', w: 1, o: katOpsi, nonaktif: mode !== 'BARU', atr: ' data-ubah="atur"' },
      { k: 'level', l: 'Tingkat / level', p: 'mis. ANT-III, ATT-IV' }, { k: 'nomor', l: 'Nomor sertifikat' },
      { k: 'tempat_terbit', l: 'Tempat terbit' }, { k: 'tgl_terbit', l: 'Tanggal terbit', t: 'tanggal' },
      { k: 'tgl_kedaluwarsa', l: 'Berlaku sampai', t: 'tanggal', w: 1 },
      { k: 'posisi_dokumen', l: 'Posisi dokumen', t: 'pilih', o: opsiLabel('posisi') },
      { k: 'berkas_id', l: 'Scan sertifikat', t: 'berkas', modul: 'SERTIFIKAT_KRU' }, { k: 'catatan', l: 'Catatan', t: 'panjang' }
    ];
    var judul = (mode === 'PERPANJANG' ? 'Perpanjang ' : mode === 'UBAH' ? 'Koreksi ' : 'Tambah ') + (pkl ? 'PKL' : 'sertifikat kru');
    var rec = Laci.buka({ judul: judul, laci: true, lebar: 'lebar', atas: '<span class="redup kecil">' + esc(o.nama || '') + '</span>',
      isi: (mode === 'PERPANJANG' ? '<div class="kotak kotak-info mb">' + ikon('info') + '<div>Dokumen lama otomatis menjadi riwayat setelah disimpan.</div></div>' : '') + '<form novalidate>' + Form.html(fields, nilai) + '</form>',
      kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
      aksi: {
        atur: function () { atur(); },
        simpan: function (btn) {
          var f = $('form', rec.el); if (!Form.cekWajib(f)) return;
          var x = Form.baca(f), a = pkl ? 'tgl_mulai' : 'tgl_terbit', b = pkl ? 'tgl_berakhir' : 'tgl_kedaluwarsa';
          if (x[a] && x[b] && x[b] <= x[a]) return Form.galat(f, { fields: (function () { var z = {}; z[b] = 'Harus setelah tanggal awal.'; return z; })() });
          x.crew_id = o.crew_id;
          sibuk(btn, T('dokkru.simpan', { jenis: pkl ? 'PKL' : 'SERTIFIKAT', data: x, id: mode === 'BARU' ? '' : o.id, mode: mode === 'PERPANJANG' ? 'PERPANJANG' : '' }, { sesudah: sesudahPlus([['kru.detail', { crew_id: o.crew_id }]]) }))
            .then(function () { Laci.tutupSemua(); segarkanHalaman(); Toast.ok('Dokumen kru tersimpan.'); Kru.detail(o.crew_id, pkl ? 'pkl' : 'sertifikat'); })
            .catch(function (er) { if (!Form.galat(f, er)) Toast.galat(er); });
        }
      } });
    Berkas.pasang(rec.el);
    function atur() {
      if (pkl) return;
      var f = $('form', rec.el), k = Sesi.peta.katKru[$('[name=kode_jenis]', f).value] || {}, fld = f.querySelector('[data-fld="tgl_kedaluwarsa"]'), el = $('[name=tgl_kedaluwarsa]', f);
      var perm = k.perilaku === 'PERMANEN'; fld.classList.toggle('sembunyi', perm); if (perm) { el.value = ''; el.removeAttribute('required'); } else el.setAttribute('required', '');
    }
    atur();
  },

  /** Penempatan: SIJIL_ON (penempatan baru / mutasi), SIJIL_OFF, CUTI, KEMBALI. */
  penempatan: function (k, aksi) {
    var r = k.ringkas, data = { crew_id: k.kru.crew_id, aksi: aksi, penempatan_id: r.penempatan_id };
    var kirim = function (btn, extra, rec) {
      return sibuk(btn, T('penempatan.simpan', Object.assign(data, extra || {}), { sesudah: sesudahPlus([['kru.detail', { crew_id: k.kru.crew_id }]]) }))
        .then(function () { Laci.tutupSemua(); segarkanHalaman(); Toast.ok({ SIJIL_ON: 'Sijil on tercatat.', SIJIL_OFF: 'Sijil off tercatat.', CUTI: 'Kru ditandai cuti.', KEMBALI: 'Kru kembali on board.' }[aksi]); Kru.detail(k.kru.crew_id, 'penempatan'); });
    };
    if (aksi === 'CUTI' || aksi === 'KEMBALI') {
      Laci.konfirmasi({ judul: aksi === 'CUTI' ? 'Tandai cuti?' : 'Kembali on board?', pesan: esc(k.kru.nama) + (aksi === 'CUTI' ? ' ditandai cuti. Penempatan di ' + esc(r.nama_kapal) + ' tetap tercatat.' : ' kembali bertugas di ' + esc(r.nama_kapal) + '.'), ya: 'Ya, simpan' })
        .then(function (ok) { if (ok) kirim(null).catch(Toast.galat.bind(Toast)); });
      return;
    }
    var on = aksi === 'SIJIL_ON';
    var fields = on ? [{ k: 'kapal_id', l: 'Kapal', t: 'pilih', w: 1, o: opsiKapal() }, { k: 'kode_jabatan', l: 'Jabatan', t: 'pilih', w: 1, o: opsiJabatan(), def: r.kode_jabatan }, { k: 'tgl', l: 'Tanggal sijil on', t: 'tanggal', w: 1, def: hariIni() }, { k: 'catatan', l: 'Catatan', t: 'panjang' }]
      : [{ k: 'tgl', l: 'Tanggal sijil off', t: 'tanggal', w: 1, def: hariIni() }];
    var rec = Laci.buka({ judul: on ? (r.kapal_id ? 'Mutasi / sijil on kapal lain' : 'Sijil on') : 'Sijil off', atas: '<span class="redup kecil">' + esc(k.kru.nama) + '</span>',
      isi: (on && r.kapal_id ? '<div class="kotak kotak-info mb">' + ikon('info') + '<div>Penempatan aktif di ' + esc(r.nama_kapal) + ' otomatis ditutup (status Mutasi) pada tanggal sijil on baru.</div></div>' : '') +
        (!on ? '<p class="mt-s">Kru turun dari <b>' + esc(r.nama_kapal) + '</b> sebagai ' + esc(r.jabatan) + '.</p>' : '') + '<form novalidate>' + Form.html(fields) + '</form>',
      kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
      aksi: { simpan: function (btn) { var f = $('form', rec.el); if (!Form.cekWajib(f)) return; kirim(btn, Form.baca(f), rec).catch(function (er) { if (!Form.galat(f, er)) Toast.galat(er); }); } } });
  },

  /** Laci detail kru. tab: ringkas | sertifikat | pkl | buku | penempatan | data */
  detail: function (crewId, tabAwal) {
    var rec = Laci.buka({ judul: 'Detail kru', laci: true, lebar: 'sangat-lebar', isi: '<div class="skel"><i style="height:80px"></i><i style="height:40px"></i><i style="height:300px"></i></div>', kaki: '<span></span>' });
    Berkas.pasang(rec.el);
    var tab = tabAwal || 'ringkas';
    var gambar = function (k) {
      var r = k.ringkas, kr = k.kru, bolehU = Sesi.boleh('KRU', 'ubah'), bolehT = Sesi.boleh('KRU', 'tambah');
      $('.modal-kepala h2', rec.el).textContent = kr.nama;
      var masalah = k.dokumen_wajib.filter(function (x) { return !DOK_OK[x.status]; }).length;
      var aktifSert = k.sertifikat.filter(function (s) { return s.status_baris !== 'DIGANTI' && s.status_baris !== 'BATAL'; });
      var tabs = [['ringkas', 'Dokumen wajib', masalah || ''], ['sertifikat', 'Sertifikat', aktifSert.length], ['pkl', 'PKL', k.pkl.length], ['buku', 'Buku pelaut', k.buku.length], ['penempatan', 'Penempatan', k.penempatan.length], ['data', 'Data pribadi', '']];
      var kepala = '<div class="baris bungkus gap-l mb"><span class="avatar" style="width:52px;height:52px;font-size:16px">' + esc(inisial(kr.nama)) + '</span><div class="isi-flex">' +
        '<div class="baris bungkus">' + pil('penempatan', r.status_penempatan) + (r.perlu_rotasi ? '<span class="pil p-syarat">' + ikon('clock', 'ik-s') + 'Perlu rotasi</span>' : '') + (masalah ? '<span class="pil p-tidak">' + masalah + ' dokumen bermasalah</span>' : '<span class="pil p-laik">Dokumen lengkap</span>') + '</div>' +
        '<div class="mt-s"><b>' + esc(r.jabatan || 'Belum ditempatkan') + '</b>' + (r.nama_kapal ? ' · <a href="#/kapal/' + encodeURIComponent(r.kapal_id) + '">' + esc(r.nama_kapal) + '</a>' : '') + '</div>' +
        '<div class="kecil redup">' + [kr.kode_pelaut ? 'Kode pelaut ' + esc(kr.kode_pelaut) : '', kr.nik ? 'NIK ' + esc(kr.nik) : '', r.masa_kapal ? 'Di kapal ' + esc(r.masa_kapal) : '', r.masa_kerja ? 'Masa kerja ' + esc(r.masa_kerja) : ''].filter(Boolean).join(' · ') + '</div></div>' +
        (kr.telepon ? '<a class="tbl tbl-kecil" href="https://wa.me/' + esc(kr.telepon.replace(/^0/, '62')) + '" target="_blank" rel="noopener">' + ikon('message-circle', 'ik-s') + 'WhatsApp</a>' : '') + '</div>' +
        '<div class="tab-garis">' + tabs.map(function (t) { return '<button data-aksi="tab" data-t="' + t[0] + '" class="' + (tab === t[0] ? 'aktif' : '') + '">' + t[1] + (t[2] !== '' ? '<span class="jml">' + t[2] + '</span>' : '') + '</button>'; }).join('') + '</div><div data-tab></div>';
      rec.setIsi(kepala);
      var el = $('[data-tab]', rec.el), tombol = '';
      var tblDok = function (rows, kolom, klik, kosongTeks) { el.innerHTML = '<div data-t></div>'; Tabel.pasang($('[data-t]', el), { rows: rows, kolom: kolom, klik: klik, kosong: Kosong.html('file-text', kosongTeks, ''), padat: true }); };
      var berkasK = { k: 'berkas_id', l: 'Berkas', urut: false, f: function (x) { return x.berkas_id ? '<a href="#" data-lihat-berkas="' + esc(x.berkas_id) + '">' + ikon('file-text', 'ik-s') + 'Lihat</a>' : '<span class="redup">–</span>'; } };
      var stK = { k: 'status', l: 'Status', f: function (x) { return x.status === 'DIGANTI' ? '<span class="pil p-pudar">Riwayat</span>' : pil('dokumen', x.status); } };
      var sisaK = function (kunci) { return { k: kunci, l: 'Berlaku s.d.', f: function (x) { return '<span class="nowrap">' + tgl(x[kunci]) + '</span>' + (x.sisa != null && x.status !== 'DIGANTI' ? '<span class="sub">' + sisaTeks(x.sisa) + '</span>' : ''); } }; };
      if (tab === 'ringkas') {
        el.innerHTML = r.kode_jabatan ? '<p class="redup kecil" style="margin-top:0">Dokumen wajib untuk jabatan <b>' + esc(r.jabatan) + '</b> (aturan dapat diubah di Pengaturan › Dokumen Kru Wajib).</p><div class="dl">' + k.dokumen_wajib.map(function (x) {
          return '<div style="cursor:pointer" data-aksi="dokWajib" data-kode="' + esc(x.kode) + '"><dt>' + esc(x.nama) + '</dt><dd class="baris-antara">' + pil('dokumen', x.status) + '<span class="kecil redup">' + (x.tgl ? tglPendek(x.tgl) + ' ' + String(x.tgl).slice(0, 4) : '') + '</span></dd></div>';
        }).join('') + '</div>' : Kosong.html('user', 'Belum ditempatkan', 'Dokumen wajib dihitung setelah kru sijil on di kapal dengan jabatan tertentu.');
      } else if (tab === 'sertifikat') {
        tombol = bolehT ? '<button class="tbl tbl-kecil tbl-utama" data-aksi="tambahSert">' + ikon('plus', 'ik-s') + 'Tambah sertifikat</button>' : '';
        tblDok(urutkan(k.sertifikat, function (s) { return (s.status === 'DIGANTI' ? 1 : 0) + s.nama_jenis; }), [
          { k: 'nama_jenis', l: 'Sertifikat', f: function (s) { return '<span class="sel-utama">' + esc(s.nama_jenis) + '</span><span class="sub">' + esc([s.level, s.nomor].filter(Boolean).join(' · ')) + '</span>'; } },
          sisaK('tgl_kedaluwarsa'), { k: 'posisi_dokumen', l: 'Posisi', f: function (s) { return pil('posisi', s.posisi_dokumen); } }, stK, berkasK
        ], function (s, e) { aksiDok(s, 'SERTIFIKAT', e); }, 'Belum ada sertifikat');
      } else if (tab === 'pkl') {
        tombol = bolehT ? '<button class="tbl tbl-kecil tbl-utama" data-aksi="tambahPkl">' + ikon('plus', 'ik-s') + 'Tambah PKL</button>' : '';
        tblDok(urutkan(k.pkl, 'tgl_berakhir', -1), [
          { k: 'nomor_pkl', l: 'Nomor PKL', f: function (p) { return '<span class="sel-utama">' + esc(p.nomor_pkl) + '</span><span class="sub">' + esc([p.nama_kapal, (Sesi.peta.jabatan[p.kode_jabatan] || {}).nama].filter(Boolean).join(' · ')) + '</span>'; } },
          { k: 'tgl_mulai', l: 'Mulai', f: function (p) { return tgl(p.tgl_mulai); } }, sisaK('tgl_berakhir'), stK, berkasK
        ], function (p, e) { aksiDok(p, 'PKL', e); }, 'Belum ada PKL');
      } else if (tab === 'buku') {
        var aktifBuku = k.buku.filter(function (b) { return b.status !== 'DIGANTI'; })[0];
        tombol = Sesi.boleh('BUKU_PELAUT', 'tambah') ? '<button class="tbl tbl-kecil tbl-utama" data-aksi="buku">' + ikon(aktifBuku ? 'rotate-ccw' : 'plus', 'ik-s') + (aktifBuku ? 'Ganti / perpanjang buku' : 'Tambah buku pelaut') + '</button>' : '';
        tblDok(urutkan(k.buku, 'tgl_terbit', -1), [
          { k: 'nomor_buku', l: 'Nomor buku', f: function (b) { return '<span class="sel-utama mono">' + esc(b.nomor_buku) + '</span><span class="sub">' + esc([b.tempat_terbit, b.username_akun ? 'user: ' + b.username_akun : ''].filter(Boolean).join(' · ')) + '</span>'; } },
          sisaK('tgl_kedaluwarsa'), { k: 'posisi_buku', l: 'Posisi', f: function (b) { return pil('posisi', b.posisi_buku); } }, stK, berkasK
        ], function (b) { Buku.detail(Object.assign({ nama: kr.nama, kode_pelaut: kr.kode_pelaut }, b)); }, 'Belum ada buku pelaut');
      } else if (tab === 'penempatan') {
        if (bolehU) tombol = (r.penempatan_id && r.status_penempatan === 'ON_BOARD' ? '<button class="tbl tbl-kecil" data-aksi="pen" data-a="CUTI">Cuti</button><button class="tbl tbl-kecil" data-aksi="pen" data-a="SIJIL_OFF">Sijil off</button>' : '') +
          (r.penempatan_id && r.status_penempatan === 'CUTI' ? '<button class="tbl tbl-kecil" data-aksi="pen" data-a="KEMBALI">Kembali on board</button><button class="tbl tbl-kecil" data-aksi="pen" data-a="SIJIL_OFF">Sijil off</button>' : '') +
          '<button class="tbl tbl-kecil tbl-utama" data-aksi="pen" data-a="SIJIL_ON">' + ikon('ship', 'ik-s') + (r.kapal_id ? 'Mutasi' : 'Sijil on') + '</button>';
        el.innerHTML = k.penempatan.length ? '<div class="lini">' + k.penempatan.map(function (p) {
          return '<div><div class="kartu"><div class="baris-antara"><b>' + esc(p.nama_kapal) + '</b>' + pil('penempatan', p.status) + '</div><div class="kecil">' + esc(p.jabatan) + '</div>' +
            '<div class="kecil redup">Sijil on ' + tgl(p.tgl_sijil_on) + (p.tgl_sijil_off ? ' · sijil off ' + tgl(p.tgl_sijil_off) : '') + (p.catatan ? ' · ' + esc(p.catatan) : '') + '</div></div></div>';
        }).join('') + '</div>' : Kosong.html('ship', 'Belum ada penempatan', 'Catat sijil on untuk menempatkan kru di kapal.');
      } else {
        tombol = bolehU ? '<button class="tbl tbl-kecil" data-aksi="ubahKru">' + ikon('pencil', 'ik-s') + 'Ubah data</button>' : '';
        el.innerHTML = '<div class="dl">' + [['Nama', kr.nama], ['Kode pelaut', kr.kode_pelaut], ['NIK', kr.nik], ['Jenis kelamin', kr.jenis_kelamin === 'P' ? 'Perempuan' : kr.jenis_kelamin === 'L' ? 'Laki-laki' : ''], ['Tempat, tgl lahir', [kr.tempat_lahir, kr.tgl_lahir ? tgl(kr.tgl_lahir, true) : ''].filter(Boolean).join(', ')],
          ['Masuk perusahaan', kr.tgl_masuk_perusahaan ? tgl(kr.tgl_masuk_perusahaan, true) : ''], ['Telepon', kr.telepon], ['Email', kr.email_kerja], ['Alamat', kr.alamat], ['Catatan', kr.catatan]]
          .map(function (x) { return '<div><dt>' + esc(x[0]) + '</dt><dd>' + (x[1] && String(x[1]).indexOf('<') >= 0 ? x[1] : esc(x[1] || '–')) + '</dd></div>'; }).join('') + '</div>' +
          (kr.foto_berkas_id ? '<p class="mt"><a href="#" data-lihat-berkas="' + esc(kr.foto_berkas_id) + '">' + ikon('image', 'ik-s') + ' Lihat foto</a></p>' : '');
      }
      rec.kaki.innerHTML = '<button class="tbl tbl-hantu" data-aksi="ekspor">' + ikon('download') + 'Ekspor profil</button><span class="isi-flex"></span>' + tombol;
      function aksiDok(x, jenis, e) {
        var it = [];
        if (x.berkas_id) it.push({ t: 'Lihat berkas', ikon: 'file-text', fn: function () { Berkas.lihat(x.berkas_id); } });
        if (x.status !== 'DIGANTI' && bolehT) it.push({ t: 'Perpanjang / perbarui', ikon: 'rotate-ccw', fn: function () { Kru.formDok({ crew_id: kr.crew_id, nama: kr.nama, jenis: jenis, id: jenis === 'PKL' ? x.pkl_id : x.sertifikat_id, mode: 'PERPANJANG', data: x }); } });
        if (bolehU) it.push({ t: 'Koreksi data', ikon: 'pencil', fn: function () { Kru.formDok({ crew_id: kr.crew_id, nama: kr.nama, jenis: jenis, id: jenis === 'PKL' ? x.pkl_id : x.sertifikat_id, mode: 'UBAH', data: x }); } });
        if (!it.length) return;
        menuTarik((e && e.target.closest('tr')) || el, it);
      }
      rec.aksi.tab = function (b) { tab = b.getAttribute('data-t'); gambar(k); };
      rec.aksi.tambahSert = function () { Kru.formDok({ crew_id: kr.crew_id, nama: kr.nama, jenis: 'SERTIFIKAT' }); };
      rec.aksi.tambahPkl = function () { Kru.formDok({ crew_id: kr.crew_id, nama: kr.nama, jenis: 'PKL', kapal_id: r.kapal_id, kode_jabatan: r.kode_jabatan }); };
      rec.aksi.dokWajib = function (b) {
        var kode = b.getAttribute('data-kode'), x = k.dokumen_wajib.filter(function (z) { return z.kode === kode; })[0];
        if (kode === 'BUKU') { tab = 'buku'; return gambar(k); }
        if (kode === 'PKL') { if (!x.id && bolehT) return rec.aksi.tambahPkl(); tab = 'pkl'; return gambar(k); }
        if (!x.id) { if (bolehT) Kru.formDok({ crew_id: kr.crew_id, nama: kr.nama, jenis: 'SERTIFIKAT', kode_jenis: kode }); return; }
        tab = 'sertifikat'; gambar(k);
      };
      rec.aksi.pen = function (b) { Kru.penempatan(k, b.getAttribute('data-a')); };
      rec.aksi.ubahKru = function () { Kru.formKru({ id: kr.crew_id, data: kr }); };
      rec.aksi.buku = function () { var b = k.buku.filter(function (x) { return x.status !== 'DIGANTI'; })[0]; Buku.form(b ? { id: b.buku_id, mode: 'GANTI', data: b, crew_id: kr.crew_id, nama: kr.nama } : { crew_id: kr.crew_id, nama: kr.nama }); };
      rec.aksi.ekspor = function (b) { Ekspor.menu(b, function () { return Kru.dok(k); }, { modul: 'KRU', ref: kr.crew_id }); };
    };
    Q('kru.detail', { crew_id: crewId }).then(function (k) { if (rec.el.isConnected) gambar(k); }).catch(function (er) { rec.setIsi(Kosong.html('circle-alert', 'Gagal memuat', esc(er.message))); });
    return rec;
  },
  dok: function (k) {
    var r = k.ringkas, kr = k.kru;
    return { judul: 'Profil Kru ' + kr.nama, sub: [r.jabatan, r.nama_kapal].filter(Boolean).join(' · '), nama: 'Kru_' + kr.nama.replace(/\s+/g, '_'),
      meta: [['Kode pelaut', kr.kode_pelaut || '–'], ['Status', LABEL.penempatan[r.status_penempatan] || r.status_penempatan], ['Dokumen lengkap', r.dok_ok + ' dari ' + r.dok_total]],
      bagian: [
        { judul: 'Dokumen wajib', tabel: { kepala: ['Dokumen', 'Berlaku s.d.', 'Status'], baris: k.dokumen_wajib.map(function (x) { return [x.nama, x.tgl || '', LABEL.dokumen[x.status] || x.status]; }) } },
        { judul: 'Sertifikat', tabel: { kepala: ['Sertifikat', 'Level', 'Nomor', 'Terbit', 'Berlaku s.d.', 'Status'], baris: k.sertifikat.filter(function (s) { return s.status !== 'DIGANTI'; }).map(function (s) { return [s.nama_jenis, s.level, s.nomor, s.tgl_terbit, s.tgl_kedaluwarsa, LABEL.dokumen[s.status] || s.status]; }) } },
        { judul: 'Riwayat penempatan', tabel: { kepala: ['Kapal', 'Jabatan', 'Sijil on', 'Sijil off', 'Status'], baris: k.penempatan.map(function (p) { return [p.nama_kapal, p.jabatan, p.tgl_sijil_on, p.tgl_sijil_off, LABEL.penempatan[p.status] || p.status]; }) } }
      ] };
  }
};

/* ---------------- Halaman Kru ---------------- */
Router.daftar('kru', {
  judul: 'Kru', kerangka: 'tabel',
  muat: function (q) { var t = (q || {}).tampil; return [[t === 'matriks' ? 'kru.kepatuhan' : t === 'sm' ? 'sm.list' : 'kru.list', {}]]; },
  render: function (ctx) { return HalKru.render(ctx); }
});
var HalKru = {
  STATUS_DOK: [['VALID', 'Valid'], ['AKAN_KEDALUWARSA', 'Akan kedaluwarsa'], ['KEDALUWARSA', 'Kedaluwarsa'], ['BELUM_ADA', 'Belum ada / tanpa tanggal'], ['MASALAH', 'Bermasalah (kedaluwarsa / belum ada)']],
  /** v2.7: jenis dokumen terpilih (parameter jdok, dipisah "|"). */
  jenis: function (q) { return q && q.jdok ? String(q.jdok).split('|').filter(Boolean) : []; },
  dokOk: function (s) { return s === 'VALID' || s === 'PERMANEN' || s === 'AKAN_KEDALUWARSA'; },
  /** Dokumen wajib kru yang termasuk jenis terpilih (semua bila tidak ada jenis dipilih). */
  dokJenis: function (r, q) { var j = HalKru.jenis(q), d = r.dok_rinci || []; return j.length ? d.filter(function (x) { return j.indexOf(x.n) >= 0; }) : d; },
  /** Kru punya dokumen bermasalah (dibatasi jenis terpilih bila ada). */
  masalah: function (r, q) { return HalKru.jenis(q).length ? HalKru.dokJenis(r, q).some(function (x) { return !HalKru.dokOk(x.s); }) : r.dok_masalah.length > 0; },
  /** Pilihan jenis dokumen dari data: [nama, nama, jumlah kru]. */
  opsiJenis: function (rows) {
    var n = {}; rows.forEach(function (r) { (r.dok_rinci || []).forEach(function (x) { n[x.n] = (n[x.n] || 0) + 1; }); });
    return Object.keys(n).sort(function (a, b) { return a.localeCompare(b, 'id'); }).map(function (k) { return [k, k, n[k]]; });
  },
  bulanDepan: function () { var d = new Date(hariIni() + 'T00:00:00'); d.setMonth(d.getMonth() + 1); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2); },
  /** Satu dokumen wajib cocok dengan filter status dokumen & rentang tanggal berlaku. */
  dokCocok: function (x, q) {
    var j = HalKru.jenis(q);
    if (j.length && j.indexOf(x.n) < 0) return false;
    if (q.stdok === 'MASALAH') { if (HalKru.dokOk(x.s)) return false; }
    else if (q.stdok) {
      var s = x.s === 'PERMANEN' ? 'VALID' : x.s === 'TANPA_TANGGAL' ? 'BELUM_ADA' : x.s;
      if (s !== q.stdok) return false;
    }
    if (q.dari || q.sampai) { if (!x.t) return false; if (q.dari && x.t < q.dari) return false; if (q.sampai && x.t > q.sampai) return false; }
    return true;
  },
  aktifDok: function (q) { return !!(q.stdok || q.dari || q.sampai || q.jdok); },
  /** Kru lolos filter dokumen: "Valid" tanpa rentang = semua dokumen wajib valid; selain itu = minimal satu dokumen cocok. */
  cocokDok: function (r, q) {
    if (!HalKru.aktifDok(q)) return true;
    var dok = HalKru.dokJenis(r, q);
    if (q.stdok === 'VALID' && !q.dari && !q.sampai) return dok.length > 0 && dok.every(function (x) { return x.s === 'VALID' || x.s === 'PERMANEN'; });
    return dok.some(function (x) { return HalKru.dokCocok(x, q); });
  },
  /** v2.8: teks WhatsApp dokumen kru, dikelompokkan per jenis dokumen (A, B, C …).
   *  Kelompok diurutkan dari tanggal berlaku paling awal (tanpa tanggal lebih dulu); baris: NAMA · KAPAL · Jabatan · berlaku s.d. */
  teksWA: function (judul, meta, dok) {
    var kel = {}, urut = [];
    dok.forEach(function (o) { var n = o.x.n; if (!kel[n]) { kel[n] = []; urut.push(n); } kel[n].push(o); });
    var kunci = function (o) { return o.x.t || ''; };
    urut.forEach(function (n) { kel[n].sort(function (a, b) { return kunci(a).localeCompare(kunci(b)) || String(a.r.nama).localeCompare(String(b.r.nama)); }); });
    urut.sort(function (a, b) { return kunci(kel[a][0]).localeCompare(kunci(kel[b][0])) || a.localeCompare(b, 'id'); });
    var huruf = function (i) { var h = ''; i++; while (i > 0) { var m = (i - 1) % 26; h = String.fromCharCode(65 + m) + h; i = Math.floor((i - 1) / 26); } return h; };
    var b = ['*' + judul + '*'];
    meta.forEach(function (r) { b.push(r[0] + ': ' + teksPolos(r[1])); });
    b.push('', '*Rincian dokumen kru*');
    if (!urut.length) b.push('', '(tidak ada dokumen yang cocok dengan filter)');
    urut.forEach(function (n, i) {
      b.push('', '*' + huruf(i) + '. ' + n + '*');
      kel[n].forEach(function (o, j) { b.push((j + 1) + '. ' + [o.r.nama, o.r.nama_kapal, o.r.jabatan, o.x.t].filter(function (v) { return v && v !== '-'; }).join(' · ')); });
    });
    b.push('', '', '_Dikirim dari FLEETIQ · ' + teksPolos(tgl(hariIni())) + ' ' + jamWIT() + ' WIT_');
    return b.join('\n');
  },
  /** Dokumen ekspor menu Kru: daftar kru + rincian dokumen sesuai filter status & rentang tanggal. */
  dokEkspor: function (rows, q) {
    var lbl = {}; HalKru.STATUS_DOK.forEach(function (x) { lbl[x[0]] = x[1]; });
    var rentang = q.dari || q.sampai ? (q.dari ? tgl(q.dari) : '…') + ' s.d. ' + (q.sampai ? tgl(q.sampai) : '…') : '';
    var filter = [q.kapal_id ? (q.kapal_id === '-' ? 'Belum ditempatkan' : Sesi.namaKapal(q.kapal_id)) : '', q.jabatan ? (Sesi.peta.jabatan && Sesi.peta.jabatan[q.jabatan] ? Sesi.peta.jabatan[q.jabatan].nama : q.jabatan) : '',
      HalKru.jenis(q).length ? 'Jenis dokumen: ' + HalKru.jenis(q).join(', ') : '', q.stdok ? 'Dokumen ' + lbl[q.stdok].toLowerCase() : '', rentang ? 'Berlaku s.d. ' + rentang : ''].filter(Boolean).join(' · ');
    var J = HalKru.jenis(q), masalahTeks = function (r) { return J.length ? HalKru.dokJenis(r, q).filter(function (x) { return !HalKru.dokOk(x.s); }).map(function (x) { return x.n + ' (' + (LABEL.dokumen[x.s] || x.s) + ')'; }) : r.dok_masalah; };
    var meta = [['Per tanggal', tgl(hariIni(), true)], ['Jumlah kru', rows.length]];
    if (filter) meta.push(['Filter', filter]);
    var bagian = [{ judul: 'Kru', waMaks: 50, wa: HalKru.aktifDok(q) ? false : undefined, tabel: { kepala: ['Nama', 'Kode pelaut', 'NIK', 'Kapal', 'Jabatan', 'Status', 'Di kapal', 'Dokumen OK', 'Dokumen bermasalah'],
      baris: rows.map(function (r) { return [r.nama, r.kode_pelaut, r.nik, r.nama_kapal, r.jabatan, LABEL.penempatan[r.status_penempatan] || r.status_penempatan, r.masa_kapal, r.dok_total ? r.dok_ok + '/' + r.dok_total : '', masalahTeks(r).join('; ')]; }) } }];
    if (HalKru.aktifDok(q)) {
      var dok = [];
      rows.forEach(function (r) { HalKru.dokJenis(r, q).forEach(function (x) { if (q.stdok === 'VALID' && !q.dari && !q.sampai ? true : HalKru.dokCocok(x, q)) dok.push({ r: r, x: x }); }); });
      dok.sort(function (a, b) { return String(a.x.t || '9999').localeCompare(String(b.x.t || '9999')) || String(a.r.nama).localeCompare(String(b.r.nama)); });
      meta.push(['Jumlah dokumen', dok.length]);
      bagian.push({ judul: 'Rincian dokumen kru', waMaks: 60, tabel: { kepala: ['Nama', 'Kapal', 'Jabatan', 'Dokumen', 'Berlaku s.d.', 'Sisa hari', 'Status'],
        baris: dok.map(function (o) { return [o.r.nama, o.r.nama_kapal || '-', o.r.jabatan || '-', o.x.n, o.x.t || '', o.x.d == null ? '' : o.x.d, LABEL.dokumen[o.x.s] || o.x.s]; }) } });
    }
    var hasil0 = null;
    if (HalKru.aktifDok(q)) hasil0 = function (judul) { return HalKru.teksWA(judul, meta, dok); };
    var jNama = J.length === 1 ? '_' + J[0].replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '') : J.length > 1 ? '_' + J.length + '_jenis' : '';
    var dokE = { judul: 'Daftar Kru' + (J.length === 1 ? ' · ' + J[0] : J.length > 1 ? ' · ' + J.length + ' jenis dokumen' : '') + (q.stdok ? ' · ' + (q.stdok === 'MASALAH' ? 'Dokumen bermasalah' : 'Dokumen ' + lbl[q.stdok]) : ''), lanskap: true, nama: 'Daftar_Kru' + jNama + (q.stdok ? '_' + q.stdok : '') + (q.dari || q.sampai ? '_' + (q.dari || 'awal') + '_sd_' + (q.sampai || 'akhir') : ''), meta: meta, bagian: bagian };
    if (hasil0) dokE.teksWA = hasil0(dokE.judul);
    return dokE;
  },
  render: function (ctx) {
    bukaDariQ(ctx, 'buka', function (id) { Kru.detail(id); });
    if (ctx.q.kapal && !ctx.q.kapal_id) { var q0 = Object.assign({}, ctx.q, { kapal_id: ctx.q.kapal }); delete q0.kapal; gantiQ(ctx, q0); }
    var matriks = ctx.q.tampil === 'matriks';
    var segmen = function (v) { return '<div class="segmen"><button data-aksi="tampil" data-v="" class="' + (!v ? 'aktif' : '') + '">' + ikon('table', 'ik-s') + 'Daftar</button><button data-aksi="tampil" data-v="matriks" class="' + (v === 'matriks' ? 'aktif' : '') + '">' + ikon('layout-grid', 'ik-s') + 'Matriks kepatuhan</button><button data-aksi="tampil" data-v="sm" class="' + (v === 'sm' ? 'aktif' : '') + '">' + ikon('shield-check', 'ik-s') + 'Safe Manning</button></div>'; };
    if (ctx.q.tampil === 'sm') {
      ctx.aksi.tampil = function (el) { ctx.pergi(Object.assign({}, ctx.q, { tampil: el.getAttribute('data-v') })); };
      return SafeManning.halaman(ctx, '<div class="kepala-hal"><div><h1>Kru</h1><p>Pengawakan minimum sesuai Safe Manning Certificate: jumlah awak dan ijazah minimum per jabatan.</p></div><div class="baris bungkus">' + segmen('sm') + '</div></div>');
    }
    return Q(matriks ? 'kru.kepatuhan' : 'kru.list', {}).then(function (d) {
      if (ctx.basi()) return;
      Data.prefetch([[matriks ? 'kru.list' : 'kru.kepatuhan', {}]]);
      var q = ctx.q, b = Sesi.boot;
      ctx.el.innerHTML = '<div class="kepala-hal"><div><h1>Kru</h1><p>Data awak kapal, penempatan, dan kepatuhan dokumen wajib per jabatan.</p></div><div class="baris bungkus">' +
        segmen(matriks ? 'matriks' : '') +
        '<button class="tbl" data-aksi="ekspor">' + ikon('download') + 'Ekspor</button>' +
        (Sesi.boleh('KRU', 'tambah') || Sesi.boleh('KRU', 'ubah') ? '<a class="tbl" href="#/impor-berkas?jenis=KRU" title="Masukkan banyak scan dokumen kru dari folder laptop">' + ikon('folder-up') + 'Impor dokumen</a>' : '') +
        (Sesi.boleh('KRU', 'tambah') ? '<button class="tbl tbl-utama" data-aksi="tambah">' + ikon('plus') + 'Tambah Kru</button>' : '') + '</div></div><div data-isi></div>';
      ctx.aksi.tampil = function (el) { var nq = Object.assign({}, q, { tampil: el.getAttribute('data-v') }); ctx.pergi(nq); };
      ctx.aksi.tambah = function () { Kru.formKru(); };
      ctx.aksi.segarkan = function (el) { sibuk(el, Q(matriks ? 'kru.kepatuhan' : 'kru.list', {}, { paksa: true })).then(function () { ctx.muatUlang(); Toast.ok('Data diperbarui.'); }).catch(Toast.galat.bind(Toast)); };
      return matriks ? HalKru.matriks(ctx, d) : HalKru.daftar(ctx, d);
    });
  },
  daftar: function (ctx, d) {
    var q = ctx.q, isi = $('[data-isi]', ctx.el), semua = d.rows;
    var kpi = function (v, label, kls, n) { return '<a href="#" class="kartu kpi ' + kls + (q.dok === v ? ' aktif-kpi' : '') + '" data-aksi="kpi" data-v="' + v + '"><b>' + n + '</b><span>' + label + '</span></a>'; };
    isi.innerHTML = '<div class="grid g4 kpi-grid mb">' + kpi('', 'Kru aktif', '', semua.length) + kpi('onboard', 'On board', 'laik', hitung(semua, function (r) { return r.status_penempatan === 'ON_BOARD'; })) +
        kpi('masalah', 'Dokumen bermasalah', 'tidak', hitung(semua, function (r) { return HalKru.masalah(r, q); })) + kpi('rotasi', 'Perlu rotasi', 'syarat', hitung(semua, function (r) { return r.perlu_rotasi; })) + '</div>' +
      '<div class="kartu filter-bar mb">' + (Sesi.boot.kapal.length > 1 ? pilihFilter('kapal_id', 'Kapal', opsiKapal().concat([['-', '(Belum ditempatkan)']]), q.kapal_id) : '') +
        pilihFilter('status', 'Penempatan', [['ON_BOARD', 'On board'], ['CUTI', 'Cuti'], ['OFF', 'Belum / tidak di kapal']], q.status) +
        pilihFilter('jabatan', 'Jabatan', opsiJabatan(), q.jabatan) +
        PilihGanda.html('jdok', 'Jenis dokumen', HalKru.opsiJenis(semua), HalKru.jenis(q), { kosong: 'Semua jenis', cari: 'Cari jenis dokumen…' }) +
        pilihFilter('stdok', 'Status dokumen', HalKru.STATUS_DOK, q.stdok) +
        '<div class="fld"><label>Berlaku s.d. dari</label><input class="in" type="date" name="dari" value="' + esc(q.dari || '') + '" data-ubah="saring"></div>' +
        '<div class="fld"><label>Berlaku s.d. sampai</label><input class="in" type="date" name="sampai" value="' + esc(q.sampai || '') + '" data-ubah="saring"></div>' +
        cariFilter(q.q, 'Cari nama / kode pelaut / NIK') +
        '<button class="tbl tbl-kecil" data-aksi="rekapKru" title="Dokumen kru yang berakhir pada satu bulan, kirim ke email & WhatsApp">' + ikon('send', 'ik-s') + 'Rekap bulanan</button>' +
        '<button class="tbl tbl-kecil" data-aksi="segarkan">' + ikon('refresh-cw', 'ik-s') + 'Segarkan</button>' +
        '<div class="pg-chips" data-pg-chips>' + PilihGanda.chip('jdok', HalKru.jenis(q)) + '</div></div>' +
      '<div class="kartu" data-tabel></div>';
    var saring = function () {
      var t = (q.q || '').toLowerCase();
      return semua.filter(function (r) {
        if (q.kapal_id && (q.kapal_id === '-' ? r.kapal_id : r.kapal_id !== q.kapal_id)) return false;
        if (q.status && r.status_penempatan !== q.status) return false;
        if (q.jabatan && r.kode_jabatan !== q.jabatan) return false;
        if (q.dok === 'onboard' && r.status_penempatan !== 'ON_BOARD') return false;
        if (q.dok === 'masalah' && !HalKru.masalah(r, q)) return false;
        if (q.dok === 'rotasi' && !r.perlu_rotasi) return false;
        if (!HalKru.cocokDok(r, q)) return false;
        if (t && (r.nama + ' ' + r.kode_pelaut + ' ' + r.nik + ' ' + r.crew_id).toLowerCase().indexOf(t) < 0) return false;
        return true;
      });
    };
    var tabel = Tabel.pasang($('[data-tabel]', isi), { id: 'kru', rows: saring(), klik: function (r) { Kru.detail(r.crew_id); }, niat: function (r) { return ['kru.detail', { crew_id: r.crew_id }]; }, kolom: [
      { k: 'nama', l: 'Nama', f: function (r) { return '<div class="baris"><span class="avatar" style="width:32px;height:32px;font-size:11px">' + esc(inisial(r.nama)) + '</span><div><span class="sel-utama">' + esc(r.nama) + '</span><span class="sub">' + esc(r.kode_pelaut || r.crew_id) + '</span></div></div>'; } },
      { k: 'urut', l: 'Kapal / jabatan', nilai: function (r) { return (r.nama_kapal || 'zzz') + String(100 + r.urut); }, f: function (r) { return r.kapal_id ? esc(namaKapalPendek(r.nama_kapal)) + '<span class="sub">' + esc(r.jabatan) + '</span>' : '<span class="redup">Belum ditempatkan</span>'; } },
      { k: 'status_penempatan', l: 'Status', f: function (r) { return pil('penempatan', r.status_penempatan) + (r.perlu_rotasi ? ' <span class="pil p-syarat" data-tip="Sudah ' + esc(r.masa_kapal) + ' di kapal">Rotasi</span>' : ''); } },
      { k: 'masa_kapal', l: 'Di kapal', f: function (r) { return esc(r.masa_kapal || '–'); } },
      { k: 'dok_ok', l: 'Dokumen wajib', nilai: function (r) { return r.dok_total ? r.dok_ok / r.dok_total : 2; }, f: function (r) {
        if (!r.dok_total) return '<span class="redup">–</span>';
        var p = Math.round(r.dok_ok / r.dok_total * 100);
        return '<div style="min-width:120px" data-tip="' + esc(r.dok_masalah.join(', ') || 'Semua dokumen valid') + '"><div class="baris-antara kecil"><b>' + r.dok_ok + '/' + r.dok_total + '</b>' + (r.dok_akan ? '<span style="color:#8a6a10">' + r.dok_akan + ' akan habis</span>' : '') + '</div><div class="bar ' + (p === 100 ? 'b-laik' : p < 70 ? 'b-tidak' : '') + '"><i style="width:' + p + '%"></i></div></div>';
      } },
      { k: 'telepon', l: 'Telepon', f: function (r) { return r.telepon ? '<a href="tel:' + esc(r.telepon) + '">' + esc(r.telepon) + '</a>' : '<span class="redup">–</span>'; } }
    ], kosong: Kosong.html('users', 'Tidak ada kru', 'Ubah filter atau tambahkan kru baru.') });
    var ubahQ = function (p) { gantiQ(ctx, Object.assign({}, q, p)); q = ctx.q; };
    ctx.aksi.saring = function (el) { var p = {}; p[el.name] = el.value; ubahQ(p); tabel.set(saring()); };
    ctx.aksi.cari = debounce(function (el) { ubahQ({ q: el.value }); tabel.set(saring()); }, 160);
    PilihGanda.pasang(ctx, isi, 'jdok', { kosong: 'Semua jenis', ubah: function (v) {
      ubahQ({ jdok: v.join('|') }); tabel.set(saring());
      $('[data-pg-chips]', isi).innerHTML = PilihGanda.chip('jdok', v);
      $('.kpi[data-v=masalah] b', isi).textContent = hitung(semua, function (r) { return HalKru.masalah(r, q); });
    } });
    ctx.aksi.kpi = function (el) { var v = el.getAttribute('data-v'); ubahQ({ dok: q.dok === v ? '' : v }); ctx.muatUlang(); };
    ctx.aksi.rekapKru = function () { V21.rekapBulanan(q.dari ? q.dari.slice(0, 7) : HalKru.bulanDepan(), q.kapal_id && q.kapal_id !== '-' ? q.kapal_id : '', 'KRU'); };
    ctx.aksi.ekspor = function (el) {
      Ekspor.menu(el, function () { return HalKru.dokEkspor(saring(), q); }, { modul: 'KRU' });
    };
  },
  matriks: function (ctx, d) {
    var q = ctx.q, isi = $('[data-isi]', ctx.el);
    var kapal = d.kapal.filter(function (k) { return !q.kapal_id || k.kapal_id === q.kapal_id; });
    var singkat = function (kode, nama) { return kode === 'BUKU' ? 'Buku' : kode === 'PKL' ? 'PKL' : kode.replace('CC-', ''); };
    isi.innerHTML = '<div class="kartu filter-bar mb">' + (Sesi.boot.kapal.length > 1 ? pilihFilter('kapal_id', 'Kapal', opsiKapal(), q.kapal_id) : '') +
      '<label class="cek" style="align-self:end;padding-bottom:9px"><input type="checkbox" data-ubah="masalahSaja"' + (q.masalah ? ' checked' : '') + '> Hanya kru bermasalah</label><div class="isi-flex"></div>' +
      '<div class="legenda">' + [['VALID', 'OK'], ['AKAN_KEDALUWARSA', 'Akan habis'], ['KEDALUWARSA', 'Kedaluwarsa'], ['BELUM_ADA', 'Belum ada']].map(function (x) { return '<span><span class="sel s-' + x[0] + '" style="min-width:0;padding:0 6px;cursor:default">' + (x[0] === 'VALID' ? 'OK' : x[0] === 'AKAN_KEDALUWARSA' ? '30 h' : x[0] === 'KEDALUWARSA' ? 'Exp' : 'Belum') + '</span>' + x[1] + '</span>'; }).join('') + '</div>' +
      '<button class="tbl tbl-kecil" data-aksi="segarkan">' + ikon('refresh-cw', 'ik-s') + 'Segarkan</button></div>' +
      (kapal.length ? kapal.map(function (k) {
        var baris = q.masalah ? k.baris.filter(function (r) { return Object.keys(r.sel).some(function (c) { return !DOK_OK[r.sel[c].s]; }); }) : k.baris;
        var p = k.persen;
        return '<section class="kartu mb"><div class="kartu-kepala"><h3>' + ikon('ship') + '<a href="#/kapal/' + encodeURIComponent(k.kapal_id) + '">' + esc(k.nama_kapal) + '</a></h3><div class="baris bungkus">' +
          '<span class="pil ' + (p == null ? 'p-abu' : p >= 90 ? 'p-laik' : p >= 70 ? 'p-syarat' : 'p-tidak') + '">Kepatuhan ' + (p == null ? '–' : p + '%') + '</span><span class="lencana">' + k.jumlah_kru + ' kru on board</span>' +
          (k.jabatan_kosong.length ? '<span class="pil p-tidak" data-tip="Jabatan manajemen wajib belum terisi">Kosong: ' + esc(k.jabatan_kosong.map(function (j) { return (Sesi.peta.jabatan[j] || {}).nama || j; }).join(', ')) + '</span>' : '') + '</div></div>' +
          (baris.length ? '<div class="tabel-wadah"><table class="tb tb-padat matriks"><thead><tr><th>Kru / jabatan</th>' + k.kolom.map(function (c) { return '<th data-tip="' + esc(c.nama) + '">' + esc(singkat(c.kode, c.nama)) + '</th>'; }).join('') + '</tr></thead><tbody>' +
            baris.map(function (r) {
              return '<tr><td><a href="#" data-aksi="kru" data-id="' + esc(r.crew_id) + '" style="color:inherit">' + esc(r.nama) + '</a><span class="sub">' + esc(r.jabatan) + '</span></td>' + k.kolom.map(function (c) {
                var s = r.sel[c.kode]; if (!s) return '<td><span class="sel s-TIDAK_WAJIB">–</span></td>';
                return '<td><button class="sel s-' + esc(s.s) + '" data-aksi="kru" data-id="' + esc(r.crew_id) + '" data-tip="' + esc(r.nama + ' · ' + c.nama + ' — ' + (LABEL.dokumen[s.s] || s.s) + (s.d != null ? ' (' + sisaTeks(s.d) + ')' : '')) + '">' +
                  (s.s === 'AKAN_KEDALUWARSA' && s.d != null ? s.d + ' h' : s.s === 'VALID' || s.s === 'PERMANEN' ? 'OK' : s.s === 'KEDALUWARSA' ? 'Exp' : s.s === 'BELUM_ADA' ? 'Belum' : '?') + '</button></td>';
              }).join('') + '</tr>';
            }).join('') + '</tbody></table></div>' : '<div class="kartu-isi">' + Kosong.html('users', k.jumlah_kru ? 'Semua dokumen kru valid' : 'Belum ada kru on board', k.jumlah_kru ? 'Tidak ada kru bermasalah di kapal ini.' : 'Catat sijil on kru untuk kapal ini.') + '</div>') + '</section>';
      }).join('') : '<div class="kartu">' + Kosong.html('ship', 'Tidak ada kapal', '') + '</div>');
    ctx.aksi.saring = function (el) { var nq = Object.assign({}, q); nq[el.name] = el.value; gantiQ(ctx, nq); ctx.muatUlang(); };
    ctx.aksi.masalahSaja = function (el) { gantiQ(ctx, Object.assign({}, q, { masalah: el.checked ? '1' : '' })); ctx.muatUlang(); };
    ctx.aksi.kru = function (el) { Kru.detail(el.getAttribute('data-id'), 'ringkas'); };
    ctx.aksi.ekspor = function (el) {
      Ekspor.menu(el, function () {
        return { judul: 'Matriks Kepatuhan Dokumen Kru', lanskap: true, nama: 'Matriks_Kru_' + hariIni(), meta: [['Per tanggal', tgl(hariIni(), true)]],
          bagian: kapal.map(function (k) {
            return { judul: k.nama_kapal + ' (kepatuhan ' + (k.persen == null ? '–' : k.persen + '%') + ')', tabel: { kepala: ['Kru', 'Jabatan'].concat(k.kolom.map(function (c) { return singkat(c.kode, c.nama); })),
              baris: k.baris.map(function (r) { return [r.nama, r.jabatan].concat(k.kolom.map(function (c) { var s = r.sel[c.kode]; return s ? (LABEL.dokumen[s.s] || s.s) + (s.d != null && s.s === 'AKAN_KEDALUWARSA' ? ' (' + s.d + ' h)' : '') : '-'; })); }) } };
          }) };
      }, { modul: 'KRU' });
    };
  }
};

/* ---------------- Buku Pelaut ---------------- */
var Buku = {
  /** o: { crew_id, nama, id, mode: 'UBAH'|'GANTI', data } */
  form: function (o) {
    o = o || {};
    if (!Sesi.boleh('BUKU_PELAUT', o.mode === 'UBAH' ? 'ubah' : 'tambah')) { Toast.awas('Anda tidak memiliki izin untuk ini.'); return; }
    var lanjut = function (kruRows) {
      var d = o.data || {}, mode = o.mode || 'BARU';
      var nilai = mode === 'UBAH' ? Object.assign({}, d) : mode === 'GANTI' ? { posisi_buku: d.posisi_buku || 'DI_KRU', email_akun: d.email_akun, username_akun: d.username_akun, akun_online_terdaftar: d.akun_online_terdaftar, keterangan: d.keterangan } : { crew_id: o.crew_id || '', posisi_buku: 'DI_KRU' };
      var fields = [
        o.crew_id ? null : { k: 'crew_id', l: 'Kru', t: 'pilih', w: 1, o: urutkan(kruRows, 'nama').map(function (r) { return [r.crew_id, r.nama + (r.nama_kapal ? ' — ' + namaKapalPendek(r.nama_kapal) : '')]; }) },
        { k: 'nomor_buku', l: 'Nomor buku pelaut', w: 1 }, { k: 'tempat_terbit', l: 'Tempat terbit' },
        { k: 'tgl_terbit', l: 'Tanggal terbit', t: 'tanggal', w: 1 }, { k: 'tgl_kedaluwarsa', l: 'Berlaku sampai', t: 'tanggal', w: 1 },
        { k: 'posisi_buku', l: 'Posisi buku saat ini', t: 'pilih', o: opsiLabel('posisi'), kosong: false },
        { k: 'sijil_terakhir_kapal', l: 'Sijil terakhir (kapal)' }, { k: 'sijil_terakhir_tgl', l: 'Tanggal sijil terakhir', t: 'tanggal' },
        { k: 'perlu_ganti_buku', l: '', t: 'cek', teks: 'Halaman sijil hampir penuh / perlu ganti buku', penuh: 1, atr: ' data-ubah="atur"' },
        { k: 'alasan_ganti', l: 'Alasan ganti buku', t: 'panjang', w: 1 },
        { t: 'grup', l: 'Akun buku pelaut online' },
        { k: 'username_akun', l: 'Username akun', p: 'mis. 6201234567 atau nama.pengguna', atr: ' autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="80"', b: 'Tanpa spasi. Kata sandi akun TIDAK disimpan di FLEETIQ.' },
        { k: 'email_akun', l: 'Email akun', t: 'email', atr: ' autocomplete="off"' },
        { k: 'akun_online_terdaftar', l: '', t: 'cek', teks: 'Sudah terdaftar di layanan buku pelaut online (otomatis bila username diisi)', penuh: 1 },
        { k: 'keterangan', l: 'Keterangan', t: 'panjang', p: 'mis. buku dititip di kantor cabang, menunggu endorsement, akun terkunci…', b: 'Tampil di daftar Buku Pelaut. Maks 1000 karakter.', atr: ' maxlength="1000"' },
        { k: 'berkas_id', l: 'Scan halaman identitas', t: 'berkas', modul: 'BUKU_PELAUT' }, { k: 'catatan', l: 'Catatan internal', t: 'panjang' }
      ].filter(Boolean);
      var rec = Laci.buka({ judul: mode === 'GANTI' ? 'Ganti / perpanjang buku pelaut' : mode === 'UBAH' ? 'Koreksi buku pelaut' : 'Tambah buku pelaut', laci: true, lebar: 'lebar', atas: o.nama ? '<span class="redup kecil">' + esc(o.nama) + '</span>' : '',
        isi: (mode === 'GANTI' ? '<div class="kotak kotak-info mb">' + ikon('info') + '<div>Buku lama (' + esc(d.nomor_buku) + ') otomatis menjadi riwayat.</div></div>' : '') + '<form novalidate>' + Form.html(fields, nilai) + '</form>',
        kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
        aksi: {
          atur: function () { atur(); },
          simpan: function (btn) {
            var f = $('form', rec.el); if (!Form.cekWajib(f)) return;
            var x = Form.baca(f); if (o.crew_id) x.crew_id = o.crew_id;
            if (x.username_akun && /\s/.test(x.username_akun)) return Form.galat(f, { fields: { username_akun: 'Username tidak boleh berisi spasi.' } });
            if (x.tgl_kedaluwarsa <= x.tgl_terbit) return Form.galat(f, { fields: { tgl_kedaluwarsa: 'Harus setelah tanggal terbit.' } });
            var crew = x.crew_id;
            sibuk(btn, T('buku.simpan', { data: x, id: mode === 'BARU' ? '' : o.id, mode: mode === 'GANTI' ? 'GANTI' : '' }, { sesudah: sesudahPlus([['kru.detail', { crew_id: crew }]]) }))
              .then(function () { Laci.tutupSemua(); segarkanHalaman(); Toast.ok('Buku pelaut tersimpan.'); Kru.detail(crew, 'buku'); })
              .catch(function (er) { if (!Form.galat(f, er)) Toast.galat(er); });
          }
        } });
      Berkas.pasang(rec.el);
      function atur() { var f = $('form', rec.el), ya = $('[name=perlu_ganti_buku]', f).checked, fld = f.querySelector('[data-fld="alasan_ganti"]'); fld.classList.toggle('sembunyi', !ya); var t = $('textarea', fld); if (ya) t.setAttribute('required', ''); else t.removeAttribute('required'); }
      atur();
    };
    if (o.crew_id) lanjut([]); else Q('kru.list', {}).then(function (d) { lanjut(d.rows); }).catch(Toast.galat.bind(Toast));
  },
  /** Mutasi posisi buku (kapal ↔ kantor ↔ KSOP/KUPP). */
  mutasi: function (b) {
    var rec = Laci.buka({ judul: 'Catat mutasi posisi buku', atas: '<span class="redup kecil">' + esc(b.nama) + ' · ' + esc(b.nomor_buku) + '</span>',
      isi: '<p class="mt-s">Posisi sekarang: ' + pil('posisi', b.posisi_buku) + '</p><form novalidate>' + Form.html([
        { k: 'ke', l: 'Pindah ke', t: 'pilih', w: 1, o: opsiLabel('posisi').filter(function (x) { return x[0] !== b.posisi_buku; }) },
        { k: 'tanggal', l: 'Tanggal', t: 'tanggal', w: 1, def: hariIni() },
        { k: 'keperluan', l: 'Keperluan', p: 'mis. sijil on/off, endorsement, perpanjangan', penuh: 1 }, { k: 'petugas', l: 'Petugas / penerima' }]) + '</form>',
      kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
      aksi: { simpan: function (btn) {
        var f = $('form', rec.el); if (!Form.cekWajib(f)) return; var x = Form.baca(f); x.buku_id = b.buku_id;
        sibuk(btn, T('buku.mutasi', x, { sesudah: sesudahPlus([['buku.riwayatMutasi', { buku_id: b.buku_id }]]) })).then(function () {
          Laci.tutupSemua(); segarkanHalaman(); Toast.ok('Posisi buku diperbarui.'); Buku.detail(Object.assign({}, b, { posisi_buku: x.ke }));
        }).catch(function (er) { if (!Form.galat(f, er)) Toast.galat(er); });
      } } });
  },
  /** Laci detail buku + riwayat mutasi. b = baris buku.list (atau dari kru.detail). */
  detail: function (b) {
    var rec = Laci.buka({ judul: 'Buku pelaut ' + (b.nomor_buku || ''), laci: true, lebar: 'lebar', atas: '<span class="redup kecil">' + esc(b.nama || '') + '</span>', isi: '', kaki: '<span></span>' });
    Berkas.pasang(rec.el);
    var aktif = b.status !== 'DIGANTI' && b.status_baris !== 'DIGANTI';
    rec.setIsi('<div class="baris bungkus mb">' + (aktif ? pil('dokumen', b.status) : '<span class="pil p-pudar">Riwayat</span>') + pil('posisi', b.posisi_buku) + (b.perlu_ganti_buku === 'YA' ? '<span class="pil p-syarat">Perlu ganti buku</span>' : '') + '</div>' +
      '<div class="dl mb">' + [['Nomor buku', b.nomor_buku], ['Tempat terbit', b.tempat_terbit], ['Terbit', tgl(b.tgl_terbit)], ['Berlaku s.d.', tgl(b.tgl_kedaluwarsa) + (b.sisa != null && aktif ? ' (' + sisaTeks(b.sisa) + ')' : '')],
        ['Sijil terakhir', [b.sijil_terakhir_kapal, b.sijil_terakhir_tgl ? tgl(b.sijil_terakhir_tgl) : ''].filter(Boolean).join(' · ')], ['Akun online', b.akun_online_terdaftar === 'YA' ? 'Terdaftar' : 'Belum'],
        ['Username akun', b.username_akun ? '<span class="mono">' + esc(b.username_akun) + '</span> <button type="button" class="tbl tbl-kecil tbl-hantu tbl-ikon" data-aksi="salinUser" aria-label="Salin username" title="Salin username">' + ikon('copy', 'ik-s') + '</button>' : ''],
        ['Email akun', b.email_akun], ['Keterangan', b.keterangan], ['Alasan ganti', b.alasan_ganti], ['Catatan internal', b.catatan]].map(function (x) { return '<div><dt>' + esc(x[0]) + '</dt><dd>' + (String(x[1] || '').indexOf('<') >= 0 ? x[1] : esc(x[1] || '–')) + '</dd></div>'; }).join('') + '</div>' +
      (b.berkas_id ? '<p><a href="#" data-lihat-berkas="' + esc(b.berkas_id) + '">' + ikon('file-text', 'ik-s') + ' Lihat scan</a></p>' : '') +
      '<h3 class="serif">Riwayat posisi buku</h3><div data-mutasi><div class="skel"><i style="height:60px"></i></div></div>');
    var tombol = '<span class="isi-flex"></span>';
    if (aktif && Sesi.boleh('BUKU_PELAUT', 'ubah')) tombol += '<button class="tbl" data-aksi="ubah">' + ikon('pencil') + 'Koreksi</button><button class="tbl" data-aksi="mutasi">' + ikon('arrow-left-right') + 'Mutasi posisi</button>';
    if (aktif && Sesi.boleh('BUKU_PELAUT', 'tambah')) tombol += '<button class="tbl tbl-utama" data-aksi="ganti">' + ikon('rotate-ccw') + 'Ganti / perpanjang</button>';
    rec.kaki.innerHTML = tombol;
    rec.aksi.ubah = function () { Buku.form({ id: b.buku_id, mode: 'UBAH', data: b, crew_id: b.crew_id, nama: b.nama }); };
    rec.aksi.ganti = function () { Buku.form({ id: b.buku_id, mode: 'GANTI', data: b, crew_id: b.crew_id, nama: b.nama }); };
    rec.aksi.mutasi = function () { Buku.mutasi(b); };
    rec.aksi.salinUser = function () { salin(b.username_akun).then(function () { Toast.ok('Username disalin.'); }); };
    Q('buku.riwayatMutasi', { buku_id: b.buku_id }).then(function (rows) {
      var el = $('[data-mutasi]', rec.el); if (!el) return;
      el.innerHTML = rows.length ? '<div class="lini">' + rows.map(function (m) { return '<div><div class="kartu"><div class="baris-antara"><b>' + esc(LABEL.posisi[m.dari] || m.dari || '–') + ' → ' + esc(LABEL.posisi[m.ke] || m.ke) + '</b><span class="kecil redup">' + tgl(m.tanggal) + '</span></div><div class="kecil redup">' + esc([m.keperluan, m.petugas].filter(Boolean).join(' · ')) + '</div></div></div>'; }).join('') + '</div>' : '<p class="redup kecil">Belum ada mutasi posisi.</p>';
    }).catch(function () { });
    return rec;
  }
};

Router.daftar('buku-pelaut', {
  judul: 'Buku Pelaut', kerangka: 'tabel',
  muat: function () { return [['buku.list', {}]]; },
  render: function (ctx) {
    return Q('buku.list', {}).then(function (d) {
      if (ctx.basi()) return;
      var q = ctx.q, R = d.ringkas;
      if (d.boleh.tambah) Data.prefetch([['kru.list', {}]]);
      var kpi = function (v, label, kls, n) { return '<a href="#" class="kartu kpi ' + kls + (q.f === v ? ' aktif-kpi' : '') + '" data-aksi="kpi" data-v="' + v + '"><b>' + n + '</b><span>' + label + '</span></a>'; };
      ctx.el.innerHTML = '<div class="kepala-hal"><div><h1>Buku Pelaut</h1><p>Masa berlaku, posisi fisik buku, dan kebutuhan ganti buku seluruh kru.</p></div><div class="baris bungkus">' +
        '<button class="tbl" data-aksi="ekspor">' + ikon('download') + 'Ekspor</button>' + (d.boleh.tambah ? '<button class="tbl tbl-utama" data-aksi="tambah">' + ikon('plus') + 'Tambah Buku</button>' : '') + '</div></div>' +
        '<div class="grid g4 kpi-grid mb">' + kpi('akan', 'Akan kedaluwarsa', 'syarat', R.akan) + kpi('lewat', 'Kedaluwarsa', 'tidak', R.kedaluwarsa) + kpi('ganti', 'Perlu ganti buku', '', R.ganti) + kpi('instansi', 'Di KSOP / KUPP', '', R.di_instansi) + '</div>' +
        '<div class="kartu filter-bar mb">' + (Sesi.boot.kapal.length > 1 ? pilihFilter('kapal_id', 'Kapal', opsiKapal(), q.kapal_id) : '') +
          pilihFilter('posisi', 'Posisi buku', opsiLabel('posisi'), q.posisi) + pilihFilter('akun', 'Akun online', [['ADA', 'Username terisi'], ['BELUM', 'Belum ada username']], q.akun) + cariFilter(q.q, 'Cari nama / nomor buku / username / keterangan') +
          '<button class="tbl tbl-kecil" data-aksi="segarkan">' + ikon('refresh-cw', 'ik-s') + 'Segarkan</button></div>' +
        '<div class="kartu mb" data-tabel></div>' +
        (d.tanpa_buku.length ? '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('circle-alert') + 'Kru aktif tanpa data buku pelaut (' + d.tanpa_buku.length + ')</h3></div><div class="kartu-isi" data-tanpa></div></section>' : '');
      var saring = function () {
        var t = (q.q || '').toLowerCase();
        return d.rows.filter(function (r) {
          if (q.kapal_id && r.kapal_id !== q.kapal_id) return false;
          if (q.posisi && r.posisi_buku !== q.posisi) return false;
          if (q.akun === 'ADA' && !r.username_akun) return false;
          if (q.akun === 'BELUM' && r.username_akun) return false;
          if (q.f === 'akan' && r.status !== 'AKAN_KEDALUWARSA') return false;
          if (q.f === 'lewat' && r.status !== 'KEDALUWARSA') return false;
          if (q.f === 'ganti' && r.perlu_ganti_buku !== 'YA') return false;
          if (q.f === 'instansi' && r.posisi_buku !== 'DI_KSOP' && r.posisi_buku !== 'DI_KUPP') return false;
          if (t && (r.nama + ' ' + r.nomor_buku + ' ' + r.kode_pelaut + ' ' + (r.username_akun || '') + ' ' + (r.email_akun || '') + ' ' + (r.keterangan || '')).toLowerCase().indexOf(t) < 0) return false;
          return true;
        });
      };
      var tabel = Tabel.pasang($('[data-tabel]', ctx.el), { id: 'buku', rows: saring(), klik: function (r) { Buku.detail(r); }, kolom: [
        { k: 'nama', l: 'Kru', f: function (r) { return '<span class="sel-utama">' + esc(r.nama) + '</span><span class="sub">' + esc(r.kode_pelaut || '') + '</span>'; } },
        { k: 'username_akun', l: 'Username akun', f: function (r) { return r.username_akun ? '<span class="mono">' + esc(r.username_akun) + '</span>' + (r.email_akun ? '<span class="sub">' + esc(r.email_akun) + '</span>' : '') : '<span class="redup">' + (r.email_akun ? esc(r.email_akun) : '–') + '</span>'; } },
        { k: 'nomor_buku', l: 'Nomor buku', f: function (r) { return '<span class="mono">' + esc(r.nomor_buku) + '</span>'; } },
        { k: 'nama_kapal', l: 'Kapal', f: function (r) { return r.nama_kapal ? esc(namaKapalPendek(r.nama_kapal)) + '<span class="sub">' + esc((Sesi.peta.jabatan[r.kode_jabatan] || {}).nama || '') + '</span>' : '<span class="redup">–</span>'; } },
        { k: 'sisa', l: 'Berlaku s.d.', nilai: function (r) { return r.sisa == null ? 99999 : r.sisa; }, f: function (r) { return '<span class="nowrap">' + tgl(r.tgl_kedaluwarsa) + '</span><span class="sub" style="color:' + (r.sisa < 0 ? 'var(--brick)' : r.sisa <= 60 ? '#8a6a10' : 'inherit') + '">' + sisaTeks(r.sisa) + '</span>'; } },
        { k: 'posisi_buku', l: 'Posisi', f: function (r) { return pil('posisi', r.posisi_buku); } },
        { k: 'status', l: 'Status', f: function (r) { return pil('dokumen', r.status) + (r.perlu_ganti_buku === 'YA' ? ' <span class="pil p-syarat">Ganti</span>' : ''); } },
        { k: 'keterangan', l: 'Keterangan', f: function (r) { return r.keterangan ? '<span class="potong-2" title="' + esc(r.keterangan) + '">' + esc(r.keterangan) + '</span>' : '<span class="redup">–</span>'; } },
        { k: 'aksi', l: '', urut: false, f: function (r) { return d.boleh.ubah ? '<button class="tbl tbl-kecil tbl-hantu" data-aksi="mutasi" data-id="' + esc(r.buku_id) + '" title="Catat mutasi posisi">' + ikon('arrow-left-right', 'ik-s') + 'Mutasi</button>' : ''; } }
      ], kosong: Kosong.html('book-user', 'Tidak ada buku pelaut', 'Ubah filter atau tambahkan data buku pelaut.') });
      if (d.tanpa_buku.length) Tabel.pasang($('[data-tanpa]', ctx.el), { id: 'tanpaBuku', rows: d.tanpa_buku, batas: 20, padat: true, klik: function (r) { Kru.detail(r.crew_id, 'buku'); }, kolom: [
        { k: 'nama', l: 'Kru', f: function (r) { return '<span class="sel-utama">' + esc(r.nama) + '</span>'; } }, { k: 'nama_kapal', l: 'Kapal', f: function (r) { return esc(r.nama_kapal || '–'); } },
        { k: 'x', l: '', urut: false, f: function (r) { return d.boleh.tambah ? '<button class="tbl tbl-kecil" data-aksi="tambahUntuk" data-id="' + esc(r.crew_id) + '" data-nama="' + esc(r.nama) + '">' + ikon('plus', 'ik-s') + 'Tambah</button>' : ''; } }] });
      var ubahQ = function (p) { gantiQ(ctx, Object.assign({}, q, p)); q = ctx.q; };
      ctx.aksi.saring = function (el) { var p = {}; p[el.name] = el.value; ubahQ(p); tabel.set(saring()); };
      ctx.aksi.cari = debounce(function (el) { ubahQ({ q: el.value }); tabel.set(saring()); }, 160);
      ctx.aksi.kpi = function (el) { var v = el.getAttribute('data-v'); ubahQ({ f: q.f === v ? '' : v }); ctx.muatUlang(); };
      ctx.aksi.tambah = function () { Buku.form(); };
      ctx.aksi.tambahUntuk = function (el) { Buku.form({ crew_id: el.getAttribute('data-id'), nama: el.getAttribute('data-nama') }); };
      ctx.aksi.mutasi = function (el) { var r = d.rows.filter(function (x) { return x.buku_id === el.getAttribute('data-id'); })[0]; if (r) Buku.mutasi(r); };
      ctx.aksi.segarkan = function (el) { sibuk(el, Q('buku.list', {}, { paksa: true })).then(function () { ctx.muatUlang(); Toast.ok('Data diperbarui.'); }).catch(Toast.galat.bind(Toast)); };
      ctx.aksi.ekspor = function (el) {
        Ekspor.menu(el, function () {
          var rows = saring();
          return { judul: 'Monitoring Buku Pelaut', lanskap: true, nama: 'Buku_Pelaut_' + hariIni(), meta: [['Per tanggal', tgl(hariIni(), true)], ['Jumlah', rows.length]],
            bagian: [{ judul: 'Ringkasan', kv: [['Total', R.total], ['Akan kedaluwarsa', R.akan], ['Kedaluwarsa', R.kedaluwarsa], ['Perlu ganti buku', R.ganti], ['Di KSOP/KUPP', R.di_instansi], ['Kru tanpa buku', d.tanpa_buku.length]] },
              { judul: 'Buku pelaut', waMaks: 50, tabel: { kepala: ['Nama', 'Kode pelaut', 'Username akun', 'Email akun', 'Nomor buku', 'Kapal', 'Berlaku s.d.', 'Sisa hari', 'Posisi', 'Status', 'Perlu ganti', 'Keterangan'],
                baris: rows.map(function (r) { return [r.nama, r.kode_pelaut, r.username_akun || '', r.email_akun || '', r.nomor_buku, r.nama_kapal, r.tgl_kedaluwarsa, r.sisa == null ? '' : r.sisa, LABEL.posisi[r.posisi_buku] || r.posisi_buku, LABEL.dokumen[r.status] || r.status, r.perlu_ganti_buku === 'YA' ? 'Ya' : '', r.keterangan || '']; }) } }] };
        }, { modul: 'BUKU_PELAUT' });
      };
    });
  }
});
