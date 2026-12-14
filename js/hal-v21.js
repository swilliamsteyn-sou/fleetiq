/* FLEETIQ v2.1 — standar inventaris per kapal, inventaris ↔ temuan, lintasan ganda, rekap bulanan, regulasi,
 * dokumen kru wajib, dan hak akses khusus per akun. */
'use strict';

/* ======================= Bantu umum ======================= */
var V21 = {
  namaBulan: function (ym) { var m = /^(\d{4})-(\d{2})$/.exec(ym || ''); if (!m) return ym || ''; return ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'][+m[2] - 1] + ' ' + m[1]; },
  lintasan: function (k) {
    var a = []; try { a = k && k.lintasan ? JSON.parse(k.lintasan) : []; } catch (e) { a = []; }
    if (!a.length && k && k.lintas_penyeberangan) { var p = String(k.lintas_penyeberangan).split(/\s*[-–—]\s*/); a = [{ asal: p[0], tujuan: p.slice(1).join(' - '), jarak_nm: k.jarak_lintas_nm || '', utama: true }]; }
    return a;
  },
  teksLintasan: function (k) { return V21.lintasan(k).map(function (x) { return x.asal + ' – ' + x.tujuan; }).join('; '); },

  /* ---------- Inspeksi: petunjuk peralatan inventaris per item ---------- */
  petunjukInv: function (inv, kapalId) {
    return '<div class="petunjuk">' + ikon('package', 'ik-s') + ' <span>Inventaris: ' + inv.map(function (x) {
      var kurang = x.std != null && x.ada < x.std;
      return '<b>' + esc(x.nama) + '</b> ' + (x.ada ? x.ada : '<span style="color:var(--brick)">belum tercatat</span>') + (x.std != null ? ' / standar ' + x.std : '') +
        (kurang ? ' <span style="color:var(--brick)">(kurang ' + (x.std - x.ada) + ')</span>' : '') + (x.masalah ? ' <span style="color:var(--brick)">· ' + x.masalah + ' bermasalah</span>' : '');
    }).join('; ') + '. <a href="#/inventaris' + qs({ seg: 'standar', kapal_id: kapalId }) + '" target="_blank" rel="noopener">Lihat</a></span></div>';
  },

  /* ---------- Temuan ↔ inventaris ---------- */
  kartuInvTemuan: function (inv, t, b) {
    var ada = !!inv.inventaris_id;
    return '<div class="kotak ' + (ada ? 'kotak-info' : 'kotak-peringatan') + ' mb">' + ikon('package') + '<div class="isi-flex"><b>Peralatan inventaris terkait</b><br>' +
      (ada ? esc(inv.nama) + ' · ' + esc(inv.jumlah || 1) + ' unit' + (inv.lokasi ? ' · ' + esc(inv.lokasi) : '') + ' · kondisi ' + pil('kondisi_inv', inv.kondisi) + (inv.tgl_kedaluwarsa ? ' · berlaku s.d. ' + tgl(inv.tgl_kedaluwarsa) : '')
        : 'Jenis: ' + esc(inv.nama_kode.join(', ')) + (inv.jumlah_baris ? ' · ' + inv.jumlah_baris + ' baris tercatat di kapal ini' : ' · <span style="color:var(--brick)">belum tercatat di inventaris kapal</span>')) +
      '<span class="sub">Perbarui peralatan ini di Inventaris (kondisi Baik) untuk sekaligus menutup temuan.</span></div>' +
      (b && b.inventaris ? '<button class="tbl tbl-kecil" data-aksi="perbaruiInv">' + ikon('package', 'ik-s') + 'Perbarui</button>' : '') + '</div>';
  },
  perbaruiDariTemuan: function (t) {
    Q('inv.untukTemuan', { id: t.temuan_id }, { paksa: true }).then(function (d) {
      var buka = function (r) { Inventaris.form({ id: r.inventaris_id, data: r, tutup: [t.temuan_id], saatSimpan: function () { Data.hapusSemua(); } }); };
      if (d.rows.length === 1) return buka(d.rows[0]);
      if (!d.rows.length) {
        Laci.konfirmasi({ judul: 'Peralatan belum tercatat', pesan: 'Kapal ini belum punya ' + esc(d.nama_kode.join(', ') || 'peralatan terkait') + ' di Inventaris. Tambahkan dulu peralatan tersebut, lalu buka lagi temuan ini untuk menutupnya.', ya: 'Tambah peralatan' })
          .then(function (ok) { if (ok) Inventaris.form({ kapal_id: t.kapal_id }); });
        return;
      }
      var rec = Laci.buka({ judul: 'Pilih peralatan yang diperbarui', lebar: 'lebar', isi: '<p class="redup kecil" style="margin-top:0">Ada ' + d.rows.length + ' baris ' + esc(d.nama_kode.join(', ')) + ' di kapal ini.</p><div data-t></div>' });
      Tabel.pasang($('[data-t]', rec.el), { rows: d.rows, padat: true, klik: function (r) { rec.tutup(); buka(r); }, kolom: Inventaris.kolom(true) });
    }).catch(Toast.galat.bind(Toast));
  },
  tautkanInv: function (t) {
    Q('inv.list', {}).then(function (d) {
      var rows = d.rows.filter(function (r) { return r.kapal_id === t.kapal_id; });
      if (!rows.length) { Toast.awas('Belum ada peralatan inventaris di kapal ini.'); return; }
      var rec = Laci.buka({ judul: 'Tautkan temuan ke peralatan', lebar: 'lebar',
        isi: '<form novalidate>' + Form.html([{ k: 'inventaris_id', l: 'Peralatan', t: 'pilih', w: 1, penuh: 1, def: t.inventaris_id, o: urutkan(rows, 'nama').map(function (r) { return [r.inventaris_id, r.nama + (r.lokasi_di_kapal ? ' · ' + r.lokasi_di_kapal : '') + ' (' + (LABEL.kondisi_inv[r.kondisi] || r.kondisi) + ')']; }) }]) + '</form>',
        kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Tautkan</button>',
        aksi: { simpan: function (btn) {
          var f = $('form', rec.el); if (!Form.cekWajib(f)) return;
          sibuk(btn, T('temuan.tautInventaris', { id: t.temuan_id, inventaris_id: Form.baca(f).inventaris_id }, { sesudah: sesudahPlus([['temuan.detail', { id: t.temuan_id }]]) }))
            .then(function () { Laci.tutupSemua(); segarkanHalaman(); Toast.ok('Temuan ditautkan ke peralatan.'); Temuan.detail(t.temuan_id); }).catch(Toast.galat.bind(Toast));
        } } });
    }).catch(Toast.galat.bind(Toast));
  },
  /** Kotak "Temuan terbuka atas peralatan ini" di formulir inventaris. pre: id temuan yang dicentang di awal. */
  temuanDiFormInv: function (rec, invId, pre) {
    Q('inv.temuanTerkait', { id: invId }, { paksa: true }).then(function (d) {
      if (!rec.el.isConnected || !d.rows.length) return;
      pre = pre || [];
      var box = document.createElement('div'); box.className = 'kotak kotak-peringatan mb'; box.setAttribute('data-temuan-inv', '');
      box.innerHTML = ikon('triangle-alert') + '<div class="isi-flex"><b>' + d.rows.length + ' temuan terbuka atas peralatan ini</b>' +
        '<span class="sub">Centang temuan yang selesai dengan pembaruan ini, lalu simpan dengan kondisi <b>Baik</b>. ' + (d.boleh_tutup ? 'Temuan langsung ditutup.' : 'Temuan diajukan untuk diverifikasi (lampirkan foto/sertifikat servis sebagai bukti).') + '</span>' +
        d.rows.map(function (r) { return '<label class="cek mt-s"><input type="checkbox" data-tutup value="' + esc(r.id) + '"' + (pre.indexOf(r.id) >= 0 || (d.rows.length === 1 && pre.length) ? ' checked' : '') + '> ' + klas(r.klasifikasi) + ' ' + esc(r.uraian) + ' <span class="redup kecil">(' + esc(r.id) + (r.batas_waktu ? ' · batas ' + tgl(r.batas_waktu) : '') + ')</span></label>'; }).join('') +
        '<div class="fld penuh mt-s"><label>Uraian tindak lanjut (opsional)</label><textarea data-uraian-tl placeholder="mis. Liferaft diservis di stasiun servis resmi, sertifikat terlampir"></textarea></div></div>';
      rec.isi.insertBefore(box, rec.isi.firstChild);
      if (pre.length) { var k = $('[name=kondisi]', rec.el); if (k && k.value !== 'GOOD') { k.value = 'GOOD'; k.dispatchEvent(new Event('change', { bubbles: true })); } }
    }).catch(function () { });
  },
  tutupDipilih: function (rec) {
    return { ids: $$('[data-tutup]:checked', rec.el).map(function (c) { return c.value; }), uraian: (($('[data-uraian-tl]', rec.el) || {}).value || '').trim() };
  },

  /* ---------- Rekap bulanan ---------- */
  /** Rekap dokumen yang berakhir pada satu bulan. isi: 'KAPAL' (menu Sertifikat Kapal, bawaan) atau 'KRU' (menu Kru). */
  rekapBulanan: function (bulan, kapalId, isi) {
    var kru = isi === 'KRU', apa = kru ? 'dokumen kru' : 'sertifikat kapal';
    var rec = Laci.buka({ judul: 'Rekap ' + apa + ' berakhir ' + V21.namaBulan(bulan), lebar: 'sangat-lebar', laci: true, isi: Kerangka.html('tabel'), kaki: '<span></span>' });
    var muat = function (bln) {
      bulan = bln; var h2 = rec.el.querySelector('.modal-kepala h2'); if (h2) h2.textContent = 'Rekap ' + apa + ' berakhir ' + V21.namaBulan(bulan);
      return Q(kru ? 'notif.rekapBulananKru' : 'notif.rekapBulanan', { bulan: bulan, kapal_id: kapalId || '' }, { paksa: true });
    };
    var gambar = function (d) {
      var j = d.jadwal || {}, rows = kru ? d.kru : d.kapal;
      rec.setIsi('<div class="kotak kotak-info mb">' + ikon('calendar-clock') + '<div>Rekap ' + apa + ' dikirim otomatis ke email & WhatsApp setiap <b>tanggal ' + esc(j.tanggal || 28) + '</b> untuk dokumen yang berakhir bulan berikutnya' +
        (j.aktif ? '' : ' <b>(saat ini nonaktif)</b>') + (j.terakhir ? '. Terakhir dikirim untuk ' + esc(V21.namaBulan(j.terakhir)) : '') + '. Penerima diatur di Pengaturan → Notifikasi.</div></div>' +
        '<div class="baris bungkus mb"><div class="fld"><label>Bulan</label><input class="in" type="month" value="' + esc(bulan) + '" data-ubah="gantiBulan"></div>' +
        '<div class="kartu kpi syarat" style="min-width:160px"><b>' + rows.length + '</b><span>' + (kru ? 'Dokumen kru' : 'Sertifikat kapal') + '</span></div></div><div data-a></div>');
      var kol = [{ k: 'nama_kapal', l: 'Kapal', f: function (r) { return esc(namaKapalPendek(r.nama_kapal)); } },
        { k: 'nama', l: kru ? 'Dokumen' : 'Sertifikat', f: function (r) { return '<span class="sel-utama">' + esc(r.nama) + '</span>' + (kru ? '<span class="sub">' + esc(r.pemilik) + '</span>' : ''); } }]
        .concat(kru ? [] : [{ k: 'nomor', l: 'Nomor', f: function (r) { return r.nomor ? '<span class="mono kecil">' + esc(r.nomor) + '</span>' : '<span class="redup">–</span>'; } }])
        .concat([{ k: 'tgl', l: 'Berakhir', f: function (r) { return '<span class="nowrap">' + tgl(r.tgl) + '</span>'; } },
          { k: 'sisa', l: 'Sisa', kls: 'angka', f: function (r) { return sisaTeks(r.sisa); } }]);
      Tabel.pasang($('[data-a]', rec.el), { rows: rows, padat: true, kolom: kol, kosong: '<p class="redup">Tidak ada ' + apa + ' yang berakhir bulan ini.</p>' });
      rec.kaki.innerHTML = '<button class="tbl tbl-hantu" data-aksi="ekspor">' + ikon('download') + 'Ekspor</button><span class="isi-flex"></span>' +
        (d.boleh_kirim ? '<button class="tbl tbl-utama" data-aksi="kirim">' + ikon('send') + 'Kirim email & WA sekarang</button>' : '');
      rec.aksi.gantiBulan = function (el) { if (!/^\d{4}-\d{2}$/.test(el.value)) return; rec.setIsi(Kerangka.html('tabel')); muat(el.value).then(gambar).catch(function (er) { rec.setIsi(Kosong.html('circle-alert', 'Gagal memuat', esc(er.message))); }); };
      rec.aksi.kirim = function (btn) {
        Laci.konfirmasi({ judul: 'Kirim rekap ' + apa + ' ' + V21.namaBulan(bulan) + '?', pesan: 'Rekap ' + apa + ' dikirim ke penerima email dan WhatsApp rekap bulanan (seluruh armada).', ya: 'Kirim' }).then(function (ok) {
          if (ok) sibuk(btn, T('notif.jalankan', { jenis: 'REKAP_BULANAN', bulan: bulan, isi: kru ? 'KRU' : 'KAPAL' }, { sesudah: [] })).then(function (r) { Toast.ok('Rekap diantrekan: ' + (r.email || 0) + ' email, ' + (r.wa || 0) + ' WhatsApp.'); }).catch(Toast.galat.bind(Toast));
        });
      };
      rec.aksi.ekspor = function (el) { Ekspor.menu(el, function () {
        return kru ? { judul: 'Rekap Dokumen Kru Berakhir ' + V21.namaBulan(bulan), nama: 'Rekap_Kru_' + bulan, meta: [['Bulan', V21.namaBulan(bulan)]],
            bagian: [{ judul: 'Dokumen kru', waMaks: 60, tabel: { kepala: ['Kapal', 'Kru', 'Dokumen', 'Berakhir'], baris: d.kru.map(function (r) { return [r.nama_kapal, r.pemilik, r.nama, r.tgl]; }) } }] }
          : { judul: 'Rekap Sertifikat Kapal Berakhir ' + V21.namaBulan(bulan), nama: 'Rekap_Sertifikat_' + bulan, meta: [['Bulan', V21.namaBulan(bulan)]],
            teksWA: function () { return Q('sertifikat.teksWa', { bulan: bulan, kapal_id: kapalId || '' }, { paksa: true }).then(function (r) { return r.teks; }); },
            bagian: [{ judul: 'Sertifikat kapal', tabel: { kepala: ['Kapal', 'Sertifikat', 'Nomor', 'Berakhir'], baris: d.kapal.map(function (r) { return [r.nama_kapal, r.nama, r.nomor, r.tgl]; }) } }] };
      }, { modul: kru ? 'KRU' : 'SERTIFIKAT' }); };
    };
    muat(bulan).then(gambar).catch(function (er) { rec.setIsi(Kosong.html('circle-alert', 'Gagal memuat', esc(er.message))); });
  }
};

/* ======================= Inventaris: standar per kapal ======================= */
var InvStandar = {
  SUMBER: { KAPAL: 'Ditetapkan untuk kapal', ATURAN: 'Dihitung dari aturan', MINIMAL: 'Minimal katalog', PER_KAPAL: 'Sesuai kebutuhan kapal', KURANG_DATA: 'Data kapal kurang' },
  STATUS: { MEMENUHI: ['Memenuhi', 'p-laik'], KURANG: ['Kurang', 'p-tidak'], BELUM_ADA: ['Belum ada', 'p-tidak'], TIDAK_SIAP: ['Belum siap', 'p-syarat'], ADA: ['Tercatat', 'p-biru'], TANPA_STANDAR: ['–', 'p-abu'] },
  render: function (ctx, h, d) {
    var q = ctx.q, st = ctx.st, v = d.variabel || {};
    if (!d.kapal.length) { ctx.el.innerHTML = h + '<div class="kartu">' + Kosong.html('ship', 'Belum ada kapal', '') + '</div>'; return; }
    var rows = d.rows.filter(function (r) { return !(r.jumlah === 0 && !r.tercatat); });
    var wajib = rows.filter(function (r) { return r.jumlah > 0; });
    var n = function (s) { return hitung(wajib, function (r) { return r.status === s; }); };
    var kurangData = rows.filter(function (r) { return r.sumber === 'KURANG_DATA'; });
    h += '<div class="kartu filter-bar mb">' + (d.kapal.length > 1 ? pilihFilter('kapal_id', 'Kapal', d.kapal.map(function (k) { return [k.kapal_id, k.nama_kapal]; }), d.kapal_id, 'gantiKapal').replace('<option value="">Semua</option>', '') : '<div class="tebal">' + esc(d.nama_kapal) + '</div>') +
      pilihFilter('kategori', 'Kategori', Object.keys(d.kategori || {}).map(function (k) { return [k, d.kategori[k]]; }), q.kategori) +
      pilihFilter('status', 'Status', [['MEMENUHI', 'Memenuhi'], ['KURANG', 'Kurang'], ['BELUM_ADA', 'Belum ada'], ['TIDAK_SIAP', 'Belum siap']], q.status) + cariFilter(q.q, 'Cari peralatan') + '</div>' +
      '<div class="grid g4 kpi-grid mb">' + F2.kpi(n('MEMENUHI') + '/' + wajib.length, 'Jenis memenuhi standar', n('MEMENUHI') === wajib.length ? 'laik' : 'syarat') + F2.kpi(n('KURANG') + n('BELUM_ADA'), 'Kurang / belum ada', n('KURANG') + n('BELUM_ADA') ? 'tidak' : '') +
        F2.kpi(n('TIDAK_SIAP'), 'Tercatat tapi belum siap', n('TIDAK_SIAP') ? 'syarat' : '') + F2.kpi(hitung(rows, function (r) { return r.belum_diperiksa; }), 'Jenis "belum diperiksa"', '') + '</div>' +
      '<div class="kotak kotak-info mb">' + ikon('ship') + '<div class="isi-flex"><b>Dasar perhitungan ' + esc(d.nama_kapal) + ':</b> GT ' + esc(v.gt == null ? '–' : v.gt) + ' · LOA ' + esc(v.loa == null ? '–' : v.loa + ' m') + ' · penumpang (SKKP) ' + esc(v.penumpang == null ? '–' : v.penumpang) +
        ' · awak ' + esc(v.awak == null ? '–' : v.awak) + (v.sumber_awak ? ' (' + esc(v.sumber_awak) + ')' : '') + ' · daerah ' + esc(v.daerah || '–') + '<br>' +
        '<span class="sub">Jumlah standar mengikuti Record of Equipment (Form P) SKKP bila sudah diimpor, selain itu dihitung dari aturan katalog (SOLAS, LSA/FSS Code, COLREG, MARPOL, PM Perhubungan). ' +
        (kurangData.length ? '<b style="color:var(--brick)">' + kurangData.length + ' jenis belum bisa dihitung karena data kapal kurang.</b> ' : '') + 'Angka dapat ditetapkan khusus per kapal.</span></div>' +
        (d.boleh.kapal ? '<a class="tbl tbl-kecil" href="#/kapal/' + encodeURIComponent(d.kapal_id) + '">' + ikon('pencil', 'ik-s') + 'Data kapal</a>' : '') + '</div>' +
      '<div class="baris bungkus mb" style="justify-content:flex-end">' + (d.boleh.tambah ? '<button class="tbl" data-aksi="terapkan">' + ikon('list-todo') + 'Buat daftar periksa dari standar</button>' : '') + '</div>' +
      '<div class="kartu" data-tabel></div>';
    ctx.el.innerHTML = h;
    var saring = function () { var t = (q.q || '').toLowerCase(); return rows.filter(function (r) { return (!q.kategori || r.kategori === q.kategori) && (!q.status || r.status === q.status) && (!t || (r.nama + ' ' + r.kode + ' ' + r.dasar).toLowerCase().indexOf(t) >= 0); }); };
    var tabel = Tabel.pasang($('[data-tabel]', ctx.el), { id: 'inv_standar', rows: saring(), klik: function (r) { InvStandar.ubah(d, r); }, kolom: [
      { k: 'nama', l: 'Peralatan', f: function (r) { return '<span class="sel-utama">' + esc(r.nama) + (r.kritis ? ' <span class="lencana">kritis</span>' : '') + '</span><span class="sub">' + esc((d.kategori || {})[r.kategori] || r.kategori) + (r.dasar ? ' · ' + esc(r.dasar) : '') + '</span>'; } },
      { k: 'jumlah', l: 'Standar', kls: 'angka', nilai: function (r) { return r.jumlah == null ? -1 : r.jumlah; }, f: function (r) { return (r.jumlah == null ? '<span class="redup">–</span>' : '<b>' + angka(r.jumlah, 0) + '</b> ' + esc(r.satuan || '')) + '<span class="sub" title="' + esc(r.catatan_kapal || r.aturan || '') + '">' + esc(InvStandar.SUMBER[r.sumber] || r.sumber) + (r.kurang_data && r.kurang_data.length ? ': ' + esc(r.kurang_data.join(', ')) : '') + '</span>'; } },
      { k: 'tercatat', l: 'Tercatat', kls: 'angka', f: function (r) { return angka(r.tercatat, 0) + (r.belum_diperiksa ? '<span class="sub">' + r.belum_diperiksa + ' belum diperiksa</span>' : ''); } },
      { k: 'siap', l: 'Siap', kls: 'angka', f: function (r) { return angka(r.siap, 0) + (r.masalah.length ? '<span class="sub" style="color:var(--brick)">' + esc(r.masalah[0]) + '</span>' : ''); } },
      { k: 'status', l: 'Status', f: function (r) { var s = InvStandar.STATUS[r.status] || [r.status, 'p-abu']; return '<span class="pil ' + s[1] + '">' + s[0] + '</span>' + (r.temuan.length ? '<span class="sub">' + r.temuan.map(function (t) { return F2.temuanLink(t.id, t.klas); }).join(' ') + '</span>' : ''); } }
    ], kosong: Kosong.html('list-checks', 'Tidak ada data', 'Ubah filter.') });
    var ubahQ = function (p) { gantiQ(ctx, Object.assign({}, q, p)); q = ctx.q; tabel.set(saring()); };
    ctx.aksi.saring = function (el) { var p = {}; p[el.name] = el.value; ubahQ(p); };
    ctx.aksi.gantiKapal = function (el) { gantiQ(ctx, Object.assign({}, q, { kapal_id: el.value })); ctx.muatUlang(); };
    ctx.aksi.cari = debounce(function (el) { ubahQ({ q: el.value }); }, 160);
    ctx.aksi.tambah = function () { Inventaris.form({ kapal_id: d.kapal_id }); };
    ctx.aksi.terapkan = function (btn) {
      var belum = wajib.filter(function (r) { return !r.tercatat; });
      if (!belum.length) { Toast.info('Semua jenis peralatan wajib sudah tercatat di kapal ini.'); return; }
      Laci.konfirmasi({ judul: 'Buat daftar periksa dari standar?', pesan: belum.length + ' jenis peralatan wajib belum tercatat di ' + esc(d.nama_kapal) + '. Baris inventaris dibuat dengan jumlah sesuai standar dan kondisi <b>Belum diperiksa</b>, lalu lengkapi saat pemeriksaan di kapal.', ya: 'Buat ' + belum.length + ' baris' })
        .then(function (ok) { if (ok) F2.tulis(btn, 'inv.terapkanStandar', { kapal_id: d.kapal_id }, function (r) { return (r && r.dibuat != null ? r.dibuat : belum.length) + ' baris inventaris dibuat.'; }).catch(function () { }); });
    };
    ctx.aksi.ekspor = function (el) { Ekspor.menu(el, function () { var rs = saring(); return { judul: 'Standar Inventaris ' + d.nama_kapal, lanskap: true, nama: 'Standar_Inventaris_' + d.kapal_id, meta: [['Tanggal', tgl(hariIni(), true)], ['GT', v.gt], ['Penumpang', v.penumpang]],
      bagian: [{ judul: 'Standar vs tercatat', tabel: { kepala: ['Peralatan', 'Dasar', 'Standar', 'Sumber', 'Tercatat', 'Siap', 'Status'], baris: rs.map(function (r) { return [r.nama, r.dasar, r.jumlah == null ? '' : r.jumlah, InvStandar.SUMBER[r.sumber] || r.sumber, r.tercatat, r.siap, (InvStandar.STATUS[r.status] || [r.status])[0]]; }) } }] }; }, { modul: 'INVENTARIS' }); };
  },
  ubah: function (d, r) {
    var bisa = d.boleh.ubah;
    var rec = Laci.buka({ judul: r.nama, lebar: 'lebar', laci: true, atas: '<span class="redup kecil">' + esc(d.nama_kapal) + '</span>',
      isi: '<div class="dl mb"><div><dt>Standar berlaku</dt><dd>' + (r.jumlah == null ? '–' : angka(r.jumlah, 0) + ' ' + esc(r.satuan || '')) + '</dd></div><div><dt>Sumber</dt><dd>' + esc(InvStandar.SUMBER[r.sumber] || r.sumber) + '</dd></div>' +
        '<div><dt>Dasar</dt><dd>' + esc(r.dasar || r.regulasi || '–') + '</dd></div><div><dt>Aturan katalog</dt><dd><span class="mono kecil">' + esc(r.aturan || '–') + '</span></dd></div>' +
        '<div><dt>Tercatat</dt><dd>' + angka(r.tercatat, 0) + ' (' + angka(r.siap, 0) + ' siap)</dd></div></div>' +
        (r.catatan_kapal ? '<p class="redup kecil">Catatan: ' + esc(r.catatan_kapal) + '</p>' : '') +
        (bisa ? '<form novalidate>' + Form.html([
          { k: 'jumlah', l: 'Tetapkan standar khusus kapal ini', t: 'angka', atr: ' min="0"', def: r.sumber === 'KAPAL' ? r.jumlah : '', b: 'Kosongkan untuk kembali ke aturan katalog. Isi 0 bila peralatan ini tidak dipersyaratkan untuk kapal ini.' },
          { k: 'catatan', l: 'Dasar / catatan', t: 'panjang', def: r.sumber === 'KAPAL' ? r.catatan_kapal : '', p: 'mis. Record of Equipment SKKP No. …' }]) + '</form>' : ''),
      kaki: '<button class="tbl" data-aksi="tutup">Tutup</button>' + (d.boleh.tambah ? '<button class="tbl" data-aksi="tambahInv">' + ikon('plus') + 'Catat peralatan</button>' : '') + (bisa ? '<button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan standar</button>' : ''),
      aksi: {
        tambahInv: function () { rec.tutup(); Inventaris.form({ kapal_id: d.kapal_id }); },
        simpan: function (btn) { var x = Form.baca($('form', rec.el)); F2.tulis(btn, 'inv.standarSimpan', { kapal_id: d.kapal_id, kode_jenis: r.kode, jumlah: x.jumlah, catatan: x.catatan }, 'Standar tersimpan.', $('form', rec.el)).catch(function () { }); }
      } });
  }
};

/* ======================= Regulasi ======================= */
Router.daftar('regulasi', {
  judul: 'Regulasi', kerangka: 'tabel',
  muat: function () { return [['reg.list', {}]]; },
  render: function (ctx) {
    return Q('reg.list', {}).then(function (d) {
      if (ctx.basi()) return;
      var q = ctx.q, seg = q.seg || 'daftar', boleh = d.boleh.ubah;
      var LING = { NASIONAL: 'Pemerintah RI', INTERNASIONAL: 'IMO / Internasional', INTERNAL: 'Perusahaan' }, SB = { BERLAKU: 'p-laik', DIGANTI: 'p-syarat', DICABUT: 'p-tidak' };
      var h = '<div class="kepala-hal"><div><h1>Regulasi</h1><p>Daftar regulasi IMO, Pemerintah, dan Perusahaan yang menjadi dasar sertifikat, checklist inspeksi, dan standar inventaris. Catat perubahan, lihat dampaknya, lalu terapkan.</p></div><div class="baris bungkus">' +
        '<button class="tbl" data-aksi="ekspor">' + ikon('download') + 'Ekspor</button>' + (boleh ? '<button class="tbl tbl-utama" data-aksi="baru">' + ikon('plus') + 'Catat perubahan regulasi</button>' : '') + '</div></div>' +
        F2.segmen(ctx, seg, [['daftar', 'Daftar regulasi', 'book-open'], ['perubahan', 'Riwayat perubahan', 'history', d.draf ? d.draf + ' draf' : '']]);
      if (seg === 'perubahan') {
        ctx.el.innerHTML = h + '<div class="kartu" data-tabel></div>';
        Tabel.pasang($('[data-tabel]', ctx.el), { id: 'reg_ubah', rows: d.perubahan, klik: function (r) { Regulasi.detailPerubahan(r, d); }, kolom: [
          { k: 'dibuat_pada', l: 'Dicatat', f: function (r) { return '<span class="nowrap">' + tglJam(r.dibuat_pada) + '</span><span class="sub">' + esc(r.dibuat_oleh) + '</span>'; } },
          { k: 'kode_regulasi', l: 'Regulasi', f: function (r) { return '<span class="sel-utama">' + esc(r.kode_regulasi) + '</span><span class="sub">' + esc(r.judul || '') + '</span>'; } },
          { k: 'jenis_perubahan', l: 'Perubahan', f: function (r) { return esc(d.jenis[r.jenis_perubahan] || r.jenis_perubahan) + (r.menggantikan ? '<span class="sub">mengganti ' + esc(r.menggantikan) + '</span>' : ''); } },
          { k: 'lingkup', l: 'Sumber', f: function (r) { return esc(d.lingkup[r.lingkup] || r.lingkup); } },
          { k: 'tgl_berlaku', l: 'Berlaku', f: function (r) { return r.tgl_berlaku ? tgl(r.tgl_berlaku) : '–'; } },
          { k: 'status', l: 'Status', f: function (r) { return '<span class="pil ' + ({ DRAF: 'p-biru', DITERAPKAN: 'p-laik', DIBATALKAN: 'p-pudar' }[r.status] || 'p-abu') + '">' + esc({ DRAF: 'Draf', DITERAPKAN: 'Diterapkan', DIBATALKAN: 'Dibatalkan' }[r.status] || r.status) + '</span>'; } }
        ], kosong: Kosong.html('history', 'Belum ada perubahan', 'Catat amandemen IMO, peraturan pemerintah baru, atau kebijakan perusahaan dari tombol di kanan atas.') });
        ctx.aksi.baru = function () { Regulasi.form(d); };
        ctx.aksi.ekspor = function (el) { Ekspor.menu(el, function () { return { judul: 'Riwayat Perubahan Regulasi', nama: 'Perubahan_Regulasi_' + hariIni(), bagian: [{ judul: 'Perubahan', tabel: { kepala: ['Tanggal', 'Kode', 'Judul', 'Perubahan', 'Sumber', 'Berlaku', 'Status'], baris: d.perubahan.map(function (r) { return [String(r.dibuat_pada).slice(0, 10), r.kode_regulasi, r.judul, r.jenis_perubahan, r.lingkup, r.tgl_berlaku, r.status]; }) } }] }; }); };
        return;
      }
      h += '<div class="kartu filter-bar mb">' + pilihFilter('lingkup', 'Sumber', Object.keys(LING).map(function (k) { return [k, LING[k]]; }), q.lingkup) +
        pilihFilter('status', 'Status', [['BERLAKU', 'Berlaku'], ['DIGANTI', 'Diganti'], ['DICABUT', 'Dicabut']], q.status) + cariFilter(q.q, 'Cari kode / nomor / judul') + '</div><div class="kartu" data-tabel></div>';
      ctx.el.innerHTML = h;
      var saring = function () { var t = (q.q || '').toLowerCase(); return d.rows.filter(function (r) { return (!q.lingkup || r.lingkup === q.lingkup) && (!q.status || r.status_berlaku === q.status) && (!t || (r.kode_regulasi + ' ' + r.nomor + ' ' + r.judul).toLowerCase().indexOf(t) >= 0); }); };
      var tabel = Tabel.pasang($('[data-tabel]', ctx.el), { id: 'reg', rows: saring(), klik: function (r) { Regulasi.detail(r, d); }, kolom: [
        { k: 'kode_regulasi', l: 'Regulasi', f: function (r) { return '<span class="sel-utama">' + esc(r.nomor || r.kode_regulasi) + '</span><span class="sub">' + esc(r.kode_regulasi) + ' · ' + esc(r.judul) + '</span>'; } },
        { k: 'lingkup', l: 'Sumber', f: function (r) { return esc(LING[r.lingkup] || r.lingkup); } },
        { k: 'rujukan', l: 'Dirujuk', kls: 'angka', f: function (r) { return r.rujukan ? angka(r.rujukan, 0) + '×' : '<span class="redup">–</span>'; } },
        { k: 'status_berlaku', l: 'Status', f: function (r) { return '<span class="pil ' + (SB[r.status_berlaku] || 'p-abu') + '">' + esc({ BERLAKU: 'Berlaku', DIGANTI: 'Diganti', DICABUT: 'Dicabut' }[r.status_berlaku] || r.status_berlaku) + '</span>' + (r.diganti_oleh ? '<span class="sub">→ ' + esc(r.diganti_oleh) + '</span>' : '') + (r.status_verifikasi === 'PERLU_CEK' ? '<span class="sub">perlu dicek</span>' : ''); } }
      ] });
      var ubahQ = function (p) { gantiQ(ctx, Object.assign({}, q, p)); q = ctx.q; tabel.set(saring()); };
      ctx.aksi.saring = function (el) { var p = {}; p[el.name] = el.value; ubahQ(p); };
      ctx.aksi.cari = debounce(function (el) { ubahQ({ q: el.value }); }, 160);
      ctx.aksi.baru = function () { Regulasi.form(d); };
      ctx.aksi.ekspor = function (el) { Ekspor.menu(el, function () { var rs = saring(); return { judul: 'Daftar Regulasi', lanskap: true, nama: 'Regulasi_' + hariIni(), bagian: [{ judul: 'Regulasi', tabel: { kepala: ['Kode', 'Nomor', 'Judul', 'Sumber', 'Status', 'Dirujuk'], baris: rs.map(function (r) { return [r.kode_regulasi, r.nomor, r.judul, LING[r.lingkup] || r.lingkup, r.status_berlaku, r.rujukan]; }) } }] }; }); };
    });
  }
});

var Regulasi = {
  dampakHtml: function (dm) {
    if (!dm.total) return '<p class="redup kecil">Belum dirujuk katalog, checklist, inventaris, maupun temuan terbuka.</p>';
    return dm.tempat.map(function (t) {
      return '<details class="kartu kartu-isi mb-s"><summary><b>' + esc(t.label) + '</b> · ' + t.jumlah + ' rujukan' + (t.jumlah_teks ? ' <span class="redup kecil">(' + t.jumlah_teks + ' hanya disebut di teks, perlu disunting manual)</span>' : '') + '</summary><ul class="kecil" style="margin:8px 0 0;padding-left:18px">' +
        t.contoh.map(function (c) { return '<li>' + esc(c.nama || c.k) + ' <span class="redup">(' + esc(c.k) + ')</span></li>'; }).join('') + (t.jumlah > t.contoh.length ? '<li>… ' + (t.jumlah - t.contoh.length) + ' lainnya</li>' : '') + '</ul></details>';
    }).join('');
  },
  detail: function (r, d) {
    var rec = Laci.buka({ judul: r.nomor || r.kode_regulasi, lebar: 'lebar', laci: true, atas: '<span class="redup kecil">' + esc(r.kode_regulasi) + '</span>',
      isi: '<p style="font-size:16px;margin-top:0">' + esc(r.judul) + '</p><div class="dl mb"><div><dt>Sumber</dt><dd>' + esc(r.lingkup) + '</dd></div><div><dt>Status</dt><dd>' + esc(r.status_berlaku) + (r.diganti_oleh ? ' → ' + esc(r.diganti_oleh) : '') + '</dd></div>' +
        '<div><dt>Berlaku</dt><dd>' + (r.tgl_berlaku ? tgl(r.tgl_berlaku) : '–') + '</dd></div><div><dt>Menggantikan</dt><dd>' + esc(r.menggantikan || '–') + '</dd></div><div><dt>Pilar</dt><dd>' + esc(r.pilar || '–') + '</dd></div><div><dt>Diperbarui</dt><dd>' + (r.diperbarui_pada ? tglJam(r.diperbarui_pada) : '–') + '</dd></div></div>' +
        (r.ringkasan_relevansi ? '<div class="fld mb"><label>Relevansi</label><div style="white-space:pre-wrap">' + esc(r.ringkasan_relevansi) + '</div></div>' : '') +
        (r.sumber && /^https?:/.test(r.sumber) ? '<p><a href="' + esc(r.sumber) + '" target="_blank" rel="noopener">' + ikon('external-link', 'ik-s') + ' Sumber resmi</a></p>' : '') +
        '<h3 class="serif mt">Dipakai di</h3><div data-dampak>' + Kerangka.html('tabel') + '</div>',
      kaki: '<span class="isi-flex"></span>' + (d.boleh.ubah && r.status_berlaku === 'BERLAKU' ? '<button class="tbl" data-aksi="cabut">' + ikon('circle-x') + 'Cabut</button><button class="tbl" data-aksi="ganti">' + ikon('arrow-left-right') + 'Ganti dengan regulasi baru</button><button class="tbl tbl-utama" data-aksi="amandemen">' + ikon('pencil') + 'Amandemen</button>' : '<button class="tbl" data-aksi="tutup">Tutup</button>'),
      aksi: {
        amandemen: function () { rec.tutup(); Regulasi.form(d, { jenis_perubahan: 'AMANDEMEN', kode_regulasi: r.kode_regulasi, judul: r.judul, nomor: r.nomor, lingkup: Regulasi.lingkupUI(r.lingkup) }); },
        ganti: function () { rec.tutup(); Regulasi.form(d, { jenis_perubahan: 'PENGGANTIAN', menggantikan: r.kode_regulasi, lingkup: Regulasi.lingkupUI(r.lingkup) }); },
        cabut: function () { rec.tutup(); Regulasi.form(d, { jenis_perubahan: 'PENCABUTAN', kode_regulasi: r.kode_regulasi, judul: r.judul, lingkup: Regulasi.lingkupUI(r.lingkup) }); }
      } });
    Q('reg.dampak', { kode: r.kode_regulasi }).then(function (dm) { var el = $('[data-dampak]', rec.el); if (el) el.innerHTML = Regulasi.dampakHtml(dm); }).catch(function () { });
  },
  lingkupUI: function (l) { return { NASIONAL: 'PEMERINTAH', INTERNASIONAL: 'IMO', INTERNAL: 'PERUSAHAAN' }[l] || l; },
  form: function (d, awal, id) {
    awal = awal || { jenis_perubahan: 'BARU', lingkup: 'PEMERINTAH' };
    var opsiReg = d.rows.filter(function (r) { return r.status_berlaku === 'BERLAKU'; }).map(function (r) { return [r.kode_regulasi, r.kode_regulasi + ' · ' + (r.nomor || r.judul)]; });
    var rec = Laci.buka({ judul: id ? 'Ubah draf perubahan' : 'Catat perubahan regulasi', lebar: 'lebar', laci: true,
      isi: '<div class="kotak kotak-info mb">' + ikon('info') + '<div>Perubahan disimpan sebagai <b>draf</b> lebih dulu beserta daftar tempat yang terdampak. Daftar regulasi baru berubah setelah Anda menekan <b>Terapkan</b>.</div></div><form novalidate>' + Form.html([
        { k: 'lingkup', l: 'Sumber regulasi', t: 'pilih', w: 1, kosong: false, o: [['IMO', 'IMO / Internasional'], ['PEMERINTAH', 'Pemerintah RI'], ['PERUSAHAAN', 'Perusahaan']] },
        { k: 'jenis_perubahan', l: 'Jenis perubahan', t: 'pilih', w: 1, kosong: false, o: Object.keys(d.jenis).map(function (k) { return [k, d.jenis[k]]; }), atr: ' data-ubah="jenisReg"' },
        { k: 'menggantikan', l: 'Regulasi lama yang digantikan', t: 'pilih', o: opsiReg, penuh: 1 },
        { k: 'kode_regulasi', l: 'Kode regulasi', t: 'kode', w: 1, p: 'mis. ID-PM-15-2026, IMO-MSC-550-108, PRS-SK-12-2026', b: 'Awalan: ID- (Pemerintah), IMO-/ILO-/INT- (internasional), PRS- (perusahaan).' },
        { k: 'nomor', l: 'Nomor', p: 'mis. PM 15 Tahun 2026 / MSC.550(108)' },
        { k: 'judul', l: 'Judul', penuh: 1 },
        { k: 'tgl_terbit', l: 'Tanggal terbit', t: 'tanggal' }, { k: 'tgl_berlaku', l: 'Tanggal berlaku', t: 'tanggal' },
        { k: 'ringkasan', l: 'Ringkasan perubahan & dampak ke operasi kapal', t: 'panjang' },
        { k: 'berkas_id', l: 'Dokumen regulasi (PDF)', t: 'berkas', modul: 'REGULASI' },
        { k: 'catatan', l: 'Catatan', t: 'panjang' }], awal) + '</form><div data-dampak class="mt"></div>',
      kaki: '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl" data-aksi="simpan">' + ikon('save') + 'Simpan draf</button>' + '<button class="tbl tbl-utama" data-aksi="simpanTerapkan">' + ikon('circle-check') + 'Simpan & terapkan</button>',
      aksi: {
        jenisReg: function () { atur(); },
        simpan: function (btn) { kirim(btn, false); },
        simpanTerapkan: function (btn) { kirim(btn, true); }
      } });
    Berkas.pasang(rec.el);
    var atur = function () {
      var j = $('[name=jenis_perubahan]', rec.el).value;
      $('[data-fld=menggantikan]', rec.el).style.display = j === 'PENGGANTIAN' ? '' : 'none';
      $('[data-fld=judul] label', rec.el).innerHTML = 'Judul' + (j === 'PENCABUTAN' ? '' : ' <span class="wajib">*</span>');
      var acuan = j === 'PENGGANTIAN' ? $('[name=menggantikan]', rec.el).value : (j === 'BARU' ? '' : $('[name=kode_regulasi]', rec.el).value);
      var el = $('[data-dampak]', rec.el);
      if (!acuan) { el.innerHTML = ''; return; }
      Q('reg.dampak', { kode: acuan }).then(function (dm) { el.innerHTML = '<h3 class="serif">Terdampak (' + dm.total + ')</h3>' + (j === 'PENGGANTIAN' ? '<p class="redup kecil" style="margin-top:-4px">Saat diterapkan, rujukan berkode di katalog & checklist dialihkan ke kode baru. Temuan lama tidak diubah.</p>' : '') + Regulasi.dampakHtml(dm); }).catch(function () { });
    };
    $('[name=menggantikan]', rec.el).addEventListener('change', atur);
    atur();
    var kirim = function (btn, terapkan) {
      var f = $('form', rec.el); if (!Form.cekWajib(f)) return; var x = Form.baca(f);
      sibuk(btn, T('reg.perubahanSimpan', { data: Object.assign({ perubahan_id: id || '' }, x) }, { sesudah: [] }).then(function (r) {
        return terapkan ? T('reg.terapkan', { id: r.id }).then(function (h) { return { id: r.id, h: h }; }) : { id: r.id };
      })).then(function (r) {
        Laci.tutupSemua(); Data.hapusSemua(); segarkanHalaman();
        Toast.ok(terapkan ? 'Perubahan regulasi diterapkan' + (r.h && r.h.alih ? '; ' + r.h.alih + ' rujukan dialihkan ke ' + r.h.kode : '') + '.' : 'Draf perubahan ' + r.id + ' tersimpan.');
      }).catch(function (er) { if (!Form.galat(f, er)) Toast.galat(er); });
    };
  },
  detailPerubahan: function (r, d) {
    var dm = {}; try { dm = JSON.parse(r.dampak || '{}'); } catch (e) { }
    var draf = r.status === 'DRAF' && d.boleh.ubah;
    var rec = Laci.buka({ judul: r.kode_regulasi, lebar: 'lebar', laci: true, atas: '<span class="redup kecil">' + esc(r.perubahan_id) + '</span>',
      isi: '<p style="font-size:16px;margin-top:0">' + esc(r.judul || '') + '</p><div class="dl mb"><div><dt>Perubahan</dt><dd>' + esc(d.jenis[r.jenis_perubahan] || r.jenis_perubahan) + '</dd></div><div><dt>Sumber</dt><dd>' + esc(d.lingkup[r.lingkup] || r.lingkup) + '</dd></div>' +
        '<div><dt>Nomor</dt><dd>' + esc(r.nomor || '–') + '</dd></div><div><dt>Menggantikan</dt><dd>' + esc(r.menggantikan || '–') + '</dd></div><div><dt>Terbit</dt><dd>' + (r.tgl_terbit ? tgl(r.tgl_terbit) : '–') + '</dd></div><div><dt>Berlaku</dt><dd>' + (r.tgl_berlaku ? tgl(r.tgl_berlaku) : '–') + '</dd></div>' +
        '<div><dt>Dicatat</dt><dd>' + esc(r.dibuat_oleh) + ', ' + tglJam(r.dibuat_pada) + '</dd></div><div><dt>Diterapkan</dt><dd>' + (r.diterapkan_pada ? esc(r.diterapkan_oleh) + ', ' + tglJam(r.diterapkan_pada) : '–') + '</dd></div></div>' +
        (r.ringkasan ? '<div class="fld mb"><label>Ringkasan</label><div style="white-space:pre-wrap">' + esc(r.ringkasan) + '</div></div>' : '') +
        (r.berkas_id ? '<p>' + Berkas.chip(r.berkas_id, 'Dokumen regulasi') + '</p>' : '') +
        '<div class="kotak kotak-info">' + ikon('list-checks') + '<div>Saat dicatat terdampak: <b>' + (dm.total || 0) + '</b> rujukan' + ((dm.tempat || []).length ? ' (' + dm.tempat.map(function (t) { return esc(t.label) + ' ' + t.jumlah; }).join(', ') + ')' : '') + '.</div></div>' +
        (r.catatan ? '<p class="redup kecil">' + esc(r.catatan) + '</p>' : ''),
      kaki: draf ? '<button class="tbl tbl-hantu" data-aksi="batal" style="margin-right:auto;color:var(--brick)">' + ikon('circle-x') + 'Batalkan draf</button><button class="tbl" data-aksi="ubah">' + ikon('pencil') + 'Ubah</button><button class="tbl tbl-utama" data-aksi="terapkan">' + ikon('circle-check') + 'Terapkan</button>' : '<button class="tbl" data-aksi="tutup">Tutup</button>',
      aksi: {
        ubah: function () { rec.tutup(); Regulasi.form(d, r, r.perubahan_id); },
        terapkan: function (btn) {
          Laci.konfirmasi({ judul: 'Terapkan perubahan ' + esc(r.kode_regulasi) + '?', pesan: 'Daftar regulasi diperbarui' + (r.jenis_perubahan === 'PENGGANTIAN' ? ', ' + esc(r.menggantikan) + ' ditandai Diganti dan rujukannya dialihkan' : r.jenis_perubahan === 'PENCABUTAN' ? ' dan regulasi ditandai Dicabut' : '') + '. Pengguna mendapat notifikasi.', ya: 'Terapkan' })
            .then(function (ok) { if (ok) sibuk(btn, T('reg.terapkan', { id: r.perubahan_id })).then(function (h) { Laci.tutupSemua(); Data.hapusSemua(); segarkanHalaman(); Toast.ok('Diterapkan' + (h.alih ? '; ' + h.alih + ' rujukan dialihkan.' : '.')); }).catch(Toast.galat.bind(Toast)); });
        },
        batal: function () { Laci.konfirmasi({ judul: 'Batalkan draf?', alasan: true, bahaya: true, ya: 'Batalkan' }).then(function (a) { if (a) T('reg.perubahanBatal', { id: r.perubahan_id, alasan: a === true ? '' : a }).then(function () { Laci.tutupSemua(); segarkanHalaman(); Toast.ok('Draf dibatalkan.'); }).catch(Toast.galat.bind(Toast)); }); }
      } });
    Berkas.pasang(rec.el);
  }
};

/* ======================= Hak akses khusus per akun ======================= */
var HakKhusus = {
  buka: function (u) {
    Q('pengguna.hakKhusus', { user_id: u.user_id }, { paksa: true }).then(function (d) {
      var k = d.khusus || { modul: {}, menu_sembunyi: [] }, nilai = {};
      d.modul.forEach(function (m) { nilai[m] = {}; d.izin.forEach(function (i) { var x = (k.modul[m] || {})[i]; nilai[m][i] = x === true ? 'Y' : x === false ? 'N' : ''; }); });
      var LBL_MENU = {}; MENU_DEF.forEach(function (m) { LBL_MENU[m.id] = m.l; });
      var dasar = function (m, i) { return !!((d.dasar[m] || {})[i]); };
      var sel = function (m, i) {
        var v = nilai[m][i], db = dasar(m, i);
        return '<select class="in in-kecil" data-hk="' + m + '|' + i + '" style="min-width:86px' + (v ? ';font-weight:700;color:' + (v === 'Y' ? 'var(--laik)' : 'var(--brick)') : '') + '">' +
          '<option value="">Ikut peran (' + (db ? '✓' : '–') + ')</option><option value="Y"' + (v === 'Y' ? ' selected' : '') + '>Izinkan</option><option value="N"' + (v === 'N' ? ' selected' : '') + '>Tolak</option></select>';
      };
      var rec = Laci.buka({ judul: 'Akses khusus: ' + d.nama, lebar: 'sangat-lebar', laci: true, atas: '<span class="redup kecil">' + esc(d.peran) + '</span>',
        isi: '<div class="kotak kotak-info mb">' + ikon('shield-check') + '<div>Akses akun ini mengikuti hak peran <b>' + esc(d.peran) + '</b>. Atur pengecualian per modul di bawah: <b>Tolak</b> menutup fitur walaupun peran mengizinkan, <b>Izinkan</b> membuka fitur tambahan. Menolak "Lihat" menutup seluruh modul dan menunya. Berlaku saat pengguna memuat ulang aplikasi.</div></div>' +
          '<div class="tabel-wadah mb"><table class="tb tb-padat"><thead><tr><th>Modul</th>' + d.izin.map(function (i) { return '<th class="tengah">' + esc(IZIN_LABEL[i] || i) + '</th>'; }).join('') + '</tr></thead><tbody>' +
          d.modul.map(function (m) { return '<tr><td><b>' + esc(MODUL_LABEL[m] || m) + '</b></td>' + d.izin.map(function (i) { return '<td class="tengah">' + sel(m, i) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>' +
          '<h3 class="serif">Sembunyikan menu</h3><p class="redup kecil" style="margin-top:-4px">Menu yang dicentang tidak tampil untuk akun ini (fitur di menu lain tetap mengikuti hak di atas).</p><div class="grid g3">' +
          d.menu.map(function (m) { return '<label class="cek"><input type="checkbox" data-hm="' + esc(m.id) + '"' + (k.menu_sembunyi.indexOf(m.id) >= 0 ? ' checked' : '') + '> ' + esc(LBL_MENU[m.id] || m.id) + '</label>'; }).join('') + '</div>',
        kaki: '<button class="tbl tbl-hantu" data-aksi="reset" style="margin-right:auto">' + ikon('rotate-ccw') + 'Kembalikan ke hak peran</button><button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>',
        aksi: {
          reset: function () { $$('[data-hk]', rec.el).forEach(function (s) { s.value = ''; s.style.fontWeight = ''; s.style.color = ''; }); $$('[data-hm]', rec.el).forEach(function (c) { c.checked = false; }); },
          simpan: function (btn) {
            var o = { modul: {}, menu_sembunyi: [] };
            $$('[data-hk]', rec.el).forEach(function (s) { if (!s.value) return; var p = s.getAttribute('data-hk').split('|'); (o.modul[p[0]] = o.modul[p[0]] || {})[p[1]] = s.value === 'Y'; });
            $$('[data-hm]:checked', rec.el).forEach(function (c) { o.menu_sembunyi.push(c.getAttribute('data-hm')); });
            sibuk(btn, T('pengguna.hakKhususSimpan', { user_id: u.user_id, khusus: o })).then(function (r) { rec.tutup(); segarkanHalaman(); Toast.ok(r.aktif ? 'Akses khusus tersimpan.' : 'Akun kembali mengikuti hak peran.'); }).catch(Toast.galat.bind(Toast));
          }
        } });
      rec.el.addEventListener('change', function (e) {
        var s = e.target.closest('[data-hk]'); if (!s) return;
        var p = s.getAttribute('data-hk').split('|');
        if (p[1] === 'lihat' && s.value === 'N') d.izin.forEach(function (i) { var x = rec.el.querySelector('[data-hk="' + p[0] + '|' + i + '"]'); if (x) x.value = 'N'; });
        if (p[1] !== 'lihat' && s.value === 'Y' && !dasar(p[0], 'lihat')) { var l = rec.el.querySelector('[data-hk="' + p[0] + '|lihat"]'); if (l) l.value = 'Y'; }
        $$('[data-hk]', rec.el).forEach(function (x) { x.style.fontWeight = x.value ? '700' : ''; x.style.color = x.value === 'Y' ? 'var(--laik)' : x.value === 'N' ? 'var(--brick)' : ''; });
      });
    }).catch(Toast.galat.bind(Toast));
  }
};

/* ======================= Pengaturan: dokumen kru wajib ======================= */
Hal.pengaturan._dokkru = function (ctx, kepala) {
  return Q('kru.wajibMatriks', {}).then(function (d) {
    if (ctx.basi()) return;
    var boleh = d.boleh, st = ctx.st, kat = d.katalog.filter(function (k) { return d.tetap.indexOf(k.kode) < 0; });
    if (!st.wj || st.wjSumber !== d) { st.wj = {}; st.wjSumber = d; d.jabatan.forEach(function (j) { st.wj[j.kode] = (d.wajib[j.kode] || []).slice(); }); st.kotor = false; }
    var grup = kelompokkan(kat, 'kategori');
    ctx.el.innerHTML = kepala +
      '<div class="kotak kotak-info mb">' + ikon('book-user') + '<div><b>Selalu wajib untuk semua kru:</b> ' + d.tetap.map(function (k) { var x = d.katalog.filter(function (y) { return y.kode === k; })[0]; return '<span class="lencana">' + esc(x ? x.nama : k) + '</span>'; }).join(' ') +
        '<br>Sertifikat lain diatur per jabatan di bawah: centang = <b>wajib</b> (dihitung di kepatuhan kru dan pengingat kedaluwarsa), kosong = <b>tidak wajib</b> (tetap bisa dicatat). ORU dan GMDSS adalah sertifikat terpisah.' +
        (d.diubah ? ' <span class="redup">Saat ini memakai pengaturan tersimpan. Tekan "Kembali ke bawaan" untuk memakai aturan bawaan v2.3 (STCW).</span>' : ' <span class="redup">Saat ini memakai aturan bawaan v2.3 (STCW).</span>') +
        '<br><span class="kecil">Aturan bawaan: BST, PSCRB, AFF & MCU semua kru (PSCRB & AFF untuk rating = aturan perusahaan; STCW II/1, III/1 hanya mewajibkan untuk perwira); MFA, COC & COE perwira; RFPNW/RFPEW rating jaga, dianggap terpenuhi oleh Able Seafarer Deck/Engine (STCW II/5, III/5); ASE hanya bila diminta Safe Manning. COP yang diperbarui tiap 5 tahun hanya BST, PSCRB, AFF; MCU maks. 2 tahun; COC/GMDSS di-endorse ulang tiap 5 tahun.</span></div></div>' +
      '<section class="kartu"><div class="kartu-isi"><div class="tabel-wadah"><table class="tb tb-padat matriks"><thead><tr><th>Sertifikat</th>' + d.jabatan.map(function (j) { return '<th class="tengah" title="' + esc(j.nama) + '">' + esc(j.kode) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      Object.keys(grup).sort().map(function (g) {
        return '<tr class="grup-baris"><td colspan="' + (d.jabatan.length + 1) + '">' + esc(g) + '</td></tr>' + grup[g].map(function (k) {
          return '<tr><td><span class="potong" style="display:inline-block;max-width:280px" title="' + esc(k.nama) + '">' + esc(k.nama) + '</span> <span class="redup kecil">' + esc(k.kode) + '</span></td>' +
            d.jabatan.map(function (j) { return '<td class="tengah"><input type="checkbox" data-wj="' + esc(j.kode) + '|' + esc(k.kode) + '"' + (st.wj[j.kode].indexOf(k.kode) >= 0 ? ' checked' : '') + (boleh ? '' : ' disabled') + '></td>'; }).join('') + '</tr>';
        }).join('');
      }).join('') + '</tbody></table></div></div></section>' +
      (boleh ? '<div class="baris mt" style="justify-content:flex-end"><span class="redup kecil" data-kotor>' + (st.kotor ? 'Ada perubahan belum disimpan.' : '') + '</span>' +
        (d.diubah ? '<button class="tbl tbl-hantu" data-aksi="bawaan">' + ikon('rotate-ccw') + 'Kembali ke bawaan</button>' : '') + '<button class="tbl tbl-utama" data-aksi="simpanWj">' + ikon('save') + 'Simpan</button></div>' : '');
    ctx.el.addEventListener('change', function (e) {
      var c = e.target.closest('[data-wj]'); if (!c) return;
      var p = c.getAttribute('data-wj').split('|'), a = st.wj[p[0]], i = a.indexOf(p[1]);
      if (c.checked && i < 0) a.push(p[1]); if (!c.checked && i >= 0) a.splice(i, 1);
      st.kotor = true; ctx.tahan = true; var kt = $('[data-kotor]', ctx.el); if (kt) kt.textContent = 'Ada perubahan belum disimpan.';
    });
    ctx.aksi.simpanWj = function (btn) { sibuk(btn, T('kru.wajibSimpan', { wajib: st.wj })).then(function () { st.wj = null; st.kotor = false; ctx.tahan = false; Data.hapusSemua(); segarkanHalaman(); Toast.ok('Dokumen wajib per jabatan tersimpan.'); }).catch(Toast.galat.bind(Toast)); };
    ctx.aksi.bawaan = function (btn) { Laci.konfirmasi({ judul: 'Kembali ke aturan bawaan?', pesan: 'Pengaturan per jabatan dihapus; dokumen wajib kembali mengikuti aturan bawaan v2.3 (STCW).', ya: 'Kembalikan' }).then(function (ok) { if (ok) sibuk(btn, T('kru.wajibSimpan', { bawaan: true })).then(function () { st.wj = null; ctx.tahan = false; Data.hapusSemua(); segarkanHalaman(); Toast.ok('Kembali ke aturan bawaan.'); }).catch(Toast.galat.bind(Toast)); }); };
  });
};

/* ======================= Kapal: lintasan ganda ======================= */
var Lintasan = {
  html: function (f, v) {
    var a = []; try { a = v ? JSON.parse(v) : []; } catch (e) { a = []; }
    if (!a.length) a = [{ asal: '', tujuan: '', jarak_nm: '', utama: true }];
    return '<div class="fld penuh" data-fld="' + f.k + '"><label>' + esc(f.l || 'Lintasan') + '</label><div data-lintasan>' + '<input type="hidden" name="' + f.k + '" value="' + esc(JSON.stringify(a)) + '">' +
      '<div data-lt-baris>' + a.map(Lintasan.baris).join('') + '</div><button type="button" class="tbl tbl-kecil mt-s" data-lt-tambah>' + ikon('plus', 'ik-s') + 'Tambah lintasan</button></div>' +
      '<span class="bantu">Kapal dapat melayani beberapa lintasan. Lintasan utama dipakai di laporan dan kartu kapal.</span><span class="galat"></span></div>';
  },
  baris: function (x) {
    return '<div class="baris bungkus mt-s" data-lt>' + '<input class="in" data-lt-k="asal" placeholder="Pelabuhan asal" value="' + esc(x.asal || '') + '" style="flex:1;min-width:120px">' + ikon('arrow-left-right', 'ik-s') +
      '<input class="in" data-lt-k="tujuan" placeholder="Pelabuhan tujuan" value="' + esc(x.tujuan || '') + '" style="flex:1;min-width:120px">' +
      '<input class="in" data-lt-k="jarak_nm" type="number" step="any" min="0" placeholder="Jarak (NM)" value="' + esc(x.jarak_nm || '') + '" style="width:110px">' +
      '<label class="cek kecil"><input type="radio" data-lt-k="utama"' + (x.utama ? ' checked' : '') + '> Utama</label>' +
      '<button type="button" class="tbl tbl-hantu tbl-ikon" data-lt-hapus aria-label="Hapus lintasan">' + ikon('trash-2') + '</button></div>';
  },
  sinkron: function (w) {
    var a = $$('[data-lt]', w).map(function (b) { var o = {}; $$('[data-lt-k]', b).forEach(function (i) { o[i.getAttribute('data-lt-k')] = i.type === 'radio' ? i.checked : i.value.trim(); }); return o; })
      .filter(function (o) { return o.asal || o.tujuan; });
    if (a.length && !a.some(function (o) { return o.utama; })) a[0].utama = true;
    $('input[type=hidden]', w).value = JSON.stringify(a);
  }
};
document.addEventListener('input', function (e) { var w = e.target.closest && e.target.closest('[data-lintasan]'); if (w) Lintasan.sinkron(w); });
document.addEventListener('change', function (e) {
  var w = e.target.closest && e.target.closest('[data-lintasan]'); if (!w) return;
  if (e.target.type === 'radio') $$('[data-lt-k=utama]', w).forEach(function (r) { if (r !== e.target) r.checked = false; });
  Lintasan.sinkron(w);
});
document.addEventListener('click', function (e) {
  var w = e.target.closest && e.target.closest('[data-lintasan]'); if (!w) return;
  if (e.target.closest('[data-lt-tambah]')) { $('[data-lt-baris]', w).insertAdjacentHTML('beforeend', Lintasan.baris({})); Lintasan.sinkron(w); }
  var h = e.target.closest('[data-lt-hapus]'); if (h) { h.closest('[data-lt]').remove(); Lintasan.sinkron(w); }
});
(function () {
  var satu = Form.satu;
  Form.satu = function (f, v) { return f.t === 'lintasan' ? Lintasan.html(f, v) : satu.call(Form, f, v); };
  var fields = Master.fields;
  Master.fields = function (d, id) {
    var tipe = {}; d.meta.kolom.forEach(function (c) { tipe[c.k] = c.tipe; });
    return fields.call(Master, d, id).map(function (f) { if (tipe[f.k] === 'lintasan') { f.t = 'lintasan'; f.penuh = 1; } return f; });
  };
})();

/* ======================= Master → Impor: data dari dokumen kapal ======================= */
(function () {
  var asli = Master.impor;
  Master.impor = function (ctx) {
    asli(ctx);
    var bolehKapal = Sesi.boleh('KAPAL', 'tambah') || Sesi.boleh('MASTER', 'tambah'), bolehInv = Sesi.boleh('INVENTARIS', 'ubah'), st = ctx.st.imporDok = ctx.st.imporDok || {};
    var baris = [['kapal', 'kapal_spesifikasi.csv', 'Data kapal dari Spesifikasi Kapal & SKKP', 'Ukuran pokok, GT, call sign, IMO, tanda pendaftaran, daerah pelayaran, daya mesin, kapasitas penumpang (SKKP) 11 kapal. Nilai dari dokumen menggantikan isian lama yang berbeda.', bolehKapal],
      ['standar', 'inventaris_standar_skkp.csv', 'Standar inventaris per kapal dari SKKP (Form P)', 'Jumlah jaket penolong, pelampung, rakit, sekoci, peralatan radio & navigasi sesuai Record of Equipment tiap kapal.', bolehInv]];
    ctx.el.insertAdjacentHTML('beforeend', '<section class="kartu mt"><div class="kartu-kepala"><h3>' + ikon('ship') + 'Data dari dokumen kapal</h3><span class="redup kecil">Dibaca dari folder DOKUMEN KAPAL</span></div><div class="kartu-isi">' +
      '<div class="tabel-wadah m-polos"><table class="tb tb-padat kartu-m"><thead><tr><th>Data</th><th>Hasil</th><th></th></tr></thead><tbody>' +
      baris.map(function (b) { return '<tr><td data-l="Data"><span class="sel-utama">' + esc(b[2]) + '</span><span class="sub">' + esc(b[3]) + ' (' + esc(b[1]) + ')</span></td><td data-l="Hasil" data-dok="' + b[0] + '">' + (st[b[0]] || '<span class="redup">–</span>') + '</td><td>' +
        (b[4] ? '<div class="baris"><button class="tbl tbl-kecil" data-aksi="dokPindai" data-v="' + b[0] + '">' + ikon('search', 'ik-s') + 'Pindai</button><button class="tbl tbl-kecil tbl-utama" data-aksi="dokImpor" data-v="' + b[0] + '">' + ikon('cloud-upload', 'ik-s') + 'Impor</button></div>' : '<span class="redup kecil">Butuh izin</span>') + '</td></tr>'; }).join('') +
      '</tbody></table></div><p class="redup kecil">Impor kapal lebih dulu, lalu standar inventaris. Aman diulang.</p></div></section>');
    var jalan = function (v, dryRun, btn) {
      var b = baris.filter(function (x) { return x[0] === v; })[0], sel = $('[data-dok="' + v + '"]', ctx.el);
      ctx.tahan = true;
      sibuk(btn, fetch('./data/' + b[1], { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('Berkas data/' + b[1] + ' tidak ditemukan di situs.'); return r.text(); }).then(function (t) {
        var rows = Admin.csv(t);
        return v === 'kapal' ? Master.kirimPotongan('impor.data', { jenis: 'KAPAL_DETAIL', timpa: true }, rows, dryRun) : Master.kirimPotongan('inv.standarImpor', {}, rows, dryRun);
      })).then(function (r) {
        st[v] = Master.teksHasil(r, dryRun) + (r.galat.length ? '<span class="sub">' + esc(r.galat.slice(0, 3).join('; ')) + '</span>' : ''); sel.innerHTML = st[v]; ctx.tahan = false;
        if (!dryRun) { Data.hapusSemua(); Toast.ok(b[2] + ' diimpor.'); if (v === 'kapal') Q('auth.boot', {}, { paksa: true }).then(function (x) { Sesi.terapkanBoot(x); }).catch(function () { }); }
      }).catch(function (e) { ctx.tahan = false; sel.innerHTML = '<span style="color:var(--brick)">' + esc(e.message) + '</span>'; });
    };
    ctx.aksi.dokPindai = function (btn) { jalan(btn.getAttribute('data-v'), true, btn); };
    ctx.aksi.dokImpor = function (btn) { var v = btn.getAttribute('data-v'); Laci.konfirmasi({ judul: 'Impor ' + (v === 'kapal' ? 'data kapal' : 'standar inventaris') + ' dari dokumen?', pesan: v === 'kapal' ? 'Data kapal yang berbeda dengan dokumen resmi akan diperbarui. Lintasan, cabang, status operasi, dan foto tidak diubah.' : 'Standar per kapal untuk jenis peralatan di Form P akan diperbarui. Standar lain tetap.', ya: 'Impor' }).then(function (ok) { if (ok) jalan(v, false, btn); }); };
  };
})();
