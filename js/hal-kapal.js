/* FLEETIQ — Kapal: daftar armada & profil kapal (B), status operasi, data kapal, tab Fase 2 (inventaris, perawatan, docking, operasional). */
'use strict';
var Kapal = {
  saring: function (rows, q) {
    var t = (q.q || '').toLowerCase();
    return rows.filter(function (k) {
      if (q.status && k.kelaiklautan !== q.status) return false;
      if (q.operasi === 'DOCKING' && ['DOCKING', 'RUSAK'].indexOf(k.status_operasi) < 0) return false;
      if (q.operasi && q.operasi !== 'DOCKING' && k.status_operasi !== q.operasi) return false;
      if (t && (k.nama_kapal + ' ' + k.kapal_id + ' ' + (k.lintas || '')).toLowerCase().indexOf(t) < 0) return false;
      return true;
    });
  },
  /** Ringkasan profil (dipakai juga oleh Dashboard tab Detail Kapal). */
  ringkasan: function (p, ctx) {
    var k = p.kapal, kl = p.kelaiklautan || {}, v = function (x) { return x === '' || x == null ? '–' : esc(x); };
    var ubin = [['Nomor IMO', k.imo_number], ['Call Sign', k.call_sign], ['Gross Tonnage', k.gt ? 'GT ' + k.gt : ''], ['Panjang (LOA)', k.loa_m ? k.loa_m + ' m' : ''],
      ['Tahun Bangun', k.tahun_pembangunan], ['Kapasitas', [k.kapasitas_penumpang_skkp ? k.kapasitas_penumpang_skkp + ' penumpang' : '', k.kapasitas_kendaraan ? k.kapasitas_kendaraan + ' kendaraan' : ''].filter(Boolean).join(' / ')],
      ['Klasifikasi', k.badan_klas], ['Daerah pelayaran', k.daerah_pelayaran], ['Pendaftaran', [k.pelabuhan_pendaftaran, k.nomor_pendaftaran].filter(Boolean).join(' · ')], ['Daya mesin', k.daya_mesin], ['Cabang', p.cabang + (p.regional ? ' · ' + p.regional : '')], ['Docking terakhir', k.tgl_docking_terakhir ? tgl(k.tgl_docking_terakhir) : ''], ['Docking berikut', k.tgl_docking_berikut ? tgl(k.tgl_docking_berikut) : '']];
    var h = '<div class="grid g2 mb" style="align-items:start">' +
      '<section class="kartu"><div class="pita-sage"><h3>' + ikon('ship') + 'Spesifikasi Utama Kapal</h3>' + (V21.teksLintasan(k) ? '<span class="pil" style="background:var(--ivory)">' + esc(V21.teksLintasan(k)) + '</span>' : '') + '</div>' +
        '<div class="kartu-isi"><div class="dl">' + ubin.map(function (u) { return '<div><dt>' + esc(u[0]) + '</dt><dd>' + (u[1] && String(u[1]).indexOf('<') >= 0 ? u[1] : v(u[1])) + '</dd></div>'; }).join('') + '</div>' +
        (p.boleh && p.boleh.ubah ? '<div class="baris mt"><button class="tbl tbl-kecil" data-aksi="ubahDataKapal">' + ikon('pencil', 'ik-s') + 'Lengkapi / ubah data kapal</button></div>' : '') + '</div></section>' +
      '<section class="kartu"><div class="pita-sage"><h3>' + ikon('list-checks') + 'Mengapa status ini?</h3><span class="pil" style="background:var(--syarat-bg);color:var(--syarat)">Matriks Kelaiklautan</span></div><div class="kartu-isi kolom">' +
        '<div class="baris-antara"><div class="baris">' + pil('kelaiklautan', kl.status, kl.status ? null : 'Belum dihitung') + '<span class="tebal">Skor ' + persen(kl.skor) + '</span></div>' +
        (p.boleh && p.boleh.ubah ? '<button class="tbl tbl-kecil tbl-hantu" data-aksi="hitungUlang" title="Hitung ulang status semua kapal">' + ikon('refresh-cw', 'ik-s') + 'Hitung ulang</button>' : '') + '</div>' +
        '<p class="redup kecil" style="margin:0">Evaluasi otomatis dari sertifikat, temuan inspeksi terbuka, kepatuhan kru, dan skor inspeksi terakhir. Kriteria bertanda GERBANG langsung menentukan status.</p>' +
        (kl.kriteria || []).map(Kapal.alasanHtml).join('') + '</div></section></div>';
    if (ctx) {
      ctx.aksi.ubahDataKapal = function () { Kapal.formData(k.kapal_id); };
      ctx.aksi.hitungUlang = function (el) { sibuk(el, T('kelaiklautan.hitung', {})).then(function () { Toast.ok('Status kelaiklautan dihitung ulang.'); ctx.muatUlang(); }).catch(Toast.galat.bind(Toast)); };
    }
    return h;
  },
  alasanHtml: function (c) {
    var st = c.status || 'NA', ik = st === 'LAIK' ? 'circle-check' : st === 'NA' ? 'circle-dot' : st === 'BERSYARAT' ? 'triangle-alert' : 'circle-x';
    var amb = [];
    var arah = c.arah === 'TURUN' ? '<' : '≥';
    if (c.ambang_tidak_laik !== '' && c.ambang_tidak_laik != null) amb.push('Tidak laik bila ' + arah + ' ' + c.ambang_tidak_laik);
    if (c.ambang_bersyarat !== '' && c.ambang_bersyarat != null) amb.push('bersyarat bila ' + arah + ' ' + c.ambang_bersyarat);
    var modul = /^SAFE_MANNING/.test(c.indikator || '') ? '#/kru?tampil=sm' : { sertifikat: '#/sertifikat', kru: '#/kru?tampil=matriks', temuan: '#/temuan?status=TERBUKA', inspeksi: '#/inspeksi', inventaris: '#/inventaris?seg=kesiapan', docking: '#/docking' }[c.modul];
    return '<div class="alasan ' + st + '">' + ikon(ik) + '<div class="isi-flex"><b>' + esc(c.nama) + '</b> <span class="lencana">' + esc(c.sifat === 'GERBANG' ? 'Gerbang' : 'Skor · bobot ' + c.bobot) + '</span>' +
      '<div class="kecil redup">' + (st === 'NA' ? 'Belum ada data (tidak dinilai)' : 'Nilai: <b>' + esc(c.nilai) + '</b> ' + esc(c.satuan || '')) + (amb.length ? ' · ' + esc(amb.join('; ')) : '') + '</div></div>' +
      (modul && st !== 'LAIK' && st !== 'NA' ? '<a class="tbl tbl-kecil tbl-hantu" href="' + modul + '" title="Lihat rincian">' + ikon('arrow-right', 'ik-s') + '</a>' : '') + '</div>';
  },
  formData: function (id) {
    Q('data.list', { entitas: 'kapal' }).then(function (d) {
      var row = id ? d.rows.filter(function (r) { return r.kapal_id === id; })[0] || {} : {}, grup = '', fields = [];
      d.meta.kolom.forEach(function (c) {
        if (c.grup !== grup) { grup = c.grup; fields.push({ t: 'grup', l: grup }); }
        var f = { k: c.k, l: c.label, w: c.wajib, t: c.tipe === 'kode' ? 'kode' : c.tipe === 'angka' ? 'angka' : c.tipe === 'tanggal' ? 'tanggal' : c.tipe === 'panjang' ? 'panjang' : 'teks' };
        if (c.tipe.indexOf('pilih:') === 0) { f.t = 'pilih'; f.o = c.tipe.slice(6).split(','); }
        if (c.tipe.indexOf('ref:') === 0) { f.t = 'pilih'; f.o = (d.refs[c.tipe.slice(4)] || []).map(function (o) { return [o.v, o.t]; }); }
        if (c.k === 'kapal_id') { f.p = d.meta.contohId; f.nonaktif = !!id; f.b = 'Format VSL-XXX (3 huruf).'; }
        // v2.15: kolom yang diisi otomatis dari menu Docking
        if (c.k === 'tgl_docking_berikut') f.b = 'Otomatis dari Rencana Docking (menu Docking). Bila diubah di sini, rencana naik dok docking yang masih Rencana ikut bergeser.';
        if (c.k === 'tgl_docking_terakhir') f.b = 'Otomatis dari tanggal naik dok terakhir di menu Docking.';
        if (c.k === 'tgl_special_survey_terakhir') f.b = 'Otomatis dari docking berjenis Special Survey.';
        fields.push(f);
      });
      var rec = Laci.buka({ judul: id ? 'Ubah data ' + (row.nama_kapal || id) : 'Tambah kapal', lebar: 'lebar', laci: true,
        isi: '<form data-kirim="simpan" novalidate>' + Form.html(fields, row) + '</form>',
        kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
        aksi: { simpan: function () {
          var f = $('form', rec.el); if (!Form.cekWajib(f)) return; var data = Form.baca(f); if (id) data.kapal_id = id;
          sibuk($('[data-aksi=simpan]', rec.el), T('data.simpan', { entitas: 'kapal', id: id || '', data: data })).then(function (r) {
            var sk = r && r.sinkron; rec.tutup(); Toast.ok('Data kapal tersimpan.' + (sk && sk.docking_ikut ? ' Rencana naik dok ' + sk.docking_ikut + ' di menu Docking ikut disesuaikan.' : '')); return Q('auth.boot', {}, { paksa: true }).then(function (b) { Sesi.terapkanBoot(b); Router.ctx && Router.ctx.muatUlang(); });
          }).catch(function (er) { if (!Form.galat(f, er)) Toast.galat(er); });
        } } });
    }).catch(Toast.galat.bind(Toast));
  },
  statusOperasi: function (k) {
    var rec = Laci.buka({ judul: 'Perbarui status operasi', atas: '<span class="redup kecil">' + esc(k.nama_kapal) + '</span>',
      isi: '<form novalidate>' + Form.html([
        { k: 'status', l: 'Status operasi', t: 'pilih', w: 1, kosong: false, o: Object.keys(LABEL.operasi).map(function (s) { return [s, LABEL.operasi[s]]; }), def: k.status_operasi },
        { k: 'tanggal', l: 'Sejak tanggal', t: 'tanggal', w: 1, def: hariIni() },
        { k: 'alasan', l: 'Alasan / keterangan', t: 'panjang', b: 'Wajib bila status bukan Beroperasi.', penuh: 1 }]) + '</form>',
      kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
      aksi: { simpan: function () {
        var f = $('form', rec.el), d = Form.baca(f); if (!Form.cekWajib(f)) return;
        if (d.status !== 'BEROPERASI' && !d.alasan) return Form.galat(f, { fields: { alasan: 'Wajib diisi.' } });
        sibuk($('[data-aksi=simpan]', rec.el), T('kapal.statusOperasi', { id: k.kapal_id, status: d.status, tanggal: d.tanggal, alasan: d.alasan })).then(function () { rec.tutup(); Toast.ok('Status operasi diperbarui.'); Router.ctx.muatUlang(); }).catch(function (er) { if (!Form.galat(f, er)) Toast.galat(er); });
      } } });
  },
  dokProfil: function (p) {
    var k = p.kapal, kl = p.kelaiklautan || {};
    return { judul: 'Profil Kapal ' + k.nama_kapal, sub: (p.cabang || '') + (V21.teksLintasan(k) ? ' · Lintas ' + V21.teksLintasan(k) : ''), nama: 'Profil_' + k.nama_kapal,
      meta: [['Status kelaiklautan', (LABEL.kelaiklautan[kl.status] || '–') + ' (skor ' + persen(kl.skor) + ')'], ['Status operasi', LABEL.operasi[k.status_operasi] || k.status_operasi]],
      bagian: [
        { judul: 'Data kapal', kv: p.meta.kolom.filter(function (c) { return !kosong(k[c.k]); }).map(function (c) { return [c.label, c.k === 'lintasan' ? V21.teksLintasan(k) : k[c.k]]; }) },
        { judul: 'Kriteria kelaiklautan', tabel: { kepala: ['Kriteria', 'Sifat', 'Nilai', 'Status'], baris: (kl.kriteria || []).map(function (c) { return [c.nama, c.sifat, c.nilai == null ? 'NA' : c.nilai + ' ' + (c.satuan || ''), LABEL.kelaiklautan[c.status] || c.status || 'NA']; }) } },
        { judul: 'Sertifikat kapal', tabel: { kepala: ['Sertifikat', 'Nomor', 'Berakhir', 'Status'], baris: p.sertifikat.map(function (s) { return [s.nama_jenis, s.nomor || '', s.tgl_kedaluwarsa || '', LABEL.dokumen[s.status] || s.status]; }) } },
        { judul: 'Temuan terbuka', tabel: { kepala: ['ID', 'Uraian', 'Klasifikasi', 'Batas', 'Status'], baris: p.temuan.filter(function (t) { return t.terbuka; }).map(function (t) { return [t.temuan_id, t.uraian, t.klasifikasi, t.batas_waktu, LABEL.temuan[t.status] || t.status]; }) } }
      ] };
  }
};

Router.daftar('kapal', {
  judul: function (ctx) { return ctx.param[0] ? Sesi.namaKapal(ctx.param[0]) : 'Kapal'; }, kerangka: 'kartu',
  muat: function (q, param) { if (param && param[0]) return [['kapal.profil', { id: param[0] }]]; return [['dash.armada', FilterArmada.dari(q || {})]]; },
  render: function (ctx) { return ctx.param[0] ? HalKapal.profil(ctx) : HalKapal.daftar(ctx); }
});

var HalKapal = {
  daftar: function (ctx) {
    FilterArmada.pasang(ctx);
    return Q('dash.armada', FilterArmada.dari(ctx.q)).then(function (d) {
      if (ctx.basi()) return;
      var tampil = ctx.q.tampil || ctx.st.tampil || 'kartu', rows = Kapal.saring(d.kartu, ctx.q);
      var chip = function (v, l, kls) { var q = Object.assign({}, ctx.q); if (q.status === v) delete q.status; else q.status = v; return '<a class="chip ' + kls + (ctx.q.status === v ? ' aktif' : '') + '" href="#/kapal' + qs(q) + '"><i></i>' + l + ' (' + hitung(d.kartu, function (k) { return k.kelaiklautan === v; }) + ')</a>'; };
      ctx.el.innerHTML = '<div class="kepala-hal"><div><h1>Kapal</h1><p>Status kelaiklautan dan operasi armada RO-RO.</p></div><div class="baris">' +
        '<div class="segmen"><button data-aksi="tampil" data-v="kartu" class="' + (tampil === 'kartu' ? 'aktif' : '') + '">' + ikon('layout-grid', 'ik-s') + 'Kartu</button><button data-aksi="tampil" data-v="tabel" class="' + (tampil === 'tabel' ? 'aktif' : '') + '">' + ikon('table', 'ik-s') + 'Tabel</button></div>' +
        '<button class="tbl" data-aksi="ekspor">' + ikon('download') + 'Ekspor</button>' +
        (Sesi.boleh('KAPAL', 'tambah') ? '<button class="tbl tbl-utama" data-aksi="tambah">' + ikon('plus') + 'Tambah Kapal</button>' : '') + '</div></div>' +
        FilterArmada.html(ctx.q, { kapal: false, waktu: d.diperbarui_pada, tambahan: '<div class="cari-kecil">' + ikon('search') + '<input class="in" type="search" placeholder="Cari nama / kode kapal" value="' + esc(ctx.q.q || '') + '" data-ketik="cari"></div>' }) +
        '<div class="chips mb">' + chip('LAIK', 'Laik', '') + chip('BERSYARAT', 'Laik Bersyarat', 'c-syarat') + chip('TIDAK_LAIK', 'Tidak Laik', 'c-tidak') + '</div>' +
        '<div data-isi></div>';
      var isi = $('[data-isi]', ctx.el);
      var gambar = function (rs) {
        if (tampil === 'kartu') isi.innerHTML = rs.length ? '<div class="grid g3">' + rs.map(function (k) { return KartuKapal.html(k); }).join('') + '</div>' : '<div class="kartu">' + Kosong.html('ship', 'Tidak ada kapal', 'Ubah filter atau tambahkan kapal.') + '</div>';
        else { isi.innerHTML = '<div class="kartu" data-tabel="kapal"></div>'; Tabel.pasang($('[data-tabel=kapal]', isi), { id: 'kapal', rows: rs, klik: function (k) { location.hash = '#/kapal/' + encodeURIComponent(k.kapal_id); }, kolom: [
          { k: 'nama_kapal', l: 'Kapal', f: function (k) { return '<span class="sel-utama">' + esc(k.nama_kapal) + '</span><span class="sub">' + esc(k.kapal_id) + (k.lintas ? ' · ' + esc(k.lintas) : '') + '</span>'; } },
          { k: 'kelaiklautan', l: 'Kelaiklautan', f: function (k) { return pil('kelaiklautan', k.kelaiklautan); } }, { k: 'skor', l: 'Skor', kls: 'angka', f: function (k) { return persen(k.skor); } },
          { k: 'status_operasi', l: 'Operasi', f: function (k) { return pil('operasi', k.status_operasi); } }, { k: 'sert_masalah', l: 'Sert. bermasalah', kls: 'angka' },
          { k: 'temuan_terbuka', l: 'Temuan terbuka', kls: 'angka' }, { k: 'kepatuhan_kru', l: 'Kepatuhan kru', kls: 'angka', f: function (k) { return persen(k.kepatuhan_kru); } },
          { k: 'inspeksi_terakhir', l: 'Inspeksi terakhir', nilai: function (k) { return k.inspeksi_terakhir ? k.inspeksi_terakhir.tgl : ''; }, f: function (k) { return k.inspeksi_terakhir ? tgl(k.inspeksi_terakhir.tgl) + '<span class="sub">' + esc(k.inspeksi_terakhir.jenis) + '</span>' : '–'; } }
        ] }); }
      };
      gambar(rows);
      ctx.aksi.tampil = function (el) { ctx.st.tampil = el.getAttribute('data-v'); var q = Object.assign({}, ctx.q); delete q.tampil; ctx.pergi(q); if (!ctx.q.tampil) ctx.muatUlang(); };
      ctx.aksi.cari = debounce(function (el) { ctx.q.q = el.value; gambar(Kapal.saring(d.kartu, ctx.q)); history.replaceState(null, '', '#/kapal' + qs(ctx.q)); }, 150);
      ctx.aksi.tambah = function () { Kapal.formData(); };
      ctx.aksi.ekspor = function (el) { Ekspor.menu(el, function () { var rs = Kapal.saring(d.kartu, ctx.q); return { judul: 'Daftar Status Kapal', lanskap: true, meta: [['Tanggal', tgl(hariIni(), true)], ['Jumlah kapal', rs.length]], bagian: [{ judul: 'Kapal', tabel: { kepala: ['Kode', 'Nama Kapal', 'Kelaiklautan', 'Skor', 'Operasi', 'Sert. bermasalah', 'Temuan terbuka', 'Kepatuhan kru'], baris: rs.map(function (k) { return [k.kapal_id, k.nama_kapal, LABEL.kelaiklautan[k.kelaiklautan] || '', k.skor, LABEL.operasi[k.status_operasi], k.sert_masalah, k.temuan_terbuka, k.kepatuhan_kru == null ? '' : k.kepatuhan_kru + '%']; }) } }] }; }, { modul: 'KAPAL' }); };
    });
  },

  profil: function (ctx) {
    var id = ctx.param[0], tab = ctx.q.tab || 'ringkasan';
    return Q('kapal.profil', { id: id }).then(function (p) {
      if (ctx.basi()) return;
      var k = p.kapal, kl = p.kelaiklautan || {};
      var tabs = [['ringkasan', 'Ringkasan'], ['sertifikat', 'Sertifikat', p.sertifikat.filter(function (s) { return ['KEDALUWARSA', 'BELUM_ADA', 'AKAN_KEDALUWARSA'].indexOf(s.status) >= 0; }).length],
        ['kru', 'Kru On Board', (p.kru && p.kru.jumlah_kru) || 0], ['inspeksi', 'Inspeksi', p.inspeksi.length], ['temuan', 'Temuan', p.temuan.filter(function (t) { return t.terbuka; }).length], ['riwayat', 'Riwayat'],
        ['inventaris', 'Inventaris', p.kesiapan && p.kesiapan.kritis_tidak_siap || 0], ['perawatan', 'Perawatan', (p.fase2 || {}).perbaikan_jalan || 0], ['docking', 'Docking', (p.fase2 || {}).docking_jalan || 0], ['operasional', 'Operasional']].filter(function (t) {
          return ['inventaris', 'perawatan', 'docking', 'operasional'].indexOf(t[0]) < 0 || Sesi.boleh(t[0].toUpperCase());
        });
      var h = '<div class="remah"><a href="#/kapal">Kapal</a>' + ikon('chevron-right') + '<span>' + esc(k.nama_kapal) + '</span></div>' +
        '<div class="kepala-hal"><div class="baris bungkus gap-l"><h1>' + esc(k.nama_kapal) + '</h1>' + pil('kelaiklautan', kl.status, kl.status ? null : 'Belum dihitung') + pil('operasi', k.status_operasi) + '</div>' +
        '<div class="baris bungkus"><button class="tbl" data-aksi="cetak">' + ikon('printer') + 'Cetak / Ekspor</button>' + (p.boleh.ubah ? '<button class="tbl tbl-utama" data-aksi="statusOps">' + ikon('sliders-horizontal') + 'Perbarui Status</button>' : '') + '</div></div>' +
        (k.status_operasi && k.status_operasi !== 'BEROPERASI' && k.alasan_status_operasi ? '<div class="kotak kotak-info mb">' + ikon('info') + '<span>' + esc(LABEL.operasi[k.status_operasi]) + ' sejak ' + tgl(k.tgl_status_operasi) + ': ' + esc(k.alasan_status_operasi) + '</span></div>' : '') +
        '<nav class="tab-garis">' + tabs.map(function (t) { return '<a href="#/kapal/' + encodeURIComponent(id) + (t[0] === 'ringkasan' ? '' : '?tab=' + t[0]) + '" class="' + (tab === t[0] ? 'aktif' : '') + '">' + esc(t[1]) + (t[2] ? '<span class="jml">' + t[2] + '</span>' : '') + '</a>'; }).join('') + '</nav>';
      ctx.aksi.statusOps = function () { Kapal.statusOperasi(k); };
      ctx.aksi.cetak = function (el) { Ekspor.menu(el, function () { return Kapal.dokProfil(p); }, { modul: 'KAPAL', ref: id }); };
      if (window.F2Tab && F2Tab[tab]) { ctx.el.innerHTML = h + '<div data-f2></div>'; return F2Tab[tab](ctx, p, $('[data-f2]', ctx.el)); }
      if (tab === 'ringkasan') h += Kapal.ringkasan(p, ctx) + HalKapal.lini(p);
      else if (tab === 'riwayat') h += HalKapal.riwayat(p);
      else h += '<section class="kartu"><div class="kartu-kepala"><h3>' + esc(tabs.filter(function (t) { return t[0] === tab; })[0][1]) + '</h3><div class="baris">' + HalKapal.tombolTab(tab, p) + '</div></div><div class="kartu-isi" data-tabel="tab"></div></section>';
      ctx.el.innerHTML = h;
      HalKapal.pasangTab(ctx, tab, p);
    });
  },
  tombolTab: function (tab, p) {
    if (tab === 'sertifikat' && p.boleh.sertifikat) return '<button class="tbl tbl-kecil tbl-utama" data-aksi="tambahSert">' + ikon('plus', 'ik-s') + 'Tambah Sertifikat</button>';
    if (tab === 'inspeksi' && p.boleh.inspeksi) return '<button class="tbl tbl-kecil tbl-utama" data-aksi="inspeksiBaruKapal">' + ikon('plus', 'ik-s') + 'Inspeksi Baru</button>';
    if (tab === 'temuan' && p.boleh.temuan) return '<button class="tbl tbl-kecil tbl-utama" data-aksi="temuanBaru">' + ikon('plus', 'ik-s') + 'Laporkan Temuan</button>';
    if (tab === 'kru') return '<a class="tbl tbl-kecil" href="#/kru?tampil=matriks&kapal=' + encodeURIComponent(p.kapal.kapal_id) + '">' + ikon('layout-grid', 'ik-s') + 'Matriks kepatuhan</a>';
    return '';
  },
  pasangTab: function (ctx, tab, p) {
    var id = p.kapal.kapal_id, el = $('[data-tabel=tab]', ctx.el);
    ctx.aksi.tambahSert = function () { Sertifikat.form({ kapal_id: id }); };
    ctx.aksi.inspeksiBaruKapal = function () { Inspeksi.modalBaru({ kapal_id: id }); };
    ctx.aksi.temuanBaru = function () { Temuan.form({ kapal_id: id }); };
    if (tab === 'sertifikat') Tabel.pasang(el, { id: 'kapalSert', rows: p.sertifikat, klik: function (s) { if (s.sertifikat_id) Sertifikat.detail(s.sertifikat_id); else if (p.boleh.sertifikat) Sertifikat.form({ kapal_id: id, kode_jenis: s.kode_jenis }); }, kolom: [
      { k: 'nama_jenis', l: 'Sertifikat', f: function (s) { return '<span class="sel-utama">' + esc(s.nama_jenis) + '</span><span class="sub">' + esc(s.kategori || '') + '</span>'; } },
      { k: 'nomor', l: 'Nomor' }, { k: 'tgl_kedaluwarsa', l: 'Berakhir', f: function (s) { return '<span class="nowrap">' + tgl(s.tgl_kedaluwarsa) + '</span>'; } },
      { k: 'sisa', l: 'Sisa', kls: 'angka', f: function (s) { return s.sisa == null ? '–' : sisaTeks(s.sisa); } }, { k: 'status', l: 'Status', f: function (s) { return pil('dokumen', s.status); } },
      { k: 'drive_file_id', l: 'Dokumen', urut: false, f: function (s) { return s.drive_file_id ? Berkas.tautanDrive(s.drive_file_id, 'Buka') : '<span class="redup kecil">–</span>'; } }
    ] });
    if (tab === 'kru') {
      var kr = p.kru || { baris: [], kolom: [] };
      Tabel.pasang(el, { id: 'kapalKru', rows: kr.baris, klik: function (r) { Kru.detail(r.crew_id); }, niat: function (r) { return ['kru.detail', { crew_id: r.crew_id }]; }, kolom: [
        { k: 'urut', l: 'Jabatan', f: function (r) { return '<span class="sel-utama">' + esc(r.jabatan) + '</span>'; } }, { k: 'nama', l: 'Nama' },
        { k: 'ok', l: 'Dokumen', urut: false, f: function (r) { var tot = 0, ok = 0, mas = []; Object.keys(r.sel).forEach(function (c) { tot++; var s = r.sel[c].s; if (s === 'VALID' || s === 'PERMANEN' || s === 'AKAN_KEDALUWARSA') ok++; else mas.push(c.replace('CC-', '')); }); return '<b>' + ok + '/' + tot + '</b>' + (mas.length ? '<span class="sub" style="color:var(--brick)">' + esc(mas.slice(0, 5).join(', ')) + (mas.length > 5 ? '…' : '') + '</span>' : ''); } }
      ] });
      if (p.pengawakan !== undefined) {
        el.insertAdjacentHTML('afterbegin', '<div class="mb">' + SafeManning.kartu(p.kapal, p.pengawakan, p.boleh.sm ? { tambah: 1, ubah: 1 } : null) + '</div>');
        SafeManning.pasangAksi(ctx.aksi);
      }
      if (kr.jabatan_kosong && kr.jabatan_kosong.length) el.insertAdjacentHTML('afterbegin', '<div class="kotak kotak-peringatan mb">' + ikon('triangle-alert') + '<span>Jabatan sijil belum terisi: ' + esc(kr.jabatan_kosong.join(', ')) + '</span></div>');
    }
    if (tab === 'inspeksi') Tabel.pasang(el, { id: 'kapalIns', rows: p.inspeksi, klik: function (x) { location.hash = '#/inspeksi/' + encodeURIComponent(x.inspeksi_id); }, kosong: Kosong.html('clipboard-check', 'Belum ada inspeksi', 'Mulai inspeksi untuk kapal ini.'), kolom: [
      { k: 'tgl_mulai', l: 'Tanggal', f: function (x) { return '<span class="nowrap">' + tgl(x.tgl_selesai || x.tgl_mulai) + '</span>'; } },
      { k: 'jenis_inspeksi', l: 'Jenis', f: function (x) { return '<span class="lencana">' + esc(x.jenis_inspeksi) + '</span>'; } }, { k: 'inspeksi_id', l: 'Nomor' },
      { k: 'skor_kepatuhan', l: 'Skor', kls: 'angka', f: function (x) { return persen(x.skor_kepatuhan); } }, { k: 'jumlah_nok', l: 'NOK', kls: 'angka' }, { k: 'status', l: 'Status', f: function (x) { return pil('inspeksi', x.status); } }
    ] });
    if (tab === 'temuan') Tabel.pasang(el, { id: 'kapalTmn', rows: p.temuan, klik: function (t) { Temuan.detail(t.temuan_id); }, niat: function (t) { return ['temuan.detail', { id: t.temuan_id }]; }, kosong: Kosong.html('circle-check', 'Tidak ada temuan', 'Belum ada temuan untuk kapal ini.'), kolom: Temuan.kolom().filter(function (c) { return c.k !== 'nama_kapal'; }) });
  },
  lini: function (p) {
    var ik = { SERTIFIKAT: 'badge-check', INSPEKSI: 'clipboard-check', TEMUAN: 'triangle-alert', KRU: 'users', STATUS: 'sliders-horizontal', KELAIKLAUTAN: 'gauge', DOCKING: 'anchor', PERBAIKAN: 'wrench' };
    var href = function (t) { return t.jenis === 'SERTIFIKAT' ? '#/sertifikat?buka=' + encodeURIComponent(t.ref) : t.jenis === 'INSPEKSI' ? '#/inspeksi/' + encodeURIComponent(t.ref) : t.jenis === 'TEMUAN' ? '#/temuan?buka=' + encodeURIComponent(t.ref) : t.jenis === 'DOCKING' && t.ref ? '#/docking/' + encodeURIComponent(t.ref) : t.jenis === 'PERBAIKAN' ? '#/perawatan?buka=' + encodeURIComponent(t.ref) : '#/kapal/' + encodeURIComponent(p.kapal.kapal_id); };
    return '<section class="kartu"><div class="pita-sage"><h3>' + ikon('history') + 'Riwayat Kapal</h3><a class="tebal kecil" href="#/kapal/' + encodeURIComponent(p.kapal.kapal_id) + '?tab=riwayat" style="color:var(--maroon)">Lihat grafik kelaiklautan ' + ikon('arrow-right', 'ik-s') + '</a></div><div class="kartu-isi">' +
      (p.timeline.length ? '<div class="lini">' + p.timeline.slice(0, 12).map(function (t, i) {
        return '<div class="' + (i === 0 ? 'merah' : '') + '"><a class="kartu baris" href="' + href(t) + '" style="color:inherit;text-decoration:none">' + ikon(ik[t.jenis] || 'circle-dot') + '<span class="isi-flex"><b>' + esc(t.judul) + '</b><small class="redup" style="display:block">' + esc(t.jenis.charAt(0) + t.jenis.slice(1).toLowerCase()) + (t.sub ? ' · ' + esc(t.sub) : '') + '</small></span><span class="redup kecil nowrap">' + tgl(t.tgl) + '</span></a></div>';
      }).join('') + '</div>' : '<div class="redup">Belum ada riwayat.</div>') + '</div></section>';
  },
  riwayat: function (p) {
    var r = (p.riwayat_kelaiklautan || []).slice(-60);
    var titik = r.map(function (x) { return { x: tglPendek(x.tanggal), y: Number(x.skor) || 0, w: x.status === 'TIDAK_LAIK' ? '#A63F3C' : x.status === 'BERSYARAT' ? '#E2A72E' : '#3E7A30', ket: LABEL.kelaiklautan[x.status] }; });
    var amb = (Sesi.boot.konfig || {});
    return '<section class="kartu mb"><div class="kartu-kepala"><h3>' + ikon('gauge') + 'Tren Skor Kelaiklautan</h3><span class="redup kecil">dicatat harian pukul 06.30 WIT</span></div><div class="kartu-isi">' +
      Grafik.garis(titik, { min: 0, maks: 100, label: 'Skor kelaiklautan harian', ambang: [amb.SKOR_LAIK_TOTAL ? { v: +amb.SKOR_LAIK_TOTAL, l: 'batas laik', w: '#3E7A30' } : null, amb.SKOR_TIDAK_LAIK_TOTAL ? { v: +amb.SKOR_TIDAK_LAIK_TOTAL, l: 'batas tidak laik' } : null].filter(Boolean) }) +
      '<p class="redup kecil mt-s">Warna titik menunjukkan status: hijau laik, kuning bersyarat, merah tidak laik. Arahkan kursor ke titik untuk melihat nilai.</p></div></section>' + HalKapal.lini(p);
  }
};
