/* FLEETIQ — ekspor hasil Pemeriksaan SPM ke formulir resmi NR-301.00.02 (Word .docx).
 * Template: ./templat/checklist-spm-nr301.docx (tata letak asli, placeholder):
 *   - kotak centang  : bentuk tersembunyi ber-alt-text  fiq:cb:<kode_item>#<indeks opsi>  → ditampilkan bila opsi itu dipilih
 *   - isian sebaris  : {{v:<kode_item>}}           → nilai angka/teks/tanggal butir
 *   - kolom catatan  : {{catatan:<kode header>}}   → isian "sebutkan/jelaskan", N/A, catatan butir dan temuan pada sub-bagian itu
 *   - identitas      : {{nama_kapal}}, {{tanggal}}, {{pemeriksa}}, … (lihat SpmDocx.nilaiUmum)
 * Tanpa pustaka luar: unzip/zip sendiri, deflate memakai CompressionStream/DecompressionStream bawaan peramban. */
'use strict';

var SpmDocx = {
  TEMPLAT: './templat/checklist-spm-nr301.docx?v=' + (typeof VERSI !== 'undefined' ? VERSI : '2.11.0'),
  VERSI_TEMPLAT: ['2027.1'],                              // versi template SPM yang punya pemetaan ke formulir
  cocok: function (x) { return x && x.jenis_inspeksi === 'SPM' && this.VERSI_TEMPLAT.indexOf(String(x.versi_template)) >= 0; },

  /* ---------------- ZIP ---------------- */
  _aliran: function (data, Kelas, mode) {
    var s = new Blob([data]).stream().pipeThrough(new Kelas(mode));
    return new Response(s).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  },
  unzip: function (buf) {
    var u8 = new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), dec = new TextDecoder(), self = this;
    var e = u8.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) return Promise.reject(new Error('Template Word rusak (ZIP tidak dikenali).'));
    var n = dv.getUint16(e + 10, true), p = dv.getUint32(e + 16, true), daftar = [];
    for (var i = 0; i < n; i++) {
      var metode = dv.getUint16(p + 10, true), uk = dv.getUint32(p + 20, true), ln = dv.getUint16(p + 28, true), lx = dv.getUint16(p + 30, true), lk = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      var nama = dec.decode(u8.subarray(p + 46, p + 46 + ln));
      var awal = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
      daftar.push({ nama: nama, metode: metode, data: u8.subarray(awal, awal + uk) });
      p += 46 + ln + lx + lk;
    }
    var out = {};
    return Promise.all(daftar.filter(function (f) { return !/\/$/.test(f.nama); }).map(function (f) {
      var jadi = f.metode === 0 ? Promise.resolve(f.data) : f.metode === 8 ? self._aliran(f.data, DecompressionStream, 'deflate-raw') : Promise.reject(new Error('Metode kompresi tidak didukung: ' + f.metode));
      return jadi.then(function (d) { out[f.nama] = d; });
    })).then(function () { return out; });
  },
  zip: function (berkas) {
    var self = this, enc = new TextEncoder(), bisa = typeof CompressionStream !== 'undefined';
    return Promise.all(berkas.map(function (f) {
      var data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
      var kompres = bisa && data.length > 256 && !/\.(png|jpe?g|gif)$/i.test(f.nama);
      return (kompres ? self._aliran(data, CompressionStream, 'deflate-raw') : Promise.resolve(data)).then(function (z) { return { nama: enc.encode(f.nama), asli: data, z: z, m: kompres ? 8 : 0 }; });
    })).then(function (fs) {
      var lokal = [], pusat = [], off = 0, d = new Date();
      var waktu = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), tanggal = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
      fs.forEach(function (f) {
        var crc = Zip.crc32(f.asli), h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46));
        h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, f.m, true); h.setUint16(10, waktu, true); h.setUint16(12, tanggal, true);
        h.setUint32(14, crc, true); h.setUint32(18, f.z.length, true); h.setUint32(22, f.asli.length, true); h.setUint16(26, f.nama.length, true);
        lokal.push(new Uint8Array(h.buffer), f.nama, f.z);
        c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, f.m, true); c.setUint16(12, waktu, true); c.setUint16(14, tanggal, true);
        c.setUint32(16, crc, true); c.setUint32(20, f.z.length, true); c.setUint32(24, f.asli.length, true); c.setUint16(28, f.nama.length, true); c.setUint32(42, off, true);
        pusat.push(new Uint8Array(c.buffer), f.nama);
        off += 30 + f.nama.length + f.z.length;
      });
      var uk = pusat.reduce(function (n, x) { return n + x.length; }, 0), e = new DataView(new ArrayBuffer(22));
      e.setUint32(0, 0x06054b50, true); e.setUint16(8, fs.length, true); e.setUint16(10, fs.length, true); e.setUint32(12, uk, true); e.setUint32(16, off, true);
      return new Blob(lokal.concat(pusat, [new Uint8Array(e.buffer)]), { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    });
  },

  /* ---------------- data → nilai ---------------- */
  _norm: function (s) { return String(s == null ? '' : s).trim().replace(/\s*:\s*$/, '').toLowerCase(); },
  _opsi: function (i) {
    if (i.o) return String(i.o).split(/\s*[|;,\/]\s*/).filter(Boolean);
    return ((typeof REF_JAWAB !== 'undefined' && REF_JAWAB[i.t]) || {}).opsi || [];
  },
  /** indeks opsi yang dipilih pada butir (−1 bila belum/NA/NV). */
  indeksPilihan: function (i) {
    if (!i.a || i.c === 'NA' || i.c === 'NV') return -1;
    var a = this._norm(i.a);
    return this._opsi(i).map(this._norm).indexOf(a);
  },
  _tglPanjang: function (s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); if (!m) return s || '';
    var b = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    return (+m[3]) + ' ' + b[+m[2] - 1] + ' ' + m[1];
  },
  _hari: function (s) {
    var m = /^(\d{4}-\d{2}-\d{2})/.exec(String(s || '')); if (!m) return '';
    return ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'][new Date(m[1] + 'T00:00:00Z').getUTCDay()];
  },
  _jam: function (s) { var m = /[ T](\d{2}):(\d{2})/.exec(String(s || '')); return m ? m[1] + '.' + m[2] + ' WIT' : ''; },
  _angka: function (v, sat) { return v === '' || v == null ? '' : String(v).replace('.', ',') + (sat ? ' ' + sat : ''); },

  nilaiUmum: function (d) {
    var x = d.inspeksi, k = d.kapal || {}, self = this, ver = d.verifikasi;
    var nama = k.nama_kapal || '', pendek = nama.replace(/^KMP\.?\s*/i, '');
    var temuanBebas = (d.temuan || []).filter(function (t) { return !t.kode_item; });
    var kes = [];
    if (x.skor_kepatuhan !== '' && x.skor_kepatuhan != null) kes.push('Skor kepatuhan SPM: ' + x.skor_kepatuhan + '% (memenuhi ' + (x.jumlah_ok || 0) + ', tidak memenuhi ' + (x.jumlah_nok || 0) + ', N/A ' + (x.jumlah_na || 0) + ', N/V ' + (x.jumlah_nv || 0) + ' dari ' + (x.jumlah_item || 0) + ' butir dinilai).');
    if ((d.temuan || []).length) kes.push('Jumlah temuan: ' + d.temuan.length + '.');
    temuanBebas.forEach(function (t, n) { kes.push('Temuan di luar checklist ' + (n + 1) + ': ' + t.uraian + (t.klasifikasi ? ' [' + self._klas(t.klasifikasi) + ']' : '')); });
    if (x.catatan_umum) kes.push('Catatan umum: ' + String(x.catatan_umum).replace(/\[Dikembalikan[^\n]*\n?/g, '').trim());
    if (x.rekomendasi) kes.push('Rekomendasi: ' + x.rekomendasi);
    return {
      hari: this._hari(x.tgl_mulai), tanggal: this._tglPanjang(x.tgl_mulai) + (x.tgl_selesai && x.tgl_selesai !== x.tgl_mulai ? ' s.d. ' + this._tglPanjang(x.tgl_selesai) : ''),
      jam_mulai: this._jam(x.dibuat_pada), nama_kapal: nama, nama_kapal_pendek: pendek, tempat: x.lokasi || '',
      nama_call_sign: nama + (k.call_sign ? ' / ' + k.call_sign : ''), tipe_kapal: k.jenis_kapal || '', lintas: k.lintas || '', jarak_lintas: this._angka(k.jarak_lintas_nm, 'NM'),
      tahun_pembangunan: k.tahun_pembangunan || '', galangan: k.galangan || '', material_lambung: k.material_lambung || '', klasifikasi: k.badan_klas || '',
      docking_terakhir: this._tglPanjang(k.tgl_docking_terakhir), docking_berikut: this._tglPanjang(k.tgl_docking_berikut),
      loa: this._angka(k.loa_m, 'm'), lbp: this._angka(k.lbp_m, 'm'), lebar: this._angka(k.lebar_m, 'm'), tinggi_d: this._angka(k.tinggi_d_m, 'm'), sarat: this._angka(k.sarat_m, 'm'),
      gt: this._angka(k.gt, 'GT'), kapasitas_penumpang: this._angka(k.kapasitas_penumpang_skkp, 'orang'), kapasitas_kendaraan: this._angka(k.kapasitas_kendaraan, 'unit'), jumlah_awak: this._angka(k.jumlah_awak_sijil, 'orang'),
      pemeriksa: x.pelaksana_nama || '', pemeriksa_jabatan: d.pelaksana_jabatan || 'Pemeriksa', nakhoda: x.nakhoda || d.diketahui_nama || '',
      mengetahui: d.disetujui_nama || '', mengetahui_tanggal: x.disetujui_pada ? 'Disetujui ' + this._tglPanjang(x.disetujui_pada) : 'Belum disetujui',
      kesimpulan: kes.join('\n') || '–',
      verifikasi_teks: 'Nomor inspeksi FleetIQ: ' + x.inspeksi_id + (ver ? ' · verifikasi keaslian: ' + ver.url : (x.status === 'DISETUJUI' || x.status === 'ARSIP' ? '' : ' · status ' + String(x.status || '').toLowerCase() + ', belum disetujui (tanpa QR verifikasi)'))
    };
  },
  _klas: function (k) { return (typeof LABEL !== 'undefined' && LABEL.klasifikasi && LABEL.klasifikasi[k]) || k; },

  /* ---------------- isi document.xml ---------------- */
  _esc: function (v) {
    return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  },
  /** teks multi-baris → isi <w:t> (baris baru = <w:br/>) */
  _teks: function (v) { return this._esc(v).split(/\r?\n/).join('</w:t><w:br/><w:t xml:space="preserve">'); },

  /** Model isian formulir yang sama untuk Word dan PDF.
   *  adaKotak(kode, idx) / adaIsian(kode): apakah formulir punya kotak/isian sebaris untuk butir itu (bila tidak, jawaban ditulis di kolom catatan). */
  model: function (d, adaKotak, adaIsian) {
    var self = this, items = d.items || [], per = {}, temuanItem = {}, kepala = {}, lampiran = [];
    items.forEach(function (i) { per[i.k] = i; if (i.t === 'HEADER') kepala[i.k] = i; });
    (d.temuan || []).forEach(function (t) { if (t.kode_item) (temuanItem[t.kode_item] = temuanItem[t.kode_item] || []).push(t); });
    var LBL = { EKSPRES: 'ekspres', REGULER: 'reguler' };
    var pilih = function (k) { var i = per[k]; return i && !i.tb ? self.indeksPilihan(i) : -1; };
    var nilaiButir = function (i) {
      if (!i || i.tb) return '';
      if (i.c === 'NA') return 'N/A';
      if (i.c === 'NV') return 'N/V';
      var sat = i.t !== 'ANGKA' ? '' : /\(knot/i.test(i.u) ? 'knot' : /\(unit/i.test(i.u) ? 'unit' : /\(m²\)/.test(i.u) ? 'm²' : /RPM/.test(i.u) ? 'rpm' : '';
      var v = i.v !== '' && i.v != null ? (i.t === 'TANGGAL' ? self._tglPanjang(i.v) : self._angka(i.v, sat)) : '';
      return [v, i.tx, !v && !i.tx ? i.a : ''].filter(Boolean).join(' · ');
    };
    var catatanH = function (hk) {
      var out = [], tb = {}, nyata = 0;
      items.forEach(function (i) {
        if (i.t === 'HEADER' || String(i.k).indexOf(hk + '-') !== 0) return;
        nyata++;
        if (i.tb) { tb[i.ly || 'lain'] = (tb[i.ly || 'lain'] || 0) + 1; return; }
        var label = (String(i.no || '').split(' ').slice(1).join(' ') || i.no || '') + ' ' + i.u, bag = [];
        var idx = self.indeksPilihan(i), punyaKotak = idx >= 0 && adaKotak(i.k, idx);
        if (i.c === 'NA') bag.push('N/A' + (i.n ? ' (' + i.n + ')' : ''));
        else if (i.c === 'NV') bag.push('tidak dapat diverifikasi' + (i.n ? ' (' + i.n + ')' : ''));
        else {
          if (i.a && !punyaKotak) bag.push(String(i.a).replace(/\s*:\s*$/, ''));
          if (!adaIsian(i.k)) { if (i.v !== '' && i.v != null) bag.push(i.t === 'TANGGAL' ? self._tglPanjang(i.v) : self._angka(i.v)); if (i.tx) bag.push(i.tx); }
          else if (i.tx && i.a) bag.push(i.tx);
          if (i.n) bag.push(i.n);
        }
        (temuanItem[i.k] || []).forEach(function (t) {
          var u = String(t.uraian || ''), baku = /^tidak memenuhi\s*:/i.test(u);
          bag.push('temuan ' + self._klas(t.klasifikasi) + (baku ? '' : ': ' + u) + (t.batas_waktu ? ', batas ' + self._tglPanjang(t.batas_waktu) : ''));
        });
        if (bag.length) out.push(label.trim() + ': ' + bag.join('; '));
      });
      var jenis = Object.keys(tb);
      if (jenis.length) {
        var semua = jenis.reduce(function (n, k) { return n + tb[k]; }, 0) === nyata;
        out.unshift((semua ? 'Tidak berlaku' : 'Butir kapal ' + jenis.map(function (k) { return LBL[k] || k; }).join('/') + ' tidak berlaku') + ': kapal tidak melayani kelas ' +
          jenis.map(function (k) { return LBL[k] || k; }).join('/') + ' (jenis pelayanan ' + String(((d.inspeksi || {}).layanan || '')).toLowerCase().replace('_', ' & ') + ').');
      }
      return out;
    };
    /** isi kolom catatan untuk token "hk[+hk]|baris|karakter"; sisa yang tidak muat masuk Lampiran Catatan */
    var catatan = function (inner) {
      var m = /^([^|]+)\|(\d+)\|(\d+)$/.exec(inner); if (!m) return '';
      var baris = +m[2], kar = Math.max(20, +m[3]), semua = [];
      m[1].split('+').forEach(function (hk) { semua = semua.concat(catatanH(hk).map(function (l) { return { h: hk, l: l }; })); });
      var tinggi = function (l) { return Math.max(1, Math.ceil(l.length / kar)); };
      var total = semua.reduce(function (n, x) { return n + tinggi(x.l); }, 0);
      if (total <= baris) return semua.map(function (x) { return x.l; }).join('\n');
      var muat = [], pakai = 0, sisa = [];
      semua.forEach(function (x) { if (!sisa.length && pakai + tinggi(x.l) <= baris - 1) { muat.push(x.l); pakai += tinggi(x.l); } else sisa.push(x); });
      sisa.forEach(function (x) { lampiran.push(x); });
      muat.push('(' + sisa.length + ' catatan lain: lihat Lampiran Catatan di halaman akhir)');
      return muat.join('\n');
    };
    var lampiranTeks = function () {
      if (!lampiran.length) return '';
      var baris2 = ['LAMPIRAN CATATAN (lanjutan kolom catatan)'], hAkhir = '';
      lampiran.forEach(function (x) {
        if (x.h !== hAkhir) { var h = kepala[x.h] || {}; baris2.push((h.no ? h.no + ' ' : '') + (h.u || x.h)); hAkhir = x.h; }
        baris2.push('   • ' + x.l);
      });
      return baris2.join('\n');
    };
    return { pilih: pilih, isian: function (k) { return nilaiButir(per[k]); }, catatan: catatan, lampiran: lampiranTeks, umum: this.nilaiUmum(d) };
  },

  /** gambar QR inline (relasi rIdFiqQR → media/qr-fiq.png) */
  _qrRun: function (emu) {
    return '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' + emu + '" cy="' + emu + '"/><wp:docPr id="99001" name="QR verifikasi"/>' +
      '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
      '<pic:nvPicPr><pic:cNvPr id="99001" name="qr-fiq.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdFiqQR"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>' +
      '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + emu + '" cy="' + emu + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
  },
  isi: function (xml, d, qr) {
    var self = this;
    var gN = typeof Pengesahan !== 'undefined' ? Pengesahan.jab(d, 'NAKHODA', null) : null;   // v2.6: jabatan Nakhoda pengganti (bawaan "KMP. <kapal>")
    if (gN != null) xml = xml.replace('>KMP. {{nama_kapal_pendek}}</w:t>', '>' + self._teks(gN) + '</w:t>');
    var adaKotak = {}, adaIsian = {};
    xml.replace(/descr="fiq:cb:([^"#]+)#(\d+)"/g, function (m, k, n) { adaKotak[k + '#' + n] = 1; return m; });
    xml.replace(/\{\{v:([^}]+)\}\}/g, function (m, k) { adaIsian[k] = 1; return m; });
    var M = this.model(d, function (k, i) { return !!adaKotak[k + '#' + i]; }, function (k) { return !!adaIsian[k]; });

    // 1) centang: tampilkan yang dipilih, buang sisanya
    var centang = function (m, k, n) { return M.pilih(k) === +n; };
    xml = xml.replace(/<wps:wsp><wps:cNvPr [^>]*descr="fiq:cb:([^"#]+)#(\d+)"[^>]*\/>(?:(?!<\/wps:wsp>)[\s\S])*<\/wps:wsp>/g, function (m, k, n) {
      return centang(m, k, n) ? m.replace(' hidden="1"', '') : '';
    });
    xml = xml.replace(/<w:r><w:rPr><w:noProof\/><\/w:rPr><w:drawing>(?:(?!<\/w:drawing>)[\s\S])*?descr="fiq:cb:([^"#]+)#(\d+)"(?:(?!<\/w:drawing>)[\s\S])*<\/w:drawing><\/w:r>/g, function (m, k, n) {
      return centang(m, k, n) ? m.replace(' hidden="1"', '') : '';
    });
    // 2) isian sebaris
    xml = xml.replace(/\{\{v:([^}]+)\}\}/g, function (m, k) { return self._teks(M.isian(k)); });
    // 3) kolom catatan per sub-bagian: {{catatan:<header>[+<header>]|<baris>|<karakter per baris>}}
    xml = xml.replace(/\{\{catatan:([^}]+)\}\}/g, function (m, inner) { return self._teks(M.catatan(inner)); });
    xml = xml.replace('{{lampiran}}', self._teks(M.lampiran()));

    // 4) QR verifikasi (paragraf {{qr}})
    xml = xml.replace(/<w:r>(?:(?!<\/w:r>)[\s\S])*?\{\{qr\}\}<\/w:t><\/w:r>/, function () { return qr ? self._qrRun(900000) : ''; });

    // 5) identitas & pengesahan
    var u = M.umum;
    xml = xml.replace(/\{\{([a-z_]+)\}\}/g, function (m, k) { return k in u ? self._teks(u[k]) : ''; });
    return xml;
  },

  /** data laporan (inspeksi.laporan) + berkas template → Blob .docx */
  buat: function (d, templat) {
    var self = this, ver = d.verifikasi, qrPng = null, verUrl = '';
    if (ver) {
      verUrl = /^https?:/.test(ver.url) ? ver.url : (typeof location !== 'undefined' ? location.href.split('#')[0].replace(/[^/]*$/, '') : '') + String(ver.url).replace(/^\/+/, '');
      d = Object.assign({}, d, { verifikasi: { kode: ver.kode, url: verUrl } });
      if (typeof QR !== 'undefined') qrPng = QR.png(verUrl, 220).data;
    }
    return this.unzip(templat).then(function (f) {
      var dec = new TextDecoder();
      f['word/document.xml'] = self.isi(dec.decode(f['word/document.xml']), d, !!qrPng);
      if (qrPng) {
        f['word/media/qr-fiq.png'] = qrPng;
        f['word/_rels/document.xml.rels'] = dec.decode(f['word/_rels/document.xml.rels']).replace('</Relationships>', '<Relationship Id="rIdFiqQR" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/qr-fiq.png"/></Relationships>');
      }
      var core = f['docProps/core.xml'];
      if (core) f['docProps/core.xml'] = dec.decode(core).replace(/<dc:title>[\s\S]*?<\/dc:title>|<dc:title\/>/, '').replace('</cp:coreProperties>', '<dc:title>' + self._esc('Checklist Pemeriksaan SPM ' + (d.kapal.nama_kapal || '') + ' ' + (d.inspeksi.tgl_mulai || '')) + '</dc:title></cp:coreProperties>');
      return self.zip(Object.keys(f).map(function (n) { return { nama: n, data: f[n] }; }));
    });
  },

  /* ---------------- PDF: halaman formulir asli + isian ---------------- */
  PDF: 'checklist-spm-nr301',
  /** d = inspeksi.laporan, aset = { pdf, peta } dari FormPdf.ambil → Blob PDF */
  buatPdf: function (d, aset, logo) {
    var self = this, P = aset.peta, F = FormPdf, ver = d.verifikasi, verUrl = '';
    if (ver) verUrl = /^https?:/.test(ver.url) ? ver.url : (typeof location !== 'undefined' ? location.href.split('#')[0].replace(/[^/]*$/, '') : '') + String(ver.url).replace(/^\/+/, '');
    var M = this.model(d, function (k, i) { return !!P.kotak[k + '#' + i]; }, function (k) { return !!P.token['v:' + k]; });
    var K = P.pdf.hal.map(function (h) { return F.kanvas(h.mb[3]); });
    // centang
    Object.keys(P.kotak).forEach(function (kk) { var r = P.kotak[kk], p = kk.split('#'); if (M.pilih(p[0]) === +p[1]) K[r[0]].centang(r.slice(1)); });
    // token
    var u = M.umum;
    F.tiap(P.token, function (nama, t) {
      var k = K[t.p], teks = '', uk = t.sz || 9;
      if (/^v:/.test(nama)) teks = M.isian(nama.slice(2));
      else if (/^catatan:/.test(nama)) teks = M.catatan(nama.slice(8));
      else if (nama in u && ['hari', 'tanggal', 'jam_mulai'].indexOf(nama) < 0) teks = u[nama];
      if (!teks) return;
      var w = t.box ? t.box[0] : 260, h = t.box ? t.box[1] : uk * 1.2;
      if (!/^catatan:/.test(nama) && F.lebar(teks, uk) > w) { var bb = F.bungkus(teks, w, uk); if (bb.length * uk * 1.15 > h + uk * 0.6) { uk = Math.max(6, uk * 0.85); } }
      k.kotakTeks(F.kiri(t, w), t.y0, w, /^catatan:/.test(nama) ? h : Math.max(h, uk * 1.15), teks, uk, { rata: F.rata(t) });
    });
    // "Pada hari … tanggal … mulai pukul … telah dilakukan pemeriksaan fasilitas pelayanan" (formulir tanpa ruang isian: baris ditulis ulang)
    var bh = P.cari && P.cari['Pada hari'];
    if (bh) {
      var kal = 'Pada hari ' + (u.hari || '…') + ' tanggal ' + (u.tanggal || '…') + ' mulai pukul ' + (u.jam_mulai || '…') + ' telah dilakukan pemeriksaan fasilitas pelayanan';
      K[bh.p].putih(bh.x0 - 0.5, bh.y0 - 0.3, bh.x1 - bh.x0 + 1, bh.y1 - bh.y0 + 0.6).teks(bh.x0, bh.y0 + 0.4, kal, Math.min(8.5, bh.sz));
    }
    // halaman pengesahan + lampiran (halaman tambahan dengan header "Halaman : Lampiran")
    var akhir = P.pdf.hal.length - 1, ar = P.area[akhir], tambahan = [];
    var x0 = ar[0], x1 = ar[2], lebar = x1 - x0, yMax = ar[3] - 6;
    var halBaru = function () { var kv = F.kanvas(P.pdf.hal[akhir].mb[3]); tambahan.push({ kanvas: kv, dasar: akhir }); return kv; };
    var kv = K[akhir], y = ar[1] + 14;
    var paragraf = function (teks, uk, o) {
      o = o || {};
      F.bungkus(teks, lebar - (o.ind || 0), uk, o.tebal).forEach(function (b) {
        if (y + uk * 1.2 > yMax) { kv = halBaru(); y = ar[1] + 14; }
        kv.teks(x0 + (o.ind || 0), y, b, uk, o); y += uk * 1.25;
      });
    };
    paragraf('PENGESAHAN HASIL PEMERIKSAAN', 9, { tebal: true }); y += 3;
    paragraf(u.kesimpulan || '–', 8.5); y += 10;
    // tabel tanda tangan 3 kolom
    if (y + 110 > yMax) { kv = halBaru(); y = ar[1] + 14; }
    var kol = [['Pemeriksa,', u.pemeriksa, u.pemeriksa_jabatan], ['Nakhoda,', u.nakhoda, typeof Pengesahan !== 'undefined' ? Pengesahan.jab(d, 'NAKHODA', 'KMP. ' + (u.nama_kapal_pendek || '')) : 'KMP. ' + (u.nama_kapal_pendek || '')], ['Mengetahui,', u.mengetahui, u.mengetahui_tanggal]];
    var lk = Math.min(150, lebar / 3), xm = x0 + (lebar - lk * 3) / 2;
    kol.forEach(function (c, i) {
      var cx = xm + lk * i + lk / 2;
      kv.teks(cx, y, c[0], 9, { rata: 'tengah' });
      kv.teks(cx, y + 58, c[1] || '', 9, { rata: 'tengah', tebal: true });
      kv.garis(cx - lk / 2 + 8, y + 70, cx + lk / 2 - 8, y + 70, 0.5);
      kv.teks(cx, y + 73, c[2] || '', 9, { rata: 'tengah' });
    });
    y += 92;
    if (verUrl) {
      if (y + 80 > yMax) { kv = halBaru(); y = ar[1] + 14; }
      kv.qr(x1 - 70, y, 70, verUrl); y += 74;
    }
    F.bungkus(u.verifikasi_teks, lebar * 0.75, 7).forEach(function (b) { kv.teks(x1, y, b, 7, { rata: 'kanan' }); y += 8.5; });
    y += 10;
    var lamp = M.lampiran();
    if (lamp) lamp.split('\n').forEach(function (b, i) { paragraf(b.replace(/^ {3}/, ''), 7.5, { tebal: i === 0, ind: /^ {3}/.test(b) ? 10 : 0 }); });
    return F.logoJpeg(logo).then(function (lg) { return F.tulis(aset.pdf, P.pdf, K, tambahan, lg); });
  },
  /** Ekspor PDF satu inspeksi SPM. */
  eksporPdf: function (id) {
    var self = this;
    return Promise.all([Q('inspeksi.laporan', { id: id }), FormPdf.ambil(this.PDF)]).then(function (h) {
      var d = h[0].data;
      if (!self.cocok(d.inspeksi)) throw new Error('Formulir NR-301.00.02 hanya untuk inspeksi SPM template versi ' + self.VERSI_TEMPLAT.join('/') + '.');
      return self.buatPdf(d, h[1]).then(function (blob) {
        unduhBlob(blob, 'Checklist_SPM_' + String(d.kapal.nama_kapal || '').replace(/^KMP\.?\s*/i, '').replace(/[^\w\- ]+/g, '').replace(/\s+/g, '_') + '_' + d.inspeksi.tgl_mulai + '.pdf');
        API.panggil('audit.ekspor', { modul: 'INSPEKSI', format: 'PDF', ref: id, laporan: 'Formulir NR-301.00.02', baris: (d.items || []).length }, { diam: true }).catch(function () { });
        Toast.ok('Formulir Checklist Pemeriksaan SPM (PDF) diunduh.');
      });
    }).catch(function (e) { Toast.galat(e); });
  },

  _tpl: null,
  ambilTemplat: function () {
    if (this._tpl) return Promise.resolve(this._tpl);
    var self = this;
    return fetch(this.TEMPLAT, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('Template formulir SPM tidak ditemukan (' + r.status + ').'); return r.arrayBuffer(); })
      .then(function (b) { self._tpl = b; return b; });
  },
  /** Ekspor satu inspeksi SPM (dipanggil dari tombol Laporan). */
  ekspor: function (id) {
    var self = this;
    if (typeof DecompressionStream === 'undefined') { Toast.awas('Peramban ini belum mendukung ekspor formulir SPM. Gunakan Chrome, Edge, Firefox atau Safari versi terbaru.'); return Promise.resolve(); }
    return Promise.all([Q('inspeksi.laporan', { id: id }), this.ambilTemplat()]).then(function (h) {
      var d = h[0].data;
      if (!self.cocok(d.inspeksi)) throw new Error('Formulir NR-301.00.02 hanya untuk inspeksi SPM template versi ' + self.VERSI_TEMPLAT.join('/') + '. Inspeksi ini memakai versi ' + d.inspeksi.versi_template + '.');
      return self.buat(d, h[1]).then(function (blob) {
        unduhBlob(blob, 'Checklist_SPM_' + String(d.kapal.nama_kapal || '').replace(/^KMP\.?\s*/i, '').replace(/[^\w\- ]+/g, '').replace(/\s+/g, '_') + '_' + d.inspeksi.tgl_mulai + '.docx');
        API.panggil('audit.ekspor', { modul: 'INSPEKSI', format: 'DOCX', ref: id, laporan: 'Formulir NR-301.00.02', baris: (d.items || []).length }, { diam: true }).catch(function () { });
        Toast.ok('Formulir Checklist Pemeriksaan SPM diunduh.');
      });
    }).catch(function (e) { Toast.galat(e); });
  }
};
if (typeof module !== 'undefined') module.exports = SpmDocx;
