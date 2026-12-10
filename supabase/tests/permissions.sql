-- Read-only verification. Run in SQL Editor as postgres after the migration.
-- All "ok" values must be true. No fixture records or writes.
select tablename, rowsecurity as ok from pg_tables
where (schemaname='public' and tablename in ('incidents','events','event_submissions','correction_reports'))
   or (schemaname='ava_private' and tablename in ('rate_limits','used_tokens'));

select role_name,table_name,
 has_table_privilege(role_name,'public.'||table_name,'SELECT') = (table_name in ('incidents','events')) as select_ok,
 not has_table_privilege(role_name,'public.'||table_name,'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') as writes_ok
from (values ('anon'),('authenticated')) r(role_name)
cross join (values ('incidents'),('events'),('event_submissions'),('correction_reports')) t(table_name);

select role_name,not has_function_privilege(role_name,'public.review_event_submission(uuid,text,text)','EXECUTE') as admin_rpc_blocked
from (values ('anon'),('authenticated'),('service_role')) r(role_name);
select role_name,not has_function_privilege(role_name,'public.consume_intake_limit(text,text,text)','EXECUTE') as rate_rpc_blocked
from (values ('anon'),('authenticated')) r(role_name);
select schemaname,tablename,policyname,roles,cmd,qual,with_check from pg_policies
where schemaname='public' and tablename in ('incidents','events','event_submissions','correction_reports');

begin;
set local role anon;
select bool_and(publication_status='published' and source_type<>'test') as visible_events_are_published from public.events;
select bool_and(publication_status='published' and source_type<>'test') as visible_incidents_are_published from public.incidents;
rollback;
-- bool_and returns NULL for an empty table; that is not a failed permission check.
