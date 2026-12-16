/* FLEETIQ v2.13 — bantuan pengisian checklist (dipakai halaman isian inspeksi):
 *  • Cari item: ketik nomor atau kata (mis. "D.1.a", "life jacket", "sekoci") → langsung lompat ke item, tanpa menelusuri item satu per satu.
 *    Saringan cepat: item rawan temuan (pernah jadi temuan di kapal ini / armada), belum dijawab, tidak memenuhi.
 *  • Sub-bagian: setiap Section dipecah per sub-bagian (mis. D.1 LSA, D.2 FFA) di navigasi kiri dan chip di atas daftar.
 *  • VOTE Section 1 Data Umum: terisi dari Spesifikasi Utama Kapal; perbedaan bisa dikirim balik ke data kapal.
 *  • VOTE B.1 / B.3.b: kolom tanggal terbit / expired / diterbitkan oleh (last update / due); B.2: tabel sertifikat kru per jabatan
 *    seperti formulir Excel VOTE, terisi dari data kru on board. */
'use strict';

var VoteIsi = {
  /* ---------------- struktur sub-bagian ---------------- */
  siapkan: function (S) {
    var it = S.it, anak = {}, sub = {}, lv = {};
    Object.keys(it).forEach(function (k) { var i = it[k]; if (i.ind) (anak[i.ind] = anak[i.ind] || []).push(k); });
    S.subDari = {}; S.subAnak = {}; S.subAkar = {};
    S.urutB.forEach(function (b) {
      var items = S.perB[b] || [], akar = items.filter(function (i) { return i.t === 'HEADER' && (!i.ind || !it[i.ind]); })[0];
      S.subAkar[b] = akar ? akar.k : '';
      S.subAnak[b] = items.filter(function (i) { return i.t === 'HEADER' && akar && i.ind === akar.k; }).map(function (i) { return i.k; });
    });
    // rantai induk tiap item (untuk saring sub-bagian & jalur hasil cari)
    S.rantai = function (k) { var r = [], i = it[k], n = 0; while (i && i.ind && it[i.ind] && n++ < 12) { r.unshift(i.ind); i = it[i.ind]; } return r; };
    S.anakHeader = function (h) { return (anak[h] || []).filter(function (k) { return it[k] && it[k].t === 'HEADER'; }); };
    S.dalamSub = function (k, h) { return k === h || S.rantai(k).indexOf(h) >= 0; };
    S.sub = S.sub || {};
  },
  hitungSub: function (S, h) {
    var n = 0, tot = 0, nok = 0;
    Object.keys(S.it).forEach(function (k) { var i = S.it[k]; if (i.t === 'HEADER' || !S.dalamSub(k, h)) return; tot++; var j = S.jw[k]; if (Inspeksi.dijawab(i, j)) n++; if (Inspeksi.nilai(i, j) === 'NOK') nok++; });
    return { n: n, tot: tot, nok: nok };
  },
  navSub: function (S, b) {
    if (!S.subAnak || S.aktif !== b || !(S.subAnak[b] || []).length) return '';
    var pilih = S.sub[b] || '';
    return '<div class="sub-nav">' + S.subAnak[b].map(function (h) {
      var i = S.it[h], c = VoteIsi.hitungSub(S, h);
      return '<a href="#" data-aksi="subPilih" data-b="' + esc(b) + '" data-h="' + esc(h) + '" class="' + (pilih && S.dalamSub(pilih, h) ? 'aktif' : '') + '"><span class="potong">' + esc((i.no ? i.no + ' ' : '') + i.u) + '</span> <span class="redup">' + c.n + '/' + c.tot + '</span>' + (c.nok ? ' <span style="color:var(--brick)">' + c.nok + '</span>' : '') + '</a>';
    }).join('') + '</div>';
  },
  chipSub: function (S, b) {
    var akar = S.subAnak && S.subAnak[b]; if (!akar || !akar.length) return '';
    var pilih = S.sub[b] || '', baris = function (daftar, aktifDi) {
      return '<div class="sub-bagian">' + daftar.map(function (h) { var i = S.it[h], c = VoteIsi.hitungSub(S, h); return '<button type="button" data-aksi="subPilih" data-b="' + esc(b) + '" data-h="' + esc(h) + '" class="' + (aktifDi(h) ? 'aktif' : '') + '">' + esc(i.no || '') + ' ' + esc(String(i.u).slice(0, 38)) + '<span class="n">' + c.n + '/' + c.tot + '</span></button>'; }).join('') + '</div>';
    };
    var h = '<div class="sub-bagian"><button type="button" data-aksi="subPilih" data-b="' + esc(b) + '" data-h="" class="' + (!pilih ? 'aktif' : '') + '">Semua sub-bagian</button></div>' + baris(akar, function (x) { return pilih && S.dalamSub(pilih, x); });
    // tingkat berikutnya: anak header dari sub-bagian terpilih
    if (pilih) { var r = S.rantai(pilih).concat([pilih]), lv2 = r.filter(function (x) { return akar.indexOf(x) >= 0; })[0]; var anak = lv2 ? S.anakHeader(lv2) : []; if (anak.length) h += baris(anak, function (x) { return S.dalamSub(pilih, x); }); }
    return h;
  },
  saringSub: function (S, b, items) {
    var h = S.sub[b]; if (!h || !S.it[h]) return items;
    return items.filter(function (i) { return S.dalamSub(i.k, h); });
  },

  /* ---------------- pencarian ---------------- */
  rawan: function (S, k) { var r = (S.d.rawan || {})[k] || (S.d.vote && S.d.vote.rawan || {})[k], tc = S.d.tercatat && S.d.tercatat[k]; return r || tc ? { k: r ? r.k : 0, a: r ? r.a : 0, buka: !!tc || (r && r.s === 'BUKA') } : null; },
  lencanaRawan: function (S, k) {
    var r = this.rawan(S, k); if (!r) return '';
    var t = r.buka ? 'Temuan terbuka di kapal ini' : [r.k ? 'Pernah temuan di kapal ini ' + r.k + '×' : '', r.a ? r.a + ' kapal lain' : ''].filter(Boolean).join(' · ');
    return '<span class="rawan' + (r.buka ? ' buka' : '') + '" title="Item ini sering menjadi temuan">' + ikon('triangle-alert', 'ik-s') + esc(t) + '</span>';
  },
  belum: function (S, k) { var i = S.it[k]; return i.t !== 'HEADER' && (DINILAI[i.t] || !!(S.d.vote && S.d.vote.umum && S.d.vote.umum[k])) && !Inspeksi.dijawab(i, S.jw[k]); },
  hitungBar: function (S) {
    var c = { rawan: 0, belum: 0, nok: 0 };
    Object.keys(S.it).forEach(function (k) { var i = S.it[k]; if (i.t === 'HEADER') return; if (VoteIsi.rawan(S, k)) c.rawan++; if (VoteIsi.belum(S, k)) c.belum++; if (Inspeksi.nilai(i, S.jw[k]) === 'NOK') c.nok++; });
    return c;
  },
  /** Perbarui angka pada tombol saringan cepat (dipanggil setiap ringkasan inspeksi digambar ulang). */
  segarkanBar: function (S) {
    var w = S.ctx && $('[data-cari-wadah]', S.ctx.el); if (!w) return; var c = this.hitungBar(S);
    $$('[data-aksi="saringCepat"]', w).forEach(function (b) { var l = $('.lencana', b); if (l) l.textContent = c[b.getAttribute('data-v')]; });
  },
  barCari: function (S) {
    var c = this.hitungBar(S), nR = c.rawan, nB = c.belum, nN = c.nok;
    return '<div class="vote-cari kartu" data-cari-wadah><div class="kartu-isi"><div class="baris-cari"><div class="in-ikon isi-flex" style="flex:1 1 280px">' + ikon('search', 'ik-s') +
      '<input class="in" type="search" data-ketik="cariItem" data-cari placeholder="Cari nomor atau kata: D.1.a, sekoci, APAR…" autocomplete="off" aria-label="Cari item checklist"></div>' +
      '<button type="button" class="tbl tbl-kecil" data-aksi="saringCepat" data-v="rawan"' + (nR ? '' : ' disabled') + '>' + ikon('triangle-alert', 'ik-s') + 'Rawan<span class="lbl-pj"> temuan</span> <span class="lencana">' + nR + '</span></button>' +
      '<button type="button" class="tbl tbl-kecil" data-aksi="saringCepat" data-v="belum">' + ikon('circle-dot', 'ik-s') + 'Belum<span class="lbl-pj"> dijawab</span> <span class="lencana">' + nB + '</span></button>' +
      '<button type="button" class="tbl tbl-kecil" data-aksi="saringCepat" data-v="nok"' + (nN ? '' : ' disabled') + '>' + ikon('circle-x', 'ik-s') + '<span class="lbl-pj">Tidak memenuhi</span><span class="lbl-pd">NOK</span> <span class="lencana">' + nN + '</span></button></div>' +
      '<div class="vote-hasil sembunyi" data-hasil role="listbox"></div></div></div>';
  },
  norm: function (s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); },
  indeks: function (S) {
    if (S._idx) return S._idx;
    var self = this;
    S._idx = Object.keys(S.it).map(function (k) {
      var i = S.it[k], jalur = S.rantai ? S.rantai(k).filter(function (h) { return h !== S.subAkar[i.b]; }).map(function (h) { return S.it[h] ? (S.it[h].no ? S.it[h].no + ' ' : '') + S.it[h].u : ''; }) : [];
      return { k: k, no: self.norm(i.no), teks: self.norm((i.no || '') + ' ' + i.u + ' ' + jalur.join(' ')), uraian: self.norm(i.u), jalur: jalur, i: i };
    });
    return S._idx;
  },
  /** Padanan istilah Indonesia ↔ Inggris yang lazim di checklist (kata yang diketik inspektor bisa berbeda dengan bahasa formulir). */
  SINONIM: [['sekoci', 'lifeboat', 'life boat', 'rescue boat'], ['rakit', 'liferaft', 'life raft'], ['pelampung', 'lifebuoy', 'life buoy', 'life jacket', 'lifejacket'],
    ['jaket', 'jacket'], ['apar', 'pemadam', 'fire extinguisher', 'extinguisher'], ['kebakaran', 'fire', 'pemadam'], ['hidran', 'hydrant'], ['selang', 'hose'],
    ['darurat', 'emergency'], ['kemudi', 'steering', 'tiller'], ['jangkar', 'anchor'], ['mesin', 'engine', 'machinery'], ['pompa', 'pump'], ['lampu', 'light', 'lamp'],
    ['radio', 'gmdss', 'vhf'], ['apd', 'ppe'], ['p3k', 'first aid', 'medical'], ['kru', 'crew', 'awak'], ['sertifikat', 'certificate', 'sertifikasi'],
    ['buku', 'book', 'log'], ['latihan', 'drill'], ['berkumpul', 'muster', 'assembly'], ['tangga', 'ladder'], ['pintu', 'door'], ['kedap', 'watertight'],
    ['sampah', 'garbage'], ['minyak', 'oil'], ['limbah', 'waste', 'sewage'], ['kendaraan', 'vehicle', 'car deck'], ['penumpang', 'passenger']],
  _sin: null,
  varian: function (t) {
    if (!this._sin) { var m = this._sin = {}, self = this; this.SINONIM.forEach(function (g) { g.forEach(function (w) { m[self.norm(w)] = g.map(self.norm); }); }); }
    var hasil = [t]; Object.keys(this._sin).forEach(function (w) { if (w === t || (t.length >= 4 && w.indexOf(t) === 0)) hasil = hasil.concat(this._sin[w]); }, this);
    return hasil.filter(function (v, i, a) { return a.indexOf(v) === i; });
  },
  cari: function (S, q) {
    q = this.norm(q).trim(); if (!q) return [];
    var self = this, tok = q.split(/\s+/).filter(Boolean), nomor = /^[a-z]\.?[\d.a-z]*$/.test(q) && /\d|\./.test(q);
    var vr = tok.map(function (t) { return nomor ? [t] : self.varian(t); });
    return this.indeks(S).map(function (x) {
      if (!vr.every(function (v) { return v.some(function (t) { return x.teks.indexOf(t) >= 0; }); })) return null;
      var skor = (nomor && x.no.indexOf(q) === 0 ? 100 - x.no.length : 0) + (x.uraian.indexOf(q) >= 0 ? 30 : 0) + (x.i.t === 'HEADER' ? 5 : 0) + tok.filter(function (t) { return x.uraian.indexOf(t) >= 0; }).length * 4;
      return { x: x, skor: skor };
    }).filter(Boolean).sort(function (a, b) { return b.skor - a.skor; }).slice(0, 40).map(function (r) { return r.x; });
  },
  saringCepat: function (S, v) {
    return this.indeks(S).filter(function (x) {
      var i = x.i; if (i.t === 'HEADER') return false;
      if (v === 'rawan') return !!VoteIsi.rawan(S, x.k);
      if (v === 'belum') return VoteIsi.belum(S, x.k);
      if (v === 'nok') return Inspeksi.nilai(i, S.jw[x.k]) === 'NOK';
      return false;
    }).sort(function (a, b) { if (v !== 'rawan') return 0; var ra = VoteIsi.rawan(S, a.k), rb = VoteIsi.rawan(S, b.k); return (rb.buka - ra.buka) || (rb.k - ra.k) || (rb.a - ra.a); }).slice(0, 80);
  },
  hasilHtml: function (S, rows, q, judul) {
    if (!rows.length) return '<div class="kosong">' + (q ? 'Tidak ada item yang cocok dengan "' + esc(q) + '".' : 'Tidak ada item.') + '</div>';
    var tok = this.norm(q).trim().split(/\s+/).filter(function (t) { return t.length > 1; });
    var tanda = function (s) { var h = esc(s); tok.forEach(function (t) { h = h.replace(new RegExp('(' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'), '<mark>$1</mark>'); }); return h; };
    return (judul ? '<div class="kosong"><b>' + esc(judul) + '</b> · ' + rows.length + ' item</div>' : '') + rows.map(function (x, n) {
      var i = x.i, j = S.jw[x.k], c = Inspeksi.nilai(i, j);
      var st = i.t === 'HEADER' ? '<span class="lencana">sub-bagian</span>' : c === 'NOK' ? '<span class="pil p-tidak">Tidak memenuhi</span>' : Inspeksi.dijawab(i, j) ? '<span class="pil p-laik">Terjawab</span>' : '<span class="pil p-abu">Belum</span>';
      return '<button type="button" role="option" data-aksi="keItem" data-k="' + esc(x.k) + '" class="' + (n === 0 ? 'aktif' : '') + '"><span class="no">' + esc(i.no || '') + '</span><span>' + tanda(i.u) +
        '<span class="jalur">' + esc((S.namaB[i.b] || i.b) + (x.jalur.length ? ' › ' + x.jalur.slice(-2).join(' › ') : '')) + '</span>' + (i.t !== 'HEADER' ? VoteIsi.lencanaRawan(S, x.k) : '') + '</span>' + st + '</button>';
    }).join('');
  },
  /** Lompat ke item / sub-bagian. */
  keItem: function (S, k) {
    var it = S.it[k]; if (!it) return;
    S.aktif = it.b;
    if (it.t === 'HEADER') { S.sub[it.b] = S.subAkar[it.b] === k ? '' : k; if (S.mode === 'fokus') S.mode = 'daftar'; }
    else {
      if (S.sub[it.b] && !S.dalamSub(k, S.sub[it.b])) S.sub[it.b] = '';
      var nyata = S.perB[it.b].filter(function (i) { return i.t !== 'HEADER'; }); S.fi[it.b] = Math.max(0, nyata.indexOf(it));
    }
    HalIns.gambarNav(S); HalIns.gambarKonten(S); HalIns.gambarKaki(S);
    setTimeout(function () { var el = S.ctx.el.querySelector('[data-item="' + k + '"]'); if (el) { window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.pageYOffset - Math.max(90, (window.innerHeight - el.offsetHeight) / 3)) }); var f = el.querySelector('input:not([type=hidden]),textarea,select,button'); if (f && f.focus) f.focus({ preventScroll: true }); el.classList.add('sorot-cari'); setTimeout(function () { el.classList.remove('sorot-cari'); }, 1800); var f = el.querySelector('button[data-aksi="pilih"]:not([disabled]), input, textarea'); if (f && !S.ro) try { f.focus({ preventScroll: true }); } catch (e) { } } }, 40);
  },

  /* ---------------- VOTE: Data Umum & isian tambahan ---------------- */
  vote: function (S) { return S.d.inspeksi.jenis_inspeksi === 'VOTE' && S.d.vote; },
  nilaiJawab: function (i, j) { j = j || {}; return i.t === 'TEKS' ? j.t || '' : j.v || j.a || ''; },
  sama: function (a, b) { a = String(a == null ? '' : a).trim(); b = String(b == null ? '' : b).trim(); if (a === b) return true; if (a !== '' && b !== '' && !isNaN(Number(a.replace(',', '.'))) && !isNaN(Number(b))) return Number(a.replace(',', '.')) === Number(b); return a.toLowerCase() === b.toLowerCase(); },
  tampilNilai: function (i, v) { return i.t === 'TANGGAL' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? tgl(v) : v; },
  umumHtml: function (S, it, j) {
    var V = this.vote(S), u = V && V.umum[it.k]; if (!u) return '';
    var isi = this.nilaiJawab(it, j), beda = u.v !== '' && isi !== '' && !this.sama(isi, u.v);
    if (u.v === '' && !u.ket) return '<div class="vx-sumber">' + ikon('info', 'ik-s') + (u.ubah ? 'Belum ada di Spesifikasi Utama Kapal — isian ini dapat dikirim ke data kapal.' : 'Belum ada di data sistem.') + '</div>';
    return '<div class="vx-sumber">' + ikon('ship', 'ik-s') + '<span>' + (u.ubah ? 'Spesifikasi Utama Kapal' : 'Data sistem') + ': <b>' + esc(this.tampilNilai(it, u.v) || '–') + '</b>' + (u.ket ? ' <span class="redup">(' + esc(u.ket) + ')</span>' : '') + '</span>' +
      (beda ? '<span class="vx-beda">berbeda dengan isian</span>' + (!S.ro ? '<button type="button" class="tbl tbl-kecil tbl-hantu" data-aksi="umumPakai" data-k="' + esc(it.k) + '">Pakai data kapal</button>' : '') : isi === '' && !S.ro ? '<button type="button" class="tbl tbl-kecil tbl-hantu" data-aksi="umumPakai" data-k="' + esc(it.k) + '">Isi</button>' : '') + '</div>';
  },
  /** Bar di atas Section Data Umum. */
  umumBar: function (S, b) {
    var V = this.vote(S); if (!V) return '';
    var items = (S.perB[b] || []).filter(function (i) { return V.umum[i.k]; }); if (!items.length) return '';
    var self = this, kosong = 0, beda = [];
    items.forEach(function (i) { var u = V.umum[i.k], v = self.nilaiJawab(i, S.jw[i.k]); if (!v && u.v) kosong++; if (u.ubah && v && !self.sama(v, u.v)) beda.push(i.k); });
    S.umumBeda = beda;
    return '<div class="kotak kotak-info umum-bar">' + ikon('ship') + '<span class="isi-flex">Data Umum tersinkron dengan <a href="#/kapal/' + encodeURIComponent(S.d.inspeksi.kapal_id) + '" target="_blank" rel="noopener">Spesifikasi Utama Kapal</a> dan data inspeksi.' +
      (beda.length ? ' <b>' + beda.length + ' isian berbeda</b> dengan data kapal.' : '') + '</span>' +
      (!S.ro && kosong ? '<button type="button" class="tbl tbl-kecil" data-aksi="umumIsiSemua">' + ikon('copy', 'ik-s') + 'Isi ' + kosong + ' yang kosong</button>' : '') +
      (beda.length && S.d.boleh.spek ? '<button type="button" class="tbl tbl-kecil tbl-utama" data-aksi="umumKirim">' + ikon('refresh-cw', 'ik-s') + 'Perbarui Spesifikasi Kapal (' + beda.length + ')</button>' : '') + '</div>';
  },
  jenisX: function (S, it) {
    if (!this.vote(S)) return '';
    var no = String(it.no || '');
    if (S.d.vote.sert[it.k]) return 'sert';
    if (/^B\.3\.b\.\d+$/.test(no)) return 'kelas';
    if (/^B\.2\./.test(no) && it.t === 'TEKS') return 'kru';
    return '';
  },
  KOLOM_X: { sert: [['tt', 'Tanggal terbit', 'date'], ['te', 'Tanggal expired', 'date'], ['po', 'Diterbitkan oleh', 'text']],
    kelas: [['lu', 'Last update / report', 'date'], ['du', 'Due to / berikutnya', 'date'], ['po', 'Diterbitkan oleh', 'text']] },
  xHtml: function (S, it, j, ro) {
    var jx = this.jenisX(S, it); if (!jx) return '';
    var x = (j && j.x) || {}, k = esc(it.k), V = S.d.vote, self = this;
    if (jx === 'kru') {
      var kol = V.kolom_kru || [], sys = V.kru[it.k] || {};
      var sel = function (n) { var key = 'r' + n, v = x[key] || ''; return '<td class="' + (/^EXP/.test(v) ? 'exp' : '') + '">' + (ro ? esc(v) : '<input data-ketik="vx" data-k="' + k + '" data-x="' + key + '" value="' + esc(v) + '" placeholder="' + esc(sys[key] || '') + '" aria-label="' + esc(kol[n] ? kol[n].l : '') + '">') + '</td>'; };
      var adaSys = Object.keys(sys).some(function (z) { return /^r\d+$/.test(z) && sys[z]; });
      return '<div class="vx"><div class="vx-kru"><table><thead><tr>' + kol.map(function (c) { return '<th>' + esc(c.l) + (c.nama ? '<span class="sub" title="' + esc(c.nama) + '">' + esc(c.nama) + '</span>' : '') + '</th>'; }).join('') + '</tr></thead><tbody><tr>' + kol.map(function (c, n) { return sel(n); }).join('') + '</tr></tbody></table></div>' +
        '<div class="vx-grid mt-s">' + [['po', 'Dikeluarkan oleh', 'text'], ['tg', 'Tanggal dikeluarkan', 'date']].map(function (f) { return '<div class="fld"><label>' + f[1] + '</label>' + (ro ? '<b>' + esc(f[2] === 'date' && x[f[0]] ? tgl(x[f[0]]) : x[f[0]] || '–') + '</b>' : '<input class="in" type="' + f[2] + '" data-ketik="vx" data-k="' + k + '" data-x="' + f[0] + '" value="' + esc(x[f[0]] || '') + '">') + '</div>'; }).join('') + '</div>' +
        (!ro && adaSys ? '<div class="vx-sumber">' + ikon('users', 'ik-s') + 'Data kru on board: ✓ = ada & berlaku, EXP = kedaluwarsa, ✗ = belum ada. <button type="button" class="tbl tbl-kecil tbl-hantu" data-aksi="vxIsi" data-k="' + k + '">Isi dari data Kru</button></div>' : '') + '</div>';
    }
    var f = this.KOLOM_X[jx], s = jx === 'sert' ? V.sert[it.k] : null;
    var h = '<div class="vx"><div class="vx-grid">' + f.map(function (c) { var v = x[c[0]] || ''; return '<div class="fld"><label>' + c[1] + '</label>' + (ro ? '<b>' + esc(c[2] === 'date' && v ? tgl(v) : v || '–') + '</b>' : '<input class="in" type="' + c[2] + '" data-ketik="vx" data-k="' + k + '" data-x="' + c[0] + '" value="' + esc(v) + '">') + '</div>'; }).join('') + '</div>';
    if (s && !ro) {
      var st = (LABEL.dokumen && LABEL.dokumen[s.status]) || s.status;
      var beda = (s.tt && !self.sama(x.tt, s.tt)) || (s.te && !self.sama(x.te, s.te)) || (s.po && !self.sama(x.po, s.po));
      h += '<div class="vx-sumber">' + ikon('badge-check', 'ik-s') + '<span>Sertifikat Kapal: ' + (s.status === 'BELUM_ADA' ? '<b>belum ada</b>' : esc([s.tt ? 'terbit ' + tgl(s.tt) : '', s.te ? 'exp ' + tgl(s.te) : '', s.po, s.nomor ? 'No. ' + s.nomor : ''].filter(Boolean).join(' · ')) + ' — <b>' + esc(st) + '</b>') + '</span>' +
        (s.status !== 'BELUM_ADA' && beda ? '<button type="button" class="tbl tbl-kecil tbl-hantu" data-aksi="vxIsi" data-k="' + k + '">Isi dari Sertifikat Kapal</button>' : '') + '</div>';
    }
    return h + '</div>';
  },
  /** Nilai x dari sistem untuk satu item (sertifikat / kru). */
  xSistem: function (S, it) {
    var jx = this.jenisX(S, it), V = S.d.vote, o = {};
    if (jx === 'sert') { var s = V.sert[it.k]; if (s && s.status !== 'BELUM_ADA') { if (s.tt) o.tt = s.tt; if (s.te) o.te = s.te; if (s.po) o.po = s.po; } }
    if (jx === 'kru') { var r = V.kru[it.k] || {}; Object.keys(r).forEach(function (z) { if (r[z]) o[z] = r[z]; }); }
    return o;
  },
  /** Isian otomatis saat inspeksi VOTE draf pertama kali dibuka: Data Umum, sertifikat kapal, tabel kru (hanya yang masih kosong). */
  otomatis: function (S, ubah) {
    if (S.ro || S._oto || !this.vote(S)) return 0;
    S._oto = true;
    var V = S.d.vote, self = this, n = 0;
    Object.keys(S.it).forEach(function (k) {
      var i = S.it[k], j = S.jw[k] || {};
      if (V.umum[k] && V.umum[k].v !== '' && !self.nilaiJawab(i, j) && j.c !== 'NA') {
        var p = {}; if (i.t === 'TEKS') p.t = V.umum[k].v; else p.v = V.umum[k].v; ubah(k, p, false); n++;
      }
      var jx = self.jenisX(S, i);
      if ((jx === 'sert' || jx === 'kru') && !(j.x && Object.keys(j.x).length)) { var x = self.xSistem(S, i); if (Object.keys(x).length) { ubah(k, { x: x }, false); n++; } }
    });
    return n;
  }
};
