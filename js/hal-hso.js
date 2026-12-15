/* FLEETIQ v2.10 — Hari Siap Operasi (HSO).
 * Tabel bulanan mengikuti contoh pengguna: OPERASIONAL (HSO rencana/realisasi, jumlah off, realisasi %, penyebab off) dan
 * TEKNIK (timeline kerusakan → perbaikan → selesai, total hari perbaikan, bagian utama, uraian, penyebab, tindak lanjut, evidence).
 * Angka awal diusulkan dari data operasional (hari ber-trip) dan jadwal docking; pengguna memeriksa lalu menyimpan.
 * Ekspor Excel meniru tata letak contoh (kepala bertingkat, warna %, daftar pilihan Penyebab Off, total & rata-rata off). */
'use strict';

var HSO = {
  BULAN: ['JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI', 'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'],
  SEBAB_XL: { '': '-', LAIN: 'Faktor Lain', TEKNIS: 'Kerusakan Teknis', CUACA: 'Faktor Cuaca /Alam', DOCKING: 'Docking' },
  KELAS_SEBAB: { '': 'hso-s-nol', LAIN: 'hso-s-lain', TEKNIS: 'hso-s-teknis', CUACA: 'hso-s-cuaca', DOCKING: 'hso-s-dock' },
  /** Bawaan: bulan lalu (bulan yang sudah lengkap). */
  periodeLalu: function () { var h = hariIni(), y = +h.slice(0, 4), m = +h.slice(5, 7); return m === 1 ? (y - 1) + '-12' : y + '-' + ('0' + (m - 1)).slice(-2); },
  labelPeriode: function (p) { return this.BULAN[+p.slice(5, 7) - 1].charAt(0) + this.BULAN[+p.slice(5, 7) - 1].slice(1).toLowerCase() + ' ' + p.slice(0, 4); },
  angka: function (v) { return v === '' || v == null || isNaN(Number(v)) ? null : Number(v); },
  hitung: function (r) {
    var a = this.angka(r.rencana), b = this.angka(r.realisasi);
    r.off = a != null && b != null ? Math.max(0, a - b) : null;
    r.persen = a && b != null ? Math.round(b / a * 1000) / 10 : null;
    return r;
  },
  total: function (rows) {
    // hanya kapal yang rencana & realisasinya terisi yang dihitung (agar persentase tidak turun karena data belum diisi)
    var t = { rencana: 0, realisasi: 0, off: 0, kapal: rows.length, terisi: 0, dihitung: 0 };
    rows.forEach(function (r) { var a = HSO.angka(r.rencana), b = HSO.angka(r.realisasi); if (a != null && b != null) { t.rencana += a; t.realisasi += b; t.off += Math.max(0, a - b); t.dihitung++; } if (r.tersimpan) t.terisi++; });
    t.persen = t.rencana ? Math.round(t.realisasi / t.rencana * 1000) / 10 : null;
    t.rata_off = t.dihitung ? Math.round(t.off / t.dihitung * 10) / 10 : 0;
    return t;
  },
  persenSel: function (p) { return p == null ? '<td class="angka redup">–</td>' : '<td class="angka hso-p ' + (p >= 100 ? 'hso-hijau' : 'hso-merah') + '">' + angka(p, 0) + '%</td>'; },
  tglS: function (s) { return s ? tgl(s) : ''; },
  buktiHtml: function (r) {
    return (r.bukti || []).map(function (b) { return b.drive ? Berkas.tautanDrive(b.drive, b.nama.length > 34 ? b.nama.slice(0, 32) + '…' : b.nama, 'kecil') : '<a href="#" class="kecil" data-lihat-berkas="' + esc(b.berkas_id) + '">' + ikon('paperclip', 'ik-s') + esc(b.nama) + '</a>'; }).join('<br>') || '';
  },

  /* ---------------- Tabel bulanan ---------------- */
  tabel: function (d, ubah, boleh) {
    var self = this;
    var opsiSebab = function (v) { return '<option value="">-</option>' + Object.keys(d.penyebab).map(function (k) { return '<option value="' + k + '"' + (k === v ? ' selected' : '') + '>' + esc(d.penyebab[k]) + '</option>'; }).join(''); };
    var rows = d.rows.map(function (r0, i) {
      var r = self.hitung(Object.assign({}, r0, ubah[r0.kapal_id] || {})), ed = !!ubah[r0.kapal_id], tk = r.tgl_kerusakan || r.uraian_kerusakan || r.tindak_lanjut;
      var inp = function (k) { return '<input class="in hso-in" type="number" min="0" max="' + d.n_hari + '" step="1" inputmode="numeric" name="' + k + '" value="' + esc(r[k] == null ? '' : r[k]) + '" data-kapal="' + esc(r.kapal_id) + '" data-ubah="hsoUbah" aria-label="' + k + ' ' + esc(r.nama_kapal) + '">'; };
      return '<tr class="' + (ed ? 'hso-ubah' : !r.tersimpan ? 'hso-usul' : '') + '"><td class="angka">' + (i + 1) + '</td>' +
        '<td><b>' + esc(r.nama_kapal) + '</b>' + (!r.tersimpan ? '<span class="sub">' + (ed ? 'belum disimpan' : 'usulan' + (r.usulan && r.usulan.trip ? ' · ' + r.usulan.trip + ' trip' : '')) + '</span>' : ed ? '<span class="sub">belum disimpan</span>' : '') + '</td>' +
        (boleh ? '<td class="angka">' + inp('rencana') + '</td><td class="angka">' + inp('realisasi') + '</td>' : '<td class="angka">' + angka(r.rencana, 0) + '</td><td class="angka">' + angka(r.realisasi, 0) + '</td>') +
        '<td class="angka">' + (r.off == null ? '–' : r.off) + '</td>' + self.persenSel(r.persen) +
        '<td>' + (boleh ? '<select class="in hso-sebab ' + self.KELAS_SEBAB[r.penyebab_off || ''] + '" name="penyebab_off" data-kapal="' + esc(r.kapal_id) + '" data-ubah="hsoUbah">' + opsiSebab(r.penyebab_off || '') + '</select>'
          : '<span class="hso-sebab-t ' + self.KELAS_SEBAB[r.penyebab_off || ''] + '">' + esc(self.SEBAB_XL[r.penyebab_off || ''] || r.penyebab_off) + '</span>') + '</td>' +
        '<td class="hso-tk">' + self.tglS(r.tgl_kerusakan) + '</td><td class="hso-tk">' + self.tglS(r.tgl_perbaikan) + '</td><td class="hso-tk">' + self.tglS(r.tgl_selesai) + '</td>' +
        '<td class="angka hso-tk">' + (r.hari_perbaikan == null ? '' : r.hari_perbaikan) + '</td><td class="hso-tk">' + esc(d.bagian[r.bagian_utama] || r.bagian_utama || '') + '</td>' +
        '<td class="hso-tk hso-teks">' + esc(r.uraian_kerusakan || '') + '</td><td class="hso-tk hso-teks">' + esc(r.penyebab || '') + '</td><td class="hso-tk hso-teks">' + esc(r.tindak_lanjut || '') + '</td>' +
        '<td class="hso-tk">' + self.buktiHtml(r) + '</td>' +
        '<td>' + (boleh ? '<button class="tbl tbl-kecil ' + (tk ? 'tbl-hantu' : '') + '" data-aksi="hsoRinci" data-kapal="' + esc(r.kapal_id) + '" title="Isi rincian teknik">' + ikon(tk ? 'pencil' : 'wrench', 'ik-s') + (tk ? '' : 'Teknik') + '</button>'
          : (tk ? '<button class="tbl tbl-kecil tbl-hantu tbl-ikon" data-aksi="hsoRinci" data-kapal="' + esc(r.kapal_id) + '" title="Lihat rincian">' + ikon('eye', 'ik-s') + '</button>' : '')) + '</td></tr>';
    });
    var t = this.total(d.rows.map(function (r0) { return self.hitung(Object.assign({}, r0, ubah[r0.kapal_id] || {})); }));
    return '<div class="kartu"><div class="tabel-wadah hso-wadah"><table class="tb tb-padat hso-tabel"><thead>' +
      '<tr class="hso-g"><th colspan="2" class="hso-bulan">' + esc(this.BULAN[+d.periode.slice(5, 7) - 1] + ' ' + d.periode.slice(0, 4)) + '</th><th colspan="5" class="hso-ops">Operasional</th><th colspan="10" class="hso-tek">Teknik</th></tr>' +
      '<tr><th rowspan="2" class="angka">No</th><th rowspan="2">Kapal</th><th colspan="2" class="tengah">HSO</th><th rowspan="2" class="angka">Jumlah Off<br>(Hari)</th><th rowspan="2" class="angka">Realisasi Hari<br>Operasi (%)</th><th rowspan="2">Penyebab Off</th>' +
      '<th colspan="3" class="tengah">Timeline Pekerjaan</th><th rowspan="2" class="angka">Total Hari<br>Perbaikan</th><th rowspan="2">Bagian Utama</th><th rowspan="2">Uraian Kerusakan</th><th rowspan="2">Penyebab</th><th rowspan="2">Tindak Lanjut</th><th rowspan="2">Evidence<br>BA &amp; Laporan</th><th rowspan="2"></th></tr>' +
      '<tr><th class="angka">Rencana</th><th class="angka">Realisasi</th><th>Kerusakan</th><th>Perbaikan</th><th>Selesai</th></tr></thead><tbody>' +
      (rows.join('') || '<tr><td colspan="17">' + Kosong.html('ship', 'Belum ada kapal aktif', 'Tambahkan kapal di menu Kapal.') + '</td></tr>') + '</tbody>' +
      '<tfoot><tr class="hso-total"><td colspan="2"><b>Total</b></td><td class="angka"><b>' + t.rencana + '</b></td><td class="angka"><b>' + t.realisasi + '</b></td><td class="angka"><b>' + t.off + '</b></td>' + this.persenSel(t.persen) + '<td colspan="11"></td></tr>' +
      '<tr class="hso-total"><td colspan="4">Average Off / rata-rata (keseluruhan kapal)</td><td class="angka"><b>' + angka(t.rata_off, 1) + '</b></td><td colspan="12"></td></tr></tfoot></table></div></div>';
  },

  /* ---------------- Rekap tahunan ---------------- */
  tahunHtml: function (d) {
    var bln = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'], self = this;
    var sel = function (b) { return !b || b.p == null ? '<td class="angka redup">–</td>' : '<td class="angka hso-p ' + (b.p >= 100 ? 'hso-hijau' : 'hso-merah') + '" title="Rencana ' + b.r + ' · Realisasi ' + b.x + (b.off ? ' · Off ' + b.off + ' hari' : '') + (b.sebab ? ' · ' + (self.SEBAB_XL[b.sebab] || b.sebab) : '') + '">' + angka(b.p, 0) + '%</td>'; };
    return '<div class="kartu"><div class="tabel-wadah"><table class="tb tb-padat hso-tabel"><thead><tr><th>Kapal</th>' + bln.map(function (b) { return '<th class="angka">' + b + '</th>'; }).join('') + '<th class="angka">Rencana</th><th class="angka">Realisasi</th><th class="angka">Tahun</th></tr></thead><tbody>' +
      d.rows.map(function (r) { return '<tr><td><b>' + esc(r.nama_kapal) + '</b></td>' + r.bulan.map(sel).join('') + '<td class="angka">' + r.rencana + '</td><td class="angka">' + r.realisasi + '</td>' + sel(r.persen == null ? null : { p: r.persen, r: r.rencana, x: r.realisasi }) + '</tr>'; }).join('') +
      '</tbody><tfoot><tr class="hso-total"><td><b>Armada</b></td>' + d.total.map(function (t) { return sel(t ? { p: t.p, r: t.r, x: t.x } : null); }).join('') + '<td colspan="3"></td></tr></tfoot></table></div></div>' +
      '<p class="kecil redup mt-s">Hanya bulan yang sudah disimpan yang dihitung. Arahkan kursor ke persentase untuk melihat rencana, realisasi, dan penyebab off.</p>';
  },

  /* ---------------- Laci rincian teknik ---------------- */
  rinci: function (ctx, d, kapalId, boleh) {
    var r0 = d.rows.filter(function (x) { return x.kapal_id === kapalId; })[0]; if (!r0) return;
    var r = Object.assign({}, r0, (ctx.st.ubah || {})[kapalId] || {}), self = this;
    var f = [
      { t: 'grup', l: 'Operasional · ' + this.labelPeriode(d.periode) + ' (' + d.n_hari + ' hari)' },
      { k: 'rencana', l: 'HSO rencana (hari)', t: 'angka', atr: ' min="0" max="' + d.n_hari + '" step="1"', b: 'Usulan: ' + r0.usulan.rencana + (r0.usulan.hari_docking ? ' (dikurangi ' + r0.usulan.hari_docking + ' hari docking)' : '') },
      { k: 'realisasi', l: 'HSO realisasi (hari)', t: 'angka', atr: ' min="0" max="' + d.n_hari + '" step="1"', b: r0.usulan.realisasi == null ? 'Belum ada data trip bulan ini.' : 'Dari data operasional: ' + r0.usulan.realisasi + ' hari ber-trip (' + r0.usulan.trip + ' trip)' },
      { k: 'penyebab_off', l: 'Penyebab off', t: 'pilih', o: Object.keys(d.penyebab).map(function (k) { return [k, d.penyebab[k]]; }), kosong: '-' },
      { t: 'grup', l: 'Teknik' },
      { k: 'tgl_kerusakan', l: 'Tanggal kerusakan', t: 'tanggal' }, { k: 'tgl_perbaikan', l: 'Mulai perbaikan', t: 'tanggal' }, { k: 'tgl_selesai', l: 'Selesai perbaikan', t: 'tanggal' },
      { k: 'bagian_utama', l: 'Bagian utama', t: 'pilih', o: Object.keys(d.bagian).map(function (k) { return [k, d.bagian[k]]; }) },
      { k: 'uraian_kerusakan', l: 'Uraian kerusakan', t: 'panjang', p: 'Mis. Terjadinya kehilangan tenaga dorong kapal akibat kerusakan gearbox' },
      { k: 'penyebab', l: 'Penyebab', t: 'panjang' }, { k: 'tindak_lanjut', l: 'Tindak lanjut', t: 'panjang' },
      { k: 'berkas_id', l: 'Evidence (Berita Acara & Laporan Kerusakan)', t: 'berkas', modul: 'HSO', kapal: kapalId, banyak: true },
      { k: 'catatan', l: 'Catatan', t: 'panjang' }
    ];
    var prb = (r0.perbaikan || []).length ? '<div class="kotak kotak-info mb">' + ikon('wrench') + '<div><b>Perbaikan bulan ini</b> — klik untuk mengisi timeline dari data Perawatan &amp; Perbaikan:<div class="baris bungkus mt-s">' +
      r0.perbaikan.map(function (p, i) { return '<button type="button" class="tbl tbl-kecil" data-aksi="pakaiPrb" data-i="' + i + '">' + esc((p.peralatan ? p.peralatan + ': ' : '') + String(p.uraian || '').slice(0, 50)) + ' · ' + esc(LABEL.perbaikan && LABEL.perbaikan[p.status] || p.status || '') + '</button>'; }).join('') + '</div></div></div>' : '';
    var isi = boleh ? prb + Form.html(f, r) : '<div class="kv-daftar">' + f.filter(function (x) { return x.k && x.t !== 'berkas'; }).map(function (x) {
      var v = r[x.k]; if (x.t === 'pilih') v = x.k === 'penyebab_off' ? d.penyebab[v] : d.bagian[v]; if (x.t === 'tanggal') v = v ? tgl(v) : '';
      return '<div><span>' + esc(x.l) + '</span><b>' + esc(v == null || v === '' ? '–' : v) + '</b></div>'; }).join('') + '</div>' + (r.bukti && r.bukti.length ? '<h4 class="mt">Evidence</h4>' + this.buktiHtml(r) : '');
    var rec = Laci.buka({ judul: r0.nama_kapal + ' · HSO ' + this.labelPeriode(d.periode), laci: true, lebar: 'lebar', isi: isi,
      kaki: boleh ? '<button class="tbl" data-aksi="tutup">Batal</button><button class="tbl tbl-utama" data-aksi="simpan">' + ikon('save') + 'Simpan</button>' : '<button class="tbl" data-aksi="tutup">Tutup</button>',
      aksi: {
        pakaiPrb: function (el) {
          var p = r0.perbaikan[+el.getAttribute('data-i')], set = function (k, v) { var x = rec.el.querySelector('[name="' + k + '"]'); if (x && v && !x.value) x.value = v; };
          set('tgl_kerusakan', p.tgl_diajukan); set('tgl_perbaikan', p.tgl_mulai || p.tgl_diajukan); set('tgl_selesai', p.tgl_selesai);
          set('uraian_kerusakan', (p.peralatan ? p.peralatan + ': ' : '') + (p.uraian || '')); set('tindak_lanjut', p.hasil);
          var pid = rec.el.querySelector('[name="perbaikan_id"]'); if (pid) pid.value = p.perbaikan_id;
          var sb = rec.el.querySelector('[name="penyebab_off"]'); if (sb && !sb.value) sb.value = 'TEKNIS';
          if (p.berkas_id) { var bk = rec.el.querySelector('[name="berkas_id"]'); if (bk && !bk.value) { bk.value = p.berkas_id; var dl = rec.el.querySelector('[data-daftar="berkas_id"]'); if (dl) dl.innerHTML = String(p.berkas_id).split(',').filter(Boolean).map(function (b) { return Berkas.chip(b); }).join(''); } }
          Toast.ok('Timeline diisi dari perbaikan ' + p.perbaikan_id + '. Periksa lalu simpan.');
        },
        simpan: function (el) {
          var v = Form.baca(rec.el); delete v.perbaikan_id_cari;
          v.perbaikan_id = (rec.el.querySelector('[name="perbaikan_id"]') || {}).value || r.perbaikan_id || '';
          if (String(v.realisasi) === String(r0.usulan.realisasi) && r0.usulan.realisasi != null) v.sumber_realisasi = 'OPS';
          sibuk(el, T('hso.simpan', { periode: d.periode, kapal_id: kapalId, data: v })).then(function () {
            if (ctx.st.ubah) delete ctx.st.ubah[kapalId];
            rec.tutup(); Toast.ok('HSO ' + r0.nama_kapal + ' tersimpan.'); ctx.muatUlang();
          }).catch(function (er) { if (!Form.galat(rec.el, er)) Toast.galat(er); });
        }
      } });
    if (boleh) rec.isi.insertAdjacentHTML('beforeend', '<input type="hidden" name="perbaikan_id" value="' + esc(r.perbaikan_id || '') + '">');
  },

  /* ---------------- Ekspor Excel (format contoh) ---------------- */
  blob: function (d) {
    var self = this, B = XlsxBuku.buat(), bln = this.BULAN[+d.periode.slice(5, 7) - 1];
    var L = B.lembar(bln.charAt(0) + bln.slice(1).toLowerCase() + ' ' + d.periode.slice(0, 4), { kolom: [5, 24, 10, 10, 11, 12, 20, 11, 11, 11, 13, 14, 38, 30, 34, 34], beku: 'C4', lanskap: true, cetakJudul: '$1:$3', zoom: 90 });
    var tepi = { tepi: 1 }, kep = { f: { b: 1 }, isi: 'EFEFEF', h: 'center', wrap: 1, tepi: 1 }, grupG = { f: { b: 1, sz: 11 }, isi: 'D9D9D9', h: 'center', tepi: 1 };
    L.rentang('A1:B1', { f: { b: 1, sz: 11 }, isi: '999999', tepi: 1 }, bln); L.gabung('A1:B1');
    L.rentang('C1:G1', grupG, 'OPERASIONAL'); L.gabung('C1:G1');
    L.rentang('H1:P1', grupG, 'TEKNIK'); L.gabung('H1:P1');
    var k2 = [['A2:A3', 'NO.'], ['B2:B3', 'Kapal'], ['C2:D2', 'HSO'], ['E2:E3', 'Jumlah Off (Hari)'], ['F2:F3', 'Realisasi Hari Operasi (%)'], ['G2:G3', 'Penyebab Off'], ['H2:J2', 'TIMELINE PEKERJAAN'],
      ['K2:K3', 'Total Hari Perbaikan'], ['L2:L3', 'Bagian Utama'], ['M2:M3', 'URAIAN KERUSAKAN'], ['N2:N3', 'PENYEBAB'], ['O2:O3', 'TINDAK LANJUT'], ['P2:P3', 'Evidence Berita Acara & Laporan Kerusakan']];
    k2.forEach(function (x) { L.rentang(x[0], kep, x[1]); L.gabung(x[0]); });
    [['C3', 'Rencana'], ['D3', 'Realisasi'], ['H3', 'Kerusakan'], ['I3', 'Perbaikan'], ['J3', 'Selesai Perbaikan']].forEach(function (x) { L.sel(x[0], x[1], kep); });
    L.tinggi(1, 18); L.tinggi(2, 18); L.tinggi(3, 30);
    var gT = { tepi: 1, h: 'center' }, gK = { tepi: 1, wrap: 1, v: 'center' }, gTg = { tepi: 1, h: 'center', num: 'dd/mm/yyyy' }, gL = { tepi: 1, f: { u: 1, warna: '1155CC' }, wrap: 1 };
    var r = 4;
    d.rows.forEach(function (x0, i) {
      var x = self.hitung(Object.assign({}, x0));
      var bukti = (x.bukti || [])[0], bnama = (x.bukti || []).map(function (b) { return b.nama; }).join(', ');
      L.sel('A' + r, i + 1, gT); L.sel('B' + r, namaKapalPendek(x.nama_kapal) === x.nama_kapal ? x.nama_kapal : DefectList.namaKapal(x.nama_kapal), { tepi: 1 });
      L.sel('C' + r, self.angka(x.rencana), gT); L.sel('D' + r, self.angka(x.realisasi), gT);
      L.sel('E' + r, { f: 'IF(AND(ISNUMBER(C' + r + '),ISNUMBER(D' + r + ')),MAX(0,C' + r + '-D' + r + '),"")' }, gT);
      L.sel('F' + r, { f: 'IF(AND(ISNUMBER(C' + r + '),C' + r + '>0,ISNUMBER(D' + r + ')),D' + r + '/C' + r + ',"")' }, { tepi: 1, h: 'center', num: '0%' });
      L.sel('G' + r, self.SEBAB_XL[x.penyebab_off || ''] || '-', { tepi: 1, f: { sz: 9 } });
      L.sel('H' + r, x.tgl_kerusakan ? { tgl: x.tgl_kerusakan } : '', gTg); L.sel('I' + r, x.tgl_perbaikan ? { tgl: x.tgl_perbaikan } : '', gTg); L.sel('J' + r, x.tgl_selesai ? { tgl: x.tgl_selesai } : '', gTg);
      L.sel('K' + r, { f: 'IF(AND(ISNUMBER(I' + r + '),ISNUMBER(J' + r + ')),J' + r + '-I' + r + ',"")' }, gT);
      L.sel('L' + r, d.bagian[x.bagian_utama] || x.bagian_utama || '', gT);
      L.sel('M' + r, x.uraian_kerusakan || '', gK); L.sel('N' + r, x.penyebab || '', gK); L.sel('O' + r, x.tindak_lanjut || '', gK);
      L.sel('P' + r, bukti && bukti.drive ? { url: Berkas.urlDrive(bukti.drive), teks: bnama } : bnama, bukti && bukti.drive ? gL : gK);
      var ht = Math.max(DefectList._tinggi(x.uraian_kerusakan, 38), DefectList._tinggi(x.penyebab, 30), DefectList._tinggi(x.tindak_lanjut, 34));
      if (ht > 1) L.tinggi(r, Math.min(160, ht * 12.5 + 4));
      r++;
    });
    var akhir = Math.max(4, r - 1), n = d.rows.length;
    if (n) {
      L.daftar('G4:G' + akhir, ['-', 'Faktor Lain', 'Kerusakan Teknis', 'Faktor Cuaca /Alam', 'Docking']);
      L.bersyarat('F4:F' + akhir, [{ f: 'AND(ISNUMBER($F4),$F4<1)', isi: 'F4CCCC' }, { f: 'AND(ISNUMBER($F4),$F4>=1)', isi: 'B7E1CD' }]);
      L.bersyarat('G4:G' + akhir, [{ f: '$G4="Kerusakan Teknis"', isi: 'FFCFC9', warna: 'B10202' }, { f: '$G4="Faktor Cuaca /Alam"', isi: 'BFE1F6', warna: '0A53A8' }, { f: '$G4="Faktor Lain"', isi: 'E8EAED', warna: '3C4043' },
        { f: '$G4="Docking"', isi: 'E6CFF2', warna: '5A3286' }, { f: '$G4="-"', isi: 'D4EDBC', warna: '11734B' }]);
    }
    var tb = { f: { b: 1 }, isi: 'F3F3F3' };
    L.rentang('A' + r + ':B' + r, tb, 'Total'); L.gabung('A' + r + ':B' + r);
    ['C', 'D', 'E'].forEach(function (c) { L.sel(c + r, n ? { f: 'SUM(' + c + '4:' + c + akhir + ')' } : 0, { f: { b: 1 }, isi: 'F3F3F3', h: 'center' }); });
    L.sel('F' + r, n ? { f: 'IF(C' + r + '>0,D' + r + '/C' + r + ',"")' } : '', { f: { b: 1 }, isi: 'F3F3F3', h: 'center', num: '0%' });
    var r2 = r + 1;
    L.rentang('A' + r2 + ':D' + r2, { f: { sz: 9 }, isi: 'F3F3F3' }, 'Average Off Rata-rata (keseluruhan kapal)'); L.gabung('A' + r2 + ':D' + r2);
    L.sel('E' + r2, n ? { f: 'ROUND(E' + r + '/' + n + ',1)' } : 0, { isi: 'F3F3F3', h: 'center', num: '0.0' });
    L.sel('A' + (r2 + 2), 'Diekspor dari FLEETIQ ' + tgl(hariIni()) + '. Jumlah Off = Rencana − Realisasi (min. 0); Realisasi % = Realisasi ÷ Rencana; Total Hari Perbaikan = Selesai − Perbaikan.', { f: { i: 1, sz: 8, warna: '666666' } });
    return B.blob('Hari Siap Operasi ' + this.labelPeriode(d.periode));
  },
  blobTahun: function (d) {
    var B = XlsxBuku.buat(), L = B.lembar('HSO ' + d.tahun, { kolom: [5, 24].concat(Array(12).fill(8)).concat([10, 10, 10]), beku: 'C3', lanskap: true });
    var kep = { f: { b: 1 }, isi: 'D9D9D9', h: 'center', tepi: 1, wrap: 1 }, bln = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    L.sel('A1', 'REKAP HARI SIAP OPERASI (HSO) TAHUN ' + d.tahun + ' — REALISASI HARI OPERASI (%)', { f: { b: 1, sz: 12 } });
    ['No', 'Kapal'].concat(bln).concat(['Rencana', 'Realisasi', 'Tahun (%)']).forEach(function (k, i) { L.sel(XlsxBuku.huruf(i) + '2', k, kep); });
    var p = { tepi: 1, h: 'center', num: '0%' };
    d.rows.forEach(function (x, i) {
      var r = 3 + i; L.sel('A' + r, i + 1, { tepi: 1, h: 'center' }); L.sel('B' + r, x.nama_kapal, { tepi: 1 });
      x.bulan.forEach(function (b, j) { L.sel(XlsxBuku.huruf(2 + j) + r, b && b.p != null ? b.p / 100 : '', p); });
      var ada = x.bulan.some(function (b) { return b && b.r != null; });
      L.sel('O' + r, ada ? x.rencana : '', { tepi: 1, h: 'center' }); L.sel('P' + r, ada ? x.realisasi : '', { tepi: 1, h: 'center' }); L.sel('Q' + r, { f: 'IF(O' + r + '>0,P' + r + '/O' + r + ',"")' }, p);
    });
    var akhir = 2 + d.rows.length, rt = akhir + 1;
    L.sel('B' + rt, 'Armada', { f: { b: 1 }, tepi: 1, isi: 'F3F3F3' });
    d.total.forEach(function (t, j) { L.sel(XlsxBuku.huruf(2 + j) + rt, t && t.p != null ? t.p / 100 : '', { f: { b: 1 }, tepi: 1, h: 'center', num: '0%', isi: 'F3F3F3' }); });
    if (d.rows.length) L.bersyarat('C3:Q' + rt, [{ f: 'AND(ISNUMBER(C3),C3<1,C3>0)', isi: 'F4CCCC' }, { f: 'AND(ISNUMBER(C3),C3>=1)', isi: 'B7E1CD' }]);
    return B.blob('Rekap HSO ' + d.tahun);
  },
  dokPdf: function (d) {
    var self = this;
    return { judul: 'Hari Siap Operasi (HSO) ' + this.labelPeriode(d.periode), lanskap: true, nama: 'HSO_' + d.periode,
      meta: [['Periode', this.labelPeriode(d.periode) + ' (' + d.n_hari + ' hari)'], ['Total rencana / realisasi', d.total.rencana + ' / ' + d.total.realisasi + ' hari'], ['Realisasi hari operasi', d.total.persen == null ? '–' : d.total.persen + '%'], ['Jumlah off · rata-rata', d.total.off + ' hari · ' + d.total.rata_off + ' hari/kapal']],
      bagian: [{ judul: 'Operasional & Teknik', tabel: { kepala: ['No', 'Kapal', 'Rencana', 'Realisasi', 'Off', '%', 'Penyebab Off', 'Kerusakan', 'Perbaikan', 'Selesai', 'Hari', 'Bagian', 'Uraian Kerusakan', 'Penyebab', 'Tindak Lanjut', 'Evidence'],
        baris: d.rows.map(function (x, i) { x = self.hitung(Object.assign({}, x)); return [i + 1, x.nama_kapal, x.rencana, x.realisasi, x.off == null ? '' : x.off, x.persen == null ? '' : x.persen + '%', self.SEBAB_XL[x.penyebab_off || ''], self.tglS(x.tgl_kerusakan), self.tglS(x.tgl_perbaikan), self.tglS(x.tgl_selesai), x.hari_perbaikan == null ? '' : x.hari_perbaikan, d.bagian[x.bagian_utama] || '', x.uraian_kerusakan || '', x.penyebab || '', x.tindak_lanjut || '', (x.bukti || []).map(function (b) { return b.nama; }).join(', ')]; }) } }] };
  }
};

Router.daftar('hso', {
  judul: 'Hari Siap Operasi', kerangka: 'tabel',
  muat: function (q) { return q.tampil === 'tahun' ? [['hso.tahun', { tahun: q.tahun || hariIni().slice(0, 4) }]] : [['hso.data', { periode: q.periode || HSO.periodeLalu() }]]; },
  render: function (ctx) {
    var q = ctx.q, tahunan = q.tampil === 'tahun', per = q.periode || HSO.periodeLalu(), th = q.tahun || per.slice(0, 4);
    ctx.st.ubah = ctx.st.per === per ? ctx.st.ubah || {} : {}; ctx.st.per = per;
    return Q(tahunan ? 'hso.tahun' : 'hso.data', tahunan ? { tahun: th } : { periode: per }).then(function (d) {
      if (ctx.basi()) return;
      var boleh = !tahunan && d.boleh && d.boleh.ubah, ubah = ctx.st.ubah;
      var seg = '<div class="segmen mb" role="tablist"><a role="tab" href="#/hso' + qs({ periode: per }) + '" class="' + (!tahunan ? 'aktif' : '') + '">' + ikon('calendar-days', 'ik-s') + 'Bulanan</a>' +
        '<a role="tab" href="#/hso' + qs({ tampil: 'tahun', tahun: th, periode: per }) + '" class="' + (tahunan ? 'aktif' : '') + '">' + ikon('chart-column', 'ik-s') + 'Rekap tahunan</a></div>';
      var filter = tahunan ? '<div class="kartu filter-bar mb"><div class="fld"><label>Tahun</label><select class="in" name="tahun" data-ubah="saring">' + [0, 1, 2, 3].map(function (i) { var y = String(+hariIni().slice(0, 4) - i); return '<option' + (y === th ? ' selected' : '') + '>' + y + '</option>'; }).join('') + '</select></div></div>'
        : '<div class="kartu filter-bar mb"><div class="fld"><label>Bulan</label><input class="in" type="month" name="periode" value="' + esc(per) + '" max="' + hariIni().slice(0, 7) + '" data-ubah="saring"></div>' +
          '<div class="isi-flex"></div>' + (boleh ? '<button class="tbl tbl-utama' + (Object.keys(ubah).length || d.total.terisi < d.rows.length ? '' : ' sembunyi') + '" data-aksi="simpanSemua" id="hsoSimpan">' + ikon('save') + 'Simpan ' + (Object.keys(ubah).length ? 'perubahan (' + Object.keys(ubah).length + ')' : 'semua usulan') + '</button>' : '') + '</div>';
      var isi;
      if (tahunan) isi = HSO.tahunHtml(d);
      else {
        var t = HSO.total(d.rows.map(function (r) { return HSO.hitung(Object.assign({}, r, ubah[r.kapal_id] || {})); }));
        isi = '<div class="grid g5 mb">' + F2.kpi(t.rencana, 'Rencana (hari)') + F2.kpi(t.realisasi, 'Realisasi (hari)') + F2.kpi(t.persen == null ? '–' : angka(t.persen, 1) + '%', 'Realisasi hari operasi', t.persen == null ? '' : t.persen >= 100 ? 'laik' : t.persen >= 90 ? 'syarat' : 'tidak') +
          F2.kpi(t.off, 'Jumlah off (hari)', t.off ? 'syarat' : '') + F2.kpi(angka(t.rata_off, 1), 'Rata-rata off / kapal') + '</div>' +
          (d.total.terisi < d.rows.length ? '<div class="kotak kotak-info mb">' + ikon('info') + '<span><b>' + (d.rows.length - d.total.terisi) + ' kapal masih berupa usulan.</b> Rencana = jumlah hari bulan ini dikurangi hari docking; realisasi = jumlah tanggal yang punya trip di data operasional' + (d.ops_ada ? '' : ' (belum ada data trip bulan ini, isi manual)') + '. Periksa angkanya, lalu klik <b>Simpan semua usulan</b>.</span></div>' : '') +
          HSO.tabel(d, ubah, boleh) +
          '<p class="kecil redup mt-s">Jumlah off = rencana − realisasi (minimal 0). Realisasi hari operasi = realisasi ÷ rencana; merah bila di bawah 100%, hijau bila 100% atau lebih. Klik <b>Teknik</b> untuk mengisi timeline kerusakan, uraian, penyebab, tindak lanjut, dan evidence.</p>';
      }
      ctx.el.innerHTML = '<div class="kepala-hal"><div><h1>Hari Siap Operasi (HSO)</h1><p>Rencana dan realisasi hari operasi kapal per bulan, penyebab off, dan timeline perbaikan.</p></div><div class="baris bungkus"><button class="tbl" data-aksi="ekspor">' + ikon('download') + 'Ekspor</button></div></div>' + seg + filter + isi;
      ctx.aksi.saring = function (el) { var p = Object.assign({}, q); p[el.name] = el.value; ctx.pergi(p); };
      if (tahunan) {
        ctx.aksi.ekspor = function (el) {
          Ekspor.menu(el, function () { return { judul: 'Rekap HSO ' + d.tahun, lanskap: true, nama: 'HSO_' + d.tahun, bagian: [{ tabel: { kepala: ['Kapal', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des', 'Tahun'], baris: d.rows.map(function (r) { return [r.nama_kapal].concat(r.bulan.map(function (b) { return b && b.p != null ? b.p + '%' : ''; })).concat([r.persen == null ? '' : r.persen + '%']); }) } }] }; },
            { modul: 'OPERASIONAL', tambahan: [{ t: 'Rekap HSO tahunan (.xlsx)', ikon: 'file-spreadsheet', tombol: 'Unduh Excel', ket: 'Persentase realisasi per kapal per bulan, berwarna merah/hijau.', fn: function () { unduhBlob(HSO.blobTahun(d), 'Rekap_HSO_' + d.tahun + '.xlsx'); return Promise.resolve(); } }] });
        };
        return;
      }
      var segarTotal = function () {
        var b = $('#hsoSimpan'), n = Object.keys(ubah).length;
        if (b) { b.classList.toggle('sembunyi', !n && d.total.terisi >= d.rows.length); b.innerHTML = ikon('save') + 'Simpan ' + (n ? 'perubahan (' + n + ')' : 'semua usulan'); }
      };
      ctx.aksi.hsoUbah = function (el) {
        var k = el.getAttribute('data-kapal'), r0 = d.rows.filter(function (x) { return x.kapal_id === k; })[0], o = ubah[k] = ubah[k] || {};
        o[el.name] = el.value;
        if (el.name === 'realisasi') o.sumber_realisasi = r0.usulan.realisasi != null && String(el.value) === String(r0.usulan.realisasi) ? 'OPS' : 'MANUAL';
        if (el.classList.contains('hso-sebab')) { Object.keys(HSO.KELAS_SEBAB).forEach(function (x) { el.classList.remove(HSO.KELAS_SEBAB[x]); }); el.classList.add(HSO.KELAS_SEBAB[el.value || '']); }
        var tr = el.closest('tr'), r = HSO.hitung(Object.assign({}, r0, o));
        tr.classList.add('hso-ubah'); tr.children[4].textContent = r.off == null ? '–' : r.off; tr.children[5].outerHTML = HSO.persenSel(r.persen);
        segarTotal();
      };
      ctx.aksi.simpanSemua = function (el) {
        var rows = d.rows.filter(function (r) { return ubah[r.kapal_id] || !r.tersimpan; }).map(function (r) {
          var x = Object.assign({}, r, ubah[r.kapal_id] || {});
          return { kapal_id: r.kapal_id, rencana: x.rencana, realisasi: x.realisasi, penyebab_off: x.penyebab_off || '', sumber_realisasi: x.sumber_realisasi || '' };
        });
        if (!rows.length) return;
        sibuk(el, T('hso.simpanMassal', { periode: per, rows: rows })).then(function (h) { ctx.st.ubah = {}; Toast.ok('HSO ' + HSO.labelPeriode(per) + ' tersimpan untuk ' + h.jumlah + ' kapal.'); ctx.muatUlang(); }).catch(function (er) { Toast.galat(er); });
      };
      ctx.aksi.hsoRinci = function (el) { HSO.rinci(ctx, d, el.getAttribute('data-kapal'), boleh); };
      ctx.aksi.ekspor = function (el) {
        Ekspor.menu(el, function () { return HSO.dokPdf(d); }, { modul: 'OPERASIONAL', ref: 'HSO_' + per, tambahan: [{ t: 'Tabel HSO (.xlsx)', ikon: 'file-spreadsheet', tombol: 'Unduh Excel',
          ket: 'Format contoh tabel Hari Siap Operasi: kepala Operasional & Teknik, % merah/hijau, daftar pilihan Penyebab Off, total, dan rata-rata off.' + (Object.keys(ubah).length ? ' Perubahan yang belum disimpan tidak ikut.' : ''),
          fn: function () { unduhBlob(HSO.blob(d), 'HSO_' + per + '.xlsx'); API.panggil('audit.ekspor', { modul: 'OPERASIONAL', format: 'XLSX', ref: 'HSO_' + per, laporan: 'Hari Siap Operasi', baris: d.rows.length }, { diam: true }).catch(function () { }); return Promise.resolve(); } }] });
      };
    });
  }
});
