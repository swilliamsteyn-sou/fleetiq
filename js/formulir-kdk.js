/* FLEETIQ — Laporan Inspeksi Kondisi Kapal pada formulir resmi:
 *   hal. 1–12   : Checklist Inspeksi Kondisi Kapal (TF-101.00.01), ditutup "Tanggal" + tabel tanda tangan asli (NAMA | JABATAN | TANDA TANGAN)
 *   (lampiran)  : hanya bila ada catatan yang tidak muat di formulir
 *   hal. akhir  : Formulir Laporan Inspeksi Kondisi Kapal (TF-101.00.03) + QR verifikasi di samping Keterangan (v2.5: laporan di halaman terakhir)
 * Word: ./templat/laporan-kdk-tf101.docx (tata letak asli, placeholder). PDF: ./templat/laporan-kdk-tf101.pdf + .json (lihat form-pdf.js).
 * Penilaian formulir: kolom Baik / Kurang; jawaban K-1 / K-2 dicentang di Kurang dan kodenya ditulis di Keterangan (sesuai keterangan formulir). */
'use strict';

var KdkDocx = {
  NAMA: 'laporan-kdk-tf101',
  VERSI_TEMPLAT: ['2026.1'],
  cocok: function (x) { return x && x.jenis_inspeksi === 'KDK' && this.VERSI_TEMPLAT.indexOf(String(x.versi_template)) >= 0; },
  KLAS: { CRITICAL: '1', MAJOR: '2', MINOR: '3', OBSERVATION: '3' },
  KET_MAKS: 64,           // karakter keterangan per baris checklist (2 baris kecil); sisanya ke lampiran
  RESUME_KAR: 88,         // karakter per baris resume di Word (lebar kolom formulir, huruf formulir 11 pt)

  model: function (d) {
    var S = SpmDocx, self = this, items = d.items || [], per = {}, temuanItem = {}, lampiran = [], x = d.inspeksi || {}, k = d.kapal || {};
    var J = function (p, def) { return typeof Pengesahan !== 'undefined' ? Pengesahan.jab(d, p, def) : def; };
    items.forEach(function (i) { per[i.k] = i; });
    (d.temuan || []).forEach(function (t) { if (t.kode_item) (temuanItem[t.kode_item] = temuanItem[t.kode_item] || []).push(t); });
    var pilih = function (kode) {          // 'B' | 'K' | ''
      var i = per[kode]; if (!i || i.c === 'NA' || i.c === 'NV' || !i.a) return '';
      return /^baik$/i.test(String(i.a).trim()) ? 'B' : 'K';
    };
    var ket = function (kode) {
      var i = per[kode]; if (!i) return '';
      var bag = [];
      if (i.c === 'NA') bag.push('N/A' + (i.n ? ': ' + i.n : ''));
      else if (i.c === 'NV') bag.push('N/V' + (i.n ? ': ' + i.n : ''));
      else {
        if (/^k-?\s*[12]$/i.test(String(i.a).trim())) bag.push(String(i.a).toUpperCase().replace(/\s/g, ''));
        if (i.tx) bag.push(i.tx); if (i.n) bag.push(i.n);
      }
      (temuanItem[kode] || []).forEach(function (t) { var u = String(t.uraian || ''); if (!/^tidak memenuhi\s*:/i.test(u) && bag.indexOf(u) < 0) bag.push(u); });
      var s = bag.join('; ');
      if (s.length > self.KET_MAKS) {
        lampiran.push({ h: 'Keterangan checklist', l: (i.no ? i.no + ' ' : '') + i.u + ': ' + s });
        s = s.slice(0, self.KET_MAKS - 18).replace(/\s+\S*$/, '') + '… (lihat lampiran)';
      }
      return s;
    };
    // resume
    var dinilai = items.filter(function (i) { return i.t !== 'HEADER' && !i.tb; }), n = { B: 0, K1: 0, K2: 0, NA: 0, NV: 0, kosong: 0 };
    dinilai.forEach(function (i) { var a = String(i.a || '').toUpperCase().replace(/\s/g, ''); if (i.c === 'NA') n.NA++; else if (i.c === 'NV') n.NV++; else if (a === 'BAIK') n.B++; else if (a === 'K-1') n.K1++; else if (a === 'K-2') n.K2++; else n.kosong++; });
    var res = ['Diperiksa ' + dinilai.length + ' butir: Baik ' + n.B + ', Kurang ' + (n.K1 + n.K2) + ' (K-1 ' + n.K1 + ', K-2 ' + n.K2 + ')' + (n.NA ? ', N/A ' + n.NA : '') + (n.NV ? ', N/V ' + n.NV : '') +
      (n.kosong ? ', belum dinilai ' + n.kosong : '') + '. Skor kondisi ' + (x.skor_kepatuhan !== '' && x.skor_kepatuhan != null ? x.skor_kepatuhan + '%' : '–') + '.'];
    var bagKurang = {}; dinilai.forEach(function (i) { if (pilih(i.k) === 'K') { var b = i.nb || i.b; bagKurang[b] = (bagKurang[b] || 0) + 1; } });
    var bk = Object.keys(bagKurang); if (bk.length) res.push('Kondisi kurang terdapat pada: ' + bk.map(function (b) { return b.replace(/^[IVX]+\.?\s*/, '') + ' (' + bagKurang[b] + ')'; }).join(', ') + '.');
    if (x.catatan_umum) res.push(String(x.catatan_umum).replace(/\[Dikembalikan[^\n]*\n?/g, '').trim());
    if (x.rekomendasi) res.push('Rekomendasi: ' + x.rekomendasi);
    var resumeBaris = [], resumePar = res.join('\n').split('\n');
    resumePar.forEach(function (par) {
      var b = ''; par.split(/ +/).forEach(function (w) { if ((b + ' ' + w).trim().length > self.RESUME_KAR && b) { resumeBaris.push(b); b = w; } else b = (b + ' ' + w).trim(); }); resumeBaris.push(b);
    });
    // rekap ketidaksesuaian
    var rekap = (d.temuan || []).map(function (t, i) {
      var it = t.kode_item && per[t.kode_item];
      return { no: String(i + 1), komp: [t.komponen && it ? String(t.komponen).replace(/^[IVX]+\.?\s*/, '') : t.komponen, it ? it.u : ''].filter(Boolean).join(' – ') || '–',
        uraian: [t.uraian, t.penyebab ? 'Penyebab: ' + t.penyebab : '', t.tindakan_pencegahan ? 'Pencegahan: ' + t.tindakan_pencegahan : (t.tindakan_perbaikan ? 'Tindakan: ' + t.tindakan_perbaikan : '')].filter(Boolean).join('. '),
        klas: self.KLAS[t.klasifikasi] || '' };
    });
    var u = S.nilaiUmum(d);
    var tanggal = S._tglPanjang(x.tgl_mulai);
    if (x.tgl_selesai && x.tgl_selesai !== x.tgl_mulai) {
      var a = S._tglPanjang(x.tgl_mulai).split(' '), b = S._tglPanjang(x.tgl_selesai).split(' ');
      tanggal = a[1] === b[1] && a[2] === b[2] ? a[0] + '–' + b.join(' ') : a[2] === b[2] ? a[0] + ' ' + a[1] + ' – ' + b.join(' ') : a.join(' ') + ' – ' + b.join(' ');
    }
    var nilai = { nama_kapal: k.nama_kapal || '', tanggal: tanggal, cabang: k.cabang || '', tanggal_ttd: S._tglPanjang(x.tgl_selesai || x.tgl_mulai),
      c_pelaksana: x.pelaksana_nama || '', c_mengetahui: x.nakhoda || d.diketahui_nama || '',
      l_pelaksana: x.pelaksana_nama || '', l_pelaksana_jab: d.pelaksana_jabatan || 'Pelaksana inspeksi',
      l_mengetahui: d.disetujui_nama || x.nakhoda || '', l_mengetahui_jab: d.disetujui_nama ? (d.disetujui_jabatan || 'Penyetuju') : (x.nakhoda ? J('NAKHODA', 'Nakhoda KMP. ' + (u.nama_kapal_pendek || '')) : ''),
      verifikasi_teks: u.verifikasi_teks };
    // v2.6: jabatan pada tabel tanda tangan Checklist TF-101.00.01 (tercetak tetap "Manager Teknik" / "Nakhoda" di formulir) — hanya bila diubah
    var gP = J('PEMERIKSA', null), gN = J('NAKHODA', null);
    if (gP != null) nilai.c_pelaksana_jab = gP;
    if (gN != null) nilai.c_mengetahui_jab = gN;
    return { pilih: pilih, ket: ket, resume: resumeBaris, resumePar: resumePar, rekap: rekap, nilai: nilai, lampiran: lampiran,
      lampiranTeks: function (rekapSisa) {
        var b = [];
        if (rekapSisa && rekapSisa.length) { b.push('LANJUTAN REKAP KETIDAKSESUAIAN / GANGGUAN PERALATAN'); rekapSisa.forEach(function (r) { b.push('   • ' + r.no + '. ' + r.komp + ': ' + r.uraian + (r.klas ? ' [Klasifikasi ' + r.klas + ']' : '')); }); }
        var lr = lampiran.filter(function (x) { return x.h === 'Resume'; }), lk = lampiran.filter(function (x) { return x.h !== 'Resume'; });
        if (lr.length) { b.push('LANJUTAN RESUME HASIL INSPEKSI'); lr.forEach(function (x) { b.push('   ' + x.l); }); }
        if (lk.length) { b.push('LAMPIRAN KETERANGAN CHECKLIST'); lk.forEach(function (x) { b.push('   • ' + x.l); }); }
        return b.join('\n');
      } };
  },

  /* ---------------- Word ---------------- */
  isi: function (xml, d, qr) {
    var S = SpmDocx, M = this.model(d), self = this;
    // centang Baik/Kurang (FORMCHECKBOX bernama FQ<n>B / FQ<n>K)
    var peta = this._peta(xml);
    xml = xml.replace(/<w:name w:val="FQ(\d+)([BK])"\/>([\s\S]*?)<w:default w:val="0"\/>/g, function (m, n, bk, tengah) {
      var kode = peta[n]; return kode && M.pilih(kode) === bk ? m.replace('<w:default w:val="0"/>', '<w:default w:val="1"/><w:checked/>') : m;
    });
    xml = xml.replace(/\{\{ket:([^}]+)\}\}/g, function (m, kode) { return S._teks(M.ket(kode)); });
    // resume: tiap paragraf resume mengisi satu baris kosong formulir dan dibungkus Word; baris kosong sisanya
    // dibuang sebanyak baris bungkusan agar tinggi kotak resume (dan halaman 1 dari 1) tetap seperti formulir
    var nRes = (xml.match(/\{\{resume:\d+\}\}/g) || []).length, isiRes = [], dipakai = 0, kar = this.RESUME_KAR, penuh = false;
    M.resumePar.forEach(function (par, i) {
      var n = Math.max(1, Math.ceil(par.length / kar)), terakhir = i === M.resumePar.length - 1;
      if (!penuh && dipakai + n <= nRes - (terakhir ? 0 : 1)) { isiRes.push(par); dipakai += n; }
      else { penuh = true; M.lampiran.push({ h: 'Resume', l: par }); }
    });
    if (penuh) { isiRes.push('(lanjutan resume: lihat lampiran di halaman akhir)'); dipakai++; }
    for (var rb = isiRes.length + 1; rb <= Math.min(nRes, dipakai); rb++) {
      xml = xml.replace(new RegExp('<w:p\\b(?:(?!<w:p\\b)[\\s\\S])*?\\{\\{resume:' + rb + '\\}\\}[\\s\\S]*?<\\/w:p>'), '');
    }
    xml = xml.replace(/\{\{resume:(\d+)\}\}/g, function (m, n) { return S._teks(isiRes[+n - 1] || ''); });
    // rekap: 5 baris formulir; sisanya ke lampiran (sama dengan PDF, laporan tetap 1 halaman)
    var rk = M.rekap, nRk = (xml.match(/\{\{rk:\d+:no\}\}/g) || []).length, rkSisa = rk.slice(nRk);
    xml = xml.replace(/\{\{rk:(\d+):(\w+)\}\}/g, function (m, n, kol) {
      var r = rk[+n - 1]; if (!r) return '';
      return S._teks(+n === nRk && rkSisa.length && kol === 'uraian' ? r[kol] + ' (+' + rkSisa.length + ' lagi: lihat lampiran)' : r[kol]);
    });
    // QR
    xml = xml.replace(/<w:r>(?:(?!<\/w:r>)[\s\S])*?\{\{qr\}\}<\/w:t><\/w:r>/, function () { return qr ? S._qrRun(860000) : ''; });
    // lampiran: section baru ber-header "Halaman : Lampiran" hanya bila ada, disisipkan sesudah checklist (sebelum laporan di halaman terakhir)
    var lamp = M.lampiranTeks(rkSisa), ik = xml.indexOf('<w:sectPr'), spC = xml.slice(ik, xml.indexOf('</w:sectPr>', ik) + 11);   // sectPr pertama = section checklist
    xml = xml.replace(/<w:p>(?:(?!<w:p>)[\s\S])*?\{\{lampiran\}\}[\s\S]*?<\/w:p>/, function () {
      if (!lamp) return '';
      return '<w:p><w:pPr>' + spC + '</w:pPr></w:p>' + lamp.split('\n').map(function (l, i) {
        return '<w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/>' + (i === 0 || /^[A-Z ]{8,}/.test(l) ? '<w:b/>' : '') + '<w:sz w:val="16"/></w:rPr><w:t xml:space="preserve">' + S._esc(l) + '</w:t></w:r></w:p>';
      }).join('') + '<w:p data-fiq-lamp="1"/>';
    });
    if (lamp) {        // sectPr checklist asli kini menutup section lampiran: header "Halaman : Lampiran", tanpa ulang nomor halaman
      var kl = xml.indexOf('<w:p data-fiq-lamp="1"/>'), k2 = xml.indexOf('<w:sectPr', kl), e2 = xml.indexOf('</w:sectPr>', k2) + 11;
      xml = xml.slice(0, kl) + xml.slice(kl + 24, k2) + xml.slice(k2, e2).replace(/(<w:headerReference w:type="default" r:id=")[^"]+"/, '$1rIdLampH"').replace(/<w:pgNumType[^>]*\/>/, '') + xml.slice(e2);
    }
    if ('c_pelaksana_jab' in M.nilai) xml = xml.replace('>Manager Teknik</w:t>', '>' + S._teks(M.nilai.c_pelaksana_jab) + '</w:t>');
    if ('c_mengetahui_jab' in M.nilai) xml = xml.replace('>Nakhoda</w:t>', '>' + S._teks(M.nilai.c_mengetahui_jab) + '</w:t>');
    xml = xml.replace(/\{\{([a-z_]+)\}\}/g, function (m, k) { return k in M.nilai ? S._teks(M.nilai[k]) : ''; });
    return xml;
  },
  _petaJson: null,
  _peta: function () { return (this._petaJson && this._petaJson.peta_kdk && this._petaJson.peta_kdk.kotak) || []; },

  buat: function (d, aset) {
    var S = SpmDocx, self = this, ver = d.verifikasi, qrPng = null;
    this._petaJson = aset.peta;
    if (ver) {
      var verUrl = /^https?:/.test(ver.url) ? ver.url : (typeof location !== 'undefined' ? location.href.split('#')[0].replace(/[^/]*$/, '') : '') + String(ver.url).replace(/^\/+/, '');
      d = Object.assign({}, d, { verifikasi: { kode: ver.kode, url: verUrl } });
      if (typeof QR !== 'undefined') qrPng = QR.png(verUrl, 220).data;
    }
    return S.unzip(aset.docx).then(function (f) {
      var dec = new TextDecoder();
      f['word/document.xml'] = self.isi(dec.decode(f['word/document.xml']), d, !!qrPng);
      if (qrPng) {
        f['word/media/qr-fiq.png'] = qrPng;
        f['word/_rels/document.xml.rels'] = dec.decode(f['word/_rels/document.xml.rels']).replace('</Relationships>', '<Relationship Id="rIdFiqQR" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/qr-fiq.png"/></Relationships>');
      }
      return S.zip(Object.keys(f).map(function (n) { return { nama: n, data: f[n] }; }));
    });
  },

  /* ---------------- PDF ---------------- */
  buatPdf: function (d, aset, logo) {
    var self = this, P = aset.peta, F = FormPdf, M = this.model(d), ver = d.verifikasi, verUrl = '';
    if (ver) verUrl = /^https?:/.test(ver.url) ? ver.url : (typeof location !== 'undefined' ? location.href.split('#')[0].replace(/[^/]*$/, '') : '') + String(ver.url).replace(/^\/+/, '');
    var petaK = P.peta_kdk.kotak, K = P.pdf.hal.map(function (h) { return F.kanvas(h.mb[3]); });
    Object.keys(P.kotak).forEach(function (nm) {
      var m = /^FQ(\d+)([BK])$/.exec(nm); if (!m) return;
      if (M.pilih(petaK[+m[1]]) === m[2]) K[P.kotak[nm][0]].centang(P.kotak[nm].slice(1));
    });
    var nRes = Object.keys(P.token).filter(function (t) { return /^resume:/.test(t); }).length, t1 = F.satu(P.token, 'resume:1');
    if (t1) { M.resume = []; M.resumePar.forEach(function (par) { M.resume = M.resume.concat(F.bungkus(par, (t1.box ? t1.box[0] : 470) - 4, t1.sz || 11)); }); }
    M.resume.slice(nRes).forEach(function (l) { M.lampiran.push({ h: 'Resume', l: l }); });
    var nRk = Object.keys(P.token).filter(function (t) { return /^rk:\d+:no$/.test(t); }).length, rkSisa = M.rekap.slice(nRk);
    var tulisTeks = function (nama, teks, o, t) {
      if (!t || !teks) return;
      o = o || {}; var uk = o.uk || t.sz || 9, w = t.box ? t.box[0] : o.w || 200, oo = {};
      for (var kk in o) oo[kk] = o[kk]; if (!oo.rata) oo.rata = F.rata(t);
      K[t.p].kotakTeks(F.kiri(t, w) + (o.geser || 0), t.y0, w, o.h || uk * 1.2, teks, uk, oo);
    };
    F.tiap(P.token, function (nama, tk) {
      var m, tulis = function (n, teks, o) { tulisTeks(n, teks, o, tk); };
      if ((m = /^ket:(.+)$/.exec(nama))) tulis(nama, M.ket(m[1]), { w: 140, h: 16, uk: 6.5 });
      else if ((m = /^resume:(\d+)$/.exec(nama))) tulis(nama, +m[1] === nRes && M.resume.length > nRes ? '(lanjutan resume: lihat lampiran di halaman akhir)' : M.resume[+m[1] - 1], { w: 480 });
      else if ((m = /^rk:(\d+):(\w+)$/.exec(nama))) { var r = M.rekap[+m[1] - 1]; if (r) tulis(nama, +m[1] === nRk && rkSisa.length && m[2] === 'uraian' ? r[m[2]] + ' (+' + rkSisa.length + ' lagi: lihat lampiran)' : r[m[2]], { w: { no: 22, komp: 160, uraian: 235, klas: 55 }[m[2]], h: 20, uk: 7 }); }
      else if (nama in M.nilai) tulis(nama, M.nilai[nama], nama === 'verifikasi_teks' ? { w: 300, rata: 'kanan', uk: 7, geser: verUrl ? -72 : 0 } : nama === 'tanggal' ? { w: 150, h: 26, uk: 9 } : /^(l_|c_)/.test(nama) ? { w: 130, h: 22, uk: 9 } : { w: 230, uk: 10 });
    });
    // v2.6: jabatan pengganti di tabel tanda tangan Checklist (kolom JABATAN, x 296–429 pt pada formulir dasar): tutup teks tetap lalu tulis
    [['c_pelaksana', 'c_pelaksana_jab'], ['c_mengetahui', 'c_mengetahui_jab']].forEach(function (p) {
      var t = F.satu(P.token, p[0]); if (!t || !(p[1] in M.nilai)) return;
      K[t.p].putih(297.5, t.y0 - 3.5, 130, 17);
      F.bungkus(M.nilai[p[1]], 124, 9).slice(0, 1).forEach(function (b) { K[t.p].teks(362.4, t.y0, b, 9, { rata: 'tengah' }); });
    });
    if (verUrl && P.token.qr) { var q = F.satu(P.token, 'qr'); K[q.p].qr((q.x1 || q.x) - 66, q.y0 - 2, 66, verUrl); }
    // halaman lampiran = halaman sebelum laporan (halaman terakhir); dibuang bila tidak ada lampiran
    var lamp = M.lampiranTeks(rkSisa), laporan = P.pdf.hal.length - 1, akhir = laporan - 1, buang = [akhir], tambahan = [];
    if (lamp) {
      buang = []; var ar = P.area[akhir], kv = K[akhir], y = ar[1] + 14;
      lamp.split('\n').forEach(function (l, i) {
        var ind = /^ {3}/.test(l) ? 12 : 0;
        F.bungkus(l.trim(), ar[2] - ar[0] - 16 - ind, 7.5, !ind).forEach(function (b) {
          if (y + 10 > ar[3] - 6) { kv = F.kanvas(P.pdf.hal[akhir].mb[3]); tambahan.push({ kanvas: kv, dasar: akhir, sebelum: laporan }); y = ar[1] + 14; }
          kv.teks(ar[0] + 8 + ind, y, b, 7.5, { tebal: !ind }); y += 9.5;
        });
      });
    }
    return F.logoJpeg(logo).then(function (lg) { return F.tulis(aset.pdf, P.pdf, K, tambahan, lg, buang); });
  }
};
if (typeof module !== 'undefined') module.exports = KdkDocx;
