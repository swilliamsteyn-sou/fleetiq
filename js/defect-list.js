/* FLEETIQ v2.9 — Ekspor Temuan ke Excel format "Defect List" (Lampiran Pemenuhan NC), mengikuti contoh berkas pengguna:
 *  Lembar "Finding <kapal>" (satu per kapal):
 *    B2 judul · G3 =COUNTA(status) · baris 4 kepala: No. | List Finding/Rekomendasi | Inspector | PIC | Due Date | Status | Closed Date |
 *    Recommendation | Action Plan | Status Persetujuan | Coment Pusat | Lampiran Persetujuan (M:N) | Status Berkas | Coment Berkas |
 *    Lampiran BA/DOkumentasi | Vendor  (+ kolom S "Ref. FleetIQ" untuk menelusuri kembali ke aplikasi)
 *    Status berdaftar pilihan Open/Progres/Close, warna bersyarat (Close hijau, Progres kuning), beku di D5, A4 lanskap muat 1 halaman lebar.
 *  Lembar "Uraian <kapal>": Permohonan Persetujuan Biaya Pemenuhan Temuan (No | Uraian | Spesifikasi | Jumlah | Satuan | Harga Satuan | Jumlah),
 *    diisi dari kebutuhan pengadaan yang tertaut ke temuan; JUMLAH, PPN 11%, dan total memakai rumus Excel; blok tanda tangan.
 *  Usulan pekerjaan docking tampil di kolom Recommendation. Tanpa pustaka luar (memakai Zip dari ekspor.js). */
'use strict';

var DefectList = {
  BULAN_EN: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  STATUS: { OPEN: 'Open', REJECTED: 'Progres', IN_PROGRESS: 'Progres', PENDING_VERIFICATION: 'Progres', CLOSED: 'Close' },
  KEPALA: ['No.', 'List Finding/Rekomendasi', 'Inspector', 'PIC', 'Due Date', 'Status', 'Closed Date', 'Recommendation', 'Action Plan', 'Status Persetujuan',
    'Coment Pusat', 'Lampiran Persetujuan', '', 'Status Berkas', 'Coment Berkas', 'Lampiran BA/DOkumentasi', 'Vendor', 'Ref. FleetIQ'],
  LEBAR: { A: 3.44, B: 5.66, C: 68.66, D: 13.55, E: 18.44, F: 15.11, G: 11, H: 14, I: 42.11, J: 27.89, K: 24.33, L: 15.11, M: 15.44, N: 8.43, O: 20.89, P: 15.11, Q: 17.55, R: 35.11, S: 22 },

  /** Status FleetIQ → Open / Progres / Close. */
  status: function (s) { return this.STATUS[s] || 'Open'; },
  bulanTahun: function (iso) { var d = String(iso || hariIni()); return this.BULAN_EN[+d.slice(5, 7) - 1] + "'" + d.slice(0, 4); },
  /** Label sumber singkat untuk judul (SPM, VOTE, Sea Trial, …). */
  sumber: function (r) {
    if (r.jenis_inspeksi) return { SPM: 'Pemeriksaan SPM', KDK: 'Inspeksi Kondisi Kapal', VOTE: 'VOTE', GI: 'General Inspection' }[r.jenis_inspeksi] || (LABEL.jenis_inspeksi[r.jenis_inspeksi] || r.jenis_inspeksi);
    return (LABEL.sumber[r.sumber] || r.sumber || 'Temuan');
  },
  judulSumber: function (rows) {
    var u = []; rows.forEach(function (r) { var s = DefectList.sumber(r); if (u.indexOf(s) < 0) u.push(s); });
    return u.length && u.length <= 3 ? u.join(' & ') : 'Temuan';
  },
  inspektur: function (r) { return r.pemeriksa || r.dicatat_oleh || this.sumber(r); },
  uraian: function (r) {
    var u = String(r.uraian || '').trim(), k = String(r.komponen || '').trim();
    return k && u.toLowerCase().indexOf(k.toLowerCase()) < 0 ? u + ' (' + k + ')' : u;
  },
  rekomendasi: function (r) {
    var b = [];
    if (r.rekomendasi) b.push(r.rekomendasi);
    if (r.usulan_docking) {
      var kat = (LABEL.kategori_pkd || {})[r.usulan_docking_kategori] || '', pk = r.pekerjaan_docking;
      b.push('Pekerjaan Dock berikutnya' + (kat ? ' (' + kat + ')' : '') + (pk ? ' · ' + pk.docking_id + ' ' + (LABEL.pekerjaan[pk.status] || pk.status) : '') +
        (r.usulan_docking_uraian && r.usulan_docking_uraian !== r.uraian ? ': ' + r.usulan_docking_uraian : ''));
    }
    return b.join('\n');
  },
  persetujuan: function (r) {
    if (r.status === 'CLOSED') return r.verifikasi && r.verifikasi.hasil === 'TERIMA' ? 'Disetujui' : 'Ditutup';
    if (r.status === 'PENDING_VERIFICATION') return 'Menunggu verifikasi';
    if (r.status === 'REJECTED') return 'Ditolak';
    return '';
  },
  /** Baris tabel lembar Finding (nilai mentah; tanggal ISO). */
  baris: function (rows) {
    var self = this;
    return rows.map(function (r, i) {
      var nb = (r.bukti || 0) + (r.foto || 0);
      return { no: i + 1, uraian: self.uraian(r), inspektur: self.inspektur(r), pic: r.pic || '', due: r.batas_waktu || '', status: self.status(r.status),
        closed: r.status === 'CLOSED' ? r.ditutup_pada || '' : '', rekom: self.rekomendasi(r), action: r.action_plan || '', setuju: self.persetujuan(r),
        komentar: r.verifikasi && r.verifikasi.catatan ? r.verifikasi.catatan + (r.verifikasi.oleh ? ' (' + r.verifikasi.oleh + ')' : '') : '',
        berkas: r.bukti ? 'Ada' : '', lampiran: nb ? nb + ' berkas di FleetIQ' : '', vendor: r.vendor || '',
        ref: r.temuan_id + ' · ' + (LABEL.klasifikasi[r.klasifikasi] || r.klasifikasi || '') + (r.lewat ? ' · lewat batas' : ''), lewat: !!r.lewat };
    });
  },
  /** Kelompok per kapal (urut nama kapal). */
  perKapal: function (rows) {
    var m = {}, urut = [];
    rows.forEach(function (r) { if (!m[r.kapal_id]) { m[r.kapal_id] = { kapal_id: r.kapal_id, nama: r.nama_kapal, rows: [] }; urut.push(m[r.kapal_id]); } m[r.kapal_id].rows.push(r); });
    return urut.sort(function (a, b) { return String(a.nama).localeCompare(String(b.nama)); });
  },
  judul: function (g, hari) { return 'Lampiran Pemenuhan NC ' + this.judulSumber(g.rows) + ' ' + this.namaKapal(g.nama) + ' ' + this.bulanTahun(hari); },
  judulUraian: function (g, hari) { return 'Permohonan Persetujuan Biaya Pemenuhan Temuan NC ' + this.judulSumber(g.rows) + ' ' + this.namaKapal(g.nama) + ' ' + String(hari || hariIni()).slice(0, 4); },
  namaKapal: function (n) { n = String(n || '').trim(); return /^KMP\.?\s/i.test(n) ? 'KMP. ' + this.kapital(n.replace(/^KMP\.?\s*/i, '')) : this.kapital(n); },
  kapital: function (s) { return String(s).toLowerCase().replace(/(^|[\s(\/-])([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); }); },
  namaLembar: function (awal, nama, dipakai) {
    var n = (awal + ' ' + namaKapalPendek(nama).toLowerCase().replace(/(^|\s)([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); })).replace(/[\\\/\?\*\[\]:]/g, ' ').slice(0, 31).trim(), x = n, i = 2;
    while (dipakai[x.toLowerCase()]) x = n.slice(0, 28) + ' ' + i++;
    dipakai[x.toLowerCase()] = 1; return x;
  },
  /** Baris lembar Uraian dari kebutuhan pengadaan yang tertaut ke temuan. */
  barisBiaya: function (rows) {
    var out = [];
    rows.forEach(function (r) {
      (r.pengadaan || []).forEach(function (p) {
        var j = Number(String(p.jumlah || '').replace(',', '.')) || 0, b = Number(p.biaya) || 0;
        out.push({ uraian: p.uraian || r.uraian, spes: r.temuan_id, jumlah: j || (b ? 1 : ''), satuan: p.satuan || (b && !j ? 'Ls' : ''), harga: b ? Math.round(b / (j || 1)) : '' });
      });
    });
    return out;
  },

  /* ---------------- Pratinjau (HTML) ---------------- */
  html: function (rows, hari) {
    var self = this, grup = this.perKapal(rows);
    var gaya = '@page{size:A4 landscape;margin:10mm}body{font:10px/1.35 Calibri,Arial,sans-serif;color:#000;margin:0}h1{font:700 15px Calibri,Arial,sans-serif;margin:6px 0 8px}' +
      'table{border-collapse:collapse;width:100%;margin-bottom:18px}th,td{border:1px solid #000;padding:3px 4px;vertical-align:middle}th{background:#BEBEBE;font-weight:700;text-align:center}' +
      'th.k2{background:#D0CECE}td.c{text-align:center}td.close,td.close+td{background:#9ED0B8}td.progres,td.progres+td{background:#FFF2CC}.lembar{page-break-after:always}.lembar:last-child{page-break-after:auto}' +
      '.ket{color:#555;font-size:9px;margin:-4px 0 8px}td.ref{color:#666;font-size:9px}';
    var tgl10 = function (s) { return s ? tgl(s) : ''; };
    return '<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>Defect List</title><style>' + gaya + '</style></head><body>' + grup.map(function (g) {
      var b = self.baris(g.rows);
      return '<div class="lembar"><h1>' + esc(self.judul(g, hari)) + '</h1><div class="ket">Lembar "' + esc(self.namaLembar('Finding', g.nama, {})) + '" · ' + b.length + ' temuan · ' +
        hitung(b, function (x) { return x.status === 'Close'; }) + ' Close · ' + hitung(b, function (x) { return x.status === 'Progres'; }) + ' Progres · ' + hitung(b, function (x) { return x.status === 'Open'; }) + ' Open</div>' +
        '<table><thead><tr>' + self.KEPALA.filter(function (k, i) { return i !== 12; }).map(function (k, i) { return '<th' + (i >= 7 && i < 16 ? ' class="k2"' : '') + '>' + esc(k) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        b.map(function (x) {
          return '<tr><td class="c">' + x.no + '</td><td>' + esc(x.uraian) + '</td><td class="c">' + esc(x.inspektur) + '</td><td class="c">' + esc(x.pic) + '</td><td class="c">' + tgl10(x.due) + '</td>' +
            '<td class="c ' + x.status.toLowerCase() + '">' + x.status + '</td><td class="c">' + tgl10(x.closed) + '</td><td style="white-space:pre-line">' + esc(x.rekom) + '</td><td class="c">' + esc(x.action) + '</td>' +
            '<td class="c">' + esc(x.setuju) + '</td><td>' + esc(x.komentar) + '</td><td></td><td class="c">' + esc(x.berkas) + '</td><td></td><td class="c">' + esc(x.lampiran) + '</td><td>' + esc(x.vendor) + '</td><td class="ref">' + esc(x.ref) + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    }).join('') + '</body></html>';
  },

  /* ---------------- Excel (.xlsx) ---------------- */
  /** Gaya sel (indeks cellXfs). */
  _gaya: function () {
    var tepi = '<left style="thin"><color rgb="FF000000"/></left><right style="thin"><color rgb="FF000000"/></right><top style="thin"><color rgb="FF000000"/></top><bottom style="thin"><color rgb="FF000000"/></bottom><diagonal/>';
    var fonts = ['<font><sz val="11"/><color rgb="FF000000"/><name val="Calibri"/><family val="2"/></font>',             // 0 biasa
      '<font><b/><sz val="11"/><color rgb="FF000000"/><name val="Calibri"/><family val="2"/></font>',                       // 1 tebal
      '<font><b/><sz val="16"/><color rgb="FF000000"/><name val="Calibri"/><family val="2"/></font>',                       // 2 judul
      '<font><sz val="12"/><color rgb="FF000000"/><name val="Calibri"/><family val="2"/></font>',                           // 3 uraian 12
      '<font><b/><sz val="14"/><color rgb="FF000000"/><name val="Calibri"/><family val="2"/></font>',                       // 4 judul uraian
      '<font><sz val="9"/><color rgb="FF7F7F7F"/><name val="Calibri"/><family val="2"/></font>'];                           // 5 ref abu
    var fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>',
      '<fill><patternFill patternType="solid"><fgColor rgb="FFBEBEBE"/><bgColor indexed="64"/></patternFill></fill>',      // 2 kepala abu
      '<fill><patternFill patternType="solid"><fgColor rgb="FFD0CECE"/><bgColor indexed="64"/></patternFill></fill>',      // 3 kepala pusat
      '<fill><patternFill patternType="solid"><fgColor rgb="FFD9E2F3"/><bgColor indexed="64"/></patternFill></fill>',      // 4 grup biaya
      '<fill><patternFill patternType="solid"><fgColor rgb="FFFEF2CB"/><bgColor indexed="64"/></patternFill></fill>'];     // 5 total biaya
    var borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>', '<border>' + tepi + '</border>'];
    var numFmts = '<numFmts count="2"><numFmt numFmtId="164" formatCode="dd&quot;-&quot;mmm&quot;-&quot;yyyy"/><numFmt numFmtId="165" formatCode="_-* #,##0_-;\\-* #,##0_-;_-* &quot;-&quot;??_-;_-@_-"/></numFmts>';
    var xf = function (font, fill, border, num, h, v, wrap) {
      return '<xf numFmtId="' + (num || 0) + '" fontId="' + font + '" fillId="' + fill + '" borderId="' + border + '" xfId="0"' + (num ? ' applyNumberFormat="1"' : '') + ' applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment' +
        (h ? ' horizontal="' + h + '"' : '') + ' vertical="' + (v || 'center') + '"' + (wrap ? ' wrapText="1"' : '') + '/></xf>';
    };
    // Urutan = indeks gaya yang dipakai di bawah (S.*)
    var daftar = [
      xf(0, 0, 0),                          // 0 bawaan
      xf(2, 0, 0, 0, null, 'center'),       // 1 judul 16
      xf(0, 0, 0, 0, 'center'),             // 2 COUNTA
      xf(1, 2, 1, 0, 'center', 'center', 1),// 3 kepala abu
      xf(1, 3, 1, 0, 'center', 'center', 1),// 4 kepala pusat
      xf(0, 0, 1, 0, 'center', 'center', 1),// 5 tengah berbingkai
      xf(3, 0, 1, 0, 'left', 'center', 1),  // 6 uraian 12 kiri
      xf(0, 0, 1, 164, 'center', 'center'), // 7 tanggal
      xf(0, 0, 1, 0, 'left', 'center', 1),  // 8 kiri berbingkai
      xf(5, 0, 1, 0, 'left', 'center', 1),  // 9 ref abu
      xf(4, 0, 0, 0, null, 'center'),       // 10 judul uraian 14
      xf(1, 4, 1, 0, 'center', 'center'),   // 11 grup biaya (huruf)
      xf(1, 4, 1, 0, 'left', 'center'),     // 12 grup biaya (teks)
      xf(0, 0, 1, 165, 'center', 'center'), // 13 rupiah
      xf(1, 5, 1, 0, 'right', 'center'),    // 14 total label
      xf(1, 5, 1, 165, 'center', 'center'), // 15 total angka
      xf(0, 0, 0, 0, 'center'),             // 16 tanda tangan
      xf(1, 0, 0, 0, 'center')              // 17 nama penanda tangan
    ];
    var dxf = '<dxfs count="2"><dxf><fill><patternFill patternType="solid"><bgColor rgb="FF9ED0B8"/></patternFill></fill></dxf><dxf><fill><patternFill patternType="solid"><bgColor rgb="FFFFF2CC"/></patternFill></fill></dxf></dxfs>';
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' + numFmts +
      '<fonts count="' + fonts.length + '">' + fonts.join('') + '</fonts><fills count="' + fills.length + '">' + fills.join('') + '</fills><borders count="' + borders.length + '">' + borders.join('') + '</borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="' + daftar.length + '">' + daftar.join('') + '</cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' + dxf + '</styleSheet>';
  },
  /** Nomor seri tanggal Excel dari ISO (tanpa zona waktu). */
  _serial: function (iso) { var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); if (!m) return null; return Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(1899, 11, 30)) / 86400000); },
  _sel: function (ref, v, s) {
    if (v == null || v === '') return '<c r="' + ref + '" s="' + s + '"/>';
    if (typeof v === 'object' && v.f) return '<c r="' + ref + '" s="' + s + '"><f>' + xmlEsc(v.f) + '</f></c>';
    if (typeof v === 'number' && isFinite(v)) return '<c r="' + ref + '" s="' + s + '"><v>' + v + '</v></c>';
    return '<c r="' + ref + '" s="' + s + '" t="inlineStr"><is><t xml:space="preserve">' + xmlEsc(teksPolos(v)) + '</t></is></c>';
  },
  _tinggi: function (teks, lebar) { var n = 1; String(teks || '').split('\n').forEach(function (b, i) { n += (i ? 1 : 0) + Math.floor(b.length / Math.max(8, lebar * 1.1)); }); return n; },
  lembarFinding: function (g, hari) {
    var self = this, b = this.baris(g.rows), akhir = Math.max(5, 4 + b.length), kol = 'BCDEFGHIJKLMNOPQRS'.split(''), baris = [];
    baris.push('<row r="2" ht="21" customHeight="1">' + this._sel('B2', this.judul(g, hari), 1) + '</row>');
    baris.push('<row r="3">' + this._sel('G3', { f: 'COUNTA(G5:G' + akhir + ')' }, 2) + '</row>');
    baris.push('<row r="4" ht="32.25" customHeight="1">' + kol.map(function (c, i) { return self._sel(c + '4', self.KEPALA[i], i >= 7 && i < 16 ? 4 : 3); }).join('') + '</row>');
    b.forEach(function (x, i) {
      var r = 5 + i, garis = Math.max(self._tinggi(x.uraian, 68), self._tinggi(x.rekom, 42), self._tinggi(x.action, 28)), ht = Math.max(16.5, Math.min(160, garis * 15.75));
      var nilai = [x.no, x.uraian, x.inspektur, x.pic, self._serial(x.due), x.status, self._serial(x.closed), x.rekom, x.action, x.setuju, x.komentar, '', '', x.berkas, '', x.lampiran, x.vendor, x.ref];
      var gaya = [5, 6, 5, 5, 7, 5, 7, 8, 5, 5, 8, 5, 5, 5, 8, 5, 8, 9];
      baris.push('<row r="' + r + '"' + (ht > 16.5 ? ' ht="' + ht.toFixed(2) + '" customHeight="1"' : '') + '>' + kol.map(function (c, j) { return self._sel(c + r, nilai[j], gaya[j]); }).join('') + '</row>');
    });
    var lebar = Object.keys(this.LEBAR).map(function (c, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + self.LEBAR[c] + '" customWidth="1"/>'; }).join('');
    var dv = b.length ? '<dataValidations count="1"><dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="G5:G' + akhir + '"><formula1>"Open,Progres,Close"</formula1></dataValidation></dataValidations>' : '';
    var cf = b.length ? '<conditionalFormatting sqref="G5:H' + akhir + '"><cfRule type="expression" dxfId="0" priority="1"><formula>$G5="Close"</formula></cfRule><cfRule type="expression" dxfId="1" priority="2"><formula>$G5="Progres"</formula></cfRule></conditionalFormatting>' : '';
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="B2:S' + akhir + '"/>' +
      '<sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane xSplit="3" ySplit="4" topLeftCell="D5" activePane="bottomRight" state="frozen"/><selection pane="topRight"/><selection pane="bottomLeft"/><selection pane="bottomRight" activeCell="D5" sqref="D5"/></sheetView></sheetViews>' +
      '<sheetFormatPr defaultRowHeight="14.4"/><cols>' + lebar + '</cols><sheetData>' + baris.join('') + '</sheetData>' +
      '<mergeCells count="' + (1 + b.length) + '"><mergeCell ref="M4:N4"/>' + b.map(function (x, i) { return '<mergeCell ref="M' + (5 + i) + ':N' + (5 + i) + '"/>'; }).join('') + '</mergeCells>' + cf + dv +
      '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>' +
      '<headerFooter><oddFooter>&amp;L&amp;8FLEETIQ · ' + xmlEsc(g.nama) + '&amp;R&amp;8Halaman &amp;P dari &amp;N</oddFooter></headerFooter></worksheet>';
  },
  lembarUraian: function (g, hari) {
    var self = this, item = this.barisBiaya(g.rows), kosong = !item.length, baris = [], r = 7;
    if (kosong) for (var i = 0; i < 5; i++) item.push({ uraian: '', spes: '', jumlah: '', satuan: '', harga: '' });
    baris.push('<row r="2" ht="19" customHeight="1">' + this._sel('C2', this.judulUraian(g, hari), 10) + '</row>');
    baris.push('<row r="4" ht="18" customHeight="1">' + ['No.', 'Uraian', 'Spesifikasi', 'Jumlah', 'Satuan', 'Harga Satuan', 'Jumlah'].map(function (k, i) { return self._sel('BCDEFGH'[i] + '4', k, 3); }).join('') + '</row>');
    baris.push('<row r="5">' + this._sel('B5', 'A', 11) + this._sel('C5', 'PEMENUHAN TEMUAN ' + this.namaKapal(g.nama).toUpperCase(), 12) + ['D', 'E', 'F', 'G', 'H'].map(function (c) { return self._sel(c + '5', '', 12); }).join('') + '</row>');
    baris.push('<row r="6">' + this._sel('B6', '', 11) + this._sel('C6', 'MA. ', 12) + ['D', 'E', 'F', 'G', 'H'].map(function (c) { return self._sel(c + '6', '', 12); }).join('') + '</row>');
    item.forEach(function (x, n) {
      baris.push('<row r="' + r + '">' + self._sel('B' + r, n === 0 ? 1 : { f: 'B' + (r - 1) + '+1' }, 5) + self._sel('C' + r, x.uraian, 8) + self._sel('D' + r, x.spes, 5) +
        self._sel('E' + r, x.jumlah === '' ? '' : Number(x.jumlah), 5) + self._sel('F' + r, x.satuan, 5) + self._sel('G' + r, x.harga === '' ? '' : Number(x.harga), 13) +
        self._sel('H' + r, { f: 'E' + r + '*G' + r }, 13) + '</row>');
      r++;
    });
    var awal = 7, akhirItem = r - 1, rJ = r + 1;
    var tot = function (row, label, f) { return '<row r="' + row + '">' + self._sel('B' + row, label, 14) + ['C', 'D', 'E', 'F', 'G'].map(function (c) { return self._sel(c + row, '', 14); }).join('') + self._sel('H' + row, { f: f }, 15) + '</row>'; };
    baris.push(tot(rJ, 'JUMLAH', 'SUM(H' + awal + ':H' + akhirItem + ')'));
    baris.push(tot(rJ + 1, 'PPN 11%', 'H' + rJ + '*11%'));
    baris.push(tot(rJ + 2, 'JUMLAH BIAYA PEMENUHAN TEMUAN Rp.', 'H' + rJ + '+H' + (rJ + 1)));
    var t1 = rJ + 5;
    baris.push('<row r="' + t1 + '">' + this._sel('C' + t1, 'Diperiksa Oleh,', 16) + this._sel('F' + t1, 'Dibuat Oleh,', 16) + '</row>');
    baris.push('<row r="' + (t1 + 1) + '">' + this._sel('C' + (t1 + 1), 'Manager Teknik', 16) + this._sel('F' + (t1 + 1), 'Staf Pemeliharaan Armada', 16) + '</row>');
    baris.push('<row r="' + (t1 + 6) + '">' + this._sel('C' + (t1 + 6), '(.................................)', 17) + this._sel('F' + (t1 + 6), '(.................................)', 17) + '</row>');
    var merge = [rJ, rJ + 1, rJ + 2].map(function (x) { return '<mergeCell ref="B' + x + ':G' + x + '"/>'; }).concat(['<mergeCell ref="F' + t1 + ':H' + t1 + '"/>', '<mergeCell ref="F' + (t1 + 1) + ':H' + (t1 + 1) + '"/>', '<mergeCell ref="F' + (t1 + 6) + ':H' + (t1 + 6) + '"/>']);
    var lebar = [['A', 3], ['B', 5.66], ['C', 40.66], ['D', 16.55], ['E', 11], ['F', 11.44], ['G', 17.44], ['H', 17.44]].map(function (x, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + x[1] + '" customWidth="1"/>'; }).join('');
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="14.4"/><cols>' + lebar + '</cols><sheetData>' + baris.join('') + '</sheetData>' +
      '<mergeCells count="' + merge.length + '">' + merge.join('') + '</mergeCells><pageMargins left="0.5" right="0.4" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>' +
      '<pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/></worksheet>';
  },
  /** Bangun Blob .xlsx. rows: hasil temuan.defectList. opsi.uraian (bawaan true) = sertakan lembar Uraian biaya. */
  blob: function (rows, hari, opsi) {
    opsi = opsi || {};
    var self = this, grup = this.perKapal(rows), lembar = [], dipakai = {};
    grup.forEach(function (g) {
      lembar.push({ nama: self.namaLembar('Finding', g.nama, dipakai), xml: self.lembarFinding(g, hari), cetak: true });
      if (opsi.uraian !== false) lembar.push({ nama: self.namaLembar('Uraian', g.nama, dipakai), xml: self.lembarUraian(g, hari) });
    });
    if (!lembar.length) lembar.push({ nama: 'Finding', xml: this.lembarFinding({ nama: '', rows: [] }, hari), cetak: true });
    var nama = lembar.map(function (l) { return xmlEsc(l.nama); });
    var defn = lembar.map(function (l, i) { return l.cetak ? '<definedName name="_xlnm.Print_Titles" localSheetId="' + i + '">\'' + nama[i].replace(/'/g, "''") + '\'!$4:$4</definedName>' : ''; }).join('');
    var berkas = [
      { nama: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + lembar.map(function (l, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>' },
      { nama: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>' },
      { nama: 'docProps/core.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>Defect List FLEETIQ</dc:title><dc:creator>FLEETIQ</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">' + new Date().toISOString().slice(0, 19) + 'Z</dcterms:created></cp:coreProperties>' },
      { nama: 'xl/workbook.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>' + lembar.map(function (l, i) { return '<sheet name="' + nama[i] + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets>' + (defn ? '<definedNames>' + defn + '</definedNames>' : '') + '<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>' },
      { nama: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + lembar.map(function (l, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') + '<Relationship Id="rId' + (lembar.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
      { nama: 'xl/styles.xml', data: this._gaya() }
    ];
    lembar.forEach(function (l, i) { berkas.push({ nama: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: l.xml }); });
    return Zip.buat(berkas, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  },
  namaBerkas: function (rows, hari) {
    var g = this.perKapal(rows), k = g.length === 1 ? namaKapalPendek(g[0].nama).replace(/\s+/g, '_') : 'Armada';
    return 'Defect_List_' + k + '_' + String(hari || hariIni()).slice(0, 10) + '.xlsx';
  },
  /** Ambil data dari server untuk daftar ID temuan, lalu bentuk butir menu ekspor (dengan pratinjau). */
  butirMenu: function (ambilIds) {
    var self = this, cache = null;
    var data = function () {
      var ids = ambilIds();
      if (!ids.length) return Promise.reject(new ApiError('VALIDATION', 'Tidak ada temuan pada filter ini.'));
      if (cache && cache.k === ids.join(',')) return Promise.resolve(cache.d);
      return Q('temuan.defectList', { ids: ids }, { paksa: true }).then(function (d) { cache = { k: ids.join(','), d: d }; return d; });
    };
    return { t: 'Defect List (.xlsx)', ikon: 'file-spreadsheet', jenisTtd: '', tombol: 'Unduh Excel',
      ket: 'Format "Lampiran Pemenuhan NC": satu lembar Finding dan satu lembar Uraian biaya per kapal. Status berdaftar pilihan Open/Progres/Close dan berwarna seperti contoh.',
      render: function () { return data().then(function (d) { return { html: self.html(d.rows, d.hari), lanskap: true }; }); },
      fn: function () {
        return data().then(function (d) {
          unduhBlob(self.blob(d.rows, d.hari), self.namaBerkas(d.rows, d.hari));
          API.panggil('audit.ekspor', { modul: 'TEMUAN', format: 'XLSX', ref: 'DEFECT_LIST', laporan: 'Defect List', baris: d.rows.length }, { diam: true }).catch(function () { });
          Toast.ok('Defect List diunduh (' + d.rows.length + ' temuan).');
        });
      } };
  }
};
