/* FLEETIQ — grafik SVG buatan sendiri (tanpa pustaka). Palet tervalidasi (CVD ΔE ≥ 8) terhadap permukaan #FCF6EE.
 * Kuning (#E2A72E) kontras < 3:1 → selalu disertai legenda bernilai + tabel. */
'use strict';
var WARNA = {
  klas: { CRITICAL: '#A63F3C', MAJOR: '#E2A72E', MINOR: '#3E7A30', OBSERVATION: '#3F6FA8' },
  status: { VALID: '#3E7A30', AKAN: '#E2A72E', KEDALUWARSA: '#A63F3C', BELUM_ADA: '#5E4B6E', LAIN: '#B5A497' },
  seri: '#56744A', grid: '#EADBC9', permukaan: '#FCF6EE'
};
var Grafik = {
  /** Donat: seg [{l, v, w}] → svg + legenda bernilai. */
  donat: function (seg, tengah, sub) {
    var tot = seg.reduce(function (n, s) { return n + (s.v || 0); }, 0), r = 56, c = 2 * Math.PI * r, off = 0, celah = tot ? 2 : 0;
    var arcs = tot ? seg.filter(function (s) { return s.v > 0; }).map(function (s) {
      var pj = s.v / tot * c, d = Math.max(0, pj - celah);
      var h = '<circle cx="75" cy="75" r="' + r + '" fill="none" stroke="' + s.w + '" stroke-width="20" stroke-dasharray="' + d.toFixed(2) + ' ' + (c - d).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 75 75)" data-tip="' + esc(s.l + ': ' + angka(s.v) + ' (' + Math.round(s.v / tot * 100) + '%)') + '"/>';
      off += pj; return h;
    }).join('') : '<circle cx="75" cy="75" r="' + r + '" fill="none" stroke="' + WARNA.grid + '" stroke-width="20"/>';
    return '<div class="donat-wadah grafik"><svg viewBox="0 0 150 150" role="img" aria-label="' + esc(seg.map(function (s) { return s.l + ' ' + s.v; }).join(', ')) + '">' + arcs +
      '<text x="75" y="76" text-anchor="middle" style="font:700 26px var(--serif);fill:#3B2A24">' + esc(tengah == null ? angka(tot) : tengah) + '</text>' +
      '<text x="75" y="96" text-anchor="middle">' + esc(sub || 'total') + '</text></svg>' +
      '<div class="legenda-v isi-flex">' + seg.map(function (s) { return '<span><i style="background:' + s.w + '"></i>' + esc(s.l) + '<b class="mono">' + angka(s.v) + '</b></span>'; }).join('') + '</div></div>';
  },
  /** Batang horizontal bertumpuk: baris [{l, nilai:{kunci:v}}], kunci [{k, l, w}]. */
  tumpukH: function (baris, kunci, o) {
    o = o || {};
    var maks = Math.max(1, Math.max.apply(null, baris.map(function (b) { return kunci.reduce(function (n, k) { return n + (b.nilai[k.k] || 0); }, 0); })));
    var lbl = o.lebarLabel || 150, W = 560, tinggi = 22, jarak = 12, H = baris.length * (tinggi + jarak) + 6, area = W - lbl - 40;
    var h = '<div class="grafik"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label || 'grafik batang') + '">';
    baris.forEach(function (b, i) {
      var y = i * (tinggi + jarak) + 4, x = lbl, tot = 0;
      h += '<text x="' + (lbl - 10) + '" y="' + (y + tinggi / 2 + 4) + '" text-anchor="end" style="fill:#4A3A33">' + esc(b.l) + '</text>';
      h += '<rect x="' + lbl + '" y="' + y + '" width="' + area + '" height="' + tinggi + '" fill="' + WARNA.grid + '" opacity=".35" rx="4"/>';
      var seg = kunci.filter(function (k) { return b.nilai[k.k] > 0; });
      seg.forEach(function (k, j) {
        var v = b.nilai[k.k], w = Math.max(3, v / maks * area - (j < seg.length - 1 ? 2 : 0)); tot += v;
        var akhir = j === seg.length - 1;
        h += '<path d="' + Grafik._batang(x, y, w, tinggi, akhir) + '" fill="' + k.w + '" data-tip="' + esc(b.l + ' · ' + k.l + ': ' + v) + '"/>';
        x += w + 2;
      });
      h += '<text x="' + (x + 6) + '" y="' + (y + tinggi / 2 + 4) + '" style="font-weight:700;fill:#3B2A24">' + (tot || '0') + '</text>';
    });
    h += '</svg>' + (o.legenda !== false ? '<div class="legenda mt-s">' + kunci.map(function (k) { return '<span><i style="background:' + k.w + ';border:0"></i>' + esc(k.l) + '</span>'; }).join('') + '</div>' : '') + '</div>';
    return h;
  },
  _batang: function (x, y, w, h, bulat) {
    var r = bulat ? Math.min(4, w / 2) : 0;
    return 'M' + x + ' ' + y + 'H' + (x + w - r) + (r ? 'Q' + (x + w) + ' ' + y + ' ' + (x + w) + ' ' + (y + r) : '') + 'V' + (y + h - r) + (r ? 'Q' + (x + w) + ' ' + (y + h) + ' ' + (x + w - r) + ' ' + (y + h) : '') + 'H' + x + 'Z';
  },
  /** Kolom vertikal satu seri: data [{l, v}]. */
  kolom: function (data, o) {
    o = o || {};
    var W = 520, H = 200, kiri = 30, bawah = 26, n = Math.max(1, data.length), slot = (W - kiri) / n, lebar = Math.min(28, slot * 0.6);
    var maks = Math.max(1, Math.max.apply(null, data.map(function (d) { return d.v || 0; }))), skala = Grafik._tik(maks);
    var h = '<div class="grafik"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label || '') + '">';
    skala.tik.forEach(function (t) { var y = H - bawah - t / skala.maks * (H - bawah - 12); h += '<line x1="' + kiri + '" x2="' + W + '" y1="' + y + '" y2="' + y + '" stroke="' + WARNA.grid + '"/><text x="' + (kiri - 6) + '" y="' + (y + 4) + '" text-anchor="end">' + t + '</text>'; });
    data.forEach(function (d, i) {
      var x = kiri + i * slot + (slot - lebar) / 2, tg = (d.v || 0) / skala.maks * (H - bawah - 12), y = H - bawah - tg, r = Math.min(4, lebar / 2, tg);
      if (tg > 0) h += '<path d="M' + x + ' ' + (H - bawah) + 'V' + (y + r) + 'Q' + x + ' ' + y + ' ' + (x + r) + ' ' + y + 'H' + (x + lebar - r) + 'Q' + (x + lebar) + ' ' + y + ' ' + (x + lebar) + ' ' + (y + r) + 'V' + (H - bawah) + 'Z" fill="' + (d.w || WARNA.seri) + '" data-tip="' + esc(d.l + ': ' + d.v) + '"/>';
      h += '<text x="' + (x + lebar / 2) + '" y="' + (y - 5) + '" text-anchor="middle" style="font-weight:700;fill:#3B2A24">' + (d.v || 0) + '</text>';
      h += '<text x="' + (x + lebar / 2) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(d.l) + '</text>';
    });
    return h + '</svg></div>';
  },
  /** Garis satu seri: data [{x (label), y}], o.min/o.maks, o.ambang [{v, l}]. */
  garis: function (data, o) {
    o = o || {};
    if (!data.length) return '<div class="kosong" style="padding:20px">Belum ada data riwayat.</div>';
    var W = 560, H = 200, kiri = 34, bawah = 24, atas = 12, mn = o.min != null ? o.min : 0, mx = o.maks != null ? o.maks : Math.max.apply(null, data.map(function (d) { return d.y; }));
    var sx = function (i) { return kiri + (data.length === 1 ? (W - kiri) / 2 : i * (W - kiri - 10) / (data.length - 1)); };
    var sy = function (v) { return H - bawah - (v - mn) / Math.max(1, mx - mn) * (H - bawah - atas); };
    var h = '<div class="grafik"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label || '') + '">';
    [mn, (mn + mx) / 2, mx].forEach(function (t) { var y = sy(t); h += '<line x1="' + kiri + '" x2="' + W + '" y1="' + y + '" y2="' + y + '" stroke="' + WARNA.grid + '"/><text x="' + (kiri - 6) + '" y="' + (y + 4) + '" text-anchor="end">' + Math.round(t) + '</text>'; });
    (o.ambang || []).forEach(function (a) { var y = sy(a.v); h += '<line x1="' + kiri + '" x2="' + W + '" y1="' + y + '" y2="' + y + '" stroke="' + (a.w || '#A63F3C') + '" stroke-dasharray="4 4" opacity=".6"/><text x="' + W + '" y="' + (y - 4) + '" text-anchor="end" style="fill:' + (a.w || '#A63F3C') + '">' + esc(a.l) + '</text>'; });
    var pts = data.map(function (d, i) { return sx(i).toFixed(1) + ',' + sy(d.y).toFixed(1); });
    h += '<path d="M' + pts[0] + ' L' + pts.join(' L') + ' L' + sx(data.length - 1).toFixed(1) + ',' + (H - bawah) + ' L' + sx(0).toFixed(1) + ',' + (H - bawah) + 'Z" fill="' + WARNA.seri + '" opacity=".1"/>';
    h += '<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + WARNA.seri + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
    var langkah = Math.max(1, Math.ceil(data.length / 7));
    data.forEach(function (d, i) {
      h += '<circle cx="' + sx(i) + '" cy="' + sy(d.y) + '" r="4.5" fill="' + (d.w || WARNA.seri) + '" stroke="' + WARNA.permukaan + '" stroke-width="2" data-tip="' + esc(d.x + ': ' + d.y + (d.ket ? ' · ' + d.ket : '')) + '"/>';
      if (i % langkah === 0 || i === data.length - 1) h += '<text x="' + sx(i) + '" y="' + (H - 6) + '" text-anchor="middle">' + esc(d.x) + '</text>';
    });
    var akhir = data[data.length - 1]; h += '<text x="' + (sx(data.length - 1) - 8) + '" y="' + (sy(akhir.y) - 10) + '" text-anchor="end" style="font-weight:800;fill:#3B2A24">' + akhir.y + '</text>';
    return h + '</svg></div>';
  },
  _tik: function (maks) { var p = Math.pow(10, Math.floor(Math.log10(maks))), l = [1, 2, 5, 10].map(function (k) { return k * p; }).filter(function (s) { return maks / s <= 5; })[0] || p * 10, m = Math.ceil(maks / l) * l, t = []; for (var v = 0; v <= m; v += l) t.push(v); return { maks: m, tik: t }; }
};
/* Tooltip ringan untuk semua elemen ber-data-tip (hover & sentuh). */
(function () {
  var tip = null;
  function tampil(e) {
    var el = e.target.closest && e.target.closest('[data-tip]'); if (!el) { if (tip) tip.style.display = 'none'; return; }
    if (!tip) { tip = document.createElement('div'); tip.style.cssText = 'position:fixed;z-index:200;pointer-events:none;background:#3B2A24;color:#fff;font:700 12px/1.4 Nunito,sans-serif;padding:6px 10px;border-radius:8px;box-shadow:0 6px 18px rgba(0,0,0,.18);max-width:280px'; document.body.appendChild(tip); }
    tip.textContent = el.getAttribute('data-tip'); tip.style.display = 'block';
    var x = (e.clientX || (e.touches && e.touches[0].clientX) || 0), y = (e.clientY || (e.touches && e.touches[0].clientY) || 0);
    tip.style.left = Math.min(x + 12, window.innerWidth - tip.offsetWidth - 8) + 'px'; tip.style.top = Math.max(8, y - tip.offsetHeight - 10) + 'px';
  }
  document.addEventListener('mousemove', tampil, { passive: true });
  document.addEventListener('touchstart', tampil, { passive: true });
  document.addEventListener('scroll', function () { if (tip) tip.style.display = 'none'; }, { passive: true });
})();
