"""Generate an explicit, reviewable additive migration; never execute it remotely."""
import pathlib
ROOT=pathlib.Path(__file__).resolve().parents[2]
def main():
    base=(ROOT/'supabase/migrations/202612090003_admin.sql').read_text(encoding='utf-8')
    edit=base[base.index('create function public.admin_edit('):base.index('revoke all on function public.admin_identity()')]
    edit=edit.replace('create function public.admin_edit','create or replace function public.admin_edit',1)
    edit=edit.replace("if p_kind='events' then allowed=", "if p_kind='submissions' then allowed=allowed||array['organizer_contact','submitter_contact']; end if;\n  if p_kind='events' then allowed=")
    edit=edit.replace('set title=s.title,description=s.description,organizer=s.organizer,','set title=s.title,description=s.description,organizer=s.organizer,organizer_contact=s.organizer_contact,submitter_contact=s.submitter_contact,')
    listing=base[base.index('create function public.admin_list('):base.index('create function public.admin_review(')]
    listing=listing.replace('create function public.admin_list','create or replace function public.admin_list',1)
    listing=listing.replace('from ava_private.audit_log order by',"from ava_private.audit_log where exists(select 1 from ava_private.staff_roles where user_id=auth.uid() and role in ('owner','moderator')) or action='edit_incidents' order by")
    approval=(ROOT/'supabase/migrations/202612090001_community.sql').read_text(encoding='utf-8');approval=approval[approval.index('create function public.review_event_submission('):approval.index('revoke all on function public.review_event_submission(')]
    approval=approval.replace('create function public.review_event_submission','create or replace function public.review_event_submission',1)
    approval=approval.replace('new_id uuid;','new_id uuid; private_contact text;',1)
    marker=" if s.source_type='test' then raise exception 'TEST submissions cannot be publicly approved'; end if;"
    approval=approval.replace(marker,marker+"\n for private_contact in select unnest(array[s.organizer_contact,s.submitter_contact]) loop\n  if private_contact is not null and strpos(lower(concat_ws(' ',s.title,s.description,s.organizer,s.public_location,s.official_url)),lower(private_contact))>0 then raise exception 'Private contact must be removed from public fields before approval'; end if;\n end loop;")
    approval=approval.replace(' insert into public.events(title,'," perform pg_catalog.pg_advisory_xact_lock(71834906);\n select id into new_id from public.events where publication_status='published' and source_type<>'test' and official_url=s.official_url and start_datetime=s.start_datetime and public_location is not distinct from s.public_location limit 1 for share;\n if new_id is null then\n insert into public.events(title,",1)
    approval=approval.replace('returning id into new_id;','returning id into new_id;\n end if;',1)
    sql="""-- Phase 6, MANUAL ONLY. Apply after 001–004. No data batch is executed here.
begin;
alter table public.event_submissions add column organizer_contact text,add column submitter_contact text;
create function ava_private.valid_contact(value text) returns boolean language sql immutable set search_path='' as $$
 select value is null or (length(value) between 1 and 240 and value !~ '[[:cntrl:]]' and
 (value ~ '^[^[:space:]@]+@[^[:space:]@]+\\.[^[:space:]@]+$' or
 (value ~ '^\\+?[0-9 ().xext-]+$' and length(regexp_replace(value,'[^0-9]','','g'))>=7) or value ~ '^https?://[^/@[:space:]]+([/?#][^[:space:]]*)?$'));
$$;
revoke all on function ava_private.valid_contact(text) from public,anon,authenticated,service_role;
-- CHECK evaluation needs function EXECUTE for the inserting role; schema usage remains private.
grant execute on function ava_private.valid_contact(text) to service_role;
alter table public.event_submissions add constraint private_organizer_contact_shape check(ava_private.valid_contact(organizer_contact)),add constraint private_submitter_contact_shape check(ava_private.valid_contact(submitter_contact));
comment on column public.event_submissions.organizer_contact is 'Private: Owner/Moderator only; never copied to events or public API.';
comment on column public.event_submissions.submitter_contact is 'Private: Owner/Moderator only; never copied to events or public API.';
alter table public.incidents drop constraint incidents_location_precision_check;
alter table public.incidents add constraint incidents_location_precision_check check(location_precision in ('public_site','site','street','neighborhood','city','region'));
alter table public.incidents add column location_source_url text,add column location_note text,add column location_note_zh text;
alter table public.events add column country text not null default 'US' check(country in ('US','CA')),add column location_precision text check(location_precision in ('site','street','neighborhood','city','region')),add column location_source_url text,add column location_note text,add column location_note_zh text;
alter table public.events drop constraint events_unknown_past_organizer;
alter table public.events add constraint events_organizer_provenance check(organizer is not null or source_type='curated');
-- Private contacts are absent from public events by schema, not merely frontend filtering.
create function ava_private.redact_audit_contacts() returns trigger language plpgsql set search_path='' as $$
begin
 new.before_record=new.before_record-ARRAY['organizer_contact','submitter_contact'];
 new.after_record=new.after_record-ARRAY['organizer_contact','submitter_contact'];
 return new;
end $$;
revoke all on function ava_private.redact_audit_contacts() from public,anon,authenticated,service_role;
create trigger redact_audit_contacts before insert on ava_private.audit_log for each row execute function ava_private.redact_audit_contacts();
"""
    importer=(ROOT/'supabase/migrations/202612090004_memory_import.sql').read_text(encoding='utf-8');importer=importer[importer.index('create function public.import_verified_memory('):importer.index('revoke all on function public.import_verified_memory(')]
    importer=importer.replace('create function public.import_verified_memory','create or replace function public.import_verified_memory',1)
    importer=importer.replace("'source_type']))","'source_type','location_source_url','location_note','location_note_zh']))")
    importer=importer.replace('set title=target.title,','set location_source_url=target.location_source_url,location_note=target.location_note,location_note_zh=target.location_note_zh,title=target.title,')
    importer=importer.replace('last_verified,publication_status,source_type)','last_verified,publication_status,source_type,location_source_url,location_note,location_note_zh)')
    importer=importer.replace("target.last_verified,'published','curated')","target.last_verified,'published','curated',target.location_source_url,target.location_note,target.location_note_zh)")
    sql+=listing+'\n'+edit+'\n'+approval+'\n'+importer+"\nrevoke all on function public.import_verified_memory(text,jsonb) from public,anon,authenticated,service_role;\ngrant execute on function public.import_verified_memory(text,jsonb) to postgres;\nrevoke all on function public.review_event_submission(uuid,text,text) from public,anon,authenticated,service_role;\ngrant execute on function public.review_event_submission(uuid,text,text) to postgres;\nnotify pgrst,'reload schema';\ncommit;\n"
    (ROOT/'supabase/migrations/202612090005_phase6.sql').write_text(sql,encoding='utf-8')
    print('Generated additive migration 005; no remote operations.')
if __name__=='__main__':main()
