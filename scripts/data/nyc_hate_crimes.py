"""NYC official hate-crime statistics, never case-map points. Python stdlib only."""
import argparse, collections, csv, datetime as dt, hashlib, json, pathlib, urllib.parse, urllib.request
ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROOT / 'data/raw'
OUT = ROOT / 'data/statistics'
BASE = 'https://data.cityofnewyork.us/resource/bqiq-cu78.json'
META = 'https://data.cityofnewyork.us/api/views/bqiq-cu78.json'

def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent':'AsianVoicesAtlas-research/0.3'}), timeout=45) as response:
        return json.load(response)

def write_csv(path, rows, fields):
    with path.open('w', encoding='utf-8', newline='') as f:
        writer=csv.DictWriter(f,fieldnames=fields);writer.writeheader();writer.writerows(rows)

def run(download=False):
    RAW.mkdir(parents=True,exist_ok=True);OUT.mkdir(parents=True,exist_ok=True)
    if download:
        rows=[]
        for offset in range(0,1_000_000,10000):
            page=get(BASE+'?'+urllib.parse.urlencode({'$limit':10000,'$offset':offset,'$order':':id'}))
            rows.extend(page)
            if len(page)<10000: break
        count=int(get(BASE+'?'+urllib.parse.urlencode({'$select':'count(*)'}))[0]['count'])
        if len(rows)!=count: raise ValueError('Dataset changed during download; rerun for a complete snapshot')
        (RAW/'nyc_rows.json').write_text(json.dumps(rows,ensure_ascii=False),encoding='utf-8')
        (RAW/'nyc_metadata.json').write_text(json.dumps(get(META),ensure_ascii=False),encoding='utf-8')
    rows=json.loads((RAW/'nyc_rows.json').read_text(encoding='utf-8'))
    metadata=json.loads((RAW/'nyc_metadata.json').read_text(encoding='utf-8'))
    fields=[c['fieldName'] for c in metadata['columns'] if not c['fieldName'].startswith(':')]
    missing={key:sum(r.get(key) in (None,'') for r in rows) for key in fields}
    selected=[r for r in rows if r.get('bias_motive_description')=='ANTI-ASIAN']
    grouped=collections.defaultdict(list)
    for r in rows:
        if r.get('full_complaint_id'): grouped[r['full_complaint_id']].append(r)
    conflicts={key:sum(len({str(r.get(key,'')) for r in group})>1 for group in grouped.values()) for key in ['complaint_year_number','bias_motive_description','offense_description','complaint_precinct_code']}
    years=sorted({r.get('complaint_year_number','') for r in rows})
    annual=[]
    for year in years:
        total=[r for r in rows if r.get('complaint_year_number')==year]
        anti=[r for r in selected if r.get('complaint_year_number')==year]
        annual.append({'complaint_year':year,'all_rows':len(total),'all_distinct_complaints':len({r['full_complaint_id'] for r in total if r.get('full_complaint_id')}),'anti_asian_rows':len(anti),'anti_asian_distinct_complaints':len({r['full_complaint_id'] for r in anti if r.get('full_complaint_id')}),'max_reported_month':max((int(float(r.get('month_number',0))) for r in total),default=0)})
    write_csv(OUT/'nyc_anti_asian_annual.csv',annual,list(annual[0]))
    for group,filename in [('offense_description','nyc_anti_asian_offenses.csv'),('complaint_precinct_code','nyc_anti_asian_precincts.csv')]:
        values=sorted({r.get(group,'Unknown') for r in selected})
        data=[{group:value,'rows':sum(r.get(group,'Unknown')==value for r in selected),'distinct_complaints':len({r['full_complaint_id'] for r in selected if r.get(group,'Unknown')==value and r.get('full_complaint_id')})} for value in values]
        write_csv(OUT/filename,data,[group,'rows','distinct_complaints'])
    report={'dataset':'NYPD Hate Crimes','source_url':BASE,'metadata_url':META,'processed_at':dt.datetime.now(dt.timezone.utc).isoformat(),'sha256':hashlib.sha256((RAW/'nyc_rows.json').read_bytes()).hexdigest(),'source_rows_updated_at':metadata.get('rowsUpdatedAt'),'raw_rows':len(rows),'distinct_complaints':len(grouped),'rows_beyond_unique_complaint_ids':len(rows)-len(grouped),'anti_asian_rows':len(selected),'anti_asian_distinct_complaints':len({r['full_complaint_id'] for r in selected if r.get('full_complaint_id')}),'actual_year_values':years,'bias_values':sorted({r.get('bias_motive_description','') for r in rows}),'fields':fields,'missing_counts':missing,'conflicting_complaint_attributes':conflicts,'spatial_precision':'Complaint precinct, patrol borough, county; no coordinates or exact incident address','date_semantics':'record_create_date is record creation, not a verified incident date; annual grouping uses complaint_year_number','counting':'Distinct full_complaint_id within each group; duplicate rows may reflect arrests or revised attributes. Groups need not be additive.','limitations':['Police-recorded bias classifications are not judicial findings.','Voluntary reporting and police classification cause undercoverage.','An absent year or record is not evidence of no incidents.','2026 and the latest reporting period may be incomplete.','No cross-source totals and no point coordinates are generated.']}
    (OUT/'nyc_quality_report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps({key:report[key] for key in ['raw_rows','distinct_complaints','anti_asian_rows','anti_asian_distinct_complaints','actual_year_values']}))
    return report

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--download',action='store_true');args=parser.parse_args();run(args.download)
