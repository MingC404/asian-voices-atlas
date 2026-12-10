import copy,json,pathlib,unittest
from memory_incremental import prepare,ROOT,stable_id
class MemoryQualityTests(unittest.TestCase):
    def setUp(self):self.items=json.loads((ROOT/'data/curated/phase5_memory_updates.json').read_text(encoding='utf-8'))
    def test_verified_defaults_published_and_stable(self):
        accepted,errors=prepare(self.items);self.assertEqual(len(accepted),3);self.assertEqual(errors,[])
        self.assertTrue(all(r['payload']['publication_status']=='published' and r['payload']['id']==stable_id(r['slug']) for r in accepted))
    def test_unverified_and_duplicate_records_go_to_exceptions(self):
        x=copy.deepcopy(self.items);x[0]['verification_status']='unknown';accepted,errors=prepare(x);self.assertEqual(len(errors),1)
        accepted,errors=prepare([self.items[0],self.items[0]]);self.assertEqual(len(errors),1)
    def test_source_registry_blocks_unreviewed_hosts(self):
        x=copy.deepcopy(self.items[0]);x['payload']['source_urls']=['https://example.org/unverified'];x['payload']['source_names']=['Unverified'];x['verified_source_hosts']=['example.org'];self.assertEqual(len(prepare([x])[1]),1)
    def test_invalid_coordinates_and_precision_are_rejected(self):
        for key,value in [('longitude',181),('date_precision','guessed'),('id','00000000-0000-0000-0000-000000000000')]:
            x=copy.deepcopy(self.items[0]);x['payload'][key]=value;self.assertEqual(len(prepare([x])[1]),1)
if __name__=='__main__':unittest.main()
