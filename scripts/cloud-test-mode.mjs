// Authorized temporary server configuration. Never prints credentials.
import fs from 'node:fs';import crypto from 'node:crypto';import {spawnSync} from 'node:child_process';
const mode=process.argv[2];if(!['prepare','protected','public','closed','cleanup'].includes(mode))throw Error('Explicit mode required');
const path='.acceptance-private.local';let secret;
if(fs.existsSync(path))secret=JSON.parse(fs.readFileSync(path,'utf8'));
else{secret={worker_access:crypto.randomBytes(32).toString('hex'),dev_token:crypto.randomBytes(32).toString('hex')};fs.writeFileSync(path,JSON.stringify(secret),{mode:0o600});}
function run(args,input){const r=spawnSync('npx.cmd',args,{shell:true,input,encoding:'utf8',timeout:180000,maxBuffer:2000000});let out=(r.stdout||'')+(r.stderr||'');for(const value of Object.values(secret))out=out.replaceAll(value,'[REDACTED]');out=out.replace(/sb_publishable_[\w-]+/g,'[PUBLISHABLE_KEY_REDACTED]');process.stdout.write(out);if(r.status!==0)throw Error('CLI operation failed; exit '+r.status);}
if(mode==='prepare'){run(['wrangler','secret','put','TEST_ACCESS_SECRET','--config','infrastructure/wrangler.toml'],secret.worker_access+'\n');}
else if(mode==='cleanup'){run(['supabase','secrets','unset','DEV_SUBMISSION_TOKEN','--project-ref','idrqevamoprynqzjazpj','--yes']);run(['wrangler','secret','delete','TEST_ACCESS_SECRET','--config','infrastructure/wrangler.toml'],'y\n');}
else{
 const settings=mode==='protected'?{SUBMISSION_MODE:'protected_test',PUBLIC_SUBMISSIONS_ENABLED:'false',DEV_SUBMISSION_TOKEN:secret.dev_token}:mode==='public'?{SUBMISSION_MODE:'public',PUBLIC_SUBMISSIONS_ENABLED:'true'}:{SUBMISSION_MODE:'disabled',PUBLIC_SUBMISSIONS_ENABLED:'false'};
 fs.writeFileSync('.edge-acceptance-secrets.local',Object.entries(settings).map(([k,v])=>k+'='+v).join('\n'),{mode:0o600});
 run(['supabase','secrets','set','--env-file','.edge-acceptance-secrets.local','--project-ref','idrqevamoprynqzjazpj','--yes']);
}
