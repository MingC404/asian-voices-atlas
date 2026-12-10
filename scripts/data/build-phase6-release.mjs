// Assemble reviewable SQL only. No database client, credentials or remote execution.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
const files=['supabase/migrations/202612090004_memory_import.sql','supabase/migrations/202612090005_phase6.sql','data/curated/phase6_memory_updates.sql','data/curated/phase5_action_reference.sql','data/curated/phase6_actions_publish.sql'];
const chunks=files.map(path=>{
 let sql=readFileSync(path,'utf8').replace(/^\s*(?:begin|commit);\s*$/gim,'');
 if(path.endsWith('phase6_memory_updates.sql')){
  sql=sql.replace('select * from public.import_verified_memory(', 'create temporary table phase6_memory_results on commit drop as select * from public.import_verified_memory(');
  sql+="\nselect * from phase6_memory_results;\ndo $$begin if exists(select 1 from phase6_memory_results where result like 'conflict%' or result='skipped_protected') then raise exception 'Memory baseline changed; entire release rolled back. Review before retry.';end if;end$$;\n";
 }
 return '-- Source: '+path+'\n'+sql;
});
mkdirSync('supabase/release',{recursive:true});
writeFileSync('supabase/release/phase6_release.sql','-- MANUAL AUTHORIZATION REQUIRED. Apply ONCE after 001-003.\n-- Contains schema 004/005 and approved-source data. All changes are one transaction.\nbegin;\nset local standard_conforming_strings=on;\n'+chunks.join('\n')+"\nnotify pgrst,'reload schema';\ncommit;\n");
console.log('Generated one-transaction Phase 6 release SQL; no remote execution.');
const json=p=>JSON.parse(readFileSync(p,'utf8'));
const baseline=json('data/staging/phase5_public_snapshot.json'),updates=json('data/curated/phase6_memory_updates.json'),candidates=json('data/staging/phase6_actions_candidates.json');
const lines=['# Phase 6 record-by-record source and spatial review','','Local review only; no remote writes. Checked 2026-12-09.','','## Memory (16)','','|Record|Precision|Spatial decision|Sources|','|---|---|---|---|'];
for(const old of baseline.incidents){const r=updates.find(x=>x.payload.id===old.id)?.payload||old;lines.push(`|${r.title}|${r.location_precision}|${r.location_note||'Retained coarse public reference: a finer reliably sourced public coordinate was not established; no private residence disclosed.'}|${r.source_urls.map(u=>'[source]('+u+')').join(' ')}|`);}
lines.push('',`## Action candidates (${candidates.length})`,'','|No.|City|Decision|Reasons / changes|Sources|','|---|---|---|---|---|');
for(const r of candidates)lines.push(`|${r.number}|${r.city}|${r.recommendation}|${[...r.hold_reasons,...r.changes].join('; ')||(r.tracker_only?'Complete public tracker listing; independent organizer notice not verified':'Original public announcement corroborated')}|${r.source_urls.map(u=>'[source]('+u+')').join(' ')}|`);
writeFileSync('docs/phase6-data-review.md',lines.join('\n')+'\n');
