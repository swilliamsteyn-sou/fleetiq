/* FLEETIQ — PDF formulir resmi yang identik dengan formulir referensi.
 * Halaman formulir asli = PDF dasar (frontend/templat/*.pdf, hasil render formulir referensi tanpa isian) + peta posisi (*.json).
 * Isian (centang, teks, catatan, pengesahan, QR) ditulis sebagai "incremental update" PDF: objek overlay tiap halaman ditimpa,
 * halaman tambahan (pengesahan/lampiran) ditambahkan. Isi asli formulir tidak diurai atau diubah sama sekali.
 * Koordinat API: titik (pt) dari kiri-atas halaman. Huruf isian: Helvetica (WinAnsi), sama dengan Arial di ekspor Word. */
'use strict';

var FormPdf = {
  LEBAR: {"n":[278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,0,556,0,222,556,333,1000,556,556,333,1000,667,333,1000,0,611,0,0,222,222,333,333,350,556,1000,333,1000,500,333,944,0,500,667,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,552,400,549,333,333,333,576,537,333,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,549,611,556,556,556,556,500,556,500],"b":[278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,0,556,0,278,556,500,1000,556,556,333,1000,667,333,1000,0,611,0,0,278,278,500,500,350,556,1000,333,1000,556,333,944,0,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,552,400,549,333,333,333,576,556,333,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,549,611,611,611,611,611,556,611,556]},

  /* ---------- teks ---------- */
  _kode: function (ch) {
    var c = ch.charCodeAt(0);
    if (c >= 32 && c < 127) return c;
    var t = { 0x20AC: 128, 0x201A: 130, 0x192: 131, 0x201E: 132, 0x2026: 133, 0x2020: 134, 0x2021: 135, 0x2C6: 136, 0x2030: 137, 0x160: 138, 0x2039: 139, 0x152: 140, 0x17D: 142,
      0x2018: 145, 0x2019: 146, 0x201C: 147, 0x201D: 148, 0x2022: 149, 0x2013: 150, 0x2014: 151, 0x2DC: 152, 0x2122: 153, 0x161: 154, 0x203A: 155, 0x153: 156, 0x17E: 158, 0x178: 159 }[c];
    if (t) return t;
    if (c >= 160 && c <= 255) return c;
    return -1;
  },
  /** ganti karakter di luar WinAnsi dengan padanan terdekat */
  _bersih: function (s) {
    return String(s == null ? '' : s).replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/[✓✔]/g, 'v').replace(/[✗✘]/g, 'x').replace(/→/g, '->').replace(/ /g, ' ')
      .replace(/[​-‍﻿]/g, '').replace(/\t/g, ' ');
  },
  lebar: function (s, uk, tebal) {
    var w = this.LEBAR[tebal ? 'b' : 'n'], n = 0, self = this; s = this._bersih(s);
    for (var i = 0; i < s.length; i++) { var k = self._kode(s[i]); n += k >= 32 ? (w[k - 32] || 556) : 556; }
    return n * uk / 1000;
  },
  _str: function (s) {
    s = this._bersih(s); var o = '';
    for (var i = 0; i < s.length; i++) {
      var k = this._kode(s[i]); if (k < 0) k = 63;
      o += k === 40 || k === 41 || k === 92 ? '\\' + String.fromCharCode(k) : k < 127 ? String.fromCharCode(k) : '\\' + ('00' + k.toString(8)).slice(-3);
    }
    return '(' + o + ')';
  },
  /** pecah teks menjadi baris selebar w (pt) */
  bungkus: function (s, w, uk, tebal) {
    var self = this, out = [];
    String(s == null ? '' : s).split(/\r?\n/).forEach(function (par) {
      var kata = par.split(/ +/), baris = '';
      kata.forEach(function (k) {
        var coba = baris ? baris + ' ' + k : k;
        if (self.lebar(coba, uk, tebal) <= w || !baris) {
          if (!baris && self.lebar(k, uk, tebal) > w) {           // satu kata lebih lebar dari kolom: potong per huruf
            var pot = ''; for (var i = 0; i < k.length; i++) { if (self.lebar(pot + k[i], uk, tebal) > w && pot) { out.push(pot); pot = ''; } pot += k[i]; } baris = pot; return;
          }
          baris = coba;
        } else { out.push(baris); baris = k; }
      });
      out.push(baris);
    });
    return out;
  },
  _n: function (v) { return (Math.round(v * 100) / 100).toString(); },

  /* ---------- kanvas per halaman ---------- */
  // kiri kotak isian selebar w untuk token t (penanda di PDF probe: paragraf rata tengah/kanan diukur dari penandanya)
  kiri: function (t, w) {
    var x1 = t.x1 || t.x;
    return t.jc === 'center' ? (t.x + x1) / 2 - w / 2 : t.jc === 'right' ? x1 - w : t.x;
  },
  rata: function (t) { return t.jc === 'center' ? 'tengah' : t.jc === 'right' ? 'kanan' : ''; },
  kanvas: function (h) {
    var self = this, ops = [], H = h;
    var K = {
      ops: ops, tinggi: H,
      teks: function (x, yAtas, s, uk, o) {
        o = o || {}; uk = uk || 9; if (s == null || s === '') return K;
        var w = self.lebar(s, uk, o.tebal), xx = o.rata === 'tengah' ? x - w / 2 : o.rata === 'kanan' ? x - w : x;
        ops.push('BT /' + (o.tebal ? 'FiqF2' : 'FiqF1') + ' ' + self._n(uk) + ' Tf 1 0 0 1 ' + self._n(xx) + ' ' + self._n(H - yAtas - uk * 0.905) + ' Tm ' + self._str(s) + ' Tj ET');
        return K;
      },
      /** teks dalam kotak (x, y, w, h); kembalikan sisa baris yang tidak muat */
      kotakTeks: function (x, y, w, h, s, uk, o) {
        o = o || {}; uk = uk || 9; var jarak = o.jarak || uk * 1.15, baris = self.bungkus(s, w, uk, o.tebal), muat = Math.max(1, Math.floor((h + 0.01 - uk * 1.1) / jarak) + 1);
        if (h <= 0) muat = baris.length;
        baris.slice(0, muat).forEach(function (b, i) { K.teks(o.rata === 'tengah' ? x + w / 2 : o.rata === 'kanan' ? x + w : x, y + i * jarak, b, uk, o); });
        return baris.slice(muat);
      },
      centang: function (r, tebal) {          // r = [x0, y0, x1, y1]; sama dengan bentuk ✓ di ekspor Word
        var w = r[2] - r[0], hh = r[3] - r[1], ins = Math.min(w, hh) * 0.12, x0 = r[0] + ins, y0 = r[1] + ins, cw = w - 2 * ins, ch = hh - 2 * ins;
        var p = function (px, py) { return self._n(x0 + cw * px / 100) + ' ' + self._n(H - (y0 + ch * py / 100)); };
        ops.push('q 0 G ' + self._n(tebal || 1.75) + ' w 1 J 1 j ' + p(14, 52) + ' m ' + p(40, 84) + ' l ' + p(90, 10) + ' l S Q');
        return K;
      },
      silang: function (r) {
        var p = function (x, y) { return self._n(x) + ' ' + self._n(H - y); };
        ops.push('q 0 G 1 w ' + p(r[0] + 1.5, r[1] + 1.5) + ' m ' + p(r[2] - 1.5, r[3] - 1.5) + ' l ' + p(r[2] - 1.5, r[1] + 1.5) + ' m ' + p(r[0] + 1.5, r[3] - 1.5) + ' l S Q');
        return K;
      },
      garis: function (x0, y0, x1, y1, tebal) { ops.push('q 0 G ' + self._n(tebal || 0.5) + ' w ' + self._n(x0) + ' ' + self._n(H - y0) + ' m ' + self._n(x1) + ' ' + self._n(H - y1) + ' l S Q'); return K; },
      kotak: function (x, y, w, h, o) {
        o = o || {};
        ops.push('q ' + (o.isi ? o.isi + ' rg ' : '') + '0 G ' + self._n(o.tebal || 0.5) + ' w ' + self._n(x) + ' ' + self._n(H - y - h) + ' ' + self._n(w) + ' ' + self._n(h) + ' re ' + (o.isi && o.garis === false ? 'f' : o.isi ? 'B' : 'S') + ' Q');
        return K;
      },
      putih: function (x, y, w, h) { ops.push('q 1 g ' + self._n(x) + ' ' + self._n(H - y - h) + ' ' + self._n(w) + ' ' + self._n(h) + ' re f Q'); return K; },
      qr: function (x, y, uk, url) {
        if (!url || typeof QR === 'undefined') return K;
        var m = QR.matriks(url), n = m.length, s = uk / n, d = [];
        for (var yy = 0; yy < n; yy++) for (var xx = 0; xx < n; xx++) if (m[yy][xx]) d.push(self._n(x + xx * s) + ' ' + self._n(H - y - (yy + 1) * s) + ' ' + self._n(s + 0.02) + ' ' + self._n(s + 0.02) + ' re');
        ops.push('q 0 g ' + d.join(' ') + ' f Q');
        return K;
      },
      gambar: function (x, y, w, h) { ops.push('q ' + self._n(w) + ' 0 0 ' + self._n(h) + ' ' + self._n(x) + ' ' + self._n(H - y - h) + ' cm /FiqLogo Do Q'); return K; }
    };
    return K;
  },

  /* ---------- tulis PDF (incremental update) ---------- */
  /** base: Uint8Array PDF dasar; meta: peta.pdf; hal: [kanvas per halaman dasar]; tambahan: [{kanvas, dasar: indeks halaman dasar yang isinya dipakai ulang (header)}]; logo: {jpeg: Uint8Array, w, h} */
  tulis: function (base, meta, hal, tambahan, logo, buang) {
    var enc = new TextEncoder(), bagian = [], off = base.length, xref = [], self = this;
    var teksAkhir = new TextDecoder('latin1').decode(base.subarray(Math.max(0, base.length - 64)));
    var sx = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(teksAkhir); if (!sx) throw new Error('PDF dasar formulir tidak dikenali.');
    var tambah = function (no, isiAwal, aliran) {
      var a = enc.encode('\n' + no + ' 0 obj\n' + isiAwal), b = aliran ? [a, aliran, enc.encode('\nendstream\nendobj\n')] : [a, enc.encode('\nendobj\n')];
      xref.push([no, off + 1]);
      b.forEach(function (x) { bagian.push(x); off += x.length; });
    };
    var aliran = function (ops) { var s = enc.encode(ops.join('\n') + '\n'); return { d: s, h: '<< /Length ' + s.length + ' >>\nstream\n' }; };
    hal.forEach(function (k, i) { if (!k || !k.ops.length) return; var a = aliran(k.ops); tambah(meta.hal[i].ovl, a.h, a.d); });
    var no = meta.size, urut = meta.hal.map(function (h, i) { return { i: i, ref: h.obj + ' 0 R' }; }).filter(function (h) { return !buang || buang.indexOf(h.i) < 0; });
    (tambahan || []).forEach(function (t) {
      // dasar: indeks halaman formulir sebagai latar; null = halaman kosong seukuran halaman 1 (mis. lampiran catatan)
      // sebelum: indeks halaman formulir yang harus tetap sesudah halaman tambahan ini (mis. laporan di halaman terakhir); kosong = di akhir
      var kosong = t.dasar == null, d = meta.hal[kosong ? 0 : t.dasar], a = aliran(t.kanvas.ops), cno = no++, pno = no++;
      tambah(cno, a.h, a.d);
      tambah(pno, '<< /Type /Page /Parent ' + meta.pages + ' 0 R /MediaBox [' + d.mb.join(' ') + '] /Resources ' + d.res + ' 0 R /Contents [' + (kosong ? '' : d.isi.map(function (x) { return x + ' 0 R'; }).join(' ') + ' ') + cno + ' 0 R] >>');
      var posisi = t.sebelum == null ? -1 : urut.map(function (h) { return h.i; }).indexOf(t.sebelum), baru = { i: -1, ref: pno + ' 0 R' };
      if (posisi < 0) urut.push(baru); else urut.splice(posisi, 0, baru);
    });
    var anak = urut.map(function (h) { return h.ref; });
    if ((tambahan || []).length || (buang || []).length) tambah(meta.pages, '<< /Type /Pages /Kids [' + anak.join(' ') + '] /Count ' + anak.length + ' >>');
    if (logo && logo.jpeg) tambah(meta.logo, '<< /Type /XObject /Subtype /Image /Width ' + logo.w + ' /Height ' + logo.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + logo.jpeg.length + ' >>\nstream\n', logo.jpeg);
    xref.sort(function (a, b) { return a[0] - b[0]; });
    var x = '\nxref\n';
    xref.forEach(function (e) { x += e[0] + ' 1\n' + ('0000000000' + e[1]).slice(-10) + ' 00000 n \n'; });
    var xo = off + 1;
    x += 'trailer\n<< /Size ' + no + ' /Root ' + meta.root + ' 0 R' + (meta.info ? ' /Info ' + meta.info + ' 0 R' : '') + ' /Prev ' + sx[1] + ' >>\nstartxref\n' + xo + '\n%%EOF\n';
    bagian.push(enc.encode(x));
    return new Blob([base].concat(bagian), { type: 'application/pdf' });
  },

  /** token peta → tiap kemunculan: fn(nama, t) (nilai token bisa satu objek atau daftar kemunculan) */
  tiap: function (token, fn) { Object.keys(token || {}).forEach(function (n) { [].concat(token[n]).forEach(function (t) { fn(n, t); }); }); },
  satu: function (token, n) { var t = token && token[n]; return Array.isArray(t) ? t[0] : t; },
  _cache: {},
  ambil: function (nama) {
    if (this._cache[nama]) return Promise.resolve(this._cache[nama]);
    var self = this, v = typeof VERSI !== 'undefined' ? VERSI : '2.16.0';
    return Promise.all([fetch('./templat/' + nama + '.pdf?v=' + v, { cache: 'no-cache' }), fetch('./templat/' + nama + '.json?v=' + v, { cache: 'no-cache' })]).then(function (r) {
      if (!r[0].ok || !r[1].ok) throw new Error('Berkas PDF dasar formulir tidak ditemukan (' + nama + ').');
      return Promise.all([r[0].arrayBuffer(), r[1].json()]);
    }).then(function (h) { return (self._cache[nama] = { pdf: new Uint8Array(h[0]), peta: h[1] }); });
  },
  /** logo pengganti (dataURL dari Pengaturan formulir) → JPEG untuk PDF */
  logoJpeg: function (dataUrl) {
    if (!dataUrl || typeof document === 'undefined') return Promise.resolve(null);
    return new Promise(function (ok) {
      var im = new Image(); im.onload = function () {
        var c = document.createElement('canvas'); c.width = im.naturalWidth || 200; c.height = im.naturalHeight || 100;
        var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0);
        var b = atob(c.toDataURL('image/jpeg', 0.92).split(',')[1]), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
        ok({ jpeg: a, w: c.width, h: c.height });
      }; im.onerror = function () { ok(null); }; im.src = dataUrl;
    });
  }
};
if (typeof module !== 'undefined') module.exports = FormPdf;
