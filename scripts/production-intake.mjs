// Explicit production operations. No SQL, test credentials or secret values in logs.
import {spawnSync} from 'node:child_process';
import {loadEnv} from 'vite';
const mode=process.argv[2];
if(!['check','open','closed','production-hostnames'].includes(mode))throw Error('Explicit production operation required');
const env=loadEnv('development',process.cwd(),'VITE_');
function run(args,{capture=false,input}={}){
 const r=spawnSync('npx.cmd',args,{shell:true,input,windowsHide:true,encoding:'utf8',timeout:180000,maxBuffer:2000000});
 if(r.status!==0)throw Error('CLI operation failed; output withheld: '+args.slice(0,3).join(' '));
 if(!capture)console.log('Completed: '+args.slice(0,3).join(' '));
 return r.stdout;
}
const auth=JSON.parse(run(['wrangler','auth','token','--json'],{capture:true}));
if(!auth.token)throw Error('Existing Cloudflare authorization required');
const base='https://api.cloudflare.com/client/v4/accounts/32ee45ef583bb07bdb007bb30607385b';
async function api(path,method='GET',body){
 const r=await fetch(base+path,{method,headers:{Authorization:'Bearer '+auth.token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(20000)});
 const data=await r.json();if(!r.ok||data.success!==true)throw Error('Cloudflare API rejected operation: '+r.status);
 return data.result;
}
async function inspect(){
 const widget=await api('/challenges/widgets/'+env.VITE_TURNSTILE_SITE_KEY);
 if(!widget.domains.includes('mingc404.github.io'))throw Error('Production hostname not authorized by widget');
 const worker=await api('/workers/scripts/ava-intake/settings');
 const bindings=worker.bindings||[];
 if(!bindings.some(b=>b.name==='GATEWAY_HMAC_SECRET'&&b.type==='secret_text'))throw Error('Production gateway signing secret missing');
 console.log(JSON.stringify({widget:{sitekey:widget.sitekey,domains:widget.domains,mode:widget.mode},worker:bindings.filter(b=>['PUBLIC_SUBMISSIONS_ENABLED','TEST_ACCESS_REQUIRED'].includes(b.name)).map(b=>({name:b.name,value:b.text})),gateway_signing_secret_present:true}));
 return widget;
}
async function close(){
 run(['supabase','secrets','set','SUBMISSION_MODE=disabled','PUBLIC_SUBMISSIONS_ENABLED=false','--project-ref','idrqevamoprynqzjazpj','--yes']);
 run(['wrangler','deploy','--config','infrastructure/wrangler.toml','--var','PUBLIC_SUBMISSIONS_ENABLED:false','--var','TEST_ACCESS_REQUIRED:false']);
}
try{
 const widget=await inspect();
 if(mode==='closed')await close();
 else if(mode==='open'){
  try{
   run(['supabase','secrets','set','SUBMISSION_MODE=public','PUBLIC_SUBMISSIONS_ENABLED=true','TURNSTILE_HOSTNAMES=mingc404.github.io','--project-ref','idrqevamoprynqzjazpj','--yes']);
   run(['wrangler','deploy','--config','infrastructure/wrangler.toml']);
   await inspect();
  }catch(error){await close();throw error;}
 }else if(mode==='production-hostnames'){
  const domains=widget.domains.filter(x=>!['127.0.0.1','localhost'].includes(x));
  if(domains.length!==widget.domains.length){
   await api('/challenges/widgets/'+env.VITE_TURNSTILE_SITE_KEY,'PUT',{name:widget.name,mode:widget.mode,domains,clearance_level:widget.clearance_level||'no_clearance',bot_fight_mode:widget.bot_fight_mode,ephemeral_id:widget.ephemeral_id});
  }
  await inspect();
 }
}finally{auth.token=null;}
