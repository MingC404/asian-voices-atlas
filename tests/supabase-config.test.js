import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeProjectUrl, publishedFields, readFailureMessage } from '../src/services/supabase-config.js';
import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'node:fs';

test('SDK URL normalization prevents duplicated REST paths and rejects unsafe routes', () => {
  for (const path of ['', '/', '/rest/v1', '/rest/v1/']) assert.equal(normalizeProjectUrl(`https://example.supabase.co${path}`), 'https://example.supabase.co');
  for (const value of ['invalid', 'https://secret@example.org/', 'https://example.org/auth/v1', 'https://example.org/?key=secret', 'https://example.org/#secret', 'http://example.org/', 'ftp://localhost/']) assert.throws(() => normalizeProjectUrl(value));
  assert.equal(normalizeProjectUrl('http://127.0.0.1:54321'), 'http://127.0.0.1:54321');
});

test('exact frontend projections match migration column names', () => {
  const sql=readFileSync(new URL('../supabase/migrations/202612090001_community.sql',import.meta.url),'utf8');
  for (const [table, fields] of Object.entries(publishedFields)) {
    const columns=sql.match(new RegExp(`create table public\\.${table} \\(([\\s\\S]*?)\\n\\);`))[1];
    for (const field of [...fields.split(','), 'publication_status']) assert.match(columns, new RegExp(`\\b${field}\\s+(?:uuid|text|date|timestamptz|double)`));
  }
});

test('SDK empty success remains an empty array; request uses a single REST prefix and public schema', async () => {
  const db=createClient(normalizeProjectUrl('https://example.supabase.co/rest/v1/'),'sb_publishable_TEST_ONLY', {
    auth:{persistSession:false,autoRefreshToken:false},
    global:{fetch:async(input,init)=>{
      const u=new URL(input); assert.equal(u.pathname,'/rest/v1/events');
      assert.equal(new Headers(init.headers).get('accept-profile'),'public');
      assert.equal(u.searchParams.get('select'),publishedFields.events);
      return Response.json([]);
    }},
  });
  const result=await db.schema('public').from('events').select(publishedFields.events).eq('publication_status','published').neq('source_type','test').order('id').range(0,499);
  assert.equal(result.status,200);assert.equal(result.error,null);assert.deepEqual(result.data,[]);
});

test('read error exposes safe HTTP/code diagnostics without arbitrary secret-bearing messages', () => {
  const error={status:404,code:'PGRST125',message:'sb_secret_MUST_NOT_APPEAR'};
  assert.match(readFailureMessage('events',error),/HTTP 404 \/ PGRST125/);
  assert.doesNotMatch(readFailureMessage('events',error),/sb_secret/);
  assert.match(readFailureMessage('events',{}),/could not be loaded/);
});
