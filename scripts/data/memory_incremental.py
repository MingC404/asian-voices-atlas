"""Offline, verified Memory -> published batch SQL. Never connects to a database."""
import argparse, copy, datetime as dt, hashlib, json, pathlib, re, urllib.parse, uuid
ROOT=pathlib.Path(__file__).resolve().parents[2]
REGISTRY=set(json.loads((ROOT/'data/curated/verified_source_hosts.json').read_text(encoding='utf-8'))['hosts'])
FIELDS={'id','title','title_zh','description','description_zh','date','date_precision','date_text','city','state','longitude','latitude','location_precision','incident_type','bias_status','legal_status','source_urls','source_names','last_verified','publication_status','source_type','location_source_url','location_note','location_note_zh'}
def stable_id(slug):return str(uuid.uuid5(uuid.NAMESPACE_DNS,'asian-voices-atlas:incidents:'+slug))
def validate(item):
    r=item['payload']
    if item.get('verification_status')!='verified':raise ValueError('Facts/source verification incomplete')
    if not re.fullmatch('[a-z0-9]+(?:-[a-z0-9]+)*',item.get('slug','')) or r.get('id')!=stable_id(item['slug']):raise ValueError('Unstable record identity')
    if set(r)-FIELDS:raise ValueError('Unexpected or administrator fields')
    for key,maxlen in [('title',160),('description',4000),('bias_status',2000),('legal_status',2000)]:
        if not isinstance(r.get(key),str) or not r[key].strip() or len(r[key])>maxlen:raise ValueError('Missing/oversize '+key)
    if r.get('source_type')!='curated':raise ValueError('Community/test records cannot enter Memory pipeline')
    urls=r.get('source_urls',[])
    if not urls or len(urls)!=len(r.get('source_names',[])):raise ValueError('Unpaired sources')
    hosts=item.get('verified_source_hosts',[])
    for url in urls:
        u=urllib.parse.urlsplit(url)
        if u.scheme not in ('https','http') or not u.hostname or u.username or u.password or len(url)>1000 or u.hostname not in hosts or u.hostname not in REGISTRY:raise ValueError('Source not in verified source registry')
    if not item.get('fact_check_notes') or not item.get('evidence_checked_on'):raise ValueError('Evidence audit missing')
    checked=dt.date.fromisoformat(item['evidence_checked_on'])
    if item.get('recheck_after') and dt.date.today()>=dt.date.fromisoformat(item['recheck_after']):raise ValueError('Dated evidence requires a new check before release')
    dt.date.fromisoformat(r['last_verified'][:10])
    if r.get('date_precision')=='day':dt.date.fromisoformat(r['date']);assert r.get('date_text') is None
    elif r.get('date_precision')=='year':assert r.get('date') is None and re.fullmatch(r'\d{4}',r['date_text'])
    elif r.get('date_precision')=='month':assert r.get('date') is None;dt.datetime.strptime(r['date_text'],'%Y-%m')
    elif r.get('date_precision')=='unknown':assert not r.get('date') and not r.get('date_text')
    else:raise ValueError('Unknown date precision')
    lon,lat=r.get('longitude'),r.get('latitude')
    if (lon is None)!=(lat is None) or (lon is not None and not(-180<=lon<=180 and -90<=lat<=90)):raise ValueError('Invalid coordinate pair')
    if r.get('location_precision') not in ('city','neighborhood','public_site','site','street','region'):raise ValueError('Unknown spatial precision')
    if not r.get('city') or not r.get('state') or not r.get('incident_type'):raise ValueError('Location/category missing')
    r['publication_status']='published'
    return item
def prepare(items):
    accepted=[];exceptions=[];seen=set()
    for original in items:
        item=copy.deepcopy(original)
        try:
            validate(item)
            if item['payload']['id'] in seen:raise ValueError('Duplicate stable ID')
            seen.add(item['payload']['id']);accepted.append(item)
        except (ValueError,KeyError,TypeError,AssertionError) as e:exceptions.append({'slug':item.get('slug'),'reason':str(e) or 'Invalid precision or shape'})
    return accepted,exceptions
def sql_for(items,batch):
    data=json.dumps(items,ensure_ascii=False).replace("'","''")
    return "-- MANUAL EXECUTION ONLY; requires one-time migration 004. No remote action by this tool.\nbegin;\nset local standard_conforming_strings=on;\nselect * from public.import_verified_memory('"+batch.replace("'","''")+"','"+data+"'::jsonb);\ncommit;\n"
def main():
    parser=argparse.ArgumentParser();parser.add_argument('--input',default='data/curated/phase5_memory_updates.json');parser.add_argument('--out',default='data/curated/phase5_memory_update');args=parser.parse_args()
    source=json.loads((ROOT/args.input).read_text(encoding='utf-8'));items,errors=prepare(source)
    batch='ava-'+hashlib.sha256(json.dumps(items,sort_keys=True).encode()).hexdigest()[:20]
    out=ROOT/args.out;out.parent.mkdir(parents=True,exist_ok=True)
    out.with_suffix('.sql').write_text(sql_for(items,batch),encoding='utf-8');out.with_suffix('.quality.json').write_text(json.dumps({'accepted':len(items),'exceptions':errors,'batch_id':batch,'remote_writes':0},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps({'accepted':len(items),'exceptions':len(errors),'remote_writes':0}))
if __name__=='__main__':main()
