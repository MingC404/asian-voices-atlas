"""Prepare three researched Memory updates and one public-venue reference point. Offline."""
import copy, json, pathlib, urllib.parse
from memory_incremental import FIELDS
ROOT=pathlib.Path(__file__).resolve().parents[2]
def main():
    baseline=json.loads((ROOT/'data/staging/phase5_public_snapshot.json').read_text(encoding='utf-8'))
    original=json.loads((ROOT/'data/staging/incidents_candidates.json').read_text(encoding='utf-8'))
    slugs={r['title']:r['slug'] for r in original};items=[]
    wanted=['851dbddc-4e04-5d7a-b30c-8a9fb90da899','0ad44c21-71ac-56ff-8ccf-4075f4c86a58','484ec5ac-7226-57c3-9f1a-d6d4da57de7a']
    for current in baseline['incidents']:
        if current['id'] not in wanted:continue
        r={k:copy.deepcopy(v) for k,v in current.items() if k in FIELDS};notes=''
        if r['id']==wanted[0]:
            sources=[('https://documentedny.com/2026/12/08/upgraded-murder-charges-subway-attack/','Documented, December 8, 2026'),('https://apnews.com/article/442f87c91a02c71b4002cbe69003576d','Associated Press, December 9, 2026')]
            r['legal_status']='Murder indictment reported December 7, 2026; December 8–9 follow-up reporting reviewed. Charges remain allegations, not convictions. No racial motive or hate-crime conviction is established by these sources as of December 9, 2026.'
            notes='Follow-up sources corroborate indictment, not conviction. Keep motive undetermined and juvenile identities omitted. Recheck December 14 hearing before any later release.'
        elif r['id']==wanted[1]:
            sources=[('https://history.state.gov/historicaldocuments/frus1913/d723','U.S. Department of State, Office of the Historian: California Chapter 113 (1913)')]
            r.update(date='1913-05-19',date_precision='day',date_text=None)
            r['description']='California approved Chapter 113 on May 19, 1913. Its text restricted real-property rights of people ineligible for U.S. citizenship, subject to treaty provisions, and allowed agricultural leases of up to three years. Sacramento is a legislative reference point for a statewide policy, not a particular site of harm.'
            notes='Original act reproduced in FRUS 1913 document 723 gives approval date May 19, not a guessed January 1 date. Distinguish enactment from later enforcement.'
        else:
            sources=[('https://www.aaldef.org/news/the-juggernaut-the-dotbusters-were-not-a-joke/','AALDEF: The Juggernaut, May 23, 2024')]
            r['description']='AALDEF’s 2024 republication of an independently reported history corroborates the September 27, 1987 assault on Navroze Mody in Hoboken. The cited 1991 civil decision recounts contested allegations using the plaintiff’s version for a summary-judgment motion; that procedural ruling is not a final liability or criminal bias finding. The point represents the city, not an attack address.'
            notes='Independent history corroborates date and Hoboken location. Retain the civil ruling’s procedural qualification; do not convert historical reporting into a criminal hate-crime conviction.'
        for url,name in sources:
            if url not in r['source_urls']:r['source_urls'].append(url);r['source_names'].append(name)
        r['last_verified']='2026-12-09';r['publication_status']='published'
        item={'slug':slugs[current['title']],'verification_status':'verified','evidence_checked_on':'2026-12-09','fact_check_notes':notes,'verified_source_hosts':sorted({urllib.parse.urlsplit(u).hostname for u in r['source_urls']}),'payload':r,'expected':current}
        if r['id']==wanted[0]:item['recheck_after']='2026-12-14'
        items.append(item)
    (ROOT/'data/curated/phase5_memory_updates.json').write_text(json.dumps(items,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    parks=json.loads((ROOT/'data/raw/cadman_park.json').read_text(encoding='utf-8'));park=next(p for p in parks if p['gispropnum']=='B113A');polygons=park['multipolygon']['coordinates']
    def area(ring):return sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(ring,ring[1:]))/2
    ring=max((p[0] for p in polygons),key=lambda p:abs(area(p)));denom=6*area(ring)
    lon=sum((a[0]+b[0])*(a[0]*b[1]-b[0]*a[1]) for a,b in zip(ring,ring[1:]))/denom;lat=sum((a[1]+b[1])*(a[0]*b[1]-b[0]*a[1]) for a,b in zip(ring,ring[1:]))/denom
    def inside(x,y,poly):
        odd=False
        for a,b in zip(poly,poly[1:]):
            if (a[1]>y)!=(b[1]>y) and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]:odd=not odd
        return odd
    assert inside(lon,lat,ring),'Representative point outside park; manual check required'
    coords=[round(lon,5),round(lat,5)];assert inside(*coords,ring)
    reference={'source_url':"https://data.cityofnewyork.us/resource/enfh-gkve.json?gispropnum=B113A",'park_id':'B113A','name':park['signname'],'method':'Area centroid of largest official polygon exterior, checked inside polygon; rounded to 5 decimal places. Public venue reference only, not participants or march trajectory.','coordinates':coords,'checked_on':'2026-12-09'}
    (ROOT/'data/curated/cadman_reference.json').write_text(json.dumps(reference,indent=2)+'\n')
    event=next(r for r in baseline['events'] if r['id']=='3a31238b-a419-5281-be81-120d6261a651')
    patch={'longitude':coords[0],'latitude':coords[1],'public_location':'Cadman Plaza Park: public activity reference point, not participant locations or the full march route','last_verified':'2026-12-09','source_urls':event['source_urls']+[reference['source_url']],'source_names':event['source_names']+['NYC Parks Properties, B113A']}
    # Exact full-row precondition protects published records against stale edits. No other event is touched.
    quote=lambda v:"'"+v.replace("'","''")+"'"
    expected=quote(json.dumps(event,ensure_ascii=False))+'::jsonb';updates=quote(json.dumps(patch,ensure_ascii=False))+'::jsonb'
    sql=f"""-- Manual execution only, after migration 004. Only this specific public-venue reference update.
begin;
with baseline as (select jsonb_populate_record(null::public.events,{expected}) as expected),
before_row as materialized (select e.* from public.events e,baseline b where e.id='{event['id']}'::uuid and to_jsonb(e)=to_jsonb(b.expected) and e.format<>'Online' and e.source_type='curated' for update of e),
updated as (update public.events e set longitude={coords[0]},latitude={coords[1]},public_location=({updates})->>'public_location',last_verified='2026-12-09',source_urls=array(select jsonb_array_elements_text(({updates})->'source_urls')),source_names=array(select jsonb_array_elements_text(({updates})->'source_names')) from before_row b where e.id=b.id returning e.*)
insert into ava_private.data_update_history(record_type,record_id,batch_id,before_record,after_record)
select 'event',u.id,'phase5-cadman-reference',to_jsonb(b),to_jsonb(u) from updated u join before_row b using(id) returning record_id;
commit;
"""
    (ROOT/'data/curated/phase5_action_reference.sql').write_text(sql,encoding='utf-8')
    print(json.dumps({'memory_updates':len(items),'public_reference':coords,'remote_writes':0}))
if __name__=='__main__':main()
