/* FLEETIQ — Laporan: 14 laporan siap ekspor (PDF/cetak ber-QR, Excel, Word, CSV, teks WhatsApp).
 * Satu baca per laporan (seluruh cakupan pengguna). Filter wilayah/kapal/status/periode dijalankan di klien:
 * ubah filter = 0 panggilan. Hanya periode Kepatuhan Tindak Lanjut dan kapal Riwayat Kapal yang dihitung server. */
'use strict';
var Laporan = {
  OPSI_GRUP: [['VALID', 'Valid / permanen'], ['AKAN', 'Akan kedaluwarsa'], ['KEDALUWARSA', 'Kedaluwarsa'], ['BELUM_ADA', 'Belum ada'], ['LAIN', 'Lainnya']],
  grup: function (s) { return s === 'VALID' || s === 'PERMANEN' ? 'VALID' : s === 'AKAN_KEDALUWARSA' ? 'AKAN' : s === 'KEDALUWARSA' ? 'KEDALUWARSA' : s === 'BELUM_ADA' ? 'BELUM_ADA' : 'LAIN'; },
  lolosKapal: function (kid, q) {
    if (q.kapal_id && kid !== q.kapal_id) return false;
    if (!q.cabang_id && !q.regional_id) return true;
    var k = Sesi.peta.kapal[kid]; if (!k) return false;
    if (q.cabang_id && k.cabang_id !== q.cabang_id) return false;
    if (q.regional_id && (Sesi.peta.cabang[k.cabang_id] || {}).regional_id !== q.regional_id) return false;
    return true;
  },
  periode: function (t, q) { t = String(t || '').slice(0, 10); if (q.dari && (!t || t < q.dari)) return false; if (q.sampai && (!t || t > q.sampai)) return false; return true; },
  sisaHtml: function (v) { return v == null || v === '' ? '<span class="redup">–</span>' : '<span style="color:' + (v < 0 ? 'var(--brick)' : v <= 30 ? '#8a6a10' : 'inherit') + '">' + angka(v, 0) + '</span>'; },
  hitungGrup: function (rows) { var o = { VALID: 0, AKAN: 0, KEDALUWARSA: 0, BELUM_ADA: 0, LAIN: 0 }; rows.forEach(function (r) { o[Laporan.grup(r.status)]++; }); return o; },

  /** Definisi laporan. kolom: { k, l, f (html), x (nilai ekspor), kls, nilai (urut) }. */
  J: {
    sertifikat_armada: {
      ikon: 'badge-check', desc: 'Masa berlaku setiap sertifikat kapal di seluruh armada, sisa hari, dan status.',
      filter: function (q) { return [pilihFilter('status', 'Status', Laporan.OPSI_GRUP, q.status), pilihFilter('kategori', 'Kategori', Object.keys(KATEGORI).filter(function (k) { return Sesi.boot.katalog_kapal.some(function (x) { return x.kategori === k; }); }).map(function (k) { return [k, KATEGORI[k]]; }), q.kategori),
        '<label class="cek" style="align-self:end;padding-bottom:9px"><input type="checkbox" name="wajib" data-ubah="cek"' + (q.wajib ? ' checked' : '') + '> Wajib saja</label>']; },
      baris: function (d, q) { return d.rows.filter(function (r) { return Laporan.lolosKapal(r.kapal_id, q) && (!q.status || Laporan.grup(r.status) === q.status) && (!q.kategori || (Sesi.peta.katKapal[r.kode] || {}).kategori === q.kategori) && (!q.wajib || r.wajib === 'YA'); }); },
      kpi: function (rows) { var g = Laporan.hitungGrup(rows); return [['Valid', g.VALID, 'laik'], ['Akan kedaluwarsa', g.AKAN, 'syarat'], ['Kedaluwarsa', g.KEDALUWARSA, 'tidak'], ['Belum ada', g.BELUM_ADA, 'tidak']]; },
      kolom: [
        { k: 'nama_kapal', l: 'Kapal', f: function (r) { return esc(namaKapalPendek(r.nama_kapal)); } },
        { k: 'nama', l: 'Sertifikat', f: function (r) { return '<span class="sel-utama">' + esc(r.nama) + '</span>' + (r.wajib === 'YA' ? '' : '<span class="sub">tidak wajib</span>'); } },
        { k: 'kategori', l: 'Kategori', nilai: function (r) { return (Sesi.peta.katKapal[r.kode] || {}).kategori || ''; }, f: function (r) { var k = (Sesi.peta.katKapal[r.kode] || {}).kategori; return esc(KATEGORI[k] || k || '–'); }, x: function (r) { var k = (Sesi.peta.katKapal[r.kode] || {}).kategori; return KATEGORI[k] || k || ''; } },
        { k: 'nomor', l: 'Nomor', f: function (r) { return esc(r.nomor || '–'); } },
        { k: 'tgl', l: 'Berlaku s.d.', f: function (r) { return '<span class="nowrap">' + tgl(r.tgl) + '</span>'; } },
        { k: 'sisa', l: 'Sisa hari', kls: 'angka', nilai: function (r) { return r.sisa == null ? 99999 : r.sisa; }, f: function (r) { return Laporan.sisaHtml(r.sisa); }, x: function (r) { return r.sisa == null ? '' : r.sisa; } },
        { k: 'status', l: 'Status', f: function (r) { return pil('dokumen', r.status); }, x: function (r) { return LABEL.dokumen[r.status] || r.status; } }
      ]
    },
    dokumen_kru: {
      ikon: 'users', desc: 'Dokumen wajib setiap kru di atas kapal (COC, COE, BST, MCU, dll.) dan kepatuhan per kapal.',
      filter: function (q) { return [pilihFilter('status', 'Status', Laporan.OPSI_GRUP, q.status), pilihFilter('kode_jabatan', 'Jabatan', opsiJabatan(), q.kode_jabatan)]; },
      baris: function (d, q) { return d.rows.filter(function (r) { return Laporan.lolosKapal(r.kapal_id, q) && (!q.status || Laporan.grup(r.status) === q.status) && (!q.kode_jabatan || r.kode_jabatan === q.kode_jabatan); }); },
      kpi: function (rows, d, q) {
        var kp = d.kepatuhan.filter(function (k) { return Laporan.lolosKapal(k.kapal_id, q) && k.persen != null; }), g = Laporan.hitungGrup(rows);
        var rata = kp.length ? Math.round(kp.reduce(function (n, k) { return n + k.persen; }, 0) / kp.length) : null;
        return [['Kepatuhan rata-rata', rata == null ? '–' : rata + '%', rata == null ? '' : rata >= 90 ? 'laik' : rata >= 75 ? 'syarat' : 'tidak'], ['Valid', g.VALID, 'laik'], ['Akan kedaluwarsa', g.AKAN, 'syarat'], ['Kedaluwarsa', g.KEDALUWARSA, 'tidak'], ['Belum ada', g.BELUM_ADA, 'tidak']];
      },
      kolom: [
        { k: 'nama_kru', l: 'Kru', f: function (r) { return '<span class="sel-utama">' + esc(r.nama_kru) + '</span><span class="sub">' + esc(r.jabatan) + '</span>'; }, x: function (r) { return r.nama_kru; } },
        { k: 'jabatan', l: 'Jabatan', kls: 'sembunyi-m', f: function (r) { return esc(r.jabatan); } },
        { k: 'nama_kapal', l: 'Kapal', f: function (r) { return esc(namaKapalPendek(r.nama_kapal)); } },
        { k: 'nama', l: 'Dokumen', f: function (r) { return esc(r.nama); } },
        { k: 'tgl', l: 'Berlaku s.d.', f: function (r) { return '<span class="nowrap">' + tgl(r.tgl) + '</span>'; } },
        { k: 'sisa', l: 'Sisa hari', kls: 'angka', nilai: function (r) { return r.sisa == null ? 99999 : r.sisa; }, f: function (r) { return Laporan.sisaHtml(r.sisa); }, x: function (r) { return r.sisa == null ? '' : r.sisa; } },
        { k: 'status', l: 'Status', f: function (r) { return pil('dokumen', r.status); }, x: function (r) { return LABEL.dokumen[r.status] || r.status; } }
      ],
      tambahan: function (d, q) {
        return [{ judul: 'Kepatuhan per kapal', rows: d.kepatuhan.filter(function (k) { return Laporan.lolosKapal(k.kapal_id, q); }), kolom: [
          { k: 'nama_kapal', l: 'Kapal', f: function (r) { return esc(r.nama_kapal); } },
          { k: 'jumlah_kru', l: 'Kru on board', kls: 'angka' },
          { k: 'persen', l: 'Kepatuhan', kls: 'angka', nilai: function (r) { return r.persen == null ? -1 : r.persen; }, f: function (r) { return persen(r.persen); }, x: function (r) { return r.persen == null ? '' : r.persen + '%'; } },
          { k: 'manajemen_bermasalah', l: 'Perwira manajemen bermasalah', kls: 'angka' },
          { k: 'jabatan_kosong', l: 'Jabatan inti kosong', urut: false, f: function (r) { return esc((r.jabatan_kosong || []).join(', ') || '–'); }, x: function (r) { return (r.jabatan_kosong || []).join(', '); } }
        ] }];
      }
    },
    buku_pelaut: {
      ikon: 'book-open', desc: 'Masa berlaku buku pelaut, posisi fisik buku, dan kru yang belum memiliki buku.',
      filter: function (q) { return [pilihFilter('status', 'Status', Laporan.OPSI_GRUP, q.status), pilihFilter('posisi', 'Posisi buku', opsiLabel('posisi'), q.posisi)]; },
      baris: function (d, q) { return d.rows.filter(function (r) { return (r.kapal_id ? Laporan.lolosKapal(r.kapal_id, q) : !q.kapal_id && !q.cabang_id && !q.regional_id) && (!q.status || Laporan.grup(r.status) === q.status) && (!q.posisi || r.posisi_buku === q.posisi); }); },
      kpi: function (rows) { var g = Laporan.hitungGrup(rows); return [['Buku pelaut', rows.length, ''], ['Akan kedaluwarsa', g.AKAN, 'syarat'], ['Kedaluwarsa', g.KEDALUWARSA, 'tidak'], ['Perlu ganti buku', hitung(rows, function (r) { return r.perlu_ganti_buku === 'YA'; }), 'syarat']]; },
      kolom: [
        { k: 'nama', l: 'Nama', f: function (r) { return '<span class="sel-utama">' + esc(r.nama) + '</span><span class="sub">' + esc(r.kode_pelaut || '') + '</span>'; }, x: function (r) { return r.nama; } },
        { k: 'kode_pelaut', l: 'Kode pelaut', kls: 'sembunyi-m' },
        { k: 'nomor_buku', l: 'Nomor buku' },
        { k: 'nama_kapal', l: 'Kapal', f: function (r) { return esc(namaKapalPendek(r.nama_kapal) || '–'); } },
        { k: 'tgl_kedaluwarsa', l: 'Berlaku s.d.', f: function (r) { return '<span class="nowrap">' + tgl(r.tgl_kedaluwarsa) + '</span>'; } },
        { k: 'sisa', l: 'Sisa hari', kls: 'angka', nilai: function (r) { return r.sisa == null ? 99999 : r.sisa; }, f: function (r) { return Laporan.sisaHtml(r.sisa); }, x: function (r) { return r.sisa == null ? '' : r.sisa; } },
        { k: 'posisi_buku', l: 'Posisi', f: function (r) { return pil('posisi', r.posisi_buku); }, x: function (r) { return LABEL.posisi[r.posisi_buku] || r.posisi_buku; } },
        { k: 'status', l: 'Status', f: function (r) { return pil('dokumen', r.status) + (r.perlu_ganti_buku === 'YA' ? ' <span class="lencana">ganti buku</span>' : ''); }, x: function (r) { return (LABEL.dokumen[r.status] || r.status) + (r.perlu_ganti_buku === 'YA' ? ' (perlu ganti buku)' : ''); } }
      ],
      tambahan: function (d, q) {
        return [{ judul: 'Kru tanpa buku pelaut', rows: d.tanpa_buku.filter(function (r) { return r.kapal_id ? Laporan.lolosKapal(r.kapal_id, q) : !q.kapal_id && !q.cabang_id && !q.regional_id; }), kolom: [
          { k: 'nama', l: 'Nama' }, { k: 'crew_id', l: 'ID kru' }, { k: 'nama_kapal', l: 'Kapal', f: function (r) { return esc(r.nama_kapal || 'Belum ditempatkan'); }, x: function (r) { return r.nama_kapal || 'Belum ditempatkan'; } }
        ] }];
      }
    },
    temuan: {
      ikon: 'triangle-alert', desc: 'Defect list dan non-conformity terpadu dari inspeksi, GI, laporan kerusakan, sea trial, docking, dan audit.', periode: 1,
      filter: function (q) { return [pilihFilter('status', 'Status', [['TERBUKA', 'Terbuka'], ['PENDING_VERIFICATION', 'Menunggu verifikasi'], ['CLOSED', 'Selesai'], ['LEWAT', 'Lewat batas waktu']], q.status),
        pilihFilter('klasifikasi', 'Klasifikasi', opsiLabel('klasifikasi'), q.klasifikasi),
        pilihFilter('sumber', 'Sumber', [['KDK', 'Inspeksi Kondisi Kapal'], ['SPM', 'Pemeriksaan SPM'], ['VOTE', 'VOTE'], ['GI', 'General Inspection'], ['LAPORAN_KERUSAKAN', 'Laporan kerusakan'], ['SEA_TRIAL', 'Sea trial'], ['DOCKING', 'Docking'], ['AUDIT', 'Audit']], q.sumber)]; },
      baris: function (d, q) {
        return d.rows.filter(function (r) {
          if (!Laporan.lolosKapal(r.kapal_id, q) || !Laporan.periode(r.dibuat_pada, q)) return false;
          if (q.status === 'TERBUKA' && !r.terbuka) return false; if (q.status === 'LEWAT' && !r.lewat) return false;
          if (q.status && q.status !== 'TERBUKA' && q.status !== 'LEWAT' && r.status !== q.status) return false;
          if (q.klasifikasi && r.klasifikasi !== q.klasifikasi) return false;
          if (q.sumber && (r.jenis_inspeksi || r.sumber) !== q.sumber) return false;
          return true;
        });
      },
      kpi: function (rows) { return [['Temuan', rows.length, ''], ['Terbuka', hitung(rows, function (r) { return r.terbuka; }), 'tidak'], ['Lewat batas', hitung(rows, function (r) { return r.lewat; }), 'syarat'], ['Selesai', hitung(rows, function (r) { return r.status === 'CLOSED'; }), 'laik']]; },
      kolom: function () {
        return Temuan.kolom().map(function (c) {
          var x = { uraian: function (t) { return t.uraian; }, sumber: function (t) { return t.jenis_inspeksi || LABEL.sumber[t.sumber] || t.sumber; }, klasifikasi: function (t) { return LABEL.klasifikasi[t.klasifikasi]; }, batas_waktu: function (t) { return t.batas_waktu || ''; }, status: function (t) { return LABEL.temuan[t.status] || t.status; } }[c.k];
          return Object.assign({}, c, x ? { x: x } : {});
        }).concat([{ k: 'temuan_id', l: 'ID', kls: 'sembunyi-m' }, { k: 'dibuat_pada', l: 'Dicatat', kls: 'sembunyi-m', f: function (t) { return tglPendek(t.dibuat_pada); }, x: function (t) { return String(t.dibuat_pada).slice(0, 10); } }, { k: 'pic', l: 'PIC', kls: 'sembunyi-m' }]);
      }
    },
    kepatuhan_tl: {
      ikon: 'clipboard-check', desc: 'Kecepatan dan ketepatan waktu penutupan temuan per kapal dalam periode tertentu.', periode: 'server',
      baris: function (d, q) { return d.rows.filter(function (r) { return Laporan.lolosKapal(r.kapal_id, q); }); },
      kpi: function (rows) {
        var t = rows.reduce(function (o, r) { o.total += r.total; o.closed += r.closed; o.tepat += r.tepat; o.lewat += r.lewat; return o; }, { total: 0, closed: 0, tepat: 0, lewat: 0 });
        var ps = t.total ? Math.round(t.closed / t.total * 100) : null, pt = t.closed ? Math.round(t.tepat / t.closed * 100) : null;
        return [['Temuan', t.total, ''], ['Selesai', ps == null ? '–' : ps + '%', ps == null ? '' : ps >= 80 ? 'laik' : ps >= 60 ? 'syarat' : 'tidak'], ['Tepat waktu', pt == null ? '–' : pt + '%', pt == null ? '' : pt >= 80 ? 'laik' : pt >= 60 ? 'syarat' : 'tidak'], ['Lewat batas', t.lewat, 'tidak']];
      },
      kolom: [
        { k: 'nama_kapal', l: 'Kapal', f: function (r) { return '<span class="sel-utama">' + esc(r.nama_kapal) + '</span>'; }, x: function (r) { return r.nama_kapal; } },
        { k: 'total', l: 'Total', kls: 'angka' }, { k: 'terbuka', l: 'Terbuka', kls: 'angka' }, { k: 'critical_terbuka', l: 'Critical terbuka', kls: 'angka' },
        { k: 'lewat', l: 'Lewat batas', kls: 'angka' }, { k: 'closed', l: 'Selesai', kls: 'angka' }, { k: 'tepat', l: 'Tepat waktu', kls: 'angka' },
        { k: 'persen_selesai', l: '% selesai', kls: 'angka', nilai: function (r) { return r.persen_selesai == null ? -1 : r.persen_selesai; }, f: function (r) { return persen(r.persen_selesai); }, x: function (r) { return r.persen_selesai == null ? '' : r.persen_selesai + '%'; } },
        { k: 'persen_tepat', l: '% tepat waktu', kls: 'angka', nilai: function (r) { return r.persen_tepat == null ? -1 : r.persen_tepat; }, f: function (r) { return persen(r.persen_tepat); }, x: function (r) { return r.persen_tepat == null ? '' : r.persen_tepat + '%'; } }
      ]
    },
    kelaiklautan: {
      ikon: 'shield-check', desc: 'Status LAIK / LAIK BERSYARAT / TIDAK LAIK setiap kapal, skor, dan kriteria pemicunya.',
      filter: function (q) { return [pilihFilter('status', 'Status', opsiLabel('kelaiklautan'), q.status), pilihFilter('operasi', 'Status operasi', opsiLabel('operasi'), q.operasi)]; },
      baris: function (d, q) { return d.rows.filter(function (r) { return Laporan.lolosKapal(r.kapal_id, q) && (!q.status || r.status === q.status) && (!q.operasi || r.status_operasi === q.operasi); }); },
      kpi: function (rows) { return [['LAIK', hitung(rows, function (r) { return r.status === 'LAIK'; }), 'laik'], ['LAIK BERSYARAT', hitung(rows, function (r) { return r.status === 'BERSYARAT'; }), 'syarat'], ['TIDAK LAIK', hitung(rows, function (r) { return r.status === 'TIDAK_LAIK'; }), 'tidak'], ['Kapal', rows.length, '']]; },
      kolom: [
        { k: 'nama_kapal', l: 'Kapal', f: function (r) { return '<a class="sel-utama" href="#/kapal/' + encodeURIComponent(r.kapal_id) + '">' + esc(r.nama_kapal) + '</a>'; }, x: function (r) { return r.nama_kapal; } },
        { k: 'status_operasi', l: 'Operasi', f: function (r) { return pil('operasi', r.status_operasi); }, x: function (r) { return LABEL.operasi[r.status_operasi] || r.status_operasi; } },
        { k: 'status', l: 'Kelaiklautan', nilai: function (r) { return { TIDAK_LAIK: 0, BERSYARAT: 1, LAIK: 2 }[r.status]; }, f: function (r) { return pil('kelaiklautan', r.status); }, x: function (r) { return LABEL.kelaiklautan[r.status] || r.status || ''; } },
        { k: 'skor', l: 'Skor', kls: 'angka', f: function (r) { return persen(r.skor); }, x: function (r) { return r.skor == null ? '' : r.skor; } },
        { k: 'pemicu', l: 'Pemicu', urut: false, f: function (r) { return r.pemicu.length ? r.pemicu.map(function (p) { return '<span class="sub" style="color:' + (p.status === 'TIDAK_LAIK' ? 'var(--brick)' : '#8a6a10') + '">• ' + esc(p.nama) + (p.nilai != null && p.nilai !== '' ? ' (' + esc(p.nilai) + (p.satuan ? ' ' + esc(p.satuan) : '') + ')' : '') + '</span>'; }).join('') : '<span class="redup">–</span>'; },
          x: function (r) { return r.pemicu.map(function (p) { return p.nama + (p.nilai != null && p.nilai !== '' ? ' (' + p.nilai + (p.satuan ? ' ' + p.satuan : '') + ')' : ''); }).join('; '); } }
      ],
      meta: function (d) { return [['Ambang LAIK', '≥ ' + d.ambang.laik], ['Ambang TIDAK LAIK', '< ' + d.ambang.tidak], ['Versi matriks', d.versi_matriks]]; }
    },
    inspeksi_rekap: {
      ikon: 'clipboard-list', desc: 'Rekap inspeksi (Kondisi Kapal, SPM, VOTE, General Inspection) dengan skor kepatuhan dan jumlah NOK.', periode: 1,
      filter: function (q) { return [pilihFilter('jenis', 'Jenis', opsiLabel('jenis_inspeksi'), q.jenis), pilihFilter('status', 'Status', opsiLabel('inspeksi').filter(function (x) { return x[0] !== 'BATAL'; }), q.status)]; },
      baris: function (d, q) { return d.rows.filter(function (r) { return Laporan.lolosKapal(r.kapal_id, q) && Laporan.periode(r.tgl_mulai, q) && (!q.jenis || r.jenis_inspeksi === q.jenis) && (!q.status || r.status === q.status); }); },
      kpi: function (rows) {
        var sk = rows.filter(function (r) { return r.skor_kepatuhan !== '' && r.skor_kepatuhan != null && r.status !== 'DRAFT'; }), rata = sk.length ? Math.round(sk.reduce(function (n, r) { return n + Number(r.skor_kepatuhan); }, 0) / sk.length) : null;
        return [['Inspeksi', rows.length, ''], ['Disetujui', hitung(rows, function (r) { return r.status === 'DISETUJUI' || r.status === 'ARSIP'; }), 'laik'], ['Skor rata-rata', rata == null ? '–' : rata + '%', rata == null ? '' : rata >= 85 ? 'laik' : rata >= 60 ? 'syarat' : 'tidak'], ['Total NOK', rows.reduce(function (n, r) { return n + (Number(r.jumlah_nok) || 0); }, 0), 'tidak']];
      },
      kolom: [
        { k: 'inspeksi_id', l: 'Nomor', f: function (r) { return '<a class="sel-utama" href="' + Inspeksi.href(r.inspeksi_id) + '">' + esc(r.inspeksi_id) + '</a><span class="sub">' + esc(LABEL.jenis_inspeksi[r.jenis_inspeksi] || r.jenis_inspeksi) + '</span>'; }, x: function (r) { return r.inspeksi_id; } },
        { k: 'jenis_inspeksi', l: 'Jenis', kls: 'sembunyi-m', f: function (r) { return esc(r.jenis_inspeksi); }, x: function (r) { return LABEL.jenis_inspeksi[r.jenis_inspeksi] || r.jenis_inspeksi; } },
        { k: 'nama_kapal', l: 'Kapal', f: function (r) { return esc(namaKapalPendek(r.nama_kapal)); } },
        { k: 'tgl_mulai', l: 'Tanggal', f: function (r) { return '<span class="nowrap">' + tgl(r.tgl_mulai) + '</span>'; } },
        { k: 'pelaksana_nama', l: 'Pelaksana', kls: 'sembunyi-m' },
        { k: 'skor_kepatuhan', l: 'Skor', kls: 'angka', nilai: function (r) { return r.skor_kepatuhan === '' ? -1 : Number(r.skor_kepatuhan); }, f: function (r) { return r.skor_kepatuhan === '' ? '–' : persen(r.skor_kepatuhan); } },
        { k: 'jumlah_nok', l: 'NOK', kls: 'angka' },
        { k: 'status', l: 'Status', f: function (r) { return pil('inspeksi', r.status); }, x: function (r) { return LABEL.inspeksi[r.status] || r.status; } }
      ]
    },
    safe_manning: {
      ikon: 'shield-check', desc: 'Jumlah awak on board dan ijazah dibandingkan Safe Manning Certificate setiap kapal.',
      filter: function (q) { return [pilihFilter('status', 'Status', [['OK', 'Memenuhi'], ['KURANG', 'Kurang orang'], ['IJAZAH', 'Ijazah kurang'], ['NA', 'Belum ada Safe Manning']], q.status)]; },
      st: function (e) { return !e ? 'NA' : e.kurang ? 'KURANG' : e.ijazah_kurang ? 'IJAZAH' : 'OK'; },
      baris: function (d, q) { var L = Laporan.J.safe_manning; return d.rows.filter(function (r) { return Laporan.lolosKapal(r.kapal_id, q) && (!q.status || L.st(r.evaluasi) === q.status); }); },
      kpi: function (rows) { var ada = rows.filter(function (r) { return r.evaluasi; }); return [['Kapal ber-Safe Manning', ada.length + '/' + rows.length, ''], ['Memenuhi', hitung(ada, function (r) { return r.evaluasi.patuh; }), 'laik'], ['Posisi kosong', ada.reduce(function (n, r) { return n + r.evaluasi.kurang; }, 0), 'tidak'], ['Ijazah di bawah minimum', ada.reduce(function (n, r) { return n + r.evaluasi.ijazah_kurang; }, 0), 'syarat']]; },
      kolom: [
        { k: 'nama_kapal', l: 'Kapal', f: function (r) { return '<span class="sel-utama">' + esc(r.nama_kapal) + '</span>'; } },
        { k: 'nomor', l: 'No. Safe Manning', nilai: function (r) { return r.evaluasi ? r.evaluasi.sm.nomor_dokumen : ''; }, f: function (r) { return r.evaluasi ? esc(r.evaluasi.sm.nomor_dokumen) + '<span class="sub">s.d. ' + tgl(r.evaluasi.sm.tgl_kedaluwarsa) + '</span>' : '<span class="redup">Belum ada</span>'; }, x: function (r) { return r.evaluasi ? r.evaluasi.sm.nomor_dokumen + ' (s.d. ' + r.evaluasi.sm.tgl_kedaluwarsa + ')' : 'Belum ada'; } },
        { k: 'min', l: 'Minimum', kls: 'angka', nilai: function (r) { return r.evaluasi ? r.evaluasi.jumlah_minimum : -1; }, f: function (r) { return r.evaluasi ? r.evaluasi.jumlah_minimum : '–'; }, x: function (r) { return r.evaluasi ? r.evaluasi.jumlah_minimum : ''; } },
        { k: 'onboard', l: 'On board', kls: 'angka', nilai: function (r) { return r.evaluasi ? r.evaluasi.jumlah_onboard : -1; }, f: function (r) { return r.evaluasi ? r.evaluasi.jumlah_onboard : '–'; }, x: function (r) { return r.evaluasi ? r.evaluasi.jumlah_onboard : ''; } },
        { k: 'kurang', l: 'Posisi kosong', kls: 'angka', nilai: function (r) { return r.evaluasi ? r.evaluasi.kurang : -1; }, f: function (r) { return r.evaluasi ? r.evaluasi.kurang : '–'; }, x: function (r) { return r.evaluasi ? r.evaluasi.kurang : ''; } },
        { k: 'ijazah', l: 'Ijazah kurang', kls: 'angka', nilai: function (r) { return r.evaluasi ? r.evaluasi.ijazah_kurang : -1; }, f: function (r) { return r.evaluasi ? r.evaluasi.ijazah_kurang : '–'; }, x: function (r) { return r.evaluasi ? r.evaluasi.ijazah_kurang : ''; } },
        { k: 'status', l: 'Status', nilai: function (r) { return Laporan.J.safe_manning.st(r.evaluasi); }, f: function (r) { var s = Laporan.J.safe_manning.st(r.evaluasi); return s === 'NA' ? '<span class="pil p-abu">Belum ada</span>' : pil('sm', s); }, x: function (r) { var s = Laporan.J.safe_manning.st(r.evaluasi); return s === 'NA' ? 'Belum ada' : LABEL.sm[s]; } }
      ],
      tambahan: function (d, q) {
        var rows = [];
        Laporan.J.safe_manning.baris(d, q).forEach(function (r) { if (r.evaluasi) r.evaluasi.baris.forEach(function (b) { rows.push(Object.assign({ nama_kapal: r.nama_kapal }, b)); }); });
        return [{ judul: 'Rincian per jabatan Safe Manning', rows: rows, kolom: [
          { k: 'nama_kapal', l: 'Kapal', f: function (r) { return esc(namaKapalPendek(r.nama_kapal)); } },
          { k: 'label', l: 'Jabatan', f: function (r) { return '<b>' + esc(r.label) + '</b>' + (r.uraian_dokumen ? '<span class="sub">' + esc(r.uraian_dokumen) + '</span>' : ''); } },
          { k: 'ijazah_label', l: 'Ijazah minimum', f: function (r) { return esc(r.ijazah_label || '–') + (r.ijazah_sumber === 'SARAN' ? ' <span class="lencana">saran</span>' : ''); }, x: function (r) { return (r.ijazah_label || '') + (r.ijazah_sumber === 'SARAN' ? ' (saran)' : ''); } },
          { k: 'jumlah_minimum', l: 'Min', kls: 'angka' }, { k: 'terisi', l: 'Terisi', kls: 'angka' }, { k: 'memenuhi', l: 'Memenuhi ijazah', kls: 'angka' },
          { k: 'kru', l: 'Kru', urut: false, f: function (r) { return esc(r.kru.map(function (c) { return c.nama + (c.ok ? '' : ' (' + c.alasan + ')'); }).join(', ')); }, x: function (r) { return r.kru.map(function (c) { return c.nama + (c.ok ? '' : ' (' + c.alasan + ')'); }).join(', '); } },
          { k: 'status', l: 'Status', f: function (r) { return pil('sm', r.status); }, x: function (r) { return LABEL.sm[r.status]; } }] }];
      }
    },
    inventaris: {
      ikon: 'package', desc: 'Kesiapan peralatan keselamatan, navigasi, pemadam, radio per kapal: kondisi, kedaluwarsa, dan servis.',
      filter: function (q) { return [pilihFilter('status', 'Kesiapan', [['SIAP', 'Siap'], ['PERHATIAN', 'Perlu perhatian'], ['TIDAK_SIAP', 'Tidak siap']], q.status), pilihFilter('kategori_inv', 'Kategori', opsiLabel('kategori_inv'), q.kategori_inv),
        '<label class="cek" style="align-self:end;padding-bottom:9px"><input type="checkbox" name="kritis" data-ubah="cek"' + (q.kritis ? ' checked' : '') + '> Kritis saja</label>']; },
      baris: function (d, q) { return d.rows.filter(function (r) {
        if (!Laporan.lolosKapal(r.kapal_id, q)) return false; if (q.kategori_inv && r.kategori !== q.kategori_inv) return false; if (q.kritis && !r.kritis) return false;
        if (q.status === 'SIAP' && !(r.siap && !r.masalah.length)) return false; if (q.status === 'PERHATIAN' && !(r.siap && r.masalah.length)) return false; if (q.status === 'TIDAK_SIAP' && r.siap) return false;
        return true; }); },
      kpi: function (rows) { return [['Item', rows.length, ''], ['Siap', hitung(rows, function (r) { return r.siap && !r.masalah.length; }), 'laik'], ['Perlu perhatian', hitung(rows, function (r) { return r.siap && r.masalah.length; }), 'syarat'], ['Tidak siap', hitung(rows, function (r) { return !r.siap; }), 'tidak']]; },
      kolom: function () { return Inventaris.kolom().map(function (c) {
        var x = { nama: function (r) { return r.nama + (r.kritis ? ' (kritis)' : ''); }, kondisi: function (r) { return LABEL.kondisi_inv[r.kondisi] || r.kondisi; }, siap: function (r) { return (r.siap ? (r.masalah.length ? 'Perlu perhatian' : 'Siap') : 'Tidak siap') + (r.masalah.length ? ': ' + r.masalah.join(', ') : ''); } }[c.k];
        return x ? Object.assign({}, c, { x: x }) : c; }); },
      tambahan: function (d, q) {
        return [{ judul: 'Kesiapan per kapal', rows: d.ringkas.filter(function (r) { return Laporan.lolosKapal(r.kapal_id, q); }), kolom: [
          { k: 'nama_kapal', l: 'Kapal' },
          { k: 'persen', l: 'Kesiapan', kls: 'angka', nilai: function (r) { return r.kesiapan ? r.kesiapan.persen : -1; }, f: function (r) { return r.kesiapan ? persen(r.kesiapan.persen) : 'NA'; }, x: function (r) { return r.kesiapan ? r.kesiapan.persen : 'NA'; } },
          { k: 'kritis', l: 'Kritis tidak siap', kls: 'angka', nilai: function (r) { return r.kesiapan ? r.kesiapan.kritis_tidak_siap : -1; }, f: function (r) { return r.kesiapan ? r.kesiapan.kritis_tidak_siap : '–'; }, x: function (r) { return r.kesiapan ? r.kesiapan.kritis_tidak_siap : ''; } },
          { k: 'kurang', l: 'Kurang dari minimal', urut: false, f: function (r) { return r.kesiapan ? esc(r.kesiapan.kurang.map(function (k) { return k.nama + ' ' + k.siap + '/' + k.minimal; }).join(', ')) : ''; }, x: function (r) { return r.kesiapan ? r.kesiapan.kurang.map(function (k) { return k.nama + ' ' + k.siap + '/' + k.minimal; }).join(', ') : ''; } }] }];
      }
    },
    pengadaan: {
      ikon: 'send', desc: 'Kebutuhan pengadaan dari inventaris, temuan, perawatan, dan docking beserta statusnya.', periode: 1,
      filter: function (q) { return [pilihFilter('status', 'Status', opsiLabel('pengadaan'), q.status), pilihFilter('prioritas', 'Prioritas', opsiLabel('prioritas'), q.prioritas)]; },
      baris: function (d, q) { return d.rows.filter(function (r) { return Laporan.lolosKapal(r.kapal_id, q) && Laporan.periode(r.tgl_diajukan, q) && (!q.status || r.status === q.status) && (!q.prioritas || r.prioritas === q.prioritas); }); },
      kpi: function (rows) { var j = rows.filter(function (r) { return ['DITERIMA', 'BATAL'].indexOf(r.status) < 0; }); return [['Berjalan', j.length, ''], ['Prioritas tinggi', hitung(j, function (r) { return r.prioritas === 'TINGGI'; }), 'tidak'], ['Diterima', hitung(rows, function (r) { return r.status === 'DITERIMA'; }), 'laik'], ['Perkiraan biaya berjalan', F2.rupiah(j.reduce(function (n, r) { return n + (Number(r.perkiraan_biaya) || 0); }, 0)), '']]; },
      kolom: function () { return Inventaris.kolomPengadaan().map(function (c) {
        var x = { uraian: function (r) { return r.uraian + ' [' + r.pengadaan_id + ', ' + r.sumber + (r.ref_id ? ' ' + r.ref_id : '') + ']'; }, jumlah: function (r) { return r.jumlah + ' ' + (r.satuan || ''); }, prioritas: function (r) { return LABEL.prioritas[r.prioritas]; }, status: function (r) { return LABEL.pengadaan[r.status] || r.status; } }[c.k];
        return x ? Object.assign({}, c, { x: x }) : c; }); }
    },
    perbaikan: {
      ikon: 'wrench', desc: 'Perbaikan kerusakan (terhubung ke temuan), kegiatan perawatan, dan rencana perawatan yang terlambat.', periode: 1,
      filter: function (q) { return [pilihFilter('status', 'Status', opsiLabel('perbaikan'), q.status), pilihFilter('lokasi', 'Dikerjakan di', opsiLabel('lokasi_prb'), q.lokasi)]; },
      baris: function (d, q) { return d.rows.filter(function (r) { return Laporan.lolosKapal(r.kapal_id, q) && Laporan.periode(r.tgl_diajukan, q) && (!q.status || r.status === q.status) && (!q.lokasi || r.lokasi === q.lokasi); }); },
      kpi: function (rows) { var sel = rows.filter(function (r) { return r.status === 'SELESAI' && r.umur != null; }); return [['Perbaikan', rows.length, ''], ['Berjalan', hitung(rows, function (r) { return ['SELESAI', 'DIBATALKAN'].indexOf(r.status) < 0; }), 'syarat'], ['Selesai', sel.length, 'laik'], ['Rata-rata lama (hari)', sel.length ? angka(sel.reduce(function (n, r) { return n + r.umur; }, 0) / sel.length) : '–', '']]; },
      kolom: function () { return Perawatan.kolomPerbaikan().map(function (c) {
        var x = { uraian_kerusakan: function (r) { return r.uraian_kerusakan + (r.peralatan ? ' [' + r.peralatan + ']' : ''); }, lokasi: function (r) { return LABEL.lokasi_prb[r.lokasi] || r.lokasi; }, status: function (r) { return LABEL.perbaikan[r.status] + (r.hasil ? ': ' + r.hasil : ''); } }[c.k];
        return x ? Object.assign({}, c, { x: x }) : c; }); },
      tambahan: function (d, q) {
        return [{ judul: 'Rencana perawatan terlambat', rows: d.rencana_terlambat.filter(function (r) { return Laporan.lolosKapal(r.kapal_id, q); }), kolom: Perawatan.kolomRencana().map(function (c) { return c.k === 'status' ? Object.assign({}, c, { x: function () { return 'Terlambat'; } }) : c; }) },
          { judul: 'Kegiatan perawatan', rows: d.kegiatan.filter(function (r) { return Laporan.lolosKapal(r.kapal_id, q) && Laporan.periode(r.tgl_selesai, q); }), kolom: Perawatan.kolomKegiatan().map(function (c) { return c.k === 'peralatan' ? Object.assign({}, c, { x: function (r) { return (r.peralatan || '') + ': ' + r.uraian; } }) : c; }) }];
      }
    },
    docking: {
      ikon: 'anchor', desc: 'Status docking setiap kapal, progres pekerjaan galangan, lama di dok, dan rekomendasi sea trial terbuka.',
      filter: function (q) { return [pilihFilter('status', 'Status', opsiLabel('docking'), q.status)]; },
      baris: function (d, q) { return d.rows.filter(function (r) { return Laporan.lolosKapal(r.kapal_id, q) && (!q.status || r.status === q.status); }); },
      kpi: function (rows, d, q) { return [['Docking', rows.length, ''], ['Berjalan', hitung(rows, function (r) { return ['SELESAI', 'BATAL', 'RENCANA'].indexOf(r.status) < 0; }), 'syarat'], ['Selesai', hitung(rows, function (r) { return r.status === 'SELESAI'; }), 'laik'], ['Sea trial terbuka', d.sea_trial.filter(function (r) { return Laporan.lolosKapal(r.kapal_id, q); }).length, 'tidak']]; },
      kolom: function () { return Docking.kolom().map(function (c) {
        var x = { nama_kapal: function (r) { return r.nama_kapal + ' (' + r.docking_id + ', ' + (LABEL.jenis_dck[r.jenis] || r.jenis) + ')'; }, tgl_naik_dok: function (r) { return r.tgl_naik_dok ? r.tgl_naik_dok + ' s.d. ' + (r.tgl_turun_dok || '…') + (r.lama_dok != null ? ' (' + r.lama_dok + ' hari)' : '') : 'Rencana ' + r.tgl_rencana_naik; }, progres_persen: function (r) { return (r.progres_persen || 0) + '% (' + r.pekerjaan_selesai + '/' + r.jumlah_pekerjaan + ')'; }, status: function (r) { return LABEL.docking[r.status]; } }[c.k];
        return x ? Object.assign({}, c, { x: x }) : c; }); },
      tambahan: function (d, q) {
        return [{ judul: 'Rekomendasi sea trial terbuka', rows: d.sea_trial.filter(function (r) { return Laporan.lolosKapal(r.kapal_id, q); }), kolom: [
          { k: 'nama_kapal', l: 'Kapal' }, { k: 'tanggal', l: 'Tanggal', f: function (r) { return tgl(r.tanggal); } }, { k: 'item_uji', l: 'Item uji' }, { k: 'rekomendasi', l: 'Rekomendasi' }, { k: 'temuan_id', l: 'Temuan' }] }];
      }
    },
    operasional: {
      ikon: 'fuel', desc: 'Trip, penumpang, kendaraan, jam mesin, dan konsumsi BBM per kapal (L/jam, L/NM) serta anomali konsumsi.', periode: 'server',
      baris: function (d, q) { return d.kapal.filter(function (r) { return Laporan.lolosKapal(r.kapal_id, q); }); },
      kpi: function (rows) { var s = function (k) { return rows.reduce(function (n, r) { return n + (Number(r[k]) || 0); }, 0); }; return [['Trip', angka(s('trip'), 0), ''], ['Penumpang', angka(s('penumpang'), 0), ''], ['Kendaraan', angka(s('kendaraan'), 0), ''], ['BBM terpakai (L)', angka(s('konsumsi'), 0), '']]; },
      kolom: function () { return Ops.kolomKapal().map(function (c) { return c.k === 'nama_kapal' ? Object.assign({}, c, { x: function (r) { return r.nama_kapal; } }) : c.k === 'rob_akhir' ? Object.assign({}, c, { x: function (r) { return r.rob_akhir == null ? '' : r.rob_akhir; } }) : c; }); },
      tambahan: function (d, q) { return [{ judul: 'Anomali konsumsi BBM', rows: d.anomali.filter(function (r) { return Laporan.lolosKapal(r.kapal_id, q); }), kolom: Ops.kolomAnomali() }]; }
    },
    riwayat_kapal: {
      ikon: 'history', desc: 'Riwayat lengkap satu kapal: data kapal, kelaiklautan, sertifikat, inspeksi, temuan, dan linimasa kejadian.', satuKapal: 1
    }
  },

  /** Kolom laporan (bisa fungsi agar dibangun setelah semua modul halaman dimuat). */
  kolom: function (L) { return typeof L.kolom === 'function' ? L.kolom() : L.kolom; },
  /** Payload server: hanya filter yang memang harus dihitung server. */
  payload: function (jenis, q) {
    var L = Laporan.J[jenis] || {}, f = {};
    if (L.periode === 'server') { if (q.dari) f.dari = q.dari; if (q.sampai) f.sampai = q.sampai; }
    if (L.satuKapal) f.kapal_id = q.kapal_id || '';
    return { jenis: jenis, filter: f };
  },
  /** Ringkasan filter aktif untuk kepala dokumen. */
  teksFilter: function (q) {
    var p = Sesi.peta, s = [];
    if (q.regional_id) s.push('Regional ' + ((p.regional[q.regional_id] || {}).nama || q.regional_id));
    if (q.cabang_id) s.push('Cabang ' + ((p.cabang[q.cabang_id] || {}).nama || q.cabang_id));
    if (q.kapal_id) s.push(Sesi.namaKapal(q.kapal_id));
    if (q.dari || q.sampai) s.push('Periode ' + (q.dari ? tgl(q.dari) : '…') + ' s.d. ' + (q.sampai ? tgl(q.sampai) : '…'));
    ['status', 'kategori', 'kode_jabatan', 'posisi', 'klasifikasi', 'sumber', 'jenis', 'operasi'].forEach(function (k) {
      if (!q[k]) return;
      var t = { kategori: KATEGORI[q[k]], kode_jabatan: (p.jabatan[q[k]] || {}).nama, posisi: LABEL.posisi[q[k]], klasifikasi: LABEL.klasifikasi[q[k]], sumber: LABEL.sumber[q[k]] || LABEL.jenis_inspeksi[q[k]], jenis: LABEL.jenis_inspeksi[q[k]], operasi: LABEL.operasi[q[k]] }[k];
      s.push(t || (Laporan.OPSI_GRUP.filter(function (x) { return x[0] === q[k]; })[0] || [])[1] || LABEL.kelaiklautan[q[k]] || LABEL.inspeksi[q[k]] || LABEL.temuan[q[k]] || q[k]);
    });
    if (q.wajib) s.push('wajib saja');
    return s.join(' · ') || 'Seluruh cakupan';
  },
  /** Filter wilayah: regional & cabang hanya bila cakupan pengguna lebih dari satu. */
  filterWilayah: function (q, kapalSaja) {
    var b = Sesi.boot, cab = {}, reg = {}, h = [];
    b.kapal.forEach(function (k) { if (k.cabang_id) { cab[k.cabang_id] = 1; var c = Sesi.peta.cabang[k.cabang_id]; if (c && c.regional_id) reg[c.regional_id] = 1; } });
    var nReg = Object.keys(reg), nCab = Object.keys(cab);
    if (!kapalSaja && nReg.length > 1) h.push(pilihFilter('regional_id', 'Regional', nReg.map(function (id) { return [id, (Sesi.peta.regional[id] || {}).nama || id]; }), q.regional_id, 'wilayah'));
    if (!kapalSaja && nCab.length > 1) h.push(pilihFilter('cabang_id', 'Cabang', nCab.filter(function (id) { return !q.regional_id || (Sesi.peta.cabang[id] || {}).regional_id === q.regional_id; }).map(function (id) { return [id, (Sesi.peta.cabang[id] || {}).nama || id]; }), q.cabang_id, 'wilayah'));
    var kapal = b.kapal.filter(function (k) { return Laporan.lolosKapal(k.kapal_id, { cabang_id: q.cabang_id, regional_id: q.regional_id }); });
    if (b.kapal.length > 1) h.push(pilihFilter('kapal_id', 'Kapal', kapal.map(function (k) { return [k.kapal_id, k.nama_kapal]; }), q.kapal_id, 'wilayah'));
    return h.join('');
  },
  filterPeriode: function (q) {
    return '<div class="fld"><label>Dari</label><input class="in" type="date" name="dari" value="' + esc(q.dari || '') + '" data-ubah="periode"></div>' +
      '<div class="fld"><label>Sampai</label><input class="in" type="date" name="sampai" value="' + esc(q.sampai || '') + '" data-ubah="periode"></div>';
  },
  /** Model dokumen ekspor dari kolom yang sama dengan pratinjau. */
  dok: function (jenis, d, rows, q, kepala) {
    var L = Laporan.J[jenis], kol = Laporan.kolom(L), ex = function (kol, rs) { return { kepala: kol.map(function (c) { return c.l; }), baris: rs.map(function (r) { return kol.map(function (c) { var v = c.x ? c.x(r) : r[c.k]; return v == null ? '' : v; }); }) }; };
    var bag = [{ judul: 'Ringkasan', kv: L.kpi(rows, d, q).map(function (k) { return [k[0], k[1]]; }) }, { judul: kepala.judul, waMaks: 50, tabel: ex(kol, rows) }];
    (L.tambahan ? L.tambahan(d, q) : []).forEach(function (t) { if (t.rows.length) bag.push({ judul: t.judul, waMaks: 30, tabel: ex(t.kolom, t.rows) }); });
    return { judul: kepala.judul, sub: kepala.perusahaan || '', lanskap: kol.length > 5, nama: kepala.judul.replace(/\s+/g, '_'),
      meta: [['Filter', Laporan.teksFilter(q)], ['Jumlah baris', rows.length]].concat(L.meta ? L.meta(d) : []).concat([['Dicetak oleh', kepala.dicetak_oleh], ['Dicetak pada', tglJam(kepala.dicetak_pada) + ' WIT']]),
      bagian: bag };
  },
  dokRiwayat: function (p, kepala) {
    var dok = Kapal.dokProfil(p);
    dok.judul = 'Riwayat Kapal ' + p.kapal.nama_kapal; dok.nama = 'Riwayat_' + p.kapal.nama_kapal;
    dok.meta = dok.meta.concat([['Dicetak oleh', kepala.dicetak_oleh], ['Dicetak pada', tglJam(kepala.dicetak_pada) + ' WIT']]);
    dok.bagian.push({ judul: 'Inspeksi (30 terakhir)', tabel: { kepala: ['Nomor', 'Jenis', 'Tanggal', 'Pelaksana', 'Skor', 'NOK', 'Status'], baris: p.inspeksi.map(function (x) { return [x.inspeksi_id, LABEL.jenis_inspeksi[x.jenis_inspeksi] || x.jenis_inspeksi, x.tgl, x.pelaksana, x.skor, x.nok, LABEL.inspeksi[x.status] || x.status]; }) } });
    var kru = (p.kru && p.kru.baris) || [];
    dok.bagian.push({ judul: 'Kru on board (kepatuhan dokumen ' + persen(p.kru && p.kru.persen) + ')', tabel: { kepala: ['Nama', 'Jabatan', 'Dokumen valid', 'Dokumen bermasalah'], baris: kru.map(function (r) {
      var sel = Object.keys(r.sel || {}), buruk = sel.filter(function (c) { return Laporan.grup(r.sel[c].s) !== 'VALID'; });
      return [r.nama, r.jabatan, (sel.length - buruk.length) + '/' + sel.length, buruk.map(function (c) { return ((Sesi.peta.katKru[c] || {}).nama || c) + ' (' + (LABEL.dokumen[r.sel[c].s] || r.sel[c].s) + ')'; }).join('; ')];
    }) } });
    dok.bagian.push({ judul: 'Linimasa', tabel: { kepala: ['Tanggal', 'Kejadian', 'Uraian', 'Ref'], baris: p.timeline.map(function (t) { return [t.tgl, String(t.jenis).replace(/_/g, ' '), t.judul, t.ref]; }) } });
    if (p.riwayat_kelaiklautan.length) dok.bagian.push({ judul: 'Riwayat kelaiklautan (120 hari)', tabel: { kepala: ['Tanggal', 'Status', 'Skor'], baris: p.riwayat_kelaiklautan.map(function (r) { return [r.tanggal, LABEL.kelaiklautan[r.status] || r.status, r.skor]; }) } });
    return dok;
  }
};

/* ---------------- Halaman Laporan: #/laporan (daftar) dan #/laporan/<jenis>?filter… ---------------- */
Router.daftar('laporan', {
  judul: function (ctx) { var j = ctx.param[0]; return j ? 'Laporan · ' + ({ sertifikat_armada: 'Sertifikat Armada', dokumen_kru: 'Dokumen Kru', buku_pelaut: 'Buku Pelaut', temuan: 'Temuan', kepatuhan_tl: 'Kepatuhan TL', kelaiklautan: 'Kelaiklautan', inspeksi_rekap: 'Rekap Inspeksi', safe_manning: 'Safe Manning', inventaris: 'Inventaris', pengadaan: 'Pengadaan', perbaikan: 'Perbaikan', docking: 'Docking', operasional: 'Operasional', riwayat_kapal: 'Riwayat Kapal' }[j] || j) : 'Laporan'; },
  kerangka: 'tabel',
  muat: function (q, param) {
    var j = param && param[0]; if (!j || !Laporan.J[j]) return [['laporan.daftar', {}]];
    if (Laporan.J[j].satuKapal && !(q.kapal_id || (Sesi.boot && Sesi.boot.kapal.length === 1))) return [['laporan.daftar', {}]];
    if (Laporan.J[j].satuKapal && !q.kapal_id) q = Object.assign({}, q, { kapal_id: Sesi.boot.kapal[0].kapal_id });
    return [['laporan.daftar', {}], ['laporan.data', Laporan.payload(j, q)]];
  },
  render: function (ctx) {
    var j = ctx.param[0];
    if (!j) return Hal.laporan._daftar(ctx);
    if (!Laporan.J[j]) { location.replace('#/laporan'); return; }
    return Hal.laporan._laporan(ctx, j);
  },
  _daftar: function (ctx) {
    return Q('laporan.daftar', {}).then(function (d) {
      if (ctx.basi()) return;
      ctx.el.innerHTML = '<div class="kepala-hal"><div><h1>Laporan</h1><p>Pilih laporan, atur filter, lalu ekspor ke PDF, Excel, Word, CSV, atau teks WhatsApp.</p></div></div>' +
        (d.boleh_ekspor ? '' : '<div class="kotak kotak-info mb">' + ikon('info') + '<div>Anda dapat melihat laporan, tetapi hak ekspor belum diberikan untuk peran Anda.</div></div>') +
        (d.laporan.length ? '<div class="grid g3 lap-grid">' + d.laporan.map(function (l) {
          var L = Laporan.J[l.id] || {};
          return '<a class="kartu lap-kartu" href="#/laporan/' + l.id + '">' + ikon(L.ikon || 'file-text', 'ik-l') + '<div><h3>' + esc(l.judul) + '</h3><p>' + esc(L.desc || '') + '</p></div>' + ikon('chevron-right', 'lap-panah') + '</a>';
        }).join('') + '</div>' : '<div class="kartu">' + Kosong.html('file-text', 'Belum ada laporan', 'Peran Anda belum memiliki akses ke modul yang dilaporkan.') + '</div>') +
        '<p class="redup kecil mt">Laporan satu inspeksi (dengan QR verifikasi) dicetak dari halaman detail inspeksi atau General Inspection.</p>';
    });
  },
  _laporan: function (ctx, j) {
    var L = Laporan.J[j], q = ctx.q;
    if (L.satuKapal && !q.kapal_id && Sesi.boot.kapal.length === 1) q.kapal_id = Sesi.boot.kapal[0].kapal_id;
    var butuhKapal = L.satuKapal && !q.kapal_id;
    return Promise.all([Q('laporan.daftar', {}), butuhKapal ? null : Q('laporan.data', Laporan.payload(j, q))]).then(function (h) {
      if (ctx.basi()) return;
      var info = h[0], res = h[1], judul = ((info.laporan.filter(function (x) { return x.id === j; })[0]) || {}).judul || (res && res.kepala.judul) || 'Laporan';
      var kepalaHal = '<div class="kepala-hal"><div><div class="remah"><a href="#/laporan">Laporan</a>' + ikon('chevron-right') + '<span>' + esc(judul) + '</span></div><h1>' + esc(judul) + '</h1><p>' + esc(L.desc) + '</p></div><div class="baris bungkus">' +
        '<button class="tbl" data-aksi="segarkan">' + ikon('refresh-cw') + 'Segarkan</button>' + (info.boleh_ekspor ? '<button class="tbl tbl-utama" data-aksi="ekspor"' + (butuhKapal ? ' disabled' : '') + '>' + ikon('download') + 'Ekspor</button>' : '') + '</div></div>';
      ctx.aksi.segarkan = function (el) { if (butuhKapal) return; sibuk(el, Q('laporan.data', Laporan.payload(j, ctx.q), { paksa: true })).then(function () { ctx.muatUlang(); Toast.ok('Data diperbarui.'); }).catch(Toast.galat.bind(Toast)); };

      /* ----- Riwayat kapal: pilih kapal → profil lengkap ----- */
      if (L.satuKapal) {
        ctx.el.innerHTML = kepalaHal + '<div class="kartu filter-bar mb">' + pilihFilter('kapal_id', 'Kapal', opsiKapal(), q.kapal_id, 'kapal').replace('<option value="">Semua</option>', '<option value="">— Pilih kapal —</option>') + '</div><div data-isi></div>';
        ctx.aksi.kapal = function (el) { ctx.pergi({ kapal_id: el.value }); };
        if (butuhKapal) { $('[data-isi]', ctx.el).innerHTML = '<div class="kartu">' + Kosong.html('ship', 'Pilih kapal', 'Pilih kapal di atas untuk menyusun riwayatnya.') + '</div>'; return; }
        var p = res.data, k = p.kapal, kl = p.kelaiklautan || {};
        var tb = function (kepala, baris, kosongTeks) { return baris.length ? '<div class="tabel-wadah m-polos"><table class="tb tb-padat kartu-m"><thead><tr>' + kepala.map(function (x) { return '<th>' + esc(x) + '</th>'; }).join('') + '</tr></thead><tbody>' + baris.map(function (r) { return '<tr>' + r.map(function (c, i) { return '<td data-l="' + esc(kepala[i]) + '">' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>' : '<p class="redup">' + esc(kosongTeks) + '</p>'; };
        var seksi = function (ik, judul, isi, kanan) { return '<section class="kartu mb"><div class="kartu-kepala"><h3>' + ikon(ik) + esc(judul) + '</h3>' + (kanan || '') + '</div><div class="kartu-isi">' + isi + '</div></section>'; };
        var kru = (p.kru && p.kru.baris) || [];
        $('[data-isi]', ctx.el).innerHTML =
          '<div class="grid g4 kpi-grid mb"><div class="kartu kpi ' + ({ LAIK: 'laik', BERSYARAT: 'syarat', TIDAK_LAIK: 'tidak' }[kl.status] || '') + '"><b>' + persen(kl.skor) + '</b><span>' + esc(LABEL.kelaiklautan[kl.status] || 'Belum dihitung') + '</span></div>' +
          '<div class="kartu kpi"><b>' + p.sertifikat.filter(function (s) { return Laporan.grup(s.status) === 'VALID'; }).length + '/' + p.sertifikat.length + '</b><span>Sertifikat valid</span></div>' +
          '<div class="kartu kpi tidak"><b>' + p.temuan.filter(function (t) { return t.terbuka; }).length + '</b><span>Temuan terbuka</span></div>' +
          '<div class="kartu kpi"><b>' + persen(p.kru && p.kru.persen) + '</b><span>Kepatuhan kru</span></div></div>' +
          seksi('ship', 'Data kapal', '<div class="dl">' + p.meta.kolom.filter(function (c) { return !kosong(k[c.k]); }).map(function (c) { return '<div><dt>' + esc(c.label) + '</dt><dd>' + esc(k[c.k]) + '</dd></div>'; }).join('') + '</div>', '<a class="tebal kecil" href="#/kapal/' + encodeURIComponent(k.kapal_id) + '" style="color:var(--maroon)">Buka profil ' + ikon('arrow-right', 'ik-s') + '</a>') +
          '<div class="grid g2">' + seksi('history', 'Linimasa', p.timeline.length ? '<div class="lini">' + p.timeline.slice(0, 15).map(function (t) { return '<div><div class="kartu"><b>' + esc(t.judul) + '</b><small class="redup" style="display:block">' + tgl(t.tgl) + ' · ' + esc(String(t.jenis).replace(/_/g, ' ').toLowerCase()) + '</small></div></div>'; }).join('') + '</div>' : '<p class="redup">Belum ada kejadian.</p>') +
          seksi('users', 'Kru on board', tb(['Nama', 'Jabatan', 'Dokumen'], kru.map(function (r) { var sel = Object.keys(r.sel || {}), ok = sel.filter(function (c) { return Laporan.grup(r.sel[c].s) === 'VALID'; }).length; return [esc(r.nama), esc(r.jabatan), '<span style="color:' + (ok < sel.length ? 'var(--brick)' : 'inherit') + '">' + ok + '/' + sel.length + '</span>']; }), 'Tidak ada kru on board.')) + '</div>' +
          seksi('badge-check', 'Sertifikat', tb(['Sertifikat', 'Nomor', 'Berlaku s.d.', 'Sisa', 'Status'], p.sertifikat.map(function (s) { return [esc(s.nama_jenis), esc(s.nomor || '–'), tgl(s.tgl_kedaluwarsa), Laporan.sisaHtml(s.sisa), pil('dokumen', s.status)]; }), 'Belum ada sertifikat.')) +
          seksi('clipboard-check', 'Inspeksi', tb(['Nomor', 'Jenis', 'Tanggal', 'Skor', 'NOK', 'Status'], p.inspeksi.map(function (x) { return ['<a href="' + Inspeksi.href(x.inspeksi_id) + '">' + esc(x.inspeksi_id) + '</a>', esc(x.jenis_inspeksi), tgl(x.tgl), x.skor === '' ? '–' : persen(x.skor), esc(x.nok), pil('inspeksi', x.status)]; }), 'Belum ada inspeksi.')) +
          seksi('triangle-alert', 'Temuan', tb(['Temuan', 'Klasifikasi', 'Batas', 'Status'], p.temuan.slice(0, 60).map(function (t) { return ['<a href="#/temuan?buka=' + encodeURIComponent(t.temuan_id) + '">' + esc(t.uraian) + '</a>', klas(t.klasifikasi), tgl(t.batas_waktu), pil('temuan', t.status)]; }), 'Belum ada temuan.'));
        ctx.aksi.ekspor = function (el) { Ekspor.menu(el, function () { return Laporan.dokRiwayat(p, res.kepala); }, { modul: 'LAPORAN', ref: k.kapal_id }); };
        return;
      }

      /* ----- Laporan tabel ----- */
      var d = res.data, kol = Laporan.kolom(L);
      ctx.el.innerHTML = kepalaHal +
        '<div class="kartu filter-bar mb">' + Laporan.filterWilayah(q) + (L.filter ? L.filter(q).join('') : '') + (L.periode ? Laporan.filterPeriode(q) : '') +
          '<button class="tbl tbl-kecil tbl-hantu" data-aksi="reset">' + ikon('rotate-ccw', 'ik-s') + 'Reset</button></div>' +
        '<div class="grid g4 kpi-grid mb" data-kpi></div>' +
        '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('table') + 'Pratinjau</h3><span class="redup kecil" data-info></span></div><div class="kartu-isi" data-tabel></div></section><div data-tambahan></div>';
      var tabel = Tabel.pasang($('[data-tabel]', ctx.el), { id: 'lap-' + j, rows: [], kolom: kol, padat: true, kosong: Kosong.html('list-filter', 'Tidak ada data', 'Tidak ada baris yang cocok dengan filter ini.') });
      var tambahan = [];
      var gambar = function () {
        var rows = L.baris(d, q);
        $('[data-kpi]', ctx.el).innerHTML = L.kpi(rows, d, q).map(function (x) { return '<div class="kartu kpi ' + x[2] + '"><b>' + (typeof x[1] === 'number' ? angka(x[1], 0) : esc(x[1])) + '</b><span>' + esc(x[0]) + '</span></div>'; }).join('');
        $('[data-info]', ctx.el).textContent = Laporan.teksFilter(q);
        tabel.set(rows);
        var tb = $('[data-tambahan]', ctx.el); tambahan = L.tambahan ? L.tambahan(d, q) : [];
        tb.innerHTML = tambahan.map(function (t, i) { return '<section class="kartu mt"><div class="kartu-kepala"><h3>' + esc(t.judul) + '</h3><span class="redup kecil">' + t.rows.length + ' baris</span></div><div class="kartu-isi" data-tb="' + i + '"></div></section>'; }).join('');
        tambahan.forEach(function (t, i) { Tabel.pasang($('[data-tb="' + i + '"]', tb), { id: 'lap-' + j + '-' + i, rows: t.rows, kolom: t.kolom, padat: true, batas: 50, kosong: '<p class="redup">Tidak ada data.</p>' }); });
        return rows;
      };
      var ubah = function (p, ulangFilter) {
        gantiQ(ctx, Object.assign({}, q, p)); q = ctx.q;
        if (ulangFilter) { ctx.muatUlang(); return; }       // daftar pilihan bergantung (cabang → kapal) digambar ulang dari cache: 0 panggilan
        gambar();
      };
      ctx.aksi.saring = function (el) { var p = {}; p[el.name] = el.value; ubah(p); };
      ctx.aksi.cek = function (el) { var p = {}; p[el.name] = el.checked ? '1' : ''; ubah(p); };
      ctx.aksi.wilayah = function (el) {
        var p = {}; p[el.name] = el.value;
        if (el.name === 'regional_id') { p.cabang_id = ''; p.kapal_id = ''; } if (el.name === 'cabang_id') p.kapal_id = '';
        ubah(p, el.name !== 'kapal_id');
      };
      ctx.aksi.periode = function (el) {
        var p = {}; p[el.name] = el.value;
        if (L.periode === 'server') { ctx.pergi(Object.assign({}, q, p)); return; }   // periode dihitung server: 1 panggilan
        ubah(p);
      };
      ctx.aksi.reset = function () { var server = L.periode === 'server' && (q.dari || q.sampai); gantiQ(ctx, {}); q = ctx.q; if (server) ctx.pergi({}); else ctx.muatUlang(); };
      ctx.aksi.ekspor = function (el) { Ekspor.menu(el, function () { return Laporan.dok(j, d, L.baris(d, q), q, Object.assign({}, res.kepala, { judul: judul })); }, { modul: 'LAPORAN', ref: j }); };
      gambar();
    });
  }
});
