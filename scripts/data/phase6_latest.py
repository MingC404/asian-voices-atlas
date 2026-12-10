"""Authorized release research. Only writes local artifacts, never executes SQL."""
import concurrent.futures,datetime as dt,json,pathlib,re,urllib.parse,urllib.request,uuid
from bs4 import BeautifulSoup
import json5
from phase6_actions import instant,fetch_geo,primary_time,TRACKER,UCA,LIANG
from prepare_archive import lit
ROOT=pathlib.Path(__file__).resolve().parents[2]
def load(p):return json.loads((ROOT/p).read_text(encoding='utf-8'))
def save(p,v):(ROOT/p).write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
LOC='''0|Brooklyn|NY
1|Markham|ON
2|New Haven|CT
3|Brooklyn|NY
4|Manhattan|NY
5|Online|
7|Hilo|HI
8|Honolulu|HI
9|Kahului|HI
10|Portland|OR
11|Irvine|CA
12|Sacramento|CA
13|Richmond|BC
14|Kelowna|BC
15|Vancouver|BC
16|Coquitlam|BC
17|Bellevue|WA
18|San Francisco|CA
19|San Francisco|CA
20|San Francisco|CA
21|Los Angeles|CA
22|San Jose|CA
23|Oakland|CA
24|Cupertino|CA
25|Fremont|CA
26|Denver|CO
27|Calgary|AB
28|Salt Lake City|UT
29|Houston|TX
30|Omaha|NE
31|Olathe|KS
32|Madison|WI
33|Richmond Heights|MO
34|Austin|TX
35|St. Paul|MN
36|Iowa City|IA
37|Nashville|TN
38|Chicago|IL
39|Plano|TX
40|Huntsville|AL
41|Tampa|FL
42|Tallahassee|FL
43|Orlando|FL
44|Miami|FL
45|Burlington|VT
46|Cleveland|OH
47|Markham|ON
48|Toronto|ON
49|Cary|NC
50|Charlotte|NC
51|Raleigh|NC
52|Washington|DC
53|Indianapolis|IN
54|Atlanta|GA
55|Johns Creek|GA
56|Pittsburgh|PA
57|Grand Rapids|MI
58|Detroit|MI
59|Livingston|NJ
60|Millburn|NJ
61|Basking Ridge|NJ
62|Princeton|NJ
63|Warren|NJ
64|Boston|MA
65|Brooklyn|NY
66|Manhattan|NY
67|Manhattan|NY
68|Albany|NY
69|Amherst|NY
70|Staten Island|NY
71|Great Neck|NY
72|Mineola|NY
73|Philadelphia|PA
75|Chandler|AZ
76|Columbus|OH
77|Cincinnati|OH
78|San Diego|CA
79|Montreal|QC
80|Columbia|SC
83|Memphis|TN
87|Riverside|CA
88|Dublin|CA
89|Ottawa|ON
90|Nashua|NH
94|Montclair|NJ
95|Madison Heights|MI
96|Cherry Hill|NJ
97|Fort Lee|NJ
98|Renton|WA
99|San Francisco|CA
100|New York|NY
101|Chicago|IL'''
LOCS={int(a):(b,c) for a,b,c in (line.split('|') for line in LOC.splitlines())}
HOLDS={0:'Public meeting venue identity not independently established; do not expose an unverified possibly private address.',3:'Court calendar and public access arrangements remain unverified.',22:'San Jose time conflict: forwarded change says 15:00-17:00, UCA and organizer registration still say 12:00.',24:'Cupertino meeting point conflict: tracker/registration 10350 Torre Ave versus UCA 10800; final meeting point explicitly pending.',31:'Public meeting venue remains provisional.',32:'Specific meeting point has not been announced.',36:'Conflicting 11:00 and 14:00-15:00 announcements remain unresolved.',44:'Venue is provisional and permit pending.',47:'Only an intersection area is given; the actual meeting point remains unconfirmed.',51:'Start time explicitly tentative.',53:'Specific meeting point has not been announced.',54:'Atlanta Liberty Plaza versus Doraville Asian Square: latest poster and UCA disagree; no original relocation notice verified.',62:'Conflicting 13:00-14:00 and 14:00-16:00 schedules remain unresolved.',76:'Time and venue not announced.',77:'Time and venue not announced.',79:'Time and venue both still under coordination.',80:'Start time not announced.',83:'Time and venue not announced.',87:'Time explicitly awaiting verification.',89:'Venue provisional; time and public safety arrangements unconfirmed.',94:'Registration link exists but a public venue has not been established; no private meeting address will be published.',97:'Historical record lacks an established public venue.',98:'Historical record lacks exact time and public venue.',99:'Historical record lacks exact time and public venue.',100:'Duplicate of existing published Cadman Plaza / Brooklyn Bridge march; preserve existing ID and reviewed provenance.',101:'Historical record lacks usable time and public venue.'}
LABELS={4:'City Hall candlelight vigil',18:'Chinatown memorial gathering',19:'Crissy Field memorial walk',20:'City Hall rally and march',65:'44th Street candlelight vigil',66:'City Hall community rally',67:'community artmaking',95:'Chinese Community Center vigil'}
def zone(state):
 if state in ('BC',):return 'America/Vancouver'
 if state=='AB':return 'America/Edmonton'
 if state in ('ON','QC'):return 'America/Toronto' if state=='ON' else 'America/Montreal'
 if state=='HI':return 'Pacific/Honolulu'
 if state=='AZ':return 'America/Phoenix'
 if state in ('CA','WA','OR'):return 'America/Los_Angeles'
 if state in ('CO','UT'):return 'America/Denver'
 if state in ('IL','TX','MN','WI','IA','MO','NE','KS','TN','AL'):return 'America/Chicago'
 return 'America/New_York'
def zh_time(text):
 tokens=list(re.finditer(r'(上午|下午|晚上|中午)?\s*(\d{1,2})\s*(?::(\d{2})|点(?:(半)|(\d{1,2})(?:分)?)?)',text))
 if not tokens:return None,None
 period='';times=[]
 for m in tokens:
  period=m[1] or period;hour=int(m[2]);minute=int(m[3] or m[5] or (30 if m[4] else 0))
  if hour<12 and period in ('下午','晚上'):hour+=12
  if hour==12 and period=='上午':hour=0
  times.append(f'{hour:02d}:{minute:02d}')
 end=times[1] if len(tokens)>1 and re.search(r'到|至|–|—',text[tokens[0].end():tokens[1].start()]) else None
 return times[0],end
def base_row(id,city,state,date,start,end,tz,title,title_zh,venue,organizer,sources,names,tracker_only=False):
 online=city=='Online';description='Publicly announced activity remembering Jacky Liang. This listing does not establish a racial motive in the underlying case. '
 description+=('Source: Houniaohome public tracker; an independent organizer notice was not verified. ' if tracker_only else 'Schedule checked against the linked organizer announcement. ')
 description+='Check the linked source before travel. '+('End time not announced.' if not end else '')
 return dict(id=id,title=title,title_zh=title_zh,action_type='Community Forum' if online else 'Other',format='Online' if online else 'In person',start_datetime=instant(date,start,tz),end_datetime=instant(date,end,tz) if end else None,timezone=tz,city=None if online else city,state=None if online else state,country='CA' if state in ('BC','AB','ON','QC') else 'US',public_location=None if online else venue,longitude=None,latitude=None,organizer=organizer,description=description,description_zh='公开宣布的悼念 Jacky Liang 活动；此记录不构成对原案件种族动机的认定。'+('来源为北美候鸟追踪页，尚未独立核实主办方公告。' if tracker_only else '时间及地点已对照所附组织者公告。')+'出发前请查来源最新安排。'+('未公布结束时间。' if not end else ''),official_url=sources[-1],source_urls=sources,source_names=names,related_incident_id=LIANG,event_status='scheduled',publication_status='published',source_type='curated',last_verified='2026-12-09',time_precision='minute',start_date=None,location_precision=None,location_source_url=None,location_note=None,location_note_zh=None)
def build(geocode=False):
 cards=load('data/raw/phase6_tracker_latest_cards.json');old_candidates=load('data/staging/phase6_actions_candidates.json');old_publish=load('data/curated/phase6_actions_publish.json')
 # Preserve the reviewed 52-row baseline separately before first replacement.
 baseline_path=ROOT/'data/staging/phase6_original_52_candidates.json'
 if not baseline_path.exists():save('data/staging/phase6_original_52_candidates.json',old_candidates);save('data/staging/phase6_original_23_publish.json',old_publish)
 old_candidates=load('data/staging/phase6_original_52_candidates.json');old_publish=load('data/staging/phase6_original_23_publish.json')
 old_by_anchor={r['tracker_url'].split('#')[-1]:r for r in old_candidates};old_rows={r['id']:r for r in old_publish}
 primary_soup=BeautifulSoup((ROOT/'data/raw/phase6_uca_latest.html').read_text(encoding='utf-8'),'html.parser');primary={r['id']:r for r in primary_soup.select('li[id^=rally]')}
 publish=[];review=[];excluded=[]
 for index,card in enumerate(cards):
  if index not in LOCS:
   excluded.append({'anchor':card['anchor'],'reason':'Out of North American scope or umbrella directory (individual runs processed separately).'});continue
  city,state=LOCS[index];tz=zone(state);previous=old_by_anchor.get(card['anchor']);id=previous['id'] if previous else str(uuid.uuid5(uuid.NAMESPACE_DNS,'asian-voices-atlas:events:tracker:'+card['anchor']))
  reasons=[HOLDS[index]] if index in HOLDS else [];date=card['date'];start,end=zh_time(card['facts'].get('时间',''));venue=card['facts'].get('地点');organizer=None
  sources=[TRACKER+'#'+card['anchor']];names=['北美候鸟 / Houniaohome public tracker (2026-12-09 22:30 ET)'];independent=False;changes=[]
  for link in card['links']:
   if link.startswith(UCA+'#'):
    p=primary.get(link.split('#')[-1])
    if p:
     time=p.select_one('[class*=cardTime]');timing=primary_time(time.get_text(' ',strip=True)) if time else None
     map_link=p.select_one('a[class*=cardMap]')
     org=next((x.get_text(' ',strip=True).split('Organizers:',1)[-1].strip() for x in p.select('[class*=cardOrg]') if 'Organizers:' in x.get_text()),None)
     if timing:
      if start and timing[1]!=start and index not in (20,57):reasons.append('Tracker and original organizer start times disagree.')
      if index!=57:date,start,end=timing
      if map_link:venue=map_link.get_text(' ',strip=True).removeprefix('location_on').strip()
      organizer=org if org and len(org)<=160 and org!='Multiple community organizers' else None
      sources.append(link);names.append('United Chinese Americans: original organizer announcement');independent=True
   elif index in (11,13,64,67,95):
    sources.append(link);names.append('Original organizer announcement / registration');independent=True
  if index==11:start,end='10:30','13:00';organizer='CAAOC and co-hosting Orange County community organizations'
  if index==13:organizer='Action For Public Voice (APV)'
  if index==57:start,end='13:15','14:45'
  if index==67:organizer='Asian American Arts Alliance (A4)'
  if index==95:organizer='Association of Chinese Americans (ACA)'
  if not start:reasons.append('No usable exact start time.')
  if city!='Online' and not venue:reasons.append('No usable public venue.')
  if not reasons:
   row=base_row(id,city,state,date,start,end,tz,f'Remembering Jacky Liang: {city} — '+LABELS.get(index,'community gathering'),f'悼念 Jacky Liang：{card["city"]} · {card["title"]}',venue,organizer,sources,names,not independent)
   if index==13 and id in old_rows and '7700' in venue and 'Minoru' in venue:
    for f in ('longitude','latitude','location_precision','location_source_url','location_note','location_note_zh'):row[f]=old_rows[id].get(f)
   if index==96:row['description']+=' Rain contingency: December 20 only if the organizer announces it.';row['description_zh']+='雨天预案为12月20日，须以组织者通知为准。'
   if index==67:row['description']+=' Free and open to the public; RSVP required via the organizer link.';row['description_zh']+='免费对公众开放，须通过组织者链接报名。'
   if index in (30,55,70):row['description']+=' Tracker labels this reader-supplied; verify before travel.';row['description_zh']+='追踪页注明由读者提供，出发前请核实。'
   if id in old_rows:
    for field in ('start_datetime','end_datetime','public_location','official_url'):
     if old_rows[id].get(field)!=row[field]:changes.append(field)
    old=old_rows[id]
    if old.get('public_location')==venue:
     for f in ('longitude','latitude','location_precision','location_source_url','location_note','location_note_zh'):row[f]=old.get(f)
   publish.append(row)
  review.append(dict(number=previous['number'] if previous else 'new-'+str(index),id=id,city=city,state=state,tracker_url=sources[0],source_urls=sources,poster_version='2026-12-08 23:56 America/Los_Angeles' if previous else None,checked_on='2026-12-09',recommendation='duplicate' if index==100 else 'hold' if reasons else 'publish',hold_reasons=reasons,changes=changes,tracker_only=not independent,verified_schedule=None if reasons else dict(date=date,start=start,end=end,timezone=tz,venue=venue),source_warnings=card['warnings']))
 # Organizer-owned public directory; parse data as JSON5, never execute downloaded JavaScript.
 raw=(ROOT/'data/raw/phase6_runs_events.js').read_text(encoding='utf-8')
 orgs=json5.loads(raw.split('window.ORGS = ',1)[1].split('\n};',1)[0]+'\n}')
 runs=json5.loads(raw.split('window.EVENTS = ',1)[1].rsplit(';',1)[0])
 for r in runs:
  city=r['region']['en'].split(',')[0];state=r['state'];tz=zone(state);id=str(uuid.uuid5(uuid.NAMESPACE_DNS,'asian-voices-atlas:events:run:'+r['id']));venue=r['place']['en']+'; '+(r['address'].get('en','') if isinstance(r['address'],dict) else r['address']);source='https://jackyliang42.org/#events'
  row=base_row(id,city,state,r['start'][:10],r['start'][11:16],None,tz,'Run for Jacky Liang: '+r['place']['en'],'为 Jacky Liang 纪念跑：'+r['place'].get('zh',r['place']['en']),venue,orgs.get(r['organizer'],{}).get('name',{}).get('en'),[TRACKER+'#event-x-chi-run-multi-20261212',source],['Houniaohome directory pointer','CHI Running Club: organizer-owned public event directory'])
  # A map link in the original public announcement is a venue reference, never participant location.
  match=re.search(r'[?&](?:q|query)=(-?\d+\.\d+),(-?\d+\.\d+)',r.get('map',''))
  if match:row.update(latitude=float(match[1]),longitude=float(match[2]),location_precision='site',location_source_url=r['map'],location_note='Organizer-published public meeting reference, not participant positions.',location_note_zh='组织者公布的公共集合点参考，不代表参与者位置。')
  publish.append(row);review.append(dict(number='run-'+r['id'],id=id,city=city,state=state,tracker_url=TRACKER+'#event-x-chi-run-multi-20261212',source_urls=row['source_urls'],checked_on='2026-12-09',recommendation='publish',hold_reasons=[],changes=[],tracker_only=False,verified_schedule=dict(date=r['start'][:10],start=r['start'][11:16],end=None,timezone=tz,venue=venue)))
 # Geocode only public US venue texts; retain exact-match evidence and conservative precision.
 cache=load('data/curated/phase6_geocoding.json')
 def query(r):return r['public_location']+', '+r['city']+', '+r['state']
 if geocode:
  tasks=list(dict.fromkeys(query(r) for r in publish if r['country']=='US' and r['format']!='Online' and r['longitude'] is None and query(r) not in cache))
  with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
   for geo in pool.map(fetch_geo,tasks):cache[geo['query']]=geo
  save('data/curated/phase6_geocoding.json',cache)
 for r in publish:
  if r['format']=='Online' or r['longitude'] is not None:continue
  geo=cache.get(query(r),{})
  if geo.get('status')=='matched' and re.search(r',\s*'+re.escape(r['state'])+r'(?:,|\s)',geo.get('matched_address','')):
   r.update(longitude=geo['coordinates'][0],latitude=geo['coordinates'][1],location_precision='street',location_source_url=geo['source_url'],location_note='Census interpolated public address reference, not a surveyed entrance or participant position.',location_note_zh='Census 公开地址插值参考点，不代表实测入口或参与者位置。')
 assert len({r['id'] for r in publish})==len(publish)
 assert all(r['related_incident_id']==LIANG for r in publish)
 save('data/staging/phase6_actions_candidates.json',review);save('data/curated/phase6_actions_publish.json',publish)
 sql=['-- Authorized curated-source batch. Requires 005. Repeatable; never approves public submissions.','begin;','set local standard_conforming_strings=on;','select pg_advisory_xact_lock(71834906);']
 for r in publish:
  # Shared directory URLs may represent many distinct simultaneous runs. ID plus title/start avoids merging them.
  duplicate=f"official_url={lit(r['official_url'])} and start_datetime={lit(r['start_datetime'])}::timestamptz and title={lit(r['title'])}"
  sql.append(f"insert into public.events({','.join(r)}) select {','.join(lit(v) for v in r.values())} where not exists(select 1 from public.events where {duplicate}) on conflict(id) do nothing;")
 sql.append('commit;');(ROOT/'data/curated/phase6_actions_publish.sql').write_text('\n'.join(sql)+'\n',encoding='utf-8')
 held=[r for r in review if r['recommendation']=='hold'];report=dict(candidates=len(review),publishable=len(publish),held=len(held),with_coordinates=sum(r['longitude'] is not None for r in publish),online=sum(r['format']=='Online' for r in publish),canada=sum(r['country']=='CA' for r in publish),dec12_us=sum(r['country']=='US' and r['start_datetime'].startswith('2026-12-12') for r in publish),dec12_ca=sum(r['country']=='CA' and r['start_datetime'].startswith('2026-12-12') for r in publish),offline_list_only=sum(r['format']!='Online' and r['longitude'] is None for r in publish),runs=len(runs),tracker_only=sum(r['tracker_only'] and r['recommendation']=='publish' for r in review),cancelled=0,updated_from_original23=sum(bool(r['changes']) for r in review),removed_from_original23=[id for id in old_rows if id not in {r['id'] for r in publish}],exceptions=held,excluded=excluded,checked_on='2026-12-09',remote_writes=0)
 save('data/curated/phase6_actions_quality.json',report);print(json.dumps({k:v for k,v in report.items() if k not in ('exceptions','excluded','removed_from_original23')}))
if __name__=='__main__':
 import sys
 build('--geocode' in sys.argv)
