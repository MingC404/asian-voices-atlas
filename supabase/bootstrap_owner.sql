-- MANUAL SQL Editor only, after migration 003. Create the Auth account first.
-- Replace the UUID below with Authentication > Users > your account UUID.
-- Fails safely if an Owner already exists. Never run this from a browser.
begin;
do $$
declare first_owner uuid := 'REPLACE_WITH_AUTH_USER_UUID'::uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(71834904);
 if exists(select 1 from ava_private.staff_roles where role='owner') then raise exception 'Owner already exists; use the Owner dashboard to grant more roles'; end if;
 insert into ava_private.staff_roles(user_id,role) values(first_owner,'owner');
 insert into ava_private.audit_log(actor_id,action,target_id,after_record,notes)
 values(first_owner,'bootstrap_owner',first_owner,jsonb_build_object('role','owner'),'Initial Owner authorized manually in SQL Editor');
end $$;
commit;
