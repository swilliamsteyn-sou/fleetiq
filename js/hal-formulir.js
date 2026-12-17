/* FLEETIQ v2.4 — Template Formulir (khusus Super Admin).
 *  #/formulir          : daftar jenis inspeksi + formulirnya; tambah jenis inspeksi baru (dengan formulir & checklist sendiri).
 *  #/formulir/KODE     : editor satu jenis. Tab "Kop & identitas" (logo, judul, nomor dokumen, edisi, revisi, berlaku, footer, lembar lain,
 *                        penanda tangan, opsi cetak) dengan pratinjau kop; tab "Isi checklist" (bagian & item); tab "Riwayat versi".
 *  Perubahan selalu ke DRAF; "Terbitkan" menjadikannya versi aktif. Inspeksi lama tetap memakai versi formulir & checklist saat dibuat. */
'use strict';

var HalFormulir = {
  /** Kompres logo ke PNG/JPEG kecil (maks ±32 KB base64) agar muat satu sel Sheets. */
  kompresLogo: function (file) {
    return new Promise(function (ok, gagal) {
      if (!/^image\//.test(file.type)) return gagal(new ApiError('VALIDATION', 'Pilih gambar PNG atau JPG.'));
      var r = new FileReader(); r.onerror = gagal;
      r.onload = function () {
        var img = new Image(); img.onerror = function () { gagal(new ApiError('VALIDATION', 'Gambar tidak dapat dibaca.')); };
        img.onload = function () {
          var coba = function (maks) {
            var s = Math.min(1, maks / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
            var g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);
            var png = c.toDataURL('image/png'); if (png.length <= 43000) return png;
            var c2 = document.createElement('canvas'); c2.width = c.width; c2.height = c.height; var g2 = c2.getContext('2d'); g2.fillStyle = '#fff'; g2.fillRect(0, 0, c2.width, c2.height); g2.drawImage(c, 0, 0);
            var jpg = c2.toDataURL('image/jpeg', 0.88); if (jpg.length <= 43000) return jpg;
            return maks > 120 ? coba(Math.round(maks * 0.8)) : jpg;
          };
          ok(coba(420));
        };
        img.src = r.result;
      };
      r.readAsDataURL(file);
    });
  },
  tagVersi: function (st) { return '<span class="fm-versi-tag ' + (st === 'AKTIF' ? 'aktif' : st === 'DRAF' ? 'draf' : '') + '">' + esc({ AKTIF: 'Aktif', DRAF: 'Draf', ARSIP: 'Arsip', BAWAAN: 'Bawaan' }[st] || st) + '</span>'; },

  /* ---------------- daftar ---------------- */
  daftar: function (ctx) {
    return Q('formulir.list', {}, { paksa: true }).then(function (d) {
      if (ctx.basi()) return;
      ctx.el.innerHTML = '<div class="kepala-hal"><div><h1>Template Formulir</h1><p>Atur kop, logo, nomor dokumen, revisi, penanda tangan, dan isi checklist setiap jenis inspeksi. Perubahan berlaku untuk inspeksi baru setelah diterbitkan; laporan lama tetap memakai versinya.</p></div>' +
        '<div class="baris bungkus">' + (d.super_admin ? '<button class="tbl tbl-utama" data-aksi="jenisBaru">' + ikon('plus') + 'Jenis inspeksi baru</button>' : '') + '</div></div>' +
        '<div class="fm-grid">' + d.jenis.map(function (j) {
          return '<section class="kartu fm-kartu' + (j.aktif ? '' : ' nonaktif') + '"><div class="baris-antara"><div class="baris">' + ikon(j.ikon || 'clipboard-check') + '<h3>' + esc(j.nama) + '</h3></div><span class="lencana">' + esc(j.kode) + '</span></div>' +
            '<div class="meta"><span>Judul</span><b>' + esc(j.judul || '–') + '</b><span>No. dokumen</span><b>' + esc(j.nomor_dokumen || '–') + (j.revisi ? ' · Rev. ' + esc(j.revisi) : '') + '</b>' +
            '<span>Tata letak</span><b>' + esc(d.tata_letak[j.tata_letak] || j.tata_letak) + '</b><span>Formulir</span><b>' + (j.versi_aktif ? 'v' + esc(j.versi_aktif) + ' ' + HalFormulir.tagVersi('AKTIF') : '–') + (j.versi_draf ? ' v' + esc(j.versi_draf) + ' ' + HalFormulir.tagVersi('DRAF') : '') + '</b>' +
            '<span>Checklist</span><b>' + (j.tata_letak === 'UMUM' && !j.jumlah_item ? 'Bebas (temuan bebas)' : esc(j.jumlah_item) + ' item · versi ' + esc(j.template_versi || '–')) + '</b><span>Dipakai</span><b>' + esc(j.jumlah_inspeksi) + ' inspeksi</b></div>' +
            '<div class="baris bungkus mt-s"><a class="tbl tbl-utama tbl-kecil" href="#/formulir/' + encodeURIComponent(j.kode) + '">' + ikon('pencil', 'ik-s') + 'Atur template</a>' +
            (d.super_admin ? '<button class="tbl tbl-kecil" data-aksi="ubahJenis" data-k="' + esc(j.kode) + '">' + ikon('settings', 'ik-s') + 'Jenis</button>' : '') + '</div></section>';
        }).join('') + '</div>';
      ctx.aksi.jenisBaru = function () { HalFormulir.modalJenis(null, d); };
      ctx.aksi.ubahJenis = function (el) { HalFormulir.modalJenis(d.jenis.filter(function (j) { return j.kode === el.getAttribute('data-k'); })[0], d); };
    });
  },
  modalJenis: function (j, d) {
    var baru = !j;
    var rec = Laci.buka({ judul: baru ? 'Jenis inspeksi baru' : 'Ubah jenis ' + j.kode, lebar: 'lebar',
      isi: '<form novalidate>' + Form.html([
        { k: 'kode', l: 'Kode', t: 'kode', w: 1, p: 'mis. ISM, ISPS, BNK', nonaktif: !baru, b: '2–8 huruf/angka kapital. Menjadi awalan nomor inspeksi (INS-KODE-…).' },
        { k: 'nama', l: 'Nama jenis inspeksi', w: 1, p: 'mis. Inspeksi ISM Code' },
        { k: 'singkatan', l: 'Nama pendek (filter & lencana)', p: 'mis. ISM' },
        { k: 'tata_letak', l: 'Tata letak cetak', t: 'pilih', kosong: false, o: Object.keys(d.tata_letak).map(function (k) { return [k, d.tata_letak[k]]; }), def: 'UMUM', b: 'Jenis baru biasanya memakai "Formulir umum": kop + tabel checklist + pengesahan.' },
        { k: 'deskripsi', l: 'Keterangan', t: 'panjang' },
        baru ? { k: 'grup1', t: 'grup', l: 'Formulir & checklist awal' } : null,
        baru ? { k: 'salin_dari', l: 'Salin item checklist dari', t: 'pilih', kosong: '— Mulai kosong —', o: d.jenis.map(function (x) { return [x.kode, x.nama + ' (' + x.jumlah_item + ' item)']; }) } : null,
        baru ? { k: 'salin_kop', l: '', t: 'cek', teks: 'Salin juga logo, perusahaan, footer, dan penanda tangan dari jenis tersebut' } : null,
        baru ? { k: 'nomor_dokumen', l: 'Nomor dokumen', p: 'mis. NR-305.00.01' } : null,
        baru ? { k: 'revisi', l: 'Revisi', p: '00', def: '00' } : null,
        baru ? { k: 'tgl_berlaku', l: 'Berlaku efektif', t: 'tanggal', def: hariIni() } : null,
        !baru ? { k: 'aktif', l: '', t: 'saklar', teks: 'Aktif (dapat dipilih saat membuat inspeksi)' } : null,
        { k: 'urutan', l: 'Urutan tampil', t: 'angka', def: baru ? 50 : j.urutan }
      ].filter(Boolean), baru ? {} : { kode: j.kode, nama: j.nama, singkatan: j.singkatan, tata_letak: j.tata_letak, deskripsi: j.deskripsi, aktif: j.aktif ? 'YA' : '', urutan: j.urutan }) + '</form>',
      kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + (baru ? 'Buat jenis inspeksi' : 'Simpan') + '</button>',
      aksi: { simpan: function (btn) {
        var f = $('form', rec.el); if (!Form.cekWajib(f)) return; var x = Form.baca(f);
        if (!baru) { x.kode = j.kode; x.aktif = x.aktif === 'YA' ? 'YA' : 'TIDAK'; } else x.salin_kop = x.salin_kop === 'YA';
        sibuk(btn, T('jenis.simpan', { data: x, baru: baru }, { sesudah: [] })).then(function (r) {
          rec.tutup(); Toast.ok(baru ? 'Jenis inspeksi ' + r.kode + ' dibuat' + (r.item ? ' dengan ' + r.item + ' item checklist' : '') + '.' : 'Jenis inspeksi tersimpan.');
          return Q('auth.boot', {}, { paksa: true }).then(function (b) { Sesi.terapkanBoot(b); Shell.gambarMenu(); if (baru) location.hash = '#/formulir/' + encodeURIComponent(r.kode); else Router.ctx.muatUlang(); });
        }).catch(function (er) { if (!Form.galat(f, er)) Toast.galat(er); });
      } } });
  },

  /* ---------------- editor ---------------- */
  editor: function (ctx) {
    var kode = ctx.param[0], tab = ctx.q.tab || 'kop';
    return Q('formulir.detail', ctx.q.versi ? { kode: kode, versi: ctx.q.versi } : { kode: kode }, { paksa: true }).then(function (d) {
      if (ctx.basi()) return;
      var f = d.formulir || {}, draf = f.status === 'DRAF' && d.super_admin, st = ctx.st[kode] = ctx.st[kode] || {};
      var adaDraf = d.versi.some(function (v) { return v.status === 'DRAF'; });
      ctx.el.innerHTML = '<div class="remah"><a href="#/formulir">Template Formulir</a> › <span>' + esc(d.jenis.nama) + '</span></div>' +
        '<div class="kepala-hal"><div><h1>' + esc(d.jenis.nama) + ' <span class="lencana">' + esc(kode) + '</span></h1><p>Formulir v' + esc(f.versi || '–') + ' ' + HalFormulir.tagVersi(f.status) + ' · checklist versi ' + esc(f.template_versi_efektif || '–') + (f.diterbitkan_pada ? ' · terbit ' + esc(tglJam(f.diterbitkan_pada)) : '') + '</p></div>' +
        '<div class="baris bungkus">' + (d.super_admin ? (draf ? '<button class="tbl tbl-hantu" data-aksi="buang">' + ikon('trash-2') + 'Buang draf</button><button class="tbl tbl-hijau" data-aksi="terbit">' + ikon('shield-check') + 'Terbitkan v' + esc(f.versi) + '</button>'
          : (adaDraf ? '<a class="tbl tbl-utama" href="#/formulir/' + encodeURIComponent(kode) + '">' + ikon('pencil') + 'Lanjutkan draf</a>' : '<button class="tbl tbl-utama" data-aksi="buatDraf">' + ikon('plus') + 'Buat versi baru (draf)</button>')) : '') + '</div></div>' +
        (f.status !== 'DRAF' && d.super_admin ? '<div class="kotak kotak-info mb">' + ikon('lock') + '<div>Anda melihat versi <b>' + esc(f.status === 'AKTIF' ? 'aktif' : 'arsip') + '</b> (hanya baca). Untuk mengubah kop atau isi checklist, buat versi baru (draf), ubah, lalu terbitkan. Inspeksi yang sudah dibuat tidak berubah.</div></div>' : '') +
        (draf && d.checklist_terbaru && f.template_versi && d.checklist_terbaru !== f.template_versi && !/-r\d+$/.test(f.template_versi) ? '<div class="kotak kotak-peringatan mb">' + ikon('info') + '<div>Ada checklist versi lebih baru dari impor katalog: <b>' + esc(d.checklist_terbaru) + '</b>. <button class="tbl tbl-kecil" data-aksi="pakaiTerbaru">Pakai versi ' + esc(d.checklist_terbaru) + '</button></div></div>' : '') +
        '<div class="segmen mb">' + [['kop', 'layout-template', 'Kop & identitas'], ['isi', 'list-checks', 'Isi checklist'], ['versi', 'history', 'Riwayat versi']].map(function (t) { return '<button data-aksi="tab" data-v="' + t[0] + '" class="' + (tab === t[0] ? 'aktif' : '') + '">' + ikon(t[1], 'ik-s') + t[2] + '</button>'; }).join('') + '</div>' +
        '<div data-tab></div>';
      var A = ctx.aksi, wadah = $('[data-tab]', ctx.el);
      A.tab = function (el) { var q = Object.assign({}, ctx.q, { tab: el.getAttribute('data-v') }); ctx.pergi(q); };
      A.buatDraf = function (btn) { sibuk(btn, T('formulir.buatDraf', { kode: kode }, { sesudah: [] })).then(function () { Toast.ok('Draf versi baru dibuat. Silakan ubah lalu terbitkan.'); ctx.pergi({ tab: tab }); }).catch(Toast.galat.bind(Toast)); };
      A.buang = function () { Laci.konfirmasi({ judul: 'Buang draf v' + f.versi + '?', pesan: 'Semua perubahan pada draf ini (kop dan isi checklist) dihapus. Versi aktif tidak berubah.', ya: 'Buang draf', bahaya: true }).then(function (ok) { if (ok) T('formulir.buangDraf', { kode: kode }, { sesudah: [] }).then(function () { Toast.ok('Draf dibuang.'); ctx.pergi({ tab: tab }); }).catch(Toast.galat.bind(Toast)); }); };
      A.terbit = function () {
        var rec = Laci.buka({ judul: 'Terbitkan formulir v' + f.versi + '?', isi: '<p>Versi ini menjadi formulir aktif ' + esc(d.jenis.nama) + '. Inspeksi <b>baru</b> memakai kop dan checklist versi ini; inspeksi yang sudah ada tetap memakai versinya.</p><form novalidate>' + Form.html([{ k: 'catatan', l: 'Catatan perubahan', t: 'panjang', p: 'mis. Revisi 06: tambah item pemeriksaan CCTV', def: f.catatan_perubahan }]) + '</form>',
          kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-hijau" data-aksi="ya">' + ikon('shield-check') + 'Terbitkan</button>',
          aksi: { ya: function (btn) { var simpan = HalFormulir._simpanKop ? HalFormulir._simpanKop(true) : Promise.resolve(); sibuk(btn, simpan.then(function () { return T('formulir.terbitkan', { kode: kode, catatan: Form.baca($('form', rec.el)).catatan }, { sesudah: [] }); })).then(function (r) { rec.tutup(); Toast.ok('Formulir v' + r.versi + ' aktif (checklist ' + r.template_versi + ').'); ctx.pergi({ tab: tab }); }).catch(Toast.galat.bind(Toast)); } } });
      };
      A.pakaiTerbaru = function (btn) { sibuk(btn, T('formulir.simpan', { kode: kode, data: { template_versi: d.checklist_terbaru } }, { sesudah: [] })).then(function () { Toast.ok('Draf memakai checklist ' + d.checklist_terbaru + '.'); ctx.muatUlang(); }).catch(Toast.galat.bind(Toast)); };
      HalFormulir._simpanKop = null;
      if (tab === 'isi') return HalFormulir.tabIsi(ctx, d, wadah, draf, st);
      if (tab === 'versi') return HalFormulir.tabVersi(ctx, d, wadah);
      return HalFormulir.tabKop(ctx, d, wadah, draf, st);
    });
  },

  tabKop: function (ctx, d, el, draf, st) {
    var f = d.formulir || {}, kode = d.jenis.kode;
    var data = st.kop && st.kop.versi === f.versi ? st.kop : { versi: f.versi, logo: f.logo, logo_kanan: f.logo_kanan, lembar: (f.lembar || []).slice(), penanda_tangan: (f.penanda_tangan || []).slice() };
    st.kop = data;
    var ro = !draf, peran = Object.keys(d.peran_ttd).map(function (k) { return [k, d.peran_ttd[k]]; });
    var logoKotak = function (k, judul) { return '<div class="fld"><label>' + judul + '</label><div class="fm-logo"><div class="kotak-logo">' + (data[k] ? '<img src="' + esc(data[k]) + '" alt="">' : '<span class="redup kecil">Tanpa logo</span>') + '</div>' +
      (ro ? '' : '<label class="tbl tbl-kecil">' + ikon('upload', 'ik-s') + 'Pilih gambar<input type="file" accept="image/png,image/jpeg" hidden data-ubah="logo" data-k="' + k + '"></label>' + (data[k] ? '<button type="button" class="tbl tbl-kecil tbl-hantu" data-aksi="hapusLogo" data-k="' + k + '">' + ikon('trash-2', 'ik-s') + 'Hapus</button>' : '')) + '</div></div>'; };
    var lembarHtml = function () { return data.lembar.map(function (l, i) { return '<div class="fm-daftar-baris" data-lembar="' + i + '">' + [['judul', 'Judul lembar'], ['nomor_dokumen', 'No. dokumen'], ['edisi', 'Edisi'], ['revisi', 'Revisi']].map(function (x) { return '<div class="fld"><label class="kecil">' + x[1] + '</label><input class="in" data-ketik="lembar" data-i="' + i + '" data-f="' + x[0] + '" value="' + esc(l[x[0]] || '') + '"' + (ro ? ' disabled' : '') + '></div>'; }).join('') +
      '<div class="fld"><label class="kecil">Berlaku</label><input class="in" type="date" data-ketik="lembar" data-i="' + i + '" data-f="tgl_berlaku" value="' + esc(l.tgl_berlaku || '') + '"' + (ro ? ' disabled' : '') + '></div>' + (ro ? '<span></span>' : '<button type="button" class="tbl tbl-hantu tbl-ikon" data-aksi="hapusLembar" data-i="' + i + '" aria-label="Hapus">' + ikon('trash-2') + '</button>') + '</div>'; }).join('') || '<p class="redup kecil">Tidak ada lembar lain.</p>'; };
    var ttdHtml = function () { return data.penanda_tangan.map(function (t, i) { return '<div class="fm-daftar-baris" data-ttd="' + i + '"><div class="fld"><label class="kecil">Peran</label><select class="in" data-ketik="ttd" data-i="' + i + '" data-f="peran"' + (ro ? ' disabled' : '') + '>' + peran.map(function (p) { return '<option value="' + p[0] + '"' + (p[0] === t.peran ? ' selected' : '') + '>' + esc(p[1]) + '</option>'; }).join('') + '</select></div>' +
      [['label', 'Keterangan (mis. Mengetahui)'], ['jabatan', 'Jabatan'], ['nama', 'Nama tetap (khusus "Lainnya")']].map(function (x) { return '<div class="fld"><label class="kecil">' + x[1] + '</label><input class="in" data-ketik="ttd" data-i="' + i + '" data-f="' + x[0] + '" value="' + esc(t[x[0]] || '') + '"' + (ro ? ' disabled' : '') + '></div>'; }).join('') +
      (ro ? '<span></span>' : '<div class="fm-item-aksi"><button type="button" class="tbl tbl-hantu tbl-ikon" data-aksi="geserTtd" data-i="' + i + '" data-d="-1" aria-label="Naik">' + ikon('arrow-up', 'ik-s') + '</button><button type="button" class="tbl tbl-hantu tbl-ikon" data-aksi="hapusTtd" data-i="' + i + '" aria-label="Hapus">' + ikon('trash-2', 'ik-s') + '</button></div>') + '</div>'; }).join(''); };
    var op = f.opsi || {};
    el.innerHTML = '<div class="fm-tata"><section class="kartu"><div class="kartu-isi"><form novalidate data-kop>' + Form.html([
      { k: 'g1', t: 'grup', l: 'Kop formulir' },
      { k: 'judul', l: 'Judul formulir', w: 1, penuh: 1, p: 'mis. CHECKLIST INSPEKSI KONDISI KAPAL' },
      { k: 'sub_judul', l: 'Sub judul', penuh: 1, p: 'opsional' },
      { k: 'perusahaan', l: 'Nama perusahaan', p: 'tampil bila tanpa logo' }, { k: 'unit', l: 'Unit / divisi', p: 'opsional' },
      { k: 'nomor_dokumen', l: 'Nomor dokumen', p: 'mis. TF-101.00.01' }, { k: 'edisi', l: 'Edisi', p: 'kosongkan bila tidak ada' },
      { k: 'revisi', l: 'Revisi', p: 'mis. 05' }, { k: 'tgl_berlaku', l: 'Berlaku efektif', t: 'tanggal' },
      { k: 'logo1', t: 'html', html: logoKotak('logo', 'Logo kiri') }, { k: 'logo2', t: 'html', html: logoKotak('logo_kanan', 'Logo kanan (opsional)') },
      { k: 'g2', t: 'grup', l: 'Footer' },
      { k: 'footer_kiri', l: 'Footer kiri', p: 'mis. Dilarang mengcopy / menyebarluaskan tanpa izin MR dan DPA', penuh: 1 },
      { k: 'footer_tengah', l: 'Footer tengah' }, { k: 'footer_kanan', l: 'Footer kanan' },
      { k: 'g3', t: 'grup', l: 'Cetak' },
      { k: 'tata_letak', l: 'Tata letak', t: 'pilih', kosong: false, o: Object.keys(d.tata_letak).map(function (k) { return [k, d.tata_letak[k]]; }), b: 'KDK, NR301 (SPM), dan VOTE mengikuti formulir referensi; "Formulir umum" untuk jenis baru.' },
      { k: 'kertas', l: 'Ukuran kertas', t: 'pilih', kosong: false, o: [['A4', 'A4'], ['F4', 'F4 / Folio'], ['LETTER', 'Letter']], def: op.kertas },
      { k: 'orientasi', l: 'Orientasi', t: 'pilih', kosong: false, o: [['POTRAIT', 'Tegak'], ['LANSKAP', 'Mendatar']], def: op.orientasi },
      { k: 'kolom_na', l: '', t: 'cek', teks: 'Tampilkan kolom N/A', def: op.kolom_na },
      { k: 'bukti', l: '', t: 'cek', teks: 'Tampilkan kolom bukti & lampiran foto', def: op.bukti },
      { k: 'qr', l: '', t: 'cek', teks: 'QR verifikasi di akhir dokumen', def: op.qr }
    ].map(function (x) { if (ro && x.t !== 'grup' && x.t !== 'html') x.nonaktif = true; return x; }), data.nilai || f) + '</form>' +
      '<div class="form-grup mt">Lembar lain dalam satu jenis (mis. Formulir Laporan TF-101.00.03)</div><div data-lembar-daftar class="mt-s">' + lembarHtml() + '</div>' + (ro ? '' : '<button type="button" class="tbl tbl-kecil" data-aksi="tambahLembar">' + ikon('plus', 'ik-s') + 'Tambah lembar</button>') +
      '<div class="form-grup mt">Penanda tangan (urutan kiri ke kanan, di akhir dokumen)</div><div data-ttd-daftar class="mt-s">' + ttdHtml() + '</div>' + (ro ? '' : '<button type="button" class="tbl tbl-kecil" data-aksi="tambahTtd">' + ikon('plus', 'ik-s') + 'Tambah penanda tangan</button>') +
      (ro ? '' : '<div class="baris mt"><span class="isi-flex"></span><button class="tbl tbl-utama" data-aksi="simpanKop">' + ikon('save') + 'Simpan draf</button></div>') +
      '</div></section><aside class="fm-pratinjau"><div class="kartu"><div class="kartu-isi"><div class="baris-antara mb-s"><b>Pratinjau kop</b><span class="redup kecil">Halaman 1 dari n</span></div><div data-pratinjau style="background:#fff;padding:10px;border:1px solid var(--sand);border-radius:8px;overflow:auto"></div></div></div></aside></div>';
    var form = $('[data-kop]', el);
    var baca = function () {
      var x = Form.baca(form);
      return { judul: x.judul, sub_judul: x.sub_judul, perusahaan: x.perusahaan, unit: x.unit, nomor_dokumen: x.nomor_dokumen, edisi: x.edisi, revisi: x.revisi, tgl_berlaku: x.tgl_berlaku, footer_kiri: x.footer_kiri, footer_tengah: x.footer_tengah, footer_kanan: x.footer_kanan, tata_letak: x.tata_letak,
        logo: data.logo || '', logo_kanan: data.logo_kanan || '', lembar: data.lembar, penanda_tangan: data.penanda_tangan, opsi: { kertas: x.kertas, orientasi: x.orientasi, kolom_na: x.kolom_na === 'YA', bukti: x.bukti === 'YA', qr: x.qr === 'YA' } };
    };
    var pratinjau = function () {
      var x = baca(), ttd = (x.penanda_tangan || []).map(function (t) { return '<td style="border:1px solid #000;text-align:center;padding:4px;height:70px;vertical-align:top;font:10px Arial">' + esc(t.label || d.peran_ttd[t.peran] || '') + '<br>' + esc(t.jabatan || '') + '<div style="height:26px"></div><u>' + esc(t.nama || '(nama)') + '</u></td>'; }).join('');
      $('[data-pratinjau]', el).innerHTML = Formulir.kopHtml(x, null, '1 dari n') + (x.lembar || []).map(function (l) { return '<div class="redup kecil" style="margin:8px 0 4px">Lembar: ' + esc(l.judul) + '</div>' + Formulir.kopHtml(x, l, '1 dari n'); }).join('') +
        '<div style="font:10px Arial;color:#555;margin:10px 0">… identitas, checklist per bagian (kolom opsi ✓' + (x.opsi.kolom_na ? ', N/A' : '') + ', keterangan' + (x.opsi.bukti ? ', bukti' : '') + '), ringkasan, temuan, lampiran …</div>' +
        (ttd ? '<table style="width:100%;border-collapse:collapse"><tr>' + ttd + '</tr></table>' : '') + (x.opsi.qr ? '<div style="font:10px Arial;margin-top:6px">▣ QR verifikasi keaslian</div>' : '') + Formulir.kakiHtml(x);
    };
    pratinjau();
    var A = ctx.aksi, segarBaris = function () { $('[data-lembar-daftar]', el).innerHTML = lembarHtml(); $('[data-ttd-daftar]', el).innerHTML = ttdHtml(); pratinjau(); };
    form.addEventListener('input', debounce(pratinjau, 200)); form.addEventListener('change', pratinjau);
    var ingat = function () { data.nilai = Form.baca(form); };
    A.logo = function (inp) { var file = inp.files && inp.files[0]; if (!file) return; ingat(); HalFormulir.kompresLogo(file).then(function (u) { data[inp.getAttribute('data-k')] = u; HalFormulir.tabKop(ctx, d, el, draf, st); }).catch(Toast.galat.bind(Toast)); };
    A.hapusLogo = function (b) { ingat(); data[b.getAttribute('data-k')] = ''; HalFormulir.tabKop(ctx, d, el, draf, st); };
    A.lembar = function (inp) { data.lembar[+inp.getAttribute('data-i')][inp.getAttribute('data-f')] = inp.value; pratinjau(); };
    A.ttd = function (inp) { data.penanda_tangan[+inp.getAttribute('data-i')][inp.getAttribute('data-f')] = inp.value; pratinjau(); };
    A.tambahLembar = function () { if (data.lembar.length >= 6) return Toast.awas('Maksimal 6 lembar.'); data.lembar.push({ kode: 'LEMBAR' + (data.lembar.length + 1), judul: '', nomor_dokumen: '', edisi: '', revisi: '', tgl_berlaku: '' }); segarBaris(); };
    A.hapusLembar = function (b) { data.lembar.splice(+b.getAttribute('data-i'), 1); segarBaris(); };
    A.tambahTtd = function () { if (data.penanda_tangan.length >= 6) return Toast.awas('Maksimal 6 penanda tangan.'); data.penanda_tangan.push({ peran: 'LAINNYA', label: '', jabatan: '', nama: '' }); segarBaris(); };
    A.hapusTtd = function (b) { data.penanda_tangan.splice(+b.getAttribute('data-i'), 1); segarBaris(); };
    A.geserTtd = function (b) { var i = +b.getAttribute('data-i'); if (i <= 0) return; var t = data.penanda_tangan[i]; data.penanda_tangan[i] = data.penanda_tangan[i - 1]; data.penanda_tangan[i - 1] = t; segarBaris(); };
    var simpan = function (diam) {
      if (ro) return Promise.resolve();
      var x = baca(); if (!x.judul) { Form.galat(form, { fields: { judul: 'Judul wajib.' } }); return Promise.reject(new ApiError('VALIDATION', 'Judul formulir wajib.')); }
      x.lembar = x.lembar.filter(function (l) { return l.judul; });
      return T('formulir.simpan', { kode: kode, data: x }, { sesudah: [] }).then(function () { delete st.kop; if (!diam) Toast.ok('Draf formulir tersimpan.'); }, function (er) { Form.galat(form, er); throw er; });
    };
    HalFormulir._simpanKop = simpan;
    A.simpanKop = function (btn) { sibuk(btn, simpan()).then(function () { ctx.muatUlang(); }).catch(function (er) { if (er.code !== 'VALIDATION') Toast.galat(er); else Toast.awas(er.message); }); };
  },

  tabIsi: function (ctx, d, el, draf, st) {
    var f = d.formulir || {}, kode = d.jenis.kode;
    el.innerHTML = Kerangka.html('tabel');
    return Q('formulir.item', { kode: kode, versi_formulir: f.versi }, { paksa: true }).then(function (r) {
      if (ctx.basi()) return;
      var items = r.item, bagian = [], nb = {}, punyaLayanan = r.kolom.indexOf('layanan') >= 0;
      items.forEach(function (i) { if (!nb[i.kode_bagian]) { nb[i.kode_bagian] = i.nama_bagian || i.kode_bagian; bagian.push(i.kode_bagian); } });
      var pilihB = st.bagian && nb[st.bagian] ? st.bagian : (bagian[0] || ''), cari = st.cari || '';
      var aktif = items.filter(function (i) { return i.aktif !== 'TIDAK' && i.tipe_jawaban !== 'HEADER'; }).length;
      var gambar = function () {
        var t = cari.toLowerCase(), rows = items.filter(function (i) { return t ? (i.uraian + ' ' + i.no_asli + ' ' + i.kode_item).toLowerCase().indexOf(t) >= 0 : i.kode_bagian === pilihB; });
        $('[data-isi]', el).innerHTML = rows.length ? '<div class="tabel-wadah"><table class="tb kartu-m"><thead><tr>' + (draf && !t ? '<th style="width:70px">Urut</th>' : '') + '<th>No</th><th>Uraian</th><th>Tipe jawaban</th>' + (punyaLayanan ? '<th>Layanan</th>' : '') + '<th>Status</th><th></th></tr></thead><tbody>' +
          rows.map(function (i) {
            return '<tr' + (i.aktif === 'TIDAK' ? ' style="opacity:.55"' : '') + '>' + (draf && !t ? '<td data-l="Urut"><span class="fm-item-aksi"><button class="tbl tbl-hantu tbl-ikon tbl-kecil" data-aksi="geser" data-k="' + esc(i.kode_item) + '" data-d="-1" aria-label="Naik">' + ikon('arrow-up', 'ik-s') + '</button><button class="tbl tbl-hantu tbl-ikon tbl-kecil" data-aksi="geser" data-k="' + esc(i.kode_item) + '" data-d="1" aria-label="Turun">' + ikon('arrow-down', 'ik-s') + '</button></span></td>' : '') +
              '<td data-l="No">' + esc(i.no_asli || '') + '</td><td data-l="Uraian">' + (i.tipe_jawaban === 'HEADER' ? '<b>' + esc(i.uraian) + '</b>' : esc(i.uraian)) + (t ? '<span class="sub">' + esc(nb[i.kode_bagian]) + '</span>' : '') + '</td>' +
              '<td data-l="Tipe"><span class="lencana">' + esc(i.tipe_jawaban) + '</span>' + (i.wajib_foto === 'YA' ? ' ' + ikon('camera', 'ik-s') : '') + '</td>' + (punyaLayanan ? '<td data-l="Layanan">' + esc({ REGULER: 'Reguler', EKSPRES: 'Ekspres' }[i.layanan] || 'Semua') + '</td>' : '') +
              '<td data-l="Status">' + (i.aktif === 'TIDAK' ? '<span class="pil">Nonaktif</span>' : '<span class="pil p-laik">Aktif</span>') + '</td>' +
              '<td data-l="">' + '<button class="tbl tbl-kecil' + (draf ? '' : ' tbl-hantu') + '" data-aksi="ubahItem" data-k="' + esc(i.kode_item) + '">' + ikon(draf ? 'pencil' : 'eye', 'ik-s') + (draf ? 'Ubah' : 'Lihat') + '</button></td></tr>';
          }).join('') + '</tbody></table></div>' : Kosong.html('list-checks', 'Belum ada item', draf ? 'Tambahkan item pertama dengan tombol "Tambah item".' : 'Buat versi baru (draf) untuk menambah item.');
      };
      el.innerHTML = '<div class="kartu mb"><div class="kartu-isi"><div class="baris-antara bungkus"><div><b>Checklist versi ' + esc(r.template_versi || '–') + '</b><div class="redup kecil">' + aktif + ' item aktif · ' + bagian.length + ' bagian' + (r.dipakai ? ' · versi ini sudah dipakai inspeksi: perubahan pertama otomatis membuat salinan versi baru' : '') + '</div></div>' +
        (draf ? '<div class="baris bungkus"><button class="tbl tbl-kecil" data-aksi="ubahBagian">' + ikon('pencil', 'ik-s') + 'Ganti nama bagian</button><button class="tbl tbl-utama tbl-kecil" data-aksi="tambahItem">' + ikon('plus', 'ik-s') + 'Tambah item</button></div>' : '') + '</div>' +
        '<div class="filter-bar" style="padding:12px 0 0">' + pilihFilter('bagian', 'Bagian', bagian.map(function (b) { return [b, b + ' — ' + nb[b]]; }), pilihB).replace('<option value="">Semua</option>', '') +
        cariFilter(cari, 'Cari uraian / nomor di semua bagian') + '</div></div></div><div class="kartu" data-isi></div>';
      gambar();
      var A = ctx.aksi;
      A.saring = function (inp) { if (inp.name === 'bagian') { pilihB = st.bagian = inp.value; cari = st.cari = ''; var c = $('[name=q]', el); if (c) c.value = ''; } gambar(); };
      A.cari = function (inp) { cari = st.cari = inp.value; gambar(); };
      var cariEl = $('[name=q]', el); if (cariEl) cariEl.addEventListener('input', debounce(function () { cari = st.cari = cariEl.value; gambar(); }, 200));
      var selB = $('[name=bagian]', el); if (selB) selB.addEventListener('change', function () { pilihB = st.bagian = selB.value; cari = st.cari = ''; if (cariEl) cariEl.value = ''; gambar(); });
      A.geser = function (b) {
        var k = b.getAttribute('data-k'), arah = +b.getAttribute('data-d'), urut = items.slice().sort(function (a, c) { return Number(a.urutan) - Number(c.urutan); }), idx = urut.findIndex(function (i) { return i.kode_item === k; });
        var j2 = idx + arah; while (j2 >= 0 && j2 < urut.length && urut[j2].kode_bagian !== urut[idx].kode_bagian) j2 += arah;
        if (j2 < 0 || j2 >= urut.length) return;
        var t = urut[idx]; urut[idx] = urut[j2]; urut[j2] = t;
        urut.forEach(function (i, n) { i.urutan = String(n + 1); }); items = urut; gambar();
        T('formulir.aturItem', { kode: kode, urutan: urut.map(function (i) { return i.kode_item; }) }, { sesudah: [], diam: true }).then(function (x) { if (x.template_versi !== r.template_versi) ctx.muatUlang(); }).catch(Toast.galat.bind(Toast));
      };
      A.ubahBagian = function () {
        var rec = Laci.buka({ judul: 'Ganti nama bagian', isi: '<form novalidate>' + Form.html([{ k: 'kode', l: 'Bagian', t: 'pilih', w: 1, kosong: false, o: bagian.map(function (b) { return [b, b + ' — ' + nb[b]]; }), def: pilihB }, { k: 'nama', l: 'Nama baru', w: 1, def: nb[pilihB] }]) + '</form>',
          kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
          aksi: { simpan: function (btn) { var fm = $('form', rec.el); if (!Form.cekWajib(fm)) return; var x = Form.baca(fm); sibuk(btn, T('formulir.aturItem', { kode: kode, ganti_bagian: x }, { sesudah: [] })).then(function () { rec.tutup(); Toast.ok('Nama bagian diganti.'); ctx.muatUlang(); }).catch(Toast.galat.bind(Toast)); } } });
      };
      A.tambahItem = function () { HalFormulir.formItem(ctx, kode, null, { bagian: bagian, nb: nb, pilihB: pilihB, punyaLayanan: punyaLayanan, tipe: r.tipe, draf: draf, maks: items.reduce(function (m, i) { return Math.max(m, Number(i.urutan) || 0); }, 0) }); };
      A.ubahItem = function (b) { var it = items.filter(function (i) { return i.kode_item === b.getAttribute('data-k'); })[0]; HalFormulir.formItem(ctx, kode, it, { bagian: bagian, nb: nb, pilihB: pilihB, punyaLayanan: punyaLayanan, tipe: r.tipe, draf: draf }); };
    });
  },
  formItem: function (ctx, kode, it, o) {
    var tipe = o.tipe.map(function (k) { return [k, k]; }).concat([['HEADER', 'HEADER (judul kelompok)']]), ro = !o.draf;
    var nilai = it ? Object.assign({}, it) : { kode_bagian: o.pilihB, nama_bagian: o.nb[o.pilihB] || '', tipe_jawaban: 'BAIK_TIDAK', aktif: 'YA', wajib_foto: 'TIDAK' };
    var fields = [
      { k: 'kode_bagian', l: 'Kode bagian', w: 1, t: 'kode', p: 'mis. A', b: o.bagian.length ? 'Bagian yang ada: ' + esc(o.bagian.map(function (b) { return b + ' (' + o.nb[b] + ')'; }).join(', ')) + '. Kode baru = bagian baru.' : '' },
      { k: 'nama_bagian', l: 'Nama bagian', p: 'mis. Anjungan' },
      { k: 'no_asli', l: 'Nomor di formulir', p: 'mis. 1.3' }, { k: 'urutan', l: 'Urutan', t: 'angka', def: it ? it.urutan : (o.maks || 0) + 1 },
      { k: 'uraian', l: 'Uraian item', t: 'panjang', w: 1 },
      { k: 'tipe_jawaban', l: 'Tipe jawaban', t: 'pilih', w: 1, kosong: false, o: tipe, b: 'BAIK_K1_K2: Baik / K-1 / K-2 · YA_TIDAK · BAIK_TIDAK · SESUAI_TIDAK · TERSEDIA_TIDAK · SKALA_3 · ANGKA · TEKS · TANGGAL · PILIHAN (opsi sendiri). Semua item dapat dijawab N/A.' },
      { k: 'opsi_jawaban', l: 'Opsi jawaban (PILIHAN / opsi khusus)', p: 'pisahkan dengan |, mis. Ada | Tidak ada' },
      o.punyaLayanan ? { k: 'layanan', l: 'Berlaku untuk layanan kapal', t: 'pilih', kosong: 'Semua kapal', o: [['REGULER', 'Reguler'], ['EKSPRES', 'Ekspres']] } : null,
      { k: 'regulasi', l: 'Kode regulasi', p: 'pisahkan ;' }, { k: 'rujukan_detail', l: 'Rujukan detail', p: 'mis. Pasal 5 ayat 2' },
      { k: 'kode_inventaris', l: 'Peralatan inventaris terkait', p: 'mis. INV-LJD; INV-LJA' },
      Object.assign(Area.field(nilai.kode_lokasi), { b: 'Temuan dari item ini otomatis memakai area ini.' + (ro ? ' Untuk versi yang sudah terbit, atur area lewat Master Data → Area / Lokasi → Hubungkan ke item inspeksi.' : '') }),
      { k: 'wajib_foto', l: '', t: 'cek', teks: 'Wajib lampiran (foto/video/dokumen) bila tidak memenuhi' },
      { k: 'aktif', l: '', t: 'saklar', teks: 'Item aktif (matikan untuk menyembunyikan dari inspeksi baru)' }
    ].filter(Boolean).map(function (x) { if (ro && x.t !== 'grup') x.nonaktif = true; return x; });
    var rec = Laci.buka({ judul: ro ? 'Item checklist' : it ? 'Ubah item' : 'Tambah item', lebar: 'lebar', isi: '<form novalidate>' + Form.html(fields, nilai) + '</form>',
      kaki: ro ? '<button class="tbl" data-aksi="tutup">Tutup</button>' : '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan item</button>',
      aksi: { simpan: function (btn) {
        var fm = $('form', rec.el); if (!Form.cekWajib(fm)) return; var x = Form.baca(fm);
        if (it) x.kode_item = it.kode_item; x.aktif = x.aktif === 'YA' ? 'YA' : 'TIDAK'; if (!x.nama_bagian) x.nama_bagian = o.nb[String(x.kode_bagian).toUpperCase()] || x.kode_bagian;
        sibuk(btn, T('formulir.simpanItem', { kode: kode, data: x }, { sesudah: [] })).then(function (r) { rec.tutup(); Toast.ok('Item tersimpan' + (r.template_versi ? ' di checklist ' + r.template_versi : '') + '.'); ctx.st[kode] = Object.assign(ctx.st[kode] || {}, { bagian: String(x.kode_bagian).toUpperCase() }); ctx.muatUlang(); })
          .catch(function (er) { if (!Form.galat(fm, er)) Toast.galat(er); });
      } } });
  },

  tabVersi: function (ctx, d, el) {
    var kode = d.jenis.kode;
    el.innerHTML = '<div class="kartu mb" data-tf></div><h3 class="mt">Versi checklist</h3><div class="kartu" data-tc></div>';
    Tabel.pasang($('[data-tf]', el), { rows: d.versi, klik: function (v) { location.hash = '#/formulir/' + encodeURIComponent(kode) + '?tab=kop&versi=' + encodeURIComponent(v.versi); }, kolom: [
      { k: 'versi', l: 'Versi', f: function (v) { return '<b>v' + esc(v.versi) + '</b> ' + HalFormulir.tagVersi(v.status); } },
      { k: 'judul', l: 'Judul / nomor', f: function (v) { return esc(v.judul) + '<span class="sub">' + esc([v.nomor_dokumen, v.revisi ? 'Rev. ' + v.revisi : ''].filter(Boolean).join(' · ')) + '</span>'; } },
      { k: 'template_versi', l: 'Checklist', f: function (v) { return esc(v.template_versi || 'terbaru'); } },
      { k: 'dipakai', l: 'Dipakai', kls: 'angka', f: function (v) { return v.dipakai + ' inspeksi'; } },
      { k: 'diterbitkan_pada', l: 'Terbit', f: function (v) { return v.diterbitkan_pada ? tglJam(v.diterbitkan_pada) : '–'; } },
      { k: 'catatan_perubahan', l: 'Catatan perubahan', f: function (v) { return esc(v.catatan_perubahan || ''); } }
    ] });
    Tabel.pasang($('[data-tc]', el), { rows: d.checklist, kolom: [
      { k: 'versi', l: 'Versi', f: function (v) { return '<b>' + esc(v.versi) + '</b>'; } },
      { k: 'aktif', l: 'Status', f: function (v) { return v.aktif === 'DRAF' ? HalFormulir.tagVersi('DRAF') : v.aktif === 'TIDAK' ? '<span class="pil">Nonaktif</span>' : '<span class="pil p-laik">Aktif</span>'; } },
      { k: 'keterangan', l: 'Keterangan', f: function (v) { return esc(v.keterangan || ''); } },
      { k: 'dipakai', l: 'Dipakai', kls: 'angka', f: function (v) { return v.dipakai + ' inspeksi'; } }
    ] });
  }
};

Router.daftar('formulir', {
  judul: function (ctx) { return ctx.param[0] ? 'Template ' + (LABEL.jenis_inspeksi[ctx.param[0]] || ctx.param[0]) : 'Template Formulir'; },
  kerangka: 'form',
  prefetch: false,
  render: function (ctx) { return ctx.param[0] ? HalFormulir.editor(ctx) : HalFormulir.daftar(ctx); }
});
