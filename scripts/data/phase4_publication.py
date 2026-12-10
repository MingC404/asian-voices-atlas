"""Explicit editorial batch proposal. Generate locally; never execute database SQL."""
import copy, json, pathlib, sys
sys.path.insert(0,str(pathlib.Path(__file__).parent))
from prepare_archive import lit, uid
ROOT=pathlib.Path(__file__).resolve().parents[2];OUT=ROOT/'data/curated'
READY=['los-angeles-massacre-1871','chinese-exclusion-act-1882','rock-springs-massacre-1885','tacoma-expulsion-1885','executive-order-9066-1942','manzanar-opening-1942','vincent-chin-assault-1982','midland-family-attack-2020','yao-pan-ma-assault-2021','vilma-kari-assault-2021','christina-yuna-lee-killing-2022','bloomington-bus-attack-2023','jacky-jie-cai-liang-attack-2026','bellingham-expulsion-1907']
def load(p):return json.loads((ROOT/p).read_text(encoding='utf-8'))
def main():
    incidents=load('data/curated/incidents_review_drafts.json');events=load('data/curated/events_review_drafts.json')
    candidates=load('data/staging/incidents_candidates.json');actions=load('data/staging/events_candidates.json')
    liang=next(r for r in incidents if r['id']==uid('incidents','jacky-jie-cai-liang-attack-2026'))
    liang['source_urls']+=['https://documentedny.com/2026/12/08/upgraded-murder-charges-subway-attack/','https://apnews.com/article/442f87c91a02c71b4002cbe69003576d']
    liang['source_names']+=['Documented, December 8, 2026','Associated Press, December 9, 2026']
    liang['legal_status']='Murder indictment reported December 7, 2026; December 8–9 follow-up reporting reviewed. Charges remain allegations, not convictions. No racial motive or hate-crime conviction is established by these sources as of December 9, 2026.'
    march=copy.deepcopy(actions[2]);march['id']=uid('events',march['slug']);march['organizer']='Council Member Susan Zhuang (organizer identified by AP)'
    march['description']='A public march crossed the Brooklyn Bridge on December 5, 2026 following Liang’s death. AP identifies Council Member Susan Zhuang as an organizer; CAIPA records its participation. The exact start time is unknown. This is a past community response, not a current invitation.'
    march['event_status']='completed';march['start_datetime']=None;march['end_datetime']=None;march['longitude']=None;march['latitude']=None
    march['related_incident_id']=liang['id'];march['last_verified']='2026-12-09';march['source_type']='curated';march['publication_status']='draft'
    # Keep only real Phase 3+ schema fields, preserving date-only precision and unknown coordinates.
    event_keys=set(events[0]);march={k:v for k,v in march.items() if k in event_keys};events.append(march)
    plan=[]
    for r in candidates:
        ready=r['slug'] in READY
        reason='Qualified factual summary; keep date/location precision and separate legal/bias statements.' if ready else ('Hold: add legislative primary text for the 1913 law.' if '1913' in r['slug'] else 'Hold: independent corroboration and procedural context still needed.')
        if 'liang' in r['slug']:reason='Dated indictment and December 8–9 follow-up checked; allegations only, motive undetermined. Recheck December 14 hearing before any later publication.'
        record_id=uid('incidents',r['slug'])
        checked_sources=next(row['source_urls'] for row in incidents if row['id']==record_id)
        plan.append(dict(table='incidents',id=record_id,title=r['title'],sources=checked_sources,recommendation='propose_publish' if ready else 'hold',reason=reason))
    for r in events:plan.append(dict(table='events',id=r['id'],title=r['title'],sources=r['source_urls'],recommendation='propose_publish',reason='Past public response; never reclassify as Memory. Exact hour not invented. CAMLA record preserves announced program rather than claiming independently observed attendance.'))
    (OUT/'phase4_publication_manifest.json').write_text(json.dumps(plan,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    sql=['-- MANUAL CONFIRMATION REQUIRED. Explicit 14 Memory + 3 Action IDs, 2 Memory held.', '-- Requires migrations 001 + 002. No role/bootstrap or blanket publication.', '-- Existing published or manually changed rows are skipped, not overwritten.', 'begin;','set local standard_conforming_strings=on;']
    for table,records in [('incidents',incidents),('events',events)]:
        for row in records:
            if not any(p['id']==row['id'] and p['recommendation']=='propose_publish' for p in plan):continue
            sql.append(f"insert into public.{table} ({','.join(row)}) values ({','.join(lit(v) for v in row.values())}) on conflict(id) do nothing;")
            baseline=json.dumps(row,ensure_ascii=False)
            sql.append(f"update public.{table} r set publication_status='published' where r.id={lit(row['id'])}::uuid and r.source_type='curated' and r.publication_status='draft' and r.updated_at=r.created_at and (to_jsonb(r)-ARRAY['created_at','updated_at'])=(to_jsonb(jsonb_populate_record(null::public.{table},{lit(baseline)}::jsonb))-ARRAY['created_at','updated_at']) returning id,title,publication_status;")
    sql+=['commit;','-- Zero returned updates may mean already published or manual edits; inspect, never force overwrite.']
    (OUT/'phase4_publish_selected.sql').write_text('\n'.join(sql)+'\n',encoding='utf-8')
    lines=['# Phase 4 批量发布建议（未执行）','','14 条 Memory、3 条 Action 建议；2 条 Memory 暂缓。建议不是已经发布。SQL 跳过已发布或人工编辑的记录；当前远程只读可见 1 条 Memory、0 条 Action，不能推断其他私有草稿状态。','', '梁杰财案核查截至 2026-12-09：12月7日起诉及12月8–9日跟进报道不构成判决，未认定种族动机。若在12月14日或以后执行，必须先重新核查。游行 AP 已明确主办方之一，保留仅日期及未知坐标，不编造开始小时。','', '| ID | 标题 | 建议 | 理由 / 来源 |','|---|---|---|---|']
    for p in plan:lines.append('| '+p['id']+' | '+p['title']+' | '+p['recommendation']+' | '+p['reason']+' '+' '.join(p['sources'])+' |')
    (ROOT/'docs/phase4-publication.md').write_text('\n'.join(lines)+'\n',encoding='utf-8')
    print(json.dumps({'proposed_memory':14,'proposed_actions':3,'held_memory':2,'remote_writes':0}))
if __name__=='__main__':main()
