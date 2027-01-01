(function () {
  'use strict';

  var SKIP_PREFIXES = ['/admin', '/operations', '/ads-gate', '/tv'];
  var CSS_URL = '/css/community-features.css?v=1.0.8';
  var CHAT_POLL_MS = 8000;
  var HEARTBEAT_MS = 45000;
  var viewerKeyStorageKey = 'cv_community_viewer_id';

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function safeUrl(value) {
    try {
      var u = new URL(value, window.location.origin);
      return /^https?:$/.test(u.protocol) || u.pathname.startsWith('/') ? u.href : '/favicon.svg';
    } catch (_) {
      return '/favicon.svg';
    }
  }

  function renderBadgesHtml(role, rank, isVip) {
    var parts = [];
    if (role === 'admin') {
      parts.push('<span class="cv-badge cv-badge-admin" title="Quản trị viên CineViet">QTV</span>');
      if (isVip) {
        parts.push('<span class="cv-badge cv-badge-vip" title="Thành viên VIP">VIP</span>');
      }
      return parts.join('');
    }
    if (isVip) {
      parts.push('<span class="cv-badge cv-badge-vip" title="Thành viên VIP">VIP</span>');
    }
    var r = rank && Number.isFinite(Number(rank.level)) ? rank : null;
    if (r) {
      var tier = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'legend'].includes(r.tier) ? r.tier : 'bronze';
      parts.push(
        '<span class="cv-badge cv-badge-rank-' + tier + '" title="Cấp ' + r.level + ' (' + (Number(r.xp) || 0) + ' XP)">' +
          'Lv.' + r.level + ' · ' + esc(r.title || 'Tân Binh') +
        '</span>'
      );
    } else {
      parts.push('<span class="cv-badge cv-badge-rank-bronze">Lv.1 · Tân Binh</span>');
    }
    return parts.join('');
  }

  window.CineVietRankBadge = {
    html: renderBadgesHtml
  };

  var VALID_TIERS = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'legend'];

  function resolveAvatarTier(role, rank) {
    if (role === 'admin') return 'admin';
    var tier = rank && typeof rank.tier === 'string' ? rank.tier : '';
    return VALID_TIERS.includes(tier) ? tier : 'bronze';
  }

  var VIP_GLOW_TIERS = new Set(['gold', 'platinum', 'diamond', 'legend', 'admin']);
  var SHIMMER_NAME_TIERS = new Set(['gold', 'legend', 'admin']);

  function renderFramedAvatarHtml(src, alt, imgExtraClass, role, rank, size, extraImgAttrs) {
    var tier = resolveAvatarTier(role, rank);
    var safeSize = (size === 'lg' || size === 'sm') ? size : 'md';
    var cls = 'cv-avatar-core' + (imgExtraClass ? ' ' + imgExtraClass : '');
    var glowCls = VIP_GLOW_TIERS.has(tier) ? ' avatar-glow-vip' : '';
    return (
      '<span class="cv-avatar-framed cv-avatar-framed--' + safeSize + ' cv-avatar-tier-' + tier + '">' +
        '<img src="' + esc(safeUrl(src || '/images/avatar-default.svg')) + '" alt="' + esc(alt || '') + '" class="' + esc(cls) + '"' + (extraImgAttrs ? ' ' + extraImgAttrs : '') + ' />' +
        '<img class="cv-avatar-frame-img' + glowCls + '" src="/images/tet/frames/' + tier + '.png" alt="" aria-hidden="true" />' +
        '<span class="cv-frame-sparkle cv-frame-sparkle--1" aria-hidden="true"></span>' +
        '<span class="cv-frame-sparkle cv-frame-sparkle--2" aria-hidden="true"></span>' +
        '<span class="cv-frame-sparkle cv-frame-sparkle--3" aria-hidden="true"></span>' +
        '<span class="cv-frame-sparkle cv-frame-sparkle--4" aria-hidden="true"></span>' +
      '</span>'
    );
  }

  function applyAvatarFrameToElement(imgEl, role, rank, size) {
    if (!imgEl || !imgEl.parentNode) return;
    var tier = resolveAvatarTier(role, rank);
    var safeSize = (size === 'lg' || size === 'sm') ? size : 'md';
    var parent = imgEl.parentNode;
    if (parent.classList && parent.classList.contains('cv-avatar-framed')) {
      parent.className = 'cv-avatar-framed cv-avatar-framed--' + safeSize + ' cv-avatar-tier-' + tier;
      var overlay = parent.querySelector('.cv-avatar-frame-img');
      if (overlay) overlay.src = '/images/tet/frames/' + tier + '.png';
      return;
    }
    var wrap = document.createElement('span');
    wrap.className = 'cv-avatar-framed cv-avatar-framed--' + safeSize + ' cv-avatar-tier-' + tier;
    parent.insertBefore(wrap, imgEl);
    imgEl.classList.add('cv-avatar-core');
    wrap.appendChild(imgEl);

    var frameImg = document.createElement('img');
    frameImg.className = 'cv-avatar-frame-img';
    frameImg.src = '/images/tet/frames/' + tier + '.png';
    frameImg.alt = '';
    frameImg.setAttribute('aria-hidden', 'true');
    wrap.appendChild(frameImg);

    for (var i = 1; i <= 4; i++) {
      var sp = document.createElement('span');
      sp.className = 'cv-frame-sparkle cv-frame-sparkle--' + i;
      sp.setAttribute('aria-hidden', 'true');
      wrap.appendChild(sp);
    }
  }

  var TIER_NAME_ICONS = {
    admin: '👑',
    bronze: '🌱',
    silver: '🍿',
    gold: '🔥',
    platinum: '❄️',
    diamond: '💎',
    legend: '🐉'
  };

  function renderGlowNameHtml(name, role, rank, extraClass) {
    var tier = resolveAvatarTier(role, rank);
    var icon = TIER_NAME_ICONS[tier] || '🌱';
    var cls = 'cv-name-glow cv-name-glow-' + tier + (extraClass ? ' ' + extraClass : '');
    var textCls = SHIMMER_NAME_TIERS.has(tier) ? ' class="text-gold-shimmer"' : '';
    return '<span class="' + esc(cls) + '"><span class="cv-name-glow-icon" aria-hidden="true">' + icon + '</span><span' + textCls + '>' + esc(name || '') + '</span></span>';
  }

  function applyGlowNameToElement(el, role, rank) {
    if (!el) return;
    var tier = resolveAvatarTier(role, rank);
    var icon = TIER_NAME_ICONS[tier] || '🌱';
    var rawText = el.dataset.cvRawName || el.textContent || '';
    el.dataset.cvRawName = rawText;
    el.classList.remove(
      'cv-name-glow-admin', 'cv-name-glow-bronze', 'cv-name-glow-silver',
      'cv-name-glow-gold', 'cv-name-glow-platinum', 'cv-name-glow-diamond', 'cv-name-glow-legend'
    );
    el.classList.add('cv-name-glow', 'cv-name-glow-' + tier);
    var textCls = SHIMMER_NAME_TIERS.has(tier) ? ' class="text-gold-shimmer"' : '';
    el.innerHTML = '<span class="cv-name-glow-icon" aria-hidden="true">' + icon + '</span><span' + textCls + '>' + esc(rawText) + '</span>';
  }

  function getBannerUrl(role, rank) {
    return '/images/tet/banners/' + resolveAvatarTier(role, rank) + '.png';
  }

  var TET_STICKER_IDS = new Set([
    'xin-chao', 'xuat-sac', 'tet-dong-day', 'nhan-li-xi',
    'xem-chung', 'tha-tim', 'cuoi-be-bung', 'hong-phim-moi',
    'xuan-phat-tai', 'me-ly', 'cay-phim-tet', 'van-su-nhu-y'
  ]);

  function renderCommentRichText(text, small) {
    var escaped = esc(text || '');
    var cls = small ? 'cv-comment-sticker cv-comment-sticker--sm' : 'cv-comment-sticker';
    return escaped.replace(/\[tet:([a-z0-9-]+)\]/gi, function (match, rawId) {
      var id = String(rawId || '').toLowerCase();
      if (!TET_STICKER_IDS.has(id)) return match;
      return '<img class="' + cls + '" src="/images/tet/stickers/' + id + '.png" alt="" loading="lazy" />';
    });
  }

  window.CineVietAvatarFrame = {
    tierFor: resolveAvatarTier,
    html: renderFramedAvatarHtml,
    applyToElement: applyAvatarFrameToElement,
    nameHtml: renderGlowNameHtml,
    applyNameGlow: applyGlowNameToElement,
    bannerUrl: getBannerUrl,
    renderStickers: renderCommentRichText
  };

  function getClientPlatformInfo() {
    try {
      var navPlat = String(navigator.userAgentData?.platform || navigator.platform || '').toLowerCase();
      var ua = String(navigator.userAgent || '').toLowerCase();
      if (window.__CINEVIET_DESKTOP__ || window.__TAURI__ || window.__TAURI_INTERNALS__ || window.__TAURI_METADATA__) {
        var os = 'windows';
        if (navPlat.indexOf('mac') >= 0 || ua.indexOf('mac') >= 0) os = 'macos';
        else if (navPlat.indexOf('linux') >= 0 || ua.indexOf('linux') >= 0 || ua.indexOf('x11') >= 0) os = 'linux';
        return { clientType: 'desktop', clientOs: os };
      }
      if (window.Capacitor || window.location?.protocol === 'capacitor:') {
        var mobOs = (typeof window.Capacitor?.getPlatform === 'function')
          ? String(window.Capacitor.getPlatform()).toLowerCase()
          : ((/iphone|ipad|ipod/.test(ua) || window.location?.protocol === 'capacitor:') ? 'ios' : 'android');
        return { clientType: 'mobile', clientOs: mobOs === 'ios' ? 'ios' : 'android' };
      }
    } catch (_) {}
    return { clientType: 'web', clientOs: '' };
  }

  function getStoredUser() {
    try {
      var raw = localStorage.getItem('kk_user');
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function getViewerId() {
    try {
      var existing = sessionStorage.getItem(viewerKeyStorageKey);
      if (existing) return existing;
      var generated = 'v_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      sessionStorage.setItem(viewerKeyStorageKey, generated);
      return generated;
    } catch (_) {
      return 'v_anon';
    }
  }

  function ensureStylesheet() {
    if (document.querySelector('link[href*="/css/community-features.css"]')) return;
    var link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = CSS_URL;
    document.head.appendChild(link);
  }

  function getNowWatchingPayload() {
    var path = window.location.pathname || '';
    if (!path.startsWith('/xem-phim/')) return null;
    var parts = path.split('/').filter(Boolean);
    var slug = parts[1] || '';
    var titleEl = document.getElementById('watch-movie-title') || document.getElementById('m-info-title') || document.querySelector('h1');
    var name = titleEl ? titleEl.textContent.trim() : slug.replace(/-/g, ' ');
    if (!slug) return null;
    return { slug: slug, name: name.slice(0, 80) };
  }

  // --------------------------------------------------------------------------
  // 1. Curated Topics ("Bạn đang quan tâm gì?") + Community Hub on Homepage
  // --------------------------------------------------------------------------
  var CURATED_TOPICS = [
    {
      badge: 'Tết 2027',
      title: 'Phim Tết & Gia Đình',
      cta: 'Sum vầy đầu xuân →',
      href: '/phim-tet',
      gradient: 'linear-gradient(135deg, #991B1B 0%, #2A080C 100%)'
    },
    {
      badge: 'K-Drama',
      title: 'Tình Cảm Chữa Lành',
      cta: 'Khám phá ngay →',
      href: '/phim-han-quoc',
      gradient: 'linear-gradient(135deg, #9D174D 0%, #1E1B4B 100%)'
    },
    {
      badge: 'Cổ Trang',
      title: 'Kiếm Hiệp & Tiên Hiệp',
      cta: 'Cày trọn bộ →',
      href: '/phim-trung-quoc',
      gradient: 'linear-gradient(135deg, #B45309 0%, #1F1209 100%)'
    },
    {
      badge: 'Anime Hot',
      title: 'Hoạt Hình & Shonen',
      cta: 'Xem Vietsub 4K →',
      href: '/hoat-hinh',
      gradient: 'linear-gradient(135deg, #0369A1 0%, #090D16 100%)'
    },
    {
      badge: 'Chiếu Rạp',
      title: 'Hành Động Bom Tấn',
      cta: 'Bùng nổ âm thanh →',
      href: '/kham-pha?category=hanh-dong',
      gradient: 'linear-gradient(135deg, #991B1B 0%, #090D16 100%)'
    },
    {
      badge: 'Xem Chung',
      title: 'Sảnh Phòng Xem Online',
      cta: 'Vào phòng ngay →',
      href: '/xem-chung',
      gradient: 'linear-gradient(135deg, #1D4ED8 0%, #0F172A 100%)'
    }
  ];

  function renderCuratedTopics(anchorEl, mobilePrefix) {
    if (!anchorEl || document.getElementById('cv-topics-section')) return;
    var sec = document.createElement('section');
    sec.id = 'cv-topics-section';
    sec.className = mobilePrefix ? 'cv-topics-section mb-6' : 'cv-topics-section';

    var cardsHtml = CURATED_TOPICS.map(function (item) {
      var targetHref = mobilePrefix && item.href.startsWith('/kham-pha') ? '/mobile' + item.href : item.href;
      return (
        '<a class="cv-topic-card" href="' + esc(targetHref) + '" style="background:' + item.gradient + '">' +
          '<div>' +
            '<span class="cv-topic-badge">' + esc(item.badge) + '</span>' +
            '<div class="cv-topic-name">' + esc(item.title) + '</div>' +
          '</div>' +
          '<span class="cv-topic-cta">' + esc(item.cta) + '</span>' +
        '</a>'
      );
    }).join('');

    sec.innerHTML =
      '<div class="cv-topics-header">' +
        '<h2 class="cv-topics-title"><span class="material-symbols-outlined text-secondary-fixed" style="font-size:22px;">auto_awesome</span><span>Bạn đang quan tâm gì?</span></h2>' +
        '<a href="' + (mobilePrefix ? '/mobile/kham-pha' : '/kham-pha') + '" style="font-size:12px;color:#38BDF8;font-weight:700;text-decoration:none;white-space:nowrap;">Xem tất cả →</a>' +
      '</div>' +
      '<div class="cv-topics-grid">' + cardsHtml + '</div>';

    anchorEl.parentNode.insertBefore(sec, anchorEl);
  }

  function renderCommunityHubContainer(anchorEl, mobilePrefix) {
    if (!anchorEl || document.getElementById('cv-community-hub')) return;
    var hub = document.createElement('section');
    hub.id = 'cv-community-hub';
    hub.className = mobilePrefix ? 'cv-community-hub mb-6' : 'cv-community-hub';
    hub.innerHTML =
      '<div class="cv-hub-head">' +
        '<h2><span class="material-symbols-outlined text-primary-container" style="font-size:24px;">forum</span><span>Cộng Đồng & Top Bình Luận</span></h2>' +
        '<div class="cv-hub-actions">' +
          '<span class="cv-hub-stat" id="cv-hub-online-stat"><span class="cv-chat-meta-dot"></span> Đang tải...</span>' +
          '<a class="cv-hub-lobby-cta" href="/xem-chung"><span class="material-symbols-outlined" style="font-size:16px;">group</span><span>Mở Sảnh Xem Chung</span></a>' +
        '</div>' +
      '</div>' +
      '<div id="cv-hub-comments-rail" class="cv-hub-comments-rail">' +
        '<div style="grid-column:1/-1;color:#94A3B8;font-size:13px;">Đang tải bình luận nổi bật...</div>' +
      '</div>' +
      '<div class="cv-hub-columns" id="cv-hub-columns"></div>';

    anchorEl.parentNode.insertBefore(hub, anchorEl);
    hydrateCommunityHub(mobilePrefix);
  }

  async function hydrateCommunityHub(mobilePrefix) {
    try {
      var res = await fetch('/api/community/highlights');
      var json = await res.json();
      if (!json?.status || !json.data) return;
      var d = json.data;
      var detailPrefix = mobilePrefix ? '/mobile/chi-tiet.html?slug=' : '/phim/';
      var khamPhaPrefix = mobilePrefix ? '/mobile/kham-pha' : '/kham-pha';

      var statEl = document.getElementById('cv-hub-online-stat');
      if (statEl) {
        statEl.innerHTML = '<span class="cv-chat-meta-dot"></span><span>' + (d.onlineCount || 1) + ' online · ' + (d.activeRoomsCount || 0) + ' phòng Xem Chung</span>';
      }

      var commentsRail = document.getElementById('cv-hub-comments-rail');
      if (commentsRail) {
        var topComments = Array.isArray(d.topComments) ? d.topComments : [];
        if (!topComments.length) {
          commentsRail.style.display = 'none';
          commentsRail.innerHTML = '';
        } else {
          commentsRail.style.display = '';
          commentsRail.innerHTML = topComments.slice(0, 4).map(function (c) {
            var link = mobilePrefix ? '/mobile/chi-tiet.html?slug=' + encodeURIComponent(c.movie_slug) : '/phim/' + encodeURIComponent(c.movie_slug);
            var badges = renderBadgesHtml(c.user_role, c.user_rank, false);
            var tier = resolveAvatarTier(c.user_role, c.user_rank);
            return (
              '<a class="cv-hub-comment-card cv-comment-banner-card cv-banner-tier-' + tier + '" href="' + esc(link) + '">' +
                '<div>' +
                  '<div class="cv-hub-comment-user">' +
                    renderFramedAvatarHtml(c.user_avatar || '/images/avatar-default.svg', c.user_name, '', c.user_role, c.user_rank, 'sm') +
                    '<div style="min-width:0;display:flex;flex-wrap:wrap;align-items:center;gap:4px;">' +
                      renderGlowNameHtml(c.user_name, c.user_role, c.user_rank) +
                      badges +
                    '</div>' +
                  '</div>' +
                  '<p class="cv-hub-comment-text" style="margin-top:8px;">' + renderCommentRichText(c.content, true) + '</p>' +
                '</div>' +
                '<div class="cv-hub-comment-footer">' +
                  '<span class="cv-hub-comment-movie">' + esc(c.movie_name) + '</span>' +
                  '<span>❤️ ' + Number(c.likes || 0) + '</span>' +
                '</div>' +
              '</a>'
            );
          }).join('');
        }
      }

      var cols = document.getElementById('cv-hub-columns');
      if (cols) {
        var favSource = (Array.isArray(d.mostFavorited) && d.mostFavorited.length) ? d.mostFavorited : (d.topTrending || []);
        var trendingSource = d.topTrending || [];
        var commentItems = (Array.isArray(d.recentComments) && d.recentComments.length)
          ? d.recentComments
          : (Array.isArray(d.topComments) ? d.topComments : []);

        var renderMovieRows = function (items, suffixFormatter) {
          if (!items.length) return '<div style="font-size:12px;color:#94A3B8;">Chưa có dữ liệu.</div>';
          return items.slice(0, 5).map(function (m, idx) {
            var href = mobilePrefix ? '/mobile/chi-tiet.html?slug=' + encodeURIComponent(m.slug) : detailPrefix + encodeURIComponent(m.slug);
            var poster = m.poster_url || '/favicon.svg';
            return (
              '<a class="cv-hub-row" href="' + esc(href) + '">' +
                '<span class="cv-hub-rank">' + (idx + 1) + '</span>' +
                '<img class="cv-hub-thumb" src="' + esc(safeUrl(poster)) + '" alt="" loading="lazy">' +
                '<div class="cv-hub-row-info">' +
                  '<div class="cv-hub-row-title">' + esc(m.name) + '</div>' +
                  '<div class="cv-hub-row-sub">' + esc(suffixFormatter(m)) + '</div>' +
                '</div>' +
              '</a>'
            );
          }).join('');
        };

        var renderRecentCommentsPanel = function (items) {
          if (!items.length) {
            return '<div style="font-size:12.5px;color:#94A3B8;line-height:1.5;padding:6px 2px;">Chưa có bình luận mới. Hãy vào một bộ phim bất kỳ để chia sẻ cảm nhận đầu tiên!</div>';
          }
          return items.slice(0, 5).map(function (c) {
            var href = mobilePrefix ? '/mobile/chi-tiet.html?slug=' + encodeURIComponent(c.movie_slug) : detailPrefix + encodeURIComponent(c.movie_slug);
            var badges = renderBadgesHtml(c.user_role, c.user_rank, false);
            return (
              '<a class="cv-hub-row" href="' + esc(href) + '" style="align-items:flex-start;">' +
                renderFramedAvatarHtml(c.user_avatar || '/images/avatar-default.svg', c.user_name, '', c.user_role, c.user_rank, 'sm') +
                '<div class="cv-hub-row-info">' +
                  '<div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;">' +
                    renderGlowNameHtml(c.user_name, c.user_role, c.user_rank, 'cv-hub-row-title') +
                    badges +
                  '</div>' +
                  '<div style="font-size:12px;color:#CBD5E1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;">' + renderCommentRichText(c.content, true) + '</div>' +
                  '<div class="cv-hub-row-sub" style="color:#FBBF24;margin-top:1px;">' + esc(c.movie_name) + '</div>' +
                '</div>' +
              '</a>'
            );
          }).join('');
        };

        cols.innerHTML =
          '<div class="cv-hub-panel">' +
            '<h3><span class="material-symbols-outlined" style="font-size:16px;color:#FBBF24;">trending_up</span><span>Đang Thịnh Hành</span></h3>' +
            '<div class="cv-hub-list">' +
              renderMovieRows(trendingSource, function (m) {
                return [m.episode_current, m.year].filter(Boolean).join(' • ') || 'Full HD';
              }) +
            '</div>' +
          '</div>' +
          '<div class="cv-hub-panel">' +
            '<h3><span class="material-symbols-outlined" style="font-size:16px;color:#E50914;">favorite</span><span>Yêu Thích Cộng Đồng</span></h3>' +
            '<div class="cv-hub-list">' +
              renderMovieRows(favSource, function (m) {
                return m.count ? (m.count + ' lượt lưu vào tủ') : (m.episode_current || 'Đề xuất');
              }) +
            '</div>' +
          '</div>' +
          '<div class="cv-hub-panel">' +
            '<h3><span class="material-symbols-outlined" style="font-size:16px;color:#38BDF8;">chat</span><span>Bình Luận</span></h3>' +
            '<div class="cv-hub-list">' +
              renderRecentCommentsPanel(commentItems) +
            '</div>' +
          '</div>';
      }
    } catch (_) {}
  }

  async function hydrateTetMovieRow(anchorEl, mobilePrefix) {
    if (!anchorEl || document.getElementById('cv-section-phim-tet')) return;
    var section = document.createElement('section');
    section.id = 'cv-section-phim-tet';
    section.className = mobilePrefix ? 'w-full mb-6' : 'scroll-mt-24 space-y-space-md';
    anchorEl.parentNode.insertBefore(section, anchorEl.nextSibling);

    try {
      var res = await fetch('/api/catalog?topic=phim-tet&limit=12');
      var json = await res.json();
      var items = (json && json.status && json.data && Array.isArray(json.data.items)) ? json.data.items : [];
      if (!items.length) {
        section.remove();
        return;
      }
      var allHref = mobilePrefix ? '/mobile/kham-pha?topic=phim-tet' : '/kham-pha?topic=phim-tet';
      var detailPrefix = mobilePrefix ? '/mobile/chi-tiet.html?slug=' : '/phim/';
      var limitCards = mobilePrefix ? 10 : 6;
      var cardsHtml = items.slice(0, limitCards).map(function (m) {
        var poster = safeUrl(m.poster_url || m.thumb_url || '/favicon-tet-2027.png');
        var badge = esc(m.lang || m.quality || 'FHD');
        var year = m.year ? esc(String(m.year)) : '2027';
        var ep = m.episode_current ? esc(m.episode_current) : 'Full';
        return (
          '<a href="' + esc(detailPrefix + encodeURIComponent(m.slug)) + '" class="cv-tet-card">' +
            '<div class="cv-tet-card-thumb">' +
              '<img src="' + esc(poster) + '" alt="' + esc(m.name || '') + '" loading="lazy" />' +
              '<span class="cv-tet-card-badge">' + badge + '</span>' +
            '</div>' +
            '<div class="cv-tet-card-body">' +
              '<h3 class="cv-tet-card-title">' + esc(m.name || '') + '</h3>' +
              '<p class="cv-tet-card-meta">' + year + ' · ' + ep + '</p>' +
            '</div>' +
          '</a>'
        );
      }).join('');

      section.innerHTML =
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px;">' +
          '<div style="display:flex;align-items:center;gap:10px;">' +
            '<span style="width:6px;height:24px;border-radius:999px;background:linear-gradient(180deg,#F5C542,#D91E2A);display:inline-block;"></span>' +
            '<h2 style="margin:0;font-size:20px;font-weight:800;color:#F5C542;letter-spacing:-0.01em;">Phim Tết &amp; Sum Vầy 2027</h2>' +
          '</div>' +
          '<a href="' + esc(allHref) + '" style="font-size:13px;font-weight:600;color:#FDE68A;text-decoration:none;white-space:nowrap;">Xem tất cả →</a>' +
        '</div>' +
        '<div class="cv-tet-rail">' + cardsHtml + '</div>';
    } catch (_) {
      section.remove();
    }
  }

  function mountHomeCommunityWidgets() {
    var path = window.location.pathname || '/';
    var isDesktopHome = path === '/' || path === '/index.html';
    var isMobileHome = path === '/mobile' || path === '/mobile/' || path === '/mobile/index.html';
    if (!isDesktopHome && !isMobileHome) return;

    if (isDesktopHome) {
      var continueSec = document.getElementById('section-continue-watching') || document.getElementById('section-chieu-rap');
      if (continueSec) {
        renderCuratedTopics(continueSec, false);
        hydrateTetMovieRow(document.getElementById('cv-curated-topics') || continueSec, false);
      }
      var promoSec = document.getElementById('home-cinema-promo');
      if (promoSec) renderCommunityHubContainer(promoSec, false);
    } else if (isMobileHome) {
      var mContinue = document.getElementById('m-section-continue');
      if (mContinue) {
        renderCuratedTopics(mContinue, true);
        hydrateTetMovieRow(document.getElementById('cv-curated-topics') || mContinue, true);
      }
      var mMainSections = document.querySelectorAll('main > section');
      var mPromo = mMainSections.length ? mMainSections[mMainSections.length - 1] : null;
      if (mPromo) renderCommunityHubContainer(mPromo, true);
    }
  }

  // --------------------------------------------------------------------------
  // 2. Floating Global Community Chat
  // --------------------------------------------------------------------------
  function mountFloatingChat() {
    var path = window.location.pathname || '/';
    if (SKIP_PREFIXES.some(function (prefix) { return path.indexOf(prefix) === 0; })) return;
    if (document.getElementById('cv-community-chat-root')) return;

    var root = document.createElement('div');
    root.id = 'cv-community-chat-root';
    root.innerHTML =
      '<div class="cv-chat-drawer" id="cv-chat-drawer" aria-hidden="true">' +
        '<div class="cv-chat-header">' +
          '<div class="cv-chat-header-info">' +
            '<h3><span class="material-symbols-outlined" style="font-size:18px;color:#38BDF8;">forum</span><span>Cộng Đồng CineViet</span></h3>' +
            '<div class="cv-chat-header-meta">' +
              '<span class="cv-chat-meta-dot" aria-hidden="true"></span>' +
              '<span id="cv-chat-meta-text">1 online · 0 phòng</span>' +
            '</div>' +
          '</div>' +
          '<div class="cv-chat-header-actions">' +
            '<a class="cv-chat-lobby-btn" href="/xem-chung"><span class="material-symbols-outlined" style="font-size:14px;">group</span><span>Xem Chung</span></a>' +
            '<button class="cv-chat-close-btn" id="cv-chat-close" type="button" aria-label="Đóng chat cộng đồng"><span class="material-symbols-outlined" style="font-size:16px;">close</span></button>' +
          '</div>' +
        '</div>' +
        '<div class="cv-chat-messages" id="cv-chat-messages">' +
          '<div class="cv-chat-empty">Chào mừng bạn đến phòng chat CineViet! Hãy chia sẻ bộ phim bạn đang xem.</div>' +
        '</div>' +
        '<div class="cv-chat-quickbar" id="cv-chat-quickbar">' +
          '<button type="button" class="cv-chat-quickpill" data-msg="Hế lu cả nhà ❄️">Hế lu cả nhà ❄️</button>' +
          '<button type="button" class="cv-chat-quickpill" data-msg="Tối nay cày phim gì hay nhỉ? 🍿">Gợi ý phim hay 🍿</button>' +
          '<button type="button" class="cv-chat-quickpill" data-msg="Vào phòng Xem Chung cùng mình đi!">Rủ Xem Chung 🎥</button>' +
        '</div>' +
        '<div class="cv-chat-compose" id="cv-chat-compose"></div>' +
      '</div>' +
      '<button class="cv-chat-fab" id="cv-chat-fab" type="button" aria-label="Mở chat cộng đồng CineViet" aria-expanded="false" title="Chat Cộng Đồng CineViet">' +
        '<span class="cv-chat-fab-dot" aria-hidden="true"></span>' +
        '<span class="cv-chat-fab-badge" id="cv-fab-count">1</span>' +
        '<span class="cv-chat-fab-icon" aria-hidden="true">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
            '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" fill="rgba(56, 189, 248, 0.22)" stroke="#38BDF8"/>' +
            '<circle cx="9.2" cy="11.8" r="1" fill="#F8FAFC" stroke="none"/>' +
            '<circle cx="12.2" cy="11.8" r="1" fill="#F8FAFC" stroke="none"/>' +
            '<circle cx="15.2" cy="11.8" r="1" fill="#F8FAFC" stroke="none"/>' +
          '</svg>' +
        '</span>' +
        '<span class="cv-chat-fab-close-icon" aria-hidden="true">' +
          '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#F8FAFC" stroke-width="2.4" stroke-linecap="round">' +
            '<path d="M18 6L6 18M6 6l12 12"/>' +
          '</svg>' +
        '</span>' +
        '<span class="cv-chat-fab-tooltip" id="cv-fab-status">Chat Cộng Đồng · 1 online</span>' +
      '</button>';

    document.body.appendChild(root);

    var fab = document.getElementById('cv-chat-fab');
    var drawer = document.getElementById('cv-chat-drawer');
    var closeBtn = document.getElementById('cv-chat-close');
    var msgBox = document.getElementById('cv-chat-messages');
    var composeBox = document.getElementById('cv-chat-compose');
    var quickbar = document.getElementById('cv-chat-quickbar');
    var fabStatus = document.getElementById('cv-fab-status');
    var fabCount = document.getElementById('cv-fab-count');
    var metaText = document.getElementById('cv-chat-meta-text');
    var isOpen = false;
    var serverCanPost = null;
    var lastComposerMode = '';
    var lastRenderSig = '';
    var cachedMessages = [];
    var hasLoadedChat = false;

    function canSendChat() {
      return serverCanPost !== null ? serverCanPost : Boolean(getStoredUser());
    }

    if (quickbar && !quickbar.dataset.wired) {
      quickbar.dataset.wired = '1';
      quickbar.addEventListener('click', function (e) {
        var btn = e.target.closest('.cv-chat-quickpill');
        if (!btn) return;
        if (!canSendChat()) {
          window.showToast?.('Vui lòng đăng nhập để gửi tin nhắn (bạn vẫn xem được toàn bộ tin nhắn)', 'warning');
          return;
        }
        var activeInput = document.getElementById('cv-chat-input');
        if (!activeInput) return;
        activeInput.value = btn.getAttribute('data-msg') || '';
        activeInput.focus();
      });
    }

    function renderComposer(force) {
      var allowed = canSendChat();
      var nextMode = allowed ? 'auth' : 'guest';
      if (!force && lastComposerMode === nextMode) return;
      lastComposerMode = nextMode;

      if (!allowed) {
        if (quickbar) {
          quickbar.style.display = 'flex';
          quickbar.classList.add('is-guest');
        }
        var loginUrl = '/auth?redirect=' + encodeURIComponent(window.location.pathname + window.location.search);
        composeBox.innerHTML =
          '<div class="cv-chat-guest-note">Chế độ chỉ xem · Đăng nhập để gửi tin nhắn cùng mọi người</div>' +
          '<div class="cv-chat-form cv-chat-form--guest">' +
            '<input class="cv-chat-input cv-chat-input--locked" id="cv-chat-input-guest" type="text" readonly value="" placeholder="Đăng nhập để gửi tin nhắn..." aria-label="Đăng nhập để gửi tin nhắn">' +
            '<a class="cv-chat-send cv-chat-login-btn" href="' + esc(loginUrl) + '">Đăng nhập</a>' +
          '</div>';
        var guestInput = document.getElementById('cv-chat-input-guest');
        guestInput?.addEventListener('click', function () {
          window.showToast?.('Bạn đang xem với tư cách khách. Đăng nhập để gửi tin nhắn!', 'warning');
        });
        return;
      }

      if (quickbar) {
        quickbar.style.display = 'flex';
        quickbar.classList.remove('is-guest');
      }
      composeBox.innerHTML =
        '<form class="cv-chat-form" id="cv-chat-form">' +
          '<input class="cv-chat-input" id="cv-chat-input" type="text" maxlength="280" placeholder="Nhắn gì đó cùng cộng đồng..." autocomplete="off">' +
          '<button class="cv-chat-send" id="cv-chat-send" type="submit"><span>Gửi</span><span class="material-symbols-outlined" style="font-size:15px;">send</span></button>' +
        '</form>';
      var form = document.getElementById('cv-chat-form');
      var input = document.getElementById('cv-chat-input');
      var sendBtn = document.getElementById('cv-chat-send');

      form?.addEventListener('submit', async function (e) {
        e.preventDefault();
        var text = (input?.value || '').trim();
        if (!text || sendBtn.disabled) return;
        sendBtn.disabled = true;
        try {
          var res = await fetch('/api/community/chat', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: text,
              nowWatching: getNowWatchingPayload()
            })
          });
          var data = await res.json();
          if (res.ok && data.status) {
            input.value = '';
            await fetchChat(true);
          } else {
            window.showToast?.(data.message || 'Không thể gửi tin nhắn', 'error');
            if (res.status === 401) {
              serverCanPost = false;
              renderComposer(true);
            }
          }
        } catch (_) {
          window.showToast?.('Lỗi kết nối chat cộng đồng', 'error');
        } finally {
          sendBtn.disabled = false;
        }
      });
    }

    function renderMessages(messages) {
      if (!Array.isArray(messages) || !messages.length) {
        if (lastRenderSig !== 'empty') {
          lastRenderSig = 'empty';
          msgBox.innerHTML = '<div class="cv-chat-empty">Chưa có tin nhắn nào. Hãy gửi lời chào đầu tiên tới cộng đồng CineViet!</div>';
        }
        return;
      }
      var sig = messages.length + ':' + String(messages[messages.length - 1].id || '');
      if (sig === lastRenderSig) return;
      var wasAtBottom = msgBox.scrollTop + msgBox.clientHeight >= msgBox.scrollHeight - 48;
      var isInitialRender = lastRenderSig === '' || lastRenderSig === 'empty';
      lastRenderSig = sig;
      msgBox.innerHTML = messages.map(function (m) {
        var isAdmin = m.userRole === 'admin';
        var badges = renderBadgesHtml(m.userRole, m.userRank, m.isVip);
        var watchBadge = m.nowWatching && m.nowWatching.slug
          ? '<a class="cv-chat-watching" href="/phim/' + esc(encodeURIComponent(m.nowWatching.slug)) + '">▶ Đang xem: ' + esc(m.nowWatching.name) + '</a>'
          : '';
        return (
          '<div class="cv-chat-item' + (isAdmin ? ' cv-chat-item--admin' : '') + '">' +
            renderFramedAvatarHtml(m.userAvatar || '/images/avatar-default.svg', m.userName, 'cv-chat-avatar', m.userRole, m.userRank, 'sm') +
            '<div class="cv-chat-body">' +
              '<div class="cv-chat-meta">' +
                '<div class="cv-chat-author-wrap">' +
                  renderGlowNameHtml(m.userName, m.userRole, m.userRank, 'cv-chat-author') +
                  badges +
                '</div>' +
                '<span class="cv-chat-time">' + esc(m.time || '') + '</span>' +
              '</div>' +
              '<p class="cv-chat-text">' + renderCommentRichText(m.text, true) + '</p>' +
              watchBadge +
            '</div>' +
          '</div>'
        );
      }).join('');
      if (isInitialRender || wasAtBottom) msgBox.scrollTop = msgBox.scrollHeight;
    }

    function updateCounters(onlineCount, activeRoomsCount) {
      var o = Math.max(1, Number(onlineCount || 1));
      var r = Math.max(0, Number(activeRoomsCount || 0));
      var summary = o + ' online · ' + r + ' phòng xem chung';
      if (fabCount) fabCount.textContent = String(o);
      if (fabStatus) fabStatus.textContent = 'Chat Cộng Đồng · ' + summary;
      if (fab) fab.title = 'Chat Cộng Đồng (' + summary + ')';
      if (metaText) metaText.textContent = summary;
    }

    async function fetchChat(forceStickBottom) {
      try {
        var res = await fetch('/api/community/chat?limit=100', { credentials: 'include' });
        var data = await res.json();
        if (!data?.status) return;
        if (typeof data.canPost === 'boolean') {
          serverCanPost = data.canPost;
          if (isOpen) renderComposer(false);
        }
        cachedMessages = Array.isArray(data.messages) ? data.messages : [];
        hasLoadedChat = true;
        updateCounters(data.onlineCount, data.activeRoomsCount);
        if (isOpen) {
          if (forceStickBottom) lastRenderSig = '';
          renderMessages(cachedMessages);
        }
      } catch (_) {}
    }

    async function sendHeartbeat() {
      try {
        var watching = getNowWatchingPayload();
        var clientMeta = getClientPlatformInfo();
        var headers = {
          'Content-Type': 'application/json',
          'X-Viewer-Id': getViewerId()
        };
        if (clientMeta.clientType && clientMeta.clientType !== 'web') {
          headers['X-Client-Type'] = clientMeta.clientType;
        }
        if (clientMeta.clientOs) {
          headers['X-Client-OS'] = clientMeta.clientOs;
        }
        var payload = watching ? { movieSlug: watching.slug, movieName: watching.name } : {};
        if (clientMeta.clientOs) payload.clientPlatform = clientMeta.clientOs;
        var res = await fetch('/api/community/heartbeat', {
          method: 'POST',
          credentials: 'include',
          headers: headers,
          body: JSON.stringify(payload)
        });
        var data = await res.json();
        if (data?.status) updateCounters(data.onlineCount, data.activeRoomsCount);
      } catch (_) {}
    }

    function isAutomatedBrowser() {
      try {
        if (navigator.webdriver === true) return true;
        if (window.__nightmare || window._phantom || window.callPhantom) return true;
        if (document.visibilityState === 'prerender') return true;
        var ua = navigator.userAgent || '';
        if (/headlesschrome|meta-webindexer|meta-externalagent|googlebot|bingbot|yandexbot|bytespider|gptbot|claudebot|ahrefsbot|semrushbot|crawler|spider|lighthouse/i.test(ua)) {
          return true;
        }
        if (Array.isArray(navigator.languages) && navigator.languages.length === 0) return true;
      } catch (_) {}
      return false;
    }

    var isPersonInfoPage = /^\/(?:dien-vien|dao-dien|nghe-si)\b/i.test(window.location?.pathname || '');
    var heartbeatStarted = false;
    var heartbeatInterval = null;
    function startHeartbeatLoop() {
      if (heartbeatStarted) return;
      if (isAutomatedBrowser()) return;
      heartbeatStarted = true;
      sendHeartbeat();
      heartbeatInterval = setInterval(sendHeartbeat, HEARTBEAT_MS);
    }

    fab?.addEventListener('click', function () {
      isOpen = !isOpen;
      drawer.classList.toggle('is-open', isOpen);
      drawer.setAttribute('aria-hidden', String(!isOpen));
      fab.classList.toggle('is-open', isOpen);
      fab.setAttribute('aria-expanded', String(isOpen));
      startHeartbeatLoop();
      if (isOpen) {
        renderComposer(false);
        if (hasLoadedChat) renderMessages(cachedMessages);
        fetchChat(false);
      }
    });

    closeBtn?.addEventListener('click', function () {
      isOpen = false;
      drawer.classList.remove('is-open');
      drawer.setAttribute('aria-hidden', 'true');
      fab?.classList.remove('is-open');
      fab?.setAttribute('aria-expanded', 'false');
    });

    fetchChat(false);
    var clientBootMeta = getClientPlatformInfo();
    if (!isAutomatedBrowser()) {
      if (clientBootMeta.clientType !== 'web') {
        startHeartbeatLoop();
      } else if (!isPersonInfoPage) {
        var onHumanSignal = function () {
          window.removeEventListener('pointerdown', onHumanSignal, true);
          window.removeEventListener('keydown', onHumanSignal, true);
          window.removeEventListener('touchstart', onHumanSignal, true);
          startHeartbeatLoop();
        };
        window.addEventListener('pointerdown', onHumanSignal, { capture: true, passive: true });
        window.addEventListener('keydown', onHumanSignal, { capture: true, passive: true });
        window.addEventListener('touchstart', onHumanSignal, { capture: true, passive: true });
        setTimeout(function () {
          if (document.visibilityState !== 'hidden') startHeartbeatLoop();
        }, 12000);
      }
    }
    setInterval(function () {
      if (isOpen) fetchChat(false);
    }, CHAT_POLL_MS);
  }

  // --------------------------------------------------------------------------
  // 3. Moment Screenshot Capture on Watch Page
  // --------------------------------------------------------------------------
  function captureWatchMoment() {
    var video = document.getElementById('TTPhim-player') || document.getElementById('m-player-video') || document.querySelector('#player-viewport video');
    var iframe = document.getElementById('embed-player') || document.getElementById('m-embed-player') || document.querySelector('#player-viewport iframe:not(.hidden)');
    if ((!video || video.classList.contains('hidden')) && iframe && !iframe.classList.contains('hidden')) {
      window.showToast?.('Nguồn phát nhúng ngoài không hỗ trợ chụp khung hình. Hãy chuyển sang nguồn trực tiếp để chụp!', 'warning');
      return;
    }
    if (!video || !video.videoWidth || !video.videoHeight) {
      window.showToast?.('Video chưa sẵn sàng để chụp khoảnh khắc.', 'warning');
      return;
    }
    try {
      var canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      var ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      var fontSize = Math.max(18, Math.round(canvas.width * 0.022));
      ctx.font = '800 ' + fontSize + 'px Montserrat, Arial, sans-serif';
      var pad = Math.max(16, Math.round(canvas.width * 0.02));
      var label = 'CINEVIET.LIVE';
      ctx.fillStyle = 'rgba(9, 13, 22, 0.55)';
      var textWidth = ctx.measureText(label).width;
      ctx.fillRect(canvas.width - textWidth - pad - 18, canvas.height - fontSize - pad - 10, textWidth + 24, fontSize + 16);
      ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
      ctx.fillText(label, canvas.width - textWidth - pad - 6, canvas.height - pad - 6);

      var dataUrl = canvas.toDataURL('image/png');
      var link = document.createElement('a');
      var sec = Math.floor(video.currentTime || 0);
      var slugMatch = (window.location.pathname || '').split('/')[2] || 'phim';
      link.download = 'cineviet-' + slugMatch.replace(/[^a-z0-9_-]/gi, '') + '-' + sec + 's.png';
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.showToast?.('Đã lưu ảnh khoảnh khắc!', 'success');
    } catch (_) {
      window.showToast?.('Trình duyệt chặn xuất ảnh do CORS từ nguồn video hiện tại.', 'warning');
    }
  }

  function wireWatchScreenshotButton() {
    if (window.__cvScreenshotDelegated) return;
    window.__cvScreenshotDelegated = true;
    document.addEventListener('click', function (e) {
      var target = e.target && e.target.closest ? e.target.closest('#btn-screenshot-ep, #m-btn-screenshot-ep') : null;
      if (!target) return;
      e.preventDefault();
      captureWatchMoment();
    });
  }

  // --------------------------------------------------------------------------
  // 4. Quick Comment Chips (Watch Desktop, Watch Mobile, Detail)
  // --------------------------------------------------------------------------
  var QUICK_COMMENTS = [
    '🔥 Siêu phẩm 10/10!',
    '🍿 Cuốn từ tập đầu',
    '😭 Cảm động rơi nước mắt',
    '🧧 Hợp không khí Tết',
    '🎬 Kịch bản quá đỉnh!'
  ];

  function mountQuickCommentChips() {
    var targets = ['watch-comment-input', 'detail-comment-textarea', 'm-comment-input'];
    targets.forEach(function (id) {
      var textarea = document.getElementById(id);
      if (!textarea || textarea.dataset.cvChipsMounted) return;
      textarea.dataset.cvChipsMounted = '1';

      var bar = document.createElement('div');
      bar.className = 'cv-quick-chips';
      QUICK_COMMENTS.forEach(function (phrase) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cv-quick-chip';
        btn.textContent = phrase;
        btn.addEventListener('click', function () {
          var current = textarea.value.trim();
          textarea.value = current ? (current + ' ' + phrase) : phrase;
          textarea.focus();
          textarea.dispatchEvent(new Event('input', { bubbles: true }));
        });
        bar.appendChild(btn);
      });
      textarea.parentNode.insertBefore(bar, textarea);
    });
  }

  function initCommunityFeatures() {
    ensureStylesheet();
    mountHomeCommunityWidgets();
    mountFloatingChat();
    wireWatchScreenshotButton();
    mountQuickCommentChips();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCommunityFeatures);
  } else {
    initCommunityFeatures();
  }

  window.CineVietCommunity = {
    captureWatchMoment: captureWatchMoment,
    mountQuickCommentChips: mountQuickCommentChips
  };
})();
