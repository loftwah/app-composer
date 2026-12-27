from relative import compare
import unittest


class Relative(unittest.TestCase):
    def setUp(self):
        self.sample = dict(handle='fixture', source='synthetic', start='2026-01-01', end='2026-01-03',
                           followers=2000, n=5, median=100, mean=200)

    def test_no_invented_posts(self):
        report = compare(self.sample)
        self.assertEqual(report['medianPerThousand'], 50)
        self.assertEqual(report['meanOverMedian'], 2)
        self.assertEqual(report['examples'], {})
        self.sample.update(n=0, median=None, mean=None)
        self.assertIsNone(compare(self.sample)['medianPerThousand'])

    def test_examples(self):
        rows = [dict(id=str(i), impressions=n, ageDays=10 if i else 2, day='2026-01-01')
                for i,n in enumerate([999,4,96,150,300])]
        self.sample.update(posts=rows)
        report = compare(self.sample)
        self.assertEqual(report['examples']['high']['relative'], 3)
        self.assertEqual(report['examples']['nearestInterior']['impressions'], 96)
        rows[-1]['id'] = rows[0]['id']
        with self.assertRaises(ValueError):
            compare(self.sample)

    def test_no_denominator(self):
        self.sample.update(followers=0)
        with self.assertRaises(ValueError):
            compare(self.sample)


if __name__ == '__main__':
    unittest.main()
