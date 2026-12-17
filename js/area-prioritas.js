/* FLEETIQ v2.14 — Area / Lokasi item inspeksi (Master Data) dan item prioritas temuan.
 * Area: daftar di Sesi.boot.area_lokasi; item checklist → ITEM_CHECKLIST.kode_lokasi; temuan mewarisi area item-nya.
 * Prioritas: TEMUAN.prioritas = 'YA', dipilih per temuan (detail) atau sekaligus (menu Temuan → Pilih prioritas). */
'use strict';
var Area = {
  daftar: function () { return (Sesi.boot && Sesi.boot.area_lokasi) || []; },
  /** Opsi pilih [[kode, nama]]; nilai yang sedang dipakai tetap muncul walau areanya dinonaktifkan. */
  opsi: function (pakai) {
    var o = Area.daftar().filter(function (a) { return a.aktif || a.kode === pakai; }).map(function (a) { return [a.kode, a.nama + (a.aktif ? '' : ' (nonaktif)')]; });
    if (pakai && !o.some(function (x) { return x[0] === pakai; })) o.push([pakai, pakai]);
    return o;
  },
  nama: function (kode) { var a = Area.daftar().filter(function (x) { return x.kode === kode; })[0]; return a ? a.nama : (kode || ''); },
  lencana: function (kode) { return kode ? '<span class="lencana lencana-area" title="Area / lokasi di kapal">' + ikon('map-pin', 'ik-s') + esc(Area.nama(kode)) + '</span>' : ''; },
  field: function (def) { return { k: 'kode_lokasi', l: 'Area / lokasi di kapal', t: 'pilih', o: Area.opsi(def), def: def || '', b: 'Daftar area diatur di Master Data → Area / Lokasi.' }; },

  /** Hubungkan area ke item checklist satu jenis inspeksi (tanpa mengubah isi checklist, boleh untuk versi yang sudah dipakai). */
  hubungkan: function (jenisAwal) {
    var jenis = Inspeksi.jenisSemua(), awal = jenis.filter(function (j) { return !Inspeksi.bebas(j[0]); })[0] || jenis[0] || [],
      st = { jenis: jenisAwal || awal[0] || 'GI', versi: '' };
    var rec = Laci.buka({ judul: 'Hubungkan area ke item inspeksi', lebar: 'sangat-lebar', laci: true, isi: Kerangka.html('tabel'), kaki: '<span></span>' });
    var muat = function () {
      rec.setIsi(Kerangka.html('tabel'));
      Q('lokasi.item', { template: st.jenis, versi: st.versi }, { paksa: true }).then(function (d) {
        if (!rec.el.isConnected) return;
        st.versi = d.versi; var ubah = {}, opsiA = Area.opsi(), pilihA = function (nama, v, usul) {
          return '<select class="in in-kecil" data-area="' + esc(nama) + '"' + (d.boleh ? '' : ' disabled') + '><option value="">— Tanpa area —</option>' + opsiA.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === v ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>' +
            (usul && !v ? '<span class="sub" data-usul="' + esc(nama) + '">Usulan: ' + esc(Area.nama(usul)) + '</span>' : '');
        };
        var bagian = [], perB = {};
        d.item.forEach(function (i) { if (!perB[i.b]) { perB[i.b] = { nb: i.nb, item: [] }; bagian.push(i.b); } if (!i.h) perB[i.b].item.push(i); });
        var nUsul = d.item.filter(function (i) { return !i.h && !i.lk && i.usul; }).length, nAda = d.item.filter(function (i) { return i.lk; }).length, nItem = d.item.filter(function (i) { return !i.h; }).length;
        rec.setIsi('<div class="kartu filter-bar mb">' + pilihFilter('jenis', 'Jenis inspeksi', jenis, st.jenis).replace('<option value="">Semua</option>', '') +
            (d.versi_lain.length > 1 ? pilihFilter('versi', 'Versi checklist', d.versi_lain.map(function (v) { return [v, v + (v === d.versi ? ' (dipakai)' : '')]; }), d.versi).replace('<option value="">Semua</option>', '') : '') +
            '<span class="redup kecil" style="align-self:end;padding-bottom:9px">' + nAda + ' dari ' + nItem + ' item sudah punya area</span></div>' +
          (!nItem ? Kosong.html('list-checks', 'Checklist ini belum punya item', 'Jenis inspeksi berchecklist bebas memakai area per temuan (dipilih saat mencatat temuan).') :
          '<p class="redup kecil" style="margin-top:0">Pilih area tiap item, atau satu area untuk seluruh bagian. Temuan baru dari item mewarisi areanya; temuan terbuka dari item yang belum ber-area ikut diisi saat disimpan. Isi checklist tidak berubah.</p>' +
          bagian.map(function (b) {
            var B = perB[b]; if (!B.item.length) return '';
            return '<section class="kartu mb"><div class="kartu-kepala baris-antara bungkus"><h3>' + esc(b + ' · ' + (B.nb || '')) + ' <span class="redup kecil">(' + B.item.length + ' item)</span></h3>' + (d.boleh ? '<span class="baris">' + pilihA('__B_' + b, '').replace('— Tanpa area —', 'Set semua item bagian ini…') + '</span>' : '') + '</div>' +
              '<div class="tabel-wadah m-polos"><table class="tb tb-padat kartu-m"><tbody>' + B.item.map(function (i) {
                return '<tr><td data-l="Item"><span class="sel-utama">' + (i.no ? '<span class="redup">' + esc(i.no) + '</span> ' : '') + esc(i.u) + '</span></td><td data-l="Area" style="width:280px">' + pilihA(i.k, i.lk, i.usul) + '</td></tr>';
              }).join('') + '</tbody></table></div></section>';
          }).join('')));
        rec.kaki.innerHTML = '<span class="redup kecil" data-hitung></span><span class="isi-flex"></span>' + (d.boleh && nUsul ? '<button class="tbl" data-aksi="usul">' + ikon('sparkles') + 'Pakai ' + nUsul + ' usulan kata kunci</button>' : '') +
          '<button class="tbl" data-aksi="tutup">Tutup</button>' + (d.boleh && nItem ? '<button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>' : '');
        var asal = {}; d.item.forEach(function (i) { asal[i.k] = i.lk || ''; });
        var hitung = function () { var n = Object.keys(ubah).filter(function (k) { return ubah[k] !== asal[k]; }).length; var el = $('[data-hitung]', rec.el); if (el) el.textContent = n ? n + ' perubahan belum disimpan' : ''; };
        rec.el.onchange = function (e) {
          var s = e.target, nm = s.getAttribute && s.getAttribute('data-area');
          if (s.name === 'jenis') { st.jenis = s.value; st.versi = ''; muat(); return; }
          if (s.name === 'versi') { st.versi = s.value; muat(); return; }
          if (!nm) return;
          if (nm.indexOf('__B_') === 0) {
            var b = nm.slice(4); if (!s.value) return;
            perB[b].item.forEach(function (i) { var el = rec.el.querySelector('[data-area="' + CSS.escape(i.k) + '"]'); if (el) el.value = s.value; ubah[i.k] = s.value; });
            s.value = '';
          } else ubah[nm] = s.value;
          hitung();
        };
        rec.aksi.usul = function () {
          d.item.forEach(function (i) { if (i.h || i.lk || !i.usul) return; var el = rec.el.querySelector('[data-area="' + CSS.escape(i.k) + '"]'); if (el && !el.value) { el.value = i.usul; ubah[i.k] = i.usul; } });
          hitung(); Toast.info('Usulan diisi. Periksa lalu tekan Simpan.');
        };
        rec.aksi.simpan = function (btn) {
          var peta = {}; Object.keys(ubah).forEach(function (k) { if (ubah[k] !== asal[k]) peta[k] = ubah[k]; });
          if (!Object.keys(peta).length) { Toast.info('Tidak ada perubahan.'); return; }
          sibuk(btn, T('lokasi.aturItem', { template: st.jenis, versi: st.versi, peta: peta }, { sesudah: [] })).then(function (r) {
            Data.hapusSemua(); Toast.ok(r.item + ' item diperbarui' + (r.temuan ? ', ' + r.temuan + ' temuan ikut diberi area' : '') + '.'); muat();
          }).catch(Toast.galat.bind(Toast));
        };
      }).catch(function (er) { rec.setIsi(Kosong.html('circle-alert', 'Gagal memuat', esc(er.message))); });
    };
    muat();
    return rec;
  }
};

var Prioritas = {
  lencana: function (t) { return t && t.prioritas === 'YA' ? '<span class="lencana lencana-prioritas" title="Item prioritas' + (t.prioritas_catatan ? ': ' + esc(t.prioritas_catatan) : '') + '">' + ikon('star', 'ik-s') + 'Prioritas</span>' : ''; },
  /** Tandai / lepas satu temuan (dari detail). */
  ubah: function (t) {
    var ya = t.prioritas !== 'YA';
    if (!ya) {
      Laci.konfirmasi({ judul: 'Lepas dari prioritas?', pesan: 'Temuan <b>' + esc(t.temuan_id) + '</b> tidak lagi ditandai prioritas. Tercatat di Audit Log.', ya: 'Lepas prioritas' }).then(function (ok) {
        if (ok) Temuan._tulis('temuan.prioritas', { id: t.temuan_id, ids: [t.temuan_id], prioritas: false }, 'Prioritas dilepas.').catch(Toast.galat.bind(Toast));
      });
      return;
    }
    var rec = Laci.buka({ judul: 'Tandai sebagai prioritas', atas: '<span class="redup kecil">' + esc(t.temuan_id) + '</span>',
      isi: '<p class="kecil redup" style="margin-top:0">Temuan prioritas tampil paling atas di menu Temuan dan dapat disaring dengan "Prioritas".</p><form novalidate>' +
        Form.html([{ k: 'catatan', l: 'Alasan / target (opsional)', t: 'panjang', penuh: 1, p: 'mis. Harus selesai sebelum Nataru / sebelum sea trial' }], { catatan: t.prioritas_catatan || '' }) + '</form>',
      kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('star') + 'Tandai prioritas</button>',
      aksi: { simpan: function (btn) { var x = Form.baca($('form', rec.el)); Temuan._tulis('temuan.prioritas', { id: t.temuan_id, ids: [t.temuan_id], prioritas: true, catatan: x.catatan, timpa_catatan: true }, 'Ditandai sebagai prioritas.', btn).catch(Toast.galat.bind(Toast)); } } });
  },
  /** Pilih banyak temuan terbuka sekaligus. rows = baris temuan.list yang sedang tersaring; sesudah() dipanggil setelah simpan. */
  pilih: function (rows, sesudah) {
    var buka = rows.filter(function (t) { return t.terbuka; });
    var st = { q: '' }, pilihan = {}; buka.forEach(function (t) { if (t.prioritas === 'YA') pilihan[t.temuan_id] = 1; });
    var awal = Object.assign({}, pilihan);
    var rec = Laci.buka({ judul: 'Pilih item prioritas', lebar: 'sangat-lebar', laci: true,
      isi: '<div class="kartu filter-bar mb">' + cariFilter('', 'Cari uraian / kapal / area / ID') + '<label class="cek" style="align-self:end;padding-bottom:9px"><input type="checkbox" data-hanya> Tampilkan yang dipilih saja</label></div>' +
        '<p class="redup kecil" style="margin-top:0">' + buka.length + ' temuan terbuka (mengikuti filter di menu Temuan). Centang temuan yang harus diprioritaskan; hapus centang untuk melepasnya.</p><div data-daftar></div>' +
        '<form novalidate class="mt">' + Form.html([{ k: 'catatan', l: 'Alasan / target untuk temuan yang baru dipilih (opsional)', t: 'panjang', penuh: 1, p: 'mis. Target selesai sebelum Nataru 2026' }]) + '</form>',
      kaki: '<span class="redup kecil" data-hitung></span><span class="isi-flex"></span><button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('star') + 'Simpan prioritas</button>' });
    var gambar = function () {
      var t = st.q.toLowerCase(), hanya = $('[data-hanya]', rec.el).checked;
      var rs = buka.filter(function (r) { return (!hanya || pilihan[r.temuan_id]) && (!t || (r.temuan_id + ' ' + r.uraian + ' ' + r.komponen + ' ' + r.nama_kapal + ' ' + Area.nama(r.kode_lokasi)).toLowerCase().indexOf(t) >= 0); });
      $('[data-daftar]', rec.el).innerHTML = rs.length ? '<div class="tabel-wadah m-polos"><table class="tb tb-padat kartu-m"><thead><tr><th style="width:36px"></th><th>Temuan</th><th>Kapal</th><th>Klasifikasi</th><th>Batas waktu</th></tr></thead><tbody>' + rs.slice(0, 400).map(function (r) {
        return '<tr><td data-l=""><input type="checkbox" data-pilih="' + esc(r.temuan_id) + '"' + (pilihan[r.temuan_id] ? ' checked' : '') + ' aria-label="Pilih ' + esc(r.temuan_id) + '"></td>' +
          '<td data-l="Temuan"><span style="cursor:pointer" data-label="' + esc(r.temuan_id) + '"><span class="sel-utama">' + esc(r.uraian) + '</span><span class="sub">' + esc([r.temuan_id, r.komponen].filter(Boolean).join(' · ')) + (r.kode_lokasi ? ' · ' + esc(Area.nama(r.kode_lokasi)) : '') + '</span></span></td>' +
          '<td data-l="Kapal">' + esc(namaKapalPendek(r.nama_kapal)) + '</td><td data-l="Klasifikasi">' + klas(r.klasifikasi) + '</td><td data-l="Batas waktu" class="nowrap">' + (r.batas_waktu ? tgl(r.batas_waktu) + (r.sisa != null ? '<span class="sub">' + sisaTeks(r.sisa) + '</span>' : '') : '–') + '</td></tr>';
      }).join('') + '</tbody></table></div>' + (rs.length > 400 ? '<p class="redup kecil">Menampilkan 400 dari ' + rs.length + '. Persempit dengan pencarian.</p>' : '') : Kosong.html('search', 'Tidak ada temuan', 'Ubah pencarian.');
      hitung();
    };
    var beda = function () { var tambah = [], lepas = []; Object.keys(pilihan).forEach(function (k) { if (pilihan[k] && !awal[k]) tambah.push(k); }); Object.keys(awal).forEach(function (k) { if (!pilihan[k]) lepas.push(k); }); return { tambah: tambah, lepas: lepas }; };
    var hitung = function () { var b = beda(), n = Object.keys(pilihan).filter(function (k) { return pilihan[k]; }).length; $('[data-hitung]', rec.el).textContent = n + ' dipilih' + (b.tambah.length || b.lepas.length ? ' · +' + b.tambah.length + ' / −' + b.lepas.length + ' belum disimpan' : ''); };
    rec.el.addEventListener('change', function (e) {
      var id = e.target.getAttribute && e.target.getAttribute('data-pilih');
      if (id) { if (e.target.checked) pilihan[id] = 1; else delete pilihan[id]; hitung(); }
      if (e.target.hasAttribute && e.target.hasAttribute('data-hanya')) gambar();
    });
    rec.el.addEventListener('click', function (e) { var l = e.target.closest && e.target.closest('[data-label]'); if (!l) return; e.preventDefault(); var c = rec.el.querySelector('[data-pilih="' + CSS.escape(l.getAttribute('data-label')) + '"]'); if (c) { c.checked = !c.checked; c.dispatchEvent(new Event('change', { bubbles: true })); } });
    rec.aksi.cari = debounce(function (el) { st.q = el.value; gambar(); }, 150);
    rec.aksi.simpan = function (btn) {
      var b = beda(), cat = Form.baca($('form', rec.el)).catatan;
      if (!b.tambah.length && !b.lepas.length) { Toast.info('Tidak ada perubahan.'); return; }
      var kerja = Promise.resolve({ diubah: 0 }), n = 0;
      if (b.tambah.length) kerja = kerja.then(function () { return T('temuan.prioritas', { ids: b.tambah, prioritas: true, catatan: cat }, { sesudah: [] }); }).then(function (r) { n += r.diubah; });
      if (b.lepas.length) kerja = kerja.then(function () { return T('temuan.prioritas', { ids: b.lepas, prioritas: false }, { sesudah: [] }); }).then(function (r) { n += r.diubah; });
      sibuk(btn, kerja).then(function () { rec.tutup(); Data.hapusSemua(); Toast.ok('Prioritas diperbarui (' + (b.tambah.length ? b.tambah.length + ' ditandai' : '') + (b.tambah.length && b.lepas.length ? ', ' : '') + (b.lepas.length ? b.lepas.length + ' dilepas' : '') + ').'); if (sesudah) sesudah(); }).catch(Toast.galat.bind(Toast));
    };
    gambar();
    return rec;
  }
};
