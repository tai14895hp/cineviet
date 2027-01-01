const path = require('path');

const crypto = require('crypto');

const fs = require('fs');

const fsPromises = fs.promises;

const express = require('express');

const router = express.Router();

const kkphimService = require('../services/kkphimService');

const vicdnService = require('../services/vicdnService');

const nguoncService = require('../services/nguoncService');

const vodphimService = require('../services/vodphimService');

const dbService = require('../services/dbService');
const { avatarFor } = require('../services/defaultAvatars');

const partyService = require('../services/partyService');
const communityChatService = require('../services/communityChatService');
const platformUsageService = require('../services/platformUsageService');
const cloaking = require('../services/cloakingService');
const userRankService = require('../services/userRankService');

const personService = require('../services/personService');

const tmdbService = require('../services/tmdbService');

const seasonService = require('../services/seasonService');

const shortflixService = require('../services/shortflixService');
const hlsProxyService = require('../services/hlsProxyService');
const nguoncStreamService = require('../services/nguoncStreamService');

const { SharedTvAuthService } = require('../services/sharedTvAuthService');

const tvAuthService = new SharedTvAuthService(dbService.store, user => require('../services/authService').issueSession(user, { device: 'TV QR login', isApp: true, clientType: 'tv' }));

const { authMiddleware, requireAuth, requireAdmin, generateToken, renewAppSession, APP_SESSION_TTL, BROWSER_COOKIE_MAX_AGE } = require('../services/authService');

const { publicUser } = require('../services/passwordService');

const bannerService = require('../services/bannerService');

const config = require('../config');

const { cookieOptions, originGuard, corsMiddleware, validateMutation, loginLimiter, registrationLimiter, tvLimiter, mutationLimiter } = require('../services/requestSecurity');

const { router: operationsRoutes, adminAudit } = require('./operationsRoutes');



router.use(corsMiddleware, originGuard, mutationLimiter);

router.use('/auth/login', loginLimiter);

router.use('/auth/register', registrationLimiter);

router.use(['/auth/tv/session', '/auth/tv/authorize'], tvLimiter);

router.use(authMiddleware);

router.use(['/admin', '/user', '/auth'], (req, res, next) => {

  res.set('Cache-Control', 'private, no-store'); res.vary('Cookie'); res.vary('Authorization'); next();

});

router.use(require('../services/requestSecurity').accountGuard);

router.use('/auth', require('./identityRoutes'));

router.use('/admin', requireAuth, requireAdmin);

router.use('/user', (req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); }, requireAuth);

router.use(require('./avatarRoutes').createAvatarRouter(require('../services/avatarService').createAvatarService({ db: dbService, directory: config.AVATAR_DIR })));

router.use(validateMutation);

router.use('/admin', adminAudit);

router.get('/admin/seo-studio', (req, res) => {
  try {
    const data = require('../services/seoStudio').report(require('../services/programmaticService'), config.PUBLIC_DIR);
    res.json({status: true, data});
  } catch (err) {
    console.error('[SEO Studio]', err.message);
    res.status(503).json({status:false, message:'Không đọc được kế hoạch hoặc sitemap SEO.'});
  }
});

router.use(operationsRoutes);

router.use(require('./followRoutes'));

router.use(require('./playbackRoutes'));
router.use(require('./socialAdminRoutes').createSocialAdminRouter());
router.use(require('./shortflixRoutes'));



// --- Public Movie Endpoints ---



// Health Check

router.get('/health', (req, res) => {

  res.json({ status: true, message: 'KKPhim API is running', timestamp: new Date().toISOString() });

});



// Public: Telegram Bot Webhook (Quản Gia CineViet @quangiacinevietbot)

router.post('/telegram/webhook', async (req, res) => {

  res.status(200).json({ ok: true });

  try {

    const telegramBotService = require('../services/telegramBotService');

    await telegramBotService.handleWebhookUpdate(req.body);

  } catch (err) {

    console.error('[TelegramWebhook] Error handling update:', err.message);

  }

});



// ViCDN Direct Stream Endpoints (Bilingual HLS & Subtitles)

router.get('/stream/vicdn/:videoId/master.m3u8', async (req, res) => {
  try {
    const videoId = req.params.videoId;
    const playlist = await vicdnService.getMasterPlaylist(videoId, '');
    if (!playlist) return res.status(404).set('Cache-Control', 'no-store').type('text/plain').send('ViCDN stream not found');
    res.set('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Cache-Control', 'public, max-age=3600');
    res.send(playlist);
  } catch (err) {
    res.status(500).set('Cache-Control', 'no-store').type('text/plain').send('Stream error');
  }
});

router.get('/stream/vicdn/:videoId/:track.m3u8', async (req, res) => {
  try {
    const { videoId, track } = req.params;
    const playlist = await vicdnService.getTrackPlaylist(videoId, track);
    if (!playlist) return res.status(404).set('Cache-Control', 'no-store').type('text/plain').send('ViCDN track not found');
    res.set('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Cache-Control', 'public, max-age=3600');
    res.send(playlist);
  } catch (err) {
    res.status(500).set('Cache-Control', 'no-store').type('text/plain').send('Track error');
  }
});

router.get('/stream/vicdn/:videoId/:lang.vtt', async (req, res) => {
  try {
    const { videoId, lang } = req.params;
    const sub = await vicdnService.getSubtitle(videoId, lang);
    if (!sub) return res.status(404).set('Cache-Control', 'no-store').type('text/plain').send('ViCDN subtitle not found');
    res.set('Content-Type', 'text/vtt; charset=utf-8');
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Cache-Control', 'public, max-age=86400');
    res.send(sub);
  } catch (err) {
    res.status(500).set('Cache-Control', 'no-store').type('text/plain').send('Subtitle error');
  }
});



router.get('/stream/vicdn/segment', async (req, res) => {

  let target = req.query.url;

  if (!target || (!target.includes('.vicdn.cc') && !target.includes('pages.dev'))) {

    return res.status(400).send('Invalid url');

  }

  if (!target.startsWith('http://') && !target.startsWith('https://')) {

    target = 'https://' + target;

  }

  try {

    const upstream = await fetch(target, {

      headers: {

        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',

        'Referer': 'https://vicdn.cc/'

      },

      signal: AbortSignal.timeout(12000)

    });

    if (!upstream.ok) return res.status(upstream.status).send('Upstream error');

    res.set('Content-Type', 'video/mp4');

    res.set('Access-Control-Allow-Origin', '*');

    res.set('Cache-Control', 'public, max-age=31536000, immutable');

    const { Readable } = require('stream');

    Readable.fromWeb(upstream.body).pipe(res);

  } catch (err) {

    console.warn('[Segment Proxy] Error fetching segment:', target, err.message);

    res.status(502).send('Gateway timeout');

  }

});

// High-performance Cached HLS Segment & Playlist Proxy for all streaming sources
router.get('/stream/proxy', async (req, res) => {
  const target = req.query.url;
  await hlsProxyService.handleSegmentRequest(req, res, target);
});

// NguonC (streamc.xyz) server-side resolver + HLS segment proxy
router.get('/stream/nguonc', async (req, res) => {
  try {
    const result = await nguoncStreamService.getPlaylist(String(req.query.embed || ''));
    // Native players (ExoPlayer/AVPlayer/Flutter) and packaged apps resolve
    // relative segment paths against their own origin, so emit absolute URLs.
    const reqHost = String(req.headers['x-forwarded-host'] || req.get('host') || '').split(',')[0].trim();
    const reqProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
    const origin = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(reqHost)
      ? `${reqProto}://${reqHost}`
      : 'https://cineviet.live';
    const body = result.text.replaceAll('/api/stream/nguonc/seg?url=', `${origin}/api/stream/nguonc/seg?url=`);
    res.set('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Cache-Control', 'public, max-age=60');
    res.set('X-CineViet-Cache', result.cached ? 'HIT' : 'MISS');
    res.send(body);
  } catch (err) {
    console.warn('[NguonCStream] playlist error:', err.message);
    res.status(502).set('Cache-Control', 'no-store').type('text/plain').send('Khong tai duoc nguon NguonC');
  }
});

router.get('/stream/nguonc/seg', async (req, res) => {
  await nguoncStreamService.handleSegmentRequest(req, res, req.query.url);
});

// Strict-allowlist WebP Poster Thumbnail Optimizer (shrinks 500-800KB phimimg posters to ~15KB WebP)
const IMG_OPT_HOSTS = new Set(['phimimg.com', 'img.phimapi.com']);
const IMG_OPT_WIDTHS = new Set([180, 320, 480]);
const imgOptMemCache = new Map();
const imgOptInFlight = new Map();
const IMG_OPT_DIR = path.join(require('os').tmpdir(), 'cv_img_cache');
const IMG_OPT_MAX_MEM = 250;

router.get('/img', async (req, res) => {
  const rawUrl = String(req.query.u || '').trim();
  const reqW = parseInt(req.query.w, 10);
  const width = IMG_OPT_WIDTHS.has(reqW) ? reqW : 320;
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return res.status(400).end();
  }
  if (parsed.protocol !== 'https:' || !IMG_OPT_HOSTS.has(parsed.hostname.toLowerCase())) {
    return res.status(403).end();
  }
  const cacheKey = crypto.createHash('sha1').update(`${width}|${parsed.href}`).digest('hex');
  const sendBuf = (buf) => {
    res.set('Content-Type', 'image/webp');
    res.set('Cache-Control', 'public, max-age=604800, immutable');
    return res.send(buf);
  };
  if (imgOptMemCache.has(cacheKey)) {
    return sendBuf(imgOptMemCache.get(cacheKey));
  }
  const diskPath = path.join(IMG_OPT_DIR, `${cacheKey}.webp`);
  try {
    const buf = await fsPromises.readFile(diskPath);
    if (imgOptMemCache.size >= IMG_OPT_MAX_MEM) imgOptMemCache.delete(imgOptMemCache.keys().next().value);
    imgOptMemCache.set(cacheKey, buf);
    return sendBuf(buf);
  } catch (_) {}

  try {
    let promise = imgOptInFlight.get(cacheKey);
    if (!promise) {
      promise = (async () => {
        const sharp = require('sharp');
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 5000);
        try {
          const upstream = await fetch(parsed.href, {
            signal: ctrl.signal,
            headers: { 'User-Agent': 'CineViet-ImageOptimizer/1.0' }
          });
          if (!upstream.ok) throw new Error(`HTTP ${upstream.status}`);
          const input = Buffer.from(await upstream.arrayBuffer());
          const out = await sharp(input)
            .resize({ width, withoutEnlargement: true })
            .webp({ quality: 74, effort: 3 })
            .toBuffer();
          fsPromises.mkdir(IMG_OPT_DIR, { recursive: true })
            .then(() => fsPromises.writeFile(diskPath, out))
            .catch(() => {});
          if (imgOptMemCache.size >= IMG_OPT_MAX_MEM) imgOptMemCache.delete(imgOptMemCache.keys().next().value);
          imgOptMemCache.set(cacheKey, out);
          return out;
        } finally {
          clearTimeout(timer);
        }
      })().finally(() => imgOptInFlight.delete(cacheKey));
      imgOptInFlight.set(cacheKey, promise);
    }
    const buf = await promise;
    return sendBuf(buf);
  } catch (_) {
    return res.redirect(302, parsed.href);
  }
});

// Home Page Aggregated Feed (30s micro-cache for prepared payload)
let homeApiCache = { payload: null, key: '', expiresAt: 0 };
router.get('/home', async (req, res) => {
  try {
    const [data, settings] = await Promise.all([kkphimService.getHomeData(), dbService.getSettings()]);
    const now = Date.now();
    const key = `${data?.spotlights?.[0]?.slug || ''}|${data?.latest?.[0]?.slug || ''}|${JSON.stringify(settings?.featured_slugs || [])}`;
    if (homeApiCache.payload && homeApiCache.key === key && now < homeApiCache.expiresAt) {
      res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=120');
      return res.json(homeApiCache.payload);
    }
    const prepared = await require('../services/featuredArtwork').prepareHome(data, settings);
    const payload = { status: true, data: prepared };
    homeApiCache = { payload, key, expiresAt: now + 30000 };
    res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=120');
    res.json(payload);
  } catch (err) {
    res.status(500).json({ status: false, message: 'Lỗi tải dữ liệu trang chủ', error: err.message });
  }
});



// Movie Details & Episodes

router.get('/movies/:slug', async (req, res) => {

  res.set('Cache-Control', 'private, no-store'); res.vary('Cookie'); res.vary('Authorization');

  try {

    const { slug } = req.params;

    // Increment real local view count

    // Count only verified movies, never arbitrary missing slugs.



    const data = await kkphimService.getMovieDetail(slug);

    if (!data?.movie) return res.status(404).json({ status: false, message: 'Không tìm thấy thông tin phim' });

    const reqUa = String(req.get('user-agent') || '');
    if (!/(?:googlebot|bingbot|yandexbot|baiduspider|duckduckbot|slurp|facebookexternalhit|twitterbot|telegrambot|ahrefsbot|semrushbot|mj12bot|dotbot|petalbot|meta-webindexer|meta-externalagent|bytespider|gptbot|claudebot)/i.test(reqUa)) {
      if (typeof dbService.queueMovieView === 'function') dbService.queueMovieView(slug);
      else dbService.incrementMovieView(slug).catch(() => {});
    }

    

    // Enrich with accurate TMDb / IMDb credits (cast & directors with portraits)

    if (data && data.movie) {

      try {

        const credits = await tmdbService.getMovieCredits(data.movie);

        data.movie.credits = credits;

        if (credits.cast && credits.cast.length > 0) {

          data.movie.tmdb_cast = credits.cast;

        }

        if (credits.directors && credits.directors.length > 0) {

          data.movie.tmdb_directors = credits.directors;

        }

      } catch (e) {

        console.warn(`[API] TMDb credits fetch failed for ${slug}:`, e.message);

      }

    }



    // Check if in user watchlist

    let inWatchlist = false;

    let watchedHistory = null;

    if (req.user) {

      inWatchlist = await dbService.isInWatchlist(req.user.id, slug);

      const history = await dbService.getHistory(req.user.id);

      watchedHistory = history.find(h => h.movie_slug === slug) || null;

    }



    res.json({ status: true, data: { ...data, inWatchlist, watchedHistory } });

  } catch (err) {

    const status = err.status === 404 ? 404 : 503;

    res.status(status).json({ status: false, message: status === 404 ? 'Không tìm thấy thông tin phim' : 'Nguồn phim tạm thời không khả dụng. Vui lòng thử lại.' });

  }

});



// Real View Tracker Endpoint

router.post('/movies/:slug/view', async (req, res) => {

  try {

    const { slug } = req.params;

    const views = await dbService.incrementMovieView(slug);

    res.json({ status: true, views });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi cập nhật lượt xem' });

  }

});



// Report Movie / Episode Error

router.post('/movies/:slug/report', async (req, res) => {

  try {

    const { slug } = req.params;

    const { episode_slug, episode_name, reason, details } = req.body;

    if (!reason || !reason.trim()) {

      return res.status(400).json({ status: false, message: 'Vui lòng cung cấp lý do báo lỗi' });

    }

    const report = await dbService.addReport({

      movie_slug: slug,

      episode_slug: episode_slug || 'tap-1',

      episode_name: episode_name || episode_slug || 'Tập 1',

      reason: reason.trim(),

      details: details ? details.trim() : '',

      user_id: req.user ? req.user.id : 'khach_an_danh',

      user_name: req.user ? req.user.name : 'Khán giả'

    });

    res.json({ status: true, message: 'Đã gửi báo lỗi thành công! Cảm ơn bạn đã phản hồi.', data: report });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi ghi nhận báo cáo' });

  }

});



router.get('/movies/:slug/tmdb-rating', async (req, res) => {

  res.set('Cache-Control', 'no-store');

  if (!/^[a-zA-Z0-9_-]{1,200}$/.test(req.params.slug)) return res.status(400).json({ status: false, message: 'Slug phim không hợp lệ' });

  try {

    const detail = await kkphimService.getMovieDetail(req.params.slug);

    if (!detail?.movie) return res.status(404).json({ status: false, message: 'Không tìm thấy phim' });

    const rating = await tmdbService.getMovieRating(detail.movie);

    res.json({ status: true, data: rating });

  } catch (_) { res.status(502).json({ status: false, message: 'Chưa tải được điểm TMDb. Vui lòng thử lại.' }); }

});



router.get('/movies/:slug/seasons', async (req, res) => {

  res.set('Cache-Control', 'public, max-age=3600');

  const { slug } = req.params;

  if (!slug || !/^[a-zA-Z0-9_-]{1,200}$/.test(slug)) {

    return res.status(400).json({ status: false, message: 'Slug không hợp lệ' });

  }

  try {

    const seasons = await seasonService.getFranchiseSeasons(slug);

    res.json({ status: true, data: seasons });

  } catch (err) {

    res.json({ status: true, data: [] });

  }

});



router.get('/movies/:slug/ratings', async (req, res) => {

  res.set('Cache-Control', 'private, no-store');

  try { res.json({ status: true, data: await dbService.getMovieRatings(req.params.slug, req.user?.id) }); }

  catch (_) { res.status(503).json({ status: false, message: 'Không thể tải đánh giá lúc này' }); }

});



// Movie Community Reactions

router.get('/movies/:slug/reactions', async (req, res) => {

  res.set('Cache-Control', 'private, no-store');

  try {

    const { slug } = req.params;

    if (!/^[a-zA-Z0-9_-]{1,200}$/.test(slug)) return res.status(400).json({ status: false, message: 'Slug không hợp lệ' });

    res.json({ status: true, data: await dbService.getMovieReactions(slug, req.user?.id) });

  } catch (_) {

    res.status(503).json({ status: false, message: 'Không thể tải cảm xúc lúc này' });

  }

});



router.post('/movies/:slug/reactions', requireAuth, async (req, res) => {

  try {

    const { slug } = req.params;

    const { reaction } = req.body || {};

    if (!reaction || typeof reaction !== 'string') return res.status(400).json({ status: false, message: 'Vui lòng chọn cảm xúc' });

    const result = await dbService.toggleMovieReaction(req.user.id, slug, reaction);

    res.json({ status: true, data: result });

  } catch (err) {

    res.status(err.status || 500).json({ status: false, message: err.message || 'Lỗi ghi nhận cảm xúc' });

  }

});



// Rate Movie / Episode

router.post('/movies/:slug/rate', requireAuth, async (req, res) => {

  try {

    const { slug } = req.params;

    const { score, episode_slug } = req.body;

    if (!Number.isInteger(score) || score < 1 || score > 5) return res.status(400).json({ status: false, message: 'Vui lòng chọn từ 1 đến 5 sao' });

    const numScore = score;

    const rating = await dbService.addRating({

      movie_slug: slug,

      episode_slug,

      score: numScore,

      user_id: req.user.id

    });

    res.json({ status: true, message: 'Đã gửi đánh giá thành công! Cảm ơn bạn.', data: rating });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi ghi nhận đánh giá' });

  }

});



// Catalog / Filter / Search

router.get('/catalog', async (req, res) => {

  try {

    const { type, category, country, year, format, sort, page, keyword, limit, topic } = req.query;

    const data = await kkphimService.getCatalog({ type, category, country, year, format, sort, page, keyword, limit, topic });

    res.json({ status: true, data });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi lọc danh sách phim', error: err.message });

  }

});



// Quick Search Autocomplete (Movies + Short Phim)

const handleSearch = async (req, res) => {
  try {
    const { q, include_shorts } = req.query;
    if (!q || !String(q).trim()) {
      return res.json({ status: true, data: [], movies: [], shorts: [] });
    }
    const trimmed = String(q).trim();
    const shouldIncludeShorts = include_shorts !== 'false' && !/^(?:vp|nc|tv|movie)-/i.test(trimmed) && !trimmed.includes('/phim/');

    const shortPromise = shouldIncludeShorts
      ? Promise.race([
          shortflixService.getCatalog({ keyword: trimmed, limit: 12 }),
          new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 2500))
        ]).catch(() => ({ items: [] }))
      : Promise.resolve({ items: [] });

    const [movieResults, shortRes] = await Promise.all([
      kkphimService.quickSearch(trimmed).catch(() => []),
      shortPromise
    ]);

    const shortItems = (shortRes?.items || []).map(s => ({
      id: s.id || `shortflix:${s.slug}`,
      name: s.name,
      slug: s.slug,
      origin_name: 'Short Phim Dọc',
      poster_url: s.poster_url || s.poster_fallback_url || '',
      thumb_url: s.poster_fallback_url || s.poster_url || '',
      year: new Date().getFullYear(),
      type: 'short-phim',
      is_short: true,
      description: s.description || ''
    }));

    const unifiedList = [...(movieResults || []), ...shortItems];

    res.json({
      status: true,
      data: unifiedList,
      movies: movieResults || [],
      shorts: shortItems
    });
  } catch (err) {
    res.status(500).json({ status: false, message: 'Lỗi tìm kiếm phim', error: err.message });
  }
};

router.get('/search', handleSearch);
router.get('/movies/search', handleSearch);



// Metadata: Categories and Countries

router.get('/categories', async (req, res) => {

  try {

    const data = await kkphimService.getCategoriesAndCountries();

    res.json({ status: true, data });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi tải danh mục', error: err.message });

  }

});



// --- Comments System ---



router.get('/comments/:slug', async (req, res) => {

  try {

    res.set('Cache-Control', 'private, no-store'); res.vary('Cookie'); res.vary('Authorization');

    const { slug } = req.params;

    const comments = await dbService.getComments(slug, req.user?.id);

    res.json({ status: true, data: comments });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi tải bình luận' });

  }

});



router.post('/comments/:slug', requireAuth, async (req, res) => {

  try {

    const { slug } = req.params;

    const { content, timestamp_tag, episode_slug, is_spoil } = req.body;



    if (typeof content !== 'string' || !content.trim()) {

      return res.status(400).json({ status: false, message: 'Nội dung bình luận không được rỗng' });

    }

    if (timestamp_tag != null && timestamp_tag !== '' && !/^(?:\d{1,3}:)?\d{1,3}:[0-5]\d$/.test(timestamp_tag)) return res.status(400).json({ status: false, message: 'Mốc thời gian không hợp lệ' });

    if (episode_slug != null && (typeof episode_slug !== 'string' || !/^[a-zA-Z0-9_-]{1,200}$/.test(episode_slug))) return res.status(400).json({ status: false, message: 'Tập phim không hợp lệ' });

    if (is_spoil != null && typeof is_spoil !== 'boolean') return res.status(400).json({ status: false, message: 'Trạng thái spoiler không hợp lệ' });



    const userName = req.user.name || 'Khán giả CineViet';

    const userAvatar = req.user.avatar || null;

    const isVip = false;



    const newComment = await dbService.addComment({

      movieSlug: slug,

      userId: req.user.id,

      userName,

      userAvatar,

      isVip,

      content,

      timestampTag: timestamp_tag,

      episodeSlug: episode_slug,

      isSpoil: is_spoil === true

    });



    res.json({ status: true, data: newComment });

  } catch (err) {

    res.status(err.status === 429 ? 429 : 500).json({ status: false, message: err.status === 429 ? 'Bạn gửi bình luận quá nhanh' : 'Lỗi đăng bình luận' });

  }

});



router.post('/comments/:id/reply', requireAuth, async (req, res) => {

  try {

    const { id } = req.params;

    const { content } = req.body;

    if (!content || !content.trim()) {

      return res.status(400).json({ status: false, message: 'Nội dung phản hồi không được để trống' });

    }

    const userName = req.user.name || 'Khán giả CineViet';

    const userAvatar = req.user.avatar || null;



    const reply = await dbService.addReply(id, { userId: req.user.id, userName, userAvatar, content });

    if (!reply) {

      return res.status(404).json({ status: false, message: 'Không tìm thấy bình luận để phản hồi' });

    }

    res.json({ status: true, data: reply });

  } catch (err) {

    res.status(err.status === 429 ? 429 : 500).json({ status: false, message: err.status === 429 ? 'Bạn gửi phản hồi quá nhanh' : 'Lỗi gửi phản hồi' });

  }

});



router.post('/comments/:id/like', requireAuth, async (req, res) => {

  try {

    const { id } = req.params;

    const { action } = req.body || {};

    if (action != null && !['like', 'unlike'].includes(action)) return res.status(400).json({ status: false, message: 'Thao tác thích bình luận không hợp lệ' });

    const likes = await dbService.likeComment(id, action || 'like', req.user.id);

    res.json({ status: true, data: { likes, liked: action !== 'unlike' } });

  } catch (err) {

    const status = [400, 404].includes(err.status) ? err.status : 500;

    res.status(status).json({ status: false, message: status === 404 ? 'Không tìm thấy bình luận' : 'Lỗi thích bình luận' });

  }

});



// --- Authentication Endpoints ---



router.get('/auth/me', async (req, res) => {
  if (req.user) {
    let enrichedUser = req.user;
    try {
      const db = await dbService.read();
      const dbUser = (db.users || []).find(u => u.id === req.user.id);
      enrichedUser = { ...req.user, rank: userRankService.rankForUser(db, dbUser || req.user) };
    } catch (_) {}

    const clientType = String(req.get('x-client-type') || '').toLowerCase().trim();
    const needsUpgradeOrRefresh = !req.authSessionIsApp || (Number(req.authExpiresAt || 0) - Date.now()) < (APP_SESSION_TTL - 30 * 24 * 60 * 60 * 1000);
    if (req.authMethod === 'cookie' && clientType === 'desktop' && req.authToken) {
      let nextToken = req.authToken;
      if (needsUpgradeOrRefresh) {
        const renewed = await renewAppSession(req).catch(() => null);
        if (renewed?.token) nextToken = renewed.token;
      }
      res.cookie('token', nextToken, { ...cookieOptions, maxAge: BROWSER_COOKIE_MAX_AGE });
      return res.json({ status: true, data: enrichedUser });
    }
    if (req.authMethod === 'bearer' && ['native', 'tv', 'webos', 'mobile', 'app'].includes(clientType) && !req.cookies?.token) {
      if (needsUpgradeOrRefresh) {
        const renewed = await renewAppSession(req).catch(() => null);
        if (renewed?.token) {
          return res.json({ status: true, data: enrichedUser, token: renewed.token });
        }
      }
    }
    return res.json({ status: true, data: enrichedUser });
  }
  // Return null or unauthenticated state
  res.json({ status: false, data: null });
});





// --- User Library (Watchlist, History, Continue-Watching) ---



router.get('/user/library', async (req, res) => {

  try {

    const userId = req.user.id;

    const [watchlist, history] = await Promise.all([

      dbService.getWatchlist(userId),

      dbService.getHistory(userId)

    ]);



    const continueWatching = history.filter(h => h.continue_hidden !== true && (h.progress_percent || 0) < 95 && Number(h.current_time) > 0);



    const enrichSongNgu = (items) => (items || []).map(item => ({

      ...item,

      is_short: Boolean(
        item.is_short ||
        ['short', 'shortflix', 'short-phim'].includes(item.type) ||
        (item.server_name && item.server_name.toLowerCase().includes('shortflix')) ||
        (item.origin_name && item.origin_name.toLowerCase().includes('short')) ||
        (item.movie_slug && item.movie_slug.startsWith('shortflix:'))
      ),

      is_full: Boolean(
        item.is_full ||
        (item.server_name && /full/i.test(item.server_name)) ||
        (item.episode_name && /bản full|full/i.test(item.episode_name))
      ),

      thumb_url: item.thumb_url || (item.poster_url && item.poster_url.includes('-poster.') ? item.poster_url.replace('-poster.', '-thumb.') : (item.thumb_url || item.poster_url || '')),

      has_song_ngu: Boolean(

        item.has_song_ngu ||

        String(item.sub || '').trim().toLowerCase() === 'multisub' ||

        vicdnService.hasBilingualMatch({ slug: item.movie_slug || item.slug, name: item.movie_name || item.name, origin_name: item.origin_name }) ||

        (vodphimService && vodphimService.hasBilingualMatch && vodphimService.hasBilingualMatch({ slug: item.movie_slug || item.slug, name: item.movie_name || item.name, origin_name: item.origin_name }))

      )

    }));



    res.json({

      status: true,

      data: {

        watchlist: enrichSongNgu(watchlist),

        history: enrichSongNgu(history),

        continueWatching: enrichSongNgu(continueWatching),

        stats: {

          watchingCount: continueWatching.length,

          favoriteCount: watchlist.length,

          historyCount: history.length,

          completedCount: history.filter(h => (h.progress_percent || 0) >= 95).length

        }

      }

    });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi tải thư viện phim' });

  }

});



router.post('/user/watchlist/toggle', async (req, res) => {

  try {

    const userId = req.user.id;

    const movieData = req.body;

    if (!movieData.movie_slug) {

      return res.status(400).json({ status: false, message: 'Thiếu slug phim' });

    }



    const result = await dbService.toggleWatchlist(userId, movieData);

    res.json({ status: true, data: result });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi cập nhật danh sách yêu thích' });

  }

});



router.post('/user/watchlist/remove', async (req, res) => {

  try {

    const userId = req.user.id;

    const { movie_slug } = req.body;

    await dbService.removeFromWatchlist(userId, movie_slug);

    res.json({ status: true, message: 'Đã xóa khỏi danh sách yêu thích' });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi xóa khỏi danh sách yêu thích' });

  }

});



router.post('/user/history', async (req, res) => {

  try {

    const userId = req.user.id;

    const data = req.body;

    if (!data.movie_slug) {

      return res.status(400).json({ status: false, message: 'Thiếu dữ liệu phim' });

    }



    const saved = await dbService.saveHistory(userId, data);

    res.json({ status: true, data: saved });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi lưu tiến trình xem phim' });

  }

});



router.post('/user/history/visibility', async (req, res) => {

  const { movie_slug, hidden } = req.body;

  if (typeof movie_slug !== 'string' || !/^[a-zA-Z0-9._:-]{1,200}$/.test(movie_slug) || typeof hidden !== 'boolean') return res.status(400).json({ status: false, message: 'Cần slug phim hợp lệ và trạng thái ẩn/hiện' });

  try { res.json({ status: true, data: await dbService.setContinueVisibility(req.user.id, movie_slug, hidden) }); }

  catch (error) { res.status(error.status === 404 ? 404 : 500).json({ status: false, message: error.status === 404 ? error.message : 'Không thể cập nhật mục Xem tiếp' }); }

});



router.post('/user/history/clear', async (req, res) => {

  try {

    const userId = req.user.id;

    await dbService.clearHistory(userId);

    res.json({ status: true, message: 'Đã xóa toàn bộ lịch sử xem', data: { user_id: userId } });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi xóa lịch sử' });

  }

});



router.post('/user/history/remove', async (req, res) => {

  try {

    const userId = req.user.id;

    const { movie_slug } = req.body;

    if (!movie_slug) {

      return res.status(400).json({ status: false, message: 'Thiếu slug phim' });

    }

    await dbService.removeFromHistory(userId, movie_slug);

    res.json({ status: true, message: 'Đã xóa phim khỏi danh sách tiếp tục xem', data: { user_id: userId } });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi xóa lịch sử phim' });

  }

});









// Change Password

router.post('/user/password', async (req, res) => {

  try {

    const userId = req.user.id;

    const { old_password, new_password } = req.body;

    if (typeof old_password !== 'string' || !require('../services/passwordService').passwordValid(new_password)) {

      return res.status(400).json({ status: false, message: 'Mật khẩu mới cần 6–256 ký tự' });

    }

    const result = await dbService.changePassword(userId, old_password, new_password);

    if (result.status) res.clearCookie('token', cookieOptions);

    res.json(result);

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi thay đổi mật khẩu' });

  }

});



// Batch remove watchlist

router.post('/user/watchlist/batch-remove', async (req, res) => {

  try {

    const userId = req.user.id;

    const { slugs } = req.body;

    if (!Array.isArray(slugs) || slugs.length === 0) {

      return res.status(400).json({ status: false, message: 'Danh sách phim không hợp lệ' });

    }

    await dbService.batchRemoveWatchlist(userId, slugs);

    res.json({ status: true, message: `Đã xóa ${slugs.length} phim khỏi danh sách yêu thích` });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi xóa danh sách phim' });

  }

});



// Update Profile

router.post('/user/profile', async (req, res) => {

  try {

    const userId = req.user.id;

    const { name } = req.body;

    // Avatar writes belong exclusively to the upload/default endpoints. Ignoring

    // legacy profile avatar fields prevents stale forms from undoing a newer upload.

    const updated = await dbService.updateUser(userId, {

      ...(name && { name: name.trim() })

    });

    res.json({ status: true, message: 'Cập nhật thông tin thành công!', data: publicUser(updated) });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi cập nhật thông tin cá nhân' });

  }

});



// ==========================================

// --- ADMIN MANAGEMENT ENDPOINTS ---

// ==========================================



// Admin: System & Dashboard Stats

router.get('/admin/stats', async (req, res) => {

  try {

    const stats = await dbService.getAdminStats();

    const [kkphimTotal, vicdnTotal, nguoncTotal, vodphimTotal] = await Promise.all([

      kkphimService.getTotalMovies(),

      vicdnService.getTotalMovies ? vicdnService.getTotalMovies() : 628,

      nguoncService.getTotalMovies ? nguoncService.getTotalMovies() : 33580,

      vodphimService.getTotalMovies ? vodphimService.getTotalMovies() : 0

    ]);

    stats.totalWebMovies = kkphimTotal;

    stats.totalAllSources = kkphimTotal == null ? null : kkphimTotal + (vicdnTotal || 0) + (nguoncTotal || 0) + (vodphimTotal || 0);

    stats.sourceCounts = {

      kkphim: kkphimTotal,

      vicdn: vicdnTotal || 628,

      nguonc: nguoncTotal || 33580,

      vodphim: vodphimTotal || 0

    };

    stats.platformUsage = platformUsageService.getSummary();

    res.json({ status: true, data: stats });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi lấy thống kê admin' });

  }

});



router.get('/admin/platform-usage', (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  res.json({ status: true, data: platformUsageService.getSummary() });
});

// Admin: Get all users

router.get('/admin/users', async (req, res) => {

  try {

    const users = await dbService.getAllUsers();

    res.json({ status: true, data: users });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi tải danh sách người dùng' });

  }

});



// Admin: Get detailed activity for a single user (watched history, watchlist, comments, ratings)

router.get('/admin/users/:id/activity', async (req, res) => {

  try {

    const detail = await dbService.getUserActivity(req.params.id);

    if (!detail) return res.status(404).json({ status: false, message: 'Không tìm thấy người dùng' });

    res.json({ status: true, data: detail });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi tải chi tiết hoạt động người dùng' });

  }

});



// Admin: Update user

router.post('/admin/users/:id/update', async (req, res) => {

  try {

    const { id } = req.params;

    const updates = req.body;

    const updated = await dbService.updateUser(id, updates);

    res.json({ status: true, message: 'Đã cập nhật tài khoản người dùng', data: publicUser(updated) });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi cập nhật người dùng' });

  }

});



// Admin: Error Reports

router.get('/admin/reports', async (req, res) => {

  try {

    const reports = await dbService.getReports();

    res.json({ status: true, data: reports });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi tải danh sách báo cáo' });

  }

});



// Admin: Update Report Status

router.post('/admin/reports/:id/status', async (req, res) => {

  try {

    const { id } = req.params;

    const { status } = req.body;

    const updated = await dbService.updateReportStatus(id, status);

    res.json({ status: true, message: 'Đã cập nhật trạng thái xử lý', data: updated });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi cập nhật báo cáo' });

  }

});



// Admin: Moderation comments

router.get('/admin/comments', async (req, res) => {
  try {
    const [db, home] = await Promise.all([
      dbService.read(),
      kkphimService.getHomeData().catch(() => ({}))
    ]);
    const movieNameMap = new Map();
    for (const arr of Object.values(home || {})) {
      if (!Array.isArray(arr)) continue;
      for (const m of arr) {
        if (m && m.slug && m.name && !movieNameMap.has(m.slug)) {
          movieNameMap.set(m.slug, m.name);
        }
      }
    }
    for (const item of [...(db.history || []), ...(db.watchlist || [])]) {
      if (item && item.movie_slug && item.movie_name && !movieNameMap.has(item.movie_slug)) {
        movieNameMap.set(item.movie_slug, item.movie_name);
      }
    }
    const comments = db.comments || [];
    const missingSlugs = [...new Set(comments.map(c => c && c.movie_slug).filter(s => s && !movieNameMap.has(s)))].slice(0, 15);
    if (missingSlugs.length > 0) {
      await Promise.all(missingSlugs.map(async slug => {
        try {
          const detail = await kkphimService.getMovieDetail(slug);
          if (detail?.movie?.name) movieNameMap.set(slug, detail.movie.name);
        } catch (_) {}
      }));
    }
    const usersById = new Map((db.users || []).map(u => [u.id, u]));
    const activityIndex = userRankService.createActivityIndex(db);
    const enriched = comments.map(c => {
      const owner = c.user_id ? usersById.get(c.user_id) : null;
      return {
        ...c,
        movie_name: c.movie_name || movieNameMap.get(c.movie_slug) || c.movie_slug,
        user_role: owner?.role === 'admin' ? 'admin' : 'user',
        user_rank: owner ? userRankService.rankForUser(db, owner, activityIndex) : null
      };
    });
    res.json({ status: true, data: enriched });
  } catch (err) {
    res.status(500).json({ status: false, message: 'Lỗi tải danh sách bình luận' });
  }
});



// Admin: Delete comment

router.delete('/admin/comments/:id', async (req, res) => {

  try {

    const { id } = req.params;

    await dbService.deleteComment(id);

    res.json({ status: true, message: 'Đã xóa bình luận vi phạm' });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi xóa bình luận' });

  }

});



// Admin: Clear server cache

router.post('/admin/cache/clear', async (req, res) => {

  try {

    kkphimService.cache.flushAll();

    res.json({ status: true, message: 'Đã làm mới toàn bộ bộ nhớ đệm (Cache) KKPhim!' });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi xóa bộ nhớ đệm' });

  }

});



// Admin: Get Sources Status

router.get('/admin/sources', async (req, res) => {

  try {

    const [kkphimTotal, vicdnTotal, nguoncTotal, vodphimTotal] = await Promise.all([

      kkphimService.getTotalMovies(),

      vicdnService.getTotalMovies ? vicdnService.getTotalMovies() : 628,

      nguoncService.getTotalMovies ? nguoncService.getTotalMovies() : 33580,

      vodphimService.getTotalMovies ? vodphimService.getTotalMovies() : 0

    ]);

    const vicdnIndexed = (vicdnService && vicdnService.allMovies) ? vicdnService.allMovies.length : 0;

    const nguoncIndexed = (nguoncService && nguoncService.allMovies) ? nguoncService.allMovies.length : 0;

    const vodphimIndexed = (vodphimService && vodphimService.allMovies) ? vodphimService.allMovies.length : 0;



    const totalWebMovies = kkphimTotal;

    const totalAllSources = totalWebMovies == null ? null : totalWebMovies + (vicdnTotal || 0) + (nguoncTotal || 0) + (vodphimTotal || 0);



    res.json({

      status: true,

      data: {

        total_web_movies: totalWebMovies,

        total_all_sources: totalAllSources,

        kkphim: {

          name: 'KKPhim API (Phimapi)',

          endpoint: 'https://phimapi.com',

          status: kkphimService.sourceStatus || 'unknown',

          total_movies: totalWebMovies,

          total_pages: kkphimService.totalPages,

          type: 'Phim Lẻ, Phim Bộ, TV Shows, Hoạt Hình, Chiếu Rạp'

        },

        vicdn: {

          name: 'ViCDN (Server Song Ngữ)',

          endpoint: 'https://vicdn.cc',

          status: 'online',

          total_movies: vicdnTotal || 628,

          total_pages: vicdnService.totalPages || 63,

          indexed_movies: vicdnIndexed,

          type: 'Bilingual Song Ngữ, Đa giọng & Phụ đề'

        },

        nguonc: {

          name: 'NguonC API (phim.nguonc.com)',

          endpoint: 'https://phim.nguonc.com/api',

          status: nguoncService.sourceStatus || 'online',

          total_movies: nguoncTotal || 33580,

          total_pages: nguoncService.totalPages || 3359,

          indexed_movies: nguoncIndexed,

          type: 'Phim Lẻ, Phim Bộ, TV Shows, Hoạt Hình (Vietsub & Thuyết minh)'

        },

        vodphim: {

          name: 'VodPhim API (api.xink.pro)',

          endpoint: 'https://api.xink.pro',

          status: vodphimService.getStatus ? vodphimService.getStatus().status : (vodphimIndexed > 0 ? 'online' : 'pending'),

          total_movies: vodphimTotal || vodphimIndexed || 0,

          total_pages: vodphimService.totalPages || 0,

          indexed_movies: vodphimIndexed,

          multisub_movies: (vodphimService && vodphimService.multisubMovies) ? vodphimService.multisubMovies.length : 0,

          type: 'Phim Lẻ, Phim Bộ, Chiếu Rạp, Hoạt Hình (Multi-Sub Song Ngữ & Thuyết minh)'

        }

      }

    });

  } catch(err) {

    res.status(500).json({ status: false, message: 'Lỗi tải trạng thái nguồn phim' });

  }

});



// Admin: Trigger Manual Sync for Sources

router.post('/admin/sources/sync', async (req, res) => {

  try {

    console.log('[Admin] Triggering manual sync for ViCDN, NguonC and VodPhim...');

    await Promise.allSettled([

      vicdnService.syncCatalog(),

      nguoncService.syncCatalog(),

      vodphimService.syncCatalog ? vodphimService.syncCatalog(true) : Promise.resolve()

    ]);

    const vicdnCount = (vicdnService && vicdnService.allMovies) ? vicdnService.allMovies.length : 0;

    const nguoncCount = (nguoncService && nguoncService.allMovies) ? nguoncService.allMovies.length : 0;

    const vodphimCount = (vodphimService && vodphimService.allMovies) ? vodphimService.allMovies.length : 0;

    res.json({

      status: true,

      message: 'Đã hoàn tất đồng bộ danh mục từ ViCDN, NguonC & VodPhim!',

      data: {

        vicdn_movies: vicdnCount,

        nguonc_movies: nguoncCount,

        vodphim_movies: vodphimCount

      }

    });

  } catch(err) {

    res.status(500).json({ status: false, message: 'Lỗi đồng bộ nguồn phim: ' + err.message });

  }

});



// Public: Site Announcement

router.get('/settings/announcement', async (req, res) => {

  try {

    const settings = await dbService.getSettings();

    res.json({

      status: true,

      data: {

        announcement: settings ? settings.announcement : '',

        announcement_active: settings ? !!settings.announcement_active : false,

        site_title: settings ? settings.site_title : 'KKPhim'

      }

    });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi tải thông báo hệ thống' });

  }

});



// Admin Growth: Bot Farm & Automated Seeding Generator

router.get('/admin/growth/stats', async (req, res) => {

  try {

    const commentBotEngine = require('../services/commentBotEngine');

    const socialDistributorService = require('../services/socialDistributorService');



    const botStats = commentBotEngine.getStats();

    const distribution = {

      facebook: {

        configured: Boolean(socialDistributorService.pageId && socialDistributorService.pageAccessToken),

        pageId: socialDistributorService.pageId ? String(socialDistributorService.pageId).slice(0, 6) + '...' : null

      },

      telegram: {

        configured: Boolean(socialDistributorService.telegramToken && socialDistributorService.telegramTargetChatId),

        chatId: socialDistributorService.telegramTargetChatId

      }

    };



    res.json({

      status: true,

      data: {

        botStats,

        distribution

      }

    });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi lấy thông tin tăng trưởng: ' + err.message });

  }

});



// Admin Growth: Fetch Trending Movies for Auto-Seeding (NO short drama)

router.get('/admin/growth/movies/auto-candidates', async (req, res) => {

  try {

    const commentBotEngine = require('../services/commentBotEngine');

    const limit = parseInt(req.query.limit || '20', 10);

    const candidates = await commentBotEngine.getTrendingCandidates({ limit });

    res.json({ status: true, data: candidates });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi quét danh sách phim: ' + err.message });

  }

});



// Admin Growth: Batch Auto-Generate Spintax Seeding for Trending Movies

router.post('/admin/growth/bot/seed/auto-batch', async (req, res) => {

  try {

    const commentBotEngine = require('../services/commentBotEngine');

    const movieCount = Math.min(Math.max(parseInt(req.body.movieCount || '6', 10), 1), 20);

    const commentsPerMovie = Math.min(Math.max(parseInt(req.body.commentsPerMovie || '3', 10), 1), 10);

    const batch = await commentBotEngine.generateBatchForTrending({ movieCount, commentsPerMovie });

    res.json({ status: true, data: batch });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi tự động sinh bình luận: ' + err.message });

  }

});



router.post('/admin/growth/bot/accounts', async (req, res) => {

  try {

    const { platform, username, token, proxy, max_daily } = req.body || {};

    if (!platform || !token) {

      return res.status(400).json({ status: false, message: 'Thiếu thông tin platform hoặc token/cookie' });

    }

    const commentBotEngine = require('../services/commentBotEngine');

    const newAcc = commentBotEngine.addAccount({

      platform: String(platform).trim().toLowerCase(),

      username: String(username || '').trim(),

      token: String(token).trim(),

      proxy: proxy ? String(proxy).trim() : null,

      max_daily: parseInt(max_daily, 10) || 20

    });

    res.json({ status: true, account: newAcc, message: 'Đã thêm tài khoản clone thành công!' });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi thêm tài khoản: ' + err.message });

  }

});



router.delete('/admin/growth/bot/accounts/:id', async (req, res) => {

  try {

    const id = String(req.params.id || '').trim();

    const commentBotEngine = require('../services/commentBotEngine');

    const accounts = commentBotEngine.getAccounts();

    const filtered = accounts.filter(a => a.id !== id);

    if (filtered.length === accounts.length) {

      return res.status(404).json({ status: false, message: 'Không tìm thấy tài khoản bot' });

    }

    commentBotEngine.saveAccounts(filtered);

    res.json({ status: true, message: 'Đã xóa tài khoản bot' });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi xóa tài khoản bot: ' + err.message });

  }

});



router.post('/admin/growth/bot/toggle/:id', async (req, res) => {

  try {

    const id = String(req.params.id || '').trim();

    const commentBotEngine = require('../services/commentBotEngine');

    const accounts = commentBotEngine.getAccounts();

    const acc = accounts.find(a => a.id === id);

    if (!acc) {

      return res.status(404).json({ status: false, message: 'Không tìm thấy tài khoản' });

    }

    acc.status = acc.status === 'active' ? 'paused' : 'active';

    commentBotEngine.saveAccounts(accounts);

    res.json({ status: true, statusText: acc.status, message: `Đã ${acc.status === 'active' ? 'kích hoạt' : 'tạm dừng'} tài khoản` });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi đổi trạng thái bot: ' + err.message });

  }

});



router.post('/admin/growth/bot/seed', async (req, res) => {

  try {

    const { title, slug, isShort = false, count = 5 } = req.body || {};

    if (!title || !slug) {

      return res.status(400).json({ status: false, message: 'Vui lòng cung cấp tiêu đề và slug phim' });

    }

    const commentBotEngine = require('../services/commentBotEngine');

    const samples = [];

    const num = Math.min(Math.max(parseInt(count, 10) || 5, 1), 10);

    for (let i = 0; i < num; i++) {

      samples.push(commentBotEngine.generateSpintaxComment({ title, slug }));

    }

    res.json({ status: true, samples });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi tạo mẫu bình luận: ' + err.message });

  }

});



// Public: Notifications List (Active Announcements + Real Movie Updates)

router.get('/notifications', async (req, res) => {

  res.set('Cache-Control', 'private, no-store');

  try {

    const settings = await dbService.getSettings();

    const notifications = [];

    let followedNotifications = [];

    if (req.user) {

      const follows = require('../services/followService');

      await follows.checkUpdates(req.user.id).catch(() => {});

      followedNotifications = await follows.getNotifications(req.user.id);

    }



    // 1. Site announcement if enabled

    if (settings && settings.announcement_active && settings.announcement) {

      notifications.push({

        id: 'notif_sys_announcement',

        type: 'system',

        badge: 'Hệ Thống',

        title: 'Thông báo từ Ban Quản Trị',

        message: settings.announcement,

        time: 'Hôm nay',

        icon: 'campaign',

        url: '/'

      });

    }



    const notificationFeeds = await Promise.allSettled([

      kkphimService.getCatalog({ type: 'chieu-rap', limit: 4 }),

      kkphimService.getCatalog({ type: 'phim-bo', limit: 2 })

    ]);

    const cinemaData = notificationFeeds[0].status === 'fulfilled' ? notificationFeeds[0].value : { items: [] };

    const boData = notificationFeeds[1].status === 'fulfilled' ? notificationFeeds[1].value : { items: [] };



    // 2. Newly updated Cinema movies

    if (cinemaData.items?.length) {

      cinemaData.items.slice(0, 3).forEach(item => notifications.push({

        id: `notif_cinema_${item.slug}`, type: 'movie', badge: 'Chiếu Rạp', title: item.name,

        message: `${item.origin_name || item.name}${item.quality ? ` · ${item.quality}` : ''}${item.lang ? ` · ${item.lang}` : ''}. Xem thông tin phim.`,

        time: 'Mới cập nhật', icon: 'theaters', thumb: item.thumb_url || item.poster_url, url: `/phim/${item.slug}`

      }));

    }



    // 3. New Series updates

    if (boData.items?.length) {

      boData.items.slice(0, 2).forEach(item => notifications.push({

        id: `notif_bo_${item.slug}`, type: 'series', badge: 'Phim Bộ', title: item.name,

        message: item.episode_current ? `Thông tin từ nguồn: ${item.episode_current}.` : 'Xem danh sách tập hiện có từ nguồn phim.',

        time: 'Danh mục phim bộ', icon: 'live_tv', thumb: item.thumb_url || item.poster_url, url: `/phim/${item.slug}`

      }));

    }





    res.json({ status: true, data: [...followedNotifications, ...notifications] });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi tải danh sách thông báo', error: err.message });

  }

});



router.get('/admin/advertising', async (req, res) => {

  res.json({ status: true, data: bannerService.getAds(await dbService.getSettings()) });

});

router.post('/admin/advertising', async (req, res) => {

  let config;

  try { config = bannerService.normalizeAds(req.body); }

  catch (error) { return res.status(400).json({ status: false, message: error.message }); }

  try {

    const data = await dbService.saveAdvertising(config, req.body.revision);

    kkphimService.clearHomeCache();

    res.json({ status: true, data });

  } catch (error) { res.status(error.status || 500).json({ status: false, message: error.status ? error.message : 'Không thể lưu quảng cáo' }); }

});



router.get('/admin/banners', async (req, res) => {

  res.json({ status: true, data: bannerService.getConfig(await dbService.getSettings()) });

});

router.post('/admin/banners', async (req, res) => {

  let config;

  try { config = bannerService.normalize(req.body); }

  catch (error) { return res.status(400).json({ status: false, message: error.message }); }

  try {

    const data = await dbService.saveBanners(config, req.body.revision);

    kkphimService.clearHomeCache();

    res.json({ status: true, data });

  } catch (error) { res.status(error.status || 500).json({ status: false, message: error.status ? error.message : 'Không thể lưu banner' }); }

});



// Public Popup Banner

router.get('/popup-banner', async (req, res) => {

  try {

    const settings = await dbService.getSettings();

    const popup = settings.popup_banner || {

      enabled: false,

      title: 'ĐẠI TIỆC SĂN DEAL SHOPEE MALL',

      description: 'Tự động tổng hợp Flash Sale khung giờ vàng, cảnh báo lỗi giá cực sốc & nhận voucher freeship 0Đ độc quyền!',

      image: '/images/banners/dealpulse-popup.png',

      href: 'https://noza.site/',

      new_tab: true,

      cooldown_hours: 12

    };

    res.json({ status: true, data: popup });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi tải banner popup' });

  }

});



router.get('/admin/popup-banner', async (req, res) => {

  try {

    const settings = await dbService.getSettings();

    const popup = settings.popup_banner || {

      enabled: false,

      title: 'ĐẠI TIỆC SĂN DEAL SHOPEE MALL',

      description: 'Tự động tổng hợp Flash Sale khung giờ vàng, cảnh báo lỗi giá cực sốc & nhận voucher freeship 0Đ độc quyền!',

      image: '/images/banners/dealpulse-popup.png',

      href: 'https://noza.site/',

      new_tab: true,

      cooldown_hours: 12

    };

    res.json({ status: true, data: popup });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi tải cấu hình banner popup' });

  }

});



router.post('/admin/popup-banner', async (req, res) => {

  try {

    const { enabled, title, description, image, href, new_tab, cooldown_hours } = req.body || {};

    const cleanImage = typeof image === 'string' && image.trim() ? image.trim() : '/images/banners/dealpulse-popup.png';

    const cleanHref = typeof href === 'string' && href.trim() ? href.trim() : 'https://noza.site/';

    const popup_banner = {

      enabled: enabled === true || enabled === 'true',

      title: typeof title === 'string' ? title.trim() : 'ĐẠI TIỆC SĂN DEAL SHOPEE MALL',

      description: typeof description === 'string' ? description.trim() : '',

      image: cleanImage,

      href: cleanHref,

      new_tab: new_tab !== false && new_tab !== 'false',

      cooldown_hours: Math.max(1, Math.min(168, Number(cooldown_hours) || 12))

    };

    await dbService.updateSettings({ popup_banner });

    kkphimService.clearHomeCache();

    res.json({ status: true, message: 'Đã lưu cấu hình banner popup thành công!', data: popup_banner });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi lưu cấu hình banner popup' });

  }

});



// --- App Open Interstitial Banner (Mobile & iPad) ---



const defaultAppBanner = {

  enabled: false,

  title: 'SĂN DEAL SHOPEE GIẢM SỐC 50% - 80%',

  description: 'Tự động quét kho Flash Sale Shopee Mall, bắt trọn deal lỗi giá & nhận voucher Freeship 0Đ độc quyền!',

  href: 'https://noza.site/',

  cta_text: 'SĂN DEAL NGAY BÂY GIỜ',

  countdown_seconds: 5,

  image_mobile_vertical: '/images/banners/banner_mobile_vertical.png',

  image_ipad_vertical: '/images/banners/banner_ipad_vertical.png',

  image_ipad_landscape: '/images/banners/banner_ipad_portrait.png',

  cooldown_hours: 0,
  popunder_on_close: true,
  popunder_href: ''

};



// Public endpoint for mobile app

router.get('/app-banner', async (req, res) => {

  try {

    const settings = await dbService.getSettings();

    const banner = { ...defaultAppBanner, ...(settings.app_banner || {}) };

    res.set('Cache-Control', 'no-store');
    res.json({ status: true, data: banner });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi tải banner ứng dụng' });

  }

});



// Admin get endpoint

router.get('/admin/app-banner', async (req, res) => {

  try {

    const settings = await dbService.getSettings();

    const banner = { ...defaultAppBanner, ...(settings.app_banner || {}) };

    res.json({ status: true, data: banner });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi tải cấu hình banner ứng dụng' });

  }

});



// Admin save endpoint

router.post('/admin/app-banner', async (req, res) => {

  try {

    const {

      enabled, title, description, href, cta_text, countdown_seconds,

      image_mobile_vertical, image_ipad_vertical, image_ipad_landscape, cooldown_hours,

      popunder_href

    } = req.body || {};



    const app_banner = {

      enabled: enabled === true || enabled === 'true',

      title: typeof title === 'string' && title.trim() ? title.trim() : defaultAppBanner.title,

      description: typeof description === 'string' ? description.trim() : defaultAppBanner.description,

      href: typeof href === 'string' && href.trim() ? href.trim() : defaultAppBanner.href,

      cta_text: typeof cta_text === 'string' && cta_text.trim() ? cta_text.trim() : defaultAppBanner.cta_text,

      countdown_seconds: Math.max(1, Math.min(30, Number(countdown_seconds) || 5)),

      image_mobile_vertical: typeof image_mobile_vertical === 'string' && image_mobile_vertical.trim() ? image_mobile_vertical.trim() : defaultAppBanner.image_mobile_vertical,

      image_ipad_vertical: typeof image_ipad_vertical === 'string' && image_ipad_vertical.trim() ? image_ipad_vertical.trim() : defaultAppBanner.image_ipad_vertical,

      image_ipad_landscape: typeof image_ipad_landscape === 'string' && image_ipad_landscape.trim() ? image_ipad_landscape.trim() : defaultAppBanner.image_ipad_landscape,

      cooldown_hours: Math.max(0, Math.min(168, Number(cooldown_hours) || 0)),
      popunder_on_close: req.body?.popunder_on_close !== false && req.body?.popunder_on_close !== 'false',
      popunder_href: typeof popunder_href === 'string' ? popunder_href.trim() : (defaultAppBanner.popunder_href || '')
    };



    await dbService.updateSettings({ app_banner });

    res.json({ status: true, message: 'Đã lưu cấu hình banner mở ứng dụng thành công!', data: app_banner });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi lưu cấu hình banner mở ứng dụng' });

  }

});



// --- Popunder / OnClick Ads Management ---

const defaultPopunderAds = {
  enabled: false,
  provider: 'clickadu',
  clocid: '2119458',
  frequency_minutes: 30,
  script_url: '//nappyonsetstiffness.com/on.js',
  allow_desktop_web: true,
  allow_mobile_web: true
};

router.get('/popunder-ads', async (req, res) => {
  try {
    const settings = await dbService.getSettings();
    const popunder = { ...defaultPopunderAds, ...(settings.popunder_ads || {}) };
    // Khi bật seeder Affiliate Shopee thì tắt hẳn Clickadu (một click = một popup, tránh xếp chồng)
    if (settings.aff_seed && settings.aff_seed.enabled === true) {
      popunder.enabled = false;
    }
    res.json({ status: true, data: popunder });
  } catch (err) {
    res.status(500).json({ status: false, message: 'Lỗi tải cấu hình popunder' });
  }
});

// Track popunder click / trigger event (web & mobile app)
router.post('/popunder-ads/track', async (req, res) => {
  try {
    const { platform, path } = req.body || {};
    const ip = req.ip || req.socket?.remoteAddress || '';
    await dbService.recordPopunderClick({ platform, path, ip });
    res.json({ status: true });
  } catch (err) {
    res.json({ status: false });
  }
});

router.get('/admin/popunder-ads', async (req, res) => {
  try {
    const settings = await dbService.getSettings();
    const popunder = { ...defaultPopunderAds, ...(settings.popunder_ads || {}) };
    res.json({ status: true, data: popunder });
  } catch (err) {
    res.status(500).json({ status: false, message: 'Lỗi tải cấu hình popunder' });
  }
});

router.get('/admin/popunder-stats', async (req, res) => {
  try {
    const stats = await dbService.getPopunderStats();
    res.json({ status: true, data: stats });
  } catch (err) {
    res.status(500).json({ status: false, message: 'Lỗi tải thống kê quảng cáo Popunder' });
  }
});

router.post('/admin/popunder-ads', async (req, res) => {
  try {
    const { enabled, clocid, frequency_minutes, allow_desktop_web, allow_mobile_web } = req.body || {};
    const currentSettings = await dbService.getSettings();
    const currentPopunder = currentSettings.popunder_ads || {};
    const popunder_ads = {
      ...defaultPopunderAds,
      ...currentPopunder,
      enabled: enabled === true || enabled === 'true',
      clocid: typeof clocid === 'string' && clocid.trim() ? clocid.trim() : defaultPopunderAds.clocid,
      frequency_minutes: Math.max(1, Math.min(1440, Number(frequency_minutes) || 30)),
      allow_desktop_web: allow_desktop_web !== false && allow_desktop_web !== 'false',
      allow_mobile_web: allow_mobile_web !== false && allow_mobile_web !== 'false'
    };
    await dbService.updateSettings({ popunder_ads });
    res.json({ status: true, message: 'Đã lưu cấu hình quảng cáo Popunder thành công!', data: popunder_ads });
  } catch (err) {
    res.status(500).json({ status: false, message: 'Lỗi lưu cấu hình quảng cáo Popunder' });
  }
});

// --- Shopee Affiliate Cookie Seeder (xoay vòng link từ Admin / CSV) ---

const defaultAffSeed = {
  enabled: false,
  links: [],
  cursor: 0,
  cap_hours: 12,
  updated_at: 0
};

function normalizeAffSeed(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const links = Array.isArray(src.links)
    ? src.links.filter(u => typeof u === 'string' && /^https?:\/\//i.test(u.trim())).map(u => u.trim())
    : [];
  return {
    ...defaultAffSeed,
    ...src,
    links,
    cursor: Math.max(0, Number(src.cursor) || 0),
    cap_hours: Math.max(1, Math.min(720, Number(src.cap_hours) || 12)),
    enabled: src.enabled === true || src.enabled === 'true'
  };
}

// sub = vị trí đặt (placement) để tách thống kê: home/detail/watch/catalog/short/ads-gate/app...
function sanitizeSub(raw) {
  const s = String(raw || 'other').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
  return s.slice(0, 40) || 'other';
}

// Chỉ link có tracking affiliate mới set được cookie (bỏ URL /shop/ /product/ trơn)
const SHOPEE_TRACK_HOST = /(^|\.)(shope\.ee|shp\.ee|s\.shopee\.vn)$/i;
const SHOPEE_HOST = /(^|\.)shopee\.vn$/i;
const SHOPEE_TRACK_PARAM = /([?&])(af_|utm_|smtt|sp_atk|_sapid|sub[_-]?id|aff(?:iliate)?|pid)=/i;

function isShopeeTrackingLink(value) {
  let u;
  try { u = new URL(String(value || '').trim()); } catch (_) { return false; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
  const host = u.hostname.toLowerCase();
  if (SHOPEE_TRACK_HOST.test(host)) return true;              // shortlink tracking: luôn hợp lệ
  if (SHOPEE_HOST.test(host)) return SHOPEE_TRACK_PARAM.test(u.search); // shopee.vn chỉ nhận khi có tham số affiliate
  return false;
}

function extractShopeeLinks(text) {
  const out = [];
  const seen = new Set();
  const re = /https?:\/\/[^\s,"'<>]+/gi;
  let m;
  while ((m = re.exec(String(text || ''))) !== null) {
    const url = m[0].replace(/[),.;]+$/, '');
    if (!isShopeeTrackingLink(url)) continue;
    if (seen.has(url)) continue;
    seen.add(url);
    out.push(url);
  }
  return out;
}

// --- Bóc & xếp hạng ưu đãi từ CSV export của Shopee Affiliate ---
function parseCsvRows(text) {
  const rows = [];
  let row = [], field = '', inQ = false;
  const s = String(text || '').replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inQ) {
      if (c === '"') {
        if (s[i + 1] === '"') { field += '"'; i++; } else { inQ = false; }
      } else field += c;
    } else if (c === '"') inQ = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c === '\r') { /* skip */ }
    else field += c;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows;
}

function parseVnPercent(value) {
  const m = String(value || '').match(/(\d+(?:[.,]\d+)?)/);
  if (!m) return 0;
  let s = m[1];
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  return parseFloat(s) || 0;
}

// Trả về danh sách offer đã bóc, hoặc null nếu CSV không có cột hoa hồng (không phải export ưu đãi)
function parseOfferRows(rows) {
  let hi = -1, cols = null;
  for (let i = 0; i < Math.min(rows.length, 12); i++) {
    const r = rows[i].map(x => String(x).trim().toLowerCase());
    const ci = r.findIndex(x => x.includes('hoa hồng'));
    if (ci !== -1) {
      hi = i;
      const idx = (name) => r.findIndex(x => x === name || x.includes(name));
      cols = {
        name: idx('tên ưu đãi'),
        time: idx('thời gian ưu đãi'),
        commission: ci,
        tracking: idx('tracking link'),
        offer: idx('link ưu đãi')
      };
      break;
    }
  }
  if (hi === -1 || !cols) return null;

  const today = new Date().toISOString().slice(0, 10);
  const out = [];
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r || r.length < 2) continue;
    const linkCol = cols.tracking >= 0 ? cols.tracking : cols.offer;
    const link = String(r[linkCol] || '').trim();
    if (!isShopeeTrackingLink(link)) continue;

    const commission = parseVnPercent(cols.commission >= 0 ? r[cols.commission] : '');
    const timeStr = cols.time >= 0 ? String(r[cols.time] || '') : '';
    const dates = timeStr.match(/\d{4}-\d{2}-\d{2}/g) || [];
    const unlimited = /không giới hạn/i.test(timeStr);
    const expired = dates.length >= 2 ? (dates[1] < today) : false;
    const offer = cols.offer >= 0 ? String(r[cols.offer] || '') : '';
    const shopMatch = offer.match(/\/shop\/(\d+)/);
    const shopId = shopMatch ? shopMatch[1] : '';

    out.push({
      name: cols.name >= 0 ? String(r[cols.name] || '').trim() : '',
      commission, unlimited, expired, link, shopId
    });
  }
  return out;
}

async function getAffSeedConfig() {
  try {
    const settings = await dbService.getSettings();
    return normalizeAffSeed(settings.aff_seed || {});
  } catch (_) {
    return { ...defaultAffSeed };
  }
}

// Public: trả về 1 link theo vòng xoay (cursor chỉ tăng khi client xác nhận đã seed)
// ?sub=<placement> để ghi nhận nguồn seed (home/detail/watch/catalog/short/ads-gate/app...)
router.get('/aff-seed', async (req, res) => {
  try {
    const cfg = await getAffSeedConfig();
    const sub = sanitizeSub(req.query.sub);
    res.set('Cache-Control', 'no-store');
    if (!cfg.enabled || cfg.links.length === 0) {
      return res.json({ status: true, data: { enabled: false, sub } });
    }
    const idx = cfg.cursor % cfg.links.length;
    res.json({
      status: true,
      data: {
        enabled: true,
        link: cfg.links[idx],
        idx,
        total: cfg.links.length,
        cap_hours: cfg.cap_hours,
        sub
      }
    });
  } catch (err) {
    res.status(500).json({ status: false, message: 'Lỗi tải cấu hình affiliate' });
  }
});

// Public: client báo đã seed -> xoay sang link kế tiếp + ghi log theo sub
router.post('/aff-seed/hit', async (req, res) => {
  try {
    const { idx, path: p, m, link, sub } = req.body || {};
    const cfg = await getAffSeedConfig();
    if (cfg.links.length) {
      const next = (Math.max(0, Number(idx) || 0) + 1) % cfg.links.length;
      await dbService.updateSettings({ aff_seed: { ...cfg, cursor: next } });
    }
    if (typeof dbService.recordAffSeed === 'function') {
      try { await dbService.recordAffSeed({ path: p, m, idx: Number(idx) || 0, link, sub: sanitizeSub(sub) }); } catch (_) {}
    }
    res.json({ status: true });
  } catch (err) {
    res.json({ status: false });
  }
});

// Admin: đọc cấu hình đầy đủ + thống kê seed (lọc theo ?sub=)
router.get('/admin/aff-seed', async (req, res) => {
  try {
    const cfg = await getAffSeedConfig();
    const stats = typeof dbService.getAffSeedStats === 'function'
      ? await dbService.getAffSeedStats(req.query.sub)
      : null;
    res.json({ status: true, data: { ...cfg, stats } });
  } catch (err) {
    res.status(500).json({ status: false, message: 'Lỗi tải cấu hình affiliate' });
  }
});

// Admin: lưu cấu hình (dán tay trong textarea hoặc gửi mảng links)
router.post('/admin/aff-seed', async (req, res) => {
  try {
    const body = req.body || {};
    const current = await getAffSeedConfig();
    let links = current.links;
    let dropped = 0;
    if (Array.isArray(body.links)) {
      const seen = new Set();
      links = [];
      for (const raw of body.links) {
        if (typeof raw !== 'string') continue;
        const u = raw.trim();
        if (!isShopeeTrackingLink(u) || seen.has(u)) { dropped++; continue; }
        seen.add(u);
        links.push(u);
      }
    }
    const cfg = normalizeAffSeed({
      ...current,
      ...body,
      links,
      cursor: body.reset_cursor === true || body.reset_cursor === 'true'
        ? 0
        : (Number(body.cursor) || current.cursor)
    });
    await dbService.updateSettings({ aff_seed: cfg });
    const dropNote = dropped ? ` (bỏ ${dropped} link không có tracking hoặc trùng)` : '';
    res.json({ status: true, message: 'Đã lưu cấu hình Affiliate Shopee!' + dropNote, data: cfg });
  } catch (err) {
    res.status(500).json({ status: false, message: 'Lỗi lưu cấu hình affiliate' });
  }
});

// Admin: import CSV / text thô -> bóc mọi link Shopee, gộp vào danh sách xoay vòng
router.post('/admin/aff-seed/import', async (req, res) => {
  try {
    const body = req.body || {};
    const text = typeof body.csv === 'string' ? body.csv : (typeof body.text === 'string' ? body.text : '');

    let found;
    let note = '';
    if (Array.isArray(body.links)) {
      const seen = new Set();
      found = [];
      for (const raw of body.links) {
        if (typeof raw !== 'string') continue;
        const u = raw.trim();
        if (!isShopeeTrackingLink(u) || seen.has(u)) continue;
        seen.add(u); found.push(u);
      }
    } else {
      const offers = parseOfferRows(parseCsvRows(text));
      if (offers && offers.length) {
        const minC = Math.max(0, Number(body.min_commission) || 0);
        const topN = Math.max(1, Math.min(2000, Number(body.top_n) || 200));
        const expired = offers.filter(o => o.expired).length;
        const seen = new Set();
        found = offers
          .filter(o => !o.expired && o.commission >= minC)
          .sort((a, b) => b.commission - a.commission)
          .filter(o => {
            const k = o.shopId || o.link;
            if (seen.has(k)) return false;
            seen.add(k); return true;
          })
          .slice(0, topN)
          .map(o => o.link);
        note = ` Xét ${offers.length} ưu đãi, bỏ ${expired} hết hạn, lọc ≥${minC}% và trùng shop → giữ ${found.length}`;
      } else {
        found = extractShopeeLinks(text);
      }
    }

    if (!found.length) {
      return res.status(400).json({ status: false, message: 'Không có link tracking hợp lệ sau khi lọc (thử hạ mức hoa hồng tối thiểu).' });
    }
    const current = await getAffSeedConfig();
    const replace = body.replace === true || body.replace === 'true';
    const merged = replace ? found : Array.from(new Set([...current.links, ...found]));
    const cfg = normalizeAffSeed({ ...current, links: merged, cursor: current.cursor % merged.length });
    await dbService.updateSettings({ aff_seed: cfg });
    const allUrls = (String(text).match(/https?:\/\/[^\s,"'<>]+/gi) || []).length;
    const skipped = note ? 0 : Math.max(0, allUrls - found.length);
    res.json({
      status: true,
      message: `Đã nhận ${found.length} link tracking${note || (skipped ? ` (bỏ ${skipped} link không có tracking)` : '')}. Tổng danh sách xoay vòng: ${merged.length}.`,
      data: cfg
    });
  } catch (err) {
    res.status(500).json({ status: false, message: 'Lỗi import CSV' });
  }
});

// --- App Update Management (In-App Updates - Android & iOS) ---



const defaultAppUpdate = {
  enabled: true,
  latest_version: '1.0.18',
  latest_build: 19,
  force_update: false,
  title: 'Bản Cập Nhật CineViet 1.0.18 (Build 19)',
  release_notes: '• Cập nhật phiên bản v1.0.18 (Build 19) đồng bộ cho Android, iOS, Android TV, LG webOS TV và Desktop Windows/macOS/Linux\n• Sửa lỗi Cloudflare chặn trình phát Web embed (streamc.xyz / NguonC) trên Android TV',

  apk_mobile_url: '/downloads/CineViet-Mobile-release.apk',

  apk_tv_url: '/downloads/CineViet-AndroidTV-release.apk',

  ipk_webos_url: '/downloads/CineViet-webOS-TV.ipk',

  ios_url: '/downloads/CineViet-iOS-IPA-Unsigned.ipa',

  windows_url: '/downloads/CineViet-Desktop-Setup-Windows-x64.exe',

  windows_msi_url: '/downloads/CineViet-Desktop-Windows-x64.msi',

  macos_url: '/downloads/CineViet-Desktop-macOS.dmg',

  linux_url: '/downloads/CineViet-Desktop-Linux-x64.AppImage',

  linux_deb_url: '/downloads/CineViet-Desktop-Linux-amd64.deb'

};



const APP_UPDATE_URL_FIELDS = [

  'apk_mobile_url',

  'apk_tv_url',

  'ipk_webos_url',

  'ios_url',

  'windows_url',

  'windows_msi_url',

  'macos_url',

  'linux_url',

  'linux_deb_url'

];



const APP_PACKAGE_TYPES = {

  apk_mobile: { extensions: ['.apk'], defaultBase: 'CineViet-Mobile-release', errorMessage: 'Gói cài đặt Android phải có định dạng .apk' },

  apk_tv: { extensions: ['.apk'], defaultBase: 'CineViet-AndroidTV-release', errorMessage: 'Gói cài đặt Android TV phải có định dạng .apk' },

  ios: { extensions: ['.ipa'], defaultBase: 'CineViet-iOS-release', errorMessage: 'Gói cài đặt iOS phải có định dạng .ipa' },

  webos: { extensions: ['.ipk'], defaultBase: 'CineViet-webOS-TV', errorMessage: 'Gói cài đặt LG webOS TV phải có định dạng .ipk' },

  windows: { extensions: ['.exe', '.msi'], defaultBase: 'CineViet-Desktop-Setup-Windows-x64', errorMessage: 'Gói cài đặt Windows phải có định dạng .exe hoặc .msi' },

  windows_msi: { extensions: ['.msi', '.exe'], defaultBase: 'CineViet-Desktop-Windows-x64', errorMessage: 'Gói cài đặt Windows MSI phải có định dạng .msi hoặc .exe' },

  macos: { extensions: ['.dmg', '.app.tar.gz', '.zip'], defaultBase: 'CineViet-Desktop-macOS', errorMessage: 'Gói cài đặt macOS phải có định dạng .dmg, .zip hoặc .app.tar.gz' },

  linux: { extensions: ['.AppImage', '.deb', '.tar.gz'], defaultBase: 'CineViet-Desktop-Linux-x64', errorMessage: 'Gói cài đặt Linux phải có định dạng .AppImage, .deb hoặc .tar.gz' },

  linux_deb: { extensions: ['.deb', '.AppImage'], defaultBase: 'CineViet-Desktop-Linux-amd64', errorMessage: 'Gói cài đặt Ubuntu/Debian phải có định dạng .deb hoặc .AppImage' }

};



// Public endpoint for mobile, desktop & TV apps

router.get('/app-update', async (req, res) => {
  try {
    const settings = await dbService.getSettings();
    res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');

    const update = { ...defaultAppUpdate, ...(settings.app_update || {}) };



    const host = req.get('host') || 'cineviet.live';

    const origin = `https://${host}`;

    const resolveUrl = (url, fallbackPath) => {

      let trimmed = (typeof url === 'string' ? url.trim() : '') || fallbackPath;

      trimmed = trimmed.replace(/TTPhim-AndroidTV/gi, 'CineViet-AndroidTV');

      trimmed = trimmed.replace(/TTPhim-Mobile/gi, 'CineViet-Mobile');

      if (trimmed.startsWith('http://cineviet.live')) {

        trimmed = trimmed.replace('http://cineviet.live', 'https://cineviet.live');

      }

      if (trimmed.startsWith('/')) return `${origin}${trimmed}`;

      return trimmed;

    };



    const resolved = { ...update };

    for (const field of APP_UPDATE_URL_FIELDS) {

      if (field === 'ios_url' && !update[field]?.startsWith('/')) {

        resolved[field] = update[field] || defaultAppUpdate[field];

      } else {

        resolved[field] = resolveUrl(update[field], defaultAppUpdate[field]);

      }

    }

    res.json({ status: true, data: resolved });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi tải thông tin cập nhật ứng dụng' });

  }

});



// Admin get endpoint

router.get('/admin/app-update', async (req, res) => {

  try {

    const settings = await dbService.getSettings();

    const update = { ...defaultAppUpdate, ...(settings.app_update || {}) };

    res.json({ status: true, data: update });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi tải cấu hình cập nhật ứng dụng' });

  }

});



// Admin save endpoint

router.post('/admin/app-update', async (req, res) => {

  try {

    const body = req.body || {};

    const { enabled, latest_version, latest_build, force_update, title, release_notes } = body;



    const app_update = {

      enabled: enabled === true || enabled === 'true',

      latest_version: typeof latest_version === 'string' && latest_version.trim() ? latest_version.trim() : defaultAppUpdate.latest_version,

      latest_build: Math.max(1, Number(latest_build) || 1),

      force_update: force_update === true || force_update === 'true',

      title: typeof title === 'string' && title.trim() ? title.trim() : defaultAppUpdate.title,

      release_notes: typeof release_notes === 'string' ? release_notes.trim() : defaultAppUpdate.release_notes

    };

    for (const field of APP_UPDATE_URL_FIELDS) {

      app_update[field] = typeof body[field] === 'string' && body[field].trim() ? body[field].trim() : defaultAppUpdate[field];

    }



    await dbService.updateSettings({ app_update });

    res.json({ status: true, message: 'Đã lưu cấu hình cập nhật ứng dụng thành công!', data: app_update });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi lưu cấu hình cập nhật ứng dụng' });

  }

});



// Admin upload package endpoint (APK / IPA / IPK / Windows / macOS / Linux)

router.post('/admin/upload-app-package', async (req, res) => {

  try {

    const rawType = String(req.query.type || req.headers['x-package-type'] || 'apk_mobile').trim().toLowerCase();

    const pkgSpec = APP_PACKAGE_TYPES[rawType];

    if (!pkgSpec) {

      return res.status(400).json({ status: false, message: 'Loại gói cài đặt không hợp lệ' });

    }



    const rawFilename = String(req.query.filename || req.headers['x-filename'] || '').trim();

    const cleanFilename = rawFilename ? path.basename(rawFilename) : '';

    const lowerName = cleanFilename.toLowerCase();

    let ext = pkgSpec.extensions[0];



    if (cleanFilename) {

      const matched = pkgSpec.extensions.find(candidate => lowerName.endsWith(candidate.toLowerCase()));

      if (!matched) {

        return res.status(400).json({ status: false, message: pkgSpec.errorMessage });

      }

      ext = matched;

    }



    const baseWithoutExt = cleanFilename ? cleanFilename.slice(0, cleanFilename.length - ext.length) : '';

    const sanitizedBase = baseWithoutExt.replace(/[^a-zA-Z0-9._-]/g, '_');

    const finalBase = sanitizedBase && !/^\.+$/.test(sanitizedBase) ? sanitizedBase : pkgSpec.defaultBase;

    const finalFilename = `${finalBase}${ext}`;



    const downloadsDir = path.join(config.PUBLIC_DIR, 'downloads');

    if (!fs.existsSync(downloadsDir)) {

      await fsPromises.mkdir(downloadsDir, { recursive: true });

    }



    const targetPath = path.join(downloadsDir, finalFilename);

    const tmpPath = `${targetPath}.${crypto.randomBytes(6).toString('hex')}.tmp`;

    const writeStream = fs.createWriteStream(tmpPath);



    let bytesWritten = 0;

    const MAX_SIZE = 300 * 1024 * 1024; // 300 MB limit

    let rejectedErr = null;



    try {

      await new Promise((resolve, reject) => {

        const abortUpload = (err) => {

          if (!rejectedErr) rejectedErr = err;

          writeStream.destroy();

          reject(err);

        };

        req.on('data', chunk => {

          bytesWritten += chunk.length;

          if (bytesWritten > MAX_SIZE) {

            const err = new Error('Kích thước tệp vượt quá giới hạn 300MB');

            req.destroy(err);

            abortUpload(err);

          }

        });

        req.on('aborted', () => abortUpload(new Error('Upload đã bị ngắt kết nối giữa chừng')));

        req.on('error', abortUpload);

        writeStream.on('error', abortUpload);

        writeStream.on('finish', resolve);

        req.pipe(writeStream);

      });

      await fsPromises.rename(tmpPath, targetPath);

    } catch (uploadErr) {

      await fsPromises.unlink(tmpPath).catch(() => {});

      throw uploadErr;

    }



    const origin = `${req.protocol}://${req.get('host')}`;

    const relativeUrl = `/downloads/${finalFilename}`;

    const fullUrl = `${origin}${relativeUrl}`;



    res.json({

      status: true,

      message: `Tải lên tệp ${finalFilename} thành công!`,

      data: {

        type: rawType,

        filename: finalFilename,

        url: relativeUrl,

        full_url: fullUrl,

        size: bytesWritten

      }

    });

  } catch (err) {

    res.status(500).json({ status: false, message: err.message || 'Lỗi tải lên tệp cài đặt' });

  }

});



// Admin: Get Settings

router.get('/admin/settings', async (req, res) => {

  try {

    const settings = await dbService.getSettings();

    res.json({ status: true, data: settings });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi lấy cài đặt hệ thống' });

  }

});



// Admin: Update Settings

router.post('/admin/settings', async (req, res) => {

  try {

    if (Object.hasOwn(req.body, 'banner_config') || Object.hasOwn(req.body, 'advertising')) return res.status(400).json({ status: false, message: 'Dùng trình quản lý banner để lưu cấu hình banner' });

    const updated = await dbService.updateSettings(await (async () => {
    const current = await dbService.getSettings();
    const updatePayload = { ...req.body };
    if (req.body.popunder_ads && typeof req.body.popunder_ads === 'object') {
      updatePayload.popunder_ads = {
        ...defaultPopunderAds,
        ...(current.popunder_ads || {}),
        ...req.body.popunder_ads
      };
    }
    if (req.body.app_banner && typeof req.body.app_banner === 'object') {
      updatePayload.app_banner = {
        ...defaultAppBanner,
        ...(current.app_banner || {}),
        ...req.body.app_banner
      };
    }
    return updatePayload;
  })());

    kkphimService.clearHomeCache();

    res.json({ status: true, message: 'Đã lưu cài đặt hệ thống thành công!', data: updated });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi cập nhật cài đặt' });

  }

});



// Admin: Create User

router.post('/admin/users/create', async (req, res) => {

  try {

    const { email, password, name, role } = req.body;

    if (!email || !password) {

      return res.status(400).json({ status: false, message: 'Vui lòng nhập email và mật khẩu' });

    }

    const user = await dbService.createUserByAdmin({ email, password, name, role });

    res.json({ status: true, message: 'Đã tạo tài khoản người dùng thành công!', data: user });

  } catch (err) {

    res.status(400).json({ status: false, message: err.message || 'Lỗi tạo tài khoản' });

  }

});



// Admin: Delete User

router.delete('/admin/users/:id', async (req, res) => {

  try {

    const { id } = req.params;

    await dbService.deleteUser(id);

    res.json({ status: true, message: 'Đã xóa người dùng khỏi hệ thống' });

  } catch (err) {

    res.status(400).json({ status: false, message: err.message || 'Lỗi xóa người dùng' });

  }

});



// Plaintext full-database exports are retired; use the encrypted backup tooling.

router.get('/admin/backup', (req, res) => {

  res.status(410).json({ status: false, message: 'Đã ngừng xuất database JSON. Hãy dùng công cụ sao lưu mã hóa và xác minh phục hồi.' });

});



// Admin: Search Movies for Spotlight / Pinning across supported sources

router.get('/admin/search-movie', async (req, res) => {

  try {

    const query = req.query.keyword || '';

    const requestedSource = req.query.source || 'all';

    if (!['all', 'kkphim', 'vicdn', 'nguonc', 'vodphim'].includes(requestedSource)) {

      return res.status(400).json({ status: false, message: 'Nguồn phim không được hỗ trợ' });

    }

    if (!query || !query.trim()) {

      return res.json({ status: true, data: [] });

    }

    const trimmed = query.trim();



    const tasks = [];



    // 1. KKPhim API Search

    if (requestedSource === 'all' || requestedSource === 'kkphim') {

      tasks.push(

        kkphimService.fetchJson(`/v1/api/tim-kiem?keyword=${encodeURIComponent(trimmed)}&limit=15`)

          .then(result => {

            const cdn = result?.data?.APP_DOMAIN_CDN_IMAGE || kkphimService.cdnUrl;

            return (result?.data?.items || []).map(i => {

              const norm = kkphimService.normalizeMovieItem(i, cdn);

              return {

                ...norm,

                source: 'kkphim',

                source_name: 'KKPhim API',

                source_badge: 'KKPhim'

              };

            });

          })

          .catch(() => [])

      );

    }



    // 2. ViCDN Song Ngữ Search

    if (requestedSource === 'all' || requestedSource === 'vicdn') {

      tasks.push(

        vicdnService.searchViCdn(trimmed)

          .then(items => (items || []).map(i => ({

            ...i,

            source: 'vicdn',

            source_name: 'ViCDN Song Ngữ',

            source_badge: 'ViCDN',

            has_song_ngu: true

          })))

          .catch(() => [])

      );

    }



    // 3. NguonC API Search

    if (requestedSource === 'all' || requestedSource === 'nguonc') {

      tasks.push(

        nguoncService.searchNguonC(trimmed)

          .then(items => (items || []).map(i => ({

            ...i,

            source: 'nguonc',

            source_name: 'NguonC API',

            source_badge: 'NguonC'

          })))

          .catch(() => [])

      );

    }



    // 4. VodPhim API Search

    if (requestedSource === 'all' || requestedSource === 'vodphim') {

      tasks.push(

        vodphimService.searchVodphim(trimmed)

          .then(items => (items || []).map(i => ({

            ...i,

            source: 'vodphim',

            source_name: 'VodPhim API',

            source_badge: 'VodPhim',

            has_song_ngu: Boolean(i.has_song_ngu || String(i.sub || '').trim().toLowerCase() === 'multisub')

          })))

          .catch(() => [])

      );

    }



    const settled = await Promise.all(tasks);

    const combined = settled.flat();



    res.json({ status: true, data: combined });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi tìm kiếm phim đa nguồn' });

  }

});



// --- Watch Party (Xem Chung) Real-Time API ---

// 0. Public Lobby list active rooms
router.get('/party/rooms', (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const rooms = partyService.listPublicRooms();
  res.json({ status: true, data: rooms, total: rooms.length });
});

// 1. Create room
router.post('/party/create', requireAuth, async (req, res) => {
  try {
    const { movieSlug, movieName, moviePoster, episodeSlug, episodeName, roomName, controlMode, passcode } = req.body;
    if (!movieSlug) {
      return res.status(400).json({ status: false, message: 'Thiếu thông tin phim' });
    }
    const hostId = req.user.id;
    const user = {
      id: hostId,
      name: req.user.name || 'Chủ Phòng',
      avatar: req.user.avatar || null
    };
    const room = await partyService.createRoom({
      movieSlug,
      movieName,
      moviePoster,
      episodeSlug,
      episodeName,
      user,
      roomName,
      controlMode,
      passcode
    });
    const hostMember = room.members?.find(m => m.id === room.hostId) || user;
    res.json({ status: true, data: room, user: hostMember });
  } catch (err) {
    res.status([429, 503].includes(err.status) ? err.status : 500).json({ status: false, message: err.message || 'Lỗi tạo phòng xem' });
  }
});

// 2. Get room info
router.get('/party/:code', async (req, res) => {
  const room = await partyService.getRoom(req.params.code);
  if (!room) {
    return res.status(404).json({ status: false, message: 'Không tìm thấy phòng xem chung hoặc phòng đã hết hạn' });
  }
  res.set('Cache-Control', 'private, no-store');
  const isMember = room.members.some(member => member.id === req.user?.id);
  const data = isMember ? partyService.getSafeRoom(room) : {
    code: room.code, name: room.name, movieSlug: room.movieSlug,
    movieName: room.movieName, moviePoster: room.moviePoster,
    episodeSlug: room.episodeSlug, episodeName: room.episodeName,
    hostName: room.hostName, isPrivate: Boolean(room.passcode),
    memberCount: room.members.length
  };
  res.json({ status: true, data });
});

// 3. Join room
router.post('/party/:code/join', requireAuth, async (req, res) => {
  try {
    const user = {
      id: req.user.id,
      name: req.user.name || 'Khán giả CineViet',
      avatar: req.user.avatar || null
    };
    const result = await partyService.joinRoom(req.params.code, user, { passcode: req.body?.passcode });
    res.json({ status: true, data: result.room, user: result.user });
  } catch (err) {
    res.status(err.status === 403 ? 403 : 400).json({ status: false, code: err.code || undefined, message: err.message || 'Không thể tham gia phòng' });
  }
});

// --- Global Community Chat & Highlights ---
let communityHighlightsCache = { time: 0, payload: null };

router.get('/community/chat', (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  res.vary('Cookie');
  res.vary('Authorization');
  res.json({
    status: true,
    canPost: Boolean(req.user?.id),
    onlineCount: Math.max(1, communityChatService.getOnlineCount()),
    activeRoomsCount: partyService.listPublicRooms().length,
    messages: communityChatService.getMessages(req.query.limit ?? 100)
  });
});

router.post('/community/chat', requireAuth, async (req, res) => {
  try {
    let rank = null;
    try {
      const db = await dbService.read();
      const dbUser = (db.users || []).find(u => u.id === req.user.id);
      rank = userRankService.rankForUser(db, dbUser || req.user);
    } catch (_) {}
    const msg = communityChatService.postMessage({ ...req.user, rank }, {
      text: req.body?.text,
      nowWatching: req.body?.nowWatching
    });
    res.json({ status: true, data: msg, onlineCount: Math.max(1, communityChatService.getOnlineCount()) });
  } catch (err) {
    res.status(err.status || 400).json({ status: false, message: err.message || 'Không thể gửi tin nhắn' });
  }
});

router.post('/community/heartbeat', (req, res) => {
  const ua = String(req.get('user-agent') || '');
  const referer = String(req.get('referer') || '');
  const isCrawler = cloaking.isBot(req) || /headlesschrome|playwright|puppeteer|phantomjs|selenium|lighthouse/i.test(ua);
  const isUnauthPersonCrawl = !req.user?.id && /\/(?:dien-vien|dao-dien|nghe-si)(?:[/?]|$)/i.test(referer);
  if (isCrawler || isUnauthPersonCrawl) {
    return res.json({
      status: true,
      onlineCount: Math.max(1, communityChatService.getOnlineCount()),
      activeRoomsCount: partyService.listPublicRooms().length
    });
  }
  const viewerKey = req.user?.id || req.headers['x-viewer-id'] || req.ip || 'guest';
  const result = communityChatService.heartbeat(viewerKey, {
    movieSlug: req.body?.movieSlug,
    movieName: req.body?.movieName
  });
  res.json({
    status: true,
    onlineCount: Math.max(1, result.onlineCount),
    activeRoomsCount: partyService.listPublicRooms().length
  });
});

router.get('/community/highlights', async (req, res) => {
  try {
    const now = Date.now();
    if (communityHighlightsCache.payload && now - communityHighlightsCache.time < 60000) {
      res.set('Cache-Control', 'public, max-age=30');
      return res.json(communityHighlightsCache.payload);
    }

    const [db, home] = await Promise.all([
      dbService.read(),
      kkphimService.getHomeData().catch(() => ({}))
    ]);

    const allMovies = Object.values(home || {})
      .flatMap(arr => Array.isArray(arr) ? arr : [])
      .filter(m => m && m.slug);
    const movieMap = new Map();
    for (const m of allMovies) {
      if (!movieMap.has(m.slug)) movieMap.set(m.slug, m);
    }

    // 1. Top Comments (non-hidden, sorted by likes + replies then recency)
    const activityIndex = userRankService.createActivityIndex(db);
    const visibleComments = (db.comments || []).filter(c => c && !c.hidden && c.content && !c.is_spoil);
    const topRaw = visibleComments
      .slice()
      .sort((a, b) => ((Number(b.likes) || 0) * 3 + (b.replies?.length || 0) * 2) - ((Number(a.likes) || 0) * 3 + (a.replies?.length || 0) * 2) || Date.parse(b.created_at || 0) - Date.parse(a.created_at || 0))
      .slice(0, 8);
    const recentRaw = visibleComments
      .slice()
      .sort((a, b) => Date.parse(b.created_at || 0) - Date.parse(a.created_at || 0))
      .slice(0, 6);

    const movieNameMap = new Map();
    for (const h of [...(db.history || []), ...(db.watchlist || [])]) {
      const slug = h?.movie_slug || h?.slug;
      const name = h?.movie_name || h?.name;
      if (slug && name && !movieNameMap.has(slug)) movieNameMap.set(slug, name);
    }
    const missingCommentSlugs = [...new Set(
      [...topRaw, ...recentRaw]
        .map(c => c.movie_slug)
        .filter(s => s && !movieMap.has(s) && !movieNameMap.has(s))
    )].slice(0, 10);
    if (missingCommentSlugs.length) {
      const details = await Promise.all(
        missingCommentSlugs.map(slug =>
          Promise.race([
            kkphimService.getMovieDetail(slug).catch(() => null),
            new Promise(resolve => setTimeout(() => resolve(null), 2500))
          ])
        )
      );
      details.forEach((detail, idx) => {
        const mv = detail?.movie;
        if (mv?.name) movieMap.set(missingCommentSlugs[idx], mv);
      });
    }

    const resolveCommentMovieName = c => movieMap.get(c.movie_slug)?.name || movieNameMap.get(c.movie_slug) || c.movie_name || c.movie_slug.replace(/-/g, ' ');

    const topComments = topRaw.map(c => {
        const mv = movieMap.get(c.movie_slug);
        const owner = (db.users || []).find(u => u.id === c.user_id);
        return {
          id: c.id,
          movie_slug: c.movie_slug,
          movie_name: resolveCommentMovieName(c),
          movie_poster: mv?.poster_url || mv?.thumb_url || '',
          user_name: c.user_name || 'Khán giả CineViet',
          user_avatar: avatarFor(owner || { avatar: c.user_avatar }),
          user_role: owner?.role === 'admin' ? 'admin' : 'user',
          user_rank: owner ? userRankService.rankForUser(db, owner, activityIndex) : null,
          content: String(c.content || '').slice(0, 140),
          likes: Number(c.likes) || 0,
          repliesCount: Array.isArray(c.replies) ? c.replies.length : 0,
          created_at: c.created_at
        };
      });

    const recentComments = recentRaw.map(c => {
        const owner = (db.users || []).find(u => u.id === c.user_id);
        return {
          id: c.id,
          movie_slug: c.movie_slug,
          movie_name: resolveCommentMovieName(c),
          user_name: c.user_name || 'Khán giả CineViet',
          user_avatar: avatarFor(owner || { avatar: c.user_avatar }),
          user_role: owner?.role === 'admin' ? 'admin' : 'user',
          user_rank: owner ? userRankService.rankForUser(db, owner, activityIndex) : null,
          content: String(c.content || '').slice(0, 120),
          likes: Number(c.likes) || 0,
          created_at: c.created_at
        };
      });

    // 2. Most Favorited (aggregated from db.watchlist, filled from rankings if needed)
    const favCounts = new Map();
    for (const item of db.watchlist || []) {
      if (!item?.movie_slug) continue;
      const existing = favCounts.get(item.movie_slug) || {
        slug: item.movie_slug,
        name: item.movie_name || movieMap.get(item.movie_slug)?.name || item.movie_slug,
        poster_url: item.poster_url || movieMap.get(item.movie_slug)?.poster_url || movieMap.get(item.movie_slug)?.thumb_url || '',
        count: 0
      };
      existing.count += 1;
      favCounts.set(item.movie_slug, existing);
    }
    const mostFavorited = [...favCounts.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    // 3. Top Trending from live rankings / latest
    const topTrending = (Array.isArray(home?.rankings) && home.rankings.length ? home.rankings : allMovies)
      .slice(0, 5)
      .map(m => ({
        slug: m.slug,
        name: m.name,
        origin_name: m.origin_name || '',
        poster_url: m.poster_url || m.thumb_url || '',
        episode_current: m.episode_current || m.quality || 'HD',
        year: m.year || ''
      }));

    // 4. Hot Genres (derived from real catalog categories present in home sections)
    const genreCounts = new Map();
    for (const m of allMovies) {
      for (const cat of m.category || []) {
        if (!cat?.slug || !cat?.name) continue;
        const entry = genreCounts.get(cat.slug) || { slug: cat.slug, name: cat.name, count: 0 };
        entry.count += 1;
        genreCounts.set(cat.slug, entry);
      }
    }
    const hotGenres = [...genreCounts.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    const payload = {
      status: true,
      data: {
        topComments,
        recentComments,
        mostFavorited,
        topTrending,
        hotGenres,
        activeRoomsCount: partyService.listPublicRooms().length,
        onlineCount: Math.max(1, communityChatService.getOnlineCount())
      }
    };
    communityHighlightsCache = { time: now, payload };
    res.set('Cache-Control', 'public, max-age=30');
    res.json(payload);
  } catch (err) {
    res.status(500).json({ status: false, message: 'Không thể tải dữ liệu cộng đồng' });
  }
});



// 4. Leave room

router.post('/party/:code/leave', requireAuth, async (req, res) => {

  try {

    const userId = req.user.id;

    await partyService.leaveRoom(req.params.code, userId);

    res.json({ status: true, message: 'Đã rời phòng' });

  } catch (err) {

    res.status(400).json({ status: false, message: err.message });

  }

});



// 5. Synchronize player action

router.post('/party/:code/sync', requireAuth, async (req, res) => {

  try {

    const userId = req.user.id;

    const { action, currentTime, episodeSlug, episodeName } = req.body;

    const result = await partyService.syncPlayer(req.params.code, userId, { action, currentTime, episodeSlug, episodeName });

    res.json({ status: true, data: result });

  } catch (err) {

    res.status(400).json({ status: false, message: err.message });

  }

});



// 6. Send live party chat

router.post('/party/:code/chat', requireAuth, async (req, res) => {

  try {

    const userId = req.user.id;

    const { content } = req.body;

    const userName = req.user.name || 'Khán giả CineViet';

    const avatar = req.user.avatar || null;

    const message = await partyService.sendChat(req.params.code, userId, { content, userName, avatar });

    res.json({ status: true, data: message });

  } catch (err) {

    res.status(400).json({ status: false, message: err.message });

  }

});



// 7. Send floating emoji reaction

router.post('/party/:code/reaction', requireAuth, async (req, res) => {

  try {

    const userId = req.user.id;

    const { emoji } = req.body;

    const userName = req.user.name || 'Khán giả CineViet';

    const reaction = await partyService.sendReaction(req.params.code, userId, { emoji, userName });

    res.json({ status: true, data: reaction });

  } catch (err) {

    res.status(400).json({ status: false, message: err.message });

  }

});



// 8. Server-Sent Events (SSE) Stream

router.get('/party/:code/stream', requireAuth, async (req, res) => {

  await partyService.registerStream(req.params.code, req.user.id, res, req);

});



// ==========================================

// PERSON (ACTOR & DIRECTOR) ENDPOINTS

// ==========================================

router.get('/person/:name', async (req, res) => {

  try {

    const { name } = req.params;

    const type = req.query.type || 'actor';

    const data = await personService.getPersonDetail(name, type);

    res.set('Cache-Control', 'public, max-age=1800, stale-while-revalidate=86400');

    res.json({ status: true, data });

  } catch (err) {

    res.status(404).json({ status: false, message: 'Không tìm thấy thông tin nhân vật', error: err.message });

  }

});



router.get('/person/avatar/:name', (req, res) => {

  const avatarUrl = personService.getAvatar(req.params.name);

  res.redirect(avatarUrl);

});



// ==========================================

// ANDROID TV QR & CODE AUTHENTICATION

// ==========================================

// 1. TV client requests a new QR login session

router.post('/auth/tv/session', async (req, res) => {

  try {

    const protocol = req.protocol;

    const host = req.get('host');

    const baseUrl = config.PUBLIC_ORIGIN || `${protocol}://${host}`;

    const session = await tvAuthService.createSession(baseUrl);

    res.json({ status: true, data: session });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi khởi tạo phiên TV', error: err.message });

  }

});



// 2. TV client polls status of its QR session

router.get('/auth/tv/status', async (req, res) => {

  try {

    const { token } = req.query;

    if (!token) return res.status(400).json({ status: false, message: 'Thiếu token phiên TV' });

    const result = await tvAuthService.getStatus(token);

    res.json(result);

  } catch (err) {

    res.status(500).json({ status: 'error', message: 'Lỗi kiểm tra trạng thái TV' });

  }

});



// 3. Logged-in Mobile or Web user authorizes the TV session

router.post('/auth/tv/authorize', requireAuth, async (req, res) => {

  try {

    const { token, code } = req.body;

    const identifier = token || code;

    if (!identifier) return res.status(400).json({ status: false, message: 'Vui lòng cung cấp mã QR hoặc mã kích hoạt 6 số' });



    const result = await tvAuthService.authorize(identifier, req.user);

    if (!result.success) {

      return res.status(400).json({ status: false, message: result.message });

    }



    res.json({ status: true, message: result.message, code: result.code });

  } catch (err) {

    res.status(500).json({ status: false, message: 'Lỗi xác thực TV', error: err.message });

  }

});



// --- Tết Đinh Mùi 2027: Lì Xì Đầu Năm (+XP hằng ngày + Gợi ý phim may mắn) ---
const TET_WISHES = [
  'Chúc bạn năm Đinh Mùi 2027 vạn sự hanh thông, cày phim xuyên Tết không lo giật lag!',
  'Khai xuân rộn ràng, chúc bạn một năm bình an, tài lộc đầy nhà và xem phim thật đã!',
  'An khang thịnh vượng — chúc bạn năm mới thăng hạng Huyền Thoại trên CineViet!',
  'Năm mới Đinh Mùi phát tài phát lộc, tối nào cũng có phim hay để chill cùng gia đình!',
  'Chúc bạn sức khỏe dồi dào, niềm vui ngập tràn và bội thu XP đầu năm!'
];
const TET_LIXI_XP_POOL = [10, 10, 15, 15, 20, 25, 30, 50];

function getVietnamDateKey() {
  return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

async function pickLuckyTetMovie() {
  try {
    const data = await kkphimService.getHomeData();
    const buckets = [
      data?.spotlights,
      data?.latest,
      data?.trending,
      data?.phimLe,
      data?.phimBo,
      data?.series,
      data?.single
    ];
    const seen = new Set();
    const pool = [];
    for (const list of buckets) {
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        if (!item || !item.slug || seen.has(item.slug)) continue;
        seen.add(item.slug);
        const rawImg = item.poster_url || item.thumb_url || '';
        const poster = rawImg && /^https?:\/\//i.test(rawImg)
          ? rawImg
          : (rawImg ? `https://phimimg.com/${rawImg.replace(/^\/+/, '')}` : '');
        pool.push({
          slug: item.slug,
          name: item.name || item.slug,
          origin_name: item.origin_name || '',
          poster_url: poster,
          year: item.year || '2027',
          quality: item.quality || 'FHD',
          lang: item.lang || 'Vietsub'
        });
      }
    }
    if (pool.length > 0) {
      return pool[Math.floor(Math.random() * pool.length)];
    }
  } catch (_) {}
  return null;
}

router.get('/tet/lixi/status', async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  res.vary('Cookie');
  res.vary('Authorization');
  const today = getVietnamDateKey();
  if (!req.user) {
    return res.json({ status: true, loggedIn: false, claimedToday: false, today });
  }
  try {
    const db = await dbService.read();
    const dbUser = (db.users || []).find(u => u.id === req.user.id);
    const claimedToday = Boolean(dbUser && dbUser.tet_lixi_last_date === today);
    const lastXp = claimedToday ? Math.max(0, Number(dbUser.tet_lixi_last_xp) || 0) : 0;
    return res.json({
      status: true,
      loggedIn: true,
      claimedToday,
      lastXp,
      today,
      rank: userRankService.rankForUser(db, dbUser || req.user)
    });
  } catch (err) {
    return res.status(500).json({ status: false, message: 'Lỗi kiểm tra lì xì', error: err.message });
  }
});

router.post('/tet/lixi/open', async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  res.vary('Cookie');
  res.vary('Authorization');
  try {
    const today = getVietnamDateKey();
    const wish = TET_WISHES[Math.floor(Math.random() * TET_WISHES.length)];
    const movie = await pickLuckyTetMovie();

    if (!req.user) {
      return res.json({
        status: true,
        loggedIn: false,
        alreadyClaimed: false,
        xpGained: 0,
        today,
        wish,
        movie
      });
    }

    const rolledXp = TET_LIXI_XP_POOL[Math.floor(Math.random() * TET_LIXI_XP_POOL.length)];
    const claim = await dbService.claimTetLixi(req.user.id, today, rolledXp);
    if (!claim.ok) {
      return res.status(404).json({ status: false, message: claim.error || 'Không thể mở lì xì' });
    }

    const db = await dbService.read();
    const dbUser = (db.users || []).find(u => u.id === req.user.id);
    const rank = userRankService.rankForUser(db, dbUser || req.user);

    return res.json({
      status: true,
      loggedIn: true,
      alreadyClaimed: claim.alreadyClaimed,
      xpGained: claim.xpGained,
      today,
      rank,
      wish,
      movie
    });
  } catch (err) {
    return res.status(500).json({ status: false, message: 'Lỗi mở lì xì', error: err.message });
  }
});

module.exports = router;







