/* FLEETIQ v2.4 — cetak formulir laporan inspeksi (tata letak UMUM, dipakai jenis inspeksi baru & GI, serta cadangan semua jenis).
 * Kop, nomor dokumen, edisi, revisi, tanggal berlaku, logo, footer, dan penanda tangan diambil dari FORMULIR versi inspeksi itu
 * (data.formulir dari inspeksi.laporan), jadi laporan lama tetap tercetak dengan kop versinya sendiri.
 * Urutan isi: kop di setiap halaman → identitas → checklist per bagian (kolom opsi ✓, N/A, keterangan, bukti) → ringkasan →
 * temuan → catatan & rekomendasi → lampiran bukti → pengesahan (tanda tangan) → QR verifikasi (paling akhir).
 * Keluaran: PDF (dialog cetak peramban) dan Word .docx (header/footer asli Word dengan nomor halaman). Tanpa pustaka luar. */
'use strict';

var Formulir = {
  /** Kop formulir HTML (pratinjau editor & cetak PDF). f = data.formulir; lembar = kop lembar lain (opsional). */
  kopHtml: function (f, lembar, hal) {
    f = f || {}; var k = lembar || f;
    var baris = (k.kop_baris || [['No. Dokumen', k.nomor_dokumen], k.edisi ? ['Edisi', k.edisi] : null, ['Revisi', k.revisi], ['Berlaku Efektif', k.tgl_berlaku ? Formulir.tglPanjang(k.tgl_berlaku) : ''], ['Halaman', hal || '']])
      .filter(Boolean).map(function (b) { return b[1] === null ? [b[0], hal || ''] : b; });
    var logoKanan = f.logo_kanan ? '<td class="k-logo" rowspan="' + baris.length + '" style="width:14%"><img src="' + esc(f.logo_kanan) + '" alt=""></td>' : '';
    return '<table class="kop-fm"><tbody>' + baris.map(function (b, i) {
      return '<tr>' + (i === 0 ? '<td class="k-logo" rowspan="' + baris.length + '">' + (f.logo ? '<img src="' + esc(f.logo) + '" alt="">' : '<b>' + esc(f.perusahaan || '') + '</b>') + '</td>' +
        '<td class="k-judul" rowspan="' + baris.length + '">' + esc(k.judul || '') + (k === f && f.sub_judul ? '<small>' + esc(f.sub_judul) + '</small>' : '') + (f.unit ? '<small>' + esc(f.unit) + '</small>' : '') + '</td>' : '') +
        '<td class="k-lbl">' + esc(b[0]) + '</td><td class="k-nil">: ' + esc(b[1] || '') + '</td>' + (i === 0 ? logoKanan : '') + '</tr>';
    }).join('') + '</tbody></table>';
  },
  kakiHtml: function (f) { f = f || {}; return '<div class="kaki-fm"><span>' + esc(f.footer_kiri || '') + '</span><span>' + esc(f.footer_tengah || '') + '</span><span>' + esc(f.footer_kanan || '') + '</span></div>'; },
  BULAN: ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'],
  tglPanjang: function (s) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? Number(m[3]) + ' ' + Formulir.BULAN[Number(m[2]) - 1] + ' ' + m[1] : (s || ''); },
  /** Nama penanda tangan menurut peran. */
  namaTtd: function (t, d, i) {
    var x = d.inspeksi || {}, J = function (p, def) { return typeof Pengesahan !== 'undefined' ? Pengesahan.jab(d, p, def) : def; };   // v2.6: jabatan pengganti dari jendela pratinjau
    switch (t.peran) {
      case 'PEMERIKSA': return { nama: x.pelaksana_nama, jabatan: J('PEMERIKSA', t.jabatan || d.pelaksana_jabatan || 'Pemeriksa'), tgl: x.tgl_selesai || x.tgl_mulai };
      case 'NAKHODA': return { nama: d.diketahui_nama || x.nakhoda, jabatan: J('NAKHODA', t.jabatan || 'Nakhoda'), tgl: (x.diketahui_pada || '').slice(0, 10) };
      case 'PENYETUJU': return { nama: d.disetujui_nama, jabatan: J('PENYETUJU', t.jabatan || 'Marine Superintendent'), tgl: (x.disetujui_pada || '').slice(0, 10) };
      case 'KKM': return { nama: x.kkm, jabatan: J('KKM', t.jabatan || 'KKM') };
      case 'MUALIM_1': return { nama: x.mualim_1, jabatan: J('MUALIM_1', t.jabatan || 'Mualim I') };
      default: var k = 'LAIN' + (i == null ? '' : i); return { nama: typeof Pengesahan !== 'undefined' ? Pengesahan.nama(d, k, t.nama) : t.nama, jabatan: J(k, t.jabatan) };
    }
  }
};

var CetakUmum = {
  /** Entri menu ekspor untuk halaman inspeksi. */
  menu: function (x, id, sebelum) {
    var jalan = function (fmt) { return function () { return (sebelum ? sebelum() : Promise.resolve()).then(function () { return CetakUmum.ekspor(id, fmt); }); }; };
    var lihat = function () { return (sebelum ? sebelum() : Promise.resolve()).then(function () { return CetakUmum.siapkan(id); }).then(function (m) { return { html: CetakUmum.html(m), lanskap: m.op.orientasi === 'LANSKAP' }; }); };
    var tl = (x && x.jenis_inspeksi === 'KDK') ? 'KDK2' : 'UMUM';
    return [{ k: 'u-pdf', t: 'Formulir laporan (PDF)', ikon: 'printer', fn: jalan('pdf'), render: lihat, jenisTtd: tl, tombol: 'Cetak / simpan PDF' },
      { k: 'u-docx', t: 'Formulir laporan (.docx)', ikon: 'file-text', fn: jalan('docx'), render: lihat, jenisTtd: tl, ket: 'Pratinjau menampilkan tata letak cetak. Berkas Word berisi isi dan tanda tangan yang sama.' }];
  },
  /** Model cetak satu inspeksi (dengan penanda tangan pengganti bila jendela pratinjau aktif). */
  siapkan: function (id) {
    return (window.Pratinjau ? Pratinjau.laporan(id) : Q('inspeksi.laporan', { id: id }, { paksa: true })).then(function (r) {
      var d = r.data; d.items = (d.items || []).filter(function (i) { return !i.tb; }); d.formulir = d.formulir || { judul: 'LAPORAN ' + String(LABEL.jenis_inspeksi[d.inspeksi.jenis_inspeksi] || 'INSPEKSI').toUpperCase(), opsi: {} };
      if (typeof Pengesahan !== 'undefined') d = Pengesahan.olah(d);
      return CetakUmum.ambilGambar(d).then(function (gb) { return CetakUmum.model(d, gb); });
    });
  },
  ekspor: function (id, fmt) {
    Toast.info('Menyiapkan formulir laporan…');
    return CetakUmum.siapkan(id).then(function (model) {
      var d = model.d;
      T('audit.ekspor', { modul: 'INSPEKSI', format: fmt === 'pdf' ? 'PDF' : 'DOCX', ref: id, laporan: 'Formulir ' + (d.formulir.nomor_dokumen || d.inspeksi.jenis_inspeksi) }, { sesudah: [], diam: true }).catch(function () { });
      return fmt === 'pdf' ? CetakUmum.pdf(model) : CetakUmum.docx(model);
    });
  },
  /** Ambil gambar bukti (maks 24 foto, ≤ 5 MB) untuk lampiran. Video & dokumen hanya didaftar. */
  ambilGambar: function (d) {
    if (((d.formulir || {}).opsi || {}).bukti === 'TIDAK') return Promise.resolve({});
    var foto = []; d.items.forEach(function (i) { (i.lampiran || []).forEach(function (b) { if (/^image\/(jpeg|png)/.test(b.mime || '') && foto.length < 24) foto.push(b.id); }); });
    if (window.Pratinjau && Pratinjau.sesi) return Pratinjau.memo('gb:' + foto.join(','), function () { return CetakUmum._ambilGambar(foto); });
    return CetakUmum._ambilGambar(foto);
  },
  _ambilGambar: function (foto) {
    var hasil = {};
    return foto.reduce(function (p, bid) { return p.then(function () { return Q('berkas.ambil', { berkas_id: bid }, { paksa: true, ttl: 0, diam: true }).then(function (b) { if (b && b.data) hasil[bid] = b.data; }, function () { }); }); }, Promise.resolve()).then(function () { return hasil; });
  },
  /** Susun model cetak dari data laporan. */
  model: function (d, gambar) {
    var f = d.formulir, op = Object.assign({ qr: 'YA', bukti: 'YA', kolom_na: 'YA', kertas: 'A4', orientasi: 'POTRAIT' }, f.opsi || {}), x = d.inspeksi, k = d.kapal;
    var urutB = [], perB = {}, noLamp = 0, lampiran = [];
    d.items.forEach(function (i) { if (!perB[i.b]) { perB[i.b] = []; urutB.push(i.b); } perB[i.b].push(i); });
    var bagian = urutB.map(function (b) {
      var rows = perB[b], nyata = rows.filter(function (i) { return i.t !== 'HEADER'; });
      var opsiI = function (i) { return i.o ? String(i.o).split(/\s*[|;,\/]\s*/).filter(Boolean) : ((REF_JAWAB[i.t] || {}).opsi || []); };
      var sama = nyata.length && nyata.every(function (i) { return opsiI(i).join('|') === opsiI(nyata[0]).join('|'); }) ? opsiI(nyata[0]) : [];
      var kolomOpsi = sama.length >= 2 && sama.length <= 4 ? sama : null;
      return { judul: rows[0].nb || b, kolomOpsi: kolomOpsi, baris: rows.map(function (i) {
        if (i.t === 'HEADER') return { header: true, no: i.no || '', u: i.u };
        var lamp = (i.lampiran || []).map(function (bk) { noLamp++; lampiran.push({ no: noLamp, item: (i.no ? i.no + ' ' : '') + i.u, nama: bk.nama, mime: bk.mime, id: bk.id, data: gambar[bk.id] || '' }); return noLamp; });
        var hasil = i.c === 'NA' || i.c === 'NV' ? '' : [i.a, i.v, i.tx].filter(Boolean).join(' · ');
        var ket = [i.c === 'NV' ? 'Tidak dapat diverifikasi' : '', i.n, i.c === 'NOK' ? 'Temuan' + (i.kl ? ' (' + (LABEL.klasifikasi[i.kl] || i.kl) + ')' : '') : ''].filter(Boolean).join('. ');
        return { no: i.no || '', u: i.u, hasil: hasil, centang: kolomOpsi ? kolomOpsi.map(function (o) { return i.c !== 'NA' && i.c !== 'NV' && i.a === o; }) : null, na: i.c === 'NA', ket: ket, lamp: lamp, nok: i.c === 'NOK' };
      }) };
    });
    var ttd = (f.penanda_tangan && f.penanda_tangan.length ? f.penanda_tangan : [{ peran: 'PEMERIKSA', label: 'Diperiksa oleh' }, { peran: 'NAKHODA', label: 'Mengetahui' }, { peran: 'PENYETUJU', label: 'Disetujui oleh' }])
      .map(function (t, i) { var n = Formulir.namaTtd(t, d, i); return { peran: t.peran, label: t.label || PERAN_LABEL_TTD[t.peran] || '', nama: n.nama || '', jabatan: n.jabatan || '', tgl: n.tgl || '' }; });
    var verUrl = d.verifikasi ? (/^https?:/.test(d.verifikasi.url) ? d.verifikasi.url : location.href.split('#')[0].replace(/[^/]*$/, '') + d.verifikasi.url.replace(/^\/+/, '')) : '';
    return { f: f, op: op, x: x, k: k, d: d, bagian: bagian, lampiran: lampiran, ttd: ttd, qr: op.qr !== 'TIDAK' && verUrl ? { url: verUrl, kode: d.verifikasi.kode } : null,
      identitas: [['Nama Kapal', k.nama_kapal + (k.lintas ? ' (Lintas ' + k.lintas + ')' : '')], ['Nomor Inspeksi', x.inspeksi_id], ['Jenis Inspeksi', LABEL.jenis_inspeksi[x.jenis_inspeksi] || x.jenis_inspeksi],
        ['Tanggal', Formulir.tglPanjang(x.tgl_mulai) + (x.tgl_selesai && x.tgl_selesai !== x.tgl_mulai ? ' s.d. ' + Formulir.tglPanjang(x.tgl_selesai) : '')], ['Lokasi', x.lokasi || '–'],
        ['Pemeriksa', x.pelaksana_nama + (d.pelaksana_jabatan ? ' (' + d.pelaksana_jabatan + ')' : '')], ['Nakhoda', x.nakhoda || '–'], ['KKM', x.kkm || '–']],
      ringkasan: [['Skor kepatuhan', x.skor_kepatuhan === '' || x.skor_kepatuhan == null ? '–' : x.skor_kepatuhan + '%'], ['Memenuhi', x.jumlah_ok], ['Tidak memenuhi', x.jumlah_nok], ['N/A (tidak ada / tidak berlaku)', x.jumlah_na], ['N/V (tidak dapat diverifikasi)', x.jumlah_nv], ['Status', LABEL.inspeksi[x.status] || x.status]],
      nama: (f.nomor_dokumen ? f.nomor_dokumen + '_' : '') + x.inspeksi_id };
  },

  /* ---------------- PDF (cetak peramban) ---------------- */
  /** Cetak (dialog PDF peramban). */
  pdf: function (m) {
    var h = this.html(m);
    var fr = document.createElement('iframe'); fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'; document.body.appendChild(fr);
    var doc = fr.contentWindow.document; doc.open(); doc.write(h); doc.close();
    setTimeout(function () { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { var w = window.open(''); if (w) { w.document.write(h); w.document.close(); w.print(); } } setTimeout(function () { fr.remove(); }, 60000); }, 500);
    return h;
  },
  /** HTML cetak formulir (dipakai cetak & pratinjau). */
  html: function (m) {
    var f = m.f, lanskap = m.op.orientasi === 'LANSKAP', kertas = m.op.kertas === 'F4' ? '215mm 330mm' : m.op.kertas === 'LETTER' ? 'letter' : 'A4';
    var gaya = '@page{size:' + kertas + (lanskap ? ' landscape' : '') + ';margin:10mm 10mm 14mm;@bottom-right{content:"Halaman " counter(page) " dari " counter(pages);font:9px Arial}}' +
      '*{box-sizing:border-box}body{font:10px/1.35 Arial,Helvetica,sans-serif;color:#000;margin:0}' +
      '.kop-fm{width:100%;border-collapse:collapse;table-layout:fixed}.kop-fm td{border:1px solid #000;padding:2px 5px;font-size:9.5px;vertical-align:middle}.kop-fm .k-logo{width:21%;text-align:center}.kop-fm .k-logo img{max-width:100%;max-height:56px}' +
      '.kop-fm .k-judul{width:48%;text-align:center;font-weight:700;font-size:13px;text-transform:uppercase}.kop-fm .k-judul small{display:block;font-weight:400;font-size:9.5px;text-transform:none}.kop-fm .k-lbl{width:15%}.kop-fm .k-nil{width:16%}' +
      'table.isi{width:100%;border-collapse:collapse;margin:6px 0}table.isi th,table.isi td{border:1px solid #000;padding:3px 5px;vertical-align:top}table.isi th{background:#e6e6e6;font-size:9px;text-align:center}' +
      'td.c{text-align:center}tr.hd td{background:#f2f2f2;font-weight:700}tr.nok td{background:#fff4f2}h3{font-size:11px;margin:10px 0 2px;text-transform:uppercase}' +
      '.id td{border:0;padding:1px 4px}.id td:first-child{width:28%}.ttd{width:100%;border-collapse:collapse;margin-top:12px;page-break-inside:avoid}.ttd td{border:1px solid #000;text-align:center;padding:4px;vertical-align:top;height:90px}' +
      '.lamp{display:flex;flex-wrap:wrap;gap:8px}.lamp figure{margin:0;width:31%;page-break-inside:avoid;border:1px solid #999;padding:3px}.lamp img{width:100%;max-height:150px;object-fit:contain}.lamp figcaption{font-size:8.5px}' +
      '.qr{margin-top:12px;display:flex;gap:10px;align-items:center;page-break-inside:avoid;font-size:9px}.kaki-fm{display:flex;justify-content:space-between;gap:10px;font:italic 8.5px Arial;border-top:1px solid #000;padding-top:3px;margin-top:4px}' +
      'thead{display:table-header-group}tfoot{display:table-footer-group}table.halaman{width:100%;border-collapse:collapse}table.halaman>thead>tr>td,table.halaman>tfoot>tr>td{padding:0}';
    var isi = '<h3>Identitas</h3><table class="id">' + m.identitas.map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td>: ' + esc(r[1]) + '</td></tr>'; }).join('') + '</table>';
    var ringkasHtml = '<h3>' + esc(m.judulRingkasan || 'Ringkasan hasil') + '</h3><table class="isi"><tbody>' + m.ringkasan.map(function (r) { return '<tr><td style="width:40%">' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td></tr>'; }).join('') + '</tbody></table>';
    if (m.khusus) {          // v2.5: tabel khusus (mis. Defect Report) menggantikan checklist per bagian; ringkasan didahulukan
      isi += ringkasHtml;
      m.khusus.forEach(function (t) {
        isi += '<h3>' + esc(t.judul) + '</h3><table class="isi"><thead><tr>' + t.kolom.map(function (c) { return '<th style="width:' + c[1] + '%">' + esc(c[0]) + '</th>'; }).join('') + '</tr></thead><tbody>' +
          (t.baris.length ? t.baris.map(function (r) { return '<tr>' + r.map(function (v, j) { return '<td' + (j === 0 || t.kolom[j][1] <= 9 ? ' class="c"' : '') + '>' + esc(v) + '</td>'; }).join('') + '</tr>'; }).join('') : '<tr><td colspan="' + t.kolom.length + '" class="c">' + esc(t.kosong || 'Tidak ada data.') + '</td></tr>') + '</tbody></table>';
      });
    }
    m.bagian.forEach(function (b) {
      var ko = b.kolomOpsi, na = m.op.kolom_na !== 'TIDAK', bk = m.op.bukti !== 'TIDAK';
      isi += '<h3>' + esc(b.judul) + '</h3><table class="isi"><thead><tr><th style="width:6%">No</th><th>Uraian</th>' + (ko ? ko.map(function (o) { return '<th style="width:8%">' + esc(o) + '</th>'; }).join('') : '<th style="width:18%">Hasil</th>') +
        (na ? '<th style="width:6%">N/A</th>' : '') + '<th style="width:22%">Keterangan</th>' + (bk ? '<th style="width:8%">Bukti</th>' : '') + '</tr></thead><tbody>' +
        b.baris.map(function (r) {
          var n = 3 + (ko ? ko.length : 1) + (na ? 1 : 0) + (bk ? 1 : 0) - 1;
          if (r.header) return '<tr class="hd"><td class="c">' + esc(r.no) + '</td><td colspan="' + (n - 1) + '">' + esc(r.u) + '</td></tr>';
          return '<tr' + (r.nok ? ' class="nok"' : '') + '><td class="c">' + esc(r.no) + '</td><td>' + esc(r.u) + '</td>' + (ko ? r.centang.map(function (c) { return '<td class="c">' + (c ? '✓' : '') + '</td>'; }).join('') : '<td>' + esc(r.hasil) + '</td>') +
            (na ? '<td class="c">' + (r.na ? '✓' : '') + '</td>' : '') + '<td>' + esc(r.ket) + '</td>' + (bk ? '<td class="c">' + (r.lamp.length ? 'Lamp. ' + r.lamp.join(', ') : '') + '</td>' : '') + '</tr>';
        }).join('') + '</tbody></table>';
    });
    if (!m.khusus) isi += ringkasHtml;
    if (m.d.temuan.length) isi += '<h3>Temuan</h3><table class="isi"><thead><tr><th style="width:6%">No</th><th>Uraian temuan</th><th style="width:14%">Klasifikasi</th><th style="width:14%">Batas waktu</th><th style="width:14%">Status</th></tr></thead><tbody>' +
      m.d.temuan.map(function (t, i) { return '<tr><td class="c">' + (i + 1) + '</td><td>' + esc(t.uraian) + '</td><td class="c">' + esc(LABEL.klasifikasi[t.klasifikasi] || t.klasifikasi) + '</td><td class="c">' + esc(t.batas_waktu ? Formulir.tglPanjang(t.batas_waktu) : '') + '</td><td class="c">' + esc(LABEL.temuan[t.status] || t.status) + '</td></tr>'; }).join('') + '</tbody></table>';
    if (m.x.catatan_umum || m.x.rekomendasi) isi += '<h3>Catatan &amp; rekomendasi</h3><table class="isi"><tbody><tr><td style="white-space:pre-line">' + esc([m.x.catatan_umum, m.x.rekomendasi ? 'Rekomendasi: ' + m.x.rekomendasi : ''].filter(Boolean).join('\n\n')) + '</td></tr></tbody></table>';
    if (m.lampiran.length && m.op.bukti !== 'TIDAK') {
      isi += '<h3>Lampiran bukti</h3><table class="isi"><thead><tr><th style="width:8%">Lamp.</th><th>Item</th><th style="width:30%">Berkas</th><th style="width:10%">Jenis</th></tr></thead><tbody>' +
        m.lampiran.map(function (l) { return '<tr><td class="c">' + l.no + '</td><td>' + esc(l.item) + '</td><td>' + esc(l.nama) + '</td><td class="c">' + esc(CetakUmum.jenisBerkas(l.mime)) + '</td></tr>'; }).join('') + '</tbody></table>';
      var foto = m.lampiran.filter(function (l) { return l.data; });
      if (foto.length) isi += '<div class="lamp">' + foto.map(function (l) { return '<figure><img src="' + l.data + '" alt=""><figcaption>Lamp. ' + l.no + ' — ' + esc(l.item.slice(0, 90)) + '</figcaption></figure>'; }).join('') + '</div>';
    }
    // pengesahan & QR selalu di akhir dokumen
    if (m.f.tata_letak === 'KDK') isi += CetakUmum.ttdKdkHtml(m); else
    isi += '<h3>Pengesahan</h3><table class="ttd"><tr>' + m.ttd.map(function (t) { return '<td style="width:' + Math.floor(100 / m.ttd.length) + '%">' + esc(t.label) + '<br>' + esc(t.jabatan) + '<div style="height:46px"></div><b><u>' + esc(t.nama || '(..............................)') + '</u></b>' + (t.tgl ? '<br><small>' + esc(Formulir.tglPanjang(t.tgl)) + '</small>' : '') + '</td>'; }).join('') + '</tr></table>';
    if (m.qr) isi += '<div class="qr">' + QR.svg(m.qr.url, 92) + '<div><b>Verifikasi keaslian dokumen</b><br>Pindai kode QR atau buka ' + esc(m.qr.url) + '<br>Kode: ' + esc(m.qr.kode) + '</div></div>';
    var h = '<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>' + esc(m.nama) + '</title><style>' + gaya + '</style></head><body>' +
      '<table class="halaman"><thead><tr><td>' + Formulir.kopHtml(f, null, '') + '<div style="height:6px"></div></td></tr></thead><tfoot><tr><td>' + Formulir.kakiHtml(f) + '</td></tr></tfoot><tbody><tr><td>' + isi + '</td></tr></tbody></table></body></html>';
    return h;
  },
  /** Blok tanda tangan Checklist Inspeksi Kondisi Kapal TF-101.00.01: Pelaksana (Manager Teknik) & Mengetahui (Nakhoda). */
  ttdKdk: function (m) {
    var cari = function (p) { return m.ttd.filter(function (t, i) { return (m.f.penanda_tangan || [])[i] && m.f.penanda_tangan[i].peran === p; })[0] || {}; };
    var a = cari('PEMERIKSA'), b = cari('NAKHODA');
    var J = function (p, def) { return typeof Pengesahan !== 'undefined' ? Pengesahan.jab(m.d, p, def) : def; };
    return { tanggal: Formulir.tglPanjang(m.x.tgl_selesai || m.x.tgl_mulai), baris: [['Pelaksana', a.nama || m.x.pelaksana_nama || '', J('PEMERIKSA', a.jabatan && a.jabatan !== 'Pemeriksa' ? a.jabatan : 'Manager Teknik'), ''], ['Mengetahui', b.nama || m.d.diketahui_nama || m.x.nakhoda || '', J('NAKHODA', b.jabatan || 'Nakhoda'), '']] };
  },
  ttdKdkHtml: function (m) {
    var b = this.ttdKdk(m);
    return '<div style="page-break-inside:avoid;margin-top:12px"><div style="text-align:right;font-weight:700">Tanggal ' + esc(b.tanggal) + '</div><table class="isi"><tr><th style="width:25%"></th><th style="width:25%">NAMA</th><th style="width:25%">JABATAN</th><th style="width:25%">TANDA TANGAN</th></tr>' +
      b.baris.map(function (r) { return '<tr style="height:42px">' + r.map(function (v) { return '<td class="c" style="vertical-align:middle">' + esc(v) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table></div>';
  },
  jenisBerkas: function (m) { m = String(m || ''); return /^image/.test(m) ? 'Foto' : /^video/.test(m) ? 'Video' : /pdf/.test(m) ? 'PDF' : /word/.test(m) ? 'Word' : /sheet|excel/.test(m) ? 'Excel' : 'Berkas'; },

  /* ---------------- Word .docx ---------------- */
  docx: function (m) {
    var f = m.f, lanskap = m.op.orientasi === 'LANSKAP', W = m.op.kertas === 'F4' ? 12240 : 11906, H = m.op.kertas === 'F4' ? 18720 : m.op.kertas === 'LETTER' ? 15840 : 16838;
    if (m.op.kertas === 'LETTER') W = 12240;
    if (lanskap) { var t = W; W = H; H = t; }
    var mar = 720, area = W - 2 * mar, media = [], rel = [], idGb = 10;
    var xe = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
    var run = function (t, o) { o = o || {}; return '<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>' + (o.b ? '<w:b/>' : '') + (o.i ? '<w:i/>' : '') + (o.u ? '<w:u w:val="single"/>' : '') + '<w:sz w:val="' + (o.sz || 18) + '"/></w:rPr>' + String(t == null ? '' : t).split('\n').map(function (s, i) { return (i ? '<w:br/>' : '') + '<w:t xml:space="preserve">' + xe(s) + '</w:t>'; }).join('') + '</w:r>'; };
    var par = function (t, o) { o = o || {}; return '<w:p><w:pPr><w:spacing w:before="' + (o.sebelum || 0) + '" w:after="' + (o.sesudah == null ? 40 : o.sesudah) + '"/>' + (o.jc ? '<w:jc w:val="' + o.jc + '"/>' : '') + (o.simpan ? '<w:keepNext/>' : '') + '</w:pPr>' + (Array.isArray(t) ? t.join('') : run(t, o)) + '</w:p>'; };
    var gambar = function (dataUrl, maksW, maksH, nama) {
      var mm = /^data:image\/(png|jpeg);base64,(.+)$/.exec(dataUrl || ''); if (!mm) return '';
      var bin = atob(mm[2]), arr = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      var uk = CetakUmum.ukuranGambar(arr, mm[1]), s = Math.min(maksW / uk.w, maksH / uk.h, 1e9), cx = Math.round(uk.w * s), cy = Math.round(uk.h * s);
      var id = 'rIdG' + (++idGb), file = 'media/g' + idGb + '.' + (mm[1] === 'png' ? 'png' : 'jpeg');
      media.push({ nama: 'word/' + file, data: arr }); rel.push({ id: id, target: file });
      return '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' + cx + '" cy="' + cy + '"/><wp:docPr id="' + idGb + '" name="' + xe(nama || 'gambar') + '"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="' + idGb + '" name="' + xe(nama || 'gambar') + '"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="' + id + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
    };
    var batas = '<w:tblBorders>' + ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(function (s) { return '<w:' + s + ' w:val="single" w:sz="4" w:space="0" w:color="000000"/>'; }).join('') + '</w:tblBorders>';
    var sel = function (isi, w, o) { o = o || {}; return '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/>' + (o.span ? '<w:gridSpan w:val="' + o.span + '"/>' : '') + (o.vm ? '<w:vMerge' + (o.vm === 'awal' ? ' w:val="restart"' : '') + '/>' : '') + (o.isi ? '<w:shd w:val="clear" w:color="auto" w:fill="' + o.isi + '"/>' : '') + '<w:vAlign w:val="' + (o.va || 'top') + '"/></w:tcPr>' + (isi || '<w:p/>') + '</w:tc>'; };
    var tabel = function (lebar, barisXml, kepala) { return '<w:tbl><w:tblPr><w:tblW w:w="' + area + '" w:type="dxa"/>' + batas + '<w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="70" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>' + lebar.map(function (w) { return '<w:gridCol w:w="' + w + '"/>'; }).join('') + '</w:tblGrid>' + (kepala || '') + barisXml + '</w:tbl>'; };
    var lebarP = function (persen) { var tot = 0, arr = persen.map(function (p, i) { var w = i === persen.length - 1 ? 0 : Math.round(area * p / 100); tot += w; return w; }); arr[arr.length - 1] = area - tot; return arr; };
    // ---- header (kop di setiap halaman) ----
    var kopBaris = (f.kop_baris || [['No. Dokumen', f.nomor_dokumen], f.edisi ? ['Edisi', f.edisi] : null, ['Revisi', f.revisi], ['Berlaku Efektif', f.tgl_berlaku ? Formulir.tglPanjang(f.tgl_berlaku) : ''], ['Halaman', null]]).filter(Boolean);
    var lk = lebarP(f.logo_kanan ? [19, 41, 13, 14, 13] : [21, 48, 15, 16]), relH = [];
    var simpanRel = rel; rel = relH;
    var logoKiri = f.logo ? par([gambar(f.logo, lk[0] * 635 - 80000, 560000, 'logo')], { jc: 'center', sesudah: 0 }) : par(f.perusahaan || '', { b: true, jc: 'center', sesudah: 0 });
    var logoKanan = f.logo_kanan ? par([gambar(f.logo_kanan, lk[4] * 635 - 80000, 560000, 'logo2')], { jc: 'center', sesudah: 0 }) : '';
    var judulX = par(f.judul || '', { b: true, sz: 24, jc: 'center', sesudah: 0 }) + (f.sub_judul ? par(f.sub_judul, { sz: 18, jc: 'center', sesudah: 0 }) : '') + (f.unit ? par(f.unit, { sz: 16, jc: 'center', sesudah: 0 }) : '');
    var halRun = run('', {}) + '<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="17"/></w:rPr><w:t xml:space="preserve">: </w:t></w:r><w:r><w:rPr><w:sz w:val="17"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:sz w:val="17"/></w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:rPr><w:sz w:val="17"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:sz w:val="17"/></w:rPr><w:t>1</w:t></w:r><w:r><w:rPr><w:sz w:val="17"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r>' +
      '<w:r><w:rPr><w:sz w:val="17"/></w:rPr><w:t xml:space="preserve"> dari </w:t></w:r><w:r><w:rPr><w:sz w:val="17"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:sz w:val="17"/></w:rPr><w:instrText xml:space="preserve"> NUMPAGES </w:instrText></w:r><w:r><w:rPr><w:sz w:val="17"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:sz w:val="17"/></w:rPr><w:t>1</w:t></w:r><w:r><w:rPr><w:sz w:val="17"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r>';
    var kopXml = tabel(lk, kopBaris.map(function (b, i) {
      return '<w:tr>' + sel(i === 0 ? logoKiri : '', lk[0], { vm: i === 0 ? 'awal' : 'lanjut', va: 'center' }) + sel(i === 0 ? judulX : '', lk[1], { vm: i === 0 ? 'awal' : 'lanjut', va: 'center' }) +
        sel(par(b[0], { sz: 17, sesudah: 0 }), lk[2], { va: 'center' }) + sel(b[1] === null ? '<w:p><w:pPr><w:spacing w:after="0"/></w:pPr>' + halRun + '</w:p>' : par(': ' + (b[1] || ''), { sz: 17, sesudah: 0 }), lk[3], { va: 'center' }) +
        (f.logo_kanan ? sel(i === 0 ? logoKanan : '', lk[4], { vm: i === 0 ? 'awal' : 'lanjut', va: 'center' }) : '') + '</w:tr>';
    }).join('')) + par('', { sesudah: 60 });
    rel = simpanRel;
    var NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
    var header = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr ' + NS + '>' + kopXml + '</w:hdr>';
    var lf = lebarP([40, 30, 30]), bTanpa = '<w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="000000"/></w:tblBorders>';
    var footer = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ' + NS + '><w:tbl><w:tblPr><w:tblW w:w="' + area + '" w:type="dxa"/>' + bTanpa + '<w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>' + lf.map(function (w) { return '<w:gridCol w:w="' + w + '"/>'; }).join('') + '</w:tblGrid><w:tr>' +
      sel(par(f.footer_kiri || '', { i: true, sz: 15, sesudah: 0 }), lf[0]) + sel(par(f.footer_tengah || '', { i: true, sz: 15, jc: 'center', sesudah: 0 }), lf[1]) + sel(par(f.footer_kanan || '', { i: true, sz: 15, jc: 'right', sesudah: 0 }), lf[2]) + '</w:tr></w:tbl></w:ftr>';
    // ---- isi ----
    var judulBag = function (t) { return par(String(t).toUpperCase(), { b: true, sz: 19, sebelum: 160, sesudah: 60, simpan: true }); };
    var li = lebarP([28, 72]);
    var body = judulBag('Identitas') + tabel(li, m.identitas.map(function (r) { return '<w:tr>' + sel(par(r[0], { sz: 18, sesudah: 0 }), li[0]) + sel(par(': ' + r[1], { sz: 18, sesudah: 0 }), li[1]) + '</w:tr>'; }).join('')).replace(batas, '<w:tblBorders/>');
    var lr = lebarP([45, 55]), ringkasX = judulBag(m.judulRingkasan || 'Ringkasan hasil') + tabel(lr, m.ringkasan.map(function (r) { return '<w:tr>' + sel(par(r[0], { sz: 17, sesudah: 0 }), lr[0]) + sel(par(String(r[1]), { sz: 17, sesudah: 0 }), lr[1]) + '</w:tr>'; }).join(''));
    if (m.khusus) {
      body += ringkasX;
      m.khusus.forEach(function (t) {
        var lk2 = lebarP(t.kolom.map(function (c) { return c[1]; }));
        var kep2 = '<w:tr><w:trPr><w:tblHeader/></w:trPr>' + t.kolom.map(function (c, j) { return sel(par(c[0], { b: true, sz: 16, jc: 'center', sesudah: 0 }), lk2[j], { isi: 'E6E6E6', va: 'center' }); }).join('') + '</w:tr>';
        var bar2 = t.baris.length ? t.baris.map(function (r) { return '<w:tr><w:trPr><w:cantSplit/></w:trPr>' + r.map(function (v, j) { return sel(par(v, { sz: 16, sesudah: 0, jc: j === 0 || t.kolom[j][1] <= 9 ? 'center' : null }), lk2[j]); }).join('') + '</w:tr>'; }).join('')
          : '<w:tr>' + sel(par(t.kosong || 'Tidak ada data.', { sz: 17, jc: 'center', sesudah: 0 }), area, { span: t.kolom.length }) + '</w:tr>';
        body += judulBag(t.judul) + tabel(lk2, bar2, kep2);
      });
    }
    m.bagian.forEach(function (b) {
      var ko = b.kolomOpsi, na = m.op.kolom_na !== 'TIDAK', bk = m.op.bukti !== 'TIDAK';
      var persen = [6].concat([0]).concat(ko ? ko.map(function () { return 8; }) : [18]).concat(na ? [6] : []).concat([22]).concat(bk ? [8] : []);
      var sisa = 100 - persen.reduce(function (a, b2) { return a + b2; }, 0); persen[1] = sisa;
      var lb = lebarP(persen), judulKol = ['No', 'Uraian'].concat(ko || ['Hasil']).concat(na ? ['N/A'] : []).concat(['Keterangan']).concat(bk ? ['Bukti'] : []);
      var kep = '<w:tr><w:trPr><w:tblHeader/></w:trPr>' + judulKol.map(function (k, i) { return sel(par(k, { b: true, sz: 16, jc: 'center', sesudah: 0 }), lb[i], { isi: 'E6E6E6', va: 'center' }); }).join('') + '</w:tr>';
      var bar = b.baris.map(function (r) {
        if (r.header) return '<w:tr><w:trPr><w:cantSplit/></w:trPr>' + sel(par(r.no, { b: true, sz: 17, jc: 'center', sesudah: 0 }), lb[0], { isi: 'F2F2F2' }) + sel(par(r.u, { b: true, sz: 17, sesudah: 0 }), area - lb[0], { span: lb.length - 1, isi: 'F2F2F2' }) + '</w:tr>';
        var c = [par(r.no, { sz: 17, jc: 'center', sesudah: 0 }), par(r.u, { sz: 17, sesudah: 0 })].concat(ko ? r.centang.map(function (x) { return par(x ? '✓' : '', { sz: 18, b: true, jc: 'center', sesudah: 0 }); }) : [par(r.hasil, { sz: 17, sesudah: 0 })])
          .concat(na ? [par(r.na ? '✓' : '', { sz: 18, b: true, jc: 'center', sesudah: 0 })] : []).concat([par(r.ket, { sz: 16, sesudah: 0 })]).concat(bk ? [par(r.lamp.length ? 'Lamp. ' + r.lamp.join(', ') : '', { sz: 15, jc: 'center', sesudah: 0 })] : []);
        return '<w:tr><w:trPr><w:cantSplit/></w:trPr>' + c.map(function (x, i) { return sel(x, lb[i], r.nok ? { isi: 'FFF4F2' } : {}); }).join('') + '</w:tr>';
      }).join('');
      body += judulBag(b.judul) + tabel(lb, bar, kep);
    });
    if (!m.khusus) body += ringkasX;
    if (m.d.temuan.length) {
      var lt = lebarP([6, 52, 14, 14, 14]);
      body += judulBag('Temuan') + tabel(lt, m.d.temuan.map(function (t, i) { return '<w:tr><w:trPr><w:cantSplit/></w:trPr>' + [String(i + 1), t.uraian, LABEL.klasifikasi[t.klasifikasi] || t.klasifikasi, t.batas_waktu ? Formulir.tglPanjang(t.batas_waktu) : '', LABEL.temuan[t.status] || t.status].map(function (v, j) { return sel(par(v, { sz: 17, sesudah: 0, jc: j === 1 ? null : 'center' }), lt[j]); }).join('') + '</w:tr>'; }).join(''),
        '<w:tr><w:trPr><w:tblHeader/></w:trPr>' + ['No', 'Uraian temuan', 'Klasifikasi', 'Batas waktu', 'Status'].map(function (k, j) { return sel(par(k, { b: true, sz: 16, jc: 'center', sesudah: 0 }), lt[j], { isi: 'E6E6E6' }); }).join('') + '</w:tr>');
    }
    if (m.x.catatan_umum || m.x.rekomendasi) body += judulBag('Catatan & rekomendasi') + tabel([area], '<w:tr>' + sel(par([m.x.catatan_umum, m.x.rekomendasi ? 'Rekomendasi: ' + m.x.rekomendasi : ''].filter(Boolean).join('\n\n'), { sz: 17, sesudah: 0 }), area) + '</w:tr>');
    if (m.lampiran.length && m.op.bukti !== 'TIDAK') {
      var ll = lebarP([8, 50, 30, 12]);
      body += judulBag('Lampiran bukti') + tabel(ll, m.lampiran.map(function (l) { return '<w:tr><w:trPr><w:cantSplit/></w:trPr>' + [String(l.no), l.item, l.nama, CetakUmum.jenisBerkas(l.mime)].map(function (v, j) { return sel(par(v, { sz: 16, sesudah: 0, jc: j === 0 || j === 3 ? 'center' : null }), ll[j]); }).join('') + '</w:tr>'; }).join(''),
        '<w:tr><w:trPr><w:tblHeader/></w:trPr>' + ['Lamp.', 'Item', 'Berkas', 'Jenis'].map(function (k, j) { return sel(par(k, { b: true, sz: 16, jc: 'center', sesudah: 0 }), ll[j], { isi: 'E6E6E6' }); }).join('') + '</w:tr>');
      var foto = m.lampiran.filter(function (l) { return l.data; });
      if (foto.length) {
        var lg = lebarP([33.3, 33.3, 33.4]), baris = '';
        for (var i = 0; i < foto.length; i += 3) {
          baris += '<w:tr><w:trPr><w:cantSplit/></w:trPr>' + [0, 1, 2].map(function (j) { var l = foto[i + j]; return sel(l ? par([gambar(l.data, lg[j] * 635 - 120000, 1500000, 'Lamp ' + l.no)], { jc: 'center', sesudah: 0 }) + par('Lamp. ' + l.no + ' — ' + l.item.slice(0, 80), { sz: 14, jc: 'center', sesudah: 0 }) : '', lg[j]); }).join('') + '</w:tr>';
        }
        body += tabel(lg, baris);
      }
    }
    // pengesahan & QR di akhir
    var n = m.ttd.length, lw = lebarP(m.ttd.map(function () { return 100 / n; }));
    if (m.f.tata_letak === 'KDK') {          // v2.5: tabel tanda tangan TF-101.00.01 (NAMA | JABATAN | TANDA TANGAN)
      var lq = lebarP([25, 25, 25, 25]), bq = CetakUmum.ttdKdk(m);
      body += par('Tanggal ' + bq.tanggal, { b: true, sz: 18, jc: 'right', sebelum: 200, simpan: true }) + tabel(lq, [['', 'NAMA', 'JABATAN', 'TANDA TANGAN']].concat(bq.baris).map(function (r, ri) {
        return '<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="' + (ri ? 560 : 397) + '"/></w:trPr>' + r.map(function (v, j) { return sel(par(v, { sz: 18, jc: 'center', sesudah: 0, simpan: ri < bq.baris.length }), lq[j], { va: 'center' }); }).join('') + '</w:tr>';
      }).join(''));
    } else
    body += judulBag('Pengesahan') + tabel(lw, '<w:tr><w:trPr><w:cantSplit/></w:trPr>' + m.ttd.map(function (t, i) {
      return sel(par(t.label, { sz: 17, jc: 'center', sesudah: 0 }) + par(t.jabatan, { sz: 17, jc: 'center', sesudah: 900 }) + par([run(t.nama || '(..............................)', { b: true, u: true, sz: 18 })], { jc: 'center', sesudah: 0 }) + (t.tgl ? par(Formulir.tglPanjang(t.tgl), { sz: 15, jc: 'center', sesudah: 0 }) : ''), lw[i]);
    }).join('') + '</w:tr>');
    if (m.qr) {
      var png = QR.png(m.qr.url, 220), du = 'data:image/png;base64,' + btoa(Array.prototype.map.call(png.data, function (c) { return String.fromCharCode(c); }).join(''));
      body += par([gambar(du, 1000000, 1000000, 'QR')], { sebelum: 200, sesudah: 0 }) + par('Verifikasi keaslian dokumen: ' + m.qr.url + '  (kode ' + m.qr.kode + ')', { sz: 15 });
    }
    var doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ' + NS + '><w:body>' + body +
      '<w:sectPr><w:headerReference w:type="default" r:id="rIdH"/><w:footerReference w:type="default" r:id="rIdF"/><w:pgSz w:w="' + W + '" w:h="' + H + '"' + (lanskap ? ' w:orient="landscape"' : '') + '/><w:pgMar w:top="' + (kopBaris.length * 330 + 900) + '" w:right="' + mar + '" w:bottom="900" w:left="' + mar + '" w:header="420" w:footer="420" w:gutter="0"/></w:sectPr></w:body></w:document>';
    var relX = function (arr, extra) { return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + (extra || '') + arr.map(function (r) { return '<Relationship Id="' + r.id + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="' + r.target + '"/>'; }).join('') + '</Relationships>'; };
    var berkas = [
      { nama: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>' },
      { nama: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>' },
      { nama: 'word/_rels/document.xml.rels', data: relX(rel, '<Relationship Id="rIdS" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdH" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/><Relationship Id="rIdF" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>') },
      { nama: 'word/_rels/header1.xml.rels', data: relX(relH) },
      { nama: 'word/styles.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="18"/><w:lang w:val="id-ID"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="40" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults></w:styles>' },
      { nama: 'word/header1.xml', data: header }, { nama: 'word/footer1.xml', data: footer }, { nama: 'word/document.xml', data: doc }
    ].concat(media);
    var blob = Zip.buat(berkas, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    unduhBlob(blob, String(m.nama).replace(/[^\w\-.]+/g, '_') + '.docx');
    return blob;
  },
  /** Ukuran piksel PNG/JPEG dari byte (tanpa memuat gambar). */
  ukuranGambar: function (a, jenis) {
    if (jenis === 'png') return { w: (a[16] << 24 | a[17] << 16 | a[18] << 8 | a[19]) * 9525, h: (a[20] << 24 | a[21] << 16 | a[22] << 8 | a[23]) * 9525 };
    var i = 2; while (i < a.length) { if (a[i] !== 0xFF) { i++; continue; } var mk = a[i + 1], len = a[i + 2] << 8 | a[i + 3]; if (mk >= 0xC0 && mk <= 0xC3) return { h: (a[i + 5] << 8 | a[i + 6]) * 9525, w: (a[i + 7] << 8 | a[i + 8]) * 9525 }; i += 2 + len; }
    return { w: 1600000, h: 1200000 };
  }
};
var PERAN_LABEL_TTD = { PEMERIKSA: 'Diperiksa oleh', NAKHODA: 'Mengetahui', PENYETUJU: 'Disetujui oleh', KKM: 'KKM', MUALIM_1: 'Mualim I', LAINNYA: '' };
