import tempfile
import unittest
from pathlib import Path

from audit import BASE, ROOT, OUT, read_csv, performance, audit


class AuditTest(unittest.TestCase):
    def test_gsc(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'Pages.csv'
            path.write_text('Top pages,Clicks,Impressions,CTR,Position\n'
                            + BASE + 'abc,1,220,0.45%,6.9\n', encoding='utf-8-sig')
            stats = performance(path)
            self.assertEqual(stats, {'abc': [1, 220, 6.9]})
            row = dict(url_slug='abc', title='abc', h1='abc', meta_description='abc.',
                       source='abc', kind='vietsub')
            rows, _ = audit([row], [BASE+'abc', BASE+'missing'], stats)
            self.assertIn('CTR thấp', rows[1][6])
            self.assertIn('Ngoài kế hoạch', rows[0][6])
            self.assertIn('Thiếu trong sitemap', audit([row], [], {})[0][0][6])

    def test_draft(self):
        original = read_csv(ROOT / 'cineviet-programmatic-plan.csv')
        draft = read_csv(OUT / 'plan-review.csv')
        self.assertEqual(len(original), len(draft))
        all_descriptions = [r['meta_description'].strip().casefold() for r in draft]
        for old, new in zip(original, draft):
            if old != new:
                desc = new['meta_description']
                self.assertTrue(desc.endswith('.'))
                self.assertEqual(all_descriptions.count(desc.strip().casefold()), 1)
                self.assertEqual(dict(old, meta_description=desc), new)


if __name__ == '__main__':
    unittest.main()
