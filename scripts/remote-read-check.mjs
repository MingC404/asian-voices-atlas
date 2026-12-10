// Optional read-only acceptance AFTER YOU apply the migration. Never run automatically.
import { createClient } from "@supabase/supabase-js";
import { loadEnv } from 'vite';
import { normalizeProjectUrl, publishedFields } from '../src/services/supabase-config.js';
if (process.argv[2] !== "--read-only") {
  throw new Error("Use --read-only to explicitly run remote read checks.");
}
const env=loadEnv('development',process.cwd(),'VITE_');
const url = env.VITE_SUPABASE_URL,
  key = env.VITE_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key?.startsWith("sb_publishable_")) {
  throw new Error("Publishable key and URL required. Values withheld.");
}
const client = createClient(normalizeProjectUrl(url), key, {
  auth: { persistSession: false, autoRefreshToken: false },
});
for (
  const table of [
    "incidents",
    "events",
    "event_submissions",
    "correction_reports",
  ]
) {
  const expectedAllowed = ["incidents", "events"].includes(table);
  let query=client.schema('public').from(table).select(publishedFields[table] || (table==='event_submissions'?'submission_id':'report_id'));
  if(expectedAllowed)query=query.eq('publication_status','published').neq('source_type','test').order('id').range(0,499);
  else query=query.limit(1);
  const { error, data, status } = await query.abortSignal(AbortSignal.timeout(15000));
  const ok = expectedAllowed
    ? !error && Array.isArray(data)
    : error?.code==='42501' && [401,403].includes(status);
  console.log(
    `${ok ? "PASS" : "FAIL"} anonymous ${table}: ${
      expectedAllowed ? "read available" : "read denied"
    }`,
  );
  console.log(JSON.stringify({table,schema:'public',status,rows:Array.isArray(data)?data.length:undefined,error:error?{code:error.code,message:String(error.message).replaceAll(key,'[REDACTED]').slice(0,400)}:null}));
  if (!ok) process.exitCode = 1;
}
