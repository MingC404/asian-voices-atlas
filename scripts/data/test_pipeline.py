"""Offline stdlib checks: no network or remote DB."""
import csv,importlib.util,json,pathlib,unittest
ROOT=pathlib.Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('archive',ROOT/'scripts/data/prepare_archive.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
class DataTests(unittest.TestCase):
    def test_idempotent_id_and_sql_escaping(self):
        self.assertEqual(module.uid('incidents','same'),module.uid('incidents','same'))
        self.assertNotEqual(module.uid('incidents','same'),module.uid('events','same'))
        self.assertEqual(module.lit("O'Brien"),"'O''Brien'")
    def test_all_drafts_and_no_fake_online_coordinates(self):
        for table in ['incidents','events']:
            rows=json.loads((ROOT/f'data/curated/{table}_review_drafts.json').read_text(encoding='utf-8'))
            self.assertEqual(len({r['id'] for r in rows}),len(rows))
            for row in rows:
                self.assertEqual(row['publication_status'],'draft')
                self.assertEqual(len(row['source_urls']),len(row['source_names']))
                if row.get('format')=='Online':self.assertIsNone(row['longitude']);self.assertIsNone(row['latitude'])
    def test_unsafe_candidate_and_source_rejected(self):
        with self.assertRaises(ValueError):module.safe_url('javascript:alert(1)')
        row=json.loads((ROOT/'data/staging/events_candidates.json').read_text(encoding='utf-8'))[0]
        bad={**row,'coordinates':[0,0]}
        with self.assertRaises(ValueError):module.validate(bad,'events')
    def test_statistics_are_separate_and_deduplicated(self):
        report=json.loads((ROOT/'data/statistics/nyc_quality_report.json').read_text(encoding='utf-8'))
        self.assertLessEqual(report['distinct_complaints'],report['raw_rows'])
        with (ROOT/'data/statistics/nyc_anti_asian_annual.csv').open(encoding='utf-8') as file:rows=list(csv.DictReader(file))
        self.assertEqual(sum(int(r['anti_asian_distinct_complaints']) for r in rows),report['anti_asian_distinct_complaints'])
        self.assertNotIn('latitude',report['fields']);self.assertNotIn('longitude',report['fields'])
if __name__=='__main__':unittest.main()
