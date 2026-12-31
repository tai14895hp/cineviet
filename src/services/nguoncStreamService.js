'use strict';

// CineViet - NguonC (streamc.xyz) stream resolver.
//
// NguonC only hands out an embed URL on streamc.xyz. That host sits behind a
// Cloudflare WAF rule that blocks HTTP/1.1 clients and many residential IPs,
// so the browser iframe dies with a Cloudflare "Attention Required" 403.
// The VPS egress works over HTTP/2, so we resolve the obfuscated bootstrap
// token server-side, decrypt the playlist, and proxy the TS segments through
// this origin. The player then uses the regular HLS path.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const FRAME_REFERRER = 'https://cineviet.live/';
const FRAME_ORIGINS = ['https://cineviet.live'];
const EMBED_HOST_RE = /^embed\d*\.streamc\.xyz$/i;
const HASH_RE = /^[a-f0-9]{32}$/i;
const PLAYLIST_TTL_MS = 30 * 60 * 1000;
const PLAYLIST_MAX_BYTES = 8 * 1024 * 1024;
const SEGMENT_MAX_BYTES = 60 * 1024 * 1024;
const MAX_PLAYLIST_CACHE = 200;
const SEGMENT_ENDPOINT = '/api/stream/nguonc/seg';

function decryptBootstrapEnvelope(envelope, embedUrl) {
  if (!envelope || envelope.format !== 'aesgcm-v1' || typeof envelope.iv !== 'string' || typeof envelope.data !== 'string') {
    throw new Error('bad_bootstrap_envelope');
  }
  if (!/^[a-f0-9]{24}$/i.test(envelope.iv) || envelope.data.length > 180000) {
    throw new Error('bad_bootstrap_envelope');
  }
  const aad = Buffer.from(`stream-bootstrap-v1\n${embedUrl}`, 'utf8');
  const key = crypto.createHash('sha256').update(aad).digest();
  const combined = Buffer.from(envelope.data, 'base64');
  if (combined.length <= 16) throw new Error('bad_bootstrap_envelope');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(envelope.iv, 'hex'));
  decipher.setAAD(aad);
  decipher.setAuthTag(combined.subarray(combined.length - 16));
  const plain = Buffer.concat([
    decipher.update(combined.subarray(0, combined.length - 16)),
    decipher.final()
  ]).toString('utf8');
  return JSON.parse(plain);
}

function decryptPlaylistEnvelope(text, videoHash) {
  const lines = String(text || '').trim().split(/\r?\n/);
  const ivMatch = /^#ENC-AESGCM;iv=([a-f0-9]{24})$/i.exec(lines[1] || '');
  if (lines.length !== 4 || lines[0] !== '#EXTM3U' || !ivMatch || !/^#EXT-X-B65:/.test(lines[2] || '')) {
    throw new Error('bad_playlist_envelope');
  }
  const combined = Buffer.from(lines[3], 'base64');
  if (combined.length <= 16) throw new Error('bad_playlist_envelope');
  const key = crypto.createHmac('sha256', Buffer.from('stream-derive-v1', 'utf8'))
    .update(Buffer.from(String(videoHash), 'utf8'))
    .digest();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivMatch[1], 'hex'));
  decipher.setAuthTag(combined.subarray(combined.length - 16));
  const m3u8 = Buffer.concat([
    decipher.update(combined.subarray(0, combined.length - 16)),
    decipher.final()
  ]).toString('utf8');
  if (!/^#EXTM3U(?:\r?\n|$)/.test(m3u8)) throw new Error('bad_decrypted_playlist');
  return m3u8;
}

class NguonCStreamService {
  constructor() {
    this.cacheDir = path.join(__dirname, '../../data/stream_cache');
    this.playlistCache = new Map();
    this.activeResolves = new Map();
    this.segmentInFlight = new Map();
    this.allowedSegmentHosts = new Set();
    try {
      fs.mkdirSync(this.cacheDir, { recursive: true });
    } catch (_) {}
  }

  parseEmbedUrl(raw) {
    let parsed;
    try {
      parsed = new URL(String(raw || '').trim());
    } catch (_) {
      throw new Error('invalid_embed_url');
    }
    if (parsed.protocol !== 'https:' || !EMBED_HOST_RE.test(parsed.hostname) || parsed.pathname !== '/embed.php') {
      throw new Error('invalid_embed_url');
    }
    const hash = parsed.searchParams.get('hash') || '';
    if (!HASH_RE.test(hash)) throw new Error('invalid_embed_url');
    parsed.hash = '';
    return { url: parsed.href, hash, origin: parsed.origin };
  }

  async curlBuffer(args, maxBuffer = PLAYLIST_MAX_BYTES) {
    try {
      const { stdout } = await execFileAsync('curl', args, {
        maxBuffer,
        encoding: 'buffer',
        windowsHide: true,
        timeout: 30000
      });
      return stdout;
    } catch (err) {
      const detail = err && err.stderr ? Buffer.from(err.stderr).toString('utf8').slice(0, 200) : (err && err.message) || 'curl failed';
      throw new Error(`curl_failed: ${detail}`);
    }
  }

  async resolveFromStreamC(url, hash, origin) {
    const postHeaders = {
      'User-Agent': USER_AGENT,
      'Referer': FRAME_REFERRER,
      'Origin': origin,
      'Content-Type': 'application/json'
    };

    const bootstrapRes = await fetch(url, {
      method: 'POST',
      headers: postHeaders,
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        action: 'bootstrap',
        referrer: FRAME_REFERRER,
        frame_origins: FRAME_ORIGINS,
        request_grant: true,
        playlist_format: 'aesgcm-v2',
        pretty_url: true,
        path_chunks: true,
        bootstrap_format: 'aesgcm-v1'
      })
    });
    if (!bootstrapRes.ok) throw new Error(`bootstrap_http_${bootstrapRes.status}`);
    const bootstrapPayload = await bootstrapRes.json();
    const boot = bootstrapPayload && bootstrapPayload.format === 'aesgcm-v1'
      ? decryptBootstrapEnvelope(bootstrapPayload, url)
      : bootstrapPayload;
    if (!boot || boot.video !== hash || boot.api !== url || typeof boot.bootstrap !== 'string' || !boot.bootstrap) {
      throw new Error('bad_bootstrap');
    }

    const issueRes = await fetch(url, {
      method: 'POST',
      headers: postHeaders,
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        action: 'issue',
        bootstrap: boot.bootstrap,
        playlist_format: 'aesgcm-v2',
        pretty_url: true,
        path_chunks: true,
        frame_origins: FRAME_ORIGINS
      })
    });
    if (!issueRes.ok) throw new Error(`issue_http_${issueRes.status}`);
    const issue = await issueRes.json();
    if (!issue || typeof issue.playlist !== 'string' || !issue.s02d ||
        typeof issue.s02d.proof !== 'string' || typeof issue.s02d.ticket !== 'string') {
      throw new Error('bad_issue_response');
    }
    let playlistUrl;
    try {
      playlistUrl = new URL(issue.playlist);
    } catch (_) {
      throw new Error('bad_playlist_url');
    }
    if (playlistUrl.protocol !== 'https:' || playlistUrl.origin !== origin) {
      throw new Error('bad_playlist_url');
    }

    // HTTP/2 is required: the streamc edge rejects HTTP/1.1 with a 403 WAF page.
    const playlistRaw = await this.curlBuffer([
      '-sS', '--http2', '-m', '20',
      '-A', USER_AGENT,
      '-e', url,
      '-H', `X-Stream-Proof: ${issue.s02d.proof}`,
      '-H', `X-Stream-Ticket: ${issue.s02d.ticket}`,
      '--url', playlistUrl.href
    ]);
    let playlistText = playlistRaw.toString('utf8');
    if (!/^#EXTM3U/.test(playlistText.trim())) {
      throw new Error(`playlist_blocked_or_bad (${playlistText.slice(0, 60).replace(/\s+/g, ' ')})`);
    }
    if (/^#EXTM3U\r?\n#ENC-AESGCM/i.test(playlistText.trim())) {
      playlistText = decryptPlaylistEnvelope(playlistText, boot.video);
    }
    if (!/^#EXTM3U(?:\r?\n|$)/.test(playlistText)) throw new Error('bad_playlist');

    const playlistBase = playlistUrl.href;
    const hosts = new Set();
    const lines = playlistText.split(/\r?\n/);
    const rewritten = [];
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) {
        rewritten.push('');
        continue;
      }
      if (trimmed.startsWith('#')) {
        if (trimmed.includes('URI="')) {
          rewritten.push(trimmed.replace(/URI="([^"]+)"/g, (match, uri) => {
            try {
              const abs = new URL(uri, playlistBase);
              if (abs.protocol !== 'https:') return match;
              hosts.add(abs.hostname.toLowerCase());
              return `URI="${SEGMENT_ENDPOINT}?url=${encodeURIComponent(abs.href)}"`;
            } catch (_) {
              return match;
            }
          }));
        } else {
          rewritten.push(line);
        }
        continue;
      }
      try {
        const abs = new URL(trimmed, playlistBase);
        if (abs.protocol !== 'https:') {
          rewritten.push(line);
          continue;
        }
        hosts.add(abs.hostname.toLowerCase());
        rewritten.push(`${SEGMENT_ENDPOINT}?url=${encodeURIComponent(abs.href)}`);
      } catch (_) {
        rewritten.push(line);
      }
    }
    for (const host of hosts) this.allowedSegmentHosts.add(host);

    return { text: rewritten.join('\n'), hosts };
  }

  async getPlaylist(rawEmbedUrl) {
    const { url, hash, origin } = this.parseEmbedUrl(rawEmbedUrl);
    const now = Date.now();
    const cached = this.playlistCache.get(url);
    if (cached && cached.expiresAt > now) {
      return { text: cached.text, cached: true };
    }
    if (this.activeResolves.has(url)) {
      const result = await this.activeResolves.get(url);
      return { text: result.text, cached: true };
    }
    const promise = this.resolveFromStreamC(url, hash, origin).then(result => {
      this.playlistCache.set(url, {
        text: result.text,
        expiresAt: Date.now() + PLAYLIST_TTL_MS
      });
      if (this.playlistCache.size > MAX_PLAYLIST_CACHE) {
        const oldestKey = this.playlistCache.keys().next().value;
        this.playlistCache.delete(oldestKey);
      }
      return result;
    }).finally(() => {
      this.activeResolves.delete(url);
    });
    this.activeResolves.set(url, promise);
    const result = await promise;
    return { text: result.text, cached: false };
  }

  async fetchSegmentToFile(targetUrl, cacheFile) {
    const tmpFile = `${cacheFile}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    try {
      const stdout = await this.curlBuffer([
        '-sS', '--http2', '-m', '25',
        '-A', USER_AGENT,
        '-e', 'https://embed15.streamc.xyz/',
        '-H', 'Accept: */*',
        '-o', tmpFile,
        '-w', '%{http_code}|%{content_type}',
        '--url', targetUrl
      ], 64 * 1024);
      const meta = stdout.toString('utf8').trim();
      const [codeText, ...ctParts] = meta.split('|');
      const statusCode = parseInt(codeText, 10);
      if (statusCode !== 200 && statusCode !== 206) {
        throw new Error(`segment_http_${statusCode || 'unknown'}`);
      }
      const stat = fs.statSync(tmpFile);
      if (!stat.size || stat.size > SEGMENT_MAX_BYTES) {
        throw new Error('segment_size_invalid');
      }
      fs.renameSync(tmpFile, cacheFile);
      return { contentType: ctParts.join('|') || 'video/mp2t', size: stat.size };
    } catch (err) {
      try { fs.unlinkSync(tmpFile); } catch (_) {}
      throw err;
    }
  }

  sendCachedFile(req, res, cacheFile, cacheStatus) {
    const stat = fs.statSync(cacheFile);
    res.set('Content-Type', 'video/mp2t');
    res.set('Accept-Ranges', 'bytes');
    res.set('Cache-Control', 'public, max-age=86400, immutable');
    res.set('X-CineViet-Cache', cacheStatus);
    const range = req.headers.range;
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
      if (match) {
        let start = match[1] ? parseInt(match[1], 10) : 0;
        let end = match[2] ? parseInt(match[2], 10) : stat.size - 1;
        if (!match[1] && match[2]) {
          const suffix = parseInt(match[2], 10);
          start = Math.max(0, stat.size - suffix);
          end = stat.size - 1;
        }
        if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= stat.size) {
          res.set('Content-Range', `bytes */${stat.size}`);
          return res.status(416).end();
        }
        end = Math.min(end, stat.size - 1);
        res.status(206);
        res.set('Content-Range', `bytes ${start}-${end}/${stat.size}`);
        res.set('Content-Length', String(end - start + 1));
        return fs.createReadStream(cacheFile, { start, end }).pipe(res);
      }
    }
    res.set('Content-Length', String(stat.size));
    return fs.createReadStream(cacheFile).pipe(res);
  }

  async handleSegmentRequest(req, res, rawTarget) {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges');
    let target;
    try {
      target = new URL(String(rawTarget || '').trim());
    } catch (_) {
      return res.status(400).type('text/plain').send('Invalid segment url');
    }
    if (target.protocol !== 'https:' || !this.allowedSegmentHosts.has(target.hostname.toLowerCase())) {
      return res.status(403).type('text/plain').send('Segment host not allowed');
    }
    const targetUrl = target.href;
    const key = crypto.createHash('sha256').update(targetUrl).digest('hex');
    const cacheFile = path.join(this.cacheDir, `nguonc-${key}.bin`);

    if (fs.existsSync(cacheFile)) {
      try {
        return this.sendCachedFile(req, res, cacheFile, 'HIT');
      } catch (_) {}
    }

    if (!this.segmentInFlight.has(targetUrl)) {
      const job = this.fetchSegmentToFile(targetUrl, cacheFile).finally(() => {
        this.segmentInFlight.delete(targetUrl);
      });
      this.segmentInFlight.set(targetUrl, job);
    }
    try {
      await this.segmentInFlight.get(targetUrl);
    } catch (err) {
      if (!res.headersSent) {
        res.status(502).type('text/plain').send(`Segment upstream error: ${err.message}`);
      }
      return;
    }
    if (!fs.existsSync(cacheFile)) {
      if (!res.headersSent) res.status(502).type('text/plain').send('Segment missing after fetch');
      return;
    }
    try {
      this.sendCachedFile(req, res, cacheFile, 'MISS');
    } catch (err) {
      if (!res.headersSent) res.status(502).type('text/plain').send('Segment read error');
    }
  }
}

module.exports = new NguonCStreamService();
module.exports._private = { decryptBootstrapEnvelope, decryptPlaylistEnvelope };
