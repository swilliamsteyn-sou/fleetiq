/* FLEETIQ v2.9.0 — Impor Berkas Massal. v2.10: tanggal terbit & berlaku s.d. data disamakan dengan tanggal dokumen (nama berkas).
 * Pilih folder di laptop → nama berkas dicocokkan otomatis dengan data FleetIQ → periksa & koreksi di tabel →
 * unggah satu per satu (berkas > 5 MB lewat jalur bertahap) dan tempel ke sertifikat/dokumen (imporBerkas.terapkan).
 *  - Sertifikat kapal : <folder induk>/<NAMA KAPAL>/<nama sertifikat bebas>.pdf  (subfolder = kapal)
 *  - Dokumen kru      : NAMA_JENIS_TANGGAL.pdf, mis. BUDI SANTOSO_COC-ANT-III_2019-05-12.pdf
 *  - Dua tanggal di nama berkas = tanggal terbit dan tanggal berlaku s.d. (mis. ERANA_SKKP_2026-04-21_2027-04-21.pdf).
 *    Satu tanggal: sertifikat kapal = tanggal berlaku s.d. (permanen = tanggal terbit); dokumen kru mengikuti jenisnya.
 *    PERMANEN di nama berkas = tanpa tanggal berlaku s.d. Tanggal yang tidak ada di nama berkas diambil dari data, atau diperkirakan dan ditandai untuk dicek.
 * Impor yang terputus bisa diulang: berkas yang sudah terunggah (nama + ukuran sama) tidak diunggah lagi. */
'use strict';
var ImporBerkas = {
  S: null,                                   // keadaan halaman (bertahan saat halaman dirender ulang)
  BULAN: { JAN: 1, JANUARI: 1, FEB: 2, FEBRUARI: 2, PEB: 2, MAR: 3, MARET: 3, MARCH: 3, APR: 4, APRIL: 4, MEI: 5, MAY: 5, JUN: 6, JUNI: 6, JUNE: 6, JUL: 7, JULI: 7, JULY: 7,
    AGU: 8, AGS: 8, AGT: 8, AGUSTUS: 8, AUG: 8, AUGUST: 8, SEP: 9, SEPT: 9, SEPTEMBER: 9, OKT: 10, OKTOBER: 10, OCT: 10, OCTOBER: 10, NOV: 11, NOVEMBER: 11, NOP: 11, DES: 12, DESEMBER: 12, DEC: 12, DECEMBER: 12 },
  MODUL: { KAPAL: 'SERTIFIKAT_KAPAL', KRU: 'SERTIFIKAT_KRU', PKL: 'PKL_KRU', BUKU: 'BUKU_PELAUT' },
  JENIS_LBL: { KAPAL: 'Sertifikat kapal', KRU: 'Sertifikat kru', PKL: 'PKL', BUKU: 'Buku pelaut' },
  /** Kata kunci nama berkas sertifikat kapal → kode katalog. Urutan penting (yang lebih khusus dulu). */
  KATA_KAPAL: [
    [/PERSETUJUAN (PENG)?OPERASI|I[JZ]IN (OPERASI|LINTAS)/, 'CRT-OPS'], [/SIUAP/, 'CRT-SIUAP'], [/\bNIB\b|IZIN BERUSAHA/, 'CRT-NIB'], [/\bSPM\b|STANDAR PELAYANAN/, 'CRT-SPM'],
    [/SKKP|PSSC|KESELAMATAN KAPAL PENUMPANG|PASSENGER SHIP SAFETY|PASSENGER SAFETY/, 'CRT-PSSC'],
    [/LAMBUNG|\bHULL\b/, 'CRT-CLH'], [/KLAS(IFIKASI)? MESIN|MACHINE(RY)?|\bMESIN\b/, 'CRT-CLM'],
    [/GARIS MUAT|LOAD ?LINE|\bLL\b/, 'CRT-LL'], [/SURAT LAUT|\bSL\b|NATIONALITY|REGISTRY|PAS (BESAR|KECIL)/, 'CRT-SLT'],
    [/SAFE ?MANN?ING|PENGAWAKAN|\bMSM\b|SUSUNAN PERWIRA/, 'CRT-MSM'], [/SURAT UKUR|TONNAGE|TONASE/, 'CRT-TON'],
    [/GROS+E|AKTA|AKTE|KEPEMILIKAN/, 'CRT-GRS'], [/IOPP|SNPP|PENCEMARAN/, 'CRT-IOPP'],
    [/\bDOC\b|DOCUMENT OF COMPLIANCE|DOKUMEN PENYESUAIAN/, 'CRT-DOC'], [/\bI?SMC\b|SAFETY MANAGEMENT|MANAJEMEN KESELAMATAN/, 'CRT-SMC'],
    [/WRECK/, 'CRT-WRC'], [/BUNKER/, 'CRT-BNK'], [/\bCLC\b|BLUE ?CARD/, 'CRT-CLC'],
    [/STASIUN RADIO|\bISR\b|RADIO/, 'CRT-RAD'], [/SANITASI|SSCEC|SSCC/, 'CRT-SAN'], [/\bP3K\b|\bPPPK\b/, 'CRT-P3K'],
    [/\bHRU\b|HYDROSTATIC|HIDROSTATIC|HIDROSTATIK/, 'CRT-HRU'], [/LIFE ?RAFT|RAKIT|\bILR\b/, 'CRT-LFR'], [/\bAPAR\b|\bPMK\b|PEMADAM|FIRE EXT/, 'CRT-FEX'],
    [/TERT?ITIP|FOULING|\bAFS\b/, 'CRT-AFS'], [/\bRPK\b|RENCANA PENGOPERASIAN/, 'CRT-RPK'], [/\bISSC\b|SHIP SECURITY/, 'CRT-ISSC'], [/\bD?MLC\b|MARITIME LABOU?R/, 'CRT-MLC']
  ],

  /* ---------------- pengurai ---------------- */
  normal: function (s) { return String(s || '').toUpperCase().replace(/(\.(PDF|JPE?G|PNG|WEBP|DOCX?|XLSX?))+$/, '').replace(/[^A-Z0-9]+/g, ' ').trim(); },
  namaKapalNormal: function (s) { return (' ' + this.normal(s) + ' ').replace(/ (KMP|KM|KMC|MV|MT|KAPAL|SERTIFIKAT) /g, ' ').replace(/ (TJG|TG) /g, ' TANJUNG ').replace(/\s+/g, ' ').trim(); },
  mirip: function (a, b) {
    a = String(a || '').replace(/\s+/g, ' '); b = String(b || '').replace(/\s+/g, ' ');
    if (!a || !b) return 0; if (a === b) return 1;
    var bg = function (s) { var m = {}; for (var i = 0; i < s.length - 1; i++) { var k = s.substr(i, 2); m[k] = (m[k] || 0) + 1; } return m; };
    var x = bg(a), y = bg(b), n = 0, tx = 0, ty = 0;
    Object.keys(x).forEach(function (k) { tx += x[k]; if (y[k]) n += Math.min(x[k], y[k]); }); Object.keys(y).forEach(function (k) { ty += y[k]; });
    return tx + ty ? 2 * n / (tx + ty) : 0;
  },
  isoValid: function (y, m, d) {
    y = +y; m = +m; d = +d; if (y < 100) y += 2000; if (!(y >= 1960 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return '';
    var t = new Date(Date.UTC(y, m - 1, d)); if (t.getUTCMonth() !== m - 1) return '';
    return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  },
  /** Semua tanggal dalam teks (urut kemunculan): 2025-05-12, 12-05-2025, 12.05.2025, 12052025, 20250512, 12 MEI 2025, 12-MEI-25, MEI 2025. */
  tanggal: function (teks) {
    var s = ' ' + String(teks || '').toUpperCase().replace(/(\.(PDF|JPE?G|PNG|WEBP|DOCX?|XLSX?))+$/, '') + ' ', out = [], self = this, m, re;
    var dorong = function (iso, i) { if (iso) out.push({ t: iso, i: i }); };
    re = /(?:^|[^0-9])((?:19|20)\d\d)[-._ ]?(0[1-9]|1[0-2])[-._ ]?(0[1-9]|[12]\d|3[01])(?![0-9])/g; while ((m = re.exec(s))) dorong(self.isoValid(m[1], m[2], m[3]), m.index);
    re = /(?:^|[^0-9])(0?[1-9]|[12]\d|3[01])[-._ ](0?[1-9]|1[0-2])[-._ ]((?:19|20)?\d\d)(?![0-9])/g; while ((m = re.exec(s))) dorong(self.isoValid(m[3], m[2], m[1]), m.index);
    re = /(?:^|[^0-9])(0[1-9]|[12]\d|3[01])(0[1-9]|1[0-2])((?:19|20)\d\d)(?![0-9])/g; while ((m = re.exec(s))) dorong(self.isoValid(m[3], m[2], m[1]), m.index);
    re = /(?:^|[^0-9A-Z])(0?[1-9]|[12]\d|3[01])[-._ ]{0,2}([A-Z]{3,9})[-._ ]{0,2}((?:19|20)?\d\d)(?![0-9])/g; while ((m = re.exec(s))) if (self.BULAN[m[2]]) dorong(self.isoValid(m[3], self.BULAN[m[2]], m[1]), m.index);
    re = /(?:TGL|TANGGAL)[-._ ]*(0[1-9]|[12]\d|3[01])(0[1-9]|1[0-2])(\d\d)(?![0-9])/g; while ((m = re.exec(s))) dorong(self.isoValid(m[3], m[2], m[1]), m.index);
    if (!out.length) { re = /(?:^|[^A-Z])([A-Z]{3,9})[-._ ]?((?:19|20)\d\d)(?![0-9])/g; while ((m = re.exec(s))) if (self.BULAN[m[1]]) dorong(self.isoValid(m[2], self.BULAN[m[1]], 1), m.index); }
    var lihat = {}; out.sort(function (a, b) { return a.i - b.i; });
    return out.map(function (x) { return x.t; }).filter(function (t) { if (lihat[t]) return false; lihat[t] = 1; return true; });
  },
  tambahBulan: function (iso, n) {
    if (!iso || !n) return ''; var p = iso.split('-').map(Number), t = new Date(Date.UTC(p[0], p[1] - 1 + n, p[2]));
    if (t.getUTCDate() !== p[2]) t = new Date(Date.UTC(p[0], p[1] + n, 0));
    t.setUTCDate(t.getUTCDate() - 1); return t.toISOString().slice(0, 10);
  },
  /** Kebalikan tambahBulan: tanggal terbit perkiraan dari tanggal berlaku s.d. */
  kurangBulan: function (iso, n) {
    if (!iso || !n) return ''; var p = iso.split('-').map(Number), t = new Date(Date.UTC(p[0], p[1] - 1 - n, p[2]));
    if (t.getUTCDate() !== p[2]) t = new Date(Date.UTC(p[0], p[1] - n, 0));
    t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0, 10);
  },
  selisih: function (a, b) { return Math.abs((Date.parse(a) - Date.parse(b)) / 864e5); },
  /** JENIS pada nama dokumen kru → { jenis: KRU|PKL|BUKU|LEWATI, kode, level, tglAkhir (tanggal di nama = tanggal berakhir) } */
  jenisKru: function (j, D) {
    var J = String(j || '').toUpperCase().replace(/[\s.]+/g, '-').replace(/-+/g, '-'), m;
    if (/^KTP|^NIK|^KK$|^IJAZAH-?(SD|SMP|SMA|SMK|S1)|^NPWP|^FOTO/.test(J)) return { jenis: 'LEWATI', alasan: 'Dokumen pribadi (' + J + ') tidak dicatat di FleetIQ.' };
    if (/^PKL|^PERJANJIAN/.test(J)) return { jenis: 'PKL' };
    if (/^(BUKU|SEAMAN|SBK)/.test(J)) return { jenis: 'BUKU' };
    if ((m = J.match(/^COC-?(.*)$/)) && !/GMDSS/.test(J)) return { jenis: 'KRU', kode: 'CC-COC', level: m[1].replace(/-?MANAJEMEN$|-?OPERASIONAL$/, '').replace(/^-/, '') };
    if (/^(COE|ENDORS|PENGUKUHAN)/.test(J)) return { jenis: 'KRU', kode: /GMDSS/.test(J) ? 'CC-GMDE' : 'CC-COE', level: (J.match(/(ANT|ATT)-?[IVX]+/) || [''])[0], tglAkhir: true };
    if (/^(MCU|MEDICAL|KESEHATAN|SKES)/.test(J)) return { jenis: 'KRU', kode: 'CC-MCU', tglAkhir: true };
    if (/ABLE.*(DECK|DEK)|^ABD$|RATING-?AB.*D/.test(J)) return { jenis: 'KRU', kode: 'CC-ABD' };
    if (/ABLE.*(ENGINE|MESIN)|^ABE$|RATING-?AB.*E/.test(J)) return { jenis: 'KRU', kode: 'CC-ABE' };
    if (/FORMING.*(DECK|DEK|NAV)|^RFPN|RATING-?(DECK|DEK)$/.test(J)) return { jenis: 'KRU', kode: 'CC-RFPN' };
    if (/FORMING.*(ENGINE|MESIN)|^RFPE|RATING-?(ENGINE|MESIN)$/.test(J)) return { jenis: 'KRU', kode: 'CC-RFPE' };
    if (/^(P?SCRB|SCRB)/.test(J)) return { jenis: 'KRU', kode: 'CC-SCRB' };
    if (/^BST/.test(J)) return { jenis: 'KRU', kode: 'CC-BST' };
    if (/^AFF/.test(J)) return { jenis: 'KRU', kode: 'CC-AFF' };
    if (/GMDSS|^GOC|^ROC/.test(J)) return { jenis: 'KRU', kode: 'CC-GMDSS' };
    var k = (D.katalog_kru || []), polos = J.replace(/-/g, ' ');
    var hit = k.filter(function (x) { return x.kode === 'CC-' + J.replace(/-/g, '') || x.kode.replace('CC-', '') === J.split('-')[0]; })[0]
      || k.filter(function (x) { return String(x.nama_file).toUpperCase().split(/\s*\/\s*/).indexOf(polos) >= 0; })[0];
    if (hit) return { jenis: 'KRU', kode: hit.kode };
    return { jenis: 'KRU', kode: '', alasan: 'Jenis "' + j + '" tidak dikenali. Pilih jenis sertifikatnya.' };
  },
  /** Semua jenis sertifikat yang disebut di nama berkas (mis. "LAMBUNG MESIN ERANA" → Klas Lambung + Klas Mesin, "SANITASI & P3K" → dua sertifikat). */
  kodeKapalSemua: function (teks, D) {
    var N = ' ' + this.normal(teks) + ' ', ada = {}, out = []; (D.katalog_kapal || []).forEach(function (k) { ada[k.kode] = k; });
    this.KATA_KAPAL.forEach(function (x) { if (x[0].test(N) && ada[x[1]] && out.indexOf(x[1]) < 0) out.push(x[1]); });
    if (!out.length) { var k = this.kodeKapal(teks, D); if (k.kode) out.push(k.kode); }
    return out;
  },
  kodeKapal: function (teks, D) {
    var N = ' ' + this.normal(teks) + ' ', ada = {}; (D.katalog_kapal || []).forEach(function (k) { ada[k.kode] = k; });
    for (var i = 0; i < this.KATA_KAPAL.length; i++) if (this.KATA_KAPAL[i][0].test(N) && ada[this.KATA_KAPAL[i][1]]) return { kode: this.KATA_KAPAL[i][1], yakin: 1 };
    var best = { kode: '', yakin: 0 }, self = this;
    (D.katalog_kapal || []).forEach(function (k) {
      if (k.singkatan && new RegExp('\\b' + String(k.singkatan).toUpperCase().replace(/[^A-Z0-9 ]/g, '') + '\\b').test(N) && String(k.singkatan).length >= 3) { if (best.yakin < .95) best = { kode: k.kode, yakin: .95 }; return; }
      var s = Math.max(self.mirip(self.normal(teks), self.normal(k.nama)), self.mirip(self.normal(teks), self.normal(k.nama_file)));
      if (s > best.yakin) best = { kode: k.kode, yakin: s };
    });
    return best.yakin >= .55 ? best : { kode: '', yakin: best.yakin };
  },
  cariKapal: function (bagian, D) {
    var best = { id: '', s: 0 }, self = this;
    bagian.forEach(function (b) {
      var nb = self.namaKapalNormal(b); if (!nb) return;
      (D.kapal || []).forEach(function (k) {
        var nk = self.namaKapalNormal(k.nama_kapal), s = nb === nk ? 1 : (' ' + nb + ' ').indexOf(' ' + nk + ' ') >= 0 ? .97 : nb.length >= 4 && nk.indexOf(nb) === 0 ? .85 : self.mirip(nb, nk);
        if (s > best.s) best = { id: k.kapal_id, s: s };
      });
    });
    return best.s >= .8 ? best : { id: '', s: best.s, saran: best.id };
  },
  cariKru: function (nama, D) {
    var n = this.normal(nama), best = { id: '', s: 0 }, self = this;
    (D.kru || []).forEach(function (k) { var s = self.mirip(n, self.normal(k.nama)); if (k.kode_pelaut && n.indexOf(k.kode_pelaut) >= 0) s = 1; if (s > best.s) best = { id: k.crew_id, s: s }; });
    return best;
  },
  namaBerkasServer: function (n) { return String(n || 'berkas').replace(/[^\w.\- ]/g, '_').slice(0, 80); },
  mimeDari: function (f) {
    if (f.type) return f.type; var e = String(f.name).split('.').pop().toLowerCase();
    return { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[e] || '';
  },

  /* ---------------- membangun baris usulan ---------------- */
  urai: function (files, tab) {
    var S = this.S, D = S.D, self = this, rows = [];
    files.forEach(function (f) {
      var path = f.webkitRelativePath || f.name, seg = path.split('/'), nama = seg.pop();
      if (/^(\.|~\$|thumbs\.db$|desktop\.ini$)/i.test(nama)) return;
      var r = { i: S.seq++, file: f, nama: nama, ukuran: f.size, folder: seg.slice(1).join(' / ') || seg.join(' / '), mime: self.mimeDari(f), mode: '', catatan: [], status: '', manual: {} };
      if (!/^(application\/pdf|image\/(jpeg|png|webp))$/.test(r.mime)) { r.jenis = tab; r.mode = 'LEWATI'; r.alasan = 'Format tidak didukung (hanya PDF, JPG, PNG, WEBP).'; rows.push(r); return; }
      if (tab === 'KAPAL') {
        var kode = self.kodeKapalSemua(nama, D);
        (kode.length ? kode : ['']).forEach(function (kd, n) {
          var x = n ? Object.assign({}, r, { i: S.seq++, catatan: [], manual: {} }) : r;
          self.uraiKapal(x, seg, nama, kd); if (kode.length > 1) x.info = 'Satu berkas untuk ' + kode.length + ' sertifikat; dipasang ke masing-masing.';
          rows.push(x);
        });
      } else { self.uraiKru(r, nama); rows.push(r); }
    });
    // berkas ganda untuk data yang sama: yang pertama dilampirkan, sisanya dilewati (bisa diubah)
    // v2.10: bila beberapa berkas mengarah ke data yang sama, yang bertanggal paling baru dipakai
    var dipakai = {}, kunciTgl = function (r) { return (r.tgl_kedaluwarsa || '') + '|' + (r.tgl_terbit || ''); };
    rows.forEach(function (r) {
      if ((r.mode !== 'LAMPIR' && !(r.mode === 'BARU' && r.ganti_lama)) || !(r.target_id || r.ganti_lama)) return;
      var key = r.target_id || r.ganti_lama, ada = dipakai[key];
      if (!ada) { dipakai[key] = r; return; }
      var kalah = kunciTgl(r) > kunciTgl(ada) ? ada : r; if (kalah === ada) dipakai[key] = r;
      kalah.mode = 'LEWATI'; kalah.cek = true; kalah.alasan = 'Data yang sama sudah mendapat berkas yang lebih baru (' + dipakai[key].nama + '). Ubah tindakan bila berkas ini yang benar.';
    });
    rows.forEach(function (r) { self.nilai(r); });
    return rows;
  },
  uraiKapal: function (r, seg, nama, kode) {
    var D = this.S.D; r.jenis = 'KAPAL';
    var kp = this.cariKapal(seg.slice(1).reverse().concat(seg.length > 1 ? [] : [seg[0] || '']).concat([nama]), D);
    r.kapal_id = kp.id; if (!kp.id && kp.saran) r.alasan = 'Kapal tidak pasti (folder "' + (seg[seg.length - 1] || '') + '"). Pilih kapalnya.';
    r.kode = kode || ''; if (!r.kode) r.alasan = 'Jenis sertifikat tidak dikenali dari nama berkas. Pilih jenisnya.';
    var t = this.tanggal(nama); r.tgl_file = t;
    r.permanen = /\bPERMANEN(T)?\b|\bSEUMUR HIDUP\b/.test(' ' + this.normal(nama) + ' ');
    this.saranTarget(r);
  },
  /** Tanggal dokumen menurut nama berkas: { A: terbit, B: berlaku s.d., perm }. */
  tglNama: function (r) {
    var t = (r.tgl_file || []).slice(0, 2), k = this.katalog(r), o = { A: '', B: '', perm: !!r.permanen };
    if (t.length === 2) { o.A = t[0] < t[1] ? t[0] : t[1]; o.B = t[0] < t[1] ? t[1] : t[0]; }
    else if (t.length === 1) {
      if (r.jenis === 'KAPAL') { if (o.perm || (k && k.perilaku === 'PERMANEN')) o.A = t[0]; else o.B = t[0]; }
      else if (r.tgl_akhir_nama) o.B = t[0]; else o.A = t[0];
    }
    if (o.perm) o.B = '';
    return o;
  },
  uraiKru: function (r, nama) {
    var D = this.S.D, base = nama.replace(/\.[^.]+$/, '').replace(/\s*\(\d+\)$/, ''), p = base.split('_').map(function (x) { return x.trim(); }).filter(Boolean);
    var tglTeks = '', jenisTeks = '', namaTeks = '';
    if (p.length >= 4 && this.tanggal(p[p.length - 1]).length && this.tanggal(p[p.length - 2]).length) { tglTeks = p[p.length - 2] + ' ' + p[p.length - 1]; jenisTeks = p[p.length - 3]; namaTeks = p.slice(0, -3).join(' '); }
    else if (p.length >= 3) { tglTeks = p[p.length - 1]; jenisTeks = p[p.length - 2]; namaTeks = p.slice(0, -2).join(' '); if (!this.tanggal(tglTeks).length) { jenisTeks = p.slice(1).join('-'); namaTeks = p[0]; tglTeks = ''; } }
    else if (p.length === 2) { namaTeks = p[0]; jenisTeks = p[1]; }
    else { namaTeks = base; r.alasan = 'Nama berkas tidak berpola NAMA_JENIS_TANGGAL.'; }
    var tt = this.tanggal(tglTeks || ''); if (!tt.length && jenisTeks) tt = this.tanggal(jenisTeks);
    var j = this.jenisKru(jenisTeks, D);
    r.jenis = j.jenis === 'LEWATI' ? 'KRU' : j.jenis; r.kode = j.kode || ''; r.level = j.level || ''; r.jenis_teks = jenisTeks; r.kru_teks = namaTeks;
    if (j.jenis === 'LEWATI') { r.mode = 'LEWATI'; r.alasan = j.alasan; }
    else if (j.alasan) r.alasan = j.alasan;
    var k = this.cariKru(namaTeks, D);
    if (k.s >= .82) r.crew_id = k.id; else if (k.s >= .6) { r.saran_kru = k.id; r.alasan = (r.alasan ? r.alasan + ' ' : '') + 'Nama "' + namaTeks + '" mirip ' + ((this.petaKru()[k.id] || {}).nama || '') + ', mohon pastikan.'; }
    else if (r.mode !== 'LEWATI') r.alasan = (r.alasan ? r.alasan + ' ' : '') + 'Kru "' + namaTeks + '" belum ada di FleetIQ. Tambahkan kru dulu atau pilih kru yang benar.';
    r.tgl_file = tt; r.tgl_akhir_nama = !!j.tglAkhir; r.permanen = /PERMANEN/.test(String(jenisTeks + ' ' + tglTeks).toUpperCase());
    if (r.mode !== 'LEWATI') this.saranTarget(r);
  },
  petaKru: function () { var S = this.S; if (!S._pk) { S._pk = {}; (S.D.kru || []).forEach(function (k) { S._pk[k.crew_id] = k; }); } return S._pk; },
  katalog: function (r) { var D = this.S.D, l = r.jenis === 'KAPAL' ? D.katalog_kapal : D.katalog_kru; return (l || []).filter(function (k) { return k.kode === r.kode; })[0] || null; },
  /** Data aktif yang cocok untuk berkas ini. */
  kandidat: function (r) {
    var D = this.S.D;
    if (r.jenis === 'KAPAL') return (D.sert_kapal || []).filter(function (s) { return s.kapal_id === r.kapal_id && s.kode_jenis === r.kode; }).map(function (s) { return { id: s.sertifikat_id, nomor: s.nomor, terbit: s.tgl_terbit, akhir: s.tgl_kedaluwarsa, berkas: s.berkas_id }; });
    if (r.jenis === 'PKL') return (D.pkl || []).filter(function (s) { return s.crew_id === r.crew_id; }).map(function (s) { return { id: s.pkl_id, nomor: s.nomor_pkl, terbit: s.tgl_mulai, akhir: s.tgl_berakhir, berkas: s.berkas_id }; });
    if (r.jenis === 'BUKU') return (D.buku || []).filter(function (s) { return s.crew_id === r.crew_id; }).map(function (s) { return { id: s.buku_id, nomor: s.nomor_buku, terbit: s.tgl_terbit, akhir: s.tgl_kedaluwarsa, berkas: s.berkas_id }; });
    var c = (D.sert_kru || []).filter(function (s) { return s.crew_id === r.crew_id && s.kode_jenis === r.kode; });
    if (r.kode === 'CC-COC' && r.level && c.length > 1) { var nl = function (v) { return String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }, lv = c.filter(function (s) { return nl(s.level) === nl(r.level); }); if (lv.length) c = lv; }
    return c.map(function (s) { return { id: s.sertifikat_id, nomor: s.nomor, terbit: s.tgl_terbit, akhir: s.tgl_kedaluwarsa, berkas: s.berkas_id, level: s.level }; });
  },
  /** Pilih tindakan otomatis dan isi tanggal dokumen.
   *  v2.10: tanggal di nama berkas = tanggal dokumen; data FleetIQ disamakan dengannya (Lampirkan + sesuaikan tanggal).
   *  Tanggal yang tidak ada di nama berkas diambil dari data bila masih cocok, selain itu diperkirakan dari masa berlaku katalog (perlu dicek). */
  saranTarget: function (r) {
    if (r.manual.mode) { this.isiTanggal(r); return; }
    var c = this.kandidat(r), n = this.tglNama(r);
    r.cek = false; r.ganti_lama = '';
    if (!c.length) { r.target_id = ''; r.mode = r.jenis === 'BUKU' ? 'LEWATI' : 'BARU'; if (r.jenis === 'BUKU' && (r.crew_id)) r.alasan = 'Kru ini belum punya data buku pelaut. Catat di menu Buku Pelaut dulu.'; this.isiTanggal(r); return; }
    var x = c[0]; r.target_id = x.id;
    var dNama = n.B || n.A;
    // dokumen lebih lama dari data aktif → kemungkinan versi lama
    var lama = dNama && x.terbit && (n.B ? n.B <= x.terbit : n.A < x.terbit);
    if (lama) { r.mode = 'LEWATI'; r.cek = true; r.alasan = 'Tanggal di nama berkas (' + tgl(dNama) + ') sebelum tanggal terbit data aktif (' + tgl(x.terbit) + '): kemungkinan versi lama. Ubah tindakan bila berkas ini yang terbaru.'; return; }
    // dokumen kru yang lebih baru → data baru (versi lama menjadi riwayat), sesuai alur perpanjangan biasa
    var lebihBaru = r.jenis !== 'KAPAL' && r.jenis !== 'BUKU' && dNama && (n.B ? (x.akhir && n.B > x.akhir && (!n.A || !x.terbit || n.A > x.terbit)) : (x.terbit ? n.A > x.terbit : false));
    if (lebihBaru) { r.mode = 'BARU'; r.ganti_lama = x.id; }
    else r.mode = 'LAMPIR';
    this.isiTanggal(r);
  },
  /** Isi tanggal terbit & berlaku s.d. baris (r.tgl_terbit, r.tgl_kedaluwarsa) dan tanda perkiraan (r.est). Isian manual tidak ditimpa. */
  isiTanggal: function (r) {
    var n = this.tglNama(r), k = this.katalog(r), bulan = k && k.bulan ? k.bulan : 0;
    var x = r.mode === 'LAMPIR' ? this.kandidat(r).filter(function (y) { return y.id === r.target_id; })[0] : null;
    var berkala = r.jenis === 'PKL' || (k ? k.perilaku === 'BERKALA' : r.jenis !== 'BUKU');
    r.est = r.est || {}; var m = r.manual;
    var A = m.tgl_terbit ? r.tgl_terbit : n.A, B = m.tgl_kedaluwarsa ? r.tgl_kedaluwarsa : n.B, eA = false, eB = false;
    if (!B && !n.perm) {
      if (x && x.akhir && (!A || !x.terbit || A === x.terbit)) B = x.akhir;
      else if (A && berkala && bulan) { B = this.tambahBulan(A, bulan); eB = true; if (x && x.akhir && this.selisih(B, x.akhir) <= 45) { B = x.akhir; eB = false; } }
      else if (x && x.akhir && !A) B = x.akhir;
    }
    if (!A) {
      if (x && x.terbit && (!B || B === x.akhir || (x.terbit < B && (!bulan || this.selisih(this.kurangBulan(B, bulan), x.terbit) <= 45)))) A = x.terbit;
      else if (B && bulan && !n.perm) { A = this.kurangBulan(B, bulan); eA = true; }
      else if (x && x.terbit && (!B || x.terbit < B)) { A = x.terbit; eA = !!B && B !== x.akhir; }
    }
    if (!m.tgl_terbit) { r.tgl_terbit = A || ''; r.est.terbit = eA; } else r.est.terbit = false;
    if (!m.tgl_kedaluwarsa) { r.tgl_kedaluwarsa = n.perm ? '' : (B || ''); r.est.akhir = eB; } else r.est.akhir = false;
    r.perkiraan = !!(r.est.terbit || r.est.akhir);
    this.hitungUbah(r, x);
  },
  /** Perubahan data yang akan terjadi bila baris LAMPIR diunggah: [[label, lama, baru]]. */
  hitungUbah: function (r, x) {
    if (x === undefined) x = r.mode === 'LAMPIR' ? this.kandidat(r).filter(function (y) { return y.id === r.target_id; })[0] : null;
    r.ubahData = !x || r.mode !== 'LAMPIR' ? [] : [[r.jenis === 'PKL' ? 'Mulai' : 'Terbit', x.terbit, r.tgl_terbit], [r.jenis === 'PKL' ? 'Berakhir' : 'Berlaku s.d.', x.akhir, r.tgl_kedaluwarsa]]
      .filter(function (u, i) { return (u[2] || '') !== (u[1] || '') && (u[2] || (i === 1 && r.permanen)); });
  },
  /** Hitung ulang status baris: SIAP / CEK / LEWATI (+ catatan alasan). */
  nilai: function (r) {
    if (r.status === 'SELESAI' || r.status === 'PROSES') return;
    var c = [], k = this.katalog(r), S = this.S, D = S.D, maks = (D.maks_mb || 25) * 1048576;
    if (r.mode === 'LEWATI') { r.status = 'LEWATI'; r.catatan = r.alasan ? [r.alasan] : []; return; }
    if (r.ukuran > maks) c.push('Ukuran ' + (r.ukuran / 1048576).toFixed(1) + ' MB melebihi batas ' + D.maks_mb + ' MB (Pengaturan › BERKAS_MAKS_MB). Kecilkan PDF-nya dulu.');
    if (r.jenis === 'KAPAL' && !r.kapal_id) c.push('Pilih kapal.');
    if (r.jenis !== 'KAPAL' && !r.crew_id) c.push('Pilih kru.');
    if ((r.jenis === 'KAPAL' || r.jenis === 'KRU') && !r.kode) c.push('Pilih jenis sertifikat.');
    if (r.mode === 'LAMPIR') {
      var t = this.kandidat(r).filter(function (x) { return x.id === r.target_id; })[0];
      if (!t) c.push('Pilih data tujuan.');
      else if (t.berkas && !r.ganti) c.push('Data tujuan sudah punya berkas. Centang "ganti" untuk menimpa, atau lewati.');
      if (r.tgl_terbit && r.tgl_kedaluwarsa && r.tgl_kedaluwarsa <= r.tgl_terbit) c.push('Tanggal berlaku s.d. harus setelah tanggal terbit.');
    } else if (r.mode === 'BARU') {
      if (r.jenis === 'BUKU') c.push('Buku pelaut baru dicatat di menu Buku Pelaut.');
      var berkala = r.jenis === 'PKL' || (k && k.perilaku === 'BERKALA');
      if ((r.jenis === 'KAPAL' || r.jenis === 'PKL') && !r.nomor) c.push('Isi nomor ' + (r.jenis === 'PKL' ? 'PKL' : 'sertifikat') + '.');
      if (r.jenis === 'KAPAL' && !r.tgl_terbit) c.push('Isi tanggal terbit.');
      if (berkala && !r.tgl_kedaluwarsa) c.push('Isi tanggal berlaku s.d.');
      if (r.tgl_terbit && r.tgl_kedaluwarsa && r.tgl_kedaluwarsa <= r.tgl_terbit) c.push('Tanggal berlaku s.d. harus setelah tanggal terbit.');
    } else c.push('Pilih tindakan.');
    if (!c.length && r.perkiraan && !r.manual.okTgl) c.push('Tanggal ' + [r.est.terbit ? 'terbit' : '', r.est.akhir ? 'berlaku s.d.' : ''].filter(Boolean).join(' dan ') + ' tidak ada di nama berkas' + (k && k.bulan ? ' (diperkirakan dari masa berlaku ' + k.bulan + ' bulan)' : ' (diambil dari data lama)') + '. Cocokkan dengan scan, ubah bila perlu, lalu klik "Tanggal sudah benar".');
    r.catatan = c.length ? c : (r.alasan && r.cek ? [r.alasan] : []);
    r.status = c.length ? 'CEK' : 'SIAP';
    if (r.status === 'SIAP' && r.alasan && !r.manual.ok && /mirip|pastikan/.test(r.alasan)) { r.status = 'CEK'; r.catatan = [r.alasan]; }
  },

  /* ---------------- tampilan ---------------- */
  STATUS: { SIAP: ['Siap', 'laik'], CEK: ['Perlu dicek', 'syarat'], LEWATI: ['Dilewati', 'pudar'], PROSES: ['Mengunggah…', 'biru'], SELESAI: ['Selesai', 'laik'], GAGAL: ['Gagal', 'tidak'] },
  hitung: function () { var h = { SEMUA: 0, SIAP: 0, CEK: 0, LEWATI: 0, PROSES: 0, SELESAI: 0, GAGAL: 0 }; (this.S.rows || []).forEach(function (r) { h.SEMUA++; h[r.status]++; }); return h; },
  opsi: function (arr, v, kosong) { return (kosong != null ? '<option value="">' + esc(kosong) + '</option>' : '') + arr.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(v || '') ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join(''); },
  baris: function (r) {
    var S = this.S, D = S.D, self = this, kunci = r.status === 'PROSES' || r.status === 'SELESAI' || S.jalan, dis = kunci ? ' disabled' : '';
    var st = this.STATUS[r.status] || ['', ''], ukur = r.ukuran >= 1048576 ? (r.ukuran / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(r.ukuran / 1024)) + ' KB';
    var siapa = r.jenis === 'KAPAL'
      ? '<select class="in in-kecil" data-f="kapal_id"' + dis + '>' + this.opsi((D.kapal || []).map(function (k) { return [k.kapal_id, k.nama_kapal]; }), r.kapal_id, '— Pilih kapal —') + '</select>'
      : '<input class="in in-kecil" list="ibKru" data-f="kru" placeholder="Ketik nama kru" value="' + esc(r.crew_id ? (self.petaKru()[r.crew_id] || {}).nama || '' : '') + '"' + dis + '>' +
        (r.kru_teks && (!r.crew_id || self.normal((self.petaKru()[r.crew_id] || {}).nama) !== self.normal(r.kru_teks)) ? '<span class="sub">di nama berkas: ' + esc(r.kru_teks) + '</span>' : '');
    var kat = r.jenis === 'KAPAL' ? D.katalog_kapal : D.katalog_kru;
    var jenisSel = r.jenis === 'PKL' || r.jenis === 'BUKU' ? '<b>' + this.JENIS_LBL[r.jenis] + '</b>'
      : '<select class="in in-kecil" data-f="kode"' + dis + '>' + this.opsi((kat || []).map(function (k) { return [k.kode, (k.singkatan ? k.singkatan + ' · ' : '') + k.nama]; }), r.kode, '— Pilih jenis —') + '</select>' +
        (r.jenis === 'KRU' && r.kode === 'CC-COC' ? '<input class="in in-kecil mt-s" data-f="level" placeholder="Tingkat, mis. ANT-III" value="' + esc(r.level || '') + '"' + dis + '>' : '');
    if (r.jenis_teks && r.jenis !== 'KAPAL') jenisSel += '<span class="sub">di nama berkas: ' + esc(r.jenis_teks) + '</span>';
    var kand = this.kandidat(r);
    var opsiAksi = [['LAMPIR', 'Lampirkan ke data yang ada'], ['BARU', 'Buat data baru'], ['LEWATI', 'Lewati']].filter(function (o) { return !(o[0] === 'LAMPIR' && !kand.length) && !(o[0] === 'BARU' && r.jenis === 'BUKU'); });
    var tindakan = '<select class="in in-kecil" data-f="mode"' + dis + '>' + this.opsi(opsiAksi, r.mode) + '</select>';
    if (r.mode === 'LAMPIR' && kand.length) {
      tindakan += (kand.length > 1 ? '<select class="in in-kecil mt-s" data-f="target_id"' + dis + '>' + this.opsi(kand.map(function (x) { return [x.id, [x.level, x.nomor].filter(Boolean).join(' ') + (x.akhir ? ' · s.d. ' + tgl(x.akhir) : '')]; }), r.target_id) + '</select>'
        : '<span class="sub">' + esc([kand[0].level, kand[0].nomor || 'tanpa nomor'].filter(Boolean).join(' ')) + (kand[0].terbit ? ' · terbit ' + tgl(kand[0].terbit) : '') + (kand[0].akhir ? ' · s.d. ' + tgl(kand[0].akhir) : '') + '</span>');
      var tj = kand.filter(function (x) { return x.id === r.target_id; })[0];
      if (tj && tj.berkas) tindakan += '<label class="cek kecil mt-s"><input type="checkbox" data-f="ganti"' + (r.ganti ? ' checked' : '') + dis + '> ganti berkas lama</label>';
      tindakan += this.isianTgl(r, dis);
      if ((r.ubahData || []).length) tindakan += '<span class="sub ib-ubah">' + ikon('pencil', 'ik-s') + ' Data disamakan: ' + r.ubahData.map(function (u) { return esc(u[0]) + ' ' + (u[1] ? tgl(u[1]) : '–') + ' → ' + (u[2] ? tgl(u[2]) : 'permanen'); }).join('; ') + '</span>';
    }
    if (r.mode === 'BARU') {
      tindakan += '<div class="ib-isi mt-s">' + (r.jenis === 'KAPAL' || r.jenis === 'PKL' || r.jenis === 'KRU' ? '<input class="in in-kecil" data-f="nomor" placeholder="Nomor' + (r.jenis === 'KRU' ? ' (opsional)' : '') + '" value="' + esc(r.nomor || '') + '"' + dis + '>' : '') +
        this.isianTgl(r, dis, true) + '</div>' +
        (r.ganti_lama ? '<span class="sub">Data lama dengan jenis sama menjadi riwayat.</span>' : '');
    }
    var cat = (r.catatan || []).length ? '<ul class="ib-catatan">' + r.catatan.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ul>' : '';
    if (r.status === 'CEK' && r.alasan && /mirip|pastikan/.test(r.alasan) && !r.manual.ok) cat += '<button class="tbl tbl-kecil mt-s" data-aksi="ibOk" data-i="' + r.i + '"' + dis + '>' + ikon('check', 'ik-s') + 'Sudah benar</button>';
    else if (r.status === 'CEK' && r.perkiraan && !r.manual.okTgl && (r.catatan || []).length === 1) cat += '<button class="tbl tbl-kecil mt-s" data-aksi="ibOkTgl" data-i="' + r.i + '"' + dis + '>' + ikon('check', 'ik-s') + 'Tanggal sudah benar</button>';
    if (r.info && (r.status === 'SIAP' || r.status === 'CEK')) cat += '<span class="sub">' + esc(r.info) + '</span>';
    if (r.status === 'SELESAI' || r.status === 'GAGAL') cat = '<span class="sub">' + esc(r.pesan || '') + '</span>';
    if (r.status === 'PROSES') cat = '<div class="bar mt-s"><i style="width:' + (r.progres || 2) + '%"></i></div>';
    return '<tr data-i="' + r.i + '" class="ib-' + r.status + '"><td data-l="Berkas"><span class="sel-utama ib-nama" title="' + esc(r.nama) + '">' + ikon(/pdf/.test(r.mime) ? 'file-text' : 'image', 'ik-s') + ' ' + esc(r.nama) + '</span><span class="sub">' + esc(r.folder ? r.folder + ' · ' : '') + ukur + '</span></td>' +
      '<td data-l="' + (r.jenis === 'KAPAL' ? 'Kapal' : 'Kru') + '">' + siapa + '</td><td data-l="Jenis">' + jenisSel + '</td><td data-l="Tindakan">' + tindakan + '</td>' +
      '<td data-l="Status"><span class="pil p-' + st[1] + '">' + st[0] + '</span>' + cat + '</td></tr>';
  },
  /** Isian tanggal terbit & berlaku s.d. (dipakai Lampirkan dan Data baru). */
  isianTgl: function (r, dis, dalam) {
    var k = this.katalog(r), perm = r.permanen || (r.jenis === 'KAPAL' && k && k.perilaku === 'PERMANEN' && !r.tgl_kedaluwarsa);
    var est = function (x) { return x ? ' <span class="ib-est">perkiraan</span>' : ''; };
    var h = '<label class="kecil">' + (r.jenis === 'PKL' ? 'Mulai' : 'Terbit') + est(r.est && r.est.terbit) + '<input class="in in-kecil" type="date" data-f="tgl_terbit" value="' + esc(r.tgl_terbit || '') + '"' + dis + '></label>' +
      '<label class="kecil">' + (r.jenis === 'PKL' ? 'Berakhir' : 'Berlaku s.d.') + est(r.est && r.est.akhir) + (perm ? '<span class="in in-kecil ib-perm">Permanen</span>' : '<input class="in in-kecil" type="date" data-f="tgl_kedaluwarsa" value="' + esc(r.tgl_kedaluwarsa || '') + '"' + dis + '>') + '</label>';
    return dalam ? h : '<div class="ib-isi mt-s">' + h + '</div>';
  },
  ringkas: function () {
    var h = this.hitung(), S = this.S, f = S.saring || 'SEMUA';
    var chip = function (k, l) { return '<button class="chip' + (f === k ? ' aktif' : '') + '" data-aksi="ibSaring" data-v="' + k + '">' + l + ' (' + h[k] + ')</button>'; };
    var nEst = (S.rows || []).filter(function (r) { return r.status === 'CEK' && r.perkiraan && !r.manual.okTgl; }).length;
    return '<div class="chips">' + chip('SEMUA', 'Semua') + chip('SIAP', 'Siap') + chip('CEK', 'Perlu dicek') + chip('LEWATI', 'Dilewati') + (h.SELESAI || h.GAGAL || S.jalan ? chip('SELESAI', 'Selesai') + chip('GAGAL', 'Gagal') : '') +
      (nEst && !S.jalan ? '<button class="chip" data-aksi="ibOkTglSemua" title="Tandai semua tanggal perkiraan sudah dicocokkan dengan scan">' + ikon('check', 'ik-s') + ' Tanggal perkiraan sudah benar (' + nEst + ')</button>' : '') + '</div>';
  },
  tabel: function () {
    var S = this.S, f = S.saring || 'SEMUA', self = this, rows = (S.rows || []).filter(function (r) { return f === 'SEMUA' || r.status === f || (f === 'SELESAI' && r.status === 'PROSES'); });
    return '<div class="tabel-wadah"><table class="tb tb-padat kartu-m ib-tabel"><colgroup><col style="width:24%"><col style="width:17%"><col style="width:21%"><col style="width:23%"><col style="width:15%"></colgroup><thead><tr><th>Berkas</th><th>' + (S.tab === 'KAPAL' ? 'Kapal' : 'Kru') + '</th><th>Jenis</th><th>Tindakan</th><th>Status</th></tr></thead><tbody>' +
      (rows.map(function (r) { return self.baris(r); }).join('') || '<tr><td colspan="5" class="redup">Tidak ada berkas pada filter ini.</td></tr>') + '</tbody></table></div>';
  },
  html: function () {
    var S = this.S, D = S.D, h = this.hitung(), tab = S.tab;
    var bolehTab = { KAPAL: D.boleh.kapal, KRU: D.boleh.kru };
    var petunjuk = tab === 'KAPAL'
      ? '<b>Susunan folder:</b> pilih folder induk (mis. <code>SERTIFIKAT KAPAL</code>) yang berisi <b>satu subfolder per kapal</b>. Nama subfolder dicocokkan dengan nama kapal, nama berkas dengan jenis sertifikat (SKKP, Klas Lambung, Garis Muat, Surat Laut, Safe Manning, dst.). Tanggal di nama berkas menjadi tanggal data: satu tanggal = berlaku s.d., dua tanggal = terbit lalu berlaku s.d. (mis. <code>ERANA_SKKP_2026-04-21_2027-04-21.pdf</code>), <code>PERMANEN</code> = tanpa masa berlaku.'
      : '<b>Nama berkas:</b> <code>NAMA_JENIS_TANGGAL</code>, mis. <code>BUDI SANTOSO_COC-ANT-III_2019-05-12.pdf</code>. JENIS: COC-ANT/ATT-tingkat, COE, BST, AFF, SCRB, MCU, RATING-ABLE-DECK/ENGINE, RATING-FORMING-DECK/ENGINE, PKL, BUKU. Tanggal COE & MCU dibaca sebagai tanggal berakhir, lainnya tanggal terbit; dua tanggal (<code>NAMA_JENIS_TERBIT_BERAKHIR</code>) mengisi keduanya. Tanggal data disamakan dengan dokumen. KTP dilewati.';
    var ada = (S.rows || []).length;
    return '<div class="kepala-hal"><div><h1>Impor Berkas Massal</h1><p>Masukkan banyak scan sertifikat kapal dan dokumen kru dari folder laptop sekaligus. Periksa usulan pencocokan, lalu unggah.</p></div>' +
      '<div class="baris bungkus"><a class="tbl" href="#/' + (tab === 'KAPAL' ? 'sertifikat' : 'kru') + '">' + ikon('arrow-left') + 'Kembali</a></div></div>' +
      '<div class="segmen mb">' + ['KAPAL', 'KRU'].filter(function (t) { return bolehTab[t]; }).map(function (t) { return '<button data-aksi="ibTab" data-v="' + t + '" class="' + (tab === t ? 'aktif' : '') + '"' + (S.jalan ? ' disabled' : '') + '>' + ikon(t === 'KAPAL' ? 'badge-check' : 'users', 'ik-s') + (t === 'KAPAL' ? 'Sertifikat kapal' : 'Dokumen kru') + '</button>'; }).join('') + '</div>' +
      '<section class="kartu mb"><div class="kartu-isi"><div class="kotak kotak-info mb">' + ikon('info') + '<div>' + petunjuk + ' Berkas maksimal ' + D.maks_mb + ' MB (di atas 5 MB dikirim bertahap). Berkas yang pernah terunggah tidak diunggah ulang, jadi impor yang terputus tinggal diulang.</div></div>' +
        '<div class="baris bungkus"><label class="tbl tbl-utama"' + (S.jalan ? ' aria-disabled="true"' : '') + '>' + ikon('folder-up') + 'Pilih folder<input type="file" data-ib="folder" webkitdirectory directory multiple hidden' + (S.jalan ? ' disabled' : '') + '></label>' +
        '<label class="tbl">' + ikon('files') + 'Pilih berkas<input type="file" data-ib="berkas" multiple accept="application/pdf,image/jpeg,image/png,image/webp" hidden' + (S.jalan ? ' disabled' : '') + '></label>' +
        (ada && !S.jalan ? '<button class="tbl tbl-hantu" data-aksi="ibKosongkan">' + ikon('x') + 'Kosongkan daftar</button>' : '') + '</div></div></section>' +
      (ada ? '<div class="grid g5 kpi-grid mb">' + [['SEMUA', 'Berkas', ''], ['SIAP', 'Siap diunggah', 'laik'], ['CEK', 'Perlu dicek', 'syarat'], ['SELESAI', 'Selesai', 'laik'], ['GAGAL', 'Gagal', 'tidak']]
        .map(function (x) { return '<div class="kartu kpi ' + x[2] + '"><b data-ibn="' + x[0] + '">' + h[x[0]] + '</b><span>' + x[1] + '</span></div>'; }).join('') + '</div>' +
      '<section class="kartu"><div class="kartu-kepala"><div data-ib="ringkas">' + this.ringkas() + '</div><div class="baris bungkus">' +
        (S.jalan ? '<span class="tebal kecil" data-ib="progres"></span><button class="tbl" data-aksi="ibJeda">' + ikon('pause') + (S.jeda ? 'Menghentikan…' : 'Jeda') + '</button>'
          : (h.SELESAI || h.GAGAL ? '<button class="tbl" data-aksi="ibLaporan">' + ikon('download') + 'Laporan impor (CSV)</button>' : '') +
            '<button class="tbl tbl-utama" data-aksi="ibMulai"' + (h.SIAP ? '' : ' disabled') + '>' + ikon('cloud-upload') + 'Unggah ' + h.SIAP + ' berkas siap</button>') +
        '</div></div><div class="kartu-isi" data-ib="tabel">' + this.tabel() + '</div></section>' +
      '<datalist id="ibKru">' + (D.kru || []).map(function (k) { return '<option value="' + esc(k.nama) + '">' + esc(((Sesi.peta.kapal[k.kapal_id] || {}).nama_kapal || 'belum di kapal') + (k.kode_pelaut ? ' · ' + k.kode_pelaut : '')) + '</option>'; }).join('') + '</datalist>'
      : '<section class="kartu">' + Kosong.html('folder-up', 'Belum ada berkas dipilih', tab === 'KAPAL' ? 'Pilih folder SERTIFIKAT KAPAL (berisi subfolder per kapal).' : 'Pilih folder dokumen kru (berkas bernama NAMA_JENIS_TANGGAL).') + '</section>');
  },
  segarkanBaris: function (r) {
    var el = $('#isi tr[data-i="' + r.i + '"]'); if (el) el.outerHTML = this.baris(r);
    var h = this.hitung(); Object.keys(h).forEach(function (k) { var b = $('#isi [data-ibn="' + k + '"]'); if (b) b.textContent = h[k]; });
    var rk = $('#isi [data-ib="ringkas"]'); if (rk) rk.innerHTML = this.ringkas();
    var m = $('#isi [data-aksi="ibMulai"]'); if (m) { m.disabled = !h.SIAP; m.innerHTML = ikon('cloud-upload') + 'Unggah ' + h.SIAP + ' berkas siap'; }
  },
  gambar: function () { var c = Router.ctx; if (c && c.id === 'impor-berkas' && c.el) { c.el.innerHTML = this.html(); } },

  /* ---------------- unggah ---------------- */
  mulai: function () {
    var S = this.S, self = this, antre = S.rows.filter(function (r) { return r.status === 'SIAP'; });
    if (!antre.length) return;
    S.jalan = true; S.jeda = false; S.total = antre.length; S.beres = 0; this.gambar();
    window.addEventListener('beforeunload', this.cegahTutup);
    var kerja = function () {
      if (S.jeda) return Promise.resolve();
      var r = antre.shift(); if (!r) return Promise.resolve();
      return self.satu(r).then(function () { S.beres++; var p = $('#isi [data-ib="progres"]'); if (p) p.textContent = S.beres + ' / ' + S.total + ' berkas'; return kerja(); });
    };
    Promise.all([kerja(), kerja()]).then(function () {
      S.jalan = false; window.removeEventListener('beforeunload', self.cegahTutup);
      Data.hapusSemua();
      var h = self.hitung();
      if (S.jeda) Toast.ok('Impor dijeda. ' + h.SELESAI + ' berkas selesai; tekan Unggah lagi untuk melanjutkan.');
      else if (h.GAGAL) Toast.galat({ message: h.SELESAI + ' berkas selesai, ' + h.GAGAL + ' gagal. Lihat kolom Status.' });
      else Toast.ok(h.SELESAI + ' berkas berhasil diimpor.');
      S.jeda = false; self.gambar();
    });
  },
  cegahTutup: function (e) { e.preventDefault(); e.returnValue = ''; return ''; },
  satu: function (r) {
    var S = this.S, D = S.D, self = this, kunci = this.namaBerkasServer(r.nama) + '|' + r.ukuran, lama = D.berkas_ada[kunci];
    r.status = 'PROSES'; r.progres = 3; this.segarkanBaris(r);
    var kapalId = r.jenis === 'KAPAL' ? r.kapal_id : (this.petaKru()[r.crew_id] || {}).kapal_id || '';
    var file = r.file.type ? r.file : new File([r.file], r.nama, { type: r.mime });
    S.janji = S.janji || {};
    var unggah = lama ? Promise.resolve({ berkas_id: lama.berkas_id, ulang: true }) : S.janji[kunci] ? S.janji[kunci]
      : S.janji[kunci] = Berkas.unggah(file, this.MODUL[r.jenis], kapalId, function (p) { r.progres = Math.max(5, Math.min(95, p)); var b = $('#isi tr[data-i="' + r.i + '"] .bar i'); if (b) b.style.width = r.progres + '%'; });
    return unggah.then(function (b) {
      delete S.janji[kunci];
      D.berkas_ada[kunci] = { berkas_id: b.berkas_id, ref_id: lama ? lama.ref_id : '' };
      if (lama && lama.ref_id && r.mode === 'LAMPIR' && lama.ref_id === r.target_id && !(r.ubahData || []).length) return { id: r.target_id, aksi: 'SUDAH' };
      var data = { kapal_id: r.kapal_id, crew_id: r.crew_id, kode_jenis: r.kode, level: r.level || '', nomor: r.nomor || '', nomor_pkl: r.nomor || '', tgl_terbit: r.tgl_terbit || '', tgl_kedaluwarsa: r.tgl_kedaluwarsa || '',
        tgl_mulai: r.tgl_terbit || '', tgl_berakhir: r.tgl_kedaluwarsa || '', catatan: '' };
      if (r.mode === 'LAMPIR') { data.nomor = ''; data.nomor_pkl = ''; }
      if (r.jenis === 'PKL') { var pk = self.petaKru()[r.crew_id] || {}; data.kapal_id = pk.kapal_id || ''; data.kode_jabatan = pk.kode_jabatan || ''; }
      data.permanen = !!r.permanen;
      if (r.perkiraan) data.catatan = 'Tanggal ' + [r.est.terbit ? 'terbit' : '', r.est.akhir ? 'berlaku s.d.' : ''].filter(Boolean).join(' & ') + ' diperkirakan saat impor massal, dicek oleh pengguna';
      return T('imporBerkas.terapkan', { berkas_id: b.berkas_id, jenis: r.jenis, mode: r.mode, target_id: r.mode === 'LAMPIR' ? r.target_id : (r.ganti_lama || ''), ganti: !!r.ganti, sesuaikan: r.mode === 'LAMPIR', data: data }, { sesudah: [] });
    }).then(function (h) {
      r.status = 'SELESAI'; r.hasil_id = h.id;
      var ds = h.disesuaikan && Object.keys(h.disesuaikan).length;
      r.pesan = h.aksi === 'SUDAH' ? 'Sudah terpasang sebelumnya (' + h.id + ')' : h.aksi === 'LAMPIR' ? 'Dilampirkan ke ' + h.id + (h.diganti ? ' (berkas lama diganti)' : '') + (ds ? '; tanggal data disamakan' : '') : 'Data baru ' + h.id + (h.menggantikan ? ', menggantikan ' + h.menggantikan : '');
      self.catatLokal(r);
    }).catch(function (er) {
      r.status = 'GAGAL'; r.pesan = (er && er.message) || 'Gagal';
      if (er && er.fields) r.pesan += ' ' + Object.keys(er.fields).map(function (k) { return er.fields[k]; }).join(' ');
    }).then(function () { self.segarkanBaris(r); });
  },
  /** Perbarui data acuan setelah berhasil, agar baris lain tidak memakai data yang sudah diganti. */
  catatLokal: function (r) {
    var D = this.S.D, nama = { KAPAL: 'sert_kapal', KRU: 'sert_kru', PKL: 'pkl', BUKU: 'buku' }[r.jenis], pk = { KAPAL: 'sertifikat_id', KRU: 'sertifikat_id', PKL: 'pkl_id', BUKU: 'buku_id' }[r.jenis];
    var arr = D[nama] || [];
    var kA = r.jenis === 'PKL' ? 'tgl_mulai' : 'tgl_terbit', kB = r.jenis === 'PKL' ? 'tgl_berakhir' : 'tgl_kedaluwarsa';
    if (r.mode === 'LAMPIR') arr.forEach(function (x) { if (x[pk] === r.target_id) { x.berkas_id = 'ADA'; if (r.tgl_terbit) x[kA] = r.tgl_terbit; if (r.tgl_kedaluwarsa || r.permanen) x[kB] = r.permanen ? '' : r.tgl_kedaluwarsa; } });
    else {
      if (r.ganti_lama || r.jenis === 'KAPAL') D[nama] = arr = arr.filter(function (x) { return r.jenis === 'KAPAL' ? !(x.kapal_id === r.kapal_id && x.kode_jenis === r.kode) : x[pk] !== r.ganti_lama; });
      var o = { crew_id: r.crew_id, kapal_id: r.kapal_id, kode_jenis: r.kode, level: r.level, nomor: r.nomor, nomor_pkl: r.nomor, tgl_terbit: r.tgl_terbit, tgl_kedaluwarsa: r.tgl_kedaluwarsa, tgl_mulai: r.tgl_terbit, tgl_berakhir: r.tgl_kedaluwarsa, berkas_id: 'ADA' };
      o[pk] = r.hasil_id; arr.push(o);
    }
  },
  laporan: function () {
    var S = this.S, self = this, q = function (v) { v = String(v == null ? '' : v); return /[",;\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var kepala = ['Berkas', 'Folder', 'Ukuran (KB)', S.tab === 'KAPAL' ? 'Kapal' : 'Kru', 'Jenis', 'Tindakan', 'Status', 'Keterangan'];
    var isi = S.rows.map(function (r) {
      var siapa = r.jenis === 'KAPAL' ? (Sesi.peta.kapal[r.kapal_id] || {}).nama_kapal || r.kapal_id : (self.petaKru()[r.crew_id] || {}).nama || r.kru_teks || '';
      var kt = self.katalog(r);
      return [r.nama, r.folder, Math.round(r.ukuran / 1024), siapa, r.jenis === 'PKL' || r.jenis === 'BUKU' ? self.JENIS_LBL[r.jenis] : (kt ? kt.nama : r.kode), { LAMPIR: 'Lampirkan', BARU: 'Data baru', LEWATI: 'Lewati' }[r.mode] || '',
        (self.STATUS[r.status] || [r.status])[0], r.pesan || (r.catatan || []).join(' ')].map(q).join(';');
    });
    unduhBlob(new Blob(['﻿' + [kepala.join(';')].concat(isi).join('\r\n')], { type: 'text/csv;charset=utf-8' }), 'Impor_Berkas_' + (S.tab === 'KAPAL' ? 'Sertifikat_Kapal' : 'Dokumen_Kru') + '_' + hariIni() + '.csv');
  },
  /** Perubahan isian baris oleh pengguna. */
  ubah: function (el) {
    var tr = el.closest('tr[data-i]'); if (!tr) return;
    var i = +tr.getAttribute('data-i'), r = this.S.rows.filter(function (x) { return x.i === i; })[0]; if (!r) return;
    var f = el.getAttribute('data-f'), v = el.type === 'checkbox' ? el.checked : String(el.value || '').trim();
    if (f === 'kru') {
      var self = this, n = this.normal(v), hit = (this.S.D.kru || []).filter(function (k) { return self.normal(k.nama) === n; });
      r.crew_id = hit.length ? hit[0].crew_id : ''; r.manual.ok = true; r.alasan = hit.length ? '' : r.alasan;
      r.manual.mode = false; this.saranTarget(r);
    } else if (f === 'kapal_id' || f === 'kode' || f === 'level') { r[f] = v; r.alasan = ''; r.manual.mode = false; this.saranTarget(r); }
    else if (f === 'mode') { r.mode = v; r.manual.mode = true; if (v !== 'LEWATI') r.alasan = r.cek ? '' : r.alasan; r.cek = false; if (v === 'LAMPIR' && !r.target_id) { var k = this.kandidat(r); r.target_id = k[0] ? k[0].id : ''; } if (v === 'BARU') { var c = this.kandidat(r); r.ganti_lama = r.jenis !== 'KAPAL' && c[0] ? c[0].id : ''; } this.isiTanggal(r); }
    else if (f === 'tgl_terbit' || f === 'tgl_kedaluwarsa') {
      r[f] = v; r.manual[f] = !!v; this.isiTanggal(r);
    }
    else if (f === 'target_id') { r.target_id = v; this.isiTanggal(r); }
    else r[f] = v;
    this.nilai(r); this.segarkanBaris(r);
  },
  pilih: function (files) {
    var S = this.S; if (!files.length) return;
    var baru = this.urai(Array.prototype.slice.call(files), S.tab), kunci = {};
    S.rows.forEach(function (r) { kunci[r.folder + '/' + r.nama + '|' + r.ukuran] = 1; });
    baru = baru.filter(function (r) { return !kunci[r.folder + '/' + r.nama + '|' + r.ukuran]; });
    S.rows = S.rows.concat(baru); S.saring = this.hitung().CEK ? 'CEK' : 'SEMUA';
    Toast.ok(baru.length + ' berkas dibaca: ' + baru.filter(function (r) { return r.status === 'SIAP'; }).length + ' siap, ' + baru.filter(function (r) { return r.status === 'CEK'; }).length + ' perlu dicek.');
    this.gambar();
  }
};

Router.daftar('impor-berkas', {
  judul: 'Impor Berkas Massal', kerangka: 'tabel', menu: false,
  render: function (ctx) {
    ctx.tahan = true;                                   // jangan dirender ulang otomatis selama daftar berkas sedang diperiksa/diunggah
    var self = ImporBerkas, S = self.S;
    var siap = S && S.D && S.uid === Sesi.uid ? Promise.resolve() : Q('imporBerkas.data', {}, { paksa: true, ttl: 0 }).then(function (D) {
      self.S = S = { D: D, uid: Sesi.uid, tab: D.boleh.kapal ? 'KAPAL' : 'KRU', rows: [], seq: 1, jalan: false };
    });
    return siap.then(function () {
      if (ctx.basi()) return;
      if (!S.jalan && ctx.q.jenis && S.tab !== ctx.q.jenis && !S.rows.length && S.D.boleh[ctx.q.jenis === 'KAPAL' ? 'kapal' : 'kru']) S.tab = ctx.q.jenis;
      ctx.el.innerHTML = self.html();
      ctx.el.addEventListener('change', function (e) {
        var inp = e.target.closest('input[data-ib]'); if (inp && inp.files) { self.pilih(inp.files); inp.value = ''; return; }
        if (e.target.closest('[data-f]')) self.ubah(e.target.closest('[data-f]'));
      });
      ctx.aksi.ibTab = function (el) { if (S.jalan) return; var t = el.getAttribute('data-v'); if (t === S.tab) return; if (S.rows.length && S.rows.some(function (r) { return r.status !== 'SELESAI'; })) { Laci.konfirmasi({ judul: 'Ganti jenis impor?', pesan: 'Daftar berkas yang belum diunggah akan dikosongkan.', ya: 'Ganti' }).then(function (a) { if (a) { S.rows = []; S.tab = t; self.gambar(); } }); return; } S.rows = []; S.tab = t; self.gambar(); };
      ctx.aksi.ibSaring = function (el) { S.saring = el.getAttribute('data-v'); var t = $('#isi [data-ib="tabel"]'); if (t) t.innerHTML = self.tabel(); var rk = $('#isi [data-ib="ringkas"]'); if (rk) rk.innerHTML = self.ringkas(); };
      ctx.aksi.ibMulai = function () { self.mulai(); };
      ctx.aksi.ibJeda = function () { S.jeda = true; self.gambar(); };
      ctx.aksi.ibLaporan = function () { self.laporan(); };
      ctx.aksi.ibKosongkan = function () { S.rows = []; self.gambar(); };
      ctx.aksi.ibOk = function (el) { var i = +el.getAttribute('data-i'), r = S.rows.filter(function (x) { return x.i === i; })[0]; if (!r) return; r.manual.ok = true; r.alasan = ''; self.nilai(r); self.segarkanBaris(r); };
      ctx.aksi.ibSegarkan = function () { self.S = null; ctx.muatUlang(); };
      ctx.aksi.ibOkTgl = function (el) { var i = +el.getAttribute('data-i'), r = S.rows.filter(function (x) { return x.i === i; })[0]; if (!r) return; r.manual.okTgl = true; self.nilai(r); self.segarkanBaris(r); };
      ctx.aksi.ibOkTglSemua = function () {
        var n = 0; S.rows.forEach(function (r) { if (r.status === 'CEK' && r.perkiraan && !r.manual.okTgl) { r.manual.okTgl = true; self.nilai(r); n++; } });
        Toast.ok(n + ' baris: tanggal perkiraan diterima.'); var t = $('#isi [data-ib="tabel"]'); if (t) t.innerHTML = self.tabel(); self.segarkanBaris({ i: -1 });
      };
    });
  }
});
