-- Phase 6, MANUAL ONLY. Apply after 001–004. No data batch is executed here.
begin;
alter table public.event_submissions add column organizer_contact text,add column submitter_contact text;
create function ava_private.valid_contact(value text) returns boolean language sql immutable set search_path='' as $$
 select value is null or (length(value) between 1 and 240 and value !~ '[[:cntrl:]]' and
 (value ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or
 (value ~ '^\+?[0-9 ().xext-]+$' and length(regexp_replace(value,'[^0-9]','','g'))>=7) or value ~ '^https?://[^/@[:space:]]+([/?#][^[:space:]]*)?$'));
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
create or replace function public.admin_list(p_kind text,p_offset integer default 0) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if p_offset is null or p_offset<0 or p_offset>100000 then raise exception 'Invalid offset'; end if;
 if p_kind='staff' then
  perform ava_private.require_staff(array['owner']);
  select coalesce(jsonb_agg(to_jsonb(x)),'[]') into result from (select * from ava_private.staff_roles order by granted_at limit 100 offset p_offset) x;
 elsif p_kind='incidents' then
  perform ava_private.require_staff(array['owner','data_editor']);
  select coalesce(jsonb_agg(to_jsonb(x)),'[]') into result from (select * from public.incidents order by updated_at desc,id limit 100 offset p_offset) x;
 elsif p_kind in ('submissions','events','reports','audit') then
  perform ava_private.require_staff(case when p_kind='audit' then array['owner','moderator','data_editor'] else array['owner','moderator'] end);
  if p_kind='submissions' then
   select coalesce(jsonb_agg(to_jsonb(x)),'[]') into result from (select * from public.event_submissions order by submitted_at desc,submission_id limit 100 offset p_offset) x;
  elsif p_kind='events' then
   select coalesce(jsonb_agg(to_jsonb(x)),'[]') into result from (select * from public.events order by updated_at desc,id limit 100 offset p_offset) x;
  elsif p_kind='reports' then
   select coalesce(jsonb_agg(to_jsonb(x)),'[]') into result from (select * from public.correction_reports order by submitted_at desc,report_id limit 100 offset p_offset) x;
  else
   select coalesce(jsonb_agg(to_jsonb(x)),'[]') into result from (select * from ava_private.audit_log where exists(select 1 from ava_private.staff_roles where user_id=auth.uid() and role in ('owner','moderator')) or action='edit_incidents' order by id desc limit 100 offset p_offset) x;
  end if;
 else raise exception 'Invalid collection'; end if;
 return result;
end $$;

create or replace function public.admin_edit(p_kind text,p_id uuid,p_patch jsonb,p_notes text,p_expected timestamptz) returns void
language plpgsql security definer set search_path='' as $$
declare before_row jsonb; after_row jsonb; allowed text[]; s public.event_submissions; e public.events; i public.incidents; k text; u text;
begin
 perform ava_private.require_staff(case when p_kind='incidents' then array['owner','data_editor'] else array['owner','moderator'] end);
 if p_notes is null or char_length(trim(p_notes)) not between 1 and 4000 or p_patch is null or jsonb_typeof(p_patch)<>'object' or octet_length(p_patch::text)>30000 then raise exception 'Invalid patch or notes'; end if;
 if p_kind in ('submissions','events') then
  allowed=array['title','description','organizer','action_type','format','start_datetime','end_datetime','timezone','city','state','public_location','longitude','latitude','official_url','related_incident_id','event_status'];
  if p_kind='submissions' then allowed=allowed||array['organizer_contact','submitter_contact']; end if;
  if p_kind='events' then allowed=allowed||array['publication_status','time_precision','start_date']; end if;
 elsif p_kind='incidents' then
  allowed=array['title','title_zh','description','description_zh','date','date_text','date_precision','city','state','longitude','latitude','location_precision','incident_type','bias_status','legal_status','source_urls','source_names','publication_status'];
 elsif p_kind='reports' then allowed=array['status'];
 else raise exception 'Invalid collection'; end if;
 for k in select jsonb_object_keys(p_patch) loop if not(k=any(allowed)) then raise exception 'Disallowed field: %',k; end if; end loop;
 if p_patch ? 'official_url' and (p_patch->>'official_url' is null or p_patch->>'official_url' !~ '^https?://[^/@[:space:]]+([/?#][^[:space:]]*)?$') then raise exception 'Invalid source URL'; end if;
 if p_patch ? 'source_urls' then
  if jsonb_typeof(p_patch->'source_urls')<>'array' then raise exception 'Source URLs must be an array'; end if;
  for u in select jsonb_array_elements_text(p_patch->'source_urls') loop if u is null or length(u)>1000 or u !~ '^https?://[^/@[:space:]]+([/?#][^[:space:]]*)?$' then raise exception 'Invalid source URL'; end if; end loop;
 end if;
 if p_kind='submissions' then
  select * into s from public.event_submissions where submission_id=p_id for update; before_row=to_jsonb(s);
  if s.moderation_status not in ('pending','held') then raise exception 'Only pending/held can be edited'; end if;
  s=jsonb_populate_record(s,p_patch);
  update public.event_submissions set title=s.title,description=s.description,organizer=s.organizer,organizer_contact=s.organizer_contact,submitter_contact=s.submitter_contact,action_type=s.action_type,format=s.format,start_datetime=s.start_datetime,end_datetime=s.end_datetime,timezone=s.timezone,city=s.city,state=s.state,public_location=s.public_location,longitude=s.longitude,latitude=s.latitude,official_url=s.official_url,related_incident_id=s.related_incident_id,event_status=s.event_status where submission_id=p_id returning to_jsonb(event_submissions.*) into after_row;
 elsif p_kind='events' then
  select * into e from public.events where id=p_id for update; before_row=to_jsonb(e); e=jsonb_populate_record(e,p_patch);
  if e.source_type='test' and e.publication_status='published' then raise exception 'Cannot publish TEST'; end if;
  update public.events set title=e.title,description=e.description,organizer=e.organizer,action_type=e.action_type,format=e.format,start_datetime=e.start_datetime,end_datetime=e.end_datetime,timezone=e.timezone,city=e.city,state=e.state,public_location=e.public_location,longitude=e.longitude,latitude=e.latitude,official_url=e.official_url,related_incident_id=e.related_incident_id,event_status=e.event_status,publication_status=e.publication_status,time_precision=e.time_precision,start_date=e.start_date,last_verified=now() where id=p_id returning to_jsonb(events.*) into after_row;
 elsif p_kind='incidents' then
  select * into i from public.incidents where id=p_id for update; before_row=to_jsonb(i); i=jsonb_populate_record(i,p_patch);
  if i.source_type='test' and i.publication_status='published' then raise exception 'Cannot publish TEST'; end if;
  update public.incidents set title=i.title,title_zh=i.title_zh,description=i.description,description_zh=i.description_zh,date=i.date,date_text=i.date_text,date_precision=i.date_precision,city=i.city,state=i.state,longitude=i.longitude,latitude=i.latitude,location_precision=i.location_precision,incident_type=i.incident_type,bias_status=i.bias_status,legal_status=i.legal_status,source_urls=i.source_urls,source_names=i.source_names,publication_status=i.publication_status,last_verified=now() where id=p_id returning to_jsonb(incidents.*) into after_row;
 else
  select to_jsonb(r) into before_row from public.correction_reports r where report_id=p_id for update;
  update public.correction_reports set status=p_patch->>'status',reviewed_at=now(),moderation_notes=p_notes where report_id=p_id returning to_jsonb(correction_reports.*) into after_row;
 end if;
 -- Any exception rolls back the mutation and log together. Reports use submitted_at as version.
 if before_row is null or before_row->>'id' is null and before_row->>'submission_id' is null and before_row->>'report_id' is null then raise exception 'Record not found'; end if;
 if p_expected is null or coalesce((before_row->>'updated_at')::timestamptz,(before_row->>'submitted_at')::timestamptz)<>p_expected then raise exception 'Record changed; reload' using errcode='40001'; end if;
 insert into ava_private.audit_log(actor_id,action,target_id,before_record,after_record,notes) values(auth.uid(),'edit_'||p_kind,p_id,before_row,after_row,p_notes);
end $$;

create or replace function public.review_event_submission(p_submission_id uuid, p_decision text, p_notes text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare s public.event_submissions%rowtype; new_id uuid; private_contact text;
begin
 if p_decision is null or p_decision not in ('approve','reject') or p_notes is null or char_length(trim(p_notes)) not between 1 and 4000 then
   raise exception 'Decision and review notes required';
 end if;
 select * into s from public.event_submissions where submission_id=p_submission_id for update;
 if not found then raise exception 'Submission not found'; end if;
 if s.moderation_status='approved' and p_decision='approve' then return s.published_event_id; end if;
 if s.moderation_status<>'pending' then raise exception 'Submission already reviewed'; end if;
 if p_decision='reject' then
   update public.event_submissions set moderation_status='rejected',reviewed_at=now(),moderation_notes=p_notes where submission_id=p_submission_id;
   return null;
 end if;
 if s.source_type='test' then raise exception 'TEST submissions cannot be publicly approved'; end if;
 for private_contact in select unnest(array[s.organizer_contact,s.submitter_contact]) loop
  if private_contact is not null and strpos(lower(concat_ws(' ',s.title,s.description,s.organizer,s.public_location,s.official_url)),lower(private_contact))>0 then raise exception 'Private contact must be removed from public fields before approval'; end if;
 end loop;
 if s.related_incident_id is not null and not exists(select 1 from public.incidents where id=s.related_incident_id and publication_status='published' and source_type<>'test') then
   raise exception 'Related incident must be published';
 end if;
 perform pg_catalog.pg_advisory_xact_lock(71834906);
 select id into new_id from public.events where publication_status='published' and source_type<>'test' and official_url=s.official_url and start_datetime=s.start_datetime and public_location is not distinct from s.public_location limit 1 for share;
 if new_id is null then
 insert into public.events(title,action_type,format,start_datetime,end_datetime,timezone,city,state,public_location,longitude,latitude,organizer,description,official_url,related_incident_id,event_status,publication_status,source_type,last_verified)
 values(s.title,s.action_type,s.format,s.start_datetime,s.end_datetime,s.timezone,s.city,s.state,s.public_location,s.longitude,s.latitude,s.organizer,s.description,s.official_url,s.related_incident_id,s.event_status,'published','community_submission',now()) returning id into new_id;
 end if;
 update public.event_submissions set moderation_status='approved',reviewed_at=now(),moderation_notes=p_notes,published_event_id=new_id where submission_id=p_submission_id;
 return new_id;
end $$;

create or replace function public.import_verified_memory(p_batch_id text,p_items jsonb) returns table(record_id uuid,result text)
language plpgsql security invoker set search_path='' as $$
declare item jsonb; patch jsonb; current_row public.incidents; target public.incidents; previous jsonb; state_row jsonb; expected jsonb; key text; u text;
begin
 if p_batch_id is null or length(p_batch_id) not between 1 and 160 or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)>500 then raise exception 'Invalid batch'; end if;
 perform pg_catalog.pg_advisory_xact_lock(71834905);
 for item in select value from jsonb_array_elements(p_items) order by value->'payload'->>'id' loop
  patch=item->'payload';
  if item->>'recheck_after' is not null and (now() at time zone 'America/New_York')::date >= (item->>'recheck_after')::date then raise exception 'Evidence expired; recheck source before importing'; end if;
  if item->>'verification_status' is distinct from 'verified' or jsonb_typeof(patch)<>'object' then raise exception 'Source/fact verification required'; end if;
  for key in select jsonb_object_keys(patch) loop
   if not(key=any(array['id','title','title_zh','description','description_zh','date','date_precision','date_text','city','state','longitude','latitude','location_precision','incident_type','bias_status','legal_status','source_urls','source_names','last_verified','publication_status','source_type','location_source_url','location_note','location_note_zh'])) then raise exception 'Disallowed import field'; end if;
  end loop;
  if patch->>'publication_status' is distinct from 'published' or patch->>'source_type' is distinct from 'curated' then raise exception 'Verified Memory only'; end if;
  if coalesce(length(trim(patch->>'bias_status')),0)=0 or coalesce(length(trim(patch->>'legal_status')),0)=0 or coalesce(jsonb_array_length(patch->'source_urls'),0)=0 then raise exception 'Sources and separate bias/legal assessment required'; end if;
  for u in select jsonb_array_elements_text(patch->'source_urls') loop if u is null or length(u)>1000 or u !~ '^https?://[^/@[:space:]]+([/?#][^[:space:]]*)?$' then raise exception 'Invalid public source'; end if;end loop;
  record_id=(patch->>'id')::uuid;
  select * into current_row from public.incidents where id=record_id for update;
  if found then
   previous=to_jsonb(current_row);
   if current_row.source_type<>'curated' or current_row.publication_status='archived' then result='skipped_protected';return next;continue;end if;
   select last_record into state_row from ava_private.memory_import_state where id=record_id;
   if found then expected=state_row;
   elsif item->'expected' is not null and item->'expected'<>'null'::jsonb then expected=to_jsonb(jsonb_populate_record(null::public.incidents,item->'expected'));
   else result='conflict_missing_baseline';return next;continue;end if;
   if previous is distinct from expected then result='conflict_manual_or_concurrent_edit';return next;continue;end if;
   target=jsonb_populate_record(current_row,patch);
   if to_jsonb(target)=previous then result='unchanged';return next;continue;end if;
   update public.incidents set location_source_url=target.location_source_url,location_note=target.location_note,location_note_zh=target.location_note_zh,title=target.title,title_zh=target.title_zh,description=target.description,description_zh=target.description_zh,date=target.date,date_precision=target.date_precision,date_text=target.date_text,city=target.city,state=target.state,longitude=target.longitude,latitude=target.latitude,location_precision=target.location_precision,incident_type=target.incident_type,bias_status=target.bias_status,legal_status=target.legal_status,source_urls=target.source_urls,source_names=target.source_names,last_verified=target.last_verified,publication_status=target.publication_status where id=record_id returning * into target;
   result='updated';
  else
   previous=null;target=jsonb_populate_record(null::public.incidents,patch);
   insert into public.incidents(id,title,title_zh,description,description_zh,date,date_precision,date_text,city,state,longitude,latitude,location_precision,incident_type,bias_status,legal_status,source_urls,source_names,last_verified,publication_status,source_type,location_source_url,location_note,location_note_zh)
   values(target.id,target.title,target.title_zh,target.description,target.description_zh,target.date,target.date_precision,target.date_text,target.city,target.state,target.longitude,target.latitude,target.location_precision,target.incident_type,target.bias_status,target.legal_status,target.source_urls,target.source_names,target.last_verified,'published','curated',target.location_source_url,target.location_note,target.location_note_zh) returning * into target;
   result='inserted';
  end if;
  insert into ava_private.memory_import_state(id,last_record,batch_id) values(record_id,to_jsonb(target),p_batch_id) on conflict(id) do update set last_record=excluded.last_record,batch_id=excluded.batch_id,applied_at=now();
  insert into ava_private.data_update_history(record_type,record_id,batch_id,before_record,after_record) values('incident',record_id,p_batch_id,previous,to_jsonb(target));
  return next;
 end loop;
end $$;

revoke all on function public.import_verified_memory(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.import_verified_memory(text,jsonb) to postgres;
revoke all on function public.review_event_submission(uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.review_event_submission(uuid,text,text) to postgres;
notify pgrst,'reload schema';
commit;
