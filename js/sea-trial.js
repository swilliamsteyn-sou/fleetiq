/* FLEETIQ v2.16 — Data Sea Trial di menu Docking.
 * Satu pelaksanaan sea trial = kop BA Uji Coba Kapal (TF-102.02.10) + data & kondisi mesin saat uji (TF-102.02.04)
 * + hasil uji fungsi item standar (Master Data → Item Sea Trial) + item tambahan. Hasil "Baik dengan catatan" / "Tidak memenuhi"
 * wajib diberi rekomendasi dan dapat langsung dicatat sebagai temuan (register temuan bersama, tidak ganda).
 * Pengisian boleh bertahap: tombol "Lanjutkan isi" membuka pelaksanaan yang sama. */
'use strict';
var SeaTrial = {
  UKUR: [['durasi', 'Lama uji', 'menit'], ['rpm_mesin', 'RPM mesin', 'rpm'], ['rpm_baling', 'RPM baling-baling', 'rpm'], ['kecepatan', 'Kecepatan', 'knot'],
    ['t_lo_masuk', 'Cooler LO masuk', '°C'], ['t_lo_keluar', 'Cooler LO keluar', '°C'], ['t_air_masuk', 'Air pendingin silinder masuk', '°C'], ['t_air_keluar', 'Air pendingin silinder keluar', '°C'],
    ['t_udara_bilas', 'Udara bilas', '°C'], ['p_lo', 'Tekanan minyak lumas', 'bar'], ['p_udara_bilas', 'Tekanan udara bilas', 'bar'], ['gb_suhu', 'Gearbox: suhu minyak', '°C'], ['gb_tekanan', 'Gearbox: tekanan minyak', 'bar']],
  PESERTA: [['surveyor_galangan', 'Surveyor Galangan'], ['nakhoda', 'Nakhoda'], ['kkm', 'Kepala Kamar Mesin'], ['owner_surveyor', "Owner's Surveyor"], ['surveyor_klas', 'Surveyor Klas'], ['marine_inspector', 'Marine Inspector']],
  HASIL_KLS: { BAIK: 'ok', CATATAN: 'catatan', GAGAL: 'gagal', NA: 'na' },
  labelBeban: function (b) { return b === 'MUNDUR' ? 'Mundur penuh' : 'Beban ' + b + '%'; },
  bolehStatus: function (s) { return ['TURUN_DOK', 'SEA_TRIAL', 'SERAH_TERIMA', 'PEMELIHARAAN'].indexOf(s) >= 0; },

  /** Kartu-kartu pelaksanaan di halaman detail docking. */
  daftarHtml: function (d) {
    var rows = d.sea_trial_data || [], ks = d.kesimpulan_st || {};
    if (!rows.length) return '';
    return '<div class="st-daftar">' + rows.map(function (p) {
      var r = p.ringkas || {}, kls = { BAIK: 'p-laik', BAIK_CATATAN: 'p-syarat', TIDAK_BAIK: 'p-tidak' }[p.kesimpulan] || 'p-pudar';
      var wp = r.wajib ? Math.round(r.wajib_tercatat / r.wajib * 100) : 100;
      return '<article class="st-kartu"><div class="baris-antara bungkus"><div><b>' + tgl(p.tanggal, true) + (p.jam_mulai ? ' · ' + esc(p.jam_mulai) + (p.jam_selesai ? '–' + esc(p.jam_selesai) : '') : '') + '</b>' +
          '<span class="sub">' + esc([p.nomor_ba, p.lokasi_perairan, p.pelaksanaan_id].filter(Boolean).join(' · ')) + '</span></div>' +
          '<span class="pil ' + kls + '">' + esc(ks[p.kesimpulan] || 'Kesimpulan belum diisi') + '</span></div>' +
        '<div class="st-angka"><span class="otc-c">Baik <b>' + (r.baik || 0) + '</b></span><span class="otc-p">Catatan <b>' + (r.catatan || 0) + '</b></span><span class="otc-o">Tidak memenuhi <b>' + (r.gagal || 0) + '</b></span><span class="redup">N/A <b>' + (r.na || 0) + '</b></span>' +
          (r.rek_terbuka ? '<span class="otc-o">' + ikon('triangle-alert', 'ik-s') + r.rek_terbuka + ' rekomendasi terbuka</span>' : '') + '</div>' +
        '<div class="baris-antara kecil redup"><span>Item wajib tercatat ' + (r.wajib_tercatat || 0) + '/' + (r.wajib || 0) + '</span><span class="mono">' + wp + '%</span></div><div class="bar ' + (wp === 100 ? 'b-laik' : '') + '"><i style="width:' + wp + '%"></i></div>' +
        '<div class="baris bungkus mt-s">' + (d.boleh.ubah && ['SELESAI', 'BATAL'].indexOf(d.docking.status) < 0 ? '<button class="tbl tbl-kecil" data-aksi="stLanjut" data-id="' + esc(p.pelaksanaan_id) + '">' + ikon('pencil', 'ik-s') + 'Lanjutkan isi</button>' : '') +
          '<button class="tbl tbl-kecil" data-aksi="stLaporan" data-id="' + esc(p.pelaksanaan_id) + '">' + ikon('printer', 'ik-s') + 'Laporan sea trial</button></div></article>';
    }).join('') + '</div>';
  },

  /** Buka formulir (baru bila id kosong). */
  form: function (dk, id) {
    var rec = Laci.buka({ judul: id ? 'Lanjutkan data sea trial' : 'Data sea trial', lebar: 'sangat-lebar', laci: true, atas: '<span class="redup kecil">' + esc(dk.docking_id + ' · ' + dk.nama_kapal) + '</span>',
      isi: Kerangka.html('form'), kaki: '<span></span>' });
    Q('st.form', { docking_id: dk.docking_id, id: id || '' }, { paksa: true }).then(function (d) { if (rec.el.isConnected) SeaTrial.gambarForm(rec, d); })
      .catch(function (er) { rec.setIsi(Kosong.html('circle-alert', 'Gagal memuat', esc(er.message))); });
    return rec;
  },

  fld: function (k, l, v, o) {
    o = o || {};
    var id = 'st_' + k + '_' + Math.random().toString(36).slice(2, 6);
    var inp = o.t === 'pilih' ? '<select id="' + id + '" name="' + k + '">' + (o.kosong === false ? '' : '<option value="">' + esc(o.kosong || '— Pilih —') + '</option>') + o.o.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (String(x[0]) === String(v || '') ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select>'
      : o.t === 'panjang' ? '<textarea id="' + id + '" name="' + k + '" placeholder="' + esc(o.p || '') + '">' + esc(v || '') + '</textarea>'
      : '<input id="' + id + '" name="' + k + '" type="' + (o.t || 'text') + '" value="' + esc(v == null ? '' : v) + '" placeholder="' + esc(o.p || '') + '"' + (o.angka ? ' inputmode="decimal"' : '') + (o.atr || '') + '>';
    return '<div class="fld' + (o.penuh ? ' penuh' : '') + '" data-fld="' + k + '"><label for="' + id + '">' + esc(l) + (o.w ? ' <span class="wajib">*</span>' : '') + '</label>' + inp + (o.b ? '<span class="bantu">' + o.b + '</span>' : '') + '<span class="galat"></span></div>';
  },

  gambarForm: function (rec, d) {
    var P = d.pelaksanaan || {}, L = d.lalu || {}, k = d.kapal, dk = d.docking, ro = !d.boleh.ubah;
    var mesin = P.mesin || L.mesin || { me: { jumlah_daya: k.daya_mesin || '' }, ae: {} };
    var peserta = P.peserta || L.peserta || {};
    var S = { ukur: P.pengukuran || { silinder: Number(L.silinder) || 6, sisi: L.sisi || 'GANDA', baris: [] }, hasil: {}, tambah: [], filter: 'semua' };
    var tercatat = {}; (d.hasil || []).forEach(function (h) { if (h.kode_item) tercatat[h.kode_item] = h; });
    var tambahanLama = (d.hasil || []).filter(function (h) { return !h.kode_item; });
    var FL = SeaTrial.fld;
    var kv = [['Nama kapal', k.nama_kapal], ['IMO / Call sign', [k.imo_number, k.call_sign].filter(Boolean).join(' / ') || '–'], ['GT', k.gt || '–'],
      ['LOA / LBP / B / H / T (m)', [k.loa_m, k.lbp_m, k.lebar_m, k.tinggi_d_m, k.sarat_m].map(function (x) { return x || '–'; }).join(' / ')], ['Daya penggerak', k.daya_mesin || '–'],
      ['Galangan', dk.galangan || k.galangan || '–'], ['Klas', k.badan_klas || '–']];
    var nav = [['a', 'Pelaksanaan'], ['b', 'Mesin & pengukuran'], ['c', 'Uji fungsi'], ['d', 'Kesimpulan']];
    rec.setIsi('<form novalidate class="st-form">' +
      '<nav class="st-nav" aria-label="Bagian formulir">' + nav.map(function (n) { return '<a href="#" data-aksi="stKe" data-b="' + n[0] + '">' + esc(n[1]) + (n[0] === 'c' ? ' <span class="lencana" data-hit-c></span>' : '') + '</a>'; }).join('') + '</nav>' +
      (ro ? '<div class="kotak kotak-info mb">' + ikon('lock') + '<div>Docking sudah ' + esc(LABEL.docking[dk.status] || dk.status) + ' atau Anda tidak memiliki izin ubah. Data hanya dapat dilihat.</div></div>' : '') +
      // A. Pelaksanaan
      '<section class="kartu mb" data-bagian="a"><div class="pita-sage"><h3>' + ikon('ship-wheel') + 'A. Data pelaksanaan <span class="redup kecil">BA Uji Coba Kapal · TF-102.02.10</span></h3></div><div class="kartu-isi">' +
        '<div class="dl st-kapal mb">' + kv.map(function (x) { return '<div><dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd></div>'; }).join('') + '</div>' +
        '<div class="form">' + FL('tanggal', 'Tanggal sea trial', P.tanggal || hariIni(), { t: 'date', w: 1, atr: ' max="' + hariIni() + '"' + (dk.tgl_turun_dok ? ' min="' + esc(dk.tgl_turun_dok) + '"' : '') }) +
          FL('nomor_ba', 'Nomor Berita Acara', P.nomor_ba, { p: 'mis. BA-01/ST/XII/2026' }) + FL('lokasi_perairan', 'Lokasi perairan', P.lokasi_perairan, { p: 'mis. Teluk Ambon' }) +
          FL('jam_mulai', 'Jam mulai', P.jam_mulai, { t: 'time' }) + FL('jam_selesai', 'Jam selesai', P.jam_selesai, { t: 'time' }) +
          FL('cuaca', 'Cuaca', P.cuaca, { p: 'mis. Cerah berawan' }) + FL('kondisi_laut', 'Kondisi laut', P.kondisi_laut, { p: 'mis. Tenang, ombak 0,5 m' }) + FL('angin', 'Angin', P.angin, { p: 'mis. Timur 10 knot' }) +
          FL('sarat_depan', 'Sarat depan (m)', P.sarat_depan, { angka: 1 }) + FL('sarat_tengah', 'Sarat tengah (m)', P.sarat_tengah, { angka: 1 }) + FL('sarat_belakang', 'Sarat belakang (m)', P.sarat_belakang, { angka: 1 }) +
          FL('kedalaman', 'Kedalaman perairan (m)', P.kedalaman, { angka: 1 }) + '</div></div></section>' +
      // B. Mesin & pengukuran
      '<section class="kartu mb" data-bagian="b"><div class="pita-sage"><h3>' + ikon('gauge') + 'B. Data mesin & kondisi saat uji <span class="redup kecil">TF-102.02.04</span></h3></div><div class="kartu-isi">' +
        (!P.mesin && L.mesin ? '<p class="redup kecil" style="margin-top:0">' + ikon('copy', 'ik-s') + ' Data mesin dan peserta diisi dari sea trial terakhir kapal ini (' + tgl(L.tanggal) + '). Periksa kembali.</p>' : '') +
        '<div class="grid g2 st-mesin">' + [['me', 'Mesin induk (Main Engine)'], ['ae', 'Mesin bantu (Aux. Engine)']].map(function (m) {
          var x = mesin[m[0]] || {};
          return '<div class="st-blok"><b>' + esc(m[1]) + '</b><div class="form">' + FL(m[0] + '.merk_type', 'Merk / type', x.merk_type) + FL(m[0] + '.jumlah_daya', 'Jumlah × daya (kW/HP)', x.jumlah_daya, { p: 'mis. 2 × 1.000 HP' }) +
            FL(m[0] + '.bore', 'Diameter silinder / bore (mm)', x.bore, { angka: 1 }) + FL(m[0] + '.stroke', 'Langkah piston / stroke (mm)', x.stroke, { angka: 1 }) + '</div></div>';
        }).join('') + '</div>' +
        '<div class="baris-antara bungkus mt mb-s"><h4 style="margin:0">Pengukuran mesin induk per beban</h4><div class="baris bungkus">' +
          '<div class="segmen" role="group" aria-label="Jumlah mesin induk"><button type="button" data-aksi="stSisi" data-v="GANDA">Kanan &amp; kiri</button><button type="button" data-aksi="stSisi" data-v="TUNGGAL">Satu mesin</button></div>' +
          '<label class="kecil baris" style="gap:6px">Jumlah silinder <input class="in in-kecil" type="number" min="1" max="16" data-silinder value="' + esc(S.ukur.silinder || 6) + '" style="width:70px"></label></div></div>' +
        '<p class="redup kecil" style="margin-top:0">Isi baris yang diuji saja; baris kosong tidak disimpan. Suhu dalam °C, tekanan dalam bar.</p>' +
        '<div data-ukur></div><div class="fld" data-fld="pengukuran"><span class="galat"></span></div></div></section>' +
      // C. Uji fungsi
      '<section class="kartu mb" data-bagian="c"><div class="pita-sage"><h3>' + ikon('list-checks') + 'C. Uji fungsi</h3></div><div class="kartu-isi">' +
        '<div class="baris bungkus mb st-saring" role="group" aria-label="Saring item">' + [['semua', 'Semua'], ['belum', 'Belum dicatat'], ['wajib', 'Wajib belum'], ['masalah', 'Bermasalah']].map(function (x) { return '<button type="button" class="chip" data-aksi="stSaring" data-v="' + x[0] + '">' + esc(x[1]) + ' <b data-hit-' + x[0] + '></b></button>'; }).join('') + '</div>' +
        '<div data-item></div>' +
        '<h4 class="mt">Item tambahan</h4><p class="redup kecil" style="margin-top:0">Uji di luar daftar standar (mis. permintaan galangan atau Klas). Daftar standar dapat diubah di Master Data → Item Sea Trial.</p>' +
        (tambahanLama.length ? '<div class="kolom mb-s">' + tambahanLama.map(function (h) { return '<div class="st-item tercatat"><div class="baris-antara bungkus"><b>' + esc(h.item_uji) + '</b>' + pil('hasil_st', h.hasil) + '</div><span class="sub">' + esc([h.nilai ? h.nilai + ' ' + (h.satuan || '') : '', h.catatan, h.rekomendasi ? 'Rekomendasi: ' + h.rekomendasi : ''].filter(Boolean).join(' · ')) + '</span></div>'; }).join('') + '</div>' : '') +
        '<div data-tambah></div>' + (ro ? '' : '<button type="button" class="tbl tbl-kecil" data-aksi="stTambah">' + ikon('plus', 'ik-s') + 'Tambah item</button>') +
        '<div class="fld" data-fld="item"><span class="galat"></span></div></div></section>' +
      // D. Kesimpulan
      '<section class="kartu mb" data-bagian="d"><div class="pita-sage"><h3>' + ikon('notebook-pen') + 'D. Kesimpulan & penanda tangan</h3></div><div class="kartu-isi"><div class="form">' +
        FL('kesimpulan', 'Kesimpulan hasil uji coba', P.kesimpulan, { t: 'pilih', o: Object.keys(d.kesimpulan).map(function (x) { return [x, d.kesimpulan[x]]; }), b: '<span data-saran></span>' }) +
        FL('catatan', 'Catatan penting (permasalahan kondisi & permesinan)', P.catatan, { t: 'panjang', penuh: 1 }) +
        SeaTrial.PESERTA.map(function (x) { return FL('ps.' + x[0], x[1], peserta[x[0]]); }).join('') +
        Form.satu({ k: 'berkas_id', l: 'Scan BA / laporan bertanda tangan (opsional)', t: 'berkas', modul: 'SEA_TRIAL', kapal: dk.kapal_id }, P.berkas_id || '') + '</div></div></section>' +
      '</form>');
    if (ro) $$('input,select,textarea', rec.el).forEach(function (x) { x.disabled = true; });
    rec.kaki.innerHTML = '<span class="redup kecil" data-status-st></span><span class="isi-flex"></span><button class="tbl" data-aksi="tutup">' + (ro ? 'Tutup' : 'Batal') + '</button>' + (ro ? '' : '<button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan data sea trial</button>');
    var form = $('form', rec.el);

    /* ---------- B. pengukuran ---------- */
    var bacaUkur = function () {
      var u = { silinder: Math.max(1, Math.min(16, Number($('[data-silinder]', rec.el).value) || 6)), sisi: S.ukur.sisi, baris: [] };
      $$('[data-ukur-baris]', rec.el).forEach(function (el) {
        var b = { beban: el.getAttribute('data-beban'), sisi: el.getAttribute('data-sisi'), t_gas: [] };
        $$('[data-u]', el).forEach(function (i) { b[i.getAttribute('data-u')] = i.value.trim(); });
        $$('[data-g]', el).forEach(function (i) { b.t_gas[Number(i.getAttribute('data-g'))] = i.value.trim(); });
        u.baris.push(b);
      });
      return u;
    };
    var gambarUkur = function () {
      var u = S.ukur, sisiL = u.sisi === 'TUNGGAL' ? ['TUNGGAL'] : ['KANAN', 'KIRI'], ada = {};
      (u.baris || []).forEach(function (b) { ada[b.beban + '|' + b.sisi] = b; });
      $$('[data-aksi=stSisi]', rec.el).forEach(function (x) { x.classList.toggle('aktif', x.getAttribute('data-v') === u.sisi); });
      $('[data-ukur]', rec.el).innerHTML = d.beban.map(function (bb) {
        return sisiL.map(function (s) {
          var b = ada[bb + '|' + s] || ada[bb + '|' + (s === 'TUNGGAL' ? 'KANAN' : '')] || {}, terisi = SeaTrial.UKUR.some(function (x) { return b[x[0]]; }) || (b.t_gas || []).some(Boolean);
          return '<details class="st-ukur" data-ukur-baris data-beban="' + bb + '" data-sisi="' + s + '"' + (terisi || (bb === '25' && !u.baris.length) ? ' open' : '') + '><summary><b>' + esc(SeaTrial.labelBeban(bb)) + '</b>' + (s !== 'TUNGGAL' ? ' · mesin ' + esc(d.sisi[s].toLowerCase()) : '') + '<span class="redup kecil" data-ringkas-ukur></span></summary>' +
            '<div class="st-ukur-grid">' + SeaTrial.UKUR.map(function (x) {
              return '<label><span>' + esc(x[1]) + ' <i>' + esc(x[2]) + '</i></span><input class="in in-kecil" inputmode="decimal" data-u="' + x[0] + '" value="' + esc(b[x[0]] || '') + '"' + (ro ? ' disabled' : '') + '></label>';
            }).join('') + '</div>' +
            '<div class="st-gas"><span class="kecil tebal">Suhu gas buang per silinder <i class="redup">°C</i></span><div>' + Array.apply(null, Array(u.silinder)).map(function (_, c) {
              return '<label><span>' + (c + 1) + '</span><input class="in in-kecil" inputmode="decimal" data-g="' + c + '" value="' + esc((b.t_gas || [])[c] || '') + '"' + (ro ? ' disabled' : '') + '></label>';
            }).join('') + '</div></div></details>';
        }).join('');
      }).join('');
      ringkasUkur();
    };
    var ringkasUkur = function () {
      $$('[data-ukur-baris]', rec.el).forEach(function (el) {
        var n = $$('input', el).filter(function (i) { return i.value.trim(); }).length; $('[data-ringkas-ukur]', el).textContent = n ? ' · ' + n + ' nilai' : '';
      });
    };

    /* ---------- C. item standar ---------- */
    var kel = {}; d.item.forEach(function (i) { (kel[i.g] = kel[i.g] || []).push(i); });
    var hasilTombol = function (key, aktif, kunci) {
      return '<div class="st-hasil" role="group" aria-label="Hasil">' + Object.keys(d.hasil_st).map(function (h) {
        return '<button type="button" class="' + SeaTrial.HASIL_KLS[h] + (aktif === h ? ' pilih' : '') + '" data-aksi="stHasil" data-k="' + esc(key) + '" data-v="' + h + '"' + (kunci ? ' disabled' : '') + '>' + esc(h === 'NA' ? 'N/A' : d.hasil_st[h]) + '</button>';
      }).join('') + '</div>';
    };
    var opsiKlas = '<option value="">Otomatis (Tidak memenuhi → Major, lainnya Minor)</option>' + opsiLabel('klasifikasi').map(function (o) { return '<option value="' + o[0] + '">' + esc(o[1]) + '</option>'; }).join('');
    var opsiArea = '<option value="">— Area di kapal (opsional) —</option>' + Area.opsi().map(function (o) { return '<option value="' + esc(o[0]) + '">' + esc(o[1]) + '</option>'; }).join('');
    var blokRek = function (key, h, t) {
      var punyaTemuan = t && t.temuan_id, punyaRek = t && t.rekomendasi;
      return '<div class="st-rek' + ((h === 'CATATAN' || h === 'GAGAL') || punyaRek ? '' : ' sembunyi') + '" data-rek="' + esc(key) + '">' +
        (punyaRek ? '<div class="kecil"><b>Rekomendasi:</b> ' + esc(t.rekomendasi) + ' · ' + (t.status_rekomendasi === 'TERBUKA' ? '<b class="otc-o">Terbuka</b>' : 'Selesai') + (punyaTemuan ? ' · ' + F2.temuanLink(t.temuan_id, t.temuan_klasifikasi) : '') + '</div>' :
          '<textarea class="in" rows="2" data-f="rekomendasi" placeholder="Rekomendasi / tindakan yang diperlukan (wajib bila Catatan atau Tidak memenuhi)"' + (ro ? ' disabled' : '') + '></textarea>' +
          '<div class="baris bungkus mt-s"><label class="cek kecil"><input type="checkbox" data-f="jadikan_temuan" checked' + (ro || !d.boleh.temuan ? ' disabled' : '') + '> Catat sebagai temuan</label>' +
          '<select class="in in-kecil" data-f="klasifikasi"' + (ro ? ' disabled' : '') + '>' + opsiKlas + '</select>' + (Area.daftar().length ? '<select class="in in-kecil" data-f="kode_lokasi"' + (ro ? ' disabled' : '') + '>' + opsiArea + '</select>' : '') + '</div>') + '</div>';
    };
    var itemHtml = function (i) {
      var t = tercatat[i.k], h = t ? t.hasil : '';
      return '<div class="st-item' + (t ? ' tercatat' : '') + '" data-st-item="' + esc(i.k) + '" data-wajib="' + (i.w ? 1 : 0) + '">' +
        '<div class="baris-antara bungkus"><div class="isi-flex"><span class="lencana">' + esc(i.k) + '</span> <b>' + esc(i.u) + '</b>' + (i.w ? ' <span class="lencana lencana-wajib">Wajib</span>' : '') + (i.a ? '' : ' <span class="lencana">nonaktif</span>') + '</div>' + (t ? '<span class="kecil redup">' + ikon('check', 'ik-s') + 'tercatat</span>' : '') + '</div>' +
        '<div class="st-krit kecil">' + (i.kr ? '<span><b>Kriteria:</b> ' + esc(i.kr) + '</span>' : '') + (i.r ? '<span class="lencana lencana-reg">' + esc(i.r) + '</span>' : '') + '</div>' +
        (i.c ? '<details class="kecil redup st-cara"><summary>Cara uji</summary>' + esc(i.c) + '</details>' : '') +
        '<div class="st-kendali">' + hasilTombol(i.k, h, ro) +
          '<label class="st-nilai"><input class="in in-kecil" data-f="nilai" inputmode="decimal" placeholder="Nilai terukur" value="' + esc(t ? t.nilai || '' : '') + '"' + (ro ? ' disabled' : '') + '>' + (i.s ? '<span>' + esc(i.s) + '</span>' : '') + '</label>' +
          '<input class="in in-kecil st-catatan" data-f="catatan" placeholder="Catatan" value="' + esc(t ? t.catatan || '' : '') + '"' + (ro ? ' disabled' : '') + '></div>' +
        blokRek(i.k, h, t) + '<span class="galat"></span></div>';
    };
    var gambarItem = function () {
      $('[data-item]', rec.el).innerHTML = Object.keys(d.kelompok).filter(function (g) { return kel[g]; }).map(function (g) {
        return '<div class="st-kelompok" data-kelompok="' + g + '"><h4>' + esc(d.kelompok[g]) + ' <span class="redup kecil" data-hit-kel="' + g + '"></span></h4>' + kel[g].map(itemHtml).join('') + '</div>';
      }).join('') || Kosong.html('list-checks', 'Belum ada item standar', 'Tambahkan di Master Data → Item Sea Trial.');
    };
    var nilaiItem = function (el) {
      var key = el.getAttribute('data-st-item') || el.getAttribute('data-st-tambah'), btn = $('.st-hasil button.pilih', el);
      var o = { hasil: btn ? btn.getAttribute('data-v') : '' };
      $$('[data-f]', el).forEach(function (x) { var f = x.getAttribute('data-f'); o[f] = x.type === 'checkbox' ? x.checked : x.value.trim(); });
      return { key: key, o: o };
    };
    var hitung = function () {
      var n = { semua: 0, belum: 0, wajib: 0, masalah: 0 }, perKel = {}, wajibT = 0, wajibN = 0, h = { GAGAL: 0, CATATAN: 0 };
      $$('[data-st-item]', rec.el).forEach(function (el) {
        var x = nilaiItem(el).o, g = el.closest('[data-kelompok]').getAttribute('data-kelompok'), w = el.getAttribute('data-wajib') === '1', ada = !!x.hasil;
        perKel[g] = perKel[g] || [0, 0]; perKel[g][1]++; if (ada) perKel[g][0]++;
        n.semua++; if (!ada) n.belum++; if (w) { wajibN++; if (ada) wajibT++; else n.wajib++; }
        if (x.hasil === 'GAGAL' || x.hasil === 'CATATAN') { n.masalah++; h[x.hasil]++; }
        var tampil = S.filter === 'semua' || (S.filter === 'belum' && !ada) || (S.filter === 'wajib' && w && !ada) || (S.filter === 'masalah' && (x.hasil === 'GAGAL' || x.hasil === 'CATATAN'));
        el.classList.toggle('sembunyi', !tampil);
      });
      $$('[data-st-tambah]', rec.el).forEach(function (el) { var x = nilaiItem(el).o; if (x.hasil === 'GAGAL' || x.hasil === 'CATATAN') h[x.hasil]++; });
      Object.keys(n).forEach(function (k2) { var b = $('[data-hit-' + k2 + ']', rec.el); if (b) b.textContent = n[k2]; });
      Object.keys(perKel).forEach(function (g) { var b = $('[data-hit-kel="' + g + '"]', rec.el); if (b) b.textContent = perKel[g][0] + '/' + perKel[g][1]; });
      $$('[data-kelompok]', rec.el).forEach(function (el) { el.classList.toggle('sembunyi', !$$('[data-st-item]:not(.sembunyi)', el).length); });
      $$('[data-aksi=stSaring]', rec.el).forEach(function (b) { b.classList.toggle('aktif', b.getAttribute('data-v') === S.filter); });
      var hc = $('[data-hit-c]', rec.el); if (hc) hc.textContent = (n.semua - n.belum) + '/' + n.semua;
      var saran = h.GAGAL ? 'TIDAK_BAIK' : h.CATATAN ? 'BAIK_CATATAN' : 'BAIK', sEl = $('[data-saran]', rec.el);
      if (sEl) sEl.innerHTML = 'Saran dari hasil uji: <b>' + esc(d.kesimpulan[saran]) + '</b>' + ($('[name=kesimpulan]', rec.el).value && $('[name=kesimpulan]', rec.el).value !== saran ? ' <span class="otc-p">(berbeda dengan pilihan)</span>' : '');
      var st = $('[data-status-st]', rec.el); if (st) st.textContent = 'Wajib tercatat ' + wajibT + '/' + wajibN + (n.masalah ? ' · ' + n.masalah + ' bermasalah' : '');
    };

    /* ---------- C. item tambahan ---------- */
    var nT = 0;
    var tambahHtml = function () {
      var key = 'T' + (nT++);
      return '<div class="st-item" data-st-tambah="' + key + '"><div class="baris-antara"><input class="in" data-f="item_uji" placeholder="Nama item uji, mis. Uji pintu kedap air"><button type="button" class="tbl tbl-hantu tbl-ikon tbl-kecil" data-aksi="stHapusTambah" aria-label="Hapus item">' + ikon('x') + '</button></div>' +
        '<div class="st-kendali">' + hasilTombol(key, '', false) + '<input class="in in-kecil" data-f="nilai" inputmode="decimal" placeholder="Nilai"><input class="in in-kecil" data-f="satuan" placeholder="Satuan" style="max-width:100px"><input class="in in-kecil st-catatan" data-f="catatan" placeholder="Catatan"></div>' +
        blokRek(key, '', null) + '<span class="galat"></span></div>';
    };

    /* ---------- aksi ---------- */
    rec.aksi.stKe = function (el) { var s = $('[data-bagian="' + el.getAttribute('data-b') + '"]', rec.el); if (s) s.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    rec.aksi.stSisi = function (el) { if (ro) return; S.ukur = bacaUkur(); S.ukur.sisi = el.getAttribute('data-v'); gambarUkur(); };
    rec.aksi.stSaring = function (el) { S.filter = el.getAttribute('data-v'); hitung(); };
    rec.aksi.stHasil = function (el) {
      var wadah = el.closest('[data-st-item],[data-st-tambah]'), sudah = el.classList.contains('pilih'), v = el.getAttribute('data-v');
      var t = tercatat[wadah.getAttribute('data-st-item')];
      $$('.st-hasil button', wadah).forEach(function (b) { b.classList.remove('pilih'); });
      if (!sudah || t) el.classList.add('pilih');                                    // item tercatat tidak bisa dikosongkan lagi
      var rek = $('[data-rek]', wadah), aktif = $('.st-hasil button.pilih', wadah), hv = aktif ? aktif.getAttribute('data-v') : '';
      if (rek) rek.classList.toggle('sembunyi', !(hv === 'CATATAN' || hv === 'GAGAL') && !(t && t.rekomendasi));
      wadah.classList.remove('salah');
      if (hv === 'GAGAL' || hv === 'CATATAN') { var ta = $('[data-f=rekomendasi]', wadah); if (ta && !ta.value) setTimeout(function () { ta.focus(); }, 30); }
      hitung();
    };
    rec.aksi.stTambah = function () { $('[data-tambah]', rec.el).insertAdjacentHTML('beforeend', tambahHtml()); var b = $$('[data-st-tambah]', rec.el).pop(); $('[data-f=item_uji]', b).focus(); };
    rec.aksi.stHapusTambah = function (el) { el.closest('[data-st-tambah]').remove(); hitung(); };
    rec.el.addEventListener('input', function (e) { if (e.target.closest('[data-ukur-baris]')) ringkasUkur(); });
    rec.el.addEventListener('change', function (e) {
      if (e.target.hasAttribute('data-silinder')) { S.ukur = bacaUkur(); gambarUkur(); }
      if (e.target.name === 'kesimpulan') hitung();
    });
    rec.aksi.simpan = function (btn) {
      if (!Form.cekWajib(form)) return;
      $$('.st-item.salah', rec.el).forEach(function (x) { x.classList.remove('salah'); });
      var x = Form.baca(form), data = {}, ps = {}, ms = { me: {}, ae: {} };
      Object.keys(x).forEach(function (kk) {
        if (kk.indexOf('ps.') === 0) ps[kk.slice(3)] = x[kk];
        else if (/^(me|ae)\./.test(kk)) ms[kk.slice(0, 2)][kk.slice(3)] = x[kk];
        else data[kk] = x[kk];
      });
      var item = [], salah = [];
      $$('[data-st-item]', rec.el).forEach(function (el) {
        var v = nilaiItem(el), t = tercatat[v.key], o = v.o;
        if (t) {
          var ganti = (o.hasil && o.hasil !== t.hasil) || o.nilai !== (t.nilai || '') || o.catatan !== (t.catatan || '') || (o.rekomendasi && !t.rekomendasi);
          if (!ganti) return;
          if ((o.hasil === 'GAGAL' || o.hasil === 'CATATAN') && !t.rekomendasi && !o.rekomendasi) salah.push(el);
          item.push(Object.assign({ sea_trial_id: t.sea_trial_id }, o)); return;
        }
        if (!o.hasil) { if (o.nilai || o.catatan) salah.push(el); return; }
        if ((o.hasil === 'GAGAL' || o.hasil === 'CATATAN') && !o.rekomendasi) salah.push(el);
        item.push(Object.assign({ kode_item: v.key }, o));
      });
      $$('[data-st-tambah]', rec.el).forEach(function (el) {
        var o = nilaiItem(el).o; if (!o.item_uji && !o.hasil) return;
        if (!o.item_uji || !o.hasil || ((o.hasil === 'GAGAL' || o.hasil === 'CATATAN') && !o.rekomendasi)) { salah.push(el); return; }
        item.push(o);
      });
      if (salah.length) {
        salah.forEach(function (el) { el.classList.add('salah'); var o = nilaiItem(el).o; $('.galat', el).textContent = !o.hasil ? 'Pilih hasil uji.' : !o.item_uji && el.hasAttribute('data-st-tambah') ? 'Isi nama item uji.' : 'Isi rekomendasi untuk hasil "' + (d.hasil_st[o.hasil] || '') + '".'; });
        S.filter = 'semua'; hitung(); salah[0].scrollIntoView({ behavior: 'smooth', block: 'center' }); Toast.awas(salah.length + ' item perlu dilengkapi.'); return;
      }
      sibuk(btn, T('st.simpanData', { docking_id: dk.docking_id, id: (d.pelaksanaan || {}).pelaksanaan_id || '', data: data, peserta: ps, mesin: ms, pengukuran: bacaUkur(), item: item }, { sesudah: sesudahPlus([]) }))
        .then(function (r) {
          Laci.tutupSemua(); segarkanHalaman();
          Toast.ok('Data sea trial tersimpan: ' + (r.item_baru ? r.item_baru + ' item baru' : 'tanpa item baru') + (r.item_diubah ? ', ' + r.item_diubah + ' diperbarui' : '') + (r.temuan_baru ? ', ' + r.temuan_baru + ' rekomendasi dicatat di register temuan' : '') + '. Wajib tercatat ' + r.ringkas.wajib_tercatat + '/' + r.ringkas.wajib + '.');
        }).catch(function (er) { if (!Form.galat(form, er)) Toast.galat(er); });
    };
    gambarUkur(); gambarItem(); hitung();
  },

  /** Laporan sea trial (PDF / Excel / Word): kop BA, data mesin, kondisi mesin saat uji, uji fungsi, kesimpulan, penanda tangan. */
  laporan: function (el, d, id) {
    var p = (d.sea_trial_data || []).filter(function (x) { return x.pelaksanaan_id === id; })[0]; if (!p) return;
    var dk = d.docking, kel = d.kelompok_st || {}, ks = d.kesimpulan_st || {}, hasil = d.sea_trial.filter(function (x) { return x.pelaksanaan_id === id; });
    var urutKel = Object.keys(kel); hasil.sort(function (a, b) { return (urutKel.indexOf(a.kelompok || 'LAINNYA') - urutKel.indexOf(b.kelompok || 'LAINNYA')) || String(a.kode_item || 'ZZ').localeCompare(String(b.kode_item || 'ZZ')); });
    var u = p.pengukuran || { baris: [] }, m = p.mesin || {};
    Ekspor.menu(el, function () {
      return { judul: 'Laporan Sea Trial (Uji Coba Berlayar)', sub: dk.nama_kapal + (p.nomor_ba ? ' · BA No. ' + p.nomor_ba : '') + ' · Form TF-102.02.04 & TF-102.02.10', nama: 'SeaTrial_' + String(dk.nama_kapal).replace(/\W+/g, '_') + '_' + p.tanggal, lanskap: true,
        meta: [['Tanggal', tgl(p.tanggal, true)], ['Docking', dk.docking_id + ' · ' + (LABEL.jenis_dck[dk.jenis] || dk.jenis)], ['Galangan', dk.galangan || '–'], ['Kesimpulan', ks[p.kesimpulan] || '–']],
        bagian: [
          { judul: 'A. Data pelaksanaan', kv: [['Nama kapal', dk.nama_kapal], ['Nomor BA', p.nomor_ba || '–'], ['Lokasi perairan', p.lokasi_perairan || '–'], ['Waktu', [p.jam_mulai, p.jam_selesai].filter(Boolean).join(' s/d ') || '–'],
            ['Cuaca / laut / angin', [p.cuaca, p.kondisi_laut, p.angin].filter(Boolean).join(' · ') || '–'], ['Sarat depan / tengah / belakang (m)', [p.sarat_depan, p.sarat_tengah, p.sarat_belakang].map(function (x) { return x || '–'; }).join(' / ')], ['Kedalaman perairan (m)', p.kedalaman || '–']] },
          { judul: 'B. Data mesin', tabel: { kepala: ['Mesin', 'Merk / type', 'Jumlah × daya', 'Bore (mm)', 'Stroke (mm)'], baris: [['Mesin induk', 'me'], ['Mesin bantu', 'ae']].map(function (x) { var o = m[x[1]] || {}; return [x[0], o.merk_type || '', o.jumlah_daya || '', o.bore || '', o.stroke || '']; }) } },
          { judul: 'C. Kondisi mesin induk saat uji', tabel: { kepala: ['Beban', 'Posisi'].concat(SeaTrial.UKUR.map(function (x) { return x[1] + ' (' + x[2] + ')'; })).concat(['Gas buang silinder 1–' + (u.silinder || 6) + ' (°C)']),
            baris: (u.baris || []).map(function (b) { return [SeaTrial.labelBeban(b.beban), ({ KANAN: 'Kanan', KIRI: 'Kiri', TUNGGAL: '–' })[b.sisi] || b.sisi].concat(SeaTrial.UKUR.map(function (x) { return b[x[0]] || ''; })).concat([(b.t_gas || []).map(function (g) { return g || '–'; }).join(' / ')]); }) } },
          { judul: 'D. Uji fungsi', tabel: { kepala: ['Kode', 'Kelompok', 'Item uji', 'Kriteria', 'Nilai', 'Hasil', 'Catatan / rekomendasi', 'Temuan'],
            baris: hasil.map(function (h) { return [h.kode_item || '–', kel[h.kelompok] || kel.LAINNYA || '', h.item_uji, h.kriteria || '', h.nilai ? h.nilai + (h.satuan ? ' ' + h.satuan : '') : '', LABEL.hasil_st[h.hasil] || h.hasil,
              [h.catatan, h.rekomendasi ? 'Rekomendasi: ' + h.rekomendasi + (h.status_rekomendasi === 'TERBUKA' ? ' (terbuka)' : ' (selesai)') : ''].filter(Boolean).join(' · '), h.temuan_id || '']; }) } },
          { judul: 'E. Kesimpulan', teks: 'Hasil uji coba kapal (sea trial) ' + dk.nama_kapal + ' dinyatakan "' + String(ks[p.kesimpulan] || 'belum disimpulkan').toUpperCase() + '". Item wajib tercatat ' + (p.ringkas.wajib_tercatat || 0) + ' dari ' + (p.ringkas.wajib || 0) + '; baik ' + p.ringkas.baik + ', baik dengan catatan ' + p.ringkas.catatan + ', tidak memenuhi ' + p.ringkas.gagal + ', tidak diuji ' + p.ringkas.na + '.' + (p.catatan ? ' Catatan: ' + p.catatan : '') },
          { judul: 'F. Penanda tangan', tabel: { kepala: ['Jabatan', 'Nama', 'Tanda tangan'], baris: SeaTrial.PESERTA.map(function (x) { return [x[1], (p.peserta || {})[x[0]] || '', '']; }) } }
        ] };
    }, { modul: 'DOCKING', ref: id });
  }
};
