// CineViet - Shopee Affiliate cookie seeder (click-hijack popunder, 1 lan/phien)
// Cơ chế: bắt cú click điều hướng đầu tiên -> mở tab nền Shopee (set cookie affiliate) -> trang phim load bình thường.
// Link xoay vòng từ Admin (/api/aff-seed?sub=<placement>). Tự bỏ qua khi đang phát phim / fullscreen / trang admin.
// Web: link affiliate (desktop rơi về web = đơn web). App (Capacitor): link affiliate mở app = đơn app.
(function () {
  'use strict';
  if (typeof window === 'undefined') return;

  // Chặn Smart TV / Desktop App / trang quản trị
  if (window.webOS || window.webOSSystem || window.PalmSystem || window.AndroidTv) return;
  if (window.__TAURI__ || window.__CINEVIET_DESKTOP__) return;
  if (window.location.protocol === 'tauri:') return;
  if ((window.location.pathname || '').indexOf('/admin') === 0) return;
  if ((window.location.pathname || '').indexOf('/operations') === 0) return;

  var IS_APP = !!(window.Capacitor || window.location.protocol === 'capacitor:' || window.location.protocol === 'ionic:');
  var MOBILE = IS_APP || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  var SESS = 'cv_as_seed';     // 1 lần / phiên trình duyệt
  var LS = 'cv_as_last';       // chặn cứng giữa các phiên

  var fired = false;
  var cfg = null;

  // Trong app trang được bundle local -> API phải trỏ về domain thật
  function apiBase() {
    try {
      if (window.TTPhim_API_BASE) return window.TTPhim_API_BASE;
      if (IS_APP) return 'https://cineviet.live';
    } catch (_) {}
    return '';
  }
  var BASE = apiBase();

  // sub = placement; app được tiền tố "app-" để tách thống kê web vs app
  function currentSub() {
    var p = (window.location.pathname || '/').toLowerCase();
    var base = 'other';
    if (p === '/' || p === '/index.html') base = 'home';
    else if (p.indexOf('/xem-phim') === 0) base = 'watch';
    else if (p.indexOf('/phim/') === 0) base = 'detail';
    else if (p.indexOf('/kham-pha') === 0 || p.indexOf('/danh-sach') === 0) base = 'catalog';
    else if (p.indexOf('/short-phim') === 0) base = 'short';
    else if (p.indexOf('/xem-chung') === 0) base = 'watch-party';
    return (IS_APP ? 'app-' : 'web-') + base;
  }
  var SUB = currentSub();

  function ready() {
    try {
      if (sessionStorage.getItem(SESS) === '1') return null;
      var last = +(localStorage.getItem(LS) || 0);
      var capMs = Math.max(1, Number(cfg.cap_hours) || 12) * 3600000;
      if (last && Date.now() - last < capMs) return null;
    } catch (_) { return null; }
    return true;
  }

  function seed() {
    if (fired || !cfg || !cfg.link) return;
    var v = document.querySelector('video');
    if (v && !v.paused) return;                 // không bao giờ bẫy khi đang phát phim
    if (document.fullscreenElement) return;      // hoặc đang fullscreen

    fired = true;
    try { sessionStorage.setItem(SESS, '1'); } catch (_) {}
    try { localStorage.setItem(LS, String(Date.now())); } catch (_) {}

    var url = cfg.link;                          // luôn dùng link affiliate thật (có tracking)
    try {
      var w = window.open('about:blank', '_blank');
      if (w) {
        try { w.opener = null; } catch (_) {}
        w.location.href = url;
        try { w.blur(); } catch (_) {}
      }
      window.focus();
    } catch (_) {}

    try {
      if (navigator.sendBeacon) {
        navigator.sendBeacon(BASE + '/api/aff-seed/hit', new Blob(
          [JSON.stringify({ idx: cfg.idx, link: url, path: location.pathname, m: MOBILE ? 'm' : 'd', sub: SUB })],
          { type: 'application/json' }
        ));
      }
    } catch (_) {}
  }

  var SKIP = 'video, .player, [data-no-seed], input, textarea, select';

  function handle(e) {
    if (fired) return;
    var t = e.target && e.target.closest ? e.target.closest('a, button, [role="button"]') : null;
    if (!t) return;
    if (t.closest(SKIP)) return;
    seed();
    if (fired) {
      document.removeEventListener('click', handle, true);
      document.removeEventListener('touchend', handle, true);
    }
  }

  function arm() {
    if (!cfg || !cfg.enabled || !cfg.link) return;
    if (!ready()) return;
    document.addEventListener('click', handle, true);
    document.addEventListener('touchend', handle, true);
  }

  fetch(BASE + '/api/aff-seed?sub=' + encodeURIComponent(SUB), { credentials: 'same-origin' })
    .then(function (r) { return r.json(); })
    .then(function (j) {
      if (!j || !j.status || !j.data || !j.data.enabled) return;
      cfg = j.data;
      arm();
    })
    .catch(function () {});
})();
