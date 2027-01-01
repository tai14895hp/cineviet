(function () {
  'use strict';

  var SKIP_PREFIXES = ['/admin', '/operations', '/ads-gate', '/tv'];

  function createTetLogoMarkup() {
    return (
      '<span style="position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;">CineViet</span>' +
      '<span class="cv-tet-logo-lockup" style="display:inline-flex;align-items:center;gap:8px;">' +
        '<img class="cv-tet-logo-img" src="/images/logo-tet-2027.png" alt="CineViet Tết 2027" style="height:40px;width:40px;object-fit:contain;filter:drop-shadow(0 2px 10px rgba(255,215,0,0.35));" />' +
        '<span style="display:inline-flex;align-items:center;line-height:1;">' +
          '<span style="font-family:Montserrat,Plus Jakarta Sans,sans-serif;font-weight:900;font-size:21px;letter-spacing:0.06em;color:#F5E6CC;">CINE<span style="color:#FFD700;text-shadow:0 0 12px rgba(255,215,0,0.4);">VIET</span></span>' +
        '</span>' +
      '</span>'
    );
  }

  function shouldSkipDecor() {
    var path = (window.location && window.location.pathname) || '';
    if (SKIP_PREFIXES.some(function (prefix) { return path.indexOf(prefix) === 0; })) return true;
    if (document.body && document.body.classList.contains('editorial-admin')) return true;
    try {
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
    } catch (_) {}
    return false;
  }

  function mountHeaderLightBar() {
    var headers = document.querySelectorAll('header.fixed, .site-header, .mobile-app-header');
    headers.forEach(function (header) {
      if (!header || header.querySelector('.cv-tet-light-bar')) return;
      var computed = window.getComputedStyle ? window.getComputedStyle(header) : null;
      if (computed && computed.position === 'static') header.style.position = 'relative';
      var bar = document.createElement('div');
      bar.className = 'cv-tet-light-bar';
      bar.setAttribute('aria-hidden', 'true');
      header.appendChild(bar);
    });
  }

  function mountTetLogo() {
    var path = (window.location && window.location.pathname) || '';
    var isAdmin = path.indexOf('/admin') === 0;
    if (!isAdmin && SKIP_PREFIXES.some(function (prefix) { return path.indexOf(prefix) === 0; })) return;
    document.querySelectorAll('[data-cv-festive-slot]').forEach(function (slot) {
      if (!slot || slot.querySelector('.cv-tet-logo-lockup')) return;
      slot.classList.add('cv-brand-tet');
      slot.innerHTML = createTetLogoMarkup();
    });

    var brandLinks = document.querySelectorAll(
      'header a, .site-header a, .mobile-app-header a, .cv-info-header a, a[href="/"], a[href="/mobile"], a[href="/mobile/"], a[href="/tv"], a[href="/tv/"]'
    );
    brandLinks.forEach(function (link) {
      if (!link || link.querySelector('.cv-tet-logo-lockup')) return;
      if (link.closest('footer, #admin-sidebar')) return;
      var normalized = (link.textContent || '').replace(/\s+/g, '').trim().toLowerCase();
      if (normalized !== 'cineviet' && !(isAdmin && normalized === 'cinevietadmin')) return;
      if (!link.closest('header, aside, nav, .site-header, .mobile-app-header, .cv-info-header, #auth-header, #tv-brand')) return;
      link.classList.add('cv-brand-tet');
      link.innerHTML = createTetLogoMarkup() + (isAdmin ? '<span class="px-2 py-0.5 rounded bg-primary/20 text-primary border border-primary/30 font-bold text-[11px] tracking-widest uppercase">ADMIN</span>' : '');
    });
  }

  function isHomePage() {
    var path = (window.location && window.location.pathname) || '/';
    return path === '/' || path === '/index.html' || path === '/mobile' || path === '/mobile/' || path === '/mobile/index.html';
  }

  function mountCornerDecor() {
    if (shouldSkipDecor() || !document.body || !isHomePage()) return;
    if ((window.innerWidth || 1280) < 1024) return;
    if (document.querySelector('.cv-tet-corner')) return;

    var xacPhao = document.createElement('div');
    xacPhao.className = 'cv-tet-xac-phao-bg';
    xacPhao.setAttribute('aria-hidden', 'true');
    document.body.appendChild(xacPhao);

    var left = document.createElement('div');
    left.className = 'cv-tet-corner cv-tet-corner--left';
    left.setAttribute('aria-hidden', 'true');
    left.innerHTML =
      '<img class="cv-tet-branch" src="/images/tet/hoa-mai.png" alt="" />' +
      '<img class="cv-tet-lantern tet-hanging" src="/images/tet/long-den.png" alt="" />' +
      '<img class="cv-tet-firecracker tet-hanging firecracker-hover" src="/images/tet/phao-do.png" alt="" />';

    var right = document.createElement('div');
    right.className = 'cv-tet-corner cv-tet-corner--right';
    right.setAttribute('aria-hidden', 'true');
    right.innerHTML =
      '<img class="cv-tet-branch" src="/images/tet/canh-dao.png" alt="" />' +
      '<img class="cv-tet-lantern tet-hanging" src="/images/tet/long-den.png" alt="" />';

    document.body.appendChild(left);
    document.body.appendChild(right);

    if ((window.innerWidth || 1280) >= 1280 && !document.querySelector('.cv-tet-scroll')) {
      var scrollLeft = document.createElement('img');
      scrollLeft.className = 'cv-tet-scroll cv-tet-scroll--left';
      scrollLeft.src = '/images/tet/cau-doi-trai.png?v=3';
      scrollLeft.alt = '';
      scrollLeft.setAttribute('aria-hidden', 'true');

      var scrollRight = document.createElement('img');
      scrollRight.className = 'cv-tet-scroll cv-tet-scroll--right';
      scrollRight.src = '/images/tet/cau-doi-phai.png?v=3';
      scrollRight.alt = '';
      scrollRight.setAttribute('aria-hidden', 'true');

      document.body.appendChild(scrollLeft);
      document.body.appendChild(scrollRight);
    }
  }

  function mountTetPetals() {
    if (shouldSkipDecor() || !document.body) return;
    if ((window.innerWidth || 1280) < 768) return;
    if (document.getElementById('cv-tet-petals-canvas')) return;

    var canvas = document.createElement('canvas');
    canvas.id = 'cv-tet-petals-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:35;';
    document.body.appendChild(canvas);

    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var W = window.innerWidth || 1280;
    var H = window.innerHeight || 800;

    function resize() {
      W = window.innerWidth || 1280;
      H = window.innerHeight || 800;
      canvas.width = Math.floor(W * dpr);
      canvas.height = Math.floor(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener('resize', resize, { passive: true });

    function makeParticle(randomY, burstX, burstY) {
      var r = Math.random();
      var kind = r < 0.34 ? 'confetti' : (r < 0.68 ? 'mai' : 'dao');
      var depth = 0.55 + Math.random() * 0.75;
      return {
        kind: kind,
        x: burstX != null ? burstX : Math.random() * W,
        y: burstY != null ? burstY : (randomY ? Math.random() * H : -15 - Math.random() * 60),
        vx: burstX != null ? (Math.random() - 0.3) * 2.8 : (Math.random() - 0.5) * 0.4,
        vy: burstY != null ? (0.8 + Math.random() * 2.2) : (0.65 + Math.random() * 1.15) * depth,
        size: (kind === 'confetti' ? (4.5 + Math.random() * 3.5) : (5.5 + Math.random() * 4.5)) * depth,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.045,
        flip: Math.random() * Math.PI * 2,
        flipSpeed: 0.03 + Math.random() * 0.04,
        swayPhase: Math.random() * Math.PI * 2,
        swaySpeed: 0.015 + Math.random() * 0.02,
        swayAmp: 0.35 + Math.random() * 0.65,
        alpha: 0.42 + Math.random() * 0.42,
        goldTint: Math.random() < 0.35
      };
    }

    var count = W >= 1280 ? 28 : 16;
    var particles = [];
    for (var i = 0; i < count; i++) {
      particles.push(makeParticle(true));
    }

    // Bấm vào dây pháo đỏ góc trái sẽ bắn thêm một chùm xác pháo & cánh hoa
    document.addEventListener('click', function (e) {
      var target = e.target;
      if (target && target.classList && target.classList.contains('cv-tet-firecracker')) {
        var rect = target.getBoundingClientRect();
        var bx = rect.left + rect.width * 0.5;
        var by = rect.top + rect.height * 0.65;
        for (var k = 0; k < 14 && particles.length < 60; k++) {
          particles.push(makeParticle(false, bx, by));
        }
      }
    });

    var rafId = null;
    var windTime = 0;

    function tick() {
      if (document.hidden) {
        rafId = null;
        return;
      }
      windTime += 0.008;
      var globalWind = Math.sin(windTime) * 0.35 + Math.sin(windTime * 0.43) * 0.2;

      ctx.clearRect(0, 0, W, H);
      for (var i = particles.length - 1; i >= 0; i--) {
        var p = particles[i];
        p.swayPhase += p.swaySpeed;
        p.rot += p.rotSpeed;
        p.flip += p.flipSpeed;
        p.vx *= 0.98;
        p.x += p.vx + globalWind + Math.sin(p.swayPhase) * p.swayAmp;
        p.y += p.vy;

        if (p.y > H + 25 || p.x < -40 || p.x > W + 40) {
          if (particles.length > count) {
            particles.splice(i, 1);
            continue;
          }
          particles[i] = makeParticle(false);
          continue;
        }

        var flipScale = Math.cos(p.flip);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, Math.max(0.22, Math.abs(flipScale)));
        ctx.globalAlpha = p.alpha;

        if (p.kind === 'confetti') {
          ctx.fillStyle = p.goldTint ? '#fbbf24' : '#dc2626';
          ctx.fillRect(-p.size * 0.6, -p.size * 0.32, p.size * 1.2, p.size * 0.64);
        } else {
          // Cánh hoa mai vàng hoặc hoa đào hồng có đường cong mềm mại
          ctx.fillStyle = p.kind === 'mai' ? '#fde047' : '#fda4af';
          ctx.beginPath();
          ctx.moveTo(0, -p.size * 0.55);
          ctx.bezierCurveTo(p.size * 0.55, -p.size * 0.35, p.size * 0.48, p.size * 0.45, 0, p.size * 0.55);
          ctx.bezierCurveTo(-p.size * 0.48, p.size * 0.45, -p.size * 0.55, -p.size * 0.35, 0, -p.size * 0.55);
          ctx.fill();
        }
        ctx.restore();
      }
      rafId = window.requestAnimationFrame(tick);
    }

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && !rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    });
    rafId = window.requestAnimationFrame(tick);
  }

  function mountTetTopCountdownBar() {
    var path = (window.location && window.location.pathname) || '';
    if (path.indexOf('/operations') === 0 || path.indexOf('/ads-gate') === 0 || path.indexOf('/tv') === 0) return;
    if (!document.body || document.querySelector('.cv-tet-greeting-bar')) return;

    document.body.classList.add('cv-tet-top-bar');
    var bar = document.createElement('div');
    bar.className = 'cv-tet-greeting-bar';
    bar.innerHTML =
      '<img class="cv-tet-banh-chung" src="/images/tet/banh-chung.png" alt="Bánh chưng" />' +
      '<span class="cv-tet-cd-wrap" id="cv-tet-top-text"></span>' +
      '<img class="cv-tet-banh-chung" src="/images/tet/banh-chung.png" alt="Bánh chưng" />';
    document.body.insertBefore(bar, document.body.firstChild);

    var textEl = document.getElementById('cv-tet-top-text');
    var targetMs = Date.parse('2027-02-06T00:00:00+07:00');
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    var timer = null;

    var render = function () {
      if (!textEl) return;
      var diff = targetMs - Date.now();
      if (diff <= 0) {
        textEl.innerHTML = '<span>CINEVIET - CHÚC MỪNG NĂM MỚI ĐINH MÙI 2027 • VẠN SỰ NHƯ Ý</span>';
        if (timer) { clearInterval(timer); timer = null; }
        return;
      }
      var totalSec = Math.floor(diff / 1000);
      var days = Math.floor(totalSec / 86400);
      var hours = Math.floor((totalSec % 86400) / 3600);
      var mins = Math.floor((totalSec % 3600) / 60);
      var secs = totalSec % 60;
      textEl.innerHTML =
        '<span class="cv-tet-cd-label">ĐẾM NGƯỢC TẾT ĐINH MÙI 2027:</span>' +
        '<span><span class="cv-tet-cd-num">' + pad(days) + '</span> ngày</span>' +
        '<span><span class="cv-tet-cd-num">' + pad(hours) + '</span> giờ</span>' +
        '<span><span class="cv-tet-cd-num">' + pad(mins) + '</span> phút</span>' +
        '<span><span class="cv-tet-cd-num">' + pad(secs) + '</span> giây</span>';
    };

    render();
    timer = setInterval(render, 1000);
  }

  function mountMascotChatFab() {
    var applyMascot = function () {
      var iconWrap = document.querySelector('#cv-community-chat-root .cv-chat-fab-icon');
      if (!iconWrap || iconWrap.querySelector('.cv-tet-mascot-img')) return !!iconWrap;
      var img = document.createElement('img');
      img.className = 'cv-tet-mascot-img';
      img.src = '/images/tet/linh-vat-2027.png';
      img.alt = 'Linh vật CineViet 2027';
      iconWrap.appendChild(img);
      return true;
    };
    if (applyMascot()) return;
    var observer = new MutationObserver(function () {
      if (applyMascot()) observer.disconnect();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    setTimeout(function () { observer.disconnect(); }, 15000);
  }

  function mountCommunityFeatures() {
    var path = (window.location && window.location.pathname) || '';
    if (SKIP_PREFIXES.some(function (prefix) { return path.indexOf(prefix) === 0; })) return;
    if (path.indexOf('/tv') === 0) return;
    mountMascotChatFab();
    if (document.querySelector('script[src*="/js/community-features.js"]')) return;
    var script = document.createElement('script');
    script.defer = true;
    script.src = '/js/community-features.js?v=1.1.8';
    document.body.appendChild(script);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function mountTetLixi() {
    var path = (window.location && window.location.pathname) || '';
    if (shouldSkipDecor() || !document.body || path.indexOf('/xem-phim') === 0) return;
    if (document.getElementById('cv-tet-lixi-fab')) return;

    var fab = document.createElement('button');
    fab.type = 'button';
    fab.id = 'cv-tet-lixi-fab';
    fab.className = 'cv-tet-lixi-fab';
    fab.setAttribute('aria-label', 'Mở Lì Xì Tết 2027');
    fab.title = 'Hái Lộc Lì Xì Đinh Mùi 2027';
    fab.innerHTML =
      '<span class="cv-tet-lixi-dot" aria-hidden="true"></span>' +
      '<img src="/images/tet/bao-li-xi.png" alt="Bao lì xì Tết 2027" />' +
      '<span class="cv-tet-lixi-tag">Lì xì</span>' +
      '<span class="cv-tet-lixi-bubble">🧧 Hái Lộc Tết · Click Nhận Lì Xì</span>';
    document.body.appendChild(fab);

    var backdrop = document.createElement('div');
    backdrop.id = 'cv-tet-lixi-backdrop';
    backdrop.className = 'cv-tet-lixi-backdrop';
    backdrop.innerHTML =
      '<div class="cv-tet-lixi-modal" role="dialog" aria-modal="true" aria-label="Hái Lộc Lì Xì Tết 2027">' +
        '<button type="button" class="cv-tet-lixi-close" aria-label="Đóng">&times;</button>' +
        '<h3 class="cv-tet-lixi-title">Lì Xì Khai Xuân Đinh Mùi 2027</h3>' +
        '<p class="cv-tet-lixi-sub">Chọn 1 phong bao để nhận XP tăng hạng &amp; quẻ phim may mắn hôm nay</p>' +
        '<div id="cv-tet-lixi-body"></div>' +
      '</div>';
    document.body.appendChild(backdrop);

    var bodyEl = document.getElementById('cv-tet-lixi-body');
    var closeBtn = backdrop.querySelector('.cv-tet-lixi-close');
    var isOpening = false;

    function renderPicker() {
      var labels = ['Lộc Xuân', 'Phát Tài', 'Như Ý'];
      bodyEl.innerHTML =
        '<div class="cv-tet-lixi-grid">' +
          labels.map(function (lbl) {
            return '<button type="button" class="cv-tet-lixi-pick">' +
              '<img src="/images/tet/bao-li-xi.png" alt="' + lbl + '" />' +
              '<span>' + lbl + '</span>' +
            '</button>';
          }).join('') +
        '</div>' +
        '<button type="button" class="cv-tet-lixi-cta-main" id="cv-tet-lixi-quick-open">Hái Lộc Đầu Xuân</button>';
      var picks = bodyEl.querySelectorAll('.cv-tet-lixi-pick');
      picks.forEach(function (btn) {
        btn.addEventListener('click', openLixiEnvelope);
      });
      var quickBtn = document.getElementById('cv-tet-lixi-quick-open');
      if (quickBtn) quickBtn.addEventListener('click', openLixiEnvelope);
    }

    function renderResult(data) {
      var html = '';
      if (data.loggedIn) {
        var r = data.rank || {};
        var xpLine = data.alreadyClaimed
          ? 'Hôm nay bạn đã nhận <strong>+' + Number(data.xpGained || 0) + ' XP</strong> Lì Xì rồi!'
          : 'Chúc mừng! Bạn nhận được <strong>+' + Number(data.xpGained || 0) + ' XP</strong> Lì Xì!';
        html +=
          '<div class="cv-tet-lixi-xp-box">' +
            '<div class="cv-tet-lixi-xp-amount">' + (data.alreadyClaimed ? 'Đã nhận hôm nay' : '+' + Number(data.xpGained || 0) + ' XP') + '</div>' +
            '<div class="cv-tet-lixi-rank-line">' + xpLine + '</div>' +
            (r.level ? '<div class="cv-tet-lixi-rank-line">Lv.' + r.level + ' · ' + escapeHtml(r.title) + ' (' + Number(r.xp || 0) + (r.nextXp ? ' / ' + r.nextXp : '') + ' XP)</div>' : '') +
            (r.level ? '<div class="cv-tet-lixi-progress"><span style="width:' + Math.min(100, Math.max(0, Number(r.progressPercent || 0))) + '%"></span></div>' : '') +
          '</div>';
        try {
          var cached = JSON.parse(localStorage.getItem('kk_user') || 'null');
          if (cached && data.rank) {
            cached.rank = data.rank;
            localStorage.setItem('kk_user', JSON.stringify(cached));
          }
        } catch (_) {}
      } else {
        html +=
          '<div class="cv-tet-lixi-guest-box">' +
            '<div>Bạn đang bốc quẻ ở chế độ khách. <strong>Đăng nhập</strong> để nhận ngay <strong>+10 đến +50 XP Lì Xì</strong> mỗi ngày và mở khóa khung Avatar Tết!</div>' +
            '<a href="/dang-nhap">Đăng nhập nhận XP</a>' +
          '</div>';
      }

      if (data.wish) {
        html += '<p class="cv-tet-lixi-wish">“' + escapeHtml(data.wish) + '”</p>';
      }

      if (data.movie && data.movie.slug) {
        var m = data.movie;
        html +=
          '<div class="cv-tet-lixi-movie">' +
            (m.poster_url ? '<img src="' + escapeHtml(m.poster_url) + '" alt="' + escapeHtml(m.name) + '" />' : '') +
            '<div class="cv-tet-lixi-movie-info">' +
              '<div class="cv-tet-lixi-movie-label">Quẻ Phim May Mắn Hôm Nay</div>' +
              '<div class="cv-tet-lixi-movie-name">' + escapeHtml(m.name) + '</div>' +
              '<div class="cv-tet-lixi-movie-meta">' + escapeHtml([m.year, m.quality, m.lang].filter(Boolean).join(' • ')) + '</div>' +
              '<div class="cv-tet-lixi-actions">' +
                '<a class="cv-tet-lixi-btn-watch" href="/phim/' + encodeURIComponent(m.slug) + '">▶ Xem ngay</a>' +
                '<button type="button" class="cv-tet-lixi-btn-reroll" id="cv-tet-lixi-reroll">Bốc quẻ phim khác</button>' +
              '</div>' +
            '</div>' +
          '</div>';
      }
      bodyEl.innerHTML = html;
      var reroll = document.getElementById('cv-tet-lixi-reroll');
      if (reroll) reroll.addEventListener('click', openLixiEnvelope);
    }

    function openLixiEnvelope() {
      if (isOpening) return;
      isOpening = true;
      bodyEl.innerHTML = '<p class="cv-tet-lixi-sub">Đang khai phong bao lì xì...</p>';
      fetch('/api/tet/lixi/open', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' }
      })
        .then(function (r) { return r.json(); })
        .then(function (res) {
          isOpening = false;
          if (!res || !res.status) {
            bodyEl.innerHTML = '<p class="cv-tet-lixi-sub">Không thể mở lì xì lúc này, thử lại nhé.</p>';
            return;
          }
          if (res.loggedIn) fab.classList.add('is-claimed');
          if (typeof window.gtag === 'function') {
            window.gtag('event', 'open_lixi', { logged_in: Boolean(res.loggedIn), xp_gained: Number(res.xpGained || 0) });
          }
          renderResult(res);
        })
        .catch(function () {
          isOpening = false;
          bodyEl.innerHTML = '<p class="cv-tet-lixi-sub">Kết nối gián đoạn, bấm thử lại nhé.</p>';
        });
    }

    fab.addEventListener('click', function () {
      backdrop.classList.add('is-open');
      renderPicker();
    });
    closeBtn.addEventListener('click', function () {
      backdrop.classList.remove('is-open');
    });
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop) backdrop.classList.remove('is-open');
    });

    fetch('/api/tet/lixi/status', { credentials: 'include' })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (res && res.loggedIn && res.claimedToday) {
          fab.classList.add('is-claimed');
        }
      })
      .catch(function () {});
  }

  function initTetTheme() {
    var path = (window.location && window.location.pathname) || '';
    var isAdmin = path.indexOf('/admin') === 0;
    var isTv = path.indexOf('/tv') === 0;
    if (document.body) {
      document.body.classList.add('cv-tet-2027');
      if (isAdmin) document.body.classList.add('cv-admin-tet');
      if (isTv) document.body.classList.add('cv-tv-tet');
    }
    mountHeaderLightBar();
    mountTetLogo();
    if (isTv) return;
    mountTetTopCountdownBar();
    if (isAdmin) return;
    mountCornerDecor();
    mountTetLixi();
    var startPetals = function () { setTimeout(mountTetPetals, 1200); };
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(startPetals, { timeout: 2000 });
    } else {
      startPetals();
    }
    mountCommunityFeatures();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initTetTheme);
  } else {
    initTetTheme();
  }
})();
