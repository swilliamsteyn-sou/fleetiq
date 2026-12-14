/* FLEETIQ v2.4 — ekspor laporan pada formulir resmi aslinya (tata letak identik dengan dokumen referensi):
 *   SPM  : Checklist Pemeriksaan SPM NR-301.00.02       → Word (.docx) + PDF
 *   KDK  : Laporan TF-101.00.03 + Checklist TF-101.00.01 → Word (.docx) + PDF
 *   VOTE : Defect Report (v2.5, defect-report.js)       → PDF + Word (.docx) + Excel (.xlsx)
 * Tanda tangan/pengesahan dan QR verifikasi selalu di bagian paling akhir. Jenis lain memakai formulir umum (cetak-umum.js). */
'use strict';

var FormulirResmi = {
  JENIS: {
    SPM: { kelas: function () { return window.SpmDocx; }, judul: 'Formulir SPM NR-301.00.02', berkas: 'Checklist_SPM', dok: 'docx', pdf: 'checklist-spm-nr301' },
    KDK: { kelas: function () { return window.KdkDocx; }, judul: 'Laporan KDK TF-101.00.03', berkas: 'Laporan_KDK', dok: 'docx', pdf: 'laporan-kdk-tf101' },
    VOTE: { kelas: function () { return window.VoteXlsx; }, judul: 'Formulir VOTE', berkas: 'Checklist_VOTE', dok: 'xlsx', pdf: 'laporan-vote' }
  },
  /** v2.5: hasil VOTE dilaporkan sebagai Defect Report (defect-report.js), bukan lembar checklist VOTE. */
  VOTE_DEFECT: true,
  /** jenis formulir resmi yang berlaku untuk inspeksi x (atau null bila tidak ada). */
  untuk: function (x) {
    var j = x && this.JENIS[x.jenis_inspeksi], K = j && j.kelas();
    if (!K) return null;
    var v = String(x.versi_template || ''), salin = Object.assign({}, x, { versi_template: v.replace(/-r\d+$/, '') });   // salinan editor (2027.1-r2) tetap memakai pemetaan versi dasarnya
    return K.cocok(salin) ? j : null;
  },
  menu: function (x, id, sebelum) {
    if (this.VOTE_DEFECT && x && x.jenis_inspeksi === 'VOTE' && window.DefectReport) return DefectReport.menu(x, id, sebelum);
    var j = this.untuk(x), self = this; if (!j) return [];
    var jalan = function (fmt) { return function () { (sebelum ? sebelum() : Promise.resolve()).then(function () { return self.ekspor(id, fmt); }).catch(Toast.galat.bind(Toast)); }; };
    return [{ t: j.judul + ' (PDF)', ikon: 'printer', fn: jalan('pdf') }, { t: j.judul + ' (.' + j.dok + ')', ikon: j.dok === 'xlsx' ? 'table' : 'file-text', fn: jalan('dok') }];
  },
  _templatDok: {},
  _ambilDok: function (j) {
    if (this._templatDok[j.pdf]) return Promise.resolve(this._templatDok[j.pdf]);
    var self = this, v = typeof VERSI !== 'undefined' ? VERSI : '2.5.0', ext = j.dok;
    var nama = j.pdf === 'checklist-spm-nr301' ? 'checklist-spm-nr301' : j.pdf;
    return Promise.all([fetch('./templat/' + nama + '.' + ext + '?v=' + v, { cache: 'no-cache' }), fetch('./templat/' + nama + '.json?v=' + v, { cache: 'no-cache' })]).then(function (r) {
      if (!r[0].ok || !r[1].ok) throw new Error('Template formulir tidak ditemukan (' + nama + '.' + ext + ').');
      return Promise.all([r[0].arrayBuffer(), r[1].json()]);
    }).then(function (h) { return (self._templatDok[j.pdf] = h); });
  },
  ekspor: function (id, fmt) {
    var self = this;
    if (typeof DecompressionStream === 'undefined' && fmt !== 'pdf') { Toast.awas('Peramban ini belum mendukung ekspor formulir. Gunakan Chrome, Edge, Firefox atau Safari versi terbaru.'); return Promise.resolve(); }
    Toast.info('Menyiapkan formulir…');
    return Q('inspeksi.laporan', { id: id }, { paksa: true }).then(function (r) {
      var d = r.data, x = d.inspeksi, j = self.untuk(x); if (!j) throw new Error('Inspeksi ini tidak memakai formulir resmi.');
      var K = j.kelas(), kapal = String(d.kapal.nama_kapal || '').replace(/^KMP\.?\s*/i, '').replace(/[^\w\- ]+/g, '').replace(/\s+/g, '_');
      var nama = j.berkas + '_' + kapal + '_' + x.tgl_mulai + '.' + (fmt === 'pdf' ? 'pdf' : j.dok);
      var jadi;
      if (fmt === 'pdf') jadi = FormPdf.ambil(j.pdf).then(function (aset) { return K.buatPdf(d, aset); });
      else if (x.jenis_inspeksi === 'SPM') jadi = K.ambilTemplat().then(function (t) { return K.buat(d, t); });
      else jadi = self._ambilDok(j).then(function (h) { var a = { peta: h[1] }; a[j.dok] = h[0]; return K.buat(d, a); });
      return jadi.then(function (blob) {
        unduhBlob(blob, nama);
        API.panggil('audit.ekspor', { modul: 'INSPEKSI', format: fmt === 'pdf' ? 'PDF' : j.dok.toUpperCase(), ref: id, laporan: j.judul, baris: (d.items || []).length }, { diam: true }).catch(function () { });
        Toast.ok(j.judul + ' (' + (fmt === 'pdf' ? 'PDF' : '.' + j.dok) + ') diunduh.');
      });
    });
  }
};
