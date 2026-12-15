/* FLEETIQ v2.10 — Penulis .xlsx kecil berbasis gaya (tanpa pustaka luar; memakai Zip dari ekspor.js).
 * Dipakai ekspor HSO dan Rekap Mercusuar yang meniru tata letak contoh pengguna (sel gabung, warna, bingkai,
 * daftar pilihan, format bersyarat, baris/kolom beku, tautan).
 *
 *   var b = XlsxBuku.buat();
 *   var L = b.lembar('Maret 2026', { kolom: [4, 22, 10], beku: 'C4', lanskap: true, cetakJudul: '$2:$3' });
 *   L.sel('A1', 'JUDUL', { f: { b: 1, sz: 14 }, isi: '595959', h: 'center' });   // gaya = objek; indeks xf dibuat otomatis
 *   L.gabung('A1:C1'); L.tinggi(1, 24); L.daftar('F4:F20', ['A', 'B']); L.bersyarat('E4:E20', [{ f: '$E4<1', isi: 'F4CCCC' }]);
 *   unduhBlob(b.blob(), 'nama.xlsx');
 * Nilai: string · angka · { f: 'SUM(A1:A3)' } rumus · { tgl: 'YYYY-MM-DD' } tanggal · { url, teks } tautan. */
'use strict';

var XlsxBuku = {
  buat: function () {
    var buku = { _lembar: [], _font: ['<font><sz val="10"/><color rgb="FF000000"/><name val="Arial"/><family val="2"/></font>'], _fill: ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'],
      _border: ['<border><left/><right/><top/><bottom/><diagonal/></border>'], _num: [], _xf: ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'], _dxf: [], _peta: {} };
    var cari = function (arr, x) { var i = arr.indexOf(x); if (i < 0) { arr.push(x); i = arr.length - 1; } return i; };
    var rgb = function (c) { c = String(c || '').replace('#', '').toUpperCase(); return c.length === 6 ? 'FF' + c : c; };
    buku.fontXml = function (f) {
      f = f || {};
      return '<font>' + (f.b ? '<b/>' : '') + (f.i ? '<i/>' : '') + (f.u ? '<u/>' : '') + '<sz val="' + (f.sz || 10) + '"/><color rgb="' + rgb(f.warna || '000000') + '"/><name val="' + (f.nama || 'Arial') + '"/><family val="2"/></font>';
    };
    buku.tepiXml = function (t) {
      if (!t) return buku._border[0];
      var w = t === 'tebal' ? 'medium' : 'thin', c = '<color rgb="FF000000"/>';
      return '<border><left style="' + w + '">' + c + '</left><right style="' + w + '">' + c + '</right><top style="' + w + '">' + c + '</top><bottom style="' + w + '">' + c + '</bottom><diagonal/></border>';
    };
    /** Indeks gaya (cellXfs) untuk objek gaya; sama → indeks sama. */
    buku.gaya = function (g) {
      if (g == null) return 0; if (typeof g === 'number') return g;
      var k = JSON.stringify(g); if (buku._peta[k] != null) return buku._peta[k];
      var font = cari(buku._font, buku.fontXml(g.f));
      var fill = g.isi ? cari(buku._fill, '<fill><patternFill patternType="solid"><fgColor rgb="' + rgb(g.isi) + '"/><bgColor indexed="64"/></patternFill></fill>') : 0;
      var border = cari(buku._border, buku.tepiXml(g.tepi));
      var num = 0;
      if (g.num) {
        var baku = { '0': 1, '0.00': 2, '#,##0': 3, '#,##0.00': 4, '0%': 9, '0.00%': 10 };
        if (baku[g.num] != null) num = baku[g.num];
        else num = 164 + cari(buku._num, g.num);
      }
      var xf = '<xf numFmtId="' + num + '" fontId="' + font + '" fillId="' + fill + '" borderId="' + border + '" xfId="0"' + (num ? ' applyNumberFormat="1"' : '') +
        ' applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment' + (g.h ? ' horizontal="' + g.h + '"' : '') + ' vertical="' + (g.v || 'center') + '"' + (g.wrap ? ' wrapText="1"' : '') + (g.indent ? ' indent="' + g.indent + '"' : '') + '/></xf>';
      buku._xf.push(xf); return (buku._peta[k] = buku._xf.length - 1);
    };
    buku.dxf = function (d) {
      var x = '<dxf>' + (d.warna || d.b ? '<font>' + (d.b ? '<b/>' : '') + (d.warna ? '<color rgb="' + rgb(d.warna) + '"/>' : '') + '</font>' : '') +
        (d.isi ? '<fill><patternFill patternType="solid"><bgColor rgb="' + rgb(d.isi) + '"/></patternFill></fill>' : '') + '</dxf>';
      return cari(buku._dxf, x);
    };
    buku.lembar = function (nama, o) {
      o = o || {};
      var L = { nama: XlsxBuku.namaLembar(nama, buku._lembar), o: o, baris: {}, ht: {}, merge: [], dv: [], cf: [], tautan: [] };
      L.sel = function (ref, v, g) {
        var m = /^([A-Z]+)(\d+)$/.exec(ref), r = +m[2];
        (L.baris[r] = L.baris[r] || {})[m[1]] = { v: v, s: buku.gaya(g) }; return L;
      };
      /** Isi sel kosong bergaya (mis. bingkai bagian sel gabung). */
      L.rentang = function (ref, g, v) { XlsxBuku.sel(ref).forEach(function (c, i) { L.sel(c, i === 0 && v !== undefined ? v : (L.ada(c) ? L.ambil(c) : ''), g); }); return L; };
      L.ada = function (c) { var m = /^([A-Z]+)(\d+)$/.exec(c); return !!(L.baris[+m[2]] && L.baris[+m[2]][m[1]]); };
      L.ambil = function (c) { var m = /^([A-Z]+)(\d+)$/.exec(c); return L.baris[+m[2]][m[1]].v; };
      L.gabung = function (ref) { if (ref.indexOf(':') > 0 && ref.split(':')[0] !== ref.split(':')[1]) L.merge.push(ref); return L; };
      L.tinggi = function (r, h) { L.ht[r] = h; return L; };
      L.daftar = function (ref, opsi) { L.dv.push({ ref: ref, opsi: opsi }); return L; };
      L.bersyarat = function (ref, aturan) { L.cf.push({ ref: ref, aturan: aturan.map(function (a) { return { f: a.f, dxf: buku.dxf(a) }; }) }); return L; };
      buku._lembar.push(L); return L;
    };
    buku.blob = function (judul) { return XlsxBuku.paket(buku, judul); };
    return buku;
  },
  huruf: function (n) { var s = ''; n++; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - m) / 26); } return s; },
  angkaKol: function (h) { var n = 0; for (var i = 0; i < h.length; i++) n = n * 26 + (h.charCodeAt(i) - 64); return n - 1; },
  /** Daftar sel dalam rentang "A1:C3". */
  sel: function (ref) {
    var p = ref.split(':'), a = /^([A-Z]+)(\d+)$/.exec(p[0]), b = /^([A-Z]+)(\d+)$/.exec(p[1] || p[0]), out = [];
    for (var r = +a[2]; r <= +b[2]; r++) for (var c = this.angkaKol(a[1]); c <= this.angkaKol(b[1]); c++) out.push(this.huruf(c) + r);
    return out;
  },
  namaLembar: function (n, ada) {
    var x = String(n || 'Lembar').replace(/[\\\/\?\*\[\]:]/g, ' ').slice(0, 31).trim() || 'Lembar', y = x, i = 2;
    while (ada.some(function (l) { return l.nama.toLowerCase() === y.toLowerCase(); })) y = x.slice(0, 28) + ' ' + i++;
    return y;
  },
  serial: function (iso) { var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); if (!m) return null; return Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(1899, 11, 30)) / 86400000); },
  selXml: function (ref, c, L) {
    var v = c.v, s = ' s="' + c.s + '"';
    if (v == null || v === '') return '<c r="' + ref + '"' + s + '/>';
    if (typeof v === 'object' && v.f) return '<c r="' + ref + '"' + s + '><f>' + xmlEsc(v.f) + '</f></c>';
    if (typeof v === 'object' && v.tgl !== undefined) { var n = this.serial(v.tgl); return n == null ? '<c r="' + ref + '"' + s + '/>' : '<c r="' + ref + '"' + s + '><v>' + n + '</v></c>'; }
    if (typeof v === 'object' && v.url) {
      return '<c r="' + ref + '"' + s + '><f>' + xmlEsc('HYPERLINK("' + String(v.url).replace(/"/g, '""') + '","' + String(v.teks || v.url).replace(/"/g, '""').slice(0, 250) + '")') + '</f></c>';
    }
    if (typeof v === 'number' && isFinite(v)) return '<c r="' + ref + '"' + s + '><v>' + v + '</v></c>';
    return '<c r="' + ref + '"' + s + ' t="inlineStr"><is><t xml:space="preserve">' + xmlEsc(teksPolos(v)) + '</t></is></c>';
  },
  lembarXml: function (L) {
    var self = this, o = L.o, rows = Object.keys(L.baris).map(Number).concat(Object.keys(L.ht).map(Number)).filter(function (x, i, a) { return a.indexOf(x) === i; }).sort(function (a, b) { return a - b; });
    var maxC = 0, maxR = rows.length ? rows[rows.length - 1] : 1;
    var data = rows.map(function (r) {
      var b = L.baris[r] || {}, kol = Object.keys(b).sort(function (x, y) { return self.angkaKol(x) - self.angkaKol(y); });
      kol.forEach(function (k) { maxC = Math.max(maxC, self.angkaKol(k)); });
      return '<row r="' + r + '"' + (L.ht[r] ? ' ht="' + L.ht[r] + '" customHeight="1"' : '') + '>' + kol.map(function (k) { return self.selXml(k + r, b[k], L); }).join('') + '</row>';
    }).join('');
    var cols = (o.kolom || []).map(function (w, i) { return w ? '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>' : ''; }).join('');
    var beku = '';
    if (o.beku) {
      var m = /^([A-Z]+)(\d+)$/.exec(o.beku), xs = this.angkaKol(m[1]), ys = +m[2] - 1;
      beku = '<pane' + (xs ? ' xSplit="' + xs + '"' : '') + (ys ? ' ySplit="' + ys + '"' : '') + ' topLeftCell="' + o.beku + '" activePane="' + (xs && ys ? 'bottomRight' : ys ? 'bottomLeft' : 'topRight') + '" state="frozen"/>';
    }
    var cf = L.cf.map(function (c, i) { return '<conditionalFormatting sqref="' + c.ref + '">' + c.aturan.map(function (a, j) { return '<cfRule type="expression" dxfId="' + a.dxf + '" priority="' + (i * 10 + j + 1) + '"><formula>' + xmlEsc(a.f) + '</formula></cfRule>'; }).join('') + '</conditionalFormatting>'; }).join('');
    var dv = L.dv.length ? '<dataValidations count="' + L.dv.length + '">' + L.dv.map(function (d) { return '<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="' + d.ref + '"><formula1>"' + xmlEsc(d.opsi.join(',')) + '"</formula1></dataValidation>'; }).join('') + '</dataValidations>' : '';
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheetPr>' + (o.warnaTab ? '<tabColor rgb="FF' + o.warnaTab + '"/>' : '') + '<pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:' + this.huruf(maxC) + maxR + '"/>' +
      '<sheetViews><sheetView ' + (o.garis === false ? 'showGridLines="0" ' : '') + 'workbookViewId="0"' + (o.zoom ? ' zoomScale="' + o.zoom + '"' : '') + '>' + beku + '</sheetView></sheetViews>' +
      '<sheetFormatPr defaultRowHeight="' + (o.tinggiBaku || 13.2) + '"/>' + (cols ? '<cols>' + cols + '</cols>' : '') + '<sheetData>' + data + '</sheetData>' +
      (L.merge.length ? '<mergeCells count="' + L.merge.length + '">' + L.merge.map(function (m) { return '<mergeCell ref="' + m + '"/>'; }).join('') + '</mergeCells>' : '') + cf + dv +
      '<pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="' + (o.lanskap ? 'landscape' : 'portrait') + '" fitToWidth="1" fitToHeight="0"/>' +
      '<headerFooter><oddFooter>&amp;L&amp;8FLEETIQ · ' + xmlEsc(L.nama) + '&amp;R&amp;8Halaman &amp;P dari &amp;N</oddFooter></headerFooter></worksheet>';
  },
  stylesXml: function (b) {
    var num = b._num.length ? '<numFmts count="' + b._num.length + '">' + b._num.map(function (f, i) { return '<numFmt numFmtId="' + (164 + i) + '" formatCode="' + xmlEsc(f) + '"/>'; }).join('') + '</numFmts>' : '';
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' + num +
      '<fonts count="' + b._font.length + '">' + b._font.join('') + '</fonts><fills count="' + b._fill.length + '">' + b._fill.join('') + '</fills><borders count="' + b._border.length + '">' + b._border.join('') + '</borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="' + b._xf.length + '">' + b._xf.join('') + '</cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="' + b._dxf.length + '">' + b._dxf.join('') + '</dxfs></styleSheet>';
  },
  paket: function (b, judul) {
    var self = this, L = b._lembar, nama = L.map(function (l) { return xmlEsc(l.nama); });
    var defn = L.map(function (l, i) { return l.o.cetakJudul ? '<definedName name="_xlnm.Print_Titles" localSheetId="' + i + '">\'' + nama[i].replace(/'/g, "''") + '\'!' + l.o.cetakJudul + '</definedName>' : ''; }).join('');
    var lembarXml = L.map(function (l) { return self.lembarXml(l); });   // sebelum styles: gaya dibuat saat menulis sel
    var berkas = [
      { nama: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + L.map(function (l, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>' },
      { nama: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>' },
      { nama: 'docProps/core.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>' + xmlEsc(judul || 'FLEETIQ') + '</dc:title><dc:creator>FLEETIQ</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">' + new Date().toISOString().slice(0, 19) + 'Z</dcterms:created></cp:coreProperties>' },
      { nama: 'xl/workbook.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>' + L.map(function (l, i) { return '<sheet name="' + nama[i] + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets>' + (defn ? '<definedNames>' + defn + '</definedNames>' : '') + '<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>' },
      { nama: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + L.map(function (l, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') + '<Relationship Id="rId' + (L.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
      { nama: 'xl/styles.xml', data: this.stylesXml(b) }
    ];
    lembarXml.forEach(function (x, i) { berkas.push({ nama: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: x }); });
    return Zip.buat(berkas, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }
};
