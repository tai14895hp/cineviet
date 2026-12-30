'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {optimize,report} = require('../src/services/seoStudio');
const plan = require('../src/services/programmaticService');
const seo = require('../src/services/seoService');

test('SEO Studio preserves slugs, handles collisions and supports rollback',()=>{
  const movie={url_slug:'demo',h1:'Demo',title:'Phim Giống '+ 'a'.repeat(32)+' — Top Phim Cùng Thể Loại | CineViet',
    kind:'similar',meta_description:'Tổng hợp phim giống Demo cùng thể loại phiêu lưu. Gợi ý '+ 'x'.repeat(110)};
  const entry={...movie};
  optimize([entry],false);
  assert.deepEqual(entry,movie);
  optimize([entry]);
  assert.equal(entry.meta_description,'Tổng hợp phim giống Demo cùng thể loại phiêu lưu.');
  assert.ok(entry.title.length<=60);
  assert.equal(entry.url_slug,movie.url_slug);
  const pair=[{...movie},{...movie,url_slug:'demo2'}];
  optimize(pair);
  assert.deepEqual(pair[0],movie);
});

test('SEO Studio serves the optimized plan to SSR without cumulative edits',()=>{
  const {rows}=report(plan,require('node:path').resolve(__dirname,'../public'));
  assert.ok(rows.length>0);
  const edited=rows.filter(r=>Object.keys(r.before).length);
  assert.ok(edited.length);
  for (const row of edited) {
    const entry=plan.get(row.slug);
    assert.equal(entry.title,row.title);
    const metadata=seo.metadata({path:'/'+row.slug},null,'https://cineviet.live',entry);
    if(row.before.meta_description) {
      assert.ok(row.meta_description.endsWith('.'));
      assert.equal(metadata.description,seo.normalizeDescription(row.meta_description));
      assert.ok(!metadata.description.endsWith('…'));
    }
    if(row.before.title) assert.equal(metadata.title,seo.normalizeTitle(row.title));
  }
  assert.deepEqual(report(plan,require('node:path').resolve(__dirname,'../public')).rows,rows);
});
