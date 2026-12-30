'use strict';
const fs = require('node:fs');
const path = require('node:path');

function shorten(title, kind) {
  if (title.length <= 60) return title;
  const rules = {
    similar: [/ — Top Phim Cùng Thể Loại(?= \| CineViet$)/, / \| CineViet$/],
    episodes: [/ Vietsub(?= \| CineViet$)/, / \| CineViet$/],
    vietsub: [/ Full HD(?= \| CineViet$)/, /^Xem /, / \| CineViet$/]
  };
  for (const pattern of rules[kind] || []) {
    title = title.replace(pattern, '');
    if (title.length <= 60) break;
  }
  return title;
}

function repair(text, kind) {
  if (text.length < 155 || (text.length === 155 && /[.!?…]$/u.test(text))) return text;
  const boundary = {vietsub: /(?<=tại CineViet\.) /, episodes: /\. (?=Xem phim )/, similar: /\. (?=Gợi ý )/}[kind];
  if (!boundary) return text;
  const index = text.search(boundary);
  if (index < 45 || index >= 155) return text;
  return text.slice(0, index) + (kind === 'vietsub' ? '' : '.');
}

const key = s => s.trim().normalize('NFC').toLowerCase();
function counts(values) {
  const map = new Map();
  for (const value of values) map.set(key(value), (map.get(key(value)) || 0) + 1);
  return map;
}

// Mutate only in-memory entries shared by the route and internal link indexes.
function optimize(entries, enabled = true) {
  const rows = entries.map(e => ({slug:e.url_slug, kind:e.kind, h1:e.h1,
    title:e.title, meta_description:e.meta_description, before:{}, issues:[]}));
  for (const [field, fn] of Object.entries({title:shorten, meta_description:repair, h1:v=>v})) {
    const original = counts(rows.map(r=>r[field]));
    const proposed = rows.map(r=>fn(r[field], r.kind));
    const frequency = counts(proposed);
    rows.forEach((row,i)=>{
      const next = proposed[i];
      if (enabled && next && next !== row[field] && !original.has(key(next)) && frequency.get(key(next)) === 1) {
        row.before[field] = row[field];
        entries[i][field] = row[field] = next;
      }
      const label = {title:'Tiêu đề',h1:'H1',meta_description:'Mô tả'}[field];
      if (!row[field]) row.issues.push(label+' trống');
      else if (original.get(key(row[field])) > 1) row.issues.push(label+' trùng');
    });
  }
  for (const r of rows) {
    if (r.title.length > 60) r.issues.push('Tiêu đề dài');
    if (r.meta_description.length > 155) r.issues.push('Mô tả dài');
    if (r.meta_description.length >= 155 && !/[.!?…]$/u.test(r.meta_description)) r.issues.push('Kiểm tra cuối câu');
  }
  return {enabled, rows, loadedAt:new Date().toISOString()};
}

function report(service, directory) {
  service.load();
  if (!service.studio) throw new Error('SEO plan unavailable');
  const xml = fs.readFileSync(path.join(directory,'sitemap-programmatic.xml'),'utf8');
  const urls = new Map();
  for (const [,url] of xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)) {
    urls.set(url, (urls.get(url) || 0) + 1);
  }
  if (!urls.size) throw new Error('Invalid sitemap');
  const rows = service.studio.rows.map(r=>{
    const url = 'https://cineviet.live/'+r.slug;
    const count = urls.get(url);
    urls.delete(url);
    return count===1 ? r : {...r, issues:[...r.issues,count?'Trùng trong sitemap':'Thiếu trong sitemap']};
  });
  for (const url of urls.keys()) rows.push({slug:url,kind:'sitemap',title:'',h1:'',meta_description:'',before:{},issues:['Ngoài kế hoạch']});
  return {...service.studio, rows};
}
module.exports = {optimize, report};
