/* FLEETIQ v2.10 — Rekap Mercusuar: laporan monitoring bulanan armada untuk manajemen, disusun otomatis dari data FLEETIQ
 * (inspeksi/audit, temuan, HSO, docking, perawatan, kru, sertifikat, BBM & air tawar, laporan kerusakan). Safety Matter tidak disertakan.
 * Setiap poin bisa ditambah catatan atau ditimpa sebelum diekspor. Ekspor Excel meniru lembar "Rekap Mercusuar":
 * kepala (jumlah cabang, kapal, periode, status pengisian), tabel Highlight, lalu Hasil Monitoring per kapal
 * (No | Cabang | Kapal | Status Laporan | Point | Uraian/ Temuan/ Highlight Laporan | Lengkap/ Tidak Lengkap). */
'use strict';

var Merc = {
  ST: { LENGKAP: ['Sudah mengisi', 'p-laik'], SEBAGIAN: ['Belum lengkap', 'p-syarat'], BELUM: ['Belum mengisi', 'p-tidak'] },
  periodeAwal: function () { return HSO.periodeLalu(); },
  pilSt: function (s) { var x = this.ST[s] || [s, 'p-abu']; return '<span class="pil ' + x[1] + '">' + esc(x[0]) + '</span>'; },
  /** Teks item untuk tampilan (baris "Label: isi" ditebalkan labelnya). */
  uraianHtml: function (t) {
    return String(t || '').split('\n').map(function (b) { var m = /^([^:\n]{2,48}):\s?(.*)$/.exec(b); return m ? '<b>' + esc(m[1]) + ':</b> ' + esc(m[2]) : esc(b); }).join('<br>');
  },
  poinHtml: function (r, p, boleh) {
    return '<div class="merc-poin' + (p.catatan ? ' merc-manual' : '') + '"><div class="merc-poin-k"><b>' + esc(p.nama) + '</b>' + (p.catatan ? '<span class="lencana" title="Ada catatan manual">catatan</span>' : '') +
      (boleh ? '<button class="tbl tbl-kecil tbl-hantu tbl-ikon" data-aksi="ubahPoin" data-kapal="' + esc(r.kapal_id) + '" data-poin="' + esc(p.kode) + '" title="Tambah / ubah catatan">' + ikon('pencil', 'ik-s') + '</button>' : '') + '</div>' +
      p.item.map(function (i) {
        return '<div class="merc-item"><div class="merc-ur' + (i.ada ? '' : ' redup') + '">' + Merc.uraianHtml(i.uraian || 'Belum ada laporan') + '</div><div class="merc-ket">' + esc(i.ket || '-') + '</div></div>';
      }).join('') + '</div>';
  },
  kapalHtml: function (r, no, boleh, buka) {
    return '<details class="kartu merc-kapal"' + (buka ? ' open' : '') + '><summary><span class="merc-no">' + no + '</span><b>' + esc(r.nama_kapal) + '</b><span class="redup kecil">' + esc(r.cabang) + '</span><span class="isi-flex"></span>' +
      '<span class="kecil redup">' + r.terisi + '/' + r.jumlah_poin + ' poin terisi</span>' + this.pilSt(r.status) + '</summary><div class="merc-isi">' +
      r.bagian.map(function (b) { return '<section class="merc-bag"><h4>' + esc(b.nama) + '</h4>' + b.poin.map(function (p) { return Merc.poinHtml(r, p, boleh); }).join('') + '</section>'; }).join('') + '</div></details>';
  },
  ubahPoin: function (ctx, d, kapalId, kode) {
    var r = d.rows.filter(function (x) { return x.kapal_id === kapalId; })[0], p = null;
    r.bagian.forEach(function (b) { b.poin.forEach(function (x) { if (x.kode === kode) p = x; }); });
    var c = p.catatan || {}, otomatis = p.item.filter(function (i) { return !i.manual; });
    var rec = Laci.buka({ judul: namaKapalPendek(r.nama_kapal) + ' · ' + p.nama, laci: true, lebar: 'lebar',
      isi: '<div class="kotak kotak-info mb">' + ikon('sparkles') + '<div><b>Isi otomatis dari FLEETIQ</b>' + (p.catatan ? ' <span class="kecil">(sebelum catatan)</span>' : '') +
        '<div class="merc-auto">' + (otomatis.length ? otomatis.map(function (i) { return '<div>' + Merc.uraianHtml(i.uraian) + '<div class="kecil"><b>Keterangan:</b> ' + esc(i.ket || '-') + '</div></div>'; }).join('') : '<span class="kecil">Lihat isi di halaman. Simpan catatan kosong untuk kembali ke isi otomatis.</span>') + '</div></div></div>' +
        Form.html([
          { k: 'uraian', l: 'Catatan / uraian tambahan', t: 'panjang', p: 'Mis. Nama Auditor: …\nTemuan: …\nStatus: …', b: 'Tulis satu hal per baris dengan format "Label: isi" agar rapi di Excel.' },
          { k: 'keterangan', l: 'Kolom "Lengkap / Tidak Lengkap"', p: 'Mis. Lengkap, Open/Proses, Below Target', b: 'Kosongkan untuk memakai keterangan otomatis.' },
          { k: 'ganti', l: '', t: 'cek', teks: 'Ganti isi otomatis dengan catatan ini (bila tidak dicentang, catatan ditambahkan di bawah isi otomatis)' }
        ], { uraian: c.uraian || '', keterangan: c.keterangan || '', ganti: c.ganti || '' }),
      kaki: (p.catatan ? '<button class="tbl tbl-bahaya tbl-hantu" data-aksi="hapus">' + ikon('rotate-ccw') + 'Kembali ke otomatis</button><span class="isi-flex"></span>' : '') + '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
      aksi: {
        simpan: function (el) { var v = Form.baca(rec.el); Merc.kirim(ctx, el, rec, { periode: d.periode, kapal_id: kapalId, poin: kode, uraian: v.uraian, keterangan: v.keterangan, ganti: v.ganti }); },
        hapus: function (el) { Merc.kirim(ctx, el, rec, { periode: d.periode, kapal_id: kapalId, poin: kode, uraian: '', keterangan: '' }); }
      } });
  },
  ubahHighlight: function (ctx, d, kode) {
    var h = d.highlight.filter(function (x) { return x.kode === kode; })[0], c = h.catatan || {};
    var rec = Laci.buka({ judul: 'Highlight · ' + h.nama, laci: true, lebar: 'lebar',
      isi: '<div class="kotak kotak-info mb">' + ikon('sparkles') + '<div><b>Rangkuman otomatis</b><p class="mt-s">' + esc(h.otomatis) + '</p></div></div>' +
        Form.html([{ k: 'uraian', l: 'Tambahan / pengganti rangkuman', t: 'panjang' }, { k: 'ganti', l: '', t: 'cek', teks: 'Ganti rangkuman otomatis dengan teks ini' }], { uraian: c.uraian || '', ganti: c.ganti || '' }),
      kaki: (h.catatan ? '<button class="tbl tbl-bahaya tbl-hantu" data-aksi="hapus">' + ikon('rotate-ccw') + 'Kembali ke otomatis</button><span class="isi-flex"></span>' : '') + '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
      aksi: {
        simpan: function (el) { var v = Form.baca(rec.el); Merc.kirim(ctx, el, rec, { periode: d.periode, kapal_id: '', poin: 'HL_' + kode, uraian: v.uraian, ganti: v.ganti }); },
        hapus: function (el) { Merc.kirim(ctx, el, rec, { periode: d.periode, kapal_id: '', poin: 'HL_' + kode, uraian: '' }); }
      } });
  },
  kirim: function (ctx, el, rec, p) {
    sibuk(el, T('mercusuar.catatan', p)).then(function (h) { rec.tutup(); Toast.ok(h.hapus ? 'Kembali ke isi otomatis.' : 'Catatan tersimpan.'); ctx.muatUlang(); })
      .catch(function (er) { if (!Form.galat(rec.el, er)) Toast.galat(er); });
  },

  /* ---------------- Excel (format Rekap Mercusuar) ---------------- */
  blob: function (d) {
    var B = XlsxBuku.buat(), L = B.lembar(d.judul ? d.judul.replace(/^REGIONAL/i, 'Regional') : 'Rekap Mercusuar', { kolom: [4, 27.66, 2, 20.33, 19.44, 23.78, 70.78, 25.89], lanskap: false, cetakJudul: '$23:$23', zoom: 90 });
    var f11 = { f: { sz: 11, nama: 'Calibri' } }, b11 = { f: { b: 1, sz: 11, nama: 'Calibri' } };
    var kep = { f: { b: 1, sz: 11, nama: 'Calibri' }, h: 'center', wrap: 1, tepi: 1, isi: 'D9E2F3' };
    var sel = { f: { sz: 11, nama: 'Calibri' }, tepi: 1, wrap: 1, v: 'top' }, selT = { f: { sz: 11, nama: 'Calibri' }, tepi: 1, wrap: 1, h: 'center', v: 'center' };
    L.rentang('A1:H1', { f: { b: 1, sz: 16, nama: 'Calibri' }, h: 'center' }, d.judul); L.gabung('A1:H1'); L.tinggi(1, 29.55);
    var akhirData = 23 + Math.max(1, d.rows.reduce(function (n, r) { return n + Merc.barisKapal(r).length; }, 0));
    [['Jumlah cabang', d.jumlah_cabang], ['Jumlah Kapal', { f: 'COUNTIF(D24:D' + akhirData + ',"KMP*")' }], ['Periode Monitoring', d.periode_label]].forEach(function (x, i) {
      var r = 3 + i; L.sel('A' + r, x[0], f11); L.sel('C' + r, ':', f11); L.sel('D' + r, x[1], { f: { sz: 11, nama: 'Calibri' }, h: 'left' });
    });
    L.sel('A6', 'Status Pengisian Laporan', f11);
    [['a.', 'Sudah Mengisi', d.status.lengkap], ['b.', 'Belum Lengkap', d.status.sebagian], ['c.', 'Belum Mengisi', d.status.belum]].forEach(function (x, i) {
      var r = 7 + i; L.sel('A' + r, x[0], f11); L.sel('B' + r, x[1], f11); L.sel('C' + r, ':', f11); L.sel('D' + r, x[2] + ' kapal', { f: { sz: 11, nama: 'Calibri' }, h: 'left' });
    });
    L.sel('A12', 'Highlight Hasil Monitoring', b11);
    L.sel('A13', 'No', kep); L.sel('B13', 'Highlight', kep); L.rentang('C13:H13', kep, 'Keterangan/ detail rangkuman / Highlight'); L.gabung('C13:H13');
    d.highlight.forEach(function (h, i) {
      var r = 14 + i; L.sel('A' + r, i + 1, selT); L.sel('B' + r, h.nama, { f: { sz: 11, nama: 'Calibri' }, tepi: 1, wrap: 1, v: 'center' });
      L.rentang('C' + r + ':H' + r, sel, h.teks); L.gabung('C' + r + ':H' + r);
      L.tinggi(r, Math.min(300, Math.max(30, DefectList._tinggi(h.teks, 150) * 14.4 + 4)));
    });
    L.sel('A22', 'Hasil Monitoring', b11);
    [['A23', 'No'], ['B23', 'Cabang'], ['D23', 'Kapal'], ['E23', 'Status Laporan'], ['F23', 'Point'], ['G23', 'Uraian/ Temuan/ Highlight Laporan'], ['H23', 'Lengkap/ Tidak Lengkap']].forEach(function (x) { L.sel(x[0], x[1], kep); });
    L.sel('C23', '', kep); L.gabung('B23:C23');
    var r = 24;
    d.rows.forEach(function (k, i) {
      var b = Merc.barisKapal(k), a = r, z = r + b.length - 1;
      L.rentang('A' + a + ':A' + z, { f: { sz: 11, nama: 'Calibri' }, tepi: 1, h: 'center', v: 'top' }, i + 1); L.gabung('A' + a + ':A' + z);
      L.rentang('B' + a + ':C' + z, { f: { sz: 11, nama: 'Calibri' }, tepi: 1, h: 'center', v: 'top', wrap: 1 }, String(k.cabang || '-').toUpperCase()); L.gabung('B' + a + ':C' + z);
      L.rentang('D' + a + ':D' + z, { f: { sz: 11, nama: 'Calibri' }, tepi: 1, h: 'center', v: 'top', wrap: 1 }, String(k.nama_kapal).toUpperCase().replace(/^KMP\.?\s*/, 'KMP.')); L.gabung('D' + a + ':D' + z);
      var bagAwal = {}, poinAwal = {};
      b.forEach(function (x, j) {
        var rr = r + j;
        if (bagAwal[x.bag] == null) bagAwal[x.bag] = rr;
        if (poinAwal[x.poinKode] == null) poinAwal[x.poinKode] = rr;
        L.sel('G' + rr, x.uraian, { f: { sz: 11, nama: 'Calibri', warna: x.ada ? '000000' : '7F7F7F' }, tepi: 1, wrap: 1, v: 'top' });
        L.sel('H' + rr, x.ket, { f: { sz: 11, nama: 'Calibri' }, tepi: 1, wrap: 1, v: 'top' });
        L.tinggi(rr, Math.min(400, Math.max(15, Math.max(DefectList._tinggi(x.uraian, 66), DefectList._tinggi(x.ket, 23)) * 14.4 + 2)));
      });
      // Status Laporan (bagian) dan Point: gabung vertikal per kelompok
      var gab = function (kol, awal, peta, label) {
        var kunci = Object.keys(peta);
        kunci.forEach(function (kk, n) {
          var s = peta[kk], e = (n + 1 < kunci.length ? peta[kunci[n + 1]] : z + 1) - 1;
          L.rentang(kol + s + ':' + kol + e, { f: { sz: 11, nama: 'Calibri' }, tepi: 1, wrap: 1, h: kol === 'E' ? 'center' : null, v: kol === 'E' ? 'center' : 'top' }, label[kk]); L.gabung(kol + s + ':' + kol + e);
        });
      };
      var labBag = {}, labPoin = {}; b.forEach(function (x) { labBag[x.bag] = x.bagNama; labPoin[x.poinKode] = x.poinNama; });
      gab('E', a, bagAwal, labBag); gab('F', a, poinAwal, labPoin);
      r = z + 1;
    });
    return B.blob('Rekap Mercusuar ' + d.periode_label);
  },
  /** Baris Excel satu kapal: satu baris per item (poin dengan beberapa item memakai beberapa baris). */
  barisKapal: function (k) {
    var out = [];
    k.bagian.forEach(function (b) {
      b.poin.forEach(function (p) {
        (p.item.length ? p.item : [{ uraian: 'Belum ada laporan', ket: 'Tidak Lengkap', ada: false }]).forEach(function (i) {
          out.push({ bag: b.kode, bagNama: b.nama, poinKode: p.kode, poinNama: p.nama, uraian: i.ada ? i.uraian : (i.uraian || 'Belum ada laporan'), ket: i.ket || '-', ada: i.ada });
        });
      });
    });
    return out;
  },
  dok: function (d) {
    return { judul: 'Rekap Mercusuar ' + d.periode_label, sub: d.judul, nama: 'Rekap_Mercusuar_' + d.periode,
      meta: [['Jumlah cabang', d.jumlah_cabang], ['Jumlah kapal', d.jumlah_kapal], ['Periode monitoring', d.periode_label], ['Sudah mengisi / belum lengkap / belum mengisi', d.status.lengkap + ' / ' + d.status.sebagian + ' / ' + d.status.belum]],
      bagian: [{ judul: 'Highlight hasil monitoring', tabel: { kepala: ['No', 'Highlight', 'Keterangan'], baris: d.highlight.map(function (h, i) { return [i + 1, h.nama, h.teks]; }) } }].concat(d.rows.map(function (k, i) {
        return { judul: (i + 1) + '. ' + k.nama_kapal + ' · ' + k.cabang + ' · ' + (Merc.ST[k.status] || [k.status])[0], tabel: { kepala: ['Status Laporan', 'Point', 'Uraian / Temuan / Highlight', 'Lengkap / Tidak Lengkap'],
          baris: Merc.barisKapal(k).map(function (x) { return [x.bagNama, x.poinNama, x.uraian, x.ket]; }) } };
      })) };
  }
};

Router.daftar('mercusuar', {
  judul: 'Rekap Mercusuar', kerangka: 'kartu',
  muat: function (q) { return [['mercusuar.data', { periode: q.periode || Merc.periodeAwal(), cabang_id: q.cabang_id || '' }]]; },
  render: function (ctx) {
    var q = ctx.q, per = q.periode || Merc.periodeAwal();
    return Q('mercusuar.data', { periode: per, cabang_id: q.cabang_id || '' }).then(function (d) {
      if (ctx.basi()) return;
      var boleh = d.boleh && d.boleh.ubah, cab = (Sesi.boot.cabang || []).map(function (c) { return [c.id, c.nama]; });
      var rows = d.rows.filter(function (r) { return !q.status || r.status === q.status; });
      ctx.el.innerHTML = '<div class="kepala-hal"><div><h1>Rekap Mercusuar</h1><p>Laporan monitoring bulanan armada untuk manajemen, disusun otomatis dari data FLEETIQ. Tambahkan catatan bila perlu, lalu ekspor ke Excel atau slide presentasi (PowerPoint).</p></div>' +
        '<div class="baris bungkus"><button class="tbl tbl-utama" data-aksi="ekspor">' + ikon('download') + 'Ekspor</button></div></div>' +
        '<div class="kartu filter-bar mb"><div class="fld"><label>Periode</label><input class="in" type="month" name="periode" value="' + esc(per) + '" max="' + hariIni().slice(0, 7) + '" data-ubah="saring"></div>' +
        (cab.length > 1 ? pilihFilter('cabang_id', 'Cabang', cab, q.cabang_id) : '') + pilihFilter('status', 'Status laporan', [['LENGKAP', 'Sudah mengisi'], ['SEBAGIAN', 'Belum lengkap'], ['BELUM', 'Belum mengisi']], q.status) +
        '<div class="isi-flex"></div><button class="tbl tbl-kecil" data-aksi="bukaSemua">' + ikon('chevrons-up-down', 'ik-s') + 'Buka / tutup semua</button></div>' +
        '<div class="grid g5 mb">' + F2.kpi(d.jumlah_cabang, 'Cabang') + F2.kpi(d.jumlah_kapal, 'Kapal') + F2.kpi(d.status.lengkap, 'Sudah mengisi', 'laik', 'st', 'LENGKAP', q.status === 'LENGKAP') +
          F2.kpi(d.status.sebagian, 'Belum lengkap', d.status.sebagian ? 'syarat' : '', 'st', 'SEBAGIAN', q.status === 'SEBAGIAN') + F2.kpi(d.status.belum, 'Belum mengisi', d.status.belum ? 'tidak' : '', 'st', 'BELUM', q.status === 'BELUM') + '</div>' +
        '<section class="kartu mb"><div class="kartu-kepala"><h3>' + ikon('sparkles') + 'Highlight hasil monitoring · ' + esc(d.periode_label) + '</h3></div><div class="tabel-wadah m-polos"><table class="tb tb-padat merc-hl"><thead><tr><th class="angka">No</th><th>Highlight</th><th>Keterangan / rangkuman</th><th></th></tr></thead><tbody>' +
          d.highlight.map(function (h, i) { return '<tr><td class="angka">' + (i + 1) + '</td><td><b>' + esc(h.nama) + '</b>' + (h.catatan ? '<span class="sub">ada catatan</span>' : '') + '</td><td class="merc-teks">' + esc(h.teks) + '</td><td>' + (boleh ? '<button class="tbl tbl-kecil tbl-hantu tbl-ikon" data-aksi="ubahHl" data-kode="' + esc(h.kode) + '" title="Tambah / ubah">' + ikon('pencil', 'ik-s') + '</button>' : '') + '</td></tr>'; }).join('') +
        '</tbody></table></div></section>' +
        '<h3 class="judul-bagian">Hasil monitoring per kapal</h3>' +
        (rows.length ? rows.map(function (r) { return Merc.kapalHtml(r, d.rows.indexOf(r) + 1, boleh, rows.length === 1 || ctx.st.buka); }).join('') : '<div class="kartu">' + Kosong.html('ship', 'Tidak ada kapal', 'Tidak ada kapal pada filter ini.') + '</div>') +
        '<p class="kecil redup mt-s">Safety Matter tidak disertakan. Audit internal K4L &amp; SPI diambil dari jenis inspeksi di Pengaturan <span class="mono">MERCUSUAR_AUDIT_INTERNAL</span>; audit eksternal dari temuan bersumber Audit (KSOP, Marine Inspector, BKI, dan lainnya).</p>';
      ctx.aksi.saring = function (el) { var p = Object.assign({}, q); p[el.name] = el.value; ctx.pergi(p); };
      ctx.aksi.st = function (el) { var v = el.getAttribute('data-v'); ctx.pergi(Object.assign({}, q, { status: q.status === v ? '' : v })); };
      ctx.aksi.bukaSemua = function () { var ds = $$('details.merc-kapal', ctx.el), buka = !ds.every(function (x) { return x.open; }); ds.forEach(function (x) { x.open = buka; }); ctx.st.buka = buka; };
      ctx.aksi.ubahPoin = function (el) { Merc.ubahPoin(ctx, d, el.getAttribute('data-kapal'), el.getAttribute('data-poin')); };
      ctx.aksi.ubahHl = function (el) { Merc.ubahHighlight(ctx, d, el.getAttribute('data-kode')); };
      ctx.aksi.ekspor = function (el) {
        Ekspor.menu(el, function () { return Merc.dok(d); }, { modul: 'LAPORAN', ref: 'MERCUSUAR_' + per, tambahan: [{ t: 'Rekap Mercusuar (.xlsx)', ikon: 'file-spreadsheet', tombol: 'Unduh Excel',
          fn: function () {
            unduhBlob(Merc.blob(d), 'Rekap_Mercusuar_' + per + '.xlsx');
            API.panggil('audit.ekspor', { modul: 'LAPORAN', format: 'XLSX', ref: 'MERCUSUAR_' + per, laporan: 'Rekap Mercusuar', baris: d.rows.length }, { diam: true }).catch(function () { });
            Toast.ok('Rekap Mercusuar ' + d.periode_label + ' diunduh.'); return Promise.resolve();
          } }, { t: 'Slide presentasi MERCUSUAR (.pptx)', ikon: 'presentation', tombol: 'Unduh PowerPoint', ket: 'Sampul, Highlight, lalu formulir 06–18 seperti presentasi bulanan, siap dibuka di PowerPoint atau Google Slides.',
            fn: function () { return MercPptx.unduh(d, { safety: false }); } },
          { t: 'Slide presentasi lengkap dengan Safety Matter 01–05 (.pptx)', ikon: 'presentation', tombol: 'Unduh PowerPoint', ket: d.safety ? 'Sama seperti di atas, ditambah slide 01–05 (Near Miss, Insiden, Safety Meeting, Master Review, Safety Drill) dari menu Safety Matter. Kapal yang belum melapor tampil dengan sel kosong.' : 'Sama seperti di atas, ditambah formulir 01–05 Safety Matter berisi daftar kapal untuk diisi manual (Anda belum punya akses menu Safety Matter).',
            fn: function () { return MercPptx.unduh(d, { safety: true }); } }] });
      };
    });
  }
});
