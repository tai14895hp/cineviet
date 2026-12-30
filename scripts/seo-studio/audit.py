"""Offline audit of CineViet's programmatic SEO plan and published sitemap."""
import argparse
import csv
import json
import re
import webbrowser
from collections import Counter
from datetime import datetime
from pathlib import Path
from urllib.parse import urlsplit
from xml.etree import ElementTree as ET

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = ROOT / "scratch" / "seo-studio"
BASE = "https://cineviet.live/"
FIELDS = "kind url_slug title h1 meta_description source".split()


def read_csv(path):
    with path.open(encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        if not set(FIELDS).issubset(reader.fieldnames or []):
            raise ValueError("Thiếu cột trong kế hoạch SEO")
        return list(reader)


def performance(path):
    if not path:
        return {}
    stats = {}
    with path.open(encoding="utf-8-sig", newline="") as f:
        reader = csv.reader(f)
        header = next(reader, [])
        if len(header) < 5 or header[0].strip().lower() not in (
                "top pages", "pages", "page", "trang", "trang hàng đầu", "các trang hàng đầu", "url"):
            raise ValueError("Chọn Pages.csv từ Search Console (URL, Clicks, Impressions, CTR, Position)")
        for n, row in enumerate(reader, 2):
            if not row:
                continue
            url = urlsplit(row[0].strip())
            if url.hostname != 'cineviet.live' or url.query or url.scheme != 'https':
                continue
            slug = url.path.strip('/')
            if slug in stats:
                raise ValueError(f"URL trùng trong Pages.csv dòng {n}")
            clicks, views = int(row[1]), int(row[2])
            position = float(row[4].replace(',', '.'))
            if not 0 <= clicks <= views or not 0 < position < 1e7:
                raise ValueError(f"Số liệu không hợp lệ dòng {n}")
            stats[slug] = [clicks, views, position]
    return stats


def suggestion(row):
    desc = row['meta_description'].strip()
    if len(desc) < 155 or desc.endswith(('.', '!', '?', '…')):
        return ''
    # Keep only text from the plan. Prefer the first complete sentence.
    head, sep, _ = desc.partition('CineViet.')
    if sep and len(head) >= 45:
        return head + sep
    first = re.split(r'\. (?=Xem phim |Gợi ý )', desc)[0]
    if first != desc and len(first) >= 45:
        return first + '.'
    h1 = row['h1'].strip()
    return h1 + ' tại CineViet.' if 20 <= len(h1) <= 140 else ''


def audit(plan, locations, stats):
    counts = {k: Counter(r[k].strip().casefold() for r in plan) for k in
              ('url_slug', 'title', 'h1', 'meta_description')}
    sitemap = Counter(locations)
    result, draft = [], []
    candidates = [suggestion(r) for r in plan]
    proposed = Counter(x.casefold() for x in candidates if x)
    for r, fix in zip(plan, candidates):
        slug = r['url_slug']
        url = BASE + slug
        issues = []
        for field, label in zip(counts, ('Slug', 'Title', 'H1', 'Mô tả')):
            value = r[field].strip().casefold()
            if not value:
                issues.append(label + ' trống')
            elif counts[field][value] > 1:
                issues.append(label + ' trùng')
        if not re.fullmatch('[a-z0-9-]+', slug):
            issues.append('Kiểm tra slug')
        if not r['source'].strip():
            issues.append('Thiếu nguồn')
        if not sitemap[url]:
            issues.append('Thiếu trong sitemap')
        if sitemap[url] > 1:
            issues.append('Trùng trong sitemap')
        urgent = bool(issues)

        if fix:
            issues.append('Có dấu hiệu cắt câu')
            if proposed[fix.casefold()] > 1 or counts['meta_description'][fix.casefold()]:
                issues.append('Cần viết riêng')
                fix = ''
        if len(r['title']) > 65:
            issues.append('Title dài')
        if len(r['meta_description']) > 165:
            issues.append('Mô tả dài')
        metrics = stats.get(slug)
        if metrics:
            clicks, views, pos = metrics
            if views >= 100 and pos <= 15 and clicks / views < .03:
                issues.append('CTR thấp')
        rank = 3 if urgent else 2 if 'Có dấu hiệu cắt câu' in issues or 'CTR thấp' in issues else int(bool(issues))
        result.append([url, r['kind'], r['title'], r['h1'], r['meta_description'],
                       fix, issues, rank, metrics])
        draft.append(dict(r, meta_description=fix or r['meta_description']))
    for url in sitemap.keys() - {BASE + r['url_slug'] for r in plan}:
        result.append([url, 'sitemap', '', '', '', '', ['Ngoài kế hoạch'], 3, None])
    result.sort(key=lambda a: (-a[7], -(a[8] or [0, 0])[1], a[0]))
    return result, draft


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--gsc', type=Path)
    parser.add_argument('--open', action='store_true')
    args = parser.parse_args()
    plan = read_csv(ROOT / 'cineviet-programmatic-plan.csv')
    xml = ET.parse(ROOT / 'public/sitemap-programmatic.xml')
    urls = [(el.text or '').strip() for el in xml.findall('./{*}url/{*}loc')]
    if not urls or not plan:
        raise ValueError("Sitemap hoặc kế hoạch rỗng")
    rows, draft = audit(plan, urls, performance(args.gsc))
    OUT.mkdir(parents=True, exist_ok=True)
    now = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    history = OUT / 'history.json'
    last = json.loads(history.read_text(encoding='utf8')) if history.exists() else []
    last = last[-29:] + [[now, len(plan), sum(bool(r[5]) for r in rows), sum(r[7] == 3 for r in rows)]]
    with (OUT / 'plan-review.csv').open('w', newline='', encoding='utf-8-sig') as f:
        writer = csv.DictWriter(f, fieldnames=FIELDS)
        writer.writeheader()
        writer.writerows(draft)
    data = json.dumps(dict(rows=rows, history=last, urls=len(urls), gsc=bool(args.gsc)),
                      ensure_ascii=False, allow_nan=False).replace('<', r'\u003c')
    report = OUT / 'index.html'
    report.write_text((HERE / 'report.html').read_text(encoding='utf-8-sig').replace(
        '/*DATA*/', data), encoding='utf8')
    history.write_text(json.dumps(last), encoding='utf8')
    print(report)
    print('Plan / sitemap / drafts / critical / GSC matches:', len(plan), len(urls),
          last[-1][2], last[-1][3], sum(bool(r[8]) for r in rows))
    if args.open:
        webbrowser.open(report.as_uri())


if __name__ == '__main__':
    main()

