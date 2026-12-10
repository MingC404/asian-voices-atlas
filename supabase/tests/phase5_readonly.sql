-- Single SELECT, no row bodies, keys or user IDs. CLI returns one result set.
select jsonb_build_object(
 'rls',(select jsonb_object_agg(c.relname,c.relrowsecurity) from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('incidents','events','event_submissions','correction_reports')),
 'anon_events_select',has_table_privilege('anon','public.events','SELECT'),
 'anon_events_insert',has_table_privilege('anon','public.events','INSERT'),
 'anon_private_submissions_select',has_table_privilege('anon','public.event_submissions','SELECT'),
 'anon_can_review',has_function_privilege('anon','public.admin_review(uuid,text,text,timestamptz)','EXECUTE'),
 'staff_counts',(select jsonb_object_agg(role,n) from(select role,count(*) n from ava_private.staff_roles group by role)counts),
 'authenticated_direct_legacy_review',has_function_privilege('authenticated','public.review_event_submission(uuid,text,text)','EXECUTE'),
 'authenticated_role_checked_wrapper',has_function_privilege('authenticated','public.admin_review(uuid,text,text,timestamptz)','EXECUTE'),
 'authenticated_can_change_audit',has_table_privilege('authenticated','ava_private.audit_log','UPDATE')
) as readiness;
