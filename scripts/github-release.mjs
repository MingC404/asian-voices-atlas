// Uses the existing Git Credential Manager account only for api.github.com.
// Credentials remain in process memory; logs contain only status/metadata.
import {spawnSync} from 'node:child_process';import {loadEnv} from 'vite';
const mode=process.argv[2]||'check',repo='MingC404/asian-voices-atlas';
const c=spawnSync('git',['credential','fill'],{input:'protocol=https\nhost=github.com\nusername=MingC404\n\n',encoding:'utf8',env:{...process.env,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'never'}});
if(c.status!==0)throw Error('Existing GitHub credential unavailable; no credential value was logged.');
const credentials=Object.fromEntries(c.stdout.trim().split(/\r?\n/).map(line=>{const at=line.indexOf('=');return[line.slice(0,at),line.slice(at+1)];}));
if(!credentials.password)throw Error('GitHub authentication unavailable');
async function api(path,method='GET',body){const r=await fetch('https://api.github.com/repos/'+repo+path,{method,headers:{Authorization:'Bearer '+credentials.password,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,redirect:'error'});let data=null;try{data=await r.json();}catch{}return{status:r.status,data};}
if(mode==='check'){
 const r=await api('');console.log(JSON.stringify({repository:repo,status:r.status,private:r.data?.private,default_branch:r.data?.default_branch,admin:r.data?.permissions?.admin}));
 const p=await api('/pages');console.log(JSON.stringify({pages_status:p.status,url:p.data?.html_url,build_type:p.data?.build_type}));
}else if(mode==='configure'){
 const env=loadEnv('development',process.cwd(),'VITE_');
 for(const name of ['VITE_SUPABASE_URL','VITE_SUPABASE_PUBLISHABLE_KEY','VITE_TURNSTILE_SITE_KEY','VITE_SUBMISSION_ENDPOINT','VITE_PUBLIC_SUBMISSIONS_ENABLED']){
  const value=name==='VITE_PUBLIC_SUBMISSIONS_ENABLED'?'false':env[name];if(!value)throw Error('Missing '+name);
  const get=await api('/actions/variables/'+name);const result=await api('/actions/variables'+(get.status===200?'/'+name:''),get.status===200?'PATCH':'POST',{name,value});console.log(name+': '+result.status);if(![201,204].includes(result.status))throw Error('GitHub variable configuration rejected');
 }
}else if(mode==='enable-pages'){
 const p=await api('/pages');if(p.status===404){const r=await api('/pages','POST',{build_type:'workflow'});console.log(JSON.stringify({pages_status:r.status,message:r.data?.message}));if(r.status!==201)throw Error('Pages setup failed');}
 const r=await api('/actions/workflows/pages.yml/dispatches','POST',{ref:'main'});console.log(JSON.stringify({dispatch:r.status}));if(r.status!==204)throw Error('Workflow dispatch failed');
}else if(mode==='open'||mode==='closed'){
 const r=await api('/actions/variables/VITE_PUBLIC_SUBMISSIONS_ENABLED','PATCH',{name:'VITE_PUBLIC_SUBMISSIONS_ENABLED',value:mode==='open'?'true':'false'});console.log('public frontend variable: '+r.status);if(r.status!==204)throw Error('Public flag failed');
}else if(mode==='runs'){
 const r=await api('/actions/workflows/pages.yml/runs?per_page=3');console.log(JSON.stringify({status:r.status,runs:r.data?.workflow_runs?.map(x=>({id:x.id,status:x.status,conclusion:x.conclusion,sha:x.head_sha,url:x.html_url}))}));
}else throw Error('Unknown release operation');
credentials.password=null;
