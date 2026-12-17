/* FLEETIQ v2.11 — ekspor Rekap Mercusuar ke slide presentasi (.pptx) mengikuti presentasi
 * "Monthly Evaluation for Reliable, Continuous and Sustainable Operational Performance" (MERCUSUAR).
 * Templat: ./templat/mercusuar.pptx (dibangun oleh alat/mercusuar-pptx/buat_templat.py dari contoh asli):
 *   slide1 = sampul, slide2 = kerangka isi (latar, logo, lencana nomor {{NO}}, judul {{JUDUL}}), slide3 = penutup.
 * Setiap formulir (06 Audit Internal VOTE … 18 Air Tawar) menjadi satu slide atau lebih: tabel berkepala biru
 * (4472C4) dan isi kuning muda (FFF2CC) seperti contoh, dipecah ke slide lanjutan bila tidak muat.
 * Slide Safety Matter (01–05) diisi dari menu Safety Matter (v2.13); kapal yang belum melapor tampil dengan sel kosong.
 * Tanpa pustaka luar: unzip/zip memakai SpmDocx.unzip / SpmDocx.zip. */
'use strict';

var MercPptx = {
  TEMPLAT: './templat/mercusuar.pptx?v=' + (typeof VERSI !== 'undefined' ? VERSI : '2.13.1'),
  W: 18288000, H: 10287000,
  X0: 213051, LEBAR: 17856750, BAWAH: 9330000,
  MIME: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',

  /* ---------------- data ---------------- */
  /** "Label: isi" per baris → { peta: {label kecil: isi}, lain: [baris tanpa label] } */
  kv: function (t) {
    var peta = {}, lain = [];
    String(t || '').split('\n').forEach(function (b) {
      var m = /^([^:\n]{2,48}):\s?(.*)$/.exec(b);
      if (m) { var k = m[1].trim().toLowerCase(); peta[k] = peta[k] ? peta[k] + '\n' + m[2] : m[2]; } else if (b.trim()) lain.push(b.trim());
    });
    return { peta: peta, lain: lain };
  },
  poin: function (r, kode) { var x = null; r.bagian.forEach(function (b) { b.poin.forEach(function (p) { if (p.kode === kode) x = p; }); }); return x || { item: [] }; },
  /** butir poin (setidaknya satu) dengan hasil kv dan pengambil nilai g(label…). */
  butir: function (r, kode) {
    var p = this.poin(r, kode), self = this;
    return (p.item.length ? p.item : [{ uraian: '', ket: '', ada: false }]).map(function (i) {
      var k = self.kv(i.uraian);
      return { i: i, ada: i.ada, ket: i.ket || '', uraian: i.uraian || '', lain: k.lain.join('\n'),
        g: function () { for (var a = 0; a < arguments.length; a++) { var v = k.peta[arguments[a]]; if (v != null && String(v).trim() !== '') return String(v).trim(); } return ''; } };
    });
  },
  gabung: function () { return [].slice.call(arguments).filter(function (x) { return x && String(x).trim() && x !== '-'; }).join('\n'); },

  /** Definisi formulir: no, judul, kolom [[kepala, bobot lebar, rata]], baris(d) → [[…]] */
  formulir: function () {
    var M = this, G = M.gabung;
    var kapalSaja = function (d) { return d.rows.map(function (r) { return [r.nama_kapal, r.cabang]; }); };
    // v2.13: baris diambil dari menu Safety Matter (d.safety); kapal tanpa data tetap tampil dengan sel kosong untuk diisi manual
    var safety = function (no, judul, kol, jenis) {
      return { no: no, judul: judul, safety: true, kolom: [['No', 3.5, 'c'], ['Nama Kapal', 10], ['Cabang', 6, 'c']].concat(kol.map(function (k) { return [k, 10]; })),
        baris: function (d) {
          var sm = d.safety && d.safety[jenis];
          if (!sm) return kapalSaja(d).map(function (x) { return x.concat(kol.map(function () { return ''; })); });
          var out = [];
          d.rows.forEach(function (r) {
            var b = sm.filter(function (x) { return x.kapal_id === r.kapal_id; });
            if (!b.length) out.push([r.nama_kapal, r.cabang].concat(kol.map(function () { return ''; })));
            b.forEach(function (x) { out.push([r.nama_kapal, r.cabang].concat(kol.map(function (k, i) { var v = x.kolom[i]; return v == null || v === '' ? '-' : String(v); }))); });
          });
          return out;
        } };
    };
    var perKapal = function (kode, fn) {
      return function (d) { var out = []; d.rows.forEach(function (r) { M.butir(r, kode).forEach(function (b) { var x = fn(b, r, d); if (x) out.push([r.nama_kapal, r.cabang].concat(x)); }); }); return out; };
    };
    var audit = function (b, k4l) {
      if (!b.ada) return (k4l ? ['-'] : []).concat(['-', '-', '', '-', '-', '-', b.ket || 'Belum ada data', b.uraian]);
      return (k4l ? [b.g('kategori') || '-'] : []).concat([b.g('nama auditor'), b.g('lokasi audit'), '', b.g('tanggal audit'), b.g('total temuan'), b.g('tenggat waktu'), b.ket, G(b.g('catatan'), b.lain)]);
    };
    return [
      safety('01', 'Safety Matter - Near Miss', ['Tanggal Pelaksanaan', 'Kategori', 'Uraian', 'Tindakan', 'PIC', 'Tanggal Penutupan', 'Umpan Balik K4L/MS'], 'NEAR_MISS'),
      safety('02', 'Safety Matter – Incident/Accident Report', ['Status', 'Tanggal Laporan Insiden', 'Jenis Insiden', 'Lokasi', 'Uraian Insiden', 'Tindakan Segera', 'Rekomendasi', 'Tanggal Penutupan'], 'INSIDEN'),
      safety('03', 'Safety Matter - Safety Meeting', ['Tanggal', 'Lokasi', 'Rapat Keselamatan', 'Rekomendasi', 'Tenggat Waktu', 'Status', 'Tanggal Tinjauan'], 'SAFETY_MEETING'),
      safety('04', 'Safety Matter - Master Management Review', ['Tanggal', 'Kategori', 'Topik / Permasalahan', 'Uraian', 'Tindakan / Tindak Lanjut', 'Tenggat Waktu', 'Status', 'Tanggal Penutupan', 'Keterangan'], 'MASTER_REVIEW'),
      safety('05', 'Safety Matter - Safety Drill', ['Jenis Latihan', 'Skenario Latihan', 'Tanggal Latihan Terakhir', 'Tanggal Pelaksanaan', 'Hasil Latihan', 'Tanggapan Kantor', 'Status', 'Keterangan'], 'SAFETY_DRILL'),
      { no: '06', judul: 'AUDIT INTERNAL - VOTE',
        kolom: [['No', 3.5, 'c'], ['Nama Kapal', 10], ['Cabang', 6, 'c'], ['Nama Auditor', 10], ['Lokasi Audit', 10], ['Rencana Audit', 7, 'c'], ['Tanggal Audit', 9, 'c'], ['Total Temuan', 10, 'c'], ['Tenggat Waktu', 9, 'c'], ['Status Temuan', 8, 'c'], ['Catatan', 18]],
        baris: perKapal('AUDIT_VOTE', function (b) { return audit(b, false); }) },
      { no: '07', judul: 'AUDIT INTERNAL - K4L & SPI',
        kolom: [['No', 3.5, 'c'], ['Nama Kapal', 10], ['Cabang', 6, 'c'], ['Kategori', 8, 'c'], ['Nama Auditor', 10], ['Lokasi Audit', 9], ['Rencana Audit', 7, 'c'], ['Tanggal Audit', 9, 'c'], ['Total Temuan', 10, 'c'], ['Tenggat Waktu', 8, 'c'], ['Status Temuan', 8, 'c'], ['Catatan', 18]],
        baris: perKapal('AUDIT_K4L', function (b) { return audit(b, true); }) },
      { no: '08', judul: 'Identifikasi Masalah dan Pencegahannya', sub: 'Diisi dengan temuan/kerusakan di luar dari poin 1 (satu) s.d. 7 (tujuh) / temuan dari during weekly safety routine check.',
        kolom: [['No', 3, 'c'], ['Nama Kapal', 8], ['Cabang', 5, 'c'], ['Temuan', 12], ['Jenis Kerusakan', 8], ['Bukti', 7], ['Tanggal Bukti', 7, 'c'], ['Akar Penyebab', 9], ['Tindakan Perbaikan', 10], ['Tindakan Pencegahan', 10], ['PIC', 5, 'c'], ['Tenggat Waktu', 7, 'c'], ['Status', 6, 'c'], ['Tanggal Penutupan', 7, 'c'], ['Keterangan', 9]],
        baris: function (d) {
          var out = perKapal('LAIN_MASALAH', function (b) {
            if (!b.g('temuan') && !(b.i.manual && b.uraian)) return null;
            if (!b.g('temuan')) return [b.uraian, '', '', '', '', '', '', '', '', b.ket, '', ''];
            return [b.g('temuan'), b.g('jenis kerusakan'), b.g('ref') ? 'Laporan kerusakan FLEETIQ ' + b.g('ref') : '', b.g('tanggal laporan'), b.g('akar penyebab'), b.g('tindakan'), b.g('pencegahan'), b.g('pic'), b.g('batas waktu'), b.ket, b.g('tanggal penutupan'), G(b.g('catatan'), b.lain)];
          })(d);
          return out.length ? out : [['Seluruh kapal', d.rows.length ? d.rows[0].cabang : '-', 'Nihil laporan kerusakan baru pada periode ini.', '-', '-', '-', '-', '-', '-', '-', '-', '-', '-', '']];
        } },
      { no: '09', judul: 'AUDIT EKSTERNAL',
        kolom: [['No', 3, 'c'], ['Nama Kapal', 8], ['Cabang', 5, 'c'], ['Kategori', 10], ['Nama Auditor dan Institusi', 12], ['Lokasi Audit', 8], ['Tanggal Audit', 8, 'c'], ['Jenis Audit', 6, 'c'], ['Rencana Audit', 6, 'c'], ['Temuan', 10], ['Bukti', 7], ['Status Audit', 9], ['Catatan', 11]],
        baris: perKapal('AUDIT_EKS', function (b) {
          if (!b.g('temuan') && !b.g('nama auditor dan institusi')) return b.i.manual && b.uraian && b.uraian.indexOf('Tidak ada audit eksternal') !== 0 ? ['', '', '', '', '', '', b.uraian, '', b.ket, ''] : ['Nil', 'Nil', 'Nil', 'Nil', 'Nil', 'Nil', 'Nil', 'Nil', 'Nil', 'Nil'];
          return [b.g('kategori'), b.g('nama auditor dan institusi'), '', b.g('tanggal audit'), '', '', b.g('temuan'), '', b.ket, G(b.g('status') && 'Status: ' + b.g('status'), b.g('tenggat waktu') && 'Tenggat: ' + b.g('tenggat waktu'), b.g('catatan'), b.lain)];
        }) },
      { no: '10', judul: 'Operational Performance - Operational Day',
        kolom: [['No', 3.5, 'c'], ['Nama Kapal', 11], ['Cabang', 7, 'c'], ['Lintasan', 12], ['Target HO (Hari Operasi)', 9, 'c'], ['Realisasi HO (Hari Operasi)', 9, 'c'], ['Selisih HO', 7, 'c'], ['Uraian', 13], ['Catatan', 16]],
        baris: perKapal('OPS_HARI', function (b) {
          var cat = G(b.g('catatan'), b.lain, b.g('realisasi hari operasi') && 'Realisasi ' + b.g('realisasi hari operasi'));
          return [b.g('lintasan') || '-', b.g('target ho (hari operasi)'), b.g('realisasi ho (hari operasi)'), b.g('selisih ho'), b.g('uraian'), b.ada ? cat : G(b.lain, b.g('catatan'))];
        }) },
      { no: '11', judul: 'Operational Performance -  Day of Operation Disruption', sub: 'Diisi dengan merujuk form no.10 Operational Performance - Operational Day',
        kolom: [['No', 3, 'c'], ['Nama Kapal', 9], ['Cabang', 5, 'c'], ['Jenis Gangguan', 9], ['Tanggal', 7, 'c'], ['Uraian Gangguan', 16], ['Dampak Operasional', 7, 'c'], ['Durasi Gangguan', 7, 'c'], ['Perbaikan', 10], ['Pencegahan', 9], ['Catatan', 10]],
        baris: perKapal('OPS_GANGGU', function (b) {
          var po = b.g('penyebab off');
          if (!po) {
            if (/docking/i.test(b.ket) || /docking/i.test(b.uraian)) { var hr = /off (\d+) hari/i.exec(b.uraian); return ['Docking', '-', b.uraian, 'Kapal Off', hr ? hr[1] + ' hari' : '-', '-', '-', b.ket]; }
            if (b.i.manual && b.uraian && !/^(Nihil|Belum ada laporan)/.test(b.uraian)) return ['', '', b.uraian, '', '', '', '', b.ket];
            return ['Nil', 'Nil', 'Nil', 'Nil', 'Nil', 'Nil', 'Nil', 'Nil'];
          }
          var m = /^(.*?)\s*\((\d+) hari\)\s*$/.exec(po), hari = b.g('total hari perbaikan');
          return [m ? m[1] : po, b.g('tanggal kerusakan'), b.g('uraian kerusakan'), 'Kapal Off', hari && hari !== '-' ? hari : (m ? m[2] + ' hari' : '-'), b.g('tindak lanjut'), '', G(b.g('penyebab') && 'Penyebab: ' + b.g('penyebab'), b.ket, b.g('catatan'), b.lain)];
        }) },
      { no: '12', judul: 'Operational Performance Day - Ship Docking',
        kolom: [['No', 3, 'c'], ['Nama Kapal', 9], ['Cabang', 5, 'c'], ['Status Docking', 9, 'c'], ['Galangan Kapal', 11], ['Docking Terakhir', 9, 'c'], ['Docking Berikutnya', 8, 'c'], ['Sisa Hari Menuju Docking Berikutnya', 9, 'c'], ['Target Docking', 6, 'c'], ['Hari Docking', 6, 'c'], ['Selisih Docking', 6, 'c'], ['Status Kapal', 7, 'c'], ['Catatan', 12]],
        baris: perKapal('DOCK_KAPAL', function (b) {
          if (!b.ada) return ['-', '-', '-', b.g('docking berikutnya') || '-', '-', '-', '-', '-', b.ket, b.uraian.split('\n')[0]];
          return [b.g('status docking'), b.g('galangan kapal'), b.g('docking terakhir'), b.g('docking berikutnya'), b.g('sisa hari menuju docking berikutnya'), b.g('target docking'), b.g('hari docking'), b.g('selisih docking'), b.ket, G(b.g('catatan'), b.lain)];
        }) },
      { no: '13', judul: 'Operational Performance Day - WORK PLAN',
        kolom: [['No', 3, 'c'], ['Nama Kapal', 9], ['Cabang', 5, 'c'], ['Rencana Kerja', 10], ['Penyebab', 8], ['Tindakan Perbaikan', 12], ['Tanggal Mulai', 8, 'c'], ['Tanggal Target', 8, 'c'], ['Uraian Progres', 7, 'c'], ['Status', 7, 'c'], ['PIC', 6, 'c'], ['Keterangan', 16]],
        baris: perKapal('DOCK_WP', function (b) {
          if (!b.ada) return ['-', '-', '-', '-', '-', '-', b.ket, '-', b.uraian];
          var pk = b.g('perbaikan kerusakan');
          return [b.g('rencana kerja'), b.g('penyebab') || 'Jadwal perawatan berkala', pk ? 'Perbaikan kerusakan: ' + pk : '', b.g('tanggal mulai'), b.g('tanggal target'), b.g('uraian progres'), b.ket, b.g('pic'), G(b.g('selesai') && 'Selesai: ' + b.g('selesai'), b.g('catatan'), b.lain)];
        }) },
      { no: '14', judul: 'Training Crew',
        kolom: [['No', 3.5, 'c'], ['Nama Kapal', 9], ['Cabang', 6, 'c'], ['Jenis Pelatihan', 16], ['Tanggal', 8, 'c'], ['Uraian', 20], ['Hasil Pelatihan', 13], ['Tanggapan Kantor Darat', 14]],
        baris: function (d) {
          var out = perKapal('SDM_LATIH', function (b) {
            if (!b.g('jenis pelatihan')) return b.i.manual && b.uraian && !/^Belum ada sertifikat/.test(b.uraian) ? ['', d.periode_label, b.uraian, b.ket, ''] : null;
            return [b.g('jenis pelatihan'), d.periode_label, G(b.g('peserta') && 'Peserta: ' + b.g('peserta'), b.g('sumber') && 'Sumber: ' + b.g('sumber')), b.ket, G(b.g('catatan'), b.lain)];
          })(d);
          return out.length ? out : [['Seluruh kapal', d.rows.length ? d.rows[0].cabang : '-', 'Nihil', d.periode_label, 'Belum ada sertifikat pelatihan kru baru yang tercatat pada periode ini.', '-', '']];
        } },
      { no: '15', judul: 'CREW MONITORING',
        kolom: [['No', 3.5, 'c'], ['Nama Kapal', 9], ['Cabang', 6, 'c'], ['Total Awak Minimum (Safe Manning)', 9, 'c'], ['Total Awak di Atas Kapal', 8, 'c'], ['Permasalahan', 15], ['Tindakan / Tindak Lanjut', 14], ['Tenggat Waktu', 7, 'c'], ['Status', 8, 'c'], ['Catatan', 11]],
        baris: perKapal('SDM_KRU', function (b) {
          var cat = b.g('catatan').split('\n');
          return [b.g('total awak minimum (safe manning)') || '-', b.g('total awak di atas kapal') || '-', b.g('permasalahan') || (b.ada ? '-' : G(b.lain)), b.g('tindakan / tindak lanjut', 'tindakan', 'tindak lanjut') || 'Monitoring rutin masa berlaku sijil dan sertifikat crew', b.g('tenggat waktu'), b.ket, G(cat.join('\n'), b.ada ? b.lain : '')];
        }) },
      { no: '16', judul: 'Monitoring Ship Documents',
        kolom: [['No', 3.5, 'c'], ['Nama Kapal', 10], ['Cabang', 6, 'c'], ['Permasalahan Sertifikat Kapal', 30], ['Permasalahan Publikasi Kapal', 15], ['Permasalahan Peta Laut Kapal', 15]],
        baris: perKapal('SDM_DOK', function (b) {
          var ak = b.g('akan kedaluwarsa (≤ 30 hari)');
          return [G(b.g('permasalahan sertifikat kapal'), ak && ak !== 'Nil' ? 'Akan kedaluwarsa: ' + ak : '', b.g('catatan'), b.lain) || 'Nil', b.g('permasalahan publikasi kapal') || 'Nil', b.g('permasalahan peta laut kapal') || 'Nil'];
        }) },
      { no: '17', judul: 'FORM PENGISIAN BBM',
        kolom: [['No', 3.5, 'c'], ['Nama Kapal', 10], ['Cabang', 6, 'c'], ['Lintasan', 16], ['Trip', 6, 'c'], ['Konsumsi BBM (L)', 10, 'c'], ['Penerimaan BBM (L)', 10, 'c'], ['Catatan', 18]],
        baris: perKapal('BEKAL_BBM', function (b) {
          return [b.g('lintasan') || '-', b.g('trip') || '-', b.g('konsumsi bbm (l)') || '-', b.g('penerimaan bbm (l)') || '-', b.ada ? G(b.ket, b.g('catatan'), b.lain) : G(b.lain, b.g('catatan'))];
        }) },
      { no: '18', judul: 'FORM PENGISIAN AIR TAWAR',
        kolom: [['No', 3.5, 'c'], ['Nama Kapal', 10], ['Cabang', 6, 'c'], ['Lintasan', 15], ['Trip', 6, 'c'], ['Konsumsi Air Tawar (L)', 10, 'c'], ['Penerimaan Air Tawar (L)', 10, 'c'], ['Produksi', 6, 'c'], ['Catatan', 15]],
        baris: perKapal('BEKAL_AIR', function (b) {
          return [b.g('lintasan') || '-', b.g('trip') || '-', b.g('konsumsi air tawar (l)') || '-', b.g('penerimaan air tawar (l)') || '-', b.g('produksi') || '-', b.ada ? G(b.ket, b.g('catatan'), b.lain) : G(b.lain, b.g('catatan'))];
        }) }
    ];
  },

  /* ---------------- tata letak ---------------- */
  /** perkiraan tinggi baris (EMU) untuk teks pada lebar kolom tertentu */
  tinggiSel: function (teks, lebar, sz, tebal) {
    var lebarHuruf = sz / 100 * 12700 * (tebal ? 0.58 : 0.53), muat = Math.max(4, Math.floor((lebar - 91440) / lebarHuruf)), n = 0;
    String(teks == null ? '' : teks).split('\n').forEach(function (b) {
      var kata = b.split(/\s+/), baris = 1, isi = 0;
      kata.forEach(function (k) {
        var p = k.length; if (!p) return;
        if (isi && isi + 1 + p > muat) { baris++; isi = 0; }
        while (p > muat) { baris++; p -= muat; }
        isi += (isi ? 1 : 0) + p;
      });
      n += baris;
    });
    return Math.max(1, n) * sz / 100 * 12700 * 1.16 + 60000;
  },
  susun: function (f, baris, sz, adaSub) {
    var self = this, total = f.kolom.reduce(function (n, k) { return n + k[1]; }, 0);
    var lebar = f.kolom.map(function (k) { return Math.round(self.LEBAR * k[1] / total); });
    var tinggiKepala = Math.max(480000, Math.max.apply(null, f.kolom.map(function (k, i) { return self.tinggiSel(k[0], lebar[i], sz + 100, true); })));
    var tinggi = baris.map(function (b) { return Math.max(300000, Math.max.apply(null, b.map(function (v, i) { return self.tinggiSel(v, lebar[i], sz, false); }))); });
    var atas = adaSub ? 2150000 : 1760000, muat = this.BAWAH - atas - tinggiKepala, hal = [], kini = [], isi = 0;
    tinggi.forEach(function (t, i) {
      if (kini.length && isi + t > muat) { hal.push(kini); kini = []; isi = 0; }
      kini.push(i); isi += t;
    });
    if (kini.length || !hal.length) hal.push(kini);
    return { lebar: lebar, tinggiKepala: tinggiKepala, tinggi: tinggi, hal: hal, atas: atas, terlalu: tinggi.some(function (t) { return t > muat; }) };
  },

  /* ---------------- XML ---------------- */
  garis: function () {
    var l = function (s) { return '<a:' + s + ' w="9525" cap="flat" cmpd="sng"><a:solidFill><a:srgbClr val="000000"/></a:solidFill><a:prstDash val="solid"/><a:round/><a:headEnd type="none" w="sm" len="sm"/><a:tailEnd type="none" w="sm" len="sm"/></a:' + s + '>'; };
    return l('lnL') + l('lnR') + l('lnT') + l('lnB');
  },
  sel: function (teks, o) {
    var rpr = '<a:rPr lang="id-ID" sz="' + o.sz + '"' + (o.b ? ' b="1"' : '') + ' dirty="0">' + (o.warna ? '<a:solidFill><a:srgbClr val="' + o.warna + '"/></a:solidFill>' : '<a:solidFill><a:srgbClr val="000000"/></a:solidFill>') +
      '<a:latin typeface="Arial"/><a:ea typeface="Arial"/><a:cs typeface="Arial"/><a:sym typeface="Arial"/></a:rPr>';
    var par = String(teks == null ? '' : teks).split('\n').map(function (b) {
      return '<a:p><a:pPr marL="0" marR="0" lvl="0" indent="0" algn="' + (o.algn || 'l') + '" rtl="0"><a:spcBef><a:spcPts val="0"/></a:spcBef><a:spcAft><a:spcPts val="0"/></a:spcAft><a:buNone/></a:pPr>' +
        (b ? '<a:r>' + rpr + '<a:t>' + xmlEsc(b) + '</a:t></a:r>' : '<a:endParaRPr lang="id-ID" sz="' + o.sz + '" dirty="0"/>') + '</a:p>';
    }).join('');
    return '<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>' + par + '</a:txBody><a:tcPr marL="45720" marR="45720" marT="27432" marB="27432" anchor="ctr">' + this.garis() +
      '<a:solidFill><a:srgbClr val="' + o.isi + '"/></a:solidFill></a:tcPr></a:tc>';
  },
  tabel: function (id, kolom, lebar, kepalaH, baris, tinggi, y, sz) {
    var self = this, h = kepalaH + tinggi.reduce(function (n, t) { return n + t; }, 0);
    var xml = '<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="' + id + '" name="Tabel ' + id + '"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>' +
      '<p:xfrm><a:off x="' + this.X0 + '" y="' + y + '"/><a:ext cx="' + lebar.reduce(function (n, w) { return n + w; }, 0) + '" cy="' + Math.round(h) + '"/></p:xfrm>' +
      '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1"><a:noFill/></a:tblPr><a:tblGrid>' +
      lebar.map(function (w) { return '<a:gridCol w="' + w + '"/>'; }).join('') + '</a:tblGrid>';
    xml += '<a:tr h="' + Math.round(kepalaH) + '">' + kolom.map(function (k) { return self.sel(k[0], { sz: sz + 100, b: true, warna: 'FFFFFF', algn: 'ctr', isi: '4472C4' }); }).join('') + '</a:tr>';
    baris.forEach(function (b, i) {
      xml += '<a:tr h="' + Math.round(tinggi[i]) + '">' + b.map(function (v, j) { return self.sel(v, { sz: sz, algn: kolom[j][2] === 'c' ? 'ctr' : 'l', isi: 'FFF2CC' }); }).join('') + '</a:tr>';
    });
    return xml + '</a:tbl></a:graphicData></a:graphic></p:graphicFrame>';
  },
  kotakTeks: function (id, x, y, w, h, teks, o) {
    o = o || {};
    return '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="Teks ' + id + '"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="' + x + '" y="' + y + '"/><a:ext cx="' + w + '" cy="' + h + '"/></a:xfrm>' +
      (o.kotak ? '<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 18000"/></a:avLst></a:prstGeom><a:solidFill><a:srgbClr val="FFFFFF"><a:alpha val="82000"/></a:srgbClr></a:solidFill><a:ln><a:noFill/></a:ln>' : '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln>') +
      '</p:spPr><p:txBody><a:bodyPr wrap="square" lIns="' + (o.kotak ? 228600 : 0) + '" tIns="' + (o.kotak ? 91440 : 0) + '" rIns="' + (o.kotak ? 228600 : 0) + '" bIns="' + (o.kotak ? 91440 : 0) + '" anchor="ctr"><a:normAutofit/></a:bodyPr><a:lstStyle/>' +
      [].concat(teks).map(function (t) {
        var x2 = typeof t === 'string' ? { t: t } : t;
        return '<a:p><a:pPr algn="l"/><a:r><a:rPr lang="id-ID" sz="' + (x2.sz || o.sz || 1600) + '"' + (x2.b ? ' b="1"' : '') + (x2.i ? ' i="1"' : '') + ' dirty="0"><a:solidFill><a:srgbClr val="' + (x2.warna || o.warna || '000000') + '"/></a:solidFill>' +
          '<a:latin typeface="Arial"/><a:ea typeface="Arial"/><a:cs typeface="Arial"/><a:sym typeface="Arial"/></a:rPr><a:t>' + xmlEsc(x2.t) + '</a:t></a:r></a:p>';
      }).join('') + '</p:txBody></p:sp>';
  },
  /** slide isi dari kerangka: judul, nomor (atau tanpa lencana), isi tambahan sebelum </p:spTree> */
  slideIsi: function (kerangka, no, judul, isi) {
    var s = kerangka.replace('{{JUDUL}}', xmlEsc(judul));
    if (no) s = s.replace('{{NO}}', xmlEsc(no));
    else s = s.replace(/<p:sp>(?:(?!<p:sp>).)*?name="fiq:lencana".*?<\/p:sp>/g, '').replace(/(<a:off x=")1261071(" y="1033123"\/>)/, '$1' + 238800 + '$2');
    return s.replace('</p:spTree>', isi + '</p:spTree>');
  },

  /* ---------------- rakit ---------------- */
  /** d = hasil mercusuar.data; opsi.safety = sertakan slide Safety Matter 01–05; templat = ArrayBuffer */
  buat: function (d, templat, opsi) {
    opsi = opsi || {};
    var self = this, dec = new TextDecoder();
    return SpmDocx.unzip(templat).then(function (f) {
      var teks = function (n) { return dec.decode(f[n]); };
      var kerangka = teks('ppt/slides/slide2.xml'), relIsi = teks('ppt/slides/_rels/slide2.xml.rels');
      var slides = [];   // { xml, rels }
      var sub = (d.judul ? d.judul + ' · ' : '') + 'Periode ' + d.periode_label;
      // sampul
      slides.push({ xml: teks('ppt/slides/slide1.xml').replace('</p:spTree>', self.kotakTeks(900, 1680000, 4150000, 5900000, 1250000,
        [{ t: 'Periode ' + d.periode_label, sz: 2800, b: true, warna: '0B3D82' }, { t: (d.judul || '') + ' · ' + d.jumlah_kapal + ' kapal', sz: 1800, warna: '1F2937' }], { kotak: true }) + '</p:spTree>'),
        rels: teks('ppt/slides/_rels/slide1.xml.rels') });
      // highlight
      var hlKol = [['No', 3, 'c'], ['Highlight', 14], ['Rangkuman Hasil Monitoring', 60]];
      var hlBaris = d.highlight.map(function (h, i) { return [String(i + 1), h.nama, h.teks]; });
      var fh = { kolom: hlKol };
      var sz = 1400, L = self.susun(fh, hlBaris, sz, true);
      while (L.hal.length > 1 && sz > 1100) { sz -= 100; L = self.susun(fh, hlBaris, sz, true); }
      L.hal.forEach(function (idx, h) {
        var isi = self.kotakTeks(901, 238800, 1760000, 17000000, 330000, [{ t: sub + ' · Sudah mengisi ' + d.status.lengkap + ', belum lengkap ' + d.status.sebagian + ', belum mengisi ' + d.status.belum, sz: 1600, i: true }]) +
          self.tabel(902, hlKol, L.lebar, L.tinggiKepala, idx.map(function (i) { return hlBaris[i]; }), idx.map(function (i) { return L.tinggi[i]; }), L.atas, sz);
        slides.push({ xml: self.slideIsi(kerangka, '', 'Highlight Hasil Monitoring' + (h ? ' (lanjutan)' : ''), isi), rels: relIsi });
      });
      // formulir
      var catatanUkuran = [];
      self.formulir().forEach(function (fm) {
        if (fm.safety && !opsi.safety) return;
        var baris = fm.baris(d).map(function (b, i) { return [String(i + 1) + '.'].concat(b.map(function (v) { return v == null ? '' : String(v); })); });
        if (!baris.length) baris = [[''].concat(fm.kolom.slice(1).map(function () { return ''; }))];
        var ukuran = [1400, 1300, 1200, 1100, 1000], Lf = null;
        for (var u = 0; u < ukuran.length; u++) { Lf = self.susun(fm, baris, ukuran[u], !!fm.sub); if (Lf.hal.length === 1 && !Lf.terlalu) { Lf.sz = ukuran[u]; break; } Lf.sz = ukuran[u]; }
        if (Lf.hal.length > 1) { Lf = self.susun(fm, baris, 1000, !!fm.sub); Lf.sz = 1000; }
        if (Lf.terlalu) catatanUkuran.push(fm.no);
        Lf.hal.forEach(function (idx, h) {
          var isi = (fm.sub ? self.kotakTeks(901, 154917, 1760473, 17000000, 369332, [{ t: fm.sub, sz: 1800 }]) : '') +
            self.tabel(902, fm.kolom, Lf.lebar, Lf.tinggiKepala, idx.map(function (i) { return baris[i]; }), idx.map(function (i) { return Lf.tinggi[i]; }), Lf.atas, Lf.sz);
          slides.push({ xml: self.slideIsi(kerangka, fm.no, fm.judul + (h ? ' (lanjutan)' : ''), isi), rels: relIsi });
        });
      });
      // penutup
      slides.push({ xml: teks('ppt/slides/slide3.xml'), rels: teks('ppt/slides/_rels/slide3.xml.rels') });

      // paket
      var out = {};
      Object.keys(f).forEach(function (n) { if (!/^ppt\/slides\//.test(n)) out[n] = f[n]; });
      var SL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide';
      slides.forEach(function (s, i) { out['ppt/slides/slide' + (i + 1) + '.xml'] = s.xml; out['ppt/slides/_rels/slide' + (i + 1) + '.xml.rels'] = s.rels; });
      out['ppt/presentation.xml'] = teks('ppt/presentation.xml').replace(/<p:sldIdLst>[\s\S]*?<\/p:sldIdLst>/, '<p:sldIdLst>' + slides.map(function (s, i) { return '<p:sldId id="' + (256 + i) + '" r:id="rIdS' + (i + 1) + '"/>'; }).join('') + '</p:sldIdLst>');
      out['ppt/_rels/presentation.xml.rels'] = teks('ppt/_rels/presentation.xml.rels').replace(/<Relationship [^>]*relationships\/slide"[^>]*\/>/g, '')
        .replace('</Relationships>', slides.map(function (s, i) { return '<Relationship Id="rIdS' + (i + 1) + '" Type="' + SL + '" Target="slides/slide' + (i + 1) + '.xml"/>'; }).join('') + '</Relationships>');
      out['[Content_Types].xml'] = teks('[Content_Types].xml').replace(/<Override PartName="\/ppt\/slides\/[^"]*"[^>]*\/>/g, '')
        .replace('</Types>', slides.map(function (s, i) { return '<Override PartName="/ppt/slides/slide' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>'; }).join('') + '</Types>');
      out['docProps/app.xml'] = teks('docProps/app.xml').replace(/<Slides>\d+<\/Slides>/, '<Slides>' + slides.length + '</Slides>');
      out['docProps/core.xml'] = teks('docProps/core.xml').replace(/<dc:title>[^<]*<\/dc:title>/, '<dc:title>' + xmlEsc('MERCUSUAR ' + d.periode_label + (d.judul ? ' · ' + d.judul : '')) + '</dc:title>');
      var urut = ['[Content_Types].xml', '_rels/.rels'].concat(Object.keys(out).filter(function (n) { return n !== '[Content_Types].xml' && n !== '_rels/.rels'; }).sort());
      return SpmDocx.zip(urut.map(function (n) { return { nama: n, data: out[n] }; })).then(function (b) {
        return { blob: new Blob([b], { type: self.MIME }), slide: slides.length, kecil: catatanUkuran };
      });
    });
  },
  unduh: function (d, opsi) {
    var self = this;
    if (typeof DecompressionStream === 'undefined') { Toast.awas('Peramban ini belum mendukung ekspor slide. Gunakan Chrome, Edge, Firefox atau Safari versi terbaru.'); return Promise.resolve(); }
    return fetch(this.TEMPLAT, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('Templat slide MERCUSUAR tidak ditemukan (' + r.status + ').'); return r.arrayBuffer(); })
      .then(function (buf) { return self.buat(d, buf, opsi); })
      .then(function (h) {
        unduhBlob(h.blob, 'MERCUSUAR_' + d.periode + '.pptx');
        API.panggil('audit.ekspor', { modul: 'LAPORAN', format: 'PPTX', ref: 'MERCUSUAR_' + d.periode, laporan: 'Rekap Mercusuar (slide)', baris: d.rows.length }, { diam: true }).catch(function () { });
        Toast.ok('Slide MERCUSUAR ' + d.periode_label + ' diunduh (' + h.slide + ' slide).');
      });
  }
};
if (typeof module !== 'undefined') module.exports = MercPptx;
