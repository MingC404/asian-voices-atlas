"""52 user-supplied poster candidates -> source-checked curated Actions. No DB writes."""
import argparse,collections,csv,datetime as dt,hashlib,json,pathlib,re,urllib.parse,urllib.request,concurrent.futures,uuid
from zoneinfo import ZoneInfo
from prepare_archive import lit
ROOT=pathlib.Path(__file__).resolve().parents[2];TRACKER='https://houniaohome.com/tracker/jacky-liang/';UCA='https://www.ucausa.org/national-rally';LIANG='851dbddc-4e04-5d7a-b30c-8a9fb90da899'
LEGACY=[18,19,23,21,22,24,16,20,10,9,11,33,27,34,30,32,31,59,25,7,8,6,45,36,52,57,54,53,56,50,49,51,44,43,42,58,37,55,14,12,15,13,26,40,41,1,4,2,5,62,64,65]
MONTHS={'12':12}
def read(p):return json.loads((ROOT/p).read_text(encoding='utf-8'))
def primary_time(text):
    day=re.search(r'Dec\s+(\d+)',text or '');time=re.search(r'·\s*(.*?)\s+(?:PST|MST|CST|EST|HST)\b',text or '')
    if not day or not time:return None
    value=time.group(1).replace('–','-').replace('—','-');parts=value.split('-')
    pattern=r'^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$';parsed=[re.match(pattern,p.strip(),re.I) for p in parts]
    if not all(parsed) or len(parts)>2:return None
    suffix=parsed[-1].group(3)
    def clock(m,first=False):
        h=int(m.group(1));minute=int(m.group(2) or 0);period=(m.group(3) or suffix or '').upper()
        if not period:raise ValueError('Ambiguous primary time')
        if first and len(parsed)==2 and not m.group(3) and period=='PM' and int(parsed[-1].group(1))==12:period='AM'
        return f'{h%12+(12 if period=="PM" else 0):02d}:{minute:02d}'
    try:return f'2026-12-{int(day.group(1)):02d}',clock(parsed[0],True),clock(parsed[1]) if len(parsed)==2 else None
    except ValueError:return None
def instant(date,time,zone):
    # zoneinfo uses tzdata installed by uv on Windows if needed; do not use numeric-offset guesses.
    return dt.datetime.fromisoformat(date+'T'+time).replace(tzinfo=ZoneInfo(zone)).isoformat()
def fetch_geo(query):
    url='https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?'+urllib.parse.urlencode({'address':query,'benchmark':'Public_AR_Current','format':'json'})
    try:
        with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'AsianVoicesAtlas-public-venue-research/0.6'}),timeout=25) as r:data=json.load(r)
        matches=data.get('result',{}).get('addressMatches',[])
        if not matches:return {'query':query,'source_url':url,'status':'unmatched'}
        first=matches[0];return {'query':query,'source_url':url,'status':'matched','matched_address':first['matchedAddress'],'coordinates':[first['coordinates']['x'],first['coordinates']['y']],'precision':'street','method':'Census interpolated address, not a surveyed venue entrance'}
    except Exception as e:return {'query':query,'source_url':url,'status':'error','error_type':type(e).__name__}
def build(geocode=False):
    with (ROOT/'data/staging/phase6_actions_poster.csv').open(encoding='utf-8',newline='') as f:poster=list(csv.DictReader(f,delimiter='|'))
    tracker=read('data/raw/phase6_tracker_cards.json');primary=read('data/raw/phase6_uca_cards.json');pmap={r['anchor']:r for r in primary};tmap={r.get('legacy'):r for r in tracker if r.get('legacy')}
    baseline=read('data/staging/phase5_public_snapshot.json')['events'];candidates=[];publish=[];exceptions=[];geopath=ROOT/'data/curated/phase6_geocoding.json';geocache=json.loads(geopath.read_text()) if geopath.exists() else {}
    for raw,legacy in zip(poster,LEGACY):
        r=dict(raw);number=int(r['number']);r['id']=str(uuid.uuid5(uuid.NAMESPACE_DNS,'asian-voices-atlas:events:phase6-'+r['slug']));card=tmap.get('ev-u'+str(legacy));sources=[TRACKER+'#'+card['anchor']] if card else [TRACKER];source_names=['Houniaohome tracker, checked 2026-12-09'];primary_card=None;reason=[];changes=[]
        links=card.get('links',[]) if card else []
        for link in links:
            if link['url'].startswith(UCA+'#'):
                primary_card=pmap.get(link['url'].split('#',1)[1]);break
        date,start,end=r['date'],r['start'],r['end'] or None;venue=r['venue'];organizer=None
        if primary_card:
            timing=primary_time(primary_card.get('time'))
            if not timing:reason.append('Primary announcement has no unambiguous exact time')
            else:
                date,start,end=timing
                if r['start'] and start!=r['start']:changes.append('Primary start differs from original poster')
            if primary_card.get('venue'):
                venue=primary_card['venue']
                if venue!=r['venue']:changes.append('Latest original-announcement venue retained; poster wording preserved separately')
            elif r['city']!='Online':reason.append('Primary public venue not specified')
            organizer=primary_card.get('organizer')
            if organizer and organizer.strip().lower() in ('multiple community organizers','local community organizations'):organizer=None
            if organizer and len(organizer)>160:organizer='United Chinese Americans (UCA) with local community organizations' if 'United Chinese Americans' in organizer else None
            sources.append(UCA+'#'+primary_card['anchor']);source_names.append('United Chinese Americans: original public announcement')
        elif number==9:
            # Original organizer registration page was read, including English 10:30am–1pm body.
            start,end='10:30','13:00';sources.append('https://luma.com/vosfhzft');source_names.append('CAAOC and co-hosts: original Luma announcement');organizer='CAAOC and co-hosting Orange County community organizations';changes.append('Organizer page ends at 13:00, superseding poster 12:00')
        elif number==40:
            sources.append('https://www.eventbrite.com/e/justice-for-jacky-liang-a-community-candlelight-vigil-tickets-2006245245536');source_names.append('Action For Public Voice (APV): original Eventbrite announcement');organizer='Action For Public Voice (APV)';changes.append('Original public registration corroborates tentative poster time')
        else:reason.append('No independently accessible original organizer announcement verified')
        if number in (4,16,18,24,32,33,45,46,47):reason.append({4:'Latest tracker says 15:00–17:00 while UCA says 12:00: unresolved schedule conflict',16:'Conflicting poster times remain unresolved',18:'Specific meeting point pending',24:'Original Doraville venue superseded; do not silently move this candidate to another Atlanta gathering',32:'Latest tracker marks time unresolved despite UCA time',33:'Time remains tentative',45:'Both time and venue remain unresolved',46:'Public venue identity and latest occurrence not independently verified',47:'Court calendar and public access not independently verified'}[number])
        if not start:reason.append('No exact verified start time')
        if not reason:
            if date!=r['date'] or start!=r['start'] or (end or '')!=r['end']:changes.append('Latest primary schedule retained; original poster remains in staging')
            online=number==49
            row={'id':r['id'],'title':f"Remembering Jacky Liang: {r['city']} community action",'title_zh':f"悼念 Jacky Liang：{r['city']} 社区行动",'action_type':'Community Forum' if online else 'Vigil' if number==40 else 'Other','format':'Online' if online else 'In person','start_datetime':instant(date,start,r['timezone']),'end_datetime':instant(date,end,r['timezone']) if end else None,'timezone':r['timezone'],'city':None if online else r['city'],'state':None if online else r['state'],'country':r['country'],'public_location':None if online else venue,'longitude':None,'latitude':None,'organizer':organizer,'description':"A publicly announced community response remembering Jacky Liang and calling for justice. See the linked organizer announcement for participation details. This listing does not establish a racial motive in the underlying criminal case."+(' End time has not been announced.' if not end else ''),'description_zh':'公开公告的社区回应，悼念 Jacky Liang 并呼吁公正。参与详情以所附组织者公告为准；此活动记录不构成对原刑事案件种族动机的认定。'+(' 未公布结束时间。' if not end else ''),'official_url':sources[-1],'source_urls':sources,'source_names':source_names,'related_incident_id':LIANG,'event_status':'scheduled','publication_status':'published','source_type':'curated','last_verified':'2026-12-09','time_precision':'minute','start_date':None,'location_precision':None,'location_source_url':None,'location_note':None,'location_note_zh':None}
            if any(b['official_url']==row['official_url'] or (b['title']==row['title'] and b['start_datetime']==row['start_datetime']) for b in baseline):reason.append('Duplicate existing action')
            if not reason:publish.append(row)
        r.update(verified_schedule=None if reason else {'date':date,'start':start,'end':end,'timezone':r['timezone'],'venue':None if number==49 else venue},tracker_url=sources[0],source_urls=sources,poster_version='2026-12-08 23:56 America/Los_Angeles',checked_on='2026-12-09',recommendation='hold' if reason else 'publish',hold_reasons=reason,changes=changes,primary_posters=primary_card.get('posters',[]) if primary_card else [],latest_tracker_posters=[urllib.parse.urljoin(TRACKER,p) for p in card.get('posters',[])] if card else [])
        candidates.append(r)
        if reason:exceptions.append({'number':number,'id':r['id'],'city':r['city'],'reasons':reason})
    if geocode:
        tasks=[(r['public_location']+', '+r['city']+', '+r['state']) for r in publish if r['format']!='Online' and r['country']=='US'];tasks=list(dict.fromkeys(q for q in tasks if q not in geocache))
        with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
            for result in pool.map(fetch_geo,tasks):geocache[result['query']]=result
        geopath.write_text(json.dumps(geocache,indent=2)+'\n')
    for r in publish:
        if r['format']=='Online':continue
        if r['country']=='CA' and r['city']=='Richmond':
            html=(ROOT/'data/raw/phase6_richmond.html').read_text(encoding='utf-8')
            lat=re.search(r'property="event:location:latitude" content="([0-9.-]+)"',html);lon=re.search(r'property="event:location:longitude" content="([0-9.-]+)"',html)
            if lat and lon:
                r.update(latitude=float(lat.group(1)),longitude=float(lon.group(1)),location_precision='site',location_source_url=r['official_url'],location_note='Organizer-published public venue reference point; not participant positions.',location_note_zh='组织者公告提供的公共场所参考点，不代表参与者位置。')
            continue
        key=r['public_location']+', '+r['city']+', '+r['state'];geo=geocache.get(key,{})
        if geo.get('status')=='matched' and re.search(r',\s*'+re.escape(r['state'])+r'(?:,|\s)',geo.get('matched_address','')):
            r['longitude'],r['latitude']=geo['coordinates'];r['location_precision']='street';r['location_source_url']=geo['source_url'];r['location_note']='Interpolated public venue address reference, not participant positions or a surveyed entrance.';r['location_note_zh']='公开活动地址的插值参考位置，不代表参与者位置或实测入口。'
    assert len({r['id'] for r in candidates})==52
    out=ROOT/'data/curated';(ROOT/'data/staging/phase6_actions_candidates.json').write_text(json.dumps(candidates,ensure_ascii=False,indent=2)+'\n',encoding='utf-8');(out/'phase6_actions_publish.json').write_text(json.dumps(publish,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    sql=['-- MANUAL ONLY. Requires migration 005. No user-submitted record is auto-approved.','begin;','set local standard_conforming_strings=on;']
    sql.append('select pg_advisory_xact_lock(71834906);')
    for r in publish:sql.append(f"insert into public.events({','.join(r)}) select {','.join(lit(v) for v in r.values())} where not exists(select 1 from public.events where official_url={lit(r['official_url'])} and start_datetime={lit(r['start_datetime'])}::timestamptz) on conflict(id) do nothing;")
    sql.append('commit;');(out/'phase6_actions_publish.sql').write_text('\n'.join(sql)+'\n',encoding='utf-8')
    report={'candidates':52,'publishable':len(publish),'held':len(exceptions),'with_coordinates':sum(r['longitude'] is not None for r in publish),'online':sum(r['format']=='Online' for r in publish),'canada':sum(r['country']=='CA' for r in publish),'exceptions':exceptions,'remote_writes':0,'checked_on':'2026-12-09','limitations':['All upcoming details require recheck before delayed import.','No coordinates are fabricated for unmatched addresses.','Tracker-only, tentative or conflicting entries are held.','Raw downloads ignored; only facts and source pointers retained.']};(out/'phase6_actions_quality.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8');print(json.dumps({k:report[k] for k in ['candidates','publishable','held','with_coordinates','online','canada','remote_writes']}))
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--geocode',action='store_true');p.add_argument('--legacy-52',action='store_true');args=p.parse_args()
    if not args.legacy_52:p.error('Archived 52-row generator. Use phase6_latest.py for the authorized expanded release; --legacy-52 explicitly restores the old research batch.')
    build(args.geocode)
