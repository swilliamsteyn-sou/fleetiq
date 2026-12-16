/* FLEETIQ — Laporan VOTE (Vessel Operational Transformation Evaluation) pada formulir asli VOTE.xlsx.
 * Excel : ./templat/laporan-vote.xlsx — salinan VOTE.xlsx apa adanya; kotak centang sel Excel dicentang, catatan ditulis
 *         sesudah label "Note :" / ":" di baris butirnya, blok pengesahan (tanda tangan + QR) di akhir lembar.
 * PDF   : ./templat/laporan-vote.pdf + .json (halaman formulir hasil render + peta posisi, lihat form-pdf.js).
 * Formulir asli berbentuk lembar Excel, jadi "Word" untuk VOTE adalah Excel (.xlsx) — itulah bentuk yang identik dengan aslinya. */
'use strict';

var VoteXlsx = {
  NAMA: 'laporan-vote',
  VERSI_TEMPLAT: ['2026.1'],
  cocok: function (x, d) {
    if (!x || x.jenis_inspeksi !== 'VOTE') return false;
    var v = String(x.versi_template || ''), f = d && d.formulir;
    return this.VERSI_TEMPLAT.indexOf(v) >= 0 || this.VERSI_TEMPLAT.indexOf(v.replace(/-r\d+$/, '')) >= 0 || !!(f && f.tata_letak === 'VOTE');
  },
  CAT_MAKS: 150,            // karakter catatan yang ditulis di sel (PDF); sisanya ke lampiran

  _norm: function (s) { return String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]+/g, ''); },
  _esc: function (v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ''); },
  _urlVerifikasi: function (ver) {
    if (!ver) return '';
    return /^https?:/.test(ver.url) ? ver.url : (typeof location !== 'undefined' ? location.href.split('#')[0].replace(/[^/]*$/, '') : '') + String(ver.url).replace(/^\/+/, '');
  },

  /** Data Umum (bagian A) diisi dari data kapal/inspeksi bila jawaban butirnya kosong. */
  _umum: function (d, no) {
    var S = SpmDocx, k = d.kapal || {}, x = d.inspeksi || {}, t = S._tglPanjang.bind(S), a = function (v, sat) { return S._angka(v, sat); };
    var m = {
      'A.1': k.nama_kapal, 'A.2': k.cabang, 'A.3': k.pemilik, 'A.4': k.jenis_kapal, 'A.5': k.tahun_pembangunan, 'A.6': k.galangan,
      'A.7': k.material_lambung, 'A.8': k.badan_klas, 'A.10': k.imo_number, 'A.11': k.bendera, 'A.12': a(k.loa_m, 'm'), 'A.13': a(k.lbp_m, 'm'),
      'A.14': a(k.lebar_m, 'm'), 'A.15': a(k.tinggi_d_m, 'm'), 'A.16': a(k.sarat_m, 'm'), 'A.17': a(k.gt, 'GT'), 'A.18': a(k.dwt, 'ton'), 'A.19': k.tipe_hull,
      'A.20': a(k.kapasitas_penumpang_skkp, 'orang'), 'A.21': a(k.kapasitas_kendaraan, 'unit'), 'A.22': a(k.jumlah_awak_sijil, 'orang'),
      'A.23': t(k.tgl_serah_terima_galangan), 'A.24': t(k.tgl_serah_terima_operator), 'A.25': x.lokasi,
      'A.26': S._tglPanjang(x.tgl_mulai) + (x.tgl_selesai && x.tgl_selesai !== x.tgl_mulai ? ' s.d. ' + S._tglPanjang(x.tgl_selesai) : ''),
      'A.27': x.pelaksana_nama, 'A.28': x.nakhoda || d.diketahui_nama, 'A.31': t(k.tgl_special_survey_terakhir), 'A.32': t(k.tgl_docking_terakhir), 'A.35': k.klub_pi
    };
    return m[no] || '';
  },

  /* v2.13: kolom tambahan butir VOTE (i.x) → sel Excel sesuai formulir asli.
   * B.1 sertifikat: Y tanggal terbit, AB tanggal expired, AE diterbitkan oleh (komentar tetap di AI).
   * B.3.b dokumen kelas: Y last update, AB due to, AE diterbitkan oleh.
   * B.2 kru: Q..AL kolom jabatan (22), AM dikeluarkan oleh, AO tanggal; jawaban teks pindah ke AQ (Komentar). */
  JABATAN: ['Master', 'Chief Officer', '2nd Officer', '3rd Officer', '4th Officer', 'Deck Cadet', 'Chief Engineer', '2nd Engineer', '3rd Engineer', '4th Engineer', 'Engine Cadet', 'Bosun', 'Koki', 'AB 1', 'AB 2', 'AB 3', 'Mandor Mesin', 'Oli Man 1', 'Oli Man 2', 'Oli Man 3', 'Pelayan', 'Kelasi'],
  KOLOM_KRU: ['Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z', 'AA', 'AB', 'AC', 'AD', 'AE', 'AF', 'AG', 'AH', 'AI', 'AJ', 'AK', 'AL'],
  _tglP: function (v) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || '')); return m ? m[3] + '/' + m[2] + '/' + m[1] : String(v || ''); },
  _x: function (i) {
    var x = i && i.x; if (!x || typeof x !== 'object') return null;
    var self = this, no = String(i.no || ''), sel = [], ring = [];
    if (/^B\.2\./.test(no)) {
      this.KOLOM_KRU.forEach(function (c, n) { var v = x['r' + n]; if (v) sel.push([c, String(v)]); });
      if (x.po) sel.push(['AM', String(x.po)]); if (x.tg) sel.push(['AO', this._tglP(x.tg)]);
      if (sel.length) ring.push('Kru: ' + sel.filter(function (z) { return self.KOLOM_KRU.indexOf(z[0]) >= 0; }).length + ' jabatan terisi' + (x.po ? ', dikeluarkan oleh ' + x.po : '') + (x.tg ? ', ' + this._tglP(x.tg) : ''));
      return sel.length ? { sel: sel, kru: true, ring: ring.join('; ') } : null;
    }
    var a = x.tt || x.lu, b = x.te || x.du;
    if (a) sel.push(['Y', this._tglP(a)]); if (b) sel.push(['AB', this._tglP(b)]); if (x.po) sel.push(['AE', String(x.po)]);
    if (a) ring.push((x.lu ? 'Last update ' : 'Terbit ') + this._tglP(a)); if (b) ring.push((x.du ? 'Due ' : 'Exp ') + this._tglP(b)); if (x.po) ring.push('oleh ' + x.po);
    return sel.length ? { sel: sel, kru: false, ring: ring.join(', ') } : null;
  },

  model: function (d, peta) {
    var S = SpmDocx, self = this, per = {}, temuanItem = {}, lampiran = [];
    (d.items || []).forEach(function (i) { per[i.k] = i; });
    (d.temuan || []).forEach(function (t) { if (t.kode_item) (temuanItem[t.kode_item] = temuanItem[t.kode_item] || []).push(t); });
    var hasil = {};
    Object.keys(peta.item).forEach(function (kode) {
      var e = peta.item[kode], i = per[kode] || null, h = { e: e, pilih: -1, nilai: '', catatan: '' };
      if (i && i.c !== 'NA' && i.c !== 'NV' && i.a != null && i.a !== '' && e.kotak.length) {
        var a = self._norm(i.a);
        e.kotak.forEach(function (k, n) { var l = self._norm(k[1]); if (h.pilih < 0 && l && (a === l || a.indexOf(l) === 0 || l.indexOf(a) === 0)) h.pilih = n; });
        if (h.pilih < 0) { var o = S._opsi(i).map(self._norm), ix = o.indexOf(a); if (ix >= 0 && ix < e.kotak.length) h.pilih = ix; }
      }
      if (!e.kotak.length) {
        var v = i && i.c !== 'NA' && i.c !== 'NV' ? i.a : '';
        if (v && i.t === 'TANGGAL') v = S._tglPanjang(v);
        var noA = (i && i.no) || e.no;
        if ((v === '' || v == null) && noA && /^A\.\d+$/.test(noA)) v = self._umum(d, noA);
        h.nilai = v == null ? '' : String(v);
      }
      var bag = [];
      if (i) {
        if (i.c === 'NA') bag.push('N/A'); else if (i.c === 'NV') bag.push('N/V');
        if (e.kotak.length && i.a && h.pilih < 0 && i.c !== 'NA' && i.c !== 'NV') bag.push(String(i.a));
        if (i.tx) bag.push(i.tx); if (i.n) bag.push(i.n);
        (i.lampiran || []).length && bag.push(i.lampiran.length + ' foto/berkas bukti');
      }
      (temuanItem[kode] || []).forEach(function (t) { var u = String(t.uraian || ''); if (u && !/^tidak memenuhi\s*:/i.test(u) && bag.indexOf(u) < 0) bag.push(u); });
      h.catatan = bag.join('; ');
      if (h.catatan && !e.catatan) { h.nilai = h.nilai ? h.nilai + ' — ' + h.catatan : h.catatan; h.catatan = ''; }
      h.i = i;
      h.x = self._x(i);
      hasil[kode] = h;
    });
    // ringkasan & pengesahan
    var x = d.inspeksi || {}, n = { baik: 0, kurang: 0, na: 0, kosong: 0 }, dinilai = 0;
    Object.keys(hasil).forEach(function (k) {
      var h = hasil[k]; if (!h.e.kotak.length) return; dinilai++;
      if (h.i && (h.i.c === 'NA' || h.i.c === 'NV')) n.na++; else if (h.pilih === 0) n.baik++; else if (h.pilih > 0) n.kurang++; else n.kosong++;
    });
    var ver = d.verifikasi, verUrl = this._urlVerifikasi(ver);
    var kes = 'Diperiksa ' + dinilai + ' butir berpilihan: sesuai/baik/tersedia ' + n.baik + ', tidak ' + n.kurang + (n.na ? ', N/A ' + n.na : '') + (n.kosong ? ', belum diisi ' + n.kosong : '') +
      (x.skor_kepatuhan !== '' && x.skor_kepatuhan != null ? '. Skor ' + x.skor_kepatuhan + '%' : '') + ((d.temuan || []).length ? '. Temuan ' + d.temuan.length : '') + '.';
    var kes2 = [x.catatan_umum ? String(x.catatan_umum).replace(/\[Dikembalikan[^\n]*\n?/g, '').trim() : '', x.rekomendasi ? 'Rekomendasi: ' + x.rekomendasi : ''].filter(Boolean).join(' ');
    var stat = function (pada, kata) { return pada ? kata + ' ' + S._tglPanjang(pada) + ' (elektronik)' : ''; };
    var nilai = {
      kesimpulan: kes + (kes2 ? ' ' + kes2 : ''),
      tempat_tanggal: (x.lokasi ? x.lokasi + ', ' : '') + S._tglPanjang(x.tgl_selesai || x.tgl_mulai),
      status_pemeriksa: stat(x.diajukan_pada, 'Diajukan'), status_nakhoda: stat(x.diketahui_pada, 'Diketahui'),
      status_mengetahui: x.disetujui_pada ? stat(x.disetujui_pada, 'Disetujui') : 'Belum disetujui',
      nama_pemeriksa: x.pelaksana_nama || '', nama_nakhoda: x.nakhoda || d.diketahui_nama || '', nama_mengetahui: d.disetujui_nama || '',
      jabatan_pemeriksa: d.pelaksana_jabatan || 'Inspector', jabatan_mengetahui: d.disetujui_jabatan || 'Manager Teknik',
      verifikasi_teks: 'Nomor inspeksi FleetIQ: ' + (x.inspeksi_id || '') + (verUrl ? ' · verifikasi keaslian: pindai QR di kanan' : (x.status === 'DISETUJUI' || x.status === 'ARSIP' ? '' : ' · status ' + String(x.status || '').toLowerCase() + ', belum disetujui (tanpa QR verifikasi)'))
    };
    return { item: hasil, nilai: nilai, lampiran: lampiran, verUrl: verUrl };
  },

  /* ---------------- Excel ---------------- */
  _baris: function (xml) {
    // pecah sheetData per <row>: { r: [awal, akhir] } agar ubahan per baris tidak memindai 1,7 MB berulang
    var idx = {}, re = /<row r="(\d+)"[^>]*?(?:\/>|>[\s\S]*?<\/row>)/g, m;
    while ((m = re.exec(xml))) idx[m[1]] = [m.index, m.index + m[0].length];
    return idx;
  },
  _kolom: function (ref) { var c = ref.replace(/\d+/g, ''), n = 0; for (var i = 0; i < c.length; i++) n = n * 26 + c.charCodeAt(i) - 64; return n; },
  _selTeks: function (row, ref, teks) {
    var self = this, re = new RegExp('<c r="' + ref + '"([^>]*?)(?:\\/>|>[\\s\\S]*?<\\/c>)'), m = re.exec(row);
    var s = m ? (/ s="\d+"/.exec(m[1]) || [''])[0] : '';
    var sel = '<c r="' + ref + '"' + s + ' t="inlineStr"><is><t xml:space="preserve">' + this._esc(teks) + '</t></is></c>';
    if (m) return row.slice(0, m.index) + sel + row.slice(m.index + m[0].length);
    if (/\/>$/.test(row)) return row.slice(0, -2) + '>' + sel + '</row>';
    var col = this._kolom(ref), cs = /<c r="([A-Z]+)\d+"/g, mm, pos = row.lastIndexOf('</row>');
    while ((mm = cs.exec(row))) if (self._kolom(mm[1]) > col) { pos = mm.index; break; }
    return row.slice(0, pos) + sel + row.slice(pos);
  },
  _selCentang: function (row, ref) {
    return row.replace(new RegExp('(<c r="' + ref + '"[^>]*? t="b"[^>]*>)<v>0<\\/v>'), '$1<v>1</v>');
  },
  isi: function (xml, d, peta) {
    var self = this, M = this.model(d, peta), idx = this._baris(xml), ubah = {};
    var row = function (r) { if (!(r in ubah)) ubah[r] = idx[r] ? xml.slice(idx[r][0], idx[r][1]) : null; return ubah[r]; };
    Object.keys(M.item).forEach(function (kode) {
      var h = M.item[kode], e = h.e, r = e.r, s = row(r); if (s == null) return;
      if (h.pilih >= 0) s = self._selCentang(s, e.kotak[h.pilih][0] + r);
      if (h.x) h.x.sel.forEach(function (z) { s = self._selTeks(s, z[0] + r, z[1]); });                     // v2.13
      if (h.nilai && e.nilai) s = self._selTeks(s, (h.x && h.x.kru ? 'AQ' : e.nilai[0]) + r, (e.nilai[1] ? e.nilai[1].trim() + ' ' : '') + h.nilai);
      if (h.catatan && e.catatan) s = self._selTeks(s, e.catatan[0] + r, (e.catatan[1] ? e.catatan[1].trim() + ' ' : '') + h.catatan);
      ubah[r] = s;
    });
    var urut = Object.keys(ubah).filter(function (r) { return ubah[r] != null; }).map(Number).sort(function (a, b) { return a - b; });
    var out = [], pos = 0;
    urut.forEach(function (r) { var j = idx[r]; out.push(xml.slice(pos, j[0]), ubah[r]); pos = j[1]; });
    out.push(xml.slice(pos));
    xml = out.join('');
    return xml.replace(/\{\{([a-z_]+)\}\}/g, function (m, k) { return self._esc(k in M.nilai ? M.nilai[k] : ''); });
  },
  buat: function (d, aset) {
    var self = this, S = SpmDocx, M0 = this.model(d, aset.peta.peta_vote);
    return S.unzip(aset.xlsx).then(function (f) {
      var dec = new TextDecoder(), enc = new TextEncoder();
      f['xl/worksheets/sheet1.xml'] = enc.encode(self.isi(dec.decode(f['xl/worksheets/sheet1.xml']), d, aset.peta.peta_vote));
      if (M0.verUrl && typeof QR !== 'undefined') f['xl/media/qr-fiq.png'] = QR.png(M0.verUrl, 220).data;
      var urut = ['[Content_Types].xml'].concat(Object.keys(f).filter(function (n) { return n !== '[Content_Types].xml'; }));
      return S.zip(urut.map(function (n) { return { nama: n, data: f[n] }; }));
    }).then(function (blob) { return new Blob([blob], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }); });
  },

  /* ---------------- PDF ---------------- */
  buatPdf: function (d, aset, logo) {
    var self = this, P = aset.peta, F = FormPdf, M = this.model(d, P.peta_vote), K = P.pdf.hal.map(function (h) { return F.kanvas(h.mb[3]); });
    // kotak centang sel Excel: digambar semua (tampil sebagai kotak di Excel), yang dipilih dicentang
    Object.keys(P.kotak).forEach(function (ref) { var r = P.kotak[ref]; K[r[0]].kotak(r[1], r[2], r[3] - r[1], r[4] - r[2], { tebal: 0.35 }); });
    var lamp = [];
    Object.keys(M.item).forEach(function (kode) {
      var h = M.item[kode], e = h.e, i = h.i || {};
      if (h.x && h.x.ring) { if (e.catatan) h.catatan = [h.x.ring, h.catatan].filter(Boolean).join('; '); else h.nilai = [h.nilai, h.x.ring].filter(Boolean).join(' — '); }   // v2.13
      if (h.x && h.x.kru) lamp.push((i.no ? i.no + ' ' : '') + (i.u || kode) + ' — ' + h.x.sel.map(function (z) { var n = self.KOLOM_KRU.indexOf(z[0]); return (n >= 0 ? (VoteXlsx.JABATAN[n] || z[0]) : z[0] === 'AM' ? 'Dikeluarkan oleh' : 'Tanggal') + ': ' + z[1]; }).join(' · '));
      if (h.pilih >= 0) { var rc = P.kotak[e.kotak[h.pilih][0] + e.r]; if (rc) K[rc[0]].centang(rc.slice(1), 0.8); }
      [['nilai', h.nilai], ['catatan', h.catatan]].forEach(function (p) {
        if (!p[1] || !e[p[0]]) return;
        var t = F.satu(P.token, 'lb:' + e[p[0]][0] + e.r); if (!t) return;
        var uk = t.sz || 4.9, w = t.box ? Math.max(t.box[0], 60) : 150, hh = t.box ? t.box[1] : uk * 1.4, teks = String(p[1]);
        var muat = Math.max(1, Math.floor((hh - 0.6) / (uk * 1.12)));
        var baris = F.bungkus(teks, w, uk);
        if (baris.length > muat) {
          lamp.push((i.no ? i.no + ' ' : '') + (i.u || kode) + ': ' + teks);
          var pendek = teks, akhir = ' (lihat lampiran)';
          while (pendek.length > 8 && F.bungkus(pendek + '…' + akhir, w, uk).length > muat) pendek = pendek.slice(0, Math.floor(pendek.length * 0.9)).replace(/\s+\S*$/, '');
          teks = pendek + '…' + akhir;
        }
        K[t.p].kotakTeks(t.x, t.y0 - (Math.min(muat, F.bungkus(teks, w, uk).length) - 1) * uk * 0.56, w, hh, teks, uk, { jarak: uk * 1.12 });
      });
    });
    // pengesahan
    F.tiap(P.token, function (nama, t) {
      if (!(nama in M.nilai)) return;
      var v = M.nilai[nama]; if (!v) return;
      var uk = t.sz || 4.9;
      if (nama === 'kesimpulan') {
        var bb = F.bungkus(v, 520, uk), sisa = bb.slice(2);
        K[t.p].kotakTeks(t.x, t.y0 - (bb.length > 1 ? uk * 0.56 : 0), 520, uk * 2.4, v, uk, { jarak: uk * 1.12 });
        if (sisa.length) lamp.unshift('Kesimpulan (lanjutan): ' + sisa.join(' '));
      } else K[t.p].teks(t.x, t.y0, v, uk, { tebal: /^nama_/.test(nama) });
    });
    if (M.verUrl) {
      var q = P.peta_vote.pengesahan.qr, tv = F.satu(P.token, 'tempat_tanggal') || F.satu(P.token, 'verifikasi_teks');
      if (tv) { var akhirP = P.pdf.hal.length - 1, ar = P.area[akhirP]; K[tv.p].qr(ar[2] - 64, tv.y0 - 4, 60, M.verUrl); }
    }
    // lampiran catatan panjang: halaman kosong tambahan (lembar formulir tidak punya ruang kosong)
    var tambahan = [];
    if (lamp.length) {
      var h0 = P.pdf.hal[0].mb, W = h0[2], H = h0[3], kv = null, y = 0, mulai = function () { kv = F.kanvas(H); tambahan.push({ kanvas: kv, dasar: null }); kv.teks(40, 36, 'LAMPIRAN CATATAN PEMERIKSAAN VOTE', 10, { tebal: true }); kv.teks(40, 50, 'Nomor inspeksi FleetIQ: ' + ((d.inspeksi || {}).inspeksi_id || '') + ' · ' + ((d.kapal || {}).nama_kapal || ''), 7.5); y = 68; };
      mulai();
      lamp.forEach(function (l) {
        F.bungkus('• ' + l, W - 80, 7.5).forEach(function (b, n) { if (y > H - 40) mulai(); kv.teks(n ? 48 : 40, y, b, 7.5); y += 9.5; });
        y += 2;
      });
    }
    return F.logoJpeg(logo).then(function (lg) { return F.tulis(aset.pdf, P.pdf, K, tambahan, lg, null); });
  },

  ambilTemplat: function () {
    var v = typeof VERSI !== 'undefined' ? VERSI : '2.13.0';
    return Promise.all([fetch('./templat/' + this.NAMA + '.xlsx?v=' + v, { cache: 'no-cache' }), fetch('./templat/' + this.NAMA + '.json?v=' + v, { cache: 'no-cache' })]).then(function (r) {
      if (!r[0].ok || !r[1].ok) throw new Error('Template formulir VOTE tidak ditemukan.');
      return Promise.all([r[0].arrayBuffer(), r[1].json()]);
    }).then(function (h) { return { xlsx: h[0], peta: h[1] }; });
  }
};
if (typeof module !== 'undefined') module.exports = VoteXlsx;
