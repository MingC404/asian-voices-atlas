-- Apply manually as postgres AFTER migrations 001 and 002. No account is granted a role automatically.
begin;
alter table public.correction_reports add column updated_at timestamptz not null default now();
create trigger reports_updated before update on public.correction_reports for each row execute function ava_private.touch_updated_at();
-- Curated, confirmed past actions may have an unknown organizer. Public intake remains strict.
alter table public.events alter column organizer drop not null;
alter table public.events add constraint events_unknown_past_organizer check(organizer is not null or (source_type='curated' and event_status='completed'));
create table ava_private.staff_roles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 role text not null check(role in ('owner','moderator','data_editor')),
 granted_at timestamptz not null default now()
);
create table ava_private.audit_log (
 id bigint generated always as identity primary key, actor_id uuid not null,
 action text not null, target_id uuid, occurred_at timestamptz not null default now(),
 before_record jsonb, after_record jsonb, notes text not null
);
alter table ava_private.staff_roles enable row level security;
alter table ava_private.audit_log enable row level security;
revoke all on ava_private.staff_roles, ava_private.audit_log from public,anon,authenticated,service_role;
revoke all on all sequences in schema ava_private from public,anon,authenticated,service_role;
alter table public.event_submissions drop constraint event_submissions_moderation_status_check;
alter table public.event_submissions add check(moderation_status in ('pending','held','approved','rejected'));
-- Existing consistency constraint requires reviewed_at for held; held retains no published_event_id.
create function ava_private.require_staff(p_roles text[]) returns text
language plpgsql security definer set search_path='' as $$
declare r text;
begin
 -- Serialize role changes and operations. A revoked JWT cannot continue to use old role claims.
 perform pg_catalog.pg_advisory_xact_lock(71834904);
 select role into r from ava_private.staff_roles where user_id=auth.uid();
 if auth.uid() is null or r is null or not(r=any(p_roles)) then raise exception 'Staff permission required' using errcode='42501'; end if;
 return r;
end $$;
revoke all on function ava_private.require_staff(text[]) from public,anon,authenticated,service_role;
create function public.admin_identity() returns jsonb language sql security definer set search_path='' as $$
 select jsonb_build_object('user_id',auth.uid(),'role',(select role from ava_private.staff_roles where user_id=auth.uid()));
$$;
create function public.admin_set_role(p_user_id uuid,p_role text,p_notes text) returns void
language plpgsql security definer set search_path='' as $$
declare old_record jsonb;
begin
 perform ava_private.require_staff(array['owner']);
 if p_notes is null or char_length(trim(p_notes)) not between 1 and 4000 or (p_role is not null and p_role not in ('owner','moderator','data_editor')) then raise exception 'Invalid role or notes'; end if;
 select to_jsonb(r) into old_record from ava_private.staff_roles r where user_id=p_user_id;
 if old_record->>'role'='owner' and p_role is distinct from 'owner' and (select count(*) from ava_private.staff_roles where role='owner')<=1 then raise exception 'Cannot remove last Owner'; end if;
 if p_role is null then delete from ava_private.staff_roles where user_id=p_user_id;
 else insert into ava_private.staff_roles(user_id,role) values(p_user_id,p_role) on conflict(user_id) do update set role=excluded.role,granted_at=now(); end if;
 insert into ava_private.audit_log(actor_id,action,target_id,before_record,after_record,notes) values(auth.uid(),'set_role',p_user_id,old_record,jsonb_build_object('role',p_role),p_notes);
end $$;
create function public.admin_list(p_kind text,p_offset integer default 0) returns jsonb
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
   select coalesce(jsonb_agg(to_jsonb(x)),'[]') into result from (select * from ava_private.audit_log order by id desc limit 100 offset p_offset) x;
  end if;
 else raise exception 'Invalid collection'; end if;
 return result;
end $$;
create function public.admin_review(p_id uuid,p_decision text,p_notes text,p_expected timestamptz) returns uuid
language plpgsql security definer set search_path='' as $$
declare s public.event_submissions%rowtype; new_id uuid; after_row jsonb;
begin
 perform ava_private.require_staff(array['owner','moderator']);
 if p_decision is null or p_decision not in ('approve','reject','hold') or p_notes is null or char_length(trim(p_notes)) not between 1 and 4000 then raise exception 'Decision and notes required'; end if;
 select * into s from public.event_submissions where submission_id=p_id for update;
 if not found then raise exception 'Submission not found'; end if;
 if s.moderation_status='approved' and p_decision='approve' then return s.published_event_id; end if;
 if p_expected is null or s.updated_at<>p_expected then raise exception 'Record changed; reload before reviewing' using errcode='40001'; end if;
 if s.moderation_status not in ('pending','held') then raise exception 'Already reviewed'; end if;
 if p_decision='hold' then
  update public.event_submissions set moderation_status='held',reviewed_at=now(),moderation_notes=p_notes where submission_id=p_id;
 else
  if s.moderation_status='held' then update public.event_submissions set moderation_status='pending',reviewed_at=null where submission_id=p_id; end if;
  -- The old function remains inaccessible to authenticated users; this narrowly scoped definer calls it as postgres.
  new_id=public.review_event_submission(p_id,p_decision,p_notes);
 end if;
 select to_jsonb(x) into after_row from public.event_submissions x where submission_id=p_id;
 insert into ava_private.audit_log(actor_id,action,target_id,before_record,after_record,notes) values(auth.uid(),p_decision,p_id,to_jsonb(s),after_row,p_notes);
 return new_id;
end $$;
create function public.admin_edit(p_kind text,p_id uuid,p_patch jsonb,p_notes text,p_expected timestamptz) returns void
language plpgsql security definer set search_path='' as $$
declare before_row jsonb; after_row jsonb; allowed text[]; s public.event_submissions; e public.events; i public.incidents; k text; u text;
begin
 perform ava_private.require_staff(case when p_kind='incidents' then array['owner','data_editor'] else array['owner','moderator'] end);
 if p_notes is null or char_length(trim(p_notes)) not between 1 and 4000 or p_patch is null or jsonb_typeof(p_patch)<>'object' or octet_length(p_patch::text)>30000 then raise exception 'Invalid patch or notes'; end if;
 if p_kind in ('submissions','events') then
  allowed=array['title','description','organizer','action_type','format','start_datetime','end_datetime','timezone','city','state','public_location','longitude','latitude','official_url','related_incident_id','event_status'];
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
  update public.event_submissions set title=s.title,description=s.description,organizer=s.organizer,action_type=s.action_type,format=s.format,start_datetime=s.start_datetime,end_datetime=s.end_datetime,timezone=s.timezone,city=s.city,state=s.state,public_location=s.public_location,longitude=s.longitude,latitude=s.latitude,official_url=s.official_url,related_incident_id=s.related_incident_id,event_status=s.event_status where submission_id=p_id returning to_jsonb(event_submissions.*) into after_row;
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
revoke all on function public.admin_identity(),public.admin_set_role(uuid,text,text),public.admin_list(text,integer),public.admin_review(uuid,text,text,timestamptz),public.admin_edit(text,uuid,jsonb,text,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.admin_identity(),public.admin_set_role(uuid,text,text),public.admin_list(text,integer),public.admin_review(uuid,text,text,timestamptz),public.admin_edit(text,uuid,jsonb,text,timestamptz) to authenticated;
notify pgrst,'reload schema';
commit;
