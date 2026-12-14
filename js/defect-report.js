/* FLEETIQ v2.5 — Laporan hasil VOTE dalam bentuk DEFECT REPORT.
 * Isi: kop (logo, judul, nomor laporan, tanggal, halaman) → identitas kapal & pemeriksaan → ringkasan defect per klasifikasi →
 * daftar defect (No | Butir VOTE | Bagian/Komponen | Uraian defect | Klasifikasi | Tindakan perbaikan / rekomendasi | PIC | Target | Status) →
 * catatan & rekomendasi → foto bukti defect → pengesahan (Dibuat / Mengetahui / Disetujui) → QR verifikasi di akhir.
 * Sumber defect: temuan inspeksi VOTE ini + butir "tidak memenuhi" yang tercatat di temuan bersama (inspeksi lain), jadi tidak ada defect yang hilang
 * dan tidak ada yang dobel. Keluaran: PDF (cetak peramban), Word (.docx) — keduanya memakai mesin CetakUmum — dan Excel (.xlsx). */
'use strict';

var DefectReport = {
  URUT: { CRITICAL: 0, MAJOR: 1, MINOR: 2, OBSERVATION: 3 },
  KOLOM: [['No', 4], ['Butir VOTE', 8], ['Bagian / Komponen', 15], ['Uraian Defect', 24], ['Klasifikasi', 9], ['Tindakan Perbaikan / Rekomendasi', 18], ['PIC', 7], ['Target Selesai', 8], ['Status', 7]],
  untuk: function (x) { return !!(x && x.jenis_inspeksi === 'VOTE'); },
  menu: function (x, id, sebelum) {
    if (!this.untuk(x)) return [];
    var self = this, siap = function () { return sebelum ? sebelum() : Promise.resolve(); },
      jalan = function (fmt) { return function () { return siap().then(function () { return self.ekspor(id, fmt); }); }; },
      lihat = function (fmt) { return function () { return siap().then(function () { return self.siapkan(id, fmt); }).then(function (m) { return fmt === 'xlsx' ? { html: Ekspor.html(self.dokXlsx(m)), lanskap: true } : { html: CetakUmum.html(m), lanskap: true }; }); }; };
    return [{ k: 'dr-pdf', t: 'Defect Report VOTE (PDF)', ikon: 'printer', fn: jalan('pdf'), render: lihat('pdf'), jenisTtd: 'DEFECT', tombol: 'Cetak / simpan PDF' },
      { k: 'dr-docx', t: 'Defect Report VOTE (.docx)', ikon: 'file-text', fn: jalan('docx'), render: lihat('docx'), jenisTtd: 'DEFECT', ket: 'Pratinjau menampilkan tata letak cetak. Berkas Word berisi isi dan tanda tangan yang sama.' },
      { k: 'dr-xlsx', t: 'Defect Report VOTE (.xlsx)', ikon: 'table', fn: jalan('xlsx'), render: lihat('xlsx'), jenisTtd: '', ket: 'Excel berisi lembar Ringkasan dan Daftar Defect (tanpa blok tanda tangan).' }];
  },
  _tgl: function (s) { return typeof Formulir !== 'undefined' ? Formulir.tglPanjang(s) : String(s || ''); },
  _lbl: function (grup, v) { return (typeof LABEL !== 'undefined' && LABEL[grup] && LABEL[grup][v]) || v || ''; },

  /** Daftar defect (urut klasifikasi): temuan inspeksi ini + butir NOK tanpa temuan sendiri (sudah tercatat di temuan bersama). */
  defect: function (d) {
    var self = this, per = {}, punya = {}, rows = [];
    (d.items || []).forEach(function (i) { per[i.k] = i; });
    (d.temuan || []).forEach(function (t) {
      var i = t.kode_item && per[t.kode_item]; if (t.kode_item) punya[t.kode_item] = 1;
      rows.push({ k: t.kode_item || '', butir: i ? i.no || '' : '', komp: [String(i ? i.nb || i.b || '' : '').replace(/^[A-Z]\.\d*\.?\s*/, ''), t.komponen].filter(Boolean).filter(function (v, n, a) { return a.indexOf(v) === n; }).join(' – ') || '–',
        uraian: [t.uraian, t.penyebab ? 'Penyebab: ' + t.penyebab : ''].filter(Boolean).join('. '), klas: t.klasifikasi || '', tindakan: t.tindakan_perbaikan || t.rekomendasi || '',
        pic: t.pic || '', target: t.batas_waktu || '', status: t.status || '', id: t.temuan_id || '', lampiran: i ? i.lampiran || [] : [] });
    });
    (d.items || []).forEach(function (i) {
      if (i.tb || i.c !== 'NOK' || punya[i.k]) return;
      rows.push({ k: i.k, butir: i.no || '', komp: String(i.nb || i.b || '').replace(/^[A-Z]\.\d*\.?\s*/, '') || '–', uraian: i.u + (i.n ? ': ' + i.n : '') + (i.a ? ' (jawaban: ' + [i.a, i.v, i.tx].filter(Boolean).join(' · ') + ')' : ''),
        klas: i.kl || '', tindakan: '', pic: '', target: '', status: 'TERCATAT', id: '', lampiran: i.lampiran || [] });
    });
    rows.sort(function (a, b) { return ((self.URUT[a.klas] == null ? 9 : self.URUT[a.klas]) - (self.URUT[b.klas] == null ? 9 : self.URUT[b.klas])) || String(a.butir).localeCompare(String(b.butir), 'id', { numeric: true }); });
    rows.forEach(function (r, n) { r.no = n + 1; });
    return rows;
  },

  /** Model cetak yang dipahami CetakUmum.pdf/docx (bagian checklist diganti tabel khusus). gambar: { berkas_id: dataURL } */
  model: function (d, gambar) {
    var self = this, x = d.inspeksi || {}, k = d.kapal || {}, f0 = d.formulir || {}, rows = this.defect(d), lampiran = [], noL = 0;
    rows.forEach(function (r) {
      r.lamp = (r.lampiran || []).map(function (b) { noL++; lampiran.push({ no: noL, item: (r.butir ? r.butir + ' ' : '') + r.uraian, nama: b.nama, mime: b.mime, id: b.id, data: (gambar || {})[b.id] || '' }); return noL; });
    });
    var n = { CRITICAL: 0, MAJOR: 0, MINOR: 0, OBSERVATION: 0 }; rows.forEach(function (r) { if (n[r.klas] != null) n[r.klas]++; });
    var terbuka = rows.filter(function (r) { return ['CLOSED', 'DITUTUP', 'BATAL', 'SELESAI'].indexOf(r.status) < 0; }).length;
    var tglLap = x.tgl_selesai || x.tgl_mulai;
    var f = Object.assign({}, f0, { judul: 'DEFECT REPORT', sub_judul: 'Hasil Vessel Operational Transformation Evaluation (VOTE)', tata_letak: 'DEFECT',
      kop_baris: [['No. Laporan', 'DR/' + (x.inspeksi_id || '')], ['Tanggal', this._tgl(tglLap)], ['Kapal', k.nama_kapal || ''], ['Halaman', null]],
      penanda_tangan: [{ peran: 'PEMERIKSA', label: 'Dibuat oleh', jabatan: 'Pemeriksa' }, { peran: 'NAKHODA', label: 'Mengetahui', jabatan: 'Nakhoda' }, { peran: 'PENYETUJU', label: 'Disetujui oleh', jabatan: 'Marine Superintendent' }] });
    var op = Object.assign({ qr: 'YA', bukti: 'YA', kolom_na: 'YA', kertas: 'A4' }, f0.opsi || {}, { orientasi: 'LANSKAP' });
    var ttd = f.penanda_tangan.map(function (t, i) { var a = Formulir.namaTtd(t, d, i); return { peran: t.peran, label: t.label, nama: a.nama || '', jabatan: a.jabatan || '', tgl: a.tgl || '' }; });
    var verUrl = d.verifikasi ? (/^https?:/.test(d.verifikasi.url) ? d.verifikasi.url : (typeof location !== 'undefined' ? location.href.split('#')[0].replace(/[^/]*$/, '') : '') + String(d.verifikasi.url).replace(/^\/+/, '')) : '';
    var baris = rows.map(function (r) {
      return [String(r.no), r.butir, r.komp, r.uraian + (r.lamp.length ? ' (Lamp. ' + r.lamp.join(', ') + ')' : ''), self._lbl('klasifikasi', r.klas) || '–', r.tindakan || '–', r.pic || '–', r.target ? self._tgl(r.target) : '–',
        r.status === 'TERCATAT' ? 'Tercatat (temuan bersama)' : self._lbl('temuan', r.status)];
    });
    return { f: f, op: op, x: x, k: k, d: Object.assign({}, d, { temuan: [] }), bagian: [], lampiran: lampiran, ttd: ttd, defect: rows,
      qr: op.qr !== 'TIDAK' && verUrl ? { url: verUrl, kode: d.verifikasi.kode } : null,
      identitas: [['Nama Kapal', k.nama_kapal || ''], ['Cabang / Wilayah', [k.cabang, k.wilayah].filter(function (v, i, a) { return v && a.indexOf(v) === i; }).join(' / ') || '–'], ['Lintasan', k.lintas || '–'], ['Nomor Inspeksi VOTE', x.inspeksi_id || ''],
        ['Tanggal Pemeriksaan', this._tgl(x.tgl_mulai) + (x.tgl_selesai && x.tgl_selesai !== x.tgl_mulai ? ' s.d. ' + this._tgl(x.tgl_selesai) : '')], ['Lokasi', x.lokasi || '–'],
        ['Pemeriksa', (x.pelaksana_nama || '') + (d.pelaksana_jabatan ? ' (' + d.pelaksana_jabatan + ')' : '')], ['Nakhoda', x.nakhoda || d.diketahui_nama || '–'], ['KKM', x.kkm || '–']],
      ringkasan: [['Jumlah defect', rows.length], ['Critical', n.CRITICAL], ['Major', n.MAJOR], ['Minor', n.MINOR], ['Observation', n.OBSERVATION], ['Masih terbuka', terbuka],
        ['Skor VOTE', x.skor_kepatuhan === '' || x.skor_kepatuhan == null ? '–' : x.skor_kepatuhan + '%'], ['Butir memenuhi / tidak memenuhi', (x.jumlah_ok || 0) + ' / ' + (x.jumlah_nok || 0)]],
      judulRingkasan: 'Ringkasan defect',
      khusus: [{ judul: 'Daftar defect', kolom: this.KOLOM, baris: baris, kosong: 'Tidak ada defect: semua butir VOTE yang diperiksa memenuhi.' }],
      nama: 'Defect_Report_' + String(k.nama_kapal || '').replace(/^KMP\.?\s*/i, '').replace(/\s+/g, '_') + '_' + (x.tgl_mulai || '') };
  },

  /** Dokumen untuk Ekspor.xlsx (lembar Ringkasan + Daftar Defect). */
  dokXlsx: function (m) {
    return { judul: 'Defect Report VOTE — ' + m.k.nama_kapal, nama: String(m.nama).replace(/_\d{4}-\d{2}-\d{2}$/, '') + '_' + (m.x.inspeksi_id || ''), meta: m.identitas.concat([['Nomor laporan', 'DR/' + m.x.inspeksi_id]]),
      bagian: [{ judul: 'Ringkasan defect', kv: m.ringkasan }, { judul: 'Daftar Defect', tabel: { kepala: this.KOLOM.map(function (c) { return c[0]; }), baris: m.khusus[0].baris } }] };
  },

  /** Model Defect Report satu inspeksi (penanda tangan pengganti bila jendela pratinjau aktif). */
  siapkan: function (id, fmt) {
    var self = this;
    return (window.Pratinjau ? Pratinjau.laporan(id) : Q('inspeksi.laporan', { id: id }, { paksa: true })).then(function (r) {
      var d = r.data; d.items = (d.items || []).filter(function (i) { return !i.tb; });
      if (typeof Pengesahan !== 'undefined') d = Pengesahan.olah(d);
      var foto = {}; self.defect(d).forEach(function (x) { (x.lampiran || []).forEach(function (b) { if (/^image\/(jpeg|png)/.test(b.mime || '')) foto[b.id] = 1; }); });
      var dd = Object.assign({}, d, { items: d.items.filter(function (i) { return (i.lampiran || []).some(function (b) { return foto[b.id]; }); }), formulir: Object.assign({}, d.formulir || {}, { opsi: Object.assign({}, (d.formulir || {}).opsi || {}, { bukti: 'YA' }) }) });
      return (fmt === 'xlsx' ? Promise.resolve({}) : CetakUmum.ambilGambar(dd)).then(function (gb) { return self.model(d, gb); });
    });
  },
  ekspor: function (id, fmt) {
    var self = this;
    Toast.info('Menyiapkan Defect Report…');
    return self.siapkan(id, fmt).then(function (m) {
      API.panggil('audit.ekspor', { modul: 'INSPEKSI', format: fmt.toUpperCase(), ref: id, laporan: 'Defect Report VOTE', baris: m.defect.length }, { diam: true }).catch(function () { });
      if (fmt === 'xlsx') { Ekspor.xlsx(self.dokXlsx(m)); return; }
      return fmt === 'pdf' ? CetakUmum.pdf(m) : CetakUmum.docx(m);
    });
  }
};
if (typeof module !== 'undefined') module.exports = DefectReport;
