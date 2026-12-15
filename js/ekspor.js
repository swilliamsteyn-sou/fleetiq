/* FLEETIQ — ekspor di peramban: PDF (cetak), Excel (.xlsx), Word (.docx), CSV, teks WhatsApp, dan QR code.
 * Tanpa pustaka luar: ZIP (store) + XML OOXML minimal ditulis sendiri.
 * Model dokumen: { judul, sub, meta: [[k,v]], bagian: [{ judul, kv:[[k,v]], tabel:{kepala:[], baris:[[]] , lebar:[]}, teks }], qr:{url,kode}, lanskap, nama } */
'use strict';

/* ======================= ZIP (tanpa kompresi) ======================= */
var Zip = {
  _crc: null,
  crc32: function (b) {
    var t = this._crc; if (!t) { t = this._crc = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } }
    var crc = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) crc = t[(crc ^ b[i]) & 0xFF] ^ (crc >>> 8); return (crc ^ 0xFFFFFFFF) >>> 0;
  },
  /** berkas: [{ nama, data: string|Uint8Array }] → Blob */
  buat: function (berkas, mime) {
    var enc = new TextEncoder(), lokal = [], pusat = [], off = 0, d = new Date();
    var waktu = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), tanggal = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    berkas.forEach(function (f) {
      var nama = enc.encode(f.nama), data = typeof f.data === 'string' ? enc.encode(f.data) : f.data, crc = Zip.crc32(data);
      var h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, waktu, true); h.setUint16(12, tanggal, true);
      h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nama.length, true); h.setUint16(28, 0, true);
      lokal.push(new Uint8Array(h.buffer), nama, data);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, waktu, true); c.setUint16(14, tanggal, true);
      c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nama.length, true); c.setUint32(42, off, true);
      pusat.push(new Uint8Array(c.buffer), nama);
      off += 30 + nama.length + data.length;
    });
    var ukPusat = pusat.reduce(function (n, x) { return n + x.length; }, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, berkas.length, true); e.setUint16(10, berkas.length, true); e.setUint32(12, ukPusat, true); e.setUint32(16, off, true);
    return new Blob(lokal.concat(pusat, [new Uint8Array(e.buffer)]), { type: mime || 'application/zip' });
  }
};
function xmlEsc(v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ''); }
function teksPolos(v) { if (v && typeof v === 'object' && v.url) return String(v.teks || v.url); return String(v == null ? '' : v).replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'"); }

/* ======================= QR code (byte, ECC M) ======================= */
var QR = (function () {
  var ECC_M = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28];
  var BLK_M = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49];
  function raw(v) { var r = (16 * v + 128) * v + 64; if (v >= 2) { var n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; } return r; }
  function dataCw(v) { return Math.floor(raw(v) / 8) - ECC_M[v] * BLK_M[v]; }
  function mul(x, y) { var z = 0; for (var i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z & 0xFF; }
  function rsDiv(d) { var r = []; for (var i = 0; i < d - 1; i++) r.push(0); r.push(1); var root = 1; for (i = 0; i < d; i++) { for (var j = 0; j < r.length; j++) { r[j] = mul(r[j], root); if (j + 1 < r.length) r[j] ^= r[j + 1]; } root = mul(root, 2); } return r; }
  function rsRem(data, div) { var r = div.map(function () { return 0; }); data.forEach(function (b) { var f = b ^ r.shift(); r.push(0); div.forEach(function (c, i) { r[i] ^= mul(c, f); }); }); return r; }
  function buat(teks) {
    var bytes = Array.from(new TextEncoder().encode(teks)), v;
    for (v = 1; v <= 40; v++) { var cap = dataCw(v) * 8, bitHitung = v < 10 ? 8 : 16; if (4 + bitHitung + bytes.length * 8 <= cap) break; }
    if (v > 40) throw new Error('Teks terlalu panjang untuk QR.');
    var bits = [], tambah = function (val, n) { for (var i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    tambah(4, 4); tambah(bytes.length, v < 10 ? 8 : 16); bytes.forEach(function (b) { tambah(b, 8); });
    var kap = dataCw(v) * 8; tambah(0, Math.min(4, kap - bits.length)); tambah(0, (8 - bits.length % 8) % 8);
    for (var pad = 0xEC; bits.length < kap; pad ^= 0xEC ^ 0x11) tambah(pad, 8);
    var data = []; for (var i = 0; i < bits.length; i += 8) { var b = 0; for (var j = 0; j < 8; j++) b = (b << 1) | bits[i + j]; data.push(b); }
    // ECC + interleave
    var nb = BLK_M[v], el = ECC_M[v], rc = Math.floor(raw(v) / 8), ns = nb - rc % nb, sl = Math.floor(rc / nb), blok = [], dv = rsDiv(el);
    for (i = 0, j = 0; i < nb; i++) { var dat = data.slice(j, j + sl - el + (i < ns ? 0 : 1)); j += dat.length; var ecc = rsRem(dat, dv); if (i < ns) dat.push(0); blok.push(dat.concat(ecc)); }
    var cw = []; for (i = 0; i < blok[0].length; i++) blok.forEach(function (bk, k) { if (i !== sl - el || k >= ns) cw.push(bk[i]); });
    // matriks
    var n = v * 4 + 17, m = [], fn = []; for (i = 0; i < n; i++) { m.push(new Array(n).fill(false)); fn.push(new Array(n).fill(false)); }
    var set = function (x, y, d) { m[y][x] = d; fn[y][x] = true; };
    for (i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    [[3, 3], [n - 4, 3], [3, n - 4]].forEach(function (p) { for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) { var xx = p[0] + dx, yy = p[1] + dy, d = Math.max(Math.abs(dx), Math.abs(dy)); if (xx >= 0 && xx < n && yy >= 0 && yy < n) set(xx, yy, d !== 2 && d !== 4); } });
    var pos = []; if (v > 1) { var na = Math.floor(v / 7) + 2, st = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (na * 2 - 2)) * 2; pos = [6]; for (var p = n - 7; pos.length < na; p -= st) pos.splice(1, 0, p); }
    pos.forEach(function (a, ia) { pos.forEach(function (b2, ib) { if ((ia === 0 && ib === 0) || (ia === 0 && ib === pos.length - 1) || (ia === pos.length - 1 && ib === 0)) return; for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) set(a + dx, b2 + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }); });
    var format = function (mask) {
      var d = (0 << 3) | mask, r = d; for (var i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537); var bt = ((d << 10) | r) ^ 0x5412, g = function (i) { return ((bt >>> i) & 1) !== 0; };
      for (i = 0; i <= 5; i++) set(8, i, g(i)); set(8, 7, g(6)); set(8, 8, g(7)); set(7, 8, g(8)); for (i = 9; i < 15; i++) set(14 - i, 8, g(i));
      for (i = 0; i < 8; i++) set(n - 1 - i, 8, g(i)); for (i = 8; i < 15; i++) set(8, n - 15 + i, g(i)); set(8, n - 8, true);
    };
    format(0);
    if (v >= 7) { var r = v; for (i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25); var vb = (v << 12) | r; for (i = 0; i < 18; i++) { var bit = ((vb >>> i) & 1) !== 0, a = n - 11 + i % 3, b3 = Math.floor(i / 3); set(a, b3, bit); set(b3, a, bit); } }
    var k2 = 0; for (var kanan = n - 1; kanan >= 1; kanan -= 2) { if (kanan === 6) kanan = 5; for (var vert = 0; vert < n; vert++) for (j = 0; j < 2; j++) { var x = kanan - j, naik = ((kanan + 1) & 2) === 0, y = naik ? n - 1 - vert : vert; if (!fn[y][x] && k2 < cw.length * 8) { m[y][x] = ((cw[k2 >>> 3] >>> (7 - (k2 & 7))) & 1) !== 0; k2++; } } }
    var MASK = [function (x, y) { return (x + y) % 2 === 0; }, function (x, y) { return y % 2 === 0; }, function (x) { return x % 3 === 0; }, function (x, y) { return (x + y) % 3 === 0; },
      function (x, y) { return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; }, function (x, y) { return x * y % 2 + x * y % 3 === 0; }, function (x, y) { return (x * y % 2 + x * y % 3) % 2 === 0; }, function (x, y) { return ((x + y) % 2 + x * y % 3) % 2 === 0; }];
    var terapkan = function (k) { for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (!fn[y][x] && MASK[k](x, y)) m[y][x] = !m[y][x]; };
    var nilai = function () {
      var s = 0, gelap = 0, x, y;
      for (y = 0; y < n; y++) { var run = 1; for (x = 1; x < n; x++) { if (m[y][x] === m[y][x - 1]) { run++; if (run === 5) s += 3; else if (run > 5) s++; } else run = 1; } }
      for (x = 0; x < n; x++) { var run2 = 1; for (y = 1; y < n; y++) { if (m[y][x] === m[y - 1][x]) { run2++; if (run2 === 5) s += 3; else if (run2 > 5) s++; } else run2 = 1; } }
      for (y = 0; y < n - 1; y++) for (x = 0; x < n - 1; x++) { var c = m[y][x]; if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) s += 3; }
      for (y = 0; y < n; y++) for (x = 0; x < n; x++) if (m[y][x]) gelap++;
      return s + Math.floor(Math.abs(gelap * 20 - n * n * 10) / (n * n)) * 10;
    };
    var terbaik = 0, min = Infinity;
    for (k = 0; k < 8; k++) { terapkan(k); format(k); var sc = nilai(); if (sc < min) { min = sc; terbaik = k; } terapkan(k); }
    terapkan(terbaik); format(terbaik);
    return m;
  }
  var k;
  return {
    matriks: buat,
    svg: function (teks, ukuran) {
      var m = buat(teks), n = m.length, q = 4, d = '';
      for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (m[y][x]) d += 'M' + (x + q) + ' ' + (y + q) + 'h1v1h-1z';
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + (n + 2 * q) + ' ' + (n + 2 * q) + '" width="' + (ukuran || 120) + '" height="' + (ukuran || 120) + '" shape-rendering="crispEdges" role="img" aria-label="QR verifikasi"><rect width="100%" height="100%" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>';
    },
    /** PNG (Uint8Array) untuk disisipkan ke Word. */
    png: function (teks, px) {
      var m = buat(teks), n = m.length, q = 4, s = Math.max(2, Math.floor((px || 240) / (n + 2 * q))), c = document.createElement('canvas'); c.width = c.height = (n + 2 * q) * s;
      var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
      for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (m[y][x]) g.fillRect((x + q) * s, (y + q) * s, s, s);
      var bin = atob(c.toDataURL('image/png').split(',')[1]), arr = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      return { data: arr, w: c.width, h: c.height };
    }
  };
})();

/* ======================= Ekspor ======================= */
var Ekspor = {
  nama: function (dok, ext) { return String(dok.nama || dok.judul || 'FLEETIQ').replace(/[^\w\- ]+/g, '').replace(/\s+/g, '_').slice(0, 80) + '_' + hariIni() + '.' + ext; },
  kop: function () { var k = (Sesi.boot && Sesi.boot.konfig) || {}; return k.NAMA_PERUSAHAAN || 'FLEETIQ — Fleet Integrated Quality & Intelligence'; },
  tabelSemua: function (dok) { return (dok.bagian || []).filter(function (b) { return b.tabel && b.tabel.kepala; }); },

  /* ---------- PDF lewat dialog cetak ---------- */
  pdf: function (dok) {
    var h = this.html(dok);
    var f = document.createElement('iframe'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'; document.body.appendChild(f);
    var d = f.contentWindow.document; d.open(); d.write(h); d.close();
    setTimeout(function () { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { var w = window.open(''); if (w) { w.document.write(h); w.document.close(); w.print(); } } setTimeout(function () { f.remove(); }, 60000); }, 350);
  },
  /** HTML cetak dokumen tabel (dipakai cetak PDF & pratinjau). */
  html: function (dok) {
    var gaya = '@page{size:A4 ' + (dok.lanskap ? 'landscape' : 'portrait') + ';margin:12mm}*{box-sizing:border-box}body{font:10.5px/1.45 Nunito,Arial,sans-serif;color:#222;margin:0}' +
      'h1{font:700 19px Georgia,serif;color:#6B2222;margin:0 0 2px}h2{font:700 13px Georgia,serif;color:#3B2A24;margin:16px 0 6px;border-bottom:1.5px solid #A9BE98;padding-bottom:3px}' +
      '.kop{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #6B2222;padding-bottom:8px;margin-bottom:10px;gap:16px}.kop small{color:#7A665B}' +
      'table{width:100%;border-collapse:collapse;margin:4px 0 8px;page-break-inside:auto}tr{page-break-inside:avoid}th{background:#EFE2D2;text-align:left;font-size:9.5px;text-transform:uppercase;letter-spacing:.03em}th,td{border:1px solid #d9c7b4;padding:4px 6px;vertical-align:top}' +
      '.kv td:first-child{width:34%;color:#5c4a42;font-weight:700;background:#faf3ea}.qr{text-align:center;font-size:9px;color:#5c4a42}.kaki{margin-top:14px;color:#7A665B;font-size:9px;border-top:1px solid #ddd;padding-top:6px}p{margin:0 0 6px;white-space:pre-line}';
    var h = '<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>' + esc(dok.judul) + '</title><style>' + gaya + '</style></head><body>' +
      '<div class="kop"><div><small>' + esc(this.kop()) + '</small><h1>' + esc(dok.judul) + '</h1>' + (dok.sub ? '<div>' + esc(dok.sub) + '</div>' : '') + '</div>' +
      (dok.qr ? '<div class="qr">' + QR.svg(dok.qr.url, 96) + '<div>Pindai untuk verifikasi<br>' + esc(dok.qr.kode || '') + '</div></div>' : '') + '</div>' +
      (dok.meta && dok.meta.length ? '<table class="kv">' + dok.meta.map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td>' + esc(teksPolos(r[1])) + '</td></tr>'; }).join('') + '</table>' : '') +
      (dok.bagian || []).map(function (b) {
        return (b.judul ? '<h2>' + esc(b.judul) + '</h2>' : '') + (b.teks ? '<p>' + esc(b.teks) + '</p>' : '') +
          (b.kv ? '<table class="kv">' + b.kv.map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td>' + esc(teksPolos(r[1])) + '</td></tr>'; }).join('') + '</table>' : '') +
          (b.tabel ? '<table><thead><tr>' + b.tabel.kepala.map(function (k) { return '<th>' + esc(k) + '</th>'; }).join('') + '</tr></thead><tbody>' +
            (b.tabel.baris.length ? b.tabel.baris.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + (c && typeof c === 'object' && c.url ? '<a href="' + esc(c.url) + '" target="_blank" rel="noopener">' + esc(teksPolos(c)) + '</a>' : esc(teksPolos(c))) + '</td>'; }).join('') + '</tr>'; }).join('') : '<tr><td colspan="' + b.tabel.kepala.length + '">Tidak ada data.</td></tr>') + '</tbody></table>' : '');
      }).join('') +
      '<div class="kaki">Dicetak dari FLEETIQ oleh ' + esc(Sesi.boot ? Sesi.boot.me.nama : '') + ' pada ' + tgl(hariIni(), true) + ' ' + jamWIT() + ' WIT.' + (dok.qr ? ' Keaslian dokumen dapat dicek di ' + esc(dok.qr.url) : '') + '</div></body></html>';
    return h;
  },

  /* ---------- Excel ---------- */
  xlsx: function (dok) {
    var lembar = [];
    if ((dok.meta && dok.meta.length) || (dok.bagian || []).some(function (b) { return b.kv; }))
      lembar.push({ nama: 'Ringkasan', kepala: ['Keterangan', 'Nilai'], baris: [[dok.judul, '']].concat(dok.meta || [], [].concat.apply([], (dok.bagian || []).filter(function (b) { return b.kv; }).map(function (b) { return [[b.judul || '', '']].concat(b.kv); }))) });
    this.tabelSemua(dok).forEach(function (b, i) { lembar.push({ nama: b.judul || 'Data ' + (i + 1), kepala: b.tabel.kepala, baris: b.tabel.baris }); });
    if (!lembar.length) lembar.push({ nama: 'Data', kepala: ['Kosong'], baris: [] });
    var dipakai = {};
    lembar.forEach(function (l) { var n = String(l.nama).replace(/[\\\/\?\*\[\]:]/g, ' ').slice(0, 28).trim() || 'Data', x = n, i = 2; while (dipakai[x.toLowerCase()]) x = n.slice(0, 25) + ' ' + i++; dipakai[x.toLowerCase()] = 1; l.nama = x; });
    var kol = function (i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
    var sel = function (v, r, c, gaya) {
      var ref = kol(c) + r, t = teksPolos(v);
      if (v && typeof v === 'object' && v.url) return '<c r="' + ref + '" t="str" s="3"><f>' + xmlEsc('HYPERLINK("' + String(v.url).replace(/"/g, '""') + '","' + t.replace(/"/g, '""') + '")') + '</f><v>' + xmlEsc(t) + '</v></c>';
      if (typeof v === 'number' && isFinite(v)) return '<c r="' + ref + '"' + (gaya ? ' s="' + gaya + '"' : '') + '><v>' + v + '</v></c>';
      if (/^-?\d+(\.\d+)?$/.test(t) && t.length < 12 && !/^0\d/.test(t)) return '<c r="' + ref + '"' + (gaya ? ' s="' + gaya + '"' : '') + '><v>' + t + '</v></c>';
      return '<c r="' + ref + '" t="inlineStr"' + (gaya ? ' s="' + gaya + '"' : '') + '><is><t xml:space="preserve">' + xmlEsc(t) + '</t></is></c>';
    };
    var berkas = [
      { nama: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + lembar.map(function (l, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') + '</Types>' },
      { nama: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
      { nama: 'xl/workbook.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + lembar.map(function (l, i) { return '<sheet name="' + xmlEsc(l.nama) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets></workbook>' },
      { nama: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + lembar.map(function (l, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') + '<Relationship Id="rId' + (lembar.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
      { nama: 'xl/styles.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><u/><sz val="11"/><color rgb="FF0563C1"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF56744A"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFE6D3C0"/></left><right style="thin"><color rgb="FFE6D3C0"/></right><top style="thin"><color rgb="FFE6D3C0"/></top><bottom style="thin"><color rgb="FFE6D3C0"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf></cellXfs></styleSheet>' }
    ];
    lembar.forEach(function (l, i) {
      var lebar = l.kepala.map(function (k, c) { var m = String(k).length; l.baris.slice(0, 300).forEach(function (r) { m = Math.max(m, Math.min(60, teksPolos(r[c]).length)); }); return Math.max(8, m + 2); });
      var x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
        '<cols>' + lebar.map(function (w, c) { return '<col min="' + (c + 1) + '" max="' + (c + 1) + '" width="' + w + '" customWidth="1"/>'; }).join('') + '</cols><sheetData>' +
        '<row r="1">' + l.kepala.map(function (k, c) { return sel(k, 1, c, 1); }).join('') + '</row>' +
        l.baris.map(function (r, ri) { return '<row r="' + (ri + 2) + '">' + r.map(function (v, c) { return sel(v, ri + 2, c, 2); }).join('') + '</row>'; }).join('') +
        '</sheetData>' + (l.baris.length ? '<autoFilter ref="A1:' + kol(l.kepala.length - 1) + (l.baris.length + 1) + '"/>' : '') + '</worksheet>';
      berkas.push({ nama: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: x });
    });
    unduhBlob(Zip.buat(berkas, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'), this.nama(dok, 'xlsx'));
  },

  /* ---------- Word ---------- */
  docx: function (dok) {
    var lanskap = !!dok.lanskap, W = lanskap ? 16838 : 11906, H = lanskap ? 11906 : 16838, area = W - 2 * 1000;
    var run = function (t, o) { o = o || {}; return '<w:r><w:rPr>' + (o.font ? '<w:rFonts w:ascii="' + o.font + '" w:hAnsi="' + o.font + '"/>' : '') + (o.b ? '<w:b/>' : '') + (o.warna ? '<w:color w:val="' + o.warna + '"/>' : '') + '<w:sz w:val="' + (o.sz || 20) + '"/></w:rPr><w:t xml:space="preserve">' + xmlEsc(t) + '</w:t></w:r>'; };
    var par = function (t, o) { o = o || {}; return '<w:p><w:pPr><w:spacing w:before="' + (o.sebelum || 0) + '" w:after="' + (o.sesudah == null ? 80 : o.sesudah) + '"/>' + (o.garis ? '<w:pBdr><w:bottom w:val="single" w:sz="8" w:space="2" w:color="A9BE98"/></w:pBdr>' : '') + '</w:pPr>' + String(t == null ? '' : t).split('\n').map(function (x, i) { return (i ? '<w:r><w:br/></w:r>' : '') + run(x, o); }).join('') + '</w:p>'; };
    var tabel = function (kepala, baris, kv) {
      var n = kepala ? kepala.length : 2, lebar = kv ? [Math.round(area * 0.34), Math.round(area * 0.66)] : kepala.map(function () { return Math.floor(area / n); });
      var sel = function (t, i, head) { return '<w:tc><w:tcPr><w:tcW w:w="' + lebar[i] + '" w:type="dxa"/>' + (head ? '<w:shd w:val="clear" w:color="auto" w:fill="EFE2D2"/>' : (kv && i === 0 ? '<w:shd w:val="clear" w:color="auto" w:fill="FAF3EA"/>' : '')) + '</w:tcPr>' + par(teksPolos(t), { b: head || (kv && i === 0), sz: 18, sesudah: 0 }) + '</w:tc>'; };
      return '<w:tbl><w:tblPr><w:tblW w:w="' + area + '" w:type="dxa"/><w:tblBorders>' + ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(function (s) { return '<w:' + s + ' w:val="single" w:sz="4" w:space="0" w:color="D9C7B4"/>'; }).join('') + '</w:tblBorders><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr>' +
        '<w:tblGrid>' + lebar.map(function (w) { return '<w:gridCol w:w="' + w + '"/>'; }).join('') + '</w:tblGrid>' +
        (kepala ? '<w:tr><w:trPr><w:tblHeader/></w:trPr>' + kepala.map(function (k, i) { return sel(k, i, true); }).join('') + '</w:tr>' : '') +
        (baris.length ? baris.map(function (r) { return '<w:tr><w:trPr><w:cantSplit/></w:trPr>' + r.map(function (c, i) { return sel(c, i, false); }).join('') + '</w:tr>'; }).join('') : '<w:tr>' + sel('Tidak ada data.', 0, false) + (n > 1 ? new Array(n).join('<w:tc><w:p/></w:tc>') : '') + '</w:tr>') +
        '</w:tbl>' + par('', { sesudah: 60 });
    };
    var media = [], gambar = '';
    if (dok.qr) {
      var png = QR.png(dok.qr.url, 220), emu = 1100000;
      media.push({ nama: 'word/media/qr.png', data: png.data });
      gambar = '<w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' + emu + '" cy="' + emu + '"/><wp:docPr id="1" name="QR"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="1" name="qr.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdQR"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + emu + '" cy="' + emu + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>' +
        '<w:p><w:pPr><w:jc w:val="right"/></w:pPr>' + run('Verifikasi: ' + dok.qr.url, { sz: 14, warna: '7A665B' }) + '</w:p>';
    }
    var isi = par(this.kop(), { sz: 18, warna: '7A665B' }) + par(dok.judul, { b: true, sz: 34, warna: '6B2222', font: 'Georgia' }) + (dok.sub ? par(dok.sub, { sz: 20 }) : '') + gambar +
      (dok.meta && dok.meta.length ? tabel(null, dok.meta, true) : '') +
      (dok.bagian || []).map(function (b) {
        return (b.judul ? par(b.judul, { b: true, sz: 24, warna: '3B2A24', font: 'Georgia', sebelum: 160, garis: true }) : '') + (b.teks ? par(b.teks) : '') +
          (b.kv ? tabel(null, b.kv, true) : '') + (b.tabel ? tabel(b.tabel.kepala, b.tabel.baris) : '');
      }).join('') +
      par('Dicetak dari FLEETIQ oleh ' + (Sesi.boot ? Sesi.boot.me.nama : '') + ' pada ' + teksPolos(tgl(hariIni(), true)) + ' ' + jamWIT() + ' WIT.', { sz: 16, warna: '7A665B', sebelum: 200 });
    var doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>' + isi +
      '<w:sectPr><w:pgSz w:w="' + W + '" w:h="' + H + '"' + (lanskap ? ' w:orient="landscape"' : '') + '/><w:pgMar w:top="1000" w:right="1000" w:bottom="1000" w:left="1000" w:header="500" w:footer="500" w:gutter="0"/></w:sectPr></w:body></w:document>';
    var berkas = [
      { nama: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>' },
      { nama: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>' },
      { nama: 'word/_rels/document.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdS" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' + (media.length ? '<Relationship Id="rIdQR" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/qr.png"/>' : '') + '</Relationships>' },
      { nama: 'word/styles.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="20"/><w:lang w:val="id-ID"/></w:rPr></w:rPrDefault></w:docDefaults></w:styles>' },
      { nama: 'word/document.xml', data: doc }
    ].concat(media);
    unduhBlob(Zip.buat(berkas, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'), this.nama(dok, 'docx'));
  },

  /* ---------- CSV ---------- */
  csv: function (dok) {
    var t = this.tabelSemua(dok)[0]; if (!t) return Toast.awas('Tidak ada tabel untuk CSV.');
    var c = function (v) { v = v && typeof v === 'object' && v.url ? v.url : teksPolos(v); return /[",\n;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var s = '﻿' + [t.tabel.kepala].concat(t.tabel.baris).map(function (r) { return r.map(c).join(','); }).join('\r\n');
    unduhBlob(new Blob([s], { type: 'text/csv;charset=utf-8' }), this.nama(dok, 'csv'));
  },

  /* ---------- Teks WhatsApp ---------- */
  teksWA: function (dok) {
    var b = ['*' + dok.judul + '*'];
    if (dok.sub) b.push('_' + dok.sub + '_');
    (dok.meta || []).forEach(function (r) { b.push(r[0] + ': ' + teksPolos(r[1])); });
    (dok.bagian || []).forEach(function (bg) {
      if (bg.wa === false) return;
      b.push(''); if (bg.judul) b.push('*' + bg.judul + '*');
      if (bg.teks) b.push(bg.teks);
      (bg.kv || []).forEach(function (r) { b.push('• ' + r[0] + ': ' + teksPolos(r[1])); });
      if (bg.tabel) {
        var maks = bg.waMaks || 25;
        bg.tabel.baris.slice(0, maks).forEach(function (r, i) { b.push((i + 1) + '. ' + r.filter(function (c) { return !(c && typeof c === 'object' && c.wa === false); }).map(teksPolos).filter(function (x) { return x && x !== '–'; }).join(' · ')); });
        if (bg.tabel.baris.length > maks) b.push('…dan ' + (bg.tabel.baris.length - maks) + ' baris lainnya.');
        if (!bg.tabel.baris.length) b.push('(tidak ada data)');
      }
    });
    if (dok.qr) b.push('', 'Verifikasi: ' + dok.qr.url);
    b.push('', '_Dikirim dari FLEETIQ · ' + teksPolos(tgl(hariIni())) + ' ' + jamWIT() + ' WIT_');
    return b.join('\n');
  },
  /** dok.teksWA (opsional): teks jadi, atau fungsi → teks / Promise<teks> (mis. format rekap sertifikat per wilayah dari server). */
  wa: function (dok) {
    var self = this;
    if (typeof dok.teksWA === 'function') return Promise.resolve(dok.teksWA()).then(function (t) { self.waTampil(t); }).catch(function (e) { Toast.galat(e); });
    return this.waTampil(typeof dok.teksWA === 'string' ? dok.teksWA : this.teksWA(dok));
  },
  waTampil: function (teks) {
    var rec = Laci.buka({ judul: 'Teks WhatsApp', lebar: 'lebar', isi: '<p class="redup">Salin lalu tempel ke grup WhatsApp, atau buka langsung di WhatsApp.</p><textarea class="in" style="min-height:320px;font-family:ui-monospace,Menlo,monospace;font-size:12.5px" data-teks>' + esc(teks) + '</textarea>',
      kaki: '<a class="tbl" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(teks.slice(0, 3500)) + '">' + ikon('message-circle') + 'Buka WhatsApp</a><button class="tbl tbl-utama" data-aksi="salin">' + ikon('copy') + 'Salin teks</button>',
      aksi: { salin: function () { salin($('[data-teks]', rec.el).value).then(function () { Toast.ok('Teks disalin.'); }); } } });
  },

  /** Tombol menu ekspor. dokFn() → Promise<dok>|dok. info: { modul, ref } untuk audit;
   *  info.tambahan: [{ t, ikon, fn, render?, jenisTtd?, ket? }] butir khusus (formulir resmi) di atas format baku;
   *  info.ttd: { id, data(), model(jenis), jenisBaku } bila dokumen memuat penanda tangan inspeksi.
   *  v2.6: setiap format (kecuali teks WhatsApp yang sudah tampil dulu) dibuka di jendela Pratinjau sebelum diunduh. */
  menu: function (el, dokFn, info) {
    info = info || {};
    var audit = function (format, dok) {
      var baris = Ekspor.tabelSemua(dok).reduce(function (n, b) { return n + b.tabel.baris.length; }, 0);
      API.panggil('audit.ekspor', { modul: info.modul || '', format: format.toUpperCase(), ref: info.ref || '', laporan: dok.judul, baris: baris }, { diam: true }).catch(function () { });
    };
    var jalan = function (format) {
      return Promise.resolve(dokFn()).then(function (dok) {
        if (!dok) return;
        ({ pdf: Ekspor.pdf, xlsx: Ekspor.xlsx, docx: Ekspor.docx, csv: Ekspor.csv, wa: Ekspor.wa })[format].call(Ekspor, dok);
        audit(format, dok);
      });
    };
    var lihat = function () { return Promise.resolve(dokFn()).then(function (dok) { if (!dok) throw new Error('Tidak ada data untuk dipratinjau.'); return { html: Ekspor.html(dok), lanskap: !!dok.lanskap }; }); };
    var jb = info.ttd ? info.ttd.jenisBaku || 'DOK' : '';
    var baku = [
      { k: 'pdf', t: 'PDF / Cetak', ikon: 'printer', tombol: 'Cetak / simpan PDF', ket: 'Tekan Cetak, lalu pilih "Simpan sebagai PDF" untuk menyimpan berkas.' },
      { k: 'xlsx', t: 'Excel (.xlsx)', ikon: 'file-spreadsheet', ket: 'Pratinjau menampilkan isi tabel. Excel berisi data yang sama, satu lembar per tabel.' },
      { k: 'docx', t: 'Word (.docx)', ikon: 'file-text' },
      { k: 'csv', t: 'CSV', ikon: 'file-down', ket: 'CSV berisi tabel utama tanpa format.' }
    ].map(function (f) { return Object.assign(f, { jenisTtd: jb, render: lihat, unduh: function () { return jalan(f.k); } }); });
    var khusus = (info.tambahan || []).map(function (x, i) { return Object.assign({ k: 'x' + i }, x, { unduh: x.fn }); });
    var semua = khusus.filter(function (x) { return x.render; }).concat(baku);
    var buka = function (k) {
      Pratinjau.buka({ judul: info.judul || (info.ttd ? 'Laporan inspeksi' : 'Ekspor'), format: semua, awal: k, ttd: info.ttd && info.ttd.id ? info.ttd : null });
    };
    menuTarik(el, khusus.map(function (x) {
      return { t: x.t, ikon: x.ikon, fn: function () { if (x.render && window.Pratinjau) buka(x.k); else Promise.resolve(x.fn()).catch(function (e) { Toast.galat(e); }); } };
    }).concat(baku.map(function (f) { return { t: f.t, ikon: f.ikon, fn: function () { if (window.Pratinjau) buka(f.k); else jalan(f.k).catch(function (e) { Toast.galat(e); }); } }; }), [
      { t: 'Teks WhatsApp', ikon: 'message-circle', fn: function () { jalan('wa').catch(function (e) { Toast.galat(e); }); } }
    ]));
  }
};
