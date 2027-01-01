const { escapeHtml } = require('./htmlSafety');

function sendPageError(res, error = {}) {
  const status = error.status === 404 || (!error.status && error.message === 'Movie not found') ? 404 : 503;
  const is404 = status === 404;
  const title = error.title || (is404 ? 'Phim đang đi chơi Tết rồi' : 'Nguồn phim tạm thời không khả dụng');
  const description = error.description || (is404
    ? 'Đường dẫn không tồn tại hoặc phim đã đổi lịch phát sóng. Thử quay lại trang chủ để chọn suất chiếu khác.'
    : 'Chưa thể tải dữ liệu từ nguồn phim lúc này. Vui lòng thử tải lại sau; không có tập thay thế nào được phát tự động.');

  res.status(status).set('Cache-Control', 'no-store').set('X-Robots-Tag', 'noindex, follow');
  if (status === 503) res.set('Retry-After', '30');

  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="robots" content="noindex, follow">
  <meta name="theme-color" content="#160407">
  <title>${escapeHtml(title)} | CineViet</title>
  <link rel="icon" href="/favicon-tet-2027.png?v=2" type="image/png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200" />
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background-color: #160407;
      background-image:
        radial-gradient(circle at 50% 0%, rgba(245, 197, 66, 0.16), transparent 48%),
        radial-gradient(circle at 100% 100%, rgba(185, 28, 28, 0.25), transparent 50%),
        radial-gradient(circle at 0% 100%, rgba(127, 29, 29, 0.3), transparent 50%);
      color: #FFF6E0;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 24px;
      line-height: 1.6;
      -webkit-font-smoothing: antialiased;
    }
    .error-card {
      width: 100%;
      max-width: 580px;
      background: rgba(22, 4, 7, 0.92);
      backdrop-filter: blur(24px);
      -webkit-backdrop-filter: blur(24px);
      border: 1px solid rgba(245, 197, 66, 0.32);
      border-radius: 20px;
      padding: clamp(24px, 5vw, 40px);
      text-align: center;
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.78), 0 0 42px rgba(245, 197, 66, 0.12);
      position: relative;
      overflow: hidden;
    }
    .error-card::before {
      content: '';
      position: absolute;
      top: 0;
      left: 20%;
      right: 20%;
      height: 2px;
      background: linear-gradient(90deg, transparent, #F5C542, transparent);
    }
    .brand {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-size: 22px;
      font-weight: 800;
      letter-spacing: 0.06em;
      color: #FFF6E0;
      text-decoration: none;
      margin-bottom: 14px;
    }
    .brand span { color: #F5C542; }
    .mascot-404 {
      display: block;
      width: 158px;
      height: auto;
      margin: 4px auto 10px;
      filter: drop-shadow(0 10px 24px rgba(0, 0, 0, 0.65));
    }
    .status-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 14px;
      border-radius: 9999px;
      background: rgba(245, 197, 66, 0.12);
      border: 1px solid rgba(245, 197, 66, 0.45);
      color: #F5C542;
      font-size: 13px;
      font-weight: 800;
      letter-spacing: 0.08em;
      margin-bottom: 10px;
    }
      text-transform: uppercase;
      margin-bottom: 18px;
    }
    .error-code {
      font-size: clamp(72px, 14vw, 110px);
      font-weight: 900;
      line-height: 1;
      letter-spacing: -0.04em;
      background: linear-gradient(135deg, #ffffff 0%, #a3a6ae 50%, #4b5563 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      margin-bottom: 12px;
      user-select: none;
    }
    h1 {
      font-size: clamp(20px, 4vw, 26px);
      font-weight: 700;
      color: #ffffff;
      letter-spacing: -0.02em;
      margin-bottom: 12px;
      line-height: 1.3;
    }
    p {
      font-size: clamp(14px, 2.5vw, 15px);
      color: #94a3b8;
      max-width: 480px;
      margin: 0 auto 28px;
      line-height: 1.6;
    }
    .search-box {
      margin-bottom: 24px;
    }
    .search-form {
      display: flex;
      align-items: center;
      background: rgba(30, 35, 48, 0.65);
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 12px;
      padding: 4px 6px 4px 14px;
      transition: all 0.2s ease;
    }
    .search-form:focus-within {
      border-color: rgba(229, 9, 20, 0.7);
      box-shadow: 0 0 0 3px rgba(229, 9, 20, 0.2);
      background: rgba(30, 35, 48, 0.95);
    }
    .search-input {
      flex: 1;
      min-width: 0;
      background: transparent;
      border: none;
      color: #ffffff;
      font-family: inherit;
      font-size: 14px;
      padding: 10px 4px;
      outline: none;
    }
    .search-input::placeholder { color: #64748b; }
    .search-button {
      background: #e50914;
      border: none;
      color: #ffffff;
      border-radius: 8px;
      padding: 8px 14px;
      font-family: inherit;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 4px;
      white-space: nowrap;
      flex-shrink: 0;
      transition: all 0.2s ease;
    }
    .search-button:hover { background: #b80914; transform: translateY(-1px); }
    .nav-actions {
      display: flex;
      gap: 12px;
      justify-content: center;
      flex-wrap: wrap;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 11px 22px;
      border-radius: 10px;
      font-size: 14px;
      font-weight: 600;
      text-decoration: none;
      transition: all 0.2s ease;
      cursor: pointer;
      min-width: 140px;
    }
    .btn-primary {
      background: #e50914;
      color: #ffffff;
      border: 1px solid #e50914;
      box-shadow: 0 4px 16px rgba(229, 9, 20, 0.35);
    }
    .btn-primary:hover {
      background: #b80914;
      border-color: #b80914;
      transform: translateY(-2px);
      box-shadow: 0 6px 20px rgba(229, 9, 20, 0.5);
    }
    .btn-secondary {
      background: rgba(255, 255, 255, 0.06);
      color: #e2e8f0;
      border: 1px solid rgba(255, 255, 255, 0.12);
    }
    .btn-secondary:hover {
      background: rgba(255, 255, 255, 0.12);
      color: #ffffff;
      transform: translateY(-2px);
    }
    .btn-telegram {
      background: rgba(41, 182, 246, 0.14);
      color: #7dd3fc;
      border: 1px solid rgba(41, 182, 246, 0.35);
    }
    .btn-telegram:hover {
      background: rgba(41, 182, 246, 0.24);
      border-color: rgba(56, 189, 248, 0.6);
      color: #e0f2fe;
      transform: translateY(-2px);
    }
    .material-symbols-outlined { font-size: 18px; vertical-align: middle; }
    footer {
      margin-top: 24px;
      color: #64748b;
      font-size: 12px;
    }
  </style>
</head>
<body>
  <div class="error-card">
    <a href="/" class="brand">CINE<span>VIET</span></a>
    <img class="mascot-404" src="/images/tet/404-tet-2027.png" alt="CineViet 404 Tết 2027" />
    <div>
      <span class="status-badge">
        ${status}
      </span>
    </div>
    <h1 style="color:#F5C542;font-size:22px;margin-bottom:8px;">${escapeHtml(title)}</h1>
    <p style="color:rgba(255,246,224,0.78);font-size:14px;">${escapeHtml(description)}</p>

    <div class="search-box">
      <form class="search-form" action="/tim-kiem" method="GET">
        <input class="search-input" name="q" type="text" placeholder="Tìm tên phim, diễn viên hoặc thể loại..." autocomplete="off">
        <button type="submit" class="search-button">
          <span class="material-symbols-outlined">search</span>
          <span>Tìm kiếm</span>
        </button>
      </form>
    </div>

    <div class="nav-actions">
      <a href="/" class="btn btn-primary" style="background:#F5C542;border-color:#F5C542;color:#160407;font-weight:700;">
        <span class="material-symbols-outlined">home</span>
        <span>Về trang chủ</span>
      </a>
      <a href="/kham-pha?keyword=T%E1%BA%BFt" class="btn btn-secondary" style="border-color:rgba(245,197,66,0.45);color:#F5C542;">
        <span class="material-symbols-outlined">movie</span>
        <span>Khám phá phim Tết</span>
      </a>
      <a href="https://t.me/cinevietlivee" target="_blank" rel="noopener noreferrer" class="btn btn-telegram">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 00-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.74-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .38z"/></svg>
        <span>Telegram @cinevietlivee</span>
      </a>
    </div>
    <p style="margin:18px 0 0;font-size:12.5px;">Theo dõi <a href="https://t.me/cinevietlivee" target="_blank" rel="noopener noreferrer" style="color:#7dd3fc;text-decoration:none;font-weight:600;">kênh Telegram @cinevietlivee</a> để cập nhật tập mới &amp; link dự phòng nhanh nhất.</p>
  </div>
  <footer>CineViet &copy; 2026 &bull; Nền tảng xem phim trực tuyến</footer>
</body>
</html>`;

  return res.type('html').send(html);
}

function episodeExists(data, episode, server) {
  const key = value => {
    const text = String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const match = text.match(/^(?:(?:tap|episode|ep)[\s_-]*)?(\d+)$/);
    return match ? String(Number(match[1])) : text;
  };
  const episodeMatches = (a, b) => Boolean(a && b && key(a) === key(b));
  const all = data.episodes || [];
  let srvIdx = null;
  if (server != null && server !== '') {
    if (/^\d+$/.test(String(server))) {
      srvIdx = Number(server);
    } else if (/^song[-_]?ngu$/i.test(String(server))) {
      srvIdx = all.findIndex(s => s.is_song_ngu || s.server_type === 'song_ngu' || /song ngu/i.test(s.server_name));
    } else {
      return false;
    }
    if (srvIdx < 0 || !all[srvIdx]) return false;
  }
  if (!episode) return true;
  const selected = srvIdx != null ? [all[srvIdx]] : all;
  return selected.some(source => (source.server_data || []).some(item => episodeMatches(item.slug, episode) || episodeMatches(item.name, episode)));
}

module.exports = { sendPageError, episodeExists };
