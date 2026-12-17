/* FLEETIQ — Administrasi: Master Data (+ impor katalog & data migrasi), Pengguna & Hak Akses, Audit Log,
 * Pengaturan (umum, notifikasi email/WA, matriks kelaiklautan, template checklist, sistem), Notifikasi, Akun.
 * Pola sama dengan halaman lain: satu baca per halaman, filter di klien, tulis = 1 panggilan (data layar ikut di _sesudah). */
'use strict';
var MODUL_LABEL = { DASHBOARD: 'Dashboard', MASTER: 'Master Data', KAPAL: 'Kapal', SERTIFIKAT: 'Sertifikat Kapal', KRU: 'Kru', BUKU_PELAUT: 'Buku Pelaut', INSPEKSI: 'Inspeksi & GI', TEMUAN: 'Temuan',
  INVENTARIS: 'Inventaris (F2)', PERAWATAN: 'Perawatan (F2)', DOCKING: 'Docking (F2)', OPERASIONAL: 'Operasional (F2)', LAPORAN: 'Laporan', NOTIFIKASI: 'Notifikasi', PENGGUNA: 'Pengguna', AUDIT: 'Audit Log', PENGATURAN: 'Pengaturan', SAFETY: 'Safety Matter', AUTH: 'Login' };
var IZIN_LABEL = { lihat: 'Lihat', tambah: 'Tambah', ubah: 'Ubah', hapus: 'Hapus', setujui: 'Setujui', ekspor: 'Ekspor' };

var Admin = {
  /** Tulis yang mengubah isi boot (kapal, jabatan, katalog, konfigurasi publik): boot ikut di _sesudah → tetap 1 panggilan. */
  sesudahBoot: function (tambahan) { return sesudahPlus([['auth.boot', {}]].concat(tambahan || [])); },
  terapkanBoot: function () { if (!Data.ada('auth.boot', {})) return Promise.resolve(); return Q('auth.boot', {}).then(function (b) { Sesi.terapkanBoot(b); Shell.gambarMenu(); }); },
  /** Pengurai CSV kecil (tanda kutip, koma/titik koma, CRLF, BOM). Hasil: array objek per nama kolom. */
  csv: function (teks) {
    teks = String(teks || '').replace(/^﻿/, '');
    var baris1 = teks.slice(0, teks.indexOf('\n') < 0 ? teks.length : teks.indexOf('\n')), sep = baris1.indexOf(';') >= 0 && baris1.indexOf(',') < 0 ? ';' : ',';
    var baris = [], sel = [], v = '', kutip = false;
    for (var i = 0; i < teks.length; i++) {
      var c = teks[i];
      if (kutip) { if (c === '"') { if (teks[i + 1] === '"') { v += '"'; i++; } else kutip = false; } else v += c; continue; }
      if (c === '"') kutip = true;
      else if (c === sep) { sel.push(v); v = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && teks[i + 1] === '\n') i++; sel.push(v); baris.push(sel); sel = []; v = ''; }
      else v += c;
    }
    if (v !== '' || sel.length) { sel.push(v); baris.push(sel); }
    var h = (baris.shift() || []).map(function (s) { return String(s).trim(); });
    return baris.filter(function (r) { return r.some(function (x) { return String(x).trim() !== ''; }); })
      .map(function (r) { var o = {}; h.forEach(function (k, j) { if (k) o[k] = r[j] == null ? '' : String(r[j]).trim(); }); return o; });
  },
  /** Navigasi tab bergaris (tautan = prefetch saat kursor mendekat). */
  tab: function (dasar, tabs, aktif) {
    return '<nav class="tab-garis">' + tabs.map(function (t) { return '<a href="#/' + dasar + '/' + t[0] + '" class="' + (t[0] === aktif ? 'aktif' : '') + '">' + (t[2] ? ikon(t[2], 'ik-s') + ' ' : '') + esc(t[1]) + '</a>'; }).join('') + '</nav>';
  },
  json: function (s) { if (s && typeof s === 'object') return s; try { return s ? JSON.parse(s) : null; } catch (e) { return null; } },
  ringkasHasil: function (r) {
    if (!r || typeof r !== 'object') return String(r == null ? '' : r);
    return Object.keys(r).filter(function (k) { return typeof r[k] !== 'object'; }).map(function (k) { return k.replace(/_/g, ' ') + ': ' + r[k]; }).join(' · ') || 'Selesai.';
  }
};

/* ============================ MASTER DATA ============================ */
var Master = {
  ENT: [['kapal', 'Kapal', 'ship'], ['regional', 'Regional', 'map-pin'], ['cabang', 'Cabang', 'building-2'], ['pelabuhan', 'Pelabuhan', 'anchor'], ['jabatan', 'Jabatan', 'users'],
    ['katalog_kapal', 'Katalog Sertifikat Kapal', 'badge-check'], ['katalog_kru', 'Katalog Sertifikat Kru', 'book-user'], ['regulasi', 'Regulasi', 'book-open'], ['katalog_inventaris', 'Katalog Inventaris', 'package'], ['area_lokasi', 'Area / Lokasi', 'map-pinned'], ['item_sea_trial', 'Item Sea Trial', 'ship-wheel'], ['impor', 'Impor Data', 'file-up']],
  KATALOG: [['REGULASI', 'regulasi.csv', 'Regulasi'], ['PILAR', 'pilar_kelaiklautan.csv', 'Pilar kelaiklautan'], ['JABATAN', 'jabatan.csv', 'Jabatan & urutan sijil'],
    ['KAPAL', 'kapal_id.csv', 'Kapal (kode baku VSL-XXX)'], ['KATALOG_SERTIFIKAT_KAPAL', 'katalog_sertifikat_kapal.csv', 'Katalog sertifikat kapal'],
    ['KATALOG_SERTIFIKAT_KRU', 'katalog_sertifikat_kru.csv', 'Katalog sertifikat kru'], ['ITEM_CHECKLIST', 'checklist_item_master.csv', 'Item checklist KDK, SPM, VOTE, GI'], ['KATALOG_INVENTARIS', 'katalog_inventaris.csv', 'Katalog inventaris & peralatan']],
  DATA: [['KAPAL_DETAIL', '1_kapal_detail.csv', 'Data kapal (detail)'], ['SERTIFIKAT_KAPAL', '2_sertifikat_kapal.csv', 'Sertifikat kapal'], ['KRU', '3_kru.csv', 'Kru'],
    ['PENEMPATAN_KRU', '4_penempatan_kru.csv', 'Penempatan kru'], ['SERTIFIKAT_KRU', '5_sertifikat_kru.csv', 'Sertifikat kru'], ['BUKU_PELAUT', '6_buku_pelaut.csv', 'Buku pelaut'],
    ['AKUN_BUKU_PELAUT', '6b_akun_buku_pelaut.csv', 'Akun buku pelaut online (email & username, tanpa sandi)'],
    ['TEMUAN_AUDIT', '7_temuan_audit_gi.csv', 'Temuan audit eksternal (GI)'], ['TEMUAN_K4L', '8_temuan_k4l.csv', 'Temuan audit internal (K4L)'], ['TEMUAN_DOK', '9_temuan_dok.csv', 'Temuan pemeriksaan docking (sheet Dok)'], ['PKL_KRU', 'pkl_kru.csv', 'PKL (opsional)'], ['SAFE_MANNING', 'safe_manning.csv', 'Safe Manning (tersedia di data/ situs)'],
    ['OPS_PERJALANAN', 'ops_perjalanan.csv', 'Operasional: perjalanan (cadangan sinkron)'], ['OPS_BBM', 'ops_bbm.csv', 'Operasional: ROB / BBM (cadangan sinkron)']],
  awal: function () { return Sesi.boleh('KAPAL', 'lihat') ? 'kapal' : 'regional'; },
  /** Field formulir dari meta entitas (dipakai juga oleh tombol "Ubah data kapal"). */
  fields: function (d, id) {
    var grup = '', out = [];
    d.meta.kolom.forEach(function (c) {
      if (c.grup && c.grup !== grup) { grup = c.grup; out.push({ t: 'grup', l: grup }); }
      var f = { k: c.k, l: c.label, w: c.wajib, t: c.tipe === 'kode' ? 'kode' : c.tipe === 'angka' ? 'angka' : c.tipe === 'tanggal' ? 'tanggal' : c.tipe === 'panjang' ? 'panjang' : c.tipe === 'email' ? 'email' : 'teks' };
      if (c.tipe.indexOf('pilih:') === 0) { f.t = 'pilih'; f.o = c.tipe.slice(6).split(','); if (d.kelompok && c.k === 'kelompok') f.o = f.o.map(function (v) { return [v, d.kelompok[v] || v]; }); }
      // v2.15: kolom Data Kapal yang diisi otomatis dari menu Docking
      if (c.k === 'tgl_docking_berikut') f.b = 'Otomatis dari Rencana Docking (menu Docking). Bila diubah di sini, rencana naik dok docking yang masih Rencana ikut bergeser.';
      if (c.k === 'tgl_docking_terakhir') f.b = 'Otomatis dari tanggal naik dok terakhir di menu Docking.';
      if (c.k === 'tgl_special_survey_terakhir') f.b = 'Otomatis dari docking berjenis Special Survey.';
      if (c.k === 'kata_kunci') f.b = 'Pisahkan dengan koma. Dipakai untuk usulan area otomatis (item checklist & impor temuan).';
      if (c.tipe.indexOf('ref:') === 0) { f.t = 'pilih'; f.o = (d.refs[c.tipe.slice(4)] || []).map(function (o) { return [o.v, o.t]; }); }
      if (c.k === d.meta.pk) { f.p = d.meta.contohId; f.nonaktif = !!id; f.b = id ? 'Kode tidak dapat diubah.' : (d.meta.kodeOtomatis ? 'Kosongkan untuk kode otomatis dari nama. ' : '') + 'Contoh format: ' + d.meta.contohId; }
      out.push(f);
    });
    return out;
  },
  /** Tambah / ubah satu baris master. d = hasil data.list (opsional, diambil dari cache bila ada). */
  form: function (entitas, id, d) {
    if (!d) return Q('data.list', { entitas: entitas }).then(function (x) { Master.form(entitas, id, x); }).catch(Toast.galat.bind(Toast));
    var pk = d.meta.pk, row = id ? d.rows.filter(function (r) { return r[pk] === id; })[0] || {} : {}, nonaktif = row.aktif === 'TIDAK';
    var bolehSimpan = id ? d.boleh.ubah : d.boleh.tambah;
    var rec = Laci.buka({ judul: (id ? 'Ubah ' : 'Tambah ') + d.meta.judul.toLowerCase(), lebar: 'lebar', laci: true, atas: id ? '<span class="redup kecil">' + esc(id) + '</span>' : '',
      isi: (nonaktif ? '<div class="kotak kotak-peringatan mb">' + ikon('circle-alert') + '<div>Data ini nonaktif dan tidak muncul di pilihan.</div></div>' : '') + '<form novalidate>' + Form.html(Master.fields(d, id), row) + '</form>',
      kaki: (id && d.boleh.hapus && !d.meta.tanpaAktif ? '<button class="tbl ' + (nonaktif ? '' : 'tbl-hantu') + '" data-aksi="status" style="margin-right:auto' + (nonaktif ? '' : ';color:var(--brick)') + '">' + ikon(nonaktif ? 'rotate-ccw' : 'circle-x') + (nonaktif ? 'Aktifkan' : 'Nonaktifkan') + '</button>' : '') +
        '<button class="tbl" data-aksi="tutup">' + (bolehSimpan ? 'Batal' : 'Tutup') + '</button>' + (bolehSimpan ? '<button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>' : ''),
      aksi: {
        simpan: function (btn) {
          var f = $('form', rec.el); if (!Form.cekWajib(f)) return; var data = Form.baca(f); if (id) data[pk] = id;
          sibuk(btn, T('data.simpan', { entitas: entitas, id: id || '', data: data }, { sesudah: Admin.sesudahBoot([['data.list', { entitas: entitas }]]) })).then(function (r) {
            var sk = r && r.sinkron;
            rec.tutup(); Admin.terapkanBoot(); segarkanHalaman(); Toast.ok(d.meta.judul + ' tersimpan.' + (sk && sk.docking_ikut ? ' Rencana naik dok ' + sk.docking_ikut + ' di menu Docking ikut disesuaikan.' : ''));
          }).catch(function (er) { if (!Form.galat(f, er)) Toast.galat(er); });
        },
        status: function (btn) {
          Laci.konfirmasi({ judul: nonaktif ? 'Aktifkan data?' : 'Nonaktifkan data?', pesan: nonaktif ? 'Data akan muncul kembali di pilihan.' : 'Data tidak dihapus (riwayat tetap utuh), hanya disembunyikan dari pilihan baru.', bahaya: !nonaktif, ya: nonaktif ? 'Aktifkan' : 'Nonaktifkan' }).then(function (ok) {
            if (!ok) return;
            sibuk(btn, T('data.status', { entitas: entitas, id: id, aktif: nonaktif }, { sesudah: Admin.sesudahBoot([['data.list', { entitas: entitas }]]) })).then(function () { rec.tutup(); Admin.terapkanBoot(); segarkanHalaman(); Toast.ok(nonaktif ? 'Data diaktifkan.' : 'Data dinonaktifkan.'); }).catch(Toast.galat.bind(Toast));
          });
        }
      } });
    if (!bolehSimpan) $$('input,select,textarea', rec.el).forEach(function (x) { x.disabled = true; });
  },

  /* ---------- Impor ---------- */
  /** Kirim baris per potongan (400) agar tiap eksekusi GAS jauh di bawah 6 menit. */
  kirimPotongan: function (aksi, dasar, rows, dryRun, kemajuan) {
    var P = 400, total = { tambah: 0, ubah: 0, lewati: 0, galat: [], inspeksi: 0 }, i = 0, kunciI = {};
    var satu = function () {
      if (i >= rows.length) return Promise.resolve(total);
      var pot = rows.slice(i, i + P), mulai = i;
      return T(aksi, Object.assign({}, dasar, { rows: pot, mulai: mulai, dryRun: dryRun }), { sesudah: [] }).then(function (r) {
        total.tambah += r.tambah || 0; total.ubah += r.ubah || 0; total.lewati += r.lewati || 0; if (r.kunciInspeksi) { r.kunciInspeksi.forEach(function (k) { kunciI[k] = 1; }); total.inspeksi = Object.keys(kunciI).length; } else total.inspeksi += r.inspeksi || 0; total.galat = total.galat.concat(r.galat || []).slice(0, 60);
        i += P; if (kemajuan) kemajuan(Math.min(i, rows.length), rows.length); return satu();
      });
    };
    return satu();
  },
  teksHasil: function (r, dryRun) {
    return (dryRun ? 'Pindai: ' : 'Hasil: ') + '<b>' + r.tambah + '</b> baru · <b>' + r.ubah + '</b> diperbarui · ' + r.lewati + ' sama/dilewati' +
      (r.inspeksi ? ' · <b>' + r.inspeksi + '</b> inspeksi (Arsip) ' + (dryRun ? 'akan dibuat' : 'dibuat') : '') + (r.galat.length ? ' · <span style="color:var(--brick)">' + r.galat.length + ' catatan</span>' : '');
  },
  impor: function (ctx) {
    var bolehKat = Sesi.boleh('MASTER', 'tambah'), st = ctx.st.impor = ctx.st.impor || { kat: {}, data: {} };
    ctx.el.innerHTML += '<div class="grid g2">' +
      '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('database') + 'Katalog baku</h3></div><div class="kartu-isi">' +
        '<p class="redup kecil" style="margin-top:0">Daftar baku dari berkas <code>data/*.csv</code> di situs ini. Aman dijalankan berulang (upsert berdasarkan kode): data yang sudah diputuskan di aplikasi tidak ditimpa.</p>' +
        '<div class="tabel-wadah m-polos"><table class="tb tb-padat kartu-m"><thead><tr><th>Katalog</th><th>Hasil</th></tr></thead><tbody>' +
        Master.KATALOG.map(function (k) { return '<tr><td data-l="Katalog"><span class="sel-utama">' + esc(k[2]) + '</span><span class="sub">' + esc(k[1]) + '</span></td><td data-l="Hasil" data-kat="' + k[0] + '">' + (st.kat[k[0]] || '<span class="redup">–</span>') + '</td></tr>'; }).join('') +
        '</tbody></table></div><div class="baris bungkus mt">' + (bolehKat ? '<button class="tbl" data-aksi="pindaiKat">' + ikon('search') + 'Pindai (dry-run)</button><button class="tbl tbl-utama" data-aksi="imporKat">' + ikon('cloud-upload') + 'Impor semua katalog</button>' : '<span class="redup">Butuh hak tambah Master Data.</span>') + '</div></div></section>' +
      '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('file-up') + 'Data migrasi (file lama)</h3></div><div class="kartu-isi">' +
        '<div class="kotak kotak-peringatan mb">' + ikon('lock') + '<div>Berkas CSV migrasi memuat data pribadi kru. Simpan hanya di komputer admin, <b>jangan</b> diunggah ke repositori GitHub.</div></div>' +
        '<form class="form" novalidate data-kirim="pindaiData">' + Form.satu({ k: 'jenis', l: 'Jenis data', t: 'pilih', w: 1, kosong: false, o: Master.DATA.map(function (x) { var no = /^(\d+b?)_/.exec(x[1]); return [x[0], (no ? no[1] + '. ' : '') + x[2] + ' — ' + x[1]]; }), def: st.jenis }) +
        '<div class="fld penuh"><label>Berkas CSV</label><input type="file" accept=".csv,text/csv" data-csv class="in"><span class="bantu">Jalankan berurutan 1 → 6; nomor 7–9 (temuan audit GI, K4L, pemeriksaan docking) setelah katalog diimpor. Setiap baris dicocokkan berdasarkan kunci alami, jadi impor ulang (delta-sync sebelum go-live) tidak membuat data ganda.</span></div></form>' +
        '<div class="baris bungkus"><button class="tbl" data-aksi="pindaiData">' + ikon('search') + 'Pindai (dry-run)</button><button class="tbl tbl-utama" data-aksi="imporData">' + ikon('cloud-upload') + 'Impor</button></div>' +
        '<div data-hasil-data class="mt">' + (st.dataHtml || '') + '</div></div></section></div>';
    var A = ctx.aksi, jalan = false;
    var katalog = function (dryRun, btn) {
      if (jalan) return; jalan = true; ctx.tahan = true;
      var urut = Master.KATALOG.slice(), i = 0;
      var berikut = function () {
        if (i >= urut.length) return Promise.resolve();
        var k = urut[i++], sel = $('[data-kat="' + k[0] + '"]', ctx.el);
        if (sel) sel.innerHTML = '<span class="redup">memuat berkas…</span>';
        return fetch('./data/' + k[1], { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('Berkas ' + k[1] + ' tidak ditemukan.'); return r.text(); }).then(function (t) {
          var rows = Admin.csv(t);
          return Master.kirimPotongan('impor.katalog', { tabel: k[0] }, rows, dryRun, function (n, tot) { if (sel) sel.innerHTML = '<span class="redup">' + n + '/' + tot + ' baris…</span>'; });
        }).then(function (r) { st.kat[k[0]] = Master.teksHasil(r, dryRun) + (r.galat.length ? '<span class="sub">' + esc(r.galat.slice(0, 3).join('; ')) + '</span>' : ''); if (sel) sel.innerHTML = st.kat[k[0]]; },
          function (e) { st.kat[k[0]] = '<span style="color:var(--brick)">' + esc(e.message) + '</span>'; if (sel) sel.innerHTML = st.kat[k[0]]; })
          .then(berikut);
      };
      sibuk(btn, berikut()).then(function () {
        jalan = false; ctx.tahan = false;
        if (dryRun) { Toast.info('Pindai selesai. Tidak ada data yang ditulis.'); return; }
        Toast.ok('Katalog diimpor.');
        return Q('auth.boot', {}, { paksa: true }).then(function (b) { Sesi.terapkanBoot(b); Shell.gambarMenu(); });
      }).catch(function (e) { jalan = false; ctx.tahan = false; Toast.galat(e); });
    };
    A.pindaiKat = function (btn) { katalog(true, btn); };
    A.imporKat = function (btn) { Laci.konfirmasi({ judul: 'Impor semua katalog?', pesan: 'Katalog baku akan ditambahkan / diperbarui. Data transaksi tidak tersentuh.', ya: 'Impor' }).then(function (ok) { if (ok) katalog(false, btn); }); };
    var dataMigrasi = function (dryRun, btn) {
      if (jalan) return;
      var f = $('form', ctx.el), jenis = $('[name=jenis]', f).value, berkas = $('[data-csv]', ctx.el).files[0], out = $('[data-hasil-data]', ctx.el);
      st.jenis = jenis;
      if (!berkas) { Toast.awas('Pilih berkas CSV terlebih dahulu.'); return; }
      jalan = true; ctx.tahan = true;
      var info = Master.DATA.filter(function (x) { return x[0] === jenis; })[0];
      var pr = berkas.text().then(function (t) {
        var rows = Admin.csv(t); if (!rows.length) throw new Error('Berkas kosong atau format tidak dikenali.');
        out.innerHTML = '<div class="redup">0/' + rows.length + ' baris…</div>';
        return Master.kirimPotongan('impor.data', { jenis: jenis }, rows, dryRun, function (n, tot) { out.innerHTML = '<div class="redup">' + n + '/' + tot + ' baris…</div>'; });
      }).then(function (r) {
        st.dataHtml = '<div class="kotak ' + (r.galat.length ? 'kotak-peringatan' : 'kotak-info') + '">' + ikon(dryRun ? 'search' : 'circle-check') + '<div><b>' + esc(info[2]) + '</b> · ' + esc(berkas.name) + '<br>' + Master.teksHasil(r, dryRun) +
          (r.galat.length ? '<ul class="kecil" style="margin:8px 0 0;padding-left:18px">' + r.galat.slice(0, 15).map(function (g) { return '<li>' + esc(g) + '</li>'; }).join('') + (r.galat.length > 15 ? '<li>… ' + (r.galat.length - 15) + ' lainnya</li>' : '') + '</ul>' : '') + '</div></div>';
        out.innerHTML = st.dataHtml;
        if (!dryRun) { Data.hapusSemua(); Toast.ok(info[2] + ' diimpor.'); }
      });
      sibuk(btn, pr).then(function () { jalan = false; ctx.tahan = false; }, function (e) { jalan = false; ctx.tahan = false; out.innerHTML = '<div class="kotak kotak-galat">' + ikon('circle-alert') + '<span>' + esc(e.message) + '</span></div>'; });
    };
    A.pindaiData = function (btn) { dataMigrasi(true, btn && btn.tagName === 'BUTTON' ? btn : $('[data-aksi=pindaiData]', ctx.el)); };
    A.imporData = function (btn) { Laci.konfirmasi({ judul: 'Impor data migrasi?', pesan: 'Disarankan menjalankan Pindai dulu. Data akan ditulis ke database FLEETIQ (file lama tidak disentuh).', ya: 'Impor' }).then(function (ok) { if (ok) dataMigrasi(false, btn); }); };
  }
};

Router.daftar('master', {
  judul: 'Master Data', kerangka: 'tabel',
  muat: function (q, param) { var e = (param && param[0]) || Master.awal(); return e === 'impor' ? [] : [['data.list', { entitas: e }]]; },
  render: function (ctx) {
    var e = ctx.param[0] || Master.awal(), ent = Master.ENT.filter(function (x) { return x[0] === e; })[0];
    if (!ent) { location.replace('#/master'); return; }
    var kepala = '<div class="kepala-hal"><div><h1>Master Data</h1><p>Data rujukan yang dipakai seluruh modul: wilayah, kapal, jabatan, katalog sertifikat, regulasi, dan impor data.</p></div><div class="baris bungkus" data-tombol></div></div>' +
      Admin.tab('master', Master.ENT.filter(function (x) { return x[0] !== 'kapal' || Sesi.boleh('KAPAL', 'lihat'); }), e);
    if (e === 'impor') { ctx.el.innerHTML = kepala; Master.impor(ctx); return; }
    return Q('data.list', { entitas: e }).then(function (d) {
      if (ctx.basi()) return;
      var q = ctx.q, pk = d.meta.pk;
      var kol = d.meta.kolom.filter(function (c) { return c.tipe !== 'panjang' && !c.grup || c.k === pk || c.k === 'nama_kapal' || c.k === 'cabang_id'; }).slice(0, 5);
      var refNama = function (c, v) { if (d.kelompok && c.k === 'kelompok') return d.kelompok[v] || v; if (c.tipe.indexOf('ref:') !== 0) return v; var o = (d.refs[c.tipe.slice(4)] || []).filter(function (x) { return x.v === v; })[0]; return o ? o.t : v; };
      ctx.el.innerHTML = kepala + '<div class="kartu filter-bar mb">' + cariFilter(q.q, 'Cari ' + d.meta.judul.toLowerCase() + '…') +
        (d.meta.tanpaAktif ? '' : pilihFilter('aktif', 'Status', [['YA', 'Aktif'], ['TIDAK', 'Nonaktif']], q.aktif)) + '</div><section class="kartu"><div class="kartu-isi" data-tabel></div></section>';
      $('[data-tombol]', ctx.el).innerHTML = (e === 'area_lokasi' ? '<button class="tbl" data-aksi="hubungkanArea">' + ikon('list-checks') + 'Hubungkan ke item inspeksi</button>' : '') + '<button class="tbl" data-aksi="ekspor">' + ikon('download') + 'Ekspor</button>' + (d.boleh.tambah ? '<button class="tbl tbl-utama" data-aksi="baru">' + ikon('plus') + 'Tambah ' + esc(d.meta.judul) + '</button>' : '');
      var saring = function () {
        var t = (q.q || '').toLowerCase();
        return d.rows.filter(function (r) {
          if (q.aktif === 'YA' && r.aktif === 'TIDAK') return false; if (q.aktif === 'TIDAK' && r.aktif !== 'TIDAK') return false;
          return !t || d.meta.kolom.some(function (c) { return String(r[c.k] || '').toLowerCase().indexOf(t) >= 0; });
        });
      };
      var tabel = Tabel.pasang($('[data-tabel]', ctx.el), { id: 'master-' + e, rows: saring(), klik: function (r) { Master.form(e, r[pk], d); },
        kolom: kol.map(function (c, i) { return { k: c.k, l: c.label, f: function (r) { var v = refNama(c, r[c.k]); return i === 0 ? '<span class="sel-utama">' + esc(v) + '</span>' : c.k === 'nama_kapal' || i === 1 ? '<b>' + esc(v) + '</b>' : esc(v || '–'); } }; })
          .concat(d.pakai ? [{ k: '_pakai', l: 'Dipakai', kls: 'angka', nilai: function (r) { var p = d.pakai[r[pk]] || {}; return (p.item || 0) + (p.temuan || 0); }, f: function (r) { var p = d.pakai[r[pk]] || {}; return (p.item || 0) + ' item · ' + (p.temuan || 0) + ' temuan'; } }] : [])
          .concat(d.meta.tanpaAktif ? [] : [{ k: 'aktif', l: 'Status', f: function (r) { return r.aktif === 'TIDAK' ? '<span class="pil p-pudar">Nonaktif</span>' : '<span class="pil p-laik">Aktif</span>'; } }]),
        kosong: Kosong.html('database', 'Belum ada data', d.boleh.tambah ? 'Tambahkan data atau impor katalog baku dari tab Impor Data.' : 'Belum ada data untuk ditampilkan.') });
      ctx.aksi.cari = debounce(function (el) { gantiQ(ctx, Object.assign({}, q, { q: el.value })); q = ctx.q; tabel.set(saring()); }, 150);
      ctx.aksi.saring = function (el) { var p = {}; p[el.name] = el.value; gantiQ(ctx, Object.assign({}, q, p)); q = ctx.q; tabel.set(saring()); };
      ctx.aksi.baru = function () { Master.form(e, '', d); };
      ctx.aksi.hubungkanArea = function () { var r = Area.hubungkan(); r.o.saatTutup = function () { Data.hapusSemua(); segarkanHalaman(); }; };
      ctx.aksi.ekspor = function (el) {
        Ekspor.menu(el, function () {
          var rows = saring();
          return { judul: 'Master ' + d.meta.judul, lanskap: d.meta.kolom.length > 6, meta: [['Jumlah', rows.length]], bagian: [{ judul: d.meta.judul, tabel: { kepala: d.meta.kolom.map(function (c) { return c.label; }).concat(d.meta.tanpaAktif ? [] : ['Aktif']),
            baris: rows.map(function (r) { return d.meta.kolom.map(function (c) { return refNama(c, r[c.k]); }).concat(d.meta.tanpaAktif ? [] : [r.aktif === 'TIDAK' ? 'TIDAK' : 'YA']); }) } }] };
        }, { modul: 'MASTER' });
      };
    });
  }
});
/* Tombol "Ubah data kapal" di profil kapal memakai formulir generik ini (boot ikut di _sesudah: 1 panggilan). */
if (window.Kapal) Kapal.formData = function (id) { return Master.form('kapal', id || ''); };

/* ============================ PENGGUNA & HAK AKSES ============================ */
var Pengguna = {
  teksCakupan: function (cak) {
    if (!cak || !cak.length) return '–';
    if (cak.some(function (c) { return c.tingkat === 'SEMUA'; })) return 'Semua kapal';
    var p = Sesi.peta;
    return cak.map(function (c) { return c.tingkat === 'REGIONAL' ? 'Regional ' + ((p.regional[c.ref_id] || {}).nama || c.ref_id) : c.tingkat === 'CABANG' ? 'Cabang ' + ((p.cabang[c.ref_id] || {}).nama || c.ref_id) : namaKapalPendek(Sesi.namaKapal(c.ref_id)); }).join(', ');
  },
  status: function (u) { return u.aktif === 'TIDAK' ? '<span class="pil p-pudar">Nonaktif</span>' : u.terkunci ? '<span class="pil p-tidak">Terkunci</span>' : u.wajib_ganti_sandi === 'YA' ? '<span class="pil p-syarat">Belum ganti sandi</span>' : '<span class="pil p-laik">Aktif</span>'; },
  cakupanHtml: function (cak) {
    var semua = !cak.length || cak.some(function (c) { return c.tingkat === 'SEMUA'; }), ada = {}, b = Sesi.boot;
    cak.forEach(function (c) { ada[c.tingkat + '|' + c.ref_id] = 1; });
    var cek = function (t, id, nama) { return '<label class="cek"><input type="checkbox" data-cak="' + t + '|' + esc(id) + '"' + (ada[t + '|' + id] ? ' checked' : '') + '> ' + esc(nama) + '</label>'; };
    return '<div class="fld penuh" data-fld="cakupan"><label>Cakupan data <span class="wajib">*</span></label>' +
      '<div class="segmen" style="align-self:flex-start"><button type="button" data-aksi="cakMode" data-v="SEMUA" class="' + (semua ? 'aktif' : '') + '">Semua kapal</button><button type="button" data-aksi="cakMode" data-v="PILIH" class="' + (semua ? '' : 'aktif') + '">Pilih wilayah / kapal</button></div>' +
      '<div data-cak-pilih class="cak-grid" style="' + (semua ? 'display:none' : '') + '">' +
        (b.regional.length ? '<div><b class="kecil">Regional</b>' + b.regional.map(function (r) { return cek('REGIONAL', r.id, r.nama); }).join('') + '</div>' : '') +
        (b.cabang.length ? '<div><b class="kecil">Cabang</b>' + b.cabang.map(function (c) { return cek('CABANG', c.id, c.nama); }).join('') + '</div>' : '') +
        '<div><b class="kecil">Kapal</b>' + b.kapal.map(function (k) { return cek('KAPAL', k.kapal_id, k.nama_kapal); }).join('') + '</div></div>' +
      '<span class="bantu">Regional / cabang mencakup semua kapal di dalamnya, termasuk kapal yang ditambahkan kemudian.</span><span class="galat"></span></div>';
  },
  bacaCakupan: function (root) {
    var mode = ($('[data-aksi=cakMode].aktif', root) || {}).getAttribute ? $('[data-aksi=cakMode].aktif', root).getAttribute('data-v') : 'SEMUA';
    if (mode === 'SEMUA') return [{ tingkat: 'SEMUA', ref_id: '' }];
    return $$('[data-cak]:checked', root).map(function (el) { var p = el.getAttribute('data-cak').split('|'); return { tingkat: p[0], ref_id: p.slice(1).join('|') }; });
  },
  tampilSandi: function (nama, username, sandi) {
    var url = (Sesi.boot.konfig && Sesi.boot.konfig.APP_URL) || location.href.split('#')[0];
    var teks = 'Akun FLEETIQ Anda\nNama pengguna: ' + username + '\nSandi sementara: ' + sandi + '\nAlamat: ' + url + '\nSandi wajib diganti saat login pertama.';
    var rec = Laci.buka({ judul: 'Sandi sementara', wajib: true,
      isi: '<div class="kotak kotak-peringatan mb">' + ikon('key-round') + '<div>Sandi ini hanya ditampilkan <b>sekali</b>. Sampaikan langsung kepada ' + esc(nama) + '. Pengguna wajib menggantinya saat login pertama.</div></div>' +
        '<div class="dl"><div><dt>Nama pengguna</dt><dd>' + esc(username) + '</dd></div><div><dt>Sandi sementara</dt><dd style="font-family:ui-monospace,Menlo,monospace;font-size:18px;letter-spacing:.04em">' + esc(sandi) + '</dd></div></div>',
      kaki: '<button class="tbl" data-aksi="salin">' + ikon('copy') + 'Salin pesan</button><button class="tbl tbl-utama" data-aksi="tutup">Selesai</button>',
      aksi: { salin: function () { salin(teks).then(function () { Toast.ok('Pesan akun disalin.'); }); } } });
    return rec;
  },
  form: function (u, d) {
    u = u || {}; var baru = !u.user_id, saya = u.user_id === Sesi.boot.me.user_id;
    var peran = d.peran.filter(function (p) { return p.kode !== 'SUPER_ADMIN' || Sesi.superAdmin(); }).map(function (p) { return [p.kode, p.nama]; });
    var bolehUbah = Sesi.boleh('PENGGUNA', baru ? 'tambah' : 'ubah') && !(u.kode_peran === 'SUPER_ADMIN' && !Sesi.superAdmin());
    var fields = [
      { k: 'nama', l: 'Nama lengkap', w: 1 }, { k: 'username', l: 'Nama pengguna', w: 1, b: 'Huruf kecil, angka, titik, garis bawah (3–32).', atr: ' autocapitalize="none" autocomplete="off"' },
      { k: 'email', l: 'Email', t: 'email', b: 'Untuk notifikasi & login Google (tahap berikut).' }, { k: 'telepon', l: 'No. WhatsApp', t: 'hp', p: '08…' },
      { k: 'jabatan', l: 'Jabatan' }, { k: 'kode_peran', l: 'Peran', t: 'pilih', w: 1, o: peran, nonaktif: saya, b: saya ? 'Peran akun sendiri tidak dapat diubah.' : '' }
    ];
    var rec = Laci.buka({ judul: baru ? 'Tambah pengguna' : 'Ubah pengguna', lebar: 'lebar', laci: true, atas: baru ? '' : '<span class="redup kecil">' + esc(u.user_id) + '</span>',
      isi: (baru ? '<div class="kotak kotak-info mb">' + ikon('info') + '<div>Sandi sementara dibuat otomatis dan ditampilkan sekali setelah disimpan.</div></div>' : '<div class="baris bungkus mb">' + Pengguna.status(u) + '<span class="redup kecil">Login terakhir: ' + (u.login_terakhir ? tglJam(u.login_terakhir) : 'belum pernah') + '</span></div>') +
        '<form novalidate>' + Form.html(fields, u) + Pengguna.cakupanHtml(u.cakupan || []) + '</form>',
      kaki: (!baru && bolehUbah ? '<button class="tbl tbl-hantu" data-aksi="lainnya" style="margin-right:auto">' + ikon('ellipsis') + 'Lainnya</button>' : '') +
        '<button class="tbl" data-aksi="tutup">' + (bolehUbah ? 'Batal' : 'Tutup') + '</button>' + (bolehUbah ? '<button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>' : ''),
      aksi: {
        cakMode: function (b) { $$('[data-aksi=cakMode]', rec.el).forEach(function (x) { x.classList.toggle('aktif', x === b); }); $('[data-cak-pilih]', rec.el).style.display = b.getAttribute('data-v') === 'SEMUA' ? 'none' : ''; },
        simpan: function (btn) {
          var f = $('form', rec.el); if (!Form.cekWajib(f)) return; var x = Form.baca(f), cak = Pengguna.bacaCakupan(rec.el);
          if (!cak.length) return Form.galat(f, { fields: { cakupan: 'Pilih minimal satu regional, cabang, atau kapal.' } });
          if (saya) x.kode_peran = u.kode_peran;
          sibuk(btn, T('pengguna.simpan', Object.assign(x, { user_id: u.user_id || '', cakupan: cak }))).then(function (r) {
            rec.tutup(); segarkanHalaman(); Toast.ok('Pengguna tersimpan.');
            if (r.sandi_sementara) Pengguna.tampilSandi(x.nama, x.username.toLowerCase(), r.sandi_sementara);
          }).catch(function (er) { if (!Form.galat(f, er)) Toast.galat(er); });
        },
        lainnya: function (el) {
          var it = [{ t: 'Reset kata sandi', ikon: 'key-round', fn: function () {
            Laci.konfirmasi({ judul: 'Reset kata sandi?', pesan: 'Sandi sementara baru dibuat dan semua sesi ' + esc(u.nama) + ' berakhir.', ya: 'Reset' }).then(function (ok) {
              if (ok) T('pengguna.resetSandi', { user_id: u.user_id }, { sesudah: [] }).then(function (r) { rec.tutup(); Pengguna.tampilSandi(u.nama, u.username, r.sandi_sementara); }).catch(Toast.galat.bind(Toast));
            });
          } }];
          if (Sesi.superAdmin() && u.kode_peran !== 'SUPER_ADMIN') it.push({ t: 'Atur akses menu & fitur khusus', ikon: 'shield-check', fn: function () { rec.tutup(); HakKhusus.buka(u); } });
          if (u.terkunci) it.push({ t: 'Buka kunci akun', ikon: 'lock', fn: function () { aksiStatus('BUKA_KUNCI', 'Akun dibuka.'); } });
          if (!saya) it.push(u.aktif === 'TIDAK' ? { t: 'Aktifkan akun', ikon: 'rotate-ccw', fn: function () { aksiStatus('AKTIF', 'Akun diaktifkan.'); } } : { t: 'Nonaktifkan akun', ikon: 'circle-x', bahaya: true, fn: function () {
            Laci.konfirmasi({ judul: 'Nonaktifkan akun?', pesan: esc(u.nama) + ' tidak dapat login dan semua sesinya berakhir. Riwayat tetap tersimpan.', bahaya: true, ya: 'Nonaktifkan' }).then(function (ok) { if (ok) aksiStatus('NONAKTIF', 'Akun dinonaktifkan.'); });
          } });
          menuTarik(el, it);
        }
      } });
    var aksiStatus = function (aksi, pesan) { T('pengguna.status', { user_id: u.user_id, aksi: aksi }).then(function () { rec.tutup(); segarkanHalaman(); Toast.ok(pesan); }).catch(Toast.galat.bind(Toast)); };
    if (!bolehUbah) $$('input,select,textarea,[data-aksi=cakMode]', rec.el).forEach(function (x) { x.disabled = true; });
  }
};

Router.daftar('pengguna', {
  judul: 'Pengguna', kerangka: 'tabel',
  muat: function (q, param) { return param && param[0] === 'hak' ? [['hak.list', {}]] : [['pengguna.list', {}]]; },
  render: function (ctx) {
    var tab = ctx.param[0] === 'hak' ? 'hak' : 'daftar', bolehHak = Sesi.boleh('PENGATURAN', 'lihat');
    var kepala = '<div class="kepala-hal"><div><h1>Pengguna & Hak Akses</h1><p>Akun internal, peran, cakupan data (regional / cabang / kapal), dan hak per modul.</p></div><div class="baris bungkus" data-tombol></div></div>' +
      (bolehHak ? Admin.tab('pengguna', [['daftar', 'Pengguna', 'users'], ['hak', 'Hak akses per peran', 'shield-check']], tab) : '');
    if (tab === 'hak' && bolehHak) return Hal.pengguna._hak(ctx, kepala);
    return Q('pengguna.list', {}).then(function (d) {
      if (ctx.basi()) return;
      var q = ctx.q, namaPeran = {}; d.peran.forEach(function (p) { namaPeran[p.kode] = p.nama; });
      ctx.el.innerHTML = kepala + '<div class="kartu filter-bar mb">' + cariFilter(q.q, 'Cari nama / username / email') + pilihFilter('peran', 'Peran', d.peran.map(function (p) { return [p.kode, p.nama]; }), q.peran) +
        pilihFilter('status', 'Status', [['AKTIF', 'Aktif'], ['NONAKTIF', 'Nonaktif'], ['TERKUNCI', 'Terkunci'], ['BARU', 'Belum ganti sandi']], q.status) + '</div><section class="kartu"><div class="kartu-isi" data-tabel></div></section>';
      $('[data-tombol]', ctx.el).innerHTML = Sesi.boleh('PENGGUNA', 'tambah') ? '<button class="tbl tbl-utama" data-aksi="baru">' + ikon('user-plus') + 'Tambah pengguna</button>' : '';
      var saring = function () {
        var t = (q.q || '').toLowerCase();
        return d.pengguna.filter(function (u) {
          if (q.peran && u.kode_peran !== q.peran) return false;
          if (q.status === 'AKTIF' && u.aktif === 'TIDAK') return false; if (q.status === 'NONAKTIF' && u.aktif !== 'TIDAK') return false;
          if (q.status === 'TERKUNCI' && !u.terkunci) return false; if (q.status === 'BARU' && u.wajib_ganti_sandi !== 'YA') return false;
          return !t || (u.nama + ' ' + u.username + ' ' + u.email + ' ' + u.jabatan).toLowerCase().indexOf(t) >= 0;
        });
      };
      var tabel = Tabel.pasang($('[data-tabel]', ctx.el), { id: 'pengguna', rows: saring(), klik: function (u) { Pengguna.form(u, d); }, kolom: [
        { k: 'nama', l: 'Nama', f: function (u) { return '<span class="sel-utama">' + esc(u.nama) + '</span><span class="sub">' + esc(u.username) + (u.jabatan ? ' · ' + esc(u.jabatan) : '') + '</span>'; } },
        { k: 'kode_peran', l: 'Peran', f: function (u) { return esc(namaPeran[u.kode_peran] || u.kode_peran) + (u.hak_khusus ? ' <span class="lencana" title="Akses menu/fitur dibatasi khusus untuk akun ini">' + ikon('shield-check', 'ik-s') + 'khusus</span>' : ''); } },
        { k: 'cakupan', l: 'Cakupan', urut: false, f: function (u) { return esc(Pengguna.teksCakupan(u.cakupan)); } },
        { k: 'login_terakhir', l: 'Login terakhir', kls: 'sembunyi-m', f: function (u) { return u.login_terakhir ? '<span class="nowrap">' + tglJam(u.login_terakhir) + '</span>' : '<span class="redup">belum</span>'; } },
        { k: 'aktif', l: 'Status', f: Pengguna.status }
      ] });
      ctx.aksi.cari = debounce(function (el) { gantiQ(ctx, Object.assign({}, q, { q: el.value })); q = ctx.q; tabel.set(saring()); }, 150);
      ctx.aksi.saring = function (el) { var p = {}; p[el.name] = el.value; gantiQ(ctx, Object.assign({}, q, p)); q = ctx.q; tabel.set(saring()); };
      ctx.aksi.baru = function () { Pengguna.form({ cakupan: [{ tingkat: 'SEMUA', ref_id: '' }] }, d); };
      bukaDariQ(ctx, 'buka', function (id) { var u = d.pengguna.filter(function (x) { return x.user_id === id; })[0]; if (u) Pengguna.form(u, d); });
    });
  },
  _hak: function (ctx, kepala) {
    return Q('hak.list', {}).then(function (d) {
      if (ctx.basi()) return;
      var bisa = Sesi.superAdmin(), peran = d.peran.filter(function (p) { return p.kode !== 'SUPER_ADMIN'; }), st = ctx.st;
      var pilih = ctx.q.peran && peran.some(function (p) { return p.kode === ctx.q.peran; }) ? ctx.q.peran : (peran[0] || {}).kode;
      if (!st.hak || st.hakSumber !== d) { st.hak = {}; st.hakSumber = d; d.hak.forEach(function (h) { st.hak[h.peran + '|' + h.modul] = Object.assign({}, h); }); st.kotor = false; }
      var gambar = function () {
        ctx.el.innerHTML = kepala +
          '<div class="kotak kotak-info mb">' + ikon('shield-check') + '<div>Super Admin selalu memiliki semua hak. ' + (bisa ? 'Perubahan berlaku pada login / penyegaran berikutnya pengguna terkait.' : 'Hanya Super Admin yang dapat mengubah hak akses.') + '</div></div>' +
          '<div class="baris bungkus mb"><div class="segmen">' + peran.map(function (p) { return '<button data-aksi="peran" data-v="' + esc(p.kode) + '" class="' + (p.kode === pilih ? 'aktif' : '') + '">' + esc(p.nama) + '</button>'; }).join('') + '</div></div>' +
          '<section class="kartu"><div class="kartu-isi"><div class="tabel-wadah"><table class="tb tb-padat"><thead><tr><th>Modul</th>' + d.izin.map(function (i) { return '<th class="tengah">' + esc(IZIN_LABEL[i] || i) + '</th>'; }).join('') + '</tr></thead><tbody>' +
          d.modul.map(function (m) { var h = st.hak[pilih + '|' + m] || {}; return '<tr><td><b>' + esc(MODUL_LABEL[m] || m) + '</b></td>' + d.izin.map(function (i) { return '<td class="tengah"><input type="checkbox" data-hak="' + m + '|' + i + '"' + (h[i] ? ' checked' : '') + (bisa ? '' : ' disabled') + ' aria-label="' + esc((MODUL_LABEL[m] || m) + ' ' + i) + '"></td>'; }).join('') + '</tr>'; }).join('') +
          '</tbody></table></div></div></section>' + (bisa ? '<div class="baris mt" style="justify-content:flex-end"><span class="redup kecil" data-kotor>' + (st.kotor ? 'Ada perubahan belum disimpan.' : '') + '</span><button class="tbl tbl-utama" data-aksi="simpanHak">' + ikon('save') + 'Simpan hak akses</button></div>' : '');
      };
      gambar();
      ctx.el.addEventListener('change', function (e) {
        var el = e.target.closest('[data-hak]'); if (!el) return;
        var p = el.getAttribute('data-hak').split('|'), k = pilih + '|' + p[0], h = st.hak[k] = st.hak[k] || { peran: pilih, modul: p[0] };
        h[p[1]] = el.checked;
        if (p[1] !== 'lihat' && el.checked) { h.lihat = true; var l = ctx.el.querySelector('[data-hak="' + p[0] + '|lihat"]'); if (l) l.checked = true; }
        if (p[1] === 'lihat' && !el.checked) d.izin.forEach(function (i) { h[i] = false; var c = ctx.el.querySelector('[data-hak="' + p[0] + '|' + i + '"]'); if (c) c.checked = false; });
        st.kotor = true; ctx.tahan = true; var kt = $('[data-kotor]', ctx.el); if (kt) kt.textContent = 'Ada perubahan belum disimpan.';
      });
      ctx.aksi.peran = function (el) { pilih = el.getAttribute('data-v'); gantiQ(ctx, { peran: pilih }); gambar(); };
      ctx.aksi.simpanHak = function (btn) {
        var baris = Object.keys(st.hak).map(function (k) { return st.hak[k]; }).filter(function (h) { return h.peran !== 'SUPER_ADMIN'; });
        sibuk(btn, T('hak.simpan', { hak: baris })).then(function () { st.hak = null; st.kotor = false; ctx.tahan = false; segarkanHalaman(); Toast.ok('Hak akses tersimpan.'); }).catch(Toast.galat.bind(Toast));
      };
    });
  }
});

/* ============================ AUDIT LOG ============================ */
var Audit = {
  payload: function (q) { var p = { tahun: q.tahun || hariIni().slice(0, 4), halaman: Number(q.halaman) || 1, per: 50 }; ['modul', 'q', 'dari', 'sampai', 'aksi'].forEach(function (k) { if (q[k]) p[k] = q[k]; }); return p; },
  detail: function (r) {
    var a = Admin.json(r.sebelum) || {}, b = Admin.json(r.sesudah) || {}, kunci = Object.keys(Object.assign({}, a, b));
    var nilai = function (v) { return v == null || v === '' ? '<span class="redup">–</span>' : esc(typeof v === 'object' ? JSON.stringify(v) : v); };
    Laci.buka({ judul: 'Rincian audit', lebar: 'lebar', laci: true, atas: '<span class="redup kecil">' + esc(tglJam(r.waktu)) + '</span>',
      isi: '<div class="dl mb"><div><dt>Pengguna</dt><dd>' + esc(r.nama || r.user_id) + '</dd></div><div><dt>Peran</dt><dd>' + esc(r.peran || '–') + '</dd></div><div><dt>Modul</dt><dd>' + esc(MODUL_LABEL[r.modul] || r.modul) + '</dd></div>' +
        '<div><dt>Aksi</dt><dd>' + esc(String(r.aksi).replace(/_/g, ' ')) + '</dd></div><div><dt>Ref</dt><dd>' + esc(r.ref_id || '–') + '</dd></div><div><dt>Perangkat</dt><dd>' + esc(r.perangkat || '–') + '</dd></div></div>' +
        (r.keterangan ? '<p>' + esc(r.keterangan) + '</p>' : '') +
        (kunci.length ? '<div class="tabel-wadah m-polos"><table class="tb tb-padat kartu-m"><thead><tr><th>Kolom</th><th>Sebelum</th><th>Sesudah</th></tr></thead><tbody>' + kunci.map(function (k) {
          var beda = JSON.stringify(a[k]) !== JSON.stringify(b[k]);
          return '<tr' + (beda ? ' style="background:#fbf1e6"' : '') + '><td data-l="Kolom"><b>' + esc(k) + '</b></td><td data-l="Sebelum">' + nilai(a[k]) + '</td><td data-l="Sesudah">' + nilai(b[k]) + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<p class="redup">Tidak ada rincian perubahan.</p>') });
  }
};
Router.daftar('audit', {
  judul: 'Audit Log', kerangka: 'tabel',
  muat: function (q) { return [['audit.list', Audit.payload(q || {})]]; },
  render: function (ctx) {
    var q = ctx.q, p = Audit.payload(q);
    return Q('audit.list', p).then(function (d) {
      if (ctx.basi()) return;
      var th = Number(hariIni().slice(0, 4)), tahun = [th, th - 1, th - 2].map(function (x) { return [String(x), String(x)]; });
      var maksHal = Math.max(1, Math.ceil((d.total || 0) / (d.per || 50)));
      ctx.el.innerHTML = '<div class="kepala-hal"><div><h1>Audit Log</h1><p>Jejak setiap perubahan data, login, dan ekspor. Hanya bisa dibaca, tidak dapat diubah.</p></div><div class="baris bungkus"><button class="tbl" data-aksi="ekspor">' + ikon('download') + 'Ekspor halaman ini</button></div></div>' +
        '<form class="kartu filter-bar mb" data-kirim="terapkan" novalidate>' +
          '<div class="fld"><label>Tahun</label><select class="in" name="tahun" data-ubah="terapkanUbah">' + tahun.map(function (t) { return '<option' + (t[0] === String(p.tahun) ? ' selected' : '') + '>' + t[0] + '</option>'; }).join('') + '</select></div>' +
          pilihFilter('modul', 'Modul', Object.keys(MODUL_LABEL).map(function (m) { return [m, MODUL_LABEL[m]]; }), q.modul, 'terapkanUbah') +
          '<div class="fld"><label>Dari</label><input class="in" type="date" name="dari" value="' + esc(q.dari || '') + '" data-ubah="terapkanUbah"></div><div class="fld"><label>Sampai</label><input class="in" type="date" name="sampai" value="' + esc(q.sampai || '') + '" data-ubah="terapkanUbah"></div>' +
          '<div class="cari-kecil">' + ikon('search') + '<input class="in" type="search" name="q" placeholder="Cari nama / aksi / ref — tekan Enter" value="' + esc(q.q || '') + '"></div>' +
          '<button class="tbl tbl-kecil" type="submit">' + ikon('filter', 'ik-s') + 'Terapkan</button></form>' +
        (d.terbatas ? '<div class="kotak kotak-info mb">' + ikon('info') + '<div>Pencarian dibatasi pada 5.000 entri terakhir tahun ini. Persempit rentang tanggal untuk hasil lengkap.</div></div>' : '') +
        '<section class="kartu"><div class="kartu-isi" data-tabel></div><div class="baris-antara" style="padding:0 20px 16px"><span class="redup kecil">' + angka(d.total, 0) + ' entri · halaman ' + d.halaman + ' dari ' + maksHal + '</span><div class="baris">' +
          '<button class="tbl tbl-kecil" data-aksi="hal" data-v="' + (d.halaman - 1) + '"' + (d.halaman <= 1 ? ' disabled' : '') + '>' + ikon('chevron-left', 'ik-s') + 'Sebelumnya</button>' +
          '<button class="tbl tbl-kecil" data-aksi="hal" data-v="' + (d.halaman + 1) + '"' + (d.halaman >= maksHal ? ' disabled' : '') + '>Berikutnya' + ikon('chevron-right', 'ik-s') + '</button></div></div></section>';
      Tabel.pasang($('[data-tabel]', ctx.el), { rows: d.rows, batas: 200, padat: true, klik: Audit.detail, kosong: Kosong.html('history', 'Belum ada entri', 'Tidak ada aktivitas yang cocok dengan filter.'), kolom: [
        { k: 'waktu', l: 'Waktu', f: function (r) { return '<span class="nowrap">' + tglJam(r.waktu) + '</span>'; } },
        { k: 'nama', l: 'Pengguna', f: function (r) { return '<span class="sel-utama">' + esc(r.nama || r.user_id || 'sistem') + '</span><span class="sub">' + esc(r.peran || '') + '</span>'; } },
        { k: 'modul', l: 'Modul', f: function (r) { return esc(MODUL_LABEL[r.modul] || r.modul); } },
        { k: 'aksi', l: 'Aksi', f: function (r) { return '<b>' + esc(String(r.aksi).replace(/_/g, ' ')) + '</b>'; } },
        { k: 'ref_id', l: 'Ref', f: function (r) { return esc(r.ref_id || '–'); } },
        { k: 'keterangan', l: 'Keterangan', kls: 'sembunyi-m', f: function (r) { return esc(String(r.keterangan || '').slice(0, 120)); } }
      ] });
      var terapkan = function (tambahan) {
        var f = $('form[data-kirim]', ctx.el), x = Form.baca(f), baru = Object.assign({}, x, tambahan || {});
        if (baru.tahun === String(th)) delete baru.tahun;
        ctx.pergi(baru);                                         // log besar: filter di server (1 panggilan)
      };
      ctx.aksi.terapkan = function () { terapkan(); };
      ctx.aksi.terapkanUbah = function () { terapkan(); };
      ctx.aksi.hal = function (el) { terapkan({ halaman: el.getAttribute('data-v') }); };
      ctx.aksi.ekspor = function (el) {
        Ekspor.menu(el, function () {
          return { judul: 'Audit Log', lanskap: true, meta: [['Tahun', d.tahun], ['Halaman', d.halaman + '/' + maksHal]], bagian: [{ judul: 'Entri', tabel: { kepala: ['Waktu', 'Pengguna', 'Peran', 'Modul', 'Aksi', 'Ref', 'Keterangan'],
            baris: d.rows.map(function (r) { return [r.waktu, r.nama, r.peran, MODUL_LABEL[r.modul] || r.modul, r.aksi, r.ref_id, r.keterangan]; }) } }] };
        }, { modul: 'AUDIT' });
      };
    });
  }
});

/* ============================ PENGATURAN ============================ */
var Pengaturan = {
  TAB: [['umum', 'Umum', 'sliders-horizontal'], ['notifikasi', 'Notifikasi', 'bell'], ['kelaiklautan', 'Matriks Kelaiklautan', 'gauge'], ['checklist', 'Template Checklist', 'list-checks'], ['dokkru', 'Dokumen Kru Wajib', 'book-user'], ['sistem', 'Sistem', 'server']],
  KELOMPOK: { UMUM: 'Umum & tampilan', STATUS: 'Status dokumen', TEMUAN: 'Temuan (batas waktu & register bersama)', KRU: 'Kru', INVENTARIS: 'Inventaris & peralatan', OPERASIONAL: 'Operasional & BBM (sinkron aplikasi operasional)', LAPORAN: 'Laporan (Rekap Mercusuar)', KEAMANAN: 'Keamanan login', LAINNYA: 'Lainnya' },
  JENIS: [['SERTIFIKAT_KAPAL', 'Sertifikat Kapal', '07.00 WIT'], ['DOKUMEN_KRU', 'Dokumen Kru (sertifikat, PKL, buku pelaut)', '07.15 WIT'], ['TEMUAN', 'Temuan & tindak lanjut', '07.30 WIT'],
    ['INVENTARIS', 'Inventaris & peralatan', 'Senin 07.45 WIT'], ['OPERASIONAL', 'Anomali konsumsi BBM', 'Setelah sinkron'],
    ['REKAP_BULANAN', 'Rekap bulanan: sertifikat kapal (format per wilayah) & dokumen kru yang berakhir bulan depan, dikirim terpisah', 'Tgl 28, 07.00 WIT']],
  tabs: function () { return Pengaturan.TAB.filter(function (t) { return t[0] !== 'sistem' || Sesi.superAdmin(); }); },
  field: function (r, boleh) {
    var t = { yatidak: 'saklar', angka: 'angka', json: 'panjang', email: 'teks', hp: 'teks' }[r.tipe] || 'teks';
    return { k: r.kunci, l: r.keterangan || r.kunci, t: t, teks: t === 'saklar' ? (r.keterangan || r.kunci) : '', b: '<code>' + esc(r.kunci) + '</code>' + (r.tipe === 'email' ? ' · pisahkan dengan koma' : r.tipe === 'hp' ? ' · 08…, pisahkan dengan koma' : r.tipe === 'daftarAngka' ? ' · daftar angka dipisah koma' : ''), nonaktif: !boleh || !r.bisa_ubah, penuh: r.tipe === 'json' };
  },
  /** Kumpulkan nilai yang berubah saja. */
  beda: function (root, rows) {
    var x = Form.baca(root), peta = {}, out = {};
    rows.forEach(function (r) { peta[r.kunci] = r; });
    Object.keys(x).forEach(function (k) {
      var r = peta[k]; if (!r || !r.bisa_ubah) return;
      var v = r.tipe === 'yatidak' ? (x[k] === 'YA' ? 'YA' : 'TIDAK') : x[k];
      if (String(v) !== String(r.nilai == null ? '' : r.nilai)) out[k] = v;
    });
    return out;
  }
};
Router.daftar('pengaturan', {
  judul: 'Pengaturan', kerangka: 'form',
  muat: function (q, param) {
    var t = (param && param[0]) || 'umum';
    if (t === 'notifikasi') return [['konfig.list', {}], ['notif.antrean', {}]].concat(Sesi.superAdmin && Sesi.superAdmin() ? [['rahasia.status', {}]] : []);
    if (t === 'kelaiklautan') return [['matriks.list', {}]];
    if (t === 'checklist') return [['template.list', {}]];
    if (t === 'dokkru') return [['kru.wajibMatriks', {}]];
    if (t === 'sistem') return [['sistem.info', {}]];
    return [['konfig.list', {}]];
  },
  render: function (ctx) {
    var t = ctx.param[0] || 'umum';
    if (!Pengaturan.tabs().some(function (x) { return x[0] === t; })) { location.replace('#/pengaturan'); return; }
    var kepala = '<div class="kepala-hal"><div><h1>Pengaturan</h1><p>Konfigurasi aplikasi, notifikasi otomatis, matriks kelaiklautan, template checklist, dan kesehatan sistem.</p></div><div class="baris bungkus" data-tombol></div></div>' + Admin.tab('pengaturan', Pengaturan.tabs(), t);
    return Hal.pengaturan['_' + t](ctx, kepala);
  },

  _umum: function (ctx, kepala) {
    return Q('konfig.list', {}).then(function (d) {
      if (ctx.basi()) return;
      var boleh = d.boleh.ubah, grup = kelompokkan(d.rows.filter(function (r) { return r.kelompok !== 'NOTIFIKASI' && r.kelompok !== 'KELAIKLAUTAN'; }), 'kelompok'), nilai = {};
      d.rows.forEach(function (r) { nilai[r.kunci] = r.nilai; });
      ctx.el.innerHTML = kepala + '<form novalidate data-konfig>' + Object.keys(Pengaturan.KELOMPOK).filter(function (g) { return grup[g]; }).map(function (g) {
        return '<section class="kartu mb"><div class="kartu-kepala"><h3>' + esc(Pengaturan.KELOMPOK[g]) + '</h3></div><div class="kartu-isi">' + Form.html(grup[g].map(function (r) { return Pengaturan.field(r, boleh); }), nilai) + '</div></section>';
      }).join('') + '</form>' + (boleh ? '<div class="baris mt" style="justify-content:flex-end;position:sticky;bottom:12px"><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan perubahan</button></div>' : '');
      var f = $('form', ctx.el); f.addEventListener('input', function () { ctx.tahan = true; }); f.addEventListener('change', function () { ctx.tahan = true; });
      ctx.aksi.simpan = function (btn) {
        var data = Pengaturan.beda(f, d.rows); if (!Object.keys(data).length) { Toast.info('Tidak ada perubahan.'); return; }
        sibuk(btn, T('konfig.simpan', { data: data }, { sesudah: Admin.sesudahBoot() })).then(function (r) { ctx.tahan = false; Admin.terapkanBoot(); segarkanHalaman(); Toast.ok(r.diubah + ' pengaturan disimpan.'); })
          .catch(function (er) { if (!Form.galat(f, er)) Toast.galat(er); });
      };
    });
  },

  _notifikasi: function (ctx, kepala) {
    var sa = Sesi.superAdmin();
    return Promise.all([Q('konfig.list', {}), Q('notif.antrean', {}), sa ? Q('rahasia.status', {}) : null]).then(function (h) {
      if (ctx.basi()) return;
      var d = h[0], ant = h[1], rah = h[2], boleh = d.boleh.ubah, nilai = {}, peta = {};
      d.rows.forEach(function (r) { nilai[r.kunci] = r.nilai; peta[r.kunci] = r; });
      var fld = function (k) { return peta[k] ? Pengaturan.field(peta[k], boleh) : null; };
      var jenis = Admin.json(nilai.NOTIF_JENIS) || {};
      var token = rah && rah.rows.filter(function (r) { return r.kunci === 'FONNTE_TOKEN'; })[0];
      ctx.el.innerHTML = kepala + '<form novalidate data-konfig>' +
        '<section class="kartu mb"><div class="kartu-kepala"><h3>' + ikon('bell') + 'Saklar & jadwal</h3><span class="redup kecil">Pengingat paling awal 30 hari: sekali di H-30, H-14, H-7; setiap hari bila sisa &lt; 7 hari atau sudah lewat. Rekap bulanan dikirim tiap tanggal 28</span></div><div class="kartu-isi">' +
          Form.html(['NOTIF_EMAIL_AKTIF', 'NOTIF_WA_AKTIF', 'NOTIF_TAHAP', 'NOTIF_HARIAN_DI_BAWAH', 'NOTIF_TEMUAN_BELUM_TL_HARI', 'REKAP_BULANAN_AKTIF', 'REKAP_BULANAN_TANGGAL', 'REKAP_BULANAN_ISI', 'WA_SERTIFIKAT_PEMBUKA', 'WA_SERTIFIKAT_PENUTUP'].map(fld).filter(Boolean), nilai) + '</div></section>' +
        '<section class="kartu mb"><div class="kartu-kepala"><h3>' + ikon('send') + 'Laporan otomatis per jenis</h3></div><div class="kartu-isi">' +
          '<div class="tabel-wadah m-polos"><table class="tb tb-padat kartu-m"><thead><tr><th>Jenis laporan</th><th>Jadwal</th><th class="tengah">Email</th><th class="tengah">WhatsApp</th><th>Penerima email</th><th>Nomor WhatsApp</th>' + (boleh ? '<th></th>' : '') + '</tr></thead><tbody>' +
          Pengaturan.JENIS.map(function (j) {
            var m = jenis[j[0]] || { email: true, wa: j[0] === 'REKAP_BULANAN' }, ke = j[0];
            return '<tr><td data-l="Jenis"><b>' + esc(j[1]) + '</b></td><td data-l="Jadwal">' + esc(j[2]) + '</td>' +
              '<td class="tengah" data-l="Email"><input type="checkbox" data-kanal="' + j[0] + '|email"' + (m.email !== false ? ' checked' : '') + (boleh ? '' : ' disabled') + '></td>' +
              '<td class="tengah" data-l="WhatsApp"><input type="checkbox" data-kanal="' + j[0] + '|wa"' + (m.wa ? ' checked' : '') + (boleh ? '' : ' disabled') + '></td>' +
              '<td data-l="Penerima email" data-fld="PENERIMA_' + ke + '"><input class="in" name="PENERIMA_' + ke + '" value="' + esc(nilai['PENERIMA_' + ke] || '') + '" placeholder="email1, email2"' + (boleh ? '' : ' disabled') + '><span class="galat"></span></td>' +
              '<td data-l="Nomor WhatsApp" data-fld="WA_' + ke + '"><input class="in" name="WA_' + ke + '" value="' + esc(nilai['WA_' + ke] || '') + '" placeholder="08…, 08…"' + (boleh ? '' : ' disabled') + '><span class="galat"></span></td>' +
              (boleh ? '<td><button type="button" class="tbl tbl-kecil" data-aksi="jalankan" data-v="' + j[0] + '" title="Kirim laporan ini sekarang">' + ikon('play', 'ik-s') + 'Jalankan</button></td>' : '') + '</tr>';
          }).join('') + '</tbody></table></div><p class="redup kecil">Notifikasi Critical (temuan baru) dikirim seketika ke penerima Temuan. Setiap laporan hanya memuat kapal dalam cakupan penerimanya di aplikasi.</p></div></section></form>' +
        (boleh ? '<div class="baris mb" style="justify-content:flex-end"><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan pengaturan notifikasi</button></div>' : '') +
        '<div class="grid g2 mb">' +
          (sa ? '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('key-round') + 'Token WhatsApp (Fonnte)</h3>' + (token && token.ada ? '<span class="pil p-laik">Tersimpan</span>' : '<span class="pil p-garis">Belum ada</span>') + '</div><div class="kartu-isi">' +
            '<p class="redup kecil" style="margin-top:0">Disimpan di Script Properties server, tidak pernah dikirim ke peramban. Yang tampil hanya versi tersamar.</p>' +
            '<form class="form" data-kirim="simpanToken" novalidate><div class="fld penuh" data-fld="nilai"><label>Token saat ini</label><input class="in" value="' + esc(token && token.samar || '—') + '" disabled></div>' +
            Form.satu({ k: 'nilai', l: 'Token baru', t: 'sandi', p: 'Tempel token dari dashboard Fonnte', penuh: 1, atr: ' autocomplete="off"' }) + '</form>' +
            '<div class="baris bungkus">' + (token && token.ada ? '<button class="tbl tbl-hantu" data-aksi="hapusToken" style="color:var(--brick)">' + ikon('trash-2') + 'Hapus token</button>' : '') + '<button class="tbl tbl-utama" data-aksi="simpanToken">' + ikon('save') + 'Simpan token</button></div></div></section>' : '') +
          '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('send') + 'Uji kirim</h3></div><div class="kartu-isi"><form class="form" data-kirim="uji" novalidate data-uji>' +
            Form.satu({ k: 'email', l: 'Email tujuan', t: 'email', p: Sesi.boot.me.email || 'nama@perusahaan.co.id' }) + Form.satu({ k: 'hp', l: 'Nomor WhatsApp tujuan', t: 'hp', p: '08…' }) + '</form>' +
            '<div class="baris bungkus"><button class="tbl" data-aksi="uji"' + (boleh ? '' : ' disabled') + '>' + ikon('send') + 'Kirim uji</button><span class="redup kecil" data-hasil-uji></span></div></div></section></div>' +
        '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('list-todo') + 'Antrean pengiriman</h3><span class="redup kecil">150 terakhir · dikuras otomatis tiap menit</span></div><div class="kartu-isi" data-antrean></div></section>';
      Tabel.pasang($('[data-antrean]', ctx.el), { rows: ant.rows, padat: true, batas: 50, kosong: '<p class="redup">Antrean kosong.</p>', kolom: [
        { k: 'dibuat_pada', l: 'Dibuat', f: function (r) { return '<span class="nowrap">' + tglJam(r.dibuat_pada) + '</span>'; } },
        { k: 'kanal', l: 'Kanal', f: function (r) { return '<span class="lencana">' + esc(r.kanal) + '</span>'; } },
        { k: 'jenis', l: 'Jenis', f: function (r) { return esc(String(r.jenis || '').replace(/_/g, ' ')); } },
        { k: 'tujuan', l: 'Tujuan' }, { k: 'subjek', l: 'Subjek', kls: 'sembunyi-m' },
        { k: 'status', l: 'Status', f: function (r) { return '<span class="pil ' + ({ TERKIRIM: 'p-laik', GAGAL: 'p-tidak', ANTRI: 'p-biru', BATAL: 'p-pudar' }[r.status] || 'p-abu') + '">' + esc(r.status) + '</span>' + (r.respon && r.status !== 'TERKIRIM' ? '<span class="sub">' + esc(String(r.respon).slice(0, 80)) + '</span>' : ''); } }
      ] });
      var f = $('form[data-konfig]', ctx.el); f.addEventListener('change', function () { ctx.tahan = true; }); f.addEventListener('input', function () { ctx.tahan = true; });
      ctx.aksi.simpan = function (btn) {
        var data = Pengaturan.beda(f, d.rows), m = {};
        $$('[data-kanal]', f).forEach(function (c) { var p = c.getAttribute('data-kanal').split('|'); m[p[0]] = m[p[0]] || {}; m[p[0]][p[1]] = c.checked; });
        var js = JSON.stringify(Object.assign({}, jenis, m)); if (js !== JSON.stringify(jenis)) data.NOTIF_JENIS = js;
        if (!Object.keys(data).length) { Toast.info('Tidak ada perubahan.'); return; }
        sibuk(btn, T('konfig.simpan', { data: data })).then(function (r) { ctx.tahan = false; segarkanHalaman(); Toast.ok(r.diubah + ' pengaturan notifikasi disimpan.'); }).catch(function (er) { if (!Form.galat(f, er)) Toast.galat(er); });
      };
      ctx.aksi.jalankan = function (btn) {
        var j = btn.getAttribute('data-v');
        sibuk(btn, T('notif.jalankan', { jenis: j })).then(function (r) { segarkanHalaman(); Toast.ok('Laporan ' + j.replace(/_/g, ' ').toLowerCase() + ' dijalankan. ' + Admin.ringkasHasil(r)); }).catch(Toast.galat.bind(Toast));
      };
      ctx.aksi.uji = function (btn) {
        var u = $('[data-uji]', ctx.el), x = Form.baca(u); btn = btn && btn.tagName === 'BUTTON' ? btn : $('[data-aksi=uji]', ctx.el);
        if (!x.email && !x.hp) x.email = Sesi.boot.me.email || '';
        if (!x.email && !x.hp) return Form.galat(u, { fields: { email: 'Isi email atau nomor WA.' } });
        sibuk(btn, T('notif.uji', x)).then(function (r) { $('[data-hasil-uji]', ctx.el).textContent = Admin.ringkasHasil(r); Toast.ok('Pesan uji diproses. Periksa kotak masuk / WhatsApp.'); segarkanHalaman(); }).catch(function (er) { if (!Form.galat(u, er)) Toast.galat(er); });
      };
      var simpanToken = function (nilaiBaru, btn) {
        sibuk(btn, T('rahasia.simpan', { kunci: 'FONNTE_TOKEN', nilai: nilaiBaru })).then(function (r) { segarkanHalaman(); Toast.ok(nilaiBaru === '__HAPUS__' ? 'Token dihapus.' : r.berubah ? 'Token tersimpan (' + r.samar + ').' : 'Tidak ada perubahan.'); })
          .catch(function (er) { var fr = $('form[data-kirim=simpanToken]', ctx.el); if (!fr || !Form.galat(fr, er)) Toast.galat(er); });
      };
      ctx.aksi.simpanToken = function (btn) { var v = ($('form[data-kirim=simpanToken] [name=nilai]', ctx.el) || {}).value || ''; if (!v.trim()) { Toast.awas('Tempel token baru terlebih dahulu.'); return; } simpanToken(v.trim(), btn && btn.tagName === 'BUTTON' ? btn : $('[data-aksi=simpanToken]', ctx.el)); };
      ctx.aksi.hapusToken = function (btn) { Laci.konfirmasi({ judul: 'Hapus token Fonnte?', pesan: 'Notifikasi WhatsApp berhenti sampai token baru diisi.', bahaya: true, ya: 'Hapus' }).then(function (ok) { if (ok) simpanToken('__HAPUS__', btn); }); };
    });
  },

  _kelaiklautan: function (ctx, kepala) {
    return Q('matriks.list', {}).then(function (d) {
      if (ctx.basi()) return;
      var st = ctx.st, boleh = d.boleh.ubah;
      if (!st.kr || st.krVersi !== d.versi || !st.kotorKr) { st.kr = d.kriteria.map(function (k) { return Object.assign({}, k); }); st.krVersi = d.versi; st.amb = { laik: d.ambang.laik, tidak: d.ambang.tidak }; st.kotorKr = false; }
      var opsiInd = Object.keys(d.indikator).map(function (k) { return [k, d.indikator[k].label]; });
      var teksAmbang = function (k) { var s = d.indikator[k.indikator] || {}, sat = k.satuan || s.satuan || '', op = k.arah === 'TURUN' ? '<' : '≥'; return [k.ambang_bersyarat !== '' && k.ambang_bersyarat != null ? 'Bersyarat ' + op + ' ' + k.ambang_bersyarat + ' ' + sat : '', k.ambang_tidak_laik !== '' && k.ambang_tidak_laik != null ? 'Tidak laik ' + op + ' ' + k.ambang_tidak_laik + ' ' + sat : ''].filter(Boolean).join(' · '); };
      var gambar = function () {
        ctx.el.innerHTML = kepala +
          '<div class="kotak kotak-info mb">' + ikon('gauge') + '<div><b>Cara kerja.</b> Kriteria <b>GERBANG</b> yang mencapai ambang TIDAK LAIK langsung membuat kapal TIDAK LAIK. Kriteria lain menurunkan skor berbobot (LAIK = 100, BERSYARAT = 50, TIDAK LAIK = 0). Status akhir mengikuti ambang skor total di bawah. Versi matriks saat ini: <b>v' + esc(d.versi) + '</b>.</div></div>' +
          '<section class="kartu mb"><div class="kartu-kepala"><h3>' + ikon('sliders-horizontal') + 'Ambang skor total</h3>' + (st.kotorKr ? '<span class="pil p-syarat">Draf belum disimpan</span>' : '') + '</div><div class="kartu-isi"><div class="form" data-amb>' +
            Form.satu({ k: 'skor_laik', l: 'LAIK bila skor ≥', t: 'angka', nonaktif: !boleh }, st.amb.laik) + Form.satu({ k: 'skor_tidak_laik', l: 'TIDAK LAIK bila skor <', t: 'angka', nonaktif: !boleh }, st.amb.tidak) + '</div></div></section>' +
          '<section class="kartu mb"><div class="kartu-kepala"><h3>' + ikon('list-checks') + 'Kriteria</h3>' + (boleh ? '<button class="tbl tbl-kecil" data-aksi="tambahKr">' + ikon('plus', 'ik-s') + 'Tambah kriteria</button>' : '') + '</div><div class="kartu-isi" data-kr></div></section>' +
          '<div class="baris bungkus mb" style="justify-content:flex-end">' + (st.kotorKr ? '<button class="tbl tbl-hantu" data-aksi="batalDraf">' + ikon('rotate-ccw') + 'Buang draf</button>' : '') + '<button class="tbl" data-aksi="simulasi">' + ikon('play') + 'Simulasi armada</button>' + (boleh ? '<button class="tbl tbl-utama" data-aksi="simpanKr">' + ikon('save') + 'Simpan matriks</button>' : '') + '</div>' +
          '<div data-simulasi></div>';
        Tabel.pasang($('[data-kr]', ctx.el), { rows: st.kr, padat: true, batas: 100, klik: boleh ? function (k) { formKr(k); } : null, kolom: [
          { k: 'kriteria_id', l: 'Kode', f: function (k) { return '<b class="nowrap">' + esc(k.kriteria_id) + '</b>'; } },
          { k: 'nama', l: 'Kriteria', f: function (k) { return '<span class="sel-utama">' + esc(k.nama) + '</span><span class="sub">' + esc((d.indikator[k.indikator] || {}).label || k.indikator) + '</span>'; } },
          { k: 'sifat', l: 'Sifat', f: function (k) { return '<span class="pil ' + (k.sifat === 'GERBANG' ? 'p-tidak' : 'p-biru') + '">' + esc(k.sifat) + '</span>'; } },
          { k: 'bobot', l: 'Bobot', kls: 'angka' },
          { k: 'ambang', l: 'Ambang', urut: false, f: function (k) { return esc(teksAmbang(k)); } },
          { k: 'aktif', l: 'Aktif', f: function (k) { return k.aktif === 'TIDAK' ? '<span class="pil p-pudar">Tidak</span>' : '<span class="pil p-laik">Ya</span>'; } }
        ] });
        $$('[data-amb] input', ctx.el).forEach(function (i) { i.addEventListener('input', function () { st.amb[i.name === 'skor_laik' ? 'laik' : 'tidak'] = i.value; st.kotorKr = true; ctx.tahan = true; }); });
      };
      var formKr = function (k) {
        var baru = !k, nomor = st.kr.length + 1; k = k || { kriteria_id: 'KLM-' + (nomor < 10 ? '0' : '') + nomor, sifat: 'SKOR', bobot: 10, arah: 'NAIK', aktif: 'YA' };
        var rec = Laci.buka({ judul: baru ? 'Tambah kriteria' : 'Ubah kriteria ' + k.kriteria_id, lebar: 'lebar', laci: true,
          isi: '<form novalidate>' + Form.html([
            { k: 'kriteria_id', l: 'Kode', t: 'kode', w: 1, nonaktif: !baru, b: 'Format KLM-NN' }, { k: 'nama', l: 'Nama kriteria', w: 1 },
            { k: 'indikator', l: 'Indikator (dihitung otomatis)', t: 'pilih', w: 1, o: opsiInd, penuh: 1 },
            { k: 'sifat', l: 'Sifat', t: 'pilih', w: 1, kosong: false, o: [['GERBANG', 'GERBANG — langsung TIDAK LAIK bila lewat ambang'], ['SKOR', 'SKOR — menurunkan skor berbobot']] },
            { k: 'arah', l: 'Arah', t: 'pilih', w: 1, kosong: false, o: [['NAIK', 'Makin besar makin buruk (≥ ambang)'], ['TURUN', 'Makin kecil makin buruk (< ambang)']] },
            { k: 'bobot', l: 'Bobot (0–100)', t: 'angka', w: 1 }, { k: 'pilar', l: 'Pilar', p: 'mis. KL-SAF' },
            { k: 'ambang_bersyarat', l: 'Ambang LAIK BERSYARAT', t: 'angka', b: 'Kosongkan bila tidak dipakai.' }, { k: 'ambang_tidak_laik', l: 'Ambang TIDAK LAIK', t: 'angka' },
            { k: 'satuan', l: 'Satuan', p: 'otomatis dari indikator' }, { k: 'aktif', l: 'Aktif', t: 'saklar', teks: 'Kriteria dipakai dalam perhitungan' },
            { k: 'keterangan', l: 'Keterangan', t: 'panjang' }], k) + '</form>',
          kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="ok">' + ikon('check') + 'Terapkan ke draf</button>',
          aksi: { ok: function () {
            var f = $('form', rec.el); if (!Form.cekWajib(f)) return; var x = Form.baca(f);
            if (!/^KLM-\d{2,3}$/.test(x.kriteria_id)) return Form.galat(f, { fields: { kriteria_id: 'Format KLM-NN.' } });
            if (baru && st.kr.some(function (y) { return y.kriteria_id === x.kriteria_id; })) return Form.galat(f, { fields: { kriteria_id: 'Kode sudah ada.' } });
            if (x.ambang_bersyarat === '' && x.ambang_tidak_laik === '') return Form.galat(f, { fields: { ambang_bersyarat: 'Isi minimal satu ambang.' } });
            x.aktif = x.aktif === 'YA' ? 'YA' : 'TIDAK'; if (!baru) x.kriteria_id = k.kriteria_id;
            if (baru) st.kr.push(x); else Object.assign(k, x);
            st.kotorKr = true; ctx.tahan = true; rec.tutup(); gambar();
          } } });
      };
      ctx.aksi.tambahKr = function () { formKr(null); };
      ctx.aksi.batalDraf = function () { st.kr = null; st.kotorKr = false; ctx.tahan = false; ctx.muatUlang(); };
      ctx.aksi.simulasi = function (btn) {
        var out = $('[data-simulasi]', ctx.el);
        sibuk(btn, Q('matriks.simulasi', { kriteria: st.kr })).then(function (r) {
          var naik = 0, turun = 0, urut = { TIDAK_LAIK: 0, BERSYARAT: 1, LAIK: 2 };
          r.hasil.forEach(function (x) { if (x.status !== x.status_sekarang) { if (urut[x.status] > urut[x.status_sekarang]) naik++; else turun++; } });
          out.innerHTML = '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('activity') + 'Hasil simulasi</h3><span class="redup kecil">' + r.hasil.length + ' kapal · ' + naik + ' membaik · ' + turun + ' memburuk</span></div><div class="kartu-isi" data-sim></div></section>';
          Tabel.pasang($('[data-sim]', out), { rows: r.hasil, padat: true, batas: 200, kolom: [
            { k: 'nama_kapal', l: 'Kapal', f: function (x) { return '<b>' + esc(x.nama_kapal) + '</b>'; } },
            { k: 'status_sekarang', l: 'Sekarang', f: function (x) { return pil('kelaiklautan', x.status_sekarang) + ' <span class="redup kecil">' + persen(x.skor_sekarang) + '</span>'; } },
            { k: 'status', l: 'Dengan draf', f: function (x) { return pil('kelaiklautan', x.status) + ' <span class="redup kecil">' + persen(x.skor) + '</span>' + (x.status !== x.status_sekarang ? ' <b style="color:' + (urut[x.status] > urut[x.status_sekarang] ? 'var(--laik)' : 'var(--brick)') + '">' + (urut[x.status] > urut[x.status_sekarang] ? '▲' : '▼') + '</b>' : ''); } },
            { k: 'pemicu', l: 'Pemicu', urut: false, f: function (x) { return esc((x.pemicu || []).map(function (p) { return p.nama; }).join('; ') || '–'); } }
          ] });
          out.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }).catch(Toast.galat.bind(Toast));
      };
      ctx.aksi.simpanKr = function (btn) {
        Laci.konfirmasi({ judul: 'Simpan matriks kelaiklautan?', pesan: 'Versi matriks naik menjadi v' + (Number(d.versi) + 1) + ' dan status seluruh armada dihitung ulang. Perubahan tercatat di audit log.', ya: 'Simpan' }).then(function (ok) {
          if (!ok) return;
          sibuk(btn, T('matriks.simpan', { kriteria: st.kr, skor_laik: st.amb.laik, skor_tidak_laik: st.amb.tidak }, { sesudah: Admin.sesudahBoot() })).then(function (r) {
            st.kr = null; st.kotorKr = false; ctx.tahan = false; Admin.terapkanBoot(); segarkanHalaman(); Toast.ok('Matriks tersimpan (v' + r.versi + ').');
          }).catch(function (er) {
            if (er.fields) { var k = Object.keys(er.fields)[0], i = Number(String(k).split('.')[0]); Toast.galat((st.kr[i] ? st.kr[i].kriteria_id + ': ' : '') + er.fields[k]); return; }
            Toast.galat(er);
          });
        });
      };
      gambar();
    });
  },

  _checklist: function (ctx, kepala) {
    return Q('template.list', {}).then(function (rows) {
      if (ctx.basi()) return;
      var boleh = Sesi.boleh('PENGATURAN', 'ubah');
      ctx.el.innerHTML = kepala + '<div class="kotak kotak-info mb">' + ikon('list-checks') + '<div>Template KDK, SPM, dan VOTE berasal dari dokumen baku (diimpor dari Master Data → Impor). Versi yang sudah dipakai inspeksi dikunci; General Inspection dapat diubah kapan saja.</div></div>' +
        (rows.length ? '<div class="grid g3">' + rows.map(function (t) {
          return '<section class="kartu"><div class="kartu-isi"><div class="baris-antara"><span class="lencana">' + esc(t.template) + ' · v' + esc(t.versi) + '</span>' + (t.aktif === 'TIDAK' ? '<span class="pil p-pudar">Nonaktif</span>' : '<span class="pil p-laik">Aktif</span>') + '</div>' +
            '<h3 style="margin:10px 0 4px">' + esc(t.nama || LABEL.jenis_inspeksi[t.template] || t.template) + '</h3><p class="redup kecil" style="margin:0 0 12px">' + angka(t.item, 0) + ' item · ' + t.bagian + ' bagian' + (t.keterangan ? ' · ' + esc(t.keterangan) : '') + '</p>' +
            (boleh ? '<button class="tbl tbl-kecil" data-aksi="kelola" data-v="' + esc(t.template) + '">' + ikon('pencil', 'ik-s') + 'Kelola item</button>' : '') + '</div></section>';
        }).join('') + '</div>' : '<div class="kartu">' + Kosong.html('list-checks', 'Belum ada template', 'Impor katalog "Item checklist" dari Master Data → Impor Data.', '<a class="tbl tbl-utama" href="#/master/impor">' + ikon('file-up') + 'Buka Impor Data</a>') + '</div>');
      ctx.aksi.kelola = function (el) { Inspeksi.kelolaTemplate(el.getAttribute('data-v')); };
    });
  },

  _sistem: function (ctx, kepala) {
    return Q('sistem.info', {}).then(function (s) {
      if (ctx.basi()) return;
      var pemicu = ['pemicuMenit', 'jobHarian'].map(function (n) { return [n, s.pemicu.indexOf(n) >= 0]; });
      ctx.el.innerHTML = kepala +
        '<div class="grid g4 kpi-grid mb"><div class="kartu kpi"><b>' + esc(s.versi) + '</b><span>Versi server</span></div><div class="kartu kpi ' + (s.pemicu.length ? 'laik' : 'tidak') + '"><b>' + s.pemicu.length + '</b><span>Pemicu terpasang</span></div>' +
        '<div class="kartu kpi"><b>' + (s.kuota_email == null ? '–' : angka(s.kuota_email, 0)) + '</b><span>Sisa kuota email hari ini</span></div><div class="kartu kpi ' + (s.antrean ? 'syarat' : '') + '"><b>' + angka(s.antrean, 0) + '</b><span>Pesan dalam antrean</span></div></div>' +
        '<div class="grid g2 mb"><section class="kartu"><div class="kartu-kepala"><h3>' + ikon('server') + 'Server</h3></div><div class="kartu-isi"><div class="dl">' +
          [['Zona waktu', s.zona], ['Jam server', tglJam(s.jam_server)], ['WhatsApp (Fonnte)', s.fonnte ? 'Token tersimpan' : 'Belum diisi'], ['Hangatkan cache', s.keep_warm === 'off' ? 'Mati' : 'Aktif'], ['Pemicu', s.pemicu.join(', ') || 'Belum ada']]
            .map(function (x) { return '<div><dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd></div>'; }).join('') + '</div>' +
          (s.pemicu.length ? '' : '<div class="kotak kotak-peringatan mt">' + ikon('circle-alert') + '<div>Pemicu belum terpasang: notifikasi otomatis dan penghitungan harian tidak berjalan. Klik <b>Pasang pemicu</b>.</div></div>') +
          '<div class="baris bungkus mt"><button class="tbl" data-aksi="pemicu">' + ikon('zap') + 'Pasang pemicu</button><button class="tbl" data-aksi="cache">' + ikon('refresh-cw') + 'Bersihkan cache server</button></div></div></section>' +
        '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('database') + 'Database</h3></div><div class="kartu-isi"><div class="dl">' +
          s.spreadsheet.map(function (x) { return '<div><dt>Spreadsheet ' + esc(x.kelompok) + '</dt><dd>' + (x.url ? '<a href="' + esc(x.url) + '" target="_blank" rel="noopener">Buka ' + ikon('external-link', 'ik-s') + '</a>' : '<span style="color:var(--brick)">Belum dibuat</span>') + '</dd></div>'; }).join('') + '</div>' +
          '<div class="dl mt">' + Object.keys(s.tabel).map(function (k) { return '<div><dt>' + esc(k.replace(/_/g, ' ').toLowerCase()) + '</dt><dd>' + (typeof s.tabel[k] === 'number' ? angka(s.tabel[k], 0) : esc(s.tabel[k])) + '</dd></div>'; }).join('') + '</div></div></section></div>' +
        '<p class="redup kecil">Respons terakhir ' + (API.lastMs || '–') + ' ms · klien v' + VERSI + '. "Bersihkan cache server" diperlukan hanya bila spreadsheet diedit langsung di Google Sheets.</p>';
      ctx.aksi.pemicu = function (btn) { sibuk(btn, T('sistem.pasangPemicu', {})).then(function (r) { segarkanHalaman(); Toast.ok('Pemicu terpasang: ' + r.pemicu.join(', ')); }).catch(Toast.galat.bind(Toast)); };
      ctx.aksi.cache = function (btn) { sibuk(btn, T('sistem.bersihkanCache', {})).then(function () { Data.hapusSemua(); segarkanHalaman(); Toast.ok('Cache server dibersihkan. Data dibaca ulang dari spreadsheet.'); }).catch(Toast.galat.bind(Toast)); };
      void pemicu;
    });
  }
});

/* ============================ NOTIFIKASI ============================ */
Router.daftar('notifikasi', {
  judul: 'Notifikasi', kerangka: 'tabel',
  muat: function () { return [['notif.list', {}]]; },
  render: function (ctx) {
    return Q('notif.list', {}).then(function (d) {
      if (ctx.basi()) return;
      var q = ctx.q;
      Notif.ingat(d.rows);
      ctx.el.innerHTML = '<div class="kepala-hal"><div><h1>Notifikasi</h1><p>Pengingat masa berlaku dokumen (H-30, H-14, H-7, lalu harian), temuan, dan perubahan status kelaiklautan.</p></div><div class="baris bungkus">' +
        (d.belum ? '<button class="tbl" data-aksi="baca">' + ikon('check') + 'Tandai semua dibaca</button>' : '') + (Sesi.boleh('PENGATURAN', 'lihat') ? '<a class="tbl" href="#/pengaturan/notifikasi">' + ikon('settings') + 'Atur notifikasi</a>' : '') + '</div></div>' +
        '<div class="kartu filter-bar mb">' + pilihFilter('jenis', 'Jenis', Object.keys(d.jenis || {}).map(function (k) { return [k, d.jenis[k]]; }), q.jenis) + (Sesi.boot.kapal.length > 1 ? pilihFilter('kapal_id', 'Kapal', opsiKapal(), q.kapal_id) : '') +
          '<label class="cek" style="align-self:end;padding-bottom:9px"><input type="checkbox" data-ubah="belum"' + (q.belum ? ' checked' : '') + '> Belum dibaca saja (' + d.belum + ')</label></div><section class="kartu"><div class="kartu-isi" data-daftar></div></section>';
      var saring = function () { return d.rows.filter(function (n) { return (!q.jenis || n.jenis === q.jenis) && (!q.kapal_id || n.kapal_id === q.kapal_id) && (!q.belum || n.belum); }); };
      var gambar = function () {
        var rows = saring();
        $('[data-daftar]', ctx.el).innerHTML = rows.length ? '<div class="notif-daftar">' + rows.slice(0, 300).map(function (n) {
          var bahaya = n.tingkat === 'KRITIS' || n.tingkat === 'BAHAYA';
          return '<a class="notif-baris' + (n.belum ? ' belum' : '') + '" href="' + Notif.href(n) + '" data-notif-id="' + esc(n.notif_id) + '">' + ikon(bahaya ? 'circle-alert' : n.jenis === 'TEMUAN' ? 'triangle-alert' : n.jenis === 'DOKUMEN_KRU' ? 'users' : n.jenis === 'SERTIFIKAT_KAPAL' ? 'badge-check' : 'bell', bahaya ? 'merah' : '') +
            '<span class="isi-flex"><b>' + esc(n.judul) + '</b><small>' + esc(n.pesan || '') + '</small></span><span class="redup kecil nowrap">' + esc(n.nama_kapal ? namaKapalPendek(n.nama_kapal) + ' · ' : '') + tglJam(n.dibuat_pada) + '</span></a>';
        }).join('') + '</div>' + (d.total > d.rows.length ? '<p class="redup kecil">Menampilkan ' + d.rows.length + ' dari ' + d.total + ' notifikasi tahun ini.</p>' : '') : Kosong.html('bell', 'Tidak ada notifikasi', q.belum ? 'Semua notifikasi sudah dibaca.' : 'Notifikasi akan muncul di sini.');
      };
      ctx.aksi.saring = function (el) { var p = {}; p[el.name] = el.value; gantiQ(ctx, Object.assign({}, q, p)); q = ctx.q; gambar(); };
      ctx.aksi.belum = function (el) { gantiQ(ctx, Object.assign({}, q, { belum: el.checked ? '1' : '' })); q = ctx.q; gambar(); };
      ctx.aksi.baca = function (btn) { sibuk(btn, Notif.tandaiBaca() || Promise.resolve()); };
      gambar();
      $('[data-daftar]', ctx.el).addEventListener('click', function (e) { var a = e.target.closest('[data-notif-id]'); if (a) { Notif.baca([a.getAttribute('data-notif-id')]); var n = d.rows.filter(function (x) { return x.notif_id === a.getAttribute('data-notif-id'); })[0]; if (n) n.belum = false; } });
    });
  }
});

/* ============================ AKUN SAYA (profil, foto, warna) ============================ */
var Akun = {
  /** Perkecil foto ke persegi 160 px JPEG agar ringan (< 45 KB teks base64). */
  kompresFoto: function (file) {
    return new Promise(function (ok, gagal) {
      if (!/^image\//.test(file.type)) { gagal(new Error('Pilih berkas gambar (JPG/PNG).')); return; }
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var s = Math.min(img.width, img.height), c = document.createElement('canvas'), ukuran = 160, q = 0.85, hasil;
        c.width = c.height = ukuran;
        c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, ukuran, ukuran);
        URL.revokeObjectURL(url);
        do { hasil = c.toDataURL('image/jpeg', q); q -= 0.1; } while (hasil.length > 44000 && q > 0.3);
        if (hasil.length > 45000) gagal(new Error('Foto terlalu besar setelah diperkecil.')); else ok(hasil);
      };
      img.onerror = function () { URL.revokeObjectURL(url); gagal(new Error('Gambar tidak dapat dibaca.')); };
      img.src = url;
    });
  },
  terapkan: function (me) {
    var b = Sesi.boot; b.me = Object.assign({}, b.me, me); Sesi.terapkanBoot(b);
    var p = $('.hdr .profil'); if (p) p.innerHTML = avatarHtml(b.me) + '<span class="teks"><b>' + esc(b.me.nama) + '</b><small>' + esc(b.me.peran_nama || b.me.peran) + '</small></span>' + ikon('chevron-down', 'ik-s');
    Data.isi('auth.boot', {}, b);
  }
};
Router.daftar('akun', {
  judul: 'Akun saya', menu: false, kerangka: 'kartu',
  render: function (ctx) {
    var me = Sesi.boot.me, b = Sesi.boot, pref = me.pref || {}, st = ctx.st;
    st.foto = st.foto === undefined ? (me.foto || '') : st.foto;
    st.warna = st.warna || me.warna || Tema.BAWAAN;
    var beranda = (window.MENU_DEF || []).filter(function (m) { return b.menu.indexOf(m.id) >= 0; }).map(function (m) { return [m.id, m.l]; });
    var custom = !Tema.PRESET.some(function (p) { return p[0] === String(st.warna).toUpperCase(); });
    ctx.el.innerHTML = '<div class="kepala-hal"><div><h1>Akun saya</h1><p>Profil, foto, warna tampilan, dan cakupan data akun Anda. Warna dan foto ikut tersimpan di akun (berlaku di semua perangkat).</p></div></div>' +
      '<div class="grid g2" style="align-items:start"><div class="kolom gap-l">' +
      '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('user') + 'Profil</h3></div><div class="kartu-isi">' +
        '<div class="baris gap-l mb profil-foto">' + avatarHtml({ nama: me.nama, foto: st.foto }, 84) + '<div class="kolom" style="gap:6px"><label class="tbl tbl-kecil">' + ikon('camera', 'ik-s') + (st.foto ? 'Ganti foto' : 'Unggah foto') + '<input type="file" accept="image/*" hidden data-ubah="foto"></label>' +
          (st.foto ? '<button class="tbl tbl-kecil tbl-hantu" data-aksi="hapusFoto">' + ikon('trash-2', 'ik-s') + 'Hapus foto</button>' : '') + '<span class="redup kecil">Dipotong persegi & diperkecil otomatis.</span></div></div>' +
        '<form novalidate data-profil>' + Form.html([
          { k: 'nama', l: 'Nama lengkap', w: 1 }, { k: 'jabatan', l: 'Jabatan' }, { k: 'email', l: 'Email', t: 'email', b: 'Dipakai untuk notifikasi & login Google.' }, { k: 'telepon', l: 'No. HP / WhatsApp', t: 'hp' }
        ], me) + '</form>' +
        '<div class="dl mt">' + [['Nama pengguna', me.username], ['Peran', me.peran_nama || me.peran], ['Login terakhir', me.login_terakhir ? tglJam(me.login_terakhir) : '–']].map(function (x) { return '<div><dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1] || '–') + '</dd></div>'; }).join('') + '</div></div></section>' +
      '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('sliders-horizontal') + 'Warna & tampilan</h3></div><div class="kartu-isi">' +
        '<div class="fld"><label>Warna utama</label><div class="pilih-warna">' + Tema.PRESET.map(function (p) { return '<button type="button" class="' + (String(st.warna).toUpperCase() === p[0] ? 'aktif' : '') + '" data-aksi="warna" data-v="' + p[0] + '" title="' + esc(p[1]) + '" style="--w:' + p[0] + ';--s:' + p[2] + '"><i></i><span>' + esc(p[1]) + '</span></button>'; }).join('') +
          '<label class="' + (custom ? 'aktif' : '') + '" title="Warna sendiri"><input type="color" value="' + esc(st.warna) + '" data-ubah="warnaBebas"><span>Warna sendiri</span></label></div></div>' +
        '<form novalidate data-pref class="mt">' + Form.html([
          { k: 'padat', t: 'saklar', l: 'Tampilan padat', teks: 'Tabel & kartu lebih rapat (lebih banyak data per layar)' },
          { k: 'beranda', l: 'Halaman pertama setelah masuk', t: 'pilih', kosong: false, o: beranda, def: pref.beranda || 'dashboard' }
        ], { padat: pref.padat ? 'YA' : '', beranda: pref.beranda }) + '</form>' +
        '<p class="redup kecil">Pratinjau langsung diterapkan; klik Simpan agar tersimpan di akun.</p></div></section>' +
      '<div class="baris"><span class="isi-flex"></span><button class="tbl" data-aksi="batal">Batalkan perubahan</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan profil</button></div>' +
      '</div><div class="kolom gap-l">' +
      '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('key-round') + 'Keamanan</h3></div><div class="kartu-isi"><div class="baris bungkus"><button class="tbl" data-aksi="sandi">' + ikon('key-round') + 'Ganti kata sandi</button><button class="tbl tbl-hantu" data-aksi="keluar" style="color:var(--brick)">' + ikon('log-out') + 'Keluar</button></div></div></section>' +
      '<section class="kartu"><div class="kartu-kepala"><h3>' + ikon('ship') + 'Cakupan data</h3><span class="redup kecil">' + (b.cakupan_semua ? 'Semua kapal' : b.kapal.length + ' kapal') + '</span></div><div class="kartu-isi">' +
        (b.kapal.length ? '<div class="chips">' + b.kapal.map(function (k) { return '<span class="pil p-abu">' + esc(k.nama_kapal) + '</span>'; }).join(' ') + '</div>' : '<p class="redup">Belum ada kapal dalam cakupan Anda. Hubungi administrator.</p>') +
        (b.menu.length ? '' : '<div class="kotak kotak-peringatan mt">' + ikon('lock') + '<div>Peran Anda belum memiliki akses menu apa pun. Hubungi administrator.</div></div>') + '</div></section></div></div>';
    var pratinjau = function () { var x = Form.baca($('[data-pref]', ctx.el)); Tema.terapkan(st.warna, { padat: x.padat === 'YA' }); };
    ctx.aksi.sandi = function () { Layar.modalGantiSandi(); };
    ctx.aksi.keluar = function () { Layar.keluar(); };
    ctx.aksi.foto = function (el) { var f = el.files[0]; if (!f) return; Akun.kompresFoto(f).then(function (u) { st.foto = u; ctx.muatUlang(); }).catch(Toast.galat.bind(Toast)); };
    ctx.aksi.hapusFoto = function () { st.foto = ''; ctx.muatUlang(); };
    ctx.aksi.warna = function (el) { st.warna = el.getAttribute('data-v'); $$('.pilih-warna .aktif', ctx.el).forEach(function (x) { x.classList.remove('aktif'); }); el.classList.add('aktif'); pratinjau(); };
    ctx.aksi.warnaBebas = function (el) { st.warna = el.value.toUpperCase(); $$('.pilih-warna .aktif', ctx.el).forEach(function (x) { x.classList.remove('aktif'); }); el.parentNode.classList.add('aktif'); pratinjau(); };
    ctx.aksi.padat = pratinjau;
    $('[data-pref]', ctx.el).addEventListener('change', pratinjau);
    ctx.aksi.batal = function () { delete st.foto; delete st.warna; Tema.terapkan(me.warna, me.pref); ctx.muatUlang(); };
    ctx.aksi.simpan = function (btn) {
      var f = $('[data-profil]', ctx.el); if (!Form.cekWajib(f)) return; var x = Form.baca(f), pr = Form.baca($('[data-pref]', ctx.el));
      var data = { nama: x.nama, jabatan: x.jabatan, email: x.email, telepon: x.telepon, foto: st.foto, warna: st.warna === Tema.BAWAAN ? '' : st.warna, pref: { mode: pref.mode || 'auto', padat: pr.padat === 'YA', beranda: pr.beranda } };
      sibuk(btn, T('auth.profilSimpan', { data: data })).then(function (r) { Akun.terapkan(r.me); delete st.foto; delete st.warna; Toast.ok('Profil tersimpan.'); ctx.muatUlang(); })
        .catch(function (er) { if (!Form.galat(f, er)) Toast.galat(er); });
    };
  }
});
