/* FLEETIQ — Inspeksi (KDK, SPM, VOTE) & General Inspection: daftar, buat, form per bagian (mode daftar / fokus satu item di HP),
 * simpan otomatis ke perangkat (IndexedDB) lalu ke server per bagian, sinkron saat kembali online, alur
 * Draft → Diajukan → Diketahui → Disetujui → Arsip, laporan PDF/Excel/Word/WA ber-QR, dan pengelola template GI.
 * Template checklist (VOTE ±1.200 item) disimpan di IndexedDB per versi: dibuka ulang = 0 panggilan. */
'use strict';
var DINILAI = { BAIK_K1_K2: 1, YA_TIDAK: 1, BAIK_TIDAK: 1, SESUAI_TIDAK: 1, TERSEDIA_TIDAK: 1, SKALA_3: 1 };
var KLAS_AWAL = { 'K-1': 'CRITICAL', 'K-2': 'MAJOR', 'Tidak Berfungsi': 'CRITICAL' };

var Inspeksi = {
  _tpl: {}, _st: {},
  /** v2.12: semua jenis inspeksi aktif (General Inspection kini satu menu dengan inspeksi lain). singkat=true → label pendek.
   *  semua=true → termasuk jenis nonaktif (untuk filter data lama). */
  jenisSemua: function (singkat, semua) {
    var daftar = (Sesi.boot && Sesi.boot.jenis_inspeksi) || [];
    if (!daftar.length) return Object.keys(LABEL.jenis_inspeksi).map(function (k) { return [k, LABEL.jenis_inspeksi[k]]; });
    return daftar.filter(function (j) { return semua || j.aktif; }).map(function (j) { return [j.kode, singkat ? (j.singkatan || j.nama) : j.nama]; });
  },
  jenisNonGI: function (singkat) { return Inspeksi.jenisSemua(singkat); },
  /** Jenis "bebas" (tata letak UMUM, termasuk GI): checklist boleh kosong, temuan bebas, item dikelola dari aplikasi. */
  bebas: function (kode) {
    if (kode === 'GI') return true;
    var j = ((Sesi.boot && Sesi.boot.jenis_inspeksi) || []).filter(function (x) { return x.kode === kode; })[0];
    return j ? (j.tata_letak || 'UMUM') === 'UMUM' : false;
  },
  /** v2.12: kategori Inspektor/Auditor (Syahbandar (MI), Dishub, Class (BKI), Marine Superintendent + tambahan). */
  inspektor: function (semua) { return ((Sesi.boot && Sesi.boot.inspektor) || []).filter(function (r) { return semua || r.aktif; }).map(function (r) { return [r.kode, r.nama]; }); },
  namaInspektor: function (kode) { var r = ((Sesi.boot && Sesi.boot.inspektor) || []).filter(function (x) { return x.kode === kode; })[0]; return r ? r.nama : (kode || ''); },
  jenisDari: function (id) { var m = /^INS-([A-Z][A-Z0-9]*)-/.exec(id || ''); return m ? m[1] : ''; },
  href: function (id) { return '#/inspeksi/' + encodeURIComponent(id); },
  indeks: function () { try { return JSON.parse(localStorage.getItem('fiq_tpl') || '{}'); } catch (e) { return {}; } },
  _catatIndeks: function (t, v) { try { var i = this.indeks(); i[t] = v; localStorage.setItem('fiq_tpl', JSON.stringify(i)); } catch (e) { } },
  /** Template: memori → IndexedDB → server. Kunci berlaku selama jumlah item di boot sama (item berubah = unduh ulang). */
  templat: function (template, versi, o) {
    var self = this, n = Sesi.boot.jumlah_item, kunci = template + '|' + (versi || '');
    if (this.bebas(template)) return Q('template.item', { template: template });
    var e = versi && this._tpl[kunci];
    if (e && e.n === n) return Promise.resolve(e.d);
    var server = function () {
      return Q('template.item', versi ? { template: template, versi: versi } : { template: template }, o).then(function (d) {
        var x = { d: d, n: n }; self._tpl[d.template + '|' + d.versi] = x; Lokal.simpan('templat', d.template + '|' + d.versi, x); self._catatIndeks(d.template, d.versi); return d;
      });
    };
    if (!versi) return server();
    return Lokal.ambil('templat', kunci).then(function (x) { if (x && x.n === n) { self._tpl[kunci] = x; return x.d; } return server(); });
  },
  siapkanTemplat: function (jenis) { if (jenis && !this.bebas(jenis) && !this.indeks()[jenis]) this.templat(jenis, '', { diam: true }).catch(function () { }); },
  opsi: function (it) {
    if (it.o) return String(it.o).split(/\s*[|;,\/]\s*/).filter(Boolean);
    return ((REF_JAWAB[it.t] || {}).opsi || []).slice();
  },
  /** Nilai kepatuhan di klien (cermin nilaiKepatuhan_ di server) untuk tampilan instan. */
  nilai: function (it, j) {
    if (!j) return '';
    if (j.c === 'NA' || j.c === 'NV') return j.c;
    if (DINILAI[it.t]) {
      if (!j.a || /:\s*$/.test(j.a)) return '';
      var tj = REF_JAWAB[it.t] || { nok: [] }, nok = tj.nok.indexOf(j.a) >= 0 || /^(tidak\b|k-[12]$)/i.test(String(j.a).trim());
      if (it.pt) nok = !nok; return nok ? 'NOK' : 'OK';
    }
    if (it.t === 'ANGKA' && (j.c === 'OK' || j.c === 'NOK')) return j.c;
    return '';
  },
  dijawab: function (it, j) { return !!(j && (j.a || j.c || j.v || j.t || (j.x && Object.keys(j.x).length))); },

  /** Modal inspeksi baru. o: { kapal_id, jenis }. v2.12: satu formulir untuk semua jenis (termasuk General Inspection),
   *  kategori Inspektor/Auditor, dan Nakhoda/KKM/Mualim I ikut berganti setiap kali kapal diganti. */
  modalBaru: function (o) {
    o = o || {};
    if (!Sesi.boleh('INSPEKSI', 'tambah')) { Toast.awas('Anda tidak memiliki izin membuat inspeksi.'); return; }
    var jenis = o.jenis || '';
    var kapal = o.kapal_id || (Sesi.boot.kapal.length === 1 ? Sesi.boot.kapal[0].kapal_id : '');
    var bisaKelola = Inspeksi.bolehKelolaKategori();
    var rec = Laci.buka({ judul: jenis ? (LABEL.jenis_inspeksi[jenis] || jenis) + ' baru' : 'Inspeksi baru',
      isi: '<form novalidate>' + Form.html([
        { k: 'jenis', l: 'Jenis inspeksi', t: 'pilih', w: 1, o: Inspeksi.jenisSemua(), def: jenis, atr: ' data-ubah="jenis"' },
        { k: 'kapal_id', l: 'Kapal', t: 'pilih', w: 1, o: opsiKapal(), def: kapal, atr: ' data-ubah="kapal"' },
        { k: 'tgl_mulai', l: 'Tanggal inspeksi', t: 'tanggal', w: 1, def: hariIni() },
        { k: 'lokasi', l: 'Lokasi', p: 'mis. Pelabuhan Hunimua' },
        { k: 'inspektor', l: 'Inspektor / Auditor', t: 'pilih', o: Inspeksi.inspektor(), b: 'Instansi atau pihak pemeriksa. Kosongkan bila pemeriksaan internal oleh pelaksana sendiri.' },
        { k: 'nama_inspektor', l: 'Nama inspektor / auditor', p: 'mis. Capt. Ahmad (KSOP Ambon)' },
        { k: 'nomor_referensi', l: 'No. surat / rencana audit', p: 'opsional, mis. UM.003/12/KSOP-2026', penuh: 1 },
        { k: 'nakhoda', l: 'Nakhoda' }, { k: 'kkm', l: 'KKM' }, { k: 'mualim_1', l: 'Mualim I' }
      ]) + '</form><p class="redup kecil mt-s" data-kru-info>' + ikon('info', 'ik-s') + ' Nakhoda, KKM, dan Mualim I terisi otomatis dari kru on board kapal yang dipilih.</p>' +
      (bisaKelola ? '<p class="kecil mt-s"><a href="#" data-aksi="kategori">' + ikon('sliders-horizontal', 'ik-s') + ' Tambah / ubah kategori jenis inspeksi dan inspektor</a></p>' : '') +
      '<p class="redup kecil mt-s">' + ikon('cloud-off', 'ik-s') + ' Checklist tersimpan di perangkat: tetap dapat diisi saat sinyal hilang.</p>',
      kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="buat">' + ikon('play') + 'Mulai inspeksi</button>',
      aksi: {
        jenis: function (el) { Inspeksi.siapkanTemplat(el.value); },
        kapal: function (el) { isiKru(el.value); },
        kategori: function () { Inspeksi.kelolaKategori(function () { segarkanPilihan(); }); },
        buat: function (btn) {
          var f = $('form', rec.el); if (!Form.cekWajib(f)) return; var p = Form.baca(f);
          sibuk(btn, T('inspeksi.buat', p, { sesudah: [] })).then(function (r) {
            Data.isi('inspeksi.detail', { id: r.id }, r.detail);
            rec.tutup(); Toast.ok('Inspeksi dibuat. Silakan mulai mengisi.'); location.hash = Inspeksi.href(r.id);
          }).catch(function (er) { if (!Form.galat(f, er)) Toast.galat(er); });
        }
      } });
    /* Nilai yang diisi otomatis dicatat; saat kapal diganti, isian otomatis diganti dengan kru kapal baru,
     * sedangkan nama yang diketik sendiri oleh pengguna tidak ditimpa. */
    var oto = {}, POSISI = [['nakhoda', 'NKH'], ['kkm', 'KKM'], ['mualim_1', 'MU1']];
    function isiKru(kid) {
      var f = $('form', rec.el); if (!f) return;
      var e = Data.c[Data.kunci('kru.list', {})], rows = e && e.d && e.d.rows;
      var cari = function (j) { if (!rows || !kid) return ''; var r = rows.filter(function (x) { return x.kapal_id === kid && x.kode_jabatan === j && x.status_penempatan === 'ON_BOARD'; })[0]; return r ? r.nama : ''; };
      POSISI.forEach(function (x) {
        var el = $('[name=' + x[0] + ']', f); if (!el) return;
        var v = cari(x[1]);
        if (!el.value || el.value === oto[x[0]]) { el.value = v; oto[x[0]] = v; }
      });
      var info = $('[data-kru-info]', rec.el);
      if (info && kid && rows) { var ada = POSISI.filter(function (x) { return cari(x[1]); }).length; info.innerHTML = ikon('info', 'ik-s') + ' ' + (ada ? 'Terisi dari kru on board ' + esc(namaKapalPendek((Sesi.peta.kapal[kid] || {}).nama_kapal || '')) + '. Ubah bila berbeda.' : 'Belum ada Nakhoda/KKM/Mualim I on board tercatat untuk kapal ini. Isi manual.'); }
    }
    function segarkanPilihan() {
      var f = $('form', rec.el); if (!f) return;
      [['jenis', Inspeksi.jenisSemua()], ['inspektor', Inspeksi.inspektor()]].forEach(function (x) {
        var el = $('[name=' + x[0] + ']', f); if (!el) return; var v = el.value;
        el.innerHTML = '<option value="">— Pilih —</option>' + x[1].map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === v ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('');
      });
    }
    Inspeksi.siapkanTemplat(jenis);
    if (Sesi.boleh('KRU')) Q('kru.list', {}, { diam: true }).then(function () { var el = $('[name=kapal_id]', rec.el); isiKru(el ? el.value : kapal); }).catch(function () { });
    isiKru(kapal);
  },
  bolehKelolaKategori: function () { return Sesi.superAdmin() || Sesi.boleh('PENGATURAN', 'ubah') || Sesi.boleh('INSPEKSI', 'setujui'); },

  /** v2.12: kelola kategori Jenis Inspeksi & Inspektor/Auditor (tambah, ganti nama, aktif/nonaktif). sesudah() dipanggil setelah ada perubahan. */
  kelolaKategori: function (sesudah) {
    var rec = Laci.buka({ judul: 'Kategori inspeksi', lebar: 'lebar', isi: Kerangka.html('tabel'), kaki: '<button class="tbl" data-aksi="tutup">Tutup</button>' });
    var berubah = false;
    var muat = function () {
      return Q('kategori.list', {}, { paksa: true }).then(function (d) {
        var baris = function (r, tipe) {
          return '<tr><td><b>' + esc(r.nama) + '</b>' + (r.bawaan ? ' <span class="lencana">bawaan</span>' : '') + (!r.aktif ? ' <span class="pil p-abu">Nonaktif</span>' : '') +
            '<span class="sub mono" style="display:block">' + esc(r.kode) + (tipe === 'JENIS' ? (r.bebas ? ' · checklist bebas' : ' · checklist resmi') : (r.eksternal ? ' · eksternal' : ' · internal')) + '</span></td>' +
            '<td class="angka">' + r.dipakai + '</td><td class="kanan nowrap">' + (d.boleh ? '<button class="tbl tbl-kecil" data-aksi="ubah" data-tipe="' + tipe + '" data-kode="' + esc(r.kode) + '">' + ikon('pencil', 'ik-s') + 'Ubah</button>' : '') + '</td></tr>';
        };
        var tabel = function (judul, tipe, rows, ket) {
          return '<div class="baris-antara mb-s mt"><div><h3 style="margin:0">' + judul + '</h3><div class="redup kecil">' + ket + '</div></div>' +
            (d.boleh ? '<button class="tbl tbl-utama tbl-kecil" data-aksi="tambah" data-tipe="' + tipe + '">' + ikon('plus', 'ik-s') + 'Tambah</button>' : '') + '</div>' +
            '<div class="kartu"><table class="tabel"><thead><tr><th style="text-align:left">Nama</th><th class="angka">Dipakai</th><th></th></tr></thead><tbody>' + rows.map(function (r) { return baris(r, tipe); }).join('') + '</tbody></table></div>';
        };
        rec.setIsi('<p class="redup kecil" style="margin-top:0">Kategori dipakai di menu Inspeksi, Temuan, Laporan, dan Rekap Mercusuar. Kategori tidak dihapus; nonaktifkan bila tidak dipakai lagi agar data lama tetap terbaca.</p>' +
          tabel('Jenis inspeksi', 'JENIS', d.jenis, 'Jenis baru memakai formulir umum dengan temuan bebas; item checklist dapat ditambah dari tombol Kelola checklist.') +
          tabel('Inspektor / Auditor', 'INSPEKTOR', d.inspektor, 'Instansi atau pihak pemeriksa (Syahbandar, Dishub, Class, Marine Superintendent, dan lainnya).'));
        rec.aksi.tambah = function (el) { form(el.getAttribute('data-tipe'), null); };
        rec.aksi.ubah = function (el) { var t = el.getAttribute('data-tipe'), k = el.getAttribute('data-kode'); form(t, (t === 'JENIS' ? d.jenis : d.inspektor).filter(function (r) { return r.kode === k; })[0]); };
      }).catch(function (er) { rec.setIsi(Kosong.html('circle-alert', 'Gagal memuat', esc(er.message))); });
    };
    function form(tipe, r) {
      var jn = tipe === 'JENIS', nilai = r ? { kode: r.kode, nama: r.nama, singkatan: r.singkatan, aktif: r.aktif ? 'YA' : 'TIDAK', eksternal: r.eksternal ? 'YA' : 'TIDAK', keterangan: r.keterangan || r.deskripsi || '' } : { aktif: 'YA', eksternal: 'YA' };
      var fld = [{ k: 'nama', l: jn ? 'Nama jenis inspeksi' : 'Nama inspektor / auditor', w: 1, p: jn ? 'mis. Inspeksi ISPS' : 'mis. KSOP Kelas II Ambon' },
        { k: 'singkatan', l: 'Label pendek', p: 'untuk filter & tabel (opsional)' },
        { k: 'kode', l: 'Kode', t: 'kode', p: 'otomatis bila kosong', nonaktif: !!r, b: jn ? 'Menjadi awalan nomor inspeksi (INS-KODE-…). Tidak dapat diubah setelah dibuat.' : 'Tidak dapat diubah setelah dibuat.' }];
      if (!jn) fld.push({ k: 'eksternal', l: '', t: 'saklar', teks: 'Pihak eksternal (regulator / klas)' });
      if (jn && !r) fld.push({ k: 'salin_dari', l: 'Salin item checklist dari', t: 'pilih', o: Inspeksi.jenisSemua(), b: 'Opsional. Kosong = mulai tanpa item (temuan bebas).' });
      fld.push({ k: 'keterangan', l: 'Keterangan', t: 'panjang', penuh: 1 });
      if (r) fld.push({ k: 'aktif', l: '', t: 'saklar', teks: 'Aktif (dapat dipilih saat membuat inspeksi)' });
      var r2 = Laci.buka({ judul: (r ? 'Ubah ' : 'Tambah ') + (jn ? 'jenis inspeksi' : 'inspektor / auditor'), isi: '<form novalidate>' + Form.html(fld, nilai) + '</form>',
        kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
        aksi: { simpan: function (btn) {
          var f = $('form', r2.el); if (!Form.cekWajib(f)) return; var x = Form.baca(f);
          if (r) x.kode = r.kode;
          if (jn) { x.deskripsi = x.keterangan; delete x.keterangan; }
          if (r && x.aktif !== 'YA') x.aktif = 'TIDAK';
          if (!jn) x.eksternal = x.eksternal === 'YA' ? 'YA' : 'TIDAK';
          sibuk(btn, T('kategori.simpan', { tipe: tipe, baru: !r, data: x }, { sesudah: [['auth.boot', {}]] })).then(function (h) {
            r2.tutup(); berubah = true; Toast.ok((jn ? 'Jenis inspeksi ' : 'Inspektor/auditor ') + (r ? 'diperbarui.' : 'ditambahkan (kode ' + h.kode + ').'));
            return Q('auth.boot', {}).then(function (b) { Sesi.terapkanBoot(b); if (typeof sesudah === 'function') sesudah(h); muat(); });
          }).catch(function (er) { if (!Form.galat(f, er)) Toast.galat(er); });
        } } });
    }
    var tutupAsli = rec.tutup;
    rec.tutup = function () { tutupAsli.apply(rec, arguments); if (berubah && !Laci.tumpuk.length) segarkanHalaman(); };
    muat();
  },

  /** Kirim semua draf lokal yang belum terkirim (dipanggil saat online & saat aplikasi dibuka). */
  sinkronSemua: function () {
    if (!Sesi.token || navigator.onLine === false) return Promise.resolve();
    return Lokal.kunci('draf').then(function (ks) {
      return ks.reduce(function (pr, id) {
        return pr.then(function () {
          var S = Inspeksi._st[id]; if (S) return S.kirim();
          return Lokal.ambil('draf', id).then(function (dr) {
            if (!dr || !dr.bag) return;
            var bag = Object.keys(dr.bag).filter(function (b) { return dr.bag[b].kotor; });
            if (!bag.length) return Lokal.hapus('draf', id);
            return bag.reduce(function (p2, b) {
              return p2.then(function () {
                return T('inspeksi.simpanBagian', { id: id, kode_bagian: b, jawaban: dr.bag[b].j }, { sesudah: [] }).then(function () { delete dr.bag[b]; },
                  function (er) { if (er.code === 'CONFLICT' || er.code === 'NOT_FOUND' || er.code === 'FORBIDDEN') delete dr.bag[b]; });
              });
            }, Promise.resolve()).then(function () { return Object.keys(dr.bag).length ? Lokal.simpan('draf', id, dr) : Lokal.hapus('draf', id); });
          });
        });
      }, Promise.resolve());
    }).then(function () { HalIns.bannerDraf(); }).catch(function () { });
  },

  /** Laporan inspeksi lengkap (laporan.data jenis=inspeksi) → dokumen ekspor ber-QR. */
  dokLaporan: function (id) {
    return Q('inspeksi.laporan', { id: id }).then(function (r) {
      var d = r.data; d.items = (d.items || []).filter(function (i) { return !i.tb; });   // butir kelas pelayanan lain tidak dicetak
      if (typeof Pengesahan !== 'undefined') d = Pengesahan.olah(d);
      var J = function (p, def) { return typeof Pengesahan !== 'undefined' ? Pengesahan.jab(d, p, def) : def; }, jj = function (p, def) { var v = J(p, def); return v ? ' (' + v + ')' : ''; };
      var x = d.inspeksi, k = d.kapal, per = kelompokkan(d.items, 'b'), urutB = [];
      d.items.forEach(function (i) { if (urutB.indexOf(i.b) < 0) urutB.push(i.b); });
      var jwb = function (i) { return [i.a, i.v, i.tx].filter(Boolean).join(' · ') || (i.c === 'NA' ? 'N/A' : i.c === 'NV' ? 'N/V' : ''); };
      var verUrl = d.verifikasi ? (/^https?:/.test(d.verifikasi.url) ? d.verifikasi.url : location.href.split('#')[0].replace(/[^/]*$/, '') + d.verifikasi.url.replace(/^\/+/, '')) : '';
      var bagian = [{ judul: 'Ringkasan', kv: [['Kapal', k.nama_kapal + (k.lintas ? ' (Lintas ' + k.lintas + ')' : '')], ['Nomor inspeksi', x.inspeksi_id], ['Tanggal', tgl(x.tgl_mulai, true) + (x.tgl_selesai && x.tgl_selesai !== x.tgl_mulai ? ' s.d. ' + tgl(x.tgl_selesai, true) : '')],
        ['Lokasi', x.lokasi], ['Pelaksana', x.pelaksana_nama], ['Status', LABEL.inspeksi[x.status] || x.status], ['Skor kepatuhan', x.skor_kepatuhan === '' ? '–' : x.skor_kepatuhan + '%'],
        ['Memenuhi / Tidak memenuhi', x.jumlah_ok + ' / ' + x.jumlah_nok], ['N/A / N/V', x.jumlah_na + ' / ' + x.jumlah_nv], ['Nakhoda', x.nakhoda], ['KKM', x.kkm], ['Mualim I', x.mualim_1]] }];
      if (d.temuan.length) bagian.push({ judul: 'Temuan (' + d.temuan.length + ')', tabel: { kepala: ['No', 'Uraian', 'Klasifikasi', 'Batas waktu', 'Status'], baris: d.temuan.map(function (t, n) { return [n + 1, t.uraian, LABEL.klasifikasi[t.klasifikasi] || t.klasifikasi, t.batas_waktu || '', LABEL.temuan[t.status] || t.status]; }) } });
      urutB.forEach(function (b) {
        var rows = per[b].filter(function (i) { return i.t !== 'HEADER'; });
        if (!rows.length) return;
        bagian.push({ judul: per[b][0].nb || b, wa: false, tabel: { kepala: ['No', 'Uraian', 'Jawaban', 'Nilai', 'Catatan'], baris: rows.map(function (i) { return [i.no || '', i.u, jwb(i), i.c === 'NOK' ? 'TIDAK MEMENUHI' + (i.kl ? ' (' + i.kl + ')' : '') : i.c === 'OK' ? 'Memenuhi' : i.c, i.n]; }) } });
      });
      if (x.catatan_umum || x.rekomendasi) bagian.push({ judul: 'Catatan & rekomendasi', teks: [x.catatan_umum, x.rekomendasi ? 'Rekomendasi: ' + x.rekomendasi : ''].filter(Boolean).join('\n\n') });
      if (x.jenis_inspeksi === 'KDK') {      // v2.5: blok tanda tangan sama dengan Checklist TF-101.00.01 (NAMA | JABATAN | TANDA TANGAN)
        bagian.push({ judul: 'Tanggal ' + tgl(x.tgl_selesai || x.tgl_mulai, true), wa: false, tabel: { kepala: ['', 'NAMA', 'JABATAN', 'TANDA TANGAN'],
          baris: [['Pelaksana', x.pelaksana_nama || '', J('PEMERIKSA', 'Manager Teknik'), ''], ['Mengetahui', d.diketahui_nama || x.nakhoda || '', J('NAKHODA', 'Nakhoda'), '']] } });
      } else bagian.push({ judul: 'Pengesahan', kv: [['Dilaksanakan oleh', x.pelaksana_nama + (d._ttd && d._ttd.PEMERIKSA && d._ttd.PEMERIKSA.jabatan != null ? jj('PEMERIKSA', '') : '')],
        [d._ttd && d._ttd.NAKHODA && d._ttd.NAKHODA.jabatan != null ? 'Diketahui (' + J('NAKHODA', 'Nakhoda') + ')' : 'Diketahui (Nakhoda)', d.diketahui_nama ? d.diketahui_nama + (x.diketahui_pada ? ' · ' + tglJam(x.diketahui_pada) : '') : '–'],
        [d._ttd && d._ttd.PENYETUJU && d._ttd.PENYETUJU.jabatan != null ? 'Disetujui (' + J('PENYETUJU', 'Marine Superintendent') + ')' : 'Disetujui (Marine Superintendent)', d.disetujui_nama ? d.disetujui_nama + (x.disetujui_pada ? ' · ' + tglJam(x.disetujui_pada) : '') : '–']] });
      return { judul: (LABEL.jenis_inspeksi[x.jenis_inspeksi] || 'Inspeksi') + ' — ' + k.nama_kapal, sub: (r.kepala.perusahaan || '') + ' · ' + x.inspeksi_id, nama: x.inspeksi_id,
        meta: [['Tanggal', tgl(x.tgl_selesai || x.tgl_mulai, true)], ['Skor', x.skor_kepatuhan === '' ? '–' : x.skor_kepatuhan + '%'], ['Status', LABEL.inspeksi[x.status] || x.status]],
        qr: verUrl ? { url: verUrl, kode: d.verifikasi.kode } : null, bagian: bagian };
    });
  },

  /** Pengelola item template (terutama GI; template lain hanya bila versinya belum dipakai). */
  kelolaTemplate: function (template) {
    if (!Sesi.boleh('PENGATURAN', 'ubah')) { Toast.awas('Hanya pengelola pengaturan yang dapat mengubah template.'); return; }
    var rec = Laci.buka({ judul: 'Template checklist ' + (LABEL.jenis_inspeksi[template] || template), lebar: 'sangat-lebar', laci: true, isi: Kerangka.html('tabel'), kaki: '<span></span>' });
    var muat = function () {
      Q('template.item', { template: template, kelola: 1 }, { paksa: true }).then(function (t) {
        var nb = {}; t.bagian.forEach(function (b) { nb[b.k] = b.n; });
        rec.setIsi('<p class="redup kecil" style="margin-top:0">Versi ' + esc(t.versi) + ' · ' + t.item.length + ' item. Item tipe HEADER menjadi judul kelompok. ' + (Inspeksi.bebas(template) ? 'Perubahan berlaku untuk ' + (LABEL.jenis_inspeksi[template] || template) + ' berikutnya dan yang masih Draft.' : 'Template yang sudah dipakai inspeksi hanya dapat diubah dengan versi baru (impor katalog).') + '</p><div data-t></div>');
        Tabel.pasang($('[data-t]', rec.el), { rows: t.item, padat: true, batas: 300, klik: function (i) { formItem(t, i, nb); }, kosong: Kosong.html('list-checks', 'Belum ada item', 'Tambahkan item pertama. General Inspection tetap dapat dipakai tanpa item (temuan bebas).'), kolom: [
          { k: 'ur', l: '#', kls: 'angka', f: function (i) { return i.ur || ''; } },
          { k: 'b', l: 'Bagian', f: function (i) { return esc(nb[i.b] || i.b); } },
          { k: 'u', l: 'Uraian', f: function (i) { return i.t === 'HEADER' ? '<b>' + esc(i.u) + '</b>' : esc(i.u); } },
          { k: 't', l: 'Tipe jawaban', f: function (i) { return '<span class="lencana">' + esc(i.t) + '</span>' + (i.wf ? ' ' + ikon('camera', 'ik-s') : ''); } },
          { k: 'lk', l: 'Area / lokasi', nilai: function (i) { return i.lk ? Area.nama(i.lk) : ''; }, f: function (i) { return i.t === 'HEADER' ? '' : i.lk ? esc(Area.nama(i.lk)) : '<span class="redup">–</span>'; } }
        ] });
        rec.kaki.innerHTML = '<button class="tbl" data-aksi="area">' + ikon('map-pinned') + 'Hubungkan area</button><span class="isi-flex"></span><button class="tbl tbl-utama" data-aksi="tambah">' + ikon('plus') + 'Tambah item</button>';
        rec.aksi.tambah = function () { formItem(t, null, nb); };
        rec.aksi.area = function () { var r3 = Area.hubungkan(template); r3.o.saatTutup = muat; };
      }).catch(function (er) { rec.setIsi(Kosong.html('circle-alert', 'Gagal memuat', esc(er.message))); });
    };
    function formItem(t, i, nb) {
      var tipe = Object.keys(REF_JAWAB).map(function (k) { return [k, k]; }).concat([['HEADER', 'HEADER (judul kelompok)']]);
      var bagianOpsi = Object.keys(nb).map(function (k) { return k + ' — ' + nb[k]; });
      var nilai = i ? { kode_item: i.k, kode_bagian: i.b, nama_bagian: nb[i.b], uraian: i.u, tipe_jawaban: i.t, opsi_jawaban: i.o || '', wajib_foto: i.wf ? 'YA' : '', regulasi: i.r || '', pilar: i.pl || '', urutan: i.ur || '', no_asli: i.no || '', aktif: 'YA', kode_inventaris: i.ki || '', kode_lokasi: i.lk || '' }
        : { tipe_jawaban: 'BAIK_TIDAK', urutan: (t.item.reduce(function (m, x) { return Math.max(m, x.ur || 0); }, 0) || t.item.length) + 1, aktif: 'YA' };
      var r2 = Laci.buka({ judul: i ? 'Ubah item' : 'Tambah item', lebar: 'lebar',
        isi: '<form novalidate>' + Form.html([
          { k: 'kode_bagian', l: 'Kode bagian', w: 1, t: 'kode', p: 'mis. A', b: bagianOpsi.length ? 'Bagian ada: ' + esc(bagianOpsi.join('; ')) : '' },
          { k: 'nama_bagian', l: 'Nama bagian', p: 'mis. Anjungan' },
          { k: 'uraian', l: 'Uraian item', t: 'panjang', w: 1 },
          { k: 'tipe_jawaban', l: 'Tipe jawaban', t: 'pilih', w: 1, kosong: false, o: tipe },
          { k: 'opsi_jawaban', l: 'Opsi jawaban (khusus PILIHAN)', p: 'pisahkan dengan |' },
          { k: 'no_asli', l: 'Nomor di formulir' }, { k: 'urutan', l: 'Urutan', t: 'angka' },
          { k: 'regulasi', l: 'Kode regulasi', p: 'mis. ID-PM-62-2019; pisahkan ;' }, { k: 'pilar', l: 'Pilar kelaiklautan', p: 'opsional' },
          { k: 'kode_inventaris', l: 'Peralatan inventaris terkait', p: 'mis. INV-LJD; INV-LJA', b: 'Kode Katalog Inventaris (pisahkan ;). Temuan pada item ini menunjuk peralatan tersebut dan dapat ditutup dari menu Inventaris.', penuh: 1 },
          Object.assign(Area.field(nilai.kode_lokasi), { b: 'Temuan dari item ini otomatis memakai area ini. Daftar area: Master Data → Area / Lokasi.' }),
          { k: 'wajib_foto', l: '', t: 'cek', teks: 'Wajib foto bila tidak memenuhi' },
          { k: 'aktif', l: '', t: 'saklar', teks: 'Item aktif (matikan untuk menyembunyikan)' }
        ], nilai) + '</form>',
        kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
        aksi: { simpan: function (btn) {
          var f = $('form', r2.el); if (!Form.cekWajib(f)) return; var x = Form.baca(f);
          x.template = template; x.versi = t.versi; if (i) x.kode_item = i.k; x.aktif = x.aktif === 'YA' ? 'YA' : 'TIDAK';
          if (!x.nama_bagian) x.nama_bagian = nb[x.kode_bagian] || x.kode_bagian;
          // isi checklist tidak berubah → cukup simpan tautan inventaris dan/atau area (boleh untuk versi yang sudah dipakai)
          var inti = i && ['uraian', 'tipe_jawaban', 'kode_bagian'].every(function (k) { return String(x[k]) === String(nilai[k]); });
          var gInv = String(x.kode_inventaris || '') !== String(nilai.kode_inventaris || ''), gLk = String(x.kode_lokasi || '') !== String(nilai.kode_lokasi || ''), hanyaPeta = inti && (gInv || gLk);
          var kerja = !hanyaPeta ? T('template.simpanItem', { data: x }, { sesudah: [] }) : Promise.resolve()
            .then(function () { if (gInv) return T('template.petaInventaris', { kunci: template + '|' + t.versi + '|' + i.k, kode_inventaris: x.kode_inventaris }, { sesudah: [] }); })
            .then(function () { if (gLk) { var pt = {}; pt[i.k] = x.kode_lokasi || ''; return T('lokasi.aturItem', { template: template, versi: t.versi, peta: pt }, { sesudah: [] }); } });
          sibuk(btn, kerja).then(function () { r2.tutup(); Toast.ok(hanyaPeta ? (gInv && gLk ? 'Tautan inventaris & area tersimpan.' : gLk ? 'Area item tersimpan.' : 'Tautan peralatan inventaris tersimpan.') : 'Item template tersimpan.'); muat(); }).catch(function (er) { if (!Form.galat(f, er)) Toast.galat(er); });
        } } });
    }
    muat();
  }
};
window.Inspeksi_sinkron = function () { return Inspeksi.sinkronSemua(); };

/* ---------------- Halaman daftar & form ---------------- */
Router.daftar('inspeksi', {
  judul: function (ctx) { return ctx.param[0] ? ctx.param[0] : 'Inspeksi'; },
  kerangka: 'form',
  muat: function (q, param) { return param && param[0] ? [['inspeksi.detail', { id: param[0] }]] : [['inspeksi.list', {}]]; },
  render: function (ctx) { return ctx.param[0] ? HalIns.form(ctx) : HalIns.daftar(ctx); }
});
/* v2.12: General Inspection bergabung ke menu Inspeksi. Tautan lama (#/general-inspection/...) diarahkan ke sana. */
Router.daftar('general-inspection', { menu: false, judul: 'Inspeksi', render: function (ctx) {
  location.replace(ctx.param[0] ? '#/inspeksi/' + encodeURIComponent(ctx.param[0]) : '#/inspeksi?jenis=GI'); return Promise.resolve();
} });

var HalIns = {
  bannerDraf: function () {
    var el = $('[data-banner-draf]'); if (!el) return;
    Lokal.kunci('draf').then(function (ks) {
      el.innerHTML = ks.length ? '<div class="kotak kotak-peringatan mb">' + ikon('cloud-off') + '<div class="isi-flex">' + ks.length + ' inspeksi memiliki jawaban yang tersimpan di perangkat dan belum terkirim.</div><button class="tbl tbl-kecil" data-aksi="sinkron">' + ikon('cloud-upload', 'ik-s') + 'Kirim sekarang</button></div>' : '';
    });
  },
  /** v2.12: ringkasan temuan Open / Proses / Closed (jumlah + persen) dari baris inspeksi. */
  rekapTemuan: function (rows) {
    var o = 0, p = 0, c = 0; rows.forEach(function (r) { o += r.t_open || 0; p += r.t_proses || 0; c += r.t_closed || 0; });
    var n = o + p + c, pr = function (x) { return n ? Math.round(x / n * 1000) / 10 : 0; };
    return { o: o, p: p, c: c, n: n, po: pr(o), pp: pr(p), pc: n ? Math.round((100 - pr(o) - pr(p)) * 10) / 10 : 0 };
  },
  barTemuan: function (h, besar) {
    if (!h.n) return '<div class="bar-otc kosong' + (besar ? ' besar' : '') + '"><i style="width:100%"></i></div>';
    return '<div class="bar-otc' + (besar ? ' besar' : '') + '" role="img" aria-label="Open ' + h.po + '%, Proses ' + h.pp + '%, Closed ' + h.pc + '%">' +
      (h.o ? '<i class="o" style="width:' + h.po + '%"></i>' : '') + (h.p ? '<i class="p" style="width:' + h.pp + '%"></i>' : '') + (h.c ? '<i class="c" style="width:' + h.pc + '%"></i>' : '') + '</div>';
  },
  persenTeks: function (h) { var f = function (x) { return String(x).replace('.', ','); }; return h.n ? '<span class="otc-o">Open ' + f(h.po) + '%</span> · <span class="otc-p">Proses ' + f(h.pp) + '%</span> · <span class="otc-c">Closed ' + f(h.pc) + '%</span>' : '<span class="redup">Tanpa temuan</span>'; },

  daftar: function (ctx) {
    return Q('inspeksi.list', {}).then(function (d) {
      if (ctx.basi()) return;
      var q = ctx.q, rows = d.rows, saya = Sesi.me.user_id, bebasQ = q.jenis && Inspeksi.bebas(q.jenis);
      Inspeksi.jenisSemua().forEach(function (j) { Inspeksi.siapkanTemplat(j[0]); });
      var kpi = function (v, label, kls, n) { return '<a href="#" class="kartu kpi ' + kls + (q.f === v ? ' aktif-kpi' : '') + '" data-aksi="kpi" data-v="' + v + '"><b>' + n + '</b><span>' + label + '</span></a>'; };
      // jenis yang pernah dipakai tetap muncul di filter walau kategorinya sudah dinonaktifkan
      var dipakai = {}; rows.forEach(function (r) { dipakai[r.jenis_inspeksi] = 1; });
      var opsiJenis = Inspeksi.jenisSemua(true, true).filter(function (j) { return dipakai[j[0]] || ((Sesi.boot.jenis_inspeksi || []).filter(function (x) { return x.kode === j[0]; })[0] || { aktif: true }).aktif; });
      var opsiInsp = Inspeksi.inspektor(true);
      var bisaKelola = Inspeksi.bolehKelolaKategori();
      ctx.el.innerHTML = '<div class="kepala-hal"><div><h1>Inspeksi</h1><p>Semua jenis inspeksi dan audit dalam satu daftar: ' + esc(Inspeksi.jenisSemua(true).map(function (j) { return j[1]; }).join(', ')) + '. Dapat diisi di HP, termasuk saat sinyal hilang.</p></div><div class="baris bungkus">' +
        (bisaKelola ? '<button class="tbl" data-aksi="kategori">' + ikon('sliders-horizontal') + 'Kategori</button>' : '') +
        (bebasQ && Sesi.boleh('PENGATURAN', 'ubah') && !Sesi.superAdmin() ? '<button class="tbl" data-aksi="template">' + ikon('list-checks') + 'Kelola checklist ' + esc(LABEL.jenis_inspeksi[q.jenis] || q.jenis) + '</button>' : '') +
        (Sesi.superAdmin() ? '<a class="tbl" href="#/formulir' + (q.jenis ? '/' + encodeURIComponent(q.jenis) : '') + '">' + ikon('layout-template') + 'Template formulir</a>' : '') +
        '<button class="tbl" data-aksi="ekspor">' + ikon('download') + 'Ekspor</button>' +
        (d.boleh.tambah ? '<button class="tbl tbl-utama" data-aksi="baru">' + ikon('plus') + 'Inspeksi Baru</button>' : '') + '</div></div>' +
        '<div data-banner-draf></div>' +
        '<div class="grid g4 kpi-grid mb" data-kpi></div>' +
        '<section class="kartu mb otc-panel"><div class="kartu-isi"><div class="baris-antara bungkus"><div><h2 class="serif" style="margin:0;font-size:19px">Temuan per kapal</h2><div class="redup kecil">Persentase temuan Open, Proses, dan Closed dari inspeksi yang sesuai filter. Klik kapal untuk menyaring.</div></div>' +
          '<div class="otc-legenda kecil"><span><i class="o"></i>Open</span><span><i class="p"></i>Proses</span><span><i class="c"></i>Closed</span></div></div><div class="otc-grid mt-s" data-otc></div></div></section>' +
        '<div class="kartu filter-bar mb">' + (Sesi.boot.kapal.length > 1 ? pilihFilter('kapal_id', 'Kapal', opsiKapal(), q.kapal_id) : '') +
          pilihFilter('jenis', 'Jenis inspeksi', opsiJenis, q.jenis) +
          (opsiInsp.length ? pilihFilter('inspektor', 'Inspektor / Auditor', opsiInsp, q.inspektor) : '') +
          pilihFilter('status', 'Status', opsiLabel('inspeksi').filter(function (x) { return x[0] !== 'BATAL'; }), q.status) +
          pilihFilter('tm', 'Temuan', [['open', 'Masih ada Open'], ['proses', 'Ada dalam Proses'], ['tuntas', 'Semua Closed'], ['nihil', 'Tanpa temuan']], q.tm) +
          '<div class="fld"><label>Dari</label><input class="in" type="date" name="dari" value="' + esc(q.dari || '') + '" data-ubah="saring"></div><div class="fld"><label>Sampai</label><input class="in" type="date" name="sampai" value="' + esc(q.sampai || '') + '" data-ubah="saring"></div>' +
          cariFilter(q.q, 'Cari nomor / lokasi / pelaksana / auditor') + '<button class="tbl tbl-kecil" data-aksi="segarkan">' + ikon('refresh-cw', 'ik-s') + 'Segarkan</button></div>' +
        '<div class="kartu" data-tabel></div>';
      HalIns.bannerDraf();
      var saring = function (tanpaKapal) {
        var t = (q.q || '').toLowerCase();
        return rows.filter(function (r) {
          if (!tanpaKapal && q.kapal_id && r.kapal_id !== q.kapal_id) return false;
          if (q.jenis && r.jenis_inspeksi !== q.jenis) return false;
          if (q.inspektor && r.inspektor !== q.inspektor) return false;
          if (q.status && r.status !== q.status) return false;
          if (q.f === 'draf' && r.status !== 'DRAFT') return false;
          if (q.f === 'tunggu' && r.status !== 'DIAJUKAN' && r.status !== 'DIKETAHUI') return false;
          if (q.f === 'setuju' && r.status !== 'DISETUJUI' && r.status !== 'ARSIP') return false;
          var n = (r.t_open || 0) + (r.t_proses || 0) + (r.t_closed || 0);
          if (q.tm === 'open' && !r.t_open) return false; if (q.tm === 'proses' && !r.t_proses) return false;
          if (q.tm === 'tuntas' && (!n || r.t_open || r.t_proses)) return false; if (q.tm === 'nihil' && n) return false;
          if (q.dari && r.tgl_mulai < q.dari) return false; if (q.sampai && r.tgl_mulai > q.sampai) return false;
          if (t && (r.inspeksi_id + ' ' + r.lokasi + ' ' + r.pelaksana_nama + ' ' + r.nama_kapal + ' ' + (r.nama_inspektor || '') + ' ' + (r.inspektor_nama || '') + ' ' + (r.nomor_referensi || '')).toLowerCase().indexOf(t) < 0) return false;
          return true;
        });
      };
      var gambarRingkas = function () {
        var rs = saring(), skor = rs.filter(function (r) { return r.skor_kepatuhan !== '' && r.skor_kepatuhan != null && (r.status === 'DISETUJUI' || r.status === 'ARSIP'); });
        var rata = skor.length ? Math.round(skor.reduce(function (n, r) { return n + Number(r.skor_kepatuhan); }, 0) / skor.length) : null;
        var semuaRs = rows.filter(function (r) { return !q.kapal_id || r.kapal_id === q.kapal_id; });
        $('[data-kpi]', ctx.el).innerHTML = kpi('draf', 'Draft', '', hitung(semuaRs, function (r) { return r.status === 'DRAFT'; })) + kpi('tunggu', 'Menunggu persetujuan', 'syarat', hitung(semuaRs, function (r) { return r.status === 'DIAJUKAN' || r.status === 'DIKETAHUI'; })) +
          kpi('setuju', 'Disetujui', 'laik', hitung(semuaRs, function (r) { return r.status === 'DISETUJUI' || r.status === 'ARSIP'; })) + '<div class="kartu kpi"><b>' + (rata == null ? '–' : rata + '%') + '</b><span>Rata-rata skor</span></div>';
        // per kapal (filter lain berlaku, kapal tidak) → kartu kapal dapat diklik
        var dasar = saring(true), per = {};
        dasar.forEach(function (r) { (per[r.kapal_id] = per[r.kapal_id] || []).push(r); });
        var tot = HalIns.rekapTemuan(dasar);
        var kartu = function (kid, nama, rs2, aktif) {
          var h = HalIns.rekapTemuan(rs2);
          return '<a href="#" class="otc-kapal' + (aktif ? ' aktif' : '') + '" data-aksi="pilihKapal" data-kapal="' + esc(kid) + '"><div class="baris-antara"><b>' + esc(nama) + '</b><span class="redup kecil">' + rs2.length + ' inspeksi · ' + h.n + ' temuan</span></div>' +
            HalIns.barTemuan(h) + '<div class="kecil otc-teks">' + HalIns.persenTeks(h) + '</div></a>';
        };
        var urut = Object.keys(per).sort(function (a, b) { var ha = HalIns.rekapTemuan(per[a]), hb = HalIns.rekapTemuan(per[b]); return (hb.o + hb.p) - (ha.o + ha.p) || String((Sesi.peta.kapal[a] || {}).nama_kapal || a).localeCompare(String((Sesi.peta.kapal[b] || {}).nama_kapal || b)); });
        $('[data-otc]', ctx.el).innerHTML = (Sesi.boot.kapal.length > 1 ? kartu('', 'Semua kapal', dasar, !q.kapal_id) : '') +
          urut.map(function (kid) { return kartu(kid, namaKapalPendek((Sesi.peta.kapal[kid] || {}).nama_kapal || per[kid][0].nama_kapal), per[kid], q.kapal_id === kid); }).join('') +
          (!urut.length ? '<div class="redup kecil">Belum ada inspeksi yang sesuai filter.</div>' : '');
        return tot;
      };
      var tabel = Tabel.pasang($('[data-tabel]', ctx.el), { id: 'inspeksi', rows: saring(), klik: function (r) { location.hash = Inspeksi.href(r.inspeksi_id); }, niat: function (r) { return ['inspeksi.detail', { id: r.inspeksi_id }]; }, kolom: [
        { k: 'inspeksi_id', l: 'Inspeksi', f: function (r) { return '<a class="sel-utama" href="' + Inspeksi.href(r.inspeksi_id) + '" style="color:inherit">' + esc(LABEL.jenis_inspeksi[r.jenis_inspeksi] || r.jenis_inspeksi) + '</a><span class="sub mono">' + esc(r.inspeksi_id) + '</span>'; } },
        { k: 'nama_kapal', l: 'Kapal', f: function (r) { return esc(namaKapalPendek(r.nama_kapal)) + (r.lokasi ? '<span class="sub">' + esc(r.lokasi) + '</span>' : ''); } },
        { k: 'tgl_mulai', l: 'Tanggal', f: function (r) { return '<span class="nowrap">' + tgl(r.tgl_mulai) + '</span>'; } },
        { k: 'pelaksana_nama', l: 'Pelaksana / Auditor', nilai: function (r) { return (r.inspektor_nama || '') + r.pelaksana_nama; }, f: function (r) {
          return esc(r.pelaksana_nama) + (r.status === 'DRAFT' && r.pelaksana_id === saya ? ' <span class="lencana">Saya</span>' : '') +
            (r.inspektor || r.nama_inspektor ? '<span class="sub">' + esc([r.inspektor_nama, r.nama_inspektor].filter(Boolean).join(' · ')) + '</span>' : '');
        } },
        { k: 'jumlah_terjawab', l: 'Progres', nilai: function (r) { return r.jumlah_item ? r.jumlah_terjawab / r.jumlah_item : 0; }, f: function (r) {
          if (r.impor) return '<span class="lencana" data-tip="Diimpor dari rekap temuan ' + (r.jenis_inspeksi === 'K4L' ? 'audit internal K4L' : r.jenis_inspeksi === 'DCK' ? 'pemeriksaan docking (sheet Dok)' : 'audit eksternal') + '">' + ikon('file-up', 'ik-s') + (r.jenis_inspeksi === 'DCK' ? ' Impor Dok' : ' Impor audit') + '</span>';
          if (!r.jumlah_item) return '<span class="redup kecil">Temuan bebas</span>';
          var p = Math.min(100, Math.round(r.jumlah_terjawab / r.jumlah_item * 100)); return '<div style="min-width:110px"><div class="kecil"><b>' + p + '%</b> <span class="redup">' + r.jumlah_terjawab + '/' + r.jumlah_item + '</span></div><div class="bar ' + (p === 100 ? 'b-laik' : '') + '"><i style="width:' + p + '%"></i></div></div>';
        } },
        { k: 'skor_kepatuhan', l: 'Skor', kls: 'angka', nilai: function (r) { return r.skor_kepatuhan === '' ? -1 : Number(r.skor_kepatuhan); }, f: function (r) { return r.skor_kepatuhan === '' || r.skor_kepatuhan == null ? '<span class="redup">–</span>' : '<b>' + angka(r.skor_kepatuhan) + '%</b>'; } },
        { k: 't_open', l: 'Temuan O / P / C', nilai: function (r) { return (r.t_open || 0) * 1e4 + (r.t_proses || 0) * 100 + (r.t_closed || 0); }, f: function (r) {
          var h = HalIns.rekapTemuan([r]); if (!h.n) return '<span class="redup kecil">Nihil</span>';
          return '<div style="min-width:120px"><div class="kecil nowrap"><b class="otc-o">' + h.o + '</b> / <b class="otc-p">' + h.p + '</b> / <b class="otc-c">' + h.c + '</b> <span class="redup">(' + String(h.pc).replace('.', ',') + '% closed)</span></div>' + HalIns.barTemuan(h) + '</div>';
        } },
        { k: 'status', l: 'Status', f: function (r) { return pil('inspeksi', r.status); } }
      ], kosong: Kosong.html('clipboard-check', 'Belum ada inspeksi', 'Mulai inspeksi baru dari tombol di kanan atas.', d.boleh.tambah ? '<button class="tbl tbl-utama" data-aksi="baru">' + ikon('plus') + 'Mulai inspeksi</button>' : '') });
      gambarRingkas();
      var ubahQ = function (p) { gantiQ(ctx, Object.assign({}, q, p)); q = ctx.q; };
      var terapkan = function () { tabel.set(saring()); gambarRingkas(); };
      ctx.aksi.saring = function (el) { var p = {}; p[el.name] = el.value; ubahQ(p); if (el.name === 'jenis') { ctx.muatUlang(); return; } terapkan(); };
      ctx.aksi.cari = debounce(function (el) { ubahQ({ q: el.value }); terapkan(); }, 160);
      ctx.aksi.kpi = function (el) { var v = el.getAttribute('data-v'); ubahQ({ f: q.f === v ? '' : v }); ctx.muatUlang(); };
      ctx.aksi.pilihKapal = function (el) { var k = el.getAttribute('data-kapal') || ''; ubahQ({ kapal_id: q.kapal_id === k ? '' : k }); var s2 = $('select[name=kapal_id]', ctx.el); if (s2) s2.value = q.kapal_id || ''; terapkan(); };
      ctx.aksi.baru = function () { Inspeksi.modalBaru({ kapal_id: q.kapal_id, jenis: q.jenis }); };
      ctx.aksi.kategori = function () { Inspeksi.kelolaKategori(); };
      ctx.aksi.template = function () { Inspeksi.kelolaTemplate(q.jenis); };
      ctx.aksi.sinkron = function (el) { sibuk(el, Inspeksi.sinkronSemua()).then(function () { ctx.muatUlang(); }); };
      ctx.aksi.segarkan = function (el) { sibuk(el, Q('inspeksi.list', {}, { paksa: true })).then(function () { ctx.muatUlang(); Toast.ok('Data diperbarui.'); }).catch(Toast.galat.bind(Toast)); };
      ctx.aksi.ekspor = function (el) {
        Ekspor.menu(el, function () {
          var rs = saring(), h = HalIns.rekapTemuan(rs);
          var perK = {}; rs.forEach(function (r) { (perK[r.nama_kapal] = perK[r.nama_kapal] || []).push(r); });
          return { judul: 'Rekap Inspeksi' + (q.jenis ? ' – ' + (LABEL.jenis_inspeksi[q.jenis] || q.jenis) : ''), lanskap: true, nama: 'Rekap_Inspeksi_' + hariIni(),
            meta: [['Per tanggal', tgl(hariIni(), true)], ['Jumlah', rs.length], ['Temuan', h.n + ' (Open ' + h.po + '%, Proses ' + h.pp + '%, Closed ' + h.pc + '%)']],
            bagian: [{ judul: 'Temuan per kapal', tabel: { kepala: ['Kapal', 'Inspeksi', 'Temuan', 'Open', 'Proses', 'Closed', '% Open', '% Proses', '% Closed'],
                baris: Object.keys(perK).sort().map(function (k) { var x = HalIns.rekapTemuan(perK[k]); return [k, perK[k].length, x.n, x.o, x.p, x.c, x.po, x.pp, x.pc]; }) } },
              { judul: 'Inspeksi', tabel: { kepala: ['Nomor', 'Jenis', 'Kapal', 'Tanggal', 'Lokasi', 'Pelaksana', 'Inspektor/Auditor', 'Nama auditor', 'No. surat', 'Terjawab', 'Skor', 'NOK', 'Open', 'Proses', 'Closed', 'Status'],
              baris: rs.map(function (r) { return [r.inspeksi_id, LABEL.jenis_inspeksi[r.jenis_inspeksi] || r.jenis_inspeksi, r.nama_kapal, r.tgl_mulai, r.lokasi, r.pelaksana_nama, r.inspektor_nama || '', r.nama_inspektor || '', r.nomor_referensi || '', r.jumlah_terjawab + '/' + r.jumlah_item, r.skor_kepatuhan, r.jumlah_nok, r.t_open || 0, r.t_proses || 0, r.t_closed || 0, LABEL.inspeksi[r.status]]; }) } }] };
        }, { modul: 'INSPEKSI' });
      };
    });
  },

  form: function (ctx) {
    var id = ctx.param[0], jenis = Inspeksi.jenisDari(id), idx = Inspeksi.indeks()[jenis];
    var pD = Q('inspeksi.detail', { id: id }), pT = Inspeksi.templat(jenis, idx || ''), pL = Lokal.ambil('draf', id);
    return Promise.all([pD, pT, pL]).then(function (r) {
      var d = r[0], t = r[1];
      if (!Inspeksi.bebas(jenis) && t.versi !== d.inspeksi.versi_template) return Inspeksi.templat(jenis, d.inspeksi.versi_template).then(function (t2) { return [d, t2, r[2]]; });
      return r;
    }).then(function (r) { if (!ctx.basi()) HalIns.gambarForm(ctx, r[0], r[1], r[2]); });
  },

  /** State form per inspeksi bertahan selama sesi (render ulang tidak membuang ketikan yang belum tersimpan). */
  state: function (id, d, t, lokal) {
    var S = Inspeksi._st[id];
    if (!S) {
      var imp = /^\[IMPOR\]/.test((d.inspeksi || {}).catatan_umum || '');   // GI hasil impor rekap audit: tampilkan daftar, bukan fokus per item
      S = Inspeksi._st[id] = { baru: true, id: id, jw: {}, kotor: {}, ver: {}, sedang: {}, galat: {}, mode: window.innerWidth < 768 && !imp ? 'fokus' : 'daftar', fi: {}, aktif: '', catatanBuka: {} };
      Object.keys(d.jawaban || {}).forEach(function (b) { (d.jawaban[b] || []).forEach(function (o) { S.jw[o.k] = o; }); });
      if (lokal && lokal.bag) Object.keys(lokal.bag).forEach(function (b) { var x = lokal.bag[b]; if (!x.kotor) return; S.kotor[b] = 1; S.ver[b] = 1; (x.j || []).forEach(function (o) { S.jw[o.k] = o; }); });
    }
    S.berkas = Object.assign(S.berkas || {}, d.berkas || {});            // v2.4: nama & jenis lampiran (ikon chip)
    S.d = d; S.t = t; S.it = {}; S.perB = {}; S.urutB = []; S.impor = /^\[IMPOR\]/.test((d.inspeksi || {}).catatan_umum || '');
    // jenis pelayanan kapal (snapshot saat inspeksi dibuat): butir khusus kelas lain (mis. ekspres pada kapal reguler) tidak ditampilkan
    var lyIns = (d.inspeksi || {}).layanan || '', berlaku = function (i) { return !i.ly || !lyIns || lyIns === 'REGULER_EKSPRES' || i.ly === lyIns; };
    t.item.forEach(function (i) { if (!berlaku(i)) return; S.it[i.k] = i; (S.perB[i.b] = S.perB[i.b] || []).push(i); });
    if (!S.baru) Object.keys(S.perB).forEach(function (b) { if (S.kotor[b]) return; S.perB[b].forEach(function (i) { delete S.jw[i.k]; }); (d.jawaban[b] || []).forEach(function (o) { S.jw[o.k] = o; }); });
    S.baru = false;
    S.namaB = {}; t.bagian.forEach(function (b) { S.namaB[b.k] = b.n; if (S.perB[b.k]) S.urutB.push(b.k); });
    if (!S.aktif || (!S.perB[S.aktif] && S.aktif !== '__temuan' && S.aktif !== '__catatan')) S.aktif = S.urutB[0] || '__temuan';
    S._idx = null; VoteIsi.siapkan(S);                                   // v2.13: sub-bagian & indeks pencarian
    return S;
  },

  gambarForm: function (ctx, d, t, lokal) {
    var x = d.inspeksi, ro = !d.boleh.ubah, S = HalIns.state(x.inspeksi_id, d, t, lokal);
    S.ro = ro; S.ctx = ctx;
    var listHref = '#/inspeksi?jenis=' + encodeURIComponent(x.jenis_inspeksi);
    ctx.el.innerHTML = '<div class="remah"><a href="#/inspeksi">Inspeksi</a> › <a href="' + listHref + '">' + esc(LABEL.jenis_inspeksi[x.jenis_inspeksi] || x.jenis_inspeksi) + '</a> › <span>' + esc(x.inspeksi_id) + '</span></div>' +
      '<section class="kartu mb"><div class="kartu-isi"><div class="ins-kepala"><div class="isi-flex"><div class="baris bungkus">' + pil('inspeksi', x.status) + '<span class="lencana">' + esc(x.jenis_inspeksi) + ' · v' + esc(x.versi_template) + '</span></div>' +
        '<h1 class="serif" style="margin:8px 0 4px;font-size:26px">' + esc(LABEL.jenis_inspeksi[x.jenis_inspeksi] || x.jenis_inspeksi) + ' — <a href="#/kapal/' + encodeURIComponent(x.kapal_id) + '" style="color:inherit">' + esc(d.kapal.nama_kapal) + '</a></h1>' +
        '<div class="redup kecil">' + [tgl(x.tgl_mulai, true), x.lokasi, 'Pelaksana: ' + x.pelaksana_nama, x.inspektor || x.nama_inspektor ? 'Inspektor/Auditor: ' + [Inspeksi.namaInspektor(x.inspektor), x.nama_inspektor].filter(Boolean).join(' – ') : '', x.nomor_referensi ? 'No. surat: ' + x.nomor_referensi : '', x.nakhoda ? 'Nakhoda: ' + x.nakhoda : ''].filter(Boolean).map(esc).join(' · ') + '</div></div>' +
        '<div class="baris bungkus">' + HalIns.tombolAlur(d) + '</div></div>' +
        '<div class="ins-ringkas mt" data-ringkas></div></div></section>' +
      '<div data-kartu-temuan></div>' +                                     // v2.16: kartu total temuan Open / Proses / Closed
      (x.status === 'DRAFT' && /\[Dikembalikan/.test(x.catatan_umum || '') ? '<div class="kotak kotak-peringatan mb">' + ikon('rotate-ccw') + '<div><b>Dikembalikan untuk diperbaiki.</b><br>' + esc((x.catatan_umum.match(/\[Dikembalikan[^\n]*/g) || []).slice(-1)[0] || '') + '</div></div>' : '') +
      (S.impor ? '<div class="kotak kotak-info mb">' + ikon('file-up') + '<div><b>Diimpor dari rekap temuan ' + (x.jenis_inspeksi === 'K4L' ? 'Audit Internal K4L' : x.jenis_inspeksi === 'DCK' ? 'pemeriksaan docking (sheet Dok)' : 'audit eksternal') + '.</b> ' + (x.jenis_inspeksi === 'K4L' ? 'Temuan dikelompokkan per bidang (dokumen & pengawakan, alat keselamatan, pemadam kebakaran, dan seterusnya). ' : x.jenis_inspeksi === 'DCK' ? 'Temuan pemeriksa (MI/BKI) dicatat sebagai defect bebas, lengkap dengan area di kapal. ' : 'Hanya item yang punya temuan yang terisi; item lain tertulis "Tidak ada temuan di rekap". ') +
        'Skor kepatuhan tidak dihitung. Tindak lanjut tiap temuan ada di menu <a href="#/temuan">Temuan &amp; Tindak Lanjut</a>.</div></div>' : '') +
      (ro && x.status === 'DRAFT' ? '<div class="kotak kotak-info mb">' + ikon('lock') + '<div>Inspeksi ini diisi oleh ' + esc(x.pelaksana_nama) + '. Anda melihat dalam mode baca.</div></div>' : '') +
      (S.urutB.length ? VoteIsi.barCari(S) : '') +                       // v2.13: cari item & saringan cepat
      '<div class="ins-tata"><aside class="ins-bagian" data-nav></aside><div data-konten></div></div>' +
      '<div class="ins-kaki" data-kaki></div>';
    HalIns.gambarRingkas(S); HalIns.gambarNav(S); HalIns.gambarKonten(S); HalIns.gambarKaki(S);
    HalIns.pasangAksi(ctx, S); Berkas.pasang(ctx.el);
    // v2.13: VOTE — Data Umum dari Spesifikasi Utama Kapal, sertifikat kapal & tabel kru diisi otomatis bila masih kosong
    var nOto = VoteIsi.otomatis(S, S.ubah);
    if (nOto) { HalIns.gambarKonten(S); HalIns.gambarNav(S); HalIns.gambarRingkas(S); Toast.info(nOto + ' isian VOTE diisi dari Spesifikasi Utama Kapal, Sertifikat Kapal, dan data Kru. Periksa kembali sebelum diajukan.'); }
    HalIns.pasangCari(S);
    if (!ro && Object.keys(S.kotor).length) setTimeout(function () { S.kirim(); }, 400);
  },
  // v2.13: papan ketik & klik di luar untuk hasil pencarian item
  pasangCari: function (S) {
    var root = S.ctx.el, wadah = $('[data-cari-wadah]', root), inp = $('[data-cari]', root);
    if (!wadah || !inp || wadah._siap) return; wadah._siap = true;
    var box = $('[data-hasil]', wadah);
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); var b = $('[data-aksi="keItem"]', box); if (b && !box.classList.contains('sembunyi')) b.click(); }
      else if (e.key === 'Escape') { box.classList.add('sembunyi'); inp.blur(); }
      else if (e.key === 'ArrowDown') { var f = $('[data-aksi="keItem"]', box); if (f) { e.preventDefault(); f.focus(); } }
    });
    box.addEventListener('keydown', function (e) {
      var l = Array.prototype.slice.call(box.querySelectorAll('[data-aksi="keItem"]')), i = l.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' && i < l.length - 1) { e.preventDefault(); l[i + 1].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); (i > 0 ? l[i - 1] : inp).focus(); }
      else if (e.key === 'Escape') { box.classList.add('sembunyi'); inp.focus(); }
    });
    if (root._tutupCari) root.removeEventListener('click', root._tutupCari);
    root._tutupCari = function (e) { if (!wadah.contains(e.target)) box.classList.add('sembunyi'); };
    root.addEventListener('click', root._tutupCari);
  },
  tombolAlur: function (d) {
    var b = d.boleh, h = '<button class="tbl" data-aksi="laporan">' + ikon('printer') + 'Laporan</button>';
    if (b.ubah) h += '<button class="tbl" data-aksi="kepala">' + ikon('pencil') + 'Data inspeksi</button><button class="tbl tbl-utama" data-aksi="ajukan">' + ikon('send') + 'Ajukan</button>';
    if (b.ketahui) h += '<button class="tbl tbl-utama" data-aksi="ketahui">' + ikon('check') + 'Ketahui (Nakhoda)</button>';
    if (b.setujui) h += '<button class="tbl tbl-hijau" data-aksi="setujui">' + ikon('shield-check') + 'Setujui</button>';
    if (b.kembalikan) h += '<button class="tbl" data-aksi="kembalikan">' + ikon('rotate-ccw') + 'Kembalikan</button>';
    if (b.arsip) h += '<button class="tbl" data-aksi="arsip">' + ikon('package') + 'Arsipkan</button>';
    if (b.batal) h += '<button class="tbl tbl-hantu tbl-ikon" data-aksi="lainnya" aria-label="Lainnya">' + ikon('ellipsis') + '</button>';
    return h;
  },
  hitungB: function (S, b) {
    var n = 0, tot = 0, nok = 0;
    (S.perB[b] || []).forEach(function (i) { if (i.t === 'HEADER') return; tot++; var j = S.jw[i.k]; if (Inspeksi.dijawab(i, j)) n++; if (Inspeksi.nilai(i, j) === 'NOK') nok++; });
    return { n: n, tot: tot, nok: nok };
  },
  gambarRingkas: function (S) {
    var el = $('[data-ringkas]', S.ctx.el); if (!el) return;
    var tot = 0, n = 0, ok = 0, nok = 0, na = 0, nv = 0;
    Object.keys(S.it).forEach(function (k) { var i = S.it[k]; if (i.t === 'HEADER') return; var j = S.jw[k]; if (DINILAI[i.t]) tot++; if (DINILAI[i.t] && Inspeksi.dijawab(i, j)) n++; var c = Inspeksi.nilai(i, j); if (c === 'OK') ok++; if (c === 'NOK') nok++; if (c === 'NA') na++; if (c === 'NV') nv++; });
    var skor = ok + nok && !S.impor ? Math.round(ok / (ok + nok) * 1000) / 10 : null, p = tot ? Math.round(n / tot * 100) : 0;
    var temuan = S.d.temuan.length;
    el.innerHTML = (tot ? '<span>' + (S.impor ? 'Item bertemuan' : 'Terjawab') + ' <b>' + n + '/' + tot + '</b> (' + p + '%)</span>' : '') + '<span>Skor kepatuhan <b>' + (skor == null ? '–' : angka(skor) + '%') + '</b></span><span>Memenuhi <b>' + ok + '</b></span><span>Tidak memenuhi <b style="color:var(--brick)">' + nok + '</b></span><span>N/A <b>' + na + '</b></span><span>N/V <b>' + nv + '</b></span><span>Temuan <b>' + temuan + '</b></span>' +
      (tot ? '<div style="flex-basis:100%"><div class="bar b-tebal ' + (p === 100 ? 'b-laik' : '') + '"><i style="width:' + p + '%"></i></div></div>' : '');
    VoteIsi.segarkanBar(S);                                                // v2.13
    HalIns.gambarKartuTemuan(S);                                          // v2.16
  },
  /** v2.16: rekap temuan inspeksi ini per kelompok status (O = Open termasuk draf, P = Proses, C = Closed). */
  rekapTemuanIns: function (rows) {
    var n = { O: 0, P: 0, C: 0, draf: 0 }, N = rows.length, pr = function (x) { return N ? Math.round(x / N * 1000) / 10 : 0; };
    rows.forEach(function (t) { var k = t.kelompok_status || (t.status === 'CLOSED' ? 'C' : ['IN_PROGRESS', 'PENDING_VERIFICATION', 'REJECTED'].indexOf(t.status) >= 0 ? 'P' : 'O'); n[k]++; if (t.status === 'DRAF') n.draf++; });
    return { o: n.O, p: n.P, c: n.C, draf: n.draf, n: N, po: pr(n.O), pp: pr(n.P), pc: N ? Math.round((100 - pr(n.O) - pr(n.P)) * 10) / 10 : 0 };
  },
  gambarKartuTemuan: function (S) {
    var el = $('[data-kartu-temuan]', S.ctx.el); if (!el) return;
    var h = HalIns.rekapTemuanIns(S.d.temuan || []), ft = S.ft || {}, f = function (x) { return String(x).replace('.', ','); };
    var ubin = function (v, label, n, ps, kls, ik) {
      return '<button type="button" class="kt-ubin ' + kls + (S.aktif === '__temuan' && (ft.st || '') === v ? ' aktif' : '') + '" data-aksi="kartuTemuan" data-v="' + v + '" title="Tampilkan temuan ' + esc(label) + '">' +
        '<span class="kt-label">' + ikon(ik, 'ik-s') + esc(label) + '</span><b>' + n + '</b><span class="kt-persen">' + (v ? (h.n ? f(ps) + '%' : '–') : (h.n ? '100%' : 'nihil')) + '</span></button>';
    };
    el.innerHTML = '<section class="kartu mb kartu-temuan-ins"><div class="kartu-isi"><div class="baris-antara bungkus mb-s"><h3 class="kt-judul">' + ikon('triangle-alert') + 'Temuan inspeksi ini</h3>' +
        '<span class="kecil redup">' + (h.n ? HalIns.persenTeks(h) : 'Belum ada temuan') + '</span></div>' +
      '<div class="kt-grid">' + ubin('', 'Total', h.n, 100, 'kt-total', 'sigma') + ubin('O', 'Open', h.o, h.po, 'kt-o', 'circle-alert') + ubin('P', 'Proses', h.p, h.pp, 'kt-p', 'hourglass') + ubin('C', 'Closed', h.c, h.pc, 'kt-c', 'circle-check') + '</div>' +
      HalIns.barTemuan(h, true) +
      (h.draf ? '<div class="kecil redup mt-s">Open termasuk ' + h.draf + ' draf temuan (menjadi Terbuka saat inspeksi diajukan).</div>' : '') + '</div></section>';
  },
  gambarNav: function (S) {
    var el = $('[data-nav]', S.ctx.el); if (!el) return;
    el.innerHTML = S.urutB.map(function (b) {
      var h = HalIns.hitungB(S, b), p = h.tot ? Math.round(h.n / h.tot * 100) : 0;
      return '<a href="#" data-aksi="bagian" data-b="' + esc(b) + '" class="' + (S.aktif === b ? 'aktif ' : '') + (h.tot && h.n === h.tot ? 'lengkap' : '') + '"><div class="baris-antara"><b class="potong">' + esc(S.namaB[b] || b) + '</b>' + (S.kotor[b] ? '<span title="Belum terkirim" style="color:#b07d10">' + ikon('cloud-off', 'ik-s') + '</span>' : '') + '</div>' +
        '<div class="kecil redup baris-antara"><span>' + h.n + '/' + h.tot + '</span>' + (h.nok ? '<span style="color:var(--brick)">' + h.nok + ' NOK</span>' : '') + '</div><div class="bar"><i style="width:' + p + '%"></i></div></a>' + VoteIsi.navSub(S, b);
    }).join('') +
      '<a href="#" data-aksi="bagian" data-b="__temuan" class="' + (S.aktif === '__temuan' ? 'aktif' : '') + '"><div class="baris-antara"><b>' + ikon('triangle-alert', 'ik-s') + ' Temuan</b><span class="lencana">' + S.d.temuan.length + '</span></div></a>' +
      '<a href="#" data-aksi="bagian" data-b="__catatan" class="' + (S.aktif === '__catatan' ? 'aktif' : '') + '"><b>' + ikon('notebook-pen', 'ik-s') + ' Catatan & rekomendasi</b></a>';
    $$('.kt-ubin', S.ctx.el).forEach(function (b) { b.classList.toggle('aktif', S.aktif === '__temuan' && (b.getAttribute('data-v') || '') === ((S.ft || {}).st || '')); });   // v2.16
  },
  gambarKaki: function (S) {
    var el = $('[data-kaki]', S.ctx.el); if (!el) return;
    var fokus = S.mode === 'fokus' && S.perB[S.aktif];
    el.innerHTML = '<span class="status-simpan" data-status></span><span class="isi-flex"></span>' +
      '<button class="tbl tbl-kecil tbl-hantu" data-aksi="navBuka">' + ikon('list-checks', 'ik-s') + '<span class="sembunyi-m">Bagian</span></button>' +
      (fokus ? '<button class="tbl" data-aksi="mundur" aria-label="Sebelumnya">' + ikon('chevron-left') + '</button><button class="tbl tbl-utama" data-aksi="maju">Berikutnya' + ikon('chevron-right') + '</button>'
        : '<button class="tbl" data-aksi="bagianMundur" aria-label="Bagian sebelumnya">' + ikon('chevron-left') + '</button><button class="tbl" data-aksi="bagianMaju">Bagian berikutnya' + ikon('chevron-right') + '</button>');
    HalIns.status(S);
  },
  /** Indikator simpan. */
  status: function (S, jenis, teks) {
    if (jenis) { S.st = jenis; S.stTeks = teks || ''; }
    var el = $('[data-status]', S.ctx && S.ctx.el); if (!el) return;
    var j = S.st || (Object.keys(S.kotor).length ? 'kotor' : 'ok');
    if (S.ro) { el.className = 'status-simpan'; el.innerHTML = ikon('lock', 'ik-s') + 'Mode baca'; return; }
    var t = { ok: 'Tersimpan' + (S.waktu ? ' ' + S.waktu : ''), kotor: 'Tersimpan di perangkat', kirim: 'Mengirim…', galat: S.stTeks || 'Periksa isian bertanda merah', offline: 'Offline · tersimpan di perangkat' }[j];
    el.className = 'status-simpan ' + j; el.innerHTML = '<i class="titik"></i>' + esc(t);
  },

  /* ---------- konten bagian ---------- */
  gambarKonten: function (S) {
    var el = $('[data-konten]', S.ctx.el); if (!el) return;
    if (S.aktif === '__temuan') return HalIns.gambarTemuan(S, el);
    if (S.aktif === '__catatan') return HalIns.gambarCatatan(S, el);
    var b = S.aktif, items = S.perB[b] || [], h = HalIns.hitungB(S, b);
    var kepala = '<div class="baris-antara bungkus mb"><div><h2 class="serif" style="margin:0;font-size:21px">' + esc(S.namaB[b] || b) + '</h2><div class="redup kecil">' + h.n + ' dari ' + h.tot + ' item terjawab' + (h.nok ? ' · <b style="color:var(--brick)">' + h.nok + ' tidak memenuhi</b>' : '') + '</div></div>' +
      '<div class="baris bungkus">' + (!S.ro && h.n < h.tot ? '<button class="tbl tbl-kecil" data-aksi="lompat">' + ikon('arrow-right', 'ik-s') + 'Ke yang belum</button>' : '') +
      (!S.ro && h.n < h.tot && items.some(function (i) { return DINILAI[i.t]; }) ? '<button class="tbl tbl-kecil tbl-hantu" data-aksi="semuaOk" title="Tandai item yang belum dijawab sebagai memenuhi">' + ikon('check', 'ik-s') + 'Sisanya memenuhi</button>' : '') +
      '<div class="segmen"><button data-aksi="mode" data-v="daftar" class="' + (S.mode === 'daftar' ? 'aktif' : '') + '">' + ikon('list-todo', 'ik-s') + 'Daftar</button><button data-aksi="mode" data-v="fokus" class="' + (S.mode === 'fokus' ? 'aktif' : '') + '">' + ikon('circle-dot', 'ik-s') + 'Fokus</button>' +
      '<button data-aksi="mode" data-v="formulir" class="' + (S.mode === 'formulir' ? 'aktif' : '') + '" title="Isian dengan susunan kolom seperti formulir kertas aslinya">' + ikon('table', 'ik-s') + 'Formulir</button></div></div></div>';
    kepala += VoteIsi.umumBar(S, b) + (S.mode !== 'fokus' ? VoteIsi.chipSub(S, b) : '');   // v2.13
    if (S.mode !== 'fokus') items = VoteIsi.saringSub(S, b, items);
    if (S.mode === 'fokus') {
      var nyata = items.filter(function (i) { return i.t !== 'HEADER'; }), fi = Math.max(0, Math.min(S.fi[b] || 0, nyata.length - 1)); S.fi[b] = fi;
      var it = nyata[fi];
      if (!it) { el.innerHTML = kepala + '<div class="kartu">' + Kosong.html('list-checks', 'Bagian kosong', '') + '</div>'; return; }
      var induk = HalIns.judulInduk(S, it);
      el.innerHTML = kepala + '<div class="fokus-info"><span>' + esc(induk) + '</span><span>Item ' + (fi + 1) + ' / ' + nyata.length + '</span></div><div data-item-wadah>' + HalIns.itemHtml(S, it) + '</div>';
    } else if (S.mode === 'formulir') {
      el.innerHTML = kepala + '<div class="fm-tabel">' + HalIns.formulirKepala(S) + items.map(function (i) { return HalIns.itemHtml(S, i); }).join('') + '</div>';
    } else {
      el.innerHTML = kepala + items.map(function (i) { return HalIns.itemHtml(S, i); }).join('');
    }
  },
  /* ---------- mode Formulir: susunan kolom seperti formulir kertas (No · Uraian · ☐ pilihan · Keterangan/Note) ---------- */
  _kdkKurang: function (S, it) { return S.d.inspeksi.jenis_inspeksi === 'KDK' && Inspeksi.opsi(it).join('|').toUpperCase().replace(/\s/g, '') === 'BAIK|K-1|K-2'; },
  formulirKepala: function (S) {
    var jn = S.d.inspeksi.jenis_inspeksi, ket = jn === 'VOTE' ? 'Note' : jn === 'KDK' ? 'Keterangan' : 'Keterangan / catatan';
    var nilai = jn === 'KDK' ? '<span class="fm-2"><span>Baik</span><span>Kurang</span></span>' : 'Penilaian / isian';
    return '<div class="fm-baris fm-judul"><div class="fm-no">No.</div><div class="fm-ur">Uraian</div><div class="fm-nil">' + nilai + '</div><div class="fm-ket">' + ket + '</div></div>';
  },
  formulirBaris: function (S, it) {
    var k = esc(it.k);
    if (it.t === 'HEADER') return '<div class="fm-baris fm-h" data-item="' + k + '"><div class="fm-no">' + esc(it.no || '') + '</div><div class="fm-ur">' + esc(it.u) + '</div></div>';
    var j = S.jw[it.k] || {}, c = Inspeksi.nilai(it, j), ro = S.ro, opsi = Inspeksi.opsi(it), galat = S.galat[it.k], mati = ro ? ' disabled' : '';
    var kotak = function (o, label) {
      var pilih = j.a === o && j.c !== 'NA' && j.c !== 'NV';
      return '<button type="button" class="fm-kotak' + (pilih ? ' pilih' : '') + '" data-aksi="pilih" data-k="' + k + '" data-v="' + esc(o) + '"' + mati + ' aria-pressed="' + pilih + '"><i>' + (pilih ? ikon('check', 'ik-s') : '') + '</i>' + esc(label == null ? o : label) + '</button>';
    };
    var nil;
    if (HalIns._kdkKurang(S, it)) nil = '<span class="fm-2"><span>' + kotak('Baik', '') + '</span><span>' + kotak('K-1') + kotak('K-2') + '</span></span>';
    else if (DINILAI[it.t] || (it.t === 'PILIHAN' && opsi.length)) {
      nil = opsi.map(function (o) { return kotak(o); }).join('');
      if (j.a && /:\s*$/.test(j.a)) nil += '<input class="in fm-in" data-ketik="isi" data-k="' + k + '" data-f="t" value="' + esc(j.t || '') + '"' + mati + ' placeholder="' + esc(j.a) + '">';
    } else {
      var tipe = it.t === 'ANGKA' ? 'number' : it.t === 'TANGGAL' ? 'date' : 'text';
      nil = '<span class="fm-titik">:</span><input class="in fm-in" type="' + tipe + '"' + (tipe === 'number' ? ' step="any" inputmode="decimal"' : '') + ' data-ketik="isi" data-k="' + k + '" data-f="' + (it.t === 'TEKS' ? 't' : 'v') + '" value="' + esc(it.t === 'TEKS' ? j.t || '' : j.v || '') + '"' + mati + '>';
    }
    var na = '<button type="button" class="fm-kotak fm-na' + (j.c === 'NA' ? ' pilih' : '') + '" data-aksi="pilih" data-k="' + k + '" data-c="NA" title="Tidak berlaku"' + mati + '><i>' + (j.c === 'NA' ? ikon('check', 'ik-s') : '') + '</i>N/A</button>';
    var ket = '<input class="in fm-in" data-ketik="isi" data-k="' + k + '" data-f="n" value="' + esc(j.n || '') + '"' + mati + ' placeholder="' + (c === 'NA' ? 'Keterangan N/A (opsional)' : '') + '" aria-label="Keterangan">';
    var bk = HalIns.buktiHtml(S, it, j, ro, c);
    var h = '<div class="fm-baris' + (c === 'NOK' ? ' nok' : Inspeksi.dijawab(it, j) ? ' dijawab' : '') + (galat ? ' salah' : '') + '" data-item="' + k + '"><div class="fm-no">' + esc(it.no || '') + '</div><div class="fm-ur">' + esc(it.u) + '</div><div class="fm-nil">' + nil + '</div><div class="fm-ket">' + na + ket + bk + '</div>';
    var ekstra = '';
    if (c === 'NOK' && !ro) {
      var kl = j.kl || KLAS_AWAL[j.a] || 'MAJOR';
      ekstra += '<div class="klas-pilih">' + ['CRITICAL', 'MAJOR', 'MINOR', 'OBSERVATION'].map(function (x) { return '<button type="button" class="' + (kl === x ? 'pilih' : '') + '" data-aksi="klas" data-k="' + k + '" data-v="' + x + '">' + LABEL.klasifikasi[x] + '</button>'; }).join('') + '</div>' +
        '<input class="in fm-in" data-ketik="isi" data-k="' + k + '" data-f="u" value="' + esc(j.u || '') + '" placeholder="Uraian temuan (opsional)">';
    }
    if (ekstra || galat) h += '<div class="fm-ekstra">' + ekstra + (galat ? '<span class="galat-item">' + esc(galat) + '</span>' : '') + '</div>';
    var vx = VoteIsi.xHtml(S, it, j, ro) + (VoteIsi.vote(S) && S.d.vote.umum[it.k] ? VoteIsi.umumHtml(S, it, j) : '');   // v2.13
    if (vx) h += '<div class="fm-ekstra fm-vx">' + vx + '</div>';
    return h + '</div>';
  },

  judulInduk: function (S, it) {
    var p = it.ind && S.it[it.ind]; if (p) return p.u;
    var items = S.perB[it.b] || [], idx = items.indexOf(it);
    for (var i = idx - 1; i >= 0; i--) if (items[i].t === 'HEADER') return items[i].u;
    return S.namaB[it.b] || '';
  },
  itemHtml: function (S, it) {
    if (S.mode === 'formulir') return HalIns.formulirBaris(S, it);
    if (it.t === 'HEADER') return '<div class="item header-item" data-item="' + esc(it.k) + '"><h4>' + (it.no ? esc(it.no) + ' ' : '') + esc(it.u) + '</h4></div>';
    var j = S.jw[it.k] || {}, c = Inspeksi.nilai(it, j), ro = S.ro, k = esc(it.k), galat = S.galat[it.k];
    var h = '<div class="kartu item' + (c === 'NOK' ? ' nok' : Inspeksi.dijawab(it, j) ? ' dijawab' : '') + (galat ? ' salah' : '') + '" data-item="' + k + '">' +
      '<div class="item-kepala">' + (it.no ? '<span class="item-no">' + esc(it.no) + '</span>' : '') + '<div class="uraian">' + esc(it.u) + '</div>' + (it.wf ? '<span title="Wajib foto bila tidak memenuhi" class="redup">' + ikon('camera', 'ik-s') + '</span>' : '') + '</div>' +
      (ro ? '' : VoteIsi.lencanaRawan(S, it.k));
    var tanda = [];
    if (it.r) String(it.r).split(';').forEach(function (r) { r = r.trim(); if (!r) return; var g = (S.t.regulasi || {})[r]; tanda.push('<span class="lencana" data-tip="' + esc(g ? g.n : r) + '">' + esc(g ? g.n : r) + '</span>'); });
    if (it.rd) tanda.push('<span class="kecil redup">' + esc(it.rd) + '</span>');
    if (it.lk) tanda.push(Area.lencana(it.lk));
    if (tanda.length) h += '<div class="item-tanda">' + tanda.join('') + '</div>';
    var inv = S.d.inventaris && S.d.inventaris[it.k]; if (inv && inv.length) h += V21.petunjukInv(inv, (S.d.inspeksi || {}).kapal_id);
    var pt = S.d.petunjuk && S.d.petunjuk[it.k]; if (pt) h += '<div class="petunjuk">' + ikon('info', 'ik-s') + ' Data sistem: ' + esc(pt) + '</div>';
    var tc = !ro && S.d.tercatat && S.d.tercatat[it.k];
    if (tc) h += '<div class="petunjuk tercatat">' + ikon('copy', 'ik-s') + ' <span>Sudah tercatat ' + klas(tc.kl) + ' <b>' + esc(tc.u) + '</b> <span class="redup">(' + esc(tc.id) + ' · ' + esc(tc.j || '') + ' · ' + esc(LABEL.temuan[tc.s] || tc.s) + (tc.n > 1 ? ' · ×' + tc.n : '') + ')</span>. Bila masih tidak memenuhi, dicatat sebagai kejadian ulang pada temuan ini, bukan temuan baru. <a href="#/temuan?buka=' + encodeURIComponent(tc.id) + '" target="_blank" rel="noopener">Lihat</a></span></div>';
    var opsi = Inspeksi.opsi(it);
    if (ro) {
      var teks = [j.a, j.v, j.t].filter(Boolean).join(' · ') || (c === 'NA' ? 'Tidak berlaku (N/A)' : c === 'NV' ? 'Tidak dapat diverifikasi (N/V)' : '');
      h += '<div class="jawab">' + (teks ? '<b>' + esc(teks) + '</b>' : '<span class="redup">' + (S.impor ? 'Tidak ada temuan di rekap' : 'Belum dijawab') + '</span>') + (c === 'NOK' ? ' ' + klas(j.kl) : c === 'OK' ? ' <span class="pil p-laik">Memenuhi</span>' : '') + '</div>';
      if (j.u) h += '<div class="kecil mt-s" style="white-space:pre-line"><b>Temuan:</b> ' + esc(j.u) + '</div>';
      if (j.n) h += '<div class="kecil mt-s redup">Catatan: ' + esc(j.n) + '</div>';
      h += VoteIsi.xHtml(S, it, j, true);
      if (j.f && j.f.length) h += HalIns.buktiHtml(S, it, j, true);
      return h + '</div>';
    }
    if (DINILAI[it.t] || (it.t === 'PILIHAN' && opsi.length)) {
      var tj = REF_JAWAB[it.t] || { nok: [] };
      h += '<div class="jawab">' + opsi.map(function (o) {
        var nokO = DINILAI[it.t] && (tj.nok.indexOf(o) >= 0 || /^(tidak\b|k-[12]$)/i.test(o)); if (it.pt && DINILAI[it.t]) nokO = !nokO;
        return '<button type="button" class="' + (DINILAI[it.t] ? (nokO ? 'nok' : 'ok') : 'ok') + (j.a === o && j.c !== 'NA' && j.c !== 'NV' ? ' pilih' : '') + '" data-aksi="pilih" data-k="' + k + '" data-v="' + esc(o) + '">' + esc(o) + '</button>';
      }).join('') + '<span class="pisah"></span>' +
        '<button type="button" class="na' + (j.c === 'NA' ? ' pilih' : '') + '" data-aksi="pilih" data-k="' + k + '" data-c="NA" title="Tidak berlaku">N/A</button>' +
        (DINILAI[it.t] ? '<button type="button" class="nv' + (j.c === 'NV' ? ' pilih' : '') + '" data-aksi="pilih" data-k="' + k + '" data-c="NV" title="Tidak dapat diverifikasi">N/V</button>' : '') + '</div>';
      if (j.a && /:\s*$/.test(j.a)) h += '<div class="isian mt-s"><input class="in" data-ketik="isi" data-k="' + k + '" data-f="t" value="' + esc(j.t || '') + '" placeholder="Lengkapi: ' + esc(j.a) + '"></div>';
    } else {
      var tipe = it.t === 'ANGKA' ? 'number' : it.t === 'TANGGAL' ? 'date' : 'text';
      h += '<div class="isian"><input class="in" type="' + tipe + '"' + (tipe === 'number' ? ' step="any" inputmode="decimal"' : '') + ' data-ketik="isi" data-k="' + k + '" data-f="' + (it.t === 'TEKS' ? 't' : 'v') + '" value="' + esc(it.t === 'TEKS' ? j.t || '' : j.v || '') + '" placeholder="' + (it.t === 'ANGKA' ? 'Nilai' : it.t === 'TEKS' ? 'Isian' : '') + '">' +
        (it.t === 'ANGKA' ? '<div class="jawab" style="border:0;padding:0"><button type="button" class="ok' + (j.c === 'OK' ? ' pilih' : '') + '" data-aksi="pilih" data-k="' + k + '" data-c="OK">Memenuhi</button><button type="button" class="nok' + (j.c === 'NOK' ? ' pilih' : '') + '" data-aksi="pilih" data-k="' + k + '" data-c="NOK">Tidak memenuhi</button></div>' : '') +
        '<span class="isi-flex"></span><div class="jawab" style="border:0;padding:0"><button type="button" class="na' + (j.c === 'NA' ? ' pilih' : '') + '" data-aksi="pilih" data-k="' + k + '" data-c="NA">N/A</button></div></div>';
    }
    h += VoteIsi.umumHtml(S, it, j) + VoteIsi.xHtml(S, it, j, false);     // v2.13: Data Umum & kolom tambahan VOTE
    if (c === 'NOK') {
      var kl = j.kl || KLAS_AWAL[j.a] || 'MAJOR';
      h += '<div class="draf-temuan"><div class="baris-antara bungkus"><b class="kecil">' + ikon('triangle-alert', 'ik-s') + ' Draf temuan otomatis</b><div class="klas-pilih">' +
        ['CRITICAL', 'MAJOR', 'MINOR', 'OBSERVATION'].map(function (x) { return '<button type="button" class="' + (kl === x ? 'pilih' : '') + '" data-aksi="klas" data-k="' + k + '" data-v="' + x + '">' + LABEL.klasifikasi[x] + '</button>'; }).join('') + '</div></div>' +
        '<textarea class="in mt-s" rows="2" data-ketik="isi" data-k="' + k + '" data-f="u" placeholder="Uraian temuan (bila kosong: &quot;Tidak memenuhi: ' + esc(it.u.slice(0, 60)) + '&quot;)">' + esc(j.u || '') + '</textarea>' +
        '</div>';
    }
    h += HalIns.buktiHtml(S, it, j, false, c);
    var tampilCatatan = c === 'NA' || c === 'NV' || j.n || S.catatanBuka[it.k];
    h += tampilCatatan ? '<div class="catatan-item fld"><label class="kecil">' + (c === 'NA' ? 'Keterangan N/A <span class="redup">(opsional)</span>' : 'Catatan') + '</label><textarea class="in" data-ketik="isi" data-k="' + k + '" data-f="n" placeholder="' + (c === 'NA' ? 'mis. Item tidak ada di kapal ini' : 'Catatan tambahan') + '">' + esc(j.n || '') + '</textarea></div>'
      : '<button type="button" class="tautan-kecil mt-s" data-aksi="bukaCatatan" data-k="' + k + '">' + ikon('plus', 'ik-s') + 'Catatan</button>';
    h += '<div class="galat-item">' + esc(galat || '') + '</div></div>';
    return h;
  },
  /** v2.4: lampiran / evidence per item (foto, video, dokumen) — tersedia di semua item, apa pun jawabannya. */
  buktiHtml: function (S, it, j, ro, c) {
    var f = j.f || [], k = esc(it.k), meta = S.berkas || {}, wajib = it.wf && c === 'NOK' && !f.length;
    var chip = function (id, n) {
      var m = meta[id] || {}, nama = m.n || ('Bukti ' + (n + 1));
      return '<span class="bk">' + ikon(Berkas.ikonMime(m.m), 'ik-s') + '<a href="#" data-lihat-berkas="' + esc(id) + '" class="potong" title="' + esc(nama) + '">' + esc(nama) + '</a>' +
        (ro ? '' : '<button type="button" class="tbl tbl-hantu tbl-kecil tbl-ikon" data-aksi="hapusFoto" data-k="' + k + '" data-f="' + esc(id) + '" aria-label="Hapus lampiran">' + ikon('x', 'ik-s') + '</button>') + '</span>';
    };
    if (ro) return f.length ? '<div class="bukti-item">' + ikon('paperclip', 'ik-s') + '<div class="foto-item">' + f.map(chip).join('') + '</div></div>' : '';
    return '<div class="bukti-item' + (wajib ? ' wajib' : '') + '">' + (f.length ? '<div class="foto-item">' + f.map(chip).join('') + '</div>' : '') +
      '<label class="tbl tbl-kecil' + (wajib ? ' tbl-utama' : ' tbl-hantu') + '" title="Foto, video, PDF, Word, atau Excel">' + ikon('paperclip', 'ik-s') + '<span>' + (wajib ? 'Lampiran (wajib)' : f.length ? 'Tambah lampiran' : 'Lampiran') + '</span>' +
      '<input type="file" accept="' + Berkas.ACCEPT_BUKTI + '" multiple hidden data-ubah="foto" data-k="' + k + '"></label></div>';
  },
  gambarItem: function (S, k) {
    var el = S.ctx.el.querySelector('[data-item="' + k.replace(/"/g, '\\"') + '"]'); if (!el) return;
    var fokusEl = document.activeElement, kembali = fokusEl && el.contains(fokusEl) && fokusEl.getAttribute('data-f');
    var t = document.createElement('div'); t.innerHTML = HalIns.itemHtml(S, S.it[k]); el.replaceWith(t.firstChild);
    if (kembali) { var f = S.ctx.el.querySelector('[data-item="' + k + '"] [data-f="' + kembali + '"]'); if (f) f.focus(); }
  },
  gambarTemuan: function (S, el) {
    var gi = Inspeksi.bebas(S.d.inspeksi.jenis_inspeksi) && !S.urutB.length, semua = S.d.temuan, ft = S.ft = S.ft || { st: '', kl: '', area: '', q: '' };
    var h = HalIns.rekapTemuanIns(semua), adaArea = semua.some(function (t) { return t.kode_lokasi; });
    var klasAda = {}; semua.forEach(function (t) { klasAda[t.klasifikasi] = (klasAda[t.klasifikasi] || 0) + 1; });
    var areaAda = {}; semua.forEach(function (t) { var a = t.kode_lokasi || '-'; areaAda[a] = (areaAda[a] || 0) + 1; });
    var urut = function (rs) { return urutkan(rs, function (t) { return ({ CRITICAL: 0, MAJOR: 1, MINOR: 2, OBSERVATION: 3 }[t.klasifikasi] || 9) + t.temuan_id; }); };
    el.innerHTML = '<div class="baris-antara bungkus mb"><div><h2 class="serif" style="margin:0;font-size:21px">Temuan inspeksi</h2><div class="redup kecil">Jawaban "tidak memenuhi" otomatis menjadi draf temuan; status menjadi Terbuka saat inspeksi diajukan.</div></div>' +
      (!S.ro ? '<button class="tbl tbl-utama" data-aksi="temuanBebas">' + ikon('plus') + 'Temuan ' + (gi ? '' : 'di luar checklist') + '</button>' : '') + '</div>' +
      (semua.length ? '<div class="kartu filter-bar mb ft-ins">' +
        '<div class="fld"><label>Status</label><div class="segmen segmen-gulir" role="group" aria-label="Saring status">' + [['', 'Semua', h.n], ['O', 'Open', h.o], ['P', 'Proses', h.p], ['C', 'Closed', h.c]].map(function (x) {
          return '<button type="button" data-aksi="ftSt" data-v="' + x[0] + '" class="' + (ft.st === x[0] ? 'aktif' : '') + '">' + x[1] + ' <span class="jml">' + x[2] + '</span></button>'; }).join('') + '</div></div>' +
        '<div class="fld"><label>Klasifikasi</label><select class="in" data-ft="kl"><option value="">Semua</option>' + opsiLabel('klasifikasi').filter(function (o) { return klasAda[o[0]] || ft.kl === o[0]; }).map(function (o) { return '<option value="' + o[0] + '"' + (ft.kl === o[0] ? ' selected' : '') + '>' + esc(o[1]) + ' (' + (klasAda[o[0]] || 0) + ')</option>'; }).join('') + '</select></div>' +
        (adaArea ? '<div class="fld"><label>Area / lokasi</label><select class="in" data-ft="area"><option value="">Semua</option>' + Object.keys(areaAda).sort(function (a, b) { return a === '-' ? 1 : b === '-' ? -1 : Area.nama(a).localeCompare(Area.nama(b)); }).map(function (a) { return '<option value="' + esc(a) + '"' + (ft.area === a ? ' selected' : '') + '>' + esc(a === '-' ? '(Belum ada area)' : Area.nama(a)) + ' (' + areaAda[a] + ')</option>'; }).join('') + '</select></div>' : '') +
        '<div class="fld ft-cari"><label>Cari</label><input class="in" type="search" data-ft="q" value="' + esc(ft.q) + '" placeholder="Uraian / komponen / ID"></div>' +
        '<button type="button" class="tbl tbl-kecil tbl-hantu" data-aksi="ftReset"' + (ft.st || ft.kl || ft.area || ft.q ? '' : ' hidden') + '>' + ikon('rotate-ccw', 'ik-s') + 'Reset</button></div>' : '') +
      '<div class="kartu" data-t></div>';
    var kirimDulu = Object.keys(S.kotor).length ? '<p class="redup kecil">Beberapa jawaban belum terkirim; daftar ini diperbarui setelah tersinkron.</p>' : '';
    if (kirimDulu) el.insertAdjacentHTML('beforeend', kirimDulu);
    var saring = function () {
      var q = (ft.q || '').toLowerCase();
      return semua.filter(function (t) {
        if (ft.st && (t.kelompok_status || 'O') !== ft.st) return false;
        if (ft.kl && t.klasifikasi !== ft.kl) return false;
        if (ft.area && (t.kode_lokasi || '-') !== ft.area) return false;
        if (q && (t.temuan_id + ' ' + t.uraian + ' ' + (t.komponen || '') + ' ' + (t.kode_item || '')).toLowerCase().indexOf(q) < 0) return false;
        return true;
      });
    };
    var tabel = Tabel.pasang($('[data-t]', el), { rows: urut(saring()), klik: function (t) { if (t.status === 'DRAF') HalIns.lihatDraf(S, t); else Temuan.detail(t.temuan_id); }, kolom: [
      { k: 'uraian', l: 'Temuan', f: function (t) { return '<span class="sel-utama">' + esc(t.uraian) + '</span><span class="sub">' + esc([t.status !== 'DRAF' ? t.temuan_id : '', t.komponen, t.kode_item ? 'Item ' + t.kode_item : 'Temuan bebas', t.kode_lokasi ? Area.nama(t.kode_lokasi) : ''].filter(Boolean).join(' · ')) + '</span>' + (t.calon_induk && t.status === 'DRAF' ? '<span class="sub" style="color:var(--sage-dark);font-weight:700">' + ikon('copy', 'ik-s') + ' Sudah tercatat: akan digabung ke ' + esc(t.calon_induk) + '</span>' : ''); } },
      { k: 'klasifikasi', l: 'Klasifikasi', f: function (t) { return klas(t.klasifikasi); } },
      { k: 'status', l: 'Status', f: function (t) { return (t.calon_induk && t.status === 'DRAF' ? '<span class="pil p-biru">Kejadian ulang</span>' : pil('temuan', t.status)) + (t.status === 'DIGABUNG' && t.induk_status ? '<span class="sub">induk: ' + esc(LABEL.temuan[t.induk_status] || t.induk_status) + '</span>' : ''); } }
    ], kosong: semua.length ? Kosong.html('filter', 'Tidak ada temuan yang cocok', 'Ubah atau reset filter.') : Kosong.html('circle-check', 'Belum ada temuan', gi ? 'Catat temuan dengan tombol "Temuan".' : 'Semua item yang dijawab memenuhi.') });
    S.terapFt = function () {
      $$('[data-aksi=ftSt]', el).forEach(function (b) { b.classList.toggle('aktif', b.getAttribute('data-v') === ft.st); });
      $$('[data-ft]', el).forEach(function (x) { var k = x.getAttribute('data-ft'); if (x.value !== (ft[k] || '')) x.value = ft[k] || ''; });
      var r = $('[data-aksi=ftReset]', el); if (r) r.hidden = !(ft.st || ft.kl || ft.area || ft.q);
      tabel.set(urut(saring()));
      HalIns.gambarKartuTemuan(S);
    };
    el.oninput = debounce(function (e) { if (e.target.getAttribute('data-ft') === 'q') { ft.q = e.target.value.trim(); S.terapFt(); } }, 160);
    el.onchange = function (e) { var k = e.target.getAttribute && e.target.getAttribute('data-ft'); if (k && k !== 'q') { ft[k] = e.target.value; S.terapFt(); } };
  },
  lihatDraf: function (S, t) {
    var it = t.kode_item && S.it[t.kode_item];
    if (it && !S.ro) { S.aktif = it.b; var nyata = S.perB[it.b].filter(function (i) { return i.t !== 'HEADER'; }); S.fi[it.b] = nyata.indexOf(it); HalIns.gambarNav(S); HalIns.gambarKonten(S); HalIns.gambarKaki(S); HalIns.sorot(S, it.k); return; }
    Laci.buka({ judul: 'Draf temuan', isi: '<div class="baris mb">' + klas(t.klasifikasi) + pil('temuan', t.status) + '</div><p>' + esc(t.uraian) + '</p>' + (t.rekomendasi ? '<p class="redup">Rekomendasi: ' + esc(t.rekomendasi) + '</p>' : '') + '<p class="redup kecil">Menjadi temuan terbuka saat inspeksi diajukan.</p>' });
  },
  gambarCatatan: function (S, el) {
    var x = S.d.inspeksi;
    el.innerHTML = '<div class="kartu"><div class="kartu-isi"><h2 class="serif" style="margin-top:0;font-size:21px">Catatan & rekomendasi</h2>' +
      (S.ro ? '<div class="fld"><label>Catatan umum</label><p style="white-space:pre-wrap">' + esc(x.catatan_umum || '–') + '</p></div><div class="fld mt"><label>Rekomendasi</label><p style="white-space:pre-wrap">' + esc(x.rekomendasi || '–') + '</p></div>'
        : '<form novalidate>' + Form.html([{ k: 'catatan_umum', l: 'Catatan umum', t: 'panjang', penuh: 1 }, { k: 'rekomendasi', l: 'Rekomendasi', t: 'panjang', penuh: 1 }], x) + '</form><div class="baris mt"><span class="isi-flex"></span><button class="tbl tbl-utama" data-aksi="simpanCatatan">' + ikon('save') + 'Simpan catatan</button></div>') + '</div></div>';
  },
  sorot: function (S, k) {
    setTimeout(function () { var el = S.ctx.el.querySelector('[data-item="' + k + '"]'); if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.animate && el.animate([{ boxShadow: '0 0 0 3px rgba(107,34,34,.45)' }, { boxShadow: '0 0 0 0 rgba(107,34,34,0)' }], { duration: 1400 }); } }, 30);
  },

  /* ---------- aksi ---------- */
  pasangAksi: function (ctx, S) {
    var x = S.d.inspeksi, id = x.inspeksi_id;
    var simpanLokal = debounce(function () {
      var bag = {}; Object.keys(S.kotor).forEach(function (b) { bag[b] = { kotor: 1, j: HalIns.jawabanB(S, b) }; });
      if (Object.keys(bag).length) Lokal.simpan('draf', id, { bag: bag, t: Date.now() }); else Lokal.hapus('draf', id);
    }, 250);
    var jadwalKirim = debounce(function () { S.kirim(); }, 2500);
    S.simpanLokal = simpanLokal; S.ubah = function (k, p, g) { return ubah(k, p, g); };
    var ubah = function (k, patch, gambarUlang) {
      var it = S.it[k], j = S.jw[k] = Object.assign({ k: k }, S.jw[k] || {}, patch);
      Object.keys(j).forEach(function (f) { if (j[f] === '' || j[f] == null) delete j[f]; });
      S.kotor[it.b] = 1; S.ver[it.b] = (S.ver[it.b] || 0) + 1; delete S.galat[k]; S.st = '';
      if (gambarUlang !== false) HalIns.gambarItem(S, k);
      HalIns.gambarNav(S); HalIns.gambarRingkas(S); HalIns.status(S);
      simpanLokal(); jadwalKirim();
    };
    /** Kirim bagian kotor berurutan. Hasil server memperbarui ringkasan & daftar temuan tanpa menggambar ulang item. */
    S.kirim = function () {
      if (S.ro || S.mengirim) return S.mengirim || Promise.resolve();
      var daftar = Object.keys(S.kotor); if (!daftar.length) return Promise.resolve();
      if (navigator.onLine === false) { HalIns.status(S, 'offline'); return Promise.resolve(); }
      HalIns.status(S, 'kirim');
      var galat = [], nGalat = 0;
      S.mengirim = daftar.reduce(function (pr, b, i) {
        return pr.then(function () {
          if (!S.kotor[b]) return;
          var v = S.ver[b], akhir = i === daftar.length - 1;
          return T('inspeksi.simpanBagian', { id: id, kode_bagian: b, jawaban: HalIns.jawabanB(S, b) }, { sesudah: akhir ? [['inspeksi.detail', { id: id }]] : [] }).then(function () {
            if (S.ver[b] === v) delete S.kotor[b];
          }, function (er) {
            galat.push(er);
            if (er.code === 'VALIDATION' && er.fields) Object.keys(er.fields).forEach(function (k) { if (S.it[k]) { S.galat[k] = er.fields[k]; nGalat++; HalIns.gambarItem(S, k); } });
            if (er.code === 'CONFLICT' || er.code === 'NOT_FOUND' || er.code === 'FORBIDDEN') delete S.kotor[b];
          });
        });
      }, Promise.resolve()).then(function () {
        S.mengirim = null; simpanLokal();
        var er = galat[0];
        if (!er) S.waktu = jamWIT();
        return Q('inspeksi.detail', { id: id }).then(function (d) { S.d = d; HalIns.gambarRingkas(S); HalIns.gambarNav(S); if (S.aktif === '__temuan') HalIns.gambarKonten(S); }, function () { }).then(function () {
          if (!er) return HalIns.status(S, Object.keys(S.kotor).length ? 'kotor' : 'ok');
          if (er.code === 'JARINGAN') HalIns.status(S, 'offline');
          else if (nGalat) HalIns.status(S, 'galat', nGalat + ' item perlu dilengkapi');
          else { HalIns.status(S, 'galat', er.message); if (er.code === 'CONFLICT') Toast.galat(er); }
        });
      });
      return S.mengirim;
    };
    var A = ctx.aksi;
    A.bagian = function (el) { S.aktif = el.getAttribute('data-b'); $('[data-nav]', ctx.el).classList.remove('buka'); HalIns.gambarNav(S); HalIns.gambarKonten(S); HalIns.gambarKaki(S); window.scrollTo({ top: $('.ins-tata', ctx.el).offsetTop - 80, behavior: 'smooth' }); if (Object.keys(S.kotor).length) S.kirim(); };
    A.kartuTemuan = function (el) {                                        // v2.16: klik ubin kartu temuan → bagian Temuan tersaring
      S.ft = S.ft || { st: '', kl: '', area: '', q: '' }; S.ft.st = el.getAttribute('data-v') || '';
      if (S.aktif !== '__temuan') { S.aktif = '__temuan'; HalIns.gambarNav(S); HalIns.gambarKonten(S); HalIns.gambarKaki(S); } else if (S.terapFt) S.terapFt();
      HalIns.gambarKartuTemuan(S);
      var t = $('.ins-tata', ctx.el); if (t) window.scrollTo({ top: t.offsetTop - 80, behavior: 'smooth' });
      if (Object.keys(S.kotor).length) S.kirim();
    };
    A.ftSt = function (el) { S.ft.st = el.getAttribute('data-v') || ''; if (S.terapFt) S.terapFt(); };
    A.ftReset = function () { S.ft = Object.assign(S.ft, { st: '', kl: '', area: '', q: '' }); if (S.terapFt) S.terapFt(); };
    A.navBuka = function () { var n = $('[data-nav]', ctx.el); n.classList.toggle('buka'); if (n.classList.contains('buka')) n.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    A.mode = function (el) { S.mode = el.getAttribute('data-v'); HalIns.gambarKonten(S); HalIns.gambarKaki(S); };
    var geserB = function (arah) { var all = S.urutB.concat(['__temuan', '__catatan']), i = all.indexOf(S.aktif) + arah; if (i < 0 || i >= all.length) return false; S.aktif = all[i]; S.fi[S.aktif] = arah < 0 && S.perB[S.aktif] ? 1e6 : 0; HalIns.gambarNav(S); HalIns.gambarKonten(S); HalIns.gambarKaki(S); window.scrollTo({ top: $('.ins-tata', ctx.el).offsetTop - 80 }); if (Object.keys(S.kotor).length) S.kirim(); return true; };
    A.bagianMaju = function () { geserB(1); }; A.bagianMundur = function () { geserB(-1); };
    var geserF = function (arah) {
      var b = S.aktif, nyata = (S.perB[b] || []).filter(function (i) { return i.t !== 'HEADER'; }), fi = (S.fi[b] || 0) + arah;
      if (fi < 0) return geserB(-1); if (fi >= nyata.length) return geserB(1);
      S.fi[b] = fi; HalIns.gambarKonten(S); window.scrollTo({ top: $('.ins-tata', ctx.el).offsetTop - 80 });
    };
    A.maju = function () { geserF(1); }; A.mundur = function () { geserF(-1); };
    A.lompat = function () {
      var b = S.aktif, items = (S.perB[b] || []).filter(function (i) { return i.t !== 'HEADER'; }), belum = items.filter(function (i) { return !Inspeksi.dijawab(i, S.jw[i.k]); })[0];
      if (!belum) return; if (S.mode === 'fokus') { S.fi[b] = items.indexOf(belum); HalIns.gambarKonten(S); } else HalIns.sorot(S, belum.k);
    };
    A.semuaOk = function () {
      var items = (S.perB[S.aktif] || []).filter(function (i) { return DINILAI[i.t] && !Inspeksi.dijawab(i, S.jw[i.k]); });
      Laci.konfirmasi({ judul: 'Tandai sisanya memenuhi?', pesan: items.length + ' item yang belum dijawab di bagian ini akan ditandai sebagai jawaban memenuhi pertama (mis. "Baik" / "Ya"). Periksa kembali item yang tidak sesuai.', ya: 'Tandai ' + items.length + ' item' }).then(function (ok) {
        if (!ok) return;
        items.forEach(function (i) { var tj = REF_JAWAB[i.t] || { ok: [] }, o = i.pt ? (tj.nok[0] || '') : (tj.ok[0] || Inspeksi.opsi(i)[0]); if (o) ubah(i.k, { a: o, c: '' }, false); });
        HalIns.gambarKonten(S);
      });
    };
    A.pilih = function (el) {
      if (S.ro) return;
      var k = el.getAttribute('data-k'), it = S.it[k], j = S.jw[k] || {}, c = el.getAttribute('data-c'), v = el.getAttribute('data-v');
      var patch;
      if (c === 'NA' || c === 'NV') patch = j.c === c ? { c: '' } : { a: '', c: c, kl: '', u: '' };
      else if (c === 'OK' || c === 'NOK') patch = { c: j.c === c ? '' : c };
      else patch = j.a === v && !j.c ? { a: '', c: '' } : { a: v, c: '' };
      if (patch.a !== undefined && !/:\s*$/.test(patch.a || '')) patch.t = it.t === 'TEKS' ? j.t : '';
      ubah(k, patch);
      var cBaru = Inspeksi.nilai(it, S.jw[k]);
      if (cBaru === 'NOK' && !S.jw[k].kl) S.jw[k].kl = KLAS_AWAL[S.jw[k].a] || 'MAJOR';
      if (S.mode === 'fokus' && cBaru === 'OK' && DINILAI[it.t]) setTimeout(function () { geserF(1); }, 220);
    };
    A.klas = function (el) { ubah(el.getAttribute('data-k'), { kl: el.getAttribute('data-v') }); };
    /* ---- v2.13: sub-bagian, cari item, isian tambahan VOTE ---- */
    A.subPilih = function (el) { var b = el.getAttribute('data-b'); S.aktif = b; S.sub[b] = el.getAttribute('data-h') || ''; if (S.mode === 'fokus') S.mode = 'daftar'; HalIns.gambarNav(S); HalIns.gambarKonten(S); HalIns.gambarKaki(S); };
    A.cariItem = function (el) {
      var q = el.value, box = $('[data-hasil]', ctx.el); if (!box) return;
      if (!q.trim()) { box.classList.add('sembunyi'); return; }
      box.innerHTML = VoteIsi.hasilHtml(S, VoteIsi.cari(S, q), q); box.classList.remove('sembunyi');
    };
    A.saringCepat = function (el) {
      var v = el.getAttribute('data-v'), box = $('[data-hasil]', ctx.el), judul = { rawan: 'Item rawan temuan', belum: 'Item belum dijawab', nok: 'Item tidak memenuhi' }[v];
      if (!box) return; var inp = $('[data-cari]', ctx.el); if (inp) inp.value = '';
      box.innerHTML = VoteIsi.hasilHtml(S, VoteIsi.saringCepat(S, v), '', judul); box.classList.remove('sembunyi');
    };
    A.keItem = function (el) { var box = $('[data-hasil]', ctx.el); if (box) box.classList.add('sembunyi'); VoteIsi.keItem(S, el.getAttribute('data-k')); };
    A.vx = function (el) {
      var k = el.getAttribute('data-k'), f = el.getAttribute('data-x'), x = Object.assign({}, (S.jw[k] || {}).x || {});
      if (el.value.trim()) x[f] = el.value.trim(); else delete x[f];
      ubah(k, { x: Object.keys(x).length ? x : '' }, false);
    };
    A.vxIsi = function (el) {
      var k = el.getAttribute('data-k'), x = Object.assign({}, (S.jw[k] || {}).x || {}, VoteIsi.xSistem(S, S.it[k]));
      ubah(k, { x: x }); Toast.ok('Diisi dari data sistem.');
    };
    A.umumPakai = function (el) {
      var k = el.getAttribute('data-k'), it = S.it[k], u = S.d.vote.umum[k]; if (!u) return;
      var p = it.t === 'TEKS' ? { t: u.v } : { v: u.v }; ubah(k, p); HalIns.gambarKonten(S);
    };
    A.umumIsiSemua = function () {
      var V = S.d.vote, n = 0;
      (S.perB[S.aktif] || []).forEach(function (i) { var u = V.umum[i.k]; if (!u || u.v === '' || VoteIsi.nilaiJawab(i, S.jw[i.k])) return; var p = i.t === 'TEKS' ? { t: u.v } : { v: u.v }; ubah(i.k, p, false); n++; });
      HalIns.gambarKonten(S); Toast.ok(n + ' isian Data Umum diisi dari data kapal.');
    };
    A.umumKirim = function (btn) {
      var beda = S.umumBeda || [], V = S.d.vote; if (!beda.length) return;
      var nilai = {}; beda.forEach(function (k) { nilai[k] = VoteIsi.nilaiJawab(S.it[k], S.jw[k]); });
      Laci.konfirmasi({ judul: 'Perbarui Spesifikasi Utama Kapal?', ya: 'Perbarui ' + beda.length + ' data',
        pesan: 'Data kapal ' + esc(S.d.kapal.nama_kapal) + ' akan diubah sesuai isian VOTE:<ul class="kecil">' + beda.map(function (k) { var i = S.it[k]; return '<li><b>' + esc(i.no + ' ' + i.u) + '</b>: ' + esc(VoteIsi.tampilNilai(i, V.umum[k].v) || '–') + ' → ' + esc(VoteIsi.tampilNilai(i, nilai[k])) + '</li>'; }).join('') + '</ul>Perubahan tercatat di audit log.' }).then(function (ok) {
        if (!ok) return;
        sibuk(btn, T('inspeksi.sinkronKapal', { id: id, nilai: nilai }, { sesudah: [['inspeksi.detail', { id: id }]] })).then(function (h) {
          Toast.ok(h.jumlah + ' data Spesifikasi Utama Kapal diperbarui.');
          return Q('inspeksi.detail', { id: id }).then(function (d) { S.d = d; HalIns.gambarKonten(S); });
        }).catch(function (er) { Toast.galat(er); });
      });
    };
    A.isi = function (el) { var p = {}; p[el.getAttribute('data-f')] = el.value; ubah(el.getAttribute('data-k'), p, false); };
    A.bukaCatatan = function (el) { var k = el.getAttribute('data-k'); S.catatanBuka[k] = 1; HalIns.gambarItem(S, k); var t = ctx.el.querySelector('[data-item="' + k + '"] textarea[data-f="n"]'); if (t) t.focus(); };
    A.foto = function (el) {
      var k = el.getAttribute('data-k'), files = Array.prototype.slice.call(el.files || []); if (!files.length) return;
      if (navigator.onLine === false) { Toast.awas('Lampiran memerlukan koneksi. Jawaban tetap tersimpan di perangkat; tambahkan lampiran saat sinyal kembali.'); return; }
      var sisa = 20 - ((S.jw[k] || {}).f || []).length; if (files.length > sisa) { Toast.awas('Maksimal 20 lampiran per item.'); files = files.slice(0, Math.max(0, sisa)); }
      var lbl = el.closest('label'), teks = lbl.querySelector('span'); lbl.classList.add('sibuk');
      if (files.some(function (f) { return Berkas.apakahVideo(f); })) Toast.info('Mengunggah video… tetap di halaman ini sampai selesai.');
      var ok = 0;
      files.reduce(function (pr, file, i) {
        return pr.then(function () {
          if (teks) teks.textContent = 'Mengunggah ' + (i + 1) + '/' + files.length + '…';
          return Berkas.unggah(file, 'INSPEKSI', x.kapal_id, function (p) { if (teks) teks.textContent = (Berkas.apakahVideo(file) ? 'Video ' : 'Berkas ') + p + '%'; })
            .then(function (r) { ok++; S.berkas = S.berkas || {}; S.berkas[r.berkas_id] = { n: r.nama_file || file.name, m: r.mime || file.type }; ubah(k, { f: ((S.jw[k] || {}).f || []).concat([r.berkas_id]) }); },
              function (er) { Toast.galat(er); });
        });
      }, Promise.resolve()).then(function () { if (ok) Toast.ok(ok + ' lampiran terunggah.'); var l2 = S.ctx.el.querySelector('[data-item="' + k + '"] .bukti-item label'); if (l2) l2.classList.remove('sibuk'); });
    };
    A.hapusFoto = function (el) { var k = el.getAttribute('data-k'), f = el.getAttribute('data-f'); ubah(k, { f: (S.jw[k].f || []).filter(function (z) { return z !== f; }) }); };
    A.simpanCatatan = function (el) {
      var f = $('form', ctx.el), d = Form.baca(f);
      sibuk(el, T('inspeksi.ubahKepala', { id: id, catatan_umum: d.catatan_umum, rekomendasi: d.rekomendasi })).then(function () { Toast.ok('Catatan tersimpan.'); segarkanHalaman(); }).catch(Toast.galat.bind(Toast));
    };
    A.temuanBebas = function () {
      var rec = Laci.buka({ judul: 'Temuan baru', lebar: 'lebar', atas: '<span class="redup kecil">' + esc(S.d.kapal.nama_kapal) + '</span>',
        isi: '<form novalidate>' + Form.html([
          { k: 'uraian', l: 'Uraian temuan', t: 'panjang', w: 1, penuh: 1 },
          { k: 'komponen', l: 'Komponen / lokasi', p: 'mis. Sekoci kanan' },
          Area.field(''),
          { k: 'jenis_temuan', l: 'Jenis', t: 'pilih', kosong: false, o: [['DEFECT', 'Defect (kerusakan)'], ['NC', 'Non-Conformity (ketidaksesuaian)']] },
          { k: 'klasifikasi', l: 'Klasifikasi', t: 'pilih', w: 1, kosong: false, def: 'MINOR', o: opsiLabel('klasifikasi') },
          { k: 'regulasi', l: 'Rujukan regulasi', p: 'opsional' },
          { k: 'rekomendasi', l: 'Rekomendasi', t: 'panjang', penuh: 1 },
          { k: 'foto', l: 'Foto', t: 'berkas', modul: 'INSPEKSI', kapal: x.kapal_id, foto: 1, banyak: 1 }
        ]) + '</form><div data-mirip></div>',
        kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan temuan</button>',
        aksi: { simpan: function (btn) {
          var f = $('form', rec.el); if (!Form.cekWajib(f)) return; var p = Form.baca(f); p.id = id; p.foto = p.foto ? p.foto.split(',') : [];
          var gb = $('[name=gabung_ke]:checked', rec.el); p.gabung_ke = gb && gb.value ? gb.value : '';
          sibuk(btn, T('inspeksi.temuanBebas', p, { sesudah: [['inspeksi.detail', { id: id }]] })).then(function () {
            rec.tutup(); Toast.ok(p.gabung_ke ? 'Temuan dicatat; saat inspeksi diajukan menjadi kejadian ulang pada ' + p.gabung_ke + '.' : 'Temuan dicatat.'); return Q('inspeksi.detail', { id: id }).then(function (d) { S.d = d; S.aktif = '__temuan'; HalIns.gambarRingkas(S); HalIns.gambarNav(S); HalIns.gambarKonten(S); });
          }).catch(function (er) { if (!Form.galat(f, er)) Toast.galat(er); });
        } } });
      Berkas.pasang(rec.el);
      Temuan.pasangMirip(rec.el, function () { return { kapal_id: x.kapal_id, uraian: $('[name=uraian]', rec.el).value, komponen: $('[name=komponen]', rec.el).value }; });
    };
    A.kepala = function () {
      var rec = Laci.buka({ judul: 'Data inspeksi', isi: '<form novalidate>' + Form.html([{ k: 'lokasi', l: 'Lokasi' },
        { k: 'inspektor', l: 'Inspektor / Auditor', t: 'pilih', o: Inspeksi.inspektor().concat(x.inspektor && !Inspeksi.inspektor().some(function (o) { return o[0] === x.inspektor; }) ? [[x.inspektor, Inspeksi.namaInspektor(x.inspektor)]] : []) },
        { k: 'nama_inspektor', l: 'Nama inspektor / auditor' }, { k: 'nomor_referensi', l: 'No. surat / rencana audit' },
        { k: 'nakhoda', l: 'Nakhoda' }, { k: 'kkm', l: 'KKM' }, { k: 'mualim_1', l: 'Mualim I' }], x) + '</form>',
        kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
        aksi: { simpan: function (btn) { var f = $('form', rec.el), p = Form.baca(f); p.id = id; sibuk(btn, T('inspeksi.ubahKepala', p)).then(function () { rec.tutup(); Toast.ok('Data inspeksi tersimpan.'); segarkanHalaman(); }).catch(function (er) { if (!Form.galat(f, er)) Toast.galat(er); }); } } });
    };
    var alur = function (aksi, extra, pesanOk, btn) {
      return sibuk(btn, T('inspeksi.alur', Object.assign({ id: id, aksi: aksi }, extra || {}))).then(function (r) {
        if (aksi === 'AJUKAN' || aksi === 'BATAL') { delete Inspeksi._st[id]; Lokal.hapus('draf', id); }
        if (aksi === 'AJUKAN' && r && (r.temuan_baru || r.temuan_digabung)) pesanOk += ' ' + (r.temuan_baru || 0) + ' temuan baru' + (r.temuan_digabung ? ', ' + r.temuan_digabung + ' sudah tercatat sebelumnya (dicatat sebagai kejadian ulang, tidak ganda)' : '') + '.';
        Toast.ok(pesanOk);
        if (aksi === 'BATAL') location.hash = '#/inspeksi'; else segarkanHalaman();
      });
    };
    A.ajukan = function (btn) {
      sibuk(btn, S.kirim()).then(function () {
        if (Object.keys(S.kotor).length) { Toast.awas(navigator.onLine === false ? 'Sedang offline. Ajukan setelah semua jawaban terkirim.' : 'Lengkapi isian bertanda merah terlebih dahulu.'); return; }
        var rec = Laci.buka({ judul: 'Ajukan inspeksi?', isi: '<p>Setelah diajukan, jawaban tidak dapat diubah dan draf temuan menjadi temuan terbuka dengan batas waktu sesuai klasifikasi.</p><form novalidate>' + Form.html([{ k: 'tgl_selesai', l: 'Tanggal selesai', t: 'tanggal', w: 1, def: hariIni() }]) + '</form>',
          kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="ya">' + ikon('send') + 'Ajukan</button>',
          aksi: { ya: function (b2) {
            var tglS = Form.baca($('form', rec.el)).tgl_selesai;
            alur('AJUKAN', { tgl_selesai: tglS }, 'Inspeksi diajukan ke Nakhoda.', b2).then(function () { rec.tutup(); }).catch(function (er) {
              if (er.code !== 'INCOMPLETE') return Toast.galat(er);
              rec.tutup();
              var belum = (er.fields && er.fields.belum) || [];
              var r2 = Laci.buka({ judul: 'Masih ada item belum dijawab', isi: '<p>' + esc(er.message) + '</p><ul class="kecil">' + belum.slice(0, 8).map(function (k) { var it = S.it[k]; return '<li>' + esc((it && it.no ? it.no + ' ' : '') + (it ? it.u : k)) + '</li>'; }).join('') + (belum.length > 8 ? '<li>…</li>' : '') + '</ul>',
                kaki: '<button class="tbl" data-aksi="paksa">Ajukan tetap</button><button class="tbl tbl-utama" data-aksi="ke">' + ikon('arrow-right') + 'Ke item pertama</button>',
                aksi: {
                  ke: function () { r2.tutup(); var it = S.it[belum[0]]; if (!it) return; S.aktif = it.b; var nyata = S.perB[it.b].filter(function (i) { return i.t !== 'HEADER'; }); S.fi[it.b] = nyata.indexOf(it); HalIns.gambarNav(S); HalIns.gambarKonten(S); HalIns.gambarKaki(S); HalIns.sorot(S, it.k); },
                  paksa: function (b3) { alur('AJUKAN', { tgl_selesai: tglS, paksa: true }, 'Inspeksi diajukan (dengan item belum dijawab).', b3).then(function () { r2.tutup(); }).catch(Toast.galat.bind(Toast)); }
                } });
            });
          } } });
      });
    };
    A.ketahui = function (btn) {
      var rec = Laci.buka({ judul: 'Ketahui inspeksi', isi: '<p>Nakhoda menyatakan telah mengetahui hasil inspeksi ini.</p><form novalidate>' + Form.html([{ k: 'nama', l: 'Nama Nakhoda', w: 1, def: x.nakhoda || Sesi.me.nama }]) + '</form>',
        kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="ya">' + ikon('check') + 'Ketahui</button>',
        aksi: { ya: function (b2) { var f = $('form', rec.el); if (!Form.cekWajib(f)) return; alur('KETAHUI', Form.baca(f), 'Inspeksi diketahui.', b2).then(function () { rec.tutup(); }).catch(Toast.galat.bind(Toast)); } } });
    };
    A.setujui = function (btn) { Laci.konfirmasi({ judul: 'Setujui inspeksi?', pesan: 'Laporan akan diberi kode verifikasi QR dan tidak dapat diubah lagi.', ya: 'Setujui' }).then(function (ok) { if (ok) alur('SETUJUI', {}, 'Inspeksi disetujui. Laporan ber-QR siap dicetak.', btn).catch(Toast.galat.bind(Toast)); }); };
    A.arsip = function (btn) { Laci.konfirmasi({ judul: 'Arsipkan inspeksi?', pesan: 'Inspeksi dipindahkan ke arsip.', ya: 'Arsipkan' }).then(function (ok) { if (ok) alur('ARSIP', {}, 'Inspeksi diarsipkan.', btn).catch(Toast.galat.bind(Toast)); }); };
    A.kembalikan = function (btn) { Laci.konfirmasi({ judul: 'Kembalikan ke pelaksana?', pesan: 'Inspeksi kembali menjadi Draft agar diperbaiki. Temuan terbuka kembali menjadi draf.', alasan: true, alasanWajib: true, ya: 'Kembalikan' }).then(function (a) { if (a) alur('KEMBALIKAN', { alasan: a }, 'Inspeksi dikembalikan ke pelaksana.', btn).catch(Toast.galat.bind(Toast)); }); };
    A.lainnya = function (el) { menuTarik(el, [{ t: 'Batalkan inspeksi', ikon: 'trash-2', bahaya: true, fn: function () { Laci.konfirmasi({ judul: 'Batalkan inspeksi?', pesan: 'Inspeksi Draft ini dibatalkan beserta draf temuannya. Tindakan tercatat di audit.', bahaya: true, ya: 'Batalkan' }).then(function (ok) { if (ok) alur('BATAL', {}, 'Inspeksi dibatalkan.').catch(Toast.galat.bind(Toast)); }); } }]); };
    A.laporan = function (el) {
      // SPM / KDK / VOTE: formulir resmi aslinya (tata letak identik, terisi otomatis); jenis lain: formulir umum dari editor formulir
      var kirim = function () { return S.kirim(); }, resmi = window.FormulirResmi ? FormulirResmi.menu(x, id, kirim) : [];
      // v2.6: semua format dibuka di jendela Pratinjau; nama & jabatan penanda tangan dapat diubah sebelum diunduh
      var ttd = { id: id, jenisBaku: x.jenis_inspeksi === 'KDK' ? 'KDK2' : 'DOK',
        data: function () { return S.kirim().then(function () { return Pratinjau.laporan(id); }).then(function (r) { return r.data; }); },
        model: function (jenis) { return ttd.data().then(function (d) { d = Object.assign({}, d, { items: [] }); if (jenis === 'DEFECT') return DefectReport.model(d, {}); d.formulir = d.formulir || { opsi: {} }; return CetakUmum.model(d, {}); }); } };
      Ekspor.menu(el, function () { return S.kirim().then(function () { return Inspeksi.dokLaporan(id); }); }, { modul: 'INSPEKSI', ref: id, judul: (LABEL.jenis_inspeksi[x.jenis_inspeksi] || 'Inspeksi') + ' · ' + id, ttd: ttd, tambahan: resmi.length ? resmi : (window.CetakUmum ? CetakUmum.menu(x, id, kirim) : []) });
    };
    // kirim sebelum meninggalkan halaman / menutup tab
    if (!HalIns._pasangPergi) {
      HalIns._pasangPergi = true;
      window.addEventListener('hashchange', function () { Object.keys(Inspeksi._st).forEach(function (k) { var s = Inspeksi._st[k]; if (Object.keys(s.kotor).length) s.kirim(); }); });
      document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') Object.keys(Inspeksi._st).forEach(function (k) { var s = Inspeksi._st[k]; if (Object.keys(s.kotor).length) { s.simpanLokal && s.simpanLokal(); s.kirim(); } }); });
    }
  },
  /** Jawaban satu bagian untuk dikirim (format ringkas server). */
  jawabanB: function (S, b) {
    return (S.perB[b] || []).filter(function (i) { return i.t !== 'HEADER' && S.jw[i.k]; }).map(function (i) {
      var j = S.jw[i.k], o = { k: i.k };
      ['a', 'v', 't', 'n', 'kl', 'u'].forEach(function (f) { if (!kosong(j[f])) o[f] = j[f]; });
      if (j.c === 'NA' || j.c === 'NV' || (i.t === 'ANGKA' && (j.c === 'OK' || j.c === 'NOK'))) o.c = j.c;
      if (j.f && j.f.length) o.f = j.f;
      if (j.x && typeof j.x === 'object' && Object.keys(j.x).length) o.x = j.x;     // v2.13
      return o;
    }).filter(function (o) { return Object.keys(o).length > 1; });
  }
};
