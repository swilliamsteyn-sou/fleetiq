/* FLEETIQ v2.6 — Pratinjau laporan sebelum diunduh + penanda tangan (nama & jabatan) yang bisa diubah sebelum ekspor.
 *
 * Alur: tombol ekspor/laporan → pilih format → jendela Pratinjau (dokumen tampil persis seperti hasil unduhan) →
 *        (opsional) ubah nama/jabatan penanda tangan → Unduh.
 * Pratinjau PDF formulir resmi (SPM/KDK) digambar dengan pdf.js (vendor/pdfjs, dimuat hanya saat dibutuhkan);
 * dokumen lain (formulir umum, Defect Report, laporan tabel) ditampilkan sebagai halaman HTML cetaknya.
 *
 * Penanda tangan: perubahan hanya berlaku pada dokumen yang diunduh. Data inspeksi, kode QR, dan halaman verifikasi tidak berubah.
 * Bila tidak ada yang diubah, berkas hasil ekspor identik dengan v2.5 (Pengesahan.olah tidak menyentuh data). */
'use strict';

var Pengesahan = {
  /** { id, ov } selama jendela pratinjau terbuka; ov = { PERAN: { nama?, jabatan? } } hanya isian yang diubah pengguna. */
  aktif: null,
  _kunci: function (id) { return 'fiq_ttd:' + id; },
  ingat: function (id) { try { return JSON.parse(localStorage.getItem(this._kunci(id)) || '{}') || {}; } catch (e) { return {}; } },
  simpan: function (id, ov) { try { if (Object.keys(ov || {}).length) localStorage.setItem(this._kunci(id), JSON.stringify(ov)); else localStorage.removeItem(this._kunci(id)); } catch (e) { } },
  /** Salinan data laporan dengan penanda tangan pengganti (bila ada). d asli (cache) tidak diubah. */
  olah: function (d) {
    var a = this.aktif, x0 = d && d.inspeksi;
    if (!a || !x0 || String(x0.inspeksi_id) !== String(a.id) || !a.ov || !Object.keys(a.ov).length) return d;
    var o = a.ov, c = Object.assign({}, d), x = c.inspeksi = Object.assign({}, x0), v = function (p, f) { return o[p] && o[p][f] != null ? String(o[p][f]) : null; };
    if (v('PEMERIKSA', 'nama') != null) x.pelaksana_nama = v('PEMERIKSA', 'nama');
    if (v('PEMERIKSA', 'jabatan') != null) c.pelaksana_jabatan = v('PEMERIKSA', 'jabatan');
    if (v('NAKHODA', 'nama') != null) { x.nakhoda = v('NAKHODA', 'nama'); c.diketahui_nama = v('NAKHODA', 'nama'); }
    if (v('PENYETUJU', 'nama') != null) c.disetujui_nama = v('PENYETUJU', 'nama');
    if (v('PENYETUJU', 'jabatan') != null) c.disetujui_jabatan = v('PENYETUJU', 'jabatan');
    if (v('KKM', 'nama') != null) x.kkm = v('KKM', 'nama');
    if (v('MUALIM_1', 'nama') != null) x.mualim_1 = v('MUALIM_1', 'nama');
    c._ttd = o;
    return c;
  },
  /** Jabatan pengganti untuk peran p pada data d (sudah diolah), atau def. */
  jab: function (d, p, def) { var o = d && d._ttd && d._ttd[p]; return o && o.jabatan != null ? o.jabatan : def; },
  nama: function (d, p, def) { var o = d && d._ttd && d._ttd[p]; return o && o.nama != null ? o.nama : def; },

  /** Daftar penanda tangan yang tercetak pada formulir jenis `jenis` (nilai bawaan sebelum diubah).
   *  Butir: { p: peran/kunci, label, nama, jabatan, jabTetap: bool (jabatan tidak dicetak / tidak bisa diubah) } */
  slot: function (jenis, d, m) {
    var x = d.inspeksi || {}, k = d.kapal || {}, pendek = String(k.nama_kapal || '').replace(/^KMP\.?\s*/i, '');
    if (jenis === 'KDK2') return this.slot('KDK', Object.assign({}, d, { disetujui_nama: '' }));   // formulir umum tata letak KDK: hanya Pelaksana & Mengetahui
    if (jenis === 'KDK') return [
      { p: 'PEMERIKSA', label: 'Pelaksana', nama: x.pelaksana_nama || '', jabatan: 'Manager Teknik' },
      { p: 'NAKHODA', label: 'Mengetahui (Nakhoda)', nama: x.nakhoda || d.diketahui_nama || '', jabatan: 'Nakhoda' }
    ].concat(d.disetujui_nama ? [{ p: 'PENYETUJU', label: 'Mengetahui pada Laporan TF-101.00.03', nama: d.disetujui_nama, jabatan: d.disetujui_jabatan || 'Penyetuju' }] : []);
    if (jenis === 'SPM') return [
      { p: 'PEMERIKSA', label: 'Pemeriksa', nama: x.pelaksana_nama || '', jabatan: d.pelaksana_jabatan || 'Pemeriksa' },
      { p: 'NAKHODA', label: 'Nakhoda', nama: x.nakhoda || d.diketahui_nama || '', jabatan: 'KMP. ' + pendek },
      { p: 'PENYETUJU', label: 'Mengetahui', nama: d.disetujui_nama || '', jabatan: '', jabTetap: true }
    ];
    if (jenis === 'DOK') return [
      { p: 'PEMERIKSA', label: 'Dilaksanakan oleh', nama: x.pelaksana_nama || '', jabatan: d.pelaksana_jabatan || '' },
      { p: 'NAKHODA', label: 'Diketahui (Nakhoda)', nama: d.diketahui_nama || x.nakhoda || '', jabatan: 'Nakhoda' },
      { p: 'PENYETUJU', label: 'Disetujui', nama: d.disetujui_nama || '', jabatan: d.disetujui_jabatan || 'Marine Superintendent' }
    ];
    // UMUM / DEFECT: mengikuti daftar penanda tangan pada model cetak (editor Template Formulir)
    return ((m && m.ttd) || []).map(function (t, i) { return { p: t.peran && t.peran !== 'LAINNYA' ? t.peran : 'LAIN' + i, label: t.label || ('Penanda tangan ' + (i + 1)), nama: t.nama || '', jabatan: t.jabatan || '' }; });
  }
};

var Pratinjau = {
  _pdfjs: null,
  /** Selama jendela terbuka, data laporan & foto bukti diambil sekali saja (ketik nama tidak memanggil server berulang). */
  sesi: null,
  memo: function (kunci, fn) {
    var s = this.sesi; if (!s) return fn();
    if (!s[kunci]) { s[kunci] = Promise.resolve().then(fn); s[kunci].catch(function () { delete s[kunci]; }); }
    return s[kunci];
  },
  /** Data laporan inspeksi (selalu segar dari server di luar jendela pratinjau). */
  laporan: function (id) { return this.memo('lap:' + id, function () { return Q('inspeksi.laporan', { id: id }, { paksa: true }); }); },
  /** pdf.js (ES module) dimuat sekali, hanya saat pratinjau PDF pertama dibuka. */
  pdfjs: function () {
    if (this._pdfjs) return this._pdfjs;
    var v = typeof VERSI !== 'undefined' ? VERSI : '', dasar = new URL('./vendor/pdfjs/', location.href).href;
    this._pdfjs = import(dasar + 'pdf.min.js?v=' + v).then(function (lib) {
      lib.GlobalWorkerOptions.workerSrc = dasar + 'pdf.worker.min.js?v=' + v;
      return lib;
    });
    this._pdfjs.catch(function () { Pratinjau._pdfjs = null; });
    return this._pdfjs;
  },

  /**
   * Buka jendela pratinjau.
   * o: { judul, format: [{ k, t, ikon, ket?, jenisTtd?, render(): Promise<{html}|{pdf:Blob}>, unduh(): Promise, langsung? }],
   *      awal: k, ttd: { id, data(): Promise<d>, model?(k): Promise<m> } | null }
   */
  buka: function (o) {
    this.sesi = {};
    var self = this, F = o.format, pilih = F.filter(function (f) { return f.k === o.awal; })[0] || F[0];
    var id = o.ttd && o.ttd.id, ov = id ? Pengesahan.ingat(id) : {}, slot = [], nomor = 0, url = null;
    var segmen = F.length > 1 ? '<div class="pv-format" role="tablist" aria-label="Format">' + F.map(function (f) { return '<button type="button" role="tab" data-aksi="format" data-k="' + esc(f.k) + '">' + ikon(f.ikon || 'file-text') + '<span>' + esc(f.t) + '</span></button>'; }).join('') + '</div>' : '';
    var rec = Laci.buka({
      judul: 'Pratinjau · ' + (o.judul || 'Laporan'), lebar: 'sangat-lebar pv-modal',
      isi: '<div class="pv-tata">' +
        '<aside class="pv-sisi">' + segmen +
          (o.ttd ? '<details class="pv-ttd" open><summary>' + ikon('pencil') + '<b>Penanda tangan</b><small data-ttd-ringkas></small></summary><div data-ttd-isi><div class="redup kecil">Memuat…</div></div>' +
            '<p class="pv-catatan">Perubahan hanya untuk dokumen yang diunduh. Data inspeksi, kode QR, dan halaman verifikasi tidak berubah.</p></details>' : '') +
          '<div class="pv-info" data-info></div>' +
        '</aside>' +
        '<section class="pv-kanvas" data-kanvas aria-live="polite"><div class="pv-muat">' + ikon('refresh-cw') + ' Menyiapkan pratinjau…</div></section>' +
      '</div>',
      kaki: '<span class="pv-kaki-info redup kecil" data-kaki-info></span><button class="tbl" data-aksi="tutup">Tutup</button><button class="tbl tbl-utama" data-aksi="unduh">' + ikon('download') + '<span data-unduh-teks>Unduh</span></button>',
      saatTutup: function () { Pengesahan.aktif = null; self.sesi = null; if (url) URL.revokeObjectURL(url); },
      aksi: {
        format: function (b) { var f = F.filter(function (x) { return x.k === b.getAttribute('data-k'); })[0]; if (f && f !== pilih) { pilih = f; segarkanFormat(); } },
        unduh: function (b) {
          Pengesahan.aktif = id ? { id: id, ov: ov } : null;
          sibuk(b, Promise.resolve().then(function () { return pilih.unduh(); })).then(function () { if (id) Pengesahan.simpan(id, ov); if (pilih.tutupSesudah !== false) rec.tutup(); })
            .catch(function (e) { Toast.galat(e); });
        },
        kembalikan: function () { ov = {}; if (id) Pengesahan.simpan(id, ov); gambarTtd(); render(); }
      }
    });
    rec.el.classList.add('pv-lapis');
    var kanvas = $('[data-kanvas]', rec.el), dataD = null;
    var tandaFormat = function () {
      $$('.pv-format button', rec.el).forEach(function (b) { var on = b.getAttribute('data-k') === pilih.k; b.classList.toggle('aktif', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
      $('[data-unduh-teks]', rec.el).textContent = pilih.tombol || ('Unduh ' + pilih.t.replace(/^.*\((.*)\)$/, '$1'));
      $('[data-info]', rec.el).innerHTML = pilih.ket ? '<div class="kotak kotak-info">' + ikon('info') + '<span>' + esc(pilih.ket) + '</span></div>' : '';
    };
    var gambarTtd = function () {
      var w = $('[data-ttd-isi]', rec.el); if (!w) return;
      if (!slot.length) { w.innerHTML = '<p class="redup kecil">Format ini tidak memuat blok tanda tangan.</p>'; $('[data-ttd-ringkas]', rec.el).textContent = ''; return; }
      w.innerHTML = slot.map(function (s, i) {
        var u = ov[s.p] || {}, nm = u.nama != null ? u.nama : s.nama, jb = u.jabatan != null ? u.jabatan : s.jabatan;
        return '<div class="pv-ttd-baris' + (u.nama != null || u.jabatan != null ? ' diubah' : '') + '"><div class="pv-ttd-label">' + esc(s.label) + '</div>' +
          '<div class="fld"><label class="kecil" for="pvn' + i + '">Nama</label><input class="in" id="pvn' + i + '" data-ttd="' + esc(s.p) + '" data-f="nama" value="' + esc(nm) + '" placeholder="(kosong: garis titik-titik)" autocomplete="off"></div>' +
          '<div class="fld"><label class="kecil" for="pvj' + i + '">Jabatan</label><input class="in" id="pvj' + i + '" data-ttd="' + esc(s.p) + '" data-f="jabatan" value="' + esc(jb) + '"' + (s.jabTetap ? ' disabled title="Jabatan tidak dicetak pada formulir ini"' : '') + ' autocomplete="off"></div></div>';
      }).join('') + (Object.keys(ov).length ? '<button type="button" class="tbl tbl-hantu tbl-kecil" data-aksi="kembalikan">' + ikon('rotate-ccw') + 'Kembalikan bawaan</button>' : '');
      var n = Object.keys(ov).length; $('[data-ttd-ringkas]', rec.el).textContent = n ? n + ' diubah' : '';
    };
    var render = debounce(function () {
      var no = ++nomor; Pengesahan.aktif = id ? { id: id, ov: ov } : null;
      kanvas.classList.add('memuat');
      Promise.resolve().then(function () { return pilih.render(); }).then(function (h) {
        if (no !== nomor) return;
        kanvas.classList.remove('memuat');
        if (h && h.pdf) return self.gambarPdf(kanvas, h.pdf, function (u) { if (url) URL.revokeObjectURL(url); url = u; });
        if (h && h.html != null) return self.gambarHtml(kanvas, h.html, h.lanskap);
        kanvas.innerHTML = '<div class="kosong">' + ikon('file-text', 'ik-xl') + '<p>Pratinjau tidak tersedia untuk format ini.</p></div>';
      }).catch(function (e) { if (no !== nomor) return; kanvas.classList.remove('memuat'); kanvas.innerHTML = '<div class="kotak kotak-galat">' + ikon('circle-alert') + '<span>' + esc(e && e.message || e) + '</span></div>'; });
    }, 450);
    var muatSlot = function () {
      if (!o.ttd) return Promise.resolve();
      return Promise.resolve(dataD || o.ttd.data()).then(function (d) {
        dataD = d; Pengesahan.aktif = { id: id, ov: {} };      // bawaan dihitung dari data asli
        return Promise.resolve(pilih.jenisTtd === 'UMUM' || pilih.jenisTtd === 'DEFECT' ? o.ttd.model(pilih.jenisTtd) : null).then(function (m) {
          slot = pilih.jenisTtd ? Pengesahan.slot(pilih.jenisTtd, d, m) : [];
          gambarTtd();
        });
      }).catch(function () { slot = []; gambarTtd(); });
    };
    var segarkanFormat = function () { tandaFormat(); muatSlot().then(render); };
    var ketik = function (inp) {
      var s = slot.filter(function (z) { return z.p === inp.getAttribute('data-ttd'); })[0]; if (!s) return;
      var f = inp.getAttribute('data-f'), bawaan = s[f] || '', u = ov[s.p] || {};
      if (inp.value === bawaan) delete u[f]; else u[f] = inp.value;
      if (Object.keys(u).length) ov[s.p] = u; else delete ov[s.p];
      inp.closest('.pv-ttd-baris').classList.toggle('diubah', !!ov[s.p]);
      $('[data-ttd-ringkas]', rec.el).textContent = Object.keys(ov).length ? Object.keys(ov).length + ' diubah' : '';
      if (Object.keys(ov).length && !$('[data-aksi=kembalikan]', rec.el)) $('[data-ttd-isi]', rec.el).insertAdjacentHTML('beforeend', '<button type="button" class="tbl tbl-hantu tbl-kecil" data-aksi="kembalikan">' + ikon('rotate-ccw') + 'Kembalikan bawaan</button>');
      render();
    };
    rec.el.addEventListener('input', function (e) { if (e.target.matches('[data-ttd]')) ketik(e.target); });
    if (window.innerWidth <= 767) { var dt = $('.pv-ttd', rec.el); if (dt) dt.open = false; }
    segarkanFormat();
    return rec;
  },

  /** HTML cetak → iframe ber-skala selebar kertas A4 (tampil sama di laptop & HP). */
  gambarHtml: function (wadah, html, lanskap) {
    var lebar = lanskap ? 1123 : 794;
    var gaya = '<style>@media screen{html{background:#e7e4e0}body{background:#fff;width:' + lebar + 'px;min-height:200px;margin:0 auto!important;padding:38px 42px!important;box-sizing:border-box;box-shadow:0 2px 14px rgba(0,0,0,.18)}}</style>';
    var isi = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, gaya + '</head>') : gaya + html;
    wadah.innerHTML = '<div class="pv-html"><iframe title="Pratinjau dokumen" sandbox="allow-same-origin"></iframe></div>';
    var fr = $('iframe', wadah), bung = fr.parentNode;
    var ukur = function () {
      try {
        var doc = fr.contentDocument; if (!doc || !doc.body) return;
        var w = wadah.clientWidth - 24, sk = Math.min(1, w / (lebar + 40)), h = Math.max(doc.documentElement.scrollHeight, doc.body.scrollHeight) + 20;
        fr.style.width = (lebar + 40) + 'px'; fr.style.height = h + 'px'; fr.style.transform = 'scale(' + sk + ')';
        bung.style.height = Math.ceil(h * sk) + 'px'; bung.style.width = Math.ceil((lebar + 40) * sk) + 'px';
      } catch (e) { }
    };
    fr.addEventListener('load', function () { ukur(); setTimeout(ukur, 300); var gs = fr.contentDocument && fr.contentDocument.images; if (gs) Array.prototype.forEach.call(gs, function (g) { g.addEventListener('load', ukur); }); });
    fr.srcdoc = isi;
    if (!wadah._pvUkur) { wadah._pvUkur = true; window.addEventListener('resize', debounce(function () { var f = $('.pv-html iframe', wadah); if (f) f.dispatchEvent(new Event('load')); }, 150)); }
  },

  /** PDF → kanvas per halaman (pdf.js). Gagal memuat pdf.js: tampilkan PDF bawaan peramban bila bisa. */
  gambarPdf: function (wadah, blob, simpanUrl) {
    var u = URL.createObjectURL(blob); simpanUrl(u);
    return blob.arrayBuffer().then(function (buf) {
      return Pratinjau.pdfjs().then(function (lib) {
        return lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, standardFontDataUrl: new URL('./vendor/pdfjs/standard_fonts/', location.href).href }).promise;
      }).then(function (pdf) {
        wadah.innerHTML = '<div class="pv-pdf" data-hal></div><div class="pv-hal-info redup kecil">' + pdf.numPages + ' halaman · <a href="' + u + '" target="_blank" rel="noopener">buka di tab baru</a></div>';
        var hal = $('[data-hal]', wadah), w = Math.min(900, wadah.clientWidth - 24), dpr = Math.min(2, window.devicePixelRatio || 1);
        var urut = Promise.resolve();
        for (var i = 1; i <= pdf.numPages; i++) (function (n) {
          var kv = document.createElement('canvas'); kv.className = 'pv-halaman'; kv.setAttribute('aria-label', 'Halaman ' + n); hal.appendChild(kv);
          urut = urut.then(function () {
            if (!kv.isConnected) return;
            return pdf.getPage(n).then(function (pg) {
              var v0 = pg.getViewport({ scale: 1 }), sk = w / v0.width, vp = pg.getViewport({ scale: sk * dpr });
              kv.width = Math.round(vp.width); kv.height = Math.round(vp.height); kv.style.width = Math.round(vp.width / dpr) + 'px'; kv.style.height = Math.round(vp.height / dpr) + 'px';
              return pg.render({ canvasContext: kv.getContext('2d'), viewport: vp }).promise;
            });
          });
        })(i);
        return urut;
      });
    }).catch(function () {
      wadah.innerHTML = '<div class="pv-html"><iframe title="Pratinjau PDF" src="' + u + '" style="width:100%;height:75vh;border:0;background:#fff"></iframe></div>' +
        '<div class="pv-hal-info redup kecil">Pratinjau memakai penampil PDF peramban. Bila kosong, <a href="' + u + '" target="_blank" rel="noopener">buka di tab baru</a>.</div>';
    });
  }
};
if (typeof module !== 'undefined') module.exports = { Pengesahan: Pengesahan, Pratinjau: Pratinjau };
