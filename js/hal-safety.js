/* FLEETIQ v2.13 — Safety Matter: Near Miss, Insiden/Kecelakaan, Safety Meeting (+ Rapat Manajemen), Master Management Review, Safety Drill (LKD).
 * Satu halaman per bulan: Ringkasan per kapal (status tiap register + jumlah kekurangan) dan tab per register.
 * Kekurangan dihitung server (isian wajib kosong, bukti belum ada, tenggat lewat, agenda rapat belum lengkap,
 * target latihan belum tercapai, laporan bulan ini belum masuk) sehingga sama dengan yang dipakai Rekap Mercusuar. */
'use strict';

var Safety = {
  IKON: { NEAR_MISS: 'triangle-alert', INSIDEN: 'circle-alert', SAFETY_MEETING: 'users', MASTER_REVIEW: 'notebook-pen', SAFETY_DRILL: 'life-buoy' },
  /** Kolom tabel per register: [label, fungsi(r, d)] */
  KOLOM: {
    NEAR_MISS: [['Tanggal', function (r) { return tgl(r.tanggal); }], ['Kategori', function (r, d) { return d.opsi.KAT_NM[r.kategori] || ''; }], ['Uraian', 'uraian'], ['Tindakan', 'tindakan'], ['PIC', 'pic'], ['Penutupan', function (r) { return tgl(r.tgl_penutupan); }]],
    INSIDEN: [['Tanggal', function (r) { return tgl(r.tanggal); }], ['Jenis insiden', function (r, d) { return d.opsi.JENIS_INS[r.kategori] || ''; }], ['Lokasi', 'lokasi'], ['Uraian', 'uraian'], ['Tindakan segera', 'tindakan_segera'], ['Penutupan', function (r) { return tgl(r.tgl_penutupan); }]],
    SAFETY_MEETING: [['Tanggal', function (r) { return tgl(r.tanggal); }], ['Jenis', function (r, d) { return d.opsi.KAT_RAPAT[r.kategori] || ''; }], ['Lokasi', 'lokasi'], ['Pembahasan', 'uraian'], ['Rekomendasi', 'rekomendasi'], ['Tinjauan', function (r) { return tgl(r.tgl_tinjauan); }]],
    MASTER_REVIEW: [['Tanggal', function (r) { return tgl(r.tanggal); }], ['Kategori', function (r, d) { return d.opsi.KAT_MR[r.kategori] || ''; }], ['Topik', 'judul'], ['Tindak lanjut', 'tindakan'], ['Tenggat', function (r) { return tgl(r.tenggat); }]],
    SAFETY_DRILL: [['Tanggal', function (r) { return tgl(r.tanggal); }], ['Jenis latihan', function (r, d) { return (d.opsi.JENIS_LATIH[r.kategori] || '') + (Number(r.jumlah) > 1 ? ' ×' + r.jumlah : ''); }], ['Skenario', 'skenario'], ['Lokasi', 'lokasi'], ['Hasil', 'hasil'], ['Tanggapan kantor', 'umpan_balik']]
  },
  nilai: function (r, k, d) { return typeof k === 'function' ? k(r, d) : r[k] || ''; },
  statusPil: function (r, d) {
    if (r.nihil === 'YA') return '<span class="pil p-abu">Nihil</span>';
    var kls = { TERBUKA: 'p-tidak', PROSES: 'p-syarat', SELESAI: 'p-laik' }[r.status] || 'p-abu';
    var t = r.status === 'SELESAI' && (r.jenis === 'SAFETY_DRILL' || r.jenis === 'SAFETY_MEETING') ? 'Terlaksana' : (d.status[r.status] || r.status || '');
    return '<span class="pil ' + kls + '">' + esc(t) + '</span>';
  },
  kurangHtml: function (k, ringkas) {
    if (!k || !k.length) return '<span class="sm-ok">' + ikon('circle-check', 'ik-s') + 'Lengkap</span>';
    if (ringkas) return '<span class="sm-kurang" title="' + esc(k.join('\n')) + '">' + ikon('circle-alert', 'ik-s') + k.length + ' kekurangan</span><span class="sub">' + esc(k[0]) + (k.length > 1 ? ' …' : '') + '</span>';
    return '<ul class="sm-daftar">' + k.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
  },
  sel: function (s, j) {
    if (j === 'MASTER_REVIEW' && s.n && !s.kurang) return '<span class="sm-sel ok">' + ikon('check', 'ik-s') + 'Tahun ini</span>';
    if (s.nihil && !s.kurang) return '<span class="sm-sel nihil">Nihil</span>';
    if (!s.n && s.kurang) return '<span class="sm-sel belum">' + ikon('circle-x', 'ik-s') + (s.kurang > 1 ? s.kurang + ' kekurangan' : 'Belum lapor') + '</span>';
    if (s.kurang) return '<span class="sm-sel kurang">' + ikon('circle-alert', 'ik-s') + s.kurang + ' kekurangan</span>';
    return '<span class="sm-sel ok">' + ikon('check', 'ik-s') + s.n + ' data</span>';
  },

  /* ---------------- form ---------------- */
  fieldForm: function (d, j, r, kapal) {
    var J = d.jenis[j], f = [];
    if (!r) f.push({ k: 'kapal_id', l: 'Kapal', t: 'pilih', o: opsiKapal(), w: 1 });
    if (J.nihil) f.push({ k: 'nihil', l: '', t: 'saklar', teks: 'Nihil: tidak ada ' + J.nama.toLowerCase() + ' pada bulan ini' });
    J.kolom.forEach(function (c) {
      var o = { k: c.k, l: c.l, w: c.w, p: c.p, b: c.b, def: c.def };
      if (c.t === 'pilih') { o.t = 'pilih'; o.o = Object.keys(d.opsi[c.o]).map(function (x) { return [x, d.opsi[c.o][x]]; }); }
      else if (c.t === 'status') { o.t = 'pilih'; o.kosong = false; o.o = Object.keys(d.status).map(function (x) { return [x, (j === 'SAFETY_DRILL' || j === 'SAFETY_MEETING') && x === 'SELESAI' ? 'Terlaksana' : d.status[x]]; }); o.def = j === 'SAFETY_DRILL' ? 'SELESAI' : 'TERBUKA'; }
      else if (c.t === 'centang') { o.t = 'html'; o.penuh = 1; o.html = '<div class="fld penuh" data-fld="' + c.k + '"><label>' + esc(c.l) + '</label><div class="sm-cek">' + Object.keys(d.opsi[c.o]).map(function (x) {
          var on = String((r || {})[c.k] || '').split(',').indexOf(x) >= 0; return '<label class="cek"><input type="checkbox" data-centang="' + c.k + '" value="' + x + '"' + (on ? ' checked' : '') + '> ' + esc(d.opsi[c.o][x]) + '</label>'; }).join('') + '</div><span class="galat"></span></div>'; }
      else o.t = c.t;
      if (c.t === 'panjang' || c.t === 'centang') o.penuh = 1;
      f.push(o);
    });
    f.push({ k: 'berkas_id', l: 'Bukti (' + J.bukti + ')', t: 'berkas', modul: 'SAFETY', kapal: kapal || '', banyak: true });
    return f;
  },
  form: function (ctx, d, j, r, kapalAwal) {
    var J = d.jenis[j], baru = !r, self = this, kapal = r ? r.kapal_id : kapalAwal || '';
    var bolehUbah = baru ? d.boleh.tambah : (d.boleh.ubah || d.boleh.tambah);
    var nilai = Object.assign({}, r || {}); if (baru) { nilai.kapal_id = kapal; if (j !== 'SAFETY_DRILL' && j !== 'SAFETY_MEETING') nilai.tanggal = ''; }
    var kurang = r ? '<div class="kotak ' + (r.kekurangan.length ? 'kotak-peringatan' : 'kotak-info') + ' mb">' + ikon(r.kekurangan.length ? 'circle-alert' : 'circle-check') + '<div><b>' + (r.kekurangan.length ? 'Kekurangan yang perlu dilengkapi' : 'Data sudah lengkap') + '</b>' + (r.kekurangan.length ? Safety.kurangHtml(r.kekurangan) : '') + '</div></div>' : '';
    var rec = Laci.buka({ judul: (baru ? 'Tambah ' : '') + J.no + ' · ' + J.nama + (r ? ' — ' + r.nama_kapal : ''), laci: true, lebar: 'lebar',
      isi: kurang + '<form novalidate>' + Form.html(this.fieldForm(d, j, r, kapal), nilai) + '</form>' + (r ? '<p class="kecil redup mt">' + esc(r.sm_id) + ' · diubah ' + esc(tgl(r.diubah_pada, true)) + '</p>' : ''),
      kaki: (r && d.boleh.ubah ? '<button class="tbl tbl-hantu" data-aksi="hapus">' + ikon('trash-2') + 'Hapus</button><span class="isi-flex"></span>' : '') +
        '<button class="tbl" data-aksi="tutup">Batal</button>' + (bolehUbah ? '<button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>' : ''),
      aksi: {
        simpan: function (el) {
          var f = $('form', rec.el); if (!$('[name=nihil]', f) || !$('[name=nihil]', f).checked) { if (!Form.cekWajib(f)) return; }
          var v = Form.baca(f), cent = {};
          $$('[data-centang]', f).forEach(function (c) { var k = c.getAttribute('data-centang'); cent[k] = cent[k] || []; if (c.checked) cent[k].push(c.value); });
          Object.keys(cent).forEach(function (k) { v[k] = cent[k].join(','); });
          var kid = v.kapal_id || kapal; delete v.kapal_id;
          sibuk(el, T('safety.simpan', { sm_id: r ? r.sm_id : '', jenis: j, kapal_id: kid, periode: d.periode, data: v })).then(function (h) {
            rec.tutup(); Toast.ok(h.kekurangan.length ? 'Tersimpan. Masih ada ' + h.kekurangan.length + ' kekurangan.' : 'Tersimpan, data lengkap.');
            if (h.periode !== d.periode && h.periode) ctx.pergi(Object.assign({}, ctx.q, { periode: h.periode })); else ctx.muatUlang();
          }).catch(function (er) { if (!Form.galat(f, er)) Toast.galat(er); });
        },
        hapus: function (el) {
          Laci.konfirmasi({ judul: 'Hapus data ini?', pesan: J.nama + ' ' + r.nama_kapal + ' akan dihapus dari register (tercatat di audit log).', alasan: true, ya: 'Hapus', bahaya: true }).then(function (alasan) {
            if (!alasan) return null;
            return sibuk(el, T('safety.hapus', { sm_id: r.sm_id, alasan: typeof alasan === 'string' ? alasan : '' }));
          }).then(function (h) { if (!h) return; rec.tutup(); Toast.ok('Data dihapus.'); ctx.muatUlang(); }).catch(function (er) { if (er) Toast.galat(er); });
        }
      } });
    var f = $('form', rec.el), nh = $('[name=nihil]', f);
    var segarNihil = function () { if (!nh) return; $$('.fld', f).forEach(function (x) { var k = x.getAttribute('data-fld'); if (k && k !== 'nihil' && k !== 'kapal_id' && k !== 'umpan_balik') x.classList.toggle('sembunyi', nh.checked); }); };
    if (nh) { nh.addEventListener('change', segarNihil); segarNihil(); }
    var kp = $('[name=kapal_id]', f); if (kp) kp.addEventListener('change', function () { var b = $('[data-berkas=berkas_id]', f); if (b) b.setAttribute('data-kapal', kp.value); });
    Berkas.pasang(rec.el);
  },
  nihilMassal: function (ctx, d, j) {
    var J = d.jenis[j], blm = d.ringkas.filter(function (x) { return !x.sel[j].n; });
    if (!blm.length) { Toast.ok('Semua kapal sudah melapor ' + J.nama + ' bulan ini.'); return; }
    var rec = Laci.buka({ judul: 'Lapor nihil · ' + J.nama + ' ' + Safety.label(d.periode), isi: '<p class="redup">Kapal yang belum melapor ' + esc(J.nama) + ' bulan ini. Centang kapal yang tidak mengalami kejadian.</p>' +
      '<div class="sm-cek kolom mb">' + blm.map(function (x) { return '<label class="cek"><input type="checkbox" value="' + esc(x.kapal_id) + '" checked> ' + esc(x.nama_kapal) + '</label>'; }).join('') + '</div>' +
      Form.html([{ k: 'umpan_balik', l: 'Umpan balik K4L / MS (opsional)', t: 'panjang', p: 'mis. Laporan nihil diterima, tidak ada BA yang diterbitkan.' }]),
      kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('check') + 'Lapor nihil</button>',
      aksi: { simpan: function (el) {
        var kapal = $$('input[type=checkbox]:checked', rec.el).map(function (c) { return c.value; }); if (!kapal.length) { Toast.awas('Pilih minimal satu kapal.'); return; }
        sibuk(el, T('safety.nihilMassal', { jenis: j, periode: d.periode, kapal: kapal, umpan_balik: ($('[name=umpan_balik]', rec.el) || {}).value || '' })).then(function (h) { rec.tutup(); Toast.ok('Laporan nihil dicatat untuk ' + h.jumlah + ' kapal.'); ctx.muatUlang(); }).catch(Toast.galat.bind(Toast));
      } } });
  },
  label: function (p) { var b = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']; return b[+p.slice(5, 7) - 1] + ' ' + p.slice(0, 4); },

  /* ---------------- ekspor ---------------- */
  dok: function (d, kapalF) {
    var self = this, saring = function (r) { return !kapalF || r.kapal_id === kapalF; };
    var bagian = [{ judul: 'Ringkasan per kapal', tabel: { kepala: ['No', 'Kapal'].concat(d.urut.map(function (j) { return d.jenis[j].no + ' ' + d.jenis[j].nama; })).concat(['Kekurangan']),
      baris: d.ringkas.filter(saring).map(function (x, i) { var kk = []; d.urut.forEach(function (j) { x.sel[j].kapal_kurang.forEach(function (k) { kk.push(k); }); });
        return [i + 1, x.nama_kapal].concat(d.urut.map(function (j) { var s = x.sel[j]; return s.nihil ? 'Nihil' : s.n ? s.n + ' data' + (s.kurang ? ' · ' + s.kurang + ' kekurangan' : '') : 'Belum lapor'; })).concat([kk.join('; ')]); }) } }];
    d.urut.forEach(function (j) {
      var K = self.KOLOM[j], rows = d.rows.filter(function (r) { return r.jenis === j && saring(r); });
      bagian.push({ judul: d.jenis[j].no + ' ' + d.jenis[j].nama, tabel: { kepala: ['No', 'Kapal'].concat(K.map(function (k) { return k[0]; })).concat(['Status', 'Kekurangan']),
        baris: rows.map(function (r, i) { return [i + 1, r.nama_kapal].concat(K.map(function (k) { return r.nihil === 'YA' && k[1] !== 'uraian' ? '-' : self.nilai(r, k[1], d); })).concat([r.nihil === 'YA' ? 'Nihil' : (d.status[r.status] || ''), r.kekurangan.join('; ')]); }) } });
    });
    return { judul: 'Safety Matter ' + this.label(d.periode), lanskap: true, nama: 'Safety_Matter_' + d.periode,
      meta: [['Periode', this.label(d.periode)], ['Kapal lengkap', d.total.lengkap + ' dari ' + d.ringkas.length], ['Total kekurangan', String(d.total.kurang)], ['Register terbuka', String(d.total.terbuka)]], bagian: bagian };
  }
};

Router.daftar('safety', {
  judul: 'Safety Matter', kerangka: 'tabel',
  muat: function (q) { return [['safety.data', { periode: q.periode || hariIni().slice(0, 7) }]]; },
  render: function (ctx) {
    var q = ctx.q, per = q.periode || hariIni().slice(0, 7), tab = q.tab || 'RINGKAS', kapalF = q.kapal || '', cari = String(q.q || '').toLowerCase();
    return Q('safety.data', { periode: per }).then(function (d) {
      if (ctx.basi()) return;
      var J = d.jenis, kurangJenis = {};
      d.urut.forEach(function (j) { kurangJenis[j] = 0; d.ringkas.forEach(function (x) { if (!kapalF || x.kapal_id === kapalF) kurangJenis[j] += x.sel[j].kurang; }); });
      var seg = '<div class="segmen sm-tab mb" role="tablist"><a role="tab" href="#/safety' + qs(Object.assign({}, q, { tab: '' })) + '" class="' + (tab === 'RINGKAS' ? 'aktif' : '') + '">' + ikon('layout-grid', 'ik-s') + 'Ringkasan</a>' +
        d.urut.map(function (j) { return '<a role="tab" href="#/safety' + qs(Object.assign({}, q, { tab: j })) + '" class="' + (tab === j ? 'aktif' : '') + '">' + ikon(Safety.IKON[j], 'ik-s') + '<span class="sm-no">' + J[j].no + '</span>' + esc(J[j].nama) + (kurangJenis[j] ? '<span class="lencana sm-lencana">' + kurangJenis[j] + '</span>' : '') + '</a>'; }).join('') + '</div>';
      var filter = '<div class="kartu filter-bar mb"><div class="fld"><label>Bulan</label><input class="in" type="month" name="periode" value="' + esc(per) + '" data-ubah="saring"></div>' +
        pilihFilter('kapal', 'Kapal', opsiKapal(), kapalF) +
        (tab !== 'RINGKAS' ? '<div class="fld isi-flex"><label>Cari</label><input class="in" type="search" name="q" value="' + esc(q.q || '') + '" placeholder="Uraian, lokasi, PIC…" data-ubah="saring"></div>' : '<div class="isi-flex"></div>') + '</div>';
      var isi;
      if (tab === 'RINGKAS') {
        var rk = d.ringkas.filter(function (x) { return !kapalF || x.kapal_id === kapalF; }), lengkap = rk.filter(function (x) { return !x.kurang; }).length, tk = 0, tb = 0;
        rk.forEach(function (x) { tk += x.kurang; d.urut.forEach(function (j) { tb += x.sel[j].terbuka; }); });
        isi = '<div class="grid g4 mb">' + F2.kpi(lengkap + '/' + rk.length, 'Kapal tanpa kekurangan', lengkap === rk.length ? 'laik' : 'syarat') + F2.kpi(tk, 'Total kekurangan', tk ? 'tidak' : 'laik') +
          F2.kpi(tb, 'Register masih terbuka', tb ? 'syarat' : '') + F2.kpi(d.rows.filter(function (r) { return r.periode === per && r.nihil !== 'YA' && (!kapalF || r.kapal_id === kapalF); }).length, 'Laporan bulan ini') + '</div>' +
          '<div class="kartu mb"><div class="tabel-wadah"><table class="tb tb-padat sm-matriks"><thead><tr><th>Kapal</th>' + d.urut.map(function (j) { return '<th>' + J[j].no + ' ' + esc(J[j].nama) + '</th>'; }).join('') + '<th class="angka">Kekurangan</th></tr></thead><tbody>' +
          (rk.map(function (x) {
            return '<tr><td><b>' + esc(x.nama_kapal) + '</b><span class="sub">' + esc(x.cabang) + '</span></td>' + d.urut.map(function (j) { return '<td><a href="#" data-aksi="buka" data-kapal="' + esc(x.kapal_id) + '" data-j="' + j + '">' + Safety.sel(x.sel[j], j) + '</a></td>'; }).join('') +
              '<td class="angka">' + (x.kurang ? '<b style="color:var(--brick)">' + x.kurang + '</b>' : '<span class="sm-ok">0</span>') + '</td></tr>';
          }).join('') || '<tr><td colspan="7">' + Kosong.html('ship', 'Belum ada kapal aktif', '') + '</td></tr>') + '</tbody></table></div></div>' +
          '<h3 class="mb-s">Kekurangan per kapal</h3><div class="grid g2 sm-kartu">' + rk.filter(function (x) { return x.kurang; }).map(function (x) {
            var baris = []; d.urut.forEach(function (j) { x.sel[j].kapal_kurang.forEach(function (k) { baris.push([j, k]); }); d.rows.forEach(function (r) { if (r.kapal_id === x.kapal_id && r.jenis === j && r.kekurangan.length) baris.push([j, (r.tanggal ? tgl(r.tanggal) + ' · ' : '') + r.kekurangan.length + ' isian kurang: ' + r.kekurangan.slice(0, 2).join('; ') + (r.kekurangan.length > 2 ? ' …' : ''), r.sm_id]); }); });
            return '<div class="kartu"><div class="kartu-isi"><div class="baris-antara"><b>' + esc(x.nama_kapal) + '</b><span class="lencana">' + x.kurang + '</span></div><ul class="sm-daftar">' +
              baris.slice(0, 12).map(function (b) { return '<li><span class="sm-no">' + J[b[0]].no + '</span>' + (b[2] ? '<a href="#" data-aksi="ubah" data-id="' + esc(b[2]) + '">' + esc(b[1]) + '</a>' : esc(b[1])) + '</li>'; }).join('') + (baris.length > 12 ? '<li class="redup">dan ' + (baris.length - 12) + ' lainnya</li>' : '') + '</ul></div></div>';
          }).join('') + '</div>' + (rk.every(function (x) { return !x.kurang; }) ? '<div class="kotak kotak-info">' + ikon('circle-check') + '<span>Semua kapal sudah lengkap untuk bulan ini.</span></div>' : '') +
          '<p class="kecil redup mt-s">Target latihan per bulan: ' + Object.keys(d.target_drill).map(function (k) { return esc(d.opsi.JENIS_LATIH[k]) + ' ' + d.target_drill[k] + '×'; }).join(', ') + ' (ubah di Pengaturan › SAFETY_DRILL_TARGET). Klik sel untuk melihat atau menambah data.</p>';
      } else {
        var j = tab, rows = d.rows.filter(function (r) { return r.jenis === j && (!kapalF || r.kapal_id === kapalF) && (!cari || JSON.stringify([r.nama_kapal, r.uraian, r.lokasi, r.pic, r.judul, r.skenario, r.hasil, r.tindakan]).toLowerCase().indexOf(cari) >= 0); });
        var blm = d.ringkas.filter(function (x) { return (!kapalF || x.kapal_id === kapalF) && x.sel[j].kapal_kurang.length; });
        var info = blm.length ? '<div class="kotak kotak-peringatan mb">' + ikon('circle-alert') + '<div><b>Kekurangan tingkat kapal (' + blm.length + ' kapal)</b><ul class="sm-daftar">' +
          blm.slice(0, 15).map(function (x) { return '<li><b>' + esc(namaKapalPendek(x.nama_kapal)) + '</b>: ' + esc(x.sel[j].kapal_kurang.join('; ')) + (d.boleh.tambah ? ' <a href="#" data-aksi="tambah" data-kapal="' + esc(x.kapal_id) + '">Isi</a>' : '') + '</li>'; }).join('') + (blm.length > 15 ? '<li>dan ' + (blm.length - 15) + ' kapal lainnya</li>' : '') + '</ul></div></div>' : '';
        if (j === 'SAFETY_DRILL') {
          info += '<div class="kartu mb"><div class="tabel-wadah"><table class="tb tb-padat"><thead><tr><th>Kapal</th>' + Object.keys(d.target_drill).map(function (k) { return '<th class="tengah">' + esc(d.opsi.JENIS_LATIH[k]) + '<span class="sub">target ' + d.target_drill[k] + '×</span></th>'; }).join('') + '</tr></thead><tbody>' +
            d.ringkas.filter(function (x) { return !kapalF || x.kapal_id === kapalF; }).map(function (x) {
              var n = {}; d.rows.forEach(function (r) { if (r.kapal_id === x.kapal_id && r.jenis === 'SAFETY_DRILL' && r.periode === per) n[r.kategori] = (n[r.kategori] || 0) + Math.max(1, Number(r.jumlah) || 1); });
              return '<tr><td><b>' + esc(x.nama_kapal) + '</b></td>' + Object.keys(d.target_drill).map(function (k) { var v = n[k] || 0, akhir = d.drill_akhir[x.kapal_id + '|' + k];
                return '<td class="tengah"><span class="sm-sel ' + (v >= d.target_drill[k] ? 'ok' : v ? 'kurang' : 'belum') + '">' + v + '/' + d.target_drill[k] + '</span>' + (akhir ? '<span class="sub">terakhir ' + tgl(akhir) + '</span>' : '') + '</td>'; }).join('') + '</tr>';
            }).join('') + '</tbody></table></div></div>';
        }
        isi = info + '<div class="kartu" data-tabel></div>';
        ctx.st.rows = rows;
      }
      var tombol = '<button class="tbl" data-aksi="ekspor">' + ikon('download') + 'Ekspor</button>' +
        (tab !== 'RINGKAS' && J[tab].nihil && d.boleh.tambah ? '<button class="tbl" data-aksi="nihil">' + ikon('check') + 'Lapor nihil</button>' : '') +
        (tab !== 'RINGKAS' && d.boleh.tambah ? '<button class="tbl tbl-utama" data-aksi="tambah">' + ikon('plus') + 'Tambah</button>' : '');
      ctx.el.innerHTML = '<div class="kepala-hal"><div><h1>Safety Matter</h1><p>Near Miss, insiden, safety meeting, master review, dan safety drill per kapal, lengkap dengan kekurangan yang harus dipenuhi. Data ini mengisi slide 01–05 Rekap Mercusuar.</p></div><div class="baris bungkus">' + tombol + '</div></div>' + seg + filter + isi;
      if (tab !== 'RINGKAS') {
        var K = Safety.KOLOM[tab];
        Tabel.pasang($('[data-tabel]', ctx.el), { rows: ctx.st.rows, klik: function (r) { Safety.form(ctx, d, tab, r); }, kolom: [{ k: 'nama_kapal', l: 'Kapal', f: function (r) { return '<b>' + esc(namaKapalPendek(r.nama_kapal)) + '</b>' + (r.bawaan ? '<span class="sub">dari ' + esc(Safety.label(r.periode)) + '</span>' : ''); } }].concat(
          K.map(function (k, i) { return { k: 'c' + i, l: k[0], f: function (r) { if (r.nihil === 'YA') return i === 0 ? '<span class="redup">' + esc(r.uraian) + '</span>' : ''; var v = Safety.nilai(r, k[1], d); return i > 1 && String(v).length > 90 ? esc(String(v).slice(0, 88)) + '…' : esc(v); } }; })).concat([
          { k: 'status', l: 'Status', f: function (r) { return Safety.statusPil(r, d); } },
          { k: 'kekurangan', l: 'Kekurangan', f: function (r) { return Safety.kurangHtml(r.kekurangan, true); } },
          { k: 'bukti', l: '', f: function (r) { return r.bukti.length ? '<span title="' + esc(r.bukti.map(function (b) { return b.nama; }).join(', ')) + '">' + ikon('paperclip', 'ik-s') + r.bukti.length + '</span>' : ''; } }]),
          kosong: Kosong.html(Safety.IKON[tab], 'Belum ada data ' + J[tab].nama + ' bulan ini', d.boleh.tambah ? 'Klik Tambah' + (J[tab].nihil ? ' atau Lapor nihil' : '') + '.' : '') });
      }
      ctx.aksi.saring = function (el) { var p = Object.assign({}, q); p[el.name] = el.value; ctx.pergi(p); };
      ctx.aksi.tambah = function (el) { Safety.form(ctx, d, tab === 'RINGKAS' ? el.getAttribute('data-j') : tab, null, el.getAttribute('data-kapal') || kapalF); };
      ctx.aksi.nihil = function () { Safety.nihilMassal(ctx, d, tab); };
      ctx.aksi.ubah = function (el) { var r = d.rows.filter(function (x) { return x.sm_id === el.getAttribute('data-id'); })[0]; if (r) Safety.form(ctx, d, r.jenis, r); };
      ctx.aksi.buka = function (el) { var p = Object.assign({}, q, { tab: el.getAttribute('data-j'), kapal: el.getAttribute('data-kapal') }); ctx.pergi(p); };
      ctx.aksi.ekspor = function (el) { Ekspor.menu(el, function () { return Safety.dok(d, kapalF); }, { modul: 'SAFETY', ref: 'SAFETY_' + per }); };
    });
  }
});
