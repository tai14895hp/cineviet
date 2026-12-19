const fs = require('fs').promises;
const path = require('path');
const config = require('../config');
const templateService = require('./templateService');
const banners = require('./bannerService');
const { prepareHome } = require('./featuredArtwork');

let cachedPage = null;

function serializeData(data) {
  // Prevent data from closing the script element or introducing HTML.
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

function addHomeData(html, data) {
  const first = data.spotlights?.[0];
  const desktopImage = first?.hero_backdrop_url || first?.thumb_url || first?.poster_url;
  const mobileImage = first?.hero_mobile_custom ? first.banner_mobile : (first?.hero_poster_url || first?.poster_url || desktopImage);
  let hints = '';
  if (!html.includes('href="https://phimimg.com"')) {
    hints += '<link rel="preconnect" href="https://phimimg.com" crossorigin>';
  }
  if (!html.includes('href="https://image.tmdb.org"')) {
    hints += '<link rel="preconnect" href="https://image.tmdb.org" crossorigin>';
  }
  const escape = value => String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  if (desktopImage && /^https?:\/\//.test(desktopImage)) {
    const responsive = first?.hero_backdrop_srcset ? ` imagesrcset="${escape(first.hero_backdrop_srcset)}" imagesizes="100vw"` : '';
    const media = (mobileImage && mobileImage !== desktopImage) ? ' media="(min-width: 768px)"' : '';
    hints += `<link rel="preload" as="image" href="${escape(desktopImage)}"${responsive}${media} fetchpriority="high">`;
  }
  if (mobileImage && mobileImage !== desktopImage && /^https?:\/\//.test(mobileImage)) {
    const mobileSrcset = first?.hero_mobile_custom ? (first?.hero_mobile_srcset || '') : (first?.hero_poster_srcset || '');
    const responsive = mobileSrcset ? ` imagesrcset="${escape(mobileSrcset)}" imagesizes="(max-width: 450px) 388px, 420px"` : '';
    hints += `<link rel="preload" as="image" href="${escape(mobileImage)}"${responsive} media="(max-width: 767px) and (orientation: portrait)" fetchpriority="high">`;
  }
  return html.replace('</head>', `${hints}</head>`)
    .replace('</body>', `<script id="home-data" type="application/json">${serializeData(data)}</script></body>`);
}

async function renderHomePage(data, settings = { featured_slugs: (data.spotlights || []).map(item => item.slug) }) {
  const file = path.join(config.PUBLIC_DIR, 'index.html');
  const stat = await fs.stat(file);
  const display = await prepareHome(data, settings);
  const heroKey = JSON.stringify(display.spotlights);
  if (!(cachedPage?.data === data && cachedPage.modified === stat.mtimeMs && cachedPage.heroKey === heroKey)) {
    const raw = await fs.readFile(file, 'utf8');
    const escape = value => String(value || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const safe = { ...display, spotlights: display.spotlights.map(item => ({ ...item, name: escape(item.banner_title || item.name), content: escape(item.banner_description || item.content) })) };
    let html = addHomeData(templateService.renderHome(raw, safe), display);
    if (!display.hero_enabled) html = html.replace('id="home-hero"', 'id="home-hero" hidden');
    cachedPage = { data, modified: stat.mtimeMs, heroKey, html };
  }
  return banners.decorate(cachedPage.html, settings);
}

module.exports = { renderHomePage, addHomeData, serializeData };
