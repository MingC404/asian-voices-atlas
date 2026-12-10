"""Validate research candidates, build draft-only JSON/CSV/SQL. No DB/network writes."""
import argparse, concurrent.futures, csv, datetime as dt, difflib, hashlib, io, json, pathlib, re, urllib.parse, urllib.request, uuid, zipfile
ROOT=pathlib.Path(__file__).resolve().parents[2]
VERIFIED='2026-12-09'
CENSUS='https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2025_Gazetteer/2025_Gaz_place_national.zip'

def read(name):return json.loads((ROOT/'data/staging'/name).read_text(encoding='utf-8'))
def uid(table,slug):return str(uuid.uuid5(uuid.NAMESPACE_DNS,'asian-voices-atlas:'+table+':'+slug))
def safe_url(value):
    p=urllib.parse.urlsplit(value)
    if p.scheme not in ('https','http') or not p.hostname or p.username or p.password:raise ValueError('Invalid public source URL')
    return value
def lit(value):
    if value is None:return 'NULL'
    if isinstance(value,list):return 'ARRAY['+','.join(lit(v) for v in value)+']::text[]'
    if isinstance(value,(int,float)):return str(value)
    return "'"+str(value).replace("'","''")+"'"
def export_csv(path,rows,pg_arrays=False):
    keys=list(dict.fromkeys(k for row in rows for k in row))
    with path.open('w',encoding='utf-8',newline='') as f:
        def value(v):
            if isinstance(v,list) and pg_arrays:return '{'+','.join('"'+str(x).replace('\\','\\\\').replace('"','\\"')+'"' for x in v)+'}'
            return json.dumps(v,ensure_ascii=False) if isinstance(v,(list,dict)) else v
        writer=csv.DictWriter(f,fieldnames=keys);writer.writeheader();writer.writerows({k:value(v) for k,v in r.items()} for r in rows)
def places(candidates):
    path=ROOT/'data/raw/census_places_2025.zip'
    if not path.exists():raise ValueError('Download Census Gazetteer 2025 to data/raw/census_places_2025.zip first; never guess coordinates')
    with zipfile.ZipFile(path) as z:
        rows=list(csv.DictReader(io.StringIO(z.read(z.namelist()[0]).decode('utf-8-sig')),delimiter='|'))
    index={(r['USPS'],r['NAME']):r for r in rows}
    selected=[]
    for candidate in candidates:
        if not candidate.get('place_name'):continue
        key=(candidate['state'],candidate['place_name'])
        if key not in index:raise ValueError('Place not in official Gazetteer: '+str(key))
        r=index[key];candidate['coordinates']=[round(float(r['INTPTLONG']),2),round(float(r['INTPTLAT']),2)]
        candidate['coordinate_source']=CENSUS;candidate['location_precision']='city'
        selected.append({key:r[key].strip() for key in ['USPS','GEOID','NAME','INTPTLAT','INTPTLONG']})
    unique={r['GEOID']:r for r in selected};export_csv(ROOT/'data/curated/place_reference.csv',list(unique.values()))
    return hashlib.sha256(path.read_bytes()).hexdigest()

def validate(row,table):
    for field in ['slug','title','description','source_urls','source_names','research_status']:
        if not row.get(field):raise ValueError('Missing '+field)
    if len(row['source_names'])!=len(row['source_urls']):raise ValueError('Source name/URL mismatch')
    if not re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*',row['slug']):raise ValueError('Stable slug must use lowercase ASCII letters, digits and hyphens')
    if row['research_status'] not in ('source_verified','needs_verification'):raise ValueError('Unknown research status')
    for url in row['source_urls']:safe_url(url)
    if len(row['title'])>160 or len(row['description'])>4000:raise ValueError('Text exceeds schema limits')
    if row.get('coordinates'):
        lon,lat=row['coordinates']
        if not(-180<=lon<=180 and -90<=lat<=90) or row.get('location_precision')!='city':raise ValueError('Unsafe geographic precision')
    if table=='incidents':
        precision=row.get('date_precision');value=row.get('date') or row.get('date_text')
        if precision=='day':dt.date.fromisoformat(value)
        elif precision=='month':dt.datetime.strptime(value,'%Y-%m')
        elif precision=='year':dt.datetime.strptime(value,'%Y')
        else:raise ValueError('Unknown date precision')
        for field in ['city','state','incident_type','bias_status','legal_status']:
            if not row.get(field):raise ValueError('Missing '+field)
    else:
        safe_url(row['official_url'])
        if row['format'] not in ('Online','In person','Hybrid') or row['action_type'] not in ('March','Rally','Vigil','Memorial','Petition','Fundraiser','Community Forum','Other'):raise ValueError('Unknown action category/format')
        if row.get('event_status','scheduled') not in ('scheduled','changed','cancelled','completed'):raise ValueError('Unknown administrative event status')
        if row['format']=='Online' and any(row.get(k) for k in ['coordinates','city','state','public_location']):raise ValueError('Online action must not have coordinates/place')
        if row['time_precision']=='day':dt.date.fromisoformat(row['start_date'])
        else:
            start=dt.datetime.fromisoformat(row['start_datetime'])
            if not start.tzinfo:raise ValueError('Start time must have offset')
            if row.get('end_datetime') and dt.datetime.fromisoformat(row['end_datetime'])<=start:raise ValueError('End before start')
        if row['research_status']=='source_verified' and not row.get('organizer'):raise ValueError('Unverified organizer cannot enter import')

def build(check_links=False,download_places=False):
    if download_places:
        (ROOT/'data/raw').mkdir(exist_ok=True,parents=True)
        with urllib.request.urlopen(CENSUS,timeout=45) as response:(ROOT/'data/raw/census_places_2025.zip').write_bytes(response.read())
    out=ROOT/'data/curated';out.mkdir(exist_ok=True,parents=True)
    incidents=read('incidents_candidates.json');events=read('events_candidates.json');census_hash=places(incidents)
    seen=set();duplicates=[]
    for table,rows in [('incidents',incidents),('events',events)]:
        for row in rows:
            for key in ['title','city','state','organizer']:
                if isinstance(row.get(key),str):row[key]=' '.join(row[key].split())
            if row.get('state'):row['state']=row['state'].upper()
            validate(row,table);row['id']=uid(table,row['slug']);row['last_verified']=row.get('verified_on',VERIFIED);row['publication_status']='draft'
            fingerprint=(table,row['slug'])
            if fingerprint in seen:duplicates.append(row['slug'])
            seen.add(fingerprint)
        export_csv(ROOT/'data/staging'/f'{table}_candidates.csv',rows)
    if duplicates:raise ValueError('Duplicate stable identities: '+','.join(duplicates))
    near=[]
    for i,a in enumerate(incidents):
        for b in incidents[i+1:]:
            if a['city']==b['city'] and (a.get('date') or a.get('date_text'))==(b.get('date') or b.get('date_text')) and difflib.SequenceMatcher(None,a['title'].lower(),b['title'].lower()).ratio()>.8:near.append([a['slug'],b['slug']])
    incident_ids={r['slug']:r['id'] for r in incidents};normalized={}
    for table,rows in [('incidents',incidents),('events',events)]:
        records=[]
        for row in rows:
            if row['research_status']!='source_verified':continue
            base={k:row.get(k) for k in ['id','title','description','source_urls','source_names','last_verified']};base.update(publication_status='draft',source_type='curated')
            coords=row.get('coordinates');base.update(longitude=coords[0] if coords else None,latitude=coords[1] if coords else None)
            if table=='incidents':
                for k in ['date','date_precision','date_text','city','state','incident_type','bias_status','legal_status']:base[k]=row.get(k)
                base['location_precision']=row.get('location_precision','city')
            else:
                for k in ['action_type','format','start_datetime','end_datetime','start_date','time_precision','timezone','city','state','public_location','organizer','official_url']:base[k]=row.get(k)
                # Temporal Past does not prove the announced gathering actually occurred.
                base['event_status']=row.get('event_status','scheduled');base['related_incident_id']=incident_ids[row['related_incident_slug']]
            records.append(base)
        normalized[table]=records
        (out/f'{table}_review_drafts.json').write_text(json.dumps(records,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
        export_csv(out/f'{table}_review_drafts.csv',records,pg_arrays=True)
    # Explicit columns + DO NOTHING: repeat execution cannot overwrite a curated or submitted row.
    sql=['-- MANUAL REVIEW REQUIRED. Draft-only import; requires 202612090002_archive_metadata.sql.', '-- No UPDATE, DELETE, or publish operation. Review titles, sources, legal qualifiers and privacy first.','begin;','set local standard_conforming_strings=on;']
    for table,rows in normalized.items():
        for row in rows:
            sql.append(f"insert into public.{table} ({','.join(row)}) values ({','.join(lit(v) for v in row.values())}) on conflict (id) do nothing;")
    sql.append('commit;');(out/'import_review_drafts.sql').write_text('\n'.join(sql)+'\n',encoding='utf-8')
    legacy=['-- Alternative ONLY for unchanged Phase 2 schema. Do not run both import variants.', '-- Year/month-only incidents and date-only actions are deliberately excluded, never assigned invented dates/times.','begin;','set local standard_conforming_strings=on;']
    legacy_counts={}
    for table,rows in normalized.items():
        allowed=[r for r in rows if (r['date_precision']=='day' if table=='incidents' else r['time_precision']=='minute')]
        legacy_counts[table]=len(allowed)
        for row in allowed:
            omitted={'date_precision','date_text','source_names'} if table=='incidents' else {'time_precision','start_date','source_urls','source_names'}
            row={k:v for k,v in row.items() if k not in omitted}
            legacy.append(f"insert into public.{table} ({','.join(row)}) values ({','.join(lit(v) for v in row.values())}) on conflict (id) do nothing;")
    legacy.append('commit;');(out/'import_legacy_day_drafts.sql').write_text('\n'.join(legacy)+'\n',encoding='utf-8')
    if check_links:
        def check(url):
            try:
                with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'AsianVoicesAtlas-link-check/0.3'}),timeout=15) as response:return {'url':url,'status':response.status,'final_url':response.url}
            except Exception as exc:return {'url':url,'error':str(exc)}
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:statuses=list(pool.map(check,sorted({u for row in incidents+events for u in row['source_urls']})))
        (ROOT/'data/staging/link_checks.json').write_text(json.dumps(statuses,ensure_ascii=False,indent=2),encoding='utf-8')
        (out/'source_link_status.json').write_text(json.dumps({'checked_at':dt.datetime.now(dt.timezone.utc).isoformat(),'meaning':'HTTP reachability only; not fact verification or a redistribution license','results':statuses},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    report={'verified_on':VERIFIED,'generated_at':dt.datetime.now(dt.timezone.utc).isoformat(),'candidate_incidents':len(incidents),'historical':sum(r['period']=='historical' for r in incidents),'recent':sum(r['period']=='recent' for r in incidents),'candidate_actions':len(events),'source_checked_incidents':len(normalized['incidents']),'source_checked_actions':len(normalized['events']),'held_actions':[{'slug':r['slug'],'reason':r['review_notes']} for r in events if r['research_status']!='source_verified'],'human_approved_for_publication':0,'duplicate_ids':duplicates,'near_duplicates':near,'census_sha256':census_hash,'coordinates':'Official Census 2025 representative place points rounded to 0.01 degree; no incident/residential coordinates. Manzanar withheld.','source_verification':'Core facts checked against linked sources on verified_on; not an independent full docket search or a legal certification. Link reachability is a separate check.','privacy':'No residential addresses, minor suspect identities, participant lists or personal contacts retained.','publication':'All imports are draft. Source-checked is not human approval. No remote database operations.'}
    (out/'quality_report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    log=['# 数据收集与审核日志','','内容核对日期：'+VERIFIED+'。source_verified 仅表示下述有限事实已与来源核对，不表示人工批准发布，也不代表已完成所有上诉/后续司法记录检索。所有导入均为 draft，当前批准发布为 0。','','## 本轮结果','',f"历史事件 {report['historical']}；2020 年以来个案 {report['recent']}；社区行动候选 {len(events)}，其中来源已核对 {len(normalized['events'])}，暂缓 {len(events)-len(normalized['events'])}。未收集或虚构 Upcoming 活动。",'', '## 记录清单','', '| ID / 标题 | 日期与精度 | 来源 | 审核说明 |','| --- | --- | --- | --- |']
    for row in incidents+events:
        date=row.get('date') or row.get('date_text') or row.get('start_date') or row.get('start_datetime')
        sources='; '.join(f'[{name}]({url})' for name,url in zip(row['source_names'],row['source_urls']))
        log.append(f"| {row['id']} / {row['title']} | {date} / {row.get('date_precision',row.get('time_precision'))} | {sources} | {row['research_status']}: {row['review_notes']} |")
    log.extend(['','## 导入路径与操作','','推荐：先手动执行 `supabase/migrations/202612090002_archive_metadata.sql`，再在审阅清单后选择执行 `data/curated/import_review_drafts.sql`。含 15 条个案、2 条行动，全部 draft；重复运行只跳过冲突 ID，不覆盖既有记录。没有任何发布 UPDATE。','',f"不修改 schema 的替代：`data/curated/import_legacy_day_drafts.sql`，仅 {legacy_counts['incidents']} 条完整日期个案和 {legacy_counts['events']} 条完整开始时间活动。年份记录和仅知日期的活动被排除，不伪造日期/小时。不要同时执行两份导入，以免 DO NOTHING 保留旧版空元数据；应选择一个路径。",'', '两种脚本均未在远程执行。审核后仅对你明确批准的 ID 逐条设置 publication_status=published；不要整表发布。建议重新核实梁杰财案最新起诉和庭审进展。','', '## 暂缓与限制','','CAIPA 证实参与 12 月 5 日游行，但不能据此将它标为唯一主办方，故游行候选未进入导入。未公布的具体时间不补为零点。Manzanar 坐标暂缺；政策标记为首都/首府参考位置。原始表只读、本地缓存，不混入官方统计或 Demo 数据。','','HTTP 链接检查与人工/研究浏览器内容核对是两回事。403、反爬或超时不被自动当作内容不存在；见 source_access.json 与 link_checks.json 的访问日志。','','核心英文概要为本项目原创概括，未批量机器翻译案件内容，未复制新闻长文。尚未补齐的第二来源、原始判决及后续案情已列在每行审核备注中。'])
    log=[line.replace('含 15 条个案、2 条行动',f"含 {len(normalized['incidents'])} 条个案、{len(normalized['events'])} 条行动") for line in log]
    (ROOT/'docs/data_collection_log.md').write_text('\n'.join(log)+'\n',encoding='utf-8')
    print(json.dumps({k:report[k] for k in ['historical','recent','candidate_actions','source_checked_incidents','source_checked_actions','human_approved_for_publication']}))
    return report

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--check-links',action='store_true');parser.add_argument('--download-places',action='store_true');args=parser.parse_args();build(args.check_links,args.download_places)
