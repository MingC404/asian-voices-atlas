"""Build public, aggregate-only precinct statistics and ZCTA navigation lookup."""
import collections, csv, hashlib, io, json, pathlib, urllib.request, zipfile
ROOT=pathlib.Path(__file__).resolve().parents[2]
RAW=ROOT/'data/raw'; OUT=ROOT/'public/data/statistics'
def fetch(url):
    return urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'AsianVoicesAtlas/0.4'}),timeout=90).read()
def main():
    RAW.mkdir(exist_ok=True); OUT.mkdir(parents=True,exist_ok=True)
    urls={'precincts':'https://data.cityofnewyork.us/resource/y76i-bdw7.geojson?$limit=1000',
          'metadata':'https://data.cityofnewyork.us/api/views/y76i-bdw7.json',
          'zcta':'https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2025_Gazetteer/2025_Gaz_zcta_national.zip'}
    for name,url in urls.items():
        path=RAW/('phase4_'+name+('.zip' if name=='zcta' else '.json'))
        if not path.exists(): path.write_bytes(fetch(url))
    geo=json.loads((RAW/'phase4_precincts.json').read_text())
    meta=json.loads((RAW/'phase4_metadata.json').read_text())
    for f in geo['features']:
        code=int(f['properties']['precinct'])
        f['properties']={'precinct':code}
    codes={f['properties']['precinct'] for f in geo['features']}
    rows=json.loads((RAW/'nyc_rows.json').read_text())
    anti=[r for r in rows if r['bias_motive_description']=='ANTI-ASIAN']
    grouped=collections.defaultdict(set)
    for r in anti:
        grouped[(int(r['complaint_precinct_code']),int(r['complaint_year_number']),int(r['month_number']),r['offense_description'])].add(r['full_complaint_id'])
    cells=[dict(precinct=k[0],year=k[1],month=k[2],offense=k[3],count=len(ids)) for k,ids in sorted(grouped.items())]
    # Prove no distinct complaint is counted in multiple disjoint cells.
    assert sum(c['count'] for c in cells)==len({r['full_complaint_id'] for r in anti})
    unmatched=sorted({c['precinct'] for c in cells}-codes)
    years=sorted({int(r['complaint_year_number']) for r in rows})
    manifest={'source':'NYPD Reported Hate Crimes','category':'ANTI-ASIAN','source_url':'https://data.cityofnewyork.us/d/bqiq-cu78',
      'boundary_url':urls['precincts'],'boundary_metadata_url':urls['metadata'],'boundary_rows_updated_at':meta.get('rowsUpdatedAt'),
      'boundary_release_note':'DCP metadata PDF edition 26D; API snapshot retained separately, current boundaries applied to historical complaints; not historical boundary reconstruction.',
      'boundary_license':'DCP: freely available to agencies and public; informational purposes, no accuracy/fitness warranty. See nypp_metadata.pdf.',
      'checked_on':'2026-12-09','raw_rows':len(rows),'distinct_complaints':len({r['full_complaint_id'] for r in rows}),
      'anti_asian_distinct':sum(c['count'] for c in cells),'boundary_count':len(codes),'unmatched_precincts':unmatched,
      'observed_years':years,'missing_years':[y for y in range(min(years),max(years)+1) if y not in years],
      'year_max_month':{str(y):max(int(r['month_number']) for r in rows if int(r['complaint_year_number'])==y) for y in years},
      'counts_semantics':'Unique complaint IDs, police bias classification, not convictions or victim risk. Zero means no matching record in this snapshot, not proven absence. Unobserved years are missing, not zero.',
      'source_sha256':hashlib.sha256((RAW/'nyc_rows.json').read_bytes()).hexdigest()}
    for name,obj in [('precincts.geojson',geo),('nyc.json',dict(manifest=manifest,cells=cells))]:
        (OUT/name).write_text(json.dumps(obj,separators=(',',':')),encoding='utf-8')
    with zipfile.ZipFile(RAW/'phase4_zcta.zip') as z:
        txt=z.read(z.namelist()[0]).decode('utf-8-sig')
    lookup={}
    delimiter='|' if '|' in txt.splitlines()[0] else '\t'
    for r in csv.DictReader(io.StringIO(txt),delimiter=delimiter):
        r={k.strip():v.strip() for k,v in r.items()}
        lookup[r['GEOID']]=[float(r['INTPTLONG']),float(r['INTPTLAT'])]
    (OUT/'zcta.json').write_text(json.dumps({'source':urls['zcta'],'vintage':2025,'purpose':'ZCTA representative points for navigation only, not USPS ZIP boundaries or incident membership','points':lookup},separators=(',',':')))
    (ROOT/'data/statistics/phase4_quality.json').write_text(json.dumps(dict(manifest,zcta_count=len(lookup)),indent=2)+'\n')
    print(json.dumps(dict(manifest,zcta_count=len(lookup))))
if __name__=='__main__': main()
