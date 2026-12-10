import fs from 'node:fs';import {loadEnv} from 'vite';import {eventInput} from '../tests/fixtures.js';
const e=loadEnv('development',process.cwd(),'VITE_'),p=JSON.parse(fs.readFileSync('.acceptance-private.local'));
const report={checks:[],test_ids:[]};
function check(name,status,expected){report.checks.push({name,status,expected,pass:status===expected});console.log(name+': '+status+' (expected '+expected+')');}
const body=JSON.stringify({kind:'event',payload:{...eventInput,title:'TEST PHASE6 INVALID CAPTCHA MUST NOT INSERT'},turnstile_token:'INVALID_PHASE6_REAL_SITEVERIFY_TOKEN_'+Date.now()});
async function call(url,headers,data=body){const r=await fetch(url,{method:'POST',headers:{Origin:'https://mingc404.github.io','Content-Type':'application/json',...headers},body:data,signal:AbortSignal.timeout(30000)});return{status:r.status,body:await r.json()};}
check('Worker access credential missing',(await call(e.VITE_SUBMISSION_ENDPOINT,{})).status,403);
check('Worker access credential forged',(await call(e.VITE_SUBMISSION_ENDPOINT,{'x-ava-test-access':'FORGED_TEST_ACCESS'})).status,403);
const edge=e.VITE_SUPABASE_URL+'/functions/v1/community-submit';
check('Direct Edge missing HMAC',(await call(edge,{apikey:e.VITE_SUPABASE_PUBLISHABLE_KEY})).status,403);
check('Direct Edge forged HMAC',(await call(edge,{apikey:e.VITE_SUPABASE_PUBLISHABLE_KEY,'x-ava-ip':'203.0.113.10','x-ava-timestamp':String(Date.now()),'x-ava-signature':'0'.repeat(64)})).status,403);
const invalid=await call(e.VITE_SUBMISSION_ENDPOINT,{'x-ava-test-access':p.worker_access});
check('Real Worker signature reaches real Siteverify; invalid CAPTCHA rejected',invalid.status,403);
report.checks.push({name:'Siteverify rejection reached after valid gateway identity',pass:invalid.body.error==='Verification failed. Complete a new challenge.'});
if(invalid.body.id)report.test_ids.push(invalid.body.id);
report.invalid_captcha_error=invalid.body.error;
fs.writeFileSync('data/staging/phase6_cloud_gateway.json',JSON.stringify(report,null,2)+'\n');
if(report.checks.some(c=>!c.pass))process.exitCode=1;
