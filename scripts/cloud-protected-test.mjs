// Real protected-test requests, bounded to one private TEST record. No public record writes.
import fs from 'node:fs';import {loadEnv} from 'vite';import {eventInput} from '../tests/fixtures.js';
const e=loadEnv('development',process.cwd(),'VITE_'),p=JSON.parse(fs.readFileSync('.acceptance-private.local','utf8'));
const root=e.VITE_SUPABASE_URL,edge=root+'/functions/v1/community-submit',report={checks:[],test_ids:[],public_test_events_created:0};
function check(name,actual,expected){report.checks.push({name,actual,expected,pass:actual===expected});console.log(name+': '+actual+' (expected '+expected+')');}
const payload={...eventInput,title:'TEST PHASE6 PRIVATE ACCEPTANCE - NEVER PUBLISH',organizer_contact:'ava-private-organizer@example.org',submitter_contact:'ava-private-submitter@example.org'};
async function submit(value,token=p.dev_token){const r=await fetch(edge,{method:'POST',headers:{Origin:'https://mingc404.github.io','Content-Type':'application/json',apikey:e.VITE_SUPABASE_PUBLISHABLE_KEY,'x-ava-dev-token':token},body:JSON.stringify({kind:'event',payload:value}),signal:AbortSignal.timeout(30000)});return{status:r.status,body:await r.json()};}
check('invalid protected credential',(await submit(payload,'INVALID_TEST_CREDENTIAL')).status,403);
check('administrator-field injection',(await submit({...payload,moderation_status:'approved'})).status,400);
check('invalid URL',(await submit({...payload,official_url:'javascript:alert(1)'})).status,400);
check('invalid coordinates',(await submit({...payload,format:'In person',city:'TEST',state:'NY',public_location:'TEST public fixture',longitude:181,latitude:40})).status,400);
const first=await submit(payload);check('real private pending insert',first.status,201);
if(first.status!==201)throw Error('Protected insert failed; no success claimed. '+JSON.stringify(first.body));
report.test_ids.push(first.body.id);check('pending confirmation',first.body.status,'pending');
fs.writeFileSync('data/staging/phase6_cloud_protected.json',JSON.stringify(report,null,2)+'\n');
for(let n=2;n<=6;n++){const r=await submit(payload);check(n===2?'duplicate content':n===6?'database hourly rate limit':'bounded duplicate '+n,r.status,n===6?429:409);}
for(const table of ['event_submissions','correction_reports']){const r=await fetch(root+'/rest/v1/'+table+'?select=*',{headers:{apikey:e.VITE_SUPABASE_PUBLISHABLE_KEY}});check('anonymous private read '+table,r.status,401);}
const fake='33333333-3333-4333-8333-333333333333';
for(const [method,body] of [['POST',{id:fake,title:'TEST PHASE6 anonymous write must be denied',action_type:'Community Forum',format:'Online',start_datetime:'2027-02-15T23:00:00Z',timezone:'America/New_York',organizer:'TEST',description:'TEST only, never public',official_url:'https://example.org/ava-test',publication_status:'draft',source_type:'test'}],['PATCH',{event_status:'cancelled'}],['DELETE',undefined]]){
 const r=await fetch(root+'/rest/v1/events'+(method==='POST'?'':'?id=eq.'+fake),{method,headers:{apikey:e.VITE_SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});const result=await r.json();check('anonymous '+method+' formal events',result.code,'42501');
}
const r=await fetch(root+'/rest/v1/rpc/admin_review',{method:'POST',headers:{apikey:e.VITE_SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},body:JSON.stringify({p_id:first.body.id,p_decision:'approve',p_notes:'TEST anonymous approval attempt',p_expected:'2026-12-09T00:00:00Z'})});check('anonymous approval rejected',(await r.json()).code,'42501');
fs.writeFileSync('data/staging/phase6_cloud_protected.json',JSON.stringify(report,null,2)+'\n');
if(report.checks.some(c=>!c.pass))process.exitCode=1;
